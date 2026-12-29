'use strict';
// Snowflake v13. Each group contains four gzip-compressed JSON recordings.
// The eight little-endian byte planes store q, r, z and freeze step in original order.
async function loadGroup(id){
 const response=await fetch('series-'+id+'.bin');
 if(!response.ok)throw Error('Recording group '+id+' could not be loaded');
 const bytes=new Uint8Array(await response.arrayBuffer());
 const data=bytes[0]===31&&bytes[1]===139
  ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  :JSON.parse(new TextDecoder().decode(bytes));
 if(data.length!==4)throw Error('Expected four recordings');
 return data;
}
async function boot(){
 const note=document.getElementById('progress');
 try{
  if(!globalThis.DecompressionStream)throw Error('browser');
  let count=0;
  const groups=await Promise.all([0,1,2,3,4,5].map(async i=>{
    const group=await loadGroup(i);
    count+=group.length;note.textContent=count+' of 24 crystals loaded';
    return group;
  }));
  launch(groups.flat());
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
   const quality=scale<2?2:scale<10?4:2;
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
       if(d>depth[p]){
         // Freeze logs are chronological. The first hit gives the first
         // occupied pixel at this camera, even when later layers occlude it.
         if(camera.arrival&&owner[p]<0)camera.arrival[p]=log[i+3]+1;
         depth[p]=d;owner[p]=i;face[p]=st[j+3];
       }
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
     if(mode==='frost'){
       const spec=.5+.5*cos(.129*q+.077*r-.077*z-spin*3);
       const vein=.5+.5*cos(t*.052+.013*q+.37*z);
       const glint=(spec**8)*(.34+.66*vein);
       const ice=.085+.12*l+.08*etch+.13*vein+.155*shine+.06*abs(z)/deep
         +.20*bevel+.39*rim+.24*occ+.21*(a+g-b-e)+.44*glint;
       pix[j]=ice*316-76;pix[j+1]=ice*229+37;pix[j+2]=ice*143+136;
       pix[j+3]=Math.max(96,Math.min(255,135+ice*143+52*rim));
       continue;
     }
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

// Each position is a fraction of the frame. Sizes are diameters in units
// of the shorter edge. Different arrangements keep the dial clear on phones.
function constellation(W,H){
 const aspect=W/H;
 // recording, x, y, diameter, spin, tilt, opacity, defocus
 if(aspect<.79)return [
  [15,.07,.08,.38,.29,.4,.7,.55],
  [4,.60,.084,.28,-.21,.08,.85,0],
  [20,.97,.252,.43,.14,.27,.63,.45],
  [9,.28,.224,.23,.14,.3,.97,0],
  [6,.035,.556,.23,.52,.37,.8,.2],
  [18,.77,.682,.32,-.19,.32,.91,0],
  [13,.152,.78,.53,.1,.28,.93,0],
  [2,.53,.803,.17,-.46,.2,.67,.45],
  [14,1.02,.88,.44,.23,.4,.48,1.8],
  [0,.48,.437,Math.min(.772,.41/aspect),-.36,.13,1,0]
 ];
 if(aspect<1.31)return [
  [13,.098,.135,.329,.08,.27,.94,0],
  [15,.558,.016,.213,.48,.41,.61,.6],
  [2,.83,.225,.267,.4,.31,.89,.12],
  [18,1.027,.51,.322,.18,.4,.74,.45],
  [4,.135,.48,.185,-.25,.18,.92,0],
  [9,.828,.735,.32,-.28,.12,.99,0],
  [16,.062,.877,.437,.36,.37,.63,.72],
  [6,.356,.768,.134,-.03,.1,.76,.15],
  [0,.475,.424,.553,-.36,.13,1,0]
 ];
 const wide=Math.min(1.27,aspect/1.64);
 const sprites=[
  [11,.017,.016,.402,.15,.32,.42,2.1],
  [13,.176,.295,.393,-.23,.1,1,0],
  [2,.303,.045,.225,.445,.42,.87,.15],
  [18,.046,.733,.429,.32,.23,.92,0],
  [6,.262,.685,.197,.26,.08,.84,0],
  [15,.258,1.021,.315,.1,.47,.52,.9],
  [4,.699,.094,.271,-.02,.35,.85,0],
  [16,.982,.103,.391,.36,.48,.35,2.2],
  [9,.806,.416,.324,.06,.13,.99,0],
  [20,1.005,.576,.244,.07,.25,.7,.27],
  [17,.85,.877,.47,-.21,.14,.98,0],
  [23,.656,.731,.147,.17,.42,.77,.16],
  [0,.49,.443,.695,-.36,.13,1,0]
 ];
 for(const a of sprites)a[3]*=Math.min(wide,1.04);
 if(aspect>2.05)sprites.push([7,.32,.34,.14,-.4,.3,.76,.2],[14,.664,.48,.204,.05,.3,.93,0]);
 return sprites;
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
// Keep the exact silhouette at every integer step. While the dial moves,
// use the mature lighting as a texture. Recompute all visible surfaces
// from that step's original 3D coordinates once the dial settles.
function rotors(records,presets,W,H,ratio,make){
 const render=iceRenderer();
 return constellation(W,H).map(([id,u,v,d,spin,tilt,alpha,blur])=>{
  const log=presets[id],data=records[id];
  let rr=0;
  for(let j=0;j<log.length;j+=4){const q=log[j],r=log[j+1];rr=Math.max(rr,q*q+r*r+q*r)}
  const radius=Math.sqrt(rr),size=d*Math.min(W,H),n=Math.max(Math.ceil(size*ratio)+4,Math.ceil((radius+2)*3.4));
  const canvas=make(n,n),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const camera={H:data.config.H,spin,tilt,scale:n/(2*(radius+2)),dx:0,dy:0};
  const arrival=new Uint16Array(n*n);
  render.paint(ctx,log,log.length/4,{...camera,arrival},'frost');
  const image=ctx.getImageData(0,0,n,n),active=new Uint32Array(image.data.buffer,image.data.byteOffset,n*n);
  const final=active.slice();
  let previous=data.time,settled=true;
  function update(f,refine=false){
   const tick=Math.round(f*data.time);
   if(previous===tick&&(!refine||settled))return;
   previous=tick;settled=refine||tick===data.time;
   if(refine&&tick!==data.time){
    let a=0,b=log.length/4;
    while(a<b){const j=(a+b)>>1;if(log[j*4+3]<=tick)a=j+1;else b=j}
    render.paint(ctx,log,a,camera,'frost');
   }else{
    const end=tick+1;
    for(let i=0;i<active.length;i++)active[i]=arrival[i]<=end?final[i]:0;
    ctx.putImageData(image,0,0);
   }
  }
  const lights=[];
  if(size>=130&&!blur){
   for(const f of id===0?[.31,.56,.82,.92]:[.68]){
    const offset=4*Math.floor(log.length/4*f);
    const q=log[offset],r=log[offset+1],z=log[offset+2];
    const a=q+r*.5,b=r*.8660254037844386;
    const dx=(a*Math.cos(spin)-b*Math.sin(spin))*camera.scale;
    const dy=((a*Math.sin(spin)+b*Math.cos(spin))*Math.cos(tilt)-z*Math.sin(tilt))*camera.scale;
    lights.push({x:u*W+dx*size/n,y:v*H+dy*size/n,age:log[offset+3]/data.time});
   }
  }
  return {id,canvas,size,x:u*W,y:v*H,alpha,blur,update,lights};
 });
}
function createShowcase(records,presets){
 const get=id=>document.getElementById(id);
 const field=get('frostField'),section=get('showcase'),dial=get('ageDial'),play=get('agePlay');
 const quiet=matchMedia('(prefers-reduced-motion: reduce)');
 let age=quiet.matches?1:.813,playing=!quiet.matches,opening=true;
 let last=0,lastDraw=-1,rebuild=0,waiting=0,redraw=true,tiles=[],sparks=[],w=0,h=0;
 const make=(size,height)=>{
  const c=document.createElement('canvas');c.width=size;c.height=height;return c;
 };
 function buttons(){
  const label=playing?'Pause growth':age===1?'Replay growth':'Play growth';
  play.title=label;play.setAttribute('aria-label',label);
  get('agePause').toggleAttribute('hidden',!playing);
  get('ageTriangle').toggleAttribute('hidden',playing);
 }
 function prepare(){
  const W=section.clientWidth,H=section.clientHeight;
  if(!W||!H||w===W&&h===H)return;
  w=W;h=H;
  field.replaceChildren();tiles=[];sparks=[];
  const sky=make(W,H);
  midnight(sky.getContext('2d'),W,H);field.append(sky);
  const dust=make(W+48,H+48),haze=dust.getContext('2d');dust.className='dust';
  dust.style.left=dust.style.top='-24px';
  for(let j=1;j<120;j++){
   const x=(Math.sin(j*13)*.5+.5)*(W+48),y=(Math.sin(j*76.5)*.5+.5)*(H+48);
   haze.fillStyle='rgba(190,226,255,'+(.12+j%5*.07)+')';haze.beginPath();haze.arc(x,y,.4+j%7*.14,0,Math.PI*2);haze.fill();
  }
  field.append(dust);
  const area=constellation(W,H).reduce((sum,s)=>sum+(s[3]*Math.min(W,H))**2,0);
  const ratio=Math.min(2.35,Math.max(1.55,devicePixelRatio||1),Math.sqrt(1940000/area));
  tiles=rotors(records,presets,W,H,ratio,make);
  for(const {canvas,x,y,size,blur,alpha,lights} of tiles){
   Object.assign(canvas.style,{width:size+'px',height:size+'px',left:(x-size/2)+'px',top:(y-size/2)+'px',
     opacity:String(alpha),filter:blur?'blur('+blur+'px)':'drop-shadow(0 0 9px #67ccff42)'});
   field.append(canvas);
   for(const point of lights){
    const el=document.createElement('i');el.className='spark';
    Object.assign(el.style,{left:point.x+'px',top:point.y+'px',animationDelay:-sparks.length*2.94+'s'});
    sparks.push({el,age:point.age});field.append(el);
   }
  }
  lastDraw=-1;redraw=true;last=0;
 }
 function show(on){
  section.hidden=!on;
  clearTimeout(rebuild);clearTimeout(waiting);
  if(on){
    prepare();buttons();draw(true);last=0;
  }else if(tiles.length){
    // The simulator has its own raster. Release the showcase buffers.
    tiles=[];sparks=[];w=h=0;field.replaceChildren();
  }
 }
 function draw(force){
  const step=Math.round(age*1000);
  if(!force&&lastDraw===step)return;
  lastDraw=step;
  const pct=Math.round(age*100)+'%';
  dial.value=String(step);
  get('dialLine').style.setProperty('--age',(step/10)+'%');
  get('ageNumber').textContent=pct;dial.setAttribute('aria-valuetext',pct);
  for(const {el,age:start} of sparks)el.hidden=age<start;
  for(const tile of tiles)tile.update(age);
  clearTimeout(waiting);
  if(!playing&&age<1){
    const value=age;
    let i=0;
    function refine(){
      if(playing||age!==value||section.hidden||i>=tiles.length)return;
      tiles[i++].update(value,true);
      if(i<tiles.length)requestAnimationFrame(refine);
    }
    waiting=setTimeout(refine,115);
  }
  redraw=false;
 }
 function frame(now){
   if(document.hidden||section.hidden){last=0;return}
   if(playing){
     const elapsed=last?Math.min(100,Math.max(0,now-last)):0;
     age=Math.min(1,age+elapsed/(opening?28600:17400));
     if(age===1){playing=false;opening=false;buttons()}
     redraw=true;
   }
   last=now;
   if(redraw)draw(false);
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
   last=0;redraw=true;buttons();if(!playing)draw(true);
 };
 function resize(){
   if(section.hidden)return;
   clearTimeout(rebuild);rebuild=setTimeout(()=>{if(!section.hidden){prepare();draw(true)}},150);
 }
 return {show,frame,resize};
}
function launch(records){
const $=id=>document.getElementById(id);

const canvas=$('ice'),ctx=canvas.getContext('2d'),renderer=iceRenderer();
const camera={spin:-.15,tilt:.48,zoom:1,x:0,y:0};
const fmt=n=>n.toLocaleString('en-GB'),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const binary=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function decode(s){
 const bytes=binary(s),n=bytes.length/8,out=new Int16Array(n*4);
 if(!Number.isInteger(n))throw Error('Invalid recording');
 for(let j=0;j<n;j++)for(let k=0;k<4;k++)out[4*j+k]=bytes[2*k*n+j]|(bytes[(2*k+1)*n+j]<<8);
 return out;
}
const presets=records.map(a=>decode(a.log));
let index=0,config,log,available=0,tick=0,playing=false,live=false,end='',worker=null,pending=false,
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
 ['drift','Initial gradient',-.2,.2,.001],['R','Domain radius',48,168,1]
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
 pending=true;
 worker.postMessage({config:available===0?config:null,steps});
}
function resetView(){
 $('gap').value='0';
 Object.assign(camera,{spin:-.15,tilt:.48,zoom:1,x:0,y:0});
 manual=false;focus=null;dirty=true;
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
 $('name').textContent=live?'Live crystal':a.name;
 $('number').textContent=live?'Custom run   /   '+modelName(config):'Specimen  '+String(index+1).padStart(2,'0')+'   /   '+records.length;
 $('grow').textContent=live?'New run':'Grow live';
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
$('grow').onclick=()=>load(index,{...config});
$('run').onclick=()=>{const c=read();if(c)load(index,c)};
$('applyShape').onclick=$('run').onclick;
$('shuffleSeed').onclick=()=>{
 const c=read();if(!c||!c.variation)return;
 c.seed=1+((c.seed+Math.floor(Math.random()*9998))%9999);
 load(index,c);
};
$('defaults').onclick=()=>{fill(records[index].config);notify('Preset settings restored. Run from seed to apply.')};
function choose(i,dest){
 if(live&&confirm('Save your current configuration before switching crystals?'))saveConfig();
 load(i);location.hash=dest;
}
$('prev').onclick=()=>choose(index-1,page);
$('next').onclick=()=>choose(index+1,page);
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
const showcase=createShowcase(records,presets);
let firstExplore=true;
function route(){
 const hash=location.hash.slice(1);
 const landing=hash===''||hash==='showcase';
 page=landing?'showcase':['explore','laboratory','gallery'].includes(hash)?hash:'explore';
 if(landing)cinema(false);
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
const histories=records.map((_,i)=>i>=6?timeline(i):null);
const pairView={spin:-.125,tilt:.28,zoom:1},pairRaster=iceRenderer();
let pairQueued=false,comparing=true,branching=true,supply=false;
const previousPick={A:'12',B:'13'};
const pairIndices=()=>[+$('pickA').value,+$('pickB').value];
function pairStep(i){
 const k=+$('at').value;
 if($('match').value==='time')return k;
 return histories[i].radius.findIndex(r=>r>=k);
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
 const stepMode=$('match').value==='time';
 $('position').textContent=(stepMode?'Step ':'Radius ')+fmt(+$('at').value);
 for(const side of ['A','B']){
  const i=+$('pick'+side).value,t=pairStep(i);
  const {radius,counts}=histories[i],canvas=$('canvas'+side);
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
   const i=+select.value,t=pairStep(i);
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
   const scale=isPrism(a.config)?215/Math.hypot(a.radius+1,a.config.H):250/a.config.R;
   preview.paint(el.getContext('2d'),presets[i],presets[i].length/4,{spin:-.15,tilt:.42,scale,dx:0,dy:0,H:a.config.H});
 };
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);paintTile(entry.target)}
 },{root:$('gallery'),rootMargin:'220px'});
 const order=records.map((_,i)=>(i+13)%records.length);
 order.forEach(i=>{
   const a=records[i];
   const el=document.createElement('article');
   el.innerHTML='<small>'+String(i+1).padStart(2,'0')+' &nbsp; / &nbsp; '+fmt(a.time)+' steps</small><button class="plate" aria-label="Explore '+a.name+'"><canvas width="600" height="480"></canvas></button><h2>'+a.name+'</h2><p>'+a.description+'</p><button>Explore</button><button>Open in Laboratory</button>';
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
function projection(w,h,ratio,radius){
 const mobile=w<970,compact=h<600||(page==='laboratory'&&innerWidth<=780);
 const top=document.body.classList.contains('cinema')?0:compact?40:57;
 const bottom=document.body.classList.contains('cinema')?0:compact?44:mobile?168:101;
 const size=Math.min(w*.90,Math.max(20,h-top-bottom)*.95);
 const span=Math.hypot(radius+2,config.H*(1+ +$('gap').value));
 const extent=isPrism(config)?(live?Math.min(20,config.R):records[index].radius):config.R;
 const scale=ratio*.5*size*camera.zoom/(manual?config.R:Math.max(extent*.8+.2*(radius+2),span));
 let dx=camera.x*ratio,dy=(camera.y+(top-bottom)/2)*ratio;
 const {spin,tilt}=camera;
 if(focus!==null&&focus<count*4){
   const a=log[focus]+log[focus+1]*.5,b=log[focus+1]*.8660254;
   dx-=scale*(a*Math.cos(spin)-b*Math.sin(spin));
   dy-=scale*((a*Math.sin(spin)+b*Math.cos(spin))*Math.cos(tilt)-log[focus+2]*(1+ +$('gap').value)*Math.sin(tilt));
 }
 return {spin,tilt,scale,dx,dy,gap:+$('gap').value};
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
let lastScale=1,finalDraw=0;
function draw(high=false){
 if($('space').hidden)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const m=measure();
 const analysis={stats:page==='laboratory'||$('material').value==='depth'?statsForStep():null,cut:activeCut(),selected};
 const pixels=high?3500000:dragging?200000:playing?380000:1800000;
 const ratio=Math.min(high?3:Math.max(1.4,devicePixelRatio),Math.sqrt(pixels/(w*h)));
 const W=Math.round(w*ratio),H=Math.round(h*ratio);
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
 const view=projection(w,h,ratio,m.radius);view.H=config.H;
 lastScale=view.scale/ratio;
 renderer.paint(ctx,log,count,view,$('material').value,$('slice').value==='all'?null:+$('slice').value,tick,analysis);
 $('note').textContent=view.gap?'Separated layers':'Experimental 3D model';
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
   const rate=+$('speed').value*(live?185:Math.max(35,available/16));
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
 if(!manual){
  manual=true;
  const full=projection(canvas.clientWidth,canvas.clientHeight,1,config.R-2).scale;
  camera.zoom=clamp(lastScale/Math.max(.001,full),.35,24);
 }
 dirty=true;
}
function zoom(factor){moveCamera();camera.zoom=clamp(camera.zoom*factor,.35,24)}
function rotate(dx,dy){
 moveCamera();camera.spin+=dx*.008;camera.tilt=clamp(camera.tilt+dy*.008,-Math.PI,Math.PI);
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
 if(fingers.size===2){const d=gap();if(pinch&&d)zoom(d/pinch);pinch=d}
 else if(e.shiftKey||e.buttons===2){moveCamera();camera.x+=dx;camera.y+=dy}
 else rotate(dx,dy);
};
canvas.onpointercancel=canvas.onpointerup=e=>{
 if(!fingers.delete(e.pointerId))return;
 dragging=fingers.size>0;dirty=true;
 if(moved||e.type==='pointercancel')return;
 const rect=canvas.getBoundingClientRect();
 const i=renderer.pick((e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height);
 if(i<0){resetView();selected=-1;return}
 play(false);selected=focus=i;zoom(1.8);camera.x=camera.y=0;
 notify('Cell ('+log.slice(i,i+3).join(', ')+') · Step '+log[i+3]);
};
canvas.addEventListener('wheel',e=>{
 e.preventDefault();dragging=true;zoom(Math.exp(-e.deltaY*.0016));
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
 g.fillText('Hugo LV  /  '+modelName(config)+'  /  Step '+tick+(cut?'  /  '+cut.mode+' '+cut.axis+' '+cut.row:'')+($('material').value==='depth'?'  /  Occupied layers':'')+($('gap').value!=='0'?'  /  Gap +'+$('gap').value:'')+($('slice').value!=='all'?'  /  Layer '+$('slice').value:''),20,out.height-23,out.width-40);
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
load(13);route();requestAnimationFrame(frame);

}
boot();
