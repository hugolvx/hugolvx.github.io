// Each scene draws in local coordinates centred on its subject. Only the
// visible pages own a backing buffer. Motion uses elapsed time, not frames.
(() => {
'use strict';
const {sin,cos,PI,sqrt,abs,min,max,hypot}=Math,TAU=PI*2;
const clamp=(x,a=0,b=1)=>max(a,min(b,x));
function random(seed){
 return ()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296};
}
function turn([x,y,z],a,b,c=0){
 const dx=x*cos(a)+z*sin(a),dz=z*cos(a)-x*sin(a);
 const dy=y*cos(b)-dz*sin(b);
 return [dx*cos(c)-dy*sin(c),dx*sin(c)+dy*cos(c),y*sin(b)+dz*cos(b)];
}
let g,t,x,y,travel,small,unit;
function plane(d,draw){
 g.save();
 g.translate(-x*d*.103,-y*d*.088+travel*d*.24);
 draw();
 g.restore();
}
function disc(x,y,r,color){
 g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=color;g.fill();
}
function halo(a,b,r,hue){
 const l=g.createRadialGradient(a,b,0,a,b,r);
 l.addColorStop(0,hue);l.addColorStop(1,hue.slice(0,7)+'00');
 disc(a,b,r,l);
}
function line(points,color,w=.004,close=false){
 g.beginPath();
 for(const [a,b] of points)g.lineTo(a,b);
 if(close)g.closePath();
 g.lineWidth=w;g.strokeStyle=color;g.stroke();
}
function label(s,a,b,size,color,weight=700){
 g.fillStyle=color;g.font=weight+' '+size*1000+'px Satoshi, system-ui, sans-serif';
 g.textAlign='center';g.textBaseline='middle';
 g.save();g.translate(a,b);g.scale(.001,.001);g.fillText(s,0,0);g.restore();
}
function bead(a,b,r,base,shade,shine='#ffffff'){
 const l=g.createRadialGradient(a-r*.4,b-r*.45,0,a-r*.12,b-r*.18,r*1.24);
 l.addColorStop(0,shine);l.addColorStop(.27,base);l.addColorStop(.68,shade);l.addColorStop(1,base);
 disc(a,b,r,l);
}
function dust(seed,count,color){
 const rand=random(seed);
 for(let i=0;i<count;i++){
   const z=rand(),a=rand()*6-3-x*z*.23,b=rand()*4-2-y*z*.2;
   g.globalAlpha=.24+.5*z+.23*cos(t*.8+i*13);
   disc(a+.024*cos(t*.3+i),b+.044*sin(i+t*.4),.002+.006*z*z,color);
 }
 g.globalAlpha=1;
}

// Truncate an icosahedron and project the seams onto the football.
function panels(){
 const v=[],phi=(1+sqrt(5))/2;
 for(const a of [-1,1])for(const b of [-phi,phi])v.push([0,a,b],[b,0,a],[a,b,0]);
 function from(i,j){
   const p=v[i].map((a,k)=>2*a+v[j][k]);
   return p.map(a=>a/hypot(...p));
 }
 const near=v.map(p=>v.map((q,i)=>hypot(...p.map((a,k)=>q[k]-a))<2.01&&q!==p?i:-1).filter(i=>i>=0));
 const faces=[];
 near.forEach((ns,i)=>{
   const ring=[ns[0]];
   while(ring.length<5)ring.push(ns.find(k=>!ring.includes(k)&&near[k].includes(ring.at(-1))));
   faces.push(ring.map(j=>from(i,j)));
   for(const j of ns)for(const k of ns)if(i<j&&j<k&&near[j].includes(k))
     faces.push([from(i,j),from(j,i),from(j,k),from(k,j),from(k,i),from(i,k)]);
 });
 return faces.map(face=>({black:face.length===5,points:face.flatMap((a,i)=>{
   const b=face[(i+1)%face.length];
   return Array.from({length:8},(_,j)=>{
     const p=a.map((x,k)=>x+(b[k]-x)*j/8);return p.map(x=>x/hypot(...p));
   });
 })}));
}
const leather=panels();
function football(){
 const r=.597;
 g.save();g.scale(r,r);
 disc(0,0,1,'#ffffea');g.clip();
 const faces=leather.map(f=>{
   const points=f.points.map(p=>turn(p,.61+t*.178+x*.55,.39+y*.43,-.32+.15*sin(t*.27)));
   return {black:f.black,points,z:points.reduce((s,p)=>s+p[2],0)/points.length};
 });
 for(const f of faces.sort((a,b)=>a.z-b.z)){
   if(f.z<-.48)continue;
   g.beginPath();for(const p of f.points)g.lineTo(p[0],p[1]);g.closePath();
   g.fillStyle=f.black?'#112323':'#fffae7';g.fill();
   g.lineJoin='round';g.lineWidth=.011;g.strokeStyle='#101712b0';g.stroke();
 }
 const shade=g.createRadialGradient(-.38,-.55,.04,-.21,-.29,1.32);
 for(const [n,color] of [[0,'#ffffee59'],[.35,'#fffbdf08'],[.65,'#1442394a'],[.89,'#001b20d9'],[1,'#8fffcaab']])shade.addColorStop(n,color);
 disc(0,0,1,shade);g.restore();
}
function unmarked(){
 plane(.22,()=>{
   g.rotate(-.35);g.scale(1,.79);
   for(let k=-7;k<=7;k+=2){g.fillStyle='#9bf9be08';g.fillRect(k*.42,-3,.42,6)}
   g.strokeStyle='#d7ffcb40';g.lineWidth=.009;
   g.strokeRect(-1.23,-2.1,2.46,4.2);
   g.strokeRect(-.76,-2.1,1.52,.65);g.strokeRect(-.76,1.45,1.52,.65);
   g.beginPath();g.arc(0,0,1.045,0,TAU);g.stroke();
   line([[-1.23,0],[1.23,0]],'#d7ffcb40',.009);
 });
 halo(.1,0,1.28,'#6aff9052');
 dust(241,114,'#f9ffcb95');
 plane(.56,()=>{
   const route=[[-1.05,.2],[-.78,-.63],[.31,-.85],[.89,-.27],[.66,.68],[-.25,.93],[-1.05,.2]];
   g.setLineDash([.028,.035]);g.lineDashOffset=-t*.045;
   line(route,'#e3ffa3b5',.008);g.setLineDash([]);
   for(const [a,b] of route){disc(a,b,.052,'#f3ffe7');disc(a,b,.033,'#145b48')}
   for(const [a,b] of [[-.26,-.97],[.82,.22],[-.84,.78]]){
     line([[a-.042,b-.042],[a+.042,b+.042]],'#c8f5bfa6',.012);
     line([[a-.042,b+.042],[a+.042,b-.042]],'#c8f5bfa6',.012);
   }
 });
 plane(1,()=>{
   g.save();g.translate(.05,.84);g.scale(1,.18);halo(0,0,.77,'#000d16bd');g.restore();
   g.translate(0,.045*sin(1.5*t));football();
 });
 plane(1.54,()=>{
   for(const [a,b,s] of [[-.78,-.63,'14'],[.66,.68,'10']]){
     const h=b+.025*sin(t*1.6+a*4);
     disc(a,h+.025,.162,'#0b3026');disc(a,h,.162,'#ffffe9');
     disc(a,h,.142,'#ceff74');label(s,a,h,.151,'#103f2e',900);
   }
 });
}

function periodic(){
 plane(.15,()=>{
   g.rotate(-.16);
   for(let i=-25;i<=22;i++){
     const ink=i%5?'#9fbffd16':'#b5dcff29';
     line([[-4,i*.155],[4,i*.155]],ink,.0025);
     line([[i*.155,-3],[i*.155,3]],ink,.0025);
   }
 });
 halo(0,0,1.27,'#799aff5c');dust(3474,100,'#fff8c6a6');
 const colors=[['#ffd36e','#c37825'],['#98f7e6','#1d9d93'],['#ffa498','#be5566']];
 const orbit=(i,a)=>turn([cos(a)*1.06,sin(a)*1.06,0],0,1.26+.23*y+.11*cos(t*.41+i),i*PI/3-.26+.19*x+.078*t);
 function orbits(front){
   for(let i=0;i<3;i++){
     const [c,shade]=colors[i],start=front?0:PI;
     const point=orbit(i,t*(.78+i*.16)+i*TAU/3+.4*x);
     const arc=Array.from({length:81},(_,k)=>orbit(i,start+k*PI/80));
     line(arc,c+'29',.026);line(arc,c+(front?'e0':'78'),front?.007:.004);
     if((point[2]>=0)===front){
       const [a,b,z]=point;
       halo(a,b,.23,c+'73');bead(a,b,.068+z*.018,c,shade);
     }
   }
 }
 plane(.8,()=>{
   orbits(false);
   const atoms=Array.from({length:17},(_,i)=>{
     const v=i/8-1,d=sqrt(1-v*v);
     return [...turn([cos(i*2.4)*d*.236,v*.236,sin(i*2.4)*d*.236],t*.22+x,.3+y*.72),i%3];
   });
   for(const [a,b,z,k] of atoms.sort((a,b)=>a[2]-b[2]))bead(a,b,.135+z*.08,...colors[k]);
   orbits(true);
 });
 plane(1.42,()=>{
   for(const [a,b,mark,k,r] of [[-.79,-.73,'π',0,-.15],[.82,.47,'∑',2,.16],[-.48,.88,'x²',1,.09]]){
     g.save();g.translate(a,b+.04*sin(t*1.1+k*2.1));g.rotate(r+.05*sin(t+k));
     g.beginPath();g.roundRect(-.143,-.143,.286,.286,.06);
     g.fillStyle=colors[k][0];g.fill();label(mark,0,0,.16,'#14233f',900);g.restore();
   }
 });
}

function hunch(){
 plane(.15,()=>{
   g.save();g.translate(0,-.29);g.rotate(t*.018);
   for(let i=0;i<32;i++){
     g.rotate(TAU/32);g.fillStyle='#fff8df47';g.beginPath();g.moveTo(0,0);g.lineTo(-.14,3.1);g.lineTo(.14,3.1);g.fill();
   }
   g.restore();
 });
 const rand=random(411);
 const palette=['#463670','#596ae2','#f45949','#e34154','#1d7969','#844381'];
 // Different rows follow the viewer by different amounts.
 for(let row=0;row<5;row++)plane(.38+row*.26,()=>{
   const size=.124+row*.029,step=size*2.16;
   for(let k=-5;k<=5;k++){
     const a=(k+(row%2)*.5)*step,b=.047+row*.193+a*a*.32+.055*rand()+.033*sin(t*2+4*a+row*1.4);
     const ink=palette[Math.floor(rand()*palette.length)];
     g.save();g.translate(a,b);g.rotate(.12*sin(t+row+k)+x*.085);
     g.scale(size,size);
     g.beginPath();g.roundRect(-1,.04,2,4.6,[.86,.86,.22,.22]);g.fillStyle=ink;g.fill();
     disc(0,-.86,.79,ink);
     const blink=sin(t*1.7+k*9+row*7)>.996;
     for(const eye of [-.254,.254]){
       if(blink){line([[eye-.13,-.95],[eye+.13,-.95]],'#fffbe4',.064);continue}
       disc(eye,-.92,.203,'#fff9ea');
       disc(eye+.11*clamp(x-a,-1,1),-.98+.062*y,.097,'#251635');
     }
     if(rand()>.46){
       g.beginPath();g.arc(0,-.63,.15,.19,PI-.19);g.strokeStyle='#211431';g.lineWidth=.052;g.stroke();
     }else disc(0,-.515,.087,'#271d36');
     g.restore();
   }
 });
 plane(1.3,()=>{
   g.save();g.translate(.03,-.602+.036*sin(t*1.57));g.rotate(-.09+x*.13);
   g.fillStyle='#fff9e8';g.strokeStyle='#381627';g.lineWidth=.016;g.lineJoin='round';
   g.beginPath();g.moveTo(-.13,.261);g.lineTo(-.235,.41);g.lineTo(.018,.261);
   g.lineTo(.196,.261);g.arc(.196,0,.261,PI*.5,-PI*.5,true);g.lineTo(-.196,-.261);
   g.arc(-.196,0,.261,-PI*.5,PI*.5,true);g.closePath();g.fill();g.stroke();
   label('?',0,-.015,.448,'#391732',900);g.restore();
   for(const side of [-1,1])for(let i=-1;i<=1;i++){
     const b=-.61+.095*i;
     line([[side*.555,b],[side*(.67-.04*abs(i)),b+i*.054]],'#592442',.026);
   }
 });
}


const network=(()=>{
 const rand=random(39),pts=[],edges=[];
 for(let i=0;i<148;i++){
   const a=rand()*TAU,r=.32+rand()**.59*1.02;
   pts.push([cos(a)*r,sin(a)*r,rand()*1.7-.85]);
 }
 pts.forEach(([x,y,z],i)=>{
   for(let j=0;j<i;j++){
     const [u,v,w]=pts[j];
     if(hypot(x-u,y-v,(z-w)*.39)<.36)edges.push([i,j]);
   }
 });
 return {pts,edges};
})();
function web(){
 halo(0,0,1.27,'#ec627635');dust(6453,135,'#fff0cdac');
 const pts=network.pts.map(([a,b,z],i)=>{
   const [p,q,r]=turn([a,b,z],x*.42+.13*sin(t*.29),y*.32,.029*t);
   const k=.89+.17*r;
   return [p*k-x*.074*k,q*k-y*.07*k+.018*sin(i+t)+travel*.16*k,r];
 });
 for(const [a,b] of network.edges)line([pts[a],pts[b]],'#ffc1c237',.003);
 for(const [a,b,z] of pts)disc(a,b,.011*(z+1.8),z>0?'#ffa495ae':'#b8abff8a');
 const names=['Messi','Henry','Iniesta','Ronaldinho','Xavi','Puyol'];
 // The highlighted players overlapped at Barcelona.
 const nodes=names.map((name,i)=>{
   const a=TAU*i/names.length-.42+.08*sin(t*.38),r=.824+.053*sin(i*317);
   return [r*cos(a)-x*.153,r*sin(a)-y*.127+.037*cos(i+t*.8)+.26*travel];
 });
 const centre=[-.1*x,.028*cos(t*.95)-y*.1+travel*.195];
 const highlights=['#ffc18a','#ffa4a9','#90f0dd','#e4b2ff','#93c9ff','#ffb69c'];
 for(let i=0;i<nodes.length;i++){
   const a=nodes[i],c=highlights[i];
   line([centre,a],c+'bc',.005);
   const u=(t*.19+i*.34)%1;
   disc(centre[0]+u*(a[0]-centre[0]),centre[1]+u*(a[1]-centre[1]),.014,c);
   const k=clamp(1-hypot((x-.44)*2-a[0],y*1.24-a[1]));
   halo(a[0],a[1],.21+k*.11,c+'47');disc(a[0],a[1],.052+k*.028,c);
   label(names[i],a[0],a[1]+(a[1]>0?.135:-.135),.065+.009*k,'#ffeedd');
 }
 const [a,b]=centre;
 halo(a,b,.46,'#ff8e877d');disc(a,b,.202,'#ffbda7');
 disc(a,b,.186,'#31152d');label('FCB',a,b,.103,'#ffdfca',900);
}

let flake=null;
async function specimen(){
 if(flake||!globalThis.DecompressionStream)return;
 try{
   const res=await fetch('/snowflake/series-0.bin');
   if(!res.ok)return;
   const bytes=new Uint8Array(await res.arrayBuffer());
   const data=bytes[0]===31?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json():JSON.parse(new TextDecoder().decode(bytes));
   const raw=atob(data[0].log),n=raw.length/8,cols=new Map();
   const read=(i,k)=>(raw.charCodeAt(i+n*k)|raw.charCodeAt(i+n*(k+1))<<8)<<16>>16;
   let radius=0;
   for(let i=0;i<n;i++){
     const a=read(i,0),b=read(i,2),h=read(i,4),id=a*1024+b;
     const u=a+b*.5,v=.8660254*b;
     radius=max(radius,hypot(u,v));
     if(!cols.has(id)||cols.get(id)[2]<h)cols.set(id,[u,v,h,read(i,6)]);
   }
   flake={points:[...cols.values()].sort((a,b)=>a[2]-b[2]),radius};
   invalidate();
 }catch{} // The geometric fern below is also the offline fallback.
}
function snowflake(){
 halo(0,0,1.41,'#408cd14d');dust(411,220,'#cbf1ff');
 plane(.25,()=>{
   for(let i=0;i<11;i++){
     const a=1.36*cos(i*4.1),b=1.1*sin(i*2.6+.062*t);
     halo(a,b,.09+.078*cos(i*2.7),'#b8e5ff2c');
   }
 });
 plane(1,()=>{
   g.save();g.rotate(.31+.052*t+.33*x);
   const angle=.16+.49*y+.13*sin(t*.6);
   g.scale(1,cos(angle));
   if(flake){
     const r=1.035/flake.radius,w=r*1.42;
     for(const [a,b,z,born] of flake.points){
       const lum=.52+.16*cos(.08*born+.8*t)+.19*sin(.1*a+.042*b+t)+.065*z;
       g.fillStyle=lum>.75?'#f5ffff':lum>.48?'#a3dfff':lum>.25?'#5ca5de':'#2e689e';
       g.fillRect(a*r-w/2,b*r-w/2-z*r*sin(angle),w,w);
     }
   }else{
     const twig=(n,r)=>{
       line([[0,0],[r,0]],'#c0eaff',.004+r*.021);
       if(n)for(let i=1;i<=6;i++)for(let s of [-1,1]){
         g.save();g.translate(r*i/7,0);g.rotate(s*PI/3);twig(n-1,r*(.36-.042*i));g.restore();
       }
     };
     for(let i=0;i<6;i++){g.rotate(PI/3);twig(2,1)}
   }
   g.restore();
 });
 plane(1.78,()=>{
   for(let i=0;i<18;i++)halo(1.5*sin(i*98+.03*t),1.5-((i*.86+t*.07)%3),.04+.028*cos(i*1.9),'#c2e9ff69');
 });
}

const scenes={unmarked,periodic,hunch,web,snowflake};
function draw(ctx,id,width,height,top,portrait,time,mx,my,progress){
 g=ctx;t=time;x=mx;y=my;travel=progress;small=portrait;
 const room=small?max(160,top-42):height;
 unit=small?min(width*.365,room*.398):min(width*.24,height*.37);
 const cx=width*(small ? .504:.725),cy=small?42+room*.516:height*.5;
 g.clearRect(0,0,width,height);g.save();
 g.translate(cx,cy);g.scale(unit,unit);g.lineCap='round';g.lineJoin='round';
 scenes[id]();g.restore();
}
let invalidate=()=>{};
window.mountProjects=(flat,reduce,enabled)=>{
 const pages=Array.from(document.querySelectorAll('.work'),section=>({
   section,canvas:section.querySelector('canvas'),words:section.querySelector('.words'),visible:false
 }));
 const hero=document.querySelector('.hero'),body=document.body;
 const mobile=matchMedia('(max-aspect-ratio:9/10), (max-width:750px) and (orientation:portrait)');
 let mx=0,my=0,tx=0,ty=0,dirty=true,raf=0,stamp=0,showingHome=null,clock=0,requested=false;
 const queue=()=>{if(!raf&&!document.hidden)raf=requestAnimationFrame(frame)};
 invalidate=()=>{dirty=true;queue()};
 const measure=()=>{
   const h=innerHeight;
   const home=hero.getBoundingClientRect().bottom>0;
   if(home!==showingHome){
     showingHome=home;
     if(home)flat.start();else flat.stop();
   }
   body.classList.toggle('in-work',hero.getBoundingClientRect().bottom<h*.48);
   for(const p of pages){
     const rect=p.section.getBoundingClientRect();
     p.visible=rect.top<h&&rect.bottom>0;
     if(p.section.id==='snowflake'&&!requested&&rect.top<h*1.65){
       requested=true;specimen();
     }
     if(!p.visible){
       if(p.canvas.width>1)p.canvas.width=p.canvas.height=1;
       continue;
     }
     const w=p.w=rect.width,b=p.h=rect.height;
     if(w<=0||b<=0){p.visible=false;continue}
     p.progress=clamp(rect.top/h,-1,1);
     const ratio=min(window.devicePixelRatio||1,2,Math.sqrt(2200000/(w*b)));
     const W=Math.round(w*ratio),H=Math.round(b*ratio);
     if(p.canvas.width!==W||p.canvas.height!==H){p.canvas.width=W;p.canvas.height=H}
     p.ctx=p.canvas.getContext('2d');
     p.ctx.setTransform(W/w,0,0,H/b,0,0);
     p.top=p.words.offsetTop;
     p.canvas.style.setProperty('--edge',p.top+'px');
   }
 };
 function frame(now){
   raf=0;
   const dt=clamp((now-stamp)/1000,0,.06),motion=!reduce&&enabled();
   if(!dirty&&dt<.022){queue();return}
   if(dirty)measure();
   dirty=false;stamp=now;
   if(motion)clock+=dt;
   const k=1-Math.exp(-dt*6.7);
   mx=motion?mx+(tx-mx)*k:0;my=motion?my+(ty-my)*k:0;
   let live=false;
   for(const p of pages){
     if(!p.visible)continue;
     live=true;
     const progress=motion?p.progress:0;
     p.words.style.setProperty('--lx',(mx*8).toFixed(2)+'px');
     p.words.style.setProperty('--ly',(my*5-progress*min(38,p.h*.043)).toFixed(2)+'px');
     if(p.ctx)draw(p.ctx,p.section.id,p.w,p.h,p.top,mobile.matches,clock,mx,my,progress);
   }
   if(live&&motion)queue();
 }
 addEventListener('pointermove',e=>{
   if(reduce)return;
   tx=clamp(e.clientX/innerWidth*2-1,-1,1);ty=clamp(e.clientY/innerHeight*2-1,-1,1);
 },{passive:true});
 const rest=()=>{tx=ty=0};
 document.addEventListener('pointerleave',rest);
 addEventListener('pointerup',e=>{if(e.pointerType==='touch')rest()});
 addEventListener('pointercancel',rest);
 addEventListener('resize',invalidate);
 addEventListener('scroll',invalidate,{passive:true});
 addEventListener('pageshow',invalidate);
 document.getElementById('fxbtn').addEventListener('click',invalidate);
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){cancelAnimationFrame(raf);raf=0;flat.stop();showingHome=null}else invalidate();
 });
 if(document.fonts)document.fonts.ready.then(invalidate);
 invalidate();
};
})();