import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {install} from './fakedom.js'
const url=new URL('docs/',import.meta.url);install(readFileSync(new URL('index.html',url),'utf8'))
Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>({width:4,height:4,close(){}}),configurable:true});Object.defineProperty(globalThis,'fetch',{value:async p=>new Response(readFileSync(new URL(String(p),url))),configurable:true})
const THREE=await import('three'),{Body,CAST,loadCast}=await import('./docs/body.js'),{MotionPlayer}=await import('./docs/motions.js'),{GAIT,gaitCycle}=await import('./docs/gait.js')
const cast=await loadCast(),tmp=new THREE.Vector3(),a=new THREE.Vector3(),summary=[]
for(const c of CAST){const b=new Body(cast,c.id),m=new MotionPlayer(b)
 for(const [id,speed] of [['walk',1.45],['run',3.5],['run',6.9],['sprint',5.65],['sprint',7.75]]){
  m.play(id,true);m.seek(0);m.step(0,{speed});let planted=0,flight=0,transitions=0,slip=0,slipN=0,lowest=Infinity,highestPlant=-Infinity,maxReach=0,maxAngle=0,prev=[],qprev,ankleError=0,minKnee=Infinity,maxKnee=0
  const cfg=GAIT[id],cycle=gaitCycle(id,speed,b.tall),N=Math.round(cycle*180)
  for(let frame=0;frame<=N;frame++){
   const t=frame/60;b.root.position.z=-speed*t;m.gaitPhase=t/cycle;m.step(0,{speed});const qa=m.rig.qa,feet=qa.feet
   if(feet.some(f=>f.stance))planted++;else flight++
   const boneQ=b.mesh.skeleton.bones.map(x=>x.quaternion.clone());if(qprev) for(let j=0;j<boneQ.length;j++)maxAngle=Math.max(maxAngle,boneQ[j].angleTo(qprev[j]));qprev=boneQ
   for(let i=0;i<2;i++){
    const f=feet[i],samples=m.rig.feet[i].ids;let low=Infinity;let sumZ=0,nn=0
    for(const j of samples){tmp.fromBufferAttribute(b.mesh.geometry.attributes.position,j);b.mesh.applyBoneTransform(j,tmp);tmp.applyMatrix4(b.mesh.matrixWorld);low=Math.min(low,tmp.y)
     // use fixed low midsole vertices while foot is flat, to measure real skin motion, not just mathematical targets
     const p=b.mesh.geometry.attributes.position;if(p.getY(j)<.035&&Math.abs(p.getZ(j)+.045)<.060){sumZ+=tmp.z;nn++}
    }
    lowest=Math.min(lowest,low);if(f.stance)highestPlant=Math.max(highestPlant,low)
    if(f.stance&&f.u>.285&&f.u<.64&&prev[i]?.stance&&prev[i].u>.285&&prev[i].u<.64&&nn>0){slip+=Math.abs(sumZ/nn-prev[i].z);slipN++}
    prev[i]={stance:f.stance,u:f.u,z:sumZ/nn}
    const ankle=b.mesh.skeleton.bones[i===0?12:14].getWorldPosition(a);const target=f.target;ankleError=Math.max(ankleError,Math.abs(ankle.z-(b.root.position.z+target[2]*b.tall)),Math.abs(ankle.x-target[0]*b.tall))
    maxReach+=f.reachClamped
    const hp=new THREE.Vector3(...f.hip),k=new THREE.Vector3(...f.knee),ank=new THREE.Vector3(...target),ang=Math.PI-hp.sub(k).angleTo(ank.sub(k));minKnee=Math.min(minKnee,ang);maxKnee=Math.max(maxKnee,ang)
   }
  }
  summary.push({id:c.id,gait:id,speed,frames:N+1,planted,flight,lowest:+lowest.toFixed(4),highestPlant:+highestPlant.toFixed(4),avgSlip:slipN?+(slip/slipN).toFixed(4):null,slipN,ankleError:+ankleError.toFixed(4),maxAngle:+maxAngle.toFixed(3),reachClamps:maxReach,minKnee:Math.round(minKnee*180/Math.PI),maxKnee:Math.round(maxKnee*180/Math.PI)})
 }
 b.dispose()
}
const limits={lowest:Math.min(...summary.map(x=>x.lowest)),highestPlant:Math.max(...summary.map(x=>x.highestPlant)),maxSlip:Math.max(...summary.map(x=>x.avgSlip??0)),ankleError:Math.max(...summary.map(x=>x.ankleError)),maxAngle:Math.max(...summary.map(x=>x.maxAngle)),reachClamps:summary.reduce((s,x)=>s+x.reachClamps,0)}
assert(limits.lowest>-.012&&limits.highestPlant<.023,'foot ground violation '+JSON.stringify(limits))
assert(limits.maxSlip<.002&&limits.ankleError<.012&&limits.reachClamps===0,'stance/IK violation '+JSON.stringify(limits))
assert(limits.maxAngle<.85,'abrupt bone rotation')
for(const r of summary)assert(r.gait==='walk'?r.flight===0:r.flight>0,'incorrect flight pattern '+JSON.stringify(r))
console.log(JSON.stringify({limits,summary},null,2))
