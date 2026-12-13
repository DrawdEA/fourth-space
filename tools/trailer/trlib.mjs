// Trailer capture harness. Every page runs on a clock we own: time only moves when we say so, one video frame at a time, in every
// browser at once. So a frame can take as long as it likes to photograph and the film still plays at exactly FPS.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
export const FPS = +(process.env.FPS || 30), DT = 1000 / FPS, ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), BASE = 'http://localhost:3333';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SHIM = `(() => {
  let vt = 0; const base = 5000, RD = Date, d0 = RD.now();
  performance.now = () => base + vt;
  class VD extends RD { constructor(...a) { if (a.length) super(...a); else super(d0 + vt); } static now() { return d0 + vt; } }
  window.Date = VD;
  let tid = 1; const timers = new Map();
  window.setTimeout = (f, ms, ...a) => { const id = tid++; if (typeof f === 'function') timers.set(id, { t: vt + Math.max(0, +ms || 0), f, a }); return id; };
  window.setInterval = (f, ms, ...a) => { const id = tid++, ev = Math.max(4, +ms || 0); if (typeof f === 'function') timers.set(id, { t: vt + ev, f, a, ev }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  let rid = 1, rafs = new Map();
  window.requestAnimationFrame = (f) => { const id = rid++; rafs.set(id, f); return id; };
  window.cancelAnimationFrame = (id) => { rafs.delete(id); };
  const seen = new WeakMap();
  window.__vt = () => vt;
  window.__adv = (ms) => {
    vt += ms;
    for (let n = 0; n < 2000; n++) { let due = null, did = 0; for (const [id, t] of timers) if (t.t <= vt && (!due || t.t < due.t)) { due = t; did = id; } if (!due) break; if (due.ev) due.t += due.ev; else timers.delete(did); try { due.f(...due.a); } catch (e) { console.error('timer', e && e.message); } }
    if (window.__pre) { try { window.__pre(vt / 1000, ms / 1000); } catch (e) { console.error('pre', e && e.message); } }
    const q = rafs; rafs = new Map(); for (const f of q.values()) { try { f(base + vt); } catch (e) { console.error('raf', e && e.stack); } }
    for (const a of document.getAnimations()) {
      let t0 = seen.get(a); if (t0 === undefined) { t0 = vt; seen.set(a, t0); try { a.pause(); } catch {} }
      const t = vt - t0; let end = Infinity; try { end = a.effect.getComputedTiming().endTime; } catch {}
      try { if (t >= end) { if (a.playState !== 'finished') a.finish(); } else a.currentTime = t; } catch {}
    }
    return vt;
  };
})()`;

const GAME = fs.readFileSync(`${ROOT}/public/js/game.js`, 'utf8');
function patched() { // two small hooks, only in the copy the trailer browsers get: a camera we can aim, and no drawing in the extras' windows
  const a = 'if (me && me.seat) isoFollow(me.seat.x', b = 'if (draw) render(draw === 2);';
  if (!GAME.includes(a) || !GAME.includes(b)) throw new Error('game.js changed: patch points missing');
  const c = 'window.ts = { G,'; if (!GAME.includes(c)) throw new Error('game.js changed: ts hook missing');
  return GAME.replace(a, 'if (G.cine) isoFollow(G.cine.x, G.cine.z, dt, G.cine.zoom); else ' + a).replace(b, 'if (draw && !window.__nodraw) render(draw === 2);').replace(c, 'window.ts = { Q, G,');
}

export async function launch({ mic = false } = {}) {
  const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--force-color-profile=srgb', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
  if (mic) args.push('--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(typeof mic === 'string' ? ['--use-file-for-fake-audio-capture=' + mic] : []));
  return puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args, protocolTimeout: 600000 });
}

// One browser window on the virtual clock. who: the saved profile it walks in with.
export async function open(b, { w = 1920, h = 1080, dsf = 1, q = '', who = null, nodraw = false, tag = '', keep = {} } = {}) {
  const ctx = await b.createBrowserContext(), p = await ctx.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: dsf });
  p.on('pageerror', (e) => console.log(`[${tag} pageerror]`, e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(`[${tag}]`, m.text().slice(0, 300)); });
  await p.setRequestInterception(true); const body = patched();
  p.on('request', (r) => { if (/\/js\/game\.js(\?|$)/.test(r.url())) r.respond({ status: 200, contentType: 'text/javascript', body }); else r.continue(); });
  await p.evaluateOnNewDocument(SHIM);
  await p.evaluateOnNewDocument((who, nodraw, keep) => { window.__nodraw = nodraw; try { localStorage.setItem('ts3-visits', '9'); localStorage.setItem('ts3-ui-size', '"m"'); localStorage.setItem('ts3-mu-mode', '"pin"'); localStorage.setItem('ts3-mu-id', '"gen"'); if (who) localStorage.setItem('ts3-profile', JSON.stringify(who)); for (const k in keep) localStorage.setItem('ts3-' + k, JSON.stringify(keep[k])); } catch {} }, who, nodraw, keep);
  await p.goto(`${BASE}/?norest${q ? '&' + q : ''}`, { waitUntil: 'load' });
  p.cdp = await p.createCDPSession(); p.tag = tag;
  return p;
}

// move every window forward together. shoot: a function called after each frame with the frame number
export async function run(pages, frames, shoot) {
  for (let i = 0; i < frames; i++) {
    await Promise.all(pages.map((p) => p.evaluate((ms) => window.__adv(ms), DT)));
    if (shoot) await shoot(i);
  }
}
export const secs = (s) => Math.round(s * FPS);
// let the real world catch up (files loading, the server passing things on) while the virtual clock keeps going
export async function settle(pages, s = 1, real = 12) { for (let i = 0; i < secs(s); i++) { await Promise.all(pages.map((p) => p.evaluate((ms) => window.__adv(ms), DT))); await sleep(real); } }

export function recorder(cam, dir, { fmt = 'jpeg', quality = 95 } = {}) {
  fs.mkdirSync(dir, { recursive: true }); let n = 0;
  return async () => {
    const { data } = await cam.cdp.send('Page.captureScreenshot', { format: fmt, quality: fmt === 'jpeg' ? quality : undefined, optimizeForSpeed: true });
    fs.writeFileSync(`${dir}/f${String(n++).padStart(5, '0')}.${fmt === 'jpeg' ? 'jpg' : 'png'}`, Buffer.from(data, 'base64'));
  };
}
export async function joinAs(p, name) {
  await p.evaluate((name) => { const n = document.querySelector('#j-name'); n.value = name; n.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#j-music').checked = false; document.querySelector('#j-go').click(); }, name);
}
