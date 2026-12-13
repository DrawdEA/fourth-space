// how smooth does someone else's walking look? one window walks back and forth, another samples where it draws them, every frame.
// JIT=lo,hi adds a random delay (ms) to every message the watcher receives, like a real connection does.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://localhost:3333', [lo, hi] = (process.env.JIT || '0,0').split(',').map(Number), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name, jit) {
  const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 1100, height: 700 });
  p.on('pageerror', (e) => console.log(`[${name} pageerror]`, e.message));
  await p.evaluateOnNewDocument((lo, hi) => {
    try { localStorage.setItem('ts3-visits', '9'); } catch {}
    if (!hi) return; const WS = window.WebSocket;
    window.WebSocket = function (u) { const s = new WS(u), self = this; let at = 0; this.send = (d) => s.send(d); this.close = () => s.close(); Object.defineProperty(this, 'readyState', { get: () => s.readyState });
      s.onopen = (e) => self.onopen && self.onopen(e); s.onclose = (e) => self.onclose && self.onclose(e); s.onerror = (e) => self.onerror && self.onerror(e);
      s.onmessage = (e) => { const due = Math.max(at, performance.now() + lo + Math.random() * (hi - lo)); at = due; setTimeout(() => self.onmessage && self.onmessage(e), due - performance.now()); }; };
  }, lo, jit ? hi : 0);
  await p.goto(`${BASE}/?norest&bots=0&q=2&auto=${name}`, { waitUntil: 'load' }); return p;
}
const w = await open('walker', false), o = await open('watcher', true);
await sleep(4500);
const ok = await o.evaluate(() => [...window.ts.G.ents.values()].map((e) => e.name + ':' + e.kind)); console.log('watcher sees', ok.join(' '));
await o.evaluate(() => { window.__s = []; const f = (t) => { const e = [...window.ts.G.ents.values()].find((e) => e.kind === 'remote' && !e.isBot); if (e) window.__s.push([t, e.x, e.z]); requestAnimationFrame(f); }; requestAnimationFrame(f); });
await w.bringToFront(); await w.focus('#c');
for (let i = 0; i < 3; i++) { await w.keyboard.down('d'); await sleep(1500); await w.keyboard.up('d'); await w.keyboard.down('a'); await sleep(1500); await w.keyboard.up('a'); }
const s = await o.evaluate(() => window.__s), wf = await w.evaluate(() => [window.ts.G.me.x, window.ts.G.me.z]);
const v = []; for (let i = 1; i < s.length; i++) { const dt = (s[i][0] - s[i - 1][0]) / 1000; if (dt > 0) v.push(Math.hypot(s[i][1] - s[i - 1][1], s[i][2] - s[i - 1][2]) / dt); }
// only while they are on the move: from the first moving frame to the last
const a = v.findIndex((x) => x > 0.2), z = v.length - [...v].reverse().findIndex((x) => x > 0.2), m = v.slice(a, z), mean = m.reduce((p, c) => p + c, 0) / m.length, sd = Math.sqrt(m.reduce((p, c) => p + (c - mean) ** 2, 0) / m.length);
let stalls = 0, run = 0, longest = 0; for (const x of m) { if (x < 0.4) { run++; if (run === 3) stalls++; longest = Math.max(longest, run); } else run = 0; }
console.log(`jitter ${lo}-${hi} ms · frames ${m.length} · mean speed ${mean.toFixed(2)} (true 3.2) · sd ${sd.toFixed(2)} · standing still ${(100 * m.filter((x) => x < 0.4).length / m.length).toFixed(0)}% of frames · stalls (3+ frames) ${stalls} · longest ${longest} frames · faster than 4.5: ${(100 * m.filter((x) => x > 4.5).length / m.length).toFixed(0)}%`);
await b.close();
