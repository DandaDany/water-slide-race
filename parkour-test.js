import assert from 'node:assert/strict'
import {createRace,tickRace,warp,attack,trap,HAZARDS,FINISH} from './docs/parkour-rules.js'
let slow=0, fast=1e9, portal=0,trips=0,trapHits=0,attacks=0
for(let seed=1;seed<=80;seed++){
 const r=createRace(seed)
 for(let i=0;i<60*160&&r.results.length<4;i++)tickRace(r,1/60,{},true)
 assert.equal(r.results.length,4,'all bots must finish seed '+seed);assert.equal(new Set(r.results).size,4)
 for(const p of r.players){assert(p.finish>0);slow=Math.max(slow,p.finish);fast=Math.min(fast,p.finish);portal+=p.warps;trips+=p.trips;trapHits+=p.trapHits;attacks+=p.hits}
}
const choices=[.1,.6,.92,.99].map(x=>{const p=createRace().players[0];const k=warp(p,()=>x);assert(p.s<FINISH);return k});assert.deepEqual(choices,['forward','back','start','finish'])
const r=createRace();r.players[0].s=10;r.players[1].s=11;r.players[1].x=.4;r.players[0].x=0;assert(attack(r,r.players[0]));assert(r.players[1].stun>0);assert(!attack(r,r.players[0]));assert(trap(r,r.players[0]));assert(!trap(r,r.players[0]))
const t=createRace();const p=t.players[0];p.s=10;p.speed=7;assert(trap(t,p));for(let i=0;i<90;i++)tickRace(t,1/60,{axis:0},false);assert(p.trips>0,'self-trap should punish placer')
console.log({seeds:80,finishers:320,fast,slow,portal,trips,trapHits,attacks,hazards:HAZARDS.length,warpOutcomes:choices})
