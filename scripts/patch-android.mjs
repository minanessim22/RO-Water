import fs from 'fs';
import path from 'path';

const isAndroid = process.env.ANDROID_BUILD === '1' || process.env.ANDROID_ROOT !== undefined;

if (!isAndroid) {
  console.log('[patch-android] Not running on Android (ANDROID_BUILD !== "1" && ANDROID_ROOT === undefined). Skipping patches.');
  process.exit(0);
}

console.log('[patch-android] Android environment detected. Applying necessary compatibility patches...');

// 1. Patch rollup/dist/native.js to fallback to @rollup/wasm-node when native dlopen fails on noexec /storage
const rollupNativePath = path.resolve('node_modules/rollup/dist/native.js');
if (fs.existsSync(rollupNativePath)) {
  let content = fs.readFileSync(rollupNativePath, 'utf-8');
  if (!content.includes("@rollup/wasm-node/dist/native.js")) {
    content = content.replace(
      /throw new Error\(\s*`Cannot find module \${id}\./,
      `if (id.startsWith('@rollup/rollup-') || id.includes('rollup.')) {
        try {
          return require('@rollup/wasm-node/dist/native.js');
        } catch (_) {}
      }
      throw new Error(\`Cannot find module \${id}.`
    );
    content = content.replace(
      /const nativeModule = requireWithFriendlyError\([\s\S]*?\);/,
      `let nativeModule;
      try {
        nativeModule = requireWithFriendlyError(
          existsSync(path.join(__dirname, localName)) ? localName : \`@rollup/rollup-\${packageBase}\`
        );
      } catch (e) {
        nativeModule = require('@rollup/wasm-node/dist/native.js');
      }`
    );
    fs.writeFileSync(rollupNativePath, content);
    console.log('[patch-android] Patched rollup/dist/native.js successfully.');
  } else {
    console.log('[patch-android] rollup/dist/native.js already patched.');
  }
}

// 2. Patch vite bundleConfigFile to remove absWorkingDir for esbuild daemon compatibility
const viteChunkDir = path.resolve('node_modules/vite/dist/node/chunks');
if (fs.existsSync(viteChunkDir)) {
  const files = fs.readdirSync(viteChunkDir).filter(f => f.startsWith('dep-') && f.endsWith('.js'));
  for (const f of files) {
    const chunkPath = path.join(viteChunkDir, f);
    let chunkContent = fs.readFileSync(chunkPath, 'utf-8');
    if (chunkContent.includes('bundleConfigFile(fileName, isESM)') && chunkContent.includes('absWorkingDir: process.cwd(),')) {
      chunkContent = chunkContent.replace(
        /(async function bundleConfigFile\([^)]*\)\s*\{[\s\S]*?)absWorkingDir:\s*process\.cwd\(\),/g,
        '$1'
      );
      fs.writeFileSync(chunkPath, chunkContent);
      console.log(`[patch-android] Patched bundleConfigFile in ${f}.`);
    }
  }
}

// 3. Patch esbuild main.js defaultWD to internal files dir if /storage
const esbuildMainPath = path.resolve('node_modules/esbuild/lib/main.js');
if (fs.existsSync(esbuildMainPath)) {
  let esbContent = fs.readFileSync(esbuildMainPath, 'utf-8');
  if (esbContent.includes('var defaultWD = process.cwd();')) {
    esbContent = esbContent.replace(
      'var defaultWD = process.cwd();',
      'var defaultWD = "/data/user/0/com.agy/files";'
    );
    esbContent = esbContent.replace(
      'cwd: defaultWD',
      'cwd: "/data/user/0/com.agy/files"'
    );
    fs.writeFileSync(esbuildMainPath, esbContent);
    console.log('[patch-android] Patched esbuild/lib/main.js defaultWD.');
  }
}

console.log('[patch-android] All Android patches processed successfully.');
