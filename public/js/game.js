// Game glue: zones + doors, your character, the regulars (bots), multiplayer, input, main loop.
import { G, $, rand, pick, clamp, lerpA, after, store, STATUSES, BRANDS, KINDS, cleanDevs, world, simWeather, WALK, readKey, showKey } from './state.js';
import { THREE, E, box, app, canvas, renderer, scene, iso, draw as render, resize, fitZoom, isoFollow, toScreen, buildZone, disposeZone, tickZone, collide, applyLight, setWeather, tickWeather, W, puff, tickParts, meRing, selRing, goRing } from './engine.js';
import { ZONES } from './zones.js';
import { Ent, makeAvatar, randLook, DRINKS } from './avatar.js';
import * as M from './music.js';
import * as UI from './ui.js';
import * as V from './voice.js';

const Q = new URLSearchParams(location.search), labels = $('#labels'), INVITE = readKey(Q.get('room')); // ?room=KEY: an invite to a private room
const PED = 0.5; // height of the step staff stand on
let epoch = 0, doorTags = [], barista = null, brewUntil = 0, goT = 0, wxT = 0;
if (Q.has('h')) world.hourFix = +Q.get('h'); // ?h= and ?wx= pin time and weather for testing
const seatFree = (s, e) => !s.ent && (!s.res || s.res === e.id);
const rid = () => Math.random().toString(36).slice(2, 8);

/* ---------- small shared actions ---------- */
function emote(e, ch, fromNet) {
  const d = document.createElement('div'); d.className = 'emo'; d.textContent = ch; e.fx.appendChild(d); setTimeout(() => d.remove(), 1700);
  if (ch === '👋') e.waveUntil = G.now + 1.3;
  const me = G.me; if (e === me) M.sfx('pop', 0.26); else if (me) { const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < 9) M.sfx('pop', 0.12 / (1 + d * 0.4), (e.sx / E.vw) * 2 - 1, 1.12); }
  if (!fromNet && e.kind !== 'remote') send({ t: 'em', id: e.id, e: ch });
}
function bubble(e, text) { e.fx.querySelector('.bubble')?.remove(); const b = document.createElement('div'); b.className = 'bubble'; b.textContent = text; e.fx.appendChild(b); setTimeout(() => b.remove(), 5200); }
function brew() { brewUntil = G.now + 2.4; M.hiss(); }
const aDrink = (d) => `${/^[aeiou]/.test(DRINKS[d].k) ? 'an' : 'a'} ${DRINKS[d].k}`; // "an espresso"
function giveCup(e, d, from) {
  e.cup = true; e.drink = DRINKS[d] ? d : 0; e.level = 6; e.nextSip = 0; emote(e, '❤️');
  if (e === G.me) { UI.toast(`${from || 'someone'} got you ${aDrink(e.drink)} ${DRINKS[e.drink].e}`, 3.5); M.sfx('ok', 0.24); }
}

let swapT = null; // a zone change in progress (fade out, swap, fade in)

/* ---------- zones ---------- */
function enterZone(id, fromId) {
  epoch++; sent.clear(); const old = G.zone, me = G.me;
  for (const e of [...G.ents.values()]) if (e !== me) e.remove();
  G.bots.clear(); G.isHost = false; G.busy = false; G.pin = G.hover = null;
  for (const t of doorTags) t.el.remove(); doorTags = [];
  if (barista) { scene.remove(barista.g); barista.dispose(); barista = null; }
  if (old) disposeZone(old);
  const def = ZONES[id], zn = (G.zone = buildZone(def));
  fitZoom(); applyLight();
  if (me) { me.pfSent = false; me.seat = null; me.path = null; me.onArrive = null; const back = id === 'street' && fromId && ZONES[fromId].door; const p = back ? { x: back[0], z: back[1] } : def.spawn; me.x = p.x; me.z = p.z; me.rot = id === 'street' ? 0 : Math.PI / 2; }
  for (const d of zn.doors) { const t = ZONES[d.to], el = document.createElement('div'); el.className = 'door'; el.innerHTML = `${t.emoji} ${t.name}<i></i>`; labels.appendChild(el); doorTags.push({ el, d, n: el.querySelector('i') }); }
  if (zn.barista) { const b = zn.barista; barista = makeAvatar([0, 0, 0, 0, 0, [1, 3, 2, 10, 5, 4][Object.keys(ZONES).indexOf(id) % 6]], '#fff'); barista.g.position.set(b.x, PED, b.z); barista.g.rotation.y = b.rot; scene.add(barista.g); barista.cfg = b;
    // staff stand on a raised step behind the counter, or the counter hides everything but their hair
    const lo = -Math.max((b.range ?? 1) * 0.8, b.range ?? 0.6) - 0.45, hi = (b.range ?? 0.6) + 0.45, len = hi - lo, mid = (lo + hi) / 2, col = '#c99a68';
    if (b.axis === 'z') box(zn.root, 0.7, PED, len, col, b.x, 0, b.z + mid, { r: 0.05 }); else box(zn.root, len, PED, 0.7, col, b.x + mid, 0, b.z, { r: 0.05 }); }
  UI.setZone(zn); UI.clearChat(); M.player.enterZone(def);
  if (def.quiet && me) UI.toast('this is the quiet floor', 3);
  if (G.online) { zoneAck = false; send(hello(id)); } else if (netDone && !G.retry) startHost(); // at boot, wait to learn if we're online
}
function travel(to, room = null) { // fade out, swap the world, fade in. room: the key of a private room. each private room is its own little server
  if (swapT) return; const from = G.zone.id; canvas.style.opacity = 0; M.sfx('door', 0.3); UI.closeRooms();
  swapT = setTimeout(() => { swapT = null; const sw = room !== G.room; if (sw) { G.room = room; hangUp(); } enterZone(to, from); if (sw) connect(); canvas.style.opacity = 1;
    try { const u = new URL(location.href); if (room) u.searchParams.set('room', room); else u.searchParams.delete('room'); history.replaceState(null, '', u); } catch {} /* the address bar is the invite */
    after(0.45, () => M.sfx('shut', 0.2)); }, 190);
}

/* ---------- npcs: they keep a room from feeling empty, and say so. tagged "npc" over their heads, never counted as people, no made-up school or job. simulated by one client per zone ---------- */
const NAMES = ['mika', 'jun', 'sol', 'ada', 'theo', 'nour', 'kai', 'rin', 'lena', 'omar', 'ivy', 'tao', 'zed', 'noa', 'bea', 'luz', 'migs', 'pia', 'gab', 'bianca', 'paolo', 'trina', 'enzo', 'issa'];
const DOING = [
  ['thesis ch. 3', 'bar exam review', 'org chem problem set', 'reading papers', 'case digests', 'capstone deck', 'anki grind', 'group project (solo)'],
  ['inbox zero (lol)', 'quarterly report', 'client deck v7', 'fixing flaky tests', 'sprint planning', 'expense reports', 'code review', 'standup notes'],
  ['shipping the landing page', 'refactoring auth', 'side project mvp', 'learning rust', 'pitch deck', 'app store screenshots', 'debugging webhooks'],
  ['editing the vlog', 'sprite animations', 'figma to code', 'writing newsletter', 'storyboards', 'portfolio refresh', 'color grading'],
  ['people watching', 'doomscrolling', 'reading a novel', 'waiting for a friend', 'journal', 'planning a trip', 'just vibing'],
];
const ST_W = { street: [1, 1, 1, 1, 4], cafe: [3, 3, 2, 2, 1], library: [7, 1, 1, 1, 0.3], cowork: [0.5, 5, 3, 1.5, 0.2], tea: [2, 0.5, 0.5, 1, 4], sky: [0.3, 1, 1, 1, 5] };
const wpick = (w) => { let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; } return 0; };
function botProfile(zid) {
  const st = wpick(ST_W[zid] || ST_W.cowork), chill = st === 4 || zid === 'street';
  const rb = (i, w) => BRANDS[KINDS[i]][wpick(w)].k, L = () => rb(0, [6, 2, 1.5, 1, 1, 0.8, 1.5]), T = () => rb(1, [5, 1.5, 0.6, 0.8, 0.6]), P = () => rb(2, [5, 3, 1.5, 1.5, 0.6, 1]);
  const mode = wpick(chill ? [1, 1, 6, 1, 0.5, 0.3, 0.3] : [5, 1.5, 0.6, 3, 1.2, 0.4, 1.6]); // laptop · tablet · phone · laptop+phone · laptop+tablet · tablet+phone · all three
  return { st, ins: '', doing: pick(DOING[st]), devs: [[L(), '', ''], ['', T(), ''], ['', '', P()], [L(), '', P()], [L(), T(), ''], ['', T(), P()], [L(), T(), P()]][mode] };
}
function freeName() { const used = new Set([...G.ents.values()].map((e) => e.name)); const c = NAMES.filter((n) => !used.has(n)); return pick(c.length ? c : NAMES); }
function pickSeat(b) {
  const zn = G.zone, phone = b.pk === 'phone', c = zn.seats.filter((s) => seatFree(s, b)); if (!c.length) return null;
  return c[wpick(c.map((s) => (s.type === 'focus' ? (phone ? 0.5 : 2) : phone ? 2 : 0.35) * (zn.seats.some((o) => o.group === s.group && o.ent) ? 2.2 : 1)))];
}
function greet(e, seat) { if (!G.isHost) return; for (const o of G.zone.seats) if (o.group === seat.group && o.ent && o.ent !== e && o.ent.kind === 'bot' && Math.random() < (e === G.me ? 0.8 : 0.3)) { const b = o.ent; after(rand(0.5, 1.8), () => G.ents.has(b.id) && emote(b, '👋')); } }
function killBot(b) { b.remove(); G.bots.delete(b); sent.delete(b.id); for (const s of G.zone.seats) if (s.res === b.id) s.res = null; send({ t: 'rm', ids: [b.id] }); }
function respawnLater() { const ep = epoch; after(rand(4, 12), () => { if (ep === epoch && G.isHost && G.bots.size < G.zone.def.bots) spawnBot(); }); }
function spawnBot(settled) {
  const zn = G.zone, def = zn.def, b = new Ent('b' + rid(), freeName(), randLook(), 'bot', botProfile(def.id));
  b.speed = rand(1.5, 2.1); b.music = Math.random() < 0.4 ? pick(M.STATIONS).name : ''; b.nextBurst = 0; G.bots.add(b);
  if (def.stroll) return strollStart(b, settled);
  if (settled) { const s = pickSeat(b); if (s) { b.x = s.x; b.z = s.z; b.rot = s.rot; b.lidT = 1; botSit(b, s, true); if (zn.counters[0] && Math.random() < 0.45) { b.cup = true; b.drink = pick(zn.counters[0].menu); } return b; } }
  const d = zn.doors[0]; b.x = d.x + rand(-0.15, 0.15); b.z = d.z + rand(-0.2, 0.2); botGoSeat(b); return b;
}
function botGoSeat(b, seat) {
  seat = seat && seatFree(seat, b) ? seat : pickSeat(b); if (!seat) return botLeave(b);
  seat.res = b.id; b.state = 'walk'; b.walkTo(seat.ap.x, seat.ap.z, () => { if (seat.ent) { seat.res = null; botGoSeat(b); } else botSit(b, seat); });
}
function botSit(b, seat, quiet) { seat.res = null; b.sit(seat); b.state = 'work'; b.until = G.now + rand(40, 130) * (quiet ? rand(0.3, 1) : 1); b.nextBurst = G.now + rand(0.3, 2); if (!quiet) greet(b, seat); }
function botLeave(b) { if (b.seat) b.stand(); b.state = 'walk'; const d = G.zone.doors[0]; b.walkTo(d.x, d.z, () => { killBot(b); respawnLater(); }); }
function portals() { const zn = G.zone; return [...zn.doors.map((d) => ({ x: d.x, z: d.z + 0.2 })), { x: zn.W - 0.7, z: 8 }, { x: zn.W - 0.7, z: 3.5 }, { x: 20, z: 9.15, cross: true }]; }
function strollGo(b) { // head for a door, the corner, or wait at the crosswalk and cross to the park
  const t = pick(portals().filter((p) => Math.hypot(p.x - b.x, p.z - b.z) > 6)); b.state = 'walk';
  b.walkTo(t.x, t.z, () => { if (t.cross) { b.state = 'xwait'; b.rot = 0; } else { killBot(b); respawnLater(); } });
}
function strollStart(b, settled) {
  const a = pick(portals().filter((p) => !p.cross)); b.x = a.x; b.z = a.z; if (settled) { b.x = rand(2, G.zone.W - 2); b.z = rand(7.6, 9); }
  if (Math.random() < 0.3) { const s = pickSeat(b); if (s) { s.res = b.id; b.state = 'walk'; b.walkTo(s.ap.x, s.ap.z, () => { s.res = null; if (s.ent) return strollGo(b); b.sit(s); b.state = 'sitout'; b.until = G.now + rand(20, 60); }); return b; } }
  strollGo(b); return b;
}
function botTick(b) {
  const now = G.now;
  if ((b.state === 'work' || b.state === 'sitout') && now > b.nextBurst) { const d = rand(0.8, 4); b.typingUntil = now + d; b.nextBurst = now + d + rand(0.4, 4); }
  if (b.state === 'sitout' && now > b.until) { b.stand(); strollGo(b); }
  else if (b.state === 'xwait') { const sg = G.zone.sig; if (sg && sg.walk && sg.t < 25.5) { b.state = 'cross'; b.path = [{ x: b.x, z: 14.8 }]; b.onArrive = () => { killBot(b); respawnLater(); }; } }
  else if (b.state === 'work' && now > b.until) {
    const r = Math.random(), s = b.seat, cn = G.zone.counters[0];
    if (r < 0.35 && cn) {
      b.stand(); s.res = b.id; b.state = 'walk'; b.cup = false;
      b.walkTo(cn.x + rand(-0.5, 0.5), cn.z + rand(0, 0.4), () => { b.state = 'wait'; brew(); const ep = epoch; after(2.6, () => { if (ep !== epoch || !G.ents.has(b.id)) return; b.cup = true; b.drink = pick(cn.menu); b.nextSip = 0; botGoSeat(b, s); }); });
    } else if (r < 0.6) { b.until = now + rand(40, 130); if (Math.random() < 0.5) { b.prof.doing = pick(DOING[b.prof.st]); b.pfSent = false; } }
    else if (r < 0.75) { b.stand(); botGoSeat(b); }
    else botLeave(b);
  }
}
function startHost() { // this client runs the regulars for this zone
  if (G.isHost) return; G.isHost = true; const n = +(Q.get('bots') ?? G.zone.def.bots), pre = Math.ceil(n * 0.7), ep = epoch;
  for (let i = 0; i < pre; i++) spawnBot(true);
  for (let i = pre; i < n; i++) after(3 + (i - pre) * 6 + rand(0, 3), () => ep === epoch && spawnBot());
}

/* ---------- you ---------- */
function join(p, withMusic) {
  if (G.me) return; M.initAudio(); G.profile = p;
  const me = (G.me = new Ent(G.myId, p.name, p.look, 'me', { st: p.st, ins: p.ins, doing: p.doing, devs: cleanDevs(p.devs) })); me.tag.style.zIndex = 2; me.level = 0;
  const s = G.zone.def.spawn; me.x = s.x; me.z = s.z; canvas.focus(); M.sfx('join', 0.26);
  if (withMusic) M.player.play();
  if (INVITE) { UI.rememberRoom(INVITE); travel('room', INVITE); after(1.2, () => UI.toast(`private room ${showKey(INVITE)}`, 4)); } // came in on an invite link: straight to that room
  after(1.2, () => [...G.bots].sort(() => Math.random() - 0.5).slice(0, 2).forEach((b) => emote(b, '👋')));
}
function saveProfile(p) {
  const me = G.me; G.profile = p; me.prof = { st: p.st, ins: p.ins, doing: p.doing, devs: cleanDevs(p.devs) }; me.pfSent = false;
  if (p.name !== me.name) { me.name = p.name; me.nm.textContent = p.name; }
  if (p.look.join() !== me.look.join()) { me.look = p.look; scene.remove(me.av.g); me.av.dispose(); me.av = makeAvatar(p.look, me.screen); scene.add(me.av.g); me.av.xm.color.set('#f0975c'); me.devKey = ''; me.cupKey = -1; }
  UI.toast('profile updated');
}
function doSit(s) {
  const me = G.me; if (!me || !me.sit(s)) { M.sfx('err', 0.2); return UI.toast('seat taken'); } M.sfx('cloth', 0.4);
  G.pin = null; UI.closeMenu(); greet(me, s);
}
function standUp() { const me = G.me; if (!me || !me.seat) return; me.stand(); M.sfx('cloth', 0.3, 0, 1.2); document.activeElement?.blur?.(); canvas.focus(); }
function order(i) {
  UI.closeMenu(); const me = G.me; if (G.busy || !me || me.seat) return; G.busy = true; brew(); UI.toast(`making your ${DRINKS[i].k}…`, 2.4); const ep = epoch;
  after(2.4, () => { G.busy = false; if (ep !== epoch || !G.me) return; me.cup = true; me.drink = i; me.level = 6; M.sfx('cup', 0.3); after(0.16, () => M.sfx('ok', 0.2)); UI.toast(`${DRINKS[i].k} ready, <kbd>Q</kbd>to sip`, 2.6); });
}
function findTarget() {
  const me = G.me, zn = G.zone; if (!me || me.seat || G.busy) return null; let best = null, bd = 1.25;
  for (const s of zn.seats) { if (!seatFree(s, me)) continue; const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < bd) { bd = d; best = { seat: s, x: s.x, z: s.z }; } }
  for (const c of zn.counters) { const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < 1.2 && d < bd) { bd = d; best = { counter: c, x: c.x, z: c.z }; } }
  for (const d of zn.doors) { const k = Math.hypot(d.x - me.x, d.z - me.z); if (k < 1.3 && k < bd + 0.3) { bd = k; best = { door: d, x: d.x, z: d.z }; } }
  return best;
}
function enter(d) { if (d.to === 'cowork' && G.zone.id === 'street') UI.openRooms(); else travel(d.to); } // Fort Co-work asks first: your own room, someone's invite, or the open floor
function use(t) { if (t.seat) doSit(t.seat); else if (t.counter) UI.openMenu(t.counter); else if (t.door) enter(t.door); }
function interact() { const me = G.me; if (!me) return; if (me.seat) return standUp(); const t = findTarget(); if (t) use(t); }
function typePulse() { const me = G.me; me.typingUntil = G.now + 0.45; M.click(0.09); if (me.pk === 'phone' || !me.pk) return; const [x, y, z] = me.devPos(); puff(x, y, z, me.screen); }
function chat(text) {
  const me = G.me; if (!me) return; text = text.slice(0, 120); bubble(me, text); UI.chatLine(me.name, text, 'me'); send({ t: 'chat', x: text }); M.sfx('msg', 0.18, 0, 1.25);
  if (G.isHost) { const near = [...G.bots].filter((b) => Math.hypot(b.x - me.x, b.z - me.z) < 4.5); if (near.length) { const b = pick(near); after(rand(1, 2.2), () => G.ents.has(b.id) && emote(b, pick(['👋', '🔥', '❤️', '😄']))); } }
}
function sip() { // your drink is a thing you use, six sips a cup
  const me = G.me; if (!me) return; if (!me.cup) { M.sfx('err', 0.16); return UI.toast('no drink yet, order one at a counter', 2.4); } if (G.now < me.sipUntil) return;
  me.sipUntil = G.now + 1.5; me.level = Math.max(0, (me.level || 1) - 1); after(0.55, () => M.sfx('sip', 0.3)); if (me.seat) after(2.1, () => G.me === me && me.seat && M.sfx('cup', 0.1)); // the sip lands when the cup reaches you; seated, the cup goes back down with a small clink
  if (me.level <= 0) after(1.9, () => { if (G.me === me && me.cup && me.level <= 0) { me.cup = false; UI.toast(`finished your ${DRINKS[me.drink].k}`, 3); } });
}
const HOT = ['👋', '🔥', '❤️', '🎉', '😂'];
Object.assign(G.act, {
  join, saveProfile, standUp, order, chat, sip,
  room(key, mine) { M.sfx(mine ? 'coins' : 'latch', 0.3); if (mine) M.sfxIn(0.5, 'latch', 0.3); travel('room', key); }, openFloor() { travel('cowork'); },
  emote: (ch) => G.me && emote(G.me, ch),
  wave(e) { if (!G.me) return; emote(G.me, '👋'); if (e.kind === 'bot') after(rand(0.6, 1.4), () => G.ents.has(e.id) && emote(e, '👋')); },
  gift(e) { const me = G.me, cn = G.zone.counters[0], d = cn ? pick(cn.menu) : 1; if (!me) return; brew(); UI.toast(`sending ${e.name} ${aDrink(d)}…`, 2.4); const ep = epoch; after(2.4, () => { if (ep !== epoch || !G.ents.has(e.id)) return; if (e.kind === 'bot') giveCup(e, d); else send({ t: 'gift', to: e.id, d, from: me.name }); UI.sysLine(`you treated ${e.name} to ${aDrink(d)}`); }); },
  tune(e) { const st = M.STATIONS.find((s) => s.name === e.music); if (st) { M.player.pick(st.id); UI.toast(`listening to ${st.name} with ${e.name}`, 3); } },
});

/* ---------- input ---------- */
const keys = {};
addEventListener('keydown', (e) => {
  const el = document.activeElement, inField = !!el && /INPUT|TEXTAREA/.test(el.tagName), me = G.me;
  if (me && me.seat && inField && !e.metaKey && !e.ctrlKey && (e.key.length === 1 || e.key === 'Backspace')) typePulse();
  if (e.key === 'Escape') { if (inField) el.blur(); else if (UI.roomsOpen()) UI.closeRooms(); else if (UI.menuOpen()) UI.closeMenu(); else if (G.pin) G.pin = null; else standUp(); return; }
  if (inField || !me) return;
  const k = e.key.toLowerCase(); keys[k] = true;
  if (k === 'e') { e.preventDefault(); interact(); } else if (k === 'enter') { e.preventDefault(); UI.openChat(true); }
  else if (k === 'm') $('#b-mute').click();
  else if (k >= '1' && k <= '5') emote(me, HOT[+k - 1]); else if (k === 'q') sip();
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

const ray = new THREE.Raycaster(); ray.layers.set(1); // click targets live on their own layer
const ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
function clickAt(ev) {
  const me = G.me, zn = G.zone; if (!me || G.busy) return; const ar = app.getBoundingClientRect(), r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
  let who = null, bd = 30; for (const en of G.ents.values()) { if (en === me || en.hid) continue; const d = Math.hypot(en.sx - (ev.clientX - ar.left), en.sy + 24 - (ev.clientY - ar.top)); if (d < bd) { bd = d; who = en; } }
  if (who) { G.pin = who; return; } G.pin = null;
  ndc.set((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1); ray.setFromCamera(ndc, E.cam);
  const h = ray.intersectObjects(zn.hits)[0], u = h && h.object.userData;
  if (u && u.seat) { const s = u.seat; if (me.seat === s) return; if (!seatFree(s, me)) { M.sfx('err', 0.2); return UI.toast('seat taken'); } if (me.seat) standUp(); me.walkTo(s.ap.x, s.ap.z, () => doSit(s)); return; }
  if (me.seat) return;
  if (u && u.counter) { const c = u.counter; me.walkTo(c.x, c.z, () => UI.openMenu(c)); return; }
  if (u && u.door) { const d = u.door; me.walkTo(d.x, d.z, () => enter(d)); return; }
  if (ray.ray.intersectPlane(ground, hitP)) { const px = clamp(hitP.x, 0.3, zn.W - 0.3), pz = clamp(hitP.z, 0.3, zn.D - 0.3); me.walkTo(px, pz); goRing.position.set(px, 0.05, pz); goT = 0.5; }
}
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, moved: 0 }; try { canvas.setPointerCapture(e.pointerId); } catch {} });
canvas.addEventListener('pointermove', (e) => { if (down) { down.moved += Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y); down.x = e.clientX; down.y = e.clientY; } });
canvas.addEventListener('pointerup', (e) => { const d = down; down = null; if (d && d.moved < 8) clickAt(e); });
canvas.addEventListener('pointercancel', () => { down = null; });
app.addEventListener('pointermove', (e) => { // hover = see what someone's up to
  if (e.pointerType === 'touch') return; const r = app.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bd = 34;
  if (e.target === canvas) for (const en of G.ents.values()) { if (en.hid) continue; const d = Math.hypot(en.sx - x, en.sy + 22 - y); if (d < bd) { bd = d; b = en; } }
  G.hover = b;
});

/* ---------- multiplayer ---------- */
let ws = null, netDone = false, tickN = 0, zoneAck = true; // zoneAck: ignore traffic from the place we just left until the server confirms the new one
function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
function ser(e, full) {
  const s = { id: e.id, n: e.name, l: e.look, x: +e.x.toFixed(2), z: +e.z.toFixed(2), r: +e.rot.toFixed(2), s: e.seat ? e.seat.id : -1, ty: G.now < e.typingUntil ? 1 : 0, sp: G.now < e.sipUntil ? 1 : 0, c: e.cup ? 1 : 0, d: e.drink, b: e.kind === 'bot' ? 1 : 0, v: e === G.me && V.voice.on ? (V.voice.muted ? 1 : 2) : 0, mu: e.music || '', po: e.pomo ? [e.pomo.m, e.pomo.end] : 0 };
  if (full || !e.pfSent) { e.pfSent = true; s.pf = [e.prof.st, e.prof.ins, e.prof.doing, e.prof.devs]; } return s;
}
// Ten times a second, but only what changed since last time: someone sitting and reading costs nothing. Everything is sent again
// every five seconds or so, so a missed update can never leave a ghost standing in the wrong place for long.
const sent = new Map();
function pushState() {
  if (!G.online) return; const full = ++tickN % 40 === 0, e = [];
  const stamp = Math.round(last); // this frame's time on our clock. it rides along (and is not part of "what changed") so others can space our steps evenly
  const add = (en) => { const s = ser(en, full), k = JSON.stringify(s); if (full || sent.get(en.id) !== k) { sent.set(en.id, k); s.t = stamp; e.push(s); } };
  if (G.me) add(G.me); if (G.isHost) for (const b of G.bots) add(b); if (e.length) send({ t: 's', e });
}
// Where someone else is. Reports arrive unevenly (wifi, mobile data, the server's own batching), so they are not chased as they land.
// Each is kept with the time on its sender's clock, and the person is drawn a moment in the past, gliding from one report to the next
// (Ent.update). How far in the past follows how uneven their reports have been lately: about 0.15 s on a good line, up to 0.5 s on a bad one.
function netSnap(e, s, reset) {
  const at = performance.now(), q = e.snaps;
  if (reset || !q) { e.snaps = [{ t: -1e15, x: s.x, z: s.z, r: s.r }]; return; }
  const t = typeof s.t === 'number' ? s.t : at, est = at - t, p = q[q.length - 1]; // est: their clock against ours, plus however long this report took to get here
  if (e.offT === null || Math.abs(est - e.offT) > 2500) { e.o0 = e.o1 = e.offT = e.off = est; e.ok = (at / 3000) | 0; e.late = 0; q.length = 0; q.push({ t: -1e15, x: p.x, z: p.z, r: p.r }); } // first report, or a different clock (their tab was asleep, or another host took over this npc)
  else { const b = (at / 3000) | 0; if (b !== e.ok) { e.ok = b; e.o1 = e.o0; e.o0 = est; } else if (est < e.o0) e.o0 = est; e.offT = Math.min(e.o0, e.o1); } // the quickest report of the last few seconds is "no delay"
  e.late = Math.max(e.late * 0.97, est - e.offT); e.lagT = clamp(120 + e.late, 150, 500);
  const o = q[q.length - 1]; if (t <= o.t) { o.x = s.x; o.z = s.z; o.r = s.r; return; }
  if (t - o.t > 250) q.push({ t: t - 110, x: o.x, z: o.z, r: o.r }); // they had been standing still: this walk starts now, not back when they last reported
  q.push({ t, x: s.x, z: s.z, r: s.r }); if (q.length > 24) q.shift();
}
function applyState(s, quiet) {
  if (!s || s.id === G.myId || typeof s.id !== 'string') return; let e = G.ents.get(s.id); if (e && e.kind !== 'remote') return; const fresh = !e;
  if (!e) { e = new Ent(s.id, String(s.n || '?').slice(0, 14), Array.isArray(s.l) ? s.l.map((v) => v | 0) : randLook(), 'remote'); e.x = s.x; e.z = s.z; e.rot = s.r; e.isBot = !!s.b; if (e.isBot) e.tag.classList.add('npc'); if (!quiet && !e.isBot && G.now > hushUntil) UI.sysLine(`${e.name} walked in`); }
  if (s.pf) e.prof = { st: STATUSES[s.pf[0]] ? s.pf[0] : 4, ins: String(s.pf[1] || '').slice(0, 28), doing: String(s.pf[2] || '').slice(0, 40), devs: cleanDevs(s.pf[3]) };
  netSnap(e, s, quiet || fresh); e.cup = !!s.c; e.voice = e.isBot ? 0 : s.v | 0; e.drink = DRINKS[s.d] ? s.d : 0; e.music = String(s.mu || '').slice(0, 30); e.pomo = Array.isArray(s.po) ? { m: s.po[0] === 'break' ? 'break' : 'focus', end: +s.po[1] || 0 } : null;
  e.netTy = !!s.ty; e.netSp = !!s.sp; // held until the next update says otherwise (updates only come when something changes)
  const cur = e.seat ? e.seat.id : -1;
  if (s.s !== cur) {
    if (e.seat) { e.seat.ent = null; e.seat = null; e.x = s.x; e.z = s.z; netSnap(e, s, true); }
    const st = G.zone.seats[s.s];
    if (st) { if (st.ent && st.ent.kind === 'bot') { const b = st.ent; b.stand(); G.zone.def.stroll ? strollGo(b) : botGoSeat(b); } if (!st.ent) { st.ent = e; e.seat = st; if (fresh) e.lidT = 1; else greet(e, st); } }
  }
}
let netGen = 0; // every connection attempt has a number; anything that answers for an older one is ignored
// A key only this tab and the server know. With it we can come back on a new socket as the same person, even while the server still
// holds the old socket and has not noticed it is dead.
const netKey = (() => { const a = new Uint8Array(20); crypto.getRandomValues(a); return [...a].map((v) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[v % 62]).join(''); })();
const hello = (z) => ({ t: 'zone', z, id: G.myId, k: netKey });
let tries = 0, retryT = 0, graceT = 0, heardAt = 0, netFail = null, suspect = false, chatEpoch = -1, hushUntil = 0;
let heard; const netKnown = new Promise((r) => { heard = r; }); // resolved once we know who is out there: the server's first head count, or that we are alone
function hangUp() { V.leave(); netGen++; clearTimeout(retryT); clearTimeout(graceT); retryT = 0; netFail = null; tries = 0; const old = ws; ws = null; G.online = false; G.solo = false; G.retry = false; netDone = false; if (old) { try { old.close(); } catch {} } } // leaving for another world (the city ↔ a private room)
function goSolo() { if (G.online) return; netDone = true; G.solo = true; heard(); startHost(); } // play with local regulars until (or unless) the server answers
// The connection drops now and then for everyone: wifi hiccups, a phone changing networks, a laptop lid, the server restarting.
// When it does, everyone stays where they are on your screen and we get straight back in (first try well under a second, then a little
// slower each time). Only if that takes more than a few seconds are the others taken away and you carry on alone until it works.
function strand() { if (G.online) return; G.retry = false; for (const e of [...G.ents.values()]) if (e.kind === 'remote') e.remove(); goSolo(); }
function connect() {
  if (!document.documentElement.hasAttribute('data-full') || Q.has('solo')) return goSolo(); // only our own server sets data-full
  clearTimeout(retryT); retryT = 0; const gen = ++netGen; let s, dead = false; try { s = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws' + (G.room ? '?room=' + G.room : '')); } catch { return goSolo(); }
  const fail = () => { // this socket is finished: it closed, it never opened, or it went silent
    if (dead || gen !== netGen) return; dead = true; clearTimeout(slow); clearTimeout(hard); try { s.close(); } catch {}
    if (ws === s) { ws = null; G.online = false; G.retry = true; suspect = false; clearTimeout(graceT); graceT = setTimeout(strand, 6000); } else if (!G.retry) goSolo();
    retryT = setTimeout(connect, Math.min(8000, 400 * 2 ** tries++) * (0.7 + Math.random() * 0.6)); // spread out, so a server restart is not everyone knocking in the same instant
  };
  netFail = fail;
  const slow = setTimeout(() => { if (gen === netGen && !G.retry) goSolo(); }, 4000), hard = setTimeout(fail, 10000); // slow start: go solo for now, switch over when the socket opens. no answer at all: start over
  s.onopen = () => {
    clearTimeout(slow); clearTimeout(hard); if (gen !== netGen) return s.close(); if (dead) return;
    clearTimeout(graceT); tries = 0; if (G.retry) hushUntil = G.now + 4; G.retry = false; netDone = true; ws = s; G.online = true; G.solo = false; heardAt = performance.now(); sent.clear(); if (G.me) G.me.pfSent = false;
    for (const b of [...G.bots]) b.remove(); G.bots.clear(); G.isHost = false; for (const st of G.zone.seats) st.res = null; // the server decides who runs the regulars
    zoneAck = false; send(hello(G.zone.id));
  };
  s.onmessage = (ev) => {
    if (gen !== netGen) return; heardAt = performance.now(); let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'pop') { heard(); G.pop = m.c || {}; if (m.now) world.off = m.now - Date.now(); if (m.wx && typeof m.wx.k === 'string') world.wx = { k: m.wx.k, temp: +m.wx.temp || 28, real: !!m.wx.real }; return; }
    if (m.t === 'zone') {
      if (m.z !== G.zone.id) return; zoneAck = true; const ents = m.ents || [], here = new Set(ents.map((x) => x && x.id));
      for (const e of [...G.ents.values()]) if (e.kind === 'remote' && !here.has(e.id)) e.remove(); // back after a drop: whoever left meanwhile goes, everyone else stays put
      ents.forEach((x) => applyState(x, true));
      if (chatEpoch !== epoch) { chatEpoch = epoch; (m.chat || []).forEach((c) => UI.chatLine(String(c.n), String(c.x), 'old')); } // the earlier chat is shown once per visit, not again after every reconnect
      if (m.host) startHost(); return;
    }
    if (m.t === 'full') { if (m.z === G.zone.id) { zoneAck = true; startHost(); UI.toast(G.room ? 'that room is full, so this is an empty copy of it' : 'this place is full, so you got your own copy of it', 4.5); } return; }
    if (!zoneAck) return;
    if (m.t === 'host') { if (m.z === G.zone.id) startHost(); }
    else if (m.t === 's') (m.e || []).forEach((x) => applyState(x));
    else if (m.t === 'leave') (m.ids || []).forEach((id) => { const e = G.ents.get(id); if (e && e.kind === 'remote') { if (!e.isBot) UI.sysLine(`${e.name} left`); e.remove(); } });
    else if (m.t === 'chat') { const e = G.ents.get(m.id), text = String(m.x).slice(0, 120); UI.chatLine(String(m.n || '?').slice(0, 14), text); if (e) bubble(e, text); M.sfx('msg', 0.2); }
    else if (m.t === 'rtc') V.signal(String(m.from), m.d);
    else if (m.t === 'em') { const e = G.ents.get(m.id); if (e) emote(e, String(m.e).slice(0, 4), true); }
    else if (m.t === 'gift') { const e = G.ents.get(m.to); if (e && (e === G.me || e.kind === 'bot')) giveCup(e, m.d | 0, String(m.from || '').slice(0, 14)); }
  };
  s.onerror = () => {};
  s.onclose = fail;
}
// Coming back to the tab, or the device getting its network back: do not wait out the pause between tries.
const nudge = () => { if (document.hidden) return; if (retryT) { tries = 0; connect(); } else send({ t: 'hb' }); };
addEventListener('online', nudge); document.addEventListener('visibilitychange', nudge);

/* ---------- main loop ---------- */
// Keyboard walking. Slides along walls; if something small (a lamp post, a table corner) stops you dead while open ground
// is a short sidestep away, it sidesteps for you instead of leaving you stuck on the corner.
function walk(me, dx, dz, st) {
  const x0 = me.x, z0 = me.z; let x = x0, z = z0;
  if (!collide(x + dx * st, z)) x += dx * st; if (!collide(x, z + dz * st)) z += dz * st;
  if ((x - x0) * dx + (z - z0) * dz < st * 0.45) {
    const px = -dz, pz = dx; let best = 0;
    for (const r of [0.15, 0.3, 0.45]) { for (const sd of [1, -1]) if (!collide(x0 + px * sd * r + dx * 0.12, z0 + pz * sd * r + dz * 0.12) && !collide(x0 + px * sd * st, z0 + pz * sd * st)) { best = sd; break; } if (best) break; }
    if (best) { x = x0 + px * best * st; z = z0 + pz * best * st; }
  }
  me.x = x; me.z = z;
}
let last = performance.now(), voiceT = 0, netAcc = 0, stepX = 0, stepZ = 0, stepD = 0, ambT = 6;
function step(t, draw) {
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; G.now += dt; const now = G.now, me = G.me, zn = G.zone;
  for (let i = G.timers.length - 1; i >= 0; i--) if (G.timers[i].t <= now) { const f = G.timers[i].f; G.timers.splice(i, 1); f(); }
  if (me && !me.seat && !G.busy) {
    const U = keys.w || keys.arrowup, Dn = keys.s || keys.arrowdown, L = keys.a || keys.arrowleft, Rt = keys.d || keys.arrowright; let dx = 0, dz = 0;
    if (U) { dx--; dz--; } if (Dn) { dx++; dz++; } if (L) { dx--; dz++; } if (Rt) { dx++; dz--; }
    if (dx || dz) { me.path = null; me.onArrive = null; const l = Math.hypot(dx, dz); dx /= l; dz /= l; walk(me, dx, dz, WALK * dt); me.rot = lerpA(me.rot, Math.atan2(dx, dz), Math.min(1, dt * 14)); }
  }
  if (G.isHost) for (const b of G.bots) botTick(b);
  for (const f of zn.anim) f(dt);
  // camera
  // one camera: follows you while you walk, eases into a close-up on your seat when you sit
  if (me && me.seat) isoFollow(me.seat.x, me.seat.z, dt, 0.72); else if (me) isoFollow(me.x, me.z, dt); else isoFollow(zn.W / 2 + Math.sin(now * 0.07) * zn.W * 0.28, zn.D * 0.6, dt, 1.16); // title screen: a wider shot that drifts along the street. walking in pulls the camera in
  // weather: same sky for everyone. server sends BGC's real weather; offline falls back to a shared pseudo-forecast
  wxT -= dt; if (wxT <= 0) { wxT = 1; if (!G.online) world.wx = simWeather(Date.now()); if (Q.get('wx')) world.wx = { ...world.wx, k: Q.get('wx') }; setWeather(world.wx.k); M.setRain(W.rain * (zn.def.outdoor ? 0.9 : 0.3)); }
  tickWeather(dt, me ? me.x : zn.W / 2, me ? me.z : zn.D / 2); const wet = !!zn.def.outdoor && W.rain > 0.2;
  for (const e of G.ents.values()) {
    if (e.netTy) e.typingUntil = now + 0.4; if (e.netSp) e.sipUntil = now + 0.3;
    e.umb = wet && !(e.seat && e.seat.cover); e.update(dt); const dk = e.pk;
    if (e.seat && e !== me && now < e.typingUntil && dk && dk !== 'phone' && Math.random() < dt * 8) { const [x, y, z] = e.devPos(); puff(x, y, z, e.screen); const d = me ? Math.hypot(e.x - me.x, e.z - me.z) : 6; M.click(0.07 / (1 + d * 0.45), (e.sx / E.vw) * 2 - 1); }
    if (e.cup && e.seat && !DRINKS[e.drink].cold && Math.random() < dt * 1.1) { const s = e.seat, f = s.type === 'focus', lx = f ? 0.36 : 0.42, lz = f ? s.reach - 0.06 : 0.1, c = Math.cos(e.rot), sn = Math.sin(e.rot); puff(e.x + lx * c + lz * sn, (f ? s.surf : s.h) + 0.22, e.z - lx * sn + lz * c, '#ffffff', { vx: 0, vz: 0, vy: 0.35, life: 0.9, s: 0.08 }); }
  }
  // your footsteps, on whatever the floor is made of
  if (me) { const d = me.seat ? 0 : Math.hypot(me.x - stepX, me.z - stepZ); stepX = me.x; stepZ = me.z; if (d > 1e-4 && d < 0.5) { stepD += d; if (stepD > 0.9) { stepD = 0; M.sfx(zn.def.step || 'stepw', 0.17); } } else stepD = 0.55; }
  // the room's own small sounds (cups, pages), now and then, from somewhere to one side. they follow the room slider
  ambT -= dt; if (ambT <= 0) { ambT = rand(5, 13); if (me && zn.def.amb) M.sfx(pick(zn.def.amb), 0.22, rand(-0.8, 0.8), rand(0.9, 1.1), 'room'); }
  if (barista) { const b = barista, c = b.cfg, br = now < brewUntil, off = br ? -(c.range ?? 1) * 0.8 : Math.sin(now * 0.25) * (c.range ?? 0.6); b.pose(dt, { L: br ? [-0.2, -0.25 + Math.sin(now * 14) * 0.12, 0.9] : null, R: br ? [0.2, -0.25 + Math.sin(now * 14 + 2) * 0.12, 0.9] : null }); if (c.axis === 'z') b.g.position.z = c.z + off; else b.g.position.x = c.x + off; }
  tickParts(dt); tickZone(zn);
  // rings, prompts, door signs
  meRing.visible = !!me && !me.seat; if (me) meRing.position.set(me.x, 0.05, me.z);
  const tg = findTarget(); selRing.visible = !!tg; if (tg) { selRing.position.set(tg.x, 0.06, tg.z); selRing.scale.setScalar(1.15 + Math.sin(now * 6) * 0.12); }
  goT -= dt; goRing.visible = goT > 0; if (goT > 0) goRing.scale.setScalar(goT * 2);
  if (UI.menuOpen() && (!me || me.seat || !zn.counters.some((c) => Math.hypot(c.x - me.x, c.z - me.z) < 1.7))) UI.closeMenu();
  if (UI.roomsOpen() && (!me || !zn.doors.some((d) => d.to === 'cowork' && Math.hypot(d.x - me.x, d.z - me.z) < 2.4))) UI.closeRooms();
  if (!me || G.busy || UI.menuOpen() || UI.roomsOpen()) UI.setPrompt(''); // the open menu already says what to do
  else if (me.seat) UI.setPrompt(''); // seated controls live in the dock
  else if (tg) UI.setPrompt(tg.door ? `<kbd>E</kbd>${tg.door.to === 'street' ? 'back to' : tg.door.to === 'cowork' && zn.id === 'street' ? 'rooms at' : 'enter'} ${ZONES[tg.door.to].emoji} ${ZONES[tg.door.to].name}` : tg.counter ? '<kbd>E</kbd>order something' : tg.seat.type === 'focus' ? '<kbd>E</kbd>sit down' : '<kbd>E</kbd>take a seat');
  else UI.setPrompt('');
  for (const t of doorTags) { const [sx, sy, front] = toScreen(t.d.x, 3.1, t.d.z - (zn.id === 'street' ? 0.7 : 0)); const k = front ? (sx | 0) * 8192 + (sy | 0) : -1; if (k !== t.k) { t.k = k; t.el.style.display = front ? '' : 'none'; t.el.style.transform = `translate(${sx | 0}px,${sy | 0}px) translate(-50%,-100%)`; } const n = G.pop[t.d.to] | 0; /* real people in there. nothing when it is only npcs */ const txt = n ? String(n) : ''; if (t.n.textContent !== txt) t.n.textContent = txt; }
  UI.tick(dt);
  netAcc += dt; if (netAcc > 0.095) { netAcc = 0; pushState(); }
  voiceT += dt; if (voiceT > 0.15) { voiceT = 0; if (me) me.voice = V.voice.on ? (V.voice.muted ? 1 : 2) : 0; V.tick(); for (const e of G.ents.values()) { if (e.vk === (e.vk = (e.voice | 0) + (e.talk ? 4 : 0))) continue; e.tag.classList.toggle('vc', !!e.voice); e.tag.classList.toggle('vm', e.voice === 1); e.tag.classList.toggle('talk', !!e.talk); } } // a dot by the name of everyone in the call. it glows while they talk
  if (draw) render(draw === 2);
}
// Pace. This sits open for hours beside real work, so it does not draw more than it has to: about 60 frames a second at most
// (a 120 Hz screen would double the work for nothing you would notice here), and half that while you are not using it: the window is
// in the background, or you have been sitting still for a while. Touch anything and it is back at full rate on the next frame.
let lastFrame = 0, activeAt = performance.now();
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { activeAt = performance.now(); }, { passive: true });
function frame(t) {
  requestAnimationFrame(frame); const me = G.me;
  const rest = !Q.has('norest') && (!document.hasFocus() || (performance.now() - activeAt > 30000 && (!me || (!!me.seat && !me.path))));
  if (t - lastFrame < (rest ? 30 : 10.5)) return; lastFrame = t; step(t, rest ? 2 : 1);
}
// a hidden tab gets no animation frames, but you're still sitting there (that's the point): keep the world and your presence ticking
setInterval(() => { if (!document.hidden) return; const n = Math.min(40, Math.round((performance.now() - last) / 50)); for (let i = 0; i < n; i++) { M.fxDelay(i * 0.05); step(last + 50, false); } M.fxDelay(0); }, 1000);
// A heartbeat out, and a check on what comes back: the server says something every 2.5 s, so a socket that is "open" and has been silent
// for 13 s, and still is 5 s later, is dead without knowing it (a changed network does that). Close it and get back in.
setInterval(() => { send({ t: 'hb' }); const quiet = !!ws && G.online && !document.hidden && performance.now() - heardAt > 13000; if (quiet && suspect && netFail) netFail(); suspect = quiet; }, 5000);
V.setSignal((to, d) => send({ t: 'rtc', to, d }));
addEventListener('pagehide', () => { V.leave(); try { ws && ws.close(); } catch {} });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

/* ---------- boot ---------- */
UI.initUI(); resize(); addEventListener('resize', resize); if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(() => { if (!E.full) resize(); }).observe(app);
enterZone(Q.get('zone') in ZONES ? Q.get('zone') : 'street');
W.onThunder = () => M.thunder();
connect(); requestAnimationFrame(frame);
// The first look. Until now the page is dark with a small ring. It comes up once, whole: the type loaded, a few frames drawn, and the
// server heard from (so the weather and the head count do not change under your eyes). Never later than 2.6 s, whatever is missing.
{
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)), type = document.fonts ? Promise.all([document.fonts.load('800 54px Figtree'), document.fonts.load('700 13px Figtree')]).catch(() => {}) : 0;
  Promise.race([Promise.all([netKnown, type, nap(400)]), nap(2600)]).then(() => { canvas.style.transition = 'opacity .7s'; UI.reveal(); setTimeout(() => { canvas.style.transition = ''; }, 800); });
}
window.ts = { G, ZONES, travel, doSit, standUp, order, enterZone, giveCup };
if (Q.get('auto')) setTimeout(() => { $('#j-name').value = Q.get('auto'); $('#j-go').click(); }, 1900);
