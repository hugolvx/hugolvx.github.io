// Shared by both scenes: the renderer, film-like colours, fog, the lit-in-advance materials, falling snow and the match.
import * as T from './vendor/three.js'
const C = T.ShaderChunk
// Blender's "AgX, medium high contrast", so the live scene has the same colours as the film
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping(vec3 color){
  const mat3 I=mat3(vec3(.856627153315983,.137318972929847,.11189821299995),vec3(.0951212405381588,.761241990602591,.0767994186031903),vec3(.0482516061458583,.101439036467562,.811302368396859));
  const mat3 O=mat3(vec3(1.1271005818144368,-.1413297634984383,-.14132976349843826),vec3(-.11060664309660323,1.157823702216272,-.11060664309660294),vec3(-.016493938717834573,-.016493938717834257,1.2519364065950405));
  color=LINEAR_SRGB_TO_LINEAR_REC2020*(color*toneMappingExposure);color=clamp((log2(max(I*color,1e-10))+12.47393)/16.500009,0.,1.);color=agxDefaultContrastApprox(color);
  color=pow(max(color,0.),vec3(1.22));float l=dot(color,vec3(.2126,.7152,.0722));color=max(vec3(0.),l+1.16*(color-l));
  color=pow(max(vec3(0.),O*color),vec3(2.2));return clamp(LINEAR_REC2020_TO_LINEAR_SRGB*color,0.,1.);}`)
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t)

export class Engine {
  constructor(canvas, small) {
    this.small = small; this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); const r = this.r; r.setClearColor('#030812'); r.toneMapping = T.CustomToneMapping; r.toneMappingExposure = 1.68; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap
    this.maxDpr = small ? 2 : 2; this.dpr = Math.min(this.maxDpr, devicePixelRatio || 1); this.slow = 0; this.time = 0; this.frames = 0
  }
  size(w, h) { this.w = w; this.h = h; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false) }
  /** if the device can't keep up, draw fewer pixels. Never blurrier than one per screen point (0.8 on phones) */
  pace(ms) { this.frames++; if (this.frames < 40 || ms > 400) return; this.slow = this.slow * .95 + ms * .05; const min = this.small ? 1 : .8; if (this.slow > 24 && this.dpr > min) { this.dpr = Math.max(min, this.dpr * .82); this.size(this.w, this.h); this.frames = 0; this.slow = 0 } }
}
// Walls, letters and snow already carry their cold light in a picture. Only the match (the light with shadows) is added live.
export function baked(o, fog) {
  const m = new T.MeshStandardMaterial({ roughness: .9, metalness: 0, ...o }); m.customProgramCacheKey = () => 'baked' + (fog ? 'f' : '') + (o.uSnow ? 's' : '')
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', C.lights_fragment_begin.replaceAll('NUM_POINT_LIGHTS', 'NUM_POINT_LIGHT_SHADOWS').replaceAll('NUM_HEMI_LIGHTS > 0', '0 > 1'))
    if (fog) { s.uniforms.uFog = { value: new T.Vector4(...fog) }; s.fragmentShader = 'uniform vec4 uFog;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb=mix(uFog.rgb,gl_FragColor.rgb,exp(-length(vViewPosition)/uFog.w));\n#include <tonemapping_fragment>') }
  }
  return m
}
export function backdrop(t, scale, w, h, grow = 2.4) {
  // the picture sits in the middle of a larger sheet; beyond its edges the last colours just carry on
  t.colorSpace = T.SRGBColorSpace; const g = new T.PlaneGeometry(w * grow, h * grow), m = new T.ShaderMaterial({ uniforms: { t: { value: t }, k: { value: scale }, g: { value: grow } }, depthWrite: false,
    vertexShader: 'varying vec2 u;uniform float g;void main(){u=(uv-.5)*g+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D t;uniform float k;varying vec2 u;void main(){vec2 q=clamp(vec2(u.x,1.-u.y),.004,.996);gl_FragColor=vec4(texture2D(t,q).rgb*k,1.);float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb+=(n-.5)/200.;}' })
  const o = new T.Mesh(g, m); o.rotation.x = Math.PI / 2; o.renderOrder = -10; return o
}
export function snowfall(n, box, centre, size) {
  const g = new T.BufferGeometry, p = new Float32Array(n * 3), q = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) { p[i] = Math.random(); q[i] = Math.random() }
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('q', new T.BufferAttribute(q, 3)); g.boundingSphere = null
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, box: { value: new T.Vector3(...box) }, c: { value: new T.Vector3(...centre) }, s: { value: size }, px: { value: 800 }, fire: { value: new T.Vector3(0, 0, 0) }, lit: { value: 0 } },
    vertexShader: `attribute vec3 q;uniform vec3 box,c,fire;uniform float t,s,px,lit;varying float a,w;void main(){vec3 p=position;p.z=fract(p.z-t*(.05+.05*q.x));p.x=fract(p.x+t*.012+.02*sin(t*(.5+q.y)+q.z*40.));p=(p-.5)*box+c;
      float d=distance(p,fire);w=lit*exp(-d*d*2.2);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(px*s*(.5+q.x*q.x*1.3)/-v.z,1.6,px*.022);a=(.45+.5*q.y)*smoothstep(.35,1.,-v.z)*smoothstep(0.,.06,position.z>.0?fract(position.z-t*(.05+.05*q.x)):1.);}`,
    fragmentShader: 'varying float a,w;void main(){float r=length(gl_PointCoord-.5)*2.;float k=smoothstep(1.,.45,r);if(k<.01)discard;vec3 c=mix(vec3(.66,.78,.92),vec3(1.,.80,.52),clamp(w*1.3,0.,1.));gl_FragColor=vec4(c,k*min(1.,a+w));}' })
  const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; return o
}
const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}'
/** the lit match. Its head is exactly where you point; the stick trails away like the tail of an arrow cursor */
export class Match {
  constructor(small) {
    const g = this.g = new T.Group; this.lean = new T.Group; g.add(this.lean); this.lean.rotation.set(-.12, -.50, 0)
    const st = new T.CylinderGeometry(.0165, .0185, .40, 10, 8); st.rotateX(Math.PI / 2); st.translate(0, 0, -.205); const p = st.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = clamp((z + .115) / .09, 0, 1), j = 1 + .05 * Math.sin(z * 90 + p.getX(i) * 300); p.setX(i, p.getX(i) * j); p.setY(i, p.getY(i) * j); const w = 1 - k; const sh = .62 + .38 * clamp((-p.getX(i) * .7 - p.getY(i) * .7) / .017, -1, 1); c.push(mix(.030, .66, w) * sh, mix(.014, .38, w) * sh, mix(.010, .17, w) * sh) } st.setAttribute('color', new T.Float32BufferAttribute(c, 3)); st.computeVertexNormals()
    this.wood = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); this.lean.add(new T.Mesh(st, this.wood))
    const hd = new T.SphereGeometry(.029, 16, 12); hd.scale(1, 1, 1.25); this.lean.add(new T.Mesh(hd, new T.MeshBasicMaterial({ color: '#2b0f08', toneMapped: false })))
    const bill = (w, h, y, fs, u, blend) => { const q = new T.PlaneGeometry(w, h); q.translate(0, y, 0); const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: blend !== 1, blending: blend ? T.AdditiveBlending : T.NormalBlending, uniforms: u, fragmentShader: fs, vertexShader: 'varying vec2 u;void main(){u=uv;vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.);v.xy+=position.xy;gl_Position=projectionMatrix*v;}' }), o = new T.Mesh(q, m); o.frustumCulled = false; return o }
    this.u = { t: { value: 0 }, on: { value: 0 }, side: { value: new T.Vector2 }, big: { value: 1 } }
    // three teardrops of flat colour, one inside the other: the channel's clay flame
    this.flame = bill(.34, .46, .165, NOISE + `varying vec2 u;uniform float t,on,big;uniform vec2 side;
      float drop(vec2 p,float r,float H){float y=clamp(p.y/H,0.,1.);float w=r*mix(sqrt(max(0.,1.-pow(1.-min(1.,(p.y+r)/r*.98),2.))),pow(1.-y,.72)*(1.+.28*sin(y*3.1)),step(0.,p.y));return p.y>H?H-p.y-abs(p.x):w-abs(p.x);}
      void main(){if(on<.01)discard;vec2 p=(u-vec2(.5,.135))*vec2(.34,.46);float y=max(0.,p.y);p.x-=side.x*y*y*3.2+(n(vec2(t*3.1,y*7.-t*4.))-.5)*y*.22;float f=(.92+.16*n(vec2(t*6.,3.)))*on*big;p/=max(.05,f);
      float a=drop(p,.060,.272),b=drop(p+vec2(0.,.006),.040,.180),c=drop(p+vec2(0.,.012),.022,.100);float e=fwidth(p.x)*1.2+.0009;float A=smoothstep(-e,e,a),B=smoothstep(-e,e,b),D=smoothstep(-e,e,c);
      vec3 k=mix(vec3(.95,.36,.045),vec3(1.,.53,.10),clamp(1.-y*4.,0.,1.));k=mix(k,mix(vec3(1.,.72,.18),vec3(1.,.80,.32),1.-y*6.),B);k=mix(k,vec3(1.,.96,.80),D);if(A<.01)discard;gl_FragColor=vec4(k,A);}`, this.u, 0)
    this.flame.renderOrder = 8; g.add(this.flame)
    this.glow = bill(2.2, 2.2, .06, 'varying vec2 u;uniform float on,t,big;void main(){float r=length(u-.5)*2.;float k=pow(max(0.,1.-r),3.2)*.42+pow(max(0.,1.-r*3.4),2.)*.38;gl_FragColor=vec4(vec3(1.,.50,.17)*k*on*(.94+.06*sin(t*13.))*mix(1.,big,.6),1.);}', this.u, 2); this.glow.renderOrder = 7; g.add(this.glow)
    const N = 14, sg = new T.BufferGeometry, sp = new Float32Array(N * 3), sa = new Float32Array(N); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('a', new T.BufferAttribute(sa, 1)); this.puffs = Array.from({ length: N }, () => ({ l: 9, p: [0, 0, 0], v: [0, 0, 0] })); this.smoke = new T.Points(sg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 800 } }, vertexShader: 'attribute float a;uniform float px;varying float k;void main(){k=a;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=px*(.05+.13*(1.-a))/-v.z;}', fragmentShader: 'varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.62,.68,.76,smoothstep(1.,.1,r)*k*.34);}' })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 6
    this.light = new T.PointLight('#ff9440', 0, 0, 2); this.light.castShadow = true; const s = this.light.shadow; s.mapSize.set(small ? 512 : 1024, small ? 512 : 1024); s.camera.near = .06; s.camera.far = 14; s.bias = -.004; s.normalBias = .012; s.radius = 3.2; s.intensity = .92
    this.fill = new T.PointLight('#ff9a50', 0, 0, 2); this.on = 0; this.want = 1; this.big = 1; this.t = 0; this.last = new T.Vector3; this.vx = 0
  }
  add(scene) { scene.add(this.g, this.smoke, this.light, this.fill) }
  flare() { this.big = 1.75 }
  out() { this.want = 0; for (let i = 0; i < 9; i++) this.puffs[i] = { l: -i * .05, p: this.g.position.toArray(), v: [(Math.random() - .5) * .10, 0, .30 + Math.random() * .12] } }
  tick(dt, still) {
    this.t += dt; const t = this.t; this.on += (this.want - this.on) * (1 - Math.exp(-dt * (this.want ? 5 : 14))); this.big += (1 - this.big) * (1 - Math.exp(-dt * 3)); this.u.t.value = still ? 1 : t; this.u.on.value = this.on; this.u.big.value = this.big
    const v = clamp((this.g.position.x - this.last.x) / Math.max(dt, .008), -4, 4); this.last.copy(this.g.position); this.vx += (v - this.vx) * (1 - Math.exp(-dt * 9)); this.u.side.value.x = still ? 0 : clamp(-this.vx * .55, -1.6, 1.6)
    const fl = still ? 1 : 1 + .05 * Math.sin(t * 11.3) + .04 * Math.sin(t * 17.9 + 1) + .03 * Math.sin(t * 29.1), P = this.at || this.g.position; this.light.intensity = this.power * fl * this.on * this.big; this.fill.intensity = this.light.intensity * .30
    this.light.position.set(P.x + (still ? 0 : .006 * Math.sin(t * 9.1)), P.y - .10, P.z + .20 + (still ? 0 : .006 * Math.sin(t * 13.7))); this.fill.position.set(P.x * .8, P.y - .55, P.z + .05)
    const a = this.smoke.geometry.attributes; this.puffs.forEach((q, i) => { q.l += dt; const u = q.l / 1.3; if (u > 0 && u < 1) { q.p[2] += q.v[2] * dt; q.p[0] += (q.v[0] + .05 * Math.sin(q.l * 6 + i)) * dt } a.position.setXYZ(i, ...q.p); a.a.setX(i, u > 0 && u < 1 ? Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u) + .001 : 0) }); a.position.needsUpdate = a.a.needsUpdate = true
  }
}
