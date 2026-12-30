// Reads the small models made by tools/pack.mjs (packed, zipped, then written as text so any web host serves them). Everything keeps Blender's axes: x right, y away from us, z up.
import * as T from './vendor/three.js'
T.Object3D.DEFAULT_UP.set(0, 0, 1)

export async function fetchModel(url) {
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status)
  let b = Uint8Array.from(atob(await r.text()), c => c.charCodeAt(0)).buffer; const h = new Uint8Array(b, 0, 2)
  if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n = new DataView(b).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))
  const raw = (o, len) => { const a = new Uint8Array(b, 4 + n + o, len * 2), r = new Uint16Array(len); for (let i = 0; i < len; i++) r[i] = a[i] | a[len + i] << 8; return r }
  const und = (a, st) => { const m = a.length / st, r = new Uint16Array(a.length); for (let c = 0; c < st; c++) { let p = 0; for (let i = 0; i < m; i++) { const z = a[c * m + i]; p = (p + ((z >>> 1) ^ -(z & 1))) & 65535; r[i * st + c] = p } } return r }
  for (const e of meta) {
    const m = e.m; if (!m) continue
    const p = und(raw(m.P, m.nv * 3), 3), o = und(raw(m.N, m.nv * 2), 2), u = und(raw(m.U, m.nv * 2), 2), d = raw(m.I, m.ni), P = new Float32Array(m.nv * 3), N = new Float32Array(m.nv * 3), U = new Float32Array(m.nv * 2)
    for (let i = 0; i < P.length; i++) P[i] = p[i] * m.q + m.lo[i % 3]
    for (let i = 0; i < m.nv; i++) { let x = o[i * 2] / 127.5 - 1, y = o[i * 2 + 1] / 127.5 - 1, z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; const l = Math.hypot(x, y, z); N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l }
    for (let i = 0; i < U.length; i++) U[i] = u[i] / 8191
    let hi = 0; for (let i = 0; i < d.length; i++) { const c = d[i]; d[i] = hi - c; if (c === 0) hi++ }
    const g = m.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(d, 1)); g.computeBoundingSphere()
  }
  return meta
}
// pick(kind, name) gives each part its material. Returns the top node and a list of the named parts
export function build(meta, pick) {
  const top = new T.Group, part = {}, all = meta.map(e => { const o = e.m ? new T.Mesh(e.m.g, pick(e.k, e.n)) : new T.Group; o.position.fromArray(e.t); o.quaternion.fromArray(e.r); o.scale.fromArray(e.s); o.userData.k = e.k; o.userData.w = e.w; if (e.n) part[e.n] = o; return o })
  meta.forEach((e, i) => (e.p < 0 ? top : all[e.p]).add(all[i])); return { top, part, all }
}
const loader = new T.TextureLoader
export function tex(url, { srgb = 1, aniso = 4, repeat = 0, channel = 0 } = {}) {
  return new Promise((ok, no) => loader.load(url, t => { t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = aniso; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.channel = channel; ok(t) }, undefined, () => no(Error('missing ' + url))))
}
