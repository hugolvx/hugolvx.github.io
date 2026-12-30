// Things the newer pages share: name boards and papers drawn on the spot, threads, pins, and the plumbing every page needs.
import * as T from './vendor/three.js'
import { baked, Match, clamp } from './engine.js'
import { burnable, Embers, Burn } from './burn.js'
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rad = d => d * Math.PI / 180
const pic = u => new Promise((ok, no) => { const i = new Image; i.onload = () => ok(i); i.onerror = () => no(Error(u)); i.src = u })
let kit; export const props = () => kit ||= Promise.all([pic('assets/sign-red.webp'), pic('assets/sign-cream.webp'), pic('assets/paper.webp'), ...['Anton', '"Caveat Brush"', '"Special Elite"', '700 40px "Josefin Sans"'].map(f => document.fonts.load(f.includes('px') ? f : `40px ${f}`))]).then(([red, cream, paper]) => ({ red, cream, paper }))
/** one flat colour used as baked light, for things that were not lit in advance */
export function even(hex) { const c = new T.Color(hex), t = new T.DataTexture(new Uint8Array([c.r * 255, c.g * 255, c.b * 255, 255]), 1, 1, T.RGBAFormat); t.needsUpdate = true; t.channel = 0; return t }
export function drawn(w, h, draw) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); draw(c.getContext('2d'), c.width, c.height); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
/** words broken into lines that fit */
export function wrap(g, t, w) { const L = []; let l = ''; for (const q of String(t).split(' ')) { const n = l ? l + ' ' + q : q; if (l && g.measureText(n).width > w) { L.push(l); l = q } else l = n } if (l) L.push(l); return L }
const FACE = '700 PXpx "Josefin Sans"'
/** a painted name board like the ones in the film, h tall. Faces us (-y), standing up */
export function board(P, text, { h = .2, red = 0, light = null, power = 1, fog = null, px = 150, min = 0 } = {}) {
  const k = px / 164, fs = 74 * k, m = document.createElement('canvas').getContext('2d'); m.font = FACE.replace('PX', fs); m.letterSpacing = 5 * k + 'px'; const tw = m.measureText(text).width, W = Math.max(min * px / h, tw + 132 * k), im = red ? P.red : P.cream
  const t = drawn(W, px, (g, w, hh) => { const c = 60 * k; g.drawImage(im, 3, 3, 60, 157, 0, 0, c, hh); g.drawImage(im, 63, 3, 598, 157, c, 0, w - 2 * c, hh); g.drawImage(im, 661, 3, 60, 157, w - c, 0, c, hh); g.font = FACE.replace('PX', fs); g.letterSpacing = 5 * k + 'px'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const x = w / 2 + 2 * k, y = hh * .5 + fs * .335; g.fillStyle = red ? 'rgba(60,8,0,.55)' : 'rgba(255,250,235,.8)'; g.fillText(text, x + 1.6 * k, y + 2.4 * k); g.fillStyle = red ? '#f6e6c6' : '#3a2f25'; g.fillText(text, x, y) })
  const w = h * W / px, q = new T.BoxGeometry(w, .032, h), p = q.attributes.position, n = q.attributes.normal, u = q.attributes.uv; for (let i = 0; i < p.count; i++) n.getY(i) < -.5 ? u.setXY(i, p.getX(i) / w + .5, p.getZ(i) / h + .5) : u.setXY(i, .5, .03)
  const mat = burnable({ map: t, lightMap: light, lightMapIntensity: Math.PI * power, roughness: .8 }, fog), o = new T.Mesh(q, mat); o.castShadow = o.receiveShadow = true; o.userData = { w, h, mat, lift: 0 }; return o
}
export function rest(o) { o.userData.rest = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.x }; return o }
export function string(pts, r, mat) { const o = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), pts.length * 7, r, 5), mat); o.castShadow = true; return o }
export class Page {
  constructor(A, eng) { this.A = A; this.eng = eng; this.small = eng.small; this.men = A.men; this.scene = new T.Scene; this.cam = new T.PerspectiveCamera(30, 1, .1, 80); this.scene.add(this.cam); this.ray = new T.Raycaster; this.par = new T.Vector2; this.signs = {}; this.t = 0; this.burn = null; this.pointer = 'finger'; this.links = [] }
  sign(k, o, w, h) { o.userData.w ||= w; o.userData.h ||= h; o.userData.lift = 0; this.signs[k] = o; return o }
  torch(power, n) { this.pointer = 'match'; this.match = new Match(this.small); this.match.power = this.power = power; this.match.add(this.scene); this.embers = new Embers(n || (this.small ? 110 : 170)); this.scene.add(this.embers.o) }
  get px() { return this.eng.h * this.eng.dpr / Math.tan(this.cam.fov / 114.6) / 2 }
  /** the place under the pointer on an upright sheet at depth y */
  at(nx, ny, y, out = V()) { this.ray.setFromCamera({ x: nx, y: ny }, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction; return out.copy(o).addScaledVector(d, (y - o.y) / d.y) }
  floor(nx, ny, z, out = V()) { this.ray.setFromCamera({ x: nx, y: ny }, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction; return out.copy(o).addScaledVector(d, (z - o.z) / d.z) }
  span(o) { o.updateWorldMatrix(true, false); const b = new T.Box3, { w, h } = o.userData; for (const x of [-w / 2, w / 2]) for (const z of [-h / 2, h / 2]) b.expandByPoint(V(x, -.03, z).applyMatrix4(o.matrixWorld)); return [b.min.x, b.max.x, b.min.z, b.max.z, b.min.y] }
  corners(o, x0, x1, z0, z1, y = -.02) { const X = [], Y = []; for (const x of [x0, x1]) for (const z of [z0, z1]) { const c = V(x, y, z).applyMatrix4(o.matrixWorld).project(this.cam); X.push((c.x + 1) / 2 * this.eng.w); Y.push((1 - c.y) / 2 * this.eng.h) } return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }
  rect(k) { const o = this.signs[k]; if (!o || !o.visible) return null; const { w, h } = o.userData; return this.corners(o, -w / 2, w / 2, -h / 2, h / 2) }
  /** a click on a name board. With a match in the hand it burns first */
  press(k) {
    const o = this.signs[k], mat = o?.userData.mat; if (!mat || !this.match || this.match.on < .3) return 0; if (this.burn && this.burn.t < 1) return 0; const [x0, x1, z0, z1, y] = this.span(o), g = this.match.g.position, k2 = (z1 - z0) / .26
    this.burn = new Burn(o, mat, [x0, x1, z0, z1, y, clamp(k2, .7, 1.3)], V(clamp(g.x, x0, x1), y, clamp(g.z, z0, z1)), this.embers); this.match.flare(); return 1000
  }
  whole() { this.burn = null; for (const o of Object.values(this.signs)) { const m = o.userData.mat; if (m) { o.visible = true; m.userData.burn.front.value = -1; m.userData.burn.heat.value = 0 } o.userData.lift = 0 } }
  lifts(dt, M, by = .06, tilt = .05) {
    for (const [k, o] of Object.entries(this.signs)) { const u = o.userData, b = u.mat?.userData.burn, on = M.sign === k && !this.burn; u.lift += (on - u.lift) * (1 - Math.exp(-dt * 12)); if (this.burn?.o === o || !u.rest) continue; o.position.copy(u.rest.p); o.quaternion.copy(u.rest.q); o.translateY(-by * u.lift); o.rotateX(tilt * u.lift); o.scale.setScalar(u.rest.s * (1 + .04 * u.lift))
      if (b && this.match) { b.heat.value += ((on && this.match.want ? 1 : 0) - b.heat.value) * (1 - Math.exp(-dt * (on ? 1.1 : 5))); if (on) b.at.value.set(this.match.g.position.x, 0, this.match.g.position.z + .05) } }
  }
  fire(dt, M, still) { const g = this.match.g.position; if (this.signs[M.sign]?.userData.mat && this.match.want && !still && !this.burn && Math.random() < dt * 5) this.embers.add(3, g.x, g.y - .02, g.z + .2 * this.match.g.scale.x, .10, 1.1, 0, .32); if (this.burn) this.burn.tick(dt); this.embers.tick(dt, this.px); this.match.smoke.material.uniforms.px.value = this.px }
  /** men stand in for each page: carry both roots over, at a size */
  stage(sets) { for (const [k, o] of Object.entries(sets)) o.add(this.men[k].root) }
  leave() { if (this.match) { if (!this.burn) this.match.out(); else this.match.want = 0 } }
  hit() { return null }
  face(k, nx, ny, r = .25) { this.ray.setFromCamera({ x: nx, y: ny }, this.cam); const m = this.men[k].p.head, c = V(0, 0, .12).applyMatrix4(m.matrixWorld), s = V().setFromMatrixScale(m.matrixWorld).x; return this.ray.ray.distanceToPoint(c) < r * s }
}
