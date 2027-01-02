// Shared parkour motion clips: the same skeleton/mesh as the race, not a separate illustration.
import * as THREE from 'three'
import {GAIT,GaitRig,isGait,gaitCycle} from './gait.js'
const D=Math.PI/180, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), ease=v=>v*v*(3-2*v), mix=(a,b,t)=>a+(b-a)*t
const down=(pitch,spread=0)=>[spread,-Math.cos(pitch*D),-Math.sin(pitch*D)]
const up=(pitch=0,side=0)=>[side,Math.cos(pitch*D),-Math.sin(pitch*D)]
const make=(y,lean,armR,elbowR,thighR,kneeR,armL,elbowL,thighL,kneeL,extra={})=>{
  // Positive angle = forward; knee flexion rotates lower leg back. Separate direction of each segment.
  const a=(a,e,m)=>[down(a,m*.13),down(a+e,m*.055)]
  const r=a(armR,elbowR,1),l=a(armL,elbowL,-1)
  return {y,torso:up(lean),head:up(lean*.25),arm:r[0],fore:r[1],leg:down(thighR,.06),shin:down(thighR-kneeR,.01),L:{arm:l[0],fore:l[1],leg:down(thighL,-.06),shin:down(thighL-kneeL,-.01)},...extra}
}
const neutral=make(.84,0,-8,20,2,5,-8,20,2,5)
const ready=make(.73,15,-15,65,18,34,15,70,8,35)
const squat=make(.53,32,-20,55,48,92,-20,55,48,92)
const apex=make(.81,12,48,42,48,72,70,30,31,60)
const tuck=make(.53,64,30,74,86,128,24,80,75,120)
const blend=(a,b,t)=>{const f=(x,y)=>x.map((v,i)=>mix(v,y[i],t)),p={y:mix(a.y,b.y,t),torso:f(a.torso,b.torso),head:f(a.head,b.head),L:{}};for(const k of ['arm','fore','leg','shin']){p[k]=f(a[k],b[k]);p.L[k]=f(a.L[k],b.L[k])}return p}
const keys=(frames,t)=>{let x=clamp(t,0,1);for(let i=1;i<frames.length;i++){const [b,p]=frames[i],[a,q]=frames[i-1];if(x<=b)return blend(q,p,ease((x-a)/(b-a)))}return frames.at(-1)[1]}
const gait=(phase,kind)=>{
  const speed=kind==='walk'?0.7:kind==='run'?1:1.4,step=Math.sin(phase),stepL=-step
  const angle=kind==='walk'?26:kind==='run'?43:63,bend=kind==='walk'?38:kind==='run'?76:98
  const kR=8+bend*Math.max(0,Math.cos(phase)),kL=8+bend*Math.max(0,-Math.cos(phase))
  return make(.82+(kind==='walk'?.013:.027)*Math.cos(2*phase),kind==='walk'?5:kind==='run'?14:23, -step*angle*.72,kind==='walk'?36:78,step*angle,kR,step*angle*.72,kind==='walk'?36:78,stepL*angle,kL,{head:up(kind==='sprint'?4:0,Math.sin(phase)*.015)})
}
export const CLIPS=[
 {id:'idle',name:'待機',duration:2.4,loop:true,desc:'呼吸、微幅重心轉移'},
 {id:'walk',name:'步行',duration:1.1,loop:true,desc:'雙腳交替踩地、雙臂反向'},
 {id:'run',name:'跑步',duration:.72,loop:true,desc:'提膝、後踢、前傾與擺臂'},
 {id:'sprint',name:'衝刺',duration:.54,loop:true,desc:'更大的步幅、前傾及節奏'},
 {id:'crouch',name:'下蹲',duration:1.4,desc:'降低骨盆、膝關節彎曲'},
 {id:'jump',name:'起跳與落地',duration:1.12,desc:'蓄力→伸展→騰空→著地緩衝'},
 {id:'vault',name:'翻越障礙',duration:1.04,desc:'雙手撐、跨腿、收腿、站回'},
 {id:'slide',name:'滑鏟',duration:1.04,desc:'重心降低、伸腿、收回站直'},
 {id:'roll',name:'前滾翻',duration:1.1,desc:'抱膝翻滾、前移、站回'},
 {id:'attack',name:'揮擊',duration:.78,desc:'準備、出手、跟隨、回收'},
 {id:'shove',name:'推擠',duration:.72,desc:'雙手伸出、移重心、回復'},
 {id:'stagger',name:'受擊踉蹌',duration:.96,desc:'側向偏移、交叉踩步、平衡'},
 {id:'knockback',name:'擊飛復原',duration:1.3,desc:'失衡騰空、落地、撐地起身'},
 {id:'cheer',name:'勝利歡呼',duration:1.7,desc:'上揚雙臂、輕跳、自然回位'},
 {id:'dive',name:'魚躍',duration:1.22,desc:'下蹲蓄力、向前撲、觸地收腿'},
]
const lookup=new Map(CLIPS.map(x=>[x.id,x]))
export function sampleMotion(id,time){
  const d=lookup.get(id)||CLIPS[0],t=d.loop?((time%d.duration)+d.duration)%d.duration/d.duration:clamp(time/d.duration,0,1)
  let P=neutral,h=0,roll=0,shift=0,pitch=0
  const air=(a,b,peak)=>t>a&&t<b?peak*Math.sin((t-a)/(b-a)*Math.PI):0
  switch(d.id){
    case 'idle':P=make(.84+.008*Math.sin(t*2*Math.PI),1,-7,24,2,6,-10,25,-2,6);break
    case 'walk':case 'run':case 'sprint':P=gait(t*2*Math.PI,d.id);break
    case 'crouch':P=keys([[0,neutral],[.35,squat],[.65,squat],[1,neutral]],t);break
    case 'jump':P=keys([[0,ready],[.18,squat],[.29,make(.87,-5,100,10,-10,4,100,10,-10,4)],[.52,apex],[.78,make(.76,18,-25,65,23,35,10,65,18,47)],[.87,squat],[1,ready]],t);h=air(.23,.79,.68);break
    case 'vault':P=keys([[0,ready],[.16,make(.62,40,70,48,36,60,80,30,36,60)],[.40,make(.72,55,105,8,86,103,112,8,52,70)],[.62,make(.78,18,30,45,50,60,12,58,-18,50)],[.82,squat],[1,ready]],t);h=air(.23,.75,.42);shift=.15*Math.sin(t*Math.PI);break
    case 'slide':P=keys([[0,ready],[.21,make(.29,-35,-30,65,75,7,10,70,75,14)],[.67,make(.24,-38,-35,55,83,5,25,65,64,15)],[.86,squat],[1,ready]],t);shift=.12*Math.sin(t*Math.PI);break
    case 'roll':P=keys([[0,ready],[.2,squat],[.38,tuck],[.73,tuck],[.88,squat],[1,ready]],t);pitch=2*Math.PI*ease(clamp((t-.22)/.57,0,1));break
    case 'attack':P=keys([[0,ready],[.24,make(.74,10,-45,108,12,25,34,90,22,32)],[.43,make(.79,22,83,9,16,22,-40,85,-16,20)],[.62,make(.77,20,65,20,20,24,-22,85,-10,16)],[1,ready]],t);roll=.12*Math.sin(t*Math.PI);break
    case 'shove':P=keys([[0,ready],[.22,squat],[.44,make(.79,24,76,11,20,20,76,11,-12,18)],[.67,make(.77,20,60,24,14,25,60,24,-8,20)],[1,ready]],t);shift=.15*Math.sin(t*Math.PI);break
    case 'stagger':P=keys([[0,ready],[.17,make(.79,-9,70,35,-20,35,-35,25,35,50)],[.48,make(.58,33,-20,24,58,81,75,45,-25,55)],[.76,squat],[1,neutral]],t);roll=-.27*Math.sin(t*Math.PI);shift=.24*Math.sin(t*Math.PI);break
    case 'knockback':P=keys([[0,ready],[.18,make(.74,-42,52,18,58,21,-55,50,15,45)],[.53,make(.26,-68,46,65,77,30,38,68,72,42)],[.78,tuck],[1,ready]],t);h=air(.07,.53,.55);roll=.4*Math.sin(t*Math.PI);break
    case 'cheer':P=keys([[0,neutral],[.2,squat],[.42,make(.85,-6,152,12,10,15,154,9,12,17)],[.67,make(.84,-4,154,19,2,6,148,20,5,8)],[.87,neutral],[1,neutral]],t);h=air(.25,.57,.17);break
    case 'dive':P=keys([[0,ready],[.21,squat],[.42,make(.84,67,105,15,-25,40,103,20,-25,35)],[.64,make(.42,74,95,22,48,63,95,22,42,72)],[.86,tuck],[1,ready]],t);h=air(.22,.73,.39);pitch=.16*Math.sin(t*Math.PI);break
  }
  return {pose:P,height:h,roll,shift,pitch,phase:t}
}
// Blends clip transitions over 140 ms and uses the actual skinned feet as a ground-contact reference.
// Bounds are sampled from rest mesh sole vertices; the renderer and skinning rig are unchanged.
export class MotionPlayer{
  constructor(body){this.body=body;this.id='idle';this.time=0;this.prev=null;this.fade=1;this.curr=sampleMotion('idle',0);this.tmp=new THREE.Vector3();this.rig=new GaitRig(body);this.gaitPhase=0;this.gaitFrom=null;this.transition=null;const pos=body.mesh.geometry.attributes.position;this.sole=[];this.surface=[];for(let i=0;i<pos.count;i++){if(pos.getY(i)<.18)this.sole.push(i);if(i%9===0)this.surface.push(i)}this.probes=[...new Set([...this.sole,...this.surface])]}
  capture(){const b=this.body;return {q:b.mesh.skeleton.bones.map(x=>x.quaternion.clone()),hip:b.bones[0].position.clone(),tilt:b.tilt.position.clone(),rot:b.tilt.quaternion.clone()}}
  play(id,restart=false){if(!lookup.has(id))return;if(this.id!==id||restart){const old=this.id;this.prev=this.curr;this.fade=0;this.gaitFrom=isGait(old)&&isGait(id)&&old!==id?(this.rig.params??GAIT[old]):null;this.transition=this.gaitFrom?null:this.capture();this.id=id;this.time=0;if(restart||!isGait(old)||!isGait(id)){this.gaitPhase=0;this.rig.resetAnchors()}}}
  seek(t){this.time=Math.max(0,t);this.fade=1;this.prev=null;this.transition=null;this.gaitFrom=null;this.rig.resetAnchors();this.body.snap=true;if(isGait(this.id))this.gaitPhase=this.time/GAIT[this.id].cycle;return this.step(0)}
  step(dt,{height,ground=true,speed}={}){const b=this.body,d=Math.max(0,dt);this.time+=d;this.fade=Math.min(1,this.fade+d/.18);const raw=sampleMotion(this.id,this.time);this.curr=raw
    if(isGait(this.id)){
      const target=GAIT[this.id],c=this.gaitFrom&&this.fade<1?Object.fromEntries(Object.keys(target).map(k=>[k,mix(this.gaitFrom[k],target[k],ease(this.fade))])):target
      if(this.fade>=1)this.gaitFrom=null
      this.gaitPhase+=d/gaitCycle(this.id,speed,b.tall,c)
      this.rig.pose(this.id,this.gaitPhase,speed,height??0,c)
    }else{
      this.rig.resetExtra();b.tilt.position.set(raw.shift,0,0);b.tilt.rotation.set(raw.pitch,0,raw.roll);b.update('run',Math.min(.05,Math.max(dt,.001)),{plain:true,customPose:raw.pose,wave:0})
      b.root.updateMatrixWorld(true);b.mesh.skeleton.update()
      let min=Infinity;for(const i of this.probes){this.tmp.fromBufferAttribute(b.mesh.geometry.attributes.position,i);b.mesh.applyBoneTransform(i,this.tmp);this.tmp.applyMatrix4(b.mesh.matrixWorld);min=Math.min(min,this.tmp.y-b.root.position.y)}
      b.tilt.position.y=ground&&Number.isFinite(min)?-min+.02+(height??raw.height):height??raw.height
    }
    if(this.transition&&this.fade<1){const a=ease(this.fade),old=this.transition;for(let i=0;i<old.q.length;i++)b.mesh.skeleton.bones[i].quaternion.slerp(old.q[i],1-a)
      b.bones[0].position.lerp(old.hip,1-a);b.tilt.position.lerp(old.tilt,1-a);b.tilt.quaternion.slerp(old.rot,1-a)
    }else this.transition=null
    b.root.updateMatrixWorld(true);b.mesh.skeleton.update();return raw
  }
}
