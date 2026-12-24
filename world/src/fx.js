// Fire, smoke, sparks, rubble, everything that falls out of the sky, and the marks it leaves.
import * as THREE from "three";
import { arms } from "./arms.js";
import { U, GLSL, lit, height, pathX, mark, clamp, smooth, lerp } from "./core.js";

const R = Math.random, MAX = 3200, SMOKE = 0, FIRE = 1, SPARK = 2, GLOW = 3;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export class Fx {
  constructor(S) {
    this.S = S; this.parts = []; this.fires = []; this.shells = []; this.booms = []; this.nukes = []; this.lava = []; this.gusts = []; this.lives = []; this.scorch = []; this.shock = null; this.burning = 0; this.later = [];
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.setIndex(q.index); g.setAttribute("position", q.attributes.position);
    this.at = ["pA", "pB", "pC", "pD"].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    this.geo = g; g.instanceCount = 0;
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      vertexShader: `attribute vec4 pA, pB, pC, pD; varying vec2 vQ; varying vec4 vB, vC2; varying vec3 vWP; varying float vH; varying vec3 vR, vU;
      void main(){ vQ = position.xy * 2.; vB = pB; vC2 = pC; vWP = pA.xyz; vH = pD.w;
        vec4 mv = viewMatrix * vec4(pA.xyz, 1.); vec2 p = position.xy * pA.w; vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        if (pC.x > 1.5 && pC.x < 2.5) { vec2 v = (mat3(viewMatrix) * pD.xyz).xy; float l = length(v); vec2 a = l > .01 ? v / l : vec2(0.,1.); p = a * position.y * (pA.w + l * .045) + vec2(-a.y, a.x) * position.x * pA.w; }
        else { float c = cos(pC.y), s = sin(pC.y); p = mat2(c, s, -s, c) * p; vec3 r = vR * c + vU * s; vU = vU * c - vR * s; vR = r; }
        mv.xy += p; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: "varying vec2 vQ; varying vec4 vB, vC2; varying vec3 vWP; varying float vH; varying vec3 vR, vU;\n" + GLSL + `
      void main(){
        float r = length(vQ), ty = vC2.x, life = vC2.z; if (r > 1.) discard;
        vec2 uv = vQ * .16 + vec2(vC2.w * 7.1, vC2.w * 3.7);
        vec4 n = texture2D(tNoise, uv), n2 = texture2D(tNoise, uv * 2.6 + .31);
        float dist = distance(vWP, cameraPosition), air = exp(-pow(dist / 2600., 1.35)), nearF = smoothstep(.6, 5., dist);
        if (ty < .5) {                                                    // smoke: a bumpy ball lit by sun or moon
          float body = 1. - r * r, d = body * 1.25 + (n.r - .5) * 1.5 + (n2.g - .5) * .7 - .16;
          float a = smoothstep(0., .62, d) * vB.a * smoothstep(1., .72, r) * nearF;
          vec3 N = normalize(vec3(vQ * .9 + (vec2(n.r, n.g) - .5) * 1.5, sqrt(max(.04, 1. - r * r))));
          vec3 wn = normalize(vR * N.x + vU * N.y + normalize(cameraPosition - vWP) * N.z);
          float w = max(dot(wn, uKeyDir) * .6 + .4, 0.);
          vec3 c = vB.rgb * (uAmb * (1.1 + .7 * wn.y) + uKey * w * 1.1 + boomLight(vWP, wn) * .8);
          float ht = vH * smoothstep(.15, .85, n2.r * .8 + (1. - (wn.y * .5 + .5)) * .7);
          c += mix(vec3(1.5,.16,.02), vec3(2.6,.95,.20), smoothstep(.35,.9,ht)) * ht * ht * 1.5;
          c = applyFog(c, vWP); gl_FragColor = vec4(c * a, a);
        } else if (ty < 1.5) {                                            // fire: eats itself away as it ages
          float f = (1. - r) * 1.5 + (n.r - .5) * 1.9 + (n2.g - .5) * 1.0 - life * 1.15 + .12;
          float k = smoothstep(0., .75, f); vec3 c = mix(vec3(.75,.07,.008), vec3(1.55,.42,.05), smoothstep(.1,.6,k)); c = mix(c, vec3(2.5,1.25,.36), smoothstep(.55, 1., k) * (1. - life));
          gl_FragColor = vec4(c * vB.rgb * k * vB.a * air * nearF, k * .35 * vB.a * nearF);
        } else if (ty < 2.5) { float k = smoothstep(1., .0, r); gl_FragColor = vec4(vB.rgb * k * k * vB.a * air * 3., 0.); }
        else { float k = exp(-r * r * 4.5) * (1. - r); gl_FragColor = vec4(vB.rgb * k * vB.a * air * nearF, 0.); }
      }`,
    }));
    m.frustumCulled = false; m.renderOrder = 5; m.layers.set(1); S.scene.add(m);
    // rubble
    this.N = 220; this.rub = []; this.rm = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), lit(new THREE.MeshLambertMaterial({ color: "#8a817c" })), this.N);
    this.rm.castShadow = true; this.rm.frustumCulled = false; this.rm.count = 0; this.rm.setColorAt(0, new THREE.Color()); S.scene.add(this.rm);
    this.models = arms(m => lit(m));
  }
  add(ty, x, y, z, o) {
    if (this.parts.length > MAX - 420) this.parts.splice(0, 60);
    const p = { ty, x, y, z, vx: 0, vy: 0, vz: 0, t: -(o.wait || 0), life: 1, s0: 1, s1: 1, r: 1, g: 1, b: 1, a: 1, rot: R() * 6.28, spin: (R() - 0.5) * 0.7, seed: R(), grav: 0, drag: 0, heat: 0, ...o };
    this.parts.push(p); return p;
  }
  // n particles thrown outwards at `v` m/s (up = extra lift)
  spray(ty, p, n, v, o, up = 0, jit = 0) {
    for (let i = 0; i < n; i++) {
      const u = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u), k = v * (0.35 + R() * 0.75);
      const oo = typeof o === "function" ? o(i) : o;
      this.add(ty, p.x + (R() - 0.5) * jit, p.y + (R() - 0.5) * jit * 0.5, p.z + (R() - 0.5) * jit, { vx: Math.cos(a) * q * k, vy: (up ? Math.abs(u) : u) * k + up * R(), vz: Math.sin(a) * q * k, ...oo });
    }
  }
  sparks(p, n = 14, v = 9, s = 0.12, c = [1, 0.62, 0.22]) { this.spray(SPARK, p, n, v, () => ({ life: 0.5 + R() * 0.8, s0: s, s1: s * 0.4, r: c[0], g: c[1], b: c[2], grav: 12, drag: 0.4 }), v * 0.5); }
  smoke(p, n, s, o = {}) { this.spray(SMOKE, p, n, s * 0.9, () => ({ life: 2.2 + R() * 2, s0: s * 0.8, s1: s * 3, r: 0.13, g: 0.11, b: 0.115, a: 0.62, grav: -0.5 * s, drag: 1.1, ...o }), s * 0.8, s); }
  dust(p, s = 1) { this.spray(SMOKE, p, 8, s * 2, () => ({ life: 1.2 + R(), s0: s * 0.5, s1: s * 2.6, r: 0.36, g: 0.30, b: 0.26, a: 0.30, drag: 1.5, grav: -0.3 }), s); }
  flame(x, y, z, s) { this.add(FIRE, x, y, z, { vy: s * (1.4 + R() * 1.4), vx: 0.4 * s, life: 0.55 + R() * 0.45, s0: s * 1.1, s1: s * 0.5, spin: 0.5 }); }
  light(p, r, c, dur = 0.8) { const i = this.booms.length < 6 ? this.booms.length : (this.booms.shift(), 5); this.booms.push({ p: { x: p.x, y: p.y, z: p.z }, r, c, t: 0, dur }); }
  rubble(p, n, k, tint = 0.5, vx = 0, vz = 0) { for (let i = 0; i < n; i++) { if (this.rub.length >= this.N) this.rub.shift(); const a = R() * 6.28, v = (3 + R() * 11) * Math.sqrt(k); this.rub.push({ x: p.x, y: p.y + 0.3 * k, z: p.z, vx: Math.cos(a) * v * 0.7 + vx, vy: v * (0.5 + R()), vz: Math.sin(a) * v * 0.7 + vz, s: k * (0.12 + R() * R() * 0.8), rx: R() * 6, ry: R() * 6, w: (R() - 0.5) * 14, t: 0, c: tint * (0.6 + R() * 0.7) }); } }
  near(p) { return Math.hypot(p.x - this.S.cam.position.x, p.y - this.S.cam.position.y, p.z - this.S.cam.position.z); }
  scaleAt(p) { return clamp(this.near(p) / 75, 0.8, 7); }     // far-off hits are bigger, so they still read

  explode(p, k = 1, quiet) {
    const q = V3(p.x, p.y + 0.5 * k, p.z);
    if (this.S.onBlast) { const c = q.clone().project(this.S.cam); this.S.onBlast((c.x + 1) / 2, (1 - c.y) / 2, clamp(k * 60 / (20 + this.near(p)), 0, 1.5)); }
    this.S.shake = Math.max(this.S.shake, clamp(1.1 * Math.sqrt(k) * 40 / (30 + this.near(p)), 0, 1.5));
    const dim = clamp(this.near(p) / (55 * k), 0.16, 1);      // right in front of you it would fill the screen with white
    this.light(q, 13 * k, [34 * dim, 14 * dim, 4.5 * dim], 0.9);
    this.add(GLOW, q.x, q.y, q.z, { life: 0.35, s0: 20 * k * dim, s1: 30 * k * dim, r: 1.7 * dim, g: 0.75 * dim, b: 0.26 * dim });
    this.spray(FIRE, q, quiet ? 9 : 20, 6 * k, () => ({ life: 0.5 + R() * 0.7, s0: 2.2 * k, s1: 5.6 * k, drag: 3, grav: -2 * k, wait: R() * 0.08 }), 4 * k, k);
    this.spray(SMOKE, q, quiet ? 6 : 15, 4.6 * k, () => ({ life: 2.6 + R() * 2.6, s0: 1.8 * k, s1: 7.5 * k, r: 0.10, g: 0.085, b: 0.085, a: 0.80, drag: 1.9, grav: -1.1 * k, heat: 0.95, wait: 0.05 + R() * 0.25 }), 4.5 * k, 1.5 * k);
    this.sparks(q, quiet ? 12 : 34, 15 * Math.sqrt(k) * 1.2, 0.13 * Math.sqrt(k) + 0.02);
    this.rubble(q, quiet ? 5 : 14, k, 0.35);
  }
  burst(p, k) {                                      // explosion plus what it does to the ground
    this.explode(p, k);
    const water = height(p.x, p.z) < 0;
    if (water) { this.splash(p, k); return; }
    this.scorch.push({ v: mark("uScorch", p.x, p.z, 5.5 * k, 1), t: 0 }); this.gust(p, 1);
    this.spray(SMOKE, p, 14, 9 * k, () => ({ life: 1.6 + R(), s0: k, s1: 5 * k, r: 0.30, g: 0.25, b: 0.22, a: 0.34, drag: 2.6, vy: 0.6 * k }), 0, k);
  }
  splash(p, k = 1) {
    mark("uRip", p.x, p.z, this.S.t, clamp(0.35 + k * 0.5, 0, 1.6));
    const q = V3(p.x, 0.1, p.z);
    this.spray(SPARK, q, 18 * Math.min(3, k) | 0, 5 * Math.sqrt(k), () => ({ life: 0.7 + R() * 0.5, s0: 0.10 * k ** 0.5, s1: 0.03, r: 0.30, g: 0.36, b: 0.46, a: 0.6, grav: 10 }), 6 * Math.sqrt(k));
    this.spray(SMOKE, q, 6, 2 * k, () => ({ life: 1.1, s0: 0.6 * k, s1: 2.2 * k, r: 0.75, g: 0.8, b: 0.9, a: 0.26, drag: 2, grav: 2 }), 5 * k);
  }
  gust(p, w = 1) { this.gusts.push({ v: mark("uGust", p.x, p.z, 0, w), t: 0, w }); }
  grassFire(p, k = 1, wait = 0) { this.fires.push({ x: p.x, z: p.z, t: -wait, k, v: null }); if (this.fires.length > 9) this.fires.shift(); }

  /* ---------- weapons ---------- */
  launch(kind, p) {
    const c = this.S.cam.position, m = this.models[kind](), to = V3(p.x, Math.max(p.y, 0), p.z), d = this.near(p), k = this.scaleAt(p);
    let from, dur;
    if (kind === "missile") { const side = R() < 0.5 ? -1 : 1, q = this.S.cam.quaternion; from = V3(side * 9, -5, -4).applyQuaternion(q).add(c); dur = 0.75 + d / 420; }
    else if (kind === "meteor") { from = to.clone().add(V3((R() < 0.5 ? -1 : 1) * d * 0.55 + 30, d * 0.75 + 70, -d * 0.5 - 40)); dur = 1.0; }
    else if (kind === "nuke") { from = to.clone().add(V3(0, d * 0.42 + 40, 0)); dur = 2.6; }
    else { from = to.clone().add(V3(0, d * 0.45 + 22, 0)); dur = 1.05; }
    m.scale.setScalar({ meteor: 1.3 * k, missile: clamp(d / 45, 0.8, 5), bomb: 1.1 * k, life: 1.1 * k, nuke: 1.5 * k }[kind]);
    m.position.copy(from); this.S.scene.add(m);
    this.shells.push({ kind, m, from, to, t: 0, dur, k, mid: from.clone().lerp(to, 0.45).add(V3(0, 14 + d * 0.16, 0)), prev: from.clone() });
  }
  land(s) {
    const { kind, to, k } = s, T = this.things;
    if (kind === "meteor") { this.burst(to, 1.25 * k); T.blast(to, 9 * k); }
    if (kind === "missile") { this.burst(to, 1.05 * k); T.blast(to, 8 * k); }
    if (kind === "bomb") { this.burst(to, 1.9 * k); T.blast(to, 15 * k); this.grassFire(to, 1.3 * Math.min(k, 3), 0.3); }
    if (kind === "life") this.rewild(to, k);
    if (kind === "nuke") this.nuke(to);
  }
  rewild(p, k) {
    const r = 25 * Math.min(k, 4); T_ACH(this.S, "life");
    this.light(p, 26 * k, [1.6, 8, 2], 2.2); this.add(GLOW, p.x, p.y + 2, p.z, { life: 0.7, s0: 14 * k, s1: 46 * k, r: 0.6, g: 3.2, b: 0.8 });
    this.lives.push({ v: mark("uLife", p.x, p.z, 1, 1), r, t: 0, x: p.x, z: p.z });
    for (const s of U.uScorch.value) if (s.z && Math.hypot(s.x - p.x, s.y - p.z) < r) s.set(0, 0, 0, 0);
    this.fires = this.fires.filter(f => Math.hypot(f.x - p.x, f.z - p.z) > r);
    this.spray(SPARK, V3(p.x, p.y + 1, p.z), 70, 9 * Math.sqrt(k), () => ({ life: 1.4 + R() * 1.6, s0: 0.17 * k ** 0.6, s1: 0.04, ...(R() < 0.6 ? { r: 0.3, g: 1, b: 0.35 } : { r: 1, g: 0.85, b: 0.4 }), grav: 1.5, drag: 1.4 }), 8 * Math.sqrt(k));
    this.gust(p, 1); this.things.heal(p, r);
  }
  nuke(p) {
    const S = this.S, d = this.near(p), R0 = d * 0.95; T_ACH(S, "nuke");
    S.flash = 1.5; S.shake = 1.8; S.flare = 1;
    const k = d / 100;
    this.burst(p, 2.6 * k); this.light(p, 95 * k, [60, 30, 12], 4.5); this.shock = { t: 0, x: p.x, z: p.z }; U.uShock.value.set(p.x, p.z, 0, 1);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, r = R0 * (0.25 + R() * 0.35), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; this.later.push([0.2 + i * 0.1, () => { const q = V3(x, Math.max(0, height(x, z)), z); this.burst(q, 0.9 * k); this.grassFire(q, 1.5 * Math.min(2, k)); }]); }
    this.things.blast(p, R0 * 0.85);
    const puffs = [];
    for (let j = 0; j < 90; j++) puffs.push({ part: 0, a: R() * 6.283, b: R() * 6.283, d: 0.45 + R() * 0.55, r: 0.42 + R() * 0.3, seed: R() });
    for (let j = 0; j < 46; j++) puffs.push({ part: 1, h: j / 45, a: R() * 6.283, d: R(), r: 0.5 + R() * 0.35, seed: R() });
    for (let j = 0; j < 54; j++) puffs.push({ part: 2, a: R() * 6.283, d: R(), r: 0.5 + R() * 0.5, seed: R() });
    this.nukes.push({ p: p.clone(), t: 0, puffs, k: d / 100 });
    this.things.erupt(p.x - d * 1.6, p.z - d, true); this.things.erupt(p.x + d * 1.6, p.z - d, true);
  }
  erupt(p) {                                         // p: a summit
    const d = this.near(p), k = clamp(d / 500, 0.5, 2.6), q = V3(p.x, p.y + 4, p.z);
    this.S.shake = Math.max(this.S.shake, 0.9);
    this.lava.push({ v: mark("uLava", p.x, p.z, 230 * Math.sqrt(k), 1), t: 0, p: q, k });
    this.light(q, 170 * k, [26, 7, 1.6], 7); this.add(GLOW, q.x, q.y, q.z, { life: 3.4, s0: 170 * k, s1: 110 * k, r: 2.4, g: 0.62, b: 0.12 });
    this.rubble(q, 14, 9 * k, 0.2);
  }

  clear() {
    this.parts.length = this.fires.length = this.nukes.length = this.later.length = 0;
    for (const s of this.shells) this.S.scene.remove(s.m); this.shells.length = 0;
    for (const n of ["uGust", "uLava"]) for (const v of U[n].value) v.set(0, 0, 0, 0);
    this.gusts.length = this.lava.length = 0; this.shock = null; U.uShock.value.w = 0; this.S.flash = this.S.shake = 0; this.rub.length = 0;
  }

  update(dt) {
    const S = this.S, t = S.t, gone = o => S.passed(o.x, o.z, 30, 80);
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i][0] -= dt) <= 0) { const f = this.later.splice(i, 1)[0][1]; f(); }
    /* shells */
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i]; s.t += dt; const u = Math.min(1, s.t / s.dur), m = s.m;
      s.prev.copy(m.position);
      if (s.kind === "missile") { const a = u * u * 0.6 + u * 0.4; m.position.set(0, 0, 0).addScaledVector(s.from, (1 - a) ** 2).addScaledVector(s.mid, 2 * a * (1 - a)).addScaledVector(s.to, a * a); }
      else if (s.kind === "nuke") m.position.lerpVectors(s.from, s.to, u * 0.55 + u * u * 0.45);
      else m.position.lerpVectors(s.from, s.to, s.kind === "meteor" ? u : u * u);
      const v = m.position.clone().sub(s.prev), z = m.scale.x;
      if (s.kind === "missile" && v.lengthSq() > 0) m.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize());
      if (s.kind === "meteor") { m.rotation.x += dt * 5; m.rotation.y += dt * 3; }
      const steps = Math.max(1, Math.ceil(m.position.distanceTo(s.prev) / (z * 0.9)));
      for (let j = 0; j < Math.min(8, steps); j++) {
        const q = s.prev.clone().lerp(m.position, j / steps);
        if (s.kind === "meteor") { this.add(FIRE, q.x, q.y, q.z, { life: 0.5 + R() * 0.3, s0: z * 3.2, s1: z * 1.2, vx: (R() - 0.5) * z, vz: (R() - 0.5) * z }); if (j % 2 === 0) this.add(SMOKE, q.x, q.y, q.z, { life: 1.6 + R(), s0: z * 1.6, s1: z * 5, r: 0.12, g: 0.1, b: 0.1, a: 0.5, heat: 0.7 }); }
        if (s.kind === "missile") { const b = q.addScaledVector(v, -1.5 * z); this.add(SMOKE, b.x, b.y, b.z, { life: 1.3 + R() * 0.8, s0: z * (0.25 + 0.3 * u), s1: z * (0.5 + 1.7 * u), r: 0.62, g: 0.6, b: 0.62, a: 0.14 + 0.32 * u, heat: 0.5 }); this.add(FIRE, b.x, b.y, b.z, { life: 0.16, s0: z * 1.1, s1: z * 0.4 }); }
      }
      if (s.kind === "life") this.add(SPARK, m.position.x, m.position.y, m.position.z, { life: 0.8, s0: z * 0.22, s1: 0, r: 0.4, g: 1, b: 0.4, vx: (R() - 0.5) * 4, vy: 3, vz: (R() - 0.5) * 4 });
      if (s.kind === "nuke" && R() < 0.5) this.add(SMOKE, m.position.x, m.position.y + z * 3, m.position.z, { life: 1, s0: z * 0.7, s1: z * 2, r: 0.7, g: 0.7, b: 0.75, a: 0.18 });
      if (u >= 1) { S.scene.remove(m); this.shells.splice(i, 1); this.land(s); }
    }
    /* light, scorch, wind rings, lava, life */
    for (const v of U.uBoom.value) v.w = 0;
    this.booms = this.booms.filter(b => (b.t += dt) < b.dur);
    this.booms.forEach((b, i) => { const k = (1 - b.t / b.dur) ** 2; U.uBoom.value[i].set(b.p.x, b.p.y + b.r * 0.25, b.p.z, b.r); U.uBoomC.value[i].set(b.c[0] * k, b.c[1] * k, b.c[2] * k); });
    this.scorch = this.scorch.filter(s => { s.t += dt; if (s.v.w > 0) s.v.w = clamp(1 - s.t / 7); return s.t < 7; });
    this.gusts = this.gusts.filter(g => { g.t += dt; g.v.z = g.t * 24; g.v.w = g.w * Math.exp(-g.t * 1.2); if (g.t > 3) g.v.w = 0; return g.t < 3; });
    if (this.shock) { this.shock.t += dt; U.uShock.value.z = this.shock.t * 210; U.uShock.value.w = clamp(1 - this.shock.t / 4); if (this.shock.t > 4) this.shock = null; }
    for (const l of this.lives) { l.t += dt; if (l.v.x === l.x) l.v.z = l.r * (1 - (1 - clamp(l.t / 1.8)) ** 3); if (l.t < 40 && R() < dt * 16 && !gone(l)) { const a = R() * 6.28, d = Math.sqrt(R()) * l.r, x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d; this.add(GLOW, x, Math.max(0, height(x, z)) + 0.8, z, { life: 3.4, s0: 0.9, s1: 0.5, ...[{ r: 0.7, g: 1.9, b: 0.5 }, { r: 2, g: 1.2, b: 0.4 }, { r: 1.7, g: 0.5, b: 1.1 }][R() * 3 | 0], vy: 0.5, vx: (R() - 0.5), vz: (R() - 0.5) }); } }
    if (this.lives.length > 3) this.lives.shift();
    this.lava = this.lava.filter(l => {
      l.t += dt; l.v.w = clamp(l.t * 2) * clamp(1.25 - l.t / 9);
      const { p, k } = l;
      if (l.t < 4.5) for (let i = 0; i < 3; i++) { const a = R() * 6.28, v = (24 + R() * 44) * Math.sqrt(k) * (1 - l.t / 7); this.add(FIRE, p.x, p.y, p.z, { vx: Math.cos(a) * v * 0.32, vz: Math.sin(a) * v * 0.32, vy: v, grav: 26, life: 1.6 + R() * 1.3, s0: 9 * k, s1: 4 * k }); this.add(SPARK, p.x, p.y, p.z, { vx: Math.cos(a) * v * 0.5, vz: Math.sin(a) * v * 0.5, vy: v * 1.2, grav: 24, life: 2.6, s0: 2.2 * k, s1: 1 * k, r: 2, g: 0.6, b: 0.12 }); }
      if (l.t < 6 && R() < dt * 14) this.add(SMOKE, p.x, p.y + 8 * k, p.z, { vx: 7 + R() * 5, vy: 20 * k, vz: (R() - 0.5) * 8, drag: 0.25, life: 6 + R() * 3, s0: 26 * k, s1: 120 * k, r: 0.10, g: 0.085, b: 0.09, a: 0.8, heat: 0.85 });
      if (l.t > 12) { l.v.set(0, 0, 0, 0); return false; } return true;
    });
    /* grass fires creep outwards */
    this.fires = this.fires.filter(f => {
      f.t += dt; if (f.t < 0) return true; const r = Math.min(f.t * 2.4, 11) * f.k;
      if (!f.v) { f.v = mark("uScorch", f.x, f.z, 0.1, 0); f.id = f.v.x; }
      if (f.v.x === f.id && f.v.y === f.z) f.v.z = r + 1.2;
      if (f.t < 6.5 && !gone(f)) for (let i = 0; i < 4; i++) if (R() < 0.5) { const a = R() * 6.28, q = r * (0.8 + R() * 0.25), x = f.x + Math.cos(a) * q, z = f.z + Math.sin(a) * q, y = height(x, z); if (y > 0.3) { this.flame(x, y + 0.5, z, 0.9 + R() * 0.8 + f.k * 0.25); if (R() < 0.10) this.add(SMOKE, x, y + 1.5, z, { vy: 2.4, vx: 1, life: 3, s0: 1.2, s1: 5, r: 0.12, g: 0.1, b: 0.1, a: 0.4, heat: 0.4 }); if (R() < 0.2) this.add(SPARK, x, y + 1, z, { vy: 4 + R() * 3, vx: R() * 2, life: 1.4, s0: 0.06, s1: 0.02, r: 1, g: 0.5, b: 0.15 }); } }
      return f.t < 8;
    });
    /* burning trees */
    this.burning = 0; const trees = this.things.lit;
    for (let i = trees.length - 1; i >= 0; i--) {
      const o = trees[i]; if (!o.st || gone(o)) { trees.splice(i, 1); continue; }
      const e = t - o.st.t0; if (e < 0) { this.burning++; continue; } if (e > 16) { trees.splice(i, 1); continue; }
      this.burning++; if (e > 7) continue;
      const far = clamp(this.near(o) / 160, 1, 3), fall = clamp((e - 2) / 1.5) ** 2 * 1.42, chance = trees.length > 40 ? 14 / trees.length : 0.55;
      if (R() < chance) { const h = o.s * (0.12 + R() * 0.8), w = (R() - 0.5) * o.s * 0.22 * (1.1 - h / o.s), sn = Math.sin(fall), cs = Math.cos(fall), x = o.x + o.st.dx * sn * h + w, y = o.y + cs * h, z = o.z + o.st.dz * sn * h; this.flame(x, y, z, o.s * 0.12 * far * clamp(1.5 - e / 6)); if (R() < 0.22) this.add(SMOKE, x, y + 1, z, { vy: 3.5, vx: 1.4, life: 3.4, s0: o.s * 0.12 * far, s1: o.s * 0.5 * far, r: 0.09, g: 0.08, b: 0.08, a: 0.5, heat: 0.3 }); if (R() < 0.3) this.add(SPARK, x, y, z, { vy: 5, vx: R() * 3, life: 1.6, s0: 0.07 * far, s1: 0.02, r: 1, g: 0.5, b: 0.15 }); }
      if (!o.st.hit && e > 3.4) { o.st.hit = 1; this.dust(V3(o.x + o.st.dx * o.s * 0.6, o.y + 0.5, o.z + o.st.dz * o.s * 0.6), 1.4); }
    }
    /* rubble */
    const M = new THREE.Matrix4(), E = new THREE.Euler(), Qn = new THREE.Quaternion(), P = V3(), Sc = V3(), C = new THREE.Color(); let n = 0;
    this.rub = this.rub.filter(d => (d.t += dt) < 9 && !gone(d));
    for (const d of this.rub) {
      if (!d.still) { d.vy -= 20 * dt * Math.max(1, d.s); d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.w * dt; d.ry += d.w * 0.7 * dt; if (d.vy < 0) { const h = height(d.x, d.z); if (d.y < h + d.s * 0.3) { d.y = h + d.s * 0.3; if (h < 0) d.still = 1; d.vy *= -0.32; d.vx *= 0.55; d.vz *= 0.55; d.w *= 0.5; if (Math.abs(d.vy) < 1.2) d.still = 1; } } }
      const s = d.s * clamp((9 - d.t) / 1.5); this.rm.setMatrixAt(n, M.compose(P.set(d.x, d.y, d.z), Qn.setFromEuler(E.set(d.rx, d.ry, 0)), Sc.set(s, s * 0.75, s * 1.2))); this.rm.setColorAt(n++, C.setScalar(d.c));
    }
    this.rm.count = n; this.rm.instanceMatrix.needsUpdate = this.rm.instanceColor.needsUpdate = true;
    /* particles */
    const draw = [], f = S.cam.getWorldDirection(V3()), c = S.cam.position;
    let w = 0; const L = this.parts;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt; if (p.t < 0) { L[w++] = p; continue; } const u = p.t / p.life; if (u >= 1) continue; L[w++] = p;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      const dep = (p.x - c.x) * f.x + (p.y - c.y) * f.y + (p.z - c.z) * f.z; if (dep < 0.5) continue;
      const e = 1 - (1 - u) ** 2;
      draw.push([dep, p.x, p.y, p.z, lerp(p.s0, p.s1, p.ty === SMOKE ? e : u), p.r, p.g, p.b, p.a * (p.ty === SMOKE ? smooth(0, 0.06, u) * (1 - u) ** 0.8 : p.ty === FIRE ? 1 : p.ty === GLOW ? (1 - u) ** 1.5 : 1 - u * u), p.ty, p.rot, u, p.seed, p.vx, p.vy, p.vz, p.heat * Math.max(0, 1 - u * 4.5)]);
    }
    L.length = w;
    for (let i = this.nukes.length - 1; i >= 0; i--) { const k = this.nukes[i]; k.t += dt; if (k.t > 17) this.nukes.splice(i, 1); else this.cloud(k, draw, f, c); }
    draw.sort((a, b) => b[0] - a[0]);
    const num = Math.min(MAX, draw.length), [A, B, C2, D] = this.at.map(a => a.array);
    for (let i = 0; i < num; i++) { const d = draw[i], o = i * 4; for (let j = 0; j < 4; j++) { A[o + j] = d[1 + j]; B[o + j] = d[5 + j]; C2[o + j] = d[9 + j]; D[o + j] = d[13 + j]; } }
    this.geo.instanceCount = num; for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, num * 4); a.needsUpdate = true; }
  }
  cloud(k, draw, f, c) {                             // the mushroom: a rolling ring for a cap, a column, and a surge along the ground
    const e = k.t, ease = 1 - (1 - clamp(e / 6)) ** 3, H = k.k * 33 * ease * (1 + Math.max(0, e - 6) * 0.012), cap = k.k * (6 + 11.5 * ease) * (1 + Math.max(0, e - 5) * 0.03), fade = e < 10 ? 1 : clamp(1 - (e - 10) / 7), heat = 0.85 * clamp(1.2 - e / 8) ** 1.4;
    for (const p of k.puffs) {
      let x, y, z, r, h;
      if (p.part === 0) { const roll = p.b - e * 0.85, tube = cap * 0.40 * p.d; const rad = cap * 0.62 + Math.cos(roll) * tube; x = Math.cos(p.a + e * 0.03) * rad; z = Math.sin(p.a + e * 0.03) * rad; y = H + Math.sin(roll) * tube * 0.95; r = cap * p.r * 0.92; h = heat * (0.75 - Math.sin(roll) * 0.35); }
      else if (p.part === 1) { const u = (p.h + e * 0.05) % 1, w = cap * (0.12 + 0.20 * (1 - u) ** 2 + 0.10 * u * u); x = Math.cos(p.a + e * 0.4) * w * p.d; z = Math.sin(p.a + e * 0.4) * w * p.d; y = u * H; r = cap * p.r * (0.42 + 0.22 * (1 - u)); h = heat * 0.95 * (1 - u * 0.4); }
      else { const s = (1 - Math.exp(-e * 0.55)) * k.k * 48 * (0.35 + p.d * 0.65); x = Math.cos(p.a) * s; z = Math.sin(p.a) * s; y = k.k * 1.4 + k.k * 2 * p.d * clamp(e / 6); r = k.k * 9 * p.r * clamp(0.35 + e / 4); h = heat * 0.45 * (1 - p.d); }
      x += k.p.x; y += k.p.y; z += k.p.z;
      const dep = (x - c.x) * f.x + (y - c.y) * f.y + (z - c.z) * f.z; if (dep < 1) continue;
      const g = p.part === 2 ? 0.27 : 0.17; draw.push([dep, x, y, z, r * 2, g, g * 0.86, g * 0.82, fade * (p.part === 2 ? 0.42 * clamp(1.4 - e / 11) : 0.92) * clamp(e * 3), SMOKE, p.a + e * 0.08, 0.3, p.seed, 0, 0, 0, clamp(h)]);
    }
  }
}
const T_ACH = (S, k) => S.hooks.ach(k);
