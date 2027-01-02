import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {install} from './fakedom.js'
import {createRace,tickRace} from './docs/parkour-rules.js'
import {syncRaceMotion} from './docs/parkour-motion.js'
const url=new URL('docs/',import.meta.url);install(readFileSync(new URL('index.html',url),'utf8'))
Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>({width:4,height:4,close(){}}),configurable:true})
Object.defineProperty(globalThis,'fetch',{value:async p=>new Response(readFileSync(new URL(String(p),url))),configurable:true})
const {Body,loadCast}=await import('./docs/body.js'),{MotionPlayer}=await import('./docs/motions.js')
const cast=await loadCast(),b=new Body(cast,'hai'),m=new MotionPlayer(b),o={b,m},dt=1/60
const r=createRace(12),p=r.players[0];r.players.slice(1).forEach(v=>{v.finish=1;v.s=470});p.s=110;p.x=0
const step=(input={})=>{tickRace(r,dt,input);syncRaceMotion(o,p,dt)}
step({slide:true,actionEdges:true});assert.equal(p.animInstance,1);assert.equal(m.id,'slide');assert.equal(m.time,dt)
for(let i=0;i<52;i++)step()
assert.equal(p.anim,'slide');assert(p.slide>0&&p.slide<dt);assert(m.time>.87)
const before=m.time
step({slide:true,actionEdges:true});assert.equal(p.animInstance,2);assert.equal(p.slide,.88);assert.equal(p.animTime,1.04)
assert.equal(m.id,'slide');assert.equal(m.time,dt,'accepted second slide must re-enter its first phase')
syncRaceMotion(o,p,dt);assert.equal(m.time,2*dt,'rendering an already consumed event must not restart')
for(let i=0;i<65;i++)step()
assert.equal(p.anim,'run');const gait=m.gaitPhase;syncRaceMotion(o,p,dt);assert(m.gaitPhase>gait,'loop phase advances without a restart')
step({attack:true,actionEdges:true});const attackInstance=p.animInstance;assert.equal(m.id,'attack')
const time=m.time;step({attack:true,actionEdges:true});assert.equal(p.animInstance,attackInstance,'refused cooldown does not create a new event');assert(m.time>time)
console.log('Real A skeleton: repeated slide resets',before.toFixed(4),'→',dt.toFixed(4),'s; consumed once, gait phase advances, cooldown ignored.')
b.dispose()
