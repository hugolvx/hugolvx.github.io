// The Arctic window: we are inside the hut, the glass is frosted over, the two men are outside in the snow.
import * as T from './vendor/three.js'
import { build } from './model.js'
import { backdrop, snowfall, clamp, mix, smooth } from './engine.js'
const V = (x, y, z) => new T.Vector3(x, y, z)
// how each window sits in front of the men. k = size of the world seen through one unit of window, at the men
const VIEW = { L: { cam: [0, -3.4, 1.34], k: 1.2737, xs: [.44, 1.02], yaw: [-10, -14], z: [-.05, .06], fx: .56 }, P: { cam: [0, -3.0, 1.915], k: 1.80, xs: [-.33, .35], yaw: [5, -6], z: [-.05, .06], fx: 0 } }
const FROST = `
  uniform sampler2D frost,text,wipe;uniform vec2 size;uniform float hasWipe,hot,seed;uniform vec4 hotBox;varying vec2 u;
  void main(){vec2 p=u*size;vec3 F=texture2D(frost,vec2(seed>0.?.97-p.x*.86:.03+p.x*.86,.03+p.y*.86)).rgb;float f=F.r,b=F.g,fi=F.b;
    vec2 tu=vec2(u.x,u.y);float tx=texture2D(text,tu).r,tb=textureLod(text,tu,4.5).r;float w=0.,wb=0.;
    if(hasWipe>.5){w=texture2D(wipe,u).r;wb=(texture2D(wipe,u+vec2(.022,0.)).r+texture2D(wipe,u-vec2(.022,0.)).r+texture2D(wipe,u+vec2(0.,.022)).r+texture2D(wipe,u-vec2(0.,.022)).r)*.25;}
    float ct=smoothstep(.40,.62,tx+(fi-.5)*.30*step(.02,tb));float cw=smoothstep(.44,.56,w+(fi-.5)*.34+f*.14*(1.-w)-.03);float c=max(ct,cw);
    float e=min(min(p.x,size.x-p.x),min(p.y,size.y-p.y));float edge=exp(-e/.085);
    float lum=clamp(.615+.20*(b-.5)+.12*(fi-.5)+.36*f+.27*edge,0.,1.);vec3 ice=vec3(lum*.80,lum*.92,min(1.,lum*1.06));
    float warm=smoothstep(.95,.0,u.y+u.x*.35)*.5;ice*=1.+warm*vec3(.24,.05,-.20);
    float rim=clamp(max(tb-ct,(wb-cw)*.9),0.,1.);ice+=rim*.26;                                  // the ridge of ice along a melted edge
    vec2 h=(u-hotBox.xy)/max(hotBox.zw,vec2(.001));float hb=hot*smoothstep(1.35,.5,length(h));ice=mix(ice,vec3(1.,.90,.66),hb*.55);
    float lip=clamp(c-max(tb,wb),0.,1.)*c;float a=mix(.975,.10+lip*.75,c);vec3 wet=mix(vec3(.02,.05,.12),vec3(1.,.62,.22),hb*ct*.75);
    gl_FragColor=vec4(mix(clamp(ice,0.,1.),wet,c),max(a,hb*ct*.8));}`
export class Arctic {
  constructor(A, eng, words) {
    this.eng = eng; this.A = A; this.men = A.men; this.words = words; const s = this.scene = new T.Scene, small = eng.small
    this.bg = backdrop(A.outBg, A.scales.outBg, 28, 22.4, 1.6); this.bg.position.set(0, 10.6, 1.34); s.add(this.bg)
    const key = this.key = new T.SpotLight('#ffb978', 42, 0, .55, .6, 2); key.position.set(-1.1, -2.7, 1.95); key.castShadow = true; key.shadow.mapSize.set(small ? 1024 : 1536, small ? 1024 : 1536); key.shadow.camera.near = 1; key.shadow.camera.far = 6; key.shadow.bias = -.0006; key.shadow.normalBias = .012; key.shadow.radius = 4; key.shadow.intensity = .8; s.add(key, key.target)
    this.rims = [[2.9, 1.4, 2.2, 330], [-1.2, 1.5, 2.2, 230]].map(q => { const l = new T.PointLight('#4f94ff', q[3] / Math.PI * .8, 0, 2); l.position.set(q[0], q[1], q[2]); s.add(l); return l })
    const h = new T.HemisphereLight('#3f6ca8', '#8096b8', 1.5); h.position.set(0, 0, 1); s.add(h)
    this.snow = snowfall(small ? 110 : 190, [5, 3.4, 4], [.2, .5, 1.6], .020); s.add(this.snow)
    this.cam = new T.PerspectiveCamera(30, 1, .1, 60); this.ray = new T.Raycaster; this.par = new T.Vector2; this.look = V(0, -1.6, 1.4); this.huts = {}; this.plane = new T.Plane; this.idle = 0; this.t = 0; this.drops = []; this.segs = []
    // the wiped glass is a small hidden picture that strokes and drips are painted into
    this.rt = new T.WebGLRenderTarget(small ? 384 : 512, small ? 384 : 512, { depthBuffer: false }); this.S = Array.from({ length: 16 }, () => new T.Vector4), this.Rr = new Float32Array(16)
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', q = new T.PlaneGeometry(2, 2); this.ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.brush = new T.Mesh(q, new T.ShaderMaterial({ vertexShader: vs, uniforms: { S: { value: this.S }, R: { value: this.Rr }, n: { value: 0 }, size: { value: new T.Vector2 } }, depthTest: false, transparent: true, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      fragmentShader: 'varying vec2 u;uniform vec4 S[16];uniform float R[16];uniform int n;uniform vec2 size;void main(){float m=0.;vec2 p=u*size;for(int i=0;i<16;i++){if(i>=n)break;vec2 a=S[i].xy,b=S[i].zw-a;float d=distance(p,a+b*clamp(dot(p-a,b)/max(dot(b,b),1e-7),0.,1.));m=max(m,smoothstep(1.,.62,d/R[i]));}gl_FragColor=vec4(m);}' })); this.brush.frustumCulled = false
    this.freeze = new T.Mesh(q, new T.ShaderMaterial({ vertexShader: vs, uniforms: { k: { value: 1 / 255 } }, fragmentShader: 'uniform float k;void main(){gl_FragColor=vec4(k);}', depthTest: false, transparent: true, blending: T.CustomBlending, blendEquation: T.ReverseSubtractEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor })); this.freeze.frustumCulled = false; this.sB = new T.Scene; this.sB.add(this.brush); this.sF = new T.Scene; this.sF.add(this.freeze); this.hot = { value: 0 }
  }
  async hut(kind) {
    if (this.huts[kind]) return this.huts[kind]
    const A = await this.A.hut(kind), g = new T.Group, k = A.scale * Math.pow(2, -.32), mat = new T.MeshBasicMaterial({ map: A.map }); mat.color.setScalar(k); const b = build(A.model, () => mat); g.add(b.top); g.rotation.x = 0
    b.part.signHOME.traverse(o => { if (o.userData.k === 'txt') o.material = this.cream ||= new T.MeshBasicMaterial({ color: '#c9b48c' }) }); const H = { g, mat, k, info: A.info, signs: {}, panes: [] }; for (const [n, o] of Object.entries(b.part)) if (n.startsWith('sign')) { H.signs[n.slice(4).toLowerCase()] = o; o.userData.rest = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.x }; o.userData.lift = 0 }
    A.info.panes.forEach(([x0, x1, z0, z1], i) => {
      const w = x1 - x0, h = z1 - z0, t = this.write(kind, i, w, h), geo = new T.PlaneGeometry(w + .016, h + .016), m = new T.ShaderMaterial({ transparent: true, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: FROST, uniforms: { frost: { value: this.A.frost }, text: { value: t.tex }, wipe: { value: this.rt.texture }, size: { value: new T.Vector2(w, h) }, hasWipe: { value: i }, seed: { value: i }, hot: this.hot, hotBox: { value: new T.Vector4(...(t.play ? [(t.play[0] + t.play[2]) / 2, (t.play[1] + t.play[3]) / 2, (t.play[2] - t.play[0]) * .62, (t.play[3] - t.play[1]) * 1.1] : [0, 0, .001, .001])) } } })
      if (i) m.uniforms.hotBox.value.set(-9, -9, .01, .01); const o = new T.Mesh(geo, m); o.rotation.x = Math.PI / 2; o.position.set((x0 + x1) / 2, .012, (z0 + z1) / 2); o.renderOrder = 6; g.add(o); H.panes.push({ x0, x1, z0, z1, w, h, m, play: t.play })
    })
    return this.huts[kind] = H
  }
  /** words melted into the ice. Real type, so it stays sharp and the running time can change */
  write(kind, pane, w, h) {
    const pxw = this.eng.small ? 1024 : 1600, W = pxw, H = Math.round(pxw * h / w), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = '#fff'; g.textBaseline = 'alphabetic'; let play = null
    const line = (t, y, width, font, x) => { g.font = `100px ${font}`; const m = g.measureText(t), s = 100 * width / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft); g.font = `${s}px ${font}`; const q = g.measureText(t), up = q.actualBoundingBoxAscent; g.fillText(t, x + q.actualBoundingBoxLeft, y + up); return y + up }
    if (!pane) {
      const L = this.words.title, x = W * .075, ww = W * .85; let y = H * .085; for (const t of L) y = line(t, y, ww, 'Anton', x) + H * .045
      const r = H * (kind === 'L' ? .088 : .098), cy = H - r - H * .085, cx = x + r; g.lineWidth = r * .20; g.beginPath(); g.arc(cx, cy, r * .90, 0, 7); g.stroke(); g.beginPath(); g.moveTo(cx - r * .27, cy - r * .46); g.lineTo(cx + r * .50, cy); g.lineTo(cx - r * .27, cy + r * .46); g.closePath(); g.lineJoin = 'round'; g.lineWidth = r * .14; g.fill(); g.stroke()
      g.font = `${r * 1.42}px "Caveat Brush"`; g.fillText('watch it', cx + r * 1.42, cy + r * .42); const e = cx + r * 1.42 + g.measureText('watch it').width; g.font = `${r * .92}px "Caveat Brush"`; g.fillText(this.words.length, e + r * .42, cy + r * .42); const e2 = e + r * .42 + g.measureText(this.words.length).width
      play = [(cx - r * 1.1) / W, 1 - (cy + r * 1.1) / H, (e2 + r * .2) / W, 1 - (cy - r * 1.1) / H]
    } else { const s = W * (kind === 'L' ? .098 : .082); g.font = `${s}px "Caveat Brush"`; g.textAlign = 'center'; g.save(); g.translate(W / 2, H * (kind === 'L' ? .90 : .91)); g.rotate(-.03); g.fillText('rub the frost off', 0, 0); g.restore() }
    if (!pane) { const D = g.getImageData(0, 0, W, H).data, on = (x, y) => D[(y * W + x) * 4] > 128; let n = 0, s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 900 && n < 15; i++) { const x = W * .08 + R() * W * .84 | 0; let y = H * .1 + R() * H * .82 | 0; if (!on(x, y)) continue; while (y < H - 2 && on(x, y)) y++; const l = H * (.018 + .055 * R()), r = W * (.0020 + .0014 * R()); if (y + l > H * .985) continue; g.beginPath(); g.moveTo(x - r * 1.5, y - 3); g.lineTo(x + r * 1.5, y - 3); g.lineTo(x + r * .8, y + l); g.lineTo(x - r * .8, y + l); g.fill(); g.beginPath(); g.ellipse(x, y + l, r * 1.7, r * 2.3, 0, 0, 7); g.fill(); n++ } }
    const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.anisotropy = 4; return { tex: t, play }
  }
  async size(w, h) {
    const kind = w / h < 1 ? 'P' : 'L'; this.want = kind; const H = await this.hut(kind); if (this.want !== kind) return; const v = VIEW[kind], a = w / h, c = this.cam; if (this.H !== H) { if (this.H) this.scene.remove(this.H.g); this.scene.add(H.g); this.H = H; this.kind = kind; this.clear() }
    this.v = v; const D = 1, dist = -v.cam[1], s = v.k / dist * D; H.g.scale.setScalar(s); H.g.position.set(v.cam[0], v.cam[1] + D, v.cam[2]); this.s = s; c.aspect = a; const hv = Math.max(H.info.H / 2 * (kind === 'P' ? .985 : .97), H.info.W / 2 * (kind === 'P' ? .97 : .97) / a); c.fov = 2 * Math.atan(hv * s / D) * 57.3; c.updateProjectionMatrix()
    this.key.target.position.set((v.xs[0] + v.xs[1]) / 2, 0, 1.35); this.key.position.set(v.xs[0] - 1.35, -2.7, 1.95); this.rims[0].position.x = v.xs[1] + 1.9; this.rims[1].position.x = v.xs[0] - 1.65; this.bg.position.set(v.fx * -1.2, v.cam[1] + 14, kind === 'P' ? 2.3 : 1.34)
    const F = [[-.27, -.06, .6], [.27, -.06, .6]]; this.pose = { E: { at: V(v.xs[0], .10, v.z[0]), yaw: v.yaw[0], lean: 5, roll: 3, hands: F, free: 1, wide: -.05 }, I: { at: V(v.xs[1], -.06, v.z[1]), yaw: v.yaw[1], lean: 7, roll: -5, hands: F, wave: [0, [-.31, -.42, 1.40]] } }
    this.brush.material.uniforms.size.value.set(H.panes[1].w, H.panes[1].h); this.place(0, 0)
  }
  enter(still) { for (const m of Object.values(this.men)) this.scene.add(m.root); this.clear(); this.intro = still ? 9 : 0; this.idle = 0; this.last = null; if (still) this.stroke(.5, .56, .5, .56, .34) }
  leave() { }
  clear() { const r = this.eng.r; r.setRenderTarget(this.rt); r.setClearColor('#000', 0); r.clear(); r.setRenderTarget(null); r.setClearColor('#030812'); this.drops.length = 0 }
  place(x, y) { const v = this.v; if (!v) return; this.cam.position.set(v.cam[0] + x * .055, v.cam[1], v.cam[2] + y * .035); this.cam.lookAt(v.cam[0], v.cam[1] + 1, v.cam[2]); this.cam.updateMatrixWorld() }
  /** pointer -> place on the window, in window units */
  onGlass(nx, ny) { this.ray.setFromCamera({ x: nx, y: ny }, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction, t = (this.H.g.position.y + .012 * this.s - o.y) / d.y; return [(o.x + d.x * t - this.H.g.position.x) / this.s, (o.z + d.z * t - this.H.g.position.z) / this.s] }
  stroke(u0, v0, u1, v1, r) { const p = this.H.panes[1]; if (this.segs.length < 16) this.segs.push([u0 * p.w, v0 * p.h, u1 * p.w, v1 * p.h, r]) }
  get radius() { return this.kind === 'P' ? .088 : .098 }
  tick(dt, M, still) {
    if (!this.H) return; this.t += dt; const p = this.H.panes[1], e = 1 - Math.exp(-dt * 5); let nx = M.x, ny = M.y; this.ghost = null
    // first the finger shows how it works, by rubbing a hole on its own
    if (this.intro < 2.3) { this.intro += dt; if (M.moved) this.intro = 9; else { const k = smooth(clamp((this.intro - .35) / 1.75, 0, 1)), u = .5 + .30 * Math.sin(k * 9.2 - 1.3) * (1 - .12 * k), w = .80 - .42 * k, c = V(p.x0 + u * p.w, 0, p.z0 + w * p.h).multiplyScalar(this.s).add(this.H.g.position).project(this.cam); nx = c.x; ny = c.y; this.ghost = [nx, ny] } }
    if (!still) { this.par.x += (nx - this.par.x) * e; this.par.y += (ny - this.par.y) * e } this.place(this.par.x, this.par.y)
    const [gx, gz] = this.onGlass(nx, ny), u = (gx - p.x0) / p.w, v = (gz - p.z0) / p.h, inside = u > -.06 && u < 1.06 && v > -.06 && v < 1.06, rub = (M.wipe || this.ghost) && inside && this.intro > .3; let moved = 0
    if (rub) { const l = this.last || [u, v]; moved = Math.hypot((u - l[0]) * p.w, (v - l[1]) * p.h); if (moved > .0015 || !this.last) this.stroke(l[0], l[1], u, v, this.radius); this.last = [u, v]; if (moved > .004) { this.idle = 0; if (Math.random() < moved * 5 && this.drops.length < 8) this.drops.push({ x: clamp(u + (Math.random() - .5) * .16, .03, .97), y: v - this.radius * .80 / p.h, l: .05 + Math.random() * .20, v: 0, r: .0065 + Math.random() * .0045, w: Math.random() * .5 }) } } else this.last = null
    for (const d of this.drops) { if ((d.w -= dt) > 0) continue; d.v += ((.05 + .22 * Math.max(0, Math.sin(this.t * 3 + d.x * 40))) - d.v) * dt * 4; const dy = Math.min(d.l, d.v * dt), x = d.x + Math.sin(d.y * 40 + d.x * 9) * .0008; this.stroke(d.x, d.y, x, d.y - dy, d.r); d.x = x; d.y -= dy; d.l -= dy } this.drops = this.drops.filter(d => d.l > .001 && d.y > .02)
    this.idle += dt; const r = this.eng.r
    if (this.segs.length) { this.segs.forEach((q, i) => { this.S[i].set(q[0], q[1], q[2], q[3]); this.Rr[i] = q[4] }); this.brush.material.uniforms.n.value = this.segs.length; this.segs.length = 0; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.sB, this.ortho); r.setRenderTarget(null); r.autoClear = ac }
    if (this.idle > 11 && !still) { this.fz = (this.fz || 0) + dt * 22; if (this.fz > 1) { this.freeze.material.uniforms.k.value = Math.floor(this.fz) / 255; this.fz %= 1; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.sF, this.ortho); r.setRenderTarget(null); r.autoClear = ac } if (this.idle > 28) { this.idle = 0; if (!M.busy) { this.intro = 0; M.moved = false } } }
    const d = this.ray.ray.direction, o = this.ray.ray.origin; this.look.copy(o).addScaledVector(d, (-1.45 - o.y) / d.y); this.look.x = clamp(this.look.x, this.v.xs[0] - 1.8, this.v.xs[1] + 1.8)
    this.men.E.tick(dt, this.pose.E, this.look, 'worry', still); this.men.I.tick(dt, this.pose.I, this.look, 'hope', still)
    for (const [k, q] of Object.entries(this.H.signs)) { const a = q.userData; a.lift += ((M.sign === k) - a.lift) * (1 - Math.exp(-dt * 12)); q.position.copy(a.rest.p); q.position.y -= .07 * a.lift; q.quaternion.copy(a.rest.q); q.rotateX(.10 * a.lift); q.scale.setScalar(a.rest.s * (1 + .06 * a.lift)) }
    this.hot.value += ((M.sign === 'watch') - this.hot.value) * (1 - Math.exp(-dt * 10)); this.H.mat.color.setScalar(this.H.k * (still ? 1 : 1 + .018 * Math.sin(this.t * 7.3) + .014 * Math.sin(this.t * 11.9)))
    this.snow.material.uniforms.t.value += still ? 0 : dt * 1.4; this.snow.material.uniforms.px.value = this.eng.h * this.eng.dpr / Math.tan(this.cam.fov / 114.6) / 2
  }
  hit(nx, ny) { const [x, z] = this.onGlass(nx, ny), p = this.H.panes[1]; if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) return null; let best = null, bd = .42; for (const k of ['E', 'I']) { const c = V(0, 0, .05).applyMatrix4(this.men[k].p.head.matrixWorld), q = this.ray.ray.distanceToPoint(c); if (q < bd) { bd = q; best = k } } return best }
  box(x0, z0, x1, z1) { const X = [], Y = []; for (const x of [x0, x1]) for (const z of [z0, z1]) { const c = V(x, -.05, z).multiplyScalar(this.s).add(this.H.g.position).project(this.cam); X.push((c.x + 1) / 2 * this.eng.w); Y.push((1 - c.y) / 2 * this.eng.h) } return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }
  rect(k) { if (k === 'watch') { const p = this.H.panes[0], q = p.play; return this.box(p.x0 + q[0] * p.w, p.z0 + q[1] * p.h, p.x0 + q[2] * p.w, p.z0 + q[3] * p.h) } const o = this.H.signs[k], r = o.userData.rest, w = o.userData.w / 2, h = .1 * r.s; return this.box(r.p.x - w, r.p.z - h, r.p.x + w, r.p.z + h) }
}
