import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { install } from './fakedom.js'
install(readFileSync(new URL('docs/index.html',import.meta.url),'utf8'))
Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>({width:4,height:4,close(){}}),configurable:true});Object.defineProperty(globalThis,'fetch',{value:async p=>new Response(readFileSync(new URL('docs/'+String(p),import.meta.url))),configurable:true})
const THREE=await import('three')
const {Body,CAST,loadCast}=await import('./docs/body.js')
const {CLIPS,MotionPlayer,sampleMotion}=await import('./docs/motions.js')
const cast=await loadCast(), tmp=new THREE.Vector3()
let min=Infinity, worst='', count=0
for(const c of CAST){const b=new Body(cast,c.id),m=new MotionPlayer(b)
 for(const clip of CLIPS){m.play(clip.id,true);let p
  for(let i=0;i<Math.ceil(clip.duration*60);i++){
   const d=m.step(1/60);for(const bone of b.bones)assert(bone.quaternion.toArray().every(Number.isFinite))
   assert(Number.isFinite(b.tilt.position.y));assert(d.height>=-.00001)
   if(i%8===0){const a=b.mesh.geometry.attributes.position;let localMin=Infinity;for(let j=0;j<a.count;j+=37){tmp.fromBufferAttribute(a,j);b.mesh.applyBoneTransform(j,tmp);tmp.applyMatrix4(b.mesh.matrixWorld);assert(tmp.toArray().every(Number.isFinite));localMin=Math.min(localMin,tmp.y)}
    if(localMin<min){min=localMin;worst=c.id+':'+clip.id+':'+i}
   }
   if(p){const q=b.bones.map(bn=>bn.quaternion.clone());for(let j=0;j<q.length;j++)assert(q[j].angleTo(p[j])<1.4, 'joint snapped '+clip.id+' '+i+' '+j)}
   p=b.bones.map(bn=>bn.quaternion.clone());count++
  }
 }
 b.dispose()
}
assert(min>-.03, "excessive sampled ground penetration "+worst);
console.log({clips:CLIPS.length,characters:CAST.length,frames:count,lowestSampledVertex:min,worst})
