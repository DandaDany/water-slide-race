// Locomotion for the original A cast: real ankle/wrist joints + phase-specific
// support/swing IK. No mesh/texture asset substitution; legacy Body users unchanged.
import * as THREE from 'three'
import {BONES} from './cast.js'
import {REFERENCE} from './gait-reference.js'
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),Q=()=>new THREE.Quaternion(),X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1)
const PI=Math.PI,TAU=PI*2,D=PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)},frac=x=>((x%1)+1)%1
const rx=a=>Q().setFromAxisAngle(X,a),ry=a=>Q().setFromAxisAngle(Y,a),rz=a=>Q().setFromAxisAngle(Z,a)
const rest=BONES.map(b=>V(...b.end).sub(V(...b.at)).normalize())
export const GAIT={walk:{cycle:1.10,speed:1.45,duty:.59,sweep:.92,lift:.105,hip:.79,bob:.018,lean:5,arm:19,elbow:32,strike:18,off:-22,refWeight:1,walkMix:1,sprintMix:0},run:{cycle:.79,speed:3.05,duty:.36,sweep:.82,lift:.23,hip:.768,bob:.032,lean:9,arm:34,elbow:85,strike:0,off:-32,refWeight:1,walkMix:0,sprintMix:0},sprint:{cycle:.44,speed:5.65,duty:.22,sweep:.87,lift:.36,hip:.765,bob:.050,lean:18,arm:53,elbow:93,strike:8,off:-25,refWeight:1,walkMix:0,sprintMix:1}}
export const isGait=id=>Object.hasOwn(GAIT,id)
export const gaitCycle=(id,speed,tall=1,c=GAIT[id])=>{if(speed==null)return c.cycle;const v=Math.max(.6,speed),natural=clamp(c.cycle*Math.sqrt(c.speed/v),c.cycle*.67,c.cycle*1.32),minDuty=id==='walk'?.52:.23;return Math.max(.28,Math.min(natural,c.sweep*tall/(v*minDuty)))}
const cached=new WeakMap()
const sideData=[{s:-1,leg:7,shin:8,arm:3,fore:4,foot:12,hand:13},{s:1,leg:9,shin:10,arm:5,fore:6,foot:14,hand:15}]
function weightsFor(geometry,shoulder){
 let out=cached.get(geometry);if(out)return out
 out=geometry.clone();const p=geometry.attributes.position,oldI=geometry.attributes.skinIndex.array,oldW=geometry.attributes.skinWeight.array,si=new Uint8Array(oldI.length),sw=new Uint8Array(oldW.length)
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),sd=x<0?sideData[0]:sideData[1],wk=.73+.2*(shoulder-1)
  let f=1-smooth((y-.055)/.105),h=smooth((Math.abs(x)-wk+.045)/.09);const m=new Map(),active=[0,1,2,3].filter(j=>oldW[4*i+j]>0).length
  if(active===4){f=f>=.5?1:0;h=h>=.5?1:0} // preserve every original parent influence; never drop a fifth slot
  const add=(k,v)=>{if(v>0)m.set(k,(m.get(k)||0)+v)}
  for(let j=0;j<4;j++){const k=oldI[4*i+j],w=oldW[4*i+j];if(!w)continue
   if(k===sd.shin&&f>0){add(k,w*(1-f));add(sd.foot,w*f)}else if(k===sd.fore&&h>0){add(k,w*(1-h));add(sd.hand,w*h)}else add(k,w)
  }
  const top=[...m].sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((s,x)=>s+x[1],0)||1,vals=top.map(a=>Math.round(a[1]/total*255));vals[0]+=255-vals.reduce((s,x)=>s+x,0)
  for(let j=0;j<top.length;j++){si[4*i+j]=top[j][0];sw[4*i+j]=vals[j]}
 }
 out.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));out.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4,true));cached.set(geometry,out);return out
}
// Retarget sampled real-world BVH joint rotations. The loop is mirrored,
// symmetrized and spline-smoothed offline; speed/contact still matched by IK.
function scalar(ref,key,u){const a=ref[key],x=clamp(u,0,1)*(a.length-1),i=Math.min(a.length-2,Math.floor(x));return mix(a[i],a[i+1],x-i)}
function refScalar(c,key,u){return mix(mix(scalar(REFERENCE.run,key,u),scalar(REFERENCE.sprint,key,u),c.sprintMix),scalar(REFERENCE.walk,key,u),c.walkMix)}
function quatAt(ref,name,t){const arr=ref.quaternions[name],x=frac(t)*arr.length,i=Math.floor(x),j=(i+1)%arr.length;return Q().fromArray(arr[i]).slerp(Q().fromArray(arr[j]),x-i)}
function refQuat(c,name,t){return quatAt(REFERENCE.run,name,t).slerp(quatAt(REFERENCE.sprint,name,t),c.sprintMix).slerp(quatAt(REFERENCE.walk,name,t),c.walkMix)}
function supportPose(t,c,sweep,duty,feet){
 const stance=t<duty,front=-sweep*.46,back=front+sweep,u=stance?t/duty:(t-duty)/(1-duty)
 let z,h,pitch,pivot
 const {strike,off}=c
 if(stance){
  z=mix(front,back,u);h=0
  pitch=mix(strike,0,smooth(u/.22))+off*smooth((u-.66)/.34)
  if(c.refWeight){const real=refScalar(c,'stancePitch',u),a=refScalar(c,'stancePitch',0),z=refScalar(c,'stancePitch',1);const corrected=real+mix(strike-a,off-z,u);pitch=mix(pitch,clamp(corrected,-42,18),.52*c.refWeight)}
  pivot=mix(feet.heel,feet.toe,smooth(u))
 }else{
  const e=smooth(u),m=sweep*(1-duty)/duty
  z=mix(back,front,e)+m*u*(1-u)**2-m*u*u*(1-u)
  h=c.lift*Math.pow(Math.sin(PI*u),1.45)*(1+.15*Math.sin(TAU*u))
  if(c.refWeight){const e=clamp(refScalar(c,'swingZ',u),-.12,1.12),zref=mix(back,front,e),influence=.68*c.refWeight*Math.sin(PI*u);z=mix(z,zref,influence);h=mix(h,c.lift*refScalar(c,'swingLift',u),.83*c.refWeight)}
  pitch=mix(off,-4,smooth(u/.5))+mix(0,strike+4,smooth((u-.55)/.45))
  if(c.refWeight){const real=refScalar(c,'swingPitch',u),a=refScalar(c,'swingPitch',0),z=refScalar(c,'swingPitch',1);const corrected=real+mix(off-a,strike-z,u);pitch=mix(pitch,clamp(corrected,-45,22),.57*c.refWeight)}
  // match both pivot positions exactly at swing endpoints, avoiding a discontinuity
  pivot=mix(feet.toe,feet.heel,e)
 }
 const a=pitch*D,cs=Math.cos(a),sn=Math.sin(a)
 let low=Infinity
 for(const q of feet.points)low=Math.min(low,q.y*cs-q.z*sn)
 const ankleY=.004-low+h,ankleZ=z+pivot-(feet.soleY*sn+pivot*cs)
 return {stance,u,h,pitch:a,ankleY,ankleZ,centerZ:z,sweep}
}
const limb=(i,dir)=>Q().setFromUnitVectors(rest[i],dir.clone().normalize())
export class GaitRig{
 constructor(body){
  this.body=body;const m=body.mesh,orig=m.skeleton;this.baseGeometry=m.geometry
  const bones=[...orig.bones],inverses=orig.boneInverses.map(x=>x.clone()),g=weightsFor(m.geometry,body.sh);m.geometry=g;this.extra=[];this.feet=[];this.phase=0;this.qa=null;this.tmp=V();this.anchors=[null,null];this.offsets=[0,0];this.lastRoot=null;this.params=null
  for(const sd of sideData){
   for(const [par,id,name] of [[sd.shin,sd.foot,'ankle'],[sd.fore,sd.hand,'wrist']]){
    const bone=new THREE.Bone(),a=BONES[par].at,e=BONES[par].end,pos=V(e[0]-a[0],e[1]-a[1],e[2]-a[2]);bone.name=name+sd.s;bone.position.copy(pos);bones[par].add(bone);bones[id]=bone;inverses[id]=new THREE.Matrix4().makeTranslation(-pos.x,-pos.y,-pos.z).multiply(inverses[par]);this.extra.push(bone)
   }
   const origin=V(...BONES[sd.shin].end),p=g.attributes.position,points=[],ids=[]
   for(let i=0;i<p.count;i++){if(p.getX(i)*sd.s>.025&&p.getY(i)<.12){ids.push(i);points.push(V(p.getX(i),p.getY(i),p.getZ(i)).sub(origin))}}
   if(!points.length)throw Error('foot geometry absent: '+body.id)
   this.feet.push({origin,points,ids,soleY:Math.min(...points.map(p=>p.y)),heel:Math.max(...points.map(p=>p.z))*.75,toe:Math.min(...points.map(p=>p.z))*.82})
  }
  const bind=m.bindMatrix.clone();m.bind(new THREE.Skeleton(bones,inverses),bind);orig.dispose()
 }
 resetAnchors(){this.anchors=[null,null];this.offsets=[0,0];this.lastRoot=null}
 resetExtra(){for(const b of this.extra)b.quaternion.identity();this.qa=null;this.params=null;this.resetAnchors()}
 pose(kind,phase,speed,externalHeight=0,c=GAIT[kind]){
  const b=this.body,tall=b.tall,bs=b.bones,m=b.mesh;this.params=c
  const v=Math.max(.3,speed??c.speed),cycle=gaitCycle(kind,speed,tall,c),duty=Math.min(c.duty,c.sweep*tall/(v*cycle)),sweep=v*cycle*duty/tall
  const t=frac(phase),ts=[frac(t+.5),t],f=ts.map((p,i)=>supportPose(p,c,sweep,duty,this.feet[i]))
  // For treadmill/preview the analytic center sweeps backward. In the race,
  // lock the sole center against actual root displacement throughout stance,
  // including accelerating and changing gait. A teleport must release anchors.
  if(speed!=null){
   const z=b.root.position.z;if(this.lastRoot!=null&&Math.abs(z-this.lastRoot)>.7)this.resetAnchors();this.lastRoot=z
   for(let i=0;i<2;i++){const r=f[i]
    if(r.stance){if(this.anchors[i]==null)this.anchors[i]=z+tall*r.centerZ
     this.offsets[i]=(this.anchors[i]-z)/tall-r.centerZ
    }else{this.anchors[i]=null; }
    const a=r.stance?this.offsets[i]:this.offsets[i]*(1-smooth(r.u))
    r.ankleZ+=a;r.centerZ+=a
   }
  }else this.resetAnchors()

  // Ground is not inferred from the lowest moving foot. The pelvis is placed
  // above the support ankle, with a bounded two-leg reach and airborne arc.
  const yaw=Math.sin(TAU*t)*((3+c.lean*.30)*D),roll=Math.sin(TAU*t)*2.2*D
  const pelvis=rx(-c.lean*D*.19).multiply(ry(yaw)).multiply(rz(roll)).slerp(refQuat(c,'Hips',t),.78*c.refWeight)
  const chest=rx(-c.lean*D).multiply(ry(-yaw*.8)).multiply(rz(-roll*.6)).slerp(refQuat(c,'Spine1',t),.92*c.refWeight)
  const head=rx(-c.lean*D*.18).multiply(ry(yaw*.14)).slerp(refQuat(c,'Head',t),.72*c.refWeight)
  let hipY=c.hip+c.bob*(.5-.5*Math.cos(2*TAU*(t-duty*.5)))
  const L1=.3701,L2=.4101,hipOff=sideData.map(sd=>V(...BONES[sd.leg].at).sub(V(...BONES[0].at)).applyQuaternion(pelvis))
  for(let i=0;i<2;i++)if(f[i].stance){
   const sd=sideData[i],dx=sd.s*.106-hipOff[i].x,dz=f[i].ankleZ-hipOff[i].z,reach=Math.sqrt(Math.max(.08,(L1+L2-.013)**2-dx*dx-dz*dz))
   hipY=Math.min(hipY,f[i].ankleY+reach-hipOff[i].y)
  }
  // The ankle IK target must stay reachable in the airborne phase as well.
  // Limit pelvis smoothly; the swing arc itself remains continuous.
  for(let i=0;i<2;i++){
   const sd=sideData[i],dx=sd.s*.106-hipOff[i].x,dz=f[i].ankleZ-hipOff[i].z,reach=Math.sqrt(Math.max(.08,(L1+L2-.006)**2-dx*dx-dz*dz))
   hipY=Math.min(hipY,f[i].ankleY+reach-hipOff[i].y)
  }
  bs[0].position.set(0,hipY,0);bs[0].quaternion.copy(pelvis);bs[1].quaternion.copy(pelvis.clone().invert().multiply(chest));bs[2].quaternion.copy(chest.clone().invert().multiply(head));bs[11].quaternion.identity()
  const qa=[]
  for(let i=0;i<2;i++){
   const sd=sideData[i],hip=hipOff[i].clone().add(V(0,hipY,0)),target=V(sd.s*.106,f[i].ankleY,f[i].ankleZ)
   const to=target.clone().sub(hip),reach=to.length(),dist=clamp(reach,.10,L1+L2-.001),u=to.normalize(),along=(L1*L1-L2*L2+dist*dist)/(2*dist),pole=V(0,0,-1);pole.addScaledVector(u,-pole.dot(u)).normalize()
   const d1=u.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,L1*L1-along*along))).normalize(),d2=u.clone().multiplyScalar(dist).addScaledVector(d1,-L1).normalize()
   const q1=limb(sd.leg,d1),q2=limb(sd.shin,d2),qfoot=rx(f[i].pitch)
   bs[sd.leg].quaternion.copy(pelvis.clone().invert().multiply(q1));bs[sd.shin].quaternion.copy(q1.clone().invert().multiply(q2));m.skeleton.bones[sd.foot].quaternion.copy(q2.clone().invert().multiply(qfoot))
   // Contralateral arm drive: arm back when that leg reaches forward. Upper arm
   // and forearm share anatomical flexion plane instead of independent lag.
   const angle=-Math.cos(TAU*ts[i])*c.arm*D,flex=(c.elbow+8*Math.sin(TAU*ts[i]+.8))*D
   const a=V(sd.s*.15,-Math.cos(angle),-Math.sin(angle)).normalize(),e=V(-sd.s*.09,-Math.cos(angle+flex),-Math.sin(angle+flex)).normalize()
   const side=sd.s<0?'Left':'Right',au=limb(sd.arm,a).slerp(refQuat(c,side+'Arm',t),.97*c.refWeight),af=limb(sd.fore,e).slerp(refQuat(c,side+'ForeArm',t),.97*c.refWeight)
   bs[sd.arm].quaternion.copy(chest.clone().invert().multiply(au));bs[sd.fore].quaternion.copy(au.clone().invert().multiply(af));m.skeleton.bones[sd.hand].quaternion.copy(Q().setFromAxisAngle(Z,sd.s*.06))
   qa.push({...f[i],hip:hip.toArray(),target:target.toArray(),knee:d1.clone().multiplyScalar(L1).add(hip).toArray(),reachClamped:reach>L1+L2})
  }
  b.tilt.position.set(0,externalHeight,0);b.tilt.rotation.set(0,0,0);b.root.updateMatrixWorld(true);m.skeleton.update()
  let planted=Infinity
  for(let i=0;i<2;i++)if(f[i].stance)for(const j of this.feet[i].ids){this.tmp.fromBufferAttribute(m.geometry.attributes.position,j);m.applyBoneTransform(j,this.tmp);this.tmp.applyMatrix4(m.matrixWorld);planted=Math.min(planted,this.tmp.y-b.root.position.y-externalHeight)}
  // Correct sub-centimetre residuals due to actual character mesh shape,
  // not the airborne swing foot. Limit to avoid bounce/jumps.
  if(Number.isFinite(planted))b.tilt.position.y+=clamp(.005-planted,-.025,.025)
  b.root.updateMatrixWorld(true);m.skeleton.update();this.qa={kind,phase:t,duty,sweep,hipY,feet:qa,plant:planted};return this.qa
 }
}
