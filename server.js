// fourth space server for a plain Node host: serves the site and carries the sockets. The shared world (who is where, chat, weather)
// is realtime.js, which the Cloudflare build (cf/worker.js) uses too.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createWorld, roomKey, ROOM_ZONES, ROOM_LIMITS } from './realtime.js';

const PORT = process.env.PORT || 3333;
const MAX_CLIENTS = +process.env.MAX_CLIENTS || 400, MAX_PER_ZONE = +process.env.MAX_PER_ZONE || 80, MAX_PER_IP = +process.env.MAX_PER_IP || 40; // one address is often many people: a campus, an office, a mobile carrier
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean); // empty = same host only
const TRUST_PROXY = process.env.TRUST_PROXY === '1'; // behind a load balancer: read the visitor's address from x-forwarded-for
const ROOT = fileURLToPath(new URL('./public/', import.meta.url));
const THREE_JS = fileURLToPath(new URL('./node_modules/three/build/three.module.min.js', import.meta.url));
const THREE_JSM = fileURLToPath(new URL('./node_modules/three/examples/jsm/', import.meta.url)); // model loader + helpers, straight from the three package
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };
const SQUASH = new Set(['.html', '.js', '.css', '.svg', '.json', '.webmanifest', '.glb', '.txt']);

/* ---------- static files: cached in memory, gzipped once, revalidated by ETag ---------- */
const files = new Map(); // path on disk -> { mtime, body, gz, etag }
let csp = '';
async function load(file, edit) {
  const st = await stat(file); let f = files.get(file);
  if (!f || f.mtime !== st.mtimeMs) {
    let body = await readFile(file); if (edit) body = Buffer.from(edit(body.toString()));
    f = { mtime: st.mtimeMs, body, gz: SQUASH.has(extname(file)) ? gzipSync(body, { level: 9 }) : null, etag: `"${createHash('sha1').update(body).digest('base64url').slice(0, 20)}"` }; files.set(file, f);
  }
  return f;
}
// index.html: mark it as served by the real server, and allow exactly its one inline script (the import map) in the content policy
const indexEdit = (html) => {
  const im = html.match(/<script type="importmap">([\s\S]*?)<\/script>/), hash = im ? `'sha256-${createHash('sha256').update(im[1]).digest('base64')}'` : '';
  csp = `default-src 'self'; script-src 'self' ${hash}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src https://*.somafm.com; connect-src 'self' blob: data: ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`;
  return html.replace('<html lang="en">', '<html lang="en" data-full>');
};
function send(req, res, f, type, cache) {
  const h = { 'content-type': type, 'cache-control': cache, etag: f.etag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
  if (type.startsWith('text/html')) { h['content-security-policy'] = csp; h['permissions-policy'] = 'camera=(), microphone=(self), geolocation=()'; }
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end(); }
  const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || ''); if (gz) h['content-encoding'] = 'gzip';
  const body = gz ? f.gz : f.body; h['content-length'] = body.length; res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : body);
}
const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }); return res.end(); }
    let path = decodeURIComponent(req.url.split('?')[0]);
    if (path === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end('ok'); }
    const LONG = 'public, max-age=604800', FRESH = 'no-cache'; // FRESH: always asks, usually answered "not changed"
    if (path === '/vendor/three.module.min.js') return send(req, res, await load(THREE_JS), MIME['.js'], LONG);
    if (path.startsWith('/vendor/jsm/')) { const f = normalize(join(THREE_JSM, path.slice(12))); if (!f.startsWith(THREE_JSM) || extname(f) !== '.js') { res.writeHead(403); return res.end(); } return send(req, res, await load(f), MIME['.js'], LONG); }
    if (path === '/') path = '/index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    send(req, res, await load(file, path === '/index.html' ? indexEdit : null), MIME[extname(file)] || 'application/octet-stream', path.startsWith('/models/') || path.startsWith('/sfx/') ? LONG : FRESH);
  } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); }
});

/* ---------- realtime: the world itself lives in realtime.js. this is only the socket plumbing ---------- */
const world = createWorld({ maxClients: MAX_CLIENTS, maxPerZone: MAX_PER_ZONE, maxPerIp: MAX_PER_IP, weather: process.env.WEATHER });
// private rooms: /ws?room=KEY. each is a small world of its own, made when the first person walks in and gone when the last one leaves
const rooms = new Map(), MAX_ROOMS = +process.env.MAX_ROOMS || 500;
const keyOf = (req) => { const q = new URL(req.url, 'http://x').searchParams; return q.has('room') ? roomKey(q.get('room')) || false : null; }; // null: the city. false: a bad key
const worldOf = (req) => { const k = keyOf(req); return k === null ? world : k ? rooms.get(k) : null; };
const ipOf = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
const wss = new WebSocketServer({
  server, path: '/ws', maxPayload: 24 * 1024,
  verifyClient: ({ req, origin }, done) => { // only our own pages may open a socket, and nobody may open hundreds
    const host = req.headers.host, okOrigin = !origin || ORIGINS.includes(origin) || (!ORIGINS.length && host && new URL(origin).host === host);
    if (!okOrigin) return done(false, 403, 'forbidden');
    const k = keyOf(req); if (k === false) return done(false, 400, 'bad room key');
    const w = worldOf(req); if (w ? !w.canAccept(ipOf(req)) : rooms.size >= MAX_ROOMS) return done(false, 503, 'busy');
    done(true);
  },
});
wss.on('connection', (ws, req) => {
  const k = keyOf(req); let w = worldOf(req);
  if (!w) { w = createWorld({ zones: ROOM_ZONES, ...ROOM_LIMITS, maxPerIp: MAX_PER_IP, wxOf: world.wx }); rooms.set(k, w); w.start(); }
  const c = w.connect({ send: (m) => { if (ws.readyState === 1) ws.send(m); }, close: () => ws.terminate() }, ipOf(req));
  ws.on('message', (raw) => w.message(c, raw)); ws.on('error', () => {}); ws.on('pong', () => w.touch(c));
  ws.on('close', () => { w.close(c); if (w !== world && !w.clients.size) { w.stop(); rooms.delete(k); } });
});
world.start();
// A ping every 30 s. The browser answers it by itself, even for a background tab whose own timers have been slowed to a crawl,
// so a tab that is merely out of sight is never mistaken for one that is gone.
setInterval(() => { for (const c of wss.clients) if (c.readyState === 1) { try { c.ping(); } catch {} } }, 30000).unref();

server.listen(PORT, () => console.log(`fourth space → http://localhost:${PORT}`));
// a deploy or restart: stop taking visitors, tell the open tabs (they reconnect by themselves), then exit
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { for (const c of wss.clients) c.close(1001, 'restarting'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
