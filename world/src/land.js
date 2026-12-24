// The ground, water, grass and trees. Everything is built a strip at a time where you are looking, and dropped once it's out of view.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { U, GLSL, lit, height, pathX, places, perlin, hash, rng, clamp, smooth, canvasTex, CELL } from "./core.js";
import { SKY } from "./sky.js";

/* ---------- ground ---------- */
const TERRAIN = {
  fPars: `
    float gRock, gSnow, gLava, gBurn;
    vec2 gp;`,
  fColor: `{
    vec3 gn = normalize(cross(dFdx(vWP), dFdy(vWP))); float up = abs(gn.y);
    gp = vWP.xz + vWP.y * vec2(.71, .53);
    vec4 n1 = texture2D(tNoise, gp / 210.0), n2 = texture2D(tNoise, gp / 37.0), n3 = texture2D(tNoise, gp / 6.3);
    float hgt = vWP.y;
    gRock = smoothstep(.80, .60, up + (n2.r - .5) * .35 + (n1.g - .5) * .12) ;
    gRock = max(gRock, smoothstep(150.0, 250.0, hgt + (n1.r - .5) * 150.0 + (n2.g - .5) * 50.0));
    gSnow = smoothstep(235.0, 320.0, hgt + (n1.g - .5) * 130.0 + (n2.r - .5) * 40.0) * smoothstep(.42, .62, up + (n2.g - .5) * .25);
    vec3 grass = mix(vec3(.050,.066,.022), vec3(.105,.100,.040), n1.r * .7 + n2.g * .4) * (.62 + .72 * n3.b);
    vec3 wood = mix(vec3(.026,.036,.016), vec3(.046,.050,.026), n2.r) * (.6 + .8 * n3.r);
    grass = mix(grass, wood, smoothstep(16.0, 44.0, hgt) * smoothstep(.4, .6, n1.b + .15));
    float strat = texture2D(tNoise, vec2(gp.x / 300.0, hgt / 34.0)).a;
    vec3 rock = mix(vec3(.085,.075,.075), vec3(.215,.190,.180), n2.a * .55 + strat * .45) * (.55 + .85 * n3.r);
    vec3 col = mix(grass, rock, gRock);
    col = mix(col, vec3(.62,.66,.76) * (.86 + .2 * n2.b), gSnow);
    float shore = smoothstep(1.7, .25, hgt + (n2.b - .5) * 1.2);
    col = mix(col, vec3(.060,.050,.040) * (.7 + .6 * n3.b), shore);
    for (int i = 0; i < 3; i++) if (uTown[i].z > 0.0) {                 // paved ground under a city
      float t = smoothstep(uTown[i].z * 1.12, uTown[i].z * .9, distance(vWP.xz, uTown[i].xy));
      col = mix(col, vec3(.045), t);
    }
    for (int i = 0; i < 3; i++) if (uLife[i].w > 0.0) {
      float t = smoothstep(uLife[i].z, uLife[i].z * .72, distance(vWP.xz, uLife[i].xy) + (n2.r - .5) * uLife[i].z * .5) * uLife[i].w;
      col = mix(col, vec3(.10,.33,.045) * (1.0 + 1.3 * uN) * (.7 + .6 * n3.b), t * (1.0 - gRock * .5));
    }
    gBurn = 0.0;
    for (int i = 0; i < 10; i++) if (uScorch[i].z > 0.0) gBurn = max(gBurn, smoothstep(uScorch[i].z, uScorch[i].z * .55, distance(vWP.xz, uScorch[i].xy) + (n2.g - .5) * uScorch[i].z * .55));
    col = mix(col, vec3(.010,.008,.007), gBurn * .93);
    diffuseColor.rgb = col;
  }`,
  fNormal: `{
    vec2 b = (texture2D(tNorm, gp / 190.0).xy - .5) * 3.4 * (gRock + gSnow * .5) + (texture2D(tNorm, gp / 41.0).xy - .5) * (.9 + 2.2 * gRock) * (1.0 - gSnow * .6);
    float near = smoothstep(420.0, 60.0, distance(vWP, cameraPosition));
    b += (texture2D(tNorm, gp / 7.5).xy - .5) * near * (1.0 + 1.3 * gRock);
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    wn = normalize(wn - vec3(b.x, 0.0, b.y) * 1.1);
    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  }`,
  fEmit: `{
    vec4 q = texture2D(tNoise, gp / 60.0), q2 = texture2D(tNoise, gp / 5.0);
    for (int i = 0; i < 4; i++) if (uLava[i].w > 0.0) {                  // lava runs down the gullies from the summit
      float d = distance(vWP.xz, uLava[i].xy) / uLava[i].z;
      float r = smoothstep(.72 + d * .22, .99, texture2D(tNoise, vec2(atan(vWP.z - uLava[i].y, vWP.x - uLava[i].x) * 1.1, d * .16 - uTime * .004)).a) * smoothstep(1.0, .25, d) + smoothstep(.16, .0, d);
      totalEmissiveRadiance += vec3(7.0, 1.5, .22) * r * uLava[i].w * (.6 + .6 * q2.r);
    }
    for (int i = 0; i < 10; i++) if (uScorch[i].w > 0.0) {               // embers in fresh craters
      float d = distance(vWP.xz, uScorch[i].xy) / uScorch[i].z;
      totalEmissiveRadiance += vec3(5.0, .95, .12) * smoothstep(.62, .95, q2.a) * smoothstep(.6, .1, d) * uScorch[i].w;
    }
    if (uShock.w > 0.0) { float d = abs(distance(vWP.xz, uShock.xy) - uShock.z); totalEmissiveRadiance += vec3(1.6,1.2,.8) * smoothstep(24.0, 0.0, d) * uShock.w; }
  }`,
};

export class Land {
  constructor(scene, Q) {
    this.scene = scene; this.Q = Q; this.chunks = new Map(); this.queue = [];
    this.mat = lit(new THREE.MeshLambertMaterial(), TERRAIN);
    // columns get wider away from the route
    const half = [0]; let x = 0;
    while (x < 1500) { x += x < 60 ? Q.step : Q.step + (x - 60) * Q.spread; half.push(x); }
    this.cols = [...half.slice(1).reverse().map(v => -v), ...half];
    this.trees = new Trees(scene, Q); this.grass = Q.grass ? new Grass(scene, Q) : null;
  }
  build(c, rows) {                                   // one 100 m strip of ground
    const L = 100, X = this.cols, nx = X.length, nz = rows + 1, z0 = -c * L, dz = -L / rows, H = new Float32Array((nx + 2) * (nz + 2)), W = nx + 2;
    const xs = [X[0] - 30, ...X, X[nx - 1] + 30];
    for (let j = 0; j < nz + 2; j++) { const z = z0 + (j - 1) * dz, p = pathX(z); for (let i = 0; i < W; i++) H[j * W + i] = height(p + xs[i], z); }
    const pos = new Float32Array(nx * (nz + 2) * 3), nor = new Float32Array(pos.length), idx = [];
    for (let j = -1; j <= nz; j++) {                 // first and last rows hang down to hide seams between detail levels
      const jj = clamp(j, 0, nz - 1), z = z0 + jj * dz, p = pathX(z), slope = (pathX(z + 1) - pathX(z - 1)) / 2;
      for (let i = 0; i < nx; i++) {
        const o = (jj + 1) * W + i + 1, k = ((j + 1) * nx + i) * 3;
        const gx = (H[o + 1] - H[o - 1]) / (xs[i + 2] - xs[i]), gz = (H[o + W] - H[o - W]) / (2 * dz) - gx * slope;
        const l = 1 / Math.hypot(gx, 1, gz);
        pos[k] = p + X[i]; pos[k + 1] = H[o] - (j !== jj ? 2 + Math.abs(X[i]) * 0.03 : 0); pos[k + 2] = z;
        nor[k] = -gx * l; nor[k + 1] = l; nor[k + 2] = -gz * l;
      }
    }
    for (let j = 0; j < nz + 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + nx; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.userData.rows = rows;
    return m;
  }
  update(S, all) {                                   // S.s: metres along the valley. S.ahead, S.behind: how much of the full distance is in view each way
    const mid = S.s / 100, cm = Math.floor(mid), c0 = cm - Math.max(1, Math.ceil(this.Q.far * S.behind)), c1 = cm + Math.max(1, Math.ceil((this.Q.far - 1) * S.ahead));
    const want = c => { const d = Math.abs(c + 0.5 - mid); return d < 4 ? this.Q.rows : d < 10 ? this.Q.rows >> 1 : Math.max(6, this.Q.rows >> 2); };
    for (const [c, m] of this.chunks) if (c < c0 - (S.free ? 3 : 0) || c > c1 + 4) { this.scene.remove(m); m.geometry.dispose(); this.chunks.delete(c); this.trees.drop(c); }
    let left = all ? 1e9 : 1;                         // at most one strip per frame, so nothing stutters
    for (let i = 0, end = Math.max(cm - c0, c1 - cm) * 2; i <= end && left; i++) {     // nearest first, alternating between the two directions
      const c = cm + (i % 2 ? (i + 1) / 2 : -i / 2); if (c < c0 || c > c1) continue;
      const m = this.chunks.get(c), r = want(c);
      if (m && m.userData.rows >= r) continue;
      if (m) { this.scene.remove(m); m.geometry.dispose(); }
      const n = this.build(c, r); this.scene.add(n); this.chunks.set(c, n); if (!m) this.trees.grow(c); left--;
    }
    if (this.grass) this.grass.update(S, all);
  }
}

/* ---------- water: one sheet at sea level that shows wherever the land dips below it ---------- */
export function makeWater(Q) {
  const geo = new THREE.PlaneGeometry(3200, 6400, 1, 1);
  const frag = "varying vec3 vWP; varying vec4 vUv4; uniform sampler2D tDiffuse; uniform float uMirror;\n" + GLSL + SKY + `
  void main() {
    vec3 V = vWP - cameraPosition; float D = length(V); V /= D;
    vec2 p = vWP.xz; float t = uTime;
    vec2 s = (texture2D(tNorm, p / 23.0 + vec2(t * .011, t * .007)).xy - .5) * .55 + (texture2D(tNorm, p / 9.0 - vec2(t * .021, -t * .013)).xy - .5) * .5 + (texture2D(tNorm, p / 2.7 + vec2(-t * .05, t * .04)).xy - .5) * .30 * smoothstep(160.0, 20.0, D);
    for (int i = 0; i < 6; i++) if (uRip[i].w > 0.0) {                    // rings from clicks
      vec2 q = p - uRip[i].xy; float d = length(q), e = uTime - uRip[i].z;
      if (e < 5.0) s += normalize(q + 1e-4) * sin((d - e * 7.0) * 1.7) * exp(-abs(d - e * 7.0) * .32) * exp(-e * .8) * uRip[i].w;
    }
    float calm = mix(1.0, .3, smoothstep(50.0, 700.0, D));
    vec3 N = normalize(vec3(s.x * .32 * calm, 1.0, s.y * .32 * calm));
    vec3 R = reflect(V, N); R.y = abs(R.y);
    vec3 rs;
    if (uMirror > .5) { vec4 uv = vUv4; uv.xy += N.xz * uv.w * .32; rs = texture2DProj(tDiffuse, uv).rgb; }
    else rs = skyFull(R, true);
    float F = .03 + .97 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
    vec3 deep = mix(vec3(.022,.020,.034), vec3(.003,.007,.016), uN);
    vec3 c = mix(deep, rs, clamp(F * 1.25, 0.0, 1.0));
    vec3 H = normalize(uKeyDir - V); c += uKey * pow(max(dot(N, H), 0.0), 420.0) * 7.0 + uKey * pow(max(dot(N, H), 0.0), 60.0) * .10;
    c += boomLight(vWP, vec3(0,1,0)) * .12;
    gl_FragColor = vec4(applyFog(c, vWP), 1.0);
  }`;
  const vert = "uniform mat4 textureMatrix; varying vec3 vWP; varying vec4 vUv4; void main(){ vec4 w = modelMatrix * vec4(position,1.); vWP = w.xyz; vUv4 = textureMatrix * vec4(position,1.); gl_Position = projectionMatrix * viewMatrix * w; }";
  const shader = { name: "water", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uMirror: { value: 1 } }, vertexShader: vert, fragmentShader: frag };
  const m = new Reflector(geo, { textureWidth: 512, textureHeight: 512, clipBias: 0.0, multisample: 0, shader });
  Object.assign(m.material.uniforms, U);
  const get = m.getReflectionCamera.bind(m); m.getReflectionCamera = c => { const r = get(c); r.layers.disable(1); return r; };                        // layer 1 (grass, sparks) is left out of reflections
  m.rotation.x = -Math.PI / 2; m.frustumCulled = false;
  const reflect = m.onBeforeRender;
  m.userData.mirror = on => { m.material.uniforms.uMirror.value = on ? 1 : 0; m.onBeforeRender = on ? reflect : () => {}; };
  m.userData.mirror(Q.mirror);
  return m;
}

/* ---------- grass ---------- */
class Grass {
  constructor(scene, Q) {
    this.scene = scene; this.Q = Q; this.tiles = new Map(); this.T = 18;
    // one tuft: several curved blades
    const B = 6, S = 3, pos = [], idx = [], r = rng(3);
    for (let b = 0; b < B; b++) {
      const a = r() * 6.28, ox = (r() - 0.5) * 0.5, oz = (r() - 0.5) * 0.5, h = 0.55 + r() * 0.5, w = 0.022 + r() * 0.016, lean = 0.12 + r() * 0.36, ca = Math.cos(a), sa = Math.sin(a), k0 = pos.length / 4;
      for (let s = 0; s <= S; s++) {
        const t = s / S, ww = w * (1 - t * t), y = h * t * (1 - 0.18 * lean * t), l = lean * t * t * h;
        pos.push(ox - sa * ww + ca * l, y, oz + ca * ww + sa * l, t, ox + sa * ww + ca * l, y, oz - ca * ww + sa * l, t);
        if (s < S) { const k = k0 + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    }
    this.base = { pos: new THREE.BufferAttribute(new Float32Array(pos), 4), idx };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uReach: { value: Q.reach } }, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 blade; attribute vec4 at; varying vec3 vWP; varying float vT; varying vec3 vC; uniform float uReach;
      uniform float uTime, uWind, uN; uniform sampler2D tNoise; uniform vec4 uGust[5], uScorch[10], uLife[3], uShock;
      void main() {
        float rnd = at.w, a = rnd * 6.2832 * 7.0, ca = cos(a), sa = sin(a);
        vec3 p = blade.xyz; p.xz = mat2(ca, sa, -sa, ca) * p.xz; vT = blade.w;
        float d = distance(at.xz, cameraPosition.xz), k = 1.0 - smoothstep(uReach * .62, uReach, d + fract(rnd * 13.0) * uReach * .25);
        float tall = .55 + 1.15 * texture2D(tNoise, at.xz / 45.0).r + fract(rnd * 31.0) * .5;
        vC = mix(vec3(.052,.070,.022), vec3(.135,.118,.045), texture2D(tNoise, at.xz / 60.0).g * .8 + fract(rnd * 17.0) * .35);
        float life = 0.0;
        for (int i = 0; i < 3; i++) if (uLife[i].w > 0.0) life = max(life, smoothstep(uLife[i].z, uLife[i].z * .8, distance(at.xz, uLife[i].xy)) * uLife[i].w);
        vC = mix(vC, vec3(.10,.30,.045) * (1.0 + .25 * uN), life); tall *= 1.0 + life * .35;
        float f = fract(rnd * 97.0); if (life > .3 && f > .72) { vC = mix(vC, f > .92 ? vec3(1.3,.95,.12) : f > .82 ? vec3(1.2,.22,.45) : vec3(.95,.92,1.1), smoothstep(.62, .80, vT)); tall *= 1.12; }
        for (int i = 0; i < 10; i++) if (uScorch[i].z > 0.0) { float b = smoothstep(uScorch[i].z * 1.02, uScorch[i].z * .75, distance(at.xz, uScorch[i].xy)); vC *= 1.0 - b * .94; tall *= 1.0 - b * .8; }
        p *= tall * k; p.xz *= 1.25;
        vec3 w = at.xyz + p;
        float g = texture2D(tNoise, at.xz / 70.0 - vec2(uTime * .035, uTime * .012)).r;
        vec2 bend = vec2(.8, .35) * (g * 1.1 + uWind * .25 + .12 * sin(uTime * 2.6 + rnd * 40.0));
        for (int i = 0; i < 5; i++) if (uGust[i].w > 0.0) { vec2 q = at.xz - uGust[i].xy; float l = length(q); bend += normalize(q + 1e-4) * exp(-pow((l - uGust[i].z) / 5.0, 2.0)) * uGust[i].w * 2.4; }
        if (uShock.w > 0.0) { vec2 q = at.xz - uShock.xy; bend += normalize(q) * smoothstep(60.0, 0.0, abs(length(q) - uShock.z)) * 3.0; }
        float m = vT * vT * tall * .42; w.xz += bend * m; w.y -= dot(bend, bend) * m * .22;
        vWP = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
      fragmentShader: "varying vec3 vWP; varying float vT; varying vec3 vC;\n" + GLSL + `void main(){
        vec3 V = normalize(vWP - cameraPosition);
        float back = pow(max(dot(V, uKeyDir), 0.0), 4.0);
        float ao = mix(.18, 1.0, vT);
        vec3 c = vC * ao * (uAmb * 1.15 + uKey * (.16 + max(uKeyDir.y, 0.0) * .5 + back * 1.5 * vT)) + vC * boomLight(vWP, vec3(0,1,0)) * ao;
        gl_FragColor = vec4(applyFog(c, vWP), 1.0); }`,
    });
  }
  tile(tx, tz) {
    const T = this.T, n = Math.round(this.Q.grass * T * T), at = new Float32Array(n * 4), r = rng(tx * 9176 + tz * 131); let k = 0;
    const N = 6, G = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) G.push(height((tx + i / N) * T, (tz + j / N) * T));
    const spots = places(Math.floor(-tz * T / CELL)).concat(places(Math.floor(-(tz + 1) * T / CELL))).filter(p => p.type === "cottage" || p.type === "windmill");
    for (let i = 0; i < n; i++) {
      const u = r() * N, v = r() * N, iu = Math.min(N - 1, u | 0), iv = Math.min(N - 1, v | 0), fu = u - iu, fv = v - iv, o = iv * (N + 1) + iu;
      const y = (G[o] * (1 - fu) + G[o + 1] * fu) * (1 - fv) + (G[o + N + 1] * (1 - fu) + G[o + N + 2] * fu) * fv;
      if (y < 0.35) continue;
      const x = (tx + u / N) * T, z = (tz + v / N) * T;
      if (spots.some(p => Math.hypot(x - p.x, z - p.z) < 6.4)) continue;
      at[k++] = x; at[k++] = y - 0.04; at[k++] = z; at[k++] = r();
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("blade", this.base.pos); g.setAttribute("position", this.base.pos); g.setIndex(this.base.idx);
    g.setAttribute("at", new THREE.InstancedBufferAttribute(at.slice(0, k), 4)); g.instanceCount = k / 4;
    const my = G.reduce((a, b) => a + b) / G.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3((tx + 0.5) * T, my, (tz + 0.5) * T), T * 1.1);
    const m = new THREE.Mesh(g, this.mat); m.layers.set(1); return m;
  }
  update(S, all) {
    const T = this.T, R = this.Q.reach, { x, z, f } = S; let left = all ? 1e9 : 2;
    for (const [k, m] of this.tiles) if (Math.hypot(m.userData.x - x, m.userData.z - z) > R + T * 2.6) { this.scene.remove(m); m.geometry.dispose(); this.tiles.delete(k); }
    if (left < 9 && this.full && Math.hypot(x - this.full[0], z - this.full[1]) < 3) return;      // nothing new to plant since last time
    const want = [];
    for (let tz = Math.floor((z - R) / T); tz * T < z + R; tz++) for (let tx = Math.floor((x - R) / T); tx * T < x + R; tx++) {
      const dx = (tx + 0.5) * T - x, dz = (tz + 0.5) * T - z, d = Math.hypot(dx, dz);
      if (d < R + T * 0.8 && !this.tiles.has(tx + "," + tz)) want.push([d - (dx * f.x + dz * f.z) * 0.8, tx, tz]);    // in front of you before behind you
    }
    want.sort((a, b) => a[0] - b[0]); this.full = want.length <= left ? [x, z] : null;
    for (const [, tx, tz] of want.slice(0, left)) { const m = this.tile(tx, tz); m.userData.x = (tx + 0.5) * T; m.userData.z = (tz + 0.5) * T; this.scene.add(m); this.tiles.set(tx + "," + tz, m); }
  }
}

/* ---------- trees: full models near you, flat pictures of the same models far away ---------- */
const needleTex = () => canvasTex(256, 256, (c, w, h) => {
  const r = rng(12); c.lineCap = "round";
  const twig = (x0, y0, x1, y1, len, wd) => {
    c.strokeStyle = "#3a2a1c"; c.lineWidth = wd; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    const n = Math.hypot(x1 - x0, y1 - y0) / 2.1, a = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, b = a + s * (0.75 + r() * 0.5), l = len * (0.7 + r() * 0.5) * (1 - t * 0.45), g = 70 + r() * 70;
      c.strokeStyle = `rgb(${g * 0.55},${g},${g * 0.5})`; c.lineWidth = 1.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke();
    }
  };
  twig(w / 2, h, w / 2, 14, 17, 5);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = h - 18 - i * 24, l = (1 - i / 10.5) * 104 + 8; twig(w / 2, y, w / 2 + s * l, y - l * 0.62, 14, 2.4); }
});
const leafTex = () => canvasTex(256, 256, (c, w, h) => {
  const r = rng(5);
  for (let i = 0; i < 230; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 104, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d, g = 66 + r() * 80;
    c.save(); c.translate(x, y); c.rotate(r() * 6.28); c.fillStyle = `rgb(${g * 0.78},${g},${g * 0.38})`;
    c.beginPath(); c.moveTo(-12, 0); c.quadraticCurveTo(0, -8, 12, 0); c.quadraticCurveTo(0, 8, -12, 0); c.fill(); c.restore();
  }
});
// a flat card; `n` is the direction the light should think it faces
function card(w, h, m, n) {
  const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); g.applyMatrix4(m);
  const p = g.attributes.position, q = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); n(v); q.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
const M = () => new THREE.Matrix4();
function conifer(seed, thin) {                       // about 1 unit tall
  const r = rng(seed), cards = [], up = v => { const l = Math.hypot(v.x, v.z) || 1; v.set(v.x / l * 0.8, 0.55, v.z / l * 0.8).normalize(); };
  const levels = 21;
  for (let i = 0; i < levels; i++) {                 // ragged whorls, no two the same length
    const t = i / (levels - 1), y = 0.09 + t * 0.845 + (r() - 0.5) * 0.02, R = ((1 - t) ** 0.9 * 0.195 * thin + 0.034) * (0.78 + r() * 0.4), n = Math.round(7 - t * 2);
    for (let k = 0; k < n; k++) {
      const a = (k + r() * 0.9) / n * 6.283 + i * 2.1, L = R * (0.62 + r() * 0.62), droop = 1.92 + r() * 0.3 - t * 0.95;
      const at = d => M().makeRotationY(a + d).multiply(M().makeTranslation(0, y + (r() - 0.5) * 0.02, 0)).multiply(M().makeRotationX(droop - d * 0.3));
      cards.push(card(L * 0.86, L * 1.15, at(0).multiply(M().makeRotationY((r() - 0.5) * 0.9)), up));
      if (i < 17) cards.push(card(L * 0.62, L * 1.02, at(0.3).multiply(M().makeRotationY(1.35)), up));
    }
  }
  for (let k = 0; k < 2; k++) cards.push(card(0.026, 0.085, M().makeRotationY(k * 1.57).multiply(M().makeTranslation(0, 0.92, 0)), up));
  const trunk = new THREE.CylinderGeometry(0.004, 0.016, 0.93, 6, 1); trunk.translate(0, 0.455, 0);
  return [mergeGeometries(cards), trunk];
}
function broadleaf(seed) {
  const r = rng(seed), cards = [], blobs = [[0, 0.68, 0, 0.25], [0.05, 0.84, 0.03, 0.15]], limbs = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + r(), d = 0.15 + r() * 0.13; blobs.push([Math.cos(a) * d, 0.42 + r() * 0.36, Math.sin(a) * d, 0.13 + r() * 0.10]); }
  const t = new THREE.CylinderGeometry(0.014, 0.034, 0.5, 7, 1); t.translate(0, 0.25, 0); limbs.push(t);
  for (const [x, y, z, R] of blobs) {
    const from = new THREE.Vector3(0, 0.28 + r() * 0.12, 0), to = new THREE.Vector3(x, y, z), len = from.distanceTo(to), l = new THREE.CylinderGeometry(0.004, 0.012, len, 5, 1);
    l.translate(0, len / 2, 0); l.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())); l.translate(from.x, from.y, from.z); limbs.push(l);
    const n = Math.round(R * 110);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - u * u), d = R * (0.55 + r() * 0.45), s = 0.085 + r() * 0.06;
      const m = M().makeTranslation(x + Math.cos(a) * q * d, y + u * d * 0.95, z + Math.sin(a) * q * d).multiply(M().makeRotationFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6))).multiply(M().makeTranslation(0, -s, 0));
      cards.push(card(s * 2, s * 2, m, v => { v.set(v.x, (v.y - 0.56) * 1.3 + 0.08, v.z).normalize(); }));
    }
  }
  return [mergeGeometries(cards), mergeGeometries(limbs)];
}
const SWAY = `{ vec3 w0 = (instanceMatrix * vec4(0.,0.,0.,1.)).xyz; float sw = sin(uTime * 1.1 + w0.x * .2 + w0.z * .13) * .5 + sin(uTime * 2.3 + w0.x) * .2 + uWind; float yy = transformed.y * transformed.y; transformed.x += sw * .011 * yy; transformed.z += sw * .006 * yy; }`;

class Trees {
  constructor(scene, Q) {
    this.scene = scene; this.Q = Q; this.byChunk = new Map(); this.dirty = true; this.last = -1; this.list = [];
    const nt = needleTex(), lt = leafTex(), bark = new THREE.MeshLambertMaterial({ color: "#2c2119" }); lit(bark, { vPars: "uniform float uTime, uWind;", vMain: SWAY });
    const leaf = (map, tint) => lit(new THREE.MeshLambertMaterial({ map, alphaTest: 0.38, side: THREE.DoubleSide, color: tint }), {
      vPars: "uniform float uTime, uWind;", vMain: SWAY, oneSided: true,
      fEmit: "{ vec3 V = normalize(vWP - cameraPosition); totalEmissiveRadiance += diffuseColor.rgb * uKey * pow(max(dot(V, uKeyDir), 0.0), 5.0) * .55; }",   // light through the leaves
    });
    const lm = [leaf(nt, "#a8b19a"), leaf(nt, "#93a89e"), leaf(lt, "#b3ab80")];
    const geo = [conifer(1, 1), conifer(8, 0.78), broadleaf(4)];
    this.kinds = geo.map((g, i) => {
      const near = g.map((q, j) => { const m = new THREE.InstancedMesh(q, j ? bark : lm[i], Q.nearTrees); m.castShadow = true; m.receiveShadow = !j; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(m); return m; });
      return { geo: g, leaf: lm[i], bark, near, far: null };
    });
  }
  snapshot(renderer) {                               // photograph each model once for the distance
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.36, 0.36, 1.03, -0.02, -2, 2), clear = renderer.getClearColor(new THREE.Color()).clone(), ca = renderer.getClearAlpha();
    for (const k of this.kinds) {
      const rt = new THREE.WebGLRenderTarget(144, 210, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace, type: THREE.HalfFloatType });
      sc.clear();
      const a = new THREE.Mesh(k.geo[0], new THREE.MeshBasicMaterial({ map: k.leaf.map, color: k.leaf.color, alphaTest: 0.35, side: THREE.DoubleSide }));
      a.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace("void main() {", "varying float vS; void main() { vS = .45 + .75 * clamp(normal.y * .6 + length(position.xz) * 2.2, 0., 1.);"); s.fragmentShader = s.fragmentShader.replace("void main() {", "varying float vS; void main() {").replace("#include <opaque_fragment>", "outgoingLight *= vS;\n#include <opaque_fragment>"); };
      sc.add(a, new THREE.Mesh(k.geo[1], new THREE.MeshBasicMaterial({ color: "#2c2119" })));
      renderer.setRenderTarget(rt); renderer.setClearColor(0x0a0e08, 0); renderer.clear(); renderer.render(sc, cam);
      const q = [0, Math.PI / 2].map(r => { const g = new THREE.PlaneGeometry(0.72, 1.05); g.translate(0, 0.505, 0); g.rotateY(r); return g; }), g = mergeGeometries(q), p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i) * 2.4, 0.55, p.getZ(i) * 2.4 + 0.12).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
      const mat = lit(new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.32, side: THREE.DoubleSide }), { oneSided: true });
      k.far = new THREE.InstancedMesh(g, mat, this.Q.farTrees); k.far.frustumCulled = false; k.far.count = 0; k.far.setColorAt(0, new THREE.Color(1, 1, 1)); this.scene.add(k.far);
    }
    renderer.setRenderTarget(null); renderer.setClearColor(clear, ca); this.dirty = true;
  }
  grow(c) {
    const out = [], r = rng(c * 577 + 3), z0 = -c * 100, spots = [-1, 0, 1].flatMap(i => places(Math.floor(c * 100 / CELL) + i)).filter(p => p.type !== "lake");
    for (let i = 0; i < this.Q.trees; i++) {
      const u = r(), side = r() < 0.5 ? -1 : 1, d = side * (17 + 560 * Math.pow(u, 1.45)), z = z0 - r() * 100, x = pathX(z) + d, a = Math.abs(d);
      const wood = perlin(x * 0.011 + 70, z * 0.011) + 0.10 + smooth(70, 230, a) * 0.34;
      const q = r(), k1 = r(), k2 = r(), k3 = r();
      if (q > wood * 2.6) continue;
      const y = height(x, z); if (y < 1.1 || y > 215 + k2 * 60) continue;
      if (Math.abs(height(x + 3, z) - y) > 3.4) continue;
      if (spots.some(p => p.type === "viaduct" ? Math.abs(z - p.z) < 12 && a < 130 : Math.hypot(x - p.x, z - p.z) < p.r + (p.type === "city" ? 4 : 2))) continue;
      const kind = a < 120 && k1 < 0.42 ? 2 : k1 < 0.72 ? 0 : 1;
      out.push({ x, y: y - 0.25, z, s: (kind === 2 ? 8 + k2 * 6 : 10 + k2 * k2 * 15) * (a < 40 ? 0.8 : 1), rot: k3 * 6.28, kind, tint: 0.72 + k3 * 0.5, st: null, c });
    }
    this.byChunk.set(c, out); this.dirty = true;
  }
  drop(c) { this.byChunk.delete(c); this.dirty = true; }
  *all() { for (const l of this.byChunk.values()) yield* l; }
  update(t, cam, active, view) {
    if (!this.kinds[0].far || (!this.dirty && !active && t - this.last < 0.35)) return;
    this.last = t; this.dirty = false;
    const R2 = this.Q.nearDist ** 2, n = [0, 0, 0], f = [0, 0, 0], m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), ax = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    for (const o of this.all()) {
      const dx = o.x - cam.x, dz = o.z - cam.z, d2 = dx * dx + dz * dz;
      if (dx * view.x + dz * view.z < 0.2 * Math.sqrt(d2) - 30 || d2 < 36) continue;      // out of view, or about to brush the camera
      const near = d2 < R2 && n[o.kind] < this.Q.nearTrees, K = this.kinds[o.kind];
      if (!near && f[o.kind] >= this.Q.farTrees) continue;
      q.setFromAxisAngle(Y, o.rot); col.setScalar(o.tint); let s = o.s;
      if (o.st) {                                     // on fire: blackens, then goes over
        const e = t - o.st.t0, b = clamp(e / 2.4); col.setScalar(lerpTo(o.tint, 0.035, b));
        if (e > 0.2 && e < 1.6) col.r += 0.8 * Math.sin(e * 9) ** 2 * (1 - e / 1.6);
        const fall = clamp((e - 2) / 1.5) ** 2 * 1.42; ax.set(-o.st.dz, 0, o.st.dx).normalize(); q2.setFromAxisAngle(ax, -fall); q.premultiply(q2);
        if (e > 9) s *= 1 - clamp((e - 9) / 6) * 0.7;
      } else if (o.new) { const e = t - o.new; s *= clamp(e / 1.4) * (1 + 0.12 * Math.sin(clamp(e / 1.8) * 3.14)); col.set(1.1, 1.75, 0.85); }
      m.compose(p.set(o.x, o.y, o.z), q, sc.setScalar(s));
      const i = near ? n[o.kind]++ : f[o.kind]++;
      if (near) for (const g of K.near) { g.setMatrixAt(i, m); g.setColorAt(i, col); } else { K.far.setMatrixAt(i, m); K.far.setColorAt(i, col); }
    }
    this.kinds.forEach((K, i) => { for (const g of [...K.near, K.far]) { g.count = g === K.far ? f[i] : n[i]; for (const a of [g.instanceMatrix, g.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, g.count * a.itemSize); a.needsUpdate = true; } } });
  }
}
const lerpTo = (a, b, k) => a + (b - a) * k;
