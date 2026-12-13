// The shared world: who is in which place, what they last said about themselves, recent chat, the clock and the weather.
// One client per zone is "host" and simulates that zone's npcs; this only relays and keeps recent chat.
// Everything a client sends is checked and rebuilt field by field before it is stored or passed on.
// No network code in here. server.js (Node) and cf/worker.js (Cloudflare) each hand it sockets: anything with send(text) and close().
export const ZONE_IDS = ['street', 'cafe', 'library', 'cowork', 'tea', 'sky'];
// A private room is a world of its own with one place in it. Its key is six characters, look-alikes left out.
export const ROOM_ZONES = ['room'], ROOM_LIMITS = { maxClients: 24, maxPerZone: 16, voice: true }; // voice: people in a room may call each other
export const roomKey = (v) => (typeof v === 'string' && /^[A-HJKMNP-Z2-9]{6}$/.test(v) ? v : null);
const KINDS = ['clear', 'cloudy', 'rain', 'storm'], NEXT = { clear: [0.6, 0.3, 0.1, 0], cloudy: [0.3, 0.4, 0.25, 0.05], rain: [0, 0.4, 0.45, 0.15], storm: [0, 0.3, 0.6, 0.1] };
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202f]/g, ' ').slice(0, n);
const num = (v, lo, hi, d = 0) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d), int = (v, lo, hi, d = 0) => Math.round(num(v, lo, hi, d));
// one entity's state, rebuilt from scratch: only known fields, each forced to its type and range
function tidy(s, isBot) {
  if (!s || typeof s.id !== 'string' || !/^[a-z0-9]{2,16}$/i.test(s.id)) return null;
  const o = { id: s.id, n: clean(s.n, 14).trim() || 'guest', l: Array.isArray(s.l) ? s.l.slice(0, 8).map((v) => int(v, -1, 99)) : [], x: num(s.x, -60, 120), z: num(s.z, -60, 120), r: num(s.r, -7, 7), s: int(s.s, -1, 400, -1), ty: s.ty ? 1 : 0, sp: s.sp ? 1 : 0, c: s.c ? 1 : 0, d: int(s.d, 0, 15), b: isBot ? 1 : 0, v: isBot ? 0 : int(s.v, 0, 2), mu: clean(s.mu, 30), po: Array.isArray(s.po) ? [s.po[0] === 'break' ? 'break' : 'focus', num(s.po[1], 0, 4e12)] : 0 };
  if (Number.isFinite(s.t)) o.t = int(s.t, 0, 4e12); // the sender's own clock when it reported this. others use it to space the walk evenly
  if (Array.isArray(s.pf)) o.pf = [int(s.pf[0], 0, 9), clean(s.pf[1], 28), clean(s.pf[2], 40), Array.isArray(s.pf[3]) ? s.pf[3].slice(0, 3).map((v) => clean(v, 16)) : ['', '', '']];
  return o;
}

export function createWorld({ zones: ids = ZONE_IDS, maxClients = 400, maxPerZone = 80, maxPerIp = 40, weather, wxOf, voice = false } = {}) { // wxOf: take the weather from another world instead of fetching it again
  const clients = new Set(), perIp = new Map(); // a client: { sock, ip, zone, pid, key, name, lastChat, lastGift, seen, tokens, rtc }
  const zones = new Map(ids.map((id) => [id, { ents: new Map(), host: null, chat: [], out: new Map() }])); // ents: id -> { owner, state }. out: id -> { owner, s }, changes waiting to go out
  const tell = (c, m) => { try { c.sock.send(m); } catch {} };
  const inZone = (z) => [...clients].filter((c) => c.zone === z);
  const cast = (z, msg, except) => { const m = JSON.stringify(msg); for (const c of clients) if (c.zone === z && c !== except) tell(c, m); };
  function leaveZone(c) {
    const z = zones.get(c.zone); if (!z) return;
    const ids = []; for (const [id, e] of z.ents) if (e.owner === c) { z.ents.delete(id); z.out.delete(id); ids.push(id); }
    const zid = c.zone; c.zone = null;
    if (ids.length) cast(zid, { t: 'leave', ids });
    if (z.host === c) { z.host = inZone(zid)[0] || null; if (z.host) tell(z.host, JSON.stringify({ t: 'host', z: zid })); }
  }

  // The world is shared: everyone gets the server clock (clients turn it into BGC time) and the same weather.
  // Weather is the real sky over BGC from open-meteo.com (no key). If that fails, or weather is 'sim', it is simulated.
  // weather = clear|cloudy|rain|storm pins it, handy for demos.
  let wx = { k: 'clear', temp: 29, real: false };
  const simStep = (k) => { let r = Math.random(); for (let i = 0; i < 4; i++) { r -= NEXT[k][i]; if (r <= 0) return KINDS[i]; } return k; };
  async function pullWeather() {
    if (wxOf) return;
    if (KINDS.includes(weather)) return void (wx = { k: weather, temp: 28, real: false });
    if (weather !== 'sim') {
      try {
        const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=14.5507&longitude=121.0494&current=weather_code,temperature_2m', { signal: AbortSignal.timeout(8000), cf: { cacheTtl: 600, cacheEverything: true } }); // on Cloudflare the answer is cached, so a thousand rooms do not mean a thousand lookups
        const c = (await r.json()).current, code = c.weather_code;
        return void (wx = { k: code >= 95 ? 'storm' : code >= 51 ? 'rain' : code >= 2 ? 'cloudy' : 'clear', temp: Math.round(c.temperature_2m), real: true });
      } catch {}
    }
    wx = { k: simStep(wx.k), temp: wx.temp, real: false };
  }
  // people only: npcs are not counted as anyone being there
  const worldMsg = () => { const c = {}; for (const [id, z] of zones) { let n = 0; for (const e of z.ents.values()) if (!e.state.b) n++; c[id] = n; } return JSON.stringify({ t: 'pop', c, now: Date.now(), wx: wxOf ? wxOf() : wx }); };

  function connect(sock, ip) {
    const c = { sock, ip, zone: null, pid: null, key: null, name: '?', lastChat: 0, lastGift: 0, seen: Date.now(), tokens: 60, rtc: 400 };
    clients.add(c); perIp.set(ip, (perIp.get(ip) || 0) + 1); tell(c, worldMsg()); return c;
  }
  function close(c) { // the socket is gone
    if (!clients.delete(c)) return; leaveZone(c);
    const n = (perIp.get(c.ip) || 1) - 1; if (n > 0) perIp.set(c.ip, n); else perIp.delete(c.ip);
  }
  const drop = (c) => { try { c.sock.close(); } catch {} close(c); }; // we hang up on them
  function message(c, raw) {
    const now = Date.now(), el = (now - c.seen) / 1000; c.seen = now; c.tokens = Math.min(60, c.tokens + el * 30); c.rtc = Math.min(400, c.rtc + el * 80);
    let m; try { m = JSON.parse(raw); } catch { m = null; }
    // Two allowances. Everyday traffic: about 30 messages a second, bursts to 60 (a normal client sends ~10). Voice handshakes have their
    // own, larger one: joining a call of eight sends a hundred or more small messages in a second or two, and losing any of them, or
    // being hung up on for them, is a call that never connects.
    if (m && m.t === 'rtc') { if (--c.rtc < -400) return drop(c); if (c.rtc < 0) return; }
    else { if (--c.tokens < -120) return drop(c); if (c.tokens < 0) return; }
    if (!m || typeof m !== 'object' || m.t === 'hb') return;
    if (m.t === 'zone') {
      if (!zones.has(m.z)) return; const z = zones.get(m.z);
      // Someone coming back on a new socket (wifi to mobile data, a laptop lid, a tunnel) while we still hold their old one, which has not
      // noticed it is dead. They prove who they are with the key their first socket gave us; the old socket is closed and, if they are
      // back in the same place, they carry on as the same person: nobody sees them leave, and nothing they send is refused as "not yours".
      const id = typeof m.id === 'string' && /^[a-z0-9]{2,16}$/i.test(m.id) ? m.id : null, key = typeof m.k === 'string' && /^[A-Za-z0-9_-]{12,40}$/.test(m.k) ? m.k : null;
      let old = null; if (id && key && !c.pid) for (const o of clients) if (o !== c && o.pid === id && o.key === key) old = o;
      if (key && !c.key) c.key = key;
      if (c.zone !== m.z && inZone(m.z).length - (old && old.zone === m.z ? 1 : 0) >= maxPerZone) { leaveZone(c); return tell(c, JSON.stringify({ t: 'full', z: m.z })); } // the place is full: they are told, and play it with local npcs
      leaveZone(c);
      if (old) { const e = old.zone === m.z ? z.ents.get(id) : null; if (e && e.owner === old) { e.owner = c; c.pid = id; c.name = old.name; } drop(old); }
      c.zone = m.z; const host = !z.host; if (host) z.host = c;
      return tell(c, JSON.stringify({ t: 'zone', z: m.z, host, ents: [...z.ents.values()].map((e) => e.state), chat: z.chat }));
    }
    const z = zones.get(c.zone); if (!z) return;
    if (m.t === 's' && Array.isArray(m.e)) {
      let mine = 0; for (const e of z.ents.values()) if (e.owner === c) mine++;
      for (const raw1 of m.e.slice(0, 16)) {
        const isBot = !!(raw1 && raw1.b), s = tidy(raw1, isBot); if (!s) continue;
        const cur = z.ents.get(s.id); if ((cur && cur.owner !== c) || (isBot && c !== z.host)) continue;
        if (!cur && mine >= 14) continue; // one person and at most a dozen npcs per connection
        if (!isBot) { if (c.pid && c.pid !== s.id) continue; c.pid = s.id; c.name = s.n; } // one player per connection
        if (!cur) mine++;
        const state = { ...(cur ? cur.state : {}), ...s }; if (!s.pf && cur && cur.state.pf) state.pf = cur.state.pf;
        z.ents.set(s.id, { owner: c, state }); const w = z.out.get(s.id); z.out.set(s.id, { owner: c, s: w ? { ...w.s, ...s } : s });
      }
    } else if (m.t === 'rm' && Array.isArray(m.ids)) {
      const ids = m.ids.slice(0, 16).filter((id) => z.ents.get(id)?.owner === c && id !== c.pid); ids.forEach((id) => { z.ents.delete(id); z.out.delete(id); });
      if (ids.length) cast(c.zone, { t: 'leave', ids }, c);
    } else if (m.t === 'chat') {
      const x = clean(m.x, 120).trim(); if (!x || !c.pid || now - c.lastChat < 600) return; c.lastChat = now;
      const line = { t: 'chat', id: c.pid, n: c.name, x }; z.chat.push({ n: c.name, x }); if (z.chat.length > 30) z.chat.shift();
      cast(c.zone, line, c);
    } else if (m.t === 'em') { const e = z.ents.get(m.id); if (e && e.owner === c) cast(c.zone, { t: 'em', id: e.state.id, e: clean(m.e, 4) }, c); }
    else if (m.t === 'rtc') { // a voice handshake for one other person in the same place. passed on, never kept. the sound itself does not come through here
      if (!voice || !c.pid || typeof m.to !== 'string') return; const e = z.ents.get(m.to), d = m.d; if (!e || e.state.b || e.owner === c || !d || typeof d !== 'object') return;
      const o = { k: ['offer', 'answer', 'ice', 'bye'].find((k) => k === d.k) }; if (!o.k) return;
      if (o.k === 'offer' || o.k === 'answer') { if (typeof d.sdp !== 'string' || d.sdp.length > 12000) return; o.sdp = d.sdp; }
      if (o.k === 'ice') { const ic = d.c; if (!ic || typeof ic.candidate !== 'string' || ic.candidate.length > 600) return; o.c = { candidate: ic.candidate, sdpMid: ic.sdpMid == null ? null : String(ic.sdpMid).slice(0, 16), sdpMLineIndex: Number.isInteger(ic.sdpMLineIndex) ? ic.sdpMLineIndex : null }; }
      tell(e.owner, JSON.stringify({ t: 'rtc', from: c.pid, d: o }));
    }
    else if (m.t === 'gift') { if (now - c.lastGift < 3000 || !z.ents.has(m.to)) return; c.lastGift = now; cast(c.zone, { t: 'gift', to: clean(m.to, 16), d: int(m.d, 0, 15), from: c.name }, c); }
  }

  // Movement is not relayed message by message. Each place collects what changed and, twenty times a second, sends everyone there one
  // message, built once. Forty people in a café is then at most 20 messages a second each, not 400. Nobody is sent a batch made only of their own.
  function flush() {
    for (const [zid, z] of zones) {
      if (!z.out.size) continue; const owners = new Set(), e = []; for (const w of z.out.values()) { owners.add(w.owner); e.push(w.s); } z.out.clear();
      const m = JSON.stringify({ t: 's', e }), only = owners.size === 1 ? owners.values().next().value : null;
      for (const c of clients) if (c.zone === zid && c !== only) tell(c, m);
    }
  }
  const pop = () => { const m = worldMsg(); for (const c of clients) tell(c, m); }; // clock, weather, how many people are in each place
  // Vanished tabs: nothing heard for 6 minutes → gone, so no ghost sits at a table forever. It is that long on purpose: a tab left in the
  // background is the normal way to use this, and browsers let such a tab run its timers as rarely as once a minute, or not at all for a while.
  const reap = () => { const now = Date.now(); for (const c of [...clients]) if (now - c.seen > 360000) drop(c); };
  const touch = (c) => { c.seen = Date.now(); }; // the host heard from them some other way (a websocket pong)
  // the timers, the same on every host: start() when there is someone to serve, stop() when there is not
  let timers = null;
  function start() { if (timers) return; pullWeather(); timers = [setInterval(flush, 50), setInterval(pop, 2500), setInterval(reap, 20000), setInterval(pullWeather, 10 * 60 * 1000)]; }
  function stop() { if (!timers) return; timers.forEach(clearInterval); timers = null; }
  return { clients, wx: () => wx, canAccept: (ip) => clients.size < maxClients && (perIp.get(ip) || 0) < maxPerIp, connect, message, close, touch, start, stop };
}
