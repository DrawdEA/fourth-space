// Builds dist/: the site as plain files for Cloudflare to serve. Same result as what server.js sends from a Node host:
// index.html marked as "served by the real server", three.js copied in from the package, and the same headers (in dist/_headers).
//   node tools/build-cf.mjs && npx wrangler deploy
import { cpSync, rmSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'dist'), three = join(root, 'node_modules/three');
rmSync(out, { recursive: true, force: true }); cpSync(join(root, 'public'), out, { recursive: true });
mkdirSync(join(out, 'vendor/jsm/loaders'), { recursive: true }); mkdirSync(join(out, 'vendor/jsm/utils'), { recursive: true });
cpSync(join(three, 'build/three.module.min.js'), join(out, 'vendor/three.module.min.js'));
for (const f of ['loaders/GLTFLoader.js', 'utils/SkeletonUtils.js', 'utils/BufferGeometryUtils.js']) cpSync(join(three, 'examples/jsm', f), join(out, 'vendor/jsm', f)); // the only parts of three's extras the game imports

// One release = one folder. The page names its scripts and stylesheet under /v/<hash of them all>/, and the scripts import each other
// by relative path, so they always come from the same release. Without this a browser (or Cloudflare's edge, for the minute after a
// deploy) can pair the new page with an old script, and the page that waits for that script to say "ready" waits forever.
// The unversioned copies stay too, for a page from the previous release that is still open somewhere.
const js = readdirSync(join(out, 'js')).sort(), ver = createHash('sha256'); for (const f of js) ver.update(readFileSync(join(out, 'js', f))); ver.update(readFileSync(join(out, 'style.css')));
const V = 'v/' + ver.digest('hex').slice(0, 12); mkdirSync(join(out, V), { recursive: true }); cpSync(join(out, 'js'), join(out, V, 'js'), { recursive: true }); cpSync(join(out, 'style.css'), join(out, V, 'style.css'));
let html = readFileSync(join(out, 'index.html'), 'utf8').replaceAll('href="js/', `href="/${V}/js/`).replaceAll('src="js/', `src="/${V}/js/`).replace('href="style.css"', `href="/${V}/style.css"`);
const im = html.match(/<script type="importmap">([\s\S]*?)<\/script>/), hash = im ? `'sha256-${createHash('sha256').update(im[1]).digest('base64')}'` : '';
writeFileSync(join(out, 'index.html'), html.replace('<html lang="en">', '<html lang="en" data-full>'));
if (html.includes('"js/') || !html.includes(`/${V}/js/game.js`)) throw new Error('index.html still points at unversioned scripts');
const csp = `default-src 'self'; script-src 'self' ${hash}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src https://*.somafm.com; connect-src 'self' blob: data: ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`;
const page = `  Content-Security-Policy: ${csp}\n  Permissions-Policy: camera=(), microphone=(self), geolocation=()\n`, LONG = '  Cache-Control: public, max-age=604800\n';
writeFileSync(join(out, '_headers'), `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n\n/\n${page}\n/index.html\n${page}\n/models/*\n${LONG}\n/sfx/*\n${LONG}\n/vendor/*\n${LONG}\n/v/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
console.log('dist/ ready');
