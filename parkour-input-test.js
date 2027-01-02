import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {install} from './fakedom.js'
import {RaceInput,bindRaceInput} from './docs/parkour-input.js'
import {createRace,tickRace} from './docs/parkour-rules.js'
const {doc,win}=install(readFileSync(new URL('docs/parkour.html',import.meta.url),'utf8'))
const $=s=>doc.getElementById(s),input=new RaceInput()
let running=false
bindRaceInput(input,$,()=>running,win,doc)
const pointer=(action,type,id)=>$(action).fire(type,{pointerId:id})
const key=(type,k,code,repeat=false)=>win.fire(type,{key:k,code,repeat})
// Selecting a character with keyboard arrows must not be intercepted.
assert.equal(key('keydown','ArrowRight','ArrowRight'),false);assert.equal(input.sample().axis,0)
running=true
pointer('right','pointerdown',1)
pointer('attack','pointerdown',2);pointer('attack','pointerup',2);pointer('attack','lostpointercapture',2)
pointer('trap','pointerdown',3);pointer('trap','pointerup',3)
const r=createRace(12),p=r.players[0],first=input.sample()
assert.equal(first.axis,1);assert(first.attack&&first.trap);tickRace(r,1/60,first)
assert(p.attackCd>0&&p.trapCd>0);assert.equal(p.placed,1)
const next=input.sample();assert.equal(next.axis,1);assert(!next.attack&&!next.trap);tickRace(r,1/60,next)
// Fresh contact while cooling down is not an extra attack, either now or once cooldown expires.
key('keydown','j','KeyJ');key('keyup','j','KeyJ');tickRace(r,1/60,input.sample());const cooldown=p.attackCd
assert(cooldown<.8);for(let i=0;i<60;i++)tickRace(r,1/60,input.sample());assert.equal(p.attackCd,0)
// Repeated keydown while held does not repeat an action.
key('keydown','j','KeyJ');assert(input.sample().attack);key('keydown','j','KeyJ',true);assert(!input.sample().attack);key('keyup','j','KeyJ')
pointer('jump','pointerdown',4);pointer('jump','pointercancel',4);assert(!input.sample().jump)
pointer('slide','pointerdown',5);win.fire('blur');const blurred=input.sample();assert(!blurred.slide&&blurred.axis===0)
key('keydown','k','KeyK');doc.hidden=true;doc.fire('visibilitychange');assert(!input.sample().trap)
console.log('Parkour input: fast attack/soap taps, simultaneous steering, cooldown, repeat, cancellation, blur, visibility, and lobby keys passed.')
