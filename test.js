import assert from 'node:assert/strict'
import * as g from './docs/game.js'
import * as T from './docs/tracks.js'
import { race } from './sim.js'

// node test.js 全部跑；加上 track、rule、race 只跑那一部分，可以同時開三個
const want = n => !process.argv[2] || process.argv[2] === n
const still = (o = {}) => ({ steer: 0, jump: 0, hop: 0, shake: 0, shoot: 0, dir: 1, pose: 'sit', target: null, ...o })
// 一條空賽道：把道具和事件清掉，只測一件事
const solo = (id = 'candy', at = 100, extra = {}, seed = 1) => { const W = g.makeStage(id, seed); W.items = []; W.events = []; W.riders = [g.makeRider('me', '我', 'leap', 2, { u: at, v: 27, far: false, ...extra })]; return W }
const run = (W, input, sec) => { for (let i = 0; i < sec * 60; i++) g.tick(W, r => typeof input === 'function' ? input(W.t, r) : input, 1 / 60); return W.riders[0] }
const thing = (W, type, k, u, x = 0) => W.items.push({ id: W.items.length, type, k, u, x, gone: 0, supply: type === null })

// ── 賽道：水道不能互相穿過，而且要上下錯開
if (want('track')) for (const id of [...Object.keys(T.WORLDS), 'surprise']) {
  const t = T.build(id, 5); let tall = 0
  assert.equal(t.sections.filter(s => s.type === 'split').length, 3, '每關三段特技')
  for (const s of t.sections) if (s.stunts) assert.ok(new Set(s.stunts).size === 5, `${id} 每段特技五條都不同造型：${s.stunts}`)
  for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let i = 0; i < t.end; i += 4) for (let j = Math.max(0, i - 90); j < Math.min(t.end, i + 90); j += 4) assert.ok(T.len(T.sub(t.lanes[a].P[i], t.lanes[b].P[j])) > 3.9, `${id} 水道 ${a}、${b} 在 ${i} 穿過彼此`)
  for (const s of t.sections) if (s.type === 'flow') for (let u = s.from + 40; u < s.to - 40; u += 10) { const y = t.lanes.map(l => l.P[u][1]); tall = Math.max(tall, Math.max(...y) - Math.min(...y)) }
  assert.ok(tall > 7, `${id} 並行段高低差 ${tall}`)
  assert.ok(new Set(t.lanes.map(l => Math.round(l.length))).size === 5, '五條水道長度都不同')
}

// 章魚腿：每種世界都從斷口接到最快的水道，中間不能撞到別條水道，也不能有折角
if (want('track')) for (const id of [...Object.keys(T.WORLDS), 'surprise']) for (let seed = 1; seed < 40; seed++) { const W = g.makeStage(id, seed), e = W.events.find(q => q.type === 'octopus'); if (!e) continue; const L = g.legOf(W, e), n = L.top.length - 1
  assert.ok(T.len(T.sub(L.top[0], T.frame(W.T, e.k, e.a).p)) < .5 && T.len(T.sub(L.top[n], T.frame(W.T, W.best, e.a + g.LEG).p)) < 1.2, `${id} ${seed} 腿的頭尾要接上水道`)
  L.F.forEach((f, i) => { if (i) assert.ok(T.dot(f, L.F[i - 1]) > .955, `${id} ${seed} 腿在 ${i} 折角太大`) })
  for (let l = 0; l < 5; l++) if (l !== e.k && l !== W.best) for (let i = 4; i < n - 3; i++) assert.ok(T.len(T.sub(T.add(L.top[i], [0, 1, 0], -L.r(i / n)), W.T.lanes[l].P[Math.round(e.a + i)])) > 1.4, `${id} ${seed} 腿撞到水道 ${l}`) }

if (want('rule')) {
// ── 操控：傾斜到底、一直跳，都不會換水道
for (const steer of [-1, 1]) for (const pose of ['sit', 'stand', 'lie']) for (const start of [20, 100, 160]) {
  const r = run(solo('candy', start), t => still({ steer: Math.sin(t * 9) > -.5 ? steer : -steer, jump: Math.floor(t * 3), pose }), 6)
  assert.equal(r.k, 2, `${pose} 閃躲不該換水道`); assert.equal(r.stats.falls, 0)
}
// 換水道要另外按：依距離成功、掛邊或掉下去
const seen = {}
for (const seed of [2, 3, 4]) for (let u = 60; u < 200; u += 9) for (const pose of ['sit', 'stand']) for (const dir of [-1, 1]) {
  const W = solo('candy', u, {}, seed); run(W, still({ pose }), .05); run(W, still({ hop: 1, dir, pose }), .05)
  const want = W.riders[0].hop.result, r = run(W, still({ hop: 1, dir, pose }), 1.2); seen[want] = 1
  if (want === 'sea') assert.ok(r.sea && r.stats.falls === 1); else assert.equal(r.k, 2 + dir, `${want} 應該換過去`)
}
assert.deepEqual(Object.keys(seen).sort(), ['edge', 'ok', 'sea'], '三種結果都會出現')
{ const r = run(solo(), t => still({ hop: +(t > .1), pose: 'lie' }), 1.5); assert.equal(r.k, 2, '躺平不能換水道') }
{ const a = run(solo(), still(), 8), b = run(solo('candy', 100, { hop: { from: 2, to: -1, dir: 1, t: 0, for: .6, result: 'sea', x: 0, d: 9 } }), still(), 8), lost = (a.u - b.u) / 27; assert.ok(lost > 2.5 && lost < 5.5, `掉下去損失 ${lost.toFixed(1)} 秒`); assert.equal(b.k, 2, '回到原水道') }

// ── 姿勢與障礙
const hits = (type, input, x = 0) => { const W = solo(); thing(W, type, 2, 140, x); return run(W, input, 2.2).stats.hits }
assert.equal(hits('bar', still({ pose: 'lie' })), 0); assert.equal(hits('bar', still()), 1); assert.equal(hits('log', still({ pose: 'lie' })), 1)
assert.equal(hits('log', t => still({ jump: +(t > 1.1) })), 0, '坐著能跳過浮木'); assert.equal(hits('duck', still({ steer: 1 })), 0, '轉彎能閃小鴨'); assert.equal(hits('duck', still()), 1)
{ const W = solo(); thing(W, 'kid', 2, 130); let r = run(W, still(), 2); assert.ok(r.stuck); r = run(W, t => still({ shake: Math.floor(t * 6) }), 1.6); assert.equal(r.stuck, null, '搖手機能甩開') }
{ const W = solo('candy', 100, { ring: true }); thing(W, 'duck', 2, 130); const r = run(W, still(), 2); assert.equal(r.stats.hits, 0); assert.equal(r.ring, false, '游泳圈擋一次') }

// ── 補給：體力越高越快；落後的人比較容易遇到好東西
{ const a = run(solo('candy', 100, { stam: 100 }), still(), 4).u, b = run(solo('candy', 100, { stam: 5 }), still(), 4).u; assert.ok(a > b + 4, '體力影響速度') }
{ const good = behind => { let n = 0; const W = solo(), at = W.riders[0]; for (let i = 0; i < 300; i++) { W.riders = [{ ...at, n: null, stats: { ...at.stats } }, g.makeRider('x', 'x', 'dive', 1, { u: behind ? 400 : 20 })]; W.items = []; thing(W, null, 2, 130); g.tick(W, () => still(), 1 / 60); n += ['surf', 'float', 'energy', 'dog'].includes(W.items[0].type) } return n }; assert.ok(good(true) > good(false) * 1.6, '落後者補給較好') }

// ── 事件：五種都要有效果，預告前撞過人會收到假通知
const event = (type, o = {}, input = still()) => { const W = solo('candy', 480, o); W.events = [{ type, k: 2, fake: 4, u: 600, a: 596, b: type === 'octopus' ? 626 : 615, warn: 520, on: 0, fired: 0, taken: 0 }]; W.log = []; const r = W.riders[0]; let n = 0; for (let i = 0; i < 60 * 8; i++) { g.tick(W, () => typeof input === 'function' ? input(W.t, r) : input, 1 / 60); if (r.events !== n) { n = r.events; W.log.push(r.event) } } return W }
const plain = event('jet', { k: 0 }).riders[0].u
for (const [type, o, pose] of [['octopus'], ['aliens', { ring: true }], ['wave', {}, 'stand'], ['jet']]) { const W = event(type, o, still({ pose })); assert.ok(W.riders[0].u > plain + 8, `${type} 有幫助 ${W.riders[0].u - plain}`); assert.equal(W.riders[0].stats.rides, 1) }
assert.equal(event('pirates').riders[0].stats.falls, 1, '水道斷了會掉'); assert.equal(event('pirates', { k: 0 }).riders[0].stats.falls, 0)
assert.equal(event('jet', { last: .5 }).riders[0].stats.fooled, 1); assert.equal(event('jet').riders[0].stats.fooled, 0)

// ── 漩渦碗：攻擊與抵銷
const fight = (ammo) => { const W = solo('candy', 1600); W.riders[0].k = T.BOWL; W.riders[0].ammo = 'bomb'; W.riders[0].armed = true; W.riders.push(g.makeRider('you', '你', 'dive', 1, { u: 1620, v: 27, k: T.BOWL, ammo, armed: true })); for (let i = 0; i < 100; i++) g.tick(W, r => still(r.id === 'me' ? { shoot: 1 * (W.t > .1), target: 'you' } : {}), 1 / 60); return W.riders[1] }
assert.equal(fight(null).stats.hits, 1); { const y = fight('soap'); assert.equal(y.stats.hits, 0); assert.equal(y.stats.blocks, 1); assert.equal(y.ammo, null) }

}

// ── 整場：每個世界、每種組合都跑得完，不會卡住或算出壞數字
const wins = {}, times = []; let seed = 0
if (want('race')) for (let i = 0; i < 25; i++) for (const id of [[...Object.keys(T.WORLDS), 'surprise'][i % 5]]) {
  const W = race(id, ++seed + 100, [0, 1, 2, 3, 4, 5].map(j => ({ start: Object.keys(g.STARTS)[j % 3], skill: .3 + j * .12 }))), o = g.ranking(W.riders)
  for (const r of W.riders) { assert.ok(r.time > 35 && r.time < 100, `${id} ${r.start} 完賽 ${r.time}`); assert.ok(Object.values(g.spot(W, r).p).every(Number.isFinite)); times.push(r.time) }
  wins[o[0].start] = (wins[o[0].start] || 0) + 1
}
assert.equal(new Set(g.plan()).size, 3); assert.equal(g.plan()[2], 'surprise')
console.log(`${process.argv[2] || '全部'}通過${times.length ? `：${times.length} 人次完賽 ${Math.min(...times).toFixed(1)}–${Math.max(...times).toFixed(1)} 秒` : ''}`)
