// The city: one outdoor street + five interiors. Each zone is a build(z) function that
// places boxes, seats, doors and counters through the engine's build helpers.
import { THREE, B, box, add, still, tex, stex, halo, floor, solid, addSeat, lamp, addDoor, addCounter, lit, glow, skyMat, trash, puff } from './engine.js';
import { G, rand, pick } from './state.js';

const TRIM = '#3a2a20', WOOD = '#b07a4e', WOOD2 = '#8f5f3e', NC = { cast: false };
const BOOKS = ['#d95b6a', '#5b8fd9', '#e6c64f', '#7fb069', '#f2ede4', '#9b72cf', '#e8935a', '#4fb3a9', '#394150'];

/* ---------- textures ---------- */
const planks = (cs, line, rep) => tex(32, 32, (g) => { for (let r = 0; r < 4; r++) { g.fillStyle = cs[r]; g.fillRect(0, r * 8, 32, 8); g.fillStyle = line; g.fillRect(0, r * 8, 32, 1); g.fillRect((r * 13 + 5) % 32, r * 8, 1, 8); } }, rep);
const tiles = (a, b, line, rep) => tex(16, 16, (g) => { g.fillStyle = a; g.fillRect(0, 0, 16, 16); g.fillStyle = b; g.fillRect(0, 0, 8, 8); g.fillRect(8, 8, 8, 8); if (line) { g.fillStyle = line; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(8, 0, 1, 16); g.fillRect(0, 8, 16, 1); } }, rep);
function facade(z, wu, hu, o) { // tower skin. older zones still describe towers by their old dark colours: each gets a pastel from the shared palette instead, always the same one for the same tower
  const pal = [C.cream, C.peach, C.mint, C.lilac, C.rose, C.sky, C.butter, C.sand, C.aqua]; let h = Math.round(wu * 7 + hu * 13); for (const ch of o.base) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return skin(z, wu, hu, pal[h % pal.length], { lit: o.lit });
}
const nightGlass = (z, c = '#2c4a55', e = '#ffcf87') => { const m = lit(c, { emissive: e, emissiveIntensity: 0.05 }); z.night.push(m); return m; };

/* ---------- prefabs ---------- */
function shell(z, o) { // interior: floor and two back walls. the two near walls are cut away so you can always see in
  const { W, D } = z, H = o.H || 3.4, wall = o.wall || '#efe3cf', wain = o.wain, trim = o.trim || TRIM;
  floor(W, D, W / 2, D / 2, o.floor); B(W + 0.3, 0.5, D + 0.3, trim, W / 2 - 0.15, -0.52, D / 2 - 0.15, NC);
  B(W + 0.3, H, 0.3, wall, W / 2 - 0.15, 0, -0.15, NC); B(0.3, H, D, wall, -0.15, 0, D / 2, NC);
  B(W + 0.3, 0.1, 0.3, trim, W / 2 - 0.15, H, -0.15, NC); B(0.3, 0.1, D, trim, -0.15, H, D / 2, NC);
  if (wain) {
    B(W, 1, 0.06, wain, W / 2, 0, 0.03, NC); B(0.06, 1, D, wain, 0.03, 0, D / 2, NC); B(W, 0.08, 0.1, trim, W / 2, 1, 0.05, NC); B(0.1, 0.08, D, trim, 0.05, 1, D / 2, NC);
  }
  z.H = H;
}
function windowZ(z, cx, w, y = 1.3, h = 1.7, trim = TRIM) { // window on the back wall + sun patch on the floor
  B(w + 0.2, h + 0.2, 0.1, trim, cx, y - 0.1, 0.02, NC);
  const p = new THREE.Mesh(trash(new THREE.PlaneGeometry(w, h)), skyMat); p.position.set(cx, y + h / 2, 0.08); add(p);
  B(0.07, h, 0.04, trim, cx, y, 0.09, NC); B(w, 0.07, 0.04, trim, cx, y + h * 0.55, 0.09, NC); B(w + 0.3, 0.07, 0.22, trim, cx, y - 0.14, 0.1, NC);
  z.shaft ??= glow('#fff1c9', { transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });
  const a = cx - w / 2, b = cx + w / 2, g = trash(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute([a, 0, 1, b, 0, 1, b + 0.9, 0, 3.6, a, 0, 1, b + 0.9, 0, 3.6, a + 0.9, 0, 3.6], 3));
  const m = new THREE.Mesh(g, z.shaft); m.position.y = 0.035; add(m);
}
function windowX(cz, w, y = 1.3, h = 1.7, trim = TRIM) { // window on the left wall
  B(0.1, h + 0.2, w + 0.2, trim, 0.02, y - 0.1, cz, NC);
  const p = new THREE.Mesh(trash(new THREE.PlaneGeometry(w, h)), skyMat); p.rotation.y = Math.PI / 2; p.position.set(0.08, y + h / 2, cz); add(p);
  B(0.04, h, 0.07, trim, 0.09, y, cz, NC); B(0.04, 0.07, w, trim, 0.09, y + h * 0.55, cz, NC);
}
function exitDoor(z, cz, c = '#8a5433') { // interior door on the left wall → back to the street
  B(0.12, 2.5, 1.7, TRIM, 0.02, 0, cz, NC); B(0.1, 2.4, 1.5, c, 0.06, 0, cz, NC);
  const p = new THREE.Mesh(trash(new THREE.PlaneGeometry(1, 1)), skyMat); p.rotation.y = Math.PI / 2; p.position.set(0.12, 1.75, cz); add(p);
  B(0.06, 0.08, 0.12, '#e6c64f', 0.13, 1.05, cz - 0.55, NC); B(1.1, 0.03, 1.5, '#9b3d33', 0.78, 0, cz, NC);
  addDoor(0.95, cz, 'street'); z.def.spawn = { x: 1.3, z: cz };
}
function chair(x, z, rot, c, legs = TRIM) {
  const g = add(still(new THREE.Group())); g.position.set(x, 0, z); g.rotation.y = rot;
  box(g, 0.48, 0.08, 0.48, c, 0, 0.44, 0); box(g, 0.48, 0.5, 0.08, c, 0, 0.52, -0.2);
  for (const a of [-0.19, 0.19]) for (const b of [-0.19, 0.19]) box(g, 0.08, 0.44, 0.08, legs, a, 0, b);
  solid(x - 0.24, z - 0.24, x + 0.24, z + 0.24);
}
function pendant(z, x, zz) { lamp(x, 2.4, zz); } // just the light: nothing hangs from the ceiling to block the view
function table(z, cx, cz, grp, o = {}) { // communal table, n seats per long side
  const n = o.n || 2, len = o.len || n * 1.2, top = o.top || WOOD, leg = o.leg || TRIM, cs = o.chairs || ['#3f6b63'];
  B(len, 0.08, 1.3, top, cx, 0.76, cz);
  for (const a of [-len / 2 + 0.15, len / 2 - 0.15]) for (const b of [-0.5, 0.5]) B(0.1, 0.76, 0.1, leg, cx + a, 0, cz + b);
  solid(cx - len / 2, cz - 0.65, cx + len / 2, cz + 0.65);
  for (let i = 0; i < n; i++) { const sx = (i - (n - 1) / 2) * 1.2; for (const sd of [-1, 1]) { const zz = cz + sd, rot = sd < 0 ? 0 : Math.PI; chair(cx + sx, zz, rot, cs[i % cs.length], leg); addSeat(cx + sx, zz, rot, 0.52, 'focus', 0.84, 0.58, grp, i % 2); } }
  if (o.lamp !== false) pendant(z, cx, cz, o.lampC, o.lampE);
}
function twoTop(cx, cz, grp, c = '#d95b6a', top = WOOD) { // small table, two seats facing each other along x
  B(0.9, 0.08, 0.9, top, cx, 0.76, cz); B(0.12, 0.76, 0.12, TRIM, cx, 0, cz); B(0.5, 0.05, 0.5, TRIM, cx, 0, cz); solid(cx - 0.45, cz - 0.45, cx + 0.45, cz + 0.45);
  chair(cx - 0.72, cz, Math.PI / 2, c); addSeat(cx - 0.72, cz, Math.PI / 2, 0.52, 'focus', 0.84, 0.5, grp, 0);
  chair(cx + 0.72, cz, -Math.PI / 2, c); addSeat(cx + 0.72, cz, -Math.PI / 2, 0.52, 'focus', 0.84, 0.5, grp, 1);
}
function plant(x, z, s = 1, pot = '#c9774b') {
  B(0.4 * s, 0.38 * s, 0.4 * s, pot, x, 0, z); B(0.7 * s, 0.3 * s, 0.7 * s, '#5f9a5a', x, 0.38 * s, z); B(0.5 * s, 0.3 * s, 0.5 * s, '#7fb069', x + 0.05, 0.66 * s, z - 0.04); B(0.26 * s, 0.3 * s, 0.26 * s, '#5f9a5a', x - 0.04, 0.94 * s, z + 0.03);
  solid(x - 0.22, z - 0.22, x + 0.22, z + 0.22);
}
function bookshelf(cx, w = 2, h = 2.5, c = '#5a3d2b') { // against the back wall
  B(w, h, 0.45, c, cx, 0, 0.28);
  for (let r = 0; r * 0.56 + 0.6 < h; r++) { B(w - 0.1, 0.05, 0.5, '#4a3122', cx, 0.2 + r * 0.56, 0.29, NC); for (let x = cx - w / 2 + 0.15; x < cx + w / 2 - 0.1; x += 0.13) { if (Math.random() < 0.12) continue; B(0.1, rand(0.28, 0.42), 0.3, pick(BOOKS), x, 0.25 + r * 0.56, 0.4, NC); } }
  solid(cx - w / 2, 0, cx + w / 2, 0.52);
}
function couch(cx, w, c = '#c9605a', c2 = '#b5524d', c3 = '#d97a72', grp = 'couch') { // against the back wall, facing the room
  B(w, 0.42, 0.95, c, cx, 0, 0.85); B(w, 0.95, 0.28, c2, cx, 0, 0.44); B(0.28, 0.68, 0.95, c2, cx - w / 2 + 0.14, 0, 0.85); B(0.28, 0.68, 0.95, c2, cx + w / 2 - 0.14, 0, 0.85);
  solid(cx - w / 2, 0.3, cx + w / 2, 1.33);
  const n = Math.round((w - 0.4) / 1.3); for (let i = 0; i < n; i++) { const x = cx + (i - (n - 1) / 2) * 1.3; B(1.2, 0.1, 0.7, c3, x, 0.42, 0.95, NC); addSeat(x, 0.95, 0, 0.5, 'lounge', 0, 0, grp, i % 2); }
}
function lowTable(cx, cz, w = 1.5, d = 0.75) { B(w, 0.07, d, WOOD2, cx, 0.36, cz); for (const a of [-w / 2 + 0.1, w / 2 - 0.1]) for (const b of [-d / 2 + 0.1, d / 2 - 0.1]) B(0.08, 0.36, 0.08, TRIM, cx + a, 0, cz + b); solid(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2); }
function pouf(x, z, rot, c, grp, stag) { B(0.6, 0.38, 0.6, c, x, 0, z); solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3); addSeat(x, z, rot, 0.42, 'lounge', 0, 0, grp, stag); }
function rug(cx, cz, w, d, a = '#d8b98c', b = '#c98f6b') { B(w, 0.02, d, a, cx, 0, cz, NC); B(w - 0.5, 0.025, d - 0.5, b, cx, 0, cz, NC); B(w - 0.9, 0.03, d - 0.9, a, cx, 0, cz, NC); }
function floorLamp(x, z) { B(0.08, 1.7, 0.08, TRIM, x, 0, z); B(0.3, 0.05, 0.3, TRIM, x, 0, z); B(0.42, 0.34, 0.42, '', x, 1.6, z, { cast: false, mat: lit('#f2d9a0', { emissive: '#8a6a30' }) }); lamp(x - 0.2, 1.7, z + 0.5); }

/* ---------- interiors ---------- */
function cafe(z) {
  const { W, D } = z;
  shell(z, { floor: planks(['#b88a5c', '#c1936a', '#b08255', '#bd8f62'], '#9a7048', [W / 2, D / 2]), wain: '#4f7a6e' });
  [5.6, 7.8, 10].forEach((x) => windowZ(z, x, 1.8)); windowZ(z, 13.9, 2.4); exitDoor(z, 10);
  // counter + barista
  B(0.9, 1, 4.2, '#6b4a35', 1.85, 0, 4.7); B(1.06, 0.08, 4.36, '#eadfca', 1.85, 1, 4.7); B(0.04, 0.7, 3.9, '#7d5840', 2.31, 0.15, 4.7, NC); solid(0, 2.6, 2.3, 6.8);
  B(0.55, 0.42, 0.75, '#c94f3d', 1.8, 1.08, 3.3); B(0.5, 0.07, 0.7, '#d9d2c5', 1.8, 1.5, 3.3);
  [[1.72, 3.12], [1.88, 3.3], [1.72, 3.48]].forEach(([x, zz]) => B(0.12, 0.14, 0.12, '#f2ede4', x, 1.57, zz));
  B(0.34, 0.24, 0.4, '#394150', 1.9, 1.08, 4.6); B(0.05, 0.2, 0.3, '', 2.02, 1.34, 4.6, { mat: glow('#7fd6c2'), cast: false });
  B(0.6, 0.42, 0.9, '', 1.8, 1.08, 5.9, { mat: lit('#cfe8ef', { transparent: true, opacity: 0.5 }), cast: false });
  B(0.2, 0.12, 0.2, '#d9a05b', 1.75, 1.1, 5.7); B(0.2, 0.14, 0.2, '#c9774b', 1.85, 1.1, 6.05); B(0.18, 0.1, 0.18, '#f2d9a0', 1.7, 1.1, 6.2);
  B(0.4, 0.07, 3.8, '#6b4a35', 0.25, 1.75, 4.7, NC);
  ['#7fb069', '#e6c64f', '#d95b6a', '#5b8fd9', '#f2ede4', '#9b72cf', '#e8935a', '#f2ede4', '#4fb3a9', '#c94f3d', '#e6c64f'].forEach((c, i) => B(0.14, 0.18 + (i % 3) * 0.07, 0.14, c, 0.25, 1.82, 3.05 + i * 0.33, NC));
  B(0.06, 0.95, 2.2, '#2a332f', 0.04, 2.25, 4.7, NC);
  [[2.98, 1.3], [2.82, 0.9], [2.66, 1.5], [2.5, 0.7], [2.34, 1.1]].forEach(([y, l], i) => B(0.02, 0.05, l, '#e8e4d8', 0.08, y, 4.7 - (1.7 - l) / 2 + (i % 2) * 0.1, NC));
  addCounter(2.8, 4.6, [0, 1, 2, 3], 1.1, 4.2, 1.85, 4.7); lamp(1.6, 2.6, 4.7); z.barista = { x: 0.8, z: 4.6, rot: Math.PI / 2, look: [1, 0, 7, 0, 2], apron: '#3f6b63', axis: 'z' };
  bookshelf(1.4);
  // window bar
  B(7.2, 0.08, 0.7, WOOD2, 7.8, 1.02, 0.55); [4.4, 7.8, 11.2].forEach((x) => B(0.08, 1.02, 0.08, TRIM, x, 0, 0.82)); solid(4.2, 0, 11.4, 0.9);
  [5.1, 6.9, 8.7, 10.5].forEach((x, i) => { B(0.4, 0.07, 0.4, '#c9774b', x, 0.66, 1.25); B(0.1, 0.66, 0.1, TRIM, x, 0, 1.25); B(0.34, 0.05, 0.34, TRIM, x, 0, 1.25); solid(x - 0.2, 1.05, x + 0.2, 1.45); addSeat(x, 1.25, Math.PI, 0.72, 'focus', 1.1, 0.6, 'bar', i % 2); });
  table(z, 5.6, 5, 't1'); table(z, 10.4, 5, 't2', { chairs: ['#c9774b'] }); table(z, 7.4, 9.1, 't3'); table(z, 12.4, 9.1, 't4', { chairs: ['#d9a05b'] }); twoTop(14.9, 6.2, 't5');
  rug(13.9, 2.4, 4.4, 3.6); couch(13.9, 3); lowTable(13.9, 2.75);
  B(0.3, 0.05, 0.22, '#5b8fd9', 13.6, 0.43, 2.7, NC); B(0.26, 0.05, 0.2, '#e6c64f', 13.62, 0.48, 2.72, NC); floorLamp(15.75, 0.55);
  plant(11.9, 0.5, 1.1); plant(15.3, 11.2, 1.3); plant(0.55, 8.2); plant(3.3, 0.5, 0.9); plant(0.6, 11.4, 1.1);
  B(0.05, 0.8, 0.9, TRIM, 0.04, 1.7, 7.9, NC); B(0.02, 0.64, 0.74, '#f2d9a0', 0.07, 1.78, 7.9, NC); B(0.02, 0.3, 0.3, '#e8935a', 0.08, 1.9, 7.8, NC); B(0.02, 0.2, 0.5, '#4f7a6e', 0.08, 1.8, 8, NC);
  // details
  B(0.56, 0.56, 0.06, '#f2ede4', 3.3, 2.2, 0.04, NC); B(0.05, 0.22, 0.02, TRIM, 3.3, 2.48, 0.08, NC); B(0.18, 0.05, 0.02, TRIM, 3.38, 2.46, 0.08, NC); // clock
  rug(5.6, 5, 3.6, 3.4, '#c98f6b', '#d8b98c'); rug(7.4, 9.1, 3.6, 3.4, '#4f7a6e', '#6f9a8e');
  B(0.8, 0.9, 0.5, '#6b4a35', 3.1, 0, 7.5); B(0.86, 0.06, 0.56, '#eadfca', 3.1, 0.9, 7.5, NC); [[2.9, '#f2ede4'], [3.1, '#c9774b'], [3.3, '#7fb069']].forEach(([x, c]) => B(0.14, 0.2, 0.14, c, x, 0.96, 7.5, NC)); solid(2.7, 7.25, 3.5, 7.75); // sugar + water station
  B(0.5, 0.8, 0.3, '#2a332f', 2.2, 0, 9.2); B(0.36, 0.06, 0.02, '#e8e4d8', 2.2, 0.52, 9.36, NC); B(0.26, 0.05, 0.02, '#f2c14e', 2.2, 0.38, 9.36, NC); solid(1.95, 9.05, 2.45, 9.35);
  [[13.2, '#e6c64f'], [14.6, '#4fb3a9']].forEach(([x, c]) => B(0.4, 0.34, 0.12, c, x, 0.56, 0.66, NC)); // couch cushions
  [4.6, 6.7, 8.9, 11.2, 12.5, 15.2].forEach((x) => B(0.14, 0.26, 0.1, '', x, 2.5, 0.08, { cast: false, mat: glow('#ffd9a0') })); // wall sconces
  B(0.9, 1.5, 0.28, '#6b4a35', 15.5, 0, 4.4); [0.2, 0.62, 1.04].forEach((y) => { B(0.84, 0.04, 0.3, '#4a3122', 15.5, y, 4.4, NC); for (let i = 0; i < 4; i++) B(0.16, 0.3, 0.2, pick(BOOKS), 15.2 + i * 0.2, y + 0.04, 4.4, NC); }); solid(15.05, 4.2, 15.95, 4.6); // magazine shelf
}

function library(z) {
  const { W, D } = z;
  shell(z, { floor: planks(['#8a6a4a', '#917151', '#846445', '#8d6d4c'], '#6b4f36', [W / 2, D / 2]), wall: '#e8e2d2', wain: '#5a4632', ceil: '#cfc6b2', art: '#5b8fd9' });
  [2.6, 5.4, 8.2, 11, 13.8].forEach((x) => bookshelf(x, 2.6, 2.9));
  windowX(3.2, 1.6, 1.4, 1.7); windowX(7.2, 1.6, 1.4, 1.7); exitDoor(z, 10.2, '#5a4632');
  // front desk + librarian
  B(1.1, 1, 2.6, '#5a4632', 1.2, 0, 5.2); B(1.26, 0.08, 2.76, '#d9cbb4', 1.2, 1, 5.2); solid(0, 3.8, 1.8, 6.6);
  B(0.3, 0.3, 0.4, '#394150', 1.25, 1.08, 4.6); B(0.5, 0.14, 0.36, '#d95b6a', 1.2, 1.08, 5.5); B(0.46, 0.12, 0.32, '#5b8fd9', 1.22, 1.22, 5.52);
  z.barista = { x: 0.5, z: 5.2, rot: Math.PI / 2, look: [2, 4, 8, 1, 2], apron: null, axis: 'z', range: 0.4 };
  const lampOn = (x, zz) => { B(0.1, 0.3, 0.1, '#b08d3a', x, 0.84, zz, NC); B(0.36, 0.1, 0.18, '', x, 1.12, zz, { cast: false, mat: lit('#3f8f6a', { emissive: '#1f5f3a' }) }); };
  const T = { top: '#7a5638', leg: '#3a2a20', chairs: ['#6b4a35'], lamp: false };
  table(z, 5.8, 4.3, 'l1', { ...T, n: 3 }); lampOn(4.9, 4.3); lampOn(6.7, 4.3); lamp(5.8, 1.9, 4.3, '#ffe2a8', 6);
  table(z, 11.4, 4.3, 'l2', { ...T, n: 3 }); lampOn(10.5, 4.3); lampOn(12.3, 4.3); lamp(11.4, 1.9, 4.3, '#ffe2a8', 6);
  table(z, 5.8, 8.6, 'l3', { ...T, n: 3 }); lampOn(4.9, 8.6); lampOn(6.7, 8.6); lamp(5.8, 1.9, 8.6, '#ffe2a8', 6);
  // reading nook
  rug(12.2, 8.8, 5, 3.4, '#7a8f7a', '#5f7a66');
  [10.6, 12.2, 13.8].forEach((x, i) => { B(0.9, 0.42, 0.85, '#7a4b3a', x, 0, 7.75); B(0.9, 0.9, 0.24, '#6b3f30', x, 0, 7.36); B(0.18, 0.62, 0.85, '#6b3f30', x - 0.45, 0, 7.75); B(0.18, 0.62, 0.85, '#6b3f30', x + 0.45, 0, 7.75); solid(x - 0.5, 7.2, x + 0.5, 8.2); addSeat(x, 7.85, 0, 0.5, 'lounge', 0, 0, 'nook', i % 2); });
  lowTable(12.2, 9.6, 1.6, 0.7); B(0.3, 0.08, 0.22, '#d95b6a', 12, 0.43, 9.6, NC); B(0.3, 0.06, 0.22, '#e6c64f', 12.5, 0.43, 9.55, NC); floorLamp(15.2, 7.5);
  plant(15.3, 11.2, 1.2, '#6b4a35'); plant(0.6, 8.4, 1, '#6b4a35'); plant(0.6, 11.5, 1.1, '#6b4a35'); plant(15.4, 1.2, 1, '#6b4a35');
  // details
  B(0.1, 1.1, 0.1, '#5a4632', 3.2, 0, 7.4); B(0.5, 0.5, 0.5, '#4f7a6e', 3.2, 1.1, 7.4); B(0.3, 0.2, 0.52, '#7fb069', 3.25, 1.3, 7.4, NC); solid(2.95, 7.15, 3.45, 7.65); // globe
  B(1.4, 1.1, 0.5, '#6b4a35', 15, 0, 5.4); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { B(0.28, 0.26, 0.04, '#7a5638', 14.5 + c * 0.33, 0.12 + r * 0.33, 5.67, NC); B(0.08, 0.05, 0.03, '#e6c64f', 14.5 + c * 0.33, 0.22 + r * 0.33, 5.7, NC); } solid(14.3, 5.15, 15.7, 5.7); // card catalogue
  const lad = add(still(new THREE.Group())); lad.position.set(9.3, 0, 0.95); lad.rotation.x = -0.22; [-0.22, 0.22].forEach((a) => box(lad, 0.07, 2.9, 0.07, '#8f5f3e', a, 0, 0)); for (let i = 0; i < 7; i++) box(lad, 0.44, 0.05, 0.07, '#8f5f3e', 0, 0.3 + i * 0.38, 0); solid(9, 0.5, 9.6, 1.1); // rolling ladder
  rug(8.6, 6.4, 9.6, 1.2, '#7a3b33', '#9b4d44'); // runner between the tables
  [[2.2, 2.3], [2.2, 9]].forEach(([x, zz]) => { B(0.5, 1, 0.5, '#d6cebb', x, 0, zz); B(0.34, 0.4, 0.3, '#f2ede4', x, 1, zz); B(0.3, 0.3, 0.3, '#f2ede4', x, 1.4, zz); solid(x - 0.25, zz - 0.25, x + 0.25, zz + 0.25); }); // busts
  B(0.06, 0.6, 0.6, '#f2ede4', 0.04, 2.5, 5.2, NC); B(0.03, 0.24, 0.05, TRIM, 0.08, 2.8, 5.2, NC); B(0.03, 0.05, 0.2, TRIM, 0.08, 2.78, 5.28, NC); // clock
  B(1, 1.3, 0.4, '#5a4632', 9.6, 0, 11.4); [0.3, 0.75].forEach((y) => { for (let i = 0; i < 4; i++) B(0.2, 0.3, 0.05, pick(['#f2ede4', '#e8e4d8', '#d9cbb4']), 9.25 + i * 0.24, y, 11.2, NC); }); solid(9.1, 11.2, 10.1, 11.6); // newspaper rack
}

function cowork(z) {
  const { W, D } = z;
  shell(z, { floor: tiles('#c9cbd0', '#c2c4c9', '#b3b5ba', [W / 2, D / 2]), wall: '#f0efe9', trim: '#2b2f38', ceil: '#e6e6e2', art: '#2f6f6a' });
  [5, 9, 13].forEach((x) => windowZ(z, x, 3, 1.5, 1.6, '#2b2f38')); exitDoor(z, 10.4, '#2f6f6a');
  // hot-desk bench along the windows, monitors included
  B(12.4, 0.08, 0.8, '#f4f4f0', 9, 0.76, 0.6); [3, 9, 15].forEach((x) => B(0.1, 0.76, 0.6, '#2b2f38', x, 0, 0.6)); solid(2.8, 0, 15.2, 1);
  [4, 6, 8, 10, 12, 14].forEach((x, i) => {
    chair(x, 1.5, Math.PI, i % 2 ? '#2f6f6a' : '#394150', '#2b2f38'); addSeat(x, 1.5, Math.PI, 0.52, 'focus', 0.84, 0.62, 'bench', i % 2);
    B(0.1, 0.3, 0.1, '#2b2f38', x, 0.84, 0.32, NC); B(0.74, 0.44, 0.05, '#20232b', x, 1.08, 0.3, NC); B(0.68, 0.38, 0.02, '', x, 1.11, 0.335, { cast: false, mat: glow(pick(['#9fe8ff', '#b8ffd0', '#d6c8ff', '#ffe9a8'])) });
  });
  // phone booths
  [0.9, 2.1].forEach((x) => { B(1.1, 2.3, 1.1, '#2f6f6a', x, 0, 0.75); B(0.9, 1.6, 0.06, '', x, 0.5, 1.31, { cast: false, mat: lit('#bfe3ea', { transparent: true, opacity: 0.55 }) }); }); solid(0.3, 0.2, 2.7, 1.35);
  // kitchenette (self-serve coffee)
  B(0.9, 0.95, 3.4, '#f4f4f0', 0.6, 0, 5.2); B(1, 0.07, 3.5, '#2b2f38', 0.6, 0.95, 5.2); solid(0, 3.5, 1.1, 6.9);
  B(0.5, 0.5, 0.5, '#20232b', 0.55, 1.02, 4.2); B(0.12, 0.14, 0.12, '#f2ede4', 0.55, 1.02, 4.8); B(0.12, 0.14, 0.12, '#f2ede4', 0.7, 1.02, 5); B(0.5, 0.7, 0.6, '#d9d2c5', 0.55, 1.02, 6.2);
  addCounter(1.6, 5, [0, 1], 1.1, 3.4, 0.6, 5.2); lamp(1.2, 2.5, 5.2, '#ffffff', 6, 2, 9);
  // whiteboard
  B(0.06, 1.2, 2, '#fafafa', 0.04, 1.3, 8.3, NC); B(0.08, 1.3, 0.08, '#2b2f38', 0.04, 1.25, 7.26, NC); B(0.08, 1.3, 0.08, '#2b2f38', 0.04, 1.25, 9.34, NC);
  [['#d95b6a', 2.2, 0.8, 7.9], ['#5b8fd9', 2, 1.1, 8.5], ['#7fb069', 1.75, 0.6, 8.1]].forEach(([c, y, l, zz]) => B(0.02, 0.05, l, c, 0.08, y, zz, NC));
  const T = { top: '#f4f4f0', leg: '#2b2f38', chairs: ['#394150', '#2f6f6a'], lampC: '#f4f4f0', lampE: '#666666' };
  table(z, 5.2, 5.2, 'd1', T); table(z, 10, 5.2, 'd2', T); table(z, 14.8, 5.2, 'd3', T);
  table(z, 6.4, 9.2, 'meet', { ...T, n: 3, top: '#d9cbb4' });
  // soft corner
  rug(14.2, 9.4, 4.4, 3.4, '#2f6f6a', '#3f857f'); lowTable(14.2, 9.4, 1.2, 1.2);
  pouf(12.9, 9.4, Math.PI / 2, '#e8935a', 'soft', 0); pouf(15.5, 9.4, -Math.PI / 2, '#e6c64f', 'soft', 1); pouf(14.2, 8.1, 0, '#d95b6a', 'soft', 0);
  plant(17.3, 11.3, 1.3, '#f4f4f0'); plant(16.6, 0.6, 1.1, '#f4f4f0'); plant(3.4, 9.6, 1, '#f4f4f0'); plant(17.3, 2.2, 1, '#f4f4f0');
  // details
  B(0.5, 1.8, 1.4, '#394150', 0.3, 0, 2.5); [2.05, 2.5, 2.95].forEach((zz) => { B(0.02, 0.7, 0.36, '#4a5468', 0.56, 0.1, zz, NC); B(0.02, 0.7, 0.36, '#4a5468', 0.56, 0.95, zz, NC); B(0.03, 0.1, 0.04, '#e6c64f', 0.58, 0.5, zz + 0.12, NC); }); solid(0, 1.8, 0.56, 3.2); // lockers
  B(0.4, 1.1, 0.4, '#f4f4f0', 0.5, 0, 7.3); B(0.3, 0.4, 0.3, '', 0.5, 1.1, 7.3, { cast: false, mat: lit('#9fd8f0', { transparent: true, opacity: 0.6 }) }); solid(0.3, 7.1, 0.7, 7.5); // water
  B(0.9, 0.8, 0.7, '#e6e6e2', 17.3, 0, 7.4); B(0.8, 0.3, 0.6, '#20232b', 17.3, 0.8, 7.4); B(0.5, 0.04, 0.3, '#fafafa', 17.1, 0.95, 7.4, NC); solid(16.85, 7.05, 17.75, 7.75); // printer
  B(0.06, 0.9, 1.5, '#20232b', 0.04, 1.6, 11.3, NC); B(0.02, 0.76, 1.36, '', 0.08, 1.67, 11.3, { cast: false, mat: glow('#16303a') }); [['#4fe08a', 2.2, 0.5], ['#f2c14e', 2.0, 0.9], ['#ff5a4a', 1.8, 0.3]].forEach(([c, y, l]) => B(0.02, 0.08, l, '', 0.09, y, 11.3 - (1.1 - l) / 2, { cast: false, mat: glow(c) })); // dashboard tv
  for (let i = 0; i < 12; i++) B(0.02, 0.16, 0.16, pick(['#f2c14e', '#f7a8bf', '#9fe8ff', '#b8ffd0']), 0.08, 2.55 + (i % 3) * 0.2, 7.5 + ((i / 3) | 0) * 0.22 + (i % 2) * 0.03, NC); // sticky notes
  B(1.2, 0.5, 0.5, '#f4f4f0', 3.8, 0, 11.4); B(1.1, 0.06, 0.4, '#2f6f6a', 3.8, 0.5, 11.4, NC); [3.4, 3.8, 4.2].forEach((x, i) => B(0.2, 0.26, 0.2, ['#e8935a', '#7fb069', '#d95b6a'][i], x, 0.56, 11.4, NC)); solid(3.2, 11.15, 4.4, 11.65); // snack bench
}

// A private room at Fort Co-work: a conference room. One long table, a wall screen, a whiteboard, a coffee point. Rented with a key
// (a room code), so there is one of these for every group that wants one.
function room(z) {
  const { W, D } = z, DK = '#2b2f38', TEAL = '#2f6f6a', WAL = '#6e4c38';
  shell(z, { floor: tiles('#9299a6', '#8d94a1', '#858c99', [W / 2, D / 2]), wall: '#f0efe9', trim: DK });
  B(8.6, 0.02, 4.6, '#7b8493', 7, 0, 4.6, NC); // darker carpet under the table
  // back wall: a slate panel with the screen on it, a window either side
  [1.9, 12].forEach((x) => windowZ(z, x, 1.7, 1.3, 1.7, DK));
  B(6, 3.1, 0.06, '#3a4350', 7, 0, 0.04, NC); B(3.7, 2.05, 0.08, '#17191f', 7, 1.0, 0.09, NC); B(3.5, 1.85, 0.02, '', 7, 1.1, 0.14, { cast: false, mat: glow('#17323d') });
  B(1.5, 0.12, 0.02, '', 6.1, 2.6, 0.16, { cast: false, mat: glow('#eaf6ff') }); B(0.9, 0.06, 0.02, '', 5.8, 2.42, 0.16, { cast: false, mat: glow('#7fa7b8') }); // the slide: a title, a chart
  [[5.6, 0.5, '#4fe08a'], [6.05, 0.8, '#4fe08a'], [6.5, 0.62, '#f2c14e'], [6.95, 1.0, '#4fe08a']].forEach(([x, h, c]) => B(0.3, h, 0.02, '', x, 1.25, 0.16, { cast: false, mat: glow(c) }));
  [2.1, 1.85, 1.6, 1.35].forEach((y, i) => B([1.1, 0.8, 1.0, 0.6][i], 0.06, 0.02, '', 8.1 + [0, -0.15, -0.05, -0.25][i], y, 0.16, { cast: false, mat: glow('#9fc3d1') }));
  B(3.2, 0.62, 0.5, WAL, 7, 0, 0.42); B(3.3, 0.05, 0.56, DK, 7, 0.62, 0.42, NC); B(1.3, 0.1, 0.14, '#17191f', 7, 0.67, 0.36, NC); solid(5.3, 0, 8.7, 0.75); // credenza + camera bar
  // left wall: coffee point, whiteboard, the way out
  B(0.6, 0.95, 1.7, '#f4f4f0', 0.45, 0, 1.25); B(0.7, 0.06, 1.8, DK, 0.45, 0.95, 1.25, NC); B(0.42, 0.46, 0.42, '#20232b', 0.45, 1.01, 0.85); [1.45, 1.65, 1.85].forEach((zz) => B(0.11, 0.13, 0.11, '#f2ede4', 0.5, 1.01, zz, NC)); solid(0, 0.3, 0.8, 2.15);
  addCounter(1.45, 1.25, [0, 1], 0.6, 1.7, 0.45, 1.25);
  B(0.06, 1.3, 2.6, '#fafafa', 0.04, 1.15, 4.3, NC); [2.98, 5.62].forEach((zz) => B(0.08, 1.4, 0.08, DK, 0.04, 1.1, zz, NC)); B(0.1, 0.05, 2.4, DK, 0.09, 1.12, 4.3, NC);
  [['#d95b6a', 2.2, 1.0, 3.8], ['#5b8fd9', 2.0, 1.4, 4.4], ['#7fb069', 1.78, 0.7, 4.0], ['#394150', 1.55, 1.1, 4.7]].forEach(([c, y, l, zz]) => B(0.02, 0.05, l, c, 0.08, y, zz, NC));
  [['#f2c14e', 3.3], ['#f7a8bf', 3.5], ['#9fe8ff', 5.2]].forEach(([c, zz]) => B(0.02, 0.17, 0.17, c, 0.08, 1.45, zz, NC));
  exitDoor(z, 7.3, TEAL);
  // the table: five a side and one at each end
  const T = { n: 5, len: 6.4, top: WAL, leg: DK, chairs: ['#394150', TEAL], lamp: false };
  table(z, 7, 4.6, 'board', T);
  [[3.42, Math.PI / 2], [10.58, -Math.PI / 2]].forEach(([x, rot], i) => { chair(x, 4.6, rot, '#394150', DK); addSeat(x, 4.6, rot, 0.52, 'focus', 0.84, 0.58, 'board', i); });
  B(0.34, 0.05, 0.34, '#17191f', 7, 0.84, 4.6, NC); B(0.08, 0.02, 0.08, '', 7, 0.89, 4.6, { cast: false, mat: glow('#4fe08a') }); // speakerphone
  B(0.14, 0.3, 0.14, '', 9.3, 0.84, 4.6, { cast: false, mat: lit('#bfe3ea', { transparent: true, opacity: 0.6 }) }); [9.0, 9.55].forEach((x) => B(0.09, 0.12, 0.09, '#f2ede4', x, 0.84, 4.75, NC)); // water
  [[5.0, 4.3], [6.1, 4.9], [8.2, 4.35]].forEach(([x, zz]) => B(0.3, 0.02, 0.4, '#fafafa', x, 0.84, zz, NC)); // notepads
  [4.6, 7, 9.4].forEach((x) => lamp(x, 2.5, 4.6, '#fff4e0', 6.5, 2.2, 9));
  plant(12.3, 0.7, 1.3, '#f4f4f0'); plant(12.4, 8.3, 1.1, '#f4f4f0'); plant(0.6, 8.5, 1, '#f4f4f0');
  B(0.9, 0.75, 0.5, WAL, 12.4, 0, 4.6); B(0.5, 0.3, 0.3, '#17191f', 12.4, 0.75, 4.6, NC); solid(11.95, 4.3, 12.85, 4.9); // side table, projector case
}
function tea(z) {
  const { W, D } = z;
  shell(z, { floor: tiles('#fbe3ea', '#fff7f2', null, [W / 2, D / 2]), wall: '#fdeef2', wain: '#bfe6d8', trim: '#8a6f78', ceil: '#fbe3ea', art: '#bfe6d8' });
  windowZ(z, 2.4, 2.6, 1.3, 1.7, '#8a6f78'); exitDoor(z, 7.6, '#f7a8bf');
  // bar along the back wall
  B(6.6, 1, 0.9, '#f7c6d4', 8.8, 0, 1.6); B(6.8, 0.08, 1.06, '#fff7f2', 8.8, 1, 1.6); solid(5.4, 0, 12.2, 2.05);
  B(6.6, 0.07, 0.4, '#8a6f78', 8.8, 1.9, 0.25, NC); ['#c8a27c', '#b79ad6', '#8fb86a', '#f2c14e', '#f7a8bf', '#c8a27c', '#fff7f2', '#b79ad6', '#8fb86a', '#f2c14e', '#f7a8bf'].forEach((c, i) => B(0.2, 0.3, 0.2, c, 6 + i * 0.56, 1.97, 0.25, NC));
  B(4.4, 0.8, 0.06, '#3a2f3a', 8.8, 2.45, 0.04, NC); [[7.2, '#f7a8bf'], [8.3, '#bfe6d8'], [9.4, '#f2c14e'], [10.4, '#b79ad6']].forEach(([x, c]) => { B(0.7, 0.08, 0.02, '', x, 2.95, 0.08, { cast: false, mat: glow(c) }); B(0.5, 0.06, 0.02, '#fff7f2', x - 0.1, 2.75, 0.08, NC); });
  B(0.4, 0.5, 0.4, '#d9d2c5', 6.2, 1.08, 1.5); B(0.3, 0.44, 0.3, '', 11.4, 1.08, 1.55, { cast: false, mat: lit('#fff7f2', { transparent: true, opacity: 0.6 }) }); B(0.24, 0.2, 0.24, '#3a2417', 11.4, 1.1, 1.55, NC);
  addCounter(8.8, 2.75, [4, 5, 6, 7], 6.6, 1, 8.8, 1.6); lamp(8.8, 2.6, 1.8, '#ffd9e6', 7); z.barista = { x: 8.8, z: 0.75, rot: 0, look: [0, 5, 3, 0, 1], apron: '#f7a8bf', axis: 'x' };
  // neon cup on the left wall
  const neon = glow('#ff7fb0'); [[2.2, 0.9, 3.6], [1.7, 0.1, 3.2], [1.7, 0.1, 4], [1.45, 0.6, 3.6]].forEach(([y, l, zz]) => B(0.04, l > 0.5 ? 0.08 : 0.6, l > 0.5 ? l : 0.08, '', 0.08, y, zz, { cast: false, mat: neon })); B(0.04, 0.5, 0.06, '', 0.08, 2.3, 3.85, { cast: false, mat: glow('#7fe0c8') }); lamp(0.8, 2, 3.6, '#ff8fc0', 5, 1.5, 8);
  twoTop(3.4, 4.6, 'm1', '#f7a8bf', '#fff7f2'); twoTop(7.2, 5.2, 'm2', '#bfe6d8', '#fff7f2'); twoTop(11.2, 4.8, 'm3', '#f2c14e', '#fff7f2');
  table(z, 10, 8, 'm4', { top: '#fff7f2', leg: '#8a6f78', chairs: ['#f7a8bf', '#bfe6d8'], lampC: '#f7a8bf', lampE: '#7a3a54' });
  rug(3.6, 8.2, 4.6, 2.8, '#bfe6d8', '#fff7f2'); lowTable(3.6, 8.2, 1, 0.8);
  pouf(2.3, 8.2, Math.PI / 2, '#f7a8bf', 'bean', 0); pouf(4.9, 8.2, -Math.PI / 2, '#b79ad6', 'bean', 1); pouf(3.6, 7, 0, '#f2c14e', 'bean', 0);
  plant(13.3, 9.3, 1.2, '#fff7f2'); plant(13.3, 0.6, 1, '#fff7f2'); plant(4.6, 0.6, 0.9, '#fff7f2'); plant(0.6, 9.4, 1, '#fff7f2');
  // details
  B(0.9, 1, 0.9, '#f7a8bf', 13.2, 0, 6.6); B(0.84, 0.9, 0.84, '', 13.2, 1, 6.6, { cast: false, mat: lit('#e9f6fa', { transparent: true, opacity: 0.4 }) }); B(0.92, 0.14, 0.92, '#f7a8bf', 13.2, 1.9, 6.6); [['#f2c14e', -0.2, -0.1], ['#b79ad6', 0.15, 0.1], ['#bfe6d8', 0, 0.22], ['#fff7f2', -0.1, 0.18]].forEach(([c, a, b]) => B(0.24, 0.24, 0.24, c, 13.2 + a, 1.02, 6.6 + b, NC)); B(0.06, 0.5, 0.06, '#8a6f78', 13.2, 1.4, 6.6, NC); solid(12.75, 6.15, 13.65, 7.05); lamp(12.6, 1.6, 6.6, '#ffc4dd', 4, 1, 6); // claw machine
  for (let i = 0; i < 7; i++) { B(0.02, 0.3, 0.26, '#fff7f2', 0.08, 1.5 + (i % 2) * 0.42, 4.9 + i * 0.32, NC); B(0.02, 0.18, 0.2, pick(['#f7a8bf', '#bfe6d8', '#f2c14e', '#b79ad6']), 0.09, 1.6 + (i % 2) * 0.42, 4.9 + i * 0.32, NC); } // polaroid wall
  const fairy = glow('#ffe9b8'); for (let i = 0; i < 26; i++) B(0.09, 0.09, 0.05, '', 0.5 + i * 0.52, 3.05 - Math.abs(Math.sin(i * 0.9)) * 0.14, 0.06, { cast: false, mat: fairy }); for (let i = 0; i < 18; i++) B(0.05, 0.09, 0.09, '', 0.06, 3.05 - Math.abs(Math.sin(i * 0.9)) * 0.14, 0.5 + i * 0.52, { cast: false, mat: fairy });
  B(0.4, 0.36, 0.4, '#d9d2c5', 7.4, 1.08, 1.55); B(0.3, 0.1, 0.3, '#8a6f78', 7.4, 1.44, 1.55, NC); [9.6, 9.9, 10.2].forEach((x, i) => B(0.2, 0.3 + i * 0.1, 0.2, '#fff7f2', x, 1.08, 1.75, NC)); // sealer + cup stacks
  [[7.6, 3.2], [8.8, 3.6], [10, 3.2]].forEach(([x, zz]) => { B(0.2, 0.01, 0.12, '#f7a8bf', x - 0.1, 0.005, zz, NC); B(0.2, 0.01, 0.12, '#f7a8bf', x + 0.14, 0.005, zz + 0.1, NC); }); // queue footprints
  B(0.06, 0.5, 2.2, '#8a6f78', 0.04, 1.2, 2.2, NC); [1.5, 2, 2.5, 2.95].forEach((zz, i) => B(0.2, 0.26, 0.24, ['#f2c14e', '#fff7f2', '#b79ad6', '#bfe6d8'][i], 0.16, 1.7, zz, NC)); // plushies
}

/* ---------- the new look: one pastel palette, smooth textures, soft shapes ---------- */
const C = { cream: '#fbf3e4', sand: '#efdcc0', peach: '#f6c9a8', terra: '#e8a07f', coral: '#ef9382', rose: '#f2b6b0', butter: '#f8df94', mint: '#bfe3cf', sage: '#a3cfae', leaf: '#86c391', leaf2: '#6fb07f', aqua: '#a9dbe0', sky: '#c3e0ee', teal: '#7cc7c2', lilac: '#d3c6ec', wood: '#e2b98a', wood2: '#c99a68', stone: '#e6e0d6', stone2: '#cfc8bc', white: '#fffaf2', ink: '#6a6078', warm: '#ffe2b0' };
const mixh = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); };
const deckTex = (rep) => stex(256, 256, (g) => { const cs = [C.wood, mixh(C.wood, '#ffffff', 0.1), mixh(C.wood, C.wood2, 0.25), mixh(C.wood, '#ffffff', 0.05)]; for (let r = 0; r < 4; r++) { g.fillStyle = cs[r]; g.fillRect(0, r * 64, 256, 64); g.fillStyle = mixh(C.wood, C.wood2, 0.7); g.fillRect(0, r * 64, 256, 3); g.fillRect((r * 97 + 40) % 256, r * 64, 3, 64); } }, rep);
const paveTex = (a, line, rep) => stex(128, 128, (g) => { g.fillStyle = a; g.fillRect(0, 0, 128, 128); g.fillStyle = line; g.fillRect(0, 0, 128, 3); g.fillRect(0, 0, 3, 128); }, rep);
function skin(z, wu, hu, base, o = {}) { // building skin: flat pastel wall, soft rows of windows that glow warm after dark
  const S = 16, pw = Math.max(32, Math.round(wu * S)), ph = Math.min(1536, Math.max(32, Math.round(hu * S))), ky = ph / (hu * S), fx = o.fx || 22, fy = (o.fy || 24) * ky, ww = o.ww || 11, wh = (o.wh || 13) * ky;
  const n = Math.max(1, Math.floor((pw - 10) / fx)), x0 = (pw - (n - 1) * fx - ww) / 2, glass = o.glass || mixh(base, '#86a9c9', 0.55), cells = [];
  const map = stex(pw, ph, (g) => { g.fillStyle = base; g.fillRect(0, 0, pw, ph); g.fillStyle = mixh(base, '#ffffff', 0.4); g.fillRect(0, 0, pw, 7 * ky); g.fillStyle = glass; for (let y = (o.top ?? 16) * ky; y < ph - wh - 4; y += fy) for (let i = 0; i < n; i++) { rr(g, x0 + i * fx, y, ww, wh, 2.5); cells.push([x0 + i * fx, y]); } });
  const em = stex(pw, ph, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, pw, ph); for (const [x, y] of cells) if (Math.random() < (o.lit || 0.55)) { g.fillStyle = Math.random() < 0.85 ? (Math.random() < 0.5 ? '#ffd596' : '#ffe6bd') : '#d6e8ff'; rr(g, x, y, ww, wh, 2.5); } });
  const m = lit('#ffffff', { map, emissive: '#ffffff', emissiveMap: em, emissiveIntensity: 0.05 }); z.night.push(m); return m;
}
const nightGlow = (z, c, e = C.warm) => { const m = lit(c, { emissive: e, emissiveIntensity: 0.05 }); z.night.push(m); return m; }; // lit from inside once it gets dark

function sky(z) { // rooftop lounge: a wooden deck set into the roof of a tower, the city far below
  const { W, D } = z; z.H = 3.2;
  const DEEP = 46, TILE = 20, GX = -42, GZ = -44; // city blocks are TILE wide; the ground is placed so this tower stands on one
  // Roof spans RX0..RX1 / RZ0..RZ1. Behind and left of the deck things can be tall; right and front (nearer the camera) stay under knee height so they hide nothing.
  const RX0 = -5, RX1 = W + 4, RZ0 = -5, RZ1 = D + 3.2, bw = RX1 - RX0, bd = RZ1 - RZ0, cx = (RX0 + RX1) / 2, cz = (RZ0 + RZ1) / 2, y0 = -0.35;
  floor(W, D, W / 2, D / 2, deckTex([W / 4, D / 4])); B(W, 0.33, D, C.wood2, W / 2, y0, D / 2, NC);
  floor(bw, bd, cx, cz, paveTex(C.stone, mixh(C.stone, C.stone2, 0.6), [bw / 2, bd / 2]), y0);
  B(bw, DEEP - 0.4, bd, '', cx, -DEEP, cz, { cast: false, r: 0.2, mat: skin(z, bw, DEEP - 0.4, C.peach, { top: 40 }) });
  B(bw + 0.5, 1.3, bd + 0.5, C.terra, cx, -1.7, cz, { cast: false, r: 0.12 }); B(bw + 0.7, 0.22, bd + 0.7, C.white, cx, -1.92, cz, NC);
  [[bw + 0.5, 0.35, cx, RZ0], [bw + 0.5, 0.35, cx, RZ1], [0.35, bd + 0.5, RX0, cz], [0.35, bd + 0.5, RX1, cz]].forEach(([w, d, x, zz]) => { B(w, 0.85, d, C.cream, x, -0.4, zz); B(w + 0.12, 0.1, d + 0.12, C.white, x, 0.45, zz, NC); }); // parapet + coping
  // ground far below
  const gmap = stex(160, 160, (g) => { g.fillStyle = '#c9c4d2'; g.fillRect(0, 0, 160, 160); g.fillStyle = C.cream; rr(g, 12, 12, 136, 136, 10); g.fillStyle = C.sand; rr(g, 22, 22, 116, 116, 8); g.fillStyle = '#ffffff'; for (let i = 24; i < 140; i += 32) { g.fillRect(i, 0, 14, 2); g.fillRect(i, 158, 14, 2); g.fillRect(0, i, 2, 14); g.fillRect(158, i, 2, 14); } }, [20, 20]);
  const gem = stex(160, 160, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 160, 160); g.fillStyle = '#ffcf87'; for (let i = 30; i < 150; i += 34) for (const [x, y] of [[i, 12], [i, 148], [12, i], [148, i]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } }, [20, 20]);
  const gm = lit('#ffffff', { map: gmap, emissive: '#ffffff', emissiveMap: gem, emissiveIntensity: 0.05 }); z.night.push(gm);
  B(TILE * 20, 0.2, TILE * 20, '', GX, -DEEP - 0.2, GZ, { cast: false, r: 0, mat: gm });
  { // back of the roof: plant room, air handlers, water tank, mast
    B(2.8, 2.5, 2.8, C.sand, 1.4, y0, -2.8, { r: 0.1 }); B(3.1, 0.18, 3.1, C.terra, 1.4, y0 + 2.5, -2.8, NC); B(0.9, 1.7, 0.08, '', 1.4, y0, -1.38, { cast: false, mat: nightGlow(z, C.teal) }); halo(1.4, y0 + 1.2, -1.2, C.warm, 2);
    for (let x = 5; x < 12; x += 1.9) { B(1.4, 0.95, 1.2, C.white, x, y0, -2.7, { r: 0.1 }); B(0.9, 0.06, 0.9, '#c5ccd4', x, y0 + 0.95, -2.7, NC); B(1.1, 0.1, 0.06, '#c5ccd4', x, y0 + 0.4, -2.08, NC); }
    B(8.2, 0.22, 0.22, C.butter, 8, y0 + 0.2, -1.2, NC); // pipe run behind the bar wall
    [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].forEach(([a, b]) => B(0.16, 0.9, 0.16, C.ink, 14.4 + a, y0, -2.9 + b)); B(2.2, 1.7, 2.2, C.wood2, 14.4, y0 + 0.9, -2.9, { r: 0.14 }); B(2.5, 0.16, 2.5, C.terra, 14.4, y0 + 2.6, -2.9, NC); B(1.4, 0.34, 1.4, C.terra, 14.4, y0 + 2.76, -2.9, { cast: false, r: 0.1 });
    B(0.16, 5.4, 0.16, C.white, 18.2, y0, -3.4); B(0.9, 0.08, 0.08, C.white, 18.2, y0 + 4.2, -3.4, NC); B(0.6, 0.08, 0.08, C.white, 18.2, y0 + 4.8, -3.4, NC); B(0.24, 0.24, 0.24, '', 18.2, y0 + 5.4, -3.4, { cast: false, mat: glow('#ff7a6b') }); halo(18.2, y0 + 5.5, -3.4, '#ff8a7a', 1.6);
    B(1, 0.7, 0.9, C.white, 17.6, y0, -1.4, { r: 0.1 }); B(0.8, 0.8, 0.1, C.stone, 17.6, y0 + 0.9, -1.4, NC).rotation.x = -0.6;
  }
  { // left side: solar panels, vents
    for (let zz = 1.4; zz < 8; zz += 2.1) { B(0.12, 0.5, 0.12, C.ink, -3.6, y0, zz); B(0.12, 0.5, 0.12, C.ink, -1.6, y0, zz); B(2.8, 0.1, 1.5, '#9dbfe6', -2.6, y0 + 0.55, zz, { r: 0.03 }).rotation.x = 0.22; B(2.8, 0.03, 0.06, C.white, -2.6, y0 + 0.66, zz, NC).rotation.x = 0.22; }
    [9.4, 11].forEach((zz) => { B(0.5, 0.7, 0.5, C.white, -2.8, y0, zz); B(0.8, 0.14, 0.8, '#c5ccd4', -2.8, y0 + 0.7, zz, NC); });
    B(0.22, 0.22, 4, C.butter, -1, y0 + 0.15, 11.4, NC);
  }
  // right side + front edge: skylights and planters, all low
  for (let zz = 1.6; zz < 11; zz += 2.7) { B(2, 0.26, 1.7, C.stone2, W + 2, y0, zz, { cast: false, r: 0.06 }); B(1.7, 0.08, 1.4, '', W + 2, y0 + 0.26, zz, { cast: false, mat: nightGlow(z, C.aqua, '#a8824a') }); }
  for (let x = 0.5; x < W + 2; x += 3.4) { B(2.5, 0.32, 1, C.stone2, x, y0, D + 1.7, { cast: false, r: 0.08 }); B(2.3, 0.2, 0.8, (x | 0) % 2 ? C.leaf : C.leaf2, x, y0 + 0.3, D + 1.7, { cast: false, r: 0.09 }); B(0.14, 0.36, 0.14, '', x + 1.7, y0, D + 1.7, { cast: false, mat: glow(C.warm) }); halo(x + 1.7, y0 + 0.4, D + 1.7, C.warm, 1.1); }
  // glass rail around the deck
  const glass = lit('#e6f6f6', { transparent: true, opacity: 0.3 });
  [[W, 0.06, W / 2, 0.05], [W, 0.06, W / 2, D - 0.05], [0.06, D, 0.05, D / 2], [0.06, D, W - 0.05, D / 2]].forEach(([w, d, x, zz], i) => { B(w, i === 1 || i === 3 ? 0.7 : 1.05, d, '', x, 0, zz, { cast: false, r: 0, mat: glass }); B(w + 0.06, 0.07, d + 0.06, C.white, x, i === 1 || i === 3 ? 0.7 : 1.05, zz, NC); });
  // neighbours. lower than you would expect on purpose: the lounge is the tall one, and you look out over the city
  const taken = [[RX0 - 0.5, RZ0 - 0.5, RX1 + 0.5, RZ1 + 0.5]];
  const tw = (x, zz, w, h, d, base, roof, top) => {
    taken.push([x - w / 2, zz - d / 2, x + w / 2, zz + d / 2]); B(w, h + DEEP, d, '', x, -DEEP, zz, { cast: false, r: 0.18, mat: skin(z, w, h + DEEP, base) }); B(w + 0.4, 0.35, d + 0.4, roof, x, h, zz, { cast: false, r: 0.1 });
    if (top === 'house') { B(w * 0.5, 1.6, d * 0.5, mixh(base, '#ffffff', 0.3), x, h + 0.35, zz, { cast: false, r: 0.12 }); B(w * 0.56, 0.3, d * 0.56, roof, x, h + 1.95, zz, { cast: false, r: 0.1 }); }
    if (top === 'garden') { B(w * 0.7, 0.25, d * 0.7, C.leaf, x, h + 0.3, zz, { cast: false, r: 0.1 }); B(1.5, 1.5, 1.5, C.leaf2, x - w * 0.18, h + 0.5, zz + d * 0.12, { cast: false, r: 0.4 }); B(1.2, 1.2, 1.2, C.sage, x + w * 0.2, h + 0.5, zz - d * 0.15, { cast: false, r: 0.35 }); }
    if (top === 'pool') { B(w * 0.62, 0.12, d * 0.5, C.white, x, h + 0.33, zz, NC); B(w * 0.54, 0.1, d * 0.4, '', x, h + 0.38, zz, { cast: false, mat: nightGlow(z, '#8fdcec', '#bff3ff') }); }
  };
  tw(2, -12.5, 7, 3, 6, C.mint, C.white, 'garden'); tw(13, -14, 8, 7, 6, C.lilac, C.coral, 'house'); tw(24, -11.5, 6, -3, 6, C.butter, C.terra, 'pool');
  tw(-12.5, 1, 6, 4, 7, C.rose, C.white, 'house'); tw(-13, 12, 6, -4, 7, C.sky, C.terra, 'garden');
  // the rest of the city: one building or pocket park per block, all lower than the deck
  const hs = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const PAL = [C.cream, C.peach, C.mint, C.lilac, C.rose, C.sky, C.butter], HS = [12, 22, 34], skins = PAL.map((c) => HS.map((h) => skin(z, 12, h, c))), roofC = [C.terra, C.white, C.coral, C.sage];
  for (let i = -8; i <= 3; i++) for (let j = -8; j <= 3; j++) {
    const x = 8 + i * TILE, zz = 6 + j * TILE, w = 10 + Math.floor(hs(i, j, 1) * 5), d = 10 + Math.floor(hs(i, j, 2) * 5);
    if (Math.abs(x - zz) > 78 || x + zz < -170 || taken.some((t) => x + w / 2 > t[0] - 1 && x - w / 2 < t[2] + 1 && zz + d / 2 > t[1] - 1 && zz - d / 2 < t[3] + 1)) continue;
    if (hs(i, j, 3) < 0.16) { B(15, 0.3, 15, C.leaf, x, -DEEP, zz, { cast: false, r: 0.15 }); for (let k = 0; k < 5; k++) B(2, 2.4, 2, k % 2 ? C.leaf2 : C.sage, x - 5 + hs(i, j, 10 + k) * 10, -DEEP + 0.3, zz - 5 + hs(i, j, 20 + k) * 10, { cast: false, r: 0.6 }); B(3, 0.1, 5, C.aqua, x, -DEEP + 0.3, zz, NC); continue; }
    const front = x + zz > 20, hc = Math.min(2, Math.floor(hs(i, j, 4) * (front ? 2.4 : 3))), h = HS[hc], top = -DEEP + h, pal = Math.floor(hs(i, j, 5) * PAL.length), rc = roofC[(i + j + 16) % roofC.length];
    B(w, h, d, '', x, -DEEP, zz, { cast: false, r: 0.18, mat: skins[pal][hc] }); B(w + 0.4, 0.35, d + 0.4, rc, x, top, zz, { cast: false, r: 0.1 });
    const r = hs(i, j, 6), t0 = top + 0.33;
    if (r < 0.3) { B(w * 0.5, 3 + hs(i, j, 7) * 3, d * 0.5, mixh(PAL[pal], '#ffffff', 0.3), x - w * 0.15, t0, zz - d * 0.15, { cast: false, r: 0.15 }); B(w * 0.56, 0.3, d * 0.56, rc, x - w * 0.15, t0 + 3 + hs(i, j, 7) * 3, zz - d * 0.15, { cast: false, r: 0.1 }); }
    else if (r < 0.5) { B(w * 0.7, 0.22, d * 0.7, C.leaf, x, t0, zz, { cast: false, r: 0.1 }); B(1.7, 1.7, 1.7, C.leaf2, x - w * 0.2, t0 + 0.2, zz + d * 0.2, { cast: false, r: 0.5 }); B(1.7, 2, 1.7, C.sage, x + w * 0.2, t0 + 0.2, zz - d * 0.1, { cast: false, r: 0.5 }); }
    else if (r < 0.65) { B(w * 0.65, 0.12, d * 0.45, C.white, x, t0, zz, NC); B(w * 0.55, 0.1, d * 0.35, '', x, t0 + 0.05, zz, { cast: false, mat: nightGlow(z, '#8fdcec', '#bff3ff') }); }
    else if (r < 0.8) { B(5, 0.1, 5, C.stone, x, t0, zz, NC); B(3, 0.1, 0.7, C.coral, x, t0 + 0.08, zz, NC); B(0.7, 0.1, 3, C.coral, x - 1.15, t0 + 0.08, zz, NC); B(0.7, 0.1, 3, C.coral, x + 1.15, t0 + 0.08, zz, NC); }
    else { for (let k = 0; k < 3; k++) B(1.8, 1, 1.4, C.white, x - w * 0.25 + k * 2.4, t0, zz + d * 0.2, { cast: false, r: 0.12 }); B(2.2, 2.2, 2.2, C.wood2, x + w * 0.2, t0, zz - d * 0.2, { cast: false, r: 0.2 }); }
  }
  // traffic far below
  const cars = []; for (let k = 0; k < 14; k++) { const along = k % 2, lane = -2 - TILE * (1 + (k >> 1) % 5) + (k % 4 < 2 ? -0.7 : 0.7), c = B(along ? 2 : 1, 0.7, along ? 1 : 2, [C.coral, C.white, C.butter, C.sky, C.mint][k % 5], 0, -DEEP, 0, { cast: false, r: 0.2 }); cars.push({ c, along, lane, p: hs(k, 3, 9) * 160, v: (k % 4 < 2 ? 1 : -1) * (5 + hs(k, 1, 8) * 4) }); }
  z.anim.push((dt) => { for (const o of cars) { o.p = (o.p + o.v * dt + 160) % 160; const q = o.p - 130; if (o.along) o.c.position.set(q, o.c.position.y, o.lane - 2); else o.c.position.set(o.lane, o.c.position.y, q); } });
  // lift lobby
  B(2.2, 2.6, 3, C.peach, 1.3, 0, 9.8, { r: 0.1 }); B(2.5, 0.18, 3.3, C.terra, 1.3, 2.6, 9.8, NC); B(0.08, 2.1, 1.3, '', 2.42, 0, 9.8, { cast: false, mat: nightGlow(z, C.butter, '#ffd98a') }); B(0.06, 2, 0.05, C.wood2, 2.47, 0, 9.8, NC); solid(0.2, 8.3, 2.4, 11.3);
  addDoor(3.1, 9.8, 'street'); z.def.spawn = { x: 3.4, z: 9.8 }; lamp(3, 2.2, 9.8, '#ffe2a8', 5); halo(2.7, 1.5, 9.8, C.warm, 2.4);
  // bar
  B(6, 1.05, 0.8, C.mint, 8, 0, 1.7, { r: 0.08 }); B(6.2, 0.08, 0.96, C.wood2, 8, 1.05, 1.7); solid(4.9, 0.4, 11.1, 2.1);
  B(6, 1.5, 0.3, C.sand, 8, 0, 0.5, { r: 0.06 }); [C.coral, C.butter, C.leaf, C.sky, C.white, C.lilac, C.terra, C.teal, C.rose, C.butter].forEach((c, i) => B(0.14, 0.34, 0.14, '', 5.4 + i * 0.58, 1.5, 0.5, { cast: false, mat: nightGlow(z, c, c) }));
  addCounter(8, 2.8, [3, 6, 7, 0], 6, 0.8, 8, 1.7); lamp(8, 2.2, 1.6, '#ffcf87', 7); halo(8, 1.5, 1.2, C.warm, 4.5); z.barista = { x: 8, z: 1.05, rot: 0, look: [3, 0, 8, 0, 0], apron: C.butter, axis: 'x' };
  // string lights
  const bulb = glow('#fff0c8'); [[1, 4.5], [15, 4.5], [1, 11], [15, 11]].forEach(([x, zz]) => B(0.1, 3, 0.1, C.wood2, x, 0, zz));
  const sagAt = (i) => 2.96 - Math.sin((i / 14) * Math.PI) * 0.5;
  for (let i = 0; i <= 14; i++) for (const zz of [4.5, 11]) {
    B(0.13, 0.13, 0.13, '', 1 + i, sagAt(i) - 0.06, zz, { cast: false, r: 0.04, mat: bulb }); halo(1 + i, sagAt(i), zz, C.warm, 0.7);
    if (i < 14) { const dy = sagAt(i + 1) - sagAt(i); B(Math.hypot(1, dy), 0.016, 0.016, '#e9dcc8', 1.5 + i, (sagAt(i) + sagAt(i + 1)) / 2 + 0.06, zz, NC).rotation.z = Math.atan2(dy, 1); } // the string itself
  }
  lamp(5, 2.4, 4.5, '#ffd9a0', 8, 1, 12); lamp(11, 2.4, 4.5, '#ffd9a0', 8, 1, 12); lamp(8, 2.4, 10.6, '#ffd9a0', 8, 1, 12);
  // lounge sofas along the back rail
  couch(2.6, 3, C.aqua, '#8fc9cf', '#c9eef0', 'sofa1'); couch(13.6, 3, C.rose, '#e59f99', '#f8d2ce', 'sofa2');
  twoTop(4.4, 5.6, 'r1', C.butter, C.white); twoTop(11.6, 5.6, 'r2', C.butter, C.white);
  table(z, 11.6, 8.8, 'r3', { top: C.white, leg: C.wood2, chairs: [C.lilac], lamp: false });
  // fire table + poufs
  B(1.4, 0.4, 1.4, C.stone2, 6.4, 0, 8.8, { r: 0.1 }); B(0.9, 0.12, 0.9, '', 6.4, 0.4, 8.8, { cast: false, mat: glow('#ffb26b') }); solid(5.7, 8.1, 7.1, 9.5); lamp(6.4, 1, 8.8, '#ff8a3a', 5, 6, 8); halo(6.4, 0.7, 8.8, '#ffb070', 2.6);
  pouf(5, 8.8, Math.PI / 2, C.cream, 'fire', 0); pouf(7.8, 8.8, -Math.PI / 2, C.peach, 'fire', 1); pouf(6.4, 7.4, 0, C.cream, 'fire', 0);
  [[15.2, 7.2], [15.2, 10.8], [0.8, 6.6], [3.2, 3]].forEach(([x, zz]) => plant(x, zz, 1.2, C.terra));
  // details
  [5.6, 6.9, 9.1, 10.4].forEach((x, i) => { B(0.4, 0.08, 0.4, C.wood2, x, 0.7, 2.6, { r: 0.03 }); B(0.1, 0.7, 0.1, C.ink, x, 0, 2.6); B(0.34, 0.05, 0.34, C.ink, x, 0, 2.6); solid(x - 0.2, 2.4, x + 0.2, 2.8); addSeat(x, 2.6, Math.PI, 0.76, 'focus', 1.14, 0.6, 'barseat', i % 2); }); // bar stools
  for (let x = 5; x < 12; x += 1.7) { B(1.4, 0.4, 0.4, C.stone2, x + 0.4, 0, 11.6, { r: 0.06 }); B(1.3, 0.4, 0.34, C.leaf, x + 0.4, 0.36, 11.6, { cast: false, r: 0.12 }); } solid(4.6, 11.4, 12.4, 11.8); // hedge along the front rail
  [[13.2, 4.6], [3, 6.4]].forEach(([x, zz]) => { B(0.3, 0.1, 0.3, C.ink, x, 0, zz); B(0.1, 1.9, 0.1, C.stone2, x, 0, zz); B(0.5, 0.2, 0.5, '', x, 1.9, zz, { cast: false, mat: glow('#ffb26b') }); B(0.7, 0.07, 0.7, C.white, x, 2.1, zz, NC); solid(x - 0.15, zz - 0.15, x + 0.15, zz + 0.15); lamp(x, 1.7, zz, '#ff9a4a', 4, 1, 5); halo(x, 1.95, zz, '#ffb070', 1.5); }); // patio heaters
  const sc = add(still(new THREE.Group())); sc.position.set(15.1, 0, 2.7); box(sc, 0.08, 1.1, 0.08, C.ink, 0, 0, 0); box(sc, 0.16, 0.16, 0.9, C.white, 0, 1.1, -0.15, { r: 0.04 }).rotation.x = 0.5; solid(14.9, 2.5, 15.3, 2.9); // telescope
  B(1.6, 0.5, 0.7, C.lilac, 14, 0, 11.3, { r: 0.08 }); B(1.5, 0.3, 0.6, C.white, 14, 0.5, 11.3, NC); [13.6, 14.4].forEach((x) => B(0.4, 0.06, 0.4, C.ink, x, 0.82, 11.3, { cast: false, r: 0.02 })); solid(13.2, 10.95, 14.8, 11.65); // dj booth
  rug(6.4, 8.8, 4.6, 4, C.lilac, C.cream);
}

/* ---------- street props ---------- */
function palm(x, zz, h = 2.8) {
  B(0.22, h, 0.22, '#8a6a4a', x, 0, zz); solid(x - 0.14, zz - 0.14, x + 0.14, zz + 0.14);
  for (let i = 0; i < 6; i++) { const g = add(still(new THREE.Group())); g.position.set(x, h, zz); g.rotation.y = (i / 6) * Math.PI * 2 + 0.3; box(g, 1.1, 0.07, 0.3, i % 2 ? '#4f9a55' : '#6fae5c', 0.6, 0, 0).rotation.z = -0.35; box(g, 0.7, 0.07, 0.24, '#4f9a55', 1.3, -0.42, 0).rotation.z = -0.8; }
}
function tree(x, zz, s = 1, y = -0.1) { B(0.3 * s, 1.4 * s, 0.3 * s, '#7a5a3c', x, y, zz); B(1.9 * s, 1.1 * s, 1.9 * s, '#4f9a55', x, y + 1.3 * s, zz); B(1.3 * s, 0.8 * s, 1.3 * s, '#6fae5c', x + 0.1, y + 2.2 * s, zz - 0.1); B(0.7 * s, 0.5 * s, 0.7 * s, '#7dbb66', x, y + 2.9 * s, zz); }
function flowers(x, zz, n = 6, sx = 0.6, sz = 0.35, y = 0.14) { for (let i = 0; i < n; i++) B(0.14, 0.16, 0.14, pick(['#f7a8bf', '#f2c14e', '#fff7f2', '#d95b6a', '#b79ad6']), x + rand(-sx, sx), y, zz + rand(-sz, sz), NC); }
function bench(x, zz, grp, cover) { // faces the road
  B(1.7, 0.1, 0.5, WOOD, x, 0.42, zz); B(1.7, 0.45, 0.08, WOOD, x, 0.52, zz - 0.22); [-0.7, 0.7].forEach((a) => B(0.1, 0.42, 0.45, '#3a3f4d', x + a, 0, zz));
  solid(x - 0.85, zz - 0.28, x + 0.85, zz + 0.25); addSeat(x - 0.42, zz, 0, 0.5, 'lounge', 0, 0, grp, 0).cover = cover; addSeat(x + 0.42, zz, 0, 0.5, 'lounge', 0, 0, grp, 1).cover = cover;
}
function streetLamp(x, zz, light = true, banner) {
  B(0.12, 3.4, 0.12, '#2b2f38', x, 0, zz); B(0.3, 0.06, 0.3, '#2b2f38', x, 0, zz); B(0.7, 0.08, 0.14, '#2b2f38', x + 0.3, 3.35, zz, NC); B(0.3, 0.1, 0.2, '', x + 0.55, 3.24, zz, { cast: false, mat: glow('#ffe9b8') });
  if (banner) { B(0.05, 1.1, 0.5, banner, x, 1.7, zz + 0.32, NC); B(0.05, 0.2, 0.5, '#fff7f2', x, 2.5, zz + 0.32, NC); }
  solid(x - 0.1, zz - 0.1, x + 0.1, zz + 0.1); if (light) lamp(x + 0.5, 3, zz, '#ffd9a0', 10, 0, 22);
}
function planter(x, zz, w = 1.6) { B(w, 0.45, 0.5, '#c9c4b8', x, 0, zz); B(w - 0.15, 0.3, 0.38, '#5f9a5a', x, 0.45, zz, NC); B(w * 0.5, 0.2, 0.3, '#7fb069', x + 0.2, 0.7, zz, NC); solid(x - w / 2, zz - 0.25, x + w / 2, zz + 0.25); }
function bins(x, zz) { ['#5b8fd9', '#7fb069', '#3a3f4d'].forEach((c, i) => { B(0.3, 0.6, 0.3, c, x + i * 0.36, 0, zz); B(0.32, 0.06, 0.32, '#20242f', x + i * 0.36, 0.6, zz, NC); }); solid(x - 0.15, zz - 0.15, x + 0.87, zz + 0.15); }
const wheels = (g, xs, w, r = 0.45) => xs.forEach((a) => box(g, r, r, w, '#20232b', a, 0, 0, NC));
const lightsFB = (g, len, w, y = 0.45) => { box(g, 0.06, 0.14, w, '', len / 2, y, 0, { cast: false, mat: glow('#fff3c4') }); box(g, 0.06, 0.12, w, '', -len / 2, y, 0, { cast: false, mat: glow('#ff4a3a') }); };
const VEH = { // all built facing +x
  bus: (g) => { box(g, 5.2, 1.7, 1.5, '#2f8f5b', 0, 0.35, 0); box(g, 5.22, 0.3, 1.52, '#f2c14e', 0, 0.75, 0, NC); box(g, 4.6, 0.55, 1.54, '#bfe3ea', -0.1, 1.2, 0, NC); box(g, 0.1, 0.7, 1.3, '#bfe3ea', 2.6, 1.05, 0, NC); box(g, 1.6, 0.22, 0.1, '#20242f', 1.6, 1.8, 0.76, NC); wheels(g, [-1.7, 1.7], 1.56, 0.6); lightsFB(g, 5.2, 1.3, 0.6); },
  sedan: (c) => (g) => { box(g, 2.3, 0.55, 1.15, c, 0, 0.28, 0); box(g, 1.3, 0.48, 1.05, '#bfe3ea', -0.1, 0.83, 0, NC); box(g, 1.34, 0.06, 1.09, c, -0.1, 1.31, 0, NC); wheels(g, [-0.7, 0.7], 1.21); lightsFB(g, 2.3, 0.95); },
  suv: (c) => (g) => { box(g, 2.6, 0.75, 1.25, c, 0, 0.3, 0); box(g, 1.8, 0.5, 1.15, '#9fb6c8', -0.2, 1.05, 0, NC); box(g, 1.84, 0.07, 1.19, c, -0.2, 1.55, 0, NC); wheels(g, [-0.8, 0.8], 1.31, 0.5); lightsFB(g, 2.6, 1.05, 0.6); },
  taxi: (g) => { VEH.sedan('#f4f4f0')(g); box(g, 0.4, 0.16, 0.3, '', -0.1, 1.37, 0, { cast: false, mat: glow('#f2c14e') }); box(g, 2.32, 0.12, 1.17, '#f2c14e', 0, 0.5, 0, NC); },
  moto: (g) => { box(g, 1.2, 0.35, 0.3, '#d95b6a', 0, 0.3, 0); box(g, 0.35, 0.6, 0.35, '#394150', -0.1, 0.65, 0); box(g, 0.3, 0.3, 0.3, '#f2c9a0', -0.1, 1.25, 0); box(g, 0.5, 0.5, 0.5, '#4fb3a9', -0.55, 0.6, 0); wheels(g, [-0.45, 0.5], 0.14, 0.4); },
};
function street(z) {
  const { W, D } = z; z.H = z.def.H; const far = { cast: false };
  /* ground everywhere: no void, the city just keeps going */
  floor(280, 240, W / 2, D / 2, tex(16, 16, (g) => { g.fillStyle = '#c4beb2'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#b9b3a7'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16); }, [140, 120]), -0.12);
  floor(W + 2, 9.5, W / 2 + 1, 4.75, tex(16, 16, (g) => { g.fillStyle = '#d6d1c6'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#cbc5b9'; g.fillRect(0, 0, 8, 8); g.fillRect(8, 8, 8, 8); g.fillStyle = '#bdb7ab'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16); }, [(W + 2) / 2, 4.75]));
  const asphalt = (g) => { g.fillStyle = '#3d4048'; g.fillRect(0, 0, 32, 28); g.fillStyle = '#4a4d56'; g.fillRect(5, 4, 2, 1); g.fillRect(20, 22, 3, 1); };
  floor(280, 3.5, W / 2, 11.25, tex(32, 28, (g) => { asphalt(g); g.fillStyle = '#e6c64f'; g.fillRect(0, 15, 16, 2); g.fillStyle = '#3f8f63'; g.fillRect(0, 1, 32, 3); }, [70, 1]), -0.08); // green strip = bike lane
  for (const cx of [-9.75, 44.25]) { floor(4.5, 240, cx, D / 2, tex(28, 32, (g) => { asphalt(g); g.fillStyle = '#3d4048'; g.fillRect(0, 28, 28, 4); /* asphalt() paints 32 x 28, this tile is 28 x 32: the last rows were left black */ g.fillStyle = '#e8e4d8'; g.fillRect(13, 0, 2, 16); }, [1, 60]), -0.085); for (let i = 0; i < 6; i++) { B(0.4, 0.02, 3.3, '#e8e4d8', cx - 1.75 + i * 0.7, -0.075, 11.25, NC); } }
  for (let i = 0; i < 6; i++) { B(3.9, 0.02, 0.4, '#e8e4d8', -9.75, -0.08, 5 + i * 0.7, NC); B(3.9, 0.02, 0.4, '#e8e4d8', 44.25, -0.08, 5 + i * 0.7, NC); } // zebra crossings on the side streets
  B(49.5, 0.14, 0.24, '#b8b2a6', 16.75, -0.08, 9.6, NC); B(280, 0.14, 0.24, '#b8b2a6', W / 2, -0.1, 13.15, NC); solid(0, 9.5, W, D);
  ['#f0975c', '#f2c14e', '#7fb069', '#4fb3a9', '#5b8fd9', '#d95b6a'].forEach((c, i) => B(0.36, 0.02, 3.3, c, 18.75 + i * 0.5, -0.075, 11.25, NC)); // painted crosswalk
  B(0.2, 0.02, 1.5, '#e8e4d8', 18.1, -0.075, 12.1, NC); B(0.2, 0.02, 1.5, '#e8e4d8', 22.2, -0.075, 10.75, NC); // stop lines
  for (let x = 1.2; x < W; x += 2.4) { if ((x > 17.6 && x < 22.6) || (x > 24.6 && x < 28)) continue; B(0.16, 0.5, 0.16, '#3a3f4d', x, 0, 9.32); B(0.18, 0.06, 0.18, '', x, 0.5, 9.32, { cast: false, mat: glow('#ffe9b8') }); } // bollards

  /* lawns, palms, benches, art */
  for (const [a, b] of [[5.2, 12.2], [15.6, 24.4], [27.8, 34.8]]) { B(b - a + 0.3, 0.1, 2.5, '#c9c4b8', (a + b) / 2, 0, 5.5, NC); B(b - a, 0.14, 2.2, '#6fae5c', (a + b) / 2, 0, 5.5, NC); B((b - a) * 0.4, 0.15, 1, '#7dbb66', a + (b - a) * 0.3, 0, 5.2, NC); for (const fx of [a + 0.7, b - 0.7, (a + b) / 2 + 1.6]) flowers(fx, 4.75, 5, 0.45, 0.18); B(b - a - 0.6, 0.3, 0.18, '#4f9a55', (a + b) / 2, 0.1, 4.52, NC); }
  [6, 11.4, 16.6, 23.4, 28.6, 34].forEach((x) => palm(x, 5.5, rand(2.6, 3.2)));
  bench(7.4, 7, 'b1'); bench(10.2, 7, 'b2'); bench(17.4, 7, 'b5'); bench(22.6, 7, 'b6');
  B(1.6, 0.3, 1.6, '#c9c4b8', 20, 0, 5.5); solid(19.2, 4.7, 20.8, 6.3);
  [['#f0975c', 0.9, 0.3, 0, 0], ['#4fb3a9', 0.7, 1.2, 0.12, 0.5], ['#f2c14e', 0.55, 1.9, -0.1, 1.1], ['#d95b6a', 0.4, 2.45, 0.08, 0.3]].forEach(([c, s, y, o, r]) => { B(s, s, s, c, 20 + o, y, 5.5 - o).rotation.y = r; });
  // fountain
  B(2.4, 0.4, 1.7, '#c9c4b8', 31.3, 0, 5.5); B(2.1, 0.08, 1.4, '', 31.3, 0.36, 5.5, { cast: false, mat: lit('#6fc3e0', { emissive: '#1f5f7a', emissiveIntensity: 0.5 }) }); B(0.3, 1, 0.3, '#b8b2a6', 31.3, 0.3, 5.5); B(0.7, 0.1, 0.7, '#c9c4b8', 31.3, 1.2, 5.5); solid(30.1, 4.65, 32.5, 6.35);
  let ft = 0; z.anim.push((dt) => { ft += dt; if (ft > 0.07) { ft = 0; puff(31.3 + rand(-0.1, 0.1), 1.35, 5.5 + rand(-0.1, 0.1), '#dff3ff', { vx: rand(-0.7, 0.7), vz: rand(-0.5, 0.5), vy: rand(1.6, 2.3), g: 6, life: 0.7, s: 0.09 }); } });
  streetLamp(13.9, 5.5, true, '#d95b6a'); streetLamp(26.1, 5.5, true, '#4fb3a9'); streetLamp(2.4, 8.6, true, '#f2c14e'); streetLamp(37.2, 8.6, true, '#5b8fd9'); streetLamp(36.6, 3.6, false, '#f0975c');
  // string lights: from the two lamps between the lawns back to the shopfronts, over the walkway. they used to run lamp to lamp, straight through the palms
  const bulb = glow('#ffe2a8'), string = (x0, z0, x1, z1, y1, n = 15) => { for (let i = 1; i < n; i++) { const t = i / n; B(0.12, 0.12, 0.12, '', x0 + (x1 - x0) * t, 3.3 + (y1 - 3.3) * t - Math.sin(t * Math.PI) * 0.5, z0 + (z1 - z0) * t, { cast: false, mat: bulb }); } };
  string(13.9, 5.5, 11.9, 0.75, 3.7); string(13.9, 5.5, 16.1, 0.2, 3.7); string(26.1, 5.5, 23.9, 0.2, 3.7); string(26.1, 5.5, 28.5, 0.2, 3.7);
  // street furniture
  B(0.1, 2.6, 0.1, '#2b2f38', 15, 0, 8.9); B(1.3, 0.3, 0.06, '#2f7d4f', 15, 2.3, 8.9, NC); B(0.9, 0.06, 0.02, '#f2ede4', 15, 2.42, 8.94, NC); B(0.06, 0.3, 1.1, '#2f7d4f', 15, 1.95, 8.9, NC); solid(14.9, 8.8, 15.1, 9);
  B(0.5, 2.3, 0.16, '#20242f', 14.3, 0, 7.5); ['#f0975c', '#4fb3a9', '#f2c14e'].forEach((c, i) => B(0.4, 0.14, 0.02, c, 14.3, 1.9 - i * 0.22, 7.59, NC)); B(0.36, 0.5, 0.02, '', 14.3, 0.8, 7.59, { cast: false, mat: glow('#bfe3ea') }); solid(14.05, 7.4, 14.55, 7.6); // wayfinding totem
  bins(13.3, 3.6); bins(25.6, 3.6); bins(38.6, 3.4);
  const CX = 37.7; B(1.3, 0.9, 0.8, '#f2ede4', CX, 0.25, 6.2); B(1.3, 0.1, 0.8, '#d95b6a', CX, 1.15, 6.2); B(0.08, 1.6, 0.08, '#2b2f38', CX, 1.2, 6.2); B(1.8, 0.1, 1.8, '#f2c14e', CX, 2.8, 6.2); B(1.2, 0.12, 1.2, '#d95b6a', CX, 2.9, 6.2, NC);
  [-0.5, 0.5].forEach((a) => B(0.12, 0.5, 0.5, '#2b2f38', CX + a, 0, 6.2)); solid(CX - 0.7, 5.75, CX + 0.7, 6.65); // ice cream cart, clear of the palm
  [[11.7, 8.9], [12.3, 8.9]].forEach(([x, zz]) => { B(0.12, 0.9, 0.12, '#2b2f38', x, 0, zz); B(0.5, 0.08, 0.14, '#7fe0c8', x, 0.1, zz + 0.2, NC); B(0.3, 0.06, 0.06, '#2b2f38', x, 0.9, zz, NC); }); solid(11.5, 8.7, 12.5, 9.2); // scooters
  [[3.2, 6.4], [9, 8.4], [23.6, 2.4], [29.4, 8.6], [34.2, 2.6]].forEach(([x, zz]) => { B(0.5, 0.02, 0.5, '#8f897d', x, 0, zz, NC); B(0.3, 0.025, 0.3, '#7d776b', x, 0, zz, NC); }); // manholes
  // bus stop: covered, so it stays dry
  B(2.4, 0.1, 1.2, '#2b2f38', 26.2, 2.3, 8.75); [25.1, 27.3].forEach((x) => B(0.1, 2.3, 0.1, '#2b2f38', x, 0, 8.25)); B(2.2, 1.5, 0.06, '', 26.2, 0.6, 8.25, { cast: false, mat: lit('#bfe3ea', { transparent: true, opacity: 0.45 }) });
  B(1.7, 0.1, 0.45, '#d9d2c5', 26.2, 0.42, 8.6); solid(25.1, 8.2, 27.3, 8.85); addSeat(25.8, 8.6, 0, 0.5, 'lounge', 0, 0, 'bus', 0).cover = true; addSeat(26.6, 8.6, 0, 0.5, 'lounge', 0, 0, 'bus', 1).cover = true;
  B(0.1, 2.6, 0.1, '#2b2f38', 27.8, 0, 9.2); B(0.5, 0.5, 0.06, '#2f8f5b', 27.8, 2.1, 9.2, NC); B(0.3, 0.16, 0.02, '#f2c14e', 27.8, 2.26, 9.24, NC); B(0.7, 1.5, 0.5, '#20242f', 24.4, 0, 8.6); B(0.56, 0.9, 0.02, '', 24.4, 0.45, 8.86, { cast: false, mat: glow('#9fe8ff') }); solid(24.05, 8.35, 24.75, 8.85); // vending machine
  // pigeons that scatter when you walk up
  const birds = [[17.6, 7.9], [18.3, 8.3], [21.6, 7.8], [22.1, 8.4], [19.2, 3.4]].map(([x, zz]) => { const g = add(new THREE.Group()); box(g, 0.2, 0.14, 0.14, '#8d93a0', 0, 0.05, 0); box(g, 0.1, 0.1, 0.1, '#6f7582', 0.1, 0.16, 0); box(g, 0.05, 0.03, 0.04, '#f0975c', 0.17, 0.18, 0, NC); g.position.set(x, 0, zz); g.rotation.y = rand(0, 6); return { g, x, z: zz, t: rand(0, 6), fly: 0, back: 0 }; });
  z.anim.push((dt) => { const me = G.me; for (const b of birds) { b.t += dt;
    if (b.fly > 0) { b.fly -= dt; b.g.position.y += dt * 3.2; b.g.position.x += Math.cos(b.g.rotation.y) * dt * 3.5; b.g.position.z -= Math.sin(b.g.rotation.y) * dt * 3.5; if (b.fly <= 0) { b.g.visible = false; b.back = rand(8, 18); } }
    else if (b.back > 0) { b.back -= dt; if (b.back <= 0) { b.g.visible = true; b.g.position.set(b.x, 0, b.z); } }
    else { b.g.position.y = Math.max(0, Math.sin(b.t * 9)) * 0.03; if (Math.sin(b.t * 0.7 + b.x) > 0.96) b.g.rotation.y += dt * 4; if (me && Math.hypot(me.x - b.g.position.x, me.z - b.g.position.z) < 1.5) b.fly = 1.3; } } });

  /* traffic: starts and ends far outside the view, stops for the crosswalk signal, bus pulls into the stop */
  const cars = [], sig = (z.sig = { t: 0, walk: false });
  const addCar = (lane, dir, x, v, len, make, bus) => { const g = add(new THREE.Group()); make(g); g.position.set(x, -0.08, lane); if (dir < 0) g.rotation.y = Math.PI; cars.push({ g, lane, dir, x, v0: v, v, len, bus, hold: 0, done: false }); };
  addCar(10.66, -1, 70, 4.4, 5.2, VEH.bus, true); addCar(10.66, -1, 100, 6.2, 2.3, VEH.sedan('#d95b6a')); addCar(10.66, -1, 135, 5.6, 2.3, VEH.taxi); addCar(10.66, -1, 52, 7, 1.2, VEH.moto);
  addCar(12.22, 1, -30, 5.8, 2.6, VEH.suv('#394150')); addCar(12.22, 1, -62, 6.4, 2.3, VEH.sedan('#5b8fd9')); addCar(12.22, 1, -95, 5.4, 2.3, VEH.taxi); addCar(12.22, 1, -120, 6, 2.6, VEH.suv('#f4f4f0'));
  const pole = (x, zz) => { B(0.12, 2.8, 0.12, '#2b2f38', x, 0, zz); B(0.3, 0.72, 0.3, '#20242f', x, 2.08, zz, NC); return [B(0.2, 0.22, 0.34, '', x, 2.5, zz, { cast: false, mat: glow('#ff5a4a') }), B(0.2, 0.22, 0.34, '', x, 2.16, zz, { cast: false, mat: glow('#4fe08a') })]; };
  const lights = [pole(18.25, 9.3), pole(22.1, 13.3)];
  z.anim.push((dt) => {
    sig.t = (sig.t + dt) % 30; sig.walk = sig.t > 19; const slow = sig.t > 17; for (const [r, gr] of lights) { r.visible = !sig.walk; gr.visible = sig.walk; }
    for (const c of cars) {
      let tv = c.v0; const stopX = c.dir > 0 ? 17.9 : 22.4, d = (stopX - c.x) * c.dir - c.len / 2;
      if (slow && d > -0.3 && d < 9) tv = d < 0.5 ? 0 : Math.min(tv, d * 1.1 + 0.3);
      for (const o of cars) { if (o === c || o.lane !== c.lane) continue; const gap = (o.x - c.x) * c.dir - (o.len + c.len) / 2; if (gap > 0 && gap < 6) tv = Math.min(tv, Math.max(0, (gap - 1.2) * 1.3)); }
      if (c.bus && !c.done) { const bd = (c.x - 26.2); if (bd > 0 && bd < 6) tv = Math.min(tv, bd * 1.1 + 0.25); if (bd <= 0.15) { c.hold += dt; tv = 0; if (c.hold > 5) c.done = true; } }
      c.v += (tv - c.v) * Math.min(1, dt * 3.5); if (tv === 0 && c.v < 0.08) c.v = 0; c.x += c.dir * c.v * dt;
      if (c.x > 150) { c.x = -110; } else if (c.x < -110) { c.x = 150; c.hold = 0; c.done = false; }
      c.g.position.x = c.x;
    }
  });
  // parked on the side streets
  [[-11.2, 2, '#4fb3a9'], [-11.2, 16.5, '#f4f4f0'], [45.7, 1.5, '#e6c64f'], [45.7, 17, '#d95b6a'], [-8.3, -6, '#394150']].forEach(([x, zz, c]) => { const g = add(still(new THREE.Group())); VEH.sedan(c)(g); g.position.set(x, -0.08, zz); g.rotation.y = Math.PI / 2; });

  /* buildings along the back: storefront at street level, tower above */
  const front = (x, w, h, base, o = {}) => B(w, h, 6, '', x + w / 2, 0, -3, { cast: false, mat: facade(z, w, h, { base, glass: o.glass || '#2c4a55', skip: o.skip ?? 24, lit: o.lit, fx: o.fx, fy: o.fy, band: o.band, ww: o.ww, wh: o.wh }) });
  const doorway = (x, c, w = 1.3) => { B(w + 0.3, 2.5, 0.12, TRIM, x, 0, 0.04, NC); B(w, 2.3, 0.1, c, x, 0, 0.09, NC); B(w - 0.3, 1, 0.04, '', x, 1.1, 0.15, { cast: false, mat: nightGlass(z) }); B(0.06, 0.3, 0.06, '#e6c64f', x + w / 2 - 0.2, 1, 0.17, NC); };
  const shopGlass = (x, w, y = 0.5, h = 1.7) => { B(w + 0.16, h + 0.16, 0.08, TRIM, x, y - 0.08, 0.03, NC); B(w, h, 0.06, '', x, y, 0.07, { cast: false, mat: nightGlass(z, '#35525c') }); B(0.06, h, 0.08, TRIM, x, y, 0.08, NC); };
  const awning = (x, w, a, b, y = 2.5) => { for (let i = 0; i < w / 0.4; i++) B(0.4, 0.1, 1.1, i % 2 ? a : b, x - w / 2 + 0.2 + i * 0.4, y, 0.55, NC); B(w, 0.3, 0.06, a, x, y - 0.26, 1.08, NC); };
  const ac = (x, y, zz) => { B(0.9, 0.5, 0.6, '#d9d2c5', x, y, zz, NC); B(0.5, 0.06, 0.5, '#8d93a0', x, y + 0.5, zz, NC); };
  const flowerBox = (x, w) => { B(w, 0.2, 0.26, '#6b4a35', x, 0.3, 0.2, NC); flowers(x, 0.2, Math.round(w * 3), w / 2 - 0.1, 0.06, 0.5); };
  // 1 café
  front(0, 8, 4.8, '#b5653f', { glass: '#e8d2a6', skip: 24, fx: 8, fy: 9, ww: 5, wh: 6 }); shopGlass(2, 2.6); shopGlass(6.8, 1.9); doorway(4.5, '#6b4a35'); awning(4.5, 7.2, '#e8935a', '#fff7f2'); addDoor(4.5, 0.8, 'cafe');
  twoTop(1.9, 2.4, 'o1', '#3f6b63'); twoTop(7.2, 2.4, 'o2', '#3f6b63'); planter(0.6, 0.5, 0.8); flowerBox(2, 2.4); flowerBox(6.8, 1.7);
  B(0.5, 0.75, 0.3, '#2a332f', 5.9, 0, 1.25); B(0.36, 0.06, 0.02, '#e8e4d8', 5.9, 0.5, 1.41, NC); B(0.26, 0.05, 0.02, '#f2c14e', 5.9, 0.36, 1.41, NC); solid(5.65, 1.1, 6.15, 1.4); // chalkboard sign
  [3.2, 5.8].forEach((x) => { B(0.16, 0.26, 0.16, '', x, 2, 0.16, { cast: false, mat: glow('#ffd9a0') }); }); lamp(4.5, 2.2, 1.2, '#ffd9a0', 6, 0, 12);
  ac(1.2, 4.8, -4.5); B(1.4, 1.5, 1.4, '#8a6a4a', 6.6, 4.8, -4.4, far); B(1.5, 0.12, 1.5, '#6b4a35', 6.6, 6.3, -4.4, far); B(3, 0.25, 1.6, '#6b4a35', 3.4, 4.8, -1.4, far); B(2.8, 0.25, 1.4, '#5f9a5a', 3.4, 4.95, -1.4, far); B(1.4, 0.08, 1.4, '#e8935a', 5.6, 6.2, -1.6, far); B(0.08, 1.4, 0.08, TRIM, 5.6, 4.8, -1.6, far); B(0.8, 0.5, 0.8, WOOD, 5.6, 4.8, -1.6, far); // roof: water tank, garden, parasol
  // 2 library
  front(8, 8, 5.6, '#e6dfcf', { glass: '#5f7a8a', skip: 26, fx: 10, fy: 12, ww: 5, wh: 9 }); B(8.4, 0.5, 0.9, '#d6cebb', 12, 5.1, 0.3, NC); B(5.6, 0.16, 1.4, '#d6cebb', 12, 0, 0.7, NC); B(6.2, 0.08, 1.9, '#cbc3b0', 12, 0, 0.95, NC);
  [9.6, 11, 13, 14.4].forEach((x) => { B(0.36, 5, 0.36, '#f2ede4', x, 0.1, 0.55); B(0.5, 0.2, 0.5, '#d6cebb', x, 0.1, 0.55, NC); solid(x - 0.18, 0.37, x + 0.18, 0.73); }); doorway(12, '#5a4632', 1.5); addDoor(12, 1.2, 'library');
  [10.3, 13.7].forEach((x) => B(0.6, 2.2, 0.05, '#9b3d33', x, 2.4, 0.42, NC)); B(3, 0.9, 0.5, '#d6cebb', 12, 5.6, 0.2, NC); B(2, 0.7, 0.5, '#e6dfcf', 12, 6.5, 0.2, NC);
  [9, 15].forEach((x) => { B(0.7, 0.6, 1, '#d6cebb', x, 0, 1.3); B(0.4, 0.4, 0.7, '#b8ad94', x, 0.6, 1.25); B(0.36, 0.36, 0.36, '#b8ad94', x, 0.9, 1.55); solid(x - 0.35, 0.8, x + 0.35, 1.8); }); // the two lions
  ac(9.5, 5.6, -4.6); B(3, 0.6, 2, '', 12.4, 5.6, -3.4, { cast: false, mat: nightGlass(z, '#6f8f9a') }); // skylight
  // 3 co-work tower, with a big LED wall
  front(16, 8, 15, '#2f6f6a', { glass: '#8fd3c8', skip: 22, fx: 5, fy: 6, ww: 4, wh: 4, lit: 0.55 }); shopGlass(17.9, 2.6, 0.2, 2.2); shopGlass(22.1, 2.6, 0.2, 2.2); doorway(20, '#bfe3ea', 1.6); B(3, 0.12, 1.4, '#20232b', 20, 2.7, 0.7, NC); addDoor(20, 0.8, 'cowork');
  planter(16.8, 0.5, 1.2); planter(23.2, 0.5, 1.2);
  const led = tex(40, 20, () => {}); B(5.2, 2.8, 0.14, '#20232b', 20, 5.2, 0.05, NC); B(5, 2.5, 0.06, '', 20, 5.35, 0.15, { cast: false, mat: glow('#ffffff', { map: led }) });
  let lt = 9, lf = 0; const LP = ['#f0975c', '#4fb3a9', '#f2c14e', '#d95b6a', '#5b8fd9'];
  z.anim.push((dt) => { lt += dt; if (lt < 0.5) return; lt = 0; lf++; const g = led.userData.g, a = LP[(lf >> 3) % 5], b = LP[((lf >> 3) + 2) % 5]; g.fillStyle = '#16181f'; g.fillRect(0, 0, 40, 20); g.fillStyle = a; for (let i = 0; i < 6; i++) g.fillRect(((lf * 2 + i * 9) % 52) - 6, 3 + (i % 3) * 5, 6, 3); g.fillStyle = b; g.fillRect(2, 16, 4 + ((lf * 3) % 34), 2); g.fillStyle = '#fff7f2'; g.fillRect(30, 4 + (lf % 4), 6, 6); led.needsUpdate = true; });
  // 4 milk tea
  front(24, 8, 4.2, '#f7c6d4', { glass: '#fff7f2', skip: 34 }); B(8, 4.6, 5, '', 28, 4.2, -3.5, { cast: false, mat: facade(z, 8, 4.6, { base: '#f1ead9', glass: '#5f7a8a', fx: 8, fy: 9, ww: 5, wh: 6 }) });
  shopGlass(26, 2.6); shopGlass(30.2, 2.2); doorway(28, '#f7a8bf'); awning(28, 7.2, '#bfe6d8', '#fff7f2'); addDoor(28, 0.8, 'tea'); flowerBox(26, 2.4);
  B(0.9, 0.9, 0.1, '', 31.2, 3, 0.1, { cast: false, mat: glow('#ff8fc0') }); B(0.5, 0.5, 0.12, '#fff7f2', 31.2, 3.2, 0.12, NC); lamp(28, 2.2, 1.2, '#ffc4dd', 6, 0, 12);
  B(0.7, 1.1, 0.7, '#fff7f2', 25, 0, 1.3); B(0.74, 0.3, 0.74, '#c8a27c', 25, 0.2, 1.3, NC); B(0.8, 0.12, 0.8, '#f7a8bf', 25, 1.1, 1.3); B(0.1, 0.9, 0.1, '#4fb3a9', 25.12, 1.1, 1.25); [[-0.15, 0.14], [0.1, 0.3], [0.2, 0.1], [-0.05, 0.42]].forEach(([a, y]) => B(0.14, 0.12, 0.02, '#3a2417', 25 + a, 0.25 + y, 1.66, NC)); solid(24.6, 0.95, 25.4, 1.65); // giant boba cup
  B(0.5, 0.9, 0.08, '#fff7f2', 30.9, 0, 1.3); B(0.4, 0.3, 0.02, '#f7a8bf', 30.9, 0.5, 1.35, NC); solid(30.65, 1.2, 31.15, 1.4); for (let i = 0; i < 9; i++) B(0.1, 0.1, 0.1, '', 24.6 + i * 0.85, 2.15 - (i % 2) * 0.08, 1.12, { cast: false, mat: bulb });
  // 5 sky lounge tower
  front(32, 8, 17, '#20242f', { glass: '#6f86a6', skip: 22, fx: 5, fy: 6, lit: 0.6, band: '#e6c64f' }); shopGlass(33.6, 1.8, 0.2, 2.2); shopGlass(37.6, 2.6, 0.2, 2.2); doorway(35.5, '#e6c64f', 1.4); B(2.6, 0.14, 1.5, '#e6c64f', 35.5, 2.7, 0.75, NC); addDoor(35.5, 0.8, 'sky');
  [34.5, 36.5].forEach((x) => { B(0.1, 0.9, 0.1, '#e6c64f', x, 0, 1.5); solid(x - 0.08, 1.42, x + 0.08, 1.58); }); B(1.5, 0.02, 2, '#9b2d33', 35.5, 0, 1.2, NC); lamp(35.5, 2.2, 1.3, '#ffe2a8', 6, 0, 12);
  [33.4, 38.9].forEach((x) => { B(0.5, 0.5, 0.5, '#20242f', x, 0, 0.55); B(0.4, 0.5, 0.4, '#4f9a55', x, 0.5, 0.55); B(0.3, 0.4, 0.3, '#5faa62', x, 1, 0.55); solid(x - 0.25, 0.3, x + 0.25, 0.8); });
  /* the rest of the city. rule: nothing tall goes anywhere it could hide the walkway */
  const tower = (x, zz, w, h, d, o) => B(w, h, d, '', x, -0.1, zz, { cast: false, mat: facade(z, w, h, o) });
  tower(5, -10, 8, 15, 6, { base: '#3a4a5a', glass: '#9fd0d8' }); tower(13, -11, 7, 22, 6, { base: '#2f3a52', glass: '#8fb6d6', band: '#f2ede4' }); tower(27, -10, 9, 19, 6, { base: '#3f4a63', glass: '#a9c4e0' }); tower(37, -10, 7, 24, 6, { base: '#2b3040', glass: '#8fa6c6' });
  tower(-2, -11, 8, 12, 8, { base: '#b5653f', glass: '#e8d2a6', fx: 8, fy: 9, ww: 5, wh: 6 }); tower(-18, -9, 10, 18, 12, { base: '#2f6f6a', glass: '#8fd3c8' }); tower(-18, 4, 10, 10, 10, { base: '#e6dfcf', glass: '#5f7a8a', skip: 22, fx: 8, fy: 9 }); tower(-30, -4, 9, 26, 16, { base: '#2f3a52', glass: '#8fb6d6' });
  tower(51, -8, 8, 20, 12, { base: '#3a4a5a', glass: '#9fd0d8' }); tower(62, -6, 9, 15, 14, { base: '#20242f', glass: '#6f86a6', band: '#e6c64f' }); tower(50.5, 5.2, 7, 4.4, 7.6, { base: '#f1ead9', glass: '#35525c', skip: 0, fx: 8, fy: 12, ww: 5, wh: 9 }); tower(60, 5, 9, 4.8, 8, { base: '#b5653f', glass: '#e8d2a6', fx: 8, fy: 10, ww: 5, wh: 7 });
  tower(4, -19, 10, 28, 8, { base: '#2b3040', glass: '#7f96b6' }); tower(22, -20, 12, 32, 8, { base: '#3f4a63', glass: '#a9c4e0' }); tower(40, -19, 9, 21, 8, { base: '#2f6f6a', glass: '#8fd3c8' }); tower(-12, -22, 12, 24, 8, { base: '#3a4a5a', glass: '#9fd0d8' });
  const mural = tex(76, 48, (g) => { const P = ['#f0975c', '#f2c14e', '#4fb3a9', '#5b8fd9', '#d95b6a', '#9b72cf', '#fff7f2']; g.fillStyle = '#20242f'; g.fillRect(0, 0, 76, 48); for (let i = 0; i < 26; i++) { g.fillStyle = pick(P); const x = rand(0, 70), y = rand(0, 42), s = rand(5, 16); if (i % 3 === 0) { g.beginPath(); g.arc(x, y, s / 2, 0, 7); g.fill(); } else if (i % 3 === 1) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x + s / 2, y - s); g.fill(); } else g.fillRect(x, y, s, s / 3); } });
  B(6, 6, 9.5, '', -3.05, 0, 4.75, { cast: false, mat: lit('#ffffff', { map: mural }) }); B(6.2, 0.2, 9.7, '#20242f', -3.05, 6, 4.75, NC); ac(-4.5, 6.2, 3); ac(-2.2, 6.2, 7);
  // park across the road
  B(74, 0.1, 26, '#6fae5c', 18, -0.12, 28.4, NC); B(74, 0.11, 1.4, '#d6d1c6', 18, -0.12, 22, NC); for (const x of [8, 20, 32]) B(1.4, 0.11, 13, '#d6d1c6', x, -0.12, 21.6, NC);
  B(9, 0.12, 5, '', 26, -0.12, 27.5, { cast: false, mat: lit('#5fb0d0', { emissive: '#1f5f7a', emissiveIntensity: 0.35 }) }); B(9.5, 0.1, 5.5, '#c9c4b8', 26, -0.13, 27.5, NC);
  [[-6, 17], [1, 18.5], [4.5, 25], [12, 17.2], [14, 26], [24, 17.6], [30, 19], [36, 25.5], [38, 17.4], [45, 20], [50, 27], [-12, 26], [17, 33], [29, 34], [43, 33]].forEach(([x, zz], i) => tree(x, zz, 0.9 + (i % 3) * 0.15));
  [14, 15.6].forEach((zz) => [[-3, 0], [10, 1], [23, 2], [35, 3]].forEach(([x]) => flowers(x + 3, zz + 2, 8, 1.4, 0.5, 0)));
  [[4, 19.6], [16, 19.6], [28, 19.6]].forEach(([x, zz]) => { B(1.7, 0.1, 0.5, WOOD, x, 0.32, zz, NC); B(1.7, 0.45, 0.08, WOOD, x, 0.42, zz + 0.22, NC); [-0.7, 0.7].forEach((a) => B(0.1, 0.44, 0.45, '#3a3f4d', x + a, -0.12, zz, NC)); });
  [[10, 14.4], [23.6, 14.4], [34, 14.4], [-4, 14.4], [46, 14.4]].forEach(([x, zz]) => { B(0.12, 3.2, 0.12, '#2b2f38', x, -0.1, zz, NC); B(0.3, 0.1, 0.3, '', x, 3.1, zz, { cast: false, mat: glow('#ffe9b8') }); });
  [0, 1, 2, 3].forEach((i) => B(0.2, 2.6, 0.2, '#f2ede4', 18.6 + (i % 2) * 2.8, -0.1, 24.6 + (i >> 1) * 2.4, NC)); B(3.8, 0.2, 3.4, '#d95b6a', 20, 2.5, 25.8, NC); B(2.4, 0.3, 2.2, '#c94f4f', 20, 2.7, 25.8, NC); // gazebo
}

export const ZONES = {
  street: { id: 'street', remap: true, fog: [96, 178], name: 'High Street', emoji: '🌴', W: 40, D: 13, H: 9, zoom: 60, pad: 40, outdoor: true, sun: [-9, 15, 11], spawn: { x: 20, z: 7.8 }, music: 'gen', bots: 7, stroll: true, step: 'stepc', build: street },
  cafe: { id: 'cafe', remap: true, name: 'Corner Café', emoji: '☕', W: 16, D: 12, H: 3.6, music: 'fluid', bots: 6, door: [4.5, 1.4], step: 'stepw', amb: ['cup', 'cup', 'plate'], build: cafe },
  library: { id: 'library', remap: true, name: 'The Library', emoji: '📚', W: 16, D: 12, H: 3.6, music: 'gen', bots: 6, quiet: true, door: [12, 1.8], step: 'steps', amb: ['book'], build: library },
  cowork: { id: 'cowork', remap: true, name: 'Fort Co-work', emoji: '💼', W: 18, D: 12, H: 3.6, music: 'fluid', bots: 7, door: [20, 1.4], step: 'steps', build: cowork },
  tea: { id: 'tea', remap: true, name: 'Milk Tea Bar', emoji: '🧋', W: 14, D: 10, H: 3.6, music: 'gen', bots: 5, door: [28, 1.4], step: 'stepc', amb: ['cup'], build: tea },
  sky: { id: 'sky', name: 'Sky Lounge', emoji: '🌃', W: 16, D: 12, H: 3.2, pad: 4.5, fog: [88, 185], outdoor: true, sun: [-9, 15, 11], music: 'fluid', bots: 5, door: [35.5, 1.4], step: 'stepw', amb: ['cup'], build: sky },
  room: { id: 'room', remap: true, name: 'Meeting Room', emoji: '🔑', W: 13, D: 9, H: 3.4, music: 'gen', bots: 0, private: true, door: [20, 1.4], step: 'steps', amb: ['cup'], build: room },
};
