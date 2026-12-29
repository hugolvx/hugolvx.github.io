'use strict';
// Snowflake v17. Each gzip group contains four original recordings or one larger crystal.
// The eight little-endian byte planes store q, r, z and freeze step in original order.
async function loadGroup(id){
 const response=await fetch('series-'+id+'.bin');
 if(!response.ok)throw Error('Recording group '+id+' could not be loaded');
 const bytes=new Uint8Array(await response.arrayBuffer());
 const data=bytes[0]===31&&bytes[1]===139
  ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  :JSON.parse(new TextDecoder().decode(bytes));
 if(!Array.isArray(data)||data.length!==(id<6?4:1))throw Error('Incomplete recording group '+id);
 return data;
}
const groupOf=i=>i<24?i>>2:i-18;
const idOf=(g,k)=>g<6?4*g+k:18+g;
// One promise for each group, with a second try if the connection drops.
function crystalStore(){
 const groups=new Map();
 return g=>{
  if(!groups.has(g))groups.set(g,loadGroup(g).catch(()=>new Promise(r=>setTimeout(r,900)).then(()=>loadGroup(g))).catch(e=>{groups.delete(g);throw e}));
  return groups.get(g);
 };
}
async function boot(){
 const note=document.getElementById('progress');
 try{
  if(!globalThis.DecompressionStream)throw Error('browser');
  const store=crystalStore();
  const [records,first]=await Promise.all([fetch('crystals.json?v=1').then(r=>{if(!r.ok)throw Error('Catalogue');return r.json()}),store(6)]);
  launch(records,store,first);
  document.getElementById('loading').hidden=true;
 }catch(e){
  console.error(e);
  note.textContent=e.message==='browser'?'Use a recent browser with gzip decompression support.':'The crystals couldn’t load. Check your connection and try again.';
  document.getElementById('retry').hidden=false;
 }
}
// Slab 01 (default) and Slab 02 (variable depth and seeded thresholds). Experimental, dimensionless open-system cellular automaton.
// An independent browser model. No changes to the registered solvers.
function crystal({R=132, H=2, beta=.365, feed=.00062, basal=.0012, flux=.0004, drift=0, limit=3400, variation=0, seed=1}={}) {
  const n=2*Math.ceil(2*R/Math.sqrt(3))+3, plane=n*n, length=(2*H+3)*plane, mid=(H+1)*plane+(plane-1)/2;
  const mass=new Float64Array(length).fill(beta), bound=new Float64Array(length),
        mobile=new Float64Array(length).fill(beta), contact=new Uint8Array(length),
        offsets=[1,-1,n,-n,n-1,1-n], rows=[], births=[];
  let time=0, stop='';
  // Site-specific attachment thresholds. Integer keys do not depend on array
  // strides, traversal order, domain size or worker chunking.
  function threshold(q,r,z) {
    let a=seed^Math.imul(q,0x7feb352d)^Math.imul(r,0x846ca68b)^Math.imul(z,0x9e3779b1);
    a=Math.imul(a^(a>>>16),0x7feb352d);
    a=Math.imul(a^(a>>>15),0x846ca68b);
    return 1+variation*((((a^(a>>>16))>>>0)+.5)/2147483648-1);
  }
  function freeze(i,q,r,z) {
    contact[i]=3;
    for(const d of offsets) if(contact[i+d]<2) contact[i+d]=2;
    if(contact[i+plane]===0) contact[i+plane]=1;
    if(contact[i-plane]===0) contact[i-plane]=1;
    births.push(q,r,z,time);
    if(q*q+q*r+r*r>=(R-6)**2) stop='radial guard';
  }
  for(let z=-H;z<=H;z++)for(let r=1-R*2;r<2*R;r++) {
    let d=R*R-.75*r*r;
    if(d<=0)continue;
    const a=Math.floor(-r/2-Math.sqrt(d))+1,b=Math.ceil(-r/2+Math.sqrt(d))-1;
    // Every lattice point in a Euclidean disk must fit in its axial allocation.
    if(a<1-(n-1)/2 || b>(n-1)/2-1 || Math.abs(r)>(n-1)/2-1)continue;
    const i=mid+z*plane+r*n;
    rows.push([i+a,i+b,i,r,z]);
    if(drift)for(let q=a;q<=b;q++) mass[i+q]*=1+drift*(q+r*.5)/R;
  }
  mass[mid]=1;
  freeze(mid,0,0,0);
  const next=[];
  function advance(steps){
    for(let s=0;s<steps&&!stop;s++){
      time++;
      for(let l=0;l<rows.length;l++){
        const row=rows[l],end=row[1];
        for(let i=row[0];i<=end;i++){
          const t=contact[i];
          if(t>=2){mobile[i]=0;bound[i]=mass[i]+feed}
          else if(t===1){
            const uptake=(mass[i]-bound[i])*basal;
            bound[i]+=uptake;
            mobile[i]=mass[i]-bound[i];
          }else mobile[i]=mass[i];
        }
      }
      for(let l=0;l<rows.length;l++){
        const row=rows[l],end=row[1];
        for(let i=row[0];i<=end;i++){
          const avg=((mobile[i-1]+mobile[i+1])+(mobile[i-n]+mobile[i+n])+(mobile[i-n+1]+mobile[i+n-1]))/6;
          const m=mobile[i];
          mass[i]=bound[i]+m+.72*(avg-m)+flux*(mobile[i-plane]+mobile[i+plane]-2*m);
        }
      }
      // No newly frozen site is a neighbour until the entire pass is complete.
      next.length=0;
      for(let l=0;l<rows.length;l++){
        const row=rows[l],end=row[1];
        for(let i=row[0];i<=end;i++){
          if(contact[i]!==3 && mass[i]>=1-variation && (!variation ||
             (contact[i]>0 && mass[i]>=threshold(i-row[2],row[3],row[4]))))
            next.push(i,i-row[2],row[3],row[4]);
        }
      }
      for(let j=0;j<next.length;j+=4)freeze(next[j],next[j+1],next[j+2],next[j+3]);
      if(time>=limit&&!stop)stop='step limit';
    }
    return {time,stop,births};
  }
  return {advance,mass,bound,mid,n,plane};
}
if(typeof module!=='undefined')module.exports=crystal;

// Prism 01. A finite reservoir variant of Gravner & Griffeath (2009),
// Phys Rev E 79, 011601, II(A) and VIII. No drift. Dimensionless.
// The 19-site seed and contact interpretation follow the project reference.
function prism({R=44,H=8,rho=.105,initialRho=rho,rhoEnd=rho,switchAt=0,
                 faceZ=1.6,faceXY=1.5,corner=1.4,retain=.1,melt=.008,limit=2600}={}){
 const n=2*R+3,slab=n*n,mid=slab*(H+1)+(slab-1)/2,N=slab*(2*H+3);
 const vapour=new Float64Array(N).fill(rho),surface=new Float64Array(N),tmp=new Float64Array(N).fill(rho);
 const ice=new Uint8Array(N),h=new Uint8Array(N),v=new Uint8Array(N),rows=[],perimeter=[],caps=[],ghosts=[];
 const around=[1,n,n-1,-1,-n,1-n],front=[],arrivals=[],births=[],table=[0,faceZ,faceXY,corner,faceXY,1,1,1];
 let time=0,stop='',outside=rho,external=0,lost=0,sites=0;
 const idx=(q,r,z)=>mid+q+n*r+slab*z;
 const inside=(q,r)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=R;
 // Missing neighbours each represent a separate exchange edge.
 for(let z=-H;z<=H;z++)for(let r=-R;r<=R;r++){
  const a=Math.max(-R,-R-r),b=Math.min(R,R-r),i=idx(a,r,z),end=i+(b-a);
  rows.push([i,end]);sites+=1+b-a;
  for(let q=a;q<=b;q++){
   const j=idx(q,r,z);
   if(Math.abs(z)===H){caps.push(j);ghosts.push(j+Math.sign(z)*slab)}
   if(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))!==R)continue;
   let misses=0;
   for(const [x,y] of [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]]){
    if(!inside(q+x,r+y)){misses++;ghosts.push(j+x+y*n)}
   }
   perimeter.push(j,misses);
  }
 }
 function attach(j,q,r,z){
   ice[j]=1;vapour[j]=tmp[j]=0;births.push(q,r,z,time);
   for(const d of around){const k=j+d;if(!ice[k]&&!h[k]&&!v[k])front.push(k);h[k]++}
   for(const d of [-slab,slab]){const k=j+d;if(!ice[k]&&!h[k]&&!v[k])front.push(k);v[k]++}
   if(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))>=R-3)stop='radial guard';
   else if(Math.abs(z)>=H-2&&!stop)stop='height guard';
 }
 for(let q=-2;q<=2;q++)for(let r=-2;r<=2;r++)if(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=2){
   const i=idx(q,r,0);surface[i]=1;attach(i,q,r,0);
 }
 if(initialRho!==rho)for(const [a,end] of rows)for(let i=a;i<=end;i++)if(!ice[i])vapour[i]=initialRho;
 const initial=19+initialRho*(sites-19);
 function balance(){
  let gas=0,layer=0,solid=0;
  let cg=0,cl=0,cs=0;
  for(const [a,end] of rows)for(let i=a;i<=end;i++){
   let y=vapour[i]-cg,t=gas+y;cg=(t-gas)-y;gas=t;
   if(ice[i]){y=surface[i]-cs;t=solid+y;cs=(t-solid)-y;solid=t}
   else{y=surface[i]-cl;t=layer+y;cl=(t-layer)-y;layer=t}
  }
  const error=solid+gas+layer-initial-external;
  if(!Number.isFinite(error)||Math.abs(error)>1e-8*(initial+Math.abs(external)))throw Error('Prism mass budget failed');
  return {initial,gas,layer,solid,external,error,outside};
 }
 function advance(steps){
  for(let it=0;it<steps&&!stop;it++){
   time++;
   // New exterior value starts on the update following switchAt.
   if(switchAt>0&&time===switchAt+1){
     outside=rhoEnd;
     for(const i of ghosts)tmp[i]=vapour[i]=outside;
   }
   let exchange=0;
   for(let k=0;k<perimeter.length;k+=2)exchange+=perimeter[k+1]*(outside-vapour[perimeter[k]])/7;
   // An attached neighbour reflects the centre value. Attached cells contain
   // zero diffusive mass, so its missing contribution is counted by h and v.
   for(let k=0;k<rows.length;k++){
    const a=rows[k],end=a[1];
    for(let i=a[0];i<=end;i++){
     if(ice[i])continue;
     tmp[i]=((1+h[i])*vapour[i]+(vapour[i-1]+vapour[i+1])+
            (vapour[i-n]+vapour[i+n])+(vapour[i-n+1]+vapour[i+n-1]))/7;
    }
   }
   for(let k=0;k<caps.length;k++)exchange+=(outside-tmp[caps[k]])*(3/14);
   const inc=exchange-lost,total=external+inc;lost=(total-external)-inc;external=total;
   for(let k=0;k<rows.length;k++){
    const a=rows[k],end=a[1];
    for(let i=a[0];i<=end;i++){
     if(!ice[i])vapour[i]=(4/7)*tmp[i]+(3/14)*(tmp[i-slab]+tmp[i+slab]+v[i]*tmp[i]);
    }
   }
   arrivals.length=0;
   let active=0;
   for(let k=0;k<front.length;k++){
    const i=front[k];if(ice[i])continue;
    const t=2*Math.min(3,h[i])+Math.min(1,v[i]);
    const d=vapour[i],b=surface[i]+(1-retain)*d;
    if(b>=table[t]||(h[i]>=4&&v[i]>=1)){
      surface[i]=b+retain*d;arrivals.push(i);
    }else{
      surface[i]=b*(1-melt);vapour[i]=d*retain+b*melt;front[active++]=i;
    }
   }
   front.length=active;
   // Neighbours are changed only after every old boundary cell has decided.
   for(let k=0;k<arrivals.length;k++){
     const i=arrivals[k],z=Math.round((i-mid)/slab),w=i-mid-z*slab,r=Math.round(w/n)||0;
     attach(i,w-r*n,r,z===0?0:z);
   }
   if(time>=limit&&!stop)stop='step limit';
  }
  return {births,time,stop};
 }
 function sample(){
  const field=[];
  for(let z=H;z>=-H;z--)for(let q=-R;q<=R;q++){
    const i=idx(q,0,z);
    field.push(ice[i]?255:Math.min(254,Math.round(vapour[i]*254/.4)));
  }
  return {time,...balance(),field:btoa(String.fromCharCode(...field))};
 }
 return {advance,balance,sample,idx,vapour,surface,ice,sites};
}
if(typeof module!=='undefined')module.exports=prism;

// Analyses use all ice at the chosen step, independent of display filters.
// Axial planes are perpendicular to a family of rows. u is the in-plane
// horizontal coordinate along that row, in neighbour spacings.
function rowAt(q,r,axis){return axis==='r'?r:axis==='q'?q:-q-r}
function alongRow(q,r,axis){
 return (axis==='q'?r:q)+.5*rowAt(q,r,axis);
}
function occupancy(log,count,R,H=2){
 const span=Math.ceil(2*R/Math.sqrt(3)),size=2*span+1;
 const map=new Uint8Array(size*size),histogram=new Uint32Array(2*H+2);
 const address=(q,r)=>(r+span)*size+q+span;
 let columns=0;
 for(let i=0;i<count*4;i+=4){
   const n=++map[address(log[i],log[i+1])];
   if(n===1)columns++;else histogram[n-1]--;
   histogram[n]++;
 }
 return {map,address,columns,histogram,span,H};
}
function sectionAt(log,count,axis,row,H=2){
 const cells=[],byLayer=Array(2*H+1).fill(0);
 let first=Infinity,last=-1;
 for(let i=0;i<count*4;i+=4){
   const q=log[i],r=log[i+1];
   if(rowAt(q,r,axis)!==row)continue;
   const z=log[i+2],t=log[i+3];
   cells.push({i,q,r,z,t,u:alongRow(q,r,axis)});
   byLayer[z+H]++;first=Math.min(t,first);last=Math.max(t,last);
 }
 return {axis,row,H,cells,byLayer,first:cells.length?first:null,last:cells.length?last:null};
}
function paintSection(ctx,profile,selected,R){
 const w=ctx.canvas.width,h=ctx.canvas.height;
 const H=profile.H,margin=44,pad=4,pitch=(h-pad*2)/(2*H+1),scale=(w-margin-10)/(2*R+2),mid=(w+margin-10)/2;
 ctx.clearRect(0,0,w,h);ctx.font='20px sans-serif';ctx.textAlign='center';
 for(let j=0;j<=2*H;j++){
  ctx.fillStyle=j===H?'#1c364b':'#122738';
  ctx.fillRect(margin,pad+pitch*j,w-margin-10,pitch-2);
  ctx.fillStyle='#aac7da';ctx.fillText((j<H?'+':'')+(H-j),20,pad+pitch*(j+.5)+7);
 }
 ctx.fillStyle='#4d6b80';ctx.fillRect(mid-1,0,2,h);
 for(const p of profile.cells){
  ctx.fillStyle=p.i===selected?'#fff':'#f5b96f';
  ctx.fillRect(mid+(p.u-.5)*scale,pad+(H-p.z)*pitch+2,scale+.05,pitch-6);
 }
 function pick(x,y){
   const z=H-Math.floor((y-pad)/pitch);
   if(z< -H||z>H||x<margin||x>=w-10)return -1;
   const u=(x-mid)/scale;
   return profile.cells.find(p=>p.z===z&&u>=p.u-.5&&u<p.u+.5)?.i??-1;
 }
 return pick;
}
if(typeof module!=='undefined')module.exports={rowAt,alongRow,occupancy,sectionAt,paintSection};

// Build the exposed boundary of the occupied hexagonal prisms.
// No lighting, clipped planes or artificial view gaps enter this file.
// One model spacing maps to one scene unit. There is no physical calibration.
function crystalGLB(log,step,config){
 const H=config.H??2,model=config.model==='prism'?'Prism 01':H!==2||config.variation?'Slab 02':'Slab 01';
 const count=log.length/4,dirs=[1,1024,1023,-1,-1024,-1023];
 const index=(q,r,z)=>q+512+1024*(r+512)+(z+H)*1048576;
 const occupied=new Uint8Array((2*H+1)*1048576);
 for(let i=0;i<log.length;i+=4)occupied[index(log[i],log[i+1],log[i+2])]=1;
 // One coordinate key per geometric corner. Store exact integer lattice
 // multiples until conversion to scene coordinates, so shared vertices agree.
 const keys=new Map(),coords=[],triangles=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 const vx=[1,1,0,-1,-1,0],vy=[-1,1,2,1,-1,-2];
 function vertex(q,r,z,k){
   const x=2*q+r+vx[k],y=3*r+vy[k],id=(x+512)+1024*(y+1024)+2097152*(z+2*H+1);
   const existing=keys.get(id);if(existing!==undefined)return existing;
   const n=coords.length/3,v=[x*.5,z*.5,Math.fround(-y/Math.sqrt(12))];
   keys.set(id,n);coords.push(v[0],v[1],v[2]);
   for(let j=0;j<3;j++){min[j]=Math.min(min[j],v[j]);max[j]=Math.max(max[j],v[j])}
   return n;
 }
 for(let i=0;i<log.length;i+=4){
   const q=log[i],r=log[i+1],z=log[i+2],id=index(q,r,z);
   const top=!occupied[id+1048576],bottom=!occupied[id-1048576];
   for(let k=0;k<6;k++){
     if(occupied[id+dirs[k]])continue;
     const j=(k+1)%6,a=vertex(q,r,2*z-1,k),b=vertex(q,r,2*z-1,j),
           c=vertex(q,r,2*z+1,j),d=vertex(q,r,2*z+1,k);
     triangles.push(a,b,c,a,c,d);
   }
   for(let k=1;k<5;k++){
     if(top)triangles.push(vertex(q,r,2*z+1,0),vertex(q,r,2*z+1,k),vertex(q,r,2*z+1,k+1));
     if(bottom)triangles.push(vertex(q,r,2*z-1,0),vertex(q,r,2*z-1,k+1),vertex(q,r,2*z-1,k));
   }
 }
 const p=Float32Array.from(coords),ix=Uint32Array.from(triangles),len=p.byteLength+ix.byteLength;
 const doc={asset:{version:'2.0',generator:'Snowflake / '+model,copyright:'Hugo LV'},
   scene:0,scenes:[{nodes:[0]}],nodes:[{name:model+' / Step '+step,mesh:0,
     extras:{step,config,occupiedSites:count,unit:'uncalibrated lattice spacing',layerAxis:'Y'}}],
   meshes:[{primitives:[{attributes:{POSITION:0},indices:1,material:0}]}],
   materials:[{name:'Ice',pbrMetallicRoughness:{baseColorFactor:[.48,.76,.94,1],metallicFactor:.08,roughnessFactor:.28}}],
   buffers:[{byteLength:len}],bufferViews:[
     {buffer:0,byteOffset:0,byteLength:p.byteLength,target:34962},
     {buffer:0,byteOffset:p.byteLength,byteLength:ix.byteLength,target:34963}],
   accessors:[{bufferView:0,componentType:5126,count:p.length/3,type:'VEC3',min,max},
              {bufferView:1,componentType:5125,count:ix.length,type:'SCALAR'}]};
 const json=new TextEncoder().encode(JSON.stringify(doc)),size=(json.length+3)&~3;
 const data=new ArrayBuffer(28+size+len),header=new DataView(data),bytes=new Uint8Array(data);
 function word(offset,n){header.setUint32(offset,n,true)}
 word(0,0x46546c67);word(4,2);word(8,data.byteLength);word(12,size);word(16,0x4e4f534a);
 bytes.fill(32,20,20+size);bytes.set(json,20);
 word(20+size,len);word(24+size,0x004e4942);
 bytes.set(new Uint8Array(p.buffer),28+size);bytes.set(new Uint8Array(ix.buffer),28+size+p.byteLength);
 return data;
}
if(typeof module!=='undefined')module.exports=crystalGLB;

// Orthographic software renderer. Intersect viewing rays with a unit hexagonal
// prism once per subpixel stamp, then depth-test occupied sites against it.
const depthColours=[[0,0,0],[80,136,212],[61,177,210],[101,224,207],[196,241,187],[255,228,137]];
// Interpolate between the five established shades for deeper runs.
const ramps=new Map();
function depthRamp(H){
 if(H===2)return depthColours;
 if(!ramps.has(H)){
   const ramp=[[0,0,0]];
   for(let i=0;i<=2*H;i++){
    const pos=1+4*i/(2*H),a=Math.floor(pos),b=Math.ceil(pos);
    ramp.push(depthColours[a].map((c,k)=>Math.round(c+(depthColours[b][k]-c)*(pos-a))));
   }
   ramps.set(H,ramp);
 }
 return ramps.get(H);
}
function iceRenderer(){
 const rowFor=typeof module!=='undefined'?require('./section.js').rowAt:rowAt;
 let owner, depth, face, w=0,h=0, frame;
 const pi=Math.PI, {cos,sin,sqrt,floor,abs,min,max}=Math;
 function paint(ctx,log,count,camera,mode='ice',section=null,age=1,analysis=null){
   const cut=analysis?.cut,deep=analysis?.stats?.H??camera.H??2;
   const palette=depthRamp(deep);
   const W=ctx.canvas.width,H=ctx.canvas.height;
   if(W!==w||H!==h){
     w=W;h=H;
     depth=new Float32Array(w*h);owner=new Int32Array(w*h);face=new Uint8Array(w*h);
     frame=ctx.createImageData(w,h);
   }
   depth.fill(-1e6); owner.fill(-1);
   const {spin,tilt,scale,dx,dy}=camera;
   const c=cos(spin),s=sin(spin),u=cos(tilt),v=sin(tilt),rad=Math.ceil(scale*.8)+1;
   const planes=[[0,-v,u],[0,v,-u]];
   for(let i=0;i<6;i++){
     const a=spin+pi*i/3;
     planes.push([cos(a),u*sin(a),v*sin(a)]);
   }
   const light=planes.map(([x,y,z])=>.6*z-.43*x-.52*y);
   const quality=scale>72?1:scale<1.5?4:scale<10?6:3;
   const cache=[];
   function stamp(fx,fy){
     const offset=fx+quality*fy;
     if(cache[offset])return cache[offset];
     const part=[];
     for(let j=-rad;j<=rad;j++)for(let i=-rad;i<=rad;i++){
       const X=(i+.5-(fx+.5)/quality)/scale,Y=(j+.5-(fy+.5)/quality)/scale;
       let lo=-2,hi=2,id=0;
       for(let k=0;k<8;k++){
         const p=planes[k],b=.5-p[0]*X-p[1]*Y;
         if(p[2]>1e-8){const z=b/p[2];if(z<hi){hi=z;id=k}}
         else if(p[2]<-1e-8)lo=max(lo,b/p[2]);
         else if(b<0){hi=-3;break}
       }
       if(hi>=lo)part.push(i,j,hi,id);
     }
     return cache[offset]=part;
   }
   for(let i=0;i<count*4;i+=4){
     const z=log[i+2]*(1+(camera.gap||0));
     if(section!==null&&section!==log[i+2])continue;
     if(cut){
       const diff=rowFor(log[i],log[i+1],cut.axis)-cut.row;
       if((cut.mode==='clip'&&diff>0)||(cut.mode==='only'&&diff!==0))continue;
     }
     const a=log[i]+log[i+1]*.5,b=log[i+1]*.8660254037844386;
     const y=a*s+b*c, X=w*.5+dx+scale*(a*c-b*s), Y=h*.5+dy+scale*(y*u-z*v);
     if(X<-rad||Y<-rad||X>w+rad||Y>h+rad)continue;
     const x0=floor(X),y0=floor(Y),Z=y*v+z*u;
     const st=stamp(floor((X-x0)*quality),floor((Y-y0)*quality));
     for(let j=0;j<st.length;j+=4){
       const x=x0+st[j],y=y0+st[j+1];
       if(x<0||x>=w||y<0||y>=h)continue;
       const p=x+y*w,d=Z+st[j+2];
       if(d>depth[p]){depth[p]=d;owner[p]=i;face[p]=st[j+3]}
     }
   }
   const pix=frame.data;
   const reach=max(1,Math.round(scale*.55)),off=reach*w;
   const edge=(p,d)=>owner[p]>=0?min(1,max(-1,(d-depth[p])*scale*.66)):1;
   for(let p=0;p<w*h;p++){
     const i=owner[p],j=p*4;
     if(i<0){pix[j+3]=0;continue}
     const d=depth[p],f=face[p],q=log[i],r=log[i+1],z=log[i+2];
     if(cut&&rowFor(q,r,cut.axis)===cut.row&&mode!=='depth'&&mode!=='age'){
       const k=i===analysis.selected?1.48:1+.21*light[f];
       pix[j]=235*k;pix[j+1]=166*k;pix[j+2]=85*k;pix[j+3]=255;continue
     }
     if(mode==='depth'){
       const {map,address}=analysis.stats;
       const colour=palette[map[address(q,r)]];
       pix[j]=colour[0];pix[j+1]=colour[1];pix[j+2]=colour[2];pix[j+3]=255;continue
     }
     if(mode==='age'){
       const t=log[i+3]/max(age,1);
       pix[j]=49+205*t;pix[j+1]=110+134*t;pix[j+2]=188+26*t;pix[j+3]=255;continue
     }
     const px=p%w;
     const a=px===0?1:edge(p-1,d),b=px===w-1?1:edge(p+1,d),g=edge(p-w,d),e=edge(p+w,d);
     const rim=max(a,b,g,e),occ=min(a,b,g,e);
     const t=log[i+3],l=light[f];
     const etch=.5+.5*cos(t*.17+z*.35);
     const shine=cos(.064*(q*c-r*s)+.036*r+spin*3)*.5+.5;
     const bevel=abs((px<reach?1:edge(p-reach,d))-(px+reach>=w?1:edge(p+reach,d)))+abs(edge(p-off,d)-edge(p+off,d));
     let k=.09+.18*l+.13*etch+.12*shine+.086*abs(z)/deep+.123*bevel+.20*rim+.20*occ
         +.19*(a+g-b-e)+.38*(shine*shine*shine*shine)*(shine*shine*shine*shine)*etch;
     if(mode==='cells') k=(owner[p-1]!==i||owner[p-w]!==i)?.08:.39+.30*z/deep+.18*l;
     pix[j]=k*295-44;pix[j+1]=k*250+21;pix[j+2]=k*205+85;pix[j+3]=255;
   }
   ctx.putImageData(frame,0,0);
 }
 function pick(x,y){
   if(!owner||x<0||x>=w||y<0||y>=h)return -1;
   return owner[floor(y)*w+floor(x)];
 }
 return {paint,pick};
}
if(typeof module!=='undefined')module.exports=iceRenderer;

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
// Virtual camera. One world unit fills the shorter edge at the focal plane.
// Keep tile addresses in double precision and subtract the origin before
// sending coordinates to the GPU, including after long two-way trips.
function winterSpace(records,presets){
 const {sin,cos,abs,floor,ceil,min,max,sqrt,imul}=Math;
 const pitch=.59, focus=1.56;
 const state={at:[0,0,0],yaw:0,tilt:0,zoom:1,clock:0,came:[]};   // came: when each recording arrived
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
 const choices=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,20,21,22,23,24,25,26,27];
 const cache=new Map();
 // Arrange the first few specimens. Beyond them the same stable grid
 // generates neighbours deterministically in any direction.
 const opening={
  '0,0,0':[24,0,.045,0,.708,.35,.1,-.07],
  '-1,0,0':[25,-.56,.19,-.065,.385,-.12,.34,-.37],
  '1,0,0':[26,.58,.105,.09,.357,.21,-.55,.17],
  '0,1,0':[2,-.155,.564,-.06,.341,.47,-.45,.08],
  '0,-1,0':[12,.136,-.567,0,.336,.2,-.1,.3],
  '1,1,0':[10,.397,.51,.04,.29,.39,.71,-.03],
  '1,-1,0':[17,.552,-.37,.056,.372,-.17,.21,.31],
  '-1,-1,0':[18,-.628,-.34,.135,.428,-.36,-.52,.18],
  '-1,1,0':[15,-.735,.565,.19,.32,-.27,.4,.04],
  '0,0,1':null,'0,1,1':null,'0,-1,1':null,
  '-1,0,1':[11,-.55,.284,.53,.234,.27,.52,-.28],
  '1,0,1':[6,.568,-.112,.56,.214,.49,-.64,.04],
  '0,0,-1':null,'-1,0,-1':[6,-.49,-.33,-.395,.265,-.11,.18,.2],'1,0,-1':[14,.5,.43,-.47,.23,.4,.51,-.19],'0,1,-1':[5,.194,.966,-.424,.265,.18,.2,.5],'0,-1,-1':[7,-.265,-.804,-.365,.225,.26,.2,.39]
 };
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
   if(state.came[id]===undefined)continue;
   const world=[home[0]-at[0]+amp*.054*(sin(theta+p)-sin(p)),
    home[1]-at[1]+amp*.071*(cos(theta*.93+p)-cos(p)),
    home[2]-at[2]+amp*.065*(sin(theta*.71-p)+sin(p))];
   const depth=focus-dot(axes[2],world);
   if(depth<.52||depth>=2.57)continue;
   const cx=dot(axes[0],world),cy=dot(axes[1],world);
   if(abs(cx)>depth*kx+size*.54*sqrt(1+kx*kx)||abs(cy)>depth*ky+size*.54*sqrt(1+ky*ky))continue;
   const opacity=ease((depth-.59)/.61)*(1-.90*ease((depth-1.66)/.79))*ease((2.57-depth)/.29)*ease((t-state.came[id])/1.8);
   if(opacity<.006)continue;
   const A=c.spin+t*c.turn*amp,B=c.tilt+amp*.37*(sin(theta*.51+p)-sin(p)),C=c.bank+amp*.31*(cos(theta*.42+p)-cos(p));
   // Columns of Ry(C) Rx(B) Rz(A), expressed in camera coordinates.
   const sa=sin(A),ca=cos(A),sb=sin(B),cb=cos(B),sc=sin(C),cc=cos(C);
   const U=[cc*ca+sc*sb*sa,cb*sa,-sc*ca+cc*sb*sa];
   const V=[-cc*sa+sc*sb*ca,cb*ca,sc*sa+cc*sb*ca];
   const N=[sc*cb,-sb,cc*cb];
   const rotation=[];
   for(const v of [U,V,N])for(const a of axes)rotation.push(dot(v,a));
   const m=model(id),spacing=size/(2*m.radius),resolution=spacing*focal/depth;
   const stream=(!c.special&&size*focal/depth<320&&resolution<1.25&&abs(rotation[8])>.46)?m.thin:m.cells;
   const count=limit(stream,Math.round(age*m.total));
   list.push({key:[x,y,z],id,rotation,stream,count,opacity,spacing,phase:p,depth,center:[cx,cy,-depth],
    x:px+cx*focal/depth,y:py-cy*focal/depth,radius:size*.5*focal/depth});
  }
  list.sort((a,b)=>b.depth-a.depth);
  return {list,W,H,focal,axes,at,age,clock:t};
 }
 return {state,pan,compose,model,camera};
}
// The depth pass ray-tests oriented hexagonal ice sites. A second pass
// reads neighbouring depths for edge light, relief and shadow.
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
 float shine=dot(n,vec3(-.51,.63,.53));
 float frost=light+.17*shine+.07*(1.-abs(n.z));
 gl_FragDepth=(point.w-front*spacing)*.25;
 colour=vec4(frost,fade,clamp(point.z*.65,.33,1.),1.);
}`,'basis centre screen spacing phase focal clock fade');
 const post=program(`#version 300 es
void main(){
 vec2 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`,`#version 300 es
precision highp float;
uniform highp sampler2D material;
uniform highp sampler2D relief;
uniform float focal;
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
 colour=vec4(ice*alpha,alpha);
}`,'material relief focal');
 const target=gl.createFramebuffer();
 let textures=[];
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
  gl.uniform2f(pass.screen,W,H);gl.uniform1f(pass.focal,focal);gl.uniform1f(pass.clock,clock);
  gl.enableVertexAttribArray(0);
  for(let i=list.length-1;i>=0;i--){
   const a=list[i];
   let buf=cache.get(a.stream);
   if(!buf){
    buf=gl.createBuffer();cache.set(a.stream,buf);
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,a.stream,gl.STATIC_DRAW);
   }else gl.bindBuffer(gl.ARRAY_BUFFER,buf);
   // A crystal that is still growing only sends the cells it has gained.
   if(a.gained)gl.bufferSubData(gl.ARRAY_BUFFER,a.gained[0]*16,a.stream.subarray(a.gained[0]*4,a.gained[1]*4));
   gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
   gl.uniform3fv(pass.centre,a.center);gl.uniformMatrix3fv(pass.basis,false,a.rotation);
   gl.uniform1f(pass.spacing,a.spacing);gl.uniform1f(pass.fade,a.opacity);gl.uniform1f(pass.phase,a.phase);
   gl.drawArrays(gl.POINTS,0,a.count);
  }
  gl.disableVertexAttribArray(0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
  gl.useProgram(post.id);
  gl.uniform1i(post.material,0);gl.uniform1i(post.relief,1);gl.uniform1f(post.focal,focal);
  gl.drawArrays(gl.TRIANGLES,0,3);
 }
 function release(){
  for(const b of cache.values())gl.deleteBuffer(b);
  cache.clear();textures.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(target);
  gl.deleteProgram(pass.id);gl.deleteProgram(post.id);
 }
 const widest=gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
 return {resize,draw,release,fast:true,widest,drop(stream){const b=cache.get(stream);if(b){gl.deleteBuffer(b);cache.delete(stream)}}};
}

// Software projection for browsers without WebGL 2. Each site retains
// its own z coordinate and participates in a shared depth test.
function glacierCPU(canvas){
 const g=canvas.getContext('2d');let frame,depth;
 function resize(w,h){
  canvas.width=w;canvas.height=h;
  frame=g.createImageData(w,h);depth=new Float32Array(w*h);
 }
 function draw({W,H,list,focal,clock}){
  const p=frame.data;p.fill(0);depth.fill(100);
  for(let i=list.length-1;i>=0;i--){
   const a=list[i],b=a.rotation,c=a.center,m=a.stream,k=a.spacing;
   const opacity=255*a.opacity;
   for(let j=0;j<a.count*4;j+=4){
    const x=m[j]*k,y=m[j+1]*k,z=m[j+2]*k;
    const d=-(c[2]+x*b[2]+y*b[5]+z*b[8]),s=focal/d;
    const X=W*.5+s*(c[0]+x*b[0]+y*b[3]+z*b[6]);
    const Y=H*.5-s*(c[1]+x*b[1]+y*b[4]+z*b[7]);
    const r=Math.max(.69,s*k*.664);
    if(X<-r||X>W+r||Y<-r||Y>H+r)continue;
    const value=122+28*Math.cos(.072*m[j+3]+.33*m[j+2]) +37*Math.cos(m[j]*.076+clock*.16+a.phase)+Math.min(48,11*Math.abs(m[j+2]));
    const left=Math.max(0,Math.ceil(X-r-.5)),right=Math.min(W-1,Math.floor(X+r-.5));
    for(let cy=Math.max(0,Math.ceil(Y-r-.5));cy<=Math.min(H-1,Y+r-.5);cy++){
     const dy=cy+.5-Y;
     for(let cx=left;cx<=right;cx++){
      const ix=cx+cy*W,dx=cx+.5-X;
      if(depth[ix]<=d||dx*dx+dy*dy>r*r)continue;
      depth[ix]=d;
      const j4=ix*4,v=value-52*(dx+dy)/r;
      p[j4]=v;p[j4+1]=72+v*.8;p[j4+2]=155+v*.53;p[j4+3]=opacity;
     }
    }
   }
  }
  for(let i=W;i<depth.length-W;i++)if(depth[i]<10){
   const edge=Math.min(78,Math.max(-56,(Math.min(5,depth[i-W])+Math.min(5,depth[i-1])-depth[i]*2)*focal*.23));
   p[i*4]+=edge;p[i*4+1]+=edge;p[i*4+2]+=edge*.8;
  }
  g.putImageData(frame,0,0);
 }
 return {resize,draw,release(){frame=null;depth=null},fast:false};
}
function createShowcase(records,presets){
 const get=id=>document.getElementById(id);
 const field=get('frostField'),section=get('showcase'),dial=get('ageDial'),play=get('agePlay');
 const quiet=matchMedia('(prefers-reduced-motion: reduce)');
 const world=winterSpace(records,presets),cam=world.state;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),pointers=new Map();
 let age=quiet.matches?1:.813,playing=!quiet.matches,opening=true;
 let engine,stage,sky,overlay,scene,last=0,redraw=true,dirty=true,w=0,h=0,ratio=1,painted=-1;
 let gesture=null,velocity=0,wheel=0;
 const make=()=>document.createElement('canvas');
 function buttons(){
  const label=playing?'Pause growth':age===1?'Replay growth':'Play growth';
  play.title=label;play.setAttribute('aria-label',label);
  get('agePause').toggleAttribute('hidden',!playing);
  get('ageTriangle').toggleAttribute('hidden',playing);
 }

 function prepare(cpu=false){
  field.replaceChildren();
  sky=make();stage=make();overlay=make();
  sky.className='snowSky';stage.className='snowVolume';overlay.className='snowOptics';
  field.append(sky,stage,overlay);
  try{engine=cpu?glacierCPU(stage):glacierGPU(stage)}catch(error){
   if(cpu)throw error;
   console.warn('Using software crystal rendering',error);
   prepare(true);return;
  }
  if(!engine){prepare(true);return}
  if(engine.fast)stage.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    if(!section.hidden&&e.target===stage){engine.release();prepare(true)}
  });
  resize();
 }
 function resize(){
  if(section.hidden||!engine)return;
  w=Math.max(1,section.clientWidth);h=Math.max(1,section.clientHeight);
  const cap=engine.fast?3800000:950000;
  ratio=Math.min(engine.fast?Math.max(1.75,devicePixelRatio||1):1.2,2.65,Math.sqrt(cap/(w*h)));
  sky.width=overlay.width=w;sky.height=overlay.height=h;
  midnight(sky.getContext('2d'),w,h);
  try{engine.resize(Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio)))}
  catch(error){if(!engine.fast)throw error;engine.release();prepare(true);return}
  dirty=true;last=0;
 }
 function show(on){
  section.hidden=!on;last=0;
  if(on){
   if(!engine)prepare();
   buttons();draw();
  }else if(engine){
   pointers.clear();velocity=wheel=0;gesture=null;scene=null;
   engine.release();engine=null;field.replaceChildren();
   sky=overlay=stage=null;
  }
 }
 function optics({list,axes,at,clock,W,H,focal}){
  const g=overlay.getContext('2d'),scale=w/W;
  g.clearRect(0,0,w,h);g.globalCompositeOperation='lighter';
  // Floating motes in a repeating world-space volume around the camera.
  const eye=at.map((n,i)=>n+axes[2][i]*1.56);
  function relative(x){return x-6*Math.floor(x/6+.5)}
  for(let i=1;i<2250;i++){
   const x=relative(i*.75487766*6-eye[0]+.024*clock);
   const y=relative(i*.5698403*6-eye[1]-clock*(.018+.004*(i%7)));
   const z=relative(i*.4385793*6-eye[2]);
   const d=-axes[2][0]*x-axes[2][1]*y-axes[2][2]*z;
   if(d<.3||d>2.85)continue;
   const X=w*.5+(axes[0][0]*x+axes[0][2]*z)*focal*scale/d;
   const Y=h*.5-(axes[1][0]*x+axes[1][1]*y+axes[1][2]*z)*focal*scale/d;
   if(X<0||X>w||Y<0||Y>h)continue;
   const radius=(.56+i%6*.26)/d;
   g.globalAlpha=Math.min(1,(d-.3)*2,(2.85-d)*1.8)*(.17+.08*(i%6));
   g.fillStyle='#c1e5ff';g.beginPath();g.arc(X,Y,radius,0,Math.PI*2);g.fill();
  }
  for(const a of list){
   if(a.opacity<.33||a.radius*scale<50||a.count<32)continue;
   const u=a.rotation,b=a.stream;
   for(let j=0;j<(a.radius*scale>160?4:1);j++){
    const i=4*Math.floor((.28+j*.194)*b.length/4);
    if(i>=a.count*4)continue;
    const k=a.spacing,x=b[i]*k,y=b[i+1]*k,z=b[i+2]*k;
    const depth=a.depth-(x*u[2]+y*u[5]+z*u[8]);
    const X=(W*.5+(a.center[0]+x*u[0]+y*u[3]+z*u[6])*focal/depth)*scale;
    const Y=(H*.5-(a.center[1]+x*u[1]+y*u[4]+z*u[7])*focal/depth)*scale;
    const pulse=Math.pow(.5+.5*Math.sin(clock*.92+j*2.2+a.phase),13);
    g.globalAlpha=(.06+.8*pulse)*a.opacity;
    const r=18+9*pulse;
    const glow=g.createRadialGradient(X,Y,0,X,Y,r);
    glow.addColorStop(0,'#ffffff');glow.addColorStop(.21,'#6bcbff8e');glow.addColorStop(1,'#135cde00');
    g.fillStyle=glow;g.fillRect(X-r,Y-r,r*2,r*2);
    g.fillStyle='#ddfcff';g.beginPath();g.moveTo(X-r*.74,Y);g.lineTo(X-1,Y-1);g.lineTo(X,Y-r*.56);g.lineTo(X+1,Y-1);
    g.lineTo(X+r*.74,Y);g.lineTo(X+1,Y+1);g.lineTo(X,Y+r*.56);g.lineTo(X-1,Y+1);g.closePath();g.fill();
   }
  }
  g.globalAlpha=1;g.globalCompositeOperation='source-over';
 }
 function draw(){
  if(redraw){
   const pct=Math.round(age*100)+'%';
   dial.value=String(Math.round(age*1000));dial.setAttribute('aria-valuetext',pct);
   get('dialLine').style.setProperty('--age',(age*100)+'%');get('ageNumber').textContent=pct;redraw=false;
  }
  scene=world.compose(stage.width,stage.height,age);
  engine.draw(scene);optics(scene);dirty=false;
 }
 function frame(now){
  if(document.hidden||section.hidden){last=0;return}
  const dt=last?clamp((now-last)/1000,0,.09):0;last=now;
  if(!quiet.matches)cam.clock+=dt;
  if(playing){
   age=Math.min(1,age+dt/(opening?28.6:17.4));
   if(age===1){playing=false;opening=false;buttons()}
   redraw=true;
  }
  if(!pointers.size&&(Math.abs(velocity)>.005||Math.abs(wheel)>.00005)){
   const step=wheel*(1-Math.exp(-15*dt));wheel-=step;
   world.pan(velocity*dt+step);velocity*=Math.exp(-5.8*dt);dirty=true;
  }
  const interval=engine.fast?(pointers.size||dirty?0:30):45;
  if(dirty||redraw||!quiet.matches){
    if(now-painted>=interval||!dt||quiet.matches||!playing&&redraw){draw();painted=now}
  }
 }
 dial.oninput=()=>{
   playing=false;opening=false;age=Number(dial.value)/1000;redraw=true;
   buttons();
 };
 dial.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();
   const sign=['ArrowLeft','ArrowDown'].includes(e.key)?-1:1;
   dial.value=String(Math.max(0,Math.min(1000,+dial.value+sign*(e.shiftKey?100:10))));
   dial.oninput();
 };
 play.onclick=()=>{
   opening=false;playing=!playing;if(playing&&age>=1)age=0;
   last=0;redraw=true;buttons();
 };


 // Hit-test real projected sites, leaving open water between branches
 // available to start a sideways swipe. Hold Shift to orbit from anywhere.
 function pick(x,y){
  if(!scene)return null;
  const X=x*scene.W/w,Y=y*scene.H/h,margin=12*scene.W/w;
  for(let i=scene.list.length-1;i>=0;i--){
    const a=scene.list[i];
    if(a.opacity<.32||Math.hypot(X-a.x,Y-a.y)>1.5*a.radius+margin)continue;
    const u=a.rotation,c=a.center,b=a.stream,k=a.spacing;
    for(let j=0;j<a.count*4;j+=4){
     const q=b[j]*k,r=b[j+1]*k,z=b[j+2]*k;
     const s=scene.focal/(a.depth-u[2]*q-u[5]*r-u[8]*z);
     const dx=scene.W*.5+s*(c[0]+u[0]*q+u[3]*r+u[6]*z)-X;
     const dy=scene.H*.5-s*(c[1]+u[1]*q+u[4]*r+u[7]*z)-Y;
     if(dx*dx+dy*dy<margin*margin)return a;
    }
  }
  return null;
 }
 function rotate(dx,dy,pivot){
   const before=world.camera();
   cam.yaw-=dx;cam.tilt+=dy;
   if(pivot){
    const after=world.camera();
    for(let j=0;j<3;j++)for(let i=0;i<3;i++)cam.at[j]+=(before[i][j]-after[i][j])*pivot[i];
   }
   dirty=true;
 }
 function zoom(by){cam.zoom=clamp(cam.zoom*by,.75,2.55);dirty=true}
 function reset(){
  cam.at=[0,0,0];cam.yaw=cam.tilt=cam.clock=velocity=wheel=0;cam.zoom=1;dirty=true;
 }
 function hintOff(){get('travelHint').hidden=true}
 function span(){
  const [a,b]=pointers.values();return Math.max(2,Math.hypot(a.x-b.x,a.y-b.y));
 }
 field.oncontextmenu=e=>e.preventDefault();
 field.onpointerdown=e=>{
   if(section.hidden||pointers.size>=2)return;
   const x=e.clientX,y=e.clientY;
   field.setPointerCapture(e.pointerId);field.focus({preventScroll:true});
   velocity=wheel=0;hintOff();pointers.set(e.pointerId,{x,y,t:e.timeStamp});
   if(pointers.size===2){gesture={mode:'pinch',span:span()};return}
   const hit=pick(x,y);
   gesture={mode:e.altKey||e.button===1?'pan':e.shiftKey||e.button===2||hit?'orbit':'pan',
     pivot:hit?[hit.center[0],hit.center[1],hit.center[2]+1.56]:null};
   field.dataset.mode=gesture.mode;
 };
 field.onpointermove=e=>{
  const old=pointers.get(e.pointerId);
  if(!old||!gesture)return;
  const dx=e.clientX-old.x,dy=e.clientY-old.y,dt=clamp(e.timeStamp-old.t,8,90);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,t:e.timeStamp});
  if(pointers.size===2){
   const d=span();zoom(d/gesture.span);gesture.span=d;
  }else if(gesture.mode==='pan'){
   const dist=-dx/(Math.min(w,h)*cam.zoom);
   world.pan(dist);velocity=.62*velocity+.38*clamp(1000*dist/dt,-4,4);
   if(Math.abs(dy)>Math.abs(dx)*1.25)rotate(0,dy*.004);
  }else if(gesture.mode==='orbit'){
   const sensitivity=3.15/Math.min(w,h);
   rotate(dx*sensitivity,dy*sensitivity,gesture.pivot);
  }
  dirty=true;
 };
 function end(e){
  const p=pointers.get(e.pointerId);if(!p)return;
  pointers.delete(e.pointerId);
  if(quiet.matches||e.timeStamp-p.t>85||e.type!=='pointerup')velocity=0;
  gesture=pointers.size?{mode:'hold'}:null;
  if(!pointers.size)field.dataset.mode='';
 }
 field.onpointerup=field.onpointercancel=field.onlostpointercapture=end;
 field.ondblclick=reset;
 field.addEventListener('wheel',e=>{
   if(section.hidden)return;
   e.preventDefault();hintOff();
   const unit=e.deltaMode===1?16:e.deltaMode===2?h:1;
   const n=clamp((Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*unit,-600,600);
   if(e.ctrlKey||e.metaKey)zoom(Math.exp(-n*.008));
   else{
    const distance=n/Math.min(w,h)/cam.zoom;
    if(quiet.matches)world.pan(distance);else wheel+=distance;
    dirty=true;
   }
 },{passive:false});
 field.onkeydown=e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  const sign=['ArrowLeft','ArrowUp'].includes(e.key)?-1:1;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   if(e.shiftKey)rotate(.14*sign,0);else world.pan(sign*.105/cam.zoom);
  }else if(e.key==='ArrowUp'||e.key==='ArrowDown')rotate(0,sign*.12);
  else if(e.key==='+'||e.key==='=')zoom(1.16);
  else if(e.key==='-')zoom(1/1.16);
  else if(e.key==='Home'||e.key.toLowerCase()==='r')reset();
  else if(e.key===' ')play.onclick();
  else return;
  e.preventDefault();dirty=true;hintOff();
 };
 return {show,frame,resize,arrive(id,settled){cam.came[id]=settled||quiet.matches?-9:cam.clock;dirty=true}};
}

function launch(records,store,first){
const $=id=>document.getElementById(id);

const canvas=$('ice'),ctx=canvas.getContext('2d'),renderer=iceRenderer();
const lens=crystalLens(canvas,ctx);
let fractal=true,manualExtent=0,lensActive=false;
const CLOSE=10;                                   // pixels across one cell before frost is drawn between them
function deepable(){
 return fractal&&page==='explore'&&!live&&$('material').value==='ice'&&$('slice').value==='all'&&!+$('gap').value&&!activeCut();
}
const cellSize=()=>projection(canvas.clientWidth,canvas.clientHeight,1,1).scale;
const detailed=()=>deepable()&&cellSize()>=CLOSE;
const camera={spin:-.15,tilt:.48,zoom:1,x:0,y:0};
const fmt=n=>n.toLocaleString('en-GB'),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const binary=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function decode(s){
 const bytes=binary(s),n=bytes.length/8,out=new Int16Array(n*4);
 if(!Number.isInteger(n))throw Error('Invalid recording');
 for(let j=0;j<n;j++)for(let k=0;k<4;k++)out[4*j+k]=bytes[2*k*n+j]|(bytes[(2*k+1)*n+j]<<8);
 return out;
}
const presets=[],arrived=[];
let onArrival=()=>{};
function ingest(g,list){
 list.forEach((r,k)=>{
  const id=idOf(g,k);if(presets[id])return;
  presets[id]=decode(r.log);if(r.samples)records[id].samples=r.samples;
  arrived.push(id);onArrival(id);
 });
}
ingest(6,first);
const need=i=>presets[i]?Promise.resolve():store(groupOf(i)).then(list=>ingest(groupOf(i),list));
// Run now if those crystals are here, otherwise as soon as they are.
function when(ids,fn){
 if(ids.every(i=>presets[i])){fn();return}
 notify('Loading that crystal…');
 Promise.all(ids.map(need)).then(()=>{$('toast').hidden=true;fn()},()=>notify('That crystal couldn’t load. Check your connection and try again.'));
}
// The order of the atlas: the four largest crystals first.
const ORDER=[24,25,26,27,...Array.from({length:24},(_,i)=>(i+13)%24)];
const place=i=>ORDER.indexOf(i)+1;
const slug=i=>records[i].name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
let index=24,config,log,available=0,tick=0,playing=false,live=false,end='',worker=null,pending=false,
 page='',count=0,dirty=true,selected=-1,manual=false,focus=null,timing=0,
 elapsed=0,frames=0,fps=0,started=performance.now(),last=0,credit=0,stamp=0,tid,dragging=false;
const isPrism=c=>c.model==='prism';
let snapshots=[],drawnSample;
const prismSettings=[
 ['initialRho','Starting vapour',.01,.4,.001],['rho','Exterior · first',.01,.4,.001],
 ['switchAt','Change after step',0,4000,1],['rhoEnd','Exterior · second',.01,.4,.001],
 ['faceZ','Axial threshold',.5,12,.001],['faceXY','Planar threshold',.5,4,.001],
 ['corner','Mixed threshold',.5,4,.001],['retain','Mobile fraction',0,.95,.001],
 ['melt','Return fraction',0,.1,.0001],['R','Hexagon radius',16,80,1],
 ['H','Layers each side',5,12,1],['limit','Step limit',1,4000,1]];
const fieldInput=(key,p)=>p?'prism_'+key:key;
function drawBudget(){
 const s=snapshots.findLast(x=>x.time<=tick);
 if(!s||s===drawnSample)return;
 drawnSample=s;
 $('stamp').textContent='Step '+fmt(s.time)+' · Exterior '+s.outside.toFixed(3);
 const el=$('vapourMap'),w=el.width=2*config.R+1,h=el.height=2*config.H+1;
 const g=el.getContext('2d'),f=g.createImageData(w,h),src=binary(s.field);
 for(let i=0;i<src.length;i++){
   const x=src[i]/254;
   const colour=src[i]===255?[255,255,255]:[9+51*x,25+202*x,58+176*x];
   f.data.set([...colour,255],4*i);
 }
 g.putImageData(f,0,0);
 $('balance').innerHTML=[['Vapour',s.gas.toFixed(2)],['Surface',s.layer.toFixed(2)],['Attached',s.solid.toFixed(2)],['Net inflow',s.external.toFixed(2)]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('');
 $('residual').textContent='Mass balance error '+s.error.toExponential(2);
}
$('budgetCsv').onclick=()=>{
 const keys=['time','outside','initial','gas','layer','solid','external','error'];
 const rows=snapshots.filter(s=>s.time<=tick).map(s=>keys.map(k=>s[k]).join(','));
 download(new Blob([[keys.join(','),...rows].join('\n')+'\n'],{type:'text/csv'}),'budget.csv');
};
$('changeModel').onclick=()=>choose(isPrism(config)?13:18,'laboratory');
const modelName=c=>isPrism(c)?'Prism 01':c.H===2&&!c.variation?'Slab 01':'Slab 02';
const baseSettings=[
 ['beta','Initial vapour',.25,.76,.001],['feed','Surface supply',0,.0025,.000001],
 ['basal','Vertical capture',0,.05,.0001],['flux','Vertical diffusion',0,.004,.00001],
 ['drift','Initial gradient',-.2,.2,.001],['R','Domain radius',48,248,1]
];
const shapeSettings=[['H','Layers each side',2,8,1],['variation','Threshold variation',0,.08,.001],['seed','Variation seed',1,9999,1]];
const settings=[...baseSettings,...shapeSettings];
function shapeHint(){
 const strength=+$('variation').value;
 $('modelInfo').textContent=(2*Number($('H').value)+1)+' layers · '+(strength?'up to ±'+(100*strength).toFixed(1)+'%':'uniform thresholds');
 $('shuffleSeed').disabled=!strength;
}
for(const group of [settings,prismSettings])for(const [key,label,min,max,step] of group){
 const p=group===prismSettings,id=fieldInput(key,p);
 const el=document.createElement('div');
 el.innerHTML='<div class="row"><label for="'+id+'">'+label+'</label><input type="number" id="'+id+'"></div><input type="range" aria-label="'+label+'" id="'+id+'Range">';
 $(p?'prismSettings':shapeSettings.some(s=>s[0]===id)?'texture':'settings').append(el);
 const number=$(id),range=$(id+'Range');
 for(const input of [number,range]){
  Object.assign(input,{min,max,step});
  input.oninput=()=>{if(input.value!==''&&input.validity.valid)(input===range?number:range).value=input.value;shapeHint()};
 }
}
function fill(c){
 const p=isPrism(c);
 for(const [key] of p?prismSettings:settings){
  const id=fieldInput(key,p);
  $(id).value=$(id+'Range').value=c[key]??(key==='seed'?1:0);
 }
 if(!p)shapeHint();
}
function read(){
 const c={...config},p=isPrism(c);
 for(const [id] of p?prismSettings:settings){
   const input=$(fieldInput(id,p));
   input.required=true;
   if(!input.reportValidity())return;
   c[id]=input.valueAsNumber;
 }
 return c;
}
function notify(s){
 clearTimeout(tid);$('toast').textContent=s;$('toast').hidden=false;
 tid=setTimeout(()=>$('toast').hidden=true,4200);
}
function closeWorker(){if(worker)worker.terminate();worker=null;pending=false}
function engine(){
 let model,offset=4;
 onmessage=({data})=>{
   const samples=[];
   if(data.config){
    model=data.config.model==='prism'?prism(data.config):crystal(data.config);
    offset=model.advance(0).births.length;
    if(model.sample)samples.push(model.sample());
   }
   const start=performance.now(),state=model.advance(data.steps),delta=new Int16Array(state.births.slice(offset));
   offset=state.births.length;
   if(model.sample&&(state.stop||state.time%30===0))samples.push(model.sample());
   postMessage({samples,delta,time:state.time,stop:state.stop,ms:performance.now()-start},[delta.buffer]);
 };
}
function growthWorker(){
 const url=URL.createObjectURL(new Blob([crystal.toString(),'\n',prism.toString(),'\n(',engine.toString(),')()'],{type:'text/javascript'}));
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
// Run a short independent replay in a new worker. The current run is untouched.
$('testRun').onclick=()=>{
 const b=$('testRun'),result=$('testResult');
 if(b.disabled)return;
 b.disabled=true;
 result.textContent='Checking 60 steps in a separate worker…';
 let probe,timeout;
 function finish(message){
  clearTimeout(timeout);probe?.terminate();result.textContent=message;b.disabled=false;
 }
 try{
  const i=isPrism(config)?21:modelName(config)==='Slab 02'?13:6;
  if(!presets[i]){need(i).then(()=>{b.disabled=false;b.click()},()=>finish('The reference crystal couldn’t load.'));return}
  const expected=presets[i],ref=records[i];
  let at=isPrism(ref.config)?76:4,ms=0;
  probe=growthWorker();
  probe.onerror=()=>finish('Unable to start the test worker. Recorded playback remains available.');
  probe.onmessage=({data})=>{
   const {time,delta,samples}=data;
   ms+=data.ms;
   for(const n of delta)if(n!==expected[at++])return finish('Freeze history differs at step '+time+'.');
   if(at<expected.length&&expected[at+3]<=time)return finish('Incomplete freeze history at step '+time+'.');
   if(isPrism(ref.config)){
    const s=samples.at(-1);
    if(!s||s.field!==ref.samples[time/30].field||Math.abs(s.error)>1e-8)return finish('Vapour check failed at step '+time+'.');
   }
   if(time===30)probe.postMessage({steps:30});
   else if(time===60)finish(ref.name+' passed · '+fmt(at/4)+' frozen sites at step 60 · '+Math.round(ms)+' ms of solver time.');
   else finish('Unexpected solver step.');
  };
  timeout=setTimeout(()=>finish('The test timed out. Try again with playback paused.'),30000);
  probe.postMessage({config:ref.config,steps:30});
 }catch{finish('Test worker unavailable. Recorded playback remains available.')}
};
function issue(steps){
 if(!worker||pending||end||!steps)return;
 if(isPrism(config))steps=Math.min(steps,30-available%30);
 else if(config.R>168)steps=Math.min(steps,6);
 pending=true;
 worker.postMessage({config:available===0?config:null,steps});
}
function resetView(){
 $('gap').value='0';
 Object.assign(camera,{spin:-.15,tilt:.48,zoom:1,x:0,y:0});
 manual=false;manualExtent=0;focus=null;dirty=true;
 $('hint').hidden=false;
}
function layerOptions(){
 const h=config.H;
 $('slice').innerHTML='<option value="all">All layers</option>';
 for(let z=h;z>=-h;z--){
   const o=document.createElement('option');o.value=String(z);o.textContent=z===0?'Seed layer':'Layer '+(z>0?'+':'')+z;
   $('slice').append(o);
 }
 $('layers').innerHTML='';
 $('profile').height=(2*h+1)*28+8;
 $('slabName').textContent=modelName(config);
}
function load(i,custom=null){
 lens.reset();lensActive=false;dragging=false;clearTimeout(finalDraw);
 closeWorker();index=(i+records.length)%records.length;
 const a=records[index];config=custom||a.config;live=!!custom;
 available=live?0:a.time;end=live?'':a.stop;
 const p=isPrism(config);
 log=live?(p?Array.from(presets[18].slice(0,76)):[0,0,0,0]):presets[index];
 snapshots=live?[]:a.samples||[];drawnSample=null;
 $('nature').hidden=$('settings').hidden=p;
 $('prismSettings').hidden=$('budget').hidden=$('supply').hidden=!p;
 $('changeModel').textContent=p?'Switch to Slab 02':'Try Prism 01 · vapour & ice';
 $('stamp').textContent='Waiting for first sample';
 $('vapourMap').width=1;$('balance').innerHTML='';$('residual').textContent='';$('budgetCsv').disabled=live;
 tick=live?0:Math.floor(a.time*.78);
 elapsed=0;selected=-1;credit=0;fill(config);resetView();layerOptions();
 resetSection();$('slice').value='all';$('material').value='ice';
 $('name').textContent=live?nameOf(config):a.name;
 $('number').textContent=live?'Your crystal   /   '+modelName(config):'Specimen  '+String(place(index)).padStart(2,'0')+'   /   '+records.length;
 labelGrow();
 $('site').textContent='Select a crystal cell to inspect it.';
 document.body.classList.toggle('live',live);
 if(live){
   try{
     worker=growthWorker();
     worker.onmessage=({data})=>{
       if(data.samples.length){snapshots.push(...data.samples);$('budgetCsv').disabled=false}
       pending=false;for(const v of data.delta)log.push(v);
       elapsed+=data.ms;available=data.time;end=data.stop;
       if(end)closeWorker();
       if(restoreStep!==null){
         tick=Math.min(available,restoreStep);
         if(end||tick===restoreStep){restoreStep=null;play(false)}
       }else if(single){tick=available;single=false}
       dirty=true;
     };
     worker.onerror=()=>{closeWorker();play(false);notify('Worker unavailable. Returning to the recorded crystal.');load(index)};
   }catch{notify('Worker unavailable. Using the saved recording.');load(index);return}
 }
 restoreStep=null;single=false;play(live||!matchMedia('(prefers-reduced-motion: reduce)').matches);
 dirty=true;
}
function play(on){
 if(!on)restoreStep=null;
 if(on&&end&&tick===available)tick=0;
 playing=on;last=performance.now();credit=0;dirty=true;
 $('play').innerHTML='<svg viewBox="0 0 24 24" style="fill:currentColor">'+(on?'<path d="M6 5H9V19H6ZM15 5H18V19H15Z"/>':'<path d="M6 4L19 12L6 20Z"/>')+'</svg>';
 $('play').title=on?'Pause':'Play';$('step').disabled=on;
}
function pauseAt(t){restoreStep=null;play(false);single=false;tick=clamp(t,0,available);dirty=true}
let single=false,restoreStep=null;
$('play').onclick=()=>{restoreStep=null;play(!playing)};
$('scrub').oninput=e=>pauseAt(+e.target.value);
$('step').onclick=()=>{if(tick<available)pauseAt(tick+1);else if(worker&&!pending){single=true;issue(1)}};
$('restart').onclick=()=>{restoreStep=null;tick=0;play(true)};
$('grow').onclick=()=>{if(page==='laboratory')grow({...config});else openMaker($('maker').hidden)};
$('run').onclick=()=>{const c=read();if(c)grow(c)};
$('applyShape').onclick=$('run').onclick;
$('shuffleSeed').onclick=()=>{
 const c=read();if(!c||!c.variation)return;
 c.seed=1+((c.seed+Math.floor(Math.random()*9998))%9999);
 grow(c);
};
$('defaults').onclick=()=>{fill(records[index].config);notify('Preset settings restored. Run from seed to apply.')};
// The address always says which crystal is on show, so Back works and a link is enough to share one.
let shown='';
const keyOf=()=>live?(isPrism(config)?'p=':'c=')+(isPrism(config)?prismSettings:settings).map(([id])=>config[id]??(id==='seed'?1:0)).join('_'):'s='+slug(index);
function choose(i,dest){
 when([i],()=>{load(i);shown=keyOf();location.hash=dest+'?'+shown});
}
function grow(c,dest=page==='laboratory'?'laboratory':'explore'){
 const p=isPrism(c),base=isPrism(records[index].config)===p?index:p?18:13;
 when(p?[18]:[],()=>{load(base,c);shown=keyOf();location.hash=dest+'?'+shown});
}
// Read a shared recipe with the same limits as the sliders. Anything else is refused.
function recipe(text,p){
 const list=p?prismSettings:settings,values=text.split('_').map(Number);
 if(values.length!==list.length)return null;
 const c=p?{model:'prism'}:{limit:3400};
 for(let k=0;k<list.length;k++){
  const [id,,min,max,step]=list[k],v=values[k];
  if(!Number.isFinite(v)||v<min||v>max||Math.abs(Math.round(v/step)-v/step)>1e-6)return null;
  c[id]=v;
 }
 return c;
}
function open(query){
 const q=new URLSearchParams(query),t=Number(q.get('t')),step=q.has('t')&&Number.isInteger(t)&&t>=0?t:null;
 const custom=q.has('c')?recipe(q.get('c'),false):q.has('p')?recipe(q.get('p'),true):null;
 const key=custom?(isPrism(custom)?'p=':'c=')+q.get(isPrism(custom)?'p':'c'):q.has('s')?'s='+q.get('s'):'';
 const lost=()=>{notify('That link doesn’t match a crystal.');history.replaceState(null,'','#'+page+'?'+shown)};
 if(!key){if(['s','c','p'].some(k=>q.has(k)))lost();return}
 if(key===shown&&step===null)return;
 if(custom){
  const p=isPrism(custom),base=isPrism(records[index].config)===p?index:p?18:13;
  when(p?[18]:[],()=>{load(base,custom);shown=key;if(worker&&step!==null){if(step)restoreStep=Math.min(step,custom.limit);else play(false)}});
  return;
 }
 const i=records.findIndex((_,k)=>'s='+slug(k)===key);
 if(i<0){lost();return}
 when([i],()=>{load(i);shown=key;if(step!==null)pauseAt(step)});
}
$('share').onclick=async()=>{
 const whole=tick>=available&&(end||playing),url=location.origin+location.pathname+'#explore?'+keyOf()+(whole||live&&playing?'':'&t='+tick);
 const title=(live?nameOf(config):records[index].name)+' · Snowflake';
 if(navigator.share&&matchMedia('(hover:none)').matches){try{await navigator.share({title,url});return}catch(e){if(e?.name==='AbortError')return}}
 try{await navigator.clipboard.writeText(url);notify(live?'Link copied. Whoever opens it will watch this exact crystal grow.':'Link copied.')}
 catch{prompt('Copy this link',url)}
};

// Grow your own. Three dials over the project's own slab recipes. The solver and its rules are untouched.
const CURATED=[[.36,.000012,.006,.00001],[.395,.00002,.006,.000012],[.435,.000075,.008,.000065],[.49,.00016,.012,.00013],[.615,.0004,.018,.0008],[.7,.0004,.036,.002]];
const snap=(v,step)=>+(Math.round(v/step)*step).toFixed(6);
function mix(vapour,irregular,lopsided,seed){
 const b=.36+.34*vapour;let i=0;while(i<CURATED.length-2&&b>CURATED[i+1][0])i++;
 const [lo,hi]=[CURATED[i],CURATED[i+1]],k=(b-lo[0])/(hi[0]-lo[0]),between=j=>lo[j]+(hi[j]-lo[j])*k,variation=snap(.05*irregular,.001);
 return {beta:snap(b,.001),feed:snap(between(1),.000001),basal:snap(between(2),.0001),flux:snap(between(3),.00001),drift:snap(.14*lopsided,.001),R:132,H:variation?3:2,variation,seed,limit:3400};
}
let seedling=1+Math.floor(Math.random()*9998);
const dials=['vapour','irregular','lopsided'];
function openMaker(on){
 $('maker').hidden=!on;$('grow').setAttribute('aria-expanded',String(on));
 if(on){if(matchMedia('(hover:hover)').matches)$('vapour').focus({preventScroll:true});else $('grow').blur()}
}
$('maker').onsubmit=e=>{
 e.preventDefault();
 grow(mix(...dials.map(id=>$(id).value/100),seedling),'explore');
 if(matchMedia('(max-width:780px),(max-height:600px)').matches)openMaker(false);
};
$('surprise').onclick=()=>{
 seedling=1+Math.floor(Math.random()*9998);
 $('vapour').value=Math.round(Math.random()*100);
 $('irregular').value=Math.random()<.45?0:Math.round(15+Math.random()*85);
 $('lopsided').value=Math.random()<.6?0:Math.round(20+Math.random()*80);
 $('maker').requestSubmit();
};
$('closeMaker').onclick=()=>{openMaker(false);$('grow').focus()};
function labelGrow(){$('grow').textContent=page==='laboratory'?(live?'New run':'Grow live'):'Grow your own'}
// The same settings always give the same crystal, so they always give it the same name.
function nameOf(c){
 const A=['Quiet','Silver','Northern','Paper','Hollow','Winter','Midnight','Slow','Bright','Little','Distant','Velvet','First','Pale','Drifting','Lantern'];
 const B=['Compass','Harbour','Comet','Anchor','Thistle','Wheel','Orchard','Arrow','Sparrow','Cathedral','Feather','Meadow','Signal','Window','Lighthouse','Almanac'];
 let h=2166136261;for(const ch of JSON.stringify([c.beta,c.feed,c.basal,c.flux,c.drift,c.R,c.H,c.variation,c.seed,c.initialRho,c.rho,c.rhoEnd,c.faceZ,c.faceXY,c.corner,c.melt,c.retain,c.switchAt]))h=Math.imul(h^ch.charCodeAt(0),16777619);
 h=(h^(h>>>15))>>>0;return A[h&15]+' '+B[(h>>>7)&15];
}
$('prev').onclick=()=>choose(ORDER[(place(index)+26)%28],page);
$('next').onclick=()=>choose(ORDER[place(index)%28],page);
$('inspect').onclick=()=>location.hash=page==='laboratory'?'explore':'laboratory';
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notify('Fullscreen unavailable. Press C for cinema view.')}};
$('gap').onchange=()=>{if(+$('gap').value){manual=false;camera.zoom=1;camera.x=camera.y=0;focus=null}if(+$('gap').value&&Math.abs(camera.tilt)<.75)camera.tilt=1.15;dirty=true};
$('material').onchange=()=>{
 if(['age','depth'].includes($('material').value)){
  $('cut').value='off';$('slicer').hidden=true;
  if($('material').value==='depth')$('slice').value='all';
 }
 dirty=true;
};
$('slice').onchange=()=>{
 $('cut').value='off';$('slicer').hidden=true;selected=-1;focus=null;dirty=true;
};
$('fit').onclick=resetView;
$('top').onclick=()=>{resetView();camera.spin=0;camera.tilt=0};
$('side').onclick=()=>{resetView();camera.spin=.22;camera.tilt=Math.PI/2};
function cinema(on){document.body.classList.toggle('cinema',on);dirty=true}
$('cinema').onclick=()=>cinema(true);
$('detail').onclick=()=>{
 fractal=!fractal;
 if(!fractal&&camera.zoom>1)zoom(1);
 notify(fractal?'Fractal adds procedural branches. Inspect shows simulated cells.':'Original shows only simulated cells.');
 dirty=true;
};
const showcase=createShowcase(records,presets);
for(const id of arrived)showcase.arrive(id,true);
onArrival=id=>showcase.arrive(id);
let firstExplore=true;
function route(){
 const [name,query='']=location.hash.slice(1).split('?'),making=name==='grow',hash=making?'explore':name;
 const landing=hash===''||hash==='showcase';
 page=landing?'showcase':['explore','laboratory','gallery'].includes(hash)?hash:'explore';
 if(landing)cinema(false);
 if(page!=='explore'){
   lens.reset();lensActive=false;
   if(camera.zoom>24)resetView();
 }
 document.querySelector('header').hidden=landing;
 showcase.show(landing);
 document.body.classList.toggle('lab',page==='laboratory');
 $('panel').hidden=page!=='laboratory';$('gallery').hidden=page!=='gallery';$('space').hidden=landing||page==='gallery';
 $('inspect').textContent=page==='laboratory'?'Explore':'Inspect';
 for(const a of document.querySelectorAll('nav a')){
   if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
 }
 if($('space').hidden)play(false);
 else if(firstExplore){
   firstExplore=false;
   if(!live&&tick<available)play(!matchMedia('(prefers-reduced-motion: reduce)').matches);
 }
 $('shortcut').hidden=page==='gallery';
 labelGrow();
 if(making)openMaker(true);else if(page!=='explore')openMaker(false);
 if(!landing&&page!=='gallery'){
   if(query)open(query);
   // Every step in the browser's history names its crystal, so Back always restores it.
   if(!query||making)history.replaceState(null,'','#'+page+'?'+shown);
 }
 if(page==='gallery')switchGallery(comparing);
 dirty=true;
}
// Each comparison changes one setting. Variation uses a fixed seed.
// Tables carry the final occupancy for a complete integer step, including ties.
function timeline(i){
 const log=presets[i],s=records[i],radius=new Float64Array(s.time+1),counts=new Uint32Array(s.time+1);
 let j=0,r2=0;
 for(let t=0;t<=s.time;t++){
  while(j<log.length&&log[j+3]<=t){
   const q=log[j],r=log[j+1];r2=Math.max(r2,q*q+q*r+r*r);j+=4;
  }
  radius[t]=Math.sqrt(r2);counts[t]=j/4;
 }
 return {counts,radius};
}
const histories={},history28=i=>histories[i]??=timeline(i);
const pairView={spin:-.125,tilt:.28,zoom:1},pairRaster=iceRenderer();
let pairQueued=false,comparing=true,branching=true,supply=false;
const previousPick={A:'12',B:'13'};
const pairIndices=()=>[+$('pickA').value,+$('pickB').value];
function pairStep(i){
 const k=+$('at').value;
 if($('match').value==='time')return k;
 return history28(i).radius.findIndex(r=>r>=k);
}
function pairRange(){
 const byStep=$('match').value==='time',ids=pairIndices();
 const max=byStep?Math.min(...ids.map(i=>records[i].time)):supply?Math.floor(Math.min(...ids.map(i=>records[i].radius))):(branching?98:100);
 $('at').max=max;$('at').value=max;
 $('why').textContent=byStep?'Both crystals are at the same simulation step. The slider ends when the first run stops.':'Each crystal is shown at the first complete step that reaches the chosen radius in lattice spacings. Step counts can differ.';
 paintPair();
}
function paintPair(){
 pairQueued=false;
 if(page!=='gallery'||!comparing)return;
 const missing=pairIndices().filter(i=>!presets[i]);
 if(missing.length){Promise.all(missing.map(need)).then(queuePair,()=>notify('Those crystals couldn’t load. Check your connection and try again.'));return}
 const stepMode=$('match').value==='time';
 $('position').textContent=(stepMode?'Step ':'Radius ')+fmt(+$('at').value);
 for(const side of ['A','B']){
  const i=+$('pick'+side).value,t=pairStep(i);
  const {radius,counts}=history28(i),canvas=$('canvas'+side);
  const base=stepMode?(supply?50:branching?98:100):Math.max(12,+$('at').value);
  const cam={...pairView,H:records[i].config.H,scale:canvas.height*.454*pairView.zoom/base,dx:0,dy:0};
  pairRaster.paint(canvas.getContext('2d'),presets[i],counts[t],cam);
  $('facts'+side).textContent='Step '+fmt(t)+' · '+fmt(counts[t])+' sites · Radius '+radius[t].toFixed(1);
 }
}
function queuePair(){
 if(pairQueued)return;
 pairQueued=true;requestAnimationFrame(paintPair);
}
function switchGallery(pair){
 comparing=pair;
 $('comparison').hidden=!pair;$('plates').hidden=pair;
 $('pairs').setAttribute('aria-pressed',String(pair&&!branching&&!supply));
 $('supplyPairs').setAttribute('aria-pressed',String(pair&&supply));
 $('branchPairs').setAttribute('aria-pressed',String(pair&&branching));
 $('showCases').setAttribute('aria-pressed',String(!pair));
 if(pair)paintPair();else gallery();
}
$('showCases').onclick=()=>switchGallery(false);
function setPairMode(vary,weather=false){
 supply=weather;
 if(supply)$('match').value='time';
 branching=vary;
 $('factor').textContent=supply?'All three runs start at 0.225. The exterior changes after step 390. Their average exterior values match over 780 steps, but net inflows differ. Moving the top and bottom boundaries can substantially change the result.':vary?'Only the spread of freezing thresholds changes.':'Only initial vapour β changes.';
 for(const side of ['A','B']){
   const select=$('pick'+side);select.innerHTML='';
   for(let i=supply?21:vary?12:6;i<(supply?24:vary?15:12);i++){
     const c=records[i].config,o=document.createElement('option');
     o.value=String(i);o.textContent=supply?c.rho.toFixed(3)+' → '+c.rhoEnd.toFixed(3):vary?(c.variation?'±'+(c.variation*100).toFixed(1)+'%':'Uniform'):'β = '+c.beta.toFixed(2);
     select.append(o);
   }
   select.value=previousPick[side]=supply?(side==='A'?'21':'23'):vary?(side==='A'?'12':'13'):(side==='A'?'6':'11');
 }
 pairRange();switchGallery(true);
}
$('supplyPairs').onclick=()=>setPairMode(false,true);
$('pairs').onclick=()=>setPairMode(false);
$('branchPairs').onclick=()=>setPairMode(true);
$('pairFit').onclick=()=>{Object.assign(pairView,{spin:-.125,tilt:.28,zoom:1});paintPair()};
$('match').value='radius';$('match').onchange=pairRange;
$('at').oninput=queuePair;
for(const side of ['A','B']){
 const select=$('pick'+side),canvas=$('canvas'+side);

 select.onchange=()=>{
   const other=$('pick'+(side==='A'?'B':'A'));
   if(select.value===other.value)other.value=previousPick[side];
   [previousPick.A,previousPick.B]=[$('pickA').value,$('pickB').value];pairRange();
 };
 $('open'+side).onclick=()=>{
   const i=+select.value;
   if(!presets[i])return;
   const t=pairStep(i);
   choose(i,'laboratory');pauseAt(t);
   camera.spin=pairView.spin;camera.tilt=pairView.tilt;
   camera.zoom=pairView.zoom;
 };
 let drag=null;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e};
 canvas.onpointermove=e=>{
   if(!drag||drag.pointerId!==e.pointerId)return;
   pairView.spin+=(e.clientX-drag.clientX)*.008;
   pairView.tilt=clamp(pairView.tilt+(e.clientY-drag.clientY)*.008,-Math.PI,Math.PI);
   drag=e;queuePair();
 };
 canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
 canvas.onkeydown=e=>{
   if(e.key==='ArrowLeft')pairView.spin-=.12;
   else if(e.key==='ArrowRight')pairView.spin+=.12;
   else if(e.key==='ArrowUp')pairView.tilt-=.12;
   else if(e.key==='ArrowDown')pairView.tilt+=.12;
   else if(e.key==='+'||e.key==='=')pairView.zoom=Math.min(6,pairView.zoom*1.25);
   else if(e.key==='-')pairView.zoom=Math.max(.5,pairView.zoom*.8);
   else return;
   e.preventDefault();queuePair();
 };
}
setPairMode(true);

function gallery(){
 if($('plates').children.length)return;
 const preview=iceRenderer();
 const paintTile=el=>{
   const i=Number(el.tile),a=records[i];
   if(!presets[i]){need(i).then(()=>paintTile(el),()=>{});return}
   const scale=isPrism(a.config)?215/Math.hypot(a.radius+1,a.config.H):250/a.config.R;
   preview.paint(el.getContext('2d'),presets[i],presets[i].length/4,{spin:-.15,tilt:.42,scale,dx:0,dy:0,H:a.config.H});
 };
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);paintTile(entry.target)}
 },{root:$('gallery'),rootMargin:'220px'});
 ORDER.forEach(i=>{
   const a=records[i];
   const el=document.createElement('article');
   el.innerHTML='<small>'+String(place(i)).padStart(2,'0')+' &nbsp; / &nbsp; '+fmt(a.time)+' steps</small><button class="plate" aria-label="Explore '+a.name+'"><canvas width="600" height="480"></canvas></button><h2>'+a.name+'</h2><p>'+a.description+'</p><button>Explore</button><button>Open in Laboratory</button>';
   $('plates').append(el);
   el.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>choose(i,j===2?'laboratory':'explore'));
   const tile=el.querySelector('canvas');tile.tile=i;
   if(observer)observer.observe(tile);else paintTile(tile);
 });
}
let cachedLog=null,cachedCount=-1,stats=null,profilePick=null;
function statsForStep(){
 if(cachedLog!==log||cachedCount!==count){
   cachedLog=log;cachedCount=count;stats=occupancy(log,count,config.R,config.H);
 }
 return stats;
}
function activeCut(){
 const mode=$('cut').value;
 if(mode==='off'||page!=='laboratory')return null;
 return {mode,axis:$('direction').value,row:Number($('plane').value)};
}
function setRow(row){
 $('plane').value=String(clamp(row,+$('plane').min,+$('plane').max));
 dirty=true;
}
function resetSection(){
 $('cut').value='off';$('direction').value='r';
 const span=Math.ceil(2*config.R/Math.sqrt(3));
 $('plane').min=-span;$('plane').max=span;setRow(0);
 $('slicer').hidden=true;
}
$('cut').onchange=()=>{
 if(activeCut()){
   $('slice').value='all';
   if($('material').value==='age'||$('material').value==='depth')$('material').value='ice';
   if($('slicer').hidden)setRow(0);
 }
 $('slicer').hidden=!activeCut();focus=null;dirty=true;
};
$('direction').onchange=()=>setRow(0);
$('plane').oninput=()=>{focus=null;dirty=true};
$('minusRow').onclick=()=>setRow(+$('plane').value-1);
$('plusRow').onclick=()=>setRow(+$('plane').value+1);
$('centreRow').onclick=()=>{setRow(0);resetView()};
$('cellRow').onclick=()=>{
 if(selected>=0&&selected<count*4)setRow(rowAt(log[selected],log[selected+1],$('direction').value));
};
$('profile').onclick=e=>{
 const cv=$('profile'),rect=cv.getBoundingClientRect();
 const i=profilePick?.((e.clientX-rect.left)*cv.width/rect.width,(e.clientY-rect.top)*cv.height/rect.height)??-1;
 if(i<0||i>=count*4)return;
 play(false);selected=focus=i;moveCamera();camera.zoom=Math.max(camera.zoom,3);camera.x=camera.y=0;
 notify('Cell ('+log.slice(i,i+3).join(', ')+') · Step '+log[i+3]);
};
function sectionPanel(){
 const byDepth=$('material').value==='depth',cut=activeCut();
 $('depthKey').hidden=!byDepth;$('slicer').hidden=!cut;
 if(byDepth){
   $('chips').innerHTML=depthRamp(config.H).slice(1).map((colour,i)=>'<span style="background:rgb('+colour.join(',')+')" title="'+fmt(stats.histogram[i+1])+' columns">'+(i+1)+'</span>').join('');
 }
 if(!cut){profilePick=null;return}
 $('offset').textContent=cut.axis+' '+cut.row;
 const p=sectionAt(log,count,cut.axis,cut.row,config.H);
 profilePick=paintSection($('profile').getContext('2d'),p,selected,config.R);
 $('cellRow').disabled=selected<0||selected>=count*4;
 $('rowCsv').disabled=!p.cells.length;
 $('profileReadout').textContent=(p.cells.length?fmt(p.cells.length)+' sites · first ice at step '+p.first:'No ice in this row')+
   '. Height enlarged. Tap a cell to focus.'+(cut.mode==='clip'?' Showing '+cut.axis+' ≤ '+cut.row+'.':'');
}
$('rowCsv').onclick=()=>{
 const cut=activeCut();if(!cut)return;
 const p=sectionAt(log,measure().count,cut.axis,cut.row,config.H);
 const rows=['step,axis,row,q,r,z,first_freeze_step',...p.cells.map(v=>[tick,cut.axis,cut.row,v.q,v.r,v.z,v.t].join(','))];
 download(new Blob([rows.join('\n')+'\n'],{type:'text/csv'}),'section.csv');
};
function exportSurface(){
 onmessage=e=>{
   const {cells,step,settings}=e.data;
   const mesh=crystalGLB(cells,step,settings);
   postMessage(mesh,[mesh]);
 };
}
$('glb').onclick=()=>{
 play(false);
 const n=measure().count,step=tick,settings={...config},cells=new Int16Array(log.slice(0,n*4));
 let task,url;
 const done=()=>{
   if(task)task.terminate();if(url)URL.revokeObjectURL(url);
   $('glb').disabled=false;$('glb').textContent='3D model · GLB';
 };
 const fail=()=>{done();notify('Model export failed. You can still save the cells as CSV.')};
 try{
   $('glb').disabled=true;$('glb').textContent='Building model…';
   url=URL.createObjectURL(new Blob([crystalGLB.toString(),'\n(',exportSurface.toString(),')()'],{type:'text/javascript'}));
   task=new Worker(url);task.onerror=fail;
   task.onmessage=({data})=>{
     done();
     download(new Blob([data],{type:'model/gltf-binary'}),'glb',step);
     notify('Full crystal at step '+fmt(step)+' · actual layer spacing');
   };
   task.postMessage({cells,step,settings},[cells.buffer]);
 }catch{fail()}
};

function measure(){
 let lo=0,hi=log.length/4;
 while(lo<hi){const j=(lo+hi)>>1;if(log[4*j+3]<=tick)lo=j+1;else hi=j}
 count=lo;
 let rr=0;const layers=Array(2*config.H+1).fill(0);
 for(let i=0;i<4*count;i+=4){
  const q=log[i],r=log[i+1];rr=Math.max(rr,q*q+q*r+r*r);layers[log[i+2]+config.H]++;
 }
 return {count,layers,radius:Math.sqrt(rr)};
}
function centerOffset(w,h){
 if(document.body.classList.contains('cinema'))return 0;
 if(h<600||(page==='laboratory'&&innerWidth<=780))return -2;
 return (57-(w<970?168:101))/2;
}
function projection(w,h,ratio,radius){
 const mobile=w<970,compact=h<600||(page==='laboratory'&&innerWidth<=780);
 const top=document.body.classList.contains('cinema')?0:compact?40:57;
 const bottom=document.body.classList.contains('cinema')?0:compact?44:mobile?168:101;
 const size=Math.min(w*.90,Math.max(20,h-top-bottom)*.95);
 const span=Math.hypot(radius+2,config.H*(1+ +$('gap').value));
 const extent=isPrism(config)?(live?Math.min(20,config.R):records[index].radius):config.R;
 const extentNow=manual&&manualExtent?manualExtent:Math.max(extent*.8+.2*(radius+2),span);
 const scale=ratio*.5*size*camera.zoom/extentNow;
 let dx=camera.x*ratio,dy=(camera.y+(top-bottom)/2)*ratio;
 const {spin,tilt}=camera;
 if(focus!==null&&focus<count*4){
   const a=log[focus]+log[focus+1]*.5,b=log[focus+1]*.8660254;
   dx-=scale*(a*Math.cos(spin)-b*Math.sin(spin));
   dy-=scale*((a*Math.sin(spin)+b*Math.cos(spin))*Math.cos(tilt)-log[focus+2]*(1+ +$('gap').value)*Math.sin(tilt));
 }
 return {spin,tilt,scale,dx,dy,extent:extentNow,offset:ratio*(top-bottom)/2,gap:+$('gap').value};
}
function axis(){
 const a=$('axis').getContext('2d'),{tilt,spin}=camera;
 a.clearRect(0,0,184,184);a.font='20px sans-serif';a.textAlign='center';
 [[Math.cos(spin),Math.sin(spin)*Math.cos(tilt),'x'],[-Math.sin(spin),Math.cos(spin)*Math.cos(tilt),'y'],[0,-Math.sin(tilt),'z']].forEach(([x,y,id],i)=>{
   a.strokeStyle=a.fillStyle=['#91aac1','#c1d9ee','#7dd2ff'][i];a.lineWidth=2;a.beginPath();a.moveTo(92,92);a.lineTo(92+62*x,92+62*y);a.stroke();
   a.fillText(id,92+79*x,98+79*y);
 });
}
function inspect({radius,layers}){
 if(isPrism(config))drawBudget();
 $('summary').textContent=(live?'Live solver · Float64':'Recorded · Float64')+' · '+(live?'Custom run':records[index].name);
 $('metrics').innerHTML=[['Frozen sites',fmt(count)],['Step',fmt(tick)],['Radius · spacings',radius.toFixed(2)],['Occupied layers',layers.filter(Boolean).length+' / '+layers.length],['Planar columns',fmt(stats.columns)],['Sites per column',(count/stats.columns).toFixed(2)]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('');
 sectionPanel();
 $('legend').hidden=$('material').value!=='age';
 $('legend').innerHTML='<span>Seed</span><span>Step '+tick+'</span>';
 if(!$('layers').children.length){
  for(let z=config.H;z>=-config.H;z--){
    const b=document.createElement('button');
    b.innerHTML='<span>'+z+'</span><i></i><span></span>';
    b.title='Isolate or restore layer '+z;
    b.onclick=()=>{$('slice').value=$('slice').value===String(z)?'all':String(z);$('slice').onchange()};
    $('layers').append(b);
  }
 }
 [...$('layers').children].forEach((b,i)=>{
  b.classList.toggle('chosen',String(config.H-i)===$('slice').value);
  b.children[1].style.width=100*layers[layers.length-1-i]/Math.max(...layers)+'%';
  b.lastChild.textContent=fmt(layers[layers.length-1-i]);
 });
 $('site').textContent=selected>=0&&selected<count*4?'Ice at ('+log.slice(selected,selected+3).join(', ')+') · Frozen at step '+log[selected+3]+' · '+stats.map[stats.address(log[selected],log[selected+1])]+' of '+layers.length+' layers here':'Select a crystal cell to inspect it.';
 $('bench').textContent=(live&&elapsed>0?Math.round(1000*available/elapsed)+' solver steps/s · ':'')+
  (fps?fps+' display fps · ':'')+(tick===available&&end?(end==='radial guard'?'Radius limit reached. Increase the domain for more space.':end==='height guard'?'Height limit reached. Increase the number of layers.':'Step limit reached.'):'Model time is dimensionless.');
}
let lastExtent=0,finalDraw=0;
// Explore uses the showcase's renderer for whole crystals. The software one still draws sections, layers,
// picking, exports and anything a browser without WebGL 2 needs.
const glass=document.createElement('canvas');
let optics,cells=null;
function stream(){
 if(!cells||cells.log!==log){
  if(cells)optics.drop(cells.data);
  cells={log,data:new Float32Array(live?4096:log.length),sent:0};
 }
 if(cells.sent<log.length){
  if(cells.data.length<log.length){            // a live run outgrew its buffer: start a larger one
   const bigger=new Float32Array(Math.max(log.length,cells.data.length*2));
   bigger.set(cells.data);optics.drop(cells.data);cells.data=bigger;cells.whole=true;
  }
  const from=cells.sent/4,d=cells.data;
  for(let j=cells.sent;j<log.length;j+=4){d[j]=log[j]+log[j+1]*.5;d[j+1]=log[j+1]*.8660254;d[j+2]=log[j+2];d[j+3]=log[j+3]}
  cells.sent=log.length;
  return from&&!cells.whole?[from,log.length/4]:(cells.whole=false,null);
 }
 return null;
}
function paintGlass(view,W,H){
 if(optics===undefined){
  try{optics=glacierGPU(glass)}catch(e){console.warn('Using software crystal rendering',e);optics=null}
  if(optics)glass.addEventListener('webglcontextlost',e=>{e.preventDefault();optics=null;cells=null;dirty=true});
 }
 if(!optics||view.scale*1.93+1>optics.widest)return false;
 if(glass.width!==W||glass.height!==H||!glass.ready){optics.resize(W,H);glass.ready=true}
 const gained=stream();
 // Far away and tiny, so the camera is as good as flat and matches the software view exactly.
 const D=3,k=.05/(config.R+2),focal=view.scale*D/k,c=Math.cos(view.spin),d=Math.sin(view.spin),u=Math.cos(view.tilt),v=Math.sin(view.tilt);
 optics.draw({W,H,focal,clock:view.spin*9+view.tilt*5,list:[{stream:cells.data,gained,count,opacity:1,phase:0,spacing:k,
  rotation:[c,-d*u,d*v,-d,-c*u,c*v,0,v,u],center:[view.dx*D/focal,-view.dy*D/focal,-D]}]});
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}else ctx.clearRect(0,0,W,H);
 ctx.drawImage(glass,0,0);
 return true;
}
// Steps a slab needs to reach R = 132, measured across the curated range.
function pace(){
 if(isPrism(config))return 185;
 const known=[[.36,2589],[.411,1744],[.462,1248],[.513,997],[.564,748],[.632,501],[.7,377]],b=clamp(config.beta,.36,.7);
 let i=0;while(i<known.length-2&&b>known[i+1][0])i++;
 const k=(b-known[i][0])/(known[i+1][0]-known[i][0]);
 return clamp((known[i][1]+(known[i+1][1]-known[i][1])*k)*config.R/132/12,30,230);
}
function draw(high=false){
 if($('space').hidden)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const m=measure();
 const analysis={stats:page==='laboratory'||$('material').value==='depth'?statsForStep():null,cut:activeCut(),selected};
 const fine=detailed();
 const whole=page==='explore'&&!high&&!fine&&$('material').value==='ice'&&$('slice').value==='all'&&!+$('gap').value&&!analysis.cut&&optics!==null;
 const pixels=whole?2600000:fine?(high?6500000:dragging?195000:playing?340000:2350000):(high?7800000:dragging?580000:playing?860000:3700000);
 // Bound the original hex-prism stamp size for the smallest specimens.
 const stampLimit=fine||whole?Infinity:320/projection(w,h,1,m.radius).scale;
 const ratio=Math.min(high?4:Math.max(2,devicePixelRatio),Math.sqrt(pixels/(w*h)),stampLimit);
 const W=Math.round(w*ratio),H=Math.round(h*ratio);
 const view=projection(w,h,ratio,m.radius);view.H=config.H;
 lastExtent=view.extent;
 if(fine){
   lens.paint({log,index,count,view,width:W,height:H,ratio,fast:!high&&(dragging||playing)},high);
 }else{
   if(lensActive)lens.reset();
   if(!whole||!paintGlass(view,W,H)){
   if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
   renderer.paint(ctx,log,count,view,$('material').value,$('slice').value==='all'?null:+$('slice').value,tick,analysis);
   }
 }
 lensActive=fine;
 const magnification=camera.zoom>=10?fmt(Math.round(camera.zoom)):String(+camera.zoom.toFixed(1));
 $('detail').hidden=page!=='explore'||live||(fractal&&!fine)||!!view.gap||$('material').value!=='ice'||$('slice').value!=='all'||!!analysis.cut;
 $('detail').setAttribute('aria-pressed',String(fine));
 $('detail').textContent=(fine?'Fractal':'Original')+'  ·  '+magnification+'×';
 $('note').textContent=fine?'Procedural detail':view.gap?'Separated layers':'Experimental 3D model';
 $('hint').textContent=deepable()?(matchMedia('(hover:none)').matches?'Drag to rotate · Pinch to zoom · Tap a branch to go closer':'Drag to rotate · Scroll to zoom · Click a branch to go closer'):'Drag to rotate · Scroll to zoom · Shift-drag to pan';
 $('time').textContent='Step '+fmt(tick)+' · '+fmt(count)+' sites'+(view.gap?' · Gap +'+view.gap:'');
 $('status').textContent=(restoreStep!==null?'Rebuilding':live?(tick<available?'Live history':'Live run'):'Recorded')+' · '+(playing?'Playing':tick===available&&end?'Complete':'Paused');
 $('scrub').max=available||1;$('scrub').value=tick;
 $('step').disabled=playing||!!(end&&tick===available)||pending&&tick===available;
 if(page==='laboratory')inspect(m);
 axis();dirty=false;
}
function frame(now){
 if(page==='showcase'){showcase.frame(now);requestAnimationFrame(frame);return}
 const dt=clamp(now-last,0,250);last=now;
 if(playing&&!document.hidden&&!$('space').hidden){
   const rate=+$('speed').value*(live?pace():Math.max(35,available/16));
   credit=Math.min(credit+rate*dt/1000,rate*.4);
   const move=Math.min(available-tick,Math.floor(credit));
   if(move){tick+=move;credit-=move;dirty=true}
   if(restoreStep!==null)issue(Math.min(36,restoreStep-available));else if(worker&&available-tick<rate*.28)issue(clamp(Math.ceil(rate*.10),2,36));
   if(end&&tick>=available)play(false);
 }
 if(dirty&&!$('space').hidden){
   if(now-stamp>800){started=now;frames=0}
   draw();frames++;stamp=now;
   if(now-started>=1000){fps=Math.round(1000*frames/(now-started));frames=0;started=now}
 }
 requestAnimationFrame(frame);
}
const fingers=new Map();
let origin,moved=false,pinch=0;
function moveCamera(){
 $('hint').hidden=true;
 if(!manual){manualExtent=lastExtent||config.R;manual=true}
 dirty=true;
}
// The ice nearest a point on screen, measured from the middle of the stage.
function nearestIce(x,y){
 const v=projection(canvas.clientWidth,canvas.clientHeight,1,1),s=v.scale,c=Math.cos(v.spin),d=Math.sin(v.spin),u=Math.cos(v.tilt),w=Math.sin(v.tilt)*(detailed()?.32:1);
 let best=Infinity,at=null;
 for(let i=0;i<4*count;i+=4){
  const a=log[i]+log[i+1]*.5,b=log[i+1]*.8660254;
  const X=v.dx+s*(a*c-b*d),Y=v.dy-v.offset+s*((a*d+b*c)*u-log[i+2]*w),far=(X-x)**2+(Y-y)**2;
  if(far<best){best=far;at=[X,Y,i]}
 }
 return at&&{x:at[0],y:at[1],site:at[2],distance:Math.sqrt(best)};
}
function zoom(factor,clientX,clientY,recenter=false){
 moveCamera();
 const w=canvas.clientWidth,h=canvas.clientHeight;
 let x=0,y=0;
 if(Number.isFinite(clientX)&&Number.isFinite(clientY)){
   // The canvas can be transformed during a worker render. Its parent isn't.
   const bounds=canvas.parentElement?.getBoundingClientRect()||canvas.getBoundingClientRect();
   x=clientX-bounds.left-w*.5;y=clientY-bounds.top-h*.5-centerOffset(w,h);
 }
 const limit=deepable()?65536:Math.min(24,Math.max(1,155*camera.zoom/projection(w,h,1,1).scale));
 let pullX=0,pullY=0;
 if(factor>1&&deepable()){
   const ice=nearestIce(x,y),cell=cellSize();
   // Close in on the nearest branch once the gap would otherwise fill the view.
   if(ice&&ice.distance>cell&&(recenter||ice.distance*factor>.16*Math.min(w,h))){
     if(!recenter){pullX=(x-ice.x)*.4;pullY=(y-ice.y)*.4}
     x=ice.x;y=ice.y;
   }
 }
 const next=clamp(camera.zoom*factor,.35,limit);
 const scale=next/camera.zoom;
 camera.x=(camera.x-x)*scale+(recenter?0:x);
 camera.y=(camera.y-y)*scale+(recenter?0:y);
 camera.x+=pullX;camera.y+=pullY;
 camera.zoom=next;
}
function rotate(dx,dy){
 moveCamera();
 const angle=dx*.008,tilt=clamp(camera.tilt+dy*.008,-Math.PI,Math.PI);
 if(deepable()&&camera.zoom>1.01&&focus===null){
   // Rotate about the part of the branch under the centre of the viewport.
   const u=Math.cos(camera.tilt),v=Math.sin(camera.tilt);
   const scale=projection(canvas.clientWidth,canvas.clientHeight,1,1).scale;
   const depth=(lens.depth()??0)*scale;
   const a=-camera.x,b=-camera.y*u+depth*v,z=camera.y*v+depth*u;
   camera.x=-a*Math.cos(angle)+b*Math.sin(angle);
   camera.y=-(a*Math.sin(angle)+b*Math.cos(angle))*Math.cos(tilt)+z*Math.sin(tilt);
 }
 camera.spin+=angle;camera.tilt=tilt;
}
function gap(){
 const [a,b]=fingers.values();
 return Math.hypot(a.x-b.x,a.y-b.y);
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
 if(document.body.classList.contains('cinema')){cinema(false);return}
 canvas.setPointerCapture(e.pointerId);
 origin={x:e.clientX,y:e.clientY};
 fingers.set(e.pointerId,origin);
 if(fingers.size===2)pinch=gap();
 moved=fingers.size>1;
};
canvas.onpointermove=e=>{
 const last=fingers.get(e.pointerId);if(!last)return;
 const dx=e.clientX-last.x,dy=e.clientY-last.y;
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(!moved&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)<3)return;
 dragging=moved=true;
 if(fingers.size===2){
   const d=gap(),[a,b]=fingers.values();
   if(pinch&&d){
     const x=(a.x+b.x-dx)*.5,y=(a.y+b.y-dy)*.5;
     zoom(d/pinch,x,y);camera.x+=dx*.5;camera.y+=dy*.5;
   }
   pinch=d;
 }
 else if(e.shiftKey||e.buttons===2||(deepable()&&camera.zoom>=2&&!e.altKey)){moveCamera();camera.x+=dx;camera.y+=dy}
 else rotate(dx,dy);
};
canvas.onpointercancel=canvas.onpointerup=e=>{
 if(!fingers.delete(e.pointerId))return;
 dragging=fingers.size>0;dirty=true;
 if(moved||e.type==='pointercancel')return;
 if(deepable()){
   play(false);zoom(2.4,e.clientX,e.clientY,true);return;
 }
 const rect=canvas.getBoundingClientRect();
 const close=page==='explore'?nearestIce(e.clientX-rect.left-rect.width*.5,e.clientY-rect.top-rect.height*.5-centerOffset(rect.width,rect.height)):null;
 const i=close?(close.distance<cellSize()*1.5+4?close.site:-1):renderer.pick((e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height);
 if(i<0){resetView();selected=-1;return}
 play(false);selected=focus=i;zoom(1.8);camera.x=camera.y=0;
 notify('Cell ('+log.slice(i,i+3).join(', ')+') · Step '+log[i+3]);
};
canvas.addEventListener('wheel',e=>{
 e.preventDefault();dragging=true;
 const unit=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
 zoom(Math.exp(clamp(-e.deltaY*unit*(e.ctrlKey ? .012 : .0028),-1.2,1.2)),e.clientX,e.clientY);
 clearTimeout(finalDraw);finalDraw=setTimeout(()=>{dragging=false;dirty=true},180);
},{passive:false});
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'){cinema(false);return}
 if($('space').hidden||/INPUT|SELECT|BUTTON|SUMMARY|A/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey)return;
 const keys={' ':()=>play(!playing),f:resetView,c:()=>cinema(!document.body.classList.contains('cinema')),
  ArrowLeft:()=>rotate(-12,0),ArrowRight:()=>rotate(12,0),ArrowUp:()=>rotate(0,-12),ArrowDown:()=>rotate(0,12),
  '+':()=>zoom(1.25),'=':()=>zoom(1.25),'-':()=>zoom(.8)};
 const fn=keys[e.key];if(typeof fn==='function'){e.preventDefault();fn()}
});
function download(blob,ext,atStep=tick){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download='Snowflake-'+modelName(config).replace(' ','')+'-'+atStep+'.'+ext;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('openConfig').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const f=$('file').files[0];if(!f)return;
 try{
  if(f.size>8192)throw Error();
  const d=JSON.parse(await f.text()),c={limit:3400,H:2};
  const legacy=d.model==='Slab 01',p=d.model==='Prism 01';
  if(p){
   if(d.config.model!=='prism'||!Number.isInteger(d.step)||d.step<0||d.step>d.config.limit)throw Error();
   c.model='prism';
  }else
  if(!(legacy||d.model==='Slab 02')||(legacy&&(d.config.H!==2||d.config.variation))||d.config.limit!==3400||
     !Number.isInteger(d.step)||d.step<0||d.step>3400)throw Error();
  for(const [id,,min,max,step] of p?prismSettings:settings){
   const v=legacy&&id==='variation'?0:legacy&&id==='seed'?1:d.config[id];
   if(!Number.isFinite(v)||v<min||v>max||Math.abs(Math.round(v/step)-v/step)>1e-6)throw Error();
   c[id]=v;
  }
  if(modelName(c)!==d.model)throw Error();
  load(isPrism(config)===p?index:p?18:13,c);
  if(worker){
   if(d.step===0)play(false);else restoreStep=d.step;
   notify('Replaying saved parameters to step '+d.step);
  }
 }catch{notify('Choose a valid Slab or Prism configuration exported from this viewer.')}
 finally{$('file').value=''}
};
function saveConfig(){
 download(new Blob([JSON.stringify({author:'Hugo LV',model:modelName(config),config,step:tick},null,2)],{type:'application/json'}),'json');
}
$('json').onclick=saveConfig;
$('csv').onclick=()=>{
 const rows=['q,r,z,first_freeze_step'];
 for(let i=0;i<log.length&&log[i+3]<=tick;i+=4)rows.push(log.slice(i,i+4).join(','));
 download(new Blob([rows.join('\n')+'\n'],{type:'text/csv'}),'csv');
};
$('png').onclick=()=>{
 play(false);draw(true);
 const out=document.createElement('canvas');out.width=canvas.width;out.height=canvas.height;
 const g=out.getContext('2d'),grad=g.createRadialGradient(out.width*.5,out.height*.45,0,out.width*.5,out.height*.45,out.width*.68);
 grad.addColorStop(0,'#16334c');grad.addColorStop(1,'#040c19');
 g.fillStyle=grad;g.fillRect(0,0,out.width,out.height);g.drawImage(canvas,0,0);
 g.fillStyle='#cce2f8';g.font=Math.max(11,Math.floor(out.width/92))+'px sans-serif';
 const cut=activeCut();
 g.fillText('Hugo LV  /  '+modelName(config)+(detailed()?'  /  Procedural detail':'')+'  /  Step '+tick+(cut?'  /  '+cut.mode+' '+cut.axis+' '+cut.row:'')+($('material').value==='depth'?'  /  Occupied layers':'')+($('gap').value!=='0'?'  /  Gap +'+$('gap').value:'')+($('slice').value!=='all'?'  /  Layer '+$('slice').value:''),20,out.height-23,out.width-40);
 if($('material').value==='depth'){
   for(let j=1;j<=2*config.H+1;j++){
     const w=out.width/(2*config.H+3),x=20+(j-1)*w;
     g.fillStyle='rgb('+depthRamp(config.H)[j].join(',')+')';g.fillRect(x,16,w,28);
     g.fillStyle='#081526';g.fillText(String(j),x+w*.4,36);
   }
 }
 out.toBlob(blob=>{if(blob)download(blob,'png');else notify('Unable to encode image.')});dirty=true;
};
window.addEventListener('hashchange',route);
window.addEventListener('resize',()=>{dirty=true;showcase.resize()});
document.addEventListener('visibilitychange',()=>{last=performance.now();dirty=true});
document.addEventListener('focusin',e=>{if(e.target!==canvas&&document.body.classList.contains('cinema'))cinema(false)});
load(24);shown=keyOf();route();requestAnimationFrame(frame);
// The rest of the collection, the showcase's neighbours first.
(async()=>{for(const g of [8,7,2,3,4,1,0,5,9])try{await store(g).then(list=>ingest(g,list))}catch{}})();

}
boot();
