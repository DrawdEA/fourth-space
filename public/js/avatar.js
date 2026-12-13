// People: character models, what they carry (laptop / tablet / phone by brand, umbrella, drink), poses, name tags.
import { THREE, box, scene, renderer, toScreen, findPath, stex, E } from './engine.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { G, rand, pick, lerpA, KINDS, brand, primaryKind, WALK } from './state.js';

// The people are the "Mini Characters" models by Kenney (kenney.nl, CC0): one file per character, all sharing one rig and one set of clips.
// c = a colour that stands for the character in lists and chips.
export const CHARS = [['female-b', '#f2b84b'], ['female-c', '#e8744f'], ['female-d', '#5a5f95'], ['female-e', '#e9ecf2'], ['female-f', '#7fb069'], ['male-a', '#e2523d'], ['male-b', '#4f6fc9'], ['male-c', '#4a4350'], ['male-d', '#f2c14e'], ['male-e', '#3fa56b'], ['male-f', '#8f86c9'], ['male-g', '#4fb3a9'], ['worker', '#f0a53c']].map(([id, c]) => ({ id, c }));
// Colours you can put on any character. Index -1 keeps what the model came with.
export const TINTS = [
  { k: 'skin', cs: ['#fde0c6', '#f4be98', '#dc9c6c', '#ac6746', '#7a4833'] },
  { k: 'hair', cs: ['#3a3a40', '#6b4a35', '#b5682f', '#e6b96e', '#ece7df', '#e58aa0', '#6f96c4', '#8a66c9'] },
  { k: 'top', cs: ['#f0975c', '#7fb069', '#6f9be0', '#ec7f7f', '#f2c94e', '#a67fe0', '#5fc4b8', '#f5f0e6', '#555a80', '#f29ac0'] },
  { k: 'bottoms', cs: ['#555a80', '#8a6a50', '#4f8f94', '#9a94a8', '#e9dfc8', '#3d3d46'] },
];
// A look is a short list of numbers that travels over the network: [skin, hair, top, bottoms, 9, character]. The 9 marks this format;
// anything older keeps the model's own colours and maps to a character by a fixed sum.
export const charOf = (l) => { const n = Number.isInteger(l[5]) ? l[5] : (l[0] | 0) * 7 + (l[1] | 0) * 13 + (l[2] | 0) * 17 + (l[3] | 0) * 5 + (l[4] | 0) * 3; return ((n % CHARS.length) + CHARS.length) % CHARS.length; };
export const tintsOf = (l) => TINTS.map((t, i) => (l[4] === 9 && Number.isInteger(l[i]) && l[i] >= 0 && l[i] < t.cs.length ? l[i] : -1));
export const lookColor = (l) => { const t = tintsOf(l)[2]; return t >= 0 ? TINTS[2].cs[t] : CHARS[charOf(l)].c; };
export const randLook = () => [...TINTS.map((t, i) => (Math.random() < [0.45, 0.5, 0.7, 0.5][i] ? (Math.random() * t.cs.length) | 0 : -1)), 9, (Math.random() * CHARS.length) | 0];
const SCREENS = ['#9fe8ff', '#b8ffd0', '#ffe9a8', '#ffc4e0', '#d6c8ff', '#ffffff'], BROLLY = ['#ec8f7e', '#8fb8e0', '#f6dc8f', '#8fd0c4', '#fbf7f0', '#cdbfe6', '#f4c7a8'];
export const DRINKS = [
  { k: 'espresso', e: '☕', c: '#3b2416', h: 0.11 }, { k: 'latte', e: '🥛', c: '#d2ab82', h: 0.15 }, { k: 'matcha', e: '🍵', c: '#8fb86a', h: 0.15 }, { k: 'cold brew', e: '🧊', c: '#3a2417', h: 0.22, cold: 1 },
  { k: 'milk tea', e: '🧋', c: '#c8a27c', h: 0.22, cold: 1 }, { k: 'taro', e: '💜', c: '#b79ad6', h: 0.22, cold: 1 }, { k: 'wintermelon', e: '🍈', c: '#c9a05a', h: 0.22, cold: 1 }, { k: 'mango shake', e: '🥭', c: '#f2c14e', h: 0.22, cold: 1 },
];
const codeTex = stex(128, 80, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 80); g.fillStyle = '#9aa1b3'; g.lineCap = 'round'; for (let y = 10; y < 76; y += 12) g.fillRect(10 + (y % 24 ? 8 : 0), y, 26 + ((y * 7) % 66), 4); });
const labels = document.getElementById('labels');

/* tiny stylised marks for the back of each device (8x8 grid, drawn smooth). hints, not real logos. */
const PIX = {
  apple: ['....#...', '...#....', '.##.##..', '#######.', '######..', '######..', '#######.', '.##.##..'],
  quad: ['........', '.###.###', '.###.###', '.###.###', '........', '.###.###', '.###.###', '.###.###'],
  ring: ['..####..', '.#....#.', '#......#', '#......#', '#......#', '#......#', '.#....#.', '..####..'],
  gear: ['...##...', '.#.##.#.', '..####..', '###..###', '###..###', '..####..', '.#.##.#.', '...##...'],
  glyph: ['.####...', '#....#..', '#....#.#', '.####..#', '.......#', '..#....#', '..#...#.', '...###..'],
  slash: ['......##', '.....##.', '...###..', '..##..##', '.##..##.', '##.###..', '..##....', '.##.....'],
  reddot: ['........', '........', '........', '........', '........', '####....', '......##', '......##'],
  bar: ['........', '........', '.######.', '########', '########', '.######.', '........', '........'],
  visor: ['########', '########', '########', '........', '........', '........', '........', '........'],
  box: ['........', '.######.', '.#....#.', '.#.##.#.', '.#.##.#.', '.#....#.', '.######.', '........'],
};
const INK = { apple: '#5a5d66', quad: '#6f737c', ring: '#5a5d66', gear: '#5a5d66', glyph: '#b8bcc4', slash: '#e0453a', reddot: '#d8dae0', bar: '#3b6fd9', visor: '#20242f', box: '#f0975c' };
const logoMats = {};
function logoMat(name) {
  return (logoMats[name] ??= new THREE.MeshBasicMaterial({ transparent: true, map: stex(64, 64, (g) => { g.clearRect(0, 0, 64, 64); PIX[name].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { g.fillStyle = name === 'reddot' && y > 5 ? '#e0453a' : INK[name]; g.fillRect(x * 8, y * 8, 8.5, 8.5); } })); }) }));
}
const logoG = new THREE.PlaneGeometry(1, 1);

/* ---------- character models ---------- */
const SC = 1.75, loader = new GLTFLoader(), models = new Map(); let clips = null, palette = null; // SC: model units → world (people stand about 1.35 tall)
// Everything that belongs to a person marks the pixels it covers (stencil = 1). The see-through silhouette (below) skips marked pixels,
// so it only ever shows through other things, never over the person's own arm or cup.
const own = (m) => Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
const skinMat = own(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
// The models are coloured from one shared palette image: strips two columns wide (flat + gradient), eight per row. A vertex's strip says what it is
// made of. From that, each mesh gets: its colours as plain numbers, and for every vertex which recolourable part it belongs to (skin / hair / top / bottoms).
const SKIN_STRIPS = [16, 17, 18, 19], paints = new WeakMap(); // paints: shape → its colour data
function analyse(scene) {
  const meshes = []; let headSkin; scene.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); }); meshes.sort((a, b) => (b.name === 'head-mesh') - (a.name === 'head-mesh')); // head first: it tells the body which strip is this person's skin
  for (const o of meshes) {
    const g = o.geometry, uv = g.attributes.uv, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = uv.count, bones = o.skeleton.bones.map((b) => b.name);
    if (!palette) { const im = o.material.map.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); palette = { w: im.width, h: im.height, d: x.getImageData(0, 0, im.width, im.height).data }; }
    const P = palette, base = new Float32Array(n * 3), shade = new Float32Array(n), strip = new Uint8Array(n), bone = [], col = new THREE.Color(), lum = (k) => 0.3 * P.d[k] + 0.59 * P.d[k + 1] + 0.11 * P.d[k + 2];
    for (let i = 0; i < n; i++) {
      const u = uv.getX(i), v = uv.getY(i), px = Math.min(P.w - 1, Math.max(0, Math.floor(u * P.w))), py = Math.min(P.h - 1, Math.max(0, Math.floor(v * P.h))), k = (py * P.w + px) * 4;
      col.setRGB(P.d[k] / 255, P.d[k + 1] / 255, P.d[k + 2] / 255, THREE.SRGBColorSpace); base[i * 3] = col.r; base[i * 3 + 1] = col.g; base[i * 3 + 2] = col.b;
      const c16 = Math.min(15, Math.floor(u * 16)), row = Math.min(3, Math.floor(v * 4)); strip[i] = row * 8 + (c16 >> 1);
      const ref = ((row * 128 + 4) * P.w + (c16 & ~1) * 32 + 8) * 4; shade[i] = Math.min(1.25, Math.max(0.55, lum(k) / Math.max(1, lum(ref)))); // how dark this vertex is compared with the strip's flat colour
      let bi = 0, bw = -1; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > bw) { bw = w; bi = si.getComponent(i, j); } } bone.push(bones[bi]);
    }
    const top = (pred) => { const cnt = {}; for (let i = 0; i < n; i++) if (pred(i)) cnt[strip[i]] = (cnt[strip[i]] || 0) + 1; let best = -1, bn = 0; for (const k in cnt) if (cnt[k] > bn) { bn = cnt[k]; best = +k; } return best; };
    const part = new Uint8Array(n); // 0 = leave alone, 1 skin, 2 hair, 3 top, 4 bottoms
    if (o.name === 'head-mesh') {
      // eyes, brows and mouths are tiny separate pieces on the front of the face. find them (pieces = vertices joined by triangles) so that changing black hair never changes the eyes
      const par = new Int32Array(n).map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, weld = new Map();
      for (let i = 0; i < n; i++) { const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`; if (weld.has(key)) par[find(i)] = find(weld.get(key)); else weld.set(key, i); }
      const ix = g.index; for (let t = 0; t < ix.count; t += 3) { const a = find(ix.getX(t)); par[find(ix.getX(t + 1))] = a; par[find(ix.getX(t + 2))] = a; }
      const bb = new Map(); for (let i = 0; i < n; i++) { const r = find(i), x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); let e = bb.get(r); if (!e) bb.set(r, (e = [x, x, y, y, z, z, 0])); e[0] = Math.min(e[0], x); e[1] = Math.max(e[1], x); e[2] = Math.min(e[2], y); e[3] = Math.max(e[3], y); e[4] = Math.min(e[4], z); e[5] = Math.max(e[5], z); e[6] += z; }
      const detail = (i) => { const e = bb.get(find(i)); return Math.max(e[1] - e[0], e[3] - e[2], e[5] - e[4]) < 0.16 && e[5] > 0.1 && e[3] < 0.66; };
      const skin = top((i) => SKIN_STRIPS.includes(strip[i]) && !detail(i)), hair = top((i) => strip[i] !== skin && !detail(i));
      for (let i = 0; i < n; i++) if (!detail(i)) part[i] = strip[i] === skin ? 1 : strip[i] === hair ? 2 : 0;
      headSkin = skin;
    } else {
      const skin = headSkin ?? top((i) => SKIN_STRIPS.includes(strip[i]) && bone[i].startsWith('arm')), arm = (i) => bone[i] === 'torso' || bone[i].startsWith('arm'), leg = (i) => bone[i].startsWith('leg');
      const tp = top((i) => arm(i) && strip[i] !== skin), bt = top((i) => leg(i) && strip[i] !== skin && pos.getY(i) > 0.09);
      for (let i = 0; i < n; i++) part[i] = strip[i] === skin ? 1 : arm(i) && strip[i] === tp ? 3 : leg(i) && strip[i] === bt ? 4 : 0;
    }
    paints.set(g, { base, shade, part });
  }
}
// a copy of a mesh's shape with this look's colours painted on
const tc = new THREE.Color();
function painted(mesh, tints) {
  const { base, shade, part } = paints.get(mesh.geometry), g = mesh.geometry.clone(), out = new Float32Array(base);
  const cols = tints.map((t, i) => (t >= 0 ? tc.set(TINTS[i].cs[t]).toArray() : null));
  for (let i = 0; i < part.length; i++) { const c = part[i] && cols[part[i] - 1]; if (c) { out[i * 3] = c[0] * shade[i]; out[i * 3 + 1] = c[1] * shade[i]; out[i * 3 + 2] = c[2] * shade[i]; } }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3)); return g;
}
function loadChar(i) { // one download per character, shared by everyone who wears it
  if (!models.has(i)) models.set(i, new Promise((res, rej) => loader.load(`models/people/${CHARS[i].id}.glb`, (g) => {
    analyse(g.scene);
    g.scene.traverse((o) => { if (o.isMesh) { o.material = skinMat; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = 2; } });
    if (!clips) { clips = {}; for (const c of g.animations) clips[c.name] = c; }
    res(g.scene);
  }, undefined, (e) => { models.delete(i); rej(e); })));
  return models.get(i);
}
const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 20);
const GEO = { pawn: lathe([[0, 0], [0.2, 0.01], [0.24, 0.1], [0.2, 0.45], [0.13, 0.7], [0, 0.74]]), ball: new THREE.SphereGeometry(1, 20, 14), dome: new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), cyl: new THREE.CylinderGeometry(0.5, 0.43, 1, 16), disc: new THREE.CylinderGeometry(0.5, 0.5, 1, 20), band: new THREE.TorusGeometry(0.31, 0.03, 6, 18, Math.PI) };
const pm = {}, PM = (c) => (pm[c] ??= own(new THREE.MeshLambertMaterial({ color: c })));
function part(p, geo, c, x, y, z, sx = 1, sy = sx, sz = sx, o = {}) { const m = new THREE.Mesh(geo, o.mat || PM(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = o.cast !== false; m.receiveShadow = o.cast !== false; m.renderOrder = 2; p.add(m); return m; }
const DARK = '#4a4350', REST_L = new THREE.Vector3(1, 0, 0), REST_R = new THREE.Vector3(-1, 0, 0), XA = new THREE.Vector3(1, 0, 0), TQ = new THREE.Quaternion();

// Poses. Legs, body bob and idle sway come from the model's own clips (idle / walk / sit). pose() runs them; aim() then points an arm
// at something when it has a job (typing, holding a cup, waving). Directions are in the person's own space: +z ahead, +x their left.
function pose(av, dt, o) {
  if (!av.mixer) return;
  const want = o.seated ? 'sit' : o.moving ? 'walk' : 'idle';
  if (want !== av.cur) { const a = av.acts[want], b = av.acts[av.cur]; a.reset().fadeIn(av.cur ? 0.16 : 0).play(); if (b) b.fadeOut(0.16); av.cur = want; }
  av.acts.walk.timeScale = 0.55 + 0.6 * Math.min(1.5, (o.speed || 0) / WALK);
  av.bones.head.quaternion.identity(); av.mixer.update(dt);
  if (o.nod) av.bones.head.quaternion.multiply(TQ.setFromAxisAngle(XA, o.nod));
}
function aim(av, side, dir, dt) { // dir = [x, y, z] or null to hand the arm back to the clip. eases in and out
  if (!av.mixer) return; const i = side === 'L' ? 0 : 1, k = Math.min(1, dt * 9); av.w[i] += ((dir ? 1 : 0) - av.w[i]) * k;
  if (dir) av.d[i].set(dir[0], dir[1], dir[2]).normalize();
  if (av.w[i] > 0.01) av.bones[i ? 'arm-right' : 'arm-left'].quaternion.slerp(TQ.setFromUnitVectors(i ? REST_R : REST_L, av.d[i]), av.w[i]);
}
const TV = new THREE.Vector3();
function at(av, bone, out) { // where a bone is, in the person's own space (world units, feet at the origin)
  if (!av.mixer) return out.set(bone === 'head' ? 0 : bone === 'arm-left' ? 0.18 : -0.18, bone === 'head' ? 0.6 : 0.5, 0).add(av.body.position);
  av.g.updateMatrixWorld(true); return av.g.worldToLocal(av.bones[bone].getWorldPosition(out));
}

export function makeAvatar(look, screen) {
  const g = new THREE.Group(), body = new THREE.Group(), ci = charOf(look); g.add(body);
  // stand-in until the model arrives (or if it can't be fetched): a plain pawn in the character's colour
  const pawn = new THREE.Group(); part(pawn, GEO.pawn, lookColor(look), 0, 0, 0); part(pawn, GEO.ball, '#f1d2b6', 0, 0.95, 0, 0.26); body.add(pawn);
  const hp = new THREE.Group(); hp.visible = false; // headphones: built in world units, hung on the head bone once there is one
  part(hp, GEO.band, DARK, 0, 0.2, 0); for (const sx of [-1, 1]) { part(hp, GEO.ball, DARK, sx * 0.3, 0.17, 0, 0.07, 0.115, 0.115); part(hp, GEO.ball, '#f0975c', sx * 0.35, 0.17, 0, 0.03, 0.08, 0.08, { cast: false }); }
  // see-through silhouette: the person's own shape, drawn faintly wherever something else is in front of them (a tree, a bus, a wall).
  // drawn once per pixel (the stencil counts), and never over anything of their own.
  const xm = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.38, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp }), xr = [];
  // devices
  const scrMat = new THREE.MeshBasicMaterial({ color: screen, map: codeTex });
  const mk = (i) => ({ g: new THREE.Group(), shell: new THREE.MeshLambertMaterial({ color: '#c9ccd4' }), logo: new THREE.Mesh(logoG, logoMat('apple')), i });
  const L = mk(0), T = mk(1), P = mk(2); for (const d of [L, T, P]) { d.g.visible = false; g.add(d.g); d.logo.visible = false; }
  box(L.g, 0.46, 0.04, 0.32, '', 0, 0, 0, { mat: L.shell }); L.lid = new THREE.Group(); L.lid.position.set(0, 0.04, 0.16); L.g.add(L.lid);
  box(L.lid, 0.46, 0.32, 0.03, '', 0, 0, 0, { mat: L.shell }); box(L.lid, 0.4, 0.25, 0.02, '', 0, 0.035, -0.02, { cast: false, mat: scrMat }); L.logo.scale.set(0.11, 0.11, 1); L.logo.position.set(0, 0.17, 0.017); L.lid.add(L.logo);
  box(T.g, 0.34, 0.02, 0.26, DARK, 0, 0, -0.02); const slab = new THREE.Group(); slab.position.set(0, 0.02, 0.1); slab.rotation.x = 0.45; T.g.add(slab);
  box(slab, 0.34, 0.25, 0.025, '', 0, 0, 0, { mat: T.shell }); box(slab, 0.3, 0.21, 0.02, '', 0, 0.02, -0.012, { cast: false, mat: scrMat }); T.logo.scale.set(0.08, 0.08, 1); T.logo.position.set(0, 0.125, 0.014); slab.add(T.logo);
  box(P.g, 0.11, 0.2, 0.025, '', 0, 0, 0, { mat: P.shell }); box(P.g, 0.09, 0.17, 0.02, '', 0, 0.015, -0.01, { cast: false, mat: scrMat }); P.logo.scale.set(0.06, 0.06, 1); P.logo.position.set(0, 0.1, 0.014); P.g.add(P.logo);
  const cup = new THREE.Group(); cup.visible = false; g.add(cup);
  const mug = part(cup, GEO.cyl, '', 0, 0.075, 0, 0.14, 0.15, 0.14, { mat: own(new THREE.MeshLambertMaterial({ color: '#f2ede4' })) }), liq = part(cup, GEO.disc, '', 0, 0.16, 0, 0.115, 0.012, 0.115, { cast: false, mat: own(new THREE.MeshLambertMaterial({ color: '#6b4a35' })) });
  const umb = new THREE.Group(); umb.visible = false; g.add(umb); const uc = pick(BROLLY); // held in the right hand
  part(umb, GEO.disc, DARK, -0.13, 1.22, 0.36, 0.045, 1.36, 0.045); part(umb, GEO.dome, uc, -0.06, 1.88, 0.16, 0.8, 0.3, 0.8); part(umb, GEO.ball, uc, -0.06, 2.18, 0.16, 0.045);
  const av = { g, body, hp, xm, xr, L, T, P, cup, mug, liq, umb, scrMat, base: new THREE.Color(screen), model: null, mixer: null, bones: null, acts: null, cur: '', w: [0, 0], d: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)], lift: 0, gone: false, geos: [] };
  av.pose = (dt, o) => pose(av, dt, o); av.aim = (side, dir, dt) => aim(av, side, dir, dt); av.at = (bone, out) => at(av, bone, out);
  av.ghost = (on) => { for (const m of xr) m.visible = on; };
  av.dispose = () => { av.gone = true; if (av.model) av.model.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); for (const q of av.geos) q.dispose(); xm.dispose(); };
  loadChar(ci).then((src) => {
    if (av.gone) return; const m = cloneRig(src); m.scale.setScalar(SC); body.remove(pawn); body.add(m); av.model = m;
    av.bones = {}; const skinned = []; m.traverse((o) => { if (o.isBone) av.bones[o.name] = o; if (o.isSkinnedMesh) skinned.push(o); });
    const tints = tintsOf(look);
    for (const o of skinned) {
      o.geometry = painted(o, tints); av.geos.push(o.geometry);
      const x = new THREE.SkinnedMesh(o.geometry, xm); x.bind(o.skeleton, o.bindMatrix); x.frustumCulled = false; x.renderOrder = 5; x.visible = false; o.parent.add(x); xr.push(x);
    }
    av.mixer = new THREE.AnimationMixer(m); av.acts = {}; for (const k of ['idle', 'walk', 'sit']) av.acts[k] = av.mixer.clipAction(clips[k]);
    const hold = new THREE.Group(); hold.scale.setScalar(1 / SC); av.bones.head.add(hold); hold.add(hp);
  }).catch((e) => console.warn('character model failed to load', e));
  return av;
}
// A small picture of a character for the profile sheet, drawn with the game's own renderer.
const pScene = new THREE.Scene(), pCam = new THREE.OrthographicCamera(-0.78, 0.78, 0.98, -0.98, 0.1, 20), PW = 288, PH = 360; let pRT = null, pTok = 0;
pScene.add(new THREE.HemisphereLight('#ffffff', '#f2d8bf', 1.9)); { const l = new THREE.DirectionalLight('#fff1d6', 1.5); l.position.set(-2, 4, 3); pScene.add(l); } pCam.position.set(1.7, 1.75, 3); pCam.lookAt(0, 0.7, 0);
export async function portrait(look, cv) {
  const tok = ++pTok; let src; try { src = await loadChar(charOf(look)); } catch { return; } if (tok !== pTok) return;
  const m = cloneRig(src), tints = tintsOf(look), gs = []; m.scale.setScalar(SC); m.traverse((o) => { if (o.isSkinnedMesh) { o.geometry = painted(o, tints); gs.push(o.geometry); } });
  const mx = new THREE.AnimationMixer(m); mx.clipAction(clips.idle).play(); mx.update(0.4); pScene.add(m);
  pRT ??= new THREE.WebGLRenderTarget(PW, PH); const prev = renderer.getRenderTarget(), buf = new Uint8Array(PW * PH * 4);
  renderer.setRenderTarget(pRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(pScene, pCam); renderer.readRenderTargetPixels(pRT, 0, 0, PW, PH, buf); renderer.setRenderTarget(prev);
  pScene.remove(m); m.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); for (const q of gs) q.dispose();
  cv.width = PW; cv.height = PH; const g2 = cv.getContext('2d'), img = g2.createImageData(PW, PH), enc = (v) => Math.pow(v / 255, 1 / 2.2) * 255; // the render is linear light and upside down
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const a = ((PH - 1 - y) * PW + x) * 4, b = (y * PW + x) * 4; img.data[b] = enc(buf[a]); img.data[b + 1] = enc(buf[a + 1]); img.data[b + 2] = enc(buf[a + 2]); img.data[b + 3] = buf[a + 3]; }
  g2.putImageData(img, 0, 0);
}
function styleDevices(a, devs) { [a.L, a.T, a.P].forEach((d, i) => { const b = brand(i, devs[i]); if (!b) return; d.shell.color.set(b.c); d.logo.visible = !!b.logo; if (b.logo) d.logo.material = logoMat(b.logo); }); }
function styleCup(a, d) { const K = DRINKS[d] || DRINKS[0]; a.mug.scale.y = K.h; a.mug.position.y = K.h / 2; a.mug.material.color.set(K.cold ? '#e9f3f5' : '#f2ede4'); a.liq.position.y = K.h + 0.01; a.liq.material.color.set(K.c); }

const V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
export class Ent {
  constructor(id, name, look, kind, prof) {
    Object.assign(this, { id, name, look, kind, x: 0, z: 0, rot: 0, tx: 0, tz: 0, trot: 0, seat: null, cup: false, drink: 0, music: '', pomo: null, umb: false, typingUntil: 0, waveUntil: 0, sipUntil: 0, nextSip: 0, path: null, onArrive: null, speed: WALK, snaps: null, off: 0, offT: null, lag: 170, lagT: 170, late: 0, lx: null, lz: 0, phase: Math.random() * 6, sx: 0, sy: 0, hid: false, lidT: 0, devKey: '', cupKey: -1 });
    this.prof = { st: 4, ins: '', doing: '', devs: ['laptop', '', ''], ...prof };
    this.screen = pick(SCREENS); this.av = makeAvatar(look, this.screen); scene.add(this.av.g); if (kind === 'me') this.av.xm.color.set('#f0975c');
    this.tag = document.createElement('div'); this.tag.className = 'tag' + (kind === 'me' ? ' me' : kind === 'bot' ? ' npc' : '');
    this.tag.innerHTML = '<div class="fx"></div><div class="nm"></div>'; this.nm = this.tag.querySelector('.nm'); this.nm.textContent = name; this.fx = this.tag.querySelector('.fx'); labels.appendChild(this.tag);
    G.ents.set(id, this);
  }
  get npc() { return this.kind === 'bot' || this.isBot; }
  get pk() { return primaryKind(this.prof.devs); }
  sit(s) { if (s.ent) return false; if (this.seat) this.seat.ent = null; s.ent = this; this.seat = s; this.path = null; this.onArrive = null; return true; }
  stand() { const s = this.seat; if (!s) return; s.ent = null; this.seat = null; this.x = s.ap.x; this.z = s.ap.z; }
  walkTo(x, z, cb) { this.path = findPath(this.x, this.z, x, z); this.onArrive = cb || null; }
  devPos() { const s = this.seat, r = s && s.type === 'focus' ? s.reach : 0.34; return [this.x + Math.sin(this.rot) * r, (s && s.type === 'focus' ? s.surf : 0.8) + 0.2, this.z + Math.cos(this.rot) * r]; }
  remove() { scene.remove(this.av.g); this.av.dispose(); this.tag.remove(); if (this.seat) this.seat.ent = null; G.ents.delete(this.id); }
  update(dt) {
    const a = this.av, now = G.now, s = this.seat, k = Math.min(1, dt * 14); let moving = false;
    if (s) { this.x += (s.x - this.x) * k; this.z += (s.z - this.z) * k; this.rot = lerpA(this.rot, s.rot, k); }
    else if (this.kind === 'remote') { // drawn a moment in the past, gliding between two of the spots they reported (netSnap in game.js keeps them), so reports that arrive late or bunched together do not show as stop-and-go
      const q = this.snaps;
      if (q) {
        this.off += ((this.offT || 0) - this.off) * Math.min(1, dt * 2); this.lag += (this.lagT - this.lag) * Math.min(1, dt * 1.5);
        const rt = performance.now() - this.off - this.lag; while (q.length > 2 && q[1].t <= rt) q.shift();
        const p = q[0], n = q[1]; let x = p.x, z = p.z, r = p.r;
        if (n && rt > p.t) { const f = Math.hypot(n.x - p.x, n.z - p.z) > 6 ? 1 : Math.min(1, (rt - p.t) / (n.t - p.t)); x += (n.x - p.x) * f; z += (n.z - p.z) * f; r = lerpA(p.r, n.r, f); }
        this.x = x; this.z = z; this.rot = lerpA(this.rot, r, k);
      }
    } else if (this.path) { // spend the whole step every frame, carrying what is left over a waypoint, so the pace never dips at corners
      let st = this.speed * dt;
      while (this.path && st > 0) {
        const p = this.path[0]; if (!p) { this.path = null; const cb = this.onArrive; this.onArrive = null; cb && cb(); break; }
        const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
        if (d <= st) { this.x = p.x; this.z = p.z; st -= d; this.path.shift(); } else { this.x += (dx / d) * st; this.z += (dz / d) * st; this.rot = lerpA(this.rot, Math.atan2(dx, dz), k); st = 0; }
      }
    }
    // legs follow the ground actually covered, so nobody skates or walks on the spot against a wall
    const mv = s || this.lx === null ? 0 : Math.hypot(this.x - this.lx, this.z - this.lz); this.lx = this.x; this.lz = this.z;
    if (mv > dt * 0.4 && mv < 1) { moving = true; this.phase += mv * 3.4; }
    const s2 = this.seat, atTable = !!s2 && s2.type === 'focus', typing = now < this.typingUntil, devs = this.prof.devs, pk = primaryKind(devs), me = this === G.me;
    const by = s2 ? s2.h - 0.03 : 0, sip = this.cup && now < this.sipUntil; // seated: the model's sit pose drops the hips, so the body origin goes at seat height
    a.g.position.set(this.x, 0, this.z); a.g.rotation.y = this.rot; a.body.position.y = by;
    // drinking: the cup itself travels (rest → lips → back) and the hand follows it, so nothing snaps
    a.lift += ((sip ? 1 : 0) - a.lift) * Math.min(1, dt * (sip ? 5.5 : 4)); const lift = a.lift, e = lift * lift * (3 - 2 * lift);
    let dL = null, dR = null, nod = 0;
    if (s2 && pk === 'phone') { dL = [-0.42, 0.1, 0.9]; dR = [0.42, 0.1, 0.9]; nod = 0.32; }
    else if (s2 && pk) { const y = atTable ? -0.3 : -0.55; dL = [-0.25, y + (typing ? Math.sin(now * 34) * 0.1 : 0), 0.9]; dR = [0.25, y + (typing ? Math.sin(now * 34 + 2) * 0.1 : 0), 0.9]; nod = 0.2 + (typing ? Math.sin(now * 5) * 0.03 : 0); }
    if (this.umb) dR = [0.15, 0.1, 0.95];
    if (now < this.waveUntil) dR = [-0.6 + Math.sin(now * 16) * 0.25, 0.8, 0.1];
    a.pose(dt, { seated: !!s2, moving, speed: dt > 0 ? mv / dt : 0, nod: nod * (1 - e) - 0.22 * e }); // head tips back a little for the sip
    a.umb.visible = this.umb; a.umb.position.y = by; a.ghost(!s2);
    // devices: one is the main thing in front of you, the others sit beside it on the table
    const dk = devs.join(); if (this.devKey !== dk) { this.devKey = dk; styleDevices(a, devs); }
    const L = a.L.g, T = a.T.g, P = a.P.g; L.visible = T.visible = P.visible = false; let side = false;
    if (s2 && pk) {
      const surf = atTable ? s2.surf : s2.h + 0.12, reach = atTable ? s2.reach : 0.36; this.lidT += (1 - this.lidT) * Math.min(1, dt * 5);
      const flat = () => { P.visible = side = true; P.position.set(0.3, surf + 0.014, reach - 0.17); P.rotation.set(Math.PI / 2, 0, -0.25); };
      if (pk === 'laptop') { L.visible = true; L.position.set(0, surf, reach); a.L.lid.rotation.x = -Math.PI / 2 + this.lidT * (Math.PI / 2 + 0.22); if (atTable) { if (devs[1]) { T.visible = true; T.position.set(-0.46, surf, reach + 0.04); T.rotation.y = -0.4; } if (devs[2]) flat(); } }
      else if (pk === 'tablet') { T.visible = true; T.position.set(0, surf, reach); T.rotation.y = 0; if (atTable && devs[2]) flat(); }
      else { P.visible = true; P.position.set(0, by + 0.6, 0.44); P.rotation.set(0.75, 0, 0); }
      a.scrMat.color.copy(a.base).multiplyScalar(typing ? 0.82 + 0.18 * Math.sin(now * 22) : 0.78);
    } else this.lidT = 0;
    // drink: lives on the table / seat beside you, or in your left hand when you are on your feet
    a.cup.visible = this.cup; a.hp.visible = !!this.music;
    if (this.cup) {
      if (this.cupKey !== this.drink) { this.cupKey = this.drink; styleCup(a, this.drink); }
      const sh = a.at('arm-left', V1), carry = !s2, c = a.cup.position;
      if (atTable) c.set(side ? 0.52 : 0.36, s2.surf, s2.reach + (side ? 0.04 : -0.06)); else if (s2) c.set(0.42, s2.h + 0.02, 0.1); else c.set(sh.x - 0.03, sh.y - 0.2, sh.z + 0.29); // resting place
      if (e > 0.001 || carry) {
        const lips = a.at('head', V2); lips.x += 0.03; lips.y += 0.06; lips.z += 0.34; // just in front of the mouth, cup base a little below it
        c.lerp(lips, e); c.y += Math.sin(e * Math.PI) * 0.05; c.z += Math.sin(e * Math.PI) * 0.05; // a small arc out and up, not straight through the chest
        dL = [c.x - sh.x, c.y + 0.05 - sh.y, c.z - sh.z]; // the hand goes wherever the cup is
      }
      a.cup.rotation.x = -0.75 * e * e; // tilt toward the mouth at the top
      if (this.kind === 'bot' && !moving && now > this.nextSip) { if (this.nextSip) this.sipUntil = now + 1.5; this.nextSip = now + rand(16, 34); }
    }
    a.aim('L', dL, dt); a.aim('R', dR, dt);
    const [sx, sy, front] = toScreen(this.x, by + (this.umb ? 2.25 : s2 ? 1.3 : 1.6), this.z); this.sx = sx; this.sy = sy + (this.umb ? 22 : 0);
    const hid = !front || sx < -80 || sy < -40 || sx > E.vw + 80 || sy > E.vh + 80;
    if (hid !== this.hid) { this.hid = hid; this.tag.style.display = hid ? 'none' : ''; }
    if (!hid) { const ix = sx | 0, iy = (sy - (s2 && s2.stag ? 12 : 0)) | 0; if (ix !== this.ix || iy !== this.iy) { this.ix = ix; this.iy = iy; this.tag.style.transform = `translate(${ix}px,${iy}px) translate(-50%,-100%)`; } } // most people sit still: no style work for them
  }
}
