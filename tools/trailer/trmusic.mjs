// record the built-in lofi station straight off its own output (music only, no effects), in real time
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const OUT = process.argv[2], SECS = +(process.argv[3] || 64), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], protocolTimeout: 600000 });
const p = await b.newPage(); await p.setViewport({ width: 640, height: 400 }); p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.evaluateOnNewDocument(() => {
  try { localStorage.setItem('ts3-mu-lv', '1'); localStorage.setItem('ts3-mu-mode', '"house"'); } catch {}
  const conn = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dst, ...r) {
    const out = conn.call(this, dst, ...r);
    try { const c = this.context; if (!c.__msd && this instanceof BiquadFilterNode && this.type === 'lowpass' && Math.abs(this.frequency.value - 2300) < 1 && dst instanceof GainNode) {
      c.__msd = c.createMediaStreamDestination(); conn.call(this, c.__msd); const rec = new MediaRecorder(c.__msd.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 }), parts = [];
      rec.ondataavailable = (e) => parts.push(e.data); window.__done = new Promise((res) => { rec.onstop = async () => { const buf = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode.apply(null, buf.subarray(i, i + 32768)); res(btoa(s)); }; });
      rec.start(); window.__rec = rec; window.__t0 = c.currentTime; } } catch (e) { console.error(e); }
    return out;
  };
});
await p.goto('http://localhost:3333/?h=14&wx=clear&solo&bots=0&norest', { waitUntil: 'load' }); await sleep(3500);
await p.type('#j-name', 'eddy'); await p.click('#j-go'); await sleep(1000);
console.log('recording', await p.evaluate(() => ({ rec: !!window.__rec, state: window.__rec && window.__rec.state, t0: window.__t0 })));
await sleep(SECS * 1000);
const b64 = await p.evaluate(() => { window.__rec.stop(); return window.__done; });
fs.writeFileSync(OUT, Buffer.from(b64, 'base64')); console.log('wrote', OUT, fs.statSync(OUT).size);
await Promise.race([b.close(), sleep(4000)]); process.exit(0);
