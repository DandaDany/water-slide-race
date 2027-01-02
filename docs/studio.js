import * as THREE from 'three'
import {Body,CAST,loadCast} from './body.js'
import {CLIPS,MotionPlayer} from './motions.js'
import {isGait} from './gait.js'
const $=q=>document.getElementById(q),stage=$('stage'),canvas=$('view')
let selected='idle', body,player,cast, renderer,scene,camera,angle=.67,target=.67,rate=1,paused=false,seq=false,seqIndex=0,view='3/4 視角'
for(const c of CAST){const o=document.createElement('option');o.value=c.id;o.textContent=c.name;$('character').append(o)}
const curr=()=>CLIPS.find(c=>c.id===selected)||CLIPS[0]
for(const c of CLIPS){const b=document.createElement('button');b.textContent=c.name;b.dataset.clip=c.id;b.setAttribute('aria-pressed',String(c.id===selected));b.onclick=()=>{seq=false;select(c.id,true)};$('moves').append(b)}
function select(id,restart=false){selected=id;for(const b of $('moves').children)b.setAttribute('aria-pressed',String(b.dataset.clip===id));$('moveLabel').textContent=curr().name;$('detail').textContent=curr().desc;player?.play(id,restart)}
const mark=(e,items)=>{for(const b of items)b.setAttribute('aria-pressed',String(b===e))}
for(const b of $('angles').children)b.onclick=()=>{target=Number(b.dataset.angle);view=b.textContent+' 視角';$('viewLabel').textContent=view;mark(b,$('angles').children)}
for(const b of $('speeds').querySelectorAll('button'))b.onclick=()=>{rate=Number(b.dataset.speed);mark(b,$('speeds').querySelectorAll('button'))}
$('play').onclick=()=>{paused=!paused;$('play').textContent=paused?'播放':'暫停'}
$('replay').onclick=()=>{seq=false;player?.play(selected,true);paused=false;$('play').textContent='暫停'}
$('sequence').onclick=()=>{seq=true;seqIndex=0;select('idle',true);paused=false;$('play').textContent='暫停'}
$('scrub').oninput=()=>{seq=false;paused=true;$('play').textContent='播放';player?.seek(Number($('scrub').value)/1000*curr().duration)}
let dx
canvas.onpointerdown=e=>{dx=e.clientX;canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{if(dx==null)return;target+=(e.clientX-dx)*.009;dx=e.clientX;view='自由旋轉';$('viewLabel').textContent=view}
canvas.onpointerup=canvas.onpointercancel=()=>{dx=null}
function change(id){if(!cast)return;body?.root.removeFromParent();body?.dispose();body=new Body(cast,id);scene.add(body.root);player=new MotionPlayer(body);player.play(selected,true);player.step(1/60);$('actor').textContent=CAST.find(c=>c.id===id)?.name||CAST[0].name}
$('character').onchange=()=>change($('character').value)
function createStage(){
 renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03
 scene=new THREE.Scene();scene.background=new THREE.Color('#102839');scene.fog=new THREE.Fog('#102839',7,17)
 camera=new THREE.PerspectiveCamera(30,1,.05,40)
 const env=new THREE.Scene();env.background=new THREE.Color('#304f62')
 const softbox=(x,y,z,w,h,color,power)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(power),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,1,0);env.add(m)}
 softbox(-3,5,-3,5,4,'#ffe0b8',3.2);softbox(4,3,2,4,3,'#9adaff',2.1);softbox(0,2,5,3,5,'#4cdecc',1.8)
 const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(env,.08).texture;pmrem.dispose()
 const key=new THREE.DirectionalLight('#fff0dd',3.25);key.position.set(-3,5,-4);key.castShadow=true;key.shadow.mapSize.setScalar(2048);Object.assign(key.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.1,far:16});key.shadow.bias=-.00015;key.shadow.normalBias=.025;key.shadow.radius=3;scene.add(key,new THREE.HemisphereLight('#bbdcec','#33403c',1.05))
 const fill=new THREE.DirectionalLight('#dceeff',1.9);fill.position.set(4,2,-2);scene.add(fill);for(const x of [-4,4]){const soft=new THREE.DirectionalLight('#f7e8d8',.75);soft.position.set(x,2,0);scene.add(soft)}
 const rim=new THREE.DirectionalLight('#5ee6d1',2.35);rim.position.set(2,3,5);scene.add(rim)
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(36,36),new THREE.MeshStandardMaterial({color:'#192f38',roughness:.78,metalness:.06}));floor.rotation.x=-Math.PI/2;floor.position.y=-.022;floor.receiveShadow=true;scene.add(floor)
 const plate=new THREE.Mesh(new THREE.CylinderGeometry(1.7,1.72,.035,96),new THREE.MeshStandardMaterial({color:'#234450',roughness:.55,metalness:.15}));plate.position.y=-.02;plate.receiveShadow=true;scene.add(plate)
 const grid=new THREE.GridHelper(3.25,13,'#659b9c','#3a5358');grid.position.y=.005;grid.material.opacity=.34;grid.material.transparent=true;scene.add(grid)
 const ring=new THREE.Mesh(new THREE.RingGeometry(1.65,1.68,96),new THREE.MeshBasicMaterial({color:'#78d5bd',side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.01;scene.add(ring)
 // Subtle physical stage fins, not screen-space bloom. Keep silhouette and hands readable.
 // Keep the review stage unobstructed: ground grid provides stance reference.
}
async function open(){try{createStage();cast=await loadCast();change(CAST[0].id);let last=performance.now(),w0=0,h0=0
 const frame=now=>{requestAnimationFrame(frame);if(document.hidden)return;const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;const w=stage.clientWidth,h=stage.clientHeight;if(w!==w0||h!==h0){w0=w;h0=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
 angle+=Math.atan2(Math.sin(target-angle),Math.cos(target-angle))*(1-Math.exp(-dt*8));const gait=isGait(selected),tall=body?.tall??1,dist=(gait?4.45*tall:6.65)+Math.max(0,1-camera.aspect)*(gait?2.15:2.1);camera.position.set(Math.sin(angle)*dist,gait?1.25*tall:1.83,-Math.cos(angle)*dist);camera.lookAt(0,gait?.92*tall:1.36,0)
 if(player&&!paused){const m=curr();player.step(dt*rate);if(seq&&player.time>=m.duration*(m.loop?2:1)){seqIndex=(seqIndex+1)%CLIPS.length;select(CLIPS[seqIndex].id,true)}else if(!seq&&!m.loop&&player.time>=m.duration)player.play(selected,true)}
 if(player){const m=curr(),t=m.loop?player.time%m.duration:Math.min(player.time,m.duration);$('scrub').value=Math.round(t/m.duration*1000);$('clock').textContent=t.toFixed(2)+' s'}
 renderer.render(scene,camera)
 };requestAnimationFrame(frame)
 }catch(e){console.error(e);$('fail').hidden=false}}
open()
