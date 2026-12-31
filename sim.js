// 數值平衡：大量模擬比賽，印出各組合的勝率與時間。用法：node sim.js [場數] [起始種子]
import * as g from './docs/game.js'
import { WORLDS } from './docs/tracks.js'
export function race(id, seed, setups, dt = 1 / 40) {
  const W = g.makeStage(id, seed)
  W.riders = setups.map((s, i) => Object.assign(g.makeRider(s.id || `r${i}`, `r${i}`, s.start, (i + seed) % 6), { set: s }))
  while (W.t < 140 && !W.riders.every(r => r.time)) g.tick(W, r => g.brain(W, r, r.set.skill, r.set.style), dt)
  return W
}
if (process.argv[1].endsWith('sim.js')) {
  const n = +process.argv[2] || 60, s0 = +process.argv[3] || 1, only = process.argv[4], ids = [...Object.keys(WORLDS), 'surprise'], mean = a => a.reduce((x, y) => x + y, 0) / a.length, f = v => v.toFixed(2)
  const table = (title, groups) => { console.log(title); for (const [k, v] of Object.entries(groups)) console.log('  ', k.padEnd(9), '平均', f(mean(v.map(x => x[0]))), '秒　勝率', (mean(v.map(x => x[1])) * 100).toFixed(0) + '%', '落後', f(mean(v.map(x => x[2])))) }
  const by = (label, setups, key) => { if (only && !label.includes(only)) return; const out = {}; for (let i = 0; i < n; i++) { const W = race(ids[i % 5], s0 + i, setups), o = g.ranking(W.riders); for (const r of W.riders) (out[key(r, W)] ??= []).push([r.time || 140, +(o[0] === r), r.time - o[0].time]) } table(label, out) }
  const S = Object.keys(g.STARTS), mixS = i => S[i % 3]
  by('起始姿勢', [0, 1, 2, 3, 4, 5].map(i => ({ start: mixS(i), skill: .8 })), r => r.start)
  by('滑行姿勢', [0, 1, 2, 3, 4, 5].map(i => ({ start: mixS(i), skill: .8, style: { pose: [undefined, 'sit', 'stand', 'lie', undefined, 'stand'][i] } })), r => r.set.style.pose || '混用')
  by('技術', [0, 1, 2, 3, 4, 5].map(i => ({ start: mixS(i), skill: [.3, .45, .6, .75, .9, 1][i] })), r => 'skill' + r.set.skill)
  by('換水道頻率', [0, 1, 2, 3, 4, 5].map(i => ({ start: mixS(i), skill: .8, style: { hop: [0, 5, 14][(i + (i > 2)) % 3] } })), r => ({ 0: '不換', 5: '常換', 14: '偶爾' })[r.set.style.hop])
  const T = {}, gap = [], ev = {}, st = {}
  for (let i = 0; i < n; i++) { const W = race(ids[i % 5], s0 + i, [0, 1, 2, 3, 4, 5].map(i => ({ start: mixS(i), skill: .7 }))), o = g.ranking(W.riders); (T[ids[i % 5]] ??= []).push(o[0].time); gap.push(o.at(-1).time - o[0].time, o[1].time - o[0].time); for (const r of W.riders) for (const [k, v] of Object.entries(r.stats)) if (k !== 'lanes') st[k] = (st[k] || 0) + v / n / 6 }
  console.log('冠軍時間', Object.entries(T).map(([k, v]) => k + ' ' + f(mean(v))).join('  ')); console.log('首尾差', f(mean(gap.filter((_, i) => !(i % 2)))), '前兩名差', f(mean(gap.filter((_, i) => i % 2)))); console.log('每人每關', Object.entries(st).map(([k, v]) => k + ' ' + f(v)).join('  '))
}
