import WebSocket from 'ws';
const URL = process.env.URL || 'ws://localhost:3333/ws', sleep = (ms) => new Promise((r) => setTimeout(r, ms)), K = 'secretKEY12345678';
const open = () => new Promise((res, rej) => { const s = new WebSocket(URL, { headers: { origin: URL.replace(/^ws/, 'http').replace(/\/ws.*/, '') } }); s.got = []; s.on('message', (d) => s.got.push(JSON.parse(d))); s.on('open', () => res(s)); s.on('error', rej); });
const st = (id, x) => ({ t: 's', e: [{ id, n: 'ann', l: [1, 0, 0, 0, 0, 0], x, z: 5, r: 0, s: -1, d: 0, t: Date.now() % 1e9, pf: [0, '', '', ['', '', '']] }] });
const j = (s, o) => s.send(JSON.stringify(o));
const b = await open(); j(b, { t: 'zone', z: 'library', id: 'pwatcher1', k: 'watcherKEY123456' }); await sleep(200);
const a1 = await open(); j(a1, { t: 'zone', z: 'library', id: 'ptestaaa1', k: K }); j(a1, st('ptestaaa1', 3)); await sleep(400);
a1._socket.pause();
const a2 = await open(); const n0 = b.got.length; j(a2, { t: 'zone', z: 'library', id: 'ptestaaa1', k: K }); await sleep(100);
for (let i = 0; i < 6; i++) { j(a2, st('ptestaaa1', 10 + i)); await sleep(110); }
const after = b.got.slice(n0), seen = after.filter((m) => m.t === 's').flatMap((m) => m.e).filter((e) => e.id === 'ptestaaa1');
console.log('1 same key, same place → observer saw x =', seen.map((e) => e.x).join(','), '| has t:', typeof seen[0]?.t, '| saw them "leave":', after.some((m) => m.t === 'leave'));
const evil = await open(); j(evil, { t: 'zone', z: 'library', id: 'ptestaaa1', k: 'wrongKEY12345678' }); await sleep(100); const n1 = b.got.length;
j(evil, st('ptestaaa1', 99)); await sleep(300);
console.log('2 stranger with the id but not the key moved them:', b.got.slice(n1).filter((m) => m.t === 's').flatMap((m) => m.e).some((e) => e.x === 99), '| a2 still open:', a2.readyState === 1);
// coming back in a different place: the old one is told they left
const a3 = await open(); const n2 = b.got.length; j(a3, { t: 'zone', z: 'cafe', id: 'ptestaaa1', k: K }); await sleep(300);
console.log('3 same key, other place → library saw leave:', b.got.slice(n2).some((m) => m.t === 'leave' && m.ids.includes('ptestaaa1')), '| a2 closed by server:', a2.readyState !== 1);
// voice handshakes: 300 in a burst must not get anyone hung up on; ordinary flood still does
const r = await open(); for (let i = 0; i < 300; i++) j(r, { t: 'rtc', to: 'x', d: { k: 'ice' } }); await sleep(300); console.log('4 after 300 rtc messages still connected:', r.readyState === 1);
const fl = await open(); for (let i = 0; i < 400; i++) j(fl, { t: 'chat', x: 'spam' }); await sleep(300); console.log('5 after 400 chat messages dropped:', fl.readyState !== 1);
// 30 sockets from one address get in
const many = []; let refused = 0; for (let i = 0; i < 30; i++) { try { many.push(await open()); } catch { refused++; } } console.log('6 of 30 more sockets from one address, refused:', refused);
process.exit(0);
