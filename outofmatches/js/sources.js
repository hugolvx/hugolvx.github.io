// Sources: a wall of papers in the dark. The match in your hand is the only light, and it goes where you point.
import * as T from './vendor/three.js'
import { build } from './model.js'
import { baked, clamp, mix } from './engine.js'
import { burnable } from './burn.js'
import { Page, V, rad, rest, even, drawn, wrap, string } from './props.js'
const PINS = ['#a82a1c', '#2f5f86', '#b98a2c']
/** one paper, w by h, with everything it says */
function card(P, q, w, h, px) {
  const S = px / w, INK = '#33291f', RED = '#a8341f'
  return drawn(px, h * S, (g, W, H) => {
    const look = q.look, m = W * .07; let y = H * (look === 'journal' ? .06 : .10); const book = look === 'book', note = look === 'note'
    if (book) { g.fillStyle = '#6d2219'; g.fillRect(0, 0, W, H); g.globalAlpha = .5; g.globalCompositeOperation = 'multiply'; g.drawImage(P.paper, 0, 0, W, W); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#d3a550'; g.lineWidth = W * .008; g.strokeRect(W * .05, W * .05, W * .9, H - W * .1); g.strokeRect(W * .068, W * .068, W * .864, H - W * .136) }
    else { g.fillStyle = { news: '#e2d9c2', journal: '#efe7d3', index: '#f0e6c6', note: '#f3dc93' }[look] || '#eee4cc'; g.fillRect(0, 0, W, H); g.globalAlpha = .55; g.globalCompositeOperation = 'multiply'; g.drawImage(P.paper, 0, 0, W, W); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
    if (look === 'index') { g.fillStyle = 'rgba(60,110,150,.35)'; for (let i = 1; i < 7; i++) g.fillRect(0, H * .19 + i * H * .125, W, 2); g.fillStyle = 'rgba(190,60,40,.6)'; g.fillRect(0, H * .19, W, 3) }
    if (look === 'news') { g.fillStyle = INK; g.fillRect(m, H * .13, W - 2 * m, W * .008); y += W * .02 } if (look === 'journal') { g.fillStyle = '#3f6a72'; g.fillRect(0, 0, W, H * .075); y += H * .06 }
    const col = book ? '#f0d49a' : note ? RED : INK, fit = (t, s, f, max) => { do { g.font = `${s}px ${f}`; s *= .95 } while (wrap(g, t, W - 2 * m).length > max && s > 10); return s / .95 }
    g.textAlign = book || look === 'news' ? 'center' : 'left'; const X = g.textAlign === 'center' ? W / 2 : m + (note ? W * .01 : 0)
    if (note) { g.fillStyle = 'rgba(70,50,25,.75)'; g.font = `${W * .052}px "Special Elite"`; g.fillText(q.of, X, y + W * .07); y += W * .06 } else if (book) y += W * .07; else if (look === 'index') y += -H * .012
    let s = fit(q.head, W * (note ? .128 : look === 'news' ? .125 : book ? .105 : .112), look === 'news' ? 'Anton' : book ? 'Anton' : '"Caveat Brush"', 2); g.fillStyle = col; for (const l of wrap(g, q.head, W - 2 * m)) { y += s * 1.02; g.fillText(l, X, y) } y += W * .032
    if (look === 'news') { g.fillStyle = INK; g.fillRect(m, y, W - 2 * m, 2); y += W * .012 }
    s = fit(q.sub, W * (note ? .066 : q.sub.length > 90 ? .058 : .068), '"Special Elite"', note ? 6 : q.sub.length > 90 ? 7 : 3); g.fillStyle = book ? '#ead3a2' : '#4a3d2e'; for (const l of wrap(g, q.sub, W - 2 * m)) { y += s * 1.24; g.fillText(l, X, y) }
    if (q.foot) { g.font = `${W * .078}px "Caveat Brush"`; g.fillStyle = book ? '#f0d49a' : q.url ? RED : '#6f5a3d'; const F = H - W * (book ? .105 : .075); g.fillText(q.foot, X, F); if (q.url) { const n = g.measureText(q.foot).width, x0 = g.textAlign === 'center' ? X - n / 2 : X; g.fillRect(x0, F + W * .014, n, W * .007) } }
  })
}
export class Sources extends Page {
  constructor(A, eng) {
    super(A, eng); const s = this.scene, P = A.P, C = A.C, a = C.stories[0], r = C.stories[1]; this.pan = 0; this.vel = 0; this.want = null
    const cold = this.cold = even('#4a688f'), look = { map: A.wallC, normalMap: A.wallN, normalScale: new T.Vector2(1.1, 1.1), lightMap: cold, lightMapIntensity: Math.PI * .20 }, mat = baked(look), bright = baked({ ...look, lightMapIntensity: Math.PI * .5 }), b = build(A.wall, () => mat); this.p = b.part
    this.planks = b.all.filter(o => o.parent === b.top && o.isMesh); this.walls = [0, 1, 2, 3, 4].map(() => { const g = new T.Group; for (const o of this.planks) { const q = o.clone(); q.receiveShadow = true; g.add(q) } s.add(g); return g })
    const all = o => { o.traverse(q => { if (q.isMesh) { q.castShadow = !['nail', 'nr'].includes(q.userData.k); q.receiveShadow = true } }); s.add(o); return o }
    this.title = [all(b.part.t1), all(b.part.t2)]; for (const o of this.title) o.traverse(q => { if (q.isMesh) q.material = bright })
    const named = (k, n) => { const o = all(b.part['sign' + n]), m = burnable({ ...look, lightMapIntensity: Math.PI * .42 }); o.userData.mat = m; o.traverse(q => { if (q.isMesh) q.material = m }); return this.sign(k, o, o.userData.w, n === 'HOME' ? .26 : .21) }; named('home', 'HOME'); named('stories', 'STORIES'); named('about', 'ABOUT')
    this.heads = ['S1', 'S2', 'S3', 'SOON'].map(n => { const o = all(b.part['sign' + n]); o.traverse(q => { if (q.isMesh) q.material = bright }); return o })
    // the papers
    const src = (S, u) => S.sources.map(q => ({ ...(q.card || { look: 'index', head: q.text, sub: '' }), url: q.url, foot: q.url ? 'open the source' : q.main ? 'our main source' : 'not online', main: q.main })), note = (S, of) => S.whereAccountsDiffer.map(q => ({ look: 'note', head: q.q, sub: q.a, of }))
    this.papers = [...src(a).map(q => ({ ...q, sec: 0 })), ...src(r).map(q => ({ ...q, sec: 1 })), ...note(a, '2 men, 27 months').map(q => ({ ...q, sec: 2 })), ...note(r, '1 man, 133 days').map(q => ({ ...q, sec: 2 })), { look: 'journal', head: 'About the pictures', sub: a.notes[1], sec: 2 }]
    const pinG = new T.SphereGeometry(.034, 14, 10), red = PINS.map(c => baked({ color: c, lightMap: cold, lightMapIntensity: Math.PI * .5, roughness: .35 })); this.thread = baked({ color: '#a8261c', lightMap: cold, lightMapIntensity: Math.PI * .5 }); this.W = 1.12; this.H = .93
    this.papers.forEach((q, i) => {
      const g = new T.PlaneGeometry(this.W, this.H, 8, 6); g.rotateX(Math.PI / 2); g.translate(0, 0, -this.H / 2 + .05); q.geo = g; q.base = g.attributes.position.array.slice(); const m = baked({ map: card(P, q, this.W, this.H, eng.small ? 512 : 620), lightMap: cold, lightMapIntensity: Math.PI * .74, roughness: .95, side: T.DoubleSide }), o = q.o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; const pin = new T.Mesh(pinG, red[i % 3]); pin.scale.set(1, .7, 1); pin.position.set(0, -.03, 0); pin.castShadow = true; o.add(pin); o.userData.w = this.W; o.userData.h = this.H; o.userData.lift = 0; s.add(o); q.k = 'p' + i; q.sway = 0; q.v = 0
    })
    this.torch(3.4); this.match.fill.visible = true; const h = new T.HemisphereLight('#4f78b4', '#6d5a48', 1.1); h.position.set(0, 0, 1); s.add(h)
    const t = '\u00a0'; this.links = [{ k: 'home', text: 'Out of Matches, home', href: '#home' }, { k: 'stories', text: 'Stories', href: '#stories' }, { k: 'about', text: 'About us', href: '#about' }, ...this.papers.map(q => q.url ? { k: q.k, text: `${q.head}. ${q.sub}: open the source`, out: q.url } : { k: q.k, text: `${q.of ? q.of + '. ' : ''}${q.head} ${q.sub}`, run: () => { q.v += 5 } })]
  }
  size(w, h) {
    const a = w / h, c = this.cam, tall = this.tall = a < 1, D = 5; c.aspect = a; this.hw = tall ? 1.06 : clamp(3.15, 0, 9); if (!tall && this.hw / a < 1.45) this.hw = 1.45 * a; this.hw = Math.min(this.hw, 4.3); c.fov = 2 * Math.atan(this.hw / a / D) * 57.3; c.updateProjectionMatrix(); this.hh = this.hw / a; this.D = D
    const put = (o, x, z, y = -.045, s = 1, r = 0) => { o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.set(0, rad(r), 0); rest(o) }, top = this.hh; let z
    if (tall) {
      const k = .74; put(this.title[0], -.97, .56, -.05, k); put(this.title[1], -.97, .14, -.05, k); put(this.signs.home, 0, .98 + .17, -.05, 1.12, -1); this.top = 1.42; put(this.signs.stories, -.52, -.26, -.05, 1.05, 1.5); put(this.signs.about, .50, -.27, -.05, 1.05, -1.5); z = -.75
    } else { put(this.title[0], -3.0, .60, -.05, 1); put(this.title[1], -3.0, .04, -.05, 1); this.top = 1.42; const x = 2.0; put(this.signs.home, x, 1.02, -.05, 1.2, -1); put(this.signs.stories, x - .46, .62, -.05, 1.15, 1.5); put(this.signs.about, x + .50, .61, -.05, 1.15, -1); z = -.46 }
    this.strings?.forEach(o => { this.scene.remove(o); o.geometry.dispose() }); this.strings = []; let seed = 5; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5
    for (const n of [0, 1, 2]) {
      const L = this.papers.filter(q => q.sec === n), sg = this.heads[n]; put(sg, tall ? -.98 + sg.userData.w * .575 : -3.0 + sg.userData.w * .575, z, -.05, 1.15, 1); if (n === 1) put(this.heads[3], tall ? .58 : 2.9 - .7, z - (tall ? .30 : 0), -.05, tall ? 1 : 1.15, -4); z -= n === 1 && tall ? .52 : .24; const pins = []
      if (tall) L.forEach((q, i) => { const s = 1.36, x = (i % 2 ? .24 : -.24) + R() * .05; put(q.o, x, z, -.035, s, R() * 6); pins.push(V(x, -.07, z)); z -= this.H * s + .10 })
      else { const cols = 5, gap = 1.21; for (let i = 0; i < L.length; i++) { const row = i / cols | 0, nr = Math.min(cols, L.length - row * cols), x = (i % cols - (nr - 1) / 2) * gap + (nr < cols && L.length > cols ? 0 : 0), zz = z - row * 1.08 + R() * .07; put(L[i].o, x, zz, -.035, 1.0, R() * 6); if (!row) pins.push(V(x, -.07, zz)) } z -= Math.ceil(L.length / cols) * 1.08 }
      const pts = []; pins.forEach((p, i) => { pts.push(p); const q = pins[i + 1]; if (q) pts.push(p.clone().lerp(q, .5).add(V(0, .015, tall ? 0 : -.045))) }); if (pts.length > 2 && !tall) { const o = string(pts, .0065, this.thread); this.scene.add(o); this.strings.push(o) }
      z -= tall ? .30 : .34
    }
    // the two men stand at the bottom of the wall
    this.end = z - (tall ? 1.05 : 1.0); const mz = this.end - 1.06 + (tall ? .05 : 0), mx = tall ? .42 : .50; this.pose = { E: { at: V(-mx, -.72, mz), yaw: 8, lean: 3, roll: 3, hands: [[-.27, -.06, .62], [.27, -.06, .62]], free: 1, wide: -.02 }, I: { at: V(mx, -.72, mz), yaw: -8, lean: 5, roll: -4, hands: [[-.27, -.06, .62], [.27, -.06, .62]], wave: [1, [.34, -.42, 1.42]] } }
    this.min = Math.min(0, this.end + this.hh * 2 - this.top); this.pan = clamp(this.pan, this.min, 0); this.place(0, 0); this.walls.forEach((g, i) => { g.position.z = this.top + .4 - 6.55 * (i + 1) })
  }
  place(x, y) { const z = this.top - this.hh + this.pan; this.cam.position.set(x * .16, -this.D, z + y * .05); this.cam.lookAt(x * .03, 0, z); this.cam.updateMatrixWorld() }
  enter(still) { for (const m of Object.values(this.men)) this.scene.add(m.root); this.match.want = 1; this.match.on = 0; this.whole(); this.pan = 0; this.vel = 0; this.want = null; for (const q of this.papers) q.v = still ? 0 : (Math.random() - .5) * 2 }
  /** wheel, finger or arrow keys, in screen heights */
  scroll(d, glide) { this.want = null; const v = d * this.hh * 2; if (glide) this.vel = clamp(v, -9, 9); else { this.pan = clamp(this.pan + v, this.min, 0) ; this.vel = 0 } }
  /** bring a paper into view, for the keyboard */
  show(k) { const o = this.signs[k] || this.papers.find(q => q.k === k)?.o; if (o) this.want = clamp(o.position.z - (this.signs[k] ? 0 : .4) - (this.top - this.hh), this.min, 0) }
  tick(dt, M, still) {
    this.t += dt; const e = 1 - Math.exp(-dt * 5); if (!still) { this.par.x += (M.x - this.par.x) * e; this.par.y += (M.y - this.par.y) * e }
    const p0 = this.pan; if (this.want !== null) this.pan += (this.want - this.pan) * (still ? 1 : 1 - Math.exp(-dt * 7)); else { this.pan += this.vel * dt; this.vel *= Math.exp(-dt * 3.2) } this.pan = clamp(this.pan, this.min, 0); const wind = (this.pan - p0) / Math.max(dt, .008); this.place(this.par.x, this.par.y)
    const m = this.match, g = m.g, on = this.papers.find(q => q.k === M.sign), sg = this.signs[M.sign]; this.at(M.x, M.y, -.62, g.position); g.scale.setScalar(this.tall ? .95 : 1.12); m.power = 3.4 * (this.burn ? 1.5 : 1); if (sg && !this.burn) this.at(M.x, M.y, -.20, g.position); m.at ||= g.position.clone(); m.at.lerp(V(g.position.x, -.86, g.position.z), 1 - Math.exp(-dt * 24)); m.tick(dt, still)
    for (const q of this.papers) {
      const o = q.o, u = o.userData, r = u.rest, hot = M.sign === q.k; u.lift += (hot - u.lift) * (1 - Math.exp(-dt * 11)); const d = o.position.distanceTo(g.position); q.v += (-q.sway * 60 - q.v * 5 + wind * 1.6 + (still ? 0 : .5 * Math.sin(this.t * 1.3 + r.p.x * 3 + r.p.z)) + (hot ? 0 : clamp(m.vx, -2, 2) * 1.4 * Math.exp(-d * d * 2))) * dt; q.sway += q.v * dt
      o.position.copy(r.p); o.position.y -= .10 * u.lift; o.quaternion.copy(r.q); o.rotateY(q.sway * .16 - (u.lift * r.q.y * 1.6)); o.scale.setScalar(r.s * (1 + .055 * u.lift))
      if (o.position.z < this.cam.position.z + this.hh + 1.6 && o.position.z > this.cam.position.z - this.hh - .4) { const P = q.geo.attributes.position, B = q.base, c = .045 + .05 * Math.abs(q.sway) + (still ? 0 : .012 * Math.sin(this.t * 1.7 + r.p.x * 5)); for (let i = 0; i < P.count; i++) { const x = B[i * 3] / this.W, z = -(B[i * 3 + 2] - .05) / this.H; P.array[i * 3 + 1] = -(.012 + c * z * z * (1.1 - u.lift * .6) + .05 * x * x * z * (1 - u.lift * .5) + q.sway * .10 * z * x) } P.needsUpdate = true; if ((this.tk = (this.tk | 0) + 1) % 5 === 0) q.geo.computeVertexNormals() }
    }
    const far = this.end + this.hh * .2, low = this.cam.position.z - this.hh < this.end + 1.5, look = V(g.position.x, -1.5, g.position.z); for (const k of 'EI') { this.men[k].root.visible = low; if (low) this.men[k].tick(dt, this.pose[k], look, 'hope', still) }
    this.lifts(dt, M, .05, .05); this.fire(dt, M, still)
  }
  rect(k) { const q = this.papers.find(p => p.k === k); let r; if (q) { q.o.updateMatrixWorld(); r = this.corners(q.o, -this.W / 2, this.W / 2, -this.H + .05, .05, -.04) } else r = super.rect(k); return r && r[3] > -200 && r[1] < this.eng.h + 200 ? r : r && [r[0], clamp(r[1], -400, this.eng.h + 200), r[2], clamp(r[1], -400, this.eng.h + 200) + r[3] - r[1]] }
  get start() { return this.tall ? [.46, .46] : [.12, .10] }
  get hintAt() { return this.tall ? [.80, .19] : [.49, .16] }
  hit(nx, ny) { for (const k of 'EI') if (this.men[k].root.visible && this.face(k, nx, ny)) return k; return null }
}
