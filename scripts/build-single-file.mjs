// Inline the production build into one self-contained HTML file that can be
// opened directly from Finder (no server, works on file://).
// usage: node scripts/build-single-file.mjs
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

const html = await readFile(path.join(dist, 'index.html'), 'utf8');

const jsHref = html.match(/<script type="module"[^>]*src="([^"]+)"/)?.[1];
const cssHref = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"/)?.[1];
if (!jsHref || !cssHref) throw new Error('unexpected dist/index.html shape');

const strip = (href) => path.join(dist, href.replace(/^\//, ''));
let js = await readFile(strip(jsHref), 'utf8');
const css = await readFile(strip(cssHref), 'utf8');

// The gesture runtime is a separate chunk and cannot be fetched from file://.
// Fail fast instead of a network error; the UI hides gestures in this build.
js = js.replace(/import\("\.\/vision_bundle-[^"]+"\)/g, 'Promise.reject(new Error("gestures-disabled"))');

// optional args: <photoDir> <outFile>
const photoDirArg = process.argv[2];
const outArg = process.argv[3];

const photoDir = photoDirArg ? path.resolve(photoDirArg) : path.join(root, 'public', 'photos');
const photoFiles = (await readdir(photoDir))
  .filter((f) => /\.jpe?g$/i.test(f))
  .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

const dataUrls = [];
for (const file of photoFiles) {
  const buf = await readFile(path.join(photoDir, file));
  dataUrls.push(`data:image/jpeg;base64,${buf.toString('base64')}`);
}

const safe = (code) => code.split('</script').join('<\\/script');

const injected =
  `<script>window.__PHOTOS__=${JSON.stringify(dataUrls)};` +
  `window.__SINGLE_FILE__=true;</script>\n` +
  `<script type="module">${safe(js)}</script>`;

// NOTE: replacements must be functions — the bundle contains `$&` sequences
// that String.replace would otherwise expand into the matched tag.
const out = html
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace(/<script type="module"[^>]*><\/script>/, () => injected);

const target = outArg ? path.resolve(outArg) : path.join(root, '圣诞树.html');
await writeFile(target, out, 'utf8');
console.log(`wrote ${path.relative(root, target)} (${(Buffer.byteLength(out) / 1024 / 1024).toFixed(2)} MB, ${photoFiles.length} photos)`);
