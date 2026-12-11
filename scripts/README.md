# Scripts

## Overview

Build- and preview-time Node.js helpers for the RO-Water (Panorama Factory Station
shift log) web app. The folder is flat: four ES modules (`generate-sw.mjs`,
`patch-android.mjs`, `test-server.mjs`, `verify-dist.mjs`) and no subdirectories or
nested contracts.

Each script is wired into the root `package.json` scripts rather than imported by
application code:

| Script | Wired as | Role |
| --- | --- | --- |
| `generate-sw.mjs` | `build` (after Vite) | Generate `dist/sw.js` from the Vite build manifest |
| `verify-dist.mjs` | `build` (last step) | Assert the compiled `dist/` is self-contained and cacheable |
| `patch-android.mjs` | `postinstall` | Patch `node_modules` for Android/noexec filesystems |
| `test-server.mjs` | `preview:local` | Serve `dist/` over plain HTTP for local PWA checks |

`build` runs TypeScript, then Vite, then `generate-sw.mjs`, then `verify-dist.mjs`
(`package.json:scripts.build`), so service-worker generation and artifact
verification are part of every production build.

## Interface

- `scripts/generate-sw.mjs` — module entry point; importing or executing the file calls `generateServiceWorker()` at module scope and writes `dist/sw.js` `[scripts/generate-sw.mjs:generateServiceWorker]`. The exported function takes no arguments, returns `undefined`, and is also the sole named export `[scripts/generate-sw.mjs:generateServiceWorker]`.
- `scripts/generate-sw.mjs` reads `dist/.vite/manifest.json` `[scripts/generate-sw.mjs:manifestPath]` and builds its precache set from a fixed shell list plus each manifest entry's `file`, `css`, and `assets` fields `[scripts/generate-sw.mjs:precacheFiles]`.
- `scripts/patch-android.mjs` — module entry point with no exported functions; it is a top-level `postinstall` script that reads `ANDROID_BUILD` / `ANDROID_ROOT` from the environment and applies three in-place source patches `[scripts/patch-android.mjs:isAndroid]`.
- `scripts/patch-android.mjs` patches (1) `node_modules/rollup/dist/native.js` to fall back to `@rollup/wasm-node/dist/native.js` `[scripts/patch-android.mjs:rollupNativePath]`, (2) `bundleConfigFile` inside `node_modules/vite/dist/node/chunks/dep-*.js` to drop `absWorkingDir: process.cwd(),` `[scripts/patch-android.mjs:viteChunkDir]`, and (3) `node_modules/esbuild/lib/main.js` to point `defaultWD` at `/data/user/0/com.agy/files` `[scripts/patch-android.mjs:esbuildMainPath]`.
- `scripts/test-server.mjs` — module entry point with no exports; creates one `http.createServer` handler and listens on `127.0.0.1:4173` `[scripts/test-server.mjs:server]`. It serves files from `dist/` only after resolving the requested path inside it (`path.resolve` + realpath prefix check) `[scripts/test-server.mjs:resolved]`, maps `/` to `/index.html` `[scripts/test-server.mjs:reqPath]`, uses a fixed extension-to-MIME table `[scripts/test-server.mjs:mimeTypes]`, and answers 404 with `text/plain` for anything missing `[scripts/test-server.mjs:notFound]`.
- `scripts/verify-dist.mjs` — module entry point with no exports; runs a sequence of checks over `dist/` and terminates the process. Internal helpers are `fail(message)` (appends to a `failures` array) `[scripts/verify-dist.mjs:fail]` and `existsInsideDist(relativePath)` (resolves a URL-ish path inside `dist/`, mapping `/` and empty to `index.html`) `[scripts/verify-dist.mjs:existsInsideDist]`.
- `scripts/verify-dist.mjs` checks: `dist/` exists, `dist/index.html` exists, no `src=`/`href=` attribute in the built HTML still contains a `/src/` path `[scripts/verify-dist.mjs:srcMatches]`, every local HTML reference resolves inside `dist/` `[scripts/verify-dist.mjs:refs]`, `dist/CNAME` exists `[scripts/verify-dist.mjs:cnamePath]`, `dist/sw.js` exists and its `const PRECACHE = [...]` parses as JSON `[scripts/verify-dist.mjs:swPath]`, and every `PRECACHE` entry exists on disk `[scripts/verify-dist.mjs:precache]`.
- No subdirectory contracts: this folder has no child directories, so there are no relative child links.

## Invariants

- The service-worker cache name is derived from content, not a hand-maintained build counter: `hash` is the first 12 hex characters of `sha256(JSON.stringify(sortedPrecache))` and the name is `plantlog-v34-<hash>` `[scripts/generate-sw.mjs:cacheName]`. The `v34` prefix is a literal version tag, so bumping the app version means editing the script.
- The hash is computed over the **sorted** precache list `[scripts/generate-sw.mjs:sortedPrecache]`, while the `PRECACHE` array written into `dist/sw.js` keeps the original insertion order (`['/','/index.html','/manifest.webmanifest','/icon-192.png','/icon-512.png']` then the three self-hosted fonts and the manifest assets) `[scripts/generate-sw.mjs:fileList]`. Reordering the same asset set therefore changes `PRECACHE` text but not `CACHE_NAME`.
- The basic shell paths are a hardcoded list, not discovered from `dist/`: `/`, `/index.html`, `/manifest.webmanifest`, `/icon-192.png`, `/icon-512.png`, and the three fonts `/fonts/inter-latin.woff2`, `/fonts/cairo-arabic.woff2`, `/fonts/cairo-latin.woff2` `[scripts/generate-sw.mjs:precacheFiles]`. Every file referenced from `PRECACHE` must therefore be copied into `dist/` by Vite or `public/`, otherwise `verify-dist.mjs` fails the build.
- Precache completeness depends on the Vite manifest: if `dist/.vite/manifest.json` is missing, the generator only warns and returns without writing `dist/sw.js` `[scripts/generate-sw.mjs:manifestPath]`; the subsequent `verify-dist.mjs` step then reports `dist/sw.js is missing` and exits non-zero `[scripts/verify-dist.mjs:swPath]`.
- Importing `scripts/generate-sw.mjs` has file-system effects: `generateServiceWorker()` is invoked unconditionally at module scope `[scripts/generate-sw.mjs:generateServiceWorker]`. There is no `import.meta.url` guard, so the module cannot be imported for inspection without writing `dist/sw.js`.
- The generated service worker only handles `GET` requests and only same-origin URLs; cross-origin traffic (Supabase, CDNs) is never intercepted `[scripts/generate-sw.mjs:r.method]` / `[scripts/generate-sw.mjs:u.origin]`.
- Fetch strategy is fixed by request class: navigations are network-first with a cached shell fallback `[scripts/generate-sw.mjs:isNavigation]`, `/assets/` paths are cache-first because hashed assets are immutable `[scripts/generate-sw.mjs:isHashedAsset]`, and every other same-origin path is stale-while-revalidate `[scripts/generate-sw.mjs:network]`. On `install` the worker precaches every `PRECACHE` entry with `caches.addAll` and calls `skipWaiting()`; on `activate` it deletes every cache whose key differs from the current `CACHE_NAME`, then calls `clients.claim()` `[scripts/generate-sw.mjs:CACHE_NAME]` `[scripts/generate-sw.mjs:self.skipWaiting]` `[scripts/generate-sw.mjs:clients.claim]`.
- `patch-android.mjs` is a strict no-op unless `ANDROID_BUILD === '1'` or `ANDROID_ROOT` is defined; it logs and calls `process.exit(0)` before touching any file `[scripts/patch-android.mjs:isAndroid]`.
- Android patches are guard-checked for idempotency: the rollup patch is skipped when the file already contains `@rollup/wasm-node/dist/native.js` `[scripts/patch-android.mjs:rollupNativePath]`, and the esbuild patch only applies while `var defaultWD = process.cwd();` is still present `[scripts/patch-android.mjs:esbContent]`. The Vite chunk patch is condition-gated on both `bundleConfigFile(fileName, isESM)` and `absWorkingDir: process.cwd(),` `[scripts/patch-android.mjs:chunkContent]`. Missing targets (absent `node_modules`) are silently skipped by the `fs.existsSync` checks.
- `test-server.mjs` refuses to start without a build: it exits `1` when `dist/index.html` is absent `[scripts/test-server.mjs:distDir]`. The server only answers files that resolve inside `dist/` (after `path.resolve` and a realpath prefix check) and are regular files `[scripts/test-server.mjs:filePath]`; traversal attempts get 403 and anything else is a 404.
- `verify-dist.mjs` accumulates all failures and exits once with code `1` at the end rather than failing fast `[scripts/verify-dist.mjs:failures]`, so a broken build reports every artifact problem in one run. Local references are filtered to exclude `http://`, `https://`, and `data:` URLs `[scripts/verify-dist.mjs:refs]`, and query strings/fragments are stripped before the existence check `[scripts/verify-dist.mjs:existsInsideDist]`.

## Side Effects

- `generate-sw.mjs` writes `dist/sw.js` with `fs.writeFileSync` `[scripts/generate-sw.mjs:fs.writeFileSync]` and logs the precached asset count and cache name to stdout `[scripts/generate-sw.mjs:console.log]`. When the manifest is absent it emits `console.warn('[SW Generator] Manifest not found at', manifestPath)` and returns without writing `[scripts/generate-sw.mjs:manifestPath]`.
- `patch-android.mjs` mutates files inside `node_modules` in place — `rollup/dist/native.js` `[scripts/patch-android.mjs:fs.writeFileSync]`, every matching `vite/dist/node/chunks/dep-*.js` `[scripts/patch-android.mjs:fs.writeFileSync]`, and `esbuild/lib/main.js` `[scripts/patch-android.mjs:fs.writeFileSync]` — and prints one log line per patch. On a non-Android host it prints the skip message and terminates the process with code `0` `[scripts/patch-android.mjs:process.exit]`.
- `test-server.mjs` binds a listening socket on `127.0.0.1:4173` `[scripts/test-server.mjs:server.listen]`, streams files from `dist/` to clients `[scripts/test-server.mjs:fs.createReadStream]`, sets `Access-Control-Allow-Origin: *` on successful file responses only (404 replies carry no CORS header) `[scripts/test-server.mjs:Access-Control-Allow-Origin]`, and adds `Service-Worker-Allowed: /` for `/sw.js` `[scripts/test-server.mjs:Service-Worker-Allowed]`. It also exits the process with code `1` when `dist/index.html` is missing `[scripts/test-server.mjs:process.exit]`.
- `verify-dist.mjs` reads `dist/index.html` and `dist/sw.js`, only checks that `dist/CNAME` exists (via `fs.existsSync`), writes a `dist verification FAILED` report to stderr followed by `process.exit(1)` when any check fails `[scripts/verify-dist.mjs:process.exit]`, and prints `dist verification PASSED` otherwise `[scripts/verify-dist.mjs:console.log]`. It creates and modifies no files.

## Verification

- Run: `pnpm test`
- Note: the suite includes `tests/sw.test.mjs`, which reads the generated `dist/sw.js` and asserts it exists, so a build (`pnpm run build`, which runs `generate-sw.mjs` and `verify-dist.mjs`) must complete first `[tests/sw.test.mjs:SW_PATH]`.
- `pnpm build` is the direct check of the generators: it runs `generate-sw.mjs`, then `verify-dist.mjs`, and the build fails if the service worker or the artifact checks are broken.
- `verify-dist.mjs` runs as the final step of `pnpm run build` and fails the build on artifact drift `[package.json:scripts.build]`.
