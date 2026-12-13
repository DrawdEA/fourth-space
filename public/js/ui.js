// Everything DOM: profile sheet, hover card, chat, music dock, optional widgets (pomodoro / to-do / calendar).
import { G, $, esc, mmss, store, STATUSES, BRANDS, KINDS, cleanDevs, devLabel, detectDevice, clamp, world, bgcHour, newKey, readKey, showKey } from './state.js';
import { watchEmoji } from './emoji.js';
import { E } from './engine.js';
import { CHARS, TINTS, charOf, tintsOf, lookColor, portrait, randLook, DRINKS } from './avatar.js';
import { STATIONS, player, mix, setMix, toggleMute, sfx, sfxIn } from './music.js';
import { ZONES } from './zones.js';
import * as V from './voice.js';

const all = (s) => [...document.querySelectorAll(s)];
const svg = (p) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICON = { // interface controls are line icons; emoji are only for things with meaning (status, drinks, reactions)
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.3 3.9C7.3 3.3 6 4 6 5.2v13.6c0 1.2 1.3 1.9 2.3 1.3l11-6.8c1-.6 1-2 0-2.6z"/></svg>', pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="3.5" width="5" height="17" rx="1.4"/><rect x="14" y="3.5" width="5" height="17" rx="1.4"/></svg>', next: svg('<path d="M5 5l10 7-10 7z" fill="currentColor"/><path d="M19 5v14"/>'), menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  vol: svg('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M16 9a4.2 4.2 0 010 6M18.6 6.4a8 8 0 010 11.2"/>'), mute: svg('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M16.5 9.5l4 5M20.5 9.5l-4 5"/>'),
};
Object.assign(ICON, { key: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15.500" r="4.300"/><path d="M11.100 12.400L20 3.500M15.700 7.800l3 3"/></svg>', mic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3"/></svg>', micOff: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3M4 3.500l16 17"/></svg>' });
const WX = { clear: ['☀️', 'clear'], cloudy: ['☁️', 'cloudy'], rain: ['🌧️', 'raining'], storm: ['⛈️', 'stormy'] };

/* ---------- interface size: small / large / huge. large is the default; small screens are capped so everything still fits ---------- */
const SIZES = { s: 1, m: 1.25, l: 1.5 }, appEl = $('#app'); let uiPref = store.get('ui-size', 'm'); if (!SIZES[uiPref]) uiPref = 'm';
export let uiZ = 1;
export function applyScale() {
  const r = appEl.getBoundingClientRect(), z = Math.max(1, Math.min(SIZES[uiPref], r.width / 960, r.height / 480));
  uiZ = Math.floor(z * 100) / 100; appEl.style.setProperty('--ui', uiZ); appEl.classList.toggle('compact', r.width / uiZ < 959); // narrower than this and the chat, the music bar and the tools no longer fit side by side
  all('[data-size]').forEach((b) => b.classList.toggle('on', b.dataset.size === uiPref));
}
function setSize(k) { uiPref = k; store.set('ui-size', k); applyScale(); }

/* ---------- prompt + toast ---------- */
const promptEl = $('#prompt'); let promptHtml = '', toastUntil = 0;
export function setPrompt(h) { if (G.now < toastUntil || h === promptHtml) return; promptHtml = h; promptEl.hidden = !h; promptEl.innerHTML = h; }
export function toast(h, sec = 2.2) { toastUntil = 0; setPrompt(h); toastUntil = G.now + sec; }

/* ---------- profile sheet (join + edit) ---------- */
const detected = detectDevice();
let draft = { name: '', st: 1, ins: '', doing: '', devs: detected, look: randLook(), ...store.get('profile', {}) };
draft.devs = Array.isArray(draft.devs) ? cleanDevs(draft.devs) : detected; delete draft.dev;
function paintSheet() {
  portrait(draft.look, $('#pv')); const tn = tintsOf(draft.look);
  all('#j-cols button').forEach((b) => b.classList.toggle('on', tn[+b.dataset.t] === +b.dataset.c));
  all('#j-st button').forEach((b) => b.classList.toggle('on', +b.dataset.i === draft.st));
  all('#j-devs select').forEach((s) => (s.value = draft.devs[+s.dataset.i])); const n = draft.devs.filter(Boolean).length;
  $('#j-setup').textContent = ['no devices, just hanging out', 'one device', 'two devices, side by side', 'laptop, tablet and phone on the table'][n];
}
function readSheet() {
  draft.name = ($('#j-name').value.trim() || 'guest' + ((Math.random() * 90 + 10) | 0)).toLowerCase().slice(0, 14);
  draft.ins = $('#j-ins').value.trim().slice(0, 28); draft.doing = $('#j-doing').value.trim().slice(0, 40);
  store.set('profile', draft); return { ...draft, look: [...draft.look] };
}
const joinEl = $('#join'), coarse = matchMedia('(pointer: coarse)').matches; let joinTok = 0;
function sheetMode(m) { // 'title' or 'edit'
  joinEl.className = m; $('#j-sheet').classList.toggle('panel', m === 'edit'); $('#j-card').classList.toggle('panel', m === 'title');
  $('#j-back').hidden = !!G.me; $('#j-edt').textContent = G.me ? 'your profile' : 'make it yours';
}
export function openProfile() { // re-open the sheet as an editor
  joinTok++; sheetMode('edit'); $('#j-music').closest('label').hidden = true; $('#j-go').textContent = 'save'; joinEl.hidden = false;
}
export function meChip() { const p = G.profile; if (!p) return; const b = $('#b-me'); b.hidden = false; b.innerHTML = `<i style="background:${lookColor(p.look)}"></i><span>${esc(p.name)} ${STATUSES[p.st].e}</span>`; }

/* ---------- hover card: what someone is up to ---------- */
const cardEl = $('#card'); let cardHtml = '', cardT = 0;
function cardHTML(e, pinned) {
  const st = STATUSES[e.prof.st] || STATUSES[4], bits = [esc(devLabel(e.prof.devs)) || 'no devices'];
  if (e.music) bits.push('🎧 ' + esc(e.music));
  if (e.pomo && e.pomo.end > Date.now()) bits.push(`🍅 ${e.pomo.m} ${mmss(Math.ceil((e.pomo.end - Date.now()) / 1000))}`);
  if (e.cup) bits.push(`${DRINKS[e.drink].e} ${DRINKS[e.drink].k}`);
  let h = `<div class="c-top"><i style="background:${lookColor(e.look)}"></i><b>${esc(e.name)}</b>${e.npc ? '<em class="npc">npc</em>' : e === G.me ? '<em>you</em>' : ''}</div>`;
  if (e.npc) { h += `<div class="c-line">🤖 not a real person</div>`; if (e.prof.doing) h += `<div class="c-doing">pretend task: “${esc(e.prof.doing)}”</div>`; } // an npc never passes for someone
  else { h += `<div class="c-line">${st.e} ${st.l}${e.prof.ins ? ` at <span>${esc(e.prof.ins)}</span>` : ''}</div>`; if (e.prof.doing) h += `<div class="c-doing">“${esc(e.prof.doing)}”</div>`; }
  h += `<div class="c-bits">${bits.join(', ')}</div>`;
  if (pinned && e !== G.me) h += `<div class="row"><button data-a="wave">👋 wave</button><button data-a="gift">☕ treat</button>${e.music ? '<button data-a="tune">🎧 tune in</button>' : ''}</div>`;
  return h;
}
function tickCard() {
  let e = G.pin || G.hover;
  if (e && !G.ents.has(e.id)) { if (G.pin === e) G.pin = null; if (G.hover === e) G.hover = null; e = null; }
  if (!e || e.hid) { if (!cardEl.hidden) { cardEl.hidden = true; cardHtml = ''; } return; }
  const pinned = e === G.pin, h = cardHTML(e, pinned);
  if (h !== cardHtml) { cardHtml = h; cardEl.innerHTML = h; cardEl.classList.toggle('pin', pinned); cardEl.hidden = false; }
  // the card lives in the scaled interface layer: work in that layer's units (screen px / scale)
  const z = uiZ, w = 216, ch = cardEl.offsetHeight || 90, x = clamp((e.sx + 24) / z, 6, E.vw / z - w - 6), y = clamp((e.sy - 12) / z, 6, E.vh / z - ch - 6);
  cardEl.style.transform = `translate(${x | 0}px,${y | 0}px)`;
}

/* ---------- chat ---------- */
const chatEl = $('#chat'), logEl = $('#chat-log'), chatIn = $('#chat-in'); let unread = 0;
function badge() { const b = $('#chat-n'); b.hidden = !unread; b.textContent = unread; }
export function chatLine(name, text, cls) {
  const d = document.createElement('div'); if (cls) d.className = cls;
  if (cls === 'sys') d.textContent = text; else { const b = document.createElement('b'); b.textContent = name + ' '; d.append(b, document.createTextNode(text)); }
  logEl.appendChild(d); while (logEl.children.length > 80) logEl.firstChild.remove(); logEl.scrollTop = logEl.scrollHeight;
  if (chatEl.classList.contains('min') && !cls) { unread++; badge(); } // only live lines from others count as unread
}
export const sysLine = (t) => chatLine('', t, 'sys');
export function clearChat() { logEl.textContent = ''; unread = 0; badge(); }
export function openChat(focus) { if (chatEl.classList.contains('min')) sfx('open', 0.16); chatEl.classList.remove('min'); unread = 0; badge(); logEl.scrollTop = logEl.scrollHeight; if (focus) chatIn.focus(); }

/* ---------- music dock ---------- */
function syncMusic() {
  const st = player.station, zn = G.zone;
  const pb = $('#mu-play'), ic = player.playing ? 'pause' : 'play'; if (pb.dataset.ic !== ic) { pb.dataset.ic = ic; pb.innerHTML = ICON[ic]; } // only swap the glyph when it changes, so a click never lands on a node that is being replaced
  pb.classList.toggle('wait', player.playing && player.loading); pb.title = player.playing ? 'pause' : 'play'; $('#mu-name').textContent = st.name;
  $('#mu-tag').textContent = !player.playing ? 'paused' : player.loading ? 'connecting…' : (player.mode === 'house' && zn ? `playing in ${zn.def.name}` : st.tag);
  if (G.me) G.me.music = player.playing ? st.name : '';
  const house = zn ? STATIONS.find((s) => s.id === player.house) : null;
  $('#mu-stations').innerHTML = `<div class="st${player.mode === 'house' ? ' on' : ''}" data-id="house"><b>🏠 whatever's on here</b><span>${house ? esc(house.name) : ''}</span></div>` +
    STATIONS.map((s) => `<div class="st${player.mode !== 'house' && player.id === s.id ? ' on' : ''}" data-id="${s.id}"><b>${esc(s.name)}</b><span>${esc(s.tag)}</span></div>`).join('');
}

/* ---------- optional widgets ---------- */
const open = store.get('w-open', {});
function showW(k, on, quiet) { if (!quiet && on !== !$('#w-' + k).hidden) sfx(on ? 'open' : 'close', 0.16); open[k] = on; store.set('w-open', open); $('#w-' + k).hidden = !on; all(`#dock [data-w="${k}"]`).forEach((b) => b.classList.toggle('on', on)); }
// pomodoro: quiet, no popups, but you can follow it by ear. a switch when you start or pause, three clock ticks as a phase runs out,
// two bells for a break, a rising three-note call back to focus. one line of text when the phase flips.
let poF = 25, poB = 5;
function pomoPaint() {
  const p = G.pomo, left = p ? p.left : poF * 60, t = $('#po-time');
  t.textContent = mmss(Math.max(0, left)); t.classList.toggle('break', !!p && p.m === 'break');
  $('#po-mode').textContent = !p ? 'ready' : (p.m === 'focus' ? 'focus' : 'break') + (p.run ? '' : ', paused'); $('#po-go').textContent = p && p.run ? 'pause' : p ? 'resume' : 'start';
  const total = (p && p.m === 'break' ? poB : poF) * 60, arc = $('#po-arc'); arc.style.strokeDashoffset = 175.93 * (1 - (p ? 1 - left / total : 0)) ; arc.classList.toggle('break', !!p && p.m === 'break'); // ring fills as the session runs
  if (G.me) G.me.pomo = p && p.run ? { m: p.m, end: p.end } : null;
}
function pomoTick() {
  const p = G.pomo; if (!p || !p.run) return; const left = Math.ceil((p.end - Date.now()) / 1000);
  if (left <= 0) { p.m = p.m === 'focus' ? 'break' : 'focus'; p.left = Math.round((p.m === 'focus' ? poF : poB) * 60); p.end = Date.now() + p.left * 1000; if (p.m === 'break') { sfx('bell', 0.45); sfxIn(0.55, 'bell', 0.32, 0, 1.26); } else { sfx('bong', 0.42); sfxIn(0.2, 'bong', 0.42, 0, 1.26); sfxIn(0.4, 'chime', 0.4, 0, 1.5); } toast(p.m === 'break' ? 'break time' : 'back to focus', 3.5); pomoPaint(); }
  else if (left !== p.left) { p.left = left; if (left <= 3) sfx('tick', 0.26); pomoPaint(); }
}
// to-do
let tasks = store.get('tasks', []);
function renderTasks() {
  const el = $('#tasks'); el.textContent = '';
  if (!tasks.length) { const d = document.createElement('div'); d.className = 'empty'; d.textContent = 'no tasks yet'; el.appendChild(d); }
  const dn = tasks.filter((t) => t.done).length; $('#t-bar').style.width = (tasks.length ? (dn / tasks.length) * 100 : 0) + '%'; $('#t-count').hidden = !tasks.length;
  for (const t of tasks) {
    const r = document.createElement('div'); r.className = 'task' + (t.done ? ' done' : '');
    const c = document.createElement('button'); c.className = 'ck'; c.title = t.done ? 'not done' : 'done'; c.innerHTML = t.done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''; c.onclick = () => { t.done = !t.done; if (t.done) { sfx('done', 0.24); G.act.emote && G.act.emote('✅'); } store.set('tasks', tasks); renderTasks(); };
    const l = document.createElement('span'); l.textContent = t.t;
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.onclick = () => { tasks = tasks.filter((o) => o !== t); store.set('tasks', tasks); renderTasks(); };
    r.append(c, l, x); el.appendChild(r);
  }
  $('#t-count').textContent = tasks.length ? `${dn} of ${tasks.length}` : '';
}
// calendar: a local agenda for today. (real Google / Apple Calendar sync needs sign-in, not built yet.)
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let events = store.get('events', []).filter((e) => e.date >= today()); const pinged = new Set();
const minsUntil = (e) => { const [h, m] = e.time.split(':').map(Number), d = new Date(); return h * 60 + m - (d.getHours() * 60 + d.getMinutes()); };
const fmtTime = (t) => { const [h, m] = t.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }; // the way this device writes times: 10:18 PM, or 22:18
const fmtIn = (m) => (m <= 0 ? 'now' : 'in ' + (m >= 60 ? `${Math.floor(m / 60)} hr ` : '') + (m % 60 || m < 60 ? `${m % 60} min` : '').trim());
function renderCal() {
  $('#cal-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const list = events.filter((e) => e.date === today()).sort((a, b) => a.time.localeCompare(b.time)), el = $('#cal-list'); el.textContent = '';
  if (!list.length) { const d = document.createElement('div'); d.className = 'empty'; d.textContent = 'nothing scheduled today'; el.appendChild(d); }
  for (const e of list) {
    const r = document.createElement('div'); r.className = 'ev' + (minsUntil(e) < 0 ? ' past' : ''); const b = document.createElement('b'); b.textContent = fmtTime(e.time); const s = document.createElement('span'); s.textContent = e.title;
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.onclick = () => { events = events.filter((o) => o !== e); store.set('events', events); renderCal(); }; r.append(b, s, x); el.appendChild(r);
  }
  const nx = list.find((e) => minsUntil(e) >= 0); $('#cal-next').textContent = nx ? `next: ${nx.title}, ${fmtIn(minsUntil(nx)).trim()}` : list.length ? 'nothing else today' : '';
}
function calTick() { // one gentle nudge 5 minutes out, one at start
  for (const e of events) { if (e.date !== today()) continue; const m = minsUntil(e);
    if (m <= 5 && m > 0 && !pinged.has(e.id + 'a')) { pinged.add(e.id + 'a'); toast(`${esc(e.title)} in ${m} min`, 5); sfx('remind', 0.2); }
    if (m === 0 && !pinged.has(e.id + 'b')) { pinged.add(e.id + 'b'); toast(`${esc(e.title)} is starting`, 5); sfx('chime', 0.32); } }
  if (!$('#w-cal').hidden) renderCal();
}

/* ---------- zone chrome ---------- */
export function setZone(z) {
  $('#where').textContent = `${z.def.emoji} ${z.def.name}`; $('#b-room').hidden = !G.room; if (G.room) $('#b-room').innerHTML = ICON.key + showKey(G.room); $('#chat-zone').textContent = z.def.name.toLowerCase(); $('#chat-in').placeholder = z.def.quiet ? 'whisper something…' : 'say something…';
  $('#labels').classList.toggle('quiet', !!z.def.quiet); closeMenu(); syncMusic();
}
/* ---------- voice: a call among the people in a private room. the button joins, then mutes; the × leaves ---------- */
let vTxt = '';
function paintVoice() {
  const show = !!G.room && G.online && !!G.me, v = V.voice, n = V.inCall(); $('#b-voice').hidden = !show; $('#b-hang').hidden = !(show && v.on);
  if (!show) { if (v.on) V.leave(); return; }
  const t = v.busy ? 'asking…' : !v.on ? (n ? `join voice (${n} in)` : 'join voice') : (v.muted ? 'muted' : 'mic on') + (n > 1 ? ` (${n})` : '');
  if (t !== vTxt) { vTxt = t; $('#b-voice').innerHTML = (v.on && v.muted ? ICON.micOff : ICON.mic) + t; $('#b-voice').classList.toggle('live', v.on && !v.muted); $('#b-voice').title = v.on ? (v.muted ? 'unmute your microphone' : 'mute your microphone') : 'talk with the people in this room'; }
}
function initVoice() {
  V.voice.onChange = paintVoice;
  $('#b-voice').onclick = async () => {
    const v = V.voice; if (v.busy) return;
    if (v.on) { V.setMuted(!v.muted); sfx('switch', 0.22, 0, v.muted ? 0.8 : 1); return; }
    const err = await V.join(); if (err) { sfx('err', 0.2); return toast(esc(err), 5); }
    sfx('join', 0.24); const n = V.inCall() - 1; toast(n ? `you're in the call with ${n} ${n === 1 ? 'other' : 'others'}` : 'voice is on. others in the room can join', 3.5);
  };
  $('#b-hang').onclick = () => { V.leave(); sfx('close', 0.2); toast('left the call', 2); };
}
/* ---------- private rooms: the panel at Fort Co-work's door, and the key chip while you are in one ---------- */
const roomsEl = $('#rooms'); let recent = store.get('rooms', []).map(readKey).filter(Boolean);
export const roomsOpen = () => !roomsEl.hidden;
export function closeRooms() { if (roomsEl.hidden) return; roomsEl.hidden = true; const a = document.activeElement; if (a && roomsEl.contains(a)) a.blur(); }
export function rememberRoom(k) { recent = [k, ...recent.filter((x) => x !== k)].slice(0, 3); store.set('rooms', recent); }
export function openRooms() {
  $('#r-recent').innerHTML = recent.length ? '<span>been to</span>' + recent.map((k) => `<button data-k="${k}">${showKey(k)}</button>`).join('') : ''; $('#r-code').value = '';
  if (roomsEl.hidden) sfx('open', 0.16); roomsEl.hidden = false;
}
const inviteUrl = (k) => `${location.origin}${location.pathname}?room=${k}`;
async function copyInvite(k) { try { await navigator.clipboard.writeText(inviteUrl(k)); return true; } catch { return false; } }
function goRoom(k, mine) { rememberRoom(k); G.act.room(k, mine); }
const menuEl = $('#menu');
export function openMenu(counter) { $('#menu-items').innerHTML = counter.menu.map((i) => `<button data-d="${i}"><em>${DRINKS[i].e}</em>${DRINKS[i].k}</button>`).join(''); if (menuEl.hidden) sfx('open', 0.16); menuEl.hidden = false; }
export function closeMenu() { menuEl.hidden = true; }
export const menuOpen = () => !menuEl.hidden;

let uiT = 1, slowT = 0, wxTxt = '', popTxt = '', jpTxt = '', cupKey = '-';
// the first look: called once, when everything on the title is ready to be seen
export function reveal() { uiT = 1; tick(0); appEl.classList.remove('boot'); if (!coarse && !joinEl.hidden) $('#j-name').focus({ preventScroll: true }); }
export function tick(dt) {
  tickCard(); pomoTick(); uiT += dt; slowT += dt;
  if (uiT > 0.5) {
    uiT = 0; const me = G.me; let n = 0; for (const e of G.ents.values()) if (!e.npc) n++; const npcs = G.ents.size - n; // people are counted, npcs are named as npcs
    const pt = G.retry ? 'reconnecting…' : `${n} here${npcs ? `, ${npcs} npcs` : ''}${G.online ? '' : ', offline'}`; if (pt !== popTxt) { popTxt = pt; $('#pop').textContent = pt; $('#who-n').textContent = n; }
    if (!me) { let city = 0; for (const k in G.pop) city += G.pop[k] | 0; const jt = !G.online ? (G.solo ? 'offline' : 'connecting…') : city ? `${city} ${city === 1 ? 'person' : 'people'} here now` : 'nobody here yet'; if (jt !== jpTxt) { jpTxt = jt; $('#j-pop').textContent = jt; } }
    $('#b-stand').hidden = !(me && me.seat); paintVoice();
    const h = bgcHour(), hh = Math.floor(h), w = WX[world.wx.k] || WX.clear, ic = world.wx.k === 'clear' && (h < 5.8 || h > 18.4) ? '🌙' : w[0];
    const tm = `${((hh + 11) % 12) + 1}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`, sky = `${world.wx.temp}° and ${w[1]}`, wt = `${ic} ${tm}, ${sky}`; if (wt !== wxTxt) { wxTxt = wt; $('#wx').textContent = wt; $('#j-wx').textContent = `${ic} ${tm} in BGC, ${sky}`; }
    const dk = me && me.cup ? me.drink + ':' + me.level : ''; if (dk !== cupKey) { cupKey = dk; $('#hb-drink').classList.toggle('off', !dk); $('#hb-cup').textContent = dk ? DRINKS[me.drink].e : '☕'; $('#hb-pips').innerHTML = dk ? Array.from({ length: 6 }, (_, i) => `<i${i < me.level ? '' : ' class="o"'}></i>`).join('') : ''; $('#hb-drink').title = dk ? `sip your ${DRINKS[me.drink].k} (q)` : 'no drink yet. order at a counter'; }
    if (!$('#who').hidden) $('#who').innerHTML = [...G.ents.values()].sort((a, b) => !!a.npc - !!b.npc || (b === me) - (a === me) || a.name.localeCompare(b.name)).map((e) => `<div${e.npc ? ' class="n"' : ''}><i style="background:${lookColor(e.look)}"></i>${esc(e.name)}${e === me ? ' (you)' : ''}${e.voice ? `<b class="vc${e.voice === 1 ? ' vm' : ''}${e.talk ? ' talk' : ''}"></b>` : ''}<span>${e.npc ? 'npc' : `${(STATUSES[e.prof.st] || STATUSES[4]).e} ${esc(e.prof.ins || (STATUSES[e.prof.st] || STATUSES[4]).l)}`}</span></div>`).join('');
  }
  if (slowT > 15) { slowT = 0; calTick(); }
}

export function initUI() {
  // profile sheet
  $('#j-st').innerHTML = STATUSES.map((s, i) => `<button data-i="${i}">${s.e} ${s.q}</button>`).join('');
  $('#j-devs').innerHTML = KINDS.map((k, i) => `<label><span>${k}</span><select data-i="${i}"><option value="">none</option>${BRANDS[k].map((b) => `<option value="${b.k}">${b.l}</option>`).join('')}</select></label>`).join('');
  $('#j-det').textContent = `detected: ${devLabel(detected)}`;
  $('#j-name').value = draft.name; $('#j-ins').value = draft.ins; $('#j-doing').value = draft.doing;
  all('#j-st button').forEach((b) => (b.onclick = () => { draft.st = +b.dataset.i; sfx('pick', 0.26); paintSheet(); }));
  all('#j-devs select').forEach((s) => (s.onchange = () => { draft.devs[+s.dataset.i] = s.value; paintSheet(); }));
  $('#j-shuf').onclick = () => { draft.look = randLook(); paintSheet(); };
  const setLook = (f) => { const l = [...tintsOf(draft.look), 9, charOf(draft.look)]; f(l); draft.look = l; sfx('pick', 0.26); paintSheet(); };
  $('#pv').onclick = () => setLook((l) => { l[5] = (l[5] + 1) % CHARS.length; }); // click the picture: next character, colours kept
  $('#j-cols').innerHTML = TINTS.map((t, i) => `<div class="crow"><span>${t.k}</span><button data-t="${i}" data-c="-1" class="sw auto" title="as the character comes"></button>${t.cs.map((c, j) => `<button data-t="${i}" data-c="${j}" class="sw" style="--c:${c}" title="${t.k}"></button>`).join('')}</div>`).join('');
  all('#j-cols button').forEach((b) => (b.onclick = () => setLook((l) => { l[+b.dataset.t] = +b.dataset.c; })));
  const go = () => {
    const p = readSheet(), tok = ++joinTok; joinEl.classList.add('out'); setTimeout(() => { if (tok === joinTok) { joinEl.hidden = true; joinEl.classList.remove('out'); } }, 460); // fades out while the camera moves in
    if (G.me) G.act.saveProfile(p);
    else {
      appEl.classList.remove('pre'); appEl.classList.add('enter'); setTimeout(() => appEl.classList.remove('enter'), 1400); G.act.join(p, $('#j-music').checked);
      const n = store.get('visits', 0); store.set('visits', n + 1); // the controls, said once you are standing in the street, the first few visits only
      if (n < 3) toast(coarse ? 'tap anywhere to walk. tap a seat, door or counter to use it' : '<kbd>WASD</kbd>or click to walk, <kbd>E</kbd>to sit, enter or order', 7);
    }
    meChip();
  };
  $('#j-go').onclick = go; ['#j-name', '#j-ins', '#j-doing'].forEach((s) => $(s).addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }));
  $('#j-cust').onclick = () => sheetMode('edit'); $('#j-back').onclick = () => sheetMode('title');
  $('#b-me').onclick = openProfile; paintSheet(); initVoice();
  // private rooms
  const inv = readKey(new URLSearchParams(location.search).get('room')); if (inv) { $('#j-inv').hidden = false; $('#j-go').textContent = 'join the room'; }
  $('#r-x').onclick = closeRooms; $('#r-floor').onclick = () => G.act.openFloor();
  $('#r-rent').onclick = async () => { const k = newKey(), ok = await copyInvite(k); goRoom(k, true); toast(`room ${showKey(k)} is yours. ${ok ? 'invite link copied' : 'tap the key at the top to copy the invite link'}`, 6); };
  const joinTyped = () => { const k = readKey($('#r-code').value); if (!k) { sfx('err', 0.24); return toast('that key doesn\'t look right. keys are 6 letters and numbers', 3); } goRoom(k, false); toast(`private room ${showKey(k)}`, 3.5); };
  $('#r-join').onclick = joinTyped; $('#r-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinTyped(); });
  $('#r-recent').addEventListener('click', (ev) => { const b = ev.target.closest('[data-k]'); if (b) { goRoom(b.dataset.k, false); toast(`private room ${showKey(b.dataset.k)}`, 3.5); } });
  $('#b-room').onclick = async () => { if (!G.room) return; const ok = await copyInvite(G.room); sfx('ok', 0.2); toast(ok ? 'invite link copied' : `invite: ${esc(inviteUrl(G.room))}`, ok ? 4 : 9); };
  // card + who
  cardEl.addEventListener('click', (ev) => { const a = ev.target.closest('[data-a]'); if (a && G.pin) { const e = G.pin; G.pin = null; G.act[a.dataset.a](e); } });
  $('#b-who').onclick = () => { const w = $('#who'); w.hidden = !w.hidden; uiT = 1; if (!w.hidden) w.style.top = (($('#topright').getBoundingClientRect().bottom - $('#ui').getBoundingClientRect().top) / uiZ + 8) + 'px'; }; /* opens under the buttons, however many rows of them there are */
  // chat
  $('#chat-head').onclick = () => { if (chatEl.classList.contains('min')) openChat(true); else { chatEl.classList.add('min'); sfx('close', 0.16); } };
  chatIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = chatIn.value.trim(); chatIn.value = ''; if (v) G.act.chat(v); } else if (e.key === 'Escape') chatIn.blur(); });
  // music
  player.onChange = syncMusic; player.onFail = (n) => toast(`couldn't reach ${esc(n)}, playing Fourth Space Lofi instead`, 4);
  $('#mu-play').onclick = () => player.toggle();
  all('[data-size]').forEach((b) => (b.onclick = () => { sfx('pick', 0.26); setSize(b.dataset.size); }));
  $('#b-size').onclick = () => { const ks = Object.keys(SIZES); setSize(ks[(ks.indexOf(uiPref) + 1) % ks.length]); toast(`interface size: ${{ s: 'small', m: 'large', l: 'huge' }[uiPref]}`, 1.4); };
  applyScale(); addEventListener('resize', applyScale); if (window.visualViewport) window.visualViewport.addEventListener('resize', applyScale); if (window.ResizeObserver) new ResizeObserver(applyScale).observe(appEl);
  // a clicked button must not keep keyboard focus, or the next Enter / Space would press it again (music toggling when you meant to chat)
  appEl.addEventListener('click', () => { const b = document.activeElement; if (b && b.tagName === 'BUTTON') b.blur(); }); $('#mu-next').onclick = () => player.next(); $('#mu-next').innerHTML = ICON.next; $('#mu-more').innerHTML = ICON.menu; $('#b-mute').innerHTML = ICON.vol;
  $('#mu-vol').value = player.lv * 100; $('#mu-vol').oninput = (e) => player.setVol(e.target.value / 100);
  $('#mu-more').onclick = () => { const l = $('#mu-list'); l.hidden = !l.hidden; appEl.classList.toggle('mu-open', !l.hidden); sfx(l.hidden ? 'close' : 'open', 0.16); };
  $('#mu-stations').addEventListener('click', (ev) => { const r = ev.target.closest('.st'); if (r) { sfx('pick', 0.26); player.pick(r.dataset.id); } });
  for (const k of ['room', 'rain', 'keys', 'fx']) { const el = $('#m-' + k); el.value = mix[k] * 100; el.oninput = () => setMix(k, el.value / 100); }
  $('#b-mute').onclick = () => { const m = toggleMute(); V.setDeaf(m); $('#b-mute').innerHTML = m ? ICON.mute : ICON.vol; };
  // dock + widgets
  all('#hotbar [data-emo]').forEach((b) => (b.onclick = () => G.act.emote(b.dataset.emo)));
  $('#hb-drink').onclick = () => G.act.sip(); $('#b-stand').onclick = () => G.act.standUp();
  all('#dock [data-w]').forEach((b) => (b.onclick = () => showW(b.dataset.w, $('#w-' + b.dataset.w).hidden)));
  all('[data-close]').forEach((b) => (b.onclick = () => showW(b.dataset.close, false)));
  for (const k of ['pomo', 'todo', 'cal']) showW(k, !!open[k] && innerWidth > 700, true);
  $('#po-go').onclick = () => { let p = G.pomo; if (!p) p = G.pomo = { m: 'focus', left: Math.round(poF * 60), run: false }; if (p.run) { p.left = Math.max(0, Math.ceil((p.end - Date.now()) / 1000)); p.run = false; sfx('switch', 0.22, 0, 0.8); } else { p.end = Date.now() + p.left * 1000; p.run = true; sfx('switch', 0.3); } pomoPaint(); };
  $('#po-reset').onclick = () => { if (G.pomo) sfx('close', 0.2); G.pomo = null; pomoPaint(); };
  // lengths: two presets and your own. the choice and your own numbers are remembered
  const cust = { f: 45, b: 10, ...store.get('po-custom', {}) }, cf = $('#po-cf'), cb = $('#po-cb'), btns = all('#po-len button'); cf.value = cust.f; cb.value = cust.b;
  const pickLen = (i, reset) => { const b = btns[i] || btns[0], own = b.dataset.k === 'custom'; poF = own ? cust.f : +b.dataset.f; poB = own ? cust.b : +b.dataset.b; btns.forEach((x) => x.classList.toggle('on', x === b)); $('#po-custom').hidden = !own; store.set('po-len', btns.indexOf(b)); if (reset) G.pomo = null; pomoPaint(); };
  btns.forEach((b, i) => (b.onclick = () => { sfx('pick', 0.26); pickLen(i, true); }));
  const setOwn = () => { cust.f = clamp(Math.round(+cf.value) || 25, 1, 180); cust.b = clamp(Math.round(+cb.value) || 5, 1, 60); store.set('po-custom', cust); pickLen(2, true); };
  for (const el of [cf, cb]) { el.oninput = setOwn; el.onblur = () => { cf.value = cust.f; cb.value = cust.b; }; el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); }); }
  pickLen(store.get('po-len', 0), false);
  pomoPaint();
  $('#t-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = e.target.value.trim().slice(0, 48); e.target.value = ''; if (v) { tasks.push({ t: v, done: false }); if (tasks.length > 20) tasks.shift(); store.set('tasks', tasks); renderTasks(); } } });
  renderTasks();
  const addEv = () => { const t = $('#cal-time').value, title = $('#cal-title').value.trim(); if (!t || !title) return; events.push({ id: Date.now() + '', date: today(), time: t, title }); store.set('events', events); $('#cal-title').value = ''; renderCal(); };
  $('#cal-add').onclick = addEv; $('#cal-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') addEv(); });
  { const d = new Date(); d.setMinutes(d.getMinutes() + 30); $('#cal-time').value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; } renderCal();
  $('#menu-items').addEventListener('click', (ev) => { const b = ev.target.closest('[data-d]'); if (b) G.act.order(+b.dataset.d); });
  all('button[title]').forEach((b) => { if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', b.title); }); // icon-only buttons get a spoken name
  watchEmoji($('#app'));
}
