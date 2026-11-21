import fs from 'fs';
import path from 'path';

const distDir = path.resolve('dist');
const failures = [];

function fail(message) {
  failures.push(message);
}

function existsInsideDist(relativePath) {
  if (!relativePath || relativePath === '/') return fs.existsSync(path.join(distDir, 'index.html'));
  const normalized = relativePath.split(/[?#]/)[0].replace(/^\/+/, '');
  if (!normalized) return fs.existsSync(path.join(distDir, 'index.html'));
  return fs.existsSync(path.resolve(distDir, normalized));
}

if (!fs.existsSync(distDir)) {
  fail('dist directory is missing');
} else {
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    fail('dist/index.html is missing');
  } else {
    const html = fs.readFileSync(indexPath, 'utf8');
    const srcMatches = html.match(/(?:src|href)=["'][^"']*\/src\/[^"']*/gi) || [];
    if (srcMatches.length) {
      fail(`dist/index.html contains source paths: ${srcMatches.join(', ')}`);
    }

    const refs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)]
      .map((match) => match[1])
      .filter((ref) => !ref.startsWith('http://') && !ref.startsWith('https://') && !ref.startsWith('data:'));

    for (const ref of refs) {
      if (!existsInsideDist(ref)) {
        fail(`dist/index.html references missing file: ${ref}`);
      }
    }
  }

  const cnamePath = path.join(distDir, 'CNAME');
  if (!fs.existsSync(cnamePath)) {
    fail('dist/CNAME is missing');
  }

  const swPath = path.join(distDir, 'sw.js');
  if (!fs.existsSync(swPath)) {
    fail('dist/sw.js is missing');
  } else {
    const sw = fs.readFileSync(swPath, 'utf8');
    const match = sw.match(/const PRECACHE\s*=\s*(\[[\s\S]*?\]);/);
    if (!match) {
      fail('dist/sw.js has no readable PRECACHE array');
    } else {
      let precache;
      try {
        precache = JSON.parse(match[1]);
      } catch {
        fail('dist/sw.js PRECACHE is not valid JSON');
      }
      if (precache) {
        for (const asset of precache) {
          if (!existsInsideDist(asset)) {
            fail(`PRECACHE entry is missing in dist: ${asset}`);
          }
        }
      }
    }
  }
}

if (failures.length) {
  console.error('dist verification FAILED');
  for (const message of failures) console.error(`- ${message}`);
  process.exit(1);
}

console.log('dist verification PASSED');
