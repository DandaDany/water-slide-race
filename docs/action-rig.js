// 3D equivalent of the Sprite Forge accepted-master/action-phase workflow.
// Keep A's one mesh and actual bones; sample fixed mocap clips, grounded
// and aligned by the game's renderer. No AI-generated/replaced character frames.
import * as THREE from 'three'
import {ACTION_REFERENCE} from './action-reference.js'
const Q=()=>new THREE.Quaternion(),X=new THREE.Vector3(1,0,0),mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
const get=(a,t)=>{const z=clamp(t,0,1)*(a.length-1),i=Math.min(a.length-2,Math.floor(z));return [i,z-i]}
function q(a,t){const [i,u]=get(a,t);return Q().fromArray(a[i]).slerp(Q().fromArray(a[i+1]),u)}
function val(a,t){const [i,u]=get(a,t);return mix(a[i],a[i+1],u)}
const def=[['hip',0,-1],['chest',1,0],['head',2,1],['armL',3,1],['foreL',4,3],['armR',5,1],['foreR',6,5],['legL',7,0],['shinL',8,7],['legR',9,0],['shinR',10,9],['ankleL',12,8],['wristL',13,4],['ankleR',14,10],['wristR',15,6]]
export const hasAction=id=>Object.hasOwn(ACTION_REFERENCE,id)
// The actual existing A bind axes are used, including additional ankle/wrist bones.
export function applyAction(b,id,t){
 const a=ACTION_REFERENCE[id];if(!a)return null;const bones=b.mesh.skeleton.bones,global=[],phase=clamp(t,0,1)
 b.tilt.rotation.set(0,0,0);b.tilt.position.set(0,0,0);b.bones[0].position.set(0,id==='attack'?mix(val(a.hipY,phase),a.hipY[0],ease((phase-.52)/.48)):val(a.hipY,phase),0)
 for(const [name,i,parent] of def){
  let qq=q(a.quaternions[name],phase)
  // Retain one captured strike, then settle into the opening guard rather
  // than playing a second punch or reversing the entire move.
  if(id==='attack')qq.slerp(q(a.quaternions[name],0),ease((phase-.52)/.48))
  // Real high-object push is aimed a little below shoulder height for the
  // game, while retaining recorded follow-through and forward recovery.
  if(id==='shove'&&/^(arm|fore|wrist)/.test(name)){const lower=.24*Math.sin(Math.PI*phase);qq=new THREE.Quaternion().setFromAxisAngle(X,-lower).multiply(qq)}
  global[i]=qq
  const local=parent<0?qq:global[parent].clone().invert().multiply(qq)
  // The original CMU hand joints are noisy; preserve forearm's twist and soften wrists.
  bones[i].quaternion.copy(name.startsWith('wrist')?Q().slerp(local,.25):local)
 }
 bones[11].quaternion.identity()
 return {height:val(a.air,phase),source:a.source}
}
export function slideFeet(b,t){
 const bones=b.mesh.skeleton.bones
 const amount=ease((t-.10)/.15)*(1-ease((t-.70)/.19))
 for(const [shin,foot] of [[8,12],[10,14]]){
  const target=Q().setFromAxisAngle(X,.22)
  bones[foot].quaternion.copy(Q().slerp(b.q[shin].clone().invert().multiply(target),amount))
 }
}
