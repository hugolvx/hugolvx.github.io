// Explore's artistic interpolation. The first segment follows the simulated
// freeze front. Sub-cell fern arms are deterministic and never enter the solver.
function frostBranches(){
 const {sin,cos,abs,min,max,floor,ceil,sqrt,imul}=Math;
 const root3=.8660254037844386;
 const offsets=[1,1024,1023,-1,-1024,-1023];
 const address=(q,r,z)=>q+1024*r+1048576*z;
 let source=null,links;
 let W,H,owner,depth,frame;
 function hash(x){
   x=imul(x^(x>>>16),0x7feb352d);x=imul(x^(x>>>15),0x846ca68b);
   return (x^(x>>>16))>>>0;
 }
 function paint(ctx,log,count,view,salt,fast=false){
   // Link a recording once. Future neighbours only count once their
   // birth index enters the displayed prefix, even while scrubbing backwards.
   if(source!==log){
     source=log;
     const sites=new Map();
     links=new Int32Array(log.length);
     for(let j=0;j<log.length;j+=4)sites.set(address(log[j],log[j+1],log[j+2]),j);
     for(let j=0;j<log.length;j+=4){
       const key=address(log[j],log[j+1],log[j+2]);
       let d=-1,time=Infinity;
       for(let k=0;k<6;k++){
         const i=sites.get(key+offsets[k]);
         if(i<j&&log[i+3]<time){time=log[i+3];d=(k+3)%6}
       }
       links[j]=d;
       links[j+1]=d<0?log.length:(sites.get(key+offsets[d])??log.length);
       links[j+2]=sites.get(key-1048576)??log.length;
       links[j+3]=sites.get(key+1048576)??log.length;
     }
   }
   const {spin,tilt,scale,dx,dy}=view;
   const width=ctx.canvas.width,height=ctx.canvas.height;
   if(width!==W||height!==H){
     W=width;H=height;frame=ctx.createImageData(W,H);owner=new Int32Array(W*H);depth=new Float32Array(W*H);
   }
   owner.fill(-1);depth.fill(-Infinity);
   const rgba=frame.data;rgba.fill(0);
   const cutoff=fast?12:5,tip=fast?1.7:.88;
   const c=cos(spin),s=sin(spin),u=cos(tilt),v=sin(tilt);
   const X=[],Y=[],Z=[],glow=[];
   for(let d=0;d<6;d++){
     const t=spin+d*Math.PI/3;
     X.push(cos(t));Y.push(sin(t)*u);Z.push(sin(t)*v);
     glow.push(.075*cos(t*2+.86)+.05*sin(t-.4));
   }
   X.push(0);Y.push(-v);Z.push(u);glow.push(.01);
   // Scan across the short axis of a tapered spine. Store the original
   // site in the pick buffer even when the user touches its finest twig.
   let site;
   function spine(x,y,z,dir,len,light,thick){
     const vx=X[dir]*len,vy=Y[dir]*len,vz=Z[dir]*len;
     const steep=abs(vy)>abs(vx);
     const a=steep?y:x,b=steep?x:y,da=steep?vy:vx,db=steep?vx:vy;
     const wide=steep?H:W,high=steep?W:H;
     const radius=(fast?.74:.61)+thick*.195*len/(1+.021*len);
     const extent=1.43*radius,inv=abs(da)<.001?0:1/da;
     if(a+max(0,da)+extent<0||a+min(0,da)-extent>wide||b+max(0,db)+extent<0||b+min(0,db)-extent>high)return;
     const start=max(0,floor(min(a,a+da)-radius)),end=min(wide-1,ceil(max(a,a+da)+radius));
     const slope=db*inv;
     const norm=1/sqrt(1+slope*slope);
     const reversed=(da<0)!==steep?-1:1;
     for(let j=start;j<=end;j++){
       const t=min(1,max(0,(j+.5-a)*inv)),center=b+t*db;
       const h=z+t*vz,r=radius*(1-.52*t)+.14;
       const edge=abs(j+.5-a-t*da);
       const lo=max(0,floor(center-extent)),hi=min(high-1,ceil(center+extent));
       for(let k=lo;k<=hi;k++){
         const across=(k+.5-center)*norm;
         const distance=abs(across)+edge*.85;
         if(distance>r)continue;
         const p=steep?k+j*W:j+k*W;
         const roof=h+r-distance;
         if(roof<=depth[p])continue;
         depth[p]=roof;owner[p]=site;
         const f=distance/r;
         const spec=f<.14?.27:f>.77?.175:0;
         const tone=light+(across*reversed>0?.132:-.109)+spec-.16*f+.08*t;
         const offset=p*4;
         rgba[offset]=tone*300-57;rgba[offset+1]=tone*241+24;rgba[offset+2]=tone*177+104;
         rgba[offset+3]=min(255,150+len*53);
       }
     }
   }
   // Repeat side branches at 60 degrees. Cull entire subtrees outside
   // the window, then split the visible gaps again as magnification rises.
   function branch(x,y,z,d,length,seed,light,level){
     const x1=x+X[d]*length,y1=y+Y[d]*length;
     const pad=length*.53+2;
     if(min(x,x1)>W+pad||max(x,x1)<-pad||min(y,y1)>H+pad||max(y,y1)<-pad)return;
     spine(x,y,z,d,length,light+glow[d],level===0?1.15:.94);
     if(length<cutoff||level>=16)return;
     for(let band=1;band*cutoff<length;band*=5){
       const gap=length/(5*band);
       // The child at the next coarser scale already occupies every fifth knot.
       let first=1,last=5*band-1;
       const stride=abs(X[d])>abs(Y[d])?X[d]:Y[d];
       if(abs(stride)>.001){
         const origin=abs(X[d])>abs(Y[d])?x:y,bound=abs(X[d])>abs(Y[d])?W:H;
         const t0=-origin/(gap*stride),t1=(bound-origin)/(gap*stride);
         first=max(first,floor(min(t0,t1))-4);last=min(last,ceil(max(t0,t1))+4);
       }
       // Limit work when viewing directly down the length of a spine.
       if(last-first>12&&abs(stride)<.08){
         if(Z[d]>0)first=last-12;else last=first+12;
       }
       for(let n=first;n<=last;n++){
         if(n%5===0)continue;
         const h=hash(seed^imul(band+n,0x9e3779b1));
         const dist=gap*(n-.26+.19*(h&255)/255);
         const size=gap*(.97+.72*((h>>>8)&255)/255)*(1-.28*dist/length);
         if(size<tip)continue;
         const a=x+X[d]*dist,b=y+Y[d]*dist,f=z+Z[d]*dist;
         const lit=.216+.45*light+.201*(h>>>24)/255;
         branch(a,b,f,(d+1)%6,size,hash(h+1),lit,level+1);
         branch(a,b,f,(d+5)%6,size*(.82+.29*((h>>>16)&255)/255),hash(h+2),lit-.035,level+1);
       }
     }
   }
   const end=count*4,margin=2.6*scale;
   for(site=0;site<end;site+=4){
     const q=log[site],r=log[site+1],z0=log[site+2],t=log[site+3];
     const a=q+.5*r,b=r*root3,p=a*s+b*c;
     const x=W*.5+dx+scale*(a*c-b*s),y=H*.5+dy+scale*(p*u-z0*v);
     if(x < -margin||x>W+margin||y < -margin||y>H+margin)continue;
     // Distant interior layers are hidden behind the front during navigation.
     if(abs(u)>.7&&scale<(fast?12:3.6)&&(u>0?links[site+3]:links[site+2])<end)continue;
     const z=scale*(p*v+z0*u);
     const key=address(q,r,z0),seed=hash(key^imul(salt+1,0x45d9f3b));
     const base=.455+.075*cos(t*.105+z0*.37)+.128*cos(a*.18-b*.13+spin)+.135*(seed&255)/255;
     const lead=links[site];
     // Follow a real frozen neighbour towards this cell, continuing
     // further where the growth front has an exposed tip.
     if(lead>=0){
       const d=lead;
       const length=links[site+1]<end?1:1.38+.51*((seed>>>8)&255)/255;
       branch(x-X[d]*scale,y-Y[d]*scale,z-Z[d]*scale,d,length*scale,seed,base,0);
     }else{
       for(let d=0;d<6;d++)branch(x,y,z,d,(.55+.32*((seed>>>(4*d))&15)/15)*scale,hash(seed+d),base,0);
     }
     const lower=links[site+2];
     if(lower<end&&abs(v)*scale>.8&&x>=-scale&&x<=W+scale&&y>=-1.5*scale&&y<=H+1.5*scale){
       spine(x,y+v*scale,z-u*scale,6,scale,base-.09,.72);
       // Axial spines carry smaller branches in the basal plane.
       for(let pieces=5;scale*5/pieces>cutoff*3;pieces*=5){
         const delta=scale/pieces,dy=v*delta;
         let first=1,last=pieces-1;
         const a0=-y/dy,a1=(H-y)/dy;
         first=max(first,floor(min(a0,a1))-ceil(2/abs(v)));
         last=min(last,ceil(max(a0,a1))+ceil(2/abs(v)));
         if(last-first>40){if(u>0)last=first+40;else first=last-40}
         for(let j=first;j<=last;j++){
           if(j%5===0)continue;
           const h=hash(seed+j),d=h%6;
           branch(x,y+j*dy,z-j*delta*u,d,delta*(.5+.55*((h>>>12)&255)/255),h,base-.09,1);
         }
       }
     }
   }
   ctx.putImageData(frame,0,0);
   const px=floor(W*.5),py=floor(H*.5+(view.offset||0));
   for(let step=0;step<100;step+=5){
     for(let y=py-step;y<=py+step;y+=5)for(let x=px-step;x<=px+step;x+=5){
       if(x<0||x>=W||y<0||y>=H)continue;
       const d=depth[x+y*W];
       if(Number.isFinite(d))return d/scale;
     }
   }
   return null;
 }
 function pick(x,y){return !owner||x<0||y<0||x>=W||y>=H?-1:owner[floor(y)*W+floor(x)]}
 return {paint,pick};
}

// Use a single in-flight frame and keep only the newest pending camera.
// Zoom and pan track the pointer immediately while fine twigs are resolving.
if(typeof document==='undefined'&&typeof self!=='undefined'){
 const frost=frostBranches();
 let cells;
 self.onmessage=({data:m})=>{
   if(m.log)cells=m.log;
   let image;
   const ctx={canvas:m,createImageData:(w,h)=>new ImageData(w,h),putImageData:f=>image=f};
   const depth=frost.paint(ctx,cells,m.count,m.view,m.index,m.fast);
   const rgba=image.data.slice();
   self.postMessage({rgba,depth},[rgba.buffer]);
 };
}

function crystalLens(canvas,ctx){
 let worker=null,failed=false,active=null,pending=null,shown=null,loaded=null,local=null;
 let depth=null;
 function reset(){
   worker?.terminate();worker=active=pending=shown=loaded=local=null;depth=null;
   canvas.style.transform='';
 }
 function drawSync(m){
   if(canvas.width!==m.width||canvas.height!==m.height){canvas.width=m.width;canvas.height=m.height}
   local??=frostBranches();
   depth=local.paint(ctx,m.log,m.count,m.view,m.index,m.fast);
   shown=m;canvas.style.transform='';
 }
 function align(m){
   if(!shown||m.log!==shown.log)return;
   const a=shown.view,b=m.view;
   if(a.spin!==b.spin||a.tilt!==b.tilt){canvas.style.transform='';return}
   const s=(b.scale/m.ratio)/(a.scale/shown.ratio);
   if(s>24||s<.04){canvas.style.transform='';return}
   const dx=b.dx/m.ratio-s*a.dx/shown.ratio,dy=b.dy/m.ratio-s*a.dy/shown.ratio;
   canvas.style.transform='translate('+dx+'px,'+dy+'px) scale('+s+')';
 }
 function next(){
   if(!pending||active)return;
   const m=active=pending;pending=null;
   try{
     if(!worker){
       const w=worker=new Worker('branches.js?v=17');
       w.onmessage=({data})=>{
         if(worker!==w)return;
         const f=active;active=null;
         if(!pending||pending.log===f.log){
           if(canvas.width!==f.width||canvas.height!==f.height){canvas.width=f.width;canvas.height=f.height}
           ctx.putImageData(new ImageData(data.rgba,f.width,f.height),0,0);
           shown=f;depth=data.depth;canvas.style.transform='';
           if(pending)align(pending);
         }
         next();
       };
       w.onerror=()=>{if(worker===w)fallback()};
     }
     worker.postMessage({...m,log:loaded===m.log?null:m.log});loaded=m.log;
   }catch{fallback()}
 }
 function fallback(){
   const m=pending||active;
   reset();failed=true;if(m)drawSync(m);
 }
 function paint(m,exporting){
   if(exporting){reset();drawSync(m);return}
   if(failed||typeof ImageData==='undefined'||typeof Worker==='undefined'){drawSync(m);return}
   if(shown&&shown.log!==m.log)reset();
   pending=m;align(m);next();
 }
 return {paint,reset,depth:()=>depth};
}