// Chapters: a model map of Greenland. The two men walk to wherever each chapter happens, and a photo plays a moment from it.
import * as T from './vendor/three.js'
import { build } from './model.js'
import { baked, clamp, mix, smooth } from './engine.js'
import { Page, V, rad, board, rest, even, drawn, string } from './props.js'
// where each chapter happens (as in the film's own map), and where its board lies on a wide screen: x, y, turn
const SPOT = ['shan', 'fjord', 'fjord', 'mid1', 'mid2', 'dan', 'shan', 'bass', 'wal', 'bass', 'bass', 'bass'], AT = [[5.56, 3.04, -2], [3.62, 5.20, -1.5], [.30, 4.98, 2], [.86, 4.12, -3], [1.0, 3.44, 2.5], [.98, 2.76, -2], [5.62, 2.62, 2], [5.50, 2.20, -1.5], [5.30, 1.78, 2], [5.62, 1.36, -1.5], [5.46, .94, 2], [5.56, .52, -1.5]], X = Math.PI / 2
export class Chapters extends Page {
  constructor(A, eng) {
    super(A, eng); const s = this.scene, C = this.S = A.C.stories[0], P = A.P, small = eng.small; A.mapL.channel = 0; const mat = baked({ map: A.mapC, lightMap: A.mapL, lightMapIntensity: Math.PI * A.scales.map * .92 }), b = build(A.map, () => mat); s.add(b.top); for (const o of b.all) if (o.isMesh) o.receiveShadow = true
    const sheet = new T.Mesh(new T.PlaneGeometry(60, 50), baked({ color: '#8f7446', lightMap: even('#c9c2b4'), lightMapIntensity: Math.PI * .22 })); sheet.position.z = -.16; s.add(sheet); const day = this.day = even('#c9c2b4'); const R = A.route, pt = R.pts, line = R.route.map(q => V(...q)); this.way = [...line, V(...pt.bass), V(...pt.wal)]; this.len = [0]; for (let i = 1; i < this.way.length; i++) this.len.push(this.len[i - 1] + this.way[i].distanceTo(this.way[i - 1])); this.spot = {}; for (const k in pt) { let bi = 0, bd = 9; this.way.forEach((q, i) => { const d = q.distanceTo(V(...pt[k])); if (d < bd - 1e-4) { bd = d; bi = i } }); this.spot[k] = this.len[bi]; if (bd > .1) { let bl = 0; bd = 9; for (let l = 0; l < this.len.at(-1); l += .02) { const d = this.on(l).distanceTo(V(...pt[k])); if (d < bd) { bd = d; bl = l } } this.spot[k] = bl } }
    // the route, one dash at a time
    const dash = new T.BoxGeometry(.075, .034, .016), dm = this.dm = baked({ color: '#b3301f', lightMap: day, lightMapIntensity: Math.PI * .5 }), hot = baked({ color: '#e8542c', lightMap: day, lightMapIntensity: Math.PI * 1.1 }); this.dashes = []; this.dmh = hot; for (let l = .10; l < this.len.at(-1) - .04; l += .125) { const o = new T.Mesh(dash, dm), a = this.on(l - .02), c = this.on(l + .02); o.position.copy(this.on(l)); o.position.z += .022; o.rotation.z = Math.atan2(c.y - a.y, c.x - a.x); o.userData.l = l; s.add(o); this.dashes.push(o) }
    this.tm = baked({ color: '#a8261c', lightMap: day, lightMapIntensity: Math.PI * .5 }); this.th = baked({ color: '#ff7a3c', lightMap: day, lightMapIntensity: Math.PI * 1.2 })
    // boards. The picked one is red
    this.cream = []; this.red = []; C.chapters.forEach(([t, n], i) => { const w = `${t}  ${n.toUpperCase()}`; for (const red of [0, 1]) { const o = board(P, w, { h: .232, red, light: day, power: red ? .75 : .74, px: small ? 120 : 140 }); (red ? this.red : this.cream).push(o); s.add(o) } })
    for (const [k, t, red] of [['home', 'OUT OF MATCHES', 1], ['stories', 'STORIES', 0], ['window', 'BACK TO THE WINDOW', 0], ['next', 'NEXT', 0], ['prev', 'BACK', 0]]) s.add(this.sign(k, board(P, t, { h: .27, red, light: day, power: .72 })))
    // the photo
    const ph = this.photo = new T.Group, bg = new T.BoxGeometry(1.76, .018, 1.30); this.film = A.film ||= {}; const back = new T.Mesh(bg, baked({ color: '#e9e0c8', lightMap: day, lightMapIntensity: Math.PI * .55, roughness: .6 })); back.castShadow = true; ph.add(back); this.pm = new T.MeshBasicMaterial({ color: '#000' }); const pg = new T.PlaneGeometry(1.60, .90); pg.rotateX(X); this.pic = new T.Mesh(pg, this.pm); this.pic.position.set(0, -.0105, .13); ph.add(this.pic); this.cap = new T.Mesh(new T.PlaneGeometry(1.6, .24).rotateX(X), null); this.cap.position.set(0, -.0105, -.47); ph.add(this.cap); ph.userData = { w: 1.76, h: 1.30 }; s.add(ph); this.signs.photo = ph; ph.userData.lift = 0
    const pin = this.pin = new T.Mesh(new T.SphereGeometry(.05, 14, 10), baked({ color: '#a82a1c', lightMap: day, lightMapIntensity: Math.PI * .6, roughness: .3 })); pin.position.set(0, -.04, .60); ph.add(pin); this.caps = {}
    this.seat = {}; for (const [k, dx] of [['E', -.15], ['I', .17]]) { const g = this.seat[k] = new T.Group; g.userData.dx = dx; s.add(g) } this.l = this.spot.shan; this.k = 0
    this.sun = new T.SpotLight('#ffc890', 74, 0, .60, .8, 2); this.sun.position.set(1.2, -1.2, 5.2); this.sun.target.position.set(2.9, 2.6, 0); this.sun.castShadow = true; const q = this.sun.shadow; q.mapSize.set(small ? 1024 : 1536, small ? 1024 : 1536); q.camera.near = 2; q.camera.far = 9; q.bias = -.0006; q.normalBias = .01; q.radius = 4; q.intensity = .85; s.add(this.sun, this.sun.target)
    const h = new T.HemisphereLight('#a9c1e4', '#7a6a58', 1.7); h.position.set(0, 0, 1); s.add(h)
    const url = i => { const [t] = C.chapters[i], sec = t.split(':').reduce((a, b) => a * 60 + +b, 0); return C.youtubeUrl ? { out: C.youtubeUrl + (C.youtubeUrl.includes('?') ? '&' : '?') + 't=' + sec } : { href: '#map-watch' } }; this.url = url
    this.links = [{ k: 'home', text: 'Out of Matches, home', href: '#home' }, { k: 'window', text: C.title + ': back to the window', href: '#arctic' }, { k: 'stories', text: 'Stories', href: '#stories' }, ...C.chapters.map(([t, n], i) => ({ k: 'c' + i, text: `${t} ${n}: watch`, ...url(i) })), { k: 'photo', text: 'Watch this chapter', href: '#map-watch' }, { k: 'prev', text: 'The chapter before', run: () => this.pick(this.k - 1, 1) }, { k: 'next', text: 'The next chapter', run: () => this.pick(this.k + 1, 1) }]
  }
  /** the place l along the route */
  on(l) { l = clamp(l, 0, this.len.at(-1)); let i = 1; while (i < this.len.length - 1 && this.len[i] < l) i++; return this.way[i - 1].clone().lerp(this.way[i], (l - this.len[i - 1]) / Math.max(1e-6, this.len[i] - this.len[i - 1])) }
  sheet(i) { return this.film[i] ||= new Promise(ok => { new T.TextureLoader().load(`assets/film/${i}.webp`, t => { t.colorSpace = T.SRGBColorSpace; t.repeat.set(1 / 4, 1 / 3); ok(t) }, undefined, () => ok(null)) }) }
  pick(i, byHand) {
    const n = this.S.chapters.length; i = (i + n) % n; if (byHand) this.idle = 0; if (i === this.k && this.pm.map) return; this.k = i; this.age = 0; this.photo.userData.shake = 1
    this.sheet(i).then(t => { if (!t || this.k !== i) return; this.pm.map = t; this.pm.color.set('#e9e4dc'); this.pm.toneMapped = false; this.pm.needsUpdate = true; this.age = 0 }); this.sheet((i + 1) % n)
    this.cap.material = this.caps[i] ||= baked({ transparent: true, map: drawn(480, 72, (g, W, H) => { g.fillStyle = '#7c2a1c'; g.textAlign = 'center'; let s = 58; do g.font = `${s -= 2}px "Caveat Brush"`; while (g.measureText(this.S.chapters[i][1]).width > W * .97); g.fillText(this.S.chapters[i][1], W / 2, H * .66) }), lightMap: this.day, lightMapIntensity: Math.PI * .7 })
  }
  size(w, h) {
    const a = w / h, c = this.cam, tall = this.tall = a < 1; c.aspect = a; for (const o of this.threads || []) if (o) { this.scene.remove(o); o.geometry.dispose() } this.threads = []; const S = this.signs
    const lay = (o, x, y, z, r = 0, s = 1, t = 0) => { this.scene.add(o); o.position.set(x, y, z); o.rotation.set(-X + rad(t), 0, 0); o.rotation.order = 'ZYX'; o.rotation.z = 0; o.rotateY(rad(-r)); o.scale.setScalar(s); rest(o) }
    if (tall) {
      const D = 4, Q = .34, hh = this.hh = Math.max(1.02 / a, 1.75), hw = hh * a; c.fov = 2 * Math.atan(hh / D) * 57.3; const hud = (o, x, y, s = 1, r = 0) => { this.cam.add(o); o.position.set(x * Q, y * Q, -D * Q); o.rotation.set(-X, 0, 0); o.rotateY(rad(-r)); o.scale.setScalar(s * Q); rest(o) }
      const by = -hh; hud(S.home, 0, hh - .24, 1.1, -1); hud(S.photo, 0, by + 1.18, .93, 1.5); hud(S.prev, -hw + .36, by + .20, 1.0, 1); hud(S.next, hw - .36, by + .20, 1.0, -1); this.red.forEach(o => { const s = Math.min(.95, (hw * 2 - .10) / o.userData.w); hud(o, 0, by + 1.98, s, -1) }); this.cream.forEach(o => o.visible = false); S.stories.visible = false; hud(S.window, 0, hh - .56, .74, 1); S.photo.visible = S.prev.visible = S.next.visible = true; this.big = a > .52 ? .34 : .40; this.drop = a > .52 ? .24 : .50
    } else {
      this.cream.concat(this.red).forEach((o, i) => { const j = i % 12, [x, y, r] = AT[j]; lay(o, x, y, .20 + (x < 3 ? .06 : 0), r, (i > 11 ? 1.1 : 1) * (y > 4 ? 1.14 : 1)) }); lay(S.home, .92, 1.56, .26, -1.5, 1.15, 10); lay(S.window, .86, 1.10, .26, 2, .95, 10); lay(S.stories, .55, .68, .26, -2, .95, 10); S.prev.visible = S.next.visible = false; S.stories.visible = true; lay(S.photo, 5.66, 4.22, .52, -3, 1.06, 30); this.big = .36
      AT.forEach(([x, y, r], i) => { if (i === 1) return this.threads.push(null); const o = this.cream[i], W = o.userData.w / 2 * o.scale.x, d = x < 3 ? 1 : -1, e = V(x + d * W, y - d * Math.sin(rad(-r)) * W, x < 3 ? .27 : .21), g = this.on(this.spot[SPOT[i]]); g.z += .05; const t = string([e, e.clone().lerp(g, .5).add(V(0, 0, .10)), g], .0085, this.tm); this.threads.push(t); this.scene.add(t) })
      const hw = Math.max(3.42, 2.72 * a); c.fov = 2 * Math.atan(hw / a / 7.75) * 57.3
    }
    c.updateProjectionMatrix(); this.place(0, 0); this.show()
  }
  show() { this.red.forEach((o, i) => o.visible = i === this.k); if (!this.tall) this.cream.forEach((o, i) => o.visible = i !== this.k); this.threads.forEach((o, i) => { if (o) o.material = i === this.k ? this.th : this.tm }) }
  place(x, y) {
    if (this.tall) { const p = this.p2 ||= this.on(this.l); this.cam.position.set(p.x + .02 + x * .1, p.y - 2.62 + y * .1, 3.15); this.cam.up.set(0, 0, 1); this.cam.lookAt(p.x + .02, p.y - this.drop, 0) } else { this.cam.position.set(3.14 + x * .25, -1.05 + y * .15, 6.9); this.cam.lookAt(3.14, 2.62, 0) } this.cam.updateMatrixWorld()
  }
  enter(still) { this.stage(this.seat); for (const g of Object.values(this.seat)) g.visible = true; this.idle = still ? -1e9 : 0; const k = this.k; this.k = -1; this.pick(k); this.show(); for (const m of Object.values(this.men)) m.near = 0 }
  leave() { }
  press(k, touch) { if (k[0] === 'c' && touch && !this.tall && +k.slice(1) !== this.k) { this.pick(+k.slice(1), 1); return -1 } return 0 }
  /** swipe */
  scroll(d, glide, dx) { if (this.tall && glide && Math.abs(dx) > .12) this.pick(this.k + (dx < 0 ? 1 : -1), 1) }
  tick(dt, M, still) {
    this.t += dt; const e = 1 - Math.exp(-dt * 5); if (!still) { this.par.x += (M.x - this.par.x) * e; this.par.y += (M.y - this.par.y) * e }
    const h = /^c(\d+)$/.exec(M.sign || ''); if (h && !this.tall) { this.idle = 0; if (+h[1] !== this.k) this.pick(+h[1], 1) } else if (!M.sign && M.x !== undefined) this.idle += dt; if (this.idle > (this.tall ? 9 : 6) && !still) { this.idle = 1.5; this.pick(this.k + 1) } if (this.was !== this.k) { this.was = this.k; this.show() }
    // the men walk along the dashes
    const goal = this.spot[SPOT[this.k]], d = goal - this.l, step = clamp(d * 3.2, -2.6, 2.6) * dt; this.l = still || Math.abs(d) < .002 ? goal : this.l + step; const go = Math.min(1, Math.abs(d) * 5), dir = Math.sign(d); this.go = (this.go || 0) + (go - (this.go || 0)) * (1 - Math.exp(-dt * 9)); const p = this.on(this.l); if (this.tall) { this.p2 ||= p.clone(); this.p2.lerp(p, still ? 1 : 1 - Math.exp(-dt * 4)) } this.place(this.par.x, this.par.y)
    for (const o of this.dashes) o.material = Math.abs(o.userData.l - this.l) < .16 ? this.dmh : this.dm
    const look = this.tall ? this.cam.position.clone().add(V(0, 0, -1)) : this.floor(M.x, M.y, .5), F = [[-.27, -.06, .62], [.27, -.06, .62]]
    for (const [k, g] of Object.entries(this.seat)) { const f = this.t * 13 + (k === 'I' ? 1.7 : 0), q = this.on(this.l), w = this.go; g.scale.setScalar(this.big); g.position.set(q.x + g.userData.dx * this.big / .36 + (this.tall ? 0 : .26 * clamp(1 - this.l * 2, 0, 1)), q.y - .03, .165 + .07 * w * Math.abs(Math.sin(f))); g.rotation.set(rad(this.tall ? -26 : -32), 0, rad(7 * w * Math.sin(f))); const pose = { at: V(), yaw: (k === 'E' ? 10 : -10) , hands: F.map((h, i) => [h[0], h[1] - .22 * w * Math.sin(f + i * 3.1), h[2] + .10 * w]), lean: 4 * w, roll: 0, wave: [k === 'E' ? 0 : 1, [k === 'E' ? -.34 : .34, -.20, 1.5]], free: 1 }; const m = this.men[k], hd = V().setFromMatrixPosition(m.p.head.matrixWorld), l = look.clone().sub(hd).divideScalar(this.big).add(hd); m.tick(dt, pose, l, M.sign === 'photo' ? 'joy' : w > .3 ? 'shock' : 'hope', still) }
    // the photo plays at 5 pictures a second, there and back
    this.age = (this.age || 0) + dt; if (this.pm.map) { const n = still ? 5 : Math.floor(this.age * 5) % 22, f = n > 11 ? 22 - n : n; this.pm.map.offset.set((f % 4) / 4, 1 - (Math.floor(f / 4) + 1) / 3) }
    this.lifts(dt, M, .07, .05); const u = this.photo.userData; if (u.shake > .01) { u.shake *= Math.exp(-dt * 4); this.photo.rotateY(.07 * u.shake * Math.sin(this.t * 16)) }
    const b = (this.tall ? this.red : this.red)[this.k], r = b.userData; r.lift += ((M.sign === 'c' + this.k) - r.lift) * (1 - Math.exp(-dt * 12)); b.position.copy(r.rest.p); b.quaternion.copy(r.rest.q); b.translateY(-.07 * r.lift - (this.tall ? 0 : .05)); b.rotateX(.05 * r.lift + (this.tall ? 0 : .12)); b.scale.setScalar(r.rest.s * (1 + .03 * r.lift))
  }
  rect(k) { if (k[0] === 'c') { const i = +k.slice(1), on = i === this.k; if (this.tall && !on) return null; const o = (on ? this.red : this.cream)[i], { w, h } = o.userData; o.updateWorldMatrix(true, false); return this.corners(o, -w / 2, w / 2, -h / 2, h / 2) } this.signs[k].updateWorldMatrix(true, false); return super.rect(k) }
  hit(nx, ny) { for (const k of 'EI') if (this.face(k, nx, ny, .34)) return k; return null }
}
