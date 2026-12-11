import http from 'http';
import fs from 'fs';
import path from 'path';

const distDir = path.resolve('dist');
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('dist is missing. Run npm run build before npm run preview:local.');
  process.exit(1);
}

// Resolve dist once, through symlinks, so every response path can be checked
// against the real served root.
const distRoot = fs.realpathSync(distDir);
const distPrefix = distRoot + path.sep;

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function notFound(res) {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Not found');
}

const server = http.createServer((req, res) => {
  let reqPath;
  try {
    reqPath = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    // Malformed percent-encoding: never pass it to the filesystem layer.
    notFound(res);
    return;
  }
  if (reqPath === '/') reqPath = '/index.html';
  if (reqPath.includes('\0')) {
    notFound(res);
    return;
  }

  // `path.resolve` collapses any `..`/`\` segments; the prefix check below is
  // what keeps the server inside dist/ (the CodeQL path-injection mitigation).
  const resolved = path.resolve(distRoot, `.${reqPath}`);
  if (resolved !== distRoot && !resolved.startsWith(distPrefix)) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Forbidden');
    return;
  }

  // Follow symlinks too, and re-check the real target before streaming it.
  let filePath;
  try {
    filePath = fs.realpathSync(resolved);
  } catch {
    notFound(res);
    return;
  }
  if (!filePath.startsWith(distPrefix) || !fs.statSync(filePath).isFile()) {
    notFound(res);
    return;
  }

  const ext = path.extname(filePath);
  res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (reqPath === '/sw.js') {
    res.setHeader('Service-Worker-Allowed', '/');
  }
  fs.createReadStream(filePath).pipe(res);
});

server.listen(4173, '127.0.0.1', () => {
  console.log('Test server running at http://127.0.0.1:4173');
});
