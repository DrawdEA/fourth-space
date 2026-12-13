// Rendering, cameras, zone build context, pathfinding, lighting, particles.
import * as THREE from 'three';
import { G, clamp, rand, bgcHour } from './state.js';
export { THREE };

export const app = document.getElementById('app'), canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; // PCF + shadow.radius = soft edges
export const scene = new THREE.Scene();
export const iso = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
iso.position.set(40, 40, 40); iso.lookAt(0, 0, 0); iso.updateMatrixWorld();
export const E = { cam: iso, vw: 1, vh: 1, hh: 8, hh0: 8, zoom: 1, a: 1, fu: 0, fw: 0, finit: false, full: false };
const EL = Math.atan(1 / Math.SQRT2), SIN = Math.sin(EL), COS = Math.cos(EL), S2 = Math.SQRT2;

/* ---------- picture: the scene is drawn sharp and smooth at device resolution, then one pass adds what makes it read as a
   small model: soft shading where things touch (from depth), and blur toward the top and bottom of the screen (tilt-shift) ---------- */
// Quality steps. The look stays; slower devices get fewer samples and fewer pixels. ?q=0..3 pins one.
const QS = [{ dpr: 2, msaa: 4, taps: 16, ao: 6, sh: 2048 }, { dpr: 2, msaa: 2, taps: 10, ao: 4, sh: 1024 }, { dpr: 1.5, msaa: 0, taps: 8, ao: 3, sh: 1024 }, { dpr: 1, msaa: 0, taps: 6, ao: 2, sh: 1024 }];
const qPin = new URLSearchParams(location.search).get('q');
// What this device settled on last time is kept for a day, so a slower laptop or phone starts where it ended up instead of stuttering through the steps on every visit.
const qMem = (() => { try { const m = JSON.parse(localStorage.getItem('ts3-q') || 'null'); return m && Date.now() - m.at < 864e5 ? m : null; } catch { return null; } })();
const qSave = (t, cap) => { try { localStorage.setItem('ts3-q', JSON.stringify({ t, cap: cap ? 1 : 0, at: Date.now() })); } catch {} };
const qBase = matchMedia('(pointer: coarse)').matches ? 1 : 0;
export const Q = { tier: qPin !== null ? clamp(+qPin || 0, 0, 3) : qMem ? clamp(Math.max(qBase, qMem.t | 0), 0, 3) : qBase, pinned: qPin !== null || !!(qMem && qMem.cap), ms: 0, slow: 0, t0: qBase, ms0: 0 };
const halfFloat = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
let rt = null;
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), postScene = new THREE.Scene();
const postU = { tC: { value: null }, tD: { value: null }, inv: { value: new THREE.Vector2(1, 1) }, blurPx: { value: 6 }, band: { value: 0.2 }, aoPx: { value: 8 }, aoRange: { value: 0.55 }, aoK: { value: 3 }, zRange: { value: 199.9 }, aoTint: { value: new THREE.Color('#a595b5') }, vig: { value: 0.16 } };
const postMat = new THREE.ShaderMaterial({
  uniforms: postU, depthTest: false, depthWrite: false, defines: { TAPS: 16, AO: 6 },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tC; uniform sampler2D tD; uniform vec2 inv; uniform float blurPx, band, aoPx, aoRange, aoK, zRange, vig; uniform vec3 aoTint;
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main(){
      float n = ign(gl_FragCoord.xy), b = smoothstep(band, 0.5, abs(vUv.y - 0.5)) * blurPx; vec3 col;
      if (b < 0.6) col = texture2D(tC, vUv).rgb;
      else { vec3 s = vec3(0.); float a0 = n * 6.2831853; for (int i = 0; i < TAPS; i++) { float fi = float(i) + 0.5, r = sqrt(fi / float(TAPS)), a = a0 + fi * 2.3999632; s += texture2D(tC, vUv + vec2(cos(a), sin(a)) * r * b * inv).rgb; } col = s / float(TAPS); }
      #if AO > 0
      float dc = texture2D(tD, vUv).x;
      if (dc < 0.9999) { // each pair of opposite neighbours: on a flat surface they cancel out; in a crease or where something meets the floor they don't
        float occ = 0.;
        for (int i = 0; i < AO; i++) { float a = (float(i) + 0.5) * 3.14159265 / float(AO); vec2 dir = vec2(cos(a), sin(a)) * aoPx * inv; // fixed directions, two distances each: smooth, no grain
          for (int k = 0; k < 2; k++) { vec2 o = dir * (k == 0 ? 0.45 : 1.0);
            float ea = (dc - texture2D(tD, vUv + o).x) * zRange, eb = (dc - texture2D(tD, vUv - o).x) * zRange;
            float w = (1. - smoothstep(aoRange * 0.6, aoRange, abs(ea))) * (1. - smoothstep(aoRange * 0.6, aoRange, abs(eb)));
            occ += max(0., ea + eb) * w; } }
        col *= mix(vec3(1.), aoTint, clamp(occ / float(AO * 2) * aoK, 0., 1.) * (1. - b / (blurPx + 0.001) * 0.6));
      }
      #endif
      vec2 q = vUv - 0.5; col *= 1. - vig * dot(q, q) * 2.;
      gl_FragColor = vec4(col, 1.);
      #include <colorspace_fragment>
    }`,
});
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat); m.frustumCulled = false; postScene.add(m); }
function buildRT() {
  const q = QS[Q.tier], sz = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (rt) { rt.depthTexture.dispose(); rt.dispose(); }
  // depth is kept as a texture (the contact shading reads it); the stencil is what lets a hidden person's silhouette draw once per pixel
  const dense = renderer.getPixelRatio() >= 2; // on a dense screen two samples a pixel already beat four on a plain one, at half the memory
  rt = new THREE.WebGLRenderTarget(sz.x, sz.y, { samples: dense ? Math.min(q.msaa, 2) : q.msaa, type: halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType, stencilBuffer: true, depthTexture: new THREE.DepthTexture(sz.x, sz.y, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) });
  postU.tC.value = rt.texture; postU.tD.value = rt.depthTexture; postU.inv.value.set(1 / sz.x, 1 / sz.y); postU.blurPx.value = Math.min(sz.x, sz.y) * 0.0085; postU.band.value = sz.y > sz.x ? 0.3 : 0.2; // tall screens keep a taller sharp band
  if (postMat.defines.TAPS !== q.taps || postMat.defines.AO !== q.ao) { postMat.defines.TAPS = q.taps; postMat.defines.AO = q.ao; postMat.needsUpdate = true; }
  if (sun.shadow.mapSize.x !== q.sh) { sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } shOdd = true; }
}
let lastDraw = 0, warm = 0, shOdd = true;
// rest: the caller is deliberately drawing at half rate (window in the background, nobody touching it)
export function draw(rest) {
  // shadows are a second pass over the whole scene. at full rate they are redrawn every other frame: nothing here moves far in 1/60 s
  shOdd = !shOdd; sun.shadow.needsUpdate = rest || shOdd || !sun.shadow.map;
  renderer.setRenderTarget(rt); renderer.render(scene, iso); renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  // if the device can't keep up, step the quality down (fewer samples, then fewer pixels) instead of dropping the look
  const t = performance.now(), ms = t - lastDraw; lastDraw = t; if (ms > 250 || Q.pinned || rest) return; // tab was away, or we chose to go slow
  // "Can't keep up" is under about 48 frames a second for a second or two. A device that is far off skips a step.
  if (++warm < 60) return; Q.ms = Q.ms ? Q.ms + (ms - Q.ms) * 0.05 : ms; Q.slow = Q.ms > 21 ? Q.slow + 1 : Math.max(0, Q.slow - 2);
  if (Q.slow <= 90) return; if (!Q.ms0) Q.ms0 = Q.ms;
  if (Q.tier < QS.length - 1) { Q.tier = Math.min(QS.length - 1, Q.tier + (Q.ms > 40 ? 2 : 1)); qSave(Q.tier); Q.slow = 0; Q.ms = 0; warm = 0; resize(); return; }
  // At the plainest step and still slow. If none of it made a difference, the picture was never the problem (a phone or laptop in
  // low power mode draws 30 frames a second whatever is on screen): give the full look back and stop measuring.
  Q.pinned = true; if (Q.tier !== Q.t0 && Q.ms > Q.ms0 * 0.85) { Q.tier = Q.t0; qSave(Q.t0, true); resize(); }
}

export function resize() {
  E.full = document.documentElement.hasAttribute('data-full') || location.protocol === 'file:';
  if (E.full) app.style.height = (window.visualViewport ? window.visualViewport.height : innerHeight) + 'px';
  const r = app.getBoundingClientRect(); E.vw = Math.max(280, r.width); E.vh = Math.max(240, r.height); E.a = E.vw / E.vh;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QS[Q.tier].dpr)); renderer.setSize(E.vw, E.vh, false); buildRT();
  fitZoom();
}
function frustum() {
  const hh = (E.hh = E.hh0 * E.zoom); iso.top = hh; iso.bottom = -hh; iso.right = hh * E.a; iso.left = -iso.right; iso.updateProjectionMatrix();
  postU.aoPx.value = 0.3 / ((2 * hh) / (rt ? rt.height : E.vh)); // contact shading reaches 0.3 world units, whatever the zoom
}
export function fitZoom() {
  const z = G.zone, a = E.a; let hh = 8;
  if (z) { const span = (z.W + z.D) / S2; hh = Math.max((span * SIN + z.def.H * COS) / 2 + 0.5, (span / 2 + 0.5) / a); }
  E.hh0 = clamp(Math.min(hh, E.vh / (2 * ((z && z.def.zoom) || 46))), 4.2, 13); // stay close: the camera follows you instead of zooming out
  E.zoom = 1; E.finit = false; frustum();
}
// The one camera: an overview that stays on a point and clamps to the zone. zoomTo < 1 eases in for a close-up (used when you sit down).
export function isoFollow(x, z, dt, zoomTo = 1) {
  if (Math.abs(zoomTo - E.zoom) > 1e-4) { const nz = E.zoom + (zoomTo - E.zoom) * (1 - Math.exp(-dt * 2.6)); E.zoom = Math.abs(zoomTo - nz) < 0.002 ? zoomTo : nz; frustum(); }
  const zn = G.zone, hh = E.hh, hw = hh * E.a, m = zn.def.pad ?? 0.8;
  let u = (x - z) / S2, w = (x + z) / S2;
  let lo = -zn.D / S2 + hw - m, hi = zn.W / S2 - hw + m; u = lo > hi ? (zn.W - zn.D) / S2 / 2 : clamp(u, lo, hi);
  lo = (hh - zn.def.H * COS - m) / SIN; hi = (zn.W + zn.D) / S2 - (hh - m) / SIN; w = lo > hi ? (lo + hi) / 2 : clamp(w, lo, hi);
  if (!E.finit) { E.fu = u; E.fw = w; E.finit = true; } else { const k = 1 - Math.exp(-dt * (zoomTo === 1 && E.zoom === 1 ? 12 : 4)); E.fu += (u - E.fu) * k; E.fw += (w - E.fw) * k; }
  iso.position.set((E.fw + E.fu) / S2 + 40, 40, (E.fw - E.fu) / S2 + 40); iso.updateMatrixWorld();
}
const V = new THREE.Vector3();
export function toScreen(x, y, z) {
  V.set(x, y, z).applyMatrix4(iso.matrixWorldInverse); const front = V.z < 0; V.applyMatrix4(iso.projectionMatrix);
  return [(V.x * 0.5 + 0.5) * E.vw, (-V.y * 0.5 + 0.5) * E.vh, front];
}

/* ---------- build helpers (write into the zone currently being built) ---------- */
const UB = new THREE.BoxGeometry(1, 1, 1), mats = {};
// One palette for every place. Zones written before the new look still name their old colours (dark woods, navy glass, near-black trim);
// while such a zone is being built (def.remap) every colour passes through here: darks are lifted into mid tones and calmed a little,
// light colours are left as they are. Glows are never touched.
const hsl = { h: 0, s: 0, l: 0 }, pc = new THREE.Color(), pcache = new Map();
export function pastel(c) {
  if (!Z || !Z.def.remap || typeof c !== 'string' || c[0] !== '#') return c; let o = pcache.get(c); if (o) return o;
  pc.set(c).getHSL(hsl, THREE.SRGBColorSpace); const d = Math.max(0, 0.62 - hsl.l);
  pc.setHSL(hsl.h, hsl.s * (1 - d * 0.75), hsl.l + d * 0.66, THREE.SRGBColorSpace); o = '#' + pc.getHexString(THREE.SRGBColorSpace); pcache.set(c, o); return o;
}
export const mat = (c) => { c = pastel(c); let m = mats[c]; if (!m) { m = mats[c] = new THREE.MeshLambertMaterial({ color: c }); plainMats.add(m); } return m; };
let Z = null;
export const trash = (o) => { if (Z) Z.trash.push(o); return o; };
export const lit = (c, o = {}) => trash(new THREE.MeshLambertMaterial({ color: pastel(c), ...o }));
export const glow = (c, o = {}) => trash(new THREE.MeshBasicMaterial({ color: c, ...o }));
// A box with its edges cut at 45° (radius r, the same on every edge whatever the box size): catches the light like a wooden toy block.
const geos = new Map();
function chamfer(w, h, d, r) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${r.toFixed(3)}`; let g = geos.get(key); if (g) return g;
  const hx = w / 2, hy = h / 2, hz = d / 2, pos = [], nor = [], uv = [];
  const P = (sx, sy, sz, f) => (f === 0 ? [sx * hx, sy * (hy - r), sz * (hz - r)] : f === 1 ? [sx * (hx - r), sy * hy, sz * (hz - r)] : [sx * (hx - r), sy * (hy - r), sz * hz]); // corner (sx,sy,sz) as seen from the x, y or z face
  const tri = (a, b, c, m) => { // m: which flat projection gives the uv (0 side seen along x, 1 top, 2 side seen along z)
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (nx * (a[0] + b[0] + c[0]) + ny * (a[1] + b[1] + c[1]) + nz * (a[2] + b[2] + c[2]) < 0) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const v of [a, b, c]) { pos.push(v[0], v[1], v[2]); nor.push(nx / l, ny / l, nz / l); if (m === 0) uv.push(v[2] / d + 0.5, v[1] / h + 0.5); else if (m === 1) uv.push(v[0] / w + 0.5, 0.5 - v[2] / d); else uv.push(v[0] / w + 0.5, v[1] / h + 0.5); }
  };
  const quad = (a, b, c, e, m) => { tri(a, b, c, m); tri(a, c, e, m); }, S = [-1, 1];
  for (const s of S) { quad(P(s, -1, -1, 0), P(s, 1, -1, 0), P(s, 1, 1, 0), P(s, -1, 1, 0), 0); quad(P(-1, s, -1, 1), P(1, s, -1, 1), P(1, s, 1, 1), P(-1, s, 1, 1), 1); quad(P(-1, -1, s, 2), P(1, -1, s, 2), P(1, 1, s, 2), P(-1, 1, s, 2), 2); }
  for (const a of S) for (const b of S) {
    quad(P(a, b, -1, 0), P(a, b, 1, 0), P(a, b, 1, 1), P(a, b, -1, 1), 0); quad(P(a, -1, b, 0), P(a, 1, b, 0), P(a, 1, b, 2), P(a, -1, b, 2), 0); quad(P(-1, a, b, 1), P(1, a, b, 1), P(1, a, b, 2), P(-1, a, b, 2), 2);
    for (const c of S) tri(P(a, b, c, 0), P(a, b, c, 1), P(a, b, c, 2), 0);
  }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geos.set(key, g); return g;
}
export const BEVEL = 0.05;
export function box(p, w, h, d, c, x, y, z, o = {}) { // x,z = center, y = bottom. o.r = edge bevel (zones in the new look bevel everything by default)
  const r = Math.min(o.r ?? (Z ? BEVEL : 0), Math.min(w, h, d) * 0.3); let m;
  if (r >= 0.012) m = new THREE.Mesh(chamfer(w, h, d, r), o.mat || mat(c)); else { m = new THREE.Mesh(UB, o.mat || mat(c)); m.scale.set(w, h, d); }
  m.position.set(x, y + h / 2, z); m.castShadow = o.cast !== false; m.receiveShadow = true; if (o.live) m.userData.live = true; p.add(m); return m;
}
export const B = (w, h, d, c, x, y, z, o = {}) => box(Z.root, w, h, d, c, x, y, z, o);
export const add = (obj) => { Z.root.add(obj); return obj; };
export const still = (g) => { g.userData.still = true; return g; }; // a group that never moves after it is built: its boxes can be batched
// smooth texture: drawn big, filtered and mip-mapped, so patterns stay soft at any zoom
export function stex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.repeat.set(repeat[0], repeat[1]); return trash(t);
}
// soft glow around a light source. fades in as it gets dark
const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
export function halo(x, y, z, c = '#ffd9a0', s = 1.6) {
  const m = (Z.halos[c] ??= trash(new THREE.SpriteMaterial({ map: haloTex, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 }))); // no depth test: a glow is round. tested, the wall behind a lamp cuts it off along a slant
  const sp = new THREE.Sprite(m); sp.scale.set(s, s, 1); sp.position.set(x, y, z); Z.root.add(sp); return sp;
}
// Pattern texture. The drawing code works in small units (a 16 x 16 tile, say); it is drawn 8x larger and filtered, so lines and
// blocks come out crisp and smooth instead of as visible pixels. raw: keep the colours exactly (light-emitting maps).
const fillDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'fillStyle');
export function tex(w, h, draw, repeat, raw) {
  const K = Math.max(1, Math.min(8, Math.floor(1024 / Math.max(w, h)))), c = document.createElement('canvas'); c.width = w * K; c.height = h * K; const g = c.getContext('2d'); g.scale(K, K);
  if (!raw && Z && Z.def.remap) Object.defineProperty(g, 'fillStyle', { set(v) { fillDesc.set.call(g, pastel(v)); }, get() { return fillDesc.get.call(g); } });
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData = { c, g };
  if (repeat) t.repeat.set(repeat[0], repeat[1]); return trash(t);
}
export function floor(w, d, x, z, map, y = 0) {
  const m = new THREE.Mesh(trash(new THREE.PlaneGeometry(w, d)), trash(new THREE.MeshLambertMaterial({ map })));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; Z.root.add(m); if (Z.def.outdoor) Z.wet.push(m.material); return m;
}
export const solid = (x0, z0, x1, z1) => Z.obs.push({ x0, z0, x1, z1 });
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
export function hitbox(w, h, d, x, y, z, data) { const m = new THREE.Mesh(UB, hitMat); m.scale.set(w, h, d); m.position.set(x, y, z); Object.assign(m.userData, data); m.layers.set(1); Z.root.add(m); Z.hits.push(m); } // layer 1: clickable, never drawn
export function addSeat(x, z, rot, h, type, surf, reach, group, stag) {
  const s = { id: Z.seats.length, x, z, rot, h, type, surf, reach, group, stag, ent: null, res: null, ap: null }; Z.seats.push(s);
  hitbox(0.7, 1.3, 0.7, x, 0.65, z, { seat: s }); return s;
}
export function lamp(x, y, z, c = '#ffc98a', dist = 7.5, base = 3, night = 15) { const l = new THREE.PointLight(c, 4, dist, 2); l.position.set(x, y, z); l.userData = { base, night }; Z.root.add(l); Z.lamps.push(l); return l; }
export function addDoor(x, z, to, w = 1.6) { const d = { x, z, to }; Z.doors.push(d); hitbox(w, 2.6, 1.2, x, 1.3, z, { door: d }); return d; }
export function addCounter(x, z, menu, w, d, cx, cz) { const c = { x, z, menu }; Z.counters.push(c); hitbox(w, 1.7, d, cx, 0.85, cz, { counter: c }); return c; }

/* ---------- zones ---------- */
const CELL = 0.4, R = 0.26;
export function buildZone(def) {
  const z = { id: def.id, def, W: def.W, D: def.D, root: new THREE.Group(), obs: [], seats: [], hits: [], lamps: [], doors: [], counters: [], anim: [], night: [], wet: [], halos: {}, trash: [], shaft: null, barista: null };
  Z = z; def.build(z); Z = null; scene.add(z.root);
  z.age = 0; z.snap = new Map(); for (const m of z.root.children) if (m.isMesh && plainMats.has(m.material)) { m.updateMatrix(); z.snap.set(m, m.matrix.clone()); } // remembered so batching can tell what stays put
  scene.fog = def.fog ? new THREE.Fog('#ffffff', def.fog[0], def.fog[1]) : null; // distance haze: far things fade into the sky colour
  z.GW = Math.ceil(z.W / CELL); z.GD = Math.ceil(z.D / CELL); z.blocked = new Uint8Array(z.GW * z.GD);
  for (let j = 0; j < z.GD; j++) for (let i = 0; i < z.GW; i++) z.blocked[j * z.GW + i] = collide(cc(i), cc(j), z) ? 1 : 0;
  for (const s of z.seats) { const n = nearestFree(z, s.x, s.z); s.ap = { x: cc(n % z.GW), z: cc((n / z.GW) | 0) }; }
  const half = Math.max(z.W, z.D) / 2 + 4, o = def.sun || [-4.5, 10.5, -13];
  sun.position.set(z.W / 2 + o[0], o[1], z.D / 2 + o[2]); sun.target.position.set(z.W / 2, 0, z.D / 2);
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 70 }); sun.shadow.camera.updateProjectionMatrix();
  return z;
}
// Batching. A zone is made of hundreds of small boxes; drawn one by one that is hundreds of draw calls (twice, with shadows), which
// phones feel. So a few frames after a zone is built, every plain box that has not moved is fused with the others of its colour into
// one mesh. Anything that moved in those frames (traffic, far-off cars), anything with its own material (glows, glass, signs, screens),
// anything inside a group (furniture that turns, vehicles, pigeons) and anything marked { live: true } is left alone.
const plainMats = new Set();
function batchZone(z) {
  const groups = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  const take = (m, mx) => { const key = m.material.uuid + (m.castShadow ? 'c' : 'n'); let g = groups.get(key); if (!g) groups.set(key, (g = { mat: m.material, cast: m.castShadow, list: [], n: 0 })); g.list.push([m, mx]); g.n += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; };
  for (const m of z.root.children) {
    if (m.isGroup && m.userData.still) { m.updateMatrixWorld(true); m.traverse((c) => { if (c.isMesh && c.visible && plainMats.has(c.material)) take(c, c.matrixWorld); }); continue; } // furniture and other groups that never move
    if (!m.isMesh || m.userData.live || !plainMats.has(m.material) || !m.visible) continue; m.updateMatrix();
    const snap = z.snap.get(m); if (snap && snap.equals(m.matrix)) take(m, m.matrix); // skipped if it moved since it was built
  }
  for (const g of groups.values()) {
    if (g.list.length < 2) continue; const pos = new Float32Array(g.n * 3), nor = new Float32Array(g.n * 3), uv = new Float32Array(g.n * 2); let o = 0;
    for (const [m, mx] of g.list) {
      const geo = m.geometry.index ? (UBflat ??= UB.toNonIndexed()) : m.geometry, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv; nm.getNormalMatrix(mx);
      for (let i = 0; i < P.count; i++, o++) { v.fromBufferAttribute(P, i).applyMatrix4(mx); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z; v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[o * 3] = v.x; nor[o * 3 + 1] = v.y; nor[o * 3 + 2] = v.z; uv[o * 2] = U.getX(i); uv[o * 2 + 1] = U.getY(i); }
      m.parent.remove(m);
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); z.trash.push(bg);
    const mesh = new THREE.Mesh(bg, g.mat); mesh.castShadow = g.cast; mesh.receiveShadow = true; z.root.add(mesh);
  }
  z.snap = null;
}
let UBflat = null;
export function tickZone(z) { if (z.snap && ++z.age === 4) batchZone(z); } // called once a frame
export function disposeZone(z) {
  scene.remove(z.root);
  for (const t of z.trash) t.dispose && t.dispose();
  for (const g of geos.values()) g.dispose(); geos.clear(); // anything still on screen (avatars) simply uploads again
}
const cc = (i) => (i + 0.5) * CELL;
export function collide(x, z, zn = G.zone) {
  if (x < R || z < R || x > zn.W - R || z > zn.D - R) return true;
  for (const o of zn.obs) if (x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R) return true;
  return false;
}
function nearestFree(zn, x, z) { let b = 0, bd = 1e9; for (let n = 0; n < zn.GW * zn.GD; n++) { if (zn.blocked[n]) continue; const d = (cc(n % zn.GW) - x) ** 2 + (cc((n / zn.GW) | 0) - z) ** 2; if (d < bd) { bd = d; b = n; } } return b; }
function los(a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.12); for (let i = 1; i <= n; i++) { const t = i / n; if (collide(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false; } return true; }
export function findPath(ax, az, bx, bz) {
  const zn = G.zone, GW = zn.GW, GD = zn.GD, blocked = zn.blocked;
  const s = nearestFree(zn, ax, az), t = nearestFree(zn, bx, bz), N = GW * GD, ti = t % GW, tj = (t / GW) | 0;
  const g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), open = [s]; g[s] = 0;
  while (open.length) {
    let bi = 0, bf = 1e9; for (let k = 0; k < open.length; k++) { const n = open[k], f = g[n] + Math.hypot((n % GW) - ti, ((n / GW) | 0) - tj); if (f < bf) { bf = f; bi = k; } }
    const n = open.splice(bi, 1)[0]; if (closed[n]) continue; closed[n] = 1; if (n === t) break;
    const i = n % GW, j = (n / GW) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GD) continue;
      const m = nj * GW + ni; if (blocked[m] || closed[m]) continue;
      if (di && dj && (blocked[j * GW + ni] || blocked[nj * GW + i])) continue;
      const ng = g[n] + (di && dj ? 1.414 : 1); if (ng < g[m]) { g[m] = ng; from[m] = n; open.push(m); }
    }
  }
  const cells = []; if (from[t] >= 0 || t === s) { let n = t; while (n >= 0) { cells.push({ x: cc(n % GW), z: cc((n / GW) | 0) }); n = from[n]; } cells.reverse(); } else cells.push({ x: cc(ti), z: cc(tj) });
  const pts = [{ x: ax, z: az }, ...cells]; if (!collide(bx, bz)) pts.push({ x: bx, z: bz });
  const out = []; let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !los(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  return out;
}

/* ---------- light, time of day, weather. all three are the same for everyone (BGC time, BGC sky) ---------- */
export const hemi = new THREE.HemisphereLight('#eef6ff', '#f2d8bf', 1.5); scene.add(hemi);
export const sun = new THREE.DirectionalLight('#fff1d6', 1.9); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.autoUpdate = false; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.045; sun.shadow.radius = 3.5;
// one shared sky texture: window panes indoors
const skyC = document.createElement('canvas'); skyC.width = 48 * 6; skyC.height = 32 * 6; const skyG = skyC.getContext('2d'); skyG.scale(6, 6); // drawn in 48 x 32 units, six times the detail
export const skyTex = new THREE.CanvasTexture(skyC); skyTex.colorSpace = THREE.SRGBColorSpace;
export const skyMat = new THREE.MeshBasicMaterial({ map: skyTex });
const Cc = (h) => new THREE.Color(h), mixc = (a, b, t) => Cc(a).lerp(Cc(b), t);
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const W = { k: 'clear', rain: 0, cloud: 0, flash: 0, night: 0, lampNight: 0, nextFlash: 8, onThunder: null, baseHemi: 1 };
// One palette and one lighting setup for every place. Day is bright and pastel with warm sun; night is dusk blue, never black, and the lamps and windows carry it.
const SKY = { day: '#cfe8ee', gold: '#f8d6b8', night: '#4a5590', grey: '#d6dcdf', greyNight: '#434a78' };
export function applyLight() {
  const h = bgcHour(), night = h >= 12 ? sm(17.3, 19, h) : 1 - sm(5, 6.6, h), cl = W.cloud;
  const gold = Math.max(0, 1 - Math.abs(h - 17.6) / 1.5, 1 - Math.abs(h - 6) / 1.2) * (1 - cl * 0.7), zn = G.zone, out = zn && zn.def.outdoor;
  W.night = night; W.lampNight = Math.max(night, cl * 0.6);
  sun.color.copy(mixc(mixc('#fff1d6', '#ffc08a', gold), '#b4c0ff', night)); sun.intensity = (1.7 - night * 1.1) * (1 - cl * 0.5); // at night it is the moon: weak, cool, still casting soft shadows
  hemi.color.copy(mixc(mixc('#eef6ff', '#e2e7ea', cl), '#8f9ce6', night)); hemi.groundColor.copy(mixc(mixc('#f2d8bf', '#ffc9a3', gold), '#6d6aa3', night)); W.baseHemi = (1.5 - night * 0.3) * (1 - cl * 0.08); hemi.intensity = W.baseHemi + W.flash * 2.4;
  const top = mixc(mixc('#9fd0ee', '#b6a5d6', gold), '#2e376e', night).lerp(mixc('#aeb9c2', '#2c3257', night), cl * 0.85), bot = mixc(mixc('#e2f2f6', '#ffc79c', gold), '#55609c', night).lerp(mixc('#d5dbdf', '#444b78', night), cl * 0.85);
  const haze = mixc(mixc(SKY.day, SKY.gold, gold), SKY.night, night).lerp(mixc(SKY.grey, SKY.greyNight, night), cl * 0.8);
  scene.background = out ? haze : mixc(mixc('#efe2d2', '#f3d2bd', gold), '#3d446f', night).lerp(mixc('#dcd9d6', '#3a3f63', night), cl * 0.5); if (scene.fog) scene.fog.color.copy(scene.background); // indoors the room sits on a plain backdrop, like a model on paper
  if (zn) {
    for (const l of zn.lamps) l.intensity = l.userData.base + W.lampNight * l.userData.night;
    for (const m of zn.night) m.emissiveIntensity = 0.05 + W.lampNight * 0.95;
    for (const k in zn.halos) zn.halos[k].opacity = 0.08 + W.lampNight * 0.62;
    for (const m of zn.wet) m.color.setScalar(1 - W.rain * 0.22);
    if (zn.shaft) { zn.shaft.opacity = (1 - night) * (1 - cl) * (0.11 + gold * 0.14); zn.shaft.color.copy(mixc('#fff1c9', '#ffb673', gold)); }
  }
  const gr = skyG.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, top.getStyle()); gr.addColorStop(1, bot.getStyle());
  skyG.fillStyle = gr; skyG.fillRect(0, 0, 48, 32);
  [13, 9, 17, 11, 20, 8, 15, 12].forEach((bh, i) => {
    skyG.fillStyle = mixc(mixc(i % 2 ? '#e9c9b4' : '#cfe0d6', '#c3c8cc', cl), i % 2 ? '#3a4478' : '#465190', night).getStyle(); skyG.fillRect(i * 6, 32 - bh, 6, bh);
    if (W.lampNight > 0.3) { skyG.fillStyle = '#ffd98a'; for (let y = 32 - bh + 2; y < 31; y += 3) for (let x = 1; x < 5; x += 2) if ((i * 7 + y * 3 + x) % 5 < 2) skyG.fillRect(i * 6 + x, y, 1, 1); }
  });
  if (W.rain > 0.05) { skyG.fillStyle = 'rgba(225,238,255,.6)'; for (let i = 0; i < W.rain * 30; i++) skyG.fillRect((Math.random() * 48) | 0, (Math.random() * 29) | 0, 1, 3); } // rain on the glass
  skyTex.needsUpdate = true;
}

/* ---------- particles + floor rings ---------- */
const partG = new THREE.SphereGeometry(0.5, 8, 6), parts = []; for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(partG, new THREE.MeshBasicMaterial()); m.visible = false; scene.add(m); parts.push({ m, life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0, s: 0.09 }); }
let pI = 0;
export function puff(x, y, z, color, o = {}) { const p = parts[(pI = (pI + 1) % parts.length)]; p.m.material.color.set(color); p.m.position.set(x, y, z); p.vx = o.vx ?? rand(-0.25, 0.25); p.vy = o.vy ?? rand(0.5, 0.9); p.vz = o.vz ?? rand(-0.25, 0.25); p.g = o.g ?? 0; p.s = o.s ?? 0.09; p.life = p.max = o.life ?? 0.7; p.m.visible = true; }
export function tickParts(dt) { for (const p of parts) { if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { p.m.visible = false; continue; } p.vy -= p.g * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.m.scale.setScalar(p.s * (0.4 + (0.6 * p.life) / p.max)); } }
const ringG = new THREE.RingGeometry(0.3, 0.38, 40); ringG.rotateX(-Math.PI / 2);
const ring = (c) => { const r = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false })); r.position.y = 0.05; r.visible = false; scene.add(r); return r; };
export const meRing = ring('#f0975c'), selRing = ring('#ffffff'), goRing = ring('#ffe2a8');

/* ---------- weather: rain, splashes, drifting cloud shadows, lightning ---------- */
const RN = 900, rainPos = new Float32Array(RN * 6), rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMesh = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#d4e6ff', transparent: true, opacity: 0.55, depthWrite: false })); rainMesh.frustumCulled = false; rainMesh.visible = false; scene.add(rainMesh);
const drops = Array.from({ length: RN }, () => ({ x: rand(-1, 1), y: Math.random(), z: rand(-1, 1), v: rand(0.85, 1.25) }));
const shadows = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(13 + i * 4, 8 + i * 2), new THREE.MeshBasicMaterial({ color: '#0b1020', transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(i * 19 - 20, 0.07, 2 + i * 4); m.visible = false; scene.add(m); return m; });
let lightT = 0;
export function setWeather(k) { W.k = k; }
export function tickWeather(dt, fx, fz) { // fx,fz = what the camera is looking at
  const out = !!(G.zone && G.zone.def.outdoor), rT = W.k === 'rain' ? 0.6 : W.k === 'storm' ? 1 : 0, cT = W.k === 'clear' ? 0 : W.k === 'cloudy' ? 0.6 : W.k === 'rain' ? 0.85 : 1, kk = Math.min(1, dt * 0.6);
  W.rain += (rT - W.rain) * kk; W.cloud += (cT - W.cloud) * kk;
  lightT -= dt; if (lightT <= 0) { lightT = Math.abs(rT - W.rain) > 0.01 || Math.abs(cT - W.cloud) > 0.01 || W.rain > 0.05 ? 0.4 : 2; applyLight(); } // the sky moves slowly: often only while the weather is turning, or rain is running down the glass
  if (W.k === 'storm') { W.nextFlash -= dt; if (W.nextFlash <= 0) { W.nextFlash = rand(7, 20); W.flash = 1; W.onThunder && W.onThunder(); } }
  if (W.flash > 0.01) { W.flash *= Math.exp(-dt * 7); hemi.intensity = W.baseHemi + W.flash * 2.4; }
  const n = out ? Math.floor(RN * Math.min(1, W.rain)) : 0; rainMesh.visible = n > 0;
  if (n > 0) {
    for (let i = 0; i < n; i++) { const d = drops[i]; d.y -= dt * d.v * 1.15; if (d.y < 0) { d.y += 1; d.x = rand(-1, 1); d.z = rand(-1, 1); } const x = fx + d.x * 26 - d.y * 1.4, y = d.y * 16, z = fz + d.z * 22, o = i * 6; rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z; rainPos[o + 3] = x - 0.07; rainPos[o + 4] = y + 0.75; rainPos[o + 5] = z; }
    rainGeo.setDrawRange(0, n * 2); rainGeo.attributes.position.needsUpdate = true;
    for (let i = 0; i < 2; i++) if (Math.random() < dt * 30 * W.rain) puff(fx + rand(-13, 13), 0.04, fz + rand(-9, 9), '#dcecff', { vx: 0, vz: 0, vy: 0.6, life: 0.2, s: 0.08 });
  }
  const so = out ? Math.min(W.cloud, 0.75) * 0.2 * (1 - W.night) * (1 - W.rain * 0.6) : 0;
  for (const m of shadows) { m.visible = so > 0.01; m.material.opacity = so; m.position.x += dt * 0.8; if (m.position.x > fx + 34) m.position.x = fx - 34; if (m.position.x < fx - 36) m.position.x = fx + 30; }
}
