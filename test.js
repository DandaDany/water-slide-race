import assert from 'node:assert/strict'
import * as g from './docs/game.js'
import * as T from './docs/tracks.js'
import { race } from './sim.js'
import { makeTilt } from './docs/tilt.js'
import { CAST } from './docs/cast.js'
import { relay, goodId, find } from './relay.js'
import { install } from './fakedom.js'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

// node test.js 全部跑；加上 track、rule、hand、chaos、pad、show、race 只跑那一部分，可以同時開七個
const want = n => !process.argv[2] || process.argv[2] === n, ALL = [...Object.keys(T.WORLDS), 'surprise']
const still = (o = {}) => ({ steer: 0, jump: 0, hop: 0, shake: 0, attack: 0, dir: 1, pose: 'sit', ...o })
// 一條空賽道：把道具和事件清掉，只測一件事。位置從第二個並行段起算（那裡是開放式水道）
const solo = (id = 'sunset', at = 40, extra = {}, seed = 1) => { const W = g.makeStage(id, seed); W.items = []; W.events = []; W.base = W.T.sections[3].from; W.riders = [g.makeRider('me', '我', 'stand', 2, { u: W.base + at, v: 27, ...extra })]; return W }
const foe = (W, o = {}) => { const r = g.makeRider('you', '你', 'lie', 2, { u: W.riders[0].u + 1, v: 27, ...o }); W.riders.push(r); return r }
const run = (W, input, sec) => { for (let i = 0; i < sec * 60; i++) g.tick(W, r => typeof input === 'function' ? input(W.t, r) : input, 1 / 60); return W.riders[0] }
const thing = (W, type, k, at, x = 0, o) => W.items.push({ id: W.items.length, type, k, u: W.base + at, x, gone: 0, supply: type === null, ...o })

// ── 賽道：水道不能互相穿過，而且要上下錯開；人數多少就有幾條
if (want('track')) for (const N of [4, 5]) for (const id of ALL) {
  const t = T.build(id, 5, N); let tall = 0
  assert.equal(t.lanes.length, N); assert.equal(t.sections.filter(s => s.type === 'split').length, 3, '每關三段特技'); assert.equal(t.merges.length, 3, '每關三個合流區')
  for (const s of t.sections) if (s.stunts) assert.ok(new Set(s.stunts).size === N, `${id} 每段特技每條都不同造型：${s.stunts}`)
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) for (let i = 0; i < t.end; i += 4) if (!T.mergeAt(t, i)) for (let j = Math.max(0, i - 90); j < Math.min(t.end, i + 90); j += 4) if (!T.mergeAt(t, j)) assert.ok(T.len(T.sub(t.lanes[a].P[i], t.lanes[b].P[j])) > 4, `${id} ${N} 水道 ${a}、${b} 在 ${i} 穿過彼此`)
  for (const s of t.sections) if (s.type === 'flow') for (let u = s.from + 40; u < s.to - 40; u += 10) { const y = t.lanes.map(l => l.P[u][1]); tall = Math.max(tall, Math.max(...y) - Math.min(...y)) }
  assert.ok(tall > 7, `${id} 並行段高低差 ${tall}`)
  assert.ok(new Set(t.lanes.map(l => Math.round(l.length))).size === N, '每條水道長度都不同')
  for (const q of t.tubes) { assert.ok(q.length, '每條水道都有封閉隧道'); for (const [a, b] of q) assert.ok((b - a) / 27 / g.SPEED < 8, '隧道裡的第一人稱不超過 8 秒') }
}

// 章魚腿：每種世界都從斷口接到最快的水道，中間不能撞到別條水道，也不能有折角
if (want('track')) for (const id of ALL) for (let seed = 1; seed < 14; seed++) for (const N of [4, 5]) { const W = g.makeStage(id, seed, ['octopus'], N), o = W.events.find(q => q.type === 'octopus'); for (let k = 0; k < N; k++) { const e = g.place(W, o, k); assert.ok(e.to !== k && e.fake !== k); const L = g.legOf(W, e), n = L.top.length - 1
  assert.ok(T.len(T.sub(L.top[0], T.frame(W.T, e.k, e.a).p)) < .5 && T.len(T.sub(L.top[n], T.frame(W.T, e.to, e.a + g.LEG).p)) < 1.2, `${id} ${seed} 腿的頭尾要接上水道`)
  L.F.forEach((f, i) => { if (i) assert.ok(T.dot(f, L.F[i - 1]) > .955, `${id} ${seed} 腿在 ${i} 折角太大`) })
  for (let l = 0; l < N; l++) if (l !== e.k && l !== e.to) for (let i = 4; i < n - 3; i++) assert.ok(T.len(T.sub(T.add(L.top[i], [0, 1, 0], -L.r(i / n)), W.T.lanes[l].P[Math.round(e.a + i)])) > 1.4, `${id} ${seed} 腿撞到水道 ${l}`) } }

if (want('rule')) {
  // 角色檔要和名單對得上，少一個人遊戲就開不起來
  { const b = gunzipSync(readFileSync(new URL('docs/cast.bin', import.meta.url))), head = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0))); assert.deepEqual(head.map(c => c.id), CAST.map(c => c.id)) }
// ── 一路滑到底：進出隧道、合流區，人都不會瞬間移動
for (const id of ALL) for (const k of [0, 3]) for (const steer of [-1, 0, .6]) { const W = solo(id, 0, { k, u: 20 }, 3), r = W.riders[0]; let was = g.spot(W, r).p; while (!r.time && W.t < 120) { g.tick(W, () => still({ steer: steer * Math.sign(Math.sin(W.t * .7)), pose: 'auto' }), 1 / 60); const p = g.spot(W, r).p, d = T.len(T.sub(p, was)); assert.ok(d < 1.6, `${id} 水道 ${k} 在 ${r.u.toFixed(0)}／${W.T.end} 瞬移 ${d.toFixed(1)} 公尺，代號 ${r.k}`); was = p } assert.ok(r.time && !r.stats.falls) }
// 隧道：傾到底可以轉上天花板；速度不夠會掉下來
{ const inside = (v, steer, sec) => { const W = solo('sunset', 0, { v, u: 112 }); run(W, still({ steer }), sec); const r = W.riders[0], c = T.curlAt(W.T, r.k, r.u); assert.ok(c > .1); return Math.abs(r.x * c) }; assert.ok(inside(30, 1, 1.5) > 2.6, '傾到底會到天花板'); assert.ok(inside(30, 0, 1.5) < .2); const W = solo('sunset', 0, { v: 30, u: 112 }); run(W, still({ steer: 1 }), 1.2); W.riders[0].v = 11; W.riders[0].stun = W.t + 1; run(W, still({ steer: 1 }), .9); assert.ok(Math.abs(W.riders[0].x / T.PIPE) < 1.9, '太慢會從天花板掉下來') }
// 合流區：大家到同一條，出口照位置選水道
{ const W = solo('sunset', 0, { u: 0 }), z = W.T.merges[0], r = W.riders[0]; r.u = z.from - 5; run(W, still(), .4); assert.equal(r.k, T.HUB); run(W, still({ steer: -1 }), 3.2); while (r.k === T.HUB) run(W, still({ steer: -1 }), .1); assert.equal(r.k, 0, '一直往左會從最左邊出去') }
// ── 操控：傾斜到底、一直跳，都不會換水道
for (const steer of [-1, 1]) for (const pose of ['sit', 'stand', 'lie']) for (const start of [0, 30, 50]) {
  const r = run(solo('sunset', start), t => still({ steer: Math.sin(t * 9) > -.5 ? steer : -steer, jump: Math.floor(t * 3), pose }), 5)
  assert.equal(r.k, 2, `${pose} 閃躲不該換水道`); assert.equal(r.stats.falls, 0)
}
// 換水道要另外按：依距離成功、掛邊或掉下去
const seen = {}
for (const seed of [2, 3, 4, 5]) for (let u = 0; u < 190; u += 9) for (const pose of ['sit', 'stand']) for (const dir of [-1, 1]) {
  const W = solo('sunset', u, {}, seed); run(W, still({ pose }), .05); run(W, still({ hop: 1, dir, pose }), .05)
  const want = W.riders[0].hop?.result || 'far', r = run(W, still({ hop: 1, dir, pose }), 1.2); seen[want] = 1
  if (want === 'far') assert.ok(r.k === 2 && !r.stats.falls, '太遠就留在原地'); else if (want === 'sea') assert.ok(r.sea && r.stats.falls === 1); else assert.equal(r.k, 2 + dir, `${want} 應該換過去`)
}
assert.deepEqual(Object.keys(seen).sort(), ['edge', 'far', 'ok', 'sea'], '四種結果都會出現')
{ const r = run(solo(), t => still({ hop: +(t > .1), pose: 'lie' }), 1.5); assert.equal(r.k, 2, '躺平不能換水道') }
{ const a = run(solo(), still(), 8), b = run(solo('sunset', 40, { hop: { from: 2, to: -1, dir: 1, t: 0, for: .6, result: 'sea', x: 0, d: 9 } }), still(), 8), lost = (a.u - b.u) / 27; assert.ok(lost > 2.5 && lost < 5.5, `掉下去損失 ${lost.toFixed(1)} 秒`); assert.equal(b.k, 2, '回到原水道') }

// ── 攻擊：攻擊鍵隨時能揮，碰得到人才算打中；跳和換水道是別的動作
{ const hit = (o, input, v = 27) => { const W = solo('sunset', 40, { v }), y = foe(W, { v: v - 1, ...o }); W.slowed = null; for (let i = 0; i < 40; i++) { g.tick(W, r => r.id === 'me' ? input(W.t) : still(), 1 / 60); W.slowed ??= W.slow } return [W.riders[0], y, W] }, press = t => still({ attack: +(t > .05) })
  { const [r, y, W] = hit({}, press); assert.ok(y.ko, '按攻擊打中旁邊的人'); assert.equal(W.slowed.kind, 'punch'); assert.equal(r.k, 2); assert.equal(W.slowed.fly, false); assert.equal(r.stats.miss, 0); run(W, still({ attack: 1 }), 3); assert.ok(r.u - y.u > 18, `被打的人落後 ${(r.u - y.u).toFixed(0)} 公尺`); assert.equal(y.ko, null, '會再爬起來'); assert.equal(r.stats.kos, 1, '按一下只打一次') }
  { const [, y, W] = hit({}, press, g.FLY + 2); assert.ok(W.slowed.fly && y.sea?.v, '時速破百把人打飛出水道'); run(W, still({ attack: 1 }), 5); assert.ok(!y.sea && y.k === 2, '海鷗叼回來') }
  { const [r, y] = hit({}, t => still({ jump: +(t > .05) })); assert.ok(!y.ko && !r.atk && !r.stats.kos && (r.air || r.land), '旁邊有人時跳就是跳，不會變攻擊'); const [q, z] = hit({}, t => still({ shake: Math.floor(t * 20) })); assert.ok(!z.ko && !q.stats.kos && !q.stats.miss, '搖手機不是攻擊') }
  { const [r, y] = hit({ ring: true }, press); assert.ok(!y.ko && !y.ring && y.stats.blocks === 1 && !r.stats.kos, '游泳圈擋掉攻擊') }
  { const [r, y] = hit({ safe: 99 }, press); assert.ok(!y.ko && !r.stats.kos && r.stats.miss === 1, '剛爬起來的人有保護') }
  { const W = solo('sunset', 40, {}), y = foe(W, { k: 3, u: W.riders[0].u }); let near = false; for (let u = 0; u < 180 && !near; u++) { W.riders[0].u = y.u = W.base + u; near = !!g.foe(W, W.riders[0]) } assert.ok(near, '水道靠近時踢得到隔壁的人') }
}
// 沒有敵人也能揮：有動作、會往前探、不暈不減速；按著不放只揮一次；冷卻完再按才有下一拳
{ const W = solo(), V = solo(), r = W.riders[0]; run(W, still(), .1); run(V, still(), .1); let swung = 0, lean = 0; for (let i = 0; i < 60; i++) { g.tick(W, () => still({ attack: 1 }), 1 / 60); g.tick(V, () => still(), 1 / 60); if (r.atk) { swung++; lean = Math.max(lean, T.len(T.sub(g.spot(W, r).p, g.spot(V, V.riders[0]).p))) } assert.ok(!(r.stun > W.t), '揮空不會暈') }
  assert.ok(swung > 20 && swung < 40, `揮擊動作演了 ${swung} 格`); assert.ok(lean > .25, '身體有往前探'); assert.equal(r.swings, 1, '按住一秒只揮一次'); assert.equal(r.stats.miss, 1); assert.ok(Math.abs(r.v - V.riders[0].v) < 1e-9 && r.k === 2, '揮空不減速')
  run(W, still({ attack: 2 }), .05); assert.equal(r.swings, 2, '放開再按才有第二拳'); run(W, still({ attack: 3 }), .1); assert.equal(r.swings, 2, '冷卻中不會出手'); run(W, still({ attack: 3 }), 1); assert.ok(g.canSwing(W, r), '冷卻結束'); run(W, still({ attack: 0 }), 1); assert.equal(r.swings, 2, '手機重新整理、計數歸零，不會多揮一拳') }
// 命中看的是出手那一刻：按的時候還遠、揮到時靠近了就算中；按的時候很近、揮到時跑掉就揮空
{ const go = (at, to) => { const W = solo('sunset', 40), y = foe(W, { u: W.base + 40 + at }); run(W, still(), .02); run(W, (t, r) => still({ attack: +(r.id === 'me') }), .08); assert.ok(W.riders[0].atk && !y.ko); y.u = W.riders[0].u + to; run(W, (t, r) => still({ attack: +(r.id === 'me') }), .25); return [W.riders[0], y] }; const [, a] = go(14, 2), [r, b] = go(2, 14); assert.ok(a.ko, '衝進攻擊範圍會被打中'); assert.ok(!b.ko && r.stats.miss === 1 && !(r.stun > 0), '跑掉就揮空，揮的人沒事'); const [s, c] = go(5, 5); assert.ok(!c.ko && s.stats.miss === 1, '空手打不到五公尺外的人') }
// 起跑前、完賽後、被打趴時按攻擊都沒有用，也不會留到後面才揮
{ const W = g.makeStage('sunset', 1), r = g.makeRider('me', '我', 'stand', 1); W.items = []; W.events = []; W.riders = [r]; run(W, t => still({ attack: Math.floor(t * 20) }), .8); assert.ok(r.launch && !r.swings, '還在起跳不能揮'); const V = solo('sunset', 40, { ko: { t: 0, for: 1, side: 1 } }); run(V, still(), .05); run(V, still({ attack: 1 }), 1.5); assert.equal(V.riders[0].swings, 0); const X = solo(), q = X.riders[0]; q.u = X.T.end - 3; q.k = T.HUB; run(X, still(), .5); assert.ok(q.time); run(X, still({ attack: 3 }), 1); assert.equal(q.swings, 0, '結算時按不會揮') }

// 從上面掉下來會把人壓扁
{ const W = solo('sunset', 40, { y: 2.2, vy: -2, air: true, flew: true }), y = foe(W, { u: W.base + 40.3 }); run(W, still(), .4); assert.ok(y.flat > 0 && W.riders[0].stats.squash === 1, '壓扁') }

// ── 武器：打中人、拿到武器升一級，特技算半級，摔倒降一級；最高級是三顆水球
{ const W = solo(), r = W.riders[0], give = type => { thing(W, null, 2, r.u - W.base + 4, 0); W.items.at(-1).type = type; run(W, still(), .4) }, lv = []; for (let i = 0; i < 4; i++) { give('arm'); lv.push(r.arm) } assert.deepEqual(lv, [2, 3, 4, 5]); assert.equal(r.balls, g.BALLS)
  r.balls = 1; give('arm'); assert.equal(r.balls, g.BALLS, '已經有水球就補滿'); thing(W, 'duck', 2, r.u - W.base + 6); run(W, still(), 1); assert.ok(r.arm === 4 && !r.balls, '撞到障礙降一級'); r.arm = 1; give('pail'); assert.ok(r.arm === 5 && r.balls === g.BALLS, '水球桶直接到頂'); give('ring'); r.safe = 0; thing(W, 'duck', 2, r.u - W.base + 6); run(W, still(), 1); assert.ok(r.arm === 5 && !r.ring, '游泳圈擋住就不降級') }
{ const W = solo('sunset', 40, { arm: 4 }), y = foe(W, { u: W.base + 45, arm: 3 }); run(W, (t, r) => still({ attack: +(r.id === 'me' && t > .05) }), .5); assert.ok(y.ko && y.ko.kind === 'oar' && y.arm === 2 && W.riders[0].arm === 5, '船槳打得比較遠；打中升級，被打降級'); const V = solo('sunset', 40); foe(V, { u: V.base + 45 }); run(V, still(), .1); assert.equal(V.riders[0].foe, null, '空手搆不到') }
// 丟水球：鎖定前面的人才丟得出去；跳起來躲得掉；丟完變回船槳
{ const toss = (dodge, v = 27) => { const W = solo('sunset', 40, { arm: 5, balls: 1, v }), y = foe(W, { u: W.base + 62, v: v - 1 }); let lock = 0; run(W, (t, r) => { lock ||= W.riders[0].lock ? t : 0; return r.id === 'me' ? still({ attack: +(lock && t > lock + .1) }) : still({ pose: 'stand', jump: +(dodge && W.shots.length > 0 && t > W.shots[0].t + W.shots[0].for - .25) }) }, 1.6); return [W.riders[0], y, W] }
  { const [r, y] = toss(false); assert.ok(r.stats.snipes === 1 && r.stats.kos === 1 && y.stats.knocked === 1, '水球丟中'); assert.ok(r.k === 2 && !r.hop, '鎖定時按攻擊是丟水球'); assert.ok(r.arm === 4 && !r.balls, '丟完變回船槳') }
  { const [r, y] = toss(true); assert.ok(!r.stats.snipes && !y.stats.knocked, '跳起來躲過') } }
// 特技：騰空時往上翻，轉完才落水就有獎勵，轉到一半落水會摔
{ const fly = (y, vy) => { const W = solo('sunset', 40, { y, vy, air: true, flew: true, arm: 2, stam: 20 }); run(W, t => still({ jump: +(t > .04), pose: 'auto' }), 1.5); return W.riders[0] }, a = fly(2, 7), b = fly(1.6, 1); assert.ok(a.stats.tricks === 1 && a.arm === 2 && a.xp === .5 && a.stam > 45, `特技成功 ${JSON.stringify(a.stats)}`); assert.ok(b.stats.flops === 1 && b.arm === 1, '太晚翻就摔') }
// 騰空剩多久要估得準，畫面才能提示現在翻來不來得及
{ let n = 0, bad = 0; for (let s = 1; s < 11; s++) { const W = race(ALL[s % 5], s, [0, 1, 2, 3].map(() => ({ start: 'stand', skill: 1 }))); for (const r of W.riders) { n += r.stats.tricks + r.stats.flops; bad += r.stats.flops } } assert.ok(n > 60 && bad / n < .2, `看提示翻的失敗率 ${bad}/${n}`) }

// ── 姿勢與障礙
const hits = (type, input, x = 0) => { const W = solo('sunset'); thing(W, type, 2, 80, x, { w: 1.15 }); return run(W, input, 2.2).stats.hits }
assert.equal(hits('log', still({ pose: 'lie' })), 1)
assert.equal(hits('log', t => still({ jump: +(t > 1.45) })), 0, '坐著能跳過浮木'); assert.equal(hits('duck', still({ steer: 1 })), 0, '轉彎能閃小鴨'); assert.equal(hits('duck', still()), 1)
assert.equal(hits('duck', still({ steer: -.3 }), .5), 0, '障礙偏右，往左傾一點就閃得過'); assert.equal(hits('uncle', still({ steer: 1 })), 1, '阿伯擋住整條，只能跳'); assert.equal(hits('uncle', t => still({ pose: 'auto', jump: +(t > 1.35) })), 0, '跳得過阿伯')
assert.equal(hits('diver', t => still({ jump: +(t > 1.4) })), 1, '潛水員跳不過'); assert.equal(hits('diver', still({ steer: 1 }), -.4), 0)
{ const W = solo('sunset'); thing(W, 'puffer', 2, 80); let top = 0; run(W, () => { top = Math.max(top, W.riders[0].y); return still() }, 2.4); assert.ok(top > 2.4, `河豚把人彈起來 ${top}`) }
// 手機沒有姿勢鍵：平常坐著，衝刺躺平，跳和換道自動站起來
{ const W = solo(), auto = o => still({ pose: 'auto', ...o }); assert.equal(run(W, auto(), 1.5).pose, 'sit'); assert.equal(run(W, auto({ dash: true }), .2).pose, 'lie', '手機放平就躺下來衝'); run(W, auto({ dash: true, jump: 1 }), .1); assert.ok(W.riders[0].air && W.riders[0].vy > 6, '躺著也能直接跳') }
// 障礙密度：開放式水道每條平均至少隔 80 公尺才一個；偏一邊的一定留路，擋住整條的一定跳得過
for (const id of ALL) for (const N of [4, 5]) { const W = g.makeStage(id, 7, [], N), bad = W.items.filter(i => !i.supply && i.k < T.HUB && !T.curlAt(W.T, i.k, i.u)); assert.ok(W.T.end * N / bad.length > 80, `${id} 障礙太密`); const open = bad.filter(i => T.sectionAt(W.T, i.u).type === 'flow'); assert.ok(new Set(open.map(i => i.type)).size < 6, `${id} 一關只用少數幾種障礙，玩家才記得住`)
  // 一排障礙要嘛留一個洞，要嘛全部跳得過；兩組之間至少隔 8 公尺，才來得及反應
  for (let k = 0; k < N; k++) { const q = open.filter(i => i.k === k).sort((a, b) => a.u - b.u); for (let i = 0; i < q.length;) { const row = q.filter(o => o.u >= q[i].u && o.u < q[i].u + 3), free = Array.from({ length: 30 }, (_, j) => j / 10 - 1.45).some(x => row.every(o => Math.abs(x - o.x) > (o.r || g.HAZARD[o.type].r) + (o.type === 'crab' ? o.w : 0))); assert.ok(free || row.every(o => g.HAZARD[o.type].h < 1.4), `${id} 水道 ${k} 在 ${q[i].u} 過不去`); i += row.length; if (i < q.length) assert.ok(q[i].u - row.at(-1).u >= 8, `${id} 水道 ${k} 在 ${q[i].u} 太密`) } }
  assert.ok(W.items.filter(i => i.type === 'rush').length > N * 7, `${id} 加速水流太少`) }
// 加速水流：滑過去就變快，飛在空中或偏太遠就吃不到
{ const go = (x, o) => { const W = solo('sunset', 40, o); thing(W, 'rush', 2, 50, x, { supply: true, always: 'rush' }); return run(W, still({ pose: 'auto' }), 1).u - W.base }; assert.ok(go(0) > go(1.7) + 3); assert.ok(Math.abs(go(1.7) - go(1.7, { y: 0 })) < .1) }
// 互撞：旁邊撞過去，被撞的人往外彈；從後面追撞，前面的人被頂快
{ const W = solo('sunset', 40, { vx: 9, x: -.6 }), y = foe(W, { x: .5, u: W.riders[0].u }); g.tick(W, () => still(), 1 / 60); assert.ok(y.vx > 6 && y.stats.bumped === 1 && y.shove?.way === 1, `側撞 ${y.vx}`); const V = solo('sunset', 40, { v: 33 }), z = foe(V, { v: 27 }); g.tick(V, () => still(), 1 / 60); assert.ok(z.v > 30, `追撞 ${z.v}`) }
{ const W = solo(); thing(W, 'kid', 2, 70); let r = run(W, still(), 2); assert.ok(r.stuck); foe(W, { u: r.u + 20 }); r = run(W, t => still({ shake: Math.floor(t * 6) }), 1.6); assert.equal(r.stuck, null, '搖手機能甩開'); run(W, still(), 1); assert.equal(W.riders[1].stuck?.type, 'kid', '小孩飛到前面的人身上') }
{ const W = solo('sunset', 40, { ring: true }); thing(W, 'duck', 2, 70); const r = run(W, still(), 2); assert.equal(r.stats.hits, 0); assert.equal(r.ring, false, '游泳圈擋一次') }
// 水豚：抱住幾秒，之後跟著你，幫你擋一次
{ const W = solo(); thing(W, 'capy', 2, 60); let r = run(W, still(), 1.4); assert.ok(r.capy && !r.stats.hits, '抱住水豚'); r = run(W, still(), g.HUG); assert.ok(!r.capy && r.pal); W.items = []; const at = r.u - W.base + 15; thing(W, 'duck', r.k, at); r = run(W, still(), 1.2); assert.ok(!r.pal && !r.stats.hits, '水豚擋一次') }

// ── 補給：有人在旁邊遞，要靠過去才拿得到；體力越高越快；落後的人比較容易遇到好東西
{ const take = steer => { const W = solo(); thing(W, null, 2, 80, 1.25, { side: 1 }); W.items[0].type = 'energy'; return run(W, still({ steer, pose: 'auto' }), 2.2) }; assert.equal(take(0).stats.food, 0, '不靠過去拿不到'); assert.equal(take(-1).stats.food, 0); { const r = take(.9); assert.equal(r.stats.food, 1); assert.ok(r.stam > 90 && r.look2.pump > 0, '喝了體力補滿、肌肉鼓起來'); assert.equal(r.stuck, null) } }
{ const W = solo('sunset', 0), z = W.T.merges[0], r = W.riders[0]; r.u = z.from + 20; r.k = T.HUB; r.x = z.at(r.u + 20).h - .75; W.items.push({ id: 0, type: 'energy', k: T.HUB, u: r.u + 20, x: r.x - .3, side: 1, gone: 0, supply: true }); run(W, still({ steer: 1 }), 1.2); assert.equal(r.stuck?.type, 'mate', '靠太近會把遞東西的人拉下水') }
{ const go = dash => run(solo('sunset', 40, { stam: 100 }), still({ pose: 'auto', dash }), 3), a = go(true), b = go(false); assert.ok(a.u > b.u + 8 && a.stam < 40, `衝刺比較快也燒體力 ${a.u - b.u} ${a.stam}`); const c = run(solo('sunset', 40, { stam: 100 }), still({ pose: 'auto', dash: true }), 6); assert.ok(c.stam < 15, '燒光就不能一直衝') }
{ const good = behind => { let n = 0; const W = solo(), at = W.riders[0]; for (let i = 0; i < 300; i++) { W.riders = [{ ...at, n: null, look2: {}, stats: { ...at.stats } }, g.makeRider('x', 'x', 'lie', 1, { u: behind ? 1400 : 20 })]; W.items = []; thing(W, null, 2, 70); g.tick(W, () => still(), 1 / 60); n += ['surf', 'pail'].includes(W.items[0].type) } return n }; assert.ok(good(true) > good(false) * 1.6, '落後者補給較好') }

// ── 事件：每種每個結局都要有效果，預告前撞過人會收到假通知
const event = (type, o = {}, input = still(), end = 0, more) => { const W = solo('candy', 20, o), u = W.base + 140; W.events = [{ type, end, k: 2, fake: 0, to: W.best === 2 ? 3 : W.best, u, ...(!end && ['octopus', 'pirates'].includes(type)) && { a: u - 4, b: type === 'octopus' ? u + 26 : u + 15 }, warn: u - 80, on: 0, fired: 0, taken: 0 }]; if (more) foe(W, more); run(W, input, 10); return W }
const plain = event('jet', { k: 0 }).riders[0].u
for (const [type, o, pose, end] of [['octopus'], ['aliens', { ring: true }], ['wave', {}, 'stand'], ['jet'], ['octopus', {}, 'sit', 1], ['wave', {}, 'sit', 1], ['jet', {}, 'sit', 2]]) { const W = event(type, o, still({ pose }), end); assert.ok(W.riders[0].u > plain + 8, `${type} ${end || 0} 有幫助 ${W.riders[0].u - plain}`) }
assert.equal(event('pirates').riders[0].stats.falls, 1, '水道斷了會掉'); assert.equal(event('pirates', { k: 0 }).riders[0].stats.falls, 0)
assert.equal(event('pirates', {}, still(), 1).riders[0].stats.stuck, 1, '海盜自己射過來'); assert.ok(event('pirates', {}, still(), 2).riders[0].stats.food >= 3); assert.equal(event('wave', {}, still(), 2).riders[0].stats.capy, 1); assert.equal(event('jet', {}, still(), 1).riders[0].stats.fooled, 1)
{ const W = solo('candy', 20), u = W.base + 140; assert.ok(event('aliens', {}, still(), 2).riders[0].big > 0, '變巨人'); assert.equal(event('octopus', {}, still(), 2, { k: 0, u: u - 110 }).riders[1].stats.falls, 1, '章魚抓錯人'); const X = event('aliens', {}, still(), 1, { k: 0, u: u - 90 }); assert.ok(X.riders[0].swap && X.riders[1].swap, '外星人把兩個人對調') }
assert.equal(event('jet', { last: .5 }).riders[0].stats.fooled, 1); assert.equal(event('jet').riders[0].stats.fooled, 0)

// 前面的電腦選手不會先觸發；真人到了才在他那條水道開演
{ const W = g.makeStage('candy', 3), e = W.events[0], bot = g.makeRider('b', 'b', 'lie', 1, { u: e.warn + 40, v: 27, bot: true }), me = g.makeRider('me', '我', 'lie', 3, { u: e.warn - 2, v: 27 }); W.items = []; W.riders = [me, bot]; if (T.mergeAt(W.T, me.u)) { me.k = T.HUB; me.x = W.T.off(3) } let on = 0; for (let i = 0; i < 60 * 14; i++) { g.tick(W, () => still(), 1 / 60); if (me.u < e.warn - 1) assert.equal(e.on, 0); if (e.on && !on) { on = 1; assert.equal(e.k, 3) } } assert.ok(e.fired && e.done, '事件有演') }

// ── 起跳：倒數時搖手機集氣，站和躺可以換；跳出去、落水、接著滑，中間不會瞬移
{ const go = (start, rate) => {
    const W = g.makeStage('candy', 3); W.items = []; W.events = []; const r = g.makeRider('me', '我', start, 1); W.riders = [r]
    for (let i = 0; i < 180; i++) g.hold(W, () => ({ start, shake: Math.floor(i / 60 * rate) }), 1 / 60)
    let was = g.spot(W, r).p, top = 0, land = 0; for (let i = 0; i < 360; i++) { g.tick(W, () => still({ pose: 'auto' }), 1 / 60); const p = g.spot(W, r).p; assert.ok(T.len(T.sub(p, was)) < 1.3, `${start} 在 ${W.t.toFixed(2)} 秒瞬移 ${T.len(T.sub(p, was))}`); was = p; if (r.launch) top = Math.max(top, p[1] - W.T.lanes[1].P[0][1]); else land ||= W.t }
    return { r, top, land } }
  const a = go('stand', 0), b = go('stand', 6), c = go('lie', 6), d = go('stand', 30)
  assert.ok(b.r.power > .8 && !a.r.power && d.r.power <= 1, `搖手機才有氣 ${b.r.power}`); assert.ok(b.r.u > a.r.u + 6, '有集氣衝得比較遠'); assert.ok(a.top > 1 && b.top > a.top + .5, '跳得起來，氣越多越高'); assert.ok(b.land < c.land - .5, '站的先進水道'); assert.ok(Math.abs(b.r.u - c.r.u) < 16, `六秒後站和躺差不多 ${b.r.u - c.r.u}`)
  const W = g.makeStage('candy', 3), r = g.makeRider('me', '我', 'stand', 1); W.riders = [r]; g.hold(W, () => ({ start: 'lie', shake: 5 }), .1); assert.ok(r.start === 'lie' && !r.power, '倒數前搖的不算'); g.hold(W, () => ({ start: 'x', shake: 6 }), .1); assert.ok(r.start === 'lie' && r.power > 0)
}
// ── 終點：衝線就結束，飛進池子，每個人站不同位置
{ const W = solo('sunset', 0, { u: 0 }), r = W.riders[0]; r.u = W.T.end - 5; r.k = T.HUB; run(W, still(), 2.5); assert.ok(r.time > 0 && r.time < .5); assert.ok(T.len(T.sub(g.spot(W, r).p, g.poolAt(W.T, 0))) < .01, '落在池子裡'); assert.ok(T.len(T.sub(g.poolAt(W.T, 0), g.poolAt(W.T, 1))) > 2 && T.len(T.sub(g.poolAt(W.T, 4), W.T.pool.p)) < W.T.pool.r - 2) }

}
if (want('hand')) {
// ── 手勢：模擬兩種手機的感測器，直拿、橫拿、不同角度
const phone = ({ ios, turn = 0, hold = 50, gyro = true, linear = true }, moves, shove) => { // moves：[秒, 左右度, 前後度]，依序轉到那個角度；shove(t) 是手機被甩動的加速度
  const read = makeTilt(), out = [], hit = [], lean = [], at = { t: 0 }, rad = Math.PI / 180, dt = 1 / 60; let a = 0, b = hold, last
  for (const [sec, A, B] of [[.5, 0, 0], ...moves]) { const a0 = a, b0 = b, n = Math.max(1, Math.round(sec / dt)); for (let i = 1; i <= n; i++) {
    const e = T.smooth(i / n), pa = a, pb = b; a = a0 + (A - a0) * e; b = b0 + (hold + B - b0) * e
    const up = [-Math.sin(a * rad), Math.cos(a * rad) * Math.sin(b * rad), Math.cos(a * rad) * Math.cos(b * rad)], w = [(b - pb) / dt, (a - pa) / dt * Math.cos(b * rad), -(a - pa) / dt * Math.sin(b * rad)] // 左右翻＝繞水平朝前的軸轉
    const c = Math.cos(turn), s = Math.sin(turn), dev = v => [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]], g9 = dev(up).map(v => v * 9.8 * (ios ? -1 : 1)), W = dev(w), v = x => ({ x: x[0], y: x[1], z: x[2] })
    const push = dev(shove?.(at.t += dt) || [0, 0, 0]).map((q, j) => q + (linear ? [.3, .2, .1][j] : 0))
    last = read({ acc: linear ? v(push) : null, all: v(g9.map((q, j) => q + push[j])), rate: gyro ? { alpha: W[0], beta: W[1], gamma: W[2] } : null, turn, dt }); lean.push(last.pitch); if (last.move) out.push(last.move); if (last.swing) hit.push(last.swing)
  } } return [out.join(), last.roll, hit, lean] }
for (const ios of [false, true]) for (const turn of [0, Math.PI / 2, -Math.PI / 2]) for (const hold of [25, 50, 72]) for (const [gyro, linear] of [[true, true], [false, true]]) {
  const p = (...m) => phone({ ios, turn, hold, gyro, linear }, m), why = `${ios ? 'iPhone' : 'Android'} ${turn.toFixed(1)} ${hold} ${gyro}`
  assert.equal(p([.14, 38, 0], [.1, 38, 0], [.16, 0, 0], [.6, 0, 0])[0], 'right', `${why} 右翻再翻回來只算一次`); assert.equal(p([.14, -38, 0], [.16, 0, 0], [.6, 0, 0])[0], 'left', why)
  assert.equal(p([.14, 0, 32], [.18, 0, 0], [.6, 0, 0])[0], 'up', `${why} 往上翻`); assert.equal(p([.2, 0, -25], [.3, 0, -25])[0], '', `${why} 往下不算`)
  const slow = p([.3, 24, 0], [.3, 24, 0], [.5, -24, 0], [.4, -24, 0], [.3, 0, 0], [.4, 0, 0]); assert.equal(slow[0], '', `${why} 傾斜閃躲不會變成換道`)
  const [none, roll] = p([.4, 20, 0], [.5, 20, 0]); assert.equal(none, ''); assert.ok(Math.abs(roll - 20) < 2, `${why} 角度 ${roll}`)
  assert.equal(p([.5, 30, 0], [.5, 30, 0], [.14, -2, 0], [.5, -2, 0])[0], '', `${why} 快速回正不算`)
  assert.equal(p([.14, 38, 0], [.16, 0, 0], [.35, 0, 0], [.14, 38, 0], [.16, 0, 0], [.5, 0, 0])[0], 'right,right', `${why} 連翻兩次`)
  // 甩手機攻擊：上下是踢，左右是打；平常閃躲和輕輕晃都不算
  const swing = (axis, size) => phone({ ios, turn, hold, gyro, linear }, [[.8, 0, 0]], t => t > .6 && t < 1 ? [0, 1, 2].map(i => i === axis ? size * Math.sin((t - .6) * 31) : 0) : [0, 0, 0])[2]
  assert.ok(swing(0, 24)[0] === 'punch' && new Set(swing(0, 24)).size === 1, `${why} 左右甩是打 ${swing(0, 24)}`); assert.ok(swing(1, 24)[0] === 'kick' && new Set(swing(1, 24)).size === 1, `${why} 上下甩是踢 ${swing(1, 24)}`); assert.equal(swing(0, 4).length, 0, `${why} 輕輕晃不算`)
  assert.equal(phone({ ios, turn, hold, gyro, linear }, [[.14, 38, 0], [.5, 38, 0]])[2][0], 'punch'); assert.equal(phone({ ios, turn, hold, gyro, linear }, [[.14, 0, -32], [.5, 0, -32]])[2][0], 'kick', `${why} 往下甩也是踢`); assert.equal(phone({ ios, turn, hold, gyro, linear }, [[.3, 24, 0], [.3, 24, 0], [.5, -24, 0], [.4, -24, 0]])[2].length, 0, `${why} 閃躲不會變成攻擊`)
}

// 直拿和平放：用力前後搖的時候也不能認錯（pad.js：站著要低於 28 度才算躺，躺著要高於 38 度才算站）
for (const ios of [false, true]) for (const linear of [true, false]) { const shake = hold => phone({ ios, hold, linear }, Array.from({ length: 16 }, (_, i) => [.11, 0, i % 2 ? -28 : 28]), t => [0, 12 * Math.sin(t * 28), 0]), up = shake(65), flat = shake(6), why = `${ios} ${linear}`; assert.ok(Math.min(...up[3]) > 28, `${why} 直拿搖 ${Math.min(...up[3])}`); assert.ok(Math.max(...flat[3]) < 38, `${why} 平放搖 ${Math.max(...flat[3])}`); assert.ok(up[2].length >= 4 && flat[2].length >= 4, `${why} 搖得到 ${up[2].length} ${flat[2].length}`) }

}

// ── 手機到大螢幕：攻擊計數要過得了伺服器的過濾，到了另一頭真的會揮
if (want('chaos')) {
  const phone = { id: 'abcdef0123456789', name: '小明', look: 'hai', steer: .4, attack: 3, jump: 1, hop: 0, shake: 2, pose: 'auto', start: 'stand', dash: true, ready: true }, m = JSON.parse(JSON.stringify(relay(JSON.parse(JSON.stringify(phone))))); for (const k in phone) assert.deepEqual(m[k], phone[k], `${k} 要原樣送到`)
  assert.equal(relay({ ...phone, attack: 'x' }).attack, 0); assert.equal(relay({ ...phone, attack: undefined }).attack, 0); assert.equal(relay({ ...phone, evil: 1 }).evil, undefined); assert.ok(goodId(phone.id) && !goodId('a/b') && !goodId('constructor'))
  for (const p of ['/kit/items.glb', '/kit/cast.webp', '/cast.bin', '/select.js', '/vendor/three.module.js']) { assert.ok(find(p), `大螢幕拿不到 ${p}`); readFileSync(new URL(find(p)[0], import.meta.url)) } for (const p of ['/../server.js', '/kit/../../server.js', '/.cert/x.key', '/server.key']) assert.ok(!find(p), `${p} 不該開放`)
  const W = solo(), feed = a => relay({ ...phone, steer: 0, dash: false, jump: 0, shake: 0, attack: a }); run(W, feed(3), .1); assert.equal(W.riders[0].swings, 0, '比賽前按過的不算'); run(W, feed(4), .1); run(W, feed(4), .6); assert.equal(W.riders[0].swings, 1, '同一包重送好幾次也只揮一次')
}

// ── 攻擊鍵：直接執行 pad.js，HTML 用真的那兩份，手指用模擬的。pad.js 一載入就綁定畫面，所以兩種版本各開一個程序
if (want('pad') && !process.argv[3]) { const { spawnSync } = await import('node:child_process'); for (const page of ['index', 'phone']) { const r = spawnSync(process.execPath, [import.meta.filename, 'pad', page], { encoding: 'utf8' }); assert.equal(r.status, 0, `${page}.html：${r.stderr}`) } }
if (process.argv[2] === 'pad' && process.argv[3]) {
  const page = process.argv[3], solo = page === 'index', { doc, win } = install(readFileSync(new URL(`docs/${page}.html`, import.meta.url), 'utf8')), $ = id => doc.getElementById(id), jobs = [], real = globalThis.setTimeout; globalThis.setTimeout = f => (jobs.push(f), 0)
  let sent, state = { phase: 'lobby', stage: 0 }; const { start } = await import('./docs/pad.js'), tick = async () => { for (const f of jobs.splice(0)) f(); for (let i = 0; i < 6; i++) await null }
  const me = o => ({ look: sent?.look || 'hai', place: 1, n: 4, kmh: 90, stam: 70, k: 5, power: 0, start: 'stand', buzz: '', events: 0, time: 0, arm: 1, cool: 0, kick: null, ...o }), go = async (phase, o) => { state = { phase, stage: 0, me: phase === 'offline' ? undefined : me(o) }; await tick(); await tick() }
  start(input => { sent = input; return solo ? state : Promise.resolve(state) }); if (!solo) { $('name').value = '小明'; await $('enter').onclick() } await go('lobby')
  // 選角：全身展示區、縮圖、名字、上一個下一個，兩個入口都有；換人時三個地方一起變
  for (const id of ['stage', 'figure', 'who', 'prevLook', 'nextLook', 'looks', 'ready', 'attack', 'pad']) assert.ok($(id), `${page} 少了 ${id}`); assert.equal($('looks').children.length, CAST.length); const first = sent.look; $('nextLook').click(); await go('lobby'); assert.notEqual(sent.look, first); const now = CAST.find(c => c.id === sent.look); assert.ok($('who').textContent.includes(now.name) && $('figure').getAttribute('aria-label').includes(now.name)); assert.deepEqual($('looks').children.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.key), [sent.look]); $('prevLook').click(); assert.equal(sent.look, first); for (let i = 0; i < CAST.length; i++) $('nextLook').click(); assert.equal(sent.look, first, '繞一圈回到原來的人，連按不會漏')
  { const t = performance.now, other = CAST.find(c => c.id !== first), at = t.call(performance); performance.now = () => at + 2000; await go('lobby', { look: other.id }); assert.ok($('who').textContent.includes(other.name), '被別人選走時，顯示大螢幕分配的那一位'); delete performance.now; await go('lobby') }
  // 攻擊鍵不在滑動區裡面，滑動區的監聽器吃不到它
  for (let p = $('attack'); p; p = p.parentNode) assert.notEqual(p.id, 'pad')
  const hit = $('attack'), pad = $('pad'), down = (e, id, x = 50, y = 50) => e.fire('pointerdown', { pointerId: id, clientX: x, clientY: y }), move = (e, id, x, y = 50) => e.fire('pointermove', { pointerId: id, clientX: x, clientY: y, movementX: 9, movementY: 0 }), up = (e, id, x = 50, y = 50) => e.fire('pointerup', { pointerId: id, clientX: x, clientY: y })
  for (const p of ['lobby', 'intro', 'countdown', 'score', 'final', 'offline']) { await go(p); down(hit, 1); up(hit, 1); assert.equal(sent.attack, 0, `${p} 不能誤觸`) }
  await go('race'); assert.ok($('race').classList.contains('live')); down(hit, 1); assert.equal(sent.attack, 1, '碰到就送出，不等放開'); assert.ok(hit.captured.includes(1)); for (let i = 0; i < 40; i++) await tick(); assert.equal(sent.attack, 1, '按住不會連發'); down(hit, 2); assert.equal(sent.attack, 1, '同一顆鍵上的第二根手指不算'); up(hit, 1); down(hit, 3); assert.equal(sent.attack, 2); up(hit, 3)
  // 兩手同時：左手拖著轉彎，右手連按，轉向不中斷；放開攻擊也不會變成跳或換水道
  down(pad, 5, 50); move(pad, 5, 120); const steer = sent.steer; assert.ok(steer > .5); for (const id of [6, 7, 8]) { down(hit, id, 330, 700); assert.equal(sent.steer, steer, '按攻擊時還在轉'); up(hit, id, 330, 600) } assert.equal(sent.attack, 5); down(pad, 9, 200); up(pad, 9, 200, 20); assert.equal(sent.steer, steer, '別根手指放開不影響正在拖的那根'); move(pad, 5, 10); assert.ok(sent.steer < 0); up(pad, 5, 10); assert.equal(sent.steer, 0); assert.ok(!sent.jump && !sent.hop)
  // 滑動還是跳和閃，而且不會送出攻擊
  down(pad, 1, 50, 200); up(pad, 1, 52, 90); assert.equal(sent.jump, 1); down(pad, 1, 50, 200); up(pad, 1, 150, 205); assert.equal(sent.hop, 1); assert.equal(sent.attack, 5, '滑動不是攻擊')
  // 切到別的 App、比賽結束：手指狀態歸零，按了也不算
  down(pad, 1, 50); move(pad, 1, 130); down(hit, 2); assert.equal(sent.attack, 6); doc.hidden = true; doc.fire('visibilitychange'); assert.equal(sent.steer, 0); assert.ok(!hit.classList.contains('down')); down(hit, 4); assert.equal(sent.attack, 6, '畫面不在前面時不算'); up(hit, 4); doc.hidden = false; down(hit, 4); up(hit, 4); assert.equal(sent.attack, 7, '回來後可以繼續打'); await go('race', { time: 50 }); down(hit, 1); up(hit, 1); assert.equal(sent.attack, 7, '完賽後不算'); await go('score'); down(hit, 1); assert.equal(sent.attack, 7); assert.ok($('stage').hidden, '看成績時不開選角展示'); up(hit, 1)
  if (solo) { await go('race'); const key = (k, o) => win.fire('keydown', { key: k, ...o }); key('j'); assert.equal(sent.attack, 8); key('j', { repeat: true }); assert.equal(sent.attack, 8, '鍵盤按住也不連發'); win.fire('keyup', { key: 'j' }); key('s'); assert.equal(sent.attack, 9); const jump = sent.jump; key('a'); key(' '); assert.ok(sent.attack === 9 && sent.jump === jump + 1, '跳和換水道的鍵不會攻擊'); await go('lobby'); const was = sent.look; key('ArrowRight'); assert.notEqual(sent.look, was); key('ArrowLeft'); assert.equal(sent.look, was); key('j'); assert.equal(sent.attack, 9, '選角時不算') }
  globalThis.setTimeout = real; process.exit(0)
}

// ── 整個遊戲：真的 HTML、pad.js、display.js 和 three.js，只有顯示卡、下載和 DOM 是假的（fakegpu.js）。從選角一路玩到成績，每一格都檢查看得到的物件座標正不正常
if (want('show') && !process.argv[3]) { const { spawn } = await import('node:child_process'); await Promise.all(['index', 'party'].map(page => new Promise((ok, no) => { const p = spawn(process.execPath, [import.meta.filename, 'show', page], { stdio: ['ignore', 'ignore', 'pipe'] }); let err = ''; p.stderr.on('data', d => err += d); p.on('close', c => c ? no(new Error(`${page}.html：${err}`)) : ok()) }))) }
if (process.argv[2] === 'show' && process.argv[3]) {
  const page = process.argv[3], alone = page === 'index', { doc } = install(readFileSync(new URL(`docs/${page}.html`, import.meta.url), 'utf8')), $ = id => doc.getElementById(id), { installGpu } = await import('./fakegpu.js'), gpu = installGpu(), nap = ms => new Promise(f => setTimeout(f, ms)), wait = globalThis.setTimeout
  Math.random = T.rng(alone ? 11 : 12); let hear, beat, game; globalThis.EventSource = class { set onmessage(f) { hear = f } }; globalThis.setInterval = f => (beat = f, 0)
  if (alone) { const pad = await import('./docs/pad.js'); pad.start(i => game ? game.link(i) : { phase: 'load', load: 0 }) } game = await import('./docs/display.js'); const dev = globalThis.dev
  for (let i = 0; i < 1000 && dev.phase === 'load'; i++) await nap(20); assert.equal(dev.phase, 'lobby', '載入完要到選角畫面'); assert.deepEqual(gpu.missing, [], '有檔案抓不到')
  const jobs = []; globalThis.setTimeout = f => (jobs.push(f), 0); await nap2(); async function nap2() { await new Promise(f => wait(f, 60)) } // 手把的迴圈原本每 14 毫秒跑一次，改成跟著畫面走
  const frame = async (dt = .05) => { gpu.frame(dt); beat?.(); for (const f of jobs.splice(0)) f(); for (let i = 0; i < 4; i++) await null }, until = async (ok, why, n = 1600) => { for (let i = 0; i < n; i++) { if (ok()) return; await frame() } assert.fail(`等不到：${why}，停在 ${dev.phase} ${dev.W?.t} ${JSON.stringify(dev.W?.riders.map(r => [r.id, r.k, r.u, r.v, r.x, r.time, r.carry?.kind]))} ${JSON.stringify(dev.W?.log)}`) }
  const phones = ['aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb'].map((id, i) => ({ id, name: ['小明', '小華'][i], look: CAST[i].id, steer: 0, attack: 0, jump: 0, hop: 0, shake: 0, dir: 1, pose: 'auto', start: 'stand', dash: false, ready: false })), send = () => phones.forEach(p => hear({ data: JSON.stringify(relay(p)) }))
  // 選角：十五個人的全身模型都真的擺得出來
  if (alone) { const seen = new Set(); for (let i = 0; i < CAST.length; i++) { $('nextLook').click(); for (let j = 0; j < 12; j++) { await frame(); await null } await nap2(); await frame(); assert.ok(!$('figure').dataset.fail && $('figure').children[0]?.tagName === 'CANVAS', '全身展示開不起來'); seen.add($('figure').dataset.look) } assert.equal(seen.size, CAST.length, `展示過 ${[...seen]}`); $('ready').click() }
  else { send(); await frame(); for (let i = 0; i < 9; i++) await frame(); await nap2(); await frame(); assert.ok(!$('castView').dataset.fail && $('castView').dataset.look === CAST.slice(0, 2).map(c => c.id).join(), `大螢幕並排展示 ${$('castView').dataset.look}`); phones.forEach(p => p.ready = true); send() }
  for (let i = 0; i < 6; i++) { await frame(); await nap2() } await until(() => dev.phase === 'race', '開跑'); const W = dev.W, me = W.riders.find(r => alone ? !r.bot : r.id === phones[0].id), b = W.gate
  // 先走中間，快到分流時往右。單人版是真的手指拖曳，大螢幕版是手機送來的那一包
  const drag = s => { if (alone) $('pad').fire('pointermove', { pointerId: 1, clientX: 200 + s * 90, clientY: 300, movementX: 0, movementY: 0 }); else { phones[0].steer = s; send() } }, hit = () => { if (alone) { $('attack').fire('pointerdown', { pointerId: 2 }); $('attack').fire('pointerup', { pointerId: 2 }) } else { phones[0].attack++; send() } }
  if (alone) $('pad').fire('pointerdown', { pointerId: 1, clientX: 200, clientY: 300 }); const mine = () => (W.log || []).find(l => l.id === me.id && l.from === b.u), toasts = new Set(), texts = new Set(); let door = null, atk = 0, drawn = 0
  await until(() => {
    if (me.k === 1 && !me.carry && b.u - me.u < 30 && b.u > me.u) dev.world.scene.traverseVisible(o => { if (o.geometry?.type === 'CircleGeometry' && o.geometry.parameters.radius === 1.55) { const q = o.matrixWorld.elements.slice(12, 15); if (T.len(T.sub(q, T.frame(W.T, 1, b.u).p)) < 4) door = q } }) // 門畫在規則說的那個位置，而且這時候看得到
    if (me.k === T.HUB && me.u > 470 && me.u < 500 || me.k === 1) dev.world.scene.traverseVisible(o => { for (const s of o.material?.map?.image?.texts || []) texts.add(s) })
    for (const e of doc.querySelectorAll('.toast')) toasts.add(e.textContent); if (me.atk) drawn++; if (me.u > 80 && g.canSwing(W, me) && W.t > atk) { atk = W.t + 2; hit() }
    drag(me.u > 400 && me.u < 760 ? 1 : Math.max(-1, Math.min(1, -me.x))); return mine() && !me.carry
  }, '滑進右支線的傳送門'); await frame(); for (const e of doc.querySelectorAll('.toast')) toasts.add(e.textContent)
  assert.ok(door, '滑過去之前看得到門'); for (const s of ['⬅ 飛出場', '傳送門 ➡', g.GAGS.portal.name]) assert.ok(texts.has(s), `告示牌沒寫「${s}」`); assert.ok(toasts.has(g.WARPS[mine().to].name), `畫面要說被送去哪：${[...toasts]}`); assert.ok(me.swings > 2 && drawn > 2, `攻擊鍵真的揮得出來 ${me.swings}`)
  await until(() => dev.phase === 'score', '成績'); for (let i = 0; i < 5; i++) await frame(); assert.ok(me.time > 0 && $('scoreRows').children.length === W.riders.length); if (alone) doc.querySelector('[data-go]').click(); else { phones.forEach(p => p.ready = true); send() } await until(() => dev.phase === 'final', '頒獎'); for (let i = 0; i < 20; i++) await frame(); assert.ok($('finalRows').children.length === W.riders.length)
  process.exit(0)
}

// ── 亂鬥水道
if (want('chaos')) {
  const stage = (seed = 1, o = {}, n = 4) => { const W = g.makeStage('chaos', seed, [], n); W.items = []; W.riders = [g.makeRider('me', '我', 'stand', 0, { k: T.HUB, u: 100, v: 27, ...o })]; return W }, gag = (W, type) => W.gags.find(q => q.type === type), auto = o => still({ pose: 'auto', ...o }), only = (W, ...a) => { W.gags = a; return W }
  // 共同水道：全部人在同一片水面上，寬度固定有 10 公尺以上；只有一段分流，而且整條接得起來
  for (let seed = 1; seed < 9; seed++) for (const n of [4, 5]) { const W = g.makeStage('chaos', seed, [], n), t = W.T, main = t.merges.reduce((a, m) => a + m.to - m.from, 0); assert.ok(main / t.end > .85, `共同水道佔 ${main / t.end}`); assert.equal(t.sections.filter(s => s.type === 'flow').length, 1); assert.equal(t.seats.length, n)
    for (const m of t.merges) for (let u = m.from; u < m.to; u += 5) assert.ok(m.at(u).h * 2 > 10, '主水道要夠寬'); for (const l of [...t.lanes, t.hub]) for (let i = 1; i < l.P.length; i++) { const d = T.len(T.sub(l.P[i], l.P[i - 1])); assert.ok(d > .3 && d < 2, `${seed} 在 ${i} 斷開 ${d}`) }
    assert.ok(Math.max(...t.seats.map(Math.abs)) < t.merges[0].at(0).h - .6, '起點的位子都在水道裡'); W.riders = t.seats.map((_, i) => g.makeRider('r' + i, 'r', 'stand', i, g.seat(W, i))); W.items = []; W.gags = []; run(W, auto(), 6); for (const r of W.riders) { assert.equal(r.k, T.HUB); for (const q of W.riders) assert.ok(T.len(T.sub(g.spot(W, r).p, g.spot(W, q).p)) < 13.5, '同時起跑的人都在彼此附近') }
    const f = t.lanes[0].P[650], h = t.lanes[1].P[650]; assert.ok(T.len(T.sub(f, h)) > 12, '分流是真的分開') ; for (const q of W.items) assert.ok(Number.isFinite(q.x)) }
  // 主水道上並排就打得到，不用鎖定；整條一路滑下去不會瞬移
  { const W = only(stage(1, { x: -1 })), y = g.makeRider('you', '你', 'lie', 0, { k: T.HUB, u: 101, v: 27, x: .8 }); W.riders.push(y); run(W, still(), .05); run(W, (t, r) => still({ attack: +(r.id === 'me') }), .4); assert.ok(y.ko && y.x > 2, `打中往旁邊飛 ${y.x}`) }
  for (const steer of [.8, 0]) { const W = only(stage(3, { u: 20, x: 1 })), r = W.riders[0]; let was = g.spot(W, r).p; while (!r.time && W.t < 120) { g.tick(W, () => auto({ steer: r.u > 450 && r.u < 560 ? .8 : steer }), 1 / 60); const p = g.spot(W, r).p; assert.ok(T.len(T.sub(p, was)) < 1.6, `在 ${r.u.toFixed(0)} 瞬移`); was = p } assert.ok(r.time && !r.stats.falls) }
  // 分流：靠左走左線，真的飛離水道再落回主水道；靠右進傳送門（下面另外測；這裡先拿掉門，確認右線本身接得回主水道）。三種飛法的落點都在主水道上，之後都能完賽
  { const go = (steer, v, o = {}) => { const W = only(stage(2, { u: 440, x: steer * 3 })), r = W.riders[0], f = W.fling; let high = 0, how = null, side = null, land = 0, was; for (let i = 0; i < 60 * 25 && !land; i++) { if (r.k === 0 && !r.carry && r.u > f.u - 3) Object.assign(r, { v, ...o }); g.tick(W, () => auto({ steer }), 1 / 60); if (r.k < 2) side = r.k; const p = g.spot(W, r).p; if (was) assert.ok(T.len(T.sub(p, was)) < 3.2, `飛行中瞬移 ${T.len(T.sub(p, was))}`); was = p; if (r.carry) { how = r.carry.how; high = Math.max(high, p[1] - W.T.lanes[0].P[Math.floor(f.u)][1]) } else if (how) land = r.u; if (!how && r.u > f.to + 5) break } return { W, r, f, how, side, high, land } }
    const safe = go(.8, 27); assert.ok(safe.side === 1 && !safe.how && safe.r.k === T.HUB && !safe.r.stats.flings, '右線平安回到主水道')
    for (const [v, want] of [[19, 'short'], [28, 'mid'], [38, 'far']]) { const q = go(-.8, v); assert.equal(q.side, 0); assert.equal(q.how, want); assert.ok(q.high > 3, `${want} 有飛起來 ${q.high}`); assert.ok(q.r.k === T.HUB && T.mergeAt(q.W.T, q.land), '落在主水道'); assert.ok(want === 'short' ? q.land < q.f.from : q.land > q.f.to, `${want} 落在 ${q.land}`); run(q.W, auto({ steer: .5 }), 90); assert.ok(q.r.time > 0, '飛完還能完賽') } }
  // 飛在空中可以自己決定落在左邊還是右邊
  { const go = steer => { const W = only(stage(2)), r = W.riders[0]; r.k = 0; r.u = W.fling.u - 1; while (!r.carry) g.tick(W, () => auto(), 1 / 60); while (r.carry) g.tick(W, () => auto({ steer }), 1 / 60); return r.x }; assert.ok(go(1) > 3 && go(-1) < -3) }
  // 馬桶：沖水時靠近會被吸、掉進去，幾秒後回到馬桶後面繼續；平靜時滑過去沒事；先冒泡警告才沖
  { const at = (part, x = 0) => { const W = stage(1), b = gag(W, 'toilet'), r = W.riders[0]; only(W, b); const G = g.GAGS.toilet, calm = G.period - G.warn - G.flush; b.phase = { calm: .2, flush: calm + G.warn + .2 }[part]; r.u = b.u - 9; r.x = b.x + x; run(W, auto(), 1); return [W, r, b] }
    const [W, r, b] = at('flush'); assert.ok(r.sea && r.stats.flushed === 1, '被沖走'); run(W, auto(), 4); assert.ok(!r.sea && r.k === T.HUB && r.u > b.u && T.mergeAt(W.T, r.u), '回到馬桶後面的主水道'); run(W, auto({ steer: .5 }), 90); assert.ok(r.time > 0); assert.ok(!at('calm')[1].stats.flushed, '沒沖水就沒事'); const far = at('flush', b.x > 0 ? -6.3 : 6.3)[1]; assert.ok(!far.stats.flushed && !far.stats.falls, '繞遠一點就躲得過')
    const order = []; for (let t = 0; t < g.GAGS.toilet.period; t += .05) { const s = g.toiletAt({ phase: 0 }, t)[0]; if (order.at(-1) !== s) order.push(s) } assert.deepEqual(order, ['calm', 'warn', 'flush']) }
  // 鮪魚：順著轉的那邊被往前送，逆著的那邊被打回來；魚在另一邊時走過去沒事
  for (const way of [-1, 1]) { const go = (x, fish) => { const W = stage(1), b = gag(W, 'tuna'), r = W.riders[0]; only(W, b); b.way = way; r.u = b.u - 2; r.x = x; r.v = 27; b.phase = (fish > 0 ? 0 : Math.PI) - way * .1; run(W, auto({ steer: 0 }), .3); return r }
    const good = go(way * 2.5, way), bad = go(-way * 2.5, -way), miss = go(way * 2.5, -way); assert.ok(good.stats.bounces === 1 && good.v > 29 && !good.stats.hits, '順向：加速飛出去'); assert.ok(bad.stats.hits === 1 && bad.v < 20 && bad.stun > 0, '逆向：被打回來'); assert.ok(!miss.stats.hits && !miss.stats.bounces, '魚不在這邊就沒事') }
  // 肚皮：正中間彈得高又加速，撞到邊邊滾向旁邊，繞過去沒事
  { const go = x => { const W = stage(1), b = gag(W, 'belly'), r = W.riders[0]; only(W, b); r.u = b.u - 7; r.x = b.x + x; let top = 0; for (let i = 0; i < 90; i++) { g.tick(W, () => auto(), 1 / 60); top = Math.max(top, r.y) } return [top, r] }, [a, r] = go(0), [b, q] = go(1.6), [c, z] = go(3.6); assert.ok(a > 2.5 && a > b + .5 && b > .8, `彈多高 ${a} ${b}`); assert.ok(r.u > q.u + 3, '正中間比較快'); assert.ok(c < .5 && !z.stats.bounces) }

  // ── 傳送門：四種去處都是真的把人搬過去
  { const go = (to, more) => { const W = stage(4), b = gag(W, 'portal'), r = W.riders[0], y = g.makeRider('you', '你', 'lie', 0, { k: T.HUB, u: 300, v: 27, x: 3 }); only(W, b); W.riders.push(y); W.t = 20; r.u = b.u; r.stats.kos = 2; const at = y.u; g.warp(W, r, b, to); const u = r.u; run(W, auto(), 1.3); return { W, r, y, b, at, u } }
    const s = go('start'); assert.ok(s.r.u < 70 && s.r.k === T.HUB, `回到起點 ${s.r.u}`); assert.ok(s.W.t > 21 && !s.r.time && !s.r.launch && s.r.stats.kos === 2, '時間和成績都留著'); assert.ok(s.y.u > s.at + 20, '別人照常比賽'); assert.deepEqual(g.ranking(s.W.riders).map(r => r.id), ['you', 'me'], '名次照現在的位置重新算'); run(s.W, auto({ steer: .5 }), 110); assert.ok(s.r.time > s.y.time && s.r.stats.warps === 1, '從起點再滑一次也能完賽')
    { const W = stage(4), b = gag(W, 'portal'), r = W.riders[0], y = g.makeRider('you', '你', 'lie', 0, { k: T.HUB, u: 900, v: 27 }); only(W, b); W.riders.push(y); W.t = 20; r.u = b.u; g.warp(W, r, b, 'finish'); assert.equal(r.time, 0, '不是一碰到就算完賽'); run(W, auto(), .9); assert.ok(!r.time && r.u > W.T.end - 20 && r.u < W.T.end, '先出現在終點線前'); run(W, auto(), 2); assert.ok(r.time > 20 && r.time < 23 && r.slot === 0 && !y.time, '滑過終點線才完賽'); assert.deepEqual(g.ranking(W.riders).map(r => r.id), ['me', 'you']); run(W, auto(), 3); assert.ok(T.len(T.sub(g.spot(W, r).p, g.poolAt(W.T, 0))) < .01, '照樣飛進水池') }
    const a = go('ahead'), z = go('back'); assert.ok(a.r.u > a.b.u + 60 && T.mergeAt(a.W.T, a.r.u) && !a.r.time); assert.ok(z.r.u < z.b.u - 20 && T.mergeAt(z.W.T, z.r.u)) }
  // ── 分流右支線的傳送門：從主水道靠右，一格一格真的滑進去；抽到什麼由種子決定，這裡完全不呼叫 warp
  { const into = (n, o = {}, dt = 1 / 60) => { const W = stage(4, { u: 500, x: 3, ...o }), r = W.riders[0], b = W.gate; only(W, b); W.R = T.rng(n); let was = null, lane = null; while (!r.carry && !r.time && r.u < W.fling.to + 20 && W.t < 20) { was = g.spot(W, r).p; if (r.k < 2) lane = r.k; g.tick(W, () => auto({ steer: .8, ...o.input }), dt) } return { W, r, b, was, lane, log: W.log?.[0] } }
    { const { W, b } = into(1), F = T.frame(W.T, 1, b.u); assert.ok(b.k === 1 && b.type === 'portal' && b.u > W.fling.from + 60 && b.u < W.fling.to - 20 && !T.mergeAt(W.T, b.u), '門在右支線上'); for (const k of [0, T.HUB]) assert.ok(T.len(T.sub(F.p, T.frame(W.T, k, b.u).p)) > 9, '離左線和中線都夠遠，不是擺在主水道上') }
    const got = {}; for (let n = 1; n < 400 && Object.keys(got).length < 4; n++) { const q = into(n); assert.ok(q.lane === 1 && q.r.carry?.kind === 'warp' && q.r.carry.gate === q.b.id && q.r.warps === 1 && !q.r.stats.flings, `靠右一定進門 ${n}`); assert.ok(T.len(T.sub(q.was, T.frame(q.W.T, 1, q.b.u).p)) < 3, '碰到門的時候，人就在門的世界座標上'); got[q.log.to] ??= q }
    assert.deepEqual(Object.keys(got).sort(), Object.keys(g.WARPS).sort(), '四種結果都滑得出來')
    for (const [to, { W, r, b, log }] of Object.entries(got)) {
      while (r.carry) { assert.equal(r.time, 0); g.tick(W, () => auto(), 1 / 60) } assert.ok(r.k === T.HUB && T.mergeAt(W.T, r.u), `${to} 落在主水道`); assert.ok(T.len(T.sub(g.spot(W, r).p, T.frame(W.T, T.HUB, log.u).p)) < 8, `${to} 出現的世界座標就是目的地`)
      assert.ok({ finish: !r.time && r.u > W.T.end - 20, start: r.u < 40, ahead: r.u > W.fling.to, back: r.u < W.fling.from && r.u > 200 }[to], `${to} 到了 ${r.u}`)
      while (!r.time && W.t < 200) g.tick(W, () => auto({ steer: .8 }), 1 / 60); assert.ok(r.time > 0, `${to} 之後一直靠右也能完賽`); assert.deepEqual((W.log || []).map(l => l.to), ['start', 'back'].includes(to) ? [to, 'ahead'] : [to], '再進同一道門只會往前') }
    // 貼著邊、跳起來、最快速度配上最粗的一步，都不會從門旁邊或門中間穿過去
    for (const o of [{ k: 1, u: 690, x: -1.7, input: { steer: -1 } }, { k: 1, u: 690, x: 1.7, input: { steer: 1 } }, { k: 1, u: 682, x: 0, input: { jump: 1, pose: 'stand' }, n: { jump: 0, hop: 0, shake: 0, attack: 0 } }, { k: 1, u: 690, x: 0, v: 58 }]) for (const dt of [1 / 60, 1 / 30]) assert.equal(into(3, o, dt).r.carry?.kind, 'warp', JSON.stringify(o))
    assert.ok(!into(3, { k: 1, u: 690, warps: g.WARP_MAX }).r.carry, '用滿次數就直接滑過去，不會再被送走')
    // 全部機關都開著，每次分流都硬要往右：不管第一次抽到什麼，都跑得完
    const first = new Set(); for (let n = 1; n <= 80; n++) { const W = stage(1 + n % 5, { u: 430, x: 3 }), r = W.riders[0]; W.R = T.rng(n); while (!r.time && W.t < 200) g.tick(W, () => auto({ steer: r.u > 420 && r.u < 760 ? .8 : 0 }), 1 / 60); assert.ok(r.time, `${n} 卡在 ${r.u}`); assert.ok(W.log.some(l => l.from === W.gate.u) && r.warps <= g.WARP_MAX && W.log.filter(l => l.to === 'start').length < 2); first.add(W.log[0].to) } assert.ok(first.size >= 3, [...first].join()) }
  // 落點：不管抽到哪裡都在主水道上，也不會正好壓在機關上
  for (let seed = 1; seed < 6; seed++) { const W = stage(seed); for (let u = -50; u < W.T.end + 50; u += 3) { const q = g.landing(W, u); assert.ok(T.mergeAt(W.T, q) && q > 5 && q < W.T.end, `${seed} ${u} 落在 ${q}`); assert.ok(!W.gags.some(b => Math.abs(b.u - q) < 5), `${u} 落在機關上`) } }
  // 抽籤：同一個種子結果一樣；起點、終點是低機率；用過一次或去過起點就只會往前
  { const draw = seed => { const W = stage(seed), r = W.riders[0]; return Array.from({ length: 40 }, () => g.drawWarp(W, r)) }; assert.deepEqual(draw(5), draw(5)); assert.notDeepEqual(draw(5), draw(6)); const W = stage(7), r = W.riders[0], n = {}; for (let i = 0; i < 20000; i++) { const k = g.drawWarp(W, r); n[k] = (n[k] || 0) + 1 } for (const k in g.WARPS) assert.ok(Math.abs(n[k] / 200 - g.WARPS[k].w) < 1, `${k} 抽到 ${n[k] / 200}%`); assert.ok(g.WARPS.start.w < 10 && g.WARPS.finish.w < 10); for (let i = 0; i < 200; i++) { assert.equal(g.drawWarp(W, { warps: 1 }), 'ahead'); assert.equal(g.drawWarp(W, { warps: 0, sent: true }), 'ahead') } }
  // 防無窮循環：專門追著傳送門跑的人，每個種子都跑得完，次數也不會超過上限；真的走進去才會觸發
  { let used = 0, seen = new Set(); for (let seed = 1; seed <= 60; seed++) { const W = stage(seed, { u: 20 }), r = W.riders[0]; while (!r.time && W.t < 200) { const b = W.gags.find(q => q.type === 'portal' && q.u > r.u - 1); g.tick(W, () => auto({ steer: b && b.u - r.u < 60 ? Math.max(-1, Math.min(1, b.x - r.x)) : 0 }), 1 / 60) } assert.ok(r.time, `種子 ${seed} 卡在 ${r.u}`); assert.ok(r.warps <= g.WARP_MAX && (W.log || []).filter(l => l.to === 'start').length < 2); used += r.warps; for (const l of W.log || []) seen.add(l.to) } assert.ok(used > 60, `走得進去 ${used}`); assert.ok(seen.has('ahead') && seen.has('back') && seen.has('start')) }
  // 整場：四人、五人，混合技術；全部完賽、名次照時間、分數發得出來
  for (let seed = 1; seed <= 24; seed++) { const N = 4 + seed % 2, W = race('chaos', seed + 300, Array.from({ length: N }, (_, j) => ({ start: ['stand', 'lie'][(j + seed) % 2], skill: .3 + j * .15, human: !j }))), o = g.ranking(W.riders); for (const r of W.riders) assert.ok(r.time > 5 && r.time < 150 && Object.values(g.spot(W, r).p).every(Number.isFinite), `${seed} ${r.id} ${r.time}`); o.forEach((r, i) => assert.ok(!i || r.time >= o[i - 1].time)); assert.equal(new Set(W.riders.map(r => r.slot)).size, N, '每人在池子裡有自己的位子'); assert.ok(g.POINTS[N - 1] > 0) }
}

// ── 整場：每個世界、四人和五人都跑得完，不會卡住或算出壞數字
const wins = {}, times = []; let seed = 0
if (want('race')) for (let i = 0; i < 30; i++) for (const id of [ALL[i % 5]]) {
  const N = 4 + i % 2, W = race(id, ++seed + 100, Array.from({ length: N }, (_, j) => ({ start: Object.keys(g.STARTS)[(j + i + (i >> 2)) % 2], skill: .3 + j * .15, human: !j }))), o = g.ranking(W.riders)
  for (const r of W.riders) { assert.ok(r.time > 40 && r.time < 110, `${id} ${seed} ${r.id} ${r.start} 完賽 ${r.time}，停在 ${r.u.toFixed(0)}／${W.T.length}`); assert.ok(Object.values(g.spot(W, r).p).every(Number.isFinite)); times.push(r.time) }
  wins[o[0].start] = (wins[o[0].start] || 0) + 1
}
assert.equal(new Set(g.plan()).size, 3); assert.equal(g.plan()[2], 'surprise')
console.log(`${process.argv[2] || '全部'}通過${times.length ? `：${times.length} 人次完賽 ${Math.min(...times).toFixed(1)}–${Math.max(...times).toFixed(1)} 秒` : ''}`)
