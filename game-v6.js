// A small real-time 3D road world. All geometry is original and procedural.
export async function startDrive(){
const T=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
const host=document.querySelector('#drive'),canvas=document.querySelector('#drive-world');
const $=id=>document.getElementById(id), mobile=matchMedia('(max-width:760px)').matches, reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const renderer=new T.WebGLRenderer({canvas,antialias:!mobile,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?1.35:1.8));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const scene=new T.Scene();scene.background=new T.Color('#48576a');scene.fog=new T.Fog('#657b83',80,180);
const camera=new T.OrthographicCamera(-15,15,10,-10,.1,260);
const hemi=new T.HemisphereLight('#b1d9f5','#765378',1.65);scene.add(hemi);
const sun=new T.DirectionalLight('#ffba88',3.4);sun.position.set(-31,27,-16);sun.castShadow=true;sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);sun.shadow.camera.left=-28;sun.shadow.camera.right=28;sun.shadow.camera.top=28;sun.shadow.camera.bottom=-28;sun.shadow.camera.near=.1;sun.shadow.camera.far=100;sun.shadow.normalBias=.025;sun.shadow.bias=-.0003;scene.add(sun,sun.target);const rim=new T.DirectionalLight('#75c8ce',.65);rim.position.set(20,12,35);scene.add(rim);
const M=(c,extra={})=>new T.MeshStandardMaterial({color:c,roughness:.87,...extra});
const mat={grass:M('#8c9a52'),road:M('#303749'),curb:M('#d5b799'),path:M('#e6ad85'),white:M('#fff0d3'),yellow:M('#edc95c'),dark:M('#263a40'),trunk:M('#755143'),glass:M('#294e66',{roughness:.3,metalness:.12}),silver:M('#d4dedf',{metalness:.48,roughness:.27}),rubber:M('#202826'),red:M('#bc4436'),green:M('#397957'),roof:M('#687d71'),cream:M('#f4dfb4')};
// Procedural surface grain in world coordinates; avoids stretched textures on long roads.
function surface(kind){const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d');q.fillStyle=kind==='road'?'#b9b9b9':'#d3d3d3';q.fillRect(0,0,256,256);let r=1337;const random=()=>{r=(r*1664525+1013904223)>>>0;return r/4294967296};if(kind==='road'){for(let i=0;i<7500;i++){const v=Math.floor(125+random()*100);q.fillStyle='rgba('+v+','+v+','+v+',.30)';q.fillRect(random()*256,random()*256,1+random()*1.6,1+random()*1.6)}}else{q.strokeStyle='#a2a2a2';q.lineWidth=2;for(let y=0;y<256;y+=32){q.beginPath();q.moveTo(0,y);q.lineTo(256,y);q.stroke();for(let x=(y%64?16:0);x<256;x+=32){q.beginPath();q.moveTo(x,y);q.lineTo(x,y+32);q.stroke()}}}const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t}
mat.road.map=surface('road');mat.path.map=surface('pave');
const geometry=new Map();function cubeGeo(w,h,d){const k=[w,h,d].join(',');if(!geometry.has(k))geometry.set(k,new T.BoxGeometry(w,h,d));return geometry.get(k)}
function mesh(g,m,x=0,y=0,z=0,parent=scene,shadow=true){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=shadow;o.receiveShadow=true;parent.add(o);return o}
function box(w,h,d,m,x,y,z,parent=scene,shadow=true){return mesh(cubeGeo(w,h,d),m,x,y,z,parent,shadow)}
function cyl(r1,r2,h,m,x,y,z,parent=scene,n=12){return mesh(new T.CylinderGeometry(r1,r2,h,n),m,x,y,z,parent)}
const V=(x,z)=>new T.Vector3(x,0,z);
const points=[[0,-13],[0,0],[0,15],[1,28],[7,40],[10,52],[10,66],[10,73],[16.4,77.8],[20.4,85.8],[16.8,94.2],[10,98],[10,106],[6,118],[0,130],[0,144],[0,160]].map(p=>V(...p));
const route=new T.CatmullRomCurve3(points,false,'centripetal');route.arcLengthDivisions=1500;const length=route.getLength();
const at=d=>route.getPointAt(T.MathUtils.clamp(d/length,0,1)), tangent=d=>route.getTangentAt(T.MathUtils.clamp(d/length,0,1)).normalize();
const left=d=>{const t=tangent(d);return new T.Vector3(t.z,0,-t.x)};
const pos=(d,l=0)=>at(d).addScaledVector(left(d),l);
function nearest(x,z){let best=Infinity,bd=0;for(let d=0;d<=length;d+=.8){let p=at(d),a=(p.x-x)**2+(p.z-z)**2;if(a<best){best=a;bd=d}}return bd}
function strip(l1,l2,y,material,start=0,finish=length){const vertices=[],indices=[];let n=Math.max(2,Math.ceil((finish-start)/.65));for(let i=0;i<=n;i++){const d=start+(finish-start)*i/n,a=pos(d,l1),b=pos(d,l2);vertices.push(a.x,y,a.z,b.x,y,b.z);if(i<n){let k=i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);const uv=[];for(let i=0;i<vertices.length;i+=3)uv.push(vertices[i]/3,vertices[i+2]/3);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();const o=mesh(g,material,0,0,0,scene,false);o.material.side=T.DoubleSide;return o}
box(230,.3,245,mat.grass,0,-.2,72,scene,false);
strip(-5.05,5.05,.015,mat.path);strip(-3.85,3.85,.035,mat.curb);strip(-3.45,3.45,.06,mat.road);
strip(-3.23,-3.14,.075,mat.white);strip(3.14,3.23,.075,mat.white);
const dRound=nearest(18,86);
for(let d=4;d<length-1;d+=4)if(Math.abs(d-dRound)>14)strip(-.055,.055,.077,mat.white,d,Math.min(d+1.7,length));
function flat(w,d,m,x,z,y=.04){return box(w,.045,d,m,x,y,z,scene,false)}
// A compact roundabout with raised kerbs, planted centre and three connecting arms.
const islandX=10,islandZ=86;const ring=mesh(new T.RingGeometry(4.5,11.7,64),mat.road,islandX,.064,islandZ,scene,false);ring.rotation.x=-Math.PI/2;
const kerb=cyl(4.75,4.95,.23,mat.curb,islandX,.13,islandZ,scene,48);cyl(4.46,4.46,.18,M('#79965e'),islandX,.27,islandZ,scene,48);
flat(19,6.7,mat.road,-7,86,.043);flat(15,6.7,mat.road,27,86,.043);
for(let j=0;j<16;j++){const a=j*Math.PI/8;const x=islandX+3.7*Math.cos(a),z=islandZ+3.7*Math.sin(a);cyl(.36,.52,.43,j%2?M('#b6ac64'):M('#53784d'),x,.48,z,scene,7)}
flat(34,7.1,mat.path,10,66,.028);flat(34,6.2,mat.road,10,66,.06);for(let j=-4;j<=4;j++)flat(.42,2.0,mat.white,10+j*.64,61.8,.09);
flat(16,4.8,mat.road,-6,27,.043);
function label(text,sub='',bg='#234a39',fg='#fff2d4',width=512){const c=document.createElement('canvas');c.width=width;c.height=192;const q=c.getContext('2d');q.fillStyle=bg;q.fillRect(0,0,c.width,c.height);q.strokeStyle=fg;q.lineWidth=5;q.strokeRect(9,9,c.width-18,c.height-18);q.fillStyle=fg;q.textAlign='center';q.textBaseline='middle';q.font='bold 41px system-ui';q.fillText(text,c.width/2,sub?73:96,c.width-38);if(sub){q.font='600 23px system-ui';q.fillText(sub,c.width/2,128,c.width-36)}const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})}
function sign(d,l,title,sub){const p=pos(d,l),g=new T.Group();g.position.copy(p);g.rotation.y=-.15;scene.add(g);for(const x of [-.85,.85])box(.12,2.1,.12,mat.dark,x,1.05,0,g);box(2.3,.95,.14,mat.dark,0,2.08,0,g);mesh(new T.PlaneGeometry(2.2,.83),label(title,sub),0,2.08,-.078,g,false).rotation.y=Math.PI;mesh(new T.PlaneGeometry(2.2,.83),label(title,sub),0,2.08,.078,g,false);return g}
const stops=[
{z:12,title:'Research',name:'A foundation in science',metric:'MSc Physics · 2023',copy:'Machine learning and computational materials research at Harbin Institute of Technology. A second-author SCI publication and a master’s thesis.',href:'#research'},
{z:38,title:'Experience',name:'From research to practical work',metric:'2023–2025',copy:'A-Level physics teaching in English and hands-on swimming pool and residential facilities maintenance in Auckland.',href:'#experience'},
{z:65,title:'CuS Academy',name:'CuS Academy',metric:'100+ students served',copy:'Digital question banks, automated test generation, virtual laboratories and notebooks. 704 social followers and 53 registered accounts.',href:'#cus-case'},
{z:86,title:'Sine Driving',name:'Sine Driving School',metric:'1,000+ learners served',copy:'Content-led driving education brand with 2,766 Xiaohongshu followers and approximately 17,000 likes and saves.',href:'#sine-case'},
{z:118,title:'SafeInNZ',name:'Digital products & search',metric:'343 registered accounts',copy:'Theory quizzes, test routes, digital logbooks and AI tutor. Recorded first-page Google visibility and inclusion in a five-school ChatGPT recommendation test.',href:'#safeinnz-case'},
{z:150,title:'Contact',name:'Let’s talk.',metric:'Auckland, New Zealand',copy:'Open to full-time opportunities in business operations, digital growth and applied AI. Explore the full portfolio or get in touch.',href:'#contact'}
].map((s,i)=>({...s,d:nearest(i===3?18:i===1?6:i===2?10:i===4?6:0,s.z)}));
const beaconMat=M('#68f7db',{emissive:'#22bba8',emissiveIntensity:1.4});const beacons=[];
stops.forEach((s,i)=>{sign(s.d,-5.9,s.title,'PORTFOLIO  /  0'+(i+1));const p=pos(s.d,-4.2);const b=mesh(new T.TorusGeometry(.55,.055,6,24),beaconMat,p.x,1.15,p.z);b.rotation.x=Math.PI/2;beacons.push(b);flat(1.9,2.0,mat.path,p.x,p.z,.04)});
function groupAt(x,z){const g=new T.Group();g.position.set(x,0,z);scene.add(g);return g}
const houseColors=['#e2bf9a','#eed7bc','#7ca5a4','#dba480'],houseM=houseColors.map(c=>M(c));const roofM=['#4b6175','#9f6460','#537a78'].map(c=>M(c));
function building(x,z,n,large=false){const g=groupAt(x,z);g.rotation.y=(n%2?.12:-.10);const w=large?6.7:4.8,d=large?5.2:3.7,h=large?3.3:2.5;box(w,h,d,houseM[n%4],0,h/2,0,g);const roof=mesh(new T.CylinderGeometry(0,w*.75,1.7,4),roofM[n%3],0,h+.76,0,g);roof.rotation.y=Math.PI/4;roof.scale.z=d/w;box(.9,1.8,.08,mat.dark,.5,.9,-d/2-.05,g);for(let side of [-1,1]){box(1.35,.99,.1,mat.cream,side*1.45,1.52,-d/2-.06,g);box(1.2,.83,.12,mat.glass,side*1.45,1.52,-d/2-.12,g);box(.05,.88,.13,mat.cream,side*1.45,1.52,-d/2-.14,g);box(1.1,.9,.11,mat.glass,side*1.4,1.55,d/2+.06,g)}box(w*.6,.15,1,mat.path,0,.08,-d/2-.45,g);return g}
function fence(x,z,count,angle=0){const g=groupAt(x,z);g.rotation.y=angle;for(let j=0;j<count;j++){box(.12,.85,.12,mat.cream,j*.65,.42,0,g);if(j<count-1){box(.66,.10,.10,mat.cream,j*.65+.32,.27,0,g);box(.66,.10,.10,mat.cream,j*.65+.32,.65,0,g)}}}
const reserved=stops.map(s=>pos(s.d,-9));for(let d=8;d<length-10;d+=13){for(let side of [-1,1]){if(side<0&&stops.some(s=>Math.abs(s.d-d)<6))continue;const p=pos(d,side*(9+(Math.floor(d)%3)));if(Math.hypot(p.x-islandX,p.z-islandZ)<15||Math.abs(p.z-66)<6)continue;building(p.x,p.z,Math.floor(d)+(side>0?1:0));fence(p.x+2,p.z-2,5)}}
// Landmark districts are built separately below.
// Start plaza with a dimensional gateway and painted start line.
const start=at(12);const gate=groupAt(start.x,start.z);for(const x of [-4.7,4.7]){box(.5,3.6,.5,mat.dark,x,1.8,0,gate);box(.9,.26,.9,mat.curb,x,.13,0,gate)}box(10,.72,.46,mat.dark,0,3.8,0,gate);mesh(new T.PlaneGeometry(6.7,.64),label('HENRY LIU','THE PORTFOLIO DRIVE','#31563f'),0,3.8,-.24,gate,false).rotation.y=Math.PI;
for(let a=0;a<12;a++)for(let b=0;b<2;b++)if((a+b)%2===0)flat(.55,.55,mat.white,start.x-3.05+a*.55,start.z+b*.55,.095);
const flags=[];for(const side of [-1,1]){const p=pos(19,side*5.3),g=groupAt(p.x,p.z);cyl(.06,.08,3.1,mat.dark,0,1.55,0,g,8);const banner=mesh(new T.PlaneGeometry(.74,1.85,7,12),label('SINE','DRIVE / EXPLORE','#365e46','#f7e2a5',256),side*.42,2.07,0,g);banner.rotation.y=side*.1;flags.push(banner)}
const poleM=M('#63776e');function lamp(p){const g=groupAt(p.x,p.z);cyl(.075,.10,4,poleM,0,2,0,g,8);box(1.2,.10,.1,poleM,-.55,3.95,0,g);box(.45,.12,.25,mat.cream,-1.1,3.87,0,g)}
for(let d=20;d<length;d+=15)lamp(pos(d,4.7));
const signalD=nearest(10,66)-4;strip(0.1,3.2,.09,mat.white,signalD,signalD+.18);
const signalLights=[];for(const side of [-1,1]){let p=pos(signalD,side*4.1),g=groupAt(p.x,p.z);cyl(.09,.12,3.1,poleM,0,1.55,0,g);box(.35,1.05,.32,mat.dark,0,2.85,0,g);let lamps=[];for(let i=0;i<3;i++){let m=M('#36443c',{emissive:'#000000',emissiveIntensity:1.5});let l=mesh(new T.SphereGeometry(.105,12,8),m,0,3.18-i*.32,-.18,g);lamps.push(m)}signalLights.push(lamps)}
// Dense but batched landscape: individually shaded tree crowns, grasses and flowers.
let seed=20261220;function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
const batches=new Map(),dummy=new T.Object3D();
function inst(key,g,m,p,scale,rotation=0){if(!batches.has(key))batches.set(key,{g,m,items:[]});dummy.position.copy(p);dummy.rotation.set(0,rotation,0);dummy.scale.set(...scale);dummy.updateMatrix();batches.get(key).items.push(dummy.matrix.clone())}
const crownGeo=new T.IcosahedronGeometry(1,1),leafGeo=new T.IcosahedronGeometry(1,0),trunkGeo=new T.CylinderGeometry(.13,.21,1,7);
const greens=['#466f57','#7e9453','#c5a550','#bf7959'].map(c=>M(c));const floral=['#f7c85e','#f1d9a3','#e68c8e'].map(c=>M(c));
for(let d=3;d<length;d+=2.3){for(const side of [-1,1]){const l=side*(side>0?10+rnd()*15:7+rnd()*15),p=pos(d,l);if(Math.abs(p.z-66)<5||Math.hypot(p.x-islandX,p.z-islandZ)<14||reserved.some(q=>q.distanceTo(p)<4.2))continue;let h=side>0?1.5+rnd()*1.7:2.1+rnd()*3.1,idx=Math.floor(rnd()*4);if(rnd()<.62){inst('trunk',trunkGeo,mat.trunk,new T.Vector3(p.x,h*.35,p.z),[1,h*.7,1]);for(let j=0;j<5;j++)inst('tree'+idx,crownGeo,greens[idx],new T.Vector3(p.x+Math.cos(j*2.4)*h*.24,h*.73+(j%3)*h*.16,p.z+Math.sin(j*2.4)*h*.24),[h*.31,h*.36,h*.33],rnd()*6.28);for(let j=0;j<10;j++){const a=rnd()*6.28,rr=h*(.16+rnd()*.28);inst('leaves'+idx,leafGeo,greens[idx],new T.Vector3(p.x+Math.cos(a)*rr,h*.68+rnd()*h*.55,p.z+Math.sin(a)*rr),[h*.13,h*.16,h*.13],rnd()*6.28)}}else for(let j=0;j<5;j++){let f=new T.Vector3(p.x+(rnd()-.5)*1.7,.24,p.z+(rnd()-.5)*1.7);inst('bush'+idx,leafGeo,greens[idx],f,[.42,.42,.44],rnd()*6.28)}}}
const grassGeo=new T.ConeGeometry(.12,.62,3);for(let i=0;i<(mobile?1800:3500);i++){let d=rnd()*length,l=(rnd()>.5?1:-1)*(5.4+rnd()*4),p=pos(d,l);if(Math.abs(p.z-66)<5||Math.hypot(p.x-islandX,p.z-islandZ)<13)continue;let idx=Math.floor(rnd()*4);inst('grass'+idx,grassGeo,greens[idx],new T.Vector3(p.x,.16,p.z),[.65+rnd(),.5+rnd(),.6+rnd()],rnd()*6.28);if(i%9===0)for(let j=0;j<3;j++)inst('flower'+idx%3,leafGeo,floral[idx%3],new T.Vector3(p.x+(rnd()-.5)*.28,.38+rnd()*.09,p.z+(rnd()-.5)*.28),[.095,.075,.095])}
for(const {g,m,items} of batches.values()){const batch=new T.InstancedMesh(g,m,items.length);items.forEach((a,i)=>batch.setMatrixAt(i,a));batch.castShadow=items.length<500;batch.receiveShadow=true;scene.add(batch)}
for(let i=0;i<12;i++){const x=(i%2?1:-1)*(33+rnd()*24),z=i*15-10;mesh(new T.IcosahedronGeometry(1,0),M('#879b79'),x,-1,z).scale.set(16+rnd()*8,7+rnd()*7,14+rnd()*10)}
// Original stylised landmark districts, built to read as silhouettes from the fixed camera.
const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const q=c.getContext('2d'),g=q.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,.85)');g.addColorStop(.22,'rgba(255,255,255,.30)');g.addColorStop(1,'rgba(255,255,255,0)');q.fillStyle=g;q.fillRect(0,0,128,128);return new T.CanvasTexture(c)})();
const glowMat=M('#58e7ce',{emissive:'#40e2cf',emissiveIntensity:1.8,roughness:.45}), warmLamp=M('#ffcf80',{emissive:'#ffb055',emissiveIntensity:1.6});
const darkTrim=M('#2e3b49'), copper=M('#bf7760'), panelM=M('#29445a'), paving=M('#cf9c83'), waterEdge=M('#b7a98d');
function glow(x,y,z,color,size,parent=scene){const a=new T.Sprite(new T.SpriteMaterial({map:glowTex,color,transparent:true,opacity:.43,depthWrite:false,blending:T.AdditiveBlending}));a.position.set(x,y,z);a.scale.set(size,size,1);parent.add(a);return a}
function lightBar(g,x,y,z,w=.9,h=.12){box(w,h,.10,glowMat,x,y,z,g,false);glow(x,y,z-.08,'#49efc5',w*2.0,g)}
function landmark(d,i){const p=pos(d,-9.7),g=groupAt(p.x,p.z);g.rotation.y=Math.PI*.13;
box(8.2,.22,7.3,paving,0,.09,0,g);box(7.6,.08,6.9,mat.path,0,.24,0,g);
const title=stops[i].title;
if(i===0){ // observatory: dome, rotating armillary and laboratory windows
box(5.5,2.65,4.6,houseM[0],0,1.52,0,g);box(5.7,.20,4.8,darkTrim,0,2.9,0,g);const dome=mesh(new T.SphereGeometry(1.65,16,9,0,Math.PI*2,0,Math.PI/2),mat.silver,0,3.0,0,g);box(.18,1.6,.22,darkTrim,.1,3.65,-1.20,g);for(let j=0;j<4;j++)lightBar(g,-1.75+j*1.15,1.75,-2.35,.73,.78);cyl(.45,.6,1.2,darkTrim,2.85,.75,-2.7,g,8);const orbit=mesh(new T.TorusGeometry(.63,.035,6,24),glowMat,2.85,1.76,-2.7,g,false);orbit.rotation.y=.6;orbit.rotation.x=.55;
}else if(i===1){ // maintenance workshop
box(5.9,2.6,4.8,houseM[1],0,1.52,0,g);box(6.3,.28,5.2,darkTrim,0,2.98,0,g);for(let j=0;j<8;j++)box(3.6,.19,.11,roofM[0],0,.5+j*.23,-2.46,g);box(.16,2,.16,copper,-2.05,1.4,-2.48,g);box(.16,2,.16,copper,2.05,1.4,-2.48,g);box(.7,.72,.7,mat.yellow,2.8,.54,-2.7,g);lightBar(g,0,2.6,-2.49,3.5);
}else if(i===2){ // academy: two storeys with recessed luminous glazing
box(6.6,3.65,4.6,houseM[1],0,2.02,0,g);box(6.9,.25,4.9,darkTrim,0,3.94,0,g);for(let floor=0;floor<2;floor++)for(let j=0;j<5;j++){box(.88,1.0,.16,darkTrim,-2.35+j*1.17,1.25+floor*1.65,-2.34,g);lightBar(g,-2.35+j*1.17,1.25+floor*1.65,-2.44,.67,.73)}box(2.5,.17,1.3,copper,0,2.08,-2.9,g);
}else if(i===3){ // driving school training kiosk, cones and practice markings
box(4.7,2.15,3.1,darkTrim,0,1.33,.25,g);box(5.1,.25,3.5,mat.yellow,0,2.57,.25,g);for(let j=0;j<3;j++)lightBar(g,-1.4+j*1.4,1.45,-1.35,.95,.69);for(let j=0;j<5;j++){const x=-3+j*1.5,z=-2.55;cyl(.04,.22,.55,copper,x,.52,z,g,8);cyl(.13,.16,.13,mat.white,x,.55,z,g,8);box(.48,.07,.48,darkTrim,x,.29,z,g)}
}else if(i===4){ // SafeInNZ digital studio, lit vertical fins and luminous circuit floor
box(5.7,3.6,4.6,darkTrim,0,2.02,0,g);box(6.0,.22,4.9,panelM,0,3.94,0,g);for(let j=0;j<7;j++){box(.08,3.1,.20,glowMat,-2.6+j*.86,2.02,-2.41,g,false);box(.42,2.5,.11,mat.glass,-2.6+j*.86+.26,2.0,-2.36,g)}lightBar(g,0,3.7,-2.48,5.4,.16);for(let j=0;j<4;j++)box(.7,.045,.045,glowMat,-1.25+j*.85,.30,-3.1,g,false);glow(0,2.2,-2.65,'#43edd3',5,g);
}else{ // lookout pavilion and contact terminal
for(const x of [-2.65,2.65])for(const z of [-1.65,1.65])box(.24,2.65,.24,darkTrim,x,1.55,z,g);box(6.3,.35,4.2,roofM[0],0,3.02,0,g);box(3.7,.4,.65,copper,0,.64,.9,g);box(3.7,.18,.65,mat.silver,0,.94,.9,g);box(.75,1.7,.35,darkTrim,0,1.1,-1,g);lightBar(g,0,1.5,-1.2,.5,.55);
}
const y=i===2||i===4?4.3:i===0?3.2:3.25;
const plaque=mesh(new T.PlaneGeometry(3.6,.68),label(title,'0'+(i+1)+'  /  DISCOVER','#263a40','#abffe5'),0,y,-2.78,g,false);plaque.rotation.y=Math.PI;
return g}
for(let i=0;i<stops.length;i++){if(i===3){const p=pos(stops[i].d,-16);const g=landmark(stops[i].d,i);g.position.set(p.x,0,p.z)}else landmark(stops[i].d,i)}
const halos=[];for(const s of stops){const p=pos(s.d,-4.7);const disk=mesh(new T.RingGeometry(.77,.86,36),glowMat,p.x,.13,p.z,scene,false);disk.rotation.x=-Math.PI/2;halos.push(glow(p.x,.8,p.z,'#62fbe3',2.7));}
// Curved coastal pond with moving highlights. Stays outside the drivable ribbon.
const waterX=-20,waterZ=119,pond=new T.Shape();
for(let j=0;j<=48;j++){const a=j/48*Math.PI*2,r=1+.07*Math.sin(a*3)+.035*Math.cos(a*7);const x=Math.cos(a)*9*r,y=Math.sin(a)*13*r;j?pond.lineTo(x,y):pond.moveTo(x,y)}pond.closePath();
const bank=mesh(new T.ShapeGeometry(pond,48),waterEdge,waterX,.022,waterZ,scene,false);bank.rotation.x=-Math.PI/2;bank.scale.set(1.06,1.06,1);
const waterUniforms={time:{value:0}};
const waterMat=new T.ShaderMaterial({uniforms:waterUniforms,vertexShader:'varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 p; uniform float time; void main(){float r=length(p/vec2(9.,13.));float w=sin(p.x*2.0+p.y*.7-time*1.25)+sin(p.y*3.0+p.x*.5+time*.8);vec3 c=mix(vec3(.075,.19,.32),vec3(.20,.47,.53),clamp(r,0.,1.));float rip=smoothstep(1.72,1.98,w)*.17;float edge=smoothstep(.88,.97,r)*.14;c+=vec3(.36,.48,.49)*(rip+edge);gl_FragColor=vec4(c,1.);}',side:T.DoubleSide});
const water=mesh(new T.ShapeGeometry(pond,48),waterMat,waterX,.031,waterZ,scene,false);water.rotation.x=-Math.PI/2;water.receiveShadow=false;
// Dust / fireflies in the sunlit air, subtle rather than obscuring the road.
const particleGeo=new T.BufferGeometry(),particleCount=mobile?48:110,particleArray=new Float32Array(particleCount*3);
for(let i=0;i<particleCount;i++){particleArray[i*3]=(rnd()-.5)*28;particleArray[i*3+1]=.5+rnd()*4;particleArray[i*3+2]=(rnd()-.5)*33}
particleGeo.setAttribute('position',new T.BufferAttribute(particleArray,3));const particles=new T.Points(particleGeo,new T.PointsMaterial({color:'#ffdfa9',size:.105,transparent:true,opacity:.5,depthWrite:false}));scene.add(particles);
// Compact hatchback shell made from lofted cross sections, with independent wheel geometry.
function makeCar(color,player=false){const g=new T.Group();const body=player?mat.silver:M(color,{metalness:.2,roughness:.4});
const verts=[],inds=[];const rings=[[-1.25,.25,.55,.64],[-.98,.22,.68,.76],[.70,.23,.69,.71],[1.18,.26,.58,.58]];
for(const [z,b,w,top] of rings){verts.push(-w,b,z,w,b,z,w*.94,top,z,-w*.94,top,z)}
for(let k=0;k<3;k++)for(let a=0;a<4;a++){let b=(a+1)%4,i=k*4;inds.push(i+a,i+b,i+4+b,i+a,i+4+b,i+4+a)}inds.push(0,3,2,0,2,1,12,13,14,12,14,15);const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(inds);geo.computeVertexNormals();body.side=T.DoubleSide;mesh(geo,body,0,0,0,g);
function panel(points,m){const a=new T.BufferGeometry();a.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));a.setIndex([0,1,2,0,2,3]);a.computeVertexNormals();m.side=T.DoubleSide;mesh(a,m,0,0,0,g)}
const A=[-.56,.74,-.79],B=[.56,.74,-.79],C=[.48,1.18,-.55],D=[-.48,1.18,-.55],E=[-.47,1.18,.36],F=[.47,1.18,.36],G=[.55,.71,.83],H=[-.55,.71,.83];
panel([A,B,C,D],mat.glass);panel([E,F,G,H],mat.glass);panel([D,C,F,E],body);panel([A,D,E,H],mat.glass);panel([B,G,F,C],mat.glass);
for(const x of [-.57,.57]){box(.045,.38,.08,body,x,.93,-.08,g);box(.18,.11,.16,body,x*1.25,.79,.54,g)}
const wheels=[];for(const x of [-.69,.69])for(const z of [-.78,.78]){const pivot=new T.Group();pivot.position.set(x,.31,z);g.add(pivot);const roll=new T.Group();pivot.add(roll);let w=cyl(.30,.30,.23,mat.rubber,0,0,0,roll,20);w.rotation.z=Math.PI/2;let hub=cyl(.18,.18,.245,mat.silver,0,0,0,roll,16);hub.rotation.z=Math.PI/2;for(let j=0;j<5;j++){const a=j*2*Math.PI/5;const spoke=box(.035,.16,.035,darkTrim,Math.sign(x)*.13,Math.cos(a)*.075,Math.sin(a)*.075,roll,false);spoke.rotation.x=a}wheels.push({pivot,roll,front:z>0})}
box(1.16,.16,.18,mat.dark,0,.32,-1.22,g);box(1.1,.14,.14,mat.dark,0,.35,1.18,g);
const brakeMat=M('#b5322d',{emissive:'#d63e2d',emissiveIntensity:.25});for(const x of [-.44,.44]){box(.32,.13,.055,brakeMat,x,.55,-1.25,g);box(.32,.13,.07,warmLamp,x,.52,1.18,g);box(.32,.075,.10,darkTrim,x,.37,1.21,g)}box(.40,.12,.055,mat.white,0,.40,-1.32,g);box(.64,.16,.08,darkTrim,0,.48,1.22,g);for(let j=0;j<5;j++)box(.58,.018,.085,mat.silver,0,.42+j*.025,1.23,g,false);for(const x of [-.68,.68]){box(.025,.085,.19,darkTrim,x,.74,.08,g);box(.03,.055,.16,mat.yellow,x,.48,-.20,g)} 
if(player){box(.75,.21,.42,mat.cream,0,1.29,-.02,g);mesh(new T.PlaneGeometry(.70,.17),label('SINE','', '#f0cc53','#263e32'),0,1.29,-.235,g,false).rotation.y=Math.PI}
scene.add(g);return {g,wheels,brakeMat}}
// Instance repeated static building/fence parts with identical geometry/material.
scene.updateMatrixWorld(true);const staticGroups=new Map();scene.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!o.geometry||!o.material||o.material.map||signalLights.flat().includes(o.material)||beacons.includes(o)||flags.includes(o))return;const key=o.geometry.uuid+'|'+o.material.uuid+'|'+o.castShadow;if(!staticGroups.has(key))staticGroups.set(key,[]);staticGroups.get(key).push(o)});
for(const objects of staticGroups.values()){if(objects.length<4)continue;const first=objects[0],batch=new T.InstancedMesh(first.geometry,first.material,objects.length);batch.castShadow=first.castShadow;batch.receiveShadow=true;objects.forEach((o,i)=>{batch.setMatrixAt(i,o.matrixWorld);o.removeFromParent()});scene.add(batch)}
const player=makeCar('#bccac8',true);player.g.scale.setScalar(1.10);const traffic=[{d:35,s:7,c:'#bf805d'},{d:80,s:5,c:'#819ba3'},{d:126,s:6,c:'#dbb77b'}].map(o=>({...o,...makeCar(o.c)}));
let dist=5,lane=1.68,vel=0,steer=0,auto=false,paused=false,visited=new Set(),awards=new Set(),contacts=0,impact=0,cooldown=0,elapsed=0,wait=0,green=false,feedback=0,keys=new Set(),held=new Set(),opened=-1,visible=true,raf=0,last=0;
const card=$('drive-card'),autoBtn=$('drive-auto'),clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp;$('drive-link').addEventListener('click',()=>{document.querySelector('[data-filter="all"]')?.click();const id=$('drive-link').hash.slice(1);const target=document.getElementById(id);target?.classList.add('shown')});
const challenges=[{id:'merge',d:stops[1].d,limit:35,label:'MERGE / KEEP LEFT'},{id:'signal',d:signalD,limit:25,label:'SIGNALS / WAIT FOR GREEN'},{id:'roundabout',d:stops[3].d,limit:30,label:'ROUNDABOUT / SLOW DOWN'}];
function msg(t){$('drive-feedback').textContent=t;$('drive-feedback').hidden=false;feedback=3}
function award(id){if(!awards.has(id)){awards.add(id);msg('✓ Safe '+id+' · challenge complete')}}
function autoSet(v){auto=v;autoBtn.textContent=v?'Pause tour':'Auto tour';autoBtn.setAttribute('aria-pressed',String(v));if(v)paused=false}
function show(i,manual=false){opened=i;visited.add(i);const s=stops[i];$('drive-tag').textContent='0'+(i+1)+' / DISCOVERED';$('drive-title').textContent=s.name;$('drive-metric').textContent=s.metric;$('drive-copy').textContent=s.copy;$('drive-link').href=s.href;card.hidden=false;$('drive-next').textContent=manual?'Resume drive →':'Keep exploring →';document.querySelectorAll('#drive-stops button')[i].classList.add('visited');if(manual){paused=true;autoSet(false);vel=0}}
function dismiss(){opened=-1;paused=false;card.hidden=true}
function reset(){dist=5;lane=1.68;vel=steer=contacts=impact=cooldown=wait=feedback=0;green=false;visited.clear();awards.clear();keys.clear();held.clear();autoSet(false);dismiss();document.querySelectorAll('#drive-stops button').forEach(b=>b.classList.remove('visited'))}
stops.forEach((s,i)=>{const b=document.createElement('button');b.type='button';b.textContent=(i+1)+' '+s.title;b.onclick=()=>{dist=s.d;lane=1.68;if(dist>signalD)green=true;show(i,true)};$('drive-stops').append(b)});
$('drive-next').onclick=dismiss;$('drive-close').onclick=dismiss;$('drive-reset').onclick=reset;autoBtn.onclick=()=>{if(dist>=length-2)reset();if(paused)dismiss();autoSet(!auto)};
const cm={'drive-left':'left','drive-right':'right','drive-go':'go','drive-brake':'brake'};
Object.entries(cm).forEach(([id,k])=>{const e=$(id);e.addEventListener('pointerdown',v=>{v.preventDefault();e.setPointerCapture(v.pointerId);held.add(k);if(k==='go'){if(paused)dismiss();autoSet(false)}if(k==='brake')autoSet(false)});for(const n of ['pointerup','pointercancel','lostpointercapture'])e.addEventListener(n,()=>held.delete(k));e.addEventListener('click',v=>{if(v.detail!==0)return;if(k==='go')autoSet(!auto);else if(k==='brake'){autoSet(false);vel=0}else lane=clamp(lane+(k==='left'?.3:-.3),-4,4)})});
const km={ArrowUp:'go',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right',w:'go',s:'brake',a:'left',d:'right'};
function active(){const r=host.getBoundingClientRect();return r.top<innerHeight-100&&r.bottom>100}
addEventListener('keydown',e=>{if(!active()||e.altKey||e.ctrlKey||e.metaKey||/INPUT|TEXTAREA|SELECT|BUTTON|A/.test(e.target.tagName))return;if(e.key==='Escape'){dismiss();return}const k=km[e.key]||km[e.key.toLowerCase()];if(k){e.preventDefault();keys.add(k);if(k==='go'){if(paused)dismiss();autoSet(false)}if(k==='brake')autoSet(false)}});
addEventListener('keyup',e=>keys.delete(km[e.key]||km[e.key.toLowerCase()]));addEventListener('blur',()=>{keys.clear();held.clear();vel=0;autoSet(false)});
const down=k=>keys.has(k)||held.has(k);
function hit(t){if(cooldown)return;contacts++;cooldown=1.1;impact=.35;vel*=.18;msg(t);if(navigator.vibrate&&!reduce)navigator.vibrate(35)}
function updateHUD(){const r=$('route-mini');if(r){const p=r.getPointAtLength(r.getTotalLength()*dist/length);$('route-dot').setAttribute('cx',p.x);$('route-dot').setAttribute('cy',p.y)}$('drive-speed').textContent=Math.round(vel*3.6)+' km/h';$('drive-count').textContent=visited.size+' / 6 stops';$('drive-progress').style.width=dist/length*100+'%';$('drive-score').textContent=awards.size+' / 3 challenges · '+contacts+' contacts';const c=challenges.find(c=>c.d-dist>-3&&c.d-dist<12);$('mission-title').textContent=dist>=length-2?'JOURNEY COMPLETE':c?c.label:'EXPLORE / KEEP LEFT';$('mission-copy').textContent=dist>=length-2?'All discovered stops remain available.':c?'Control your speed to earn a safe-driving badge.':'Discover the six project signs along the road.'}
function update(dt){elapsed+=dt;cooldown=Math.max(0,cooldown-dt);impact=Math.max(0,impact-dt);feedback=Math.max(0,feedback-dt);if(!feedback)$('drive-feedback').hidden=true;
for(const v of traffic){v.d-=dt*v.s;if(v.d<1)v.d=length-1}
if(paused)return;let brake=down('brake'),go=down('go')||auto;const near=challenges.find(c=>Math.abs(c.d-dist)<10),limit=near?near.limit/3.6:13.3;
if(auto){lane=lerp(lane,1.68,Math.min(1,dt*3));if(vel>limit)brake=true;if(!green&&signalD-dist<10&&dist<signalD&&signalD-dist<vel*vel/12+1.6)brake=true}
if(!green&&dist>=signalD-2.5&&dist<signalD+.2&&vel<.45){wait+=dt;if(wait>2.2){green=true;award('signal')}}
vel=clamp(vel+(brake?-9:go?5:-3.4)*dt,0,13.9);if(auto&&vel>limit)vel=Math.max(limit,vel-dt*5);
steer=lerp(steer,(down('left')?1:0)-(down('right')?1:0),Math.min(1,dt*6));if(!auto||down('left')||down('right'))lane+=steer*vel*dt*.47;
if(Math.abs(lane)>2.65){vel=Math.min(vel,4.2);if(Math.abs(lane)>2.94){lane=clamp(lane,-2.94,2.94);if(vel>1)hit('Kerb contact · steer back to the road')}}
let next=clamp(dist+vel*dt,0,length-1);
if(!green&&dist<=signalD&&next>=signalD){next=signalD-.1;vel=0;if(!auto)msg('Red signal · wait for green')}
for(const v of traffic)if(Math.abs(v.d-next)<2.5&&Math.abs(lane+1.65)<1.05&&vel>1){hit('Vehicle contact · keep left');lane=1.68;next=dist;break}
for(const c of challenges)if(c.id!=='signal'&&dist<c.d&&next>=c.d&&vel*3.6<=c.limit+2&&lane>0)award(c.id);
for(let i=0;i<stops.length;i++)if(!visited.has(i)&&dist<stops[i].d&&next>=stops[i].d){show(i);msg('DISCOVERED / '+stops[i].title)};
dist=next;if(dist>=length-2){vel=0;autoSet(false)}
}
function place(car,d,l,reverse=false){const p=pos(d,l),t=tangent(d);car.g.position.set(p.x,.09,p.z);car.g.rotation.y=Math.atan2(t.x,t.z)+(reverse?Math.PI:0)+(car===player?-steer*.15:0)}
const focus=new T.Vector3(),desired=new T.Vector3();function resize(){const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h,false);const a=w/h,v=w<760?Math.max(10.6,6.8/a):10.2;camera.left=-v*a;camera.right=v*a;camera.top=v;camera.bottom=-v;camera.updateProjectionMatrix()}
let cameraInit=false;function draw(dt){place(player,dist,lane);traffic.forEach(v=>place(v,v.d,-1.65,true));const p=player.g.position,t=tangent(dist);desired.copy(p).addScaledVector(t,3.4);if(!cameraInit){focus.copy(desired);cameraInit=true}focus.lerp(desired,Math.min(1,Math.max(.1,dt*4)));camera.position.set(focus.x+17,21.8,focus.z-23);camera.lookAt(focus.x,.3,focus.z);
sun.position.set(p.x-31,27,p.z-16);sun.target.position.set(p.x,0,p.z);sun.target.updateMatrixWorld();
for(const flag of flags){const a=flag.geometry.attributes.position;for(let j=0;j<a.count;j++){const x=a.getX(j);a.setZ(j,reduce?0:Math.sin(elapsed*2+x*5)*.09*(x+.37))}a.needsUpdate=true;flag.geometry.computeVertexNormals()}
waterUniforms.time.value=reduce?0:elapsed;particles.position.set(p.x,reduce?0:Math.sin(elapsed*.5)*.16,p.z);particles.rotation.y=reduce?0:elapsed*.014;
player.brakeMat.emissiveIntensity=down('brake')?2.7:.25;
for(const car of [player,...traffic])for(const wheel of car.wheels){wheel.roll.rotation.x+=(car===player?vel:car.s)*dt/.30;if(wheel.front)wheel.pivot.rotation.y=car===player?steer*.23:0}
for(let i=0;i<beacons.length;i++){beacons[i].rotation.z=elapsed*.5;beacons[i].position.y=1.1+(reduce?0:Math.sin(elapsed*2+i)*.15);beacons[i].visible=!visited.has(i);halos[i].material.opacity=visited.has(i)?.10:reduce?.38:.34+.12*Math.sin(elapsed*2+i)}
for(const lamps of signalLights)lamps.forEach((m,i)=>{m.color.set(i===(green?2:0)?(green?'#62d980':'#e95238'):'#39473e');m.emissive.set(i===(green?2:0)?(green?'#36ab57':'#df301e'):'#000000')});
renderer.render(scene,camera)}
function tick(t){raf=0;if(!visible||document.hidden)return;const dt=last?Math.min(.045,(t-last)/1000):0;last=t;update(dt);draw(dt);updateHUD();raf=requestAnimationFrame(tick)}
function resume(){last=0;if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(tick)}
addEventListener('resize',resize);if('IntersectionObserver'in window)new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(!visible){cancelAnimationFrame(raf);raf=0;vel=0;autoSet(false)}else resume()}).observe(host);
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;vel=0;keys.clear();held.clear();autoSet(false)}else resume()});
resize();draw(0);updateHUD();resume();host.dataset.engine='webgl';
}
