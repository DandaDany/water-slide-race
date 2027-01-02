// Simulation owns accepted action events; rendering consumes each instance once.
const gaitOrIdle=new Set(['idle','walk','run','sprint'])
export function syncRaceMotion(body,p,dt){
 const id=p.finish!==null?'cheer':p.anim
 const instance=p.animInstance
 // A different name is handled by MotionPlayer. An accepted same-name
 // one-shot may re-enter while its previous follow-through is still playing.
 const restart=instance!==(body.animInstance??0)&&!gaitOrIdle.has(id)&&body.m.id===id
 body.animInstance=instance
 body.m.play(id,restart)
 body.m.step(dt,{height:p.finish!==null?undefined:p.h,speed:Math.max(1.5,p.speed)})
}
