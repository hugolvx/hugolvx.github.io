// Explore's artistic interpolation. The first segment follows the simulated
// freeze front. Sub-cell fern arms are deterministic and never enter the solver.
function frostBranches(){
 const {sin,cos,abs,min,max,floor,ceil,sqrt,imul}=Math;
 const root3=.8660254037844386;
 const offsets=[1,1024,1023,-1,-1024,-1023];
 const address=(q,r,z)=>q+1024*r+1048576*z;
 let source=null,links,edges;
 let W,H,owner,depth,frame;
 function hash(x){
   x=imul(x^(x>>>16),0x7feb352d);x=imul(x^(x>>>15),0x846ca68b);
   return (x^(x>>>16))>>>0;
 }
 // Reuse facet samples across frames and between adjacent pixels.
 const grains=new Float32Array(256*256);
 for(let i=0;i<grains.length;i++)grains[i]=(hash(i)>>16)/32768;
 function paint(ctx,log,count,view,salt,fast=false){
   // Link a recording once. Future neighbours only count once their
   // birth index enters the displayed prefix, even while scrubbing backwards.
   if(source!==log){
     source=log;
     const sites=new Map();
     links=new Int32Array(log.length);edges=new Int32Array(6*(log.length>>2));
     for(let j=0;j<log.length;j+=4)sites.set(address(log[j],log[j+1],log[j+2]),j);
     for(let j=0;j<log.length;j+=4){
       const key=address(log[j],log[j+1],log[j+2]);
       let d=-1,time=Infinity;
       for(let k=0;k<6;k++){
         const i=sites.get(key+offsets[k]);
         edges[6*(j>>2)+k]=i??log.length;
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

   // Scan across the short axis of a tapered spine. Store the original
   // site in the pick buffer even when the user touches its finest twig.
   let site;
   function spine(x,y,z,dir,len,light,thick){
     const vx=X[dir]*len,vy=Y[dir]*len,vz=Z[dir]*len;
     const steep=abs(vy)>abs(vx);
     const a=steep?y:x,b=steep?x:y,da=steep?vy:vx,db=steep?vx:vy;
     const wide=steep?H:W,high=steep?W:H;
     const radius=(fast?.71:.55)+thick*.182*len/(1+len/(.68*min(W,H)));
     const extent=1.43*radius,inv=abs(da)<.001?0:1/da;
     if(a+max(0,da)+extent<0||a+min(0,da)-extent>wide||b+max(0,db)+extent<0||b+min(0,db)-extent>high)return;
     const start=max(0,floor(min(a,a+da)-radius)),end=min(wide-1,ceil(max(a,a+da)+radius));
     const slope=db*inv;
     const norm=1/sqrt(1+slope*slope);
     const reversed=(da<0)!==steep?-1:1;
     for(let j=start;j<=end;j++){
       const t=min(1,max(0,(j+.5-a)*inv)),center=b+t*db;
       const h=z+t*vz,r=radius*(1-.64*t)+.14;
       const edge=abs(j+.5-a-t*da);
       const lo=max(0,floor(center-extent)),hi=min(high-1,ceil(center+extent));
       for(let k=lo;k<=hi;k++){
         const across=(k+.5-center)*norm;
         const distance=abs(across)+edge*.85;
         if(distance>r)continue;
         const p=steep?k+j*W:j+k*W;
         const roof=h+(.8*r-.76*distance)*.38;
         if(roof<=depth[p])continue;
         depth[p]=roof;owner[p]=site;
         const f=distance/r;
         const spec=.188*max(0,1-f*6)+.23*max(0,1-abs(f-.91)*11)+.092*max(0,1-abs(f-.74)*18);
         const tone=light+(across*reversed>0?.109:-.082)+spec-.092*f+.087*t;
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
     const pad=length*.75+2;
     if(min(x,x1)>W+pad||max(x,x1)<-pad||min(y,y1)>H+pad||max(y,y1)<-pad)return;
     spine(x,y,z,d,length,light+glow[d],level===0?1.13:.94);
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
         const size=gap*(1.21+.76*((h>>>8)&255)/255)*(1-.28*dist/length);
         if(size<tip)continue;
         const a=x+X[d]*dist,b=y+Y[d]*dist,f=z+Z[d]*dist;
         const lit=.238+.48*light+.164*(h>>>24)/255;
         branch(a,b,f,(d+1)%6,size,hash(h+1),lit,level+1);
         branch(a,b,f,(d+5)%6,size*(.82+.29*((h>>>16)&255)/255),hash(h+2),lit-.035,level+1);
       }
     }
   }
   // Join neighbouring cells with solid ice. Rasterise only faces on
   // the current growth boundary. The sides meet along shared hex edges.
   const end=count*4,margin=2.6*scale;
   const sideX=[],sideY=[];
   // Fractal is an illustration. Fuse layers into a shallow plate.
   // Original and Inspect keep the unscaled lattice coordinates.
   const thickness=.32,lift=(u<0?-.5:.5)*thickness;
   for(let d=0;d<6;d++){
     const next=(d+1)%6;
     sideX.push((X[d]+X[next])/3);sideY.push((Y[d]+Y[next])/3);
   }
   const pxs=new Float64Array(6),pys=new Float64Array(6);
   function face(n,x,y,z,gx,gy,light){
     let bottom=H,top=0;
     for(let j=0;j<n;j++){bottom=min(bottom,pys[j]);top=max(top,pys[j])}
     const first=max(0,ceil(bottom-.5)),last=min(H-1,floor(top-.5));
     for(let j=first;j<=last;j++){
       let l=Infinity,r=-Infinity;
       for(let k=0,b=n-1;k<n;b=k++){
         if((pys[k]>j+.5)===(pys[b]>j+.5))continue;
         const dx=pxs[k]+(pxs[b]-pxs[k])*(j+.5-pys[k])/(pys[b]-pys[k]);
         l=min(l,dx);r=max(r,dx);
       }
       const a=max(0,ceil(l-.5)),b=min(W-1,floor(r-.5));
       let h=z+gy*(j+.5-y)+gx*(a+.5-x);
       for(let i=a;i<=b;i++,h+=gx){
         const p=j*W+i;
         if(h<=depth[p])continue;
         depth[p]=h;owner[p]=site;
         const k=light-.065;
         const offset=4*p;
         rgba[offset]=k*233-30;rgba[offset+1]=k*234+24;rgba[offset+2]=k*220+80;rgba[offset+3]=255;
       }
     }
   }
   function wall(d,x,y,z,light){
     const e=(d+5)%6;
     pxs[0]=pxs[1]=x+scale*sideX[d];pxs[2]=pxs[3]=x+scale*sideX[e];
     pys[0]=y+scale*(sideY[d]-.5*v*thickness);pys[1]=pys[0]+v*scale*thickness;
     pys[3]=y+scale*(sideY[e]-.5*v*thickness);pys[2]=pys[3]+v*scale*thickness;
     face(4,x+X[d]*scale*.5,y+Y[d]*scale*.5,z+Z[d]*scale*.5,-X[d]/Z[d],-Y[d]/Z[d],light);
   }
   const capSide=u<0?2:3;

   for(site=0;site<end;site+=4){
     const q=log[site],r=log[site+1],z0=log[site+2],t=log[site+3];
     const a=q+.5*r,b=r*root3,p=a*s+b*c;
     const x=W*.5+dx+scale*(a*c-b*s),y=H*.5+dy+scale*(p*u-z0*v*thickness);
     if(x < -margin||x>W+margin||y < -margin||y>H+margin)continue;
     const z=scale*(p*v+z0*u*thickness);
     const key=address(q,r,z0),seed=hash(key^imul(salt+1,0x45d9f3b));
     const base=.406+.046*cos(t*.105+z0*.37)+.09*cos(a*.18-b*.13+spin)+.093*(seed&255)/255;
     const lead=links[site];
     if(links[site+capSide]>=end&&abs(u)>.00001){
       const cy=y-scale*lift*v,cz=z+scale*lift*u;
       if(x>=-scale&&x<=W+scale&&cy>=-scale&&cy<=H+scale){
         for(let d=0;d<6;d++){
           pxs[d]=x+scale*sideX[d];pys[d]=cy+scale*sideY[d];
         }
         face(6,x,cy,cz,0,v/u,.155+base*.48);
       }
       if(abs(u)>.055){
         if(lead>=0){
           const d=lead;
           const length=links[site+1]<end?1:1.38+.51*((seed>>>8)&255)/255;
           branch(x-X[d]*scale,cy-Y[d]*scale,cz-Z[d]*scale,d,length*scale,seed,base,0);
         }else{
           for(let d=0;d<6;d++)branch(x,cy,cz,d,(.55+.32*((seed>>>(4*d))&15)/15)*scale,hash(seed+d),base,0);
         }
       }
     }
     if(x < -1.5*scale||x>W+1.5*scale||y < -1.5*scale||y>H+1.5*scale)continue;
     for(let d=0;d<6;d++){
       if(Z[d]<=.00001||edges[6*(site>>2)+d]<end)continue;
       const tone=.302+.039*cos(a*.18-b*.13+spin)-.098*X[d]-.048*Y[d]+.042*Z[d];
       wall(d,x,y,z,tone);
     }
   }
   // Shade only the visible ice. Anchor fine growth ridges in the crystal's
   // coordinates so that they travel with its surface, even at high zoom.
   function relief(q,r){
     const i=floor(q),j=floor(r),x=q-i,y=r-j;
     const upper=x+y>1;
     const a=(j&255)*256,b=((j+1)&255)*256,c=i&255,d1=(i+1)&255;
     const h0=grains[upper?b+d1:a+c],h1=grains[a+d1],h2=grains[b+c];
     const t=upper?h0*(x+y-1)+h1*(1-y)+h2*(1-x):h0*(1-x-y)+h1*x+h2*y;
     const d=abs(t);
     return t*.48+max(0,1-11*d)*.57+max(0,1-32*abs(d-.078))*.21-.17*max(0,1-7*abs(d-.15));
   }
      // Serrated feather marks in the facet, following the same 60° axes.
   // Return the relief of a midrib and two successively smaller forks.
   function feathers(x,y){
     const lane=floor(y+.5),t=abs(y-lane);
     const u=x-t*.57735026919+.68*lane;
     const step=floor(u*6+.5),q=u-step/6;
     const h=hash(imul(lane,134775813)+step);
     const size=.19+(h&255)*.00121;
     const edge=t/size;
     const rachis=max(0,1-t*28);
     const rib=max(0,1-abs(q)*66)*max(0,1-edge*.78);
     const f=abs(q),s=t*1.15470054+min(0,q)-f*.48;
     const v=abs(s*30-floor(s*30+.5));
     const barb=max(0,1-3.2*v)*max(0,1-f*12)*max(0,min(1,(1-edge)*3));
     return rachis*.7+rib+.84*barb;
   }
   const range=max(2,min(10,floor(scale*.08))),off=range*W;
   let frequency=4;
   while(scale/frequency>145)frequency*=4;
   const baseScale=scale/frequency,fade=min(1,max(0,(baseScale-36.25)/108.75));
   const weight=min(1,max(0,(scale-5)/46));
   if(scale>5)for(let j=0;j<H;j++)for(let i=0;i<W;i++){
     const p=j*W+i;
     if(owner[p]<0)continue;
     const d=depth[p],k=p*4;
     const west=i?depth[p-1]:d,east=i+1<W?depth[p+1]:d;
     const north=j?depth[p-W]:d,south=j+1<H?depth[p+W]:d;
     const left=i>=range?depth[p-range]:d,right=i+range<W?depth[p+range]:d;
     const up=j>=range?depth[p-off]:d,down=j+range<H?depth[p+off]:d;
     const rim=min(1,max(0,(d-min(west,east,north,south)-1.8)*.36));
     const shade=min(1,max(0,(max(left,right,up,down)-d-range*1.1)/range));
     const edge=min(1,max(0,(d-min(left,right,up,down)-range*1.1)/range));
     let light=.24*rim+.084*edge-.143*shade;
     if(!fast&&scale>10){
       const x=(i+.5-W*.5-dx)/scale,y=(j+.5-H*.5-dy)/scale;
       const b=y*u+d*v/scale,z=-y*v+d*u/scale;
       const A=(x*c+b*s+.92*z)*frequency,B=(-x*s+b*c+.05*z)*frequency;
       const q=A-B*.57735026919,r=B*1.15470053838;
       const m=relief(q*2.8,r*4.2);
       const f=relief(q*.7,r*1.05)*(1-fade)+m*fade;
       const g=m*(1-fade)+relief(q*11.2,r*16.8)*fade;
       const vein=feathers(A*.41,B*.41)*(1-fade)+feathers(A*1.64,B*1.64)*fade;
       light+=.138*f+.097*g+.136*(vein-.16);
     }
     light*=weight;
     rgba[k]+=light*285;rgba[k+1]+=light*236;rgba[k+2]+=light*175;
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
       const w=worker=new Worker('branches.js?v=18');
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