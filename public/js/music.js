// Sound: the music player (radio streams + a built-in generated lofi station), ambience, sound effects.
import { G, store, pick, clamp } from './state.js';

// Radio streams are SomaFM (listener-supported, somafm.com). Fine for a prototype; needs their OK before a commercial launch.
export const STATIONS = [
  { id: 'gen', name: 'Fourth Space Lofi', tag: 'lofi beats, made live' },
  { id: 'fluid', name: 'Fluid', tag: 'lofi & instrumental hip-hop' },
  { id: 'groovesalad', name: 'Groove Salad', tag: 'ambient downtempo' },
  { id: 'lush', name: 'Lush', tag: 'mellow vocals' },
  { id: 'dronezone', name: 'Drone Zone', tag: 'deep ambient, no beats' },
  { id: 'defcon', name: 'DEF CON Radio', tag: 'focus electronica' },
  { id: 'beatblender', name: 'Beat Blender', tag: 'late-night deep house' },
  { id: 'secretagent', name: 'Secret Agent', tag: 'lounge & spy jazz' },
  { id: 'vaporwaves', name: 'Vaporwaves', tag: 'vaporwave' },
];
const byId = (id) => STATIONS.find((s) => s.id === id) || STATIONS[0];
const HOSTS = ['ice6', 'ice4', 'ice2'];

let AC = null, master = null, musicG = null, noiseBuf = null, roomG = null, rainG = null, muted = false;
export const mix = { keys: store.get('mix-keys', 0.6), room: store.get('mix-room', 0.4), rain: store.get('mix-rain', 0), fx: store.get('mix-fx', 0.6) };
export function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);
  musicG = AC.createGain(); musicG.gain.value = 0; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300; lp.Q.value = 0.4; musicG.connect(lp).connect(master); // dark, like a worn tape
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const n = noiseBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  const len = AC.sampleRate * 4, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  const src = AC.createBufferSource(); src.buffer = buf; src.loop = true; const l2 = AC.createBiquadFilter(); l2.type = 'lowpass'; l2.frequency.value = 520; roomG = AC.createGain(); src.connect(l2).connect(roomG).connect(master); src.start();
  const rs = AC.createBufferSource(); rs.buffer = noiseBuf; rs.loop = true; const h1 = AC.createBiquadFilter(); h1.type = 'highpass'; h1.frequency.value = 900; const l1 = AC.createBiquadFilter(); l1.type = 'lowpass'; l1.frequency.value = 6500; rainG = AC.createGain(); rs.connect(h1).connect(l1).connect(rainG).connect(master); rs.start();
  kitGet = kitRaw.then((b) => b && AC.decodeAudioData(b)).then((buf) => { kit = buf || null; }).catch(() => {});
  setMix();
}
let wxRain = 0;
export function setMix(k, v) { if (k) { mix[k] = v; store.set('mix-' + k, v); } if (roomG) roomG.gain.value = mix.room * 0.12; if (rainG) rainG.gain.value = Math.max(mix.rain, wxRain) * 0.1; }
export function setRain(v) { if (Math.abs(v - wxRain) > 0.02) { wxRain = v; setMix(); } } // weather drives the rain bed; the slider only adds to it
export const thunder = () => { noise(0.5, 2.6, 90, 0.7, 'lowpass'); noise(0.22, 1.2, 240, 0.6, 'lowpass'); };
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.9; stream.muted = muted; return muted; }
function noise(vol, dur, freq, q, type = 'bandpass', pan = 0, dest) {
  if (!AC || muted) return; const t = AC.currentTime, s = AC.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.7 + Math.random() * 0.7;
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out = g; if (AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); out = p; }
  s.connect(f).connect(g); out.connect(dest || master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
export const hiss = () => noise(0.07 * mix.fx, 1.6, 3500, 0.6, 'highpass'); // milk steamer

/* ---------- sound effects: recorded samples (Kenney, CC0), all in one small file. built by tools/build-sfx.mjs ----------
   KIT: name → where it sits in the file, [[start, length], …] in seconds. several entries = variations, picked at random. */
const KIT = {tap:[[0.06,0.01],[0.19,0.01]],pick:[[0.32,0.043],[0.483,0.043]],open:[[0.646,0.142]],close:[[0.909,0.148]],ok:[[1.177,0.539]],done:[[1.835,0.29]],join:[[2.245,0.487]],remind:[[2.852,0.331]],err:[[3.303,0.103]],sip:[[3.526,0.191],[3.837,0.191]],pop:[[4.148,0.102],[4.37,0.165]],msg:[[4.655,0.11]],key:[[4.885,0.092],[5.096,0.073],[5.29,0.034],[5.444,0.031],[5.595,0.055],[5.77,0.053]],stepw:[[5.943,0.249],[6.312,0.251],[6.684,0.251],[7.055,0.251],[7.426,0.248]],stepc:[[7.794,0.106],[8.02,0.108],[8.247,0.113],[8.48,0.11],[8.71,0.114]],steps:[[8.944,0.144],[9.209,0.144],[9.473,0.144]],bell:[[9.737,1.48],[11.338,1.741]],chime:[[13.198,0.654]],cup:[[13.972,0.21],[14.302,0.21],[14.631,0.21],[14.961,0.21]],plate:[[15.29,0.542],[15.953,0.489]],door:[[16.561,0.91]],shut:[[17.592,0.598],[18.31,0.586]],cloth:[[19.015,0.629],[19.765,0.372],[20.256,0.453]],book:[[20.829,0.694],[21.643,0.394],[22.157,0.2],[22.476,0.26]],switch:[[22.856,0.611],[23.587,0.5]],tick:[[24.207,0.023],[24.35,0.023],[24.493,0.053]],bong:[[24.666,0.123]],latch:[[24.909,0.247]],coins:[[25.276,0.791]]};
const kitRaw = fetch('sfx/kit.mp3?v=2').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); // fetched while you fill in your profile
let kit = null, kitGet = null, lastFx = 0, fxAt = 0; const lastVar = {};
export const fxDelay = (s) => { fxAt = s; }; // "play what follows this far in the future": a hidden tab simulates a second at a time and spreads its sounds over it
// kind: which slider it follows. fx = everything you do, keys = typing, room = the place's own background
export function sfx(name, vol = 1, pan = 0, rate = 1, kind = 'fx', late = false) {
  if (!AC || muted) return; if (kind === 'fx') lastFx = performance.now();
  if (!kit) { if (kitGet && !late) kitGet.then(() => sfx(name, vol, pan, rate, kind, true)); return; } // still decoding: the first moment after you walk in
  const v = KIT[name], g0 = vol * mix[kind]; if (!v || g0 < 0.002) return;
  let i = (Math.random() * v.length) | 0; if (v.length > 1 && i === lastVar[name]) i = (i + 1) % v.length; lastVar[name] = i; // never the same take twice running
  const [o, l] = v[i], s = AC.createBufferSource(), g = AC.createGain(); s.buffer = kit; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = g0;
  let out = g; if (pan && AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); out = p; }
  s.connect(g); out.connect(master); s.start(AC.currentTime + fxAt, o, l + 0.05);
}
export const sfxIn = (s, ...a) => { const k = fxAt; fxAt = k + s; sfx(...a); fxAt = k; }; // the same, this many seconds from now
export const click = (vol = 0.1, pan = 0) => sfx('key', vol * 2.4, pan, 1, 'keys');
// every button answers with a soft tap, unless what it did already made a sound of its own
addEventListener('click', (e) => { const t = e.target; if (t.closest && t.closest('button,.st,label.check,select') && performance.now() - lastFx > 40) sfx('tap', 0.3); });
addEventListener('pointerdown', () => initAudio(), { once: true }); // audio may only start from a gesture; the first tap anywhere is one

/* ---------- generated lofi: chords, lazy drums, tape wobble ---------- */
const PROGS = [ // sevenths and ninths, the root on the bottom
  [[53, 57, 60, 64, 67], [52, 55, 59, 62, 66], [50, 53, 57, 60, 64], [48, 52, 55, 59, 62]], // Fmaj9 Em9 Dm9 Cmaj9
  [[57, 60, 64, 67, 71], [50, 53, 57, 60, 64], [55, 59, 62, 65, 69], [48, 52, 55, 59, 62]], // Am9 Dm9 G9 Cmaj9
  [[50, 53, 57, 60, 64], [55, 59, 62, 65, 69], [48, 52, 55, 59, 62], [57, 60, 64, 67, 71]], // Dm9 G9 Cmaj9 Am9
  [[53, 57, 60, 64, 67], [55, 59, 62, 65, 69], [52, 55, 59, 62, 66], [57, 60, 64, 67, 71]], // Fmaj9 G9 Em9 Am9
];
const BPM = 66, PENTA = [60, 62, 64, 67, 69, 72, 74, 76]; // C major pentatonic sits over all of the above
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const gen = { on: false, timer: 0, next: 0, bar: 0, prog: PROGS[0], bus: null }; // bus: this run's output. dropped on stop so notes already scheduled can't ring into the next run
function key(m, t, dur, vol) {
  const o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
  o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = hz(m); o2.frequency.value = hz(m + 12); o.detune.value = o2.detune.value = Math.sin(t * 1.7) * 9 + Math.sin(t * 0.31) * 7; // tape wobble: a quick flutter on a slow drift
  f.type = 'lowpass'; f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(420, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const g2 = AC.createGain(); g2.gain.value = 0.25; o.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(gen.bus); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}
function kick(t) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(96, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.16); g.gain.setValueAtTime(0.42, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(gen.bus); o.start(t); o.stop(t + 0.32); }
function hit(t, vol, dur, freq, type) { const s = AC.createBufferSource(); s.buffer = noiseBuf; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.8; const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(gen.bus); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
function scheduleBar(t0) {
  const beat = 60 / BPM, ch = gen.prog[gen.bar % 4], lazy = () => Math.random() * 0.018; // nothing lands exactly on the grid
  ch.forEach((m, i) => key(m, t0 + i * 0.045 + lazy(), beat * 3.9, 0.07)); // the chord, rolled
  const root = ch[0] - 12; [0, 2.5].forEach((b) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = hz(root); g.gain.setValueAtTime(0.0001, t0 + b * beat); g.gain.exponentialRampToValueAtTime(0.2, t0 + b * beat + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + b * beat + beat * 1.4); o.connect(g).connect(gen.bus); o.start(t0 + b * beat); o.stop(t0 + b * beat + beat * 1.5); });
  for (let e = 0; e < 8; e++) { const t = t0 + (e / 2) * beat + (e % 2 ? beat * 0.14 : 0) + lazy(); // eighths, swung hard
    if (e === 0 || e === 5 || (e === 3 && Math.random() < 0.25)) kick(t);
    if (e === 2 || e === 6) { hit(t + 0.012, 0.09, 0.09, 1500, 'bandpass'); hit(t + 0.012, 0.035, 0.05, 3200, 'bandpass'); } // a soft rim, a touch late
    hit(t, e % 2 ? 0.014 : 0.026, 0.035, 6000, 'highpass');
    if (gen.bar % 4 > 1 && e % 2 && Math.random() < 0.3) key(pick(PENTA), t, beat * 1.6, 0.038); } // a few high notes, only in the back half of a phrase
  for (let i = 0; i < 9; i++) hit(t0 + Math.random() * beat * 4, 0.012 + Math.random() * 0.03, 0.012, 2600 + Math.random() * 3000, 'bandpass'); // vinyl crackle
  gen.bar++; if (gen.bar % 8 === 0) gen.prog = pick(PROGS);
}
function genStart() { if (!AC || gen.on) return; gen.on = true; gen.bus = AC.createGain(); gen.bus.connect(musicG); { const h = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); h.buffer = noiseBuf; h.loop = true; f.type = 'highpass'; f.frequency.value = 4800; g.gain.value = 0.006; h.connect(f).connect(g).connect(gen.bus); h.start(); gen.hiss = h; } /* tape hiss under everything */ gen.next = AC.currentTime + 0.12; const run = () => { while (gen.next < AC.currentTime + 0.5) { scheduleBar(gen.next); gen.next += (60 / BPM) * 4; } }; run(); gen.timer = setInterval(run, 180); }
function genStop() { gen.on = false; clearInterval(gen.timer); if (gen.hiss) { try { gen.hiss.stop(); } catch {} gen.hiss = null; } if (gen.bus) { try { gen.bus.disconnect(); } catch {} gen.bus = null; } }

/* ---------- player ---------- */
const stream = new Audio(); stream.preload = 'none';
let hostI = 0, fails = 0, seq = 0, quiet = false, waitT = 0; // seq: which play attempt is current. quiet: we are the ones stopping the stream
const stopStream = () => { quiet = true; clearTimeout(waitT); stream.pause(); if (stream.getAttribute('src')) { stream.removeAttribute('src'); stream.load(); } quiet = false; }; // drop the connection, not just the sound
// Volume. The bar is a position from 0 to 1, not a gain: loudness = position² × 0.4. People kept the old bar near 10%, so that is now
// the middle, there is fine control below it, and the top is what 40% used to be. An old saved setting is carried over to the same loudness.
const GEN = 0.8, LV0 = (() => { const lv = store.get('mu-lv', null); if (lv !== null) return clamp(+lv || 0, 0, 1); const old = store.get('mu-vol', null); return old === null ? 0.5 : Math.sqrt(clamp(+old || 0, 0, 0.4) / 0.4); })(); // GEN: the built-in station against a radio stream at the same setting
export const player = {
  mode: store.get('mu-mode', 'house'), id: store.get('mu-id', 'gen'), house: 'gen', playing: false, loading: false, lv: LV0, get vol() { return this.lv * this.lv * 0.4; }, onChange: () => {}, onFail: () => {},
  get station() { return byId(this.mode === 'house' ? this.house : this.id); },
  apply() {
    const st = this.station, tk = ++seq; genStop(); stopStream(); this.loading = false;
    if (!this.playing) { if (musicG) musicG.gain.value = 0; this.onChange(); return; }
    initAudio();
    if (st.id === 'gen') { if (musicG) musicG.gain.value = this.vol * GEN; genStart(); }
    else {
      if (musicG) musicG.gain.value = 0; this.loading = true;
      stream.src = `https://${HOSTS[hostI % HOSTS.length]}.somafm.com/${st.id}-128-mp3`; stream.volume = this.vol;
      // only a real failure of the attempt that is still current counts. pausing or switching station while it loads is not a failure
      stream.play().catch((err) => { if (tk === seq && this.playing && (!err || err.name !== 'AbortError')) this.failed(); });
      waitT = setTimeout(() => { if (tk === seq && this.loading) this.failed(); }, 9000);
    }
    if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: st.name, artist: 'fourth space' }); } catch {} }
    this.onChange();
  },
  failed() { // try another host, then fall back to the built-in station
    if (!this.playing || this.station.id === 'gen') return;
    if (++fails < HOSTS.length) { hostI++; return this.apply(); }
    fails = 0; const name = this.station.name; if (this.mode === 'house') this.house = 'gen'; else this.id = 'gen'; this.apply(); this.onFail(name);
  },
  toggle() { this.playing = !this.playing; fails = 0; this.apply(); },
  play() { if (!this.playing) { this.playing = true; fails = 0; this.apply(); } },
  pause() { if (this.playing) { this.playing = false; this.apply(); } },
  pick(id) { fails = 0; if (id === 'house') this.mode = 'house'; else { this.mode = 'pin'; this.id = id; } store.set('mu-mode', this.mode); store.set('mu-id', this.id); this.playing = true; this.apply(); },
  next() { const i = STATIONS.indexOf(this.station); this.pick(STATIONS[(i + 1) % STATIONS.length].id); },
  setVol(p) { this.lv = clamp(p, 0, 1); store.set('mu-lv', this.lv); const v = this.vol; stream.volume = v; if (musicG && this.station.id === 'gen' && this.playing) musicG.gain.value = v * GEN; },
  enterZone(def) { const prev = this.station.id; this.house = def.music || 'gen'; fails = 0; if (this.mode === 'house' && this.playing && prev !== this.station.id) this.apply(); else this.onChange(); },
};
stream.addEventListener('error', () => { if (!quiet && stream.getAttribute('src')) player.failed(); });
stream.addEventListener('playing', () => { fails = 0; clearTimeout(waitT); if (player.loading) { player.loading = false; player.onChange(); } });
stream.addEventListener('pause', () => { if (!quiet && player.playing && player.station.id !== 'gen') player.pause(); }); // paused from outside (headphone button, OS media key): keep the button in step
if ('mediaSession' in navigator) { try { navigator.mediaSession.setActionHandler('play', () => player.play()); navigator.mediaSession.setActionHandler('pause', () => player.pause()); navigator.mediaSession.setActionHandler('nexttrack', () => player.next()); } catch {} }
