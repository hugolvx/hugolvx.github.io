// The ice itself: the crystal field and WebGL renderer from /snowflake/snowflake.js, and the recorded runs it plays back.
// Changed here only so that each crystal can have its own age, the light can move, and the facets refract what is behind them.
window.Ice = (() => {
'use strict';
const binary=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function loadGroup(id){
 const response=await fetch('/snowflake/series-'+id+'.bin');
 if(!response.ok)throw Error('Recording group '+id+' could not be loaded');
 const bytes=new Uint8Array(await response.arrayBuffer());
 const data=bytes[0]===31&&bytes[1]===139
  ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  :JSON.parse(new TextDecoder().decode(bytes));
 if(!Array.isArray(data)||data.length!==(id<6?4:1))throw Error('Incomplete recording group '+id);
 return data;
}
function decode(s){
 const bytes=binary(s),n=bytes.length/8,out=new Int16Array(n*4);
 if(!Number.isInteger(n))throw Error('Invalid recording');
 for(let j=0;j<n;j++)for(let k=0;k<4;k++)out[4*j+k]=bytes[2*k*n+j]|(bytes[(2*k+1)*n+j]<<8);
 return out;
}
function midnight(ctx,W,H){
 let seed=13043;
 const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
 const size=Math.min(W,H);
 const sky=ctx.createLinearGradient(0,0,W,H);
 sky.addColorStop(0,'#06132a');sky.addColorStop(.47,'#031125');sky.addColorStop(1,'#020913');
 ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 function fog(x,y,w,h,tone){
  ctx.save();ctx.translate(x*W,y*H);ctx.scale(w*W,h*H);
  const g=ctx.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,tone);g.addColorStop(1,'transparent');
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
 ctx.globalCompositeOperation='lighter';
 fog(.54,.40,.54,.68,'#0d3e737a');fog(.08,.83,.35,.48,'#17407872');
 fog(.88,.28,.47,.44,'#23498357');fog(.27,.01,.33,.38,'#03688851');
 fog(.09,.29,.18,.27,'#046e952e');fog(.67,.84,.27,.27,'#10205a50');
 fog(.43,.35,.19,.27,'#0e6d9788');fog(.576,.538,.17,.29,'#295db560');
 // Fine ice mist at different focal distances
 for(let i=0;i<Math.min(4500,Math.round(W*H/475)+200);i++){
  const x=random()*W,y=random()*H,d=random();
  const radius=(.21+Math.pow(d,6)*1.29)*Math.max(.65,size/850);
  ctx.globalAlpha=(.13+random()*.6)*(.38+d*.58);
  ctx.fillStyle=i%3?'#b9e7ff':'#659fff';ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
  if(d>.945)fog(x/W,y/H,radius*6/W,radius*6/H,'#598ddf68');
 }
 for(let i=0;i<165;i++){
  let r=(.002+.017*random()**2)*size;
  ctx.globalAlpha=.12+random()*.36;
  fog(random(),random(),r/W,r/H,'#76c7ff77');
 }
 ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}
function winterSpace(records,presets,layout){
 const {sin,cos,abs,floor,ceil,min,max,sqrt,imul}=Math;
 const pitch=.59, focus=1.56;
 const state={at:[0,0,0],yaw:0,tilt:0,zoom:1,clock:0};
 const models=new Map();
 function model(id){
  if(models.has(id))return models.get(id);
  const log=presets[id],total=records[id].time;
  const cells=new Float32Array(log.length),thin=[],columns=new Set();
  let r2=0;
  for(let j=0;j<log.length;j+=4){
   const q=log[j],r=log[j+1],key=q*1024+r;
   const x=q+r*.5,y=r*.866025403784;
   r2=max(r2,q*q+q*r+r*r);
   cells[j]=x;cells[j+1]=y;cells[j+2]=log[j+2];cells[j+3]=log[j+3];
   if(!columns.has(key)){
    columns.add(key);thin.push(x,y,log[j+2],log[j+3]);
   }
  }
  const m={cells,thin:new Float32Array(thin),total,radius:sqrt(r2)};
  models.set(id,m);return m;
 }
 function limit(data,tick){
  let a=0,b=data.length/4;
  while(a<b){const i=(a+b)>>1;if(data[4*i+3]<=tick)a=i+1;else b=i}
  return a;
 }
 function camera(){
  const a=cos(state.yaw),b=sin(state.yaw),c=cos(state.tilt),d=sin(state.tilt);
  return [[a,0,-b],[-b*d,c,-a*d],[b*c,d,a*c]];
 }
 function pan(distance){
  const right=camera()[0];
  for(let k=0;k<3;k++)state.at[k]+=right[k]*distance;
 }
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const clip=x=>min(1,max(0,x));
 const ease=x=>clip(x)**2*(3-2*clip(x));
 function hash(x,y,z){
  let n=imul(x,0x729cd12b)^imul(y,0x69c1ac35)^imul(z,0x36d823df);
  n=imul(n^(n>>>16),0x7feb352d);n=imul(n^(n>>>15),0x846ca68b);
  return (n^(n>>>16))>>>0;
 }
 const {choices,opening}=layout;
 const cache=new Map();
 function sample(ix,iy,iz){
  const key=ix+','+iy+','+iz;
  if(cache.has(key))return cache.get(key);
  const base=hash(ix,iy,iz);
  let n=base;
  const u=()=>((n=imul(n,1664525)+1013904223>>>0)/4294967296);
  let pick=opening[key];
  if(pick===undefined){
    const size=.205+.255*u();
    pick=[choices[base%choices.length],ix*pitch+.195*(u()-.5),iy*pitch+.22*(u()-.5),
       iz*pitch+.164*(u()-.5),size,u()*6,(u()-.5)*2.42,(u()-.5)*2.42];
  }
  const cell=pick&&{id:pick[0],home:pick.slice(1,4),size:pick[4],spin:pick[5],tilt:pick[6],bank:pick[7],
   phase:u()*6.28,rate:.092+u()*.083,turn:(u()<.5?-1:1)*(.017+.034*u()),special:key==='0,0,0'};
  if(cache.size>=4096)cache.clear();
  cache.set(key,cell);return cell;
 }
 function compose(W,H,age){
  const axes=camera(),t=state.clock,at=state.at,short=min(W,H),focal=focus*short*state.zoom;
  const kx=W*.5/focal,ky=H*.5/focal,px=W*.5,py=H*.5;
  const list=[];
  // Conservative bounds around the truncated view pyramid.
  const lower=[],upper=[];
  for(let a=0;a<3;a++){
   const front=at[a]+axes[2][a]*focus;
   const side=abs(axes[0][a])*kx+abs(axes[1][a])*ky;
   lower[a]=floor((front+min(0,-axes[2][a]-side)*2.57-.59)/pitch);
   upper[a]=ceil((front+max(0,side-axes[2][a])*2.57+.59)/pitch);
  }
  for(let x=lower[0];x<=upper[0];x++)for(let y=lower[1];y<=upper[1];y++)for(let z=lower[2];z<=upper[2];z++){
   const c=sample(x,y,z);if(!c)continue;
   const {id,phase:p,home,size}=c,theta=t*c.rate,amp=c.special?.64:1;
   const world=[home[0]-at[0]+amp*.054*(sin(theta+p)-sin(p)),
    home[1]-at[1]+amp*.071*(cos(theta*.93+p)-cos(p)),
    home[2]-at[2]+amp*.065*(sin(theta*.71-p)+sin(p))];
   const depth=focus-dot(axes[2],world);
   if(depth<.52||depth>=2.57)continue;
   const cx=dot(axes[0],world),cy=dot(axes[1],world);
   if(abs(cx)>depth*kx+size*.54*sqrt(1+kx*kx)||abs(cy)>depth*ky+size*.54*sqrt(1+ky*ky))continue;
   const opacity=ease((depth-.59)/.61)*(1-.90*ease((depth-1.66)/.79))*ease((2.57-depth)/.29);
   if(opacity<.006)continue;
   const A=c.spin+t*c.turn*amp+(c.extra||0),B=c.tilt+amp*.37*(sin(theta*.51+p)-sin(p)),C=c.bank+amp*.31*(cos(theta*.42+p)-cos(p));
   // Columns of Ry(C) Rx(B) Rz(A), expressed in camera coordinates.
   const sa=sin(A),ca=cos(A),sb=sin(B),cb=cos(B),sc=sin(C),cc=cos(C);
   const U=[cc*ca+sc*sb*sa,cb*sa,-sc*ca+cc*sb*sa];
   const V=[-cc*sa+sc*sb*ca,cb*ca,sc*sa+cc*sb*ca];
   const N=[sc*cb,-sb,cc*cb];
   const rotation=[];
   for(const v of [U,V,N])for(const a of axes)rotation.push(dot(v,a));
   const m=model(id),spacing=size/(2*m.radius),resolution=spacing*focal/depth;
   const stream=(!c.special&&size*focal/depth<320&&resolution<1.25&&abs(rotation[8])>.46)?m.thin:m.cells;
   const count=limit(stream,Math.round((typeof age==="function"?age(c,x+","+y+","+z):age)*m.total));
   list.push({cell:c,key:[x,y,z],id,rotation,stream,count,opacity,spacing,phase:p,depth,center:[cx,cy,-depth],
    x:px+cx*focal/depth,y:py-cy*focal/depth,radius:size*.5*focal/depth});
  }
  list.sort((a,b)=>b.depth-a.depth);
  return {list,W,H,focal,axes,at,age,clock:t};
 }
 return {state,pan,compose,model,camera};
}
function glacierGPU(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false});
 if(!gl)return null;
 const cache=new Map();
 function program(v,f,uniforms){
  const id=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
   const s=gl.createShader(kind);
   gl.shaderSource(s,source);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(id,s);gl.deleteShader(s);
  }
  gl.linkProgram(id);
  if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(id));
  const vars={id};
  for(const name of uniforms.split(' '))vars[name]=gl.getUniformLocation(id,name);
  return vars;
 }
 const pass=program(`#version 300 es
precision highp float;
layout(location=0) in vec4 site;
uniform mat3 basis;
uniform vec3 centre;
uniform vec2 screen;
uniform float spacing,focal,phase,clock;
flat out vec4 point;
flat out vec3 ray;
flat out float light;
void main(){
 vec3 p=centre+basis*site.xyz*spacing;
 float d=-p.z;
 float scale=focal*spacing/d;
 gl_Position=vec4(p.xy*focal*2./screen,0.,d);
 gl_PointSize=ceil(scale*1.93+1.);
 point=vec4(screen*.5+p.xy*focal/d,scale,d);
 ray=transpose(basis)*(-p/d);
 float etch=cos(.072*site.w+.33*site.z);
 float glint=.5+.5*cos(.074*site.x-.033*site.y+phase+clock*.18);
 float band=cos(.034*site.w+.047*site.x);
 light=.295+.074*etch+.065*band+.112*glint+.205*pow(glint,8.)*(.5+.5*etch)+.016*abs(site.z);
}`,`#version 300 es
precision highp float;
uniform mat3 basis;
uniform float spacing,fade;
uniform vec3 sun;
flat in vec4 point;
flat in vec3 ray;
flat in float light;
out vec4 colour;
vec4 planes(vec3 a){return vec4(a.x,.5*a.x+.8660254*a.y,-.5*a.x+.8660254*a.y,a.z);}
void main(){
 vec2 xy=(gl_FragCoord.xy-point.xy)/max(.92,point.z);
 vec4 pos=planes(transpose(basis)*vec3(xy,0.));
 vec4 dir=planes(ray);
 vec4 inv=1./mix(sign(dir)*max(abs(dir),vec4(.00001)),vec4(.00001),equal(dir,vec4(0.)));
 vec4 a=(-.51-pos)*inv,b=(.51-pos)*inv;
 vec4 nearFace=max(a,b),farFace=min(a,b);
 float front=min(min(nearFace.x,nearFace.y),min(nearFace.z,nearFace.w));
 float back=max(max(farFace.x,farFace.y),max(farFace.z,farFace.w));
 if(front<back)discard;
 vec3 normal=nearFace.w==front ? vec3(0.,0.,sign(dir.w)) :
  nearFace.x==front ? vec3(sign(dir.x),0.,0.) :
  nearFace.y==front ? vec3(.5,.8660254,0.)*sign(dir.y):vec3(-.5,.8660254,0.)*sign(dir.z);
 vec3 n=basis*normal;
 float shine=dot(n,sun);
 float frost=light+.17*shine+.07*(1.-abs(n.z));
 gl_FragDepth=(point.w-front*spacing)*.25;
 colour=vec4(frost,fade,clamp(point.z*.65,.33,1.),1.);
}`,'basis centre screen spacing phase focal clock fade sun');
 const post=program(`#version 300 es
void main(){
 vec2 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`,`#version 300 es
precision highp float;
uniform highp sampler2D material;
uniform highp sampler2D relief;
uniform float focal;
uniform sampler2D under;
uniform vec4 lay;
out vec4 colour;
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 vec4 c=texelFetch(material,p,0);
 if(c.a==0.){colour=vec4(0);return;}
 float z=texelFetch(relief,p,0).r;
 vec4 nbr=vec4(texelFetchOffset(relief,p,0,ivec2(-1,0)).r,texelFetchOffset(relief,p,0,ivec2(1,0)).r,
   texelFetchOffset(relief,p,0,ivec2(0,1)).r,texelFetchOffset(relief,p,0,ivec2(0,-1)).r);
 vec4 e=clamp((nbr-z)*focal*.54/z,-1.,1.);
 // A wider depth sample reveals the shoulders of a branch at close range.
 vec4 outer=vec4(texelFetchOffset(relief,p,0,ivec2(-3,0)).r,texelFetchOffset(relief,p,0,ivec2(3,0)).r,
   texelFetchOffset(relief,p,0,ivec2(0,3)).r,texelFetchOffset(relief,p,0,ivec2(0,-3)).r);
 e=mix(e,clamp((outer-z)*focal*.25/z,-1.,1.),.33*c.b);
 float ridge=max(max(e.x,e.y),max(e.z,e.w)),occlusion=min(min(e.x,e.y),min(e.z,e.w));
 float sparkle=.14*(abs(e.x-e.y)+abs(e.z-e.w))+.19*(e.x-e.y+e.z-e.w);
 float v=c.r+.235*ridge+.22*occlusion+sparkle*.63;
 vec3 ice=clamp(vec3(1.21,.94,.61)*v+vec3(-.23,.14,.52),0.,1.);
 ice*=mix(vec3(.48,.79,1.),vec3(1.),c.g);
 float alpha=c.g*(.65+.35*c.b)*clamp(.68+.55*v,.41,1.);
 vec2 slope=vec2(e.x-e.y,e.w-e.z);
 vec2 bend=slope*lay.w+vec2(c.r-.5,.5-c.r)*lay.w*.9;
 vec3 behind=texture(under,(gl_FragCoord.xy+bend)*vec2(lay.z)*vec2(1.,1.)/vec2(textureSize(under,0))+lay.xy).rgb;
 float clear=c.g*c.b*(1.-smoothstep(.55,1.05,v));
 ice=mix(ice,behind*1.25+ice*.42,.62*clear);
 alpha=mix(alpha,c.g,.7*clear);
 colour=vec4(ice*alpha,alpha);
}`,'material relief focal under lay');
 const target=gl.createFramebuffer();
 let textures=[],sky=null;
 function backdrop(source){
  if(!sky)sky=gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,sky);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
 }
 function resize(w,h){
  canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  textures.forEach(t=>gl.deleteTexture(t));
  textures=[gl.RGBA8,gl.DEPTH_COMPONENT24].map((format,i)=>{
   const t=gl.createTexture();
   gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);
   gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
   for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,i?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
   return t;
  });
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete ice depth target');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 function draw(scene){
  const {W,H,list,focal,clock}=scene;
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(pass.id);
  gl.uniform2f(pass.screen,W,H);gl.uniform1f(pass.focal,focal);gl.uniform1f(pass.clock,clock);gl.uniform3fv(pass.sun,scene.sun);
  gl.enableVertexAttribArray(0);
  for(let i=list.length-1;i>=0;i--){
   const a=list[i];
   let buf=cache.get(a.stream);
   if(!buf){
    buf=gl.createBuffer();cache.set(a.stream,buf);
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,a.stream,gl.STATIC_DRAW);
   }else gl.bindBuffer(gl.ARRAY_BUFFER,buf);
   gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
   gl.uniform3fv(pass.centre,a.center);gl.uniformMatrix3fv(pass.basis,false,a.rotation);
   gl.uniform1f(pass.spacing,a.spacing);gl.uniform1f(pass.fade,a.opacity);gl.uniform1f(pass.phase,a.phase);
   gl.drawArrays(gl.POINTS,0,a.count);
  }
  gl.disableVertexAttribArray(0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
  gl.useProgram(post.id);
  gl.uniform1i(post.material,0);gl.uniform1i(post.relief,1);gl.uniform1i(post.under,2);gl.uniform4fv(post.lay,scene.lay);gl.uniform1f(post.focal,focal);
  gl.drawArrays(gl.TRIANGLES,0,3);
 }
 function release(){
  for(const b of cache.values())gl.deleteBuffer(b);
  cache.clear();textures.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(target);
  gl.deleteProgram(pass.id);gl.deleteProgram(post.id);
 }
 return {resize,draw,release,backdrop,fast:true};
}

return {loadGroup,decode,midnight,winterSpace,glacierGPU};
})();
