// One of the two men: the same moving parts and the same pose and face rules as in the film (kit.py), running live.
import * as T from './vendor/three.js'
import { build } from './model.js'
import { grow } from './hair.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rad = d => d * Math.PI / 180, cl = (v, a, b) => Math.max(a, Math.min(b, v)), mx = Math.max, mn = Math.min, ab = Math.abs
const SPEC = { E: { H: 1.06, g: .93 * .94 }, I: { H: .95, g: 1.13 * .94 } }, UA = .275, FA = .25, TH = .34, SH = .32
export const EMO = {
  hope: { bz: .7, bs: .35, lid: -.25, st: .25, jaw: .12, ck: .25 }, joy: { bz: .95, bs: -.05, lid: .22, low: .85, st: 1, jaw: .62, mw: .9, ck: 1.25, gn: 1 }, smile: { bz: .35, low: .45, st: .8, mw: .4, ck: .75, lid: .1 },
  shock: { bz: 1.25, bs: .35, lid: -1, jaw: .55, st: -.25, mw: -.35 }, worry: { bz: .35, bs: 1, lid: -.25, st: -.55, jaw: .1 }, suspicious: { bz: -.3, bs: -.3, ba: .8, lid: .35, low: .4, st: -.2 }, dread: { bz: .75, bs: .95, lid: -.7, st: -.7, jaw: .28, mw: -.2 }
}
const FLAT = { ew: 'white', ep: 'black', eg: 'glint', btn: 'brass', band: 'brass', gt: 'white', te: 'white', peak: 'peak', gm: 'mouth', gg: 'tongue', mo: 'mouth', bead: 'ice', ice: 'ice', icb: 'ice' }
const KEYS = ['bz', 'bs', 'ba', 'lid', 'low', 'lx', 'lz', 'jaw', 'st', 'mw', 'ck', 'gn']
const E4 = new T.Euler, eul = (x, y, z) => new T.Matrix4().makeRotationFromEuler(E4.set(rad(x), rad(y), rad(z), 'ZYX')), tr = v => new T.Matrix4().makeTranslation(v.x, v.y, v.z)
function aim(a, b) { const z = a.clone().sub(b).normalize(), xh = V(1), x = xh.addScaledVector(z, -z.x); if (x.length() < 1e-4) x.set(0, 1, 0); x.normalize(); return new T.Matrix4().makeBasis(x, z.clone().cross(x), z) }
function ik(a, t, l1, l2, hint) {
  const d = t.clone().sub(a); let L = d.length(); const m = (l1 + l2) * .999; if (L > m) { t = a.clone().addScaledVector(d, m / L); d.copy(t).sub(a); L = m }
  L = mx(L, ab(l1 - l2) + 1e-3); const u = d.normalize(), k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(mx(0, l1 * l1 - k * k)), p = hint.clone().addScaledVector(u, -hint.dot(u)); p.length() > 1e-4 ? p.normalize() : p.set(0, 1, 0); return [a.clone().addScaledVector(u, k).addScaledVector(p, h), t]
}
export class Man {
  constructor(who, meta, info, mats, dens) {
    this.who = who; this.sp = SPEC[who]; this.base = info.base; const b = build(meta, k => mats[FLAT[k]] || mats.cloth); this.p = b.part; this.top = b.top; this.root = b.part.root; this.root.scale.setScalar(this.sp.H); this.strands = []
    for (const o of b.all) { if (o.isMesh) { o.castShadow = !['eg', 'ep', 'ew', 'te', 'gt', 'gg', 'bead', 'ice', 'icb'].includes(o.userData.k); o.receiveShadow = !['eg'].includes(o.userData.k) } }
    for (const k of ['torso', 'head', 'uaL', 'uaR', 'faL', 'faR', 'handL', 'handR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR']) this.p[k].matrixAutoUpdate = false
    for (const k of Object.keys(this.base)) if (this.p[k]) this.p[k].rotation.order = 'ZYX'
    let seed = who === 'E' ? 11 : 47; const K = 1.55 * this.sp.H, wool = { E: { scarf: ['#8a6114', '#e9b944', '#fff0c0'] }, I: { bob: ['#6a120c', '#c8402c', '#ffd8c8'], scarf: ['#4c5746', '#8a9a7e', '#e4ecd8'] } }[who]
    for (const o of b.all) { const k = o.userData.k; if (['beard', 'hair', 'st', 'br', 'tuft', 'pom'].includes(k)) { const h = grow(o, k, who, dens, K, seed++); h.userData.k = k; this.strands.push(h) } else if (wool[k]) grow(o, k, who, dens, k === 'scarf' ? this.sp.H : K, seed++, wool[k]) }
    this.f = Object.fromEntries(KEYS.map(k => [k, 0])); this.yaw = 0; this.pit = 0; this.hx = 0; this.hy = 0; this.t = who === 'E' ? 0 : 7.3; this.blinkAt = 1 + (who === 'E' ? 0 : .9); this.sw = [0, 0, 0, 0]; this.act = null; this.P = {}
  }
  pose({ hip = [0, 0, .76], lean = 0, side = 0, twist = 0, hands, hrot = [null, null], head = [0, 0, 0], elbow = [[-.6, .8, -.3], [.6, .8, -.3]] }) {
    const g = this.sp.g, p = this.p, Rt = eul(lean, side, twist), TM = tr(V(...hip)).multiply(Rt), set = (o, m) => { o.matrix.copy(m); o.matrixWorldNeedsUpdate = true }
    set(p.torso, TM); set(p.head, tr(V(0, -.03, .55)).multiply(eul(head[1] - lean * .75, head[2], head[0])))
    ;['R', 'L'].forEach((S, n) => {
      const i = n ? 1 : -1, a = V(i * .190 * g, 0, .425).applyMatrix4(TM), [e, t] = ik(a, V(...hands[n]), UA, FA, V(...elbow[n]).transformDirection(Rt))
      set(p['ua' + S], tr(a).multiply(aim(a, e))); const m = aim(e, t); set(p['fa' + S], tr(e).multiply(m)); set(p['hand' + S], tr(t).multiply(hrot[n] ? eul(...hrot[n]) : m))
      const a2 = V(i * .095 * g, 0, -.02).applyMatrix4(TM), [kn, an] = ik(a2, V(i * .10, 0, .075), TH, SH, V(i * .15, -1, .1)); set(p['th' + S], tr(a2).multiply(aim(a2, kn))); set(p['sh' + S], tr(kn).multiply(aim(kn, an))); set(p['ft' + S], tr(an).multiply(eul(0, 0, i * 8)))
    })
  }
  face({ bz, bs, ba, lid, low, lx, lz, jaw, st, mw, ck, gn, blink = 0, hat = 0, pom = [0, 0], tail = [0, 0] }) {
    const p = this.p, b = this.base, put = (n, x, y, z, rx, ry, rz, sx, sy, sz) => { const o = p[n], c = b[n]; if (!o) return; if (x !== null) o.position.set(c[0] + x, c[1] + y, c[2] + z); if (rx !== undefined && rx !== null) o.rotation.set(rx, ry, rz); if (sx !== undefined) o.scale.set(sx, sy, sz) }
    const L = mx(lid, blink), wide = mx(0, -L), shut = mx(0, L)
    for (const [S, q] of [['R', -1], ['L', 1]]) {
      const w = 1 - .16 * wide; put('pu' + S, lx * .0095, ab(lx) * .0022 + ab(lz) * .0018, lz * .0095, null, 0, 0, w, w, w); put('ul' + S, 0, -.0006, .0145 - .0225 * shut + .0085 * wide, 0, q * bs * .30 * (1 - shut), 0)
      put('ll' + S, 0, -.0004, -.0125 + low * .0095 + blink * .0045 + shut * .0040, 0, -q * low * .12, 0); put('br' + S, -q * ab(mn(0, bs)) * .004, -.001, .0030 + bz * .0092 + (ba * .010 * (q > 0)) - blink * .0015, 0, q * bs * .62, 0)
      put('ck' + S, 0, -.002 * ck, .010 * ck, null, 0, 0, 1 + .10 * ck, 1 + .16 * ck, 1 + .10 * ck); put('st' + S, q * mw * .004, 0, .004 * mx(0, st) + jaw * .002, 0, -q * st * .55, 0)
    }
    p.jaw.rotation.set(rad(17) * jaw, 0, 0); gn = cl(gn, 0, 1); const ng = mx(.02, 1 - 1.3 * gn)
    put('lip', 0, .014 * gn, -.004 * gn, null, 0, 0, 1 + .35 * mw, 1, 1); put('mo', 0, .004 * (1 - jaw) + .02 * gn, -.007 * jaw, null, 0, 0, (1 + .25 * mw) * ng, ng, (.30 + .95 * jaw) * ng); put('te', 0, .012 * (1 - mn(1, jaw * 2.5)) + .02 * gn, 0, null, 0, 0, ng, ng, ng)
    put('gr', 0, .022 * (1 - mn(1, gn * 1.6)), 0, null, 0, 0, mx(.02, .55 * mn(1, gn * 2) + .45 * gn + .06 * mw * gn), mx(.02, mn(1, gn * 2)), mx(.02, gn * (.42 + .72 * jaw))); put('hat', 0, .002 * mx(0, bz), .0015 + .0125 * mx(0, bz + .06 * ab(bs)), rad(-5) * hat, 0, 0)
    if (p.pom) p.pom.rotation.set(pom[0], pom[1], 0); p.tail.rotation.set(tail[0], tail[1], 0)
  }
  /** where the head and the eyes have to turn to see a point */
  aimAt(w, part) {
    this.p.head.updateWorldMatrix(true, false)
    const H = V().setFromMatrixPosition(this.p.head.matrixWorld).setZ(this.p.head.matrixWorld.elements[14] + .2), q = w.clone().sub(H).applyQuaternion(this.root.quaternion.clone().invert()), yaw = cl(Math.atan2(q.x, -q.y) * 57.3, -75, 75), pit = cl(-Math.atan2(q.z, Math.hypot(q.x, q.y)) * 57.3, -45, 50)
    return { yaw, pit, hy: yaw * part, hp: pit * part * .8, dist: q.length() }
  }
  react(kind) { if (!this.act || this.act.t > .5) this.act = { kind, t: 0 } }
  /** s = the resting pose, look = point in the world, mood = name in EMO */
  tick(dt, s, look, mood, still) {
    this.t += dt; const t = this.t, n = k => Math.sin(t * .53 + k * 1.7) * .6 + Math.sin(t * .91 + k * 4.1) * .4, w = still ? 0 : 1, a = this.aimAt(look, .62), ease = (k, d) => 1 - Math.exp(-dt / k * (d || 1))
    this.yaw += (a.hy - this.yaw) * ease(.16); this.pit += (a.hp - this.pit) * ease(.16)
    const near = cl(1 - (a.dist - .35) / .45, 0, 1); this.near = (this.near || 0) + (near - (this.near || 0)) * ease(.12)      // a flame right in your face
    const F = { ...Object.fromEntries(KEYS.map(k => [k, 0])), ...EMO[mood] }, P = { hip: [...(s.hip || [0, 0, .76])], lean: s.lean || 0, side: 0, twist: 0, hands: s.hands.map(h => [...h]), hrot: s.hrot ? [...s.hrot] : [null, null], elbow: s.elbow }
    const b = Math.sin(t * 2.3); P.lean += w * (.7 * b + .7 * n(1)); P.hip[2] += w * .0025 * b; P.hip[0] += w * .008 * n(2); P.side += w * 1.1 * n(3); let roll = w * 2.4 * n(4), up = 0, hat = 0, dy = w * 1.6 * n(5), dp = w * 1.1 * n(6) + .8 * b
    P.lean -= 7 * this.near; F.lid -= .5 * this.near; F.bz += .5 * this.near; dp -= 5 * this.near
    if (this.act) {
      const A = this.act; A.t += dt; const u = A.t
      if (A.kind === 'jump') { const T1 = 1.5, k = u < .12 ? u / .12 : mx(0, 1 - (u - .55) / .9), h = mx(0, Math.sin(cl(u / .42, 0, 1) * Math.PI)); for (const q of KEYS) F[q] += ((EMO.shock[q] || 0) - F[q]) * cl(k, 0, 1); up = .085 * h; P.lean -= 9 * cl(k, 0, 1); hat = 1.6 * h; F.jaw = mx(F.jaw, .9 * cl(k, 0, 1)); if (s.free) for (const i of [0, 1]) { const q = i ? 1 : -1; P.hands[i] = [P.hands[i][0] + q * (s.wide ?? .10) * k, P.hands[i][1] - .12 * k, P.hands[i][2] + .45 * cl(k, 0, 1)] } if (u > T1) this.act = null }
      if (A.kind === 'laugh') { const T1 = 2.3, k = mn(1, u / .22) * cl((T1 - u) / .35, 0, 1), sn = Math.sin(u * 11); for (const q of KEYS) F[q] += ((EMO.joy[q] || 0) - F[q]) * k; F.jaw = k * (.5 + .25 * ab(sn)); P.lean += k * 2.5 * Math.cos(u * 11); up = .014 * ab(sn) * k; roll += 5 * k * Math.sin(u * 5.5); if (s.wave) { const i = s.wave[0], h = s.wave[1]; P.hands[i] = P.hands[i].map((v, j) => v + (h[j] + (j ? 0 : .10 * sn) - v) * k); P.hrot[i] = k > .35 ? [168, 0, (i ? 8 : -8) + 22 * sn] : P.hrot[i]; P.elbow = [[-.6, .4, -.8], [.6, .4, -.8]] } if (u > T1) this.act = null }
    }
    for (const k of KEYS) this.f[k] += (F[k] - this.f[k]) * ease(k === 'jaw' || k === 'lid' ? .06 : .10)
    const f = { ...this.f }, dart = w * Math.sin(Math.floor(t * 1.1) * 12.9) * .09; f.lx = cl((a.yaw - this.yaw) / 22 + dart, -1.15, 1.15); f.lz = cl(-(a.pit - this.pit) / 20, -1, 1)
    this.blinkAt -= dt; if (this.blinkAt < -.16) this.blinkAt = 1.6 + 3 * ab(Math.sin(t * 7.7)); f.blink = this.blinkAt < 0 ? mn(1, 1.35 * (1 - ab(this.blinkAt + .08) / .08)) : 0; if (still) f.blink = 0
    const hd = [this.yaw + dy, this.pit + dp, roll + (s.roll || 0)], vy = (hd[0] - this.hx) / mx(dt, .008), vp = (hd[1] - this.hy) / mx(dt, .008); this.hx = hd[0]; this.hy = hd[1]
    const S = this.sw, sp = (i, g, k, c) => { const m = mn(dt, .04); S[i + 1] += ((g - S[i]) * k - S[i + 1] * c) * m; S[i] += S[i + 1] * m }; sp(0, cl(vy * .0045, -.5, .5) + w * .06 * n(9), 130, 9); sp(2, cl(vp * .0045, -.4, .4) + w * .05 * n(10), 130, 9)
    f.pom = [-S[2] * .9, -S[0] * .9]; f.tail = [w * .10 * (1 + n(11)), S[0] * .7]; f.hat = hat + .6 * f.bz
    this.root.position.copy(s.at); this.root.position.z += up; this.root.rotation.set(0, 0, rad(s.yaw || 0)); this.pose({ ...P, head: hd }); this.face(f)
    for (const h of this.strands) { const k = { beard: .034, hair: .026, pom: .012, st: .006, br: .002, tuft: .008 }[h.userData.k]; h.material.userData.u.sway.value.set(cl(-S[0], -1, 1) * k + w * .0022 * n(12), w * .0015 * n(13), cl(-S[2], -1, 1) * k * .6) }
  }
}
