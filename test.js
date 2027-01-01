import assert from 'node:assert/strict'
import * as g from './docs/game.js'
import * as T from './docs/tracks.js'
import { race } from './sim.js'
import { makeTilt } from './docs/tilt.js'
import { CAST } from './docs/cast.js'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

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
if (want('track')) for (const id of [...Object.keys(T.WORLDS), 'surprise']) for (let seed = 1; seed < 14; seed++) for (let k = 0; k < 5; k++) { const W = g.makeStage(id, seed, ['octopus']), e = g.place(W, W.events.find(q => q.type === 'octopus'), k); assert.ok(e.to !== k && e.fake !== k); const L = g.legOf(W, e), n = L.top.length - 1
  assert.ok(T.len(T.sub(L.top[0], T.frame(W.T, e.k, e.a).p)) < .5 && T.len(T.sub(L.top[n], T.frame(W.T, e.to, e.a + g.LEG).p)) < 1.2, `${id} ${seed} 腿的頭尾要接上水道`)
  L.F.forEach((f, i) => { if (i) assert.ok(T.dot(f, L.F[i - 1]) > .955, `${id} ${seed} 腿在 ${i} 折角太大`) })
  for (let l = 0; l < 5; l++) if (l !== e.k && l !== e.to) for (let i = 4; i < n - 3; i++) assert.ok(T.len(T.sub(T.add(L.top[i], [0, 1, 0], -L.r(i / n)), W.T.lanes[l].P[Math.round(e.a + i)])) > 1.4, `${id} ${seed} 腿撞到水道 ${l}`) }

if (want('rule')) {
  // 角色檔要和名單對得上，少一個人遊戲就開不起來
  { const b = gunzipSync(readFileSync(new URL('docs/cast.bin', import.meta.url))), head = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0))); assert.deepEqual(head.map(c => c.id), CAST.map(c => c.id)) }
// ── 操控：傾斜到底、一直跳，都不會換水道
for (const steer of [-1, 1]) for (const pose of ['sit', 'stand', 'lie']) for (const start of [20, 100, 160]) {
  const r = run(solo('candy', start), t => still({ steer: Math.sin(t * 9) > -.5 ? steer : -steer, jump: Math.floor(t * 3), pose }), 6)
  assert.equal(r.k, 2, `${pose} 閃躲不該換水道`); assert.equal(r.stats.falls, 0)
}
// 換水道要另外按：依距離成功、掛邊或掉下去
const seen = {}
for (const seed of [2, 3, 4]) for (let u = 60; u < 200; u += 9) for (const pose of ['sit', 'stand']) for (const dir of [-1, 1]) {
  const W = solo('candy', u, {}, seed); run(W, still({ pose }), .05); run(W, still({ hop: 1, dir, pose }), .05)
  const want = W.riders[0].hop?.result || 'far', r = run(W, still({ hop: 1, dir, pose }), 1.2); seen[want] = 1
  if (want === 'far') assert.ok(r.k === 2 && !r.stats.falls, '太遠就留在原地'); else if (want === 'sea') assert.ok(r.sea && r.stats.falls === 1); else assert.equal(r.k, 2 + dir, `${want} 應該換過去`)
}
assert.deepEqual(Object.keys(seen).sort(), ['edge', 'far', 'ok', 'sea'], '四種結果都會出現')
{ const r = run(solo(), t => still({ hop: +(t > .1), pose: 'lie' }), 1.5); assert.equal(r.k, 2, '躺平不能換水道') }
{ const a = run(solo(), still(), 8), b = run(solo('candy', 100, { hop: { from: 2, to: -1, dir: 1, t: 0, for: .6, result: 'sea', x: 0, d: 9 } }), still(), 8), lost = (a.u - b.u) / 27; assert.ok(lost > 2.5 && lost < 5.5, `掉下去損失 ${lost.toFixed(1)} 秒`); assert.equal(b.k, 2, '回到原水道') }

// ── 姿勢與障礙
const hits = (type, input, x = 0) => { const W = solo(); thing(W, type, 2, 140, x); return run(W, input, 2.2).stats.hits }
assert.equal(hits('log', still({ pose: 'lie' })), 1)
assert.equal(hits('log', t => still({ jump: +(t > 1.1) })), 0, '坐著能跳過浮木'); assert.equal(hits('duck', still({ steer: 1 })), 0, '轉彎能閃小鴨'); assert.equal(hits('duck', still()), 1)
assert.equal(hits('duck', still({ steer: -.3 }), .5), 0, '障礙偏右，往左傾一點就閃得過')
// 手機沒有姿勢鍵：不動會躺平，一動就坐起來，跳和換道自動站起來
{ const W = solo(), auto = o => still({ pose: 'auto', ...o }); assert.equal(run(W, auto(), 1.5).pose, 'lie'); assert.equal(run(W, auto({ steer: .5 }), .1).pose, 'sit'); run(W, auto(), 1.5); run(W, auto({ jump: 1 }), .1); assert.ok(W.riders[0].air && W.riders[0].vy > 6, '躺著也能直接跳') }
// 障礙密度：每條水道平均至少隔 80 公尺才一個，而且一定偏一邊
for (const id of [...Object.keys(T.WORLDS), 'surprise']) { const W = g.makeStage(id, 7), bad = W.items.filter(i => !i.supply && i.k < 5); assert.ok(W.T.end * 5 / bad.length > 80, `${id} 障礙太密`); assert.ok(bad.every(i => Math.abs(i.x) >= .4)) }
{ const W = solo(); thing(W, 'kid', 2, 130); let r = run(W, still(), 2); assert.ok(r.stuck); r = run(W, t => still({ shake: Math.floor(t * 6) }), 1.6); assert.equal(r.stuck, null, '搖手機能甩開') }
{ const W = solo('candy', 100, { ring: true }); thing(W, 'duck', 2, 130); const r = run(W, still(), 2); assert.equal(r.stats.hits, 0); assert.equal(r.ring, false, '游泳圈擋一次') }

// ── 補給：體力越高越快；落後的人比較容易遇到好東西
{ const a = run(solo('candy', 100, { stam: 100 }), still(), 4).u, b = run(solo('candy', 100, { stam: 5 }), still(), 4).u; assert.ok(a > b + 4, '體力影響速度') }
{ const good = behind => { let n = 0; const W = solo(), at = W.riders[0]; for (let i = 0; i < 300; i++) { W.riders = [{ ...at, n: null, stats: { ...at.stats } }, g.makeRider('x', 'x', 'dive', 1, { u: behind ? 400 : 20 })]; W.items = []; thing(W, null, 2, 130); g.tick(W, () => still(), 1 / 60); n += ['surf', 'float', 'energy', 'dog'].includes(W.items[0].type) } return n }; assert.ok(good(true) > good(false) * 1.6, '落後者補給較好') }

// ── 事件：五種都要有效果，預告前撞過人會收到假通知
const event = (type, o = {}, input = still()) => { const W = solo('candy', 480, o); W.events = [{ type, k: 2, fake: 4, to: W.best === 2 ? 3 : W.best, u: 600, a: 596, b: type === 'octopus' ? 626 : 615, warn: 520, on: 0, fired: 0, taken: 0 }]; W.log = []; const r = W.riders[0]; let n = 0; for (let i = 0; i < 60 * 8; i++) { g.tick(W, () => typeof input === 'function' ? input(W.t, r) : input, 1 / 60); if (r.events !== n) { n = r.events; W.log.push(r.event) } } return W }
const plain = event('jet', { k: 0 }).riders[0].u
for (const [type, o, pose] of [['octopus'], ['aliens', { ring: true }], ['wave', {}, 'stand'], ['jet']]) { const W = event(type, o, still({ pose })); assert.ok(W.riders[0].u > plain + 8, `${type} 有幫助 ${W.riders[0].u - plain}`); assert.equal(W.riders[0].stats.rides, 1) }
assert.equal(event('pirates').riders[0].stats.falls, 1, '水道斷了會掉'); assert.equal(event('pirates', { k: 0 }).riders[0].stats.falls, 0)
assert.equal(event('jet', { last: .5 }).riders[0].stats.fooled, 1); assert.equal(event('jet').riders[0].stats.fooled, 0)

// 前面的電腦選手不會先觸發；真人到了才在他那條水道開演
{ const W = g.makeStage('candy', 3), e = W.events[0], bot = g.makeRider('b', 'b', 'dive', 1, { u: e.warn + 40, v: 27, bot: true }), me = g.makeRider('me', '我', 'dive', 3, { u: e.warn - 60, v: 27 }); W.items = []; W.riders = [me, bot]; let on = 0; for (let i = 0; i < 60 * 14; i++) { g.tick(W, () => still(), 1 / 60); if (me.u < e.warn - 1) assert.equal(e.on, 0); if (e.on && !on) { on = 1; assert.equal(e.k, 3) } } assert.ok(e.fired && e.done, '事件有演') }

// ── 漩渦碗：攻擊與抵銷
const fight = (ammo) => { const W = solo('candy', 1600); W.riders[0].k = T.BOWL; W.riders[0].ammo = 'bomb'; W.riders[0].armed = true; W.riders.push(g.makeRider('you', '你', 'dive', 1, { u: 1620, v: 27, k: T.BOWL, ammo, armed: true })); for (let i = 0; i < 100; i++) g.tick(W, r => still(r.id === 'me' ? { shoot: 1 * (W.t > .1), target: 'you' } : {}), 1 / 60); return W.riders[1] }
assert.equal(fight(null).stats.hits, 1); { const y = fight('soap'); assert.equal(y.stats.hits, 0); assert.equal(y.stats.blocks, 1); assert.equal(y.ammo, null) }
{ const W = solo('candy', 1600, { k: T.BOWL, ammo: 'bomb', armed: true }); W.riders.push(g.makeRider('a', 'a', 'dive', 1, { u: 1660, v: 27, k: T.BOWL, armed: true }), g.makeRider('b', 'b', 'dive', 1, { u: 1620, v: 27, k: T.BOWL, armed: true })); run(W, (t, r) => still({ hop: +(r.id === 'me' && t > .1) }), .3); assert.equal(W.shots[0]?.to, 'b', '翻一下丟給前一名') }

// ── 手勢：模擬兩種手機的感測器，直拿、橫拿、不同角度
const phone = ({ ios, turn = 0, hold = 50, gyro = true, linear = true }, moves) => { // moves：[秒, 左右度, 前後度]，依序轉到那個角度
  const read = makeTilt(), out = [], rad = Math.PI / 180, dt = 1 / 60; let a = 0, b = hold, last
  for (const [sec, A, B] of [[.5, 0, 0], ...moves]) { const a0 = a, b0 = b, n = Math.max(1, Math.round(sec / dt)); for (let i = 1; i <= n; i++) {
    const e = T.smooth(i / n), pa = a, pb = b; a = a0 + (A - a0) * e; b = b0 + (hold + B - b0) * e
    const up = [-Math.sin(a * rad), Math.cos(a * rad) * Math.sin(b * rad), Math.cos(a * rad) * Math.cos(b * rad)], w = [(b - pb) / dt, (a - pa) / dt * Math.cos(b * rad), -(a - pa) / dt * Math.sin(b * rad)] // 左右翻＝繞水平朝前的軸轉
    const c = Math.cos(turn), s = Math.sin(turn), dev = v => [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]], g9 = dev(up).map(v => v * 9.8 * (ios ? -1 : 1)), W = dev(w), v = x => ({ x: x[0], y: x[1], z: x[2] })
    last = read({ acc: linear ? v([.3, .2, .1]) : null, all: v(linear ? g9.map((q, j) => q + [.3, .2, .1][j]) : g9), rate: gyro ? { alpha: W[0], beta: W[1], gamma: W[2] } : null, turn, dt }); if (last.move) out.push(last.move)
  } } return [out.join(), last.roll] }
for (const ios of [false, true]) for (const turn of [0, Math.PI / 2, -Math.PI / 2]) for (const hold of [25, 50, 72]) for (const [gyro, linear] of [[true, true], [false, true]]) {
  const p = (...m) => phone({ ios, turn, hold, gyro, linear }, m), why = `${ios ? 'iPhone' : 'Android'} ${turn.toFixed(1)} ${hold} ${gyro}`
  assert.equal(p([.14, 38, 0], [.1, 38, 0], [.16, 0, 0], [.6, 0, 0])[0], 'right', `${why} 右翻再翻回來只算一次`); assert.equal(p([.14, -38, 0], [.16, 0, 0], [.6, 0, 0])[0], 'left', why)
  assert.equal(p([.14, 0, 32], [.18, 0, 0], [.6, 0, 0])[0], 'up', `${why} 往上翻`); assert.equal(p([.2, 0, -25], [.3, 0, -25])[0], '', `${why} 往下不算`)
  const slow = p([.3, 24, 0], [.3, 24, 0], [.5, -24, 0], [.4, -24, 0], [.3, 0, 0], [.4, 0, 0]); assert.equal(slow[0], '', `${why} 傾斜閃躲不會變成換道`)
  const [none, roll] = p([.4, 20, 0], [.5, 20, 0]); assert.equal(none, ''); assert.ok(Math.abs(roll - 20) < 2, `${why} 角度 ${roll}`)
  assert.equal(p([.5, 30, 0], [.5, 30, 0], [.14, -2, 0], [.5, -2, 0])[0], '', `${why} 快速回正不算`)
  assert.equal(p([.14, 38, 0], [.16, 0, 0], [.35, 0, 0], [.14, 38, 0], [.16, 0, 0], [.5, 0, 0])[0], 'right,right', `${why} 連翻兩次`)
}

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
