// fourth space on Cloudflare. The site's files are served by Cloudflare itself (dist/, built by tools/build-cf.mjs);
// this Worker only answers /ws and /healthz. The city lives in one Durable Object, so everybody shares one copy of it,
// and each private room (/ws?room=KEY) gets a Durable Object of its own.
// The world's logic is realtime.js, the same file the Node server uses.
import { DurableObject } from 'cloudflare:workers';
import { createWorld, roomKey, ROOM_ZONES, ROOM_LIMITS } from '../realtime.js';

export class World extends DurableObject {
  // One of these objects is the city. Every private room is another one, found by its key, so rooms do not share a server with each other.
  async fetch(req) {
    const env = this.env, room = new URL(req.url).searchParams.has('room');
    const w = (this.world ??= createWorld(room ? { zones: ROOM_ZONES, ...ROOM_LIMITS, maxPerIp: +env.MAX_PER_IP || 40, weather: env.WEATHER } : { maxClients: +env.MAX_CLIENTS || 400, maxPerZone: +env.MAX_PER_ZONE || 80, maxPerIp: +env.MAX_PER_IP || 40, weather: env.WEATHER }));
    const ip = req.headers.get('cf-connecting-ip') || '?';
    if (!w.canAccept(ip)) return new Response('busy', { status: 503 });
    const pair = new WebSocketPair(), client = pair[0], sock = pair[1]; sock.accept(); w.start();
    const c = w.connect({ send: (m) => { if (sock.readyState === 1) sock.send(m); }, close: () => { try { sock.close(1008, 'dropped'); } catch {} } }, ip);
    const end = () => { w.close(c); try { sock.close(); } catch {} if (!w.clients.size) w.stop(); }; // nobody left: stop the timers so the object can sleep
    sock.addEventListener('message', (ev) => { const d = ev.data; if (typeof d !== 'string' || d.length > 24 * 1024) { try { sock.close(1009, 'too big'); } catch {} return end(); } w.message(c, d); });
    sock.addEventListener('close', end); sock.addEventListener('error', end);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/healthz') return new Response('ok', { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
    if (u.pathname === '/ws') {
      if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return new Response('expected a websocket', { status: 426 });
      // only our own pages may open a socket
      const origin = req.headers.get('origin'), allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
      let ok = !origin || allowed.includes(origin); if (!ok && !allowed.length) { try { ok = new URL(origin).host === u.host; } catch {} }
      if (!ok) return new Response('forbidden', { status: 403 });
      let name = 'main'; if (u.searchParams.has('room')) { const k = roomKey(u.searchParams.get('room')); if (!k) return new Response('bad room key', { status: 400 }); name = 'room:' + k; }
      return env.WORLD.get(env.WORLD.idFromName(name)).fetch(req);
    }
    return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } });
  },
};
