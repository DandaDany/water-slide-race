import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {install} from './fakedom.js'
const url=new URL('docs/',import.meta.url);install(readFileSync(new URL('index.html',url),'utf8'))
Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>({width:4,height:4,close(){}}),configurable:true});Object.defineProperty(globalThis,'fetch',{value:async p=>new Response(readFileSync(new URL(String(p),url))),configurable:true})
const THREE=await import('three'),{Body,CAST,loadCast}=await import('./docs/body.js'),{MotionPlayer}=await import('./docs/motions.js')
const cast=await loadCast(),tmp=new THREE.Vector3(),summary=[]
for(const c of CAST){
 const b=new Body(cast,c.id),m=new MotionPlayer(b);m.play('run',true);m.seek(0);let v=6.9,z=0,prev=[],prevQ=null,min=Infinity,highest=-Infinity,maxSlip=0,cumSlip=0,N=0,clamp=0,delta=0
 for(let j=0;j<210;j++){
  if(j===65)m.play('sprint');if(j===134)m.play('run')
  v+=((j>=65&&j<134?7.75:6.9)-v)*(1-Math.exp(-7/60));z-=v/60;b.root.position.z=z;m.step(1/60,{height:0,speed:v});const qa=m.rig.qa
  if(j>0)for(let k=0;k<b.mesh.skeleton.bones.length;k++) delta=Math.max(delta,b.mesh.skeleton.bones[k].quaternion.angleTo(prevQ[k]))
  prevQ=b.mesh.skeleton.bones.map(x=>x.quaternion.clone())
  for(let i=0;i<2;i++){
   const f=qa.feet[i],p=b.mesh.geometry.attributes.position,ids=m.rig.feet[i].ids;let low=Infinity,total=0,n=0
   for(const k of ids){tmp.fromBufferAttribute(p,k);b.mesh.applyBoneTransform(k,tmp);tmp.applyMatrix4(b.mesh.matrixWorld);low=Math.min(low,tmp.y)
    if(p.getY(k)<.035&&Math.abs(p.getZ(k)+.045)<.06){total+=tmp.z;n++}
   }
   const zz=total/n;min=Math.min(min,low);if(f.stance)highest=Math.max(highest,low)
   if(f.stance&&f.u>.285&&f.u<.64&&prev[i]?.stance&&prev[i].u>.285&&prev[i].u<.64&&n){const drift=Math.abs(zz-prev[i].z);maxSlip=Math.max(maxSlip,drift);cumSlip+=drift;N++}
   prev[i]={stance:f.stance,u:f.u,z:zz};clamp+=f.reachClamped
  }
 }
 summary.push({character:c.id,frames:210,min:+min.toFixed(4),highest:+highest.toFixed(4),maxSlip:+maxSlip.toFixed(4),meanSlip:+(cumSlip/N).toFixed(5),N,clamp,delta:+delta.toFixed(3)});b.dispose()
}
for(const r of summary)assert(r.min>-.012&&r.highest<.023&&r.maxSlip<.006&&r.clamp===0&&r.delta<.85,JSON.stringify(r))
console.log(JSON.stringify(summary,null,2))
