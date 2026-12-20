// Custom, photo-inspired real-time 3D mascot. No external model asset required.
const canvas=document.getElementById('henry-avatar');
if(canvas){
const parent=canvas.parentElement;
function fallback(){
 const el=document.createElement('div');el.style.cssText='position:absolute;inset:0;display:grid;place-items:center';
 el.innerHTML='<svg viewBox="0 0 250 290" style="width:90%;height:95%" role="img" aria-label="Henry Liu, stylised portrait"><defs><radialGradient id="face" cx=".35" cy=".25" r=".9"><stop stop-color="#ffd9b9"/><stop offset="1" stop-color="#c88661"/></radialGradient><linearGradient id="shirt" x2=".8" y2="1"><stop stop-color="#fffaf1"/><stop offset="1" stop-color="#9ba6a6"/></linearGradient><linearGradient id="hair" x2="1" y2="1"><stop stop-color="#464141"/><stop offset=".5" stop-color="#161d21"/><stop offset="1" stop-color="#101719"/></linearGradient></defs><ellipse cx="132" cy="264" rx="87" ry="12" fill="#10272d" opacity=".5"/><path d="M77 150Q125 128 169 152L185 215 72 215Z" fill="url(#shirt)"/><path d="M91 207Q53 218 65 244L137 263 151 242 118 217Z" fill="#20282e"/><path d="M154 208Q184 210 193 235L175 257 118 263 111 243Z" fill="#29343b"/><ellipse cx="142" cy="260" rx="28" ry="11" fill="#f1f1e8"/><ellipse cx="170" cy="254" rx="25" ry="10" fill="#f1f1e8"/><rect x="113" y="122" width="27" height="32" rx="12" fill="url(#face)"/><ellipse cx="126" cy="88" rx="49" ry="58" fill="url(#face)"/><ellipse cx="78" cy="93" rx="8" ry="14" fill="#d99a77"/><ellipse cx="174" cy="93" rx="8" ry="14" fill="#d99a77"/><path d="M78 73Q58 25 105 16Q143 0 174 32L178 72 165 55Q157 38 142 41Q119 64 94 53Z" fill="url(#hair)"/><path d="M92 81Q103 75 113 81M140 81Q152 75 161 81" fill="none" stroke="#3b302d" stroke-width="5" stroke-linecap="round"/><path d="M93 95Q103 85 113 95M140 95Q150 85 160 95" fill="none" stroke="#3e302d" stroke-width="3" stroke-linecap="round"/><path d="M109 113Q125 124 144 111Q141 137 126 135Q113 133 109 113" fill="#642e31"/><path d="M112 115Q126 121 141 114L139 120Q126 125 114 121" fill="#fff9ef"/><path d="M72 164Q54 148 47 167L56 200 89 208" fill="none" stroke="url(#shirt)" stroke-width="26" stroke-linecap="round"/><rect x="39" y="146" width="27" height="30" rx="10" fill="url(#face)"/><rect x="45" y="127" width="11" height="26" rx="6" fill="url(#face)"/><path d="M171 163L193 207" stroke="url(#shirt)" stroke-width="23" stroke-linecap="round"/><ellipse cx="195" cy="215" rx="13" ry="8" fill="url(#face)"/></svg>';
 canvas.hidden=true;parent.append(el);
}
let started=false;
async function init(){
 if(started)return;started=true;
 try{
 const T=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.16;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.1,40);
 camera.position.set(1.12,2.55,7.0);camera.lookAt(0,1.48,.12);
 scene.add(new T.HemisphereLight('#fff3e9','#808b99',1.45));
 const key=new T.DirectionalLight('#fff0dd',3.0);key.position.set(-3,6,5);scene.add(key);
 const rim=new T.DirectionalLight('#a4e6e2',1.4);rim.position.set(3,4,-4);scene.add(rim);
 const fill=new T.DirectionalLight('#fff8ef',.95);fill.position.set(4,1,5);scene.add(fill);
 const root=new T.Group();scene.add(root);
 const M=(color,roughness=.67)=>new T.MeshStandardMaterial({color,roughness});
 const skin=M('#efb28e',.74),skinShade=M('#d38d71'),hair=M('#191b21',.40),hairLight=M('#22252e',.43),shirt=M('#f5f0e8',.87),rib=M('#c7c9c4',.9),pants=M('#222b34',.85),shoe=M('#e8ece8',.62),sole=M('#b5c0c2',.87),mouth=M('#773a36'),teeth=M('#fff8e9'),eye=M('#30252a'),brow=M('#28242a'),blush=M('#db9380',.9);
 const sphere=new T.SphereGeometry(1,32,24);
 function ell(parent,mat,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){const m=new T.Mesh(sphere,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(rx,ry,rz);parent.add(m);return m}
 function capsule(parent,mat,a,b,r1,r2=r1){const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),m=new T.Mesh(new T.CapsuleGeometry((r1+r2)/2,Math.max(.02,d.length()-(r1+r2)),10,24),mat);m.position.copy(A).add(B).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());parent.add(m);return m}
 function tube(parent,mat,pts,r){const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));const o=new T.Mesh(new T.TubeGeometry(c,24,r,10,false),mat);parent.add(o);return o}

 // Sculpted, connected surfaces with varying cross-sections instead of separate capsule limbs.
 function sweep(parent,mat,points,radii,depth=1,fold=0){
   const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
   const n=48,k=32,frames=curve.computeFrenetFrames(n,false),v=[],idx=[];
   for(let j=0;j<=n;j++){
     const t=j/n,center=curve.getPointAt(t),u=t*(radii.length-1),i=Math.min(radii.length-2,Math.floor(u)),f=u-i;
     const rr=T.MathUtils.lerp(radii[i],radii[i+1],f);
     for(let h=0;h<=k;h++){
       const q=h/k*Math.PI*2,wr=rr*(1+fold*Math.sin(t*31+q*2)*Math.sin(Math.PI*t));
       const p=center.clone().addScaledVector(frames.normals[j],Math.cos(q)*wr).addScaledVector(frames.binormals[j],Math.sin(q)*wr*depth);
       v.push(p.x,p.y,p.z);if(j<n&&h<k){const l=j*(k+1)+h;idx.push(l,l+1,l+k+1,l+1,l+k+2,l+k+1)}
     }
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();
   const obj=new T.Mesh(g,mat);parent.add(obj);return obj
 }
 function sculpt(parent,mat,x,y,z,sx,sy,sz,fn){
   const geo=new T.SphereGeometry(1,64,44),p=geo.attributes.position;
   for(let i=0;i<p.count;i++){let a=p.getX(i),b=p.getY(i),c=p.getZ(i);let q=fn(a,b,c);p.setXYZ(i,q[0],q[1],q[2])}geo.computeVertexNormals();
   const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o
 }
 function seam(parent,mat,points,r=.009){return tube(parent,mat,points,r)}
 const clothShadow=M('#bcbdb9',.97), knit=M('#e4e1d8',.94), denim=M('#303238',.93), lace=M('#f4f0e9',.9), skinWarm=M('#f3bc98',.72);
 const perchMat=M('#27776b',.95);
 // A sculptural seat provides a believable support for the relaxed pose.
 ell(scene,perchMat,.08,-.29,-.26,1.42,.56,.93);
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;const sx=shadowCanvas.getContext('2d'),sg=sx.createRadialGradient(64,64,0,64,64,64);sg.addColorStop(0,'rgba(4,20,21,.62)');sg.addColorStop(1,'rgba(4,20,21,0)');sx.fillStyle=sg;sx.fillRect(0,0,128,128);
 const shadow=new T.Mesh(new T.PlaneGeometry(2.0,1.3),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.set(.02,.272,.02);scene.add(shadow);
 // Natural asymmetric seated posture. Continuous trousers and draped sweatshirt.
 sculpt(root,pants,0,.69,-.08,.53,.29,.34,(x,y,z)=>[x*(1+.06*Math.cos(y*3)),y,z]);
 sweep(root,pants,[[-.26,.75,-.04],[-.43,1.05,.26],[-.48,1.13,.61],[-.45,.82,.82],[-.39,.34,.94]],[.225,.245,.235,.19,.135],.94,.045);
 sweep(root,pants,[[.23,.73,-.05],[.52,.52,.27],[.41,.37,.67],[.09,.25,1.03],[-.09,.19,1.22]],[.235,.23,.205,.16,.125],.94,.045);
 // Subtle seams follow the garment's surface.
 seam(root,denim,[[-.64,1.03,.35],[-.69,1.04,.54],[-.63,.82,.78],[-.51,.42,.97]],.012);
 seam(root,denim,[[.61,.51,.43],[.55,.42,.69],[.28,.28,1.01],[-.02,.21,1.24]],.012);
 function sneaker(x,y,z,angle){
   const g=new T.Group();g.position.set(x,y,z);g.rotation.y=angle;root.add(g);
   sculpt(g,sole,0,-.052,.075,.218,.069,.37,(x,y,z)=>[x*(1-.13*z),Math.max(-.64,y),z]);
   sculpt(g,shoe,0,.035,.07,.207,.139,.35,(x,y,z)=>[x*(1-.14*z),y*(z>0?.7:1),z]);
   ell(g,shoe,0,.137,-.11,.159,.16,.188);
   ell(g,knit,0,.154,.018,.12,.084,.18,-.15);
   seam(g,clothShadow,[[-.18,.01,.25],[-.10,.085,.365],[.07,.09,.367],[.18,.015,.25]],.009);
   for(let i=0;i<5;i++)seam(g,lace,[[-.084,.148-i*.006,-.035+i*.044],[0,.167-i*.006,-.02+i*.044],[.084,.148-i*.006,-.035+i*.044]],.013);
   return g
 }
 sneaker(-.40,.25,1.03,.10);sneaker(-.08,.12,1.30,-.25);
 sculpt(root,shirt,0,1.29,-.075,.49,.65,.34,(x,y,z)=>[x*(.9+.13*y),y,z*(1+.035*Math.sin(9*y+3*x))]);
 ell(root,knit,0,.79,-.055,.43,.11,.29);
 // High collar and knitted folds.
 ell(root,skin,0,1.84,-.035,.16,.21,.17);
 const collar=new T.Mesh(new T.CylinderGeometry(.205,.24,.19,40,1,true),knit);collar.position.set(0,1.83,-.035);root.add(collar);
 for(let i=0;i<3;i++){const o=new T.Mesh(new T.TorusGeometry(.207+i*.005,.012,6,48),knit);o.rotation.x=Math.PI/2;o.position.set(0,1.89-i*.047,-.035);root.add(o)}
 const up=[[-.32,1.61,-.075],[-.55,1.43,.025],[-.67,1.22,.13],[-.76,1.40,.35],[-.69,1.66,.49]];
 sweep(root,shirt,up,[.185,.185,.152,.136,.111],.97,.042);
 const support=[[.35,1.60,-.09],[.55,1.39,-.04],[.64,1.10,-.07],[.77,.76,-.14],[.94,.49,-.10]];
 sweep(root,shirt,support,[.19,.185,.162,.133,.109],.95,.045);
 ell(root,knit,-.69,1.66,.49,.113,.079,.112);
 ell(root,knit,.94,.49,-.10,.117,.085,.11,0,0,.48);
 // Five tapered fingers with an integrated palm; thumb remains distinct.
 const hand=new T.Group();hand.position.set(-.69,1.74,.51);hand.rotation.z=-.13;root.add(hand);
 sculpt(hand,skin,0,.022,0,.119,.139,.09,(x,y,z)=>[x*(.93+.10*y),y,z]);
 for(let i=0;i<4;i++){let y=.084-i*.046;sweep(hand,skin,[[.085,y,-.024],[.113,y,.041],[.045,y,.087],[-.021,y,.078]],[.031,.033,.031,.012],.92)}
 sweep(hand,skin,[[-.075,.056,.013],[-.109,.146,.027],[-.117,.234,.034],[-.107,.275,.039]],[.049,.044,.037,.006],.96);
 ell(root,skin,.99,.405,-.055,.14,.064,.12,0,0,.13);
 for(let i=0;i<4;i++){const x=.92+i*.05;sweep(root,skin,[[x,.413,.003],[x+.018,.38,.089],[x+.021,.365,.137]],[.025,.024,.007],.91)}
 sweep(root,skin,[[.90,.42,-.10],[.84,.38,-.04],[.84,.36,.013]],[.033,.028,.006],.92);
 // Deliberately shaped face with narrower jaw, full cheeks and a soft nose bridge.
 const head=new T.Group();head.position.set(0,2.30,-.015);root.add(head);
 const faceX=.445,faceY=.535,faceZ=.414;
 function jaw(y){return 1-.19*Math.max(0,-y)**1.35+.034*Math.exp(-Math.pow((y+.15)/.32,2))}
 sculpt(head,skin,0,0,0,faceX,faceY,faceZ,(x,y,z)=>[x*jaw(y),y,z*(1+.035*Math.max(0,-y))]);
 function surface(x,y,offset=0){const yy=y/faceY,xx=x/(faceX*jaw(yy));return faceZ*(1+.035*Math.max(0,-yy))*Math.sqrt(Math.max(.045,1-xx*xx-yy*yy))+offset}
 function feature(mat,coords,r){return seam(head,mat,coords.map(([x,y])=>[x,y,surface(x,y,.012)]),r)}
 for(const x of [-.421,.421]){
   ell(head,skin,x,-.052,-.01,.085,.133,.085,0,0,x>0?.12:-.12);
   ell(head,skinShade,x*1.025,-.044,.052,.032,.066,.017);
 }
 sculpt(head,skin,0,-.060,.382,.075,.142,.055,(x,y,z)=>[x*(1-.28*y),y,z]);
 ell(head,skinWarm,0,-.12,.427,.075,.052,.056);
 for(const side of [-1,1]){
   const x=side*.181;
   feature(eye,[[x-.083,.010],[x-.048,.043],[x,.052],[x+.048,.039],[x+.083,.005]],.023);
   feature(brow,[[x-.095,.134],[x-.045,.171],[x+.029,.173],[x+.085,.144]],.028);
   // Small warm cheek tint, embedded into the face rather than floating on it.
   ell(head,blush,side*.271,-.132,surface(side*.271,-.132,-.009),.071,.047,.018,0,side*.21,0)
 }
 // Open smile as a curved surface, not a line pasted over an ellipsoid.
 function smilePatch(mat,top,bottom,span,offset){
   const v=[],idx=[],n=36;
   for(let j=0;j<=n;j++){let t=j/n*2-1,x=t*span,y1=top(t),y2=bottom(t);for(const y of [y1,y2])v.push(x,y,surface(x,y,offset));if(j<n){let k=j*2;idx.push(k,k+1,k+2,k+1,k+3,k+2)}}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();mat.side=T.DoubleSide;head.add(new T.Mesh(g,mat))
 }
 const smileTop=t=>-.205+.038*t*t,smileBottom=t=>-.291+.124*t*t;
 smilePatch(mouth,smileTop,smileBottom,.151,.014);
 smilePatch(teeth,t=>-.211+.023*t*t,t=>-.238+.05*t*t,.128,.018);
 feature(skinShade,[[-.080,-.304],[0,-.316],[.080,-.304]],.005);
 // Raised, continuous scalp and layered swept hair locks, each tapered at both ends.
 const vv=[],ii=[],N=72,R=22;
 for(let j=0;j<=R;j++)for(let i=0;i<=N;i++){const phi=i/N*Math.PI*2,front=Math.max(0,Math.cos(phi)),limit=1.96-.94*Math.pow(front,1.2)+.055*Math.sin(phi*2)*front,theta=j/R*limit;vv.push(.465*Math.sin(theta)*Math.sin(phi),.038+.55*Math.cos(theta),.445*Math.sin(theta)*Math.cos(phi));if(j<R&&i<N){const k=j*(N+1)+i;ii.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1)}}
 const scalp=new T.BufferGeometry();scalp.setAttribute('position',new T.Float32BufferAttribute(vv,3));scalp.setIndex(ii);scalp.computeVertexNormals();hair.side=T.DoubleSide;head.add(new T.Mesh(scalp,hair));
 for(let i=0;i<9;i++){const x=-.355+i*.084,side=x<.035?-1:1;const r=.073+.026*(1-Math.abs(x)/.37),h=.59+.065*(1-Math.abs(x)/.38);
   sweep(head,i%4===0?hairLight:hair,[[x,.31+Math.abs(x)*.17,.345],[x+side*.035,.46,.36],[x+side*.045,h,.21],[x+side*.02,h-.012,-.01],[x*.8,.48,-.25]],[.009,r*.83,r,r*.68,.008],.64,.018);
 }
 for(const side of [-1,1])for(let i=0;i<4;i++)sweep(head,hair,[[side*(.40-i*.022),.19+i*.06,.22],[side*(.458-i*.018),.32+i*.047,.10],[side*(.405-i*.018),.37+i*.04,-.22]],[.008,.049,.006],.66);
 // Fine garment construction details follow the main curves.
 for(let j=0;j<3;j++)seam(root,knit,[[-.35,.85+j*.026,.13],[0,.80+j*.026,.254],[.35,.85+j*.026,.13]],.007);
 seam(root,clothShadow,[[-.44,1.46,.17],[-.40,1.32,.207],[-.38,1.19,.22]],.008);
 seam(root,knit,[[.43,1.45,.14],[.48,1.37,.11],[.51,1.30,.10]],.010);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let visible=true,raf=0,rx=0,ry=0,last=0;const target={x:0,y:0};
 parent.addEventListener('pointermove',e=>{const r=parent.getBoundingClientRect();target.y=(e.clientX-r.left-r.width/2)/r.width*.26;target.x=(e.clientY-r.top-r.height/2)/r.height*.12});
 parent.addEventListener('pointerleave',()=>{target.x=target.y=0});
 function resize(){const r=parent.getBoundingClientRect();if(r.width<1||r.height<1)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();renderer.render(scene,camera)}
 function draw(t){raf=0;if(!visible||document.hidden)return;const dt=last?Math.min(.05,(t-last)/1000):.016;last=t;const n=Math.min(1,dt*5);rx+=(target.x-rx)*n;ry+=(target.y-ry)*n;root.rotation.y=reduced?0:ry;head.rotation.y=reduced?0:ry*.28;head.rotation.x=reduced?0:rx*.5;root.position.y=reduced?0:Math.sin(t*.0016)*.009;hand.rotation.z=-.13+(reduced?0:Math.sin(t*.0023)*.035);renderer.render(scene,camera);if(!reduced)raf=requestAnimationFrame(draw)}
 function resume(){last=0;if(!raf&&visible&&!document.hidden){if(reduced)renderer.render(scene,camera);else raf=requestAnimationFrame(draw)}}
 new ResizeObserver(resize).observe(parent);new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)resume();else{cancelAnimationFrame(raf);raf=0}}).observe(parent);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else resume()});
 resize();resume();
 }catch(error){console.warn('Mascot WebGL unavailable',error);fallback()}
}
if('IntersectionObserver'in window){const ob=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){ob.disconnect();init()}},{rootMargin:'300px'});ob.observe(parent)}else init();
}
