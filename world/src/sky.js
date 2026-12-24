import * as THREE from "three";
import { U, GLSL, rng } from "./core.js";

export const SKY = /* glsl */`
float ridgeLine(float a, float s, float o) { return texture2D(tNoise, vec2(a * s + o, o * .37)).r; }
vec3 skyFull(vec3 d, bool cheap) {
  vec3 c = skyBase(d);
  // the sun
  float s = dot(d, uSun);
  c += vec3(9.0,5.2,2.4) * smoothstep(.99955, .99978, s) * (1.0 - uN);
  c += vec3(1.0,.55,.25) * pow(max(s, 0.0), 300.0) * (uPulse * .8 + uFlare * 3.0) * (1.0 - uN);
  if (d.y > .0) {
    // milky way
    if (uN > .02) {
      vec3 ax = normalize(vec3(.55, .42, .28)); float b = dot(d, ax);
      vec2 q = vec2(atan(d.z, d.x) * .55, b * 1.6);
      float w = texture2D(tNoise, q * .9).r, w2 = texture2D(tNoise, q * 2.7 + .3).g;
      float band = exp(-b * b * 13.0) * smoothstep(.25, .8, w * .6 + w2 * .55);
      float dust = smoothstep(.45, .7, texture2D(tNoise, q * 1.7 + .6).a) * exp(-b * b * 60.0);
      c += (vec3(.075,.085,.16) * band + vec3(.09,.05,.08) * band * w2) * (1.0 - dust * .75) * uN * smoothstep(.05, .4, d.y);
    }
    // northern lights: thin curtains, sampled at rising heights
    if (uN > .05) {
      vec3 au = vec3(0.0); float N = cheap ? 6.0 : 20.0;
      for (float i = 0.0; i < N; i++) {
        float h = (i + fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))))) / N;
        vec2 p = d.xz * ((1.0 + h * .85) / (d.y + .16));
        vec2 warp = texture2D(tNoise, p * .035 + vec2(uTime * .0022, 0.0)).rg - .5;
        float r = texture2D(tNoise, p * vec2(.05, .085) + warp * .34 + vec2(0.0, uTime * .0030)).a;
        float ray = .55 + .9 * texture2D(tNoise, p * .33 + warp + uTime * .006).b;
        float k = smoothstep(.80, .995, r) * ray * exp(-h * 2.1);
        au += k * mix(vec3(.08,.95,.48), vec3(.50,.20,.95), smoothstep(.08, .75, h));
      }
      float ahead = smoothstep(-.35, .45, -d.z);
      c += au / N * (1.25 + uPulse * 1.6) * uN * smoothstep(.07, .26, d.y) * (1.0 - .65 * smoothstep(.5, .95, d.y)) * (.25 + .75 * ahead);
    }
    // clouds, lit from the sun side
    vec2 cp = d.xz / (d.y + .11) * .11 + vec2(uTime * .0011, uTime * .0004);
    float n1 = texture2D(tNoise, cp).r, n2 = texture2D(tNoise, cp * 3.1 + .2).g, n3 = texture2D(tNoise, cp * 9.0).b;
    float den = n1 * .62 + n2 * .28 + n3 * .10;
    float cov = smoothstep(.52, .74, den) * smoothstep(.015, .14, d.y);
    vec2 to = normalize(uSun.xz) * .022;
    float lit = clamp((den - (texture2D(tNoise, cp + to).r * .62 + texture2D(tNoise, (cp + to) * 3.1 + .2).g * .28 + n3 * .10)) * 7.0 + .45, 0.0, 1.0);
    vec3 cd = mix(vec3(.20,.10,.20), vec3(1.35,.50,.32), lit) * (.55 + .8 * pow(max(s, 0.0), 2.0));
    vec3 cn = mix(vec3(.013,.017,.040), vec3(.06,.075,.14), lit * (.35 + pow(max(dot(d, uMoon), 0.0), 5.0)));
    c = mix(c, mix(cd, cn, uN), cov * mix(.85, .55, uN));
  }
  // the moon: a lit ball, mostly in its own shadow
  float md = acos(clamp(dot(d, uMoon), -1.0, 1.0)) / .038;
  if (uN > .02) {
    c += vec3(.55,.66,1.0) * exp(-md * .95) * .17 * uN * (1.0 + uFlare * 4.0);
    if (md < 1.0) {
      vec3 r = normalize(cross(uMoon, vec3(0,1,0))), u = cross(r, uMoon);
      vec2 p = vec2(dot(d, r), dot(d, u)) / .038;
      vec3 n = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
      float l = max(dot(n, normalize(vec3(-.70, -.38, -.60))), 0.0);
      float cr = .72 + .5 * (texture2D(tNoise, p * .24 + .4).r - .3);
      vec3 mc = vec3(2.6,2.55,2.45) * smoothstep(0.0, .28, l) * cr + vec3(.014,.019,.046) * cr;
      c = mix(c, mc, smoothstep(1.0, .965, md) * uN);
    }
  }
  // ranges beyond the edge of the land we build
  float a = atan(d.x, -d.z);
  for (int i = 0; i < 3; i++) {
    float f = float(i), hgt = .024 + .115 * (1.0 - f * .27) * pow(ridgeLine(a, .52 + f * .33, f * .31 + .08), 1.6) + .010 * texture2D(tNoise, vec2(a * 4.0, f * .2)).r;
    float k = smoothstep(hgt + .0012, hgt - .0012, d.y);
    vec3 hz = skyBase(normalize(vec3(d.x, .015, d.z)));
    c = mix(c, hz * mix(.80, .52, f / 2.0) + mix(vec3(.010,.004,.02), vec3(.002,.004,.012), uN), k);
  }
  return c;
}`;

export function makeSky() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 32), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: "varying vec3 vD;\n" + GLSL + SKY + "void main(){ gl_FragColor = vec4(skyFull(normalize(vD), false), 1.); }",
  }));
  dome.frustumCulled = false; dome.renderOrder = -10;
  // stars
  const N = 4200, r = rng(9), pos = new Float32Array(N * 3), dat = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const y = 0.09 + r() * 0.91, a = r() * 6.2832, q = Math.sqrt(1 - y * y), m = Math.pow(r(), 7);
    pos.set([Math.cos(a) * q * 8000, y * 8000, Math.sin(a) * q * 8000], i * 3);
    dat.set([0.85 + m * 1.7, r() * 6.28, 0.12 + m * 1.6 + r() * 0.16], i * 3);
    const w = r(); col.set(w < 0.2 ? [1, 0.8, 0.6] : w < 0.5 ? [0.7, 0.82, 1] : [1, 1, 1], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); sg.setAttribute("dat", new THREE.BufferAttribute(dat, 3)); sg.setAttribute("col", new THREE.BufferAttribute(col, 3));
  const uPx = { value: 1 };
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uN: U.uN, uMoon: U.uMoon, uPx }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `uniform float uTime, uN, uPx; uniform vec3 uMoon; attribute vec3 dat, col; varying vec3 vC;
      void main(){ vec3 d = normalize(position); float tw = .72 + .28 * sin(uTime * (1.2 + dat.y * .5) + dat.y * 9.);
      vC = col * dat.z * tw * (.10 + .90 * uN) * smoothstep(.08, .34, d.y) * (1. - smoothstep(.9985, .9989, dot(d, uMoon))) * 1.6;
      gl_PointSize = dat.x * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: "varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vC * smoothstep(.5, .1, d), 1.); }",
  }));
  stars.frustumCulled = false; stars.renderOrder = -9;
  g.add(dome, stars); g.userData.uPx = uPx;
  return g;
}
