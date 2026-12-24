// Shared ground rules for the 3D landscape: noise, the shape of the land, the route, and the light.
import * as THREE from "three";

/* ---------- repeatable randomness ---------- */
export const hash = i => { let h = Math.imul(i | 0, 374761393) + 668265263; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const rng = seed => { let k = seed * 7919 | 0; return () => hash(k++); };
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const lerp = (a, b, k) => a + (b - a) * k;

const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
{
  const r = rng(77), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { GX[i] = Math.cos(i / 256 * 6.2832); GY[i] = Math.sin(i / 256 * 6.2832); }
}
// gradient noise, about -0.7 to 0.7. `per` makes it tile
export function perlin(x, y, per = 256) {
  let xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi, u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const x0 = ((xi % per) + per) % per, y0 = ((yi % per) + per) % per, x1 = (x0 + 1) % per, y1 = (y0 + 1) % per;
  const a = P[P[x0] + y0], b = P[P[x1] + y0], c = P[P[x0] + y1], d = P[P[x1] + y1];
  const n00 = GX[a] * xf + GY[a] * yf, n10 = GX[b] * (xf - 1) + GY[b] * yf, n01 = GX[c] * xf + GY[c] * (yf - 1), n11 = GX[d] * (xf - 1) + GY[d] * (yf - 1);
  return (n00 + (n10 - n00) * u) * (1 - v) + (n01 + (n11 - n01) * u) * v;
}

/* ---------- the route: a winding valley along z. You set off towards -z, and can steer from there ---------- */
export const pathX = z => 60 * Math.sin(z * 0.0021) + 35 * Math.sin(z * 0.0047 + 1.3) - 33.7;
export const WATER = 0, CELL = 320, DECK = 34, SPANS = 7, SPAN = 26;

/* ---------- places along the way, one group per 320 m ---------- */
const placeCache = new Map();
export function places(k) {
  let out = placeCache.get(k);
  if (out) return out;
  out = [];
  placeCache.set(k, out);                          // set first: height() below asks for this cell again
  const r = rng(k * 31 + 5), z0 = -(k + 0.5) * CELL, side = k % 2 ? 1 : -1;
  const add = (type, d, dz, rad, o = {}) => { const z = z0 + dz; out.push({ id: k + type, type, x: pathX(z) + d, z, r: rad, k, ...o }); };
  switch (((k % 4) + 4) % 4) {
    case 0:
      add("lake", side * (62 + r() * 10), -10, 78);
      add("cottage", -side * (34 + r() * 8), 20 + r() * 20, 13, { rot: side * (0.9 + r() * 0.5) });
      add("windmill", -side * (92 + r() * 20), -70, 16, { knoll: 9 });
      break;
    case 1: add("city", side * (330 + r() * 30), -60, 165); add("lake", side * 95, 20, 88); break;
    case 2:
      add("cottage", side * (36 + r() * 10), -20, 13, { rot: -side * (0.9 + r() * 0.5) });
      add("windmill", side * (84 + r() * 16), -95, 16, { knoll: 10 });
      add("lake", -side * 40, 10, 95);
      break;
    default:
      add("viaduct", 0, 0, 40);
      add("cottage", side * (44 + r() * 8), 100, 13, { rot: -side * 1.2 });
      add("city", -side * (380 + r() * 40), -100, 150);
  }
  for (const p of out) if (p.type !== "lake" && p.type !== "viaduct") p.y = Math.max(p.type === "city" ? 9 : 3.2, Math.min(rawHeight(p.x, p.z), p.type === "city" ? 26 : 16)) + (p.knoll || 0);
  if (placeCache.size > 80) placeCache.delete(placeCache.keys().next().value);
  return out;
}

function rawHeight(x, z) {
  const d = x - pathX(z), a = Math.abs(d);
  let h = 4.6 + perlin(x * 0.012, z * 0.012) * 6 + perlin(x * 0.035 + 9, z * 0.035) * 1.6 + perlin(x * 0.13, z * 0.13 + 4) * 0.35;
  h -= 13 * smooth(0.1, 0.42, perlin(x * 0.0031 + 41.3, z * 0.0031 + 7.7));      // low ground fills with water
  if (a > 55) {
    const hill = smooth(55, 330, a);
    h += hill * (30 + 52 * perlin(x * 0.0052 + 3.1, z * 0.0052) + 14 * perlin(x * 0.017, z * 0.017 + 8));
    if (a > 240) {
      const m = smooth(240, 1050, a), wx = x + 90 * perlin(x * 0.0023, z * 0.0023 + 20), wz = z + 90 * perlin(x * 0.0023 + 30, z * 0.0023);
      let v = 0, amp = 0.5, f = 0.00098, w = 1;
      for (let o = 0; o < 7; o++) {                                               // ridged: sharp crests, worn gullies
        const q = perlin(wx * f + o * 13.7, wz * f + o * 5.1) * 1.55, n = 1 - Math.sqrt(q * q + 0.004);
        v += Math.max(0, n) * amp * w; w = clamp(n * 1.25); amp *= 0.47; f *= 2.13;
      }
      const big = 0.55 + 1.25 * perlin(x * 0.00125 + 20, z * 0.00125 + (d > 0 ? 50 : 10));
      h += m * (20 + Math.max(0, v - 0.34) * 560 * Math.max(0.28, big + 0.25));
    }
  }
  return h;
}
export function height(x, z) {
  let h = rawHeight(x, z);
  const k = Math.floor(-z / CELL);
  for (let c = k - 1; c <= k + 1; c++) for (const p of places(c)) {
    const dx = x - p.x, dz = z - p.z;
    if (p.type === "viaduct") {                                                    // earth banks carry the track into the hills
      const a = Math.abs(dx), b = smooth(82, 106, a) * (1 - smooth(5, 55, Math.abs(dz)));
      if (h < DECK && b > 0) h = lerp(h, DECK - 0.6, b);
      continue;
    }
    if (Math.abs(dx) > p.r * 2.4 || Math.abs(dz) > p.r * 2.4) continue;
    const dist = Math.hypot(dx, dz);
    if (p.type === "lake") h = lerp(h, Math.min(h, -6), 1 - smooth(p.r * 0.45, p.r, dist + perlin(x * 0.03, z * 0.03) * 26));
    else if (p.y !== undefined) h = lerp(h, p.y, 1 - smooth(p.r, p.r * (p.type === "city" ? 1.5 : 2.4), dist));
  }
  return h;
}

/* ---------- time of day ---------- */
export const CYCLE = 95;
const sm = x => smooth(0, 1, x);
export const nightAt = s => { const c = s % CYCLE; return c < 6 ? 0 : c < 18 ? sm((c - 6) / 12) : c < 78 ? 1 : 1 - sm((c - 78) / 17); };

/* ---------- textures made on the spot ---------- */
export function noiseTextures() {
  const N = 256, a = new Uint8Array(N * N * 4), b = new Uint8Array(N * N * 4), H = new Float32Array(N * N);
  const f = (x, y, p, o, s) => { let v = 0, am = 0.5; for (let i = 0; i < o; i++) { v += perlin(x / N * p + s, y / N * p + s, p) * am; am *= 0.5; p *= 2; } return v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x), r = f(x, y, 4, 6, 0), g = f(x, y, 6, 5, 11), bl = f(x, y, 24, 3, 23), rd = 1 - Math.abs(f(x, y, 5, 5, 31)) * 3.4;
    H[i] = r * 0.7 + bl * 0.35;
    a[i * 4] = clamp(r * 1.35 + 0.5) * 255; a[i * 4 + 1] = clamp(g * 1.35 + 0.5) * 255; a[i * 4 + 2] = clamp(bl * 1.4 + 0.5) * 255; a[i * 4 + 3] = clamp(rd) * 255;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], dy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
    b[i * 4] = clamp(0.5 + dx * 2.4) * 255; b[i * 4 + 1] = clamp(0.5 + dy * 2.4) * 255; b[i * 4 + 2] = 255; b[i * 4 + 3] = 255;
  }
  return [a, b].map(d => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; });
}
export const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

/* ---------- uniforms every material shares ---------- */
const v4s = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)) });
const [tNoise, tNorm] = noiseTextures();
export const U = {
  uTime: { value: 0 }, uN: { value: 0 }, uPulse: { value: 0 }, uFlare: { value: 0 }, uWind: { value: 0 },
  uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() },
  uKeyDir: { value: new THREE.Vector3(0, 1, 0) }, uKey: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  tNoise: { value: tNoise }, tNorm: { value: tNorm },
  uBoom: v4s(6), uBoomC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },   // explosions light what is around them
  uScorch: v4s(10), uLife: v4s(3), uLava: v4s(4), uGust: v4s(5), uRip: v4s(6), uShock: { value: new THREE.Vector4(0, 0, 0, 0) }, uTown: v4s(3),
};
// a rolling list of marks on the ground
const slots = {};
export const mark = (name, x, y, z, w) => { const a = U[name].value, i = slots[name] = ((slots[name] ?? -1) + 1) % a.length; a[i].set(x, y, z, w); return a[i]; };

export const GLSL = /* glsl */`
uniform float uTime, uN, uPulse, uFlare, uWind;
uniform vec3 uSun, uMoon, uKeyDir, uKey, uAmb;
uniform sampler2D tNoise, tNorm;
uniform vec4 uBoom[6]; uniform vec3 uBoomC[6];
uniform vec4 uScorch[10], uLife[3], uLava[4], uGust[5], uRip[6], uShock, uTown[3];
vec3 skyBase(vec3 d) {
  float y = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
  float az = max(dot(normalize(d.xz + 1e-4), normalize(uSun.xz)), 0.0);
  vec3 hor = mix(vec3(.40,.17,.27), vec3(1.05,.40,.17), az * az);
  vec3 dusk = mix(hor, vec3(.36,.15,.30), smoothstep(0.0, .20, y));
  dusk = mix(dusk, vec3(.085,.075,.22), smoothstep(.10, .48, y));
  dusk = mix(dusk, vec3(.03,.04,.14), smoothstep(.4, 1.0, y));
  dusk += vec3(1.3,.52,.18) * pow(s, 9.0) * .55 + vec3(1.6,.8,.35) * pow(s, 90.0) * .8;
  vec3 night = mix(vec3(.050,.066,.150), vec3(.018,.024,.075), smoothstep(0.0, .28, y));
  night = mix(night, vec3(.005,.008,.030), smoothstep(.2, .9, y));
  float m = max(dot(d, uMoon), 0.0);
  night += vec3(.10,.13,.22) * (pow(m, 7.0) * .35 + pow(m, 60.0) * .7);
  return mix(dusk, night, uN);
}
vec3 applyFog(vec3 c, vec3 wp) {
  vec3 v = wp - cameraPosition; float D = length(v); vec3 d = v / max(D, .001);
  float air = pow(D / mix(2300.0, 2700.0, uN), 1.35);
  float cy = max(cameraPosition.y, 0.0), hs = 26.0, dy = d.y * D / hs;            // mist pools in the valley
  float pool = exp(-cy / hs) * D * (abs(dy) > .001 ? (1.0 - exp(-dy)) / dy : 1.0);
  float wisp = .55 + .9 * texture2D(tNoise, wp.xz / 620.0 + vec2(uTime * .004, 0.0)).r;
  float f = 1.0 - exp(-air - pool * wisp * mix(.00075, .00115, uN));
  vec3 fc = skyBase(normalize(vec3(d.x, max(d.y, .015), d.z)));
  return mix(c, fc, clamp(f, 0.0, 1.0));
}
vec3 boomLight(vec3 p, vec3 n) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < 6; i++) if (uBoom[i].w > 0.0) {
    vec3 L = uBoom[i].xyz - p; float d2 = dot(L, L), r = uBoom[i].w;
    o += uBoomC[i] * (.35 + .65 * max(dot(n, normalize(L)), 0.0)) / (1.0 + 6.0 * d2 / (r * r));
  }
  return o;
}
`;
// one fog for everything: real sky colour behind it, so the far land melts into the air
THREE.ShaderChunk.fog_pars_vertex = "#ifdef USE_FOG\nvarying vec3 vWP;\n#endif";
THREE.ShaderChunk.fog_vertex = "#ifdef USE_FOG\n{ vec4 w0 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n w0 = instanceMatrix * w0;\n#endif\n vWP = (modelMatrix * w0).xyz; }\n#endif";
THREE.ShaderChunk.fog_pars_fragment = "#ifdef USE_FOG\nvarying vec3 vWP;\n" + GLSL + "\n#endif";
THREE.ShaderChunk.fog_fragment = "#ifdef USE_FOG\n gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vWP);\n#endif";

// adds our uniforms, explosion light and optional snippets to one of three's lit materials
let keyN = 0;
export function lit(mat, o = {}) {
  const key = "w" + keyN++;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    let v = s.vertexShader, f = s.fragmentShader;
    if (o.vPars) v = v.replace("#include <common>", "#include <common>\n" + o.vPars);
    if (o.vNormal) v = v.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n" + o.vNormal);
    if (o.vMain) v = v.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + o.vMain);
    f = f.replace("#include <fog_pars_fragment>", "#include <fog_pars_fragment>\n" + (o.fPars || ""));
    if (o.fColor) f = f.replace("#include <color_fragment>", "#include <color_fragment>\n" + o.fColor);
    if (o.oneSided) f = f.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"));
    if (o.fNormal) f = f.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + o.fNormal);
    if (o.fRough) f = f.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n" + o.fRough);
    if (o.fEmit) f = f.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + o.fEmit);
    f = f.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directDiffuse += boomLight(vWP, inverseTransformDirection(normal, viewMatrix)) * diffuseColor.rgb;");
    s.vertexShader = v; s.fragmentShader = f;
  };
  return mat;
}
