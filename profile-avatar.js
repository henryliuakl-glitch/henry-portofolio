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
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.32;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.1,40);
 camera.position.set(1.25,2.65,7.8);camera.lookAt(0,1.55,0);
 scene.add(new T.HemisphereLight('#f8ecda','#647787',2.3));
 const key=new T.DirectionalLight('#fff1db',3.5);key.position.set(-3,6,5);scene.add(key);
 const rim=new T.DirectionalLight('#8affdc',2.1);rim.position.set(3,4,-4);scene.add(rim);
 const fill=new T.DirectionalLight('#fff4e5',1.5);fill.position.set(4,1,5);scene.add(fill);
 const root=new T.Group();scene.add(root);
 const M=(color,roughness=.67)=>new T.MeshStandardMaterial({color,roughness});
 const skin=M('#efb58e',.67),skinShade=M('#d38d71'),hair=M('#191d22',.48),hairLight=M('#2b2c32',.55),shirt=M('#f5f0e8',.87),rib=M('#c7c9c4',.9),pants=M('#222b34',.85),shoe=M('#e8ece8',.62),sole=M('#b5c0c2',.87),mouth=M('#773a36'),teeth=M('#fff8e9'),eye=M('#30252a'),brow=M('#28242a'),blush=M('#db9380',.9);
 const sphere=new T.SphereGeometry(1,32,24);
 function ell(parent,mat,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){const m=new T.Mesh(sphere,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(rx,ry,rz);parent.add(m);return m}
 function capsule(parent,mat,a,b,r1,r2=r1){const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),m=new T.Mesh(new T.CapsuleGeometry((r1+r2)/2,Math.max(.02,d.length()-(r1+r2)),10,24),mat);m.position.copy(A).add(B).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());parent.add(m);return m}
 function tube(parent,mat,pts,r){const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));const o=new T.Mesh(new T.TubeGeometry(c,24,r,10,false),mat);parent.add(o);return o}
 // Relaxed sitting pose, articulated limbs, sculpted clothes and shoes.
 ell(root,pants,0,.66,0,.53,.38,.36);
 capsule(root,pants,[-.29,.70,.04],[-.68,.90,.51],.24);
 capsule(root,pants,[-.68,.90,.51],[-.40,.19,1.04],.20);
 capsule(root,pants,[.28,.68,.02],[.70,.46,.52],.24);
 capsule(root,pants,[.70,.46,.52],[-.10,.18,.82],.19);
 function sneaker(x,y,z,angle){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=angle;root.add(g);ell(g,sole,0,-.04,.07,.24,.085,.43);ell(g,shoe,0,.06,.04,.225,.155,.40);ell(g,shoe,0,.135,-.10,.175,.16,.23);for(let i=0;i<4;i++)tube(g,sole,[[-.10,.175,.02+i*.055],[0,.194,.04+i*.055],[.10,.175,.02+i*.055]],.012);return g}
 sneaker(-.41,.18,1.09,.28);sneaker(-.08,.16,.95,-.78);
 ell(root,shirt,0,1.20,0,.52,.64,.34,-.06);ell(root,shirt,0,.87,.02,.50,.18,.34);
 ell(root,rib,0,1.69,0,.26,.15,.24);
 ell(root,skin,0,1.77,0,.20,.22,.20);
 // One raised arm with a clearly readable thumbs-up.
 capsule(root,shirt,[-.38,1.49,0],[-.71,1.18,.14],.18);
 capsule(root,shirt,[-.71,1.18,.14],[-.74,1.57,.49],.15);
 ell(root,rib,-.74,1.57,.48,.153,.115,.145);
 const hand=new T.Group();hand.position.set(-.74,1.69,.52);hand.rotation.z=-.13;root.add(hand);
 ell(hand,skin,0,.03,0,.145,.17,.12);
 for(let i=0;i<4;i++)ell(hand,skin,.01,.11-i*.06,.075,.12,.038,.055);
 capsule(hand,skin,[-.10,.10,.01],[-.12,.30,.035],.065);
 ell(hand,skin,-.12,.29,.035,.062,.07,.062);
 // Relaxed supporting arm.
 capsule(root,shirt,[.40,1.49,0],[.65,1.04,.06],.18);
 capsule(root,shirt,[.65,1.04,.06],[.86,.70,.04],.14);
 ell(root,rib,.86,.70,.04,.12,.105,.12);
 ell(root,skin,.94,.64,.075,.16,.08,.13);
 for(let i=0;i<4;i++)ell(root,skin,.95+i*.04,.59,.16,.035,.045,.09);
 // Single continuous face surface, with facial features placed in front of the skin.
 const head=new T.Group();head.position.set(0,2.23,.01);root.add(head);
 ell(head,skin,0,0,0,.49,.555,.445);
 for(const x of [-.475,.475]){ell(head,skin,x,-.045,0,.098,.14,.087);ell(head,skinShade,x*1.025,-.045,.06,.036,.07,.018)}
 ell(head,skin,0,-.087,.442,.079,.085,.078);
 for(const x of [-.285,.285])ell(head,blush,x,-.17,.368,.081,.047,.013);
 for(const x of [-.195,.195]){
  ell(head,eye,x,.025,.422,.043,.055,.025);
  ell(head,teeth,x-.012,.043,.445,.012,.012,.006);
  tube(head,brow,[[x-.075,.143,.392],[x-.029,.163,.423],[x+.035,.16,.421],[x+.077,.139,.389]],.019);
 }
 // Smile follows the face curvature, rather than disappearing into an overlapping jaw.
 tube(head,mouth,[[-.137,-.223,.388],[-.07,-.264,.410],[0,-.278,.418],[.07,-.264,.410],[.137,-.223,.388]],.024);
 tube(head,teeth,[[-.085,-.245,.422],[0,-.258,.438],[.085,-.245,.422]],.015);
 // Custom scalp with a raised front hairline, lower sides and back.
 const vv=[],ii=[],N=64,R=16;
 for(let j=0;j<=R;j++)for(let i=0;i<=N;i++){const phi=i/N*Math.PI*2,front=Math.max(0,Math.cos(phi)),limit=1.95-.93*Math.pow(front,1.2),theta=j/R*limit;vv.push(.515*Math.sin(theta)*Math.sin(phi),.05+.565*Math.cos(theta),.465*Math.sin(theta)*Math.cos(phi));if(j<R&&i<N){const k=j*(N+1)+i;ii.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1)}}
 const scalp=new T.BufferGeometry();scalp.setAttribute('position',new T.Float32BufferAttribute(vv,3));scalp.setIndex(ii);scalp.computeVertexNormals();hair.side=T.DoubleSide;head.add(new T.Mesh(scalp,hair));
 for(let i=0;i<8;i++){const x=-.34+i*.092;const y=.47+.075*(1-Math.abs(x)/.4);tube(head,i%3===0?hairLight:hair,[[x,.375,.355],[x-.035,y,.30],[x+.035,.635,.065],[x+.10,.56,-.17]],.052)}
 for(const x of [-.465,.465])ell(head,hair,x,.11,-.045,.048,.145,.22,0,0,x>0?.07:-.07);
 // Small sweater seam and cuff accents.
 tube(root,rib,[[-.22,1.64,.15],[0,1.58,.26],[.22,1.64,.15]],.026);
 for(let j=0;j<3;j++)tube(root,rib,[[-.42,.94+j*.025,.22],[0,.88+j*.025,.34],[.42,.94+j*.025,.22]],.007);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let visible=true,raf=0,rx=0,ry=0,last=0;const target={x:0,y:0};
 parent.addEventListener('pointermove',e=>{const r=parent.getBoundingClientRect();target.y=(e.clientX-r.left-r.width/2)/r.width*.26;target.x=(e.clientY-r.top-r.height/2)/r.height*.12});
 parent.addEventListener('pointerleave',()=>{target.x=target.y=0});
 function resize(){const r=parent.getBoundingClientRect();if(r.width<1||r.height<1)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();renderer.render(scene,camera)}
 function draw(t){raf=0;if(!visible||document.hidden)return;const dt=last?Math.min(.05,(t-last)/1000):.016;last=t;const n=Math.min(1,dt*5);rx+=(target.x-rx)*n;ry+=(target.y-ry)*n;root.rotation.y=reduced?0:ry;head.rotation.y=reduced?0:ry*.28;head.rotation.x=reduced?0:rx*.5;root.position.y=reduced?0:Math.sin(t*.0016)*.027;hand.rotation.z=-.13+(reduced?0:Math.sin(t*.0023)*.035);renderer.render(scene,camera);if(!reduced)raf=requestAnimationFrame(draw)}
 function resume(){last=0;if(!raf&&visible&&!document.hidden){if(reduced)renderer.render(scene,camera);else raf=requestAnimationFrame(draw)}}
 new ResizeObserver(resize).observe(parent);new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)resume();else{cancelAnimationFrame(raf);raf=0}}).observe(parent);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else resume()});
 resize();resume();
 }catch(error){console.warn('Mascot WebGL unavailable',error);fallback()}
}
if('IntersectionObserver'in window){const ob=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){ob.disconnect();init()}},{rootMargin:'300px'});ob.observe(parent)}else init();
}
