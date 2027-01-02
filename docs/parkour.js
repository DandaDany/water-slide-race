import * as THREE from 'three'
import {Body,CAST,loadCast} from './body.js'
import {MotionPlayer} from './motions.js'
import {RaceInput,bindRaceInput} from './parkour-input.js'
import {createRace,tickRace,HAZARDS,FINISH,phaseHazard} from './parkour-rules.js'
const $=s=>document.getElementById(s),canvas=$('scene')
const mats=new Map();function mat(color,rough=.58,metal=0,emit){const k=[color,rough,metal,emit].join(':');if(!mats.has(k))mats.set(k,new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal,emissive:emit||'#000000',emissiveIntensity:emit?.17:0}));return mats.get(k)}
let renderer,scene,camera,cast,r,bodies=[],running=false,models=[],trapMeshes=[],last=0,acc=0,visualAcc=0
const M=(g,c)=>{const m=new THREE.Mesh(g,typeof c==='string'?mat(c):c);m.castShadow=true;m.receiveShadow=true;return m}
const box=(x,y,z,c)=>M(new THREE.BoxGeometry(x,y,z),c),cyl=(a,b,h,c)=>M(new THREE.CylinderGeometry(a,b,h,24),c),ball=(a,c)=>M(new THREE.SphereGeometry(a,20,12),c)
function place(m,x,y,s,parent=scene){m.position.set(x,y,-s);parent.add(m);return m}
function label(str,color='#143d4e',w=2.9,h=.78){const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,512,128);g.strokeStyle='#ffe0a0';g.lineWidth=9;g.strokeRect(4,4,504,120);g.font='bold 38px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffffff';g.fillText(str,256,64,486);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide}))}
function arch(s,x,word,color='#49adac'){const g=new THREE.Group();place(g,x,0,s);place(box(.32,3,.48,color),-1.9,1.5,0,g);place(box(.32,3,.48,color),1.9,1.5,0,g);place(box(4.1,.45,.48,'#ffcc77'),0,3.03,0,g);place(label(word,'#213c56',3.7,.65),0,2.78,-.35,g);return g}
function stage(){
 renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12
 scene=new THREE.Scene();scene.background=new THREE.Color('#bce1d9');scene.fog=new THREE.Fog('#bce1d9',42,155);camera=new THREE.PerspectiveCamera(64,1,.1,220)
 const env=new THREE.Scene();env.background=new THREE.Color('#70a5bc');const pane=M(new THREE.PlaneGeometry(12,9),new THREE.MeshBasicMaterial({color:new THREE.Color('#ffe4ae').multiplyScalar(3),side:THREE.DoubleSide}));pane.position.set(-6,10,-7);pane.lookAt(0,0,0);env.add(pane);const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(env,.12).texture;pm.dispose()
 const sun=new THREE.DirectionalLight('#fff0cc',3.4);sun.position.set(-20,31,10);sun.castShadow=true;sun.shadow.mapSize.setScalar(2048);Object.assign(sun.shadow.camera,{left:-20,right:20,top:18,bottom:-18,near:1,far:70});sun.shadow.normalBias=.03;sun.shadow.bias=-.0002;scene.add(sun,sun.target,new THREE.HemisphereLight('#ccfaff','#477d80',1.6));scene.userData.sun=sun
 const water=M(new THREE.PlaneGeometry(360,730),mat('#268d9b',.29,.24));water.rotation.x=-Math.PI/2;place(water,0,-.9,230);water.castShadow=false
 // Warm timber/composite modular track with alternating panels, rounded rail decorations and a split gap.
 const tracks=['#d0b18c','#d9c29b','#c9a47c','#e1c9a5']
 for(let s=0;s<FINISH+14;s+=8){
   if(s>=208&&s<=224){place(box(4.5,.34,7.98,tracks[(s/8)%4]),2.3,-.17,s+4);if(s!==216)place(box(4.1,.34,7.98,'#b8ac90'),-2.4,-.17,s+4)}
   else place(box(9.4,.34,7.98,tracks[(s/8)%4]),0,-.17,s+4)
   for(const x of [-4.66,4.66]){place(box(.19,.28,7.8,'#f6f0dc'),x,.10,s+4);if(s%16===0)place(cyl(.16,.18,.48,'#4ba9a2'),x,.3,s+2)}
   if(s%16===0){place(box(.24,.025,3.1,'#e9e4d1'),0,.014,s+4);for(const x of [-6.9,6.9]){place(cyl(.18,.32,3.6,'#dcc395'),x,.9,s+5);for(let j=0;j<5;j++){const leaf=ball(.68,'#428f70');leaf.scale.set(1.55,.11,.36);leaf.rotation.y=j*Math.PI/2.5;place(leaf,x+Math.sin(j*1.26)*.65,2.85,s+5+Math.cos(j*1.26)*.65)}}}
 }
 // Islands and striped beach cabanas, clearly lower than the playable platform.
 for(let s=22;s<FINISH;s+=37){const x=s%2?-14:14;const island=ball(5,'#d9c69d');island.scale.set(1.6,.22,1.3);place(island,x,-.5,s);place(box(3,2,3,'#f3ad77'),x,1.0,s);const roof=cyl(0,2.55,1.15,'#f9e8b8');place(roof,x,2.55,s)}
 arch(4,0,'開始','#f28369');arch(FINISH,0,'終點','#f28369')
 for(const h of HAZARDS) {
  const g=new THREE.Group();place(g,0,0,h.s);let moving,kind=h.type
  switch(kind) {
   case 'slipper': {place(box(.18,3.3,.18,'#3b6875'),0,1.65,0,g);moving=box(2.1,.46,.85,'#ee776e');place(moving,0,.8,0,g);const strap=box(.95,.72,.28,'#fff1aa');place(strap,0,.35,0,moving);break}
   case 'fish': {moving=ball(.68,'#497d95');moving.scale.set(1.85,.63,.78);place(moving,0,.72,0,g);place(box(.25,.65,1.1,'#f6b767'),1.05,0,0,moving);for(const x of [-.9])place(ball(.12,'#132c3d'),x,.14,.45,moving);break}
   case 'gate': moving=box(9.3,.22,.25,'#d87a5e');place(moving,0,.82,0,g);for(const x of [-4.6,4.6])place(box(.27,2.8,.27,'#3e837d'),x,1.4,0,g);break
   case 'noodle': moving=box(8.6,.19,.38,'#dc8b6d');place(moving,0,.96,0,g);for(const x of [-4.3,4.3])place(cyl(.16,.16,1.3,'#387f87'),x,.65,0,g);break
   case 'soap': moving=box(3.25,.04,2.6,'#91dbe2');place(moving,h.x,.02,0,g);break
   case 'spring': moving=ball(h.width*.88,'#f2b4a0');moving.scale.set(1,.19,1);place(moving,h.x,.18,0,g);place(cyl(h.width*.86,h.width*.9,.16,'#f5e4bb'),h.x,.08,0,g);break
   case 'fan': {moving=new THREE.Group();place(moving,h.x,1,0,g);place(cyl(.56,.56,.26,'#527c8e'),0,0,0,moving).rotation.x=Math.PI/2;for(let i=0;i<4;i++){const b=box(.18,.7,.14,'#b7dcd5');b.rotation.z=i*Math.PI/2;b.position.set(Math.sin(i*Math.PI/2)*.37,Math.cos(i*Math.PI/2)*.37,0);moving.add(b)}break}
   case 'door': moving=box(3.3,.08,2.3,'#e3a16b');place(moving,h.x,.045,0,g);break
   case 'toilet': {const bowl=ball(.98,'#f3f4e8');bowl.scale.set(1,.57,1.15);place(bowl,h.x,.58,0,g);moving=ball(.72,'#4daeb3');moving.scale.set(1,.09,1);place(moving,h.x,.84,0,g);place(box(1.25,1.1,.65,'#eee8cf'),h.x,1.1,-.7,g);break}
   case 'fork': {arch(h.s-5,-2.25,'左：跳越','#f4a265');arch(h.s-5,2.25,'右：傳送','#7761cb');moving=M(new THREE.TorusGeometry(1.5,.15,12,48),mat('#a58aff',.3,.45,'#a076fc'));place(moving,2.3,1.55,0,g);break}
  }
  if(h.type!=='fork')place(label(h.name,'#24495e',2.35,.62),h.x??0,3.1,-.1,g)
  models.push({g,h,moving})
 }
}
for(const c of CAST){const o=document.createElement('option');o.value=c.id;o.textContent=c.name;$('choose').append(o)}
const controls=new RaceInput()
bindRaceInput(controls,$,()=>running)
let portraitScene,portraitCamera,preview
function portraitStage(){
 portraitScene=new THREE.Scene();portraitScene.background=new THREE.Color('#102839');portraitScene.environment=scene.environment
 portraitCamera=new THREE.PerspectiveCamera(34,1,.05,40)
 const key=new THREE.DirectionalLight('#fff0dd',3.25);key.position.set(-3,5,-4);key.castShadow=true;key.shadow.mapSize.setScalar(1024);Object.assign(key.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.1,far:14});key.shadow.normalBias=.025
 const fill=new THREE.DirectionalLight('#b2e5ff',1.5);fill.position.set(4,2,-2)
 const rim=new THREE.DirectionalLight('#5ee6d1',2.35);rim.position.set(2,3,5)
 portraitScene.add(key,fill,rim,new THREE.HemisphereLight('#bbdcec','#33403c',1.05))
 const floor=M(new THREE.CylinderGeometry(1.17,1.22,.04,64),'#234450');floor.position.y=-.021;portraitScene.add(floor)
}
function change(id){
 const c=CAST.find(o=>o.id===id)||CAST[0];$('choose').value=c.id;$('selectedName').textContent=c.name;$('rosterIndex').textContent=(CAST.indexOf(c)+1)+' / '+CAST.length
 if(!cast)return
 if(preview?.b.id===c.id)return
 preview?.b.dispose()
 const b=new Body(cast,c.id);portraitScene.add(b.root);const m=new MotionPlayer(b);m.play('idle',true);m.step(1/60);preview={b,m}
}
function cycle(n){const i=CAST.findIndex(c=>c.id===$('choose').value);change(CAST[(i+n+CAST.length)%CAST.length].id)}
$('choose').onchange=()=>change($('choose').value);$('prev').onclick=()=>cycle(-1);$('next').onclick=()=>cycle(1)
function start(){
 if(running||!preview)return
 controls.clear()
 const chosen=$('choose').value;change(chosen);r=createRace(Date.now()>>>0);
 // Move the very same body from the preview to the starting grid.
 scene.add(preview.b.root);bodies.push(preview);preview=null
 for(const id of CAST.filter(x=>x.id!==chosen).slice(0,3).map(x=>x.id)){const b=new Body(cast,id);scene.add(b.root);bodies.push({b,m:new MotionPlayer(b)})}
 document.body.prepend(canvas);$('lobby').hidden=true;$('hud').hidden=false;$('controls').hidden=false;running=true
}
$('start').onclick=start
function visuals(dt){
 const p0=r.players[0]
 for(let i=0;i<r.players.length;i++){const p=r.players[i],o=bodies[i];o.b.root.position.set(p.x,0,-p.s);o.m.play(p.finish!==null?'cheer':p.anim);o.m.step(dt,{height:p.finish!==null?undefined:p.h,speed:Math.max(1.5,p.speed)})}
 for(const o of models){const q=phaseHazard(o.h,r.time);if(!o.moving)continue;if(o.h.type==='slipper'||o.h.type==='fish'){o.moving.position.x=q.x;o.moving.rotation.y=Math.sin(q.phase)*.65}else if(o.h.type==='gate')o.moving.position.y=q.active?.67:2.4;else if(o.h.type==='door')o.moving.rotation.x=q.active?.36:0;else if(o.h.type==='fan')o.moving.rotation.z=r.time*12;else if(o.h.type==='toilet'){o.moving.scale.y=q.active?.12:.035;o.moving.rotation.y=r.time*4}else if(o.h.type==='spring')o.moving.scale.y=.18+.04*Math.sin(r.time*5);else if(o.h.type==='fork')o.moving.rotation.z=r.time}
 while(trapMeshes.length<r.traps.length){const m=ball(.85,mat('#ffca5d',.4,.01,'#b9822e'));m.scale.y=.05;scene.add(m);trapMeshes.push(m)}
 trapMeshes.forEach((m,i)=>{const tr=r.traps[i];m.visible=!!tr;if(tr){m.position.set(tr.x,.05,-tr.s);m.material.opacity=.82}})
 const s=p0.s;camera.position.lerp(new THREE.Vector3(p0.x*.48,3.4,-s+6.7),1-Math.exp(-dt*7));camera.lookAt(p0.x*.3,1.15,-s-7)
 const sun=scene.userData.sun;sun.position.z=-s+10;sun.target.position.set(0,0,-s);sun.target.updateMatrixWorld()
 const ids=[...r.players].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.s-a.s);$('rank').textContent=ids.findIndex(x=>x.id===0)+1+' / 4';$('time').textContent=r.time.toFixed(1);$('speed').textContent=Math.round(p0.speed*3.6)+' km/h';$('progress').style.width=Math.min(100,100*p0.s/FINISH)+'%';$('notice').textContent=p0.event
 const upcoming=HAZARDS.find(h=>h.s>p0.s);$('hint').textContent=upcoming&&upcoming.s-p0.s<18?upcoming.name+' · '+Math.ceil(upcoming.s-p0.s)+' m':''
 $('attack').textContent=p0.attackCd>0?p0.attackCd.toFixed(1):'攻擊';$('trap').textContent=p0.trapCd>0?p0.trapCd.toFixed(1):'設陷'
 if(p0.finish!==null&&running){running=false;$('finish').hidden=false;$('scores').textContent='你的時間 '+p0.finish.toFixed(2)+' 秒｜攻擊命中 '+p0.hits+' 次｜設陷命中 '+p0.trapHits+' 次｜當前名次 '+(ids.findIndex(x=>x.id===0)+1)}
}
async function init(){try{stage();portraitStage();cast=await loadCast();change($('choose').value||CAST[0].id);$('start').disabled=false;$('start').textContent='開始跑酷競速';camera.position.set(0,4.2,9);camera.lookAt(0,1,-6);last=performance.now()
 let w0=0,h0=0;function loop(now){requestAnimationFrame(loop);const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;const lobby=!$('lobby').hidden,cam=lobby?portraitCamera:camera;const w=lobby?$('portrait').clientWidth:innerWidth,h=lobby?$('portrait').clientHeight:innerHeight;if(w>0&&h>0&&(w!==w0||h!==h0||cam.aspect!==w/h)){w0=w;h0=h;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
 if(running){acc+=dt;while(acc>=1/60){tickRace(r,1/60,controls.sample());acc-=1/60}visualAcc+=dt;if(visualAcc>=1/30){visuals(visualAcc);visualAcc=0}}if(!running&&!lobby&&r?.players[0]?.finish!==null){for(const [i,o] of bodies.entries()){if(r.players[i].finish!==null){o.m.play('cheer');o.m.step(dt)}}}if(lobby){preview?.m.step(dt);const tall=preview?.b.tall||1,d=3.45*tall+Math.max(0,.8-cam.aspect)*2.7;cam.position.set(d*.38,1.1*tall,-d*.925);cam.lookAt(0,.88*tall,0);renderer.render(portraitScene,cam)}else renderer.render(scene,camera)}
 requestAnimationFrame(loop)}catch(e){console.error(e);$('loadError').textContent='無法啟動 3D 顯示：'+e.message;$('start').textContent='無法建立 WebGL'}}
init()
