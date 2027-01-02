import assert from 'node:assert/strict'
import * as g from './docs/game.js'
import * as T from './docs/tracks.js'
import { race } from './sim.js'
import { makeTilt } from './docs/tilt.js'
import { CAST } from './docs/cast.js'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

// node test.js 全部跑；加上 track、rule、race 只跑那一部分，可以同時開三個
const want = n => !process.argv[2] || process.argv[2] === n, ALL = [...Object.keys(T.WORLDS), 'surprise']
const still = (o = {}) => ({ steer: 0, jump: 0, hop: 0, shake: 0, kick: 0, punch: 0, dir: 1, pose: 'sit', ...o })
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

// ── 攻擊：兩個人重疊時甩手機才是攻擊，旁邊沒人就是跳和換水道
{ const hit = (o, input, v = 27) => { const W = solo('sunset', 40, { v }), y = foe(W, { v: v - 1, ...o }); W.slowed = null; for (let i = 0; i < 40; i++) { g.tick(W, r => r.id === 'me' ? input(W.t) : still(), 1 / 60); W.slowed ??= W.slow } return [W.riders[0], y, W] }
  { const [r, y, W] = hit({}, t => still({ hop: +(t > .05) })); assert.ok(y.ko, '左右甩是打'); assert.equal(W.slowed.kind, 'punch'); assert.equal(r.k, 2, '攻擊時不會換水道'); assert.equal(W.slowed.fly, false); run(W, still(), 3); assert.ok(r.u - y.u > 18, `被打的人落後 ${(r.u - y.u).toFixed(0)} 公尺`); assert.equal(y.ko, null, '會再爬起來') }
  { const [r, y, W] = hit({}, t => still({ jump: +(t > .05) })); assert.equal(W.slowed.kind, 'kick', '上下甩是踢'); assert.ok(y.ko && !r.air) }
  { const [, y, W] = hit({}, t => still({ kick: +(t > .05) }), g.FLY + 2); assert.ok(W.slowed.fly && y.sea?.v, '時速破百把人打飛出水道'); run(W, still(), 5); assert.ok(!y.sea && y.k === 2, '海鷗叼回來') }
  { const [r, y] = hit({ u: 9e3 }, t => still({ jump: +(t > .05) })); assert.ok(r.stats.miss === 0 && !r.atk && !y.ko) ; assert.ok(r.air || r.land, '旁邊沒人就是跳') }
  { const [r, y] = hit({ ring: true }, t => still({ punch: +(t > .05) })); assert.ok(!y.ko && !y.ring && y.stats.blocks === 1 && !r.stats.kos, '游泳圈擋掉攻擊') }
  { const W = solo('sunset', 40, { v: 27 }), y = foe(W); run(W, (t, r) => still({ punch: +(r.id === 'me' && t > .05) }), .12); y.u += 12; run(W, still({ punch: 1 }), .4); assert.ok(W.riders[0].stats.miss === 1 && W.riders[0].stun > 0, '揮空自己滑倒') }
  { const W = solo('sunset', 40, {}), y = foe(W, { k: 3, u: W.riders[0].u }); let near = false; for (let u = 0; u < 180 && !near; u++) { W.riders[0].u = y.u = W.base + u; near = !!g.foe(W, W.riders[0]) } assert.ok(near, '水道靠近時踢得到隔壁的人') }
}
// 從上面掉下來會把人壓扁
{ const W = solo('sunset', 40, { y: 2.2, vy: -2, air: true, flew: true }), y = foe(W, { u: W.base + 40.3 }); run(W, still(), .4); assert.ok(y.flat > 0 && W.riders[0].stats.squash === 1, '壓扁') }

// ── 武器：打中人、拿到武器升一級，特技算半級，摔倒降一級；最高級是三顆水球
{ const W = solo(), r = W.riders[0], give = type => { thing(W, null, 2, r.u - W.base + 4, 0); W.items.at(-1).type = type; run(W, still(), .4) }, lv = []; for (let i = 0; i < 4; i++) { give('arm'); lv.push(r.arm) } assert.deepEqual(lv, [2, 3, 4, 5]); assert.equal(r.balls, g.BALLS)
  r.balls = 1; give('arm'); assert.equal(r.balls, g.BALLS, '已經有水球就補滿'); thing(W, 'duck', 2, r.u - W.base + 6); run(W, still(), 1); assert.ok(r.arm === 4 && !r.balls, '撞到障礙降一級'); r.arm = 1; give('pail'); assert.ok(r.arm === 5 && r.balls === g.BALLS, '水球桶直接到頂'); give('ring'); r.safe = 0; thing(W, 'duck', 2, r.u - W.base + 6); run(W, still(), 1); assert.ok(r.arm === 5 && !r.ring, '游泳圈擋住就不降級') }
{ const W = solo('sunset', 40, { arm: 4 }), y = foe(W, { u: W.base + 45, arm: 3 }); run(W, (t, r) => still({ punch: +(r.id === 'me' && t > .05) }), .5); assert.ok(y.ko && y.ko.kind === 'oar' && y.arm === 2 && W.riders[0].arm === 5, '船槳打得比較遠；打中升級，被打降級'); const V = solo('sunset', 40); foe(V, { u: V.base + 45 }); run(V, still(), .1); assert.equal(V.riders[0].foe, null, '空手搆不到') }
// 丟水球：鎖定前面的人才丟得出去；跳起來躲得掉；丟完變回船槳
{ const toss = (dodge, v = 27) => { const W = solo('sunset', 40, { arm: 5, balls: 1, v }), y = foe(W, { u: W.base + 62, v: v - 1 }); let lock = 0; run(W, (t, r) => { lock ||= W.riders[0].lock ? t : 0; return r.id === 'me' ? still({ hop: +(lock && t > lock + .1), dir: 1 }) : still({ pose: 'stand', jump: +(dodge && W.shots.length > 0 && t > W.shots[0].t + W.shots[0].for - .25) }) }, 1.6); return [W.riders[0], y, W] }
  { const [r, y] = toss(false); assert.ok(r.stats.snipes === 1 && r.stats.kos === 1 && y.stats.knocked === 1, '水球丟中'); assert.ok(r.k === 2 && !r.hop, '鎖定時甩手機是丟，不會換水道'); assert.ok(r.arm === 4 && !r.balls, '丟完變回船槳') }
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

// ── 整場：每個世界、四人和五人都跑得完，不會卡住或算出壞數字
const wins = {}, times = []; let seed = 0
if (want('race')) for (let i = 0; i < 30; i++) for (const id of [ALL[i % 5]]) {
  const N = 4 + i % 2, W = race(id, ++seed + 100, Array.from({ length: N }, (_, j) => ({ start: Object.keys(g.STARTS)[(j + i + (i >> 2)) % 2], skill: .3 + j * .15, human: !j }))), o = g.ranking(W.riders)
  for (const r of W.riders) { assert.ok(r.time > 40 && r.time < 110, `${id} ${seed} ${r.id} ${r.start} 完賽 ${r.time}，停在 ${r.u.toFixed(0)}／${W.T.length}`); assert.ok(Object.values(g.spot(W, r).p).every(Number.isFinite)); times.push(r.time) }
  wins[o[0].start] = (wins[o[0].start] || 0) + 1
}
assert.equal(new Set(g.plan()).size, 3); assert.equal(g.plan()[2], 'surprise')
console.log(`${process.argv[2] || '全部'}通過${times.length ? `：${times.length} 人次完賽 ${Math.min(...times).toFixed(1)}–${Math.max(...times).toFixed(1)} 秒` : ''}`)
