// hugolv.tech landscape: a valley you travel forwards through. index.html talks to it through window.World.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { U, height, pathX, nightAt, clamp, smooth, lerp } from "./core.js";
import { makeSky } from "./sky.js";
import { Land, makeWater } from "./land.js";
import { Fx } from "./fx.js";
import { Things } from "./things.js";

const FINAL = {
  uniforms: { tDiffuse: { value: null }, uFlash: { value: 0 }, uTime: U.uTime, uAspect: { value: 1 }, uN: U.uN },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uFlash, uTime, uAspect, uN; varying vec2 vUv;
  vec3 aces(vec3 v) {
    v = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * v;
    vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; v = a / b;
    return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * v, 0., 1.);
  }
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    c = aces(c * mix(1.45, 2.5, uN));
    vec2 q = (vUv - .5) * vec2(min(uAspect, 1.6), 1.); c *= 1. - dot(q, q) * .42;
    c = mix(c, vec3(1., .98, .93), uFlash);
    c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c));
    c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) / 90.;
    gl_FragColor = vec4(c, 1.);
  }`,
};

export function create(canvas, hooks) {
  const phone = matchMedia("(pointer: coarse)").matches || innerWidth < 700;
  const Q = phone
    ? { step: 3.2, spread: 0.075, rows: 28, far: 23, mirror: true, mirrorScale: 0.3, grass: 1.9, reach: 42, trees: 420, nearTrees: 420, farTrees: 5000, nearDist: 105, shadow: 1024, samples: 0, px: 1.5, lamps: 0.6 }
    : { step: 2.0, spread: 0.055, rows: 40, far: 28, mirror: true, mirrorScale: 0.5, grass: 3.6, reach: 64, trees: 760, nearTrees: 900, farTrees: 9000, nearDist: 170, shadow: 2048, samples: 4, px: 1.75, lamps: 1 };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  renderer.info.autoReset = false;
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 1, 2);        // the real fog lives in core.js; this only switches it on
  const cam = new THREE.PerspectiveCamera(56, 1, 0.3, 12000); cam.layers.enable(1);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1), key = new THREE.DirectionalLight(0xffffff, 1);
  key.castShadow = true; key.shadow.mapSize.set(Q.shadow, Q.shadow); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.35; key.shadow.camera.layers.enable(1);
  Object.assign(key.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 700 });
  scene.add(hemi, key, key.target);

  const sky = makeSky(), land = new Land(scene, Q), water = makeWater(Q); scene.add(sky, water);
  land.trees.snapshot(renderer);
  const state = { t: 0, s: 0, n: 0, cam, scene, Q, land, hooks, turn: 0, shake: 0, flare: 0, flash: 0, sceneT: hooks.startAt || 0 };
  if (hooks.blast) state.onBlast = hooks.blast;
  const fx = state.fx = new Fx(state), things = state.things = new Things(state);
  fx.things = things;

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.samples }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.75, 1.0), final = new ShaderPass(FINAL); final.renderToScreen = true;
  composer.addPass(new RenderPass(scene, cam)); composer.addPass(bloom); composer.addPass(final);

  let W = 1, H = 1, scale = 1, camY = 0, look = { x: 0, y: 0, tx: 0, ty: 0 }, yaw = 0;
  function resize() {
    W = innerWidth; H = innerHeight;
    const r = Math.min(devicePixelRatio || 1, Q.px, Math.sqrt((phone ? 1.5e6 : 3.4e6) / (W * H))) * scale;
    renderer.setPixelRatio(r); renderer.setSize(W, H, false); composer.setPixelRatio(r); composer.setSize(W, H);
    bloom.resolution.set(W * r / 2, H * r / 2);
    cam.aspect = W / H; cam.fov = W < H ? 68 : 54; cam.updateProjectionMatrix();
    final.uniforms.uAspect.value = W / H; sky.userData.uPx.value = Math.max(1.1, r * 1.25); things.px = H * r / (2 * Math.tan(cam.fov * Math.PI / 360));
    water.getRenderTarget().setSize(Math.round(W * r * Q.mirrorScale), Math.round(H * r * Q.mirrorScale));
  }

  const dir = (o, az, el) => o.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const amb = new THREE.Color(), kc = new THREE.Color();
  function daylight() {
    const n = state.n = nightAt(state.sceneT); U.uN.value = n;
    dir(U.uSun.value, 0.40, 0.075 - n * 0.24); const mz = W < H ? -0.07 : -0.56, my = W < H ? 0.52 : 0.36;
    dir(U.uMoon.value, mz, lerp(0.02, my, smooth(0.15, 1, n)));
    const day = clamp(1 - n * 2.1), night = clamp(n * 1.9 - 0.9);                 // the sun hands over to the moon
    if (day > 0) { dir(U.uKeyDir.value, 0.40, 0.15); kc.setRGB(3.6 * day, 1.62 * day, 0.72 * day); }
    else { dir(U.uKeyDir.value, mz, 0.42); kc.setRGB(0.30 * night, 0.42 * night, 0.78 * night); }
    U.uKey.value.copy(kc).multiplyScalar(1 / 3.14 * 1.6);
    amb.setRGB(lerp(0.66, 0.145, n), lerp(0.46, 0.21, n), lerp(0.70, 0.42, n)); U.uAmb.value.copy(amb);
    hemi.color.copy(amb); hemi.groundColor.setRGB(amb.r * 0.42, amb.g * 0.32, amb.b * 0.30); hemi.intensity = 2.6;
    key.color.copy(kc); key.intensity = 1;
    const f = 95, cx = pathX(-state.s - 60), cz = -state.s - 60, g = f * 2 / Q.shadow * 4;      // move in steps so shadows don't crawl
    key.target.position.set(Math.round(cx / g) * g, 5, Math.round(cz / g) * g); key.position.copy(key.target.position).addScaledVector(U.uKeyDir.value, 340);
  }
  const ground = z => { let m = 0; for (let i = 0; i < 6; i++) m += Math.max(0.5, height(pathX(z - i * 11), z - i * 11)); return m / 6; };
  function camera(dt) {
    const z = -state.s, want = Math.max(ground(z) + 7.2, Math.max(0, height(pathX(z), z)) + 4.6);
    camY = camY ? camY + (want - camY) * Math.min(1, dt * 0.9) : want;
    look.x += (look.tx - look.x) * Math.min(1, dt * 3.2); look.y += (look.ty - look.y) * Math.min(1, dt * 3.2);
    const t = state.t, sh = state.shake * state.shake, ahead = z - 75;
    yaw = Math.atan2(pathX(ahead) - pathX(z), 75);
    cam.position.set(pathX(z) + look.x * 1.6, camY - look.y * 0.8 + Math.sin(t * 0.5) * 0.18, z);
    cam.rotation.set((W < H ? 0.035 : 0.055) - look.y * 0.075 + (Math.random() - 0.5) * sh * 0.03, state.turn - yaw - look.x * 0.17 + (Math.random() - 0.5) * sh * 0.03, -look.x * 0.012 + Math.sin(t * 0.37) * 0.004 + (Math.random() - 0.5) * sh * 0.02, "YXZ");
    cam.updateMatrixWorld();
  }

  let running = false, last = 0, slow = 0, wet = 0;
  function step(dt, all) {
    state.t += dt; state.dt = dt; if (running) state.sceneT += dt;
    state.s += dt * 11.5;
    U.uTime.value = state.t; U.uWind.value = Math.sin(state.t * 0.5) * 0.5 + Math.sin(state.t * 1.3) * 0.2;
    U.uPulse.value = hooks.music ? hooks.music() : 0; bloom.strength = 0.42 + U.uPulse.value * 0.16;
    state.shake *= Math.exp(-dt * 3.2); state.flare *= Math.exp(-dt * 3.5); state.flash *= Math.exp(-dt * 2.6); U.uFlare.value = state.flare;
    final.uniforms.uFlash.value = clamp(state.flash);
    daylight(); camera(dt);
    state.jump = all; land.update(state.s, all); if (state.healing > 0) state.healing -= dt; things.update(dt); fx.update(dt); land.trees.update(state.t, cam.position, fx.burning > 0 || state.healing > 0);
    sky.position.copy(cam.position);
    // only pay for reflections when there is water in view
    if ((wet -= dt) < 0) {
      wet = 0.6; let w = false; const z = -state.s;
      for (let i = 0; i < 26 && !w; i++) for (const d of [-150, -95, -55, -20, 0, 20, 55, 95, 150]) if (height(pathX(z - i * 32) + d, z - i * 32) < 0) { w = true; break; }
      water.visible = w;
    }
    water.position.set(Math.round(cam.position.x / 50) * 50, 0, Math.round(cam.position.z / 50) * 50 - 1500);
  }
  function draw() { renderer.info.reset(); composer.render(); }
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const raw = now - last; last = now;
    if (raw < 250) {                                    // drop the resolution, then the extras, if this device struggles
      slow = slow * 0.97 + (raw > 25 ? 1 : 0) * 0.03;
      if (slow > 0.55) {
        slow = 0;
        if (scale > 0.55) { scale *= 0.82; resize(); }
        else if (Q.mirror) { Q.mirror = false; water.userData.mirror(false); }
        else if (Q.reach > 30) { Q.reach = 28; land.grass.mat.uniforms.uReach.value = 28; }
      }
    }
    step(Math.min(0.05, raw / 1000)); draw();
  }
  addEventListener("resize", () => { resize(); if (!running) draw(); });
  document.addEventListener("visibilitychange", () => { last = performance.now(); });
  resize(); step(0.016, true); land.trees.update(state.t, cam.position, true); draw();
  for (const a of [1.1, 0.6, 0]) { state.turn = a; camera(0.001); draw(); }     // look along the whole turn once, so nothing has to be prepared during it

  const ray = new THREE.Raycaster();
  return {
    state, renderer, step, draw, resize, look,
    start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); },
    stop() { running = false; },
    set running(v) { running = v; },
    mouse(x, y) { look.tx = clamp(x, -1, 1); look.ty = clamp(y, -1, 1); },
    click(x, y, tool) { ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam); things.click(ray.ray, tool || "poke"); },
    turn(a) { state.turn = a; },                        // radians to the left of the way we are travelling
    calm() { fx.clear(); },
    info: () => ({ scale, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, trees: land.trees.kinds.map(k => [k.near[0].count, k.far.count]) }),
  };
}
window.World = { create };
