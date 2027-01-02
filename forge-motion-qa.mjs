import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {install} from './fakedom.js'
const url=new URL('docs/',import.meta.url);install(readFileSync(new URL('index.html',url),'utf8'))
Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>({width:4,height:4,close(){}}),configurable:true});Object.defineProperty(globalThis,'fetch',{value:async p=>new Response(readFileSync(new URL(String(p),url))),configurable:true})
const THREE=await import('three'),{Body,CAST,loadCast}=await import('./docs/body.js'),{CLIPS,MotionPlayer}=await import('./docs/motions.js')
const cast=await loadCast(),byId=new Map(CLIPS.map(x=>[x.id,x])),tmp=new THREE.Vector3()
const sequence=['idle','walk','run','sprint','jump','vault','run','slide','roll','run','attack','shove','stagger','knockback','cheer','idle','dive','run']
const summary=[]
for(const c of CAST){
 const b=new Body(cast,c.id),m=new MotionPlayer(b),p=b.mesh.geometry.attributes.position
 let min=Infinity,maxJump=0,maxPos=0,maxDelta=0,frames=0,worst='',prev=null,prevHip=null
 for(const id of sequence){
  m.play(id);const n=Math.ceil(byId.get(id).duration*60)
  for(let f=0;f<n;f++){
   m.step(1/60);frames++;const q=b.mesh.skeleton.bones.map(x=>x.quaternion.clone()),hip=b.bones[0].position.clone().add(b.tilt.position)
   if(prev){for(let k=0;k<q.length;k++)maxDelta=Math.max(maxDelta,q[k].angleTo(prev[k]));maxPos=Math.max(maxPos,hip.distanceTo(prevHip))}
   prev=q;prevHip=hip
   let low=Infinity,high=-Infinity
   for(let j=0;j<p.count;j+=13){tmp.fromBufferAttribute(p,j);b.mesh.applyBoneTransform(j,tmp);tmp.applyMatrix4(b.mesh.matrixWorld);assert(tmp.toArray().every(Number.isFinite),id+' nonfinite');low=Math.min(low,tmp.y);high=Math.max(high,tmp.y)}
   if(low<min){min=low;worst=id+':'+f}maxJump=Math.max(maxJump,high);assert(high<4.0&&low>-.12,JSON.stringify({id,low,high,c:c.id}))
  }
 }
 summary.push({id:c.id,frames,min:+min.toFixed(4),highest:+maxJump.toFixed(4),maxBoneDelta:+maxDelta.toFixed(3),maxHipDelta:+maxPos.toFixed(3),worst});b.dispose()
}
console.log(JSON.stringify(summary,null,2))
for(const r of summary)assert(r.min>-.025&&r.maxBoneDelta<1.3&&r.maxHipDelta<.20,JSON.stringify(r))
