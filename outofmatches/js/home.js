// Home: the channel's name in the snow at night, two men behind it, one match.
import * as T from './vendor/three.js'
import { build, tex, fetchModel } from './model.js'
import { baked, backdrop, snowfall, Match, clamp, mix } from './engine.js'
import { burnable, Embers, Burn } from './burn.js'
const V = (x, y, z) => new T.Vector3(x, y, z), FOG = [.014, .028, .055, 26]
export class Home {
  constructor(A, eng) {
    this.eng = eng; const s = this.scene = new T.Scene, small = eng.small; this.A = A; this.men = A.men; const h = A.homeInfo, K = A.scales
    const lm = A.homeL; lm.channel = 0; const look = { map: A.homeC, normalMap: A.homeN, normalScale: new T.Vector2(1.1, 1.1), lightMap: lm, lightMapIntensity: Math.PI * K.light }, atlas = baked(look, FOG)
    const sn = A.snowN, g = A.home.find(e => e.n === 'ground').m.g, p = g.attributes.position, u = new Float32Array(p.count * 2), u1 = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); u[i * 2] = x * .62; u[i * 2 + 1] = -y * .62; u1[i * 2] = (x + 7) / 14.5; u1[i * 2 + 1] = 1 - (y + 5.5) / 14.5 }
    g.setAttribute('uv', new T.BufferAttribute(u, 2)); g.setAttribute('uv1', new T.BufferAttribute(u1, 2)); A.groundL.channel = 1
    const snow = baked({ color: '#dfe7ee', normalMap: sn, normalScale: new T.Vector2(.5, .5), lightMap: A.groundL, lightMapIntensity: Math.PI * K.light }, FOG), b = build(A.home, (k, n) => n === 'ground' ? snow : atlas); this.p = b.part; s.add(b.top)
    for (const o of b.all) if (o.isMesh) { o.receiveShadow = true; o.castShadow = o.userData.k && !['nail', 'ns'].includes(o.userData.k) }
    this.post = new T.Group; for (const o of b.all) if (['post', 'cap'].includes(o.userData.k)) this.post.add(o); this.signs = { stories: b.part.signSTORIES, sources: b.part.signSOURCES, about: b.part.signABOUT }; for (const o of Object.values(this.signs)) { this.post.add(o); o.userData.rest = { p: o.position.clone(), q: o.quaternion.clone() }; o.userData.lift = 0; o.userData.mat = burnable(look, FOG); o.traverse(q => { if (q.isMesh) q.material = o.userData.mat }) } s.add(this.post)
    this.embers = new Embers(small ? 110 : 170); s.add(this.embers.o); this.burn = null
    this.letters = Object.keys(b.part).filter(k => /^L\d+$/.test(k)).map(k => { const o = b.part[k]; o.userData.j = 0; o.userData.q = o.quaternion.clone(); return o })
    const bg = backdrop(A.homeBg, K.homeBg, 54, 33.75); bg.position.set(.46, 19, .98); s.add(bg); this.bg = bg
    for (const [q, c, k] of [[[3.5, -4, 3], '#4f7cc4', 95 / Math.PI], [[-3.4, 2.6, 2.6], '#5f8fd8', 170 / Math.PI], [[3.6, 2.4, 2.4], '#5f8fd8', 110 / Math.PI]]) { const l = new T.PointLight(c, k, 0, 2); l.position.set(...q); s.add(l) }
    const hemi = new T.HemisphereLight('#2b538c', '#6d7f9c', 1.25); hemi.position.set(0, 0, 1); s.add(hemi)
    this.snow = snowfall(small ? 170 : 300, [11, 7, 6.4], [.5, -.4, 2.6], .021); s.add(this.snow)
    this.match = new Match(small); this.match.power = 6.4; this.match.add(s)
    this.porch = new T.SpotLight('#ffe2bd', 0, 2.6, .75, .8, 1.2); this.porch.position.set(0, -5.3, 1.9); this.porch.target.position.set(0, -3.5, 1.2); s.add(this.porch, this.porch.target)   // phones: keeps the signs readable when the match is far away
    this.cam = new T.PerspectiveCamera(30, 1, .1, 80); this.target = V(0, 0, 0); this.par = new T.Vector2; this.ray = new T.Raycaster; this.gl = 0; this.side = V(0, 0, 0); this.look = V(.13, -.8, 1)
    const hh = h.hh; this.pose = { E: { at: V(...h.E), yaw: 10, lean: 9, roll: 3, hands: [[-.25, -.43, hh + .05], [.20, -.43, hh + .06]], hrot: [[96, 0, 8], [96, 0, -8]] }, I: { at: V(...h.I), yaw: -10, lean: 10, roll: -4, hands: [[-.22, -.43, hh - .01], [.24, -.43, hh]], hrot: [[96, 0, 8], [96, 0, -8]], wave: [1, [.40, -.36, hh + .46]] } }
    this.head = { E: V(0, 0, 0), I: V(0, 0, 0) }
  }
  enter() { for (const m of Object.values(this.men)) this.scene.add(m.root); this.match.want = 1; this.match.on = 0; this.burn = null; this.lit = null; for (const o of Object.values(this.signs)) { o.visible = true; o.userData.mat.userData.burn.front.value = -1; o.userData.lift = 0 } }
  /** a click on a board sets it alight. Returns how long to wait before leaving, in ms */
  press(k) {
    const o = this.signs[k]; if (!o || this.burn) return 0; const [x0, x1, z0, z1, y] = this.span(o), g = this.match.g.position, from = V(clamp(g.x, x0, x1), y, clamp(g.z, z0, z1)); this.burn = new Burn(o, o.userData.mat, [x0, x1, z0, z1, y, this.post.scale.x], from, this.embers); this.match.flare(); this.men.E.react('jump'); return 1000
  }
  span(o) { o.updateWorldMatrix(true, false); const b = new T.Box3; for (const x of [-.47, .47]) for (const z of [-.115, .145]) b.expandByPoint(V(x, -.035, z).applyMatrix4(o.matrixWorld)); return [b.min.x, b.max.x, b.min.z, b.max.z, b.min.y] }
  leave() { if (!this.burn) this.match.out(); else this.match.want = 0 }
  size(w, h) {
    const a = w / h, c = this.cam; this.tall = a < 1; c.aspect = a
    if (this.tall) {      // phone: camera higher up, the signpost comes to the front under the letters
      this.base = V(0, -7, 2.55); this.target.set(0, 0, 2.55 - 7 * Math.tan(.305)); const need = Math.atan(1.60 / 7) ; c.fov = Math.max(47, 2 * Math.atan(Math.tan(need) / a) * 57.3); const k = a > .62 ? 1.0 : 1.10, Y = -3.5, th = this.base.z - (7 + Y) * Math.tan(.305 + Math.atan(.305 * Math.tan(c.fov / 114.6)))   // the top sign starts just under the letters
      this.porch.intensity = 5; this.post.scale.setScalar(k); this.post.position.set(-2.105 * k, Y, th - (this.signs.stories.userData.rest.p.z + .13) * k)
    } else { this.porch.intensity = 0; this.base = V(.52, -5.0, .98); this.target.set(.52, 0, .80); const hw = Math.max(2.36, 1.24 * a); c.fov = 2 * Math.atan(hw / a / 5) * 57.3; this.post.scale.setScalar(1); this.post.position.set(0, 0, 0) }
    c.updateProjectionMatrix(); this.place(0, 0)
  }
  place(x, y) { const k = this.tall ? .30 : .34; this.cam.position.set(this.base.x + x * k, this.base.y + Math.abs(x) * .05, Math.max(.45, this.base.z - y * k * .5)); this.cam.lookAt(this.target); this.cam.updateMatrixWorld() }
  /** pointer (-1..1) -> the place in the scene where the match goes: just in front of the letters, never under the snow */
  spot(nx, ny, out) {
    this.ray.setFromCamera({ x: nx, y: ny }, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction, Y = this.tall && ny < -.10 ? mix(-.8, -4.15, clamp((-.10 - ny) / .16, 0, 1)) : -.8; let t = (Y - o.y) / d.y
    if (d.z < 0) t = Math.min(t, (.20 - o.z) / d.z); return out.copy(o).addScaledVector(d, Math.max(1.2, t))
  }
  /** the same pointer line, met at the depth already in p */
  spotAt(nx, ny, p) { const y = p.y; this.ray.setFromCamera({ x: nx, y: ny }, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction; p.copy(o).addScaledVector(d, (y - o.y) / d.y) }
  tick(dt, M, still) {
    // M: x, y pointer (-1..1, y up), sign = hovered sign, down
    const e = 1 - Math.exp(-dt * 5); if (!still) { this.par.x += (M.x - this.par.x) * e; this.par.y += (-M.y - this.par.y) * e } this.place(this.par.x, this.par.y)
    const m = this.match, g = m.g; this.spot(M.x, M.y, g.position); g.scale.setScalar(this.cam.position.distanceTo(g.position) / (this.tall ? 7.4 : 4.6) * (this.tall ? 1.35 : 1)); g.visible = m.on > .02 || m.want
    // the match is always the pointer. Held to a board it lights it up and starts to scorch it; a click burns it
    const sg = this.signs[M.sign]; this.gl += ((sg ? 1 : 0) - this.gl) * (1 - Math.exp(-dt * 12)); if (sg && !this.burn) { this.span(sg); g.position.y = Math.min(g.position.y, sg.getWorldPosition(this.side).y - .17 * this.post.scale.x); this.spotAt(M.x, M.y, g.position) }
    m.at ||= g.position.clone(); const to = g.position.clone(); to.y -= .34 * this.gl; to.x = clamp(to.x, -2.6, 3); to.z = clamp(to.z, .16, 2.1); m.at.lerp(to, 1 - Math.exp(-dt * 24)); m.power = mix(6.4, 3.6, this.gl) * (this.burn ? 1.9 : 1)
    for (const [k, o] of Object.entries(this.signs)) { const b = o.userData.mat.userData.burn; b.heat.value += ((M.sign === k && m.want ? 1 : 0) - b.heat.value) * (1 - Math.exp(-dt * (M.sign === k ? 1.1 : 5))); if (M.sign === k) b.at.value.set(g.position.x, 0, g.position.z + .05) }
    if (sg && !still && !this.burn && Math.random() < dt * 5) this.embers.add(3, g.position.x, g.position.y - .02, g.position.z + .22, .10, 1.1, 0, .32)
    if (this.burn) this.burn.tick(dt); this.embers.tick(dt, this.snow.material.uniforms.px.value)
    m.tick(dt, still); this.look.copy(g.position); this.look.z += .1 * g.scale.x; if (this.look.y < -1.2) this.look.y = -1.2 - (-1.2 - this.look.y) * .6
    const big = m.big > 1.2; this.men.E.tick(dt, this.pose.E, this.look, m.want ? (big ? 'shock' : 'hope') : 'worry', still); this.men.I.tick(dt, this.pose.I, this.look, m.want ? (big ? 'shock' : 'hope') : 'worry', still)
    for (const [k, o] of Object.entries(this.signs)) { const u = o.userData; u.lift += ((M.sign === k && !this.burn) - u.lift) * (1 - Math.exp(-dt * 12)); o.position.copy(u.rest.p); if (this.burn && this.burn.o === o) continue; o.position.y -= .06 * u.lift; o.quaternion.copy(u.rest.q); o.rotateX(.05 * u.lift); o.scale.setScalar(1 + .04 * u.lift) }
    for (const o of this.letters) { const u = o.userData; if (u.j > .002) { u.j *= Math.exp(-dt * 3.2); u.t = (u.t || 0) + dt; o.quaternion.copy(u.q); o.rotateZ(.09 * u.j * Math.sin(u.t * 21)); } }
    this.snow.material.uniforms.t.value += still ? 0 : dt; this.snow.material.uniforms.px.value = this.eng.h * this.eng.dpr / Math.tan(this.cam.fov / 114.6) / 2; this.snow.material.uniforms.fire.value.copy(m.light.position); this.snow.material.uniforms.lit.value = m.on * m.big; m.smoke.material.uniforms.px.value = this.snow.material.uniforms.px.value
  }
  /** what is under the pointer: E, I or a letter */
  hit(nx, ny) {
    this.ray.setFromCamera({ x: nx, y: ny }, this.cam); const r = this.ray.ray
    for (const k of ['E', 'I']) { const c = V(0, 0, .12).applyMatrix4(this.men[k].p.head.matrixWorld); if (r.distanceToPoint(c) < .25) return k }
    const h = this.ray.intersectObjects(this.letters, false)[0]; return h ? h.object : null
  }
  rect(k) { const o = this.signs[k], c = []; for (const x of [-.47, .47]) for (const z of [-.115, .125]) c.push(V(x, -.03, z).applyMatrix4(o.matrixWorld).project(this.cam)); const X = c.map(v => (v.x + 1) / 2 * this.eng.w), Y = c.map(v => (1 - v.y) / 2 * this.eng.h); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }
}
