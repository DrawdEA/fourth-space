// drop the server under two open tabs: for a moment, then for longer. what do they show, and do they get back?
import puppeteer from 'puppeteer-core'; import { spawn, execSync } from 'node:child_process';
const ROOT = new URL('../..', import.meta.url).pathname, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const up = () => { const p = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: '3333', WEATHER: 'clear' }, stdio: 'ignore', detached: true }); p.unref(); }, down = () => { try { execSync('pkill -9 -f "node server.js"'); } catch {} };
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name) { const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 1100, height: 700 }); p.on('pageerror', (e) => console.log(`[${name} pageerror]`, e.message)); await p.evaluateOnNewDocument(() => { try { localStorage.setItem('ts3-visits', '9'); } catch {} }); await p.goto(`http://localhost:3333/?norest&bots=0&q=3&zone=library&auto=${name}`, { waitUntil: 'load' }); return p; }
const look = (p) => p.evaluate(() => { const G = window.ts.G; return { online: G.online, retry: G.retry, solo: G.solo, people: [...G.ents.values()].filter((e) => e.kind === 'remote' && !e.isBot).map((e) => e.name).join(','), npcs: [...G.ents.values()].filter((e) => e.npc).length, pill: document.querySelector('#pop').textContent, chat: document.querySelector('#chat-log').innerText.replace(/\n/g, ' | ').slice(0, 200) }; });
const a = await open('ann'), c = await open('cy'); await sleep(4500);
await a.evaluate(() => { const i = document.querySelector('#chat-in'); i.value = 'hello there'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await sleep(600);
console.log('before      ', JSON.stringify(await look(c)));
down(); await sleep(1200); console.log('server gone ', JSON.stringify(await look(c)));
up(); await sleep(3500); console.log('back (2 s)  ', JSON.stringify(await look(c))); console.log('  other tab ', JSON.stringify(await look(a)));
down(); await sleep(9000); console.log('gone 9 s    ', JSON.stringify(await look(c)));
up(); await sleep(11000); console.log('back again  ', JSON.stringify(await look(c))); console.log('  other tab ', JSON.stringify(await look(a)));
await b.close(); process.exit(0);
