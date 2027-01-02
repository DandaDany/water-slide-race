// Edge-triggered actions survive fast taps between simulation polls.
// Steering and sprint are held; cooldown/eligibility stay in the rules.
const ACTIONS=new Set(['jump','slide','attack','trap'])
const KEYS={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',' ':'jump',s:'slide',j:'attack',k:'trap',Shift:'boost'}
export class RaceInput {
 constructor(){this.held=new Map();this.pending=new Set()}
 down(action,source){if(this.held.has(source))return;this.held.set(source,action);if(ACTIONS.has(action))this.pending.add(action)}
 up(source){this.held.delete(source)}
 cancel(source){const action=this.held.get(source);this.up(source);if(action&&!this.on(action))this.pending.delete(action)}
 on(action){return [...this.held.values()].includes(action)}
 clear(){this.held.clear();this.pending.clear()}
 sample(){const c={axis:Number(this.on('right'))-Number(this.on('left')),sprint:this.on('boost'),actionEdges:true};for(const action of ACTIONS)c[action]=this.pending.delete(action);return c}
}
export function bindRaceInput(input,get,running,win=globalThis,doc=document){
 const mapped=e=>KEYS[e.key]||KEYS[e.key.toLowerCase()]
 const keySource=e=>'key:'+(e.code||e.key.toLowerCase())
 win.addEventListener('keydown',e=>{const action=mapped(e);if(!running()||!action)return;e.preventDefault();if(!e.repeat)input.down(action,keySource(e))})
 win.addEventListener('keyup',e=>{const action=mapped(e);if(!action)return;input.up(keySource(e));if(running())e.preventDefault()})
 win.addEventListener('blur',()=>input.clear())
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)input.clear()})
 for(const name of ['left','right','boost','jump','slide','attack','trap']){
  const el=get(name),src=e=>'pointer:'+e.pointerId
  el.onpointerdown=e=>{if(!running())return;e.preventDefault();el.setPointerCapture(e.pointerId);input.down(name,src(e))}
  el.onpointerup=e=>input.up(src(e))
  el.onpointercancel=e=>input.cancel(src(e))
  el.onlostpointercapture=e=>input.cancel(src(e))
 }
}
