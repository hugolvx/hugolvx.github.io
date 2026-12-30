// Real strands, grown in the browser from the same rules as the Blender hair, so nothing has to be downloaded.
// Each strand is a thin ribbon that always faces the camera and bends with a curve of three points.
import * as T from './vendor/three.js'
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const COL = { E: ['#100805', '#432c20', '#d5dee6'], I: ['#3c1003', '#a03c0b', '#dca070'], pom: ['#b7a888', '#efe6cf', '#ffffff'] }
//          how many, length, width, sticking out, gravity, clumping, wildness
const KIND = {
  beard: [13000, .050, .00140, .42, .25, .72, .22], hair: [5200, .040, .00145, .35, .30, .70, .20], st: [1500, .021, .00140, .30, .20, .72, .16], br: [900, .0125, .00125, .35, 0, .60, .20],
  tuft: [260, .014, .0014, .6, 0, .5, .3], pom: [3600, .030, .00150, 1.0, .12, .5, .40], bob: [2600, .011, .0007, .55, .1, .1, 1.1], cap: [0, 0, 0, 0, 0, 0, 0], scarf: [1500, .012, .0007, .55, .1, .1, 1.1]
}
let strip
function ribbon(seg) { const g = new T.InstancedBufferGeometry, p = [], u = [], x = []; for (let i = 0; i <= seg; i++) { p.push(-1, 0, 0, 1, 0, 0); u.push(0, i / seg, 1, i / seg) } for (let i = 0; i < seg; i++) { const a = i * 2; x.push(a, a + 1, a + 3, a, a + 3, a + 2) } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(x); return g }

/** grow strands on a mesh. who = E | I, dens = 0..1, sc = size of the part in the world, wool = [root, tip, light] for knitted things */
export function grow(mesh, kind, who, dens, sc, seed, wool) {
  const [num, L0, r0, up, grav, clump, wild] = KIND[kind], g = mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, R = rng(seed), nr = () => (R() + R() + R() + R() - 2) * 1.0
  const nT = I.length / 3, cum = new Float32Array(nT); let ar = 0
  for (let i = 0; i < nT; i++) { const a = I[i * 3] * 3, b = I[i * 3 + 1] * 3, c = I[i * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; ar += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; cum[i] = ar }
  const n = Math.round(num * dens), L = L0 / sc, rad = r0 / sc / Math.sqrt(Math.max(.45, dens)), A = [], B = [], C = [], Q = [], M = []; let far = 0; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) > Math.abs(far)) far = P[i]
  const s2 = Math.sign(kind === 'br' ? mesh.position.x : far) || 1, guides = []
  for (let k = 0, t = 0; k < n && t < n * 4; t++) {
    const v = R() * ar; let lo = 0, hi = nT - 1; while (lo < hi) { const m = lo + hi >> 1; cum[m] < v ? lo = m + 1 : hi = m }
    let a = R(), b = R(); if (a + b > 1) { a = 1 - a; b = 1 - b } const c = 1 - a - b, i0 = I[lo * 3] * 3, i1 = I[lo * 3 + 1] * 3, i2 = I[lo * 3 + 2] * 3, f = (X, j) => X[i0 + j] * c + X[i1 + j] * a + X[i2 + j] * b
    const p = [f(P, 0), f(P, 1), f(P, 2)], q = [f(N, 0), f(N, 1), f(N, 2)], ql = Math.hypot(...q) || 1; q[0] /= ql; q[1] /= ql; q[2] /= ql
    if (q[1] > .72) continue                                                          // the back of the head is never seen
    let cb = [0, 0, 0]
    if (kind === 'beard') cb = [-.25 * Math.max(-1, Math.min(1, p[0] * sc / .12)), -.25, -.95]; else if (kind === 'hair') cb = [0, .15, -1]; else if (kind === 'st') cb = [s2 * .85, -.15, -.55]; else if (kind === 'br') cb = [s2 * .9, 0, .15]; else if (kind === 'tuft') cb = [0, 0, .3]
    const dn = Math.min(0, cb[0] * q[0] + cb[1] * q[1] + cb[2] * q[2]); let d = [0, 1, 2].map(j => q[j] * up + cb[j] - q[j] * dn + nr() * wild * .5); const dl = Math.hypot(...d) || 1, ln = L * (.65 + .5 * R())
    d = d.map(v => v / dl); const tip = [p[0] + d[0] * ln, p[1] + d[1] * ln, p[2] + d[2] * ln - grav * ln], mid = [p[0] + d[0] * ln * .5, p[1] + d[1] * ln * .5, p[2] + d[2] * ln * .5]
    if (guides.length < Math.max(8, n * .03)) guides.push([p, mid, tip])
    let w = guides[0], wd = 1e9; if (clump > .2) for (const u of guides) { const e = (u[0][0] - p[0]) ** 2 + (u[0][1] - p[1]) ** 2 + (u[0][2] - p[2]) ** 2; if (e < wd) { wd = e; w = u } }
    const cl = clump > .2 ? clump * (.5 + .5 * R()) : 0
    A.push(p[0] - q[0] * .001, p[1] - q[1] * .001, p[2] - q[2] * .001); B.push(...mid.map((v, j) => v + (w[1][j] - v) * cl * .4 + nr() * L * .03)); C.push(...tip.map((v, j) => v + (w[2][j] - v) * cl + nr() * L * .06)); Q.push(...q)
    const z = R(), ice = !wool && kind !== 'pom', k0 = ice ? .74 : .8; M.push(rad * (.7 + .55 * R()), z > k0 ? (z - k0) / (1 - k0) * (ice ? .72 : .6) : 0, .78 + .44 * R(), R()); k++
  }
  const geo = ribbon(kind === 'beard' || kind === 'hair' ? 4 : 3), at = (n, a, s) => geo.setAttribute(n, new T.InstancedBufferAttribute(new Float32Array(a), s)); at('hA', A, 3); at('hB', B, 3); at('hC', C, 3); at('hN', Q, 3); at('hM', M, 4)
  geo.instanceCount = A.length / 3; geo.boundingSphere = g.boundingSphere.clone(); geo.boundingSphere.radius += L * 1.3
  const o = new T.Mesh(geo, material(wool || (kind === 'pom' ? COL.pom : COL[who]), kind)); o.receiveShadow = true; o.castShadow = false; o.position.set(0, 0, 0); mesh.add(o); return o
}
function material(c, kind) {
  const m = new T.MeshStandardMaterial({ roughness: .92, metalness: 0 }), u = m.userData.u = { sway: { value: new T.Vector3 }, root: { value: new T.Color(c[0]) }, tip: { value: new T.Color(c[1]) }, light: { value: new T.Color(c[2]) } }
  m.customProgramCacheKey = () => 'hair'
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSway: u.sway, uRoot: u.root, uTip: u.tip, uLight: u.light })
    s.vertexShader = 'attribute vec3 hA,hB,hC,hN;attribute vec4 hM;uniform vec3 uSway,uRoot,uTip,uLight;varying vec3 vHair;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `float ht=uv.y;vec3 hc=hC+uSway*(.6+.8*hM.w);vec3 hp=mix(mix(hA,hB,ht),mix(hB,hc,ht),ht);vec3 hg=mix(hB-hA,hc-hB,ht)+vec3(1e-6);
        vec4 hv=modelViewMatrix*vec4(hp,1.);vec3 hT=normalize(mat3(modelViewMatrix)*hg),hE=normalize(-hv.xyz),hS=normalize(cross(hT,hE));float hsz=length(modelMatrix[0].xyz);
        hv.xyz+=hS*position.x*hM.x*hsz*(1.-.65*pow(ht,1.6));vec3 hF=normalize(hE-hT*dot(hE,hT));
        vHair=mix(mix(uRoot,uTip,smoothstep(.0,.95,ht)),uLight,hM.y*smoothstep(.1,.6,ht))*hM.z;vec3 objectNormal=hN;`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=normalize(normalize(normalMatrix*hN)*.75+hF*.35+hS*position.x*.45);')
      .replace('#include <begin_vertex>', 'vec3 transformed=hp;').replace('#include <project_vertex>', 'vec4 mvPosition=hv;gl_Position=projectionMatrix*mvPosition;')
    s.fragmentShader = 'varying vec3 vHair;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=vHair;')
  }
  return m
}
