// Makes the pictures that carry the brand outside the page: the app icons (from public/icon.svg) and the share image, public/og.jpg
// (the real title screen, with only the name and the line under it). Needs Chrome, puppeteer-core and the local server on :3333.
//   npm start &   then   node tools/build-brand.mjs
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const pub = fileURLToPath(new URL('../public/', import.meta.url)), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars'] });
// app icons: the same mark on a full square (phones cut their own corners)
const svg = readFileSync(pub + 'icon.svg', 'utf8').replace('rx="3.6"', 'rx="0"');
for (const n of [180, 192, 512]) { const p = await b.newPage(); await p.setViewport({ width: n, height: n }); await p.setContent(`<body style="margin:0;background:#15171c">${svg.replace('<svg ', `<svg width="${n}" height="${n}" style="display:block" `)}`); await p.screenshot({ path: `${pub}icon-${n}.png` }); await p.close(); }
// share image
const p = await b.newPage(); await p.setViewport({ width: 1200, height: 630 });
await p.goto('http://localhost:3333/?norest&solo&h=10&wx=clear&q=0', { waitUntil: 'load' }); await sleep(4500);
await p.addStyleTag({ content: '#j-form,#j-foot,#j-live{display:none!important}.title .sheet{width:auto!important;margin-left:76px!important}.sheet h1{font-size:92px!important}.sub{font-size:27px!important;margin-top:20px!important;opacity:.9!important}.door,.tag{display:none!important}#join.title{background:linear-gradient(90deg,rgba(13,15,19,.93) 0,rgba(13,15,19,.72) 42%,rgba(13,15,19,0) 78%)!important}' });
await sleep(300); await p.screenshot({ path: pub + 'og.jpg', type: 'jpeg', quality: 86 }); await b.close(); console.log('icons and og.jpg written');
