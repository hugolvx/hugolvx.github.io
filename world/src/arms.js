// The things in the arsenal. Used by the scene, and by icons.js to photograph them for the weapon bar.
import * as THREE from "three";
import { perlin } from "./core.js";

export function arms(wrap) {
  const metal = (c, r = 0.42, m = 0.55, e = 0) => wrap(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e }));
  const white = metal("#e4e1e6", 0.35, 0.3), dark = metal("#25232d", 0.35, 0.7), steel = metal("#565a64", 0.38, 0.75), red = metal("#c9402c", 0.4, 0.2), yel = metal("#e6b021", 0.45, 0.25), green = metal("#2f9a4a", 0.25, 0.35, "#07300f"), leaf = metal("#a8f5a0", 0.4, 0, "#1f7a2c"), brass = metal("#c79a4b", 0.3, 0.85);
  const rock = wrap(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, vertexColors: true }));
  const mk = (...a) => { const g = new THREE.Group(); for (const [geo, mat, y] of a) { const x = new THREE.Mesh(geo, mat); x.position.y = y || 0; x.castShadow = true; g.add(x); } return g; };
  const cyl = (a, b, h, n = 28, open) => new THREE.CylinderGeometry(a, b, h, n, 1, open), ring = (r, t) => new THREE.TorusGeometry(r, t, 10, 36).rotateX(Math.PI / 2);
  const fins = (pts, n, r) => Array.from({ length: n }, (_, i) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }); g.translate(r, 0, -0.035); g.rotateY(i / n * Math.PI * 2 + Math.PI / 4); return g; });
  let stone;
  const boulder = () => { if (stone) return stone; const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = perlin(x * 1.7 + z + 5, y * 1.7 - z * 0.7 + 9) * 0.24 + perlin(x * 4 + z * 2.3, y * 4 + z * 1.6 + 3) * 0.13, crack = Math.max(0, 1 - Math.abs(perlin(x * 2.2 + z * 1.4 + 20, y * 2.2 + z * 1.1)* 1.0) * 9) ** 2.6, k = 1 + n - crack * 0.07; p.setXYZ(i, x * k, y * k, z * k); col.set([0.075 + crack * 5, 0.05 + crack * 1.05, 0.045 + crack * 0.08], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return stone = g; };
  return {
    meteor: () => mk([boulder(), rock]),
    missile: () => mk([cyl(0.24, 0.24, 2.4), white], [new THREE.SphereGeometry(0.24, 28, 16, 0, 6.2832, 0, 1.5708).scale(1, 3.4, 1), red, 1.2], [cyl(0.247, 0.247, 0.14), red, 0.75], [cyl(0.247, 0.247, 0.05), dark, 0.55], [cyl(0.247, 0.247, 0.3), steel, -0.95], [cyl(0.15, 0.24, 0.26, 28, true), dark, -1.32], ...fins([[0, 0], [0.55, -0.42], [0.55, -0.78], [0, -0.62]], 4, 0.2).map(f => [f, red, -0.45]), ...fins([[0, 0], [0.26, -0.24], [0.26, -0.4], [0, -0.36]], 4, 0.2).map(f => [f, dark, 0.35])),
    bomb: () => mk([new THREE.SphereGeometry(0.75, 36, 24).scale(1, 1.45, 1), steel], [cyl(0.765, 0.765, 0.16), yel, 0.05], [cyl(0.16, 0.2, 0.2), brass, -1.1], [cyl(0.5, 0.3, 0.7, 28, true), dark, 1.2], ...fins([[0, -0.4], [0.5, 0.15], [0.5, 0.75], [0, 0.75]], 4, 0.18).map(f => [f, dark, 1.0]), [ring(0.68, 0.05), dark, 1.7]),
    life: () => mk([new THREE.SphereGeometry(0.8, 40, 26), green], [ring(0.81, 0.06), brass], [cyl(0.2, 0.26, 0.22), brass, 0.82], [new THREE.SphereGeometry(0.34, 20, 14).scale(0.5, 1.15, 0.16).rotateZ(-0.75).translate(0.3, 0.34, 0), leaf, 0.85], [new THREE.SphereGeometry(0.3, 20, 14).scale(0.5, 1.15, 0.16).rotateZ(0.8).translate(-0.27, 0.27, 0), leaf, 0.85]),
    nuke: () => mk([new THREE.CapsuleGeometry(0.9, 2.0, 12, 36), metal("#5d6258", 0.5, 0.45)], [cyl(0.915, 0.915, 0.34, 36), yel, 0.35], [cyl(0.917, 0.917, 0.07, 36), dark, 0.35], [cyl(0.915, 0.915, 0.12, 36), yel, -0.6], [new THREE.SphereGeometry(0.42, 24, 12, 0, 6.2832, 1.5708, 1.5708), red, -1.56], [cyl(1.0, 0.55, 0.8, 36, true), dark, 2.0], ...fins([[0, -0.7], [0.75, 0], [0.75, 0.75], [0, 0.75]], 4, 0.4).map(f => [f, dark, 1.8]), [ring(1.12, 0.07), dark, 2.5]),
    poke: () => { const g = mk([new THREE.BoxGeometry(0.17, 2.5, 0.17), metal("#d8b27a", 0.8, 0)], [new THREE.SphereGeometry(0.21, 20, 14).scale(1, 1.45, 1), red, 1.35]); return g; },     // a match: what a plain click does
  };
}
