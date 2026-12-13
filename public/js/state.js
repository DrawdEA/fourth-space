// Shared state + tiny utils. Every module imports from here; nothing here imports anything.
export const G = {
  myId: 'p' + Math.random().toString(36).slice(2, 10),
  me: null, ents: new Map(), bots: new Set(),
  zone: null,
  now: 0, timers: [], hover: null, pin: null, busy: false, chatOpen: false,
  online: false, solo: false, retry: false, isHost: false, pop: {}, room: null, // room: the key of the private room you are in, if any
  profile: null, pomo: null,
  act: {}, // actions registered by game.js, called by ui.js
};
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (a) => a[(Math.random() * a.length) | 0];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerpA = (a, b, k) => { const P = Math.PI * 2; const d = (((b - a + Math.PI) % P) + P) % P - Math.PI; return a + d * k; };
export const mmss = (r) => `${String((r / 60) | 0).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const after = (s, f) => G.timers.push({ t: G.now + s, f });
export const $ = (s) => document.querySelector(s);
export const store = {
  get(k, d) { try { const v = localStorage.getItem('ts3-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ts3-' + k, JSON.stringify(v)); } catch {} },
};

export const STATUSES = [
  { k: 'student', e: '📚', l: 'studying', q: 'student' },
  { k: 'working', e: '💼', l: 'working', q: 'working' },
  { k: 'building', e: '🛠️', l: 'building something', q: 'building' },
  { k: 'creating', e: '🎨', l: 'creating', q: 'creating' },
  { k: 'chilling', e: '☕', l: 'chilling', q: 'chilling' },
];
// What people bring: up to one laptop, one tablet, one phone. All three = a full desk setup.
// c = body colour, logo = a tiny stylised mark drawn on the back (see avatar.js)
export const KINDS = ['laptop', 'tablet', 'phone'];
export const BRANDS = {
  laptop: [{ k: 'macbook', l: 'MacBook', c: '#c9ccd4', logo: 'apple' }, { k: 'thinkpad', l: 'ThinkPad', c: '#26262b', logo: 'reddot' }, { k: 'xps', l: 'Dell XPS', c: '#a9adb5', logo: 'ring' }, { k: 'surface', l: 'Surface Laptop', c: '#b9bcc2', logo: 'quad' }, { k: 'rog', l: 'ROG', c: '#2b2b33', logo: 'slash' }, { k: 'framework', l: 'Framework', c: '#d5d7db', logo: 'gear' }, { k: 'laptop', l: 'other laptop', c: '#3a3f4d', logo: '' }],
  tablet: [{ k: 'ipad', l: 'iPad', c: '#c9ccd4', logo: 'apple' }, { k: 'galaxytab', l: 'Galaxy Tab', c: '#3a3f4d', logo: 'bar' }, { k: 'surfacego', l: 'Surface Go', c: '#b9bcc2', logo: 'quad' }, { k: 'kindle', l: 'Kindle', c: '#2b2b33', logo: '' }, { k: 'tablet', l: 'other tablet', c: '#3a3f4d', logo: '' }],
  phone: [{ k: 'iphone', l: 'iPhone', c: '#e9e4da', logo: 'apple' }, { k: 'galaxy', l: 'Galaxy', c: '#2f3a52', logo: 'bar' }, { k: 'pixel', l: 'Pixel', c: '#d6e6d0', logo: 'visor' }, { k: 'xiaomi', l: 'Xiaomi', c: '#f2ede4', logo: 'box' }, { k: 'nothing', l: 'Nothing Phone', c: '#f2f2f2', logo: 'glyph' }, { k: 'phone', l: 'other phone', c: '#3a3f4d', logo: '' }],
};
export const brand = (i, k) => BRANDS[KINDS[i]].find((b) => b.k === k) || null;
export const cleanDevs = (d) => KINDS.map((_, i) => (Array.isArray(d) && brand(i, d[i]) ? d[i] : ''));
export const primaryKind = (d) => (d[0] ? 'laptop' : d[1] ? 'tablet' : d[2] ? 'phone' : '');
export const devLabel = (d) => d.map((k, i) => (k ? brand(i, k).l : '')).filter(Boolean).join(', ');
export function detectDevice() { // → [laptop, tablet, phone] with the device you're on right now filled in
  const ua = navigator.userAgent || '', touch = (navigator.maxTouchPoints || 0) > 1;
  if (/iPhone|iPod/.test(ua)) return ['', '', 'iphone'];
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) return ['', 'ipad', ''];
  if (/Macintosh|Mac OS X/.test(ua)) return ['macbook', '', ''];
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? ['', '', /Pixel/.test(ua) ? 'pixel' : /SM-|Samsung/i.test(ua) ? 'galaxy' : 'phone'] : ['', /SM-|Samsung/i.test(ua) ? 'galaxytab' : 'tablet', ''];
  if (/CrOS/.test(ua)) return ['laptop', '', ''];
  return touch && Math.min(screen.width, screen.height) < 500 ? ['', '', 'phone'] : [/Windows/.test(ua) ? 'laptop' : 'laptop', '', ''];
}
// The world runs on BGC time (UTC+8) for everyone. off = server clock minus ours.
export const world = { off: 0, wx: { k: 'clear', temp: 29, real: false }, hourFix: null };
export const bgcHour = () => (world.hourFix != null ? world.hourFix : (((Date.now() + world.off) / 3600000 + 8) % 24 + 24) % 24);
export function simWeather(ms) { // deterministic fallback so offline players still agree with each other
  let h = Math.floor(ms / 480000) * 2654435761 % 4294967296; h ^= h >>> 13; h = (h * 1274126177) % 4294967296; const r = (h >>> 0) / 4294967296;
  return { k: r < 0.42 ? 'clear' : r < 0.72 ? 'cloudy' : r < 0.92 ? 'rain' : 'storm', temp: 27 + Math.round(r * 5), real: false };
}
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export const WALK = 3.2; // walking pace in tiles per second: the same for keys, taps and how others see you

// Private rooms. A key is six characters with the look-alikes left out (no I, L, O, 0, 1); shown as ABC-123.
const KEYCH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newKey = () => { const a = new Uint32Array(6); crypto.getRandomValues(a); return [...a].map((v) => KEYCH[v % KEYCH.length]).join(''); };
export const readKey = (v) => { const k = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return k.length === 6 && [...k].every((c) => KEYCH.includes(c)) ? k : null; };
export const showKey = (k) => k.slice(0, 3) + '-' + k.slice(3);
