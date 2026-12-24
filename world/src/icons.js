// Photographs the arsenal for the weapon bar. Run by shots/icons, not part of the page.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { arms } from "./arms.js";
window.icons = () => {
  const c = document.createElement("canvas"), r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(384, 384, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.25;
  const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture, A = arms(m => m), out = {};
  const glow = (col, s) => { const k = document.createElement("canvas"); k.width = k.height = 128; const x = k.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, col + "ff"); g.addColorStop(0.35, col + "77"); g.addColorStop(1, col + "00"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(k), depthWrite: false })); sp.scale.setScalar(s); return sp; };
  const flame = () => { const pts = [[0, -0.5], [0.3, -0.25], [0.34, 0.05], [0.2, 0.45], [0, 1.0]].map(p => new THREE.Vector2(...p)), l = (s, col, z) => { const m = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(24), 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92 })); m.scale.setScalar(s); m.position.set(0, 1.62, z); return m; }; return [l(1, "#ff8a1f", 0), l(0.62, "#ffe08a", 0.35)]; };
  for (const k of Object.keys(A)) {
    const s = new THREE.Scene(), g = A[k](), h = new THREE.Group(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100); s.environment = env; s.environmentIntensity = 0.55;
    if (k === "poke") g.add(...flame());
    h.add(g); const b = new THREE.Box3().setFromObject(g), ct = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2; g.position.sub(ct);
    h.rotation.set(0.35, 0.5, { meteor: 0.3, missile: -0.78, bomb: 0.55, life: -0.22, nuke: 0.5, poke: -0.6 }[k], "ZXY"); s.add(h);
    const key = new THREE.DirectionalLight("#ffd2a0", 4), rim = new THREE.DirectionalLight("#7ea2ff", 5); key.position.set(3, 4, 5); rim.position.set(-4, 2, -3); s.add(key, rim);
    if (k === "meteor") { const f = glow("#ff6a1f", 3.9); f.position.z = -2; s.add(f); } if (k === "poke") { const f = glow("#ff9a3a", 3); f.position.copy(new THREE.Vector3(0, 1.8, 0).sub(ct).applyEuler(h.rotation)).add(new THREE.Vector3(0, 0, -1.5)); s.add(f); } if (k === "life") { const f = glow("#5dff7a", 3.4); f.position.z = -2; s.add(f); }
    cam.position.z = R / Math.sin(12 * Math.PI / 180) * { meteor: 0.98, missile: 0.86, bomb: 0.9, life: 0.92, nuke: 0.88, poke: 0.92 }[k]; r.render(s, cam); out[k] = c.toDataURL("image/png");
  }
  return out;
};
