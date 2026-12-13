// The trailer, shot by shot. One camera window (the hero, "eddy") and seven more browsers as the other people, all real clients of
// the local server, all on one virtual clock. Each shot writes its frames to its own folder; trcut.sh joins them.
// usage: node trailer.mjs OUT [shot,shot…]
import { launch, open, run, settle, recorder, sleep, FPS } from './trlib.mjs';
const OUT = process.argv[2], ONLY = process.argv[3] ? process.argv[3].split(',') : null, want = (n) => !ONLY || ONLY.includes(n);
const BAR = (60 / 66) * 4 * FPS, cut = (k) => Math.round(k * BAR), bars = (a, b) => cut(b) - cut(a); // the music is 66 bpm: cuts land on bar lines

const HERO = { name: 'eddy', st: 2, ins: '', doing: 'shipping v2', devs: ['macbook', '', 'iphone'], look: [1, 0, 0, 5, 9, 11] };
const CAST = [
  { name: 'maya', st: 0, ins: '', doing: 'thesis ch. 3', devs: ['macbook', 'ipad', ''], look: [1, 0, 3, 0, 9, 0] },
  { name: 'sam', st: 1, ins: '', doing: 'client deck', devs: ['thinkpad', '', ''], look: [3, 0, 2, 5, 9, 6] },
  { name: 'bea', st: 3, ins: '', doing: 'storyboards', devs: ['', 'ipad', 'iphone'], look: [0, 3, 9, 3, 9, 2] },
  { name: 'carlo', st: 2, ins: '', doing: 'side project', devs: ['framework', '', ''], look: [2, 1, 4, 1, 9, 8] },
  { name: 'nina', st: 0, ins: '', doing: 'bar review', devs: ['xps', '', ''], look: [4, 0, 6, 2, 9, 4] },
  { name: 'tin', st: 4, ins: '', doing: 'reading', devs: ['', 'kindle', 'pixel'], look: [1, 5, 7, 0, 9, 1] },
  { name: 'andre', st: 1, ins: '', doing: 'code review', devs: ['macbook', '', ''], look: [3, 0, 1, 5, 9, 9] },
];

const b = await launch({ mic: true }), q = 'h=10&wx=clear&bots=0';
const cam = await open(b, { q: q + '&q=0', who: HERO, tag: 'eddy', keep: { tasks: [{ t: 'reply to the client', done: true }, { t: 'fix the login bug', done: false }, { t: 'write the changelog', done: false }] } }), act = [];
for (const c of CAST) act.push(await open(b, { w: 480, h: 320, q: q + '&q=3', who: c, nodraw: true, tag: c.name }));
const all = [cam, ...act], P = Object.fromEntries(all.map((p) => [p.tag, p]));
await settle(all, 4, 30);
for (const p of all) await p.evaluate((name, music) => { const n = document.querySelector('#j-name'); n.value = name; n.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#j-music').checked = music; document.querySelector('#j-go').click(); }, p.tag, p === cam);
await settle(all, 2);

// helpers inside every window
for (const p of all) await p.evaluate(async () => {
  const eng = await import('/js/engine.js'), st = await import('/js/state.js'), G = ts.G, R = (a, b) => a + Math.random() * (b - a);
  // the microphone here is a hum we make ourselves (the test browser's own fake one is a short beep a second), switched on for whoever the shot says is talking. it still travels to the others as a real call
  navigator.mediaDevices.getUserMedia = async () => { const ac = new AudioContext(), o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), d = ac.createMediaStreamDestination(); o.type = 'sawtooth'; o.frequency.value = 150; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7; g.gain.value = 0; o.connect(f).connect(g).connect(d); o.start(); window.__voiceGain = g; return d.stream; };
  const tr = (window.tr = {
    cine: null, hours: null, auto: true, route: null, ri: 0, nb: 0, ns: 0,
    zone(z) { if (G.zone.id !== z) ts.enterZone(z); },
    at(x, z, rot) { const me = G.me; if (me.seat) me.stand(); me.path = null; me.onArrive = null; me.x = x; me.z = z; if (rot != null) me.rot = rot; tr.route = null; },
    sit(i) { const me = G.me; if (me.seat) me.stand(); me.path = null; me.onArrive = null; tr.route = null; me.sit(G.zone.seats[i]); },
    walkSit(i) { const me = G.me, s = G.zone.seats[i]; me.walkTo(s.ap.x, s.ap.z, () => ts.doSit(s)); },
    cup(d) { const me = G.me; me.cup = d >= 0; if (d >= 0) { me.drink = d; me.level = 6; } },
    walk(x, z) { tr.route = null; G.me.walkTo(x, z); },
    stroll(pts, i = 0) { tr.route = pts; tr.ri = i; },
    say(t) { G.act.chat(t); }, emo(c) { G.act.emote(c); },
    gift(name) { const e = [...G.ents.values()].find((e) => e.name === name); if (e) G.act.gift(e); return !!e; },
    light(h, wx) { st.world.hourFix = h; tr.hours = null; if (wx) ts.Q.set('wx', wx); eng.applyLight(); },
    hold(x, z, m) { tr.cine = { x0: x, z0: z, m0: m, x1: x, z1: z, m1: m, t0: G.now, dur: 1 }; },
    move(c) { tr.cine = { ...c, t0: G.now }; },
    talk(on) { if (window.__voiceGain) window.__voiceGain.gain.value = on ? 0.9 : 0; },
    who() { return [...G.ents.values()].map((e) => `${e.name}${e.kind === 'me' ? '*' : ''}${e.seat ? '#' + e.seat.id : ''}`).join(' '); },
  });
  window.__pre = (t, dt) => {
    const me = G.me; if (!me) return; const now = G.now;
    const c = tr.cine; if (c) { const k = Math.min(1, Math.max(0, (now - c.t0) / c.dur)), e = c.ease ? k * k * (3 - 2 * k) : k, zoom = c.m0 + (c.m1 - c.m0) * e; G.cine = c.follow ? { x: me.x + (c.lead || 0), z: me.z, zoom } : { x: c.x0 + (c.x1 - c.x0) * e, z: c.z0 + (c.z1 - c.z0) * e, zoom }; } else G.cine = null;
    const hr = tr.hours; if (hr) { const k = Math.min(1, Math.max(0, (now - hr.t0) / hr.dur)); st.world.hourFix = hr.h0 + (hr.h1 - hr.h0) * k; eng.applyLight(); }
    if (me.seat && tr.auto) { // sitting people work: bursts of typing, a sip now and then
      if (now > tr.nb) { me.typingUntil = now + R(0.7, 2.4); tr.nb = me.typingUntil + R(0.3, 1.6); }
      if (me.cup && now > tr.ns) { if (tr.ns) me.sipUntil = now + 1.5; tr.ns = now + R(5, 12); }
    }
    if (me.seat && !window.__nodraw && now < me.typingUntil && me.pk && me.pk !== 'phone' && Math.random() < dt * 8) { const [x, y, z] = me.devPos(); eng.puff(x, y, z, me.screen); }
    if (tr.route && !me.seat && !me.path) { const w = tr.route[tr.ri++ % tr.route.length]; me.walkTo(w[0], w[1]); }
  };
});

// the camera window: what of the interface shows, and the words on top
await cam.addStyleTag({ content: `
  #tr{position:fixed;inset:0;z-index:999;pointer-events:none;color:#fff3e4;font-family:Nunito,system-ui,sans-serif}
  #tr .scrim{position:absolute;inset:0;opacity:0;transition:opacity .9s}
  #tr.card .scrim{opacity:1;background:radial-gradient(ellipse 46% 42% at 50% 48%,#140d0ab8,#140d0a00 100%)}
  #tr.card.dim .scrim{background:radial-gradient(ellipse 60% 55% at 50% 48%,#140d0ad0,#140d0a80 75%,#140d0a66)}
  #tr .cap{position:absolute;left:0;right:0;top:52px;text-align:center;font:600 48px/1.1 Fraunces,serif;letter-spacing:-.01em;opacity:0}
  #tr .cap span{display:inline-block;background:rgba(43,29,22,.92);border-radius:30px;padding:17px 44px 23px;box-shadow:0 10px 34px #0005}
  #tr .cap.on{animation:tr-in .6s cubic-bezier(.2,.7,.2,1) forwards}
  #tr .mid{position:absolute;left:0;right:0;top:50%;transform:translateY(-54%);text-align:center}
  #tr .mid h1{margin:0;font:600 168px/1 Fraunces,serif;letter-spacing:-.02em;text-shadow:0 4px 40px #000b;opacity:0}
  #tr .mid h1 i{font-style:normal;color:#f0975c}
  #tr .mid p{margin:26px 0 0;font:700 38px/1.3 Nunito,sans-serif;text-shadow:0 2px 18px #000c;opacity:0}
  #tr .mid p.url{margin-top:44px;font-size:34px;color:#1b1310;text-shadow:none}
  #tr .mid p.url span{display:inline-block;background:#f0975c;border-radius:999px;padding:14px 34px}
  #tr .mid.on h1{animation:tr-in .9s cubic-bezier(.2,.7,.2,1) forwards}
  #tr .mid.on p{animation:tr-in .8s .55s cubic-bezier(.2,.7,.2,1) forwards}
  #tr .mid.on p.url{animation-delay:1.2s}
  #tr .mid.off{animation:tr-out .7s ease forwards}
  @keyframes tr-in{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
  @keyframes tr-out{to{opacity:0}}
  body.noui #ui{opacity:0!important}
  body.notags #labels .tag{display:none!important}
  body.nodoors #labels .door{display:none!important}
` });
await cam.evaluate(() => { const d = document.createElement('div'); d.id = 'tr'; d.innerHTML = '<div class="scrim"></div><div class="cap"></div><div class="mid"></div>'; document.body.appendChild(d); });
const look = (cls) => cam.evaluate((cls) => { document.body.className = cls; }, cls); // 'noui', 'noui notags', ''
const words = (text) => cam.evaluate((text) => { const t = document.querySelector('#tr'), c = t.querySelector('.cap'), m = t.querySelector('.mid'); m.className = 'mid'; m.innerHTML = ''; c.className = 'cap'; c.innerHTML = text ? '<span></span>' : ''; if (text) c.firstChild.textContent = text; t.className = ''; void c.offsetWidth; if (text) c.className = 'cap on'; }, text);
const card = (html, dim) => cam.evaluate((html, dim) => { const t = document.querySelector('#tr'), c = t.querySelector('.cap'), m = t.querySelector('.mid'); c.className = 'cap'; c.textContent = ''; m.className = 'mid'; m.innerHTML = html; t.className = dim ? 'card dim' : 'card'; void m.offsetWidth; m.className = 'mid on'; }, html, dim);
const cardOff = () => cam.evaluate(() => { const t = document.querySelector('#tr'); t.querySelector('.mid').className = 'mid off'; t.className = ''; });

const each = (fn, ...a) => Promise.all(all.map((p) => p.evaluate(fn, ...a)));
const on = (name, fn, ...a) => P[name].evaluate(fn, ...a);
// put everyone somewhere. spec: name -> { sit, cup } or { at: [x, z, rot] } or { stroll: [[x, z]…], from }
async function place(zone, h, wx, spec) {
  await each((zone) => tr.zone(zone), zone); await settle(all, 0.8);
  await each((h, wx) => { tr.light(h, wx); const me = ts.G.me; if (me.seat) me.stand(); }, h, wx); await settle(all, 0.8);
  for (const p of all) { const s = spec[p.tag]; if (!s) throw new Error(`no place for ${p.tag} in ${zone}`);
    await p.evaluate((s) => { tr.auto = s.auto !== false; if (s.sit != null) tr.sit(s.sit); else if (s.at) tr.at(...s.at); if (s.stroll) { tr.at(...s.stroll[s.from || 0]); tr.stroll(s.stroll, (s.from || 0) + 1); } tr.cup(s.cup ?? -1); }, s); }
  await settle(all, 2.5);
}
async function film(name, frames, events = {}) {
  const shoot = recorder(cam, `${OUT}/${name}`), t = Date.now(), ev = {}; for (const k in events) ev[Math.round(k * (FPS / 30))] = events[k]; // events are written in thirtieths of a second
  await run(all, frames, async (i) => { if (ev[i]) await ev[i](); await sleep(6); await shoot(); });
  console.log(name, frames, 'frames', ((Date.now() - t) / frames).toFixed(0), 'ms each', '|', await cam.evaluate(() => tr.who()));
}

const WALKS = { // loops along the pavement
  a: [[6, 7.8], [15, 8.4], [24, 7.6], [33, 8.2], [24, 6.2], [14, 6]], b: [[34, 6], [26, 5.2], [18, 6.4], [9, 5.4], [18, 8.6], [28, 8.4]],
  c: [[12, 4.4], [20, 3.4], [29, 4.2], [20, 5.4]], d: [[30, 7.4], [22, 8.8], [13, 7.6], [22, 6.6]],
};

/* 1 · dawn. the street wakes up, the name comes in */
if (want('s1')) {
  await look('noui notags');
  await place('street', 4.75, 'clear', { eddy: { stroll: WALKS.a, from: 1 }, maya: { stroll: WALKS.b, from: 0 }, sam: { stroll: WALKS.c, from: 0 }, bea: { sit: 4, cup: 0 }, carlo: { stroll: WALKS.d, from: 0 }, nina: { stroll: WALKS.a, from: 4 }, tin: { sit: 6 }, andre: { stroll: WALKS.b, from: 3 } });
  await cam.evaluate(() => tr.hold(13, 6.5, 1.32)); await settle(all, 3);
  const n = bars(0, 2);
  await cam.evaluate((d) => { tr.move({ x0: 13, z0: 6.5, m0: 1.32, x1: 23, z1: 6.5, m1: 1.14, dur: d, ease: true }); tr.hours = { h0: 4.75, h1: 7.2, t0: ts.G.now, dur: d * 0.94 }; }, n / FPS);
  await film('s1', n, { 40: () => card('<h1>fourth<i>·</i>space</h1><p>a little city that’s always open</p>'), [Math.round(n / (FPS / 30)) - 30]: () => cardOff() });
  await words('');
}

/* 2 · mid-morning. walking down the street, people say hi */
if (want('s2')) {
  await look('noui');
  await place('street', 10, 'clear', { eddy: { at: [11.5, 7.7, Math.PI / 2] }, maya: { at: [15.6, 6.3, 0] }, sam: { at: [19.2, 8.9, Math.PI] }, bea: { sit: 6, cup: 1 }, carlo: { stroll: WALKS.d, from: 0 }, nina: { at: [22.6, 6.1, 0] }, tin: { sit: 7, cup: 2 }, andre: { stroll: WALKS.c, from: 2 } });
  await cam.evaluate(() => tr.move({ follow: true, lead: 1.6, m0: 0.6, m1: 0.6, dur: 1 })); await settle(all, 2.5);
  await cam.evaluate(() => { tr.move({ follow: true, lead: 1.6, m0: 0.6, m1: 0.54, dur: 3.6 }); tr.walk(25.5, 7.7); }); await words('work next to real people');
  await film('s2', bars(2, 3), { 16: () => on('maya', () => tr.emo('👋')), 34: () => on('eddy', () => tr.emo('👋')), 46: () => on('sam', () => tr.emo('👋')), 70: () => on('nina', () => tr.emo('👋')), 84: () => on('tin', () => tr.emo('🔥')) });
}

const CAFE = { eddy: { at: [3.6, 9.4, Math.PI / 2] }, maya: { sit: 12, cup: 1 }, sam: { sit: 13, cup: 0 }, bea: { sit: 15, cup: 2 }, carlo: { sit: 4, cup: 0 }, nina: { sit: 7 }, tin: { sit: 1, cup: 3 }, andre: { sit: 22, cup: 1 } };
/* 3 · the café. walk in, pull up a seat */
if (want('s3')) {
  await look('noui');
  await place('cafe', 10.6, 'clear', CAFE);
  await cam.evaluate(() => tr.hold(6.2, 9, 0.74)); await settle(all, 2.5);
  await cam.evaluate(() => { tr.move({ x0: 6.2, z0: 9, m0: 0.74, x1: 7.4, z1: 9, m1: 0.5, dur: 3.4, ease: true }); tr.walkSit(14); }); await words('pull up a seat');
  await film('s3', bars(3, 4), { 62: () => on('maya', () => tr.emo('👋')), 80: () => on('eddy', () => tr.emo('👋')) });
}

/* 4 · four more places, half a bar each */
const ROOMS = [
  ['s4a', 'library', 13, 'the library', { eddy: { sit: 3 }, maya: { sit: 0 }, sam: { sit: 4 }, bea: { sit: 19, auto: false }, carlo: { sit: 7 }, nina: { sit: 8 }, tin: { sit: 14 }, andre: { sit: 17 } }],
  ['s4b', 'cowork', 15, 'a co-working floor', { eddy: { sit: 10, cup: 0 }, maya: { sit: 12 }, sam: { sit: 11, cup: 1 }, bea: { sit: 6 }, carlo: { sit: 9 }, nina: { sit: 14, cup: 0 }, tin: { sit: 26, auto: false, cup: 2 }, andre: { sit: 2 } }],
  ['s4c', 'tea', 16.6, 'a milk tea bar', { eddy: { sit: 2, cup: 4 }, maya: { sit: 3, cup: 5 }, sam: { sit: 6, cup: 4 }, bea: { sit: 8, cup: 5 }, carlo: { sit: 0, cup: 4 }, nina: { sit: 11, auto: false, cup: 5 }, tin: { sit: 12, auto: false, cup: 4 }, andre: { sit: 5, cup: 5 } }],
  ['s4d', 'sky', 18.45, 'a rooftop', { eddy: { sit: 14, auto: false, cup: 0 }, maya: { sit: 12, auto: false, cup: 1 }, sam: { sit: 13, auto: false, cup: 0 }, bea: { sit: 4 }, carlo: { sit: 16, cup: 1 }, nina: { sit: 6, cup: 0 }, tin: { sit: 0, auto: false }, andre: { sit: 17, cup: 2 } }],
];
for (let i = 0; i < ROOMS.length; i++) {
  const [name, zone, h, text, spec] = ROOMS[i]; if (!want(name)) continue;
  await look('noui');
  await place(zone, h, 'clear', spec);
  const { W, D } = await cam.evaluate(() => ({ W: ts.G.zone.W, D: ts.G.zone.D }));
  await cam.evaluate((x, z) => tr.hold(x, z, 0.92), W / 2, D / 2); await settle(all, 2.5);
  const n = Math.round(cut(4) + ((i + 1) * (cut(6) - cut(4))) / 4) - Math.round(cut(4) + (i * (cut(6) - cut(4))) / 4);
  await cam.evaluate((x, z, d) => tr.move({ x0: x, z0: z, m0: 0.92, x1: x, z1: z, m1: 0.82, dur: d }), W / 2, D / 2, n / FPS); await words(text);
  await film(name, n);
}

/* 5 · talking. chat, reactions, a coffee from a friend */
if (want('s5') || want('s6')) {
  await look('');
  await place('cafe', 11.2, 'clear', { ...CAFE, eddy: { sit: 14 } });
  await cam.evaluate(() => { tr.hold(7.4, 9, 0.5); document.querySelector('#chat-head').click(); document.activeElement && document.activeElement.blur(); }); await settle(all, 3);
  await cam.evaluate(() => { document.querySelector('#chat-log').textContent = ''; });
}
if (want('s5')) {
  await words('say hi. send a coffee.');
  await film('s5', bars(6, 7), { 3: () => on('maya', () => tr.say('25 min sprint, anyone? 🍅')), 8: () => on('maya', () => tr.gift('eddy')), 36: () => on('eddy', () => tr.say('in 🙌')), 52: () => on('sam', () => tr.emo('🔥')), 62: () => on('bea', () => tr.emo('🎉')), 96: () => on('eddy', () => { ts.G.me.sipUntil = ts.G.now + 1.5; }) });
}
/* 6 · the tools: music, a timer, a list */
if (want('s6')) {
  await cam.evaluate(() => { const ch = document.querySelector('#chat'); if (!ch.classList.contains('min')) document.querySelector('#chat-head').click(); for (const k of ['pomo', 'todo']) { const w = document.querySelector('#w-' + k); if (w.hidden) document.querySelector(`#dock [data-w="${k}"]`).click(); } });
  await settle(all, 1.5); await words('lofi, a timer, a to-do list');
  await film('s6', bars(7, 8), { 22: () => cam.evaluate(() => document.querySelector('#po-go').click()), 64: () => cam.evaluate(() => document.querySelectorAll('#tasks .task .ck')[1].click()) });
  await cam.evaluate(() => { const g = document.querySelector('#po-reset'); g && g.click(); for (const k of ['pomo', 'todo']) { const w = document.querySelector('#w-' + k); if (!w.hidden) document.querySelector(`#dock [data-w="${k}"]`).click(); } });
}

/* 8 · night, rain. umbrellas out (shot before the room: leaving the city is the last thing we do) */
if (want('s8') || want('s9')) {
  await look('noui');
  await place('street', 21.4, 'rain', { eddy: { stroll: WALKS.d, from: 1 }, maya: { stroll: WALKS.a, from: 2 }, sam: { sit: 8, cup: 0 }, bea: { stroll: WALKS.b, from: 2 }, carlo: { stroll: WALKS.c, from: 1 }, nina: { sit: 9, auto: false }, tin: { stroll: WALKS.a, from: 5 }, andre: { stroll: WALKS.d, from: 3 } });
  await cam.evaluate(() => tr.hold(25, 7, 0.92)); await settle(all, 9, 4);
}
if (want('s8')) {
  const n = bars(9, 10);
  await cam.evaluate((d) => tr.move({ x0: 25, z0: 7, m0: 0.92, x1: 21, z1: 7, m1: 0.86, dur: d }), n / FPS); await words('when it rains in BGC, it rains here');
  await film('s8', n);
}
/* 9 · the name and where to find it */
if (want('s9')) {
  await look('noui notags nodoors'); await words('');
  await cam.evaluate(() => tr.hold(17, 6.5, 1.34)); await settle(all, 3, 4);
  const n = bars(10, 12);
  await cam.evaluate((d) => tr.move({ x0: 17, z0: 6.5, m0: 1.34, x1: 22, z1: 6.5, m1: 1.26, dur: d }), n / FPS);
  await film('s9', n, { 6: () => card('<h1>fourth<i>·</i>space</h1><p>no sign-up. open a tab and walk in.</p><p class="url"><span>fourth-space.edward-0f9.workers.dev</span></p>', true) });
  await card(''); await cam.evaluate(() => { document.querySelector('#tr').className = ''; });
}

/* 7 · a private room, with voice */
if (want('s7')) {
  const KEY = 'TRAKR7', crew = ['eddy', 'maya', 'sam', 'bea', 'carlo'], seat = { eddy: 4, maya: 2, sam: 6, bea: 5, carlo: 10 };
  await look('nodoors');
  for (const nme of crew) await on(nme, (k) => ts.travel('room', k), KEY);
  await settle(all, 5, 40);
  for (const nme of crew) await on(nme, (s, h) => { tr.light(h, 'clear'); tr.auto = true; tr.sit(s); tr.cup(s % 3); }, seat[nme], 20.5);
  await cam.evaluate(() => { tr.cine = null; }); await settle(all, 2, 30);
  console.log('room', await cam.evaluate(() => [ts.G.room, ts.G.online, tr.who()].join(' | ')));
  for (const nme of crew) { await on(nme, () => document.querySelector('#b-voice').click()); await settle(all, 0.4, 60); }
  for (let i = 0; i < 40; i++) { await settle(all, 0.3, 60); const st = await cam.evaluate(() => document.querySelector('#b-voice').textContent); if (i % 8 === 0) console.log('voice', st); if (/· 5/.test(st) && i > 12) break; }
  for (const nme of crew) await on(nme, () => tr.talk(false));
  if (process.env.DBG) { for (const nme of ['maya', 'eddy']) await on(nme, () => tr.talk(true)); for (let i = 0; i < 6; i++) { await settle(all, 0.3, 40); console.log('probe', JSON.stringify(await cam.evaluate(async () => { const V = await import('/js/voice.js'); const p = await V.probe(); return { mine: p.mine, peers: p.peers.map((x) => [ts.G.ents.get(x.id)?.name, x.state, x.bytes, x.level, x.heard].join(',')), talk: [...ts.G.ents.values()].filter((e) => e.talk).map((e) => e.name) }; }))); } for (const nme of crew) await on(nme, () => tr.talk(false)); }
  await settle(all, 1.2, 40); await words('private rooms, with voice');
  const say = (nme, v) => () => on(nme, (v) => tr.talk(v), v);
  const heard = []; const peek = (k) => async () => heard.push(k + ':' + await cam.evaluate(() => [...document.querySelectorAll('#labels .tag.talk')].map((t) => t.textContent.trim()).join('+')));
  await film('s7', bars(8, 9), { 2: say('maya', true), 38: say('maya', false), 42: say('eddy', true), 70: say('eddy', false), 74: say('sam', true), 106: say('sam', false), 20: peek(20), 34: peek(34), 56: peek(56), 66: peek(66), 90: peek(90), 104: peek(104) });
  console.log('talking', heard.join(' | '));
  console.log('voice at end', await cam.evaluate(() => document.querySelector('#b-voice').textContent));
}
await Promise.race([b.close(), sleep(5000)]); process.exit(0);
