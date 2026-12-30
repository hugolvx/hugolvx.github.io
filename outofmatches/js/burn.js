// Fire that eats things. burnable() makes a surface that can scorch and burn away, Embers draws the flames, sparks and ash.
import * as T from './vendor/three.js'
import { baked, clamp } from './engine.js'
const N3 = 'float bh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y);}'
/** from = where the flame touched, front = how far the burn has got, heat = how brown it is under the flame */
export function burnable(o, fog) {
  const m = baked(o, fog), was = m.onBeforeCompile, b = m.userData.burn = { from: { value: new T.Vector3 }, front: { value: -1 }, heat: { value: 0 }, at: { value: new T.Vector3 } }, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'burn'
  m.onBeforeCompile = s => {
    was(s); s.uniforms.bFrom = b.from; s.uniforms.bFront = b.front; s.uniforms.bHeat = b.heat; s.uniforms.bAt = b.at; s.vertexShader = 'varying vec3 vB;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvB=(modelMatrix*vec4(transformed,1.)).xyz;')
    s.fragmentShader = 'varying vec3 vB;uniform vec3 bFrom,bAt;uniform float bFront,bHeat;float bE;\n' + N3 + '\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float bz=bn(vB.xz*11.)*.62+bn(vB.xz*31.)*.38,bd=distance(vB.xz,bFrom.xz)+(bz-.5)*.19;if(bd<bFront)discard;bE=0.;
      if(bFront>0.){float k=bd-bFront;diffuseColor.rgb*=mix(.05,1.,smoothstep(.02,.17,k+(bz-.5)*.05));bE=smoothstep(.034,.002,k)*(.55+.9*bz);}
      float bs=bHeat*smoothstep(.17,.0,distance(vB.xz,bAt.xz)+(bz-.5)*.10);diffuseColor.rgb*=mix(vec3(1.),vec3(.30,.16,.08),bs*.85);`).replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb+=vec3(1.7,.27,.02)*bE;\n#include <tonemapping_fragment>')
  }
  return m
}
export class Embers {
  constructor(n = 150) {
    const g = new T.BufferGeometry; this.n = n; this.i = 0; this.q = Array.from({ length: n }, () => ({ l: 9, L: 1 })); this.p = new Float32Array(n * 3); this.a = new Float32Array(n * 4)
    g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('a', new T.BufferAttribute(this.a, 4)); this.u = { px: { value: 800 } }
    this.o = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'attribute vec4 a;varying vec4 k;uniform float px;void main(){k=a;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=a.x>=1.||a.x<=0.?vec4(2.,2.,2.,1.):projectionMatrix*v;gl_PointSize=clamp(px*a.z/-v.z,1.5,px*.6);}',
      fragmentShader: `varying vec4 k;void main(){vec2 p=gl_PointCoord-.5;float l=k.x;
        if(k.y<.5){p.y=.42-gl_PointCoord.y+.0;p.y=(1.-gl_PointCoord.y)-.12;p.x+=sin(p.y*7.+k.w*6.3+l*9.)*.05*p.y;float s=1.-l*.55;p/=s;float y=clamp(p.y/.80,0.,1.),w=(p.y<0.?sqrt(max(0.,.034-p.y*p.y*3.)):.185*pow(1.-y,.72)*(1.+.3*sin(y*3.1)));float d=w-abs(p.x);if(d<0.||p.y>.8)discard;vec3 c=mix(vec3(.93,.30,.035),vec3(1.,.55,.10),step(.045,d));c=mix(c,vec3(1.,.86,.42),step(.095,d)*step(p.y,.45));gl_FragColor=vec4(c,smoothstep(0.,.012,d)*smoothstep(1.,.75,l));}
        else if(k.y<1.5){float r=length(p)*2.;gl_FragColor=vec4(1.,.62-.3*l,.16,smoothstep(1.,.2,r)*(1.-l));}
        else if(k.y<2.5){float r=length(p*vec2(1.,1.7+sin(l*20.+k.w*9.)))*2.;if(r>.8)discard;gl_FragColor=vec4(vec3(.035,.028,.026),(1.-l*l));}
        else{float r=length(p)*2.;gl_FragColor=vec4(.50,.55,.62,smoothstep(1.,.1,r)*.20*sin(3.14*min(1.,l*1.3))*(1.-l));}}` })); this.o.frustumCulled = false; this.o.renderOrder = 9
  }
  /** kind: 0 flame, 1 spark, 2 ash, 3 smoke */
  add(kind, x, y, z, size, L, vx = 0, vz = 0, wait = 0) { const q = this.q[this.i = (this.i + 1) % this.n]; Object.assign(q, { kind, x, y, z, s: size, L, l: -wait, vx, vz, r: Math.random() }) }
  get busy() { return this.q.some(q => q.l < q.L) }
  tick(dt, px) {
    this.u.px.value = px; this.q.forEach((q, i) => { q.l += dt; const u = q.l / q.L; if (q.l > 0 && u < 1) { const w = q.kind === 0 ? .15 : 1; q.x += (q.vx + w * .22 * Math.sin(q.l * 7 + q.r * 30)) * dt; q.z += q.vz * dt } this.p.set([q.x || 0, q.y || 0, q.z || 0], i * 3); this.a.set([q.l > 0 ? clamp(u, .001, 1) : 0, q.kind || 0, q.s || 0, q.r || 0], i * 4) })
    this.o.geometry.attributes.position.needsUpdate = this.o.geometry.attributes.a.needsUpdate = true
  }
}
/** burns one board away. box = [x0, x1, z0, z1, y] in the scene */
export class Burn {
  constructor(o, mat, box, from, embers) { Object.assign(this, { o, b: mat.userData.burn, box, e: embers, t: 0 }); this.b.from.value.copy(from); const [x0, x1, z0, z1] = box; this.R = Math.max(Math.hypot(x0 - from.x, z0 - from.z), Math.hypot(x1 - from.x, z0 - from.z), Math.hypot(x0 - from.x, z1 - from.z), Math.hypot(x1 - from.x, z1 - from.z)) + .14; this.from = from.clone(); this.due = 0; this.T = .85 }
  /** 0 to 1 */
  tick(dt) {
    this.t += dt; const k = clamp(this.t / this.T, 0, 1), f = this.b.front.value = .02 + this.R * (k * .55 + k * k * .45), [x0, x1, z0, z1, y] = this.box; this.due += dt * 190
    if (k < 1) while (this.due > 1) { this.due--; const a = Math.random() * 6.283, x = this.from.x + Math.cos(a) * f, z = this.from.z + Math.sin(a) * f; if (x < x0 || x > x1 || z < z0 || z > z1) continue; const r = Math.random(), S = this.box[5] || 1; if (r < .52) this.e.add(0, x, y - .05, z + .03 * S, (.16 + .16 * Math.random()) * S, .26 + .18 * Math.random(), 0, .45 * S); else if (r < .78) this.e.add(1, x, y - .06, z, (.012 + .014 * Math.random()) * S, .7 + .8 * Math.random(), (Math.random() - .5) * .8 * S, (.5 + Math.random()) * S); else if (r < .93) this.e.add(2, x, y - .06, z, (.018 + .026 * Math.random()) * S, 1 + Math.random(), (Math.random() - .5) * .5 * S, (.25 + .5 * Math.random()) * S); else this.e.add(3, x, y - .04, z + .05, .30 * S, 1.3, 0, .5 * S) }
    if (k >= 1) this.o.visible = false; return k
  }
}
