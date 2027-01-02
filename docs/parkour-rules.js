// Standalone solo/AI parkour race. Coordinates: s metres forward, x lateral, h airborne height.
export const FINISH=470, WIDTH=4.5, clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
export const HAZARDS=[
 {s:28,type:'slipper',name:'巨型拖鞋鐘擺',width:1.6},
 {s:54,type:'gate',name:'升降欄杆',width:4.5},
 {s:81,type:'fish',name:'旋轉鮪魚',width:1.7},
 {s:108,type:'soap',name:'肥皂滑帶',width:1.7,x:-2},
 {s:137,type:'noodle',name:'泳圈低欄',width:4.5},
 {s:163,type:'spring',name:'肚皮彈床',width:1.4,x:2},
 {s:193,type:'fan',name:'爆風電風扇',width:2.4,x:1.8},
 {s:224,type:'fork',name:'分流：飛出場／隨機傳送',width:4.5},
 {s:259,type:'door',name:'翻板陷阱',width:1.9,x:-2.2},
 {s:290,type:'toilet',name:'沖水馬桶',width:1.95,x:2.1},
 {s:324,type:'slipper',name:'雙拖鞋鐘擺',width:1.9},
 {s:350,type:'noodle',name:'滑鏟低欄',width:4.5},
 {s:375,type:'gate',name:'吊橋閘門',width:4.5},
 {s:404,type:'fish',name:'終段鮪魚',width:1.9},
 {s:432,type:'spring',name:'最後彈床',width:2,x:0},
 {s:450,type:'fan',name:'終點前吹風',width:2.2,x:-1.9},
]
export function phaseHazard(h,t){const phase=t*1.8+h.s*.049, wave=Math.sin(phase);return {phase,active:h.type==='gate'?Math.cos(phase)>.10:h.type==='door'?wave>.05:h.type==='toilet'?wave>.3:true,x:h.x??(h.type==='slipper'||h.type==='fish'?Math.sin(phase)*3.2:0)}}
export const warpKind=r=>r<.52?'forward':r<.90?'back':r<.96?'start':'finish'
export function warp(p,random){const kind=p.warps++? 'forward':warpKind(random())
 p.s=kind==='forward'?247:kind==='back'?175:kind==='start'?0:FINISH-8;p.seen=new Set([...p.seen].filter(i=>HAZARDS[i].s<=p.s));p.x=kind==='back'?2:p.x*.5;p.immune=1.1;p.event='傳送：'+({forward:'前段',back:'後段',start:'起點',finish:'終點前'})[kind];return kind}
export function createRace(seed=1234){
 let state=seed>>>0;const random=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296}
 return {time:0,random,players:Array.from({length:4},(_,i)=>({id:i,s:-i*.28,x:[0,-2.6,2.4,.95][i],h:0,vy:0,speed:0,base:6.9+i*.18,stun:0,immune:0,attackCd:0,trapCd:0,slide:0,boost:0,anim:'idle',animTime:0,animInstance:0,event:'',eventTime:0,finish:null,warps:0,seen:new Set(),hits:0,trips:0,placed:0,trapHits:0})),traps:[],results:[]}
}
// A new accepted one-shot must restart even if its name is the same.
function startAnimation(p,id,time){p.anim=id;p.animTime=time;p.animInstance++}
function event(p,s){p.event=s;p.eventTime=1.7}
function hit(p,why,seconds=.8,dx=0){if(p.immune>0||p.finish!=null)return false;p.stun=seconds;p.immune=seconds+.6;p.x=clamp(p.x+dx,-WIDTH+.4,WIDTH-.4);p.speed*=.36;p.trips++;event(p,why);return true}
export function attack(r,p){if(p.attackCd>0||p.stun>0||p.finish!==null)return false;p.attackCd=.8;startAnimation(p,'attack',.78);let n=0;for(const o of r.players)if(o!==p&&Math.abs(o.s-p.s)<2.7&&Math.abs(o.x-p.x)<1.8&&hit(o,'被推了！',.72,Math.sign(o.x-p.x||1)*1.3)){p.hits++;n++}event(p,n?'打中 '+n+' 人':'揮擊');return true}
export function trap(r,p){if(p.trapCd>0||p.stun>0||p.finish!==null)return false;p.trapCd=4.5;p.placed++;r.traps.push({id:r.traps.length,owner:p.id,s:p.s+5,x:p.x,arm:r.time+.55,until:r.time+10,used:false});event(p,'已放肥皂陷阱（自己也會踩中）');return true}
function inputAI(r,p){const upcoming=HAZARDS.find(h=>h.s>p.s&&h.s-p.s<10),close=r.players.some(o=>o!==p&&Math.abs(o.s-p.s)<2&&Math.abs(o.x-p.x)<1.5);let x=0,jump=false,slide=false
 if(upcoming){const d=upcoming.s-p.s,q=phaseHazard(upcoming,r.time+d/Math.max(1,p.speed));if(upcoming.type==='fork'){x=p.id%2===0?-2.4:2.5;jump=d<3.7&&x<0}else if(upcoming.type==='noodle')slide=d<3.6;else if(upcoming.type==='gate')jump=q.active&&d<3.8;else if(upcoming.type==='spring')x=q.x;else if(['door','soap','toilet','fan','slipper','fish'].includes(upcoming.type)){x=q.x>=0?-2.8:2.8;if(d<2.5&&Math.abs(p.x-q.x)<1.9)jump=true}}
 else {x=Math.sin(r.time*.65+p.id*1.8)*2.3}
 return {axis:clamp((x-p.x)*1.5,-1,1),jump,slide,attack:close&&p.attackCd<=0,trap:p.trapCd<=0&&r.random()<.0075,sprint:p.id===3}
}
function collide(r,p,h,i){
 const q=phaseHazard(h,r.time),off=Math.abs(p.x-q.x),near=off<h.width
 if(h.type==='fork'){
  if(p.x>=0){const kind=warp(p,r.random);event(p,p.event);return kind==='start'||kind==='back'? 'rewind':'warp'}
  if(p.h>.16){p.s+=10;p.boost=.8;event(p,'飛出再落回賽道！');return 'jump'}
  p.s=h.s-9;p.x=-2.4;p.seen.delete(i);p.immune=.8;p.stun=.75;event(p,'滑出場，回到分流前');return 'rewind'
 }
 if(h.type==='spring'&&near){p.vy=5.2;p.h=Math.max(.03,p.h);p.boost=1.4;startAnimation(p,'jump',.85);event(p,'肚皮彈床！');return}
 if(h.type==='gate'){if(q.active&&p.h<.45)hit(p,'撞到閘門',.78);else if(q.active&&p.h>=.45){startAnimation(p,'vault',1.04);event(p,'翻越閘門！')}return}
 if(h.type==='noodle'){if(p.slide<=0)hit(p,'低欄：需要滑鏟',.7);return}
 if(h.type==='soap'&&near&&p.h<.18){hit(p,'踩到肥皂！',1.0,.8);p.anim='stagger';p.animTime=.9;return}
 if(h.type==='door'&&q.active&&near&&p.h<.22){p.s-=5;hit(p,'翻板掉下去！',1.0);return}
 if(h.type==='toilet'&&q.active&&near&&p.h<.3){p.s-=6;hit(p,'被馬桶沖走！',1.1,-1.5);return}
 if(h.type==='fan'&&near&&p.h<.55){hit(p,'被風吹歪！',.6,q.x>0?-2:2);return}
 if((h.type==='slipper'||h.type==='fish')&&near&&p.h<.40){hit(p,h.type==='fish'?'鮪魚巴掌！':'拖鞋鐘擺！',.82,p.x<q.x?-1.8:1.8);return}
}
export function tickRace(r,dt,input={},allAI=false){
 dt=clamp(dt,0,.05);r.time+=dt
 for(const p of r.players){
  if(p.finish!==null)continue
  const c=p.id===0&&!allAI?input:inputAI(r,p)
  for(const k of ['stun','immune','attackCd','trapCd','slide','boost','animTime','eventTime'])p[k]=Math.max(0,p[k]-dt)
  if(p.eventTime===0)p.event=''
  if(c.attack&&(c.actionEdges||!p.attackHeld))attack(r,p);if(c.trap&&(c.actionEdges||!p.trapHeld))trap(r,p);p.attackHeld=!!c.attack;p.trapHeld=!!c.trap
  if(c.jump&&p.h<=.015&&p.slide===0&&p.stun===0&&(c.actionEdges||!p.jumpHeld)){p.vy=5.4;p.h=.015;startAnimation(p,'jump',1.08)}
  if(c.slide&&(c.actionEdges||!p.slideHeld)&&p.h<.055&&p.stun===0){p.slide=.88;startAnimation(p,'slide',1.04)}
  p.jumpHeld=!!c.jump;p.slideHeld=!!c.slide
  if(p.h>0||p.vy>0){p.h+=p.vy*dt;p.vy-=14.8*dt;if(p.h<=0){p.h=p.vy=0;if(p.anim==='jump')p.animTime=Math.min(p.animTime,.38)}}
  if(p.stun>0){p.anim='stagger';p.animTime=Math.max(p.animTime,.1)}
  const old=p.s, target=(p.base+(c.sprint?.85:0)+(p.boost>0?2.5:0))*(p.stun>0?.39:p.slide>0?.92:1)
  p.speed+=(target-p.speed)*(1-Math.exp(-dt*7));p.x=clamp(p.x+clamp(c.axis||0,-1,1)*5.5*dt*(p.stun>0?.5:1),-WIDTH+.38,WIDTH-.38);p.s+=Math.max(1.5,p.speed)*dt
  for(let i=0;i<HAZARDS.length;i++){const h=HAZARDS[i];if(!p.seen.has(i)&&old<=h.s&&p.s>=h.s){p.seen.add(i);const moved=collide(r,p,h,i);if(moved==='rewind'||moved==='warp')break}}
  // AI needs a recovery if a previous miss left it at the fork; jump is rearmed after one second.
  for(const tr of r.traps)if(!tr.used&&r.time>=tr.arm&&r.time<tr.until&&old<=tr.s&&p.s>=tr.s&&Math.abs(p.x-tr.x)<1.0&&p.h<.2){tr.used=true;const owner=r.players[tr.owner];if(hit(p,owner===p?'踩到自己的陷阱！':'踩到 '+(tr.owner+1)+'P 的陷阱！',.9,.6))owner.trapHits++}
  if(p.animTime<=0)p.anim=p.slide>0?'slide':p.h>.05?'jump':c.sprint?'sprint':'run'
  if(p.s>=FINISH){p.s=FINISH;p.finish=r.time;p.anim='cheer';r.results.push(p.id);event(p,'完賽')}
 }
 r.traps=r.traps.filter(t=>!t.used&&t.until>r.time)
 return r
}
