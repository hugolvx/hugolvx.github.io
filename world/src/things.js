// Everything in the valley you can meet or wreck: the city, cottages, windmills, the viaduct, power lines, and the visitors.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { U, GLSL, lit, height, pathX, places, rng, clamp, smooth, lerp, canvasTex, perlin, CELL, DECK, SPAN, SPANS } from "./core.js";

const R = Math.random, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
const merge = a => mergeGeometries(a.map(g => g.index ? g.toNonIndexed() : g));

/* ---------- materials ---------- */
const stoneTex = canvasTex(256, 256, (c, w, h) => {
  const r = rng(21); c.fillStyle = "#5d554e"; c.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 6; x++) { const g = 118 + r() * 62, x0 = x * 46 + (y % 2) * 23 + r() * 5; c.fillStyle = `rgb(${g},${g * 0.94},${g * 0.86})`; c.fillRect(x0 + 1.5, y * 32 + 1.5, 43, 29); for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(${r() < 0.5 ? "30,26,24" : "220,214,204"},.10)`; c.fillRect(x0 + r() * 42, y * 32 + r() * 28, 2 + r() * 5, 1 + r() * 4); } }
});
const roofTex = canvasTex(256, 256, (c, w, h) => {
  const r = rng(22); c.fillStyle = "#1d1717"; c.fillRect(0, 0, w, h);
  for (let y = 0; y < 14; y++) for (let x = -1; x < 14; x++) { const g = 66 + r() * 44; c.fillStyle = `rgb(${g * 1.12},${g * 0.86},${g * 0.80})`; c.fillRect(x * 19 + (y % 2) * 9.5, y * 18.3, 18, 16.5); }
});
for (const t of [stoneTex, roofTex]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
const M = {
  stone: lit(new THREE.MeshLambertMaterial({ map: stoneTex, color: "#b9aea2" })), plaster: lit(new THREE.MeshLambertMaterial({ map: stoneTex, color: "#e6dccb" })),
  roof: lit(new THREE.MeshLambertMaterial({ map: roofTex })), wood: lit(new THREE.MeshLambertMaterial({ color: "#4a3626" })), dark: lit(new THREE.MeshLambertMaterial({ color: "#1f1a1c" })),
  cloth: lit(new THREE.MeshLambertMaterial({ color: "#cfc3ad", side: THREE.DoubleSide })), char: lit(new THREE.MeshLambertMaterial({ color: "#14100f" })),
  window: lit(new THREE.MeshLambertMaterial({ color: "#1a1410" }), { fEmit: "totalEmissiveRadiance += vec3(3.4, 1.55, .48) * mix(.55, 1.0, uN);" }),
  hide: lit(new THREE.MeshLambertMaterial({ color: "#7a5638" })), metal: lit(new THREE.MeshStandardMaterial({ color: "#8f98a6", metalness: 0.75, roughness: 0.3 })),
  lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.6), fog: false }),
};
const tower = lit(new THREE.MeshLambertMaterial({ color: "#ffffff" }), {
  vPars: "attribute float seed; varying vec3 vL; varying vec3 vN2; varying float vS;",
  vMain: "vL = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vN2 = normal; vS = seed;",
  fPars: "varying vec3 vL; varying vec3 vN2; varying float vS; float win, litw; float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }",
  fColor: `{
    float alive = smoothstep(.2, .6, diffuseColor.r); float st = fract(vS * 7.3);
    vec3 wall = mix(vec3(.085,.075,.080), vec3(.20,.165,.145), fract(vS * 3.1)); win = 0.0; litw = 0.0;
    if (abs(vN2.y) < .5) {
      vec2 p = vec2(abs(vN2.x) > .5 ? vL.z : vL.x, vL.y + 200.0) / vec2(st < .4 ? 1.7 : 2.7, 3.4);
      vec2 id = floor(p), f = fract(p), w = fwidth(p); vec2 pad = st < .4 ? vec2(.06, .10) : vec2(.24, .22);
      vec2 a = smoothstep(pad - w, pad + w, f) * (1.0 - smoothstep(1.0 - pad - w, 1.0 - pad + w, f));
      float blur = smoothstep(.45, 1.1, max(w.x, w.y)); win = mix(a.x * a.y, (1.0 - 2.0 * pad.x) * (1.0 - 2.0 * pad.y), blur);
      float r = h21(id + floor(vS * 91.0)), fl = h21(vec2(id.y, floor(vS * 57.0)));
      float on = step(1.0 - mix(.14, .30, uN) - step(.90, fl) * .4, r);
      litw = mix(on * (.35 + .65 * h21(id + 3.7)), .17, blur) * alive;
      wall *= .8 + .35 * smoothstep(.0, 1.0, f.y) * (1.0 - blur);
    }
    diffuseColor.rgb = mix(wall, vec3(.018,.022,.032), win) * mix(.10, 1.0, alive);
  }`,
  fEmit: `{ vec3 V = normalize(vWP - cameraPosition), N = normalize(vN2);
    vec3 tint = fract(vS * 13.7) < .7 ? vec3(1.55,.78,.28) : vec3(.80,.90,1.10);
    totalEmissiveRadiance += win * litw * tint * mix(.42, 1.0, uN);
    totalEmissiveRadiance += win * skyBase(reflect(V, N)) * (.10 + .55 * pow(1.0 - abs(dot(V, N)), 4.0)) * (diffuseColor.r > .0 ? 1.0 : 0.0);
    totalEmissiveRadiance += vec3(.30,.15,.05) * exp(-max(vWP.y - 10.0, 0.0) / 7.0) * uN * (1.0 - win) * .22; }`,
});

/* ---------- soft lamps: street lights, windows, lanterns, fireflies ---------- */
const lampMat = new THREE.ShaderMaterial({
  uniforms: { ...U, uPx: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute vec4 lamp; attribute vec3 col; uniform float uPx, uN; varying vec3 vC;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); float d = -mv.z; float px = lamp.x * uPx / max(d, .1);
    vC = col * mix(lamp.y, 1., uN) * exp(-pow(d / 2400., 1.3)) * lamp.z * min(1., px / 1.6) * smoothstep(.4, 3., d); gl_PointSize = clamp(px, 1.6, 220.); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: "varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; float k = exp(-r * r * 26.) * 1.6 + exp(-r * r * 4.5) * .32 * (1. - r); gl_FragColor = vec4(vC * max(k, 0.), 1.); }",
});
function lamps(list) {                                // [x, y, z, size, day, r, g, b]
  const g = new THREE.BufferGeometry(), n = list.length;
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(list.flatMap(l => l.slice(0, 3))), 3));
  g.setAttribute("lamp", new THREE.BufferAttribute(new Float32Array(list.flatMap(l => [l[3], l[4], 1, 0])), 4));
  g.setAttribute("col", new THREE.BufferAttribute(new Float32Array(list.flatMap(l => l.slice(5))), 3));
  const p = new THREE.Points(g, lampMat); p.renderOrder = 4; p.userData.n = n; return p;
}

/* ---------- models ---------- */
const cache = {}, once = (k, f) => cache[k] || (cache[k] = f());
const cottageModel = () => once("cottage", () => {
  const W = 9, D = 6.4, Hh = 3.5, rise = 3.4, wall = [], roof = [], win = [], wood = [], stone = [];
  const uvBox = (w, h, d, x, y, z, k = 0.28) => { const g = box(w, h, d, x, y, z), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)) * k, (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)) * k); return g; };
  wall.push(uvBox(W, Hh + 1.5, D, 0, Hh / 2 - 0.75, 0), uvBox(3.6, 3 + 1.5, 3, 2, 0.75, D / 2 + 1.4));
  const gable = (w, h, depth, x, y, z, ry) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.28, u.getY(i) * 0.28); g.translate(0, 0, -depth / 2); g.rotateY(ry); g.translate(x, y, z); return g; };
  wall.push(gable(D, rise, W, 0, Hh, 0, Math.PI / 2), gable(3.6, 2.2, 3.4, 2, 3, D / 2 + 1.2, 0));
  const slope = (w, h, len, x, y, z, ry) => { const L = Math.hypot(w / 2 + 0.5, h * (1 + 1 / w)), a = Math.atan2(h, w / 2); for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(L, 0.22, len); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * len * 0.22, u.getX(i) * L * 0.22); g.translate(-L / 2 * s * -1, 0, 0); g.rotateZ(-a * s); g.translate(0, h + 0.13, 0); g.rotateY(ry); g.translate(x, y, z); roof.push(g); } };
  slope(D, rise, W + 0.9, 0, Hh, 0, Math.PI / 2); slope(3.6, 2.2, 3.9, 2, 3, D / 2 + 1.0, 0);
  stone.push(uvBox(1.1, 4.4, 1.0, -3.1, Hh + 2.5, 0.6), uvBox(1.35, 0.3, 1.25, -3.1, Hh + 4.8, 0.6));
  const w = (x, y, z, ry, a = 1.1, b = 1.25) => { const add = (g, l) => { g.rotateY(ry); g.translate(x, y, z); l.push(g); }; add(box(a, b, 0.06), win); for (const q of [box(a + 0.3, 0.13, 0.16, 0, b / 2 + 0.05), box(a + 0.4, 0.14, 0.24, 0, -b / 2 - 0.06), box(0.12, b, 0.14, -a / 2 - 0.05), box(0.12, b, 0.14, a / 2 + 0.05), box(0.07, b, 0.12), box(a, 0.07, 0.12)]) add(q, wood); };
  w(-3, 1.9, D / 2 + 0.03, 0); w(-0.9, 1.9, D / 2 + 0.03, 0); w(-W / 2 - 0.03, 1.9, 0, Math.PI / 2); w(-W / 2 - 0.03, 4.7, 0, Math.PI / 2, 0.8, 0.9); w(W / 2 + 0.03, 1.9, -0.6, Math.PI / 2); w(W / 2 + 0.03, 4.7, 0, Math.PI / 2, 0.8, 0.9); w(-2, 1.9, -D / 2 - 0.03, 0); w(1.6, 1.9, -D / 2 - 0.03, 0); w(3.1, 1.9, D / 2 + 2.93, 0, 0.75, 1.1);
  wood.push(box(1.1, 2.2, 0.12, 1.4, 1.1, D / 2 + 2.93));
  for (let i = 0; i < 22; i++) { const a = -0.5 + i / 21 * 4.2, x = Math.cos(a) * 10, z = Math.sin(a) * 9; wood.push(box(0.14, 1.5, 0.14, x, 0.5, z)); if (i < 21) for (const y of [0.55, 1.0]) { const g = box(1.95, 0.1, 0.06); g.rotateY(-a - Math.PI / 2 - 0.1); g.translate(Math.cos(a + 0.1) * 10, y, Math.sin(a + 0.1) * 9); wood.push(g); } }
  return [[merge(wall), M.plaster], [merge(roof), M.roof], [merge(win), M.window], [merge(wood), M.wood], [merge(stone), M.stone]];
});
const millModel = () => once("mill", () => {
  const t = new THREE.CylinderGeometry(2.5, 3.9, 13, 24, 6); t.translate(0, 6.0, 0); const u = t.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 5, u.getY(i) * 3.2);
  const cap = new THREE.SphereGeometry(2.75, 22, 10, 0, 6.2832, 0, Math.PI / 2); cap.scale(1, 0.95, 1.08); cap.translate(0, 12.4, 0);
  const win = [], wood = [box(1.4, 2.6, 0.4, 0, 1.1, 3.75)];
  for (const [y, z] of [[5, 3.38], [8.4, 2.98]]) { win.push(box(0.8, 1.1, 0.1, 0, y, z)); wood.push(box(1.05, 0.14, 0.2, 0, y + 0.6, z), box(1.05, 0.14, 0.25, 0, y - 0.6, z), box(0.07, 1.1, 0.14, 0, y, z + 0.02)); }
  const gal = new THREE.TorusGeometry(4.3, 0.09, 6, 40); gal.rotateX(Math.PI / 2); gal.translate(0, 3.9, 0); const deck = new THREE.CylinderGeometry(4.4, 4.4, 0.16, 36); deck.translate(0, 2.9, 0); wood.push(gal, deck);
  for (let i = 0; i < 20; i++) wood.push(box(0.09, 1, 0.09, Math.cos(i / 20 * 6.283) * 4.3, 3.4, Math.sin(i / 20 * 6.283) * 4.3));
  const arm = [], cloth = [], hub = new THREE.CylinderGeometry(0.38, 0.38, 1.6, 12); hub.rotateX(Math.PI / 2); hub.translate(0, 0, -0.5);
  arm.push(box(0.26, 9.6, 0.2, 0, 4.7, 0)); for (let i = 0; i < 13; i++) arm.push(box(1.85, 0.07, 0.07, 0.72, 1.7 + i * 0.6, 0)); arm.push(box(0.08, 7.4, 0.07, 1.62, 5.3, 0), box(0.07, 7.4, 0.07, 0.9, 5.3, 0));
  const c = new THREE.PlaneGeometry(1.5, 7.1, 3, 8), p = c.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.75) / 1.5 * 3.14) * 0.16); c.computeVertexNormals(); c.translate(0.86, 5.3, 0.06); cloth.push(c);
  return { body: [[t, M.plaster], [cap, M.roof], [merge(win), M.window], [merge(wood), M.wood]], arm: [[merge(arm), M.wood], [merge(cloth), M.cloth]], hub };
});
const spanModel = () => once("span", () => {
  const a = SPAN / 2, pier = 2.3, r = a - pier, top = -3.6, low = -DECK - 14, s = new THREE.Shape();
  s.moveTo(-a, 0); s.lineTo(-a, low); s.lineTo(-a + pier, low); s.lineTo(-a + pier, top - r); s.absarc(0, top - r, r, Math.PI, 0, true); s.lineTo(a - pier, low); s.lineTo(a, low); s.lineTo(a, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false, curveSegments: 28 }); g.translate(0, 0, -3);
  const extra = [box(SPAN, 0.6, 7.2, 0, 0.2, 0), box(SPAN, 1.3, 0.5, 0, 1.0, 3.3), box(SPAN, 1.3, 0.5, 0, 1.0, -3.3)];
  for (const z of [-3.12, 3.12]) { const ring = new THREE.RingGeometry(r, r + 1.0, 40, 1, 0, Math.PI); if (z < 0) ring.rotateY(Math.PI); ring.translate(0, top - r, z); extra.push(ring); }
  for (const x of [-a + pier / 2 - 0.4, a - pier / 2 + 0.4]) extra.push(box(pier + 0.6, 0.8, 7, x, top - r - 0.4, 0), box(pier + 1, DECK, 7.4, x, low + 2, 0));
  const m = merge([g, ...extra]), p = m.attributes.position, n = m.attributes.normal, u = m.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, (Math.abs(n.getX(i)) > 0.6 ? p.getZ(i) : p.getX(i)) * 0.13, (Math.abs(n.getY(i)) > 0.7 ? p.getZ(i) : p.getY(i)) * 0.13);
  return m;
});
const deerModel = () => once("deer", () => {
  const b = [], cap = (r, l, x, y, z, rz = 0, rx = 0) => { const g = new THREE.CapsuleGeometry(r, l, 6, 12); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return g; };
  const body = cap(0.30, 0.80, 0, 1.18, 0, Math.PI / 2); body.scale(1, 1, 0.82); b.push(body, cap(0.29, 0.1, 0.42, 1.2, 0), cap(0.15, 0.55, 0.78, 1.55, 0, -0.62), cap(0.05, 0.16, -0.72, 1.28, 0, 0.6));
  const head = [cap(0.115, 0.24, 1.10, 1.90, 0, -1.15)]; for (const s of [-1, 1]) { const e = new THREE.ConeGeometry(0.06, 0.24, 6); e.rotateX(s * 1.0); e.translate(0.94, 2.06, s * 0.16); head.push(e); }
  const horn = []; const tube = (pts, r) => horn.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), 8, r, 5));
  for (const s of [-1, 1]) { tube([[0.98, 2.02, s * 0.06], [0.84, 2.30, s * 0.24], [0.90, 2.62, s * 0.38], [1.04, 2.82, s * 0.34]], 0.024); tube([[0.86, 2.26, s * 0.21], [1.06, 2.46, s * 0.26]], 0.018); tube([[0.87, 2.5, s * 0.34], [0.68, 2.74, s * 0.42]], 0.016); }
  const leg = merge([cap(0.075, 0.42, 0, -0.28, 0, 0.05), cap(0.042, 0.50, 0.01, -0.80, 0, -0.03)]);
  return { body: merge([...b, ...head]), horn: merge(horn), leg };
});
const meshes = list => { const g = new THREE.Group(); for (const [geo, mat] of list) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); } return g; };

/* ---------- hit tests ---------- */
const _v = V3(), _b = new THREE.Box3();
const sphere = (ray, c, r) => { const t = _v.copy(c).sub(ray.origin).dot(ray.direction); if (t < 0) return null; const d = ray.distanceSqToPoint(c), q = r + t * 0.008; return d < q * q ? Math.max(0.1, t - r) : null; };
const aabb = (ray, x0, y0, z0, x1, y1, z1) => { _b.min.set(x0, y0, z0); _b.max.set(x1, y1, z1); const p = ray.intersectBox(_b, _v); return p ? p.distanceTo(ray.origin) : null; };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Things {
  constructor(S) {
    this.S = S; this.lit = []; this.objs = new Map(); this.poles = new Map(); this.vis = []; this.next = { balloon: 7, deer: 2, lanterns: 0, ufo: 20, bats: 0, birds: 4, star: 6 };
    this.scene = S.scene; this.puffT = 0;
    // fireflies drift in a box that travels with you
    const n = S.Q.lamps < 1 ? 34 : 60; this.flies = Array.from({ length: n }, () => ({ x: (R() - 0.5) * 46, y: 0.6 + R() * 4.5, z: -R() * 70, p: R() * 6.28, a: R() * 6.28, vx: 0, vy: 0, vz: 0, flash: 0, wx: null }));
    this.flyMesh = lamps(this.flies.map(() => [0, 0, 0, 0.62, 0.55, 2.6, 1.7, 0.55])); this.flyMesh.frustumCulled = false; this.flyMesh.layers.set(1); this.scene.add(this.flyMesh);
    // birds and bats share one flapping model
    const wing = new THREE.BufferGeometry(); wing.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, -0.35, 0, 0, 0.3, 0.9, 0, 0.0, 0.9, 0, 0.0, 0, 0, 0.3, 0.75, 0, 0.32, 0.9, 0, 0, 0.75, 0, 0.32, 1.9, 0, 0.42]), 3)); wing.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(27).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    this.wings = new THREE.InstancedMesh(wing, lit(new THREE.MeshLambertMaterial({ color: "#16121c", side: THREE.DoubleSide })), 120); this.wings.count = 0; this.wings.frustumCulled = false; this.scene.add(this.wings); this.flocks = [];
  }
  ach(k) { this.S.hooks.ach(k); }

  /* ---------- build and drop places ---------- */
  make(p) {
    const S = this.S, fx = S.fx, me = this, g = new THREE.Group(), o = { p, g, up() {}, test: () => null, hit() {}, blast() {}, heal() {} };
    g.position.set(p.x, p.y ?? 0, p.z);
    if (p.type === "cottage") {
      const m = meshes(cottageModel()); m.rotation.y = p.rot; g.add(m); const c = V3(p.x, p.y + 3.6, p.z), glow = lamps([[0, 2, 0, 15, 0.35, 0.85, 0.42, 0.14]]); g.add(glow);
      const swap = (mat) => m.children.forEach((q, i) => { q.material = mat || cottageModel()[i][1]; });
      const chim = V3(-3.1, 8.5, 0.6).applyAxisAngle(V3(0, 1, 0), p.rot).add(V3(p.x, p.y, p.z));
      const down = () => { o.down = S.t; swap(M.char); glow.visible = false; me.ach("house"); fx.explode(c, 0.9); fx.rubble(c, 26, 1.7, 0.5); fx.dust(c, 4); };
      o.up = dt => {
        const near = S.cam.position.distanceTo(c);
        if (!o.fire && !o.down && near < 420 && R() < dt * 5) fx.add(0, chim.x, chim.y, chim.z, { vx: 0.9, vy: 1.7, life: 5, s0: 0.7, s1: 4.4, r: 0.30, g: 0.28, b: 0.31, a: 0.26, drag: 0.15 });
        if (o.fire && !o.down) { for (let i = 0; i < 3; i++) if (R() < 0.6) { const a = R() * 6.28, d = R() * 4.4; fx.flame(p.x + Math.cos(a) * d, p.y + 2 + R() * 5, p.z + Math.sin(a) * d, 2.2); } if (R() < dt * 10) fx.add(0, p.x, p.y + 8, p.z, { vx: 2, vy: 6, life: 4.5, s0: 3, s1: 14, r: 0.08, g: 0.07, b: 0.07, a: 0.65, heat: 0.7 }); if (R() < dt * 5) fx.light(c, 15, [7, 2.8, 0.7], 0.6); if (S.t - o.fire > 5) down(); }
        if (o.down) { const e = S.t - o.down, k = 1 - 0.86 * clamp(e / 0.9) ** 2; m.scale.set(1 + (1 - k) * 0.12, k, 1 + (1 - k) * 0.12); if (e < 9 && R() < dt * 12) { const a = R() * 6.28; fx.flame(p.x + Math.cos(a) * 3.5 * R(), p.y + 0.8, p.z + Math.sin(a) * 3.5 * R(), 1.4 * (1 - e / 11)); } if (e < 14 && R() < dt * 4) fx.add(0, p.x + R() * 4 - 2, p.y + 1.5, p.z, { vx: 1.4, vy: 3, life: 4, s0: 1.4, s1: 7, r: 0.12, g: 0.11, b: 0.11, a: 0.4 }); }
      };
      o.test = ray => o.down ? null : sphere(ray, c, 5);
      o.hit = () => { if (!o.fire) { o.fire = S.t; swap(M.char); m.children[2].material = M.window; fx.sparks(c, 24, 9); fx.light(c, 18, [12, 5, 1.4], 1.2); } else down(); };
      o.blast = (q, r) => { if (!o.down && flat(q, p) < r + 4) down(); };
      o.heal = () => { o.fire = o.down = 0; swap(null); m.scale.set(1, 1, 1); glow.visible = true; };
    }
    if (p.type === "windmill") {
      const mm = millModel(), body = meshes(mm.body), rot = new THREE.Group(), arms = []; body.rotation.y = rot.rotation.y = 0.0;
      for (let i = 0; i < 4; i++) { const a = meshes(mm.arm); a.rotation.z = i * Math.PI / 2; rot.add(a); arms.push({ m: a }); }
      rot.add(new THREE.Mesh(mm.hub, M.wood)); rot.position.set(0, 13.2, 3.6); const all = new THREE.Group(); all.add(body, rot); all.rotation.y = -Math.sign(p.x - pathX(p.z)) * 0.7; all.scale.setScalar(1.25); g.add(all);
      const c = V3(p.x, p.y + 11, p.z); o.v = 0.75; o.boost = 0;
      const smash = big => {
        if (o.broken) return; o.broken = S.t; me.ach("mill"); fx.explode(V3(p.x, p.y + 16, p.z), big ? 1.2 : 0.7);
        for (const a of arms) { const q = a.m.getWorldPosition(V3()), e = a.m.getWorldQuaternion(new THREE.Quaternion()); me.scene.add(a.m); a.m.scale.setScalar(1.25); a.m.position.copy(q); a.m.quaternion.copy(e); const d = V3(0, 1, 0).applyQuaternion(e).multiplyScalar(13 + R() * 8); a.v = d.add(V3(0, 7, 5)); a.w = V3((R() - 0.5) * 5, (R() - 0.5) * 5, (R() - 0.5) * 8); a.t = 0; }
      };
      o.up = dt => {
        if (!o.broken) { rot.rotation.z -= dt * (o.v + o.boost); o.boost *= Math.exp(-dt * 0.45); if (o.boost > 4 && R() < dt * 20) fx.sparks(V3(p.x, p.y + 16.5, p.z), 2, 5); return; }
        for (const a of arms) if (a.v && !a.done) { a.t += dt; a.v.y -= 15 * dt; a.m.position.addScaledVector(a.v, dt); a.m.rotation.x += a.w.x * dt; a.m.rotation.y += a.w.y * dt; a.m.rotation.z += a.w.z * dt; const h = height(a.m.position.x, a.m.position.z); if (a.v.y < 0 && a.m.position.y < h + 0.6) { a.m.position.y = h + 0.3; a.m.rotation.set(Math.PI / 2 + 0.06, 0, R() * 6); a.done = 1; fx.dust(a.m.position, 1.6); } }
        const e = S.t - o.broken; if (e < 14 && R() < dt * 5) fx.add(0, p.x, p.y + 17, p.z, { vx: 1.6, vy: 3.2, life: 4, s0: 1.4, s1: 8, r: 0.1, g: 0.09, b: 0.09, a: 0.5, heat: 0.4 });
      };
      o.gone = () => { for (const a of arms) me.scene.remove(a.m); };
      o.test = ray => sphere(ray, c, 8.5) ?? sphere(ray, V3(p.x, p.y + 17, p.z), 9);
      o.hit = () => { if (o.broken) return; o.boost += 5; fx.sparks(V3(p.x, p.y + 16.5, p.z), 14, 8); if (o.boost > 11) smash(); };
      o.blast = (q, r) => { if (flat(q, p) < r + 5) smash(true); };
      o.heal = () => { if (!o.broken) return; o.broken = 0; o.boost = 0; for (let i = 0; i < 4; i++) { const a = arms[i]; rot.add(a.m); a.m.position.set(0, 0, 0); a.m.rotation.set(0, 0, i * Math.PI / 2); a.m.scale.setScalar(1); a.v = null; a.done = 0; } };
    }
    if (p.type === "viaduct") {
      const spans = []; g.position.y = DECK;
      for (let i = 0; i < SPANS; i++) { const m = new THREE.Mesh(spanModel(), M.stone); m.castShadow = m.receiveShadow = true; m.position.x = (i - (SPANS - 1) / 2) * SPAN; g.add(m); spans.push({ m, x: p.x + m.position.x, i }); }
      const drop = (s, w = 0) => { if (s.t0) return; s.t0 = S.t + w; me.ach("bridge"); };
      o.up = dt => { for (const s of spans) if (s.t0 && !s.done) {
        const e = S.t - s.t0; if (e < 0) continue; if (!s.b) { s.b = 1; s.tilt = (R() - 0.5) * 0.3; const q = V3(s.x, DECK - 5, p.z); fx.explode(q, 2.2); fx.rubble(q, 34, 4.2, 0.95); }
        s.m.position.y = -0.5 * 13 * e * e; s.m.rotation.z = s.tilt * e; s.m.rotation.x = s.tilt * 0.5 * e;
        if (R() < 0.7 && e < 2.4) { const x = s.x + (R() - 0.5) * SPAN; fx.add(0, x, Math.max(1, height(x, p.z)) + 2, p.z + (R() - 0.5) * 14, { vx: (R() - 0.5) * 12, vz: (R() - 0.5) * 12, vy: 3 + R() * 4, drag: 1.2, life: 3 + R() * 2, s0: 5, s1: 20, r: 0.34, g: 0.30, b: 0.27, a: 0.5 }); }
        if (e > 1.4 && !s.sp) { s.sp = 1; if (height(s.x, p.z) < 0) fx.splash(V3(s.x, 0, p.z), 5); }
        if (e > 3.2) { s.m.visible = false; s.done = 1; } } };
      o.test = ray => { let best = null; for (const s of spans) if (!s.t0) { const a = SPAN / 2, t1 = aabb(ray, s.x - a, DECK - 9, p.z - 3.5, s.x + a, DECK + 2, p.z + 3.5), t2 = aabb(ray, s.x - a, -4, p.z - 3.6, s.x - a + 3, DECK - 6, p.z + 3.6), t3 = aabb(ray, s.x + a - 3, -4, p.z - 3.6, s.x + a, DECK - 6, p.z + 3.6); for (const t of [t1, t2, t3]) if (t !== null && (best === null || t < best)) { best = t; o.pick = s; } } return best; };
      o.hit = () => drop(o.pick);
      o.blast = (q, r) => { if (Math.abs(q.z - p.z) < r) for (const s of spans) { const d = Math.abs(q.x - s.x); if (d < r + SPAN * 0.4) drop(s, d * 0.012); } };
      o.heal = () => { for (const s of spans) { s.t0 = s.done = s.b = s.sp = 0; s.m.visible = true; s.m.position.y = 0; s.m.rotation.set(0, 0, 0); } };
    }
    if (p.type === "city") {
      const r = rng(p.k * 71 + 9), B = [], boxes = [], lam = [], n = 74;
      for (let i = 0; i < n * 3 && B.length < n; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * p.r * 0.94, x = Math.round(Math.cos(a) * d / 21) * 21, z = Math.round(Math.sin(a) * d / 21) * 21; if (B.some(b => b.x === x && b.z === z) || Math.hypot(x, z) > p.r) continue;
        const core = 1 - Math.hypot(x, z) / p.r, h = 12 + r() * 16 + core ** 1.5 * 88 * (0.35 + r() * 0.9), w = 11 + r() * 5, dd = 11 + r() * 5, b = { x, z, w, d: dd, h, i0: boxes.length, seed: r() };
        const kind = r(); if (h > 44 && kind < 0.6) { const h1 = h * (0.5 + r() * 0.2), h2 = h * (0.24 + r() * 0.08); boxes.push([x, 0, z, w, h1, dd], [x, h1, z, w * 0.76, h2, dd * 0.76], [x, h1 + h2, z, w * 0.5, h - h1 - h2, dd * 0.5]); } else boxes.push([x, 0, z, w, h, dd], [x + (r() - 0.5) * 4, h, z + (r() - 0.5) * 3, w * 0.36, 2.6, dd * 0.4]);
        if (h > 58) { boxes.push([x, h, z, 0.5, 9 + r() * 12, 0.5]); lam.push([x, h + 14, z, 5, 0.6, 3, 0.16, 0.1]); }
        b.i1 = boxes.length; B.push(b);
      }
      const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0); const m = new THREE.InstancedMesh(geo, tower, boxes.length), seed = new Float32Array(boxes.length), white = new THREE.Color(1, 1, 1);
      B.forEach(b => { for (let i = b.i0; i < b.i1; i++) seed[i] = b.seed; }); geo.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 1));
      const X = new THREE.Matrix4(), Qn = new THREE.Quaternion(), E = new THREE.Euler();
      const put = (b, drop = 0, tx = 0, tz = 0) => { for (let i = b.i0; i < b.i1; i++) { const q = boxes[i], y = q[1] - drop; Qn.setFromEuler(E.set(tx, 0, tz)); const off = V3(q[0] - b.x, y - (-drop), q[2] - b.z).applyQuaternion(Qn); X.compose(V3(b.x + off.x, off.y - drop - 4, b.z + off.z), Qn, V3(q[3], q[4] + (q[1] ? 0 : 4), q[5])); m.setMatrixAt(i, X); } m.instanceMatrix.needsUpdate = true; };
      const paint = (b, v) => { white.setScalar(v); for (let i = b.i0; i < b.i1; i++) m.setColorAt(i, white); m.instanceColor.needsUpdate = true; };
      for (const b of B) { put(b); paint(b, 1); } m.computeBoundingSphere(); m.castShadow = false; g.add(m);
      for (let i = 0; i < 240 * S.Q.lamps; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * p.r * 1.06, c = r(); lam.push([Math.round(Math.cos(a) * d / 21) * 21 + 10.5 + (r() - 0.5) * 3, 3 + r() * 2, Math.sin(a) * d, 5.5, 0.4, ...(c < 0.8 ? [1.9, 0.95, 0.34] : c < 0.92 ? [1.3, 1.5, 1.9] : [2, 0.2, 0.15])]); }
      const L = lamps(lam); g.add(L); o.town = { x: p.x, z: p.z, r: p.r };
      const fall = (b, w = 0) => { if (b.t0) return; b.t0 = S.t + w; b.tx = (R() - 0.5) * 0.34; b.tz = (R() - 0.5) * 0.34; me.ach("building"); };
      o.up = dt => { let any = false; for (const b of B) if (b.t0 && !b.done) {
        const e = S.t - b.t0; if (e < 0) continue; any = true; const x = p.x + b.x, z = p.z + b.z;
        if (!b.b) { b.b = 1; paint(b, 0.12); fx.explode(V3(x, p.y + b.h * 0.45, z), 2.6, true); fx.rubble(V3(x, p.y + b.h * 0.5, z), 10, 4.5, 0.5); }
        const u = clamp(e / 3.1), dr = u * u * (b.h - 3); put(b, dr, b.tx * u, b.tz * u);
        if (R() < 0.55 && u < 1) { const a = R() * 6.28; fx.add(0, x + Math.cos(a) * 8, p.y + 4 + R() * 6, z + Math.sin(a) * 8, { vx: Math.cos(a) * 13, vz: Math.sin(a) * 13, vy: 4 + R() * 6, drag: 1, life: 3.5 + R() * 3, s0: 9, s1: 36, r: 0.30, g: 0.27, b: 0.26, a: 0.55 }); }
        if (u >= 1) b.done = 1; } if (any) S.shake = Math.max(S.shake, 0.22); };
      o.test = ray => { let best = null; for (const b of B) if (!b.t0) { const t = aabb(ray, p.x + b.x - b.w / 2 - 1, p.y - 4, p.z + b.z - b.d / 2, p.x + b.x + b.w / 2 + 1, p.y + b.h, p.z + b.z + b.d / 2); if (t !== null && (best === null || t < best)) { best = t; o.pick = b; } } return best; };
      o.hit = () => { const b = o.pick; fall(b); for (const q of B) if (q !== b && Math.hypot(q.x - b.x, q.z - b.z) < 22 && R() < 0.35) fall(q, 0.5 + R() * 0.5); };
      o.blast = (q, r) => { for (const b of B) { const d = Math.hypot(p.x + b.x - q.x, p.z + b.z - q.z); if (d < r + 6) fall(b, d * 0.006 + R() * 0.2); } };
      o.heal = (q, r) => { for (const b of B) if (Math.hypot(p.x + b.x - q.x, p.z + b.z - q.z) < r + 6) { b.t0 = b.done = b.b = 0; put(b); paint(b, 1); } };
    }
    if (p.type !== "lake") this.scene.add(g);
    return o;
  }
  drop(o) { this.scene.remove(o.g); if (o.gone) o.gone(); o.g.traverse(m => { if (m.isPoints || m.isInstancedMesh) { m.geometry.dispose(); if (m.dispose) m.dispose(); } }); }

  /* ---------- power line beside the route ---------- */
  pole(i) {
    const z = -i * 46, x = pathX(z) + 15.5, y = height(x, z), T = 9.4;
    const skip = places(Math.floor(-z / CELL)).some(p => (p.type === "viaduct" && Math.abs(p.z - z) < 14) || (p.type === "cottage" && Math.hypot(p.x - x, p.z - z) < 13));
    const g = new THREE.Group(); g.position.set(x, y, z);
    if (!skip) { const m = new THREE.Mesh(once("pole", () => { const c = new THREE.CylinderGeometry(0.11, 0.17, T + 6, 8); c.translate(0, T / 2 - 3, 0); const ins = [-1.1, 1.1].map(q => { const s = new THREE.CylinderGeometry(0.07, 0.09, 0.3, 8); s.translate(q, T - 0.42, 0); return s; }); const br = [-1, 1].map(s => { const b = box(0.07, 1.0, 0.07); b.rotateZ(s * 0.85); b.translate(s * 0.42, T - 1.0, 0); return b; }); return merge([c, box(2.6, 0.15, 0.15, 0, T - 0.62, 0), ...ins, ...br]); }), M.wood); m.castShadow = true; m.rotation.y = Math.atan2(pathX(z - 10) - pathX(z + 10), 20) * -1; g.add(m); }
    this.scene.add(g); const o = { i, x, y, z, T, g, skip, wires: [] }; this.poles.set(i, o);
    const b = this.poles.get(i - 1), a = this.poles.get(i + 1); if (b && !b.skip && !skip) this.wire(b, o); if (a && !a.skip && !skip) this.wire(o, a);
    return o;
  }
  ends(o, d) { return V3(d * 1.1, o.T - 0.26, 0).applyQuaternion(o.g.quaternion).add(o.g.position); }
  wire(a, b) {
    for (const w of a.wires) { this.scene.remove(w); w.geometry.dispose(); } a.wires = [];
    const tube = pts => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.022, 3), M.dark); this.scene.add(m); a.wires.push(m); };
    for (const d of [-1, 1]) {
      const p = this.ends(a, d), q = this.ends(b, d);
      if (a.cut === undefined && !a.t0 && !b.t0) tube([0, 0.25, 0.5, 0.75, 1].map(u => p.clone().lerp(q, u).add(V3(0, -1.6 * 4 * u * (1 - u), 0))));
      else { const u = a.cut ?? 0.5, m = p.clone().lerp(q, u); m.y = height(m.x, m.z) + 0.1; a.live = [m]; if (!a.t0) tube([p, p.clone().lerp(m, 0.35).add(V3(0, 0.6, 0)), p.clone().lerp(m, 0.8).setY(m.y + 0.5), m]); if (!b.t0) tube([q, q.clone().lerp(m, 0.35).add(V3(0, 0.6, 0)), q.clone().lerp(m, 0.8).setY(m.y + 0.5), m]); }
    }
  }
  fell(o, dx, dz) { if (o.t0 || o.skip) return; o.t0 = this.S.t; o.dx = dx; o.dz = dz; this.ach("power"); const p = V3(o.x, o.y + o.T, o.z); this.S.fx.sparks(p, 40, 11, 0.09, [1, 0.8, 0.45]); this.S.fx.light(p, 12, [9, 7, 4], 0.5); this.rewire(o); }
  rewire(o) { const b = this.poles.get(o.i + 1), a = this.poles.get(o.i - 1); if (b && !b.skip && !o.skip) this.wire(o, b); if (a && !a.skip && !o.skip) this.wire(a, o); }
  runPoles(dt) {
    const S = this.S, m = Math.floor(S.s / 46), i0 = m - 1 - Math.round(11 * S.behind), i1 = m + 1 + Math.round(11 * S.ahead), clear = o => { for (const w of o.wires) { this.scene.remove(w); w.geometry.dispose(); } o.wires = []; };
    for (const [i, o] of this.poles) if (i < i0 - 2 || i > i1 + 2) { this.scene.remove(o.g); clear(o); const b = this.poles.get(i - 1); if (b) clear(b); this.poles.delete(i); }
    for (let i = i0; i <= i1; i++) if (!this.poles.has(i)) this.pole(i);
    for (const o of this.poles.values()) {
      if (o.t0 && !o.flat) { const u = clamp((S.t - o.t0) / 1.1), a = u * u * 1.5; o.g.quaternion.setFromAxisAngle(V3(o.dz, 0, -o.dx).normalize(), a); if (u >= 1) { o.flat = 1; S.fx.dust(V3(o.x + o.dx * o.T, height(o.x + o.dx * o.T, o.z + o.dz * o.T) + 0.4, o.z + o.dz * o.T), 1); } }
      if (o.live && R() < dt * 1.6) { S.fx.sparks(o.live[0], 7, 5, 0.06, [0.8, 0.9, 1]); S.fx.light(o.live[0], 4, [3, 4, 6], 0.25); }
    }
  }

  /* ---------- visitors ---------- */
  visit(dt) {
    const S = this.S, T = S.sceneT, n = S.n, N = this.next, f = S.f, fx = S.fx, add = o => { this.vis.push(o); if (o.g) this.scene.add(o.g); return o; };
    if (T > N.balloon && !this.vis.some(v => v.kind === "balloon")) {
      N.balloon = T + 34 + R() * 25; const g = new THREE.Group(), pts = []; for (let i = 0; i <= 22; i++) { const u = i / 22; pts.push(new THREE.Vector2(Math.max(0.01, i < 13 ? lerp(1.1, 6.4, Math.sin(u / 0.59 * 1.5708) ** 0.9) : 6.4 * Math.sqrt(Math.max(0, 1 - ((u - 0.59) / 0.41) ** 2))), u * 15)); }
      const hue = R() < 0.5, bal = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshLambertMaterial({ map: canvasTex(512, 64, (c, w, h) => { const C = hue ? ["#d1442e", "#f0b23c", "#f3e3c3"] : ["#2d5fa8", "#e9e2d0", "#d9553c"]; for (let i = 0; i < 16; i++) { c.fillStyle = C[i % 2 ? 1 : 0]; c.fillRect(i * 32, 0, 33, h); } c.fillStyle = C[2]; c.fillRect(0, 26, w, 9); }), side: THREE.DoubleSide }));
      lit(bal.material, { oneSided: true, fEmit: "totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0,.55,.24) * uN * .55;" }); bal.position.y = 4.4;
      const bas = new THREE.Mesh(merge([box(1.9, 1.3, 1.9, 0, 0.65, 0), box(2.1, 0.18, 2.1, 0, 1.35, 0), ...[-1, 1].flatMap(a => [-1, 1].map(b => box(0.05, 3.4, 0.05, a * 0.9, 3, b * 0.9)))]), M.wood); g.add(bal, bas, lamps([[0, 4.6, 0, 7, 0.7, 3, 1.4, 0.4]]));
      const side = R() < 0.5 ? -1 : 1, at = S.front(330, side * (30 + R() * 40)); g.position.set(at.x, 52 + R() * 14, at.z); g.scale.setScalar(1.25);
      add({ kind: "balloon", g, r: 9, off: V3(0, 13, 0), v: V3(f.z * side * 0.7 - f.x * 1.2, 0, -f.x * side * 0.7 - f.z * 1.2), up(o) { if (o.pop) { o.vy = (o.vy || 0) - 9 * dt; bal.scale.x = bal.scale.z = Math.max(0.12, bal.scale.x - dt * 1.6); g.rotation.z += dt * 0.25; g.position.y += o.vy * dt; const h = height(g.position.x, g.position.z); if (g.position.y < h) { fx.dust(V3(g.position.x, h, g.position.z), 3); fx.sparks(g.position, 20, 9); o.dead = 1; } } else { g.position.addScaledVector(o.v, dt); g.position.y += Math.sin(S.t * 0.6) * dt * 0.8; g.rotation.y += dt * 0.05; } },
        hit: o => { if (o.pop) return; o.pop = 1; this.ach("balloon"); const p = g.position.clone().add(V3(0, 13, 0)); fx.explode(p, 1.6, true); fx.rubble(p, 14, 0.8, 1.6); } });
    }
    if (T > N.deer) {
      N.deer = T + 13 + R() * 12; const m = deerModel(), side = R() < 0.5 ? -1 : 1, far = 150 + R() * 50;
      for (let i = 0; i < 3; i++) { const { x, z } = S.front(far + i * 5 + R() * 4, side * (15 + R() * 16)); if (height(x, z) < 1) continue;
        const g = new THREE.Group(), b = new THREE.Mesh(m.body, M.hide), h = new THREE.Mesh(m.horn, M.cloth); b.castShadow = true; g.add(b); if (i !== 1) g.add(h); const legs = [[0.42, 0.13], [0.42, -0.13], [-0.46, 0.13], [-0.46, -0.13]].map(([a, c]) => { const l = new THREE.Mesh(m.leg, M.hide); l.position.set(a, 1.12, c); g.add(l); return l; });
        g.position.set(x, height(x, z), z); g.rotation.y = R() * 6.28; g.scale.setScalar(1.45);
        add({ kind: "deer", g, r: 2.2, off: V3(0, 1.8, 0), up(o) {
          const p = g.position; if (o.run) { o.sp = Math.min(13, (o.sp || 0) + dt * 22); p.x += Math.cos(o.a) * o.sp * dt; p.z -= Math.sin(o.a) * o.sp * dt; g.rotation.y += Math.atan2(Math.sin(o.a - g.rotation.y), Math.cos(o.a - g.rotation.y)) * Math.min(1, dt * 7); const f = S.t * 13 + i; legs.forEach((l, j) => l.rotation.z = Math.sin(f + (j < 2 ? 0 : 2.4) + (j % 2) * 0.4) * 0.8); const hop = Math.abs(Math.sin(f / 2)); p.y = Math.max(-0.4, height(p.x, p.z)) + hop * 1.1; b.rotation.z = h.rotation.z = Math.cos(f) * 0.07; }
          else { const k = Math.sin(S.t * 0.7 + i * 2); b.rotation.y = h.rotation.y = k * 0.03; } },
          hit: () => { this.ach("deer"); this.spook(g.position, 60); } }); }
    }
    if (n > 0.35 && T > N.lanterns) {
      N.lanterns = T + 9 + R() * 8; const { x, z } = S.front(90 + R() * 60, (R() - 0.5) * 90), geo = once("lantern", () => { const c = new THREE.CylinderGeometry(0.62, 0.42, 1.3, 10, 1); return c; });
      const mat = once("lanternM", () => new THREE.ShaderMaterial({ uniforms: U, vertexShader: "varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: "varying vec2 vUv; varying vec3 vWP;\n" + GLSL + "void main(){ gl_FragColor = vec4(applyFog(mix(vec3(4.2,1.7,.42), vec3(1.1,.30,.07), pow(vUv.y, .8)) * (.9 + .1 * sin(uTime * 9. + vWP.x)), vWP), 1.); }" }));
      for (let i = 0, k = 3 + R() * 5 | 0; i < k; i++) { const lx = x + (R() - 0.5) * 34, lz = z - R() * 30, g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat), lamps([[0, 0, 0, 5.5, 1, 1.5, 0.62, 0.18]])); g.position.set(lx, Math.max(0, height(lx, lz)) + 1.5 + R() * 5, lz); const sp = 1.7 + R() * 1.5, ph = R() * 6;
        add({ kind: "lantern", g, r: 1.3, off: V3(), up() { g.position.y += sp * dt; g.position.x += Math.sin(S.t * 0.6 + ph) * dt * 0.7 + 0.35 * dt; }, hit: o => { this.ach("lantern"); fx.sparks(g.position, 30, 7, 0.10); fx.light(g.position, 6, [9, 4, 1], 0.5); fx.flame(g.position.x, g.position.y, g.position.z, 1.4); o.dead = 1; } }); }
    }
    if (n > 0.5 && T > N.ufo && !this.vis.some(v => v.kind === "ufo")) {
      N.ufo = T + 45 + R() * 35; const g = new THREE.Group(), hull = new THREE.LatheGeometry([[0, -1], [2.2, -0.9], [4.6, -0.2], [5, 0.05], [4.4, 0.4], [2.2, 0.95], [0, 1]].map(p => new THREE.Vector2(...p)), 48);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2, 28, 14, 0, 6.2832, 0, 1.5708), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.1, 1.3), transparent: true, opacity: 0.55, fog: false })); dome.position.y = 0.8;
      const ring = lamps(Array.from({ length: 12 }, (_, i) => [Math.cos(i / 12 * 6.283) * 4.7, -0.1, Math.sin(i / 12 * 6.283) * 4.7, 3, 1, ...(i % 3 === 0 ? [2.4, 0.6, 0.3] : i % 3 === 1 ? [0.4, 2.2, 0.8] : [0.5, 1, 2.6])]));
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 9, 1, 32, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }", fragmentShader: "uniform float k; varying vec2 vUv; void main(){ gl_FragColor = vec4(vec3(.35,1.5,1.1) * k * (.15 + .85 * vUv.y), 1.); }" })); beam.layers.set(1);
      g.add(new THREE.Mesh(hull, M.metal), dome, ring, beam); g.scale.setScalar(1.3); const side = R() < 0.5 ? -1 : 1; let q = 0; const lane = side * (34 + R() * 26);
      add({ kind: "ufo", g, r: 7, off: V3(), t: 0, up: o => { o.t += dt; const ground = Math.max(0, height(g.position.x, g.position.z)); if (o.flee) { o.flee += dt * 90; g.position.x += lane * 0.03 * o.flee * dt * 8; g.position.y += o.flee * dt * 1.6; } else { q = Math.min(1, o.t / 5); const e = 1 - (1 - q) ** 3; const at = S.front(135, lane * (4 - 3 * e)); o.at ??= at; const k = Math.min(1, dt * 3); o.at.x += (at.x - o.at.x) * k; o.at.z += (at.z - o.at.z) * k; g.position.set(o.at.x + Math.sin(S.t * 0.7) * 8, 40 + 60 * (1 - e) + Math.sin(S.t * 1.1) * 2.5, o.at.z + Math.cos(S.t * 0.5) * 8); }
        ring.rotation.y = S.t * 1.6; g.rotation.z = Math.sin(S.t * 0.9) * 0.1; const L = g.position.y - ground; beam.scale.y = L / 1.3; beam.position.y = -L / 2.6 - 0.8; beam.material.uniforms.k.value = o.zap ? Math.max(0, 1 - (S.t - o.zap)) : 0.045; if (o.zap && S.t - o.zap > 0.9 && !o.flee) o.flee = 1; if (o.t > 24 && !o.flee) o.flee = 1; if (g.position.y > 900) o.dead = 1; },
        hit: o => { if (o.zap) return; o.zap = S.t; this.ach("ufo"); const p = V3(g.position.x, 0, g.position.z); p.y = Math.max(0, height(p.x, p.z)); fx.later.push([0.35, () => { fx.burst(p, 1.7); this.blast(p, 10); }]); } });
    }
    if (n > 0.6 && T > N.bats) { N.bats = T + 15 + R() * 12; this.flock("bats", 11); }
    if (T > N.birds) { N.birds = T + 13 + R() * 9; if (n < 0.6) this.flock("birds", 9); }
    if (T > N.star) { N.star = T + 5 + R() * 9; if (n > 0.5) { const a = (R() - 0.5) * 1.5, e = 0.3 + R() * 0.35, D = 3000, b = a + S.h, sp = (R() < 0.5 ? -1 : 1) * 1500, p = V3(Math.sin(b) * D * Math.cos(e), Math.sin(e) * D, -Math.cos(b) * D * Math.cos(e)).add(S.cam.position), v = V3(-f.z * sp, -520, f.x * sp); for (let i = 0; i < 22; i++) fx.add(2, p.x - v.x * i * 0.012, p.y - v.y * i * 0.012, p.z - v.z * i * 0.012, { vx: v.x, vy: v.y, vz: v.z, life: 0.9, s0: 13 * (1 - i / 24), s1: 2, r: 0.9, g: 0.95, b: 1.2, a: 1 - i / 23 }); } }
    this.vis = this.vis.filter(o => { o.up(o); if (o.dead || S.passed(o.g.position.x, o.g.position.z, 25, 90) || o.g.position.y > 1000) { this.scene.remove(o.g); if (o.kind === "balloon" && !o.pop && !o.dead) N.balloon = Math.min(N.balloon, T + 20); return false; } return true; });
  }
  spook(p, r) { for (const o of this.vis) if (o.kind === "deer" && !o.run && flat(o.g.position, p) < r) { o.run = 1; const away = Math.sign(o.g.position.x - pathX(o.g.position.z)); o.a = away > 0 ? 0.7 + R() * 0.3 : Math.PI - 0.7 - R() * 0.3; } }
  flock(kind, n) { const S = this.S, f = S.f, far = kind === "bats" ? 70 : 200, sp = kind === "bats" ? 13 : 12, d = R() < 0.5 ? -1 : 1, y = kind === "bats" ? 20 : 48; this.flocks.push({ kind, d, t: 0, b: Array.from({ length: n }, (_, i) => { const at = S.front(far + (i - n / 2) * 4, -d * ((kind === "bats" ? 60 : 150) + Math.abs(i - n / 2) * 3.4 + R() * 3)), v = V3(-f.z * d * sp - f.x * 2, 0, f.x * d * sp - f.z * 2); return { p: V3(at.x, y + R() * 6 + (kind === "bats" ? R() * 8 : 0), at.z), v, z0: v.z, ph: R() * 6 }; }) }); }
  runFlocks(dt) {
    const m = new THREE.Matrix4(), w = new THREE.Matrix4(), t = this.S.t; let n = 0;
    this.flocks = this.flocks.filter(f => (f.t += dt) < 26 && !this.S.passed(f.b[0].p.x, f.b[0].p.z, 30, 60));
    for (const f of this.flocks) for (const b of f.b) {
      const bat = f.kind === "bats"; if (bat && !f.scared) { b.v.y = Math.sin(t * 3 + b.ph) * 5; b.v.z = b.z0 + Math.cos(t * 2.3 + b.ph) * 4; } else if (!f.scared) b.v.y = Math.sin(t + b.ph) * 0.6;
      b.p.addScaledVector(b.v, dt); const s = bat ? 0.85 : 1.15, fl = Math.sin(t * (f.scared ? 24 : bat ? 19 : 8) + b.ph) * 0.75 + 0.15, yaw = Math.atan2(-b.v.x, -b.v.z);
      for (const q of [1, -1]) { if (n >= 120) break; m.makeRotationY(yaw).setPosition(b.p); w.makeRotationZ(fl * q).multiply(new THREE.Matrix4().makeScale(s * q, s, s)); this.wings.setMatrixAt(n++, m.multiply(w)); }
    }
    this.wings.count = n; this.wings.instanceMatrix.needsUpdate = true;
  }
  runFlies(dt) {
    const S = this.S, c = S.cam.position, P = this.flyMesh.geometry.attributes.position, L = this.flyMesh.geometry.attributes.lamp, t = S.t;
    this.flies.forEach((f, i) => {
      if (f.wx === null || S.passed(f.wx, f.wz, -3, 0) || Math.hypot(f.wx - c.x, f.wz - c.z) > 95) { const at = S.front(12 + R() * 62, (R() - 0.5) * 48); f.wx = at.x; f.wz = at.z; f.oy = 0; }
      f.a += (R() - 0.5) * 5 * dt; f.wx += (Math.cos(f.a) * 0.7 + f.vx) * dt; f.wz += (Math.sin(f.a) * 0.7 + f.vz) * dt; f.oy += (f.vy - f.oy * 0.4) * dt; const k = Math.exp(-dt * 1.8); f.vx *= k; f.vy *= k; f.vz *= k; f.flash *= Math.exp(-dt * 2.5);
      const y = f.gy = Math.max(0, height(f.wx, f.wz)) + f.y + f.oy + Math.sin(t + f.p) * 0.3; P.setXYZ(i, f.wx, y, f.wz);
      const gl = Math.max(0.5 + 0.5 * Math.sin(t * 2.2 + f.p), f.flash); L.setX(i, 0.2 + gl * 0.2 + f.flash * 0.6 + U.uPulse.value * 0.14); L.setZ(i, 0.15 + gl + f.flash * 1.5 + U.uPulse.value * 0.7);
    });
    P.needsUpdate = L.needsUpdate = true;
  }

  update(dt) {
    const S = this.S, back = Math.max(60, 1500 * S.behind), fore = Math.max(60, 1500 * S.ahead), k0 = Math.floor((S.s - back) / CELL), k1 = Math.floor((S.s + fore) / CELL); lampMat.uniforms.uPx.value = this.px || 800;
    for (const [id, o] of this.objs) if (-o.p.z < S.s - back - (o.p.type === "city" ? 260 : 60) || -o.p.z > S.s + fore + 700) { this.drop(o); this.objs.delete(id); }
    let left = S.s < 1 || dt === 0 || S.jump ? 99 : 1;
    for (let k = k0 - 1; k <= k1 && left; k++) for (const p of places(k)) if (left && p.type !== "lake" && !this.objs.has(p.id) && -p.z > S.s - back - (p.type === "city" ? 200 : 20)) { this.objs.set(p.id, this.make(p)); left--; }
    let c = 0; for (const o of this.objs.values()) { o.up(dt); if (o.town && c < 3) U.uTown.value[c++].set(o.town.x, o.town.z, o.town.r, 1); } while (c < 3) U.uTown.value[c++].set(0, 0, 0, 0);
    this.runPoles(dt); this.visit(dt); this.runFlocks(dt); this.runFlies(dt);
  }

  /* ---------- clicks ---------- */
  ground(ray) {                                        // walk along the ray until it meets land or water
    const o = ray.origin, d = ray.direction; let t = 1, last = 0;
    while (t < 3200) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y > 620 && d.y > 0) return null;
      const h = Math.max(0, height(x, z)); if (y < h) { let a = last, b = t; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (o.y + d.y * m < Math.max(0, height(o.x + d.x * m, o.z + d.z * m))) b = m; else a = m; } const p = V3(o.x + d.x * b, 0, o.z + d.z * b), g = height(p.x, p.z); p.y = Math.max(0, g); return { t: b, p, water: g < 0 }; }
      last = t; t += Math.max(0.6, (y - h) * 0.35, t * 0.012);
    }
    return null;
  }
  treeAt(ray, max) {
    const o = ray.origin, d = ray.direction, hl = Math.hypot(d.x, d.z); let best = null, bt = max;
    for (const q of this.S.land.trees.all()) { if (q.st) continue; const dx = q.x - o.x, dz = q.z - o.z, t = (dx * d.x + dz * d.z) / (hl * hl); if (t < 2 || t > bt || t > 1100) continue; const off = Math.abs(dx * d.z - dz * d.x) / hl, y = o.y + d.y * t; if (y > q.y && y < q.y + q.s * 1.03) { const f = (y - q.y) / q.s, w = q.kind === 2 ? 0.3 : 0.24 * (1.05 - f); if (off < q.s * w + t * 0.004) { best = q; bt = t; } } }
    return best && { t: bt, q: best };
  }
  burn(q, from, wait = 0) { if (q.st) return; let dx = q.x - from.x, dz = q.z - from.z; const l = Math.hypot(dx, dz) || 1; q.new = 0; q.st = { t0: this.S.t + wait, dx: dx / l, dz: dz / l }; this.lit.push(q); this.ach("tree"); }
  erupt(x, z, quiet) { let y = height(x, z); for (let i = 0, s = 40; i < 90; i++) { let m = 0, bx = x, bz = z; for (let a = 0; a < 8; a++) { const X = x + Math.cos(a * 0.785) * s, Z = z + Math.sin(a * 0.785) * s, h = height(X, Z); if (h > y) { y = h; bx = X; bz = Z; m = 1; } } x = bx; z = bz; if (!m) { s /= 2; if (s < 5) break; } } if (y < 60) return false; if (!quiet) this.ach("volcano"); this.S.fx.erupt(V3(x, y, z)); return true; }
  click(ray, tool) {
    const S = this.S, fx = S.fx, g = this.ground(ray), far = g ? g.t : 1e9; let best = null, bt = far + 3;
    for (const o of this.vis) { const t = sphere(ray, o.g.position.clone().add(o.off), o.r); if (t !== null && t < bt) { bt = t; best = o; } }
    for (const o of this.objs.values()) { const t = o.test(ray); if (t !== null && t < bt) { bt = t; best = o; } }
    const fallback = () => { const d = 170 + R() * 160, l = Math.hypot(ray.direction.x, ray.direction.z), x = ray.origin.x + ray.direction.x / l * d, z = ray.origin.z + ray.direction.z / l * d; return V3(x, Math.max(0, height(x, z)), z); };
    if (tool !== "poke") {
      let p = best ? ray.at(bt, V3()) : g ? g.p : fallback(); p.y = Math.max(0, best && !best.off ? p.y : height(p.x, p.z)); if (best && best.hit && best.kind) best.hit(best);
      if (tool === "meteor") this.ach("meteor");
      if (best && !best.kind) p.y = Math.min(p.y, Math.max(0, height(p.x, p.z)) + 30);
      if (tool === "nuke") { const l = Math.hypot(p.x - S.cam.position.x, p.z - S.cam.position.z), D = Math.max(420, Math.min(l, 900)), hd = Math.hypot(ray.direction.x, ray.direction.z), x = S.cam.position.x + ray.direction.x / hd * D, z = S.cam.position.z + ray.direction.z / hd * D; p = V3(x, Math.max(0, height(x, z)), z); }
      fx.launch(tool, p); return;
    }
    const tr = this.treeAt(ray, bt);
    // fireflies, birds and bats
    for (const f of this.flies) { const p = V3(f.wx, f.gy, f.wz), t = p.clone().sub(ray.origin).dot(ray.direction); if (t > 1 && t < bt && ray.distanceToPoint(p) < 0.35 + t * 0.012) { f.flash = 1; fx.sparks(p, 16, 4, 0.05, [1, 0.8, 0.3]); f.vy = 5; return; } }
    for (const f of this.flocks) for (const b of f.b) if (ray.distanceToPoint(b.p) < 2.5 + b.p.distanceTo(ray.origin) * 0.02) { if (f.kind === "bats") this.ach("bats"); f.scared = 1; for (const q of f.b) q.v.set(q.v.x * 1.7 + (R() - 0.5) * 18, 9 + R() * 16, (R() - 0.5) * 24); return; }
    // wires and poles
    for (const o of this.poles.values()) {
      if (!o.skip && !o.t0) { const t = aabb(ray, o.x - 0.5, o.y, o.z - 0.5, o.x + 0.5, o.y + o.T + 0.3, o.z + 0.5) ?? aabb(ray, o.x - 1.4, o.y + o.T - 1, o.z - 0.3, o.x + 1.4, o.y + o.T, o.z + 0.3); if (t !== null && t < bt) { const l = Math.hypot(ray.direction.x, ray.direction.z); this.fell(o, ray.direction.x / l, ray.direction.z / l); return; } }
      const b = this.poles.get(o.i + 1); if (!b || b.skip || o.skip || o.t0 || b.t0 || o.cut !== undefined) continue;
      for (const d of [-1, 1]) for (let i = 0; i < 24; i++) { const u = (i + 0.5) / 24, p = this.ends(o, d).lerp(this.ends(b, d), u); p.y -= 6.4 * u * (1 - u); const t = p.distanceTo(ray.origin); if (t < bt && ray.distanceToPoint(p) < 0.25 + t * 0.008) { o.cut = u; this.ach("power"); fx.sparks(p, 46, 10, 0.08, [1, 0.85, 0.55]); fx.light(p, 12, [9, 8, 6], 0.5); this.rewire(o); return; } }
    }
    if (tr && (!best || tr.t < bt)) { this.burn(tr.q, S.cam.position); fx.sparks(ray.at(tr.t, V3()), 14, 6, 0.08 * fx.scaleAt(tr.q)); return; }
    if (best) { best.hit(best); return; }
    if (g) {
      const p = g.p;
      if (g.water) { fx.splash(p, 0.5 + g.t / 120); return; }
      if (p.y > 70 && g.t > 260 && this.erupt(p.x, p.z)) return;
      this.spook(p, 26);
      if (g.t < 75) { fx.grassFire(p); this.ach("grass"); fx.gust(p); for (let i = 0; i < 9; i++) fx.flame(p.x + (R() - 0.5) * 1.6, p.y + 0.5, p.z + (R() - 0.5) * 1.6, 1.1); fx.light(p, 7, [5, 2, 0.5], 0.8); for (const f of this.flies) { const dx = f.wx - p.x, dz = f.wz - p.z, l = Math.hypot(dx, dz) || 1; if (l < 16) { f.vx += dx / l * 9; f.vz += dz / l * 9; f.vy += 4; f.flash = 0.8; } } }
      else fx.dust(p, clamp(g.t / 90, 1, 6));
      return;
    }
    const d = ray.direction; if ((S.n < 0.9 && d.dot(U.uSun.value) > 0.996) || (S.n > 0.1 && d.dot(U.uMoon.value) > 0.9985)) { S.flare = 1; return; }
    this.ach("meteor"); fx.launch("meteor", fallback());   // empty sky: a meteor
  }
  blast(p, r) {
    const l = []; for (const q of this.S.land.trees.all()) if (!q.st) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < r) l.push([q, d]); }
    for (const [q, d] of l) this.burn(q, p, d * 0.006 + R() * 0.3);
    for (const o of this.objs.values()) o.blast(p, r);
    for (const o of this.poles.values()) if (Math.hypot(o.x - p.x, o.z - p.z) < r) { const w = Math.hypot(o.x - p.x, o.z - p.z) || 1; this.fell(o, (o.x - p.x) / w, (o.z - p.z) / w); }
    for (const o of this.vis) { if (o.kind === "balloon" && o.g.position.distanceTo(p) < r * 1.6 + 10) o.hit(o); if (o.kind === "ufo" && r > 200) o.flee = o.flee || 1; } this.spook(p, r * 3);
  }
  heal(p, r) {
    const S = this.S; for (const q of S.land.trees.all()) if (Math.hypot(q.x - p.x, q.z - p.z) < r) { q.st = null; q.new = S.t + R() * 0.8; }
    S.land.trees.dirty = true; S.fx.scorch.length = 0; S.healing = 4;
    // a few new trees come up in the clearing
    for (const [c, list] of S.land.trees.byChunk) if (Math.abs(-c * 100 - 50 - p.z) < 60) { for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = r * (0.45 + R() * 0.5), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = height(x, z); if (y > 1 && Math.abs(x - pathX(z)) > 13) list.push({ x, y: y - 0.2, z, s: 6 + R() * 5, rot: R() * 6, kind: 2, tint: 1, st: null, c, new: S.t + 0.3 + R() }); } break; }
    for (const o of this.objs.values()) if (flat(o.p, p) < r + (o.p.r || 0)) o.heal(p, r);
    for (const o of this.poles.values()) if (Math.hypot(o.x - p.x, o.z - p.z) < r) { o.t0 = o.flat = 0; o.cut = undefined; o.live = null; o.g.quaternion.identity(); this.rewire(o); }
  }
}
