// 數值平衡：大量模擬比賽，印出各組合的勝率與時間。用法：node sim.js [場數] [起始種子] [只看哪張表]
import * as g from './docs/game.js'
import { WORLDS } from './docs/tracks.js'
export function race(id, seed, setups, dt = 1 / 40, level = seed % 3) {
  const N = setups.length, W = g.makeStage(id, seed, [], N, level)
  W.riders = setups.map((s, i) => Object.assign(g.makeRider(s.id || `r${i}`, `r${i}`, s.start, (i + seed) % N, g.seat(W, (i + seed) % N)), { set: s, bot: !s.human }))
  for (let i = 0; i < 120; i++) g.hold(W, r => ({ start: r.start, shake: Math.floor(i / 40 * (r.set.shake ?? 2 + 4 * r.set.skill)) }), 1 / 40) // 倒數三秒，技術好的搖得快
  while (W.t < 160 && !W.riders.every(r => r.time)) g.tick(W, r => g.brain(W, r, r.set.skill, r.set.style), dt)
  return W
}
if (process.argv[1].endsWith('sim.js')) {
  const n = +process.argv[2] || 60, s0 = +process.argv[3] || 1, only = process.argv[4], ids = [...Object.keys(WORLDS), 'surprise'], mean = a => a.reduce((x, y) => x + y, 0) / a.length, f = v => v.toFixed(2), four = [0, 1, 2, 3]
  const table = (title, groups) => { console.log(title); for (const [k, v] of Object.entries(groups)) console.log('  ', k.padEnd(9), '平均', f(mean(v.map(x => x[0]))), '秒　勝率', (mean(v.map(x => x[1])) * 100).toFixed(0) + '%', '落後', f(mean(v.map(x => x[2])))) }
  const by = (label, setup, key) => { if (only && !label.includes(only)) return; const out = {}; for (let i = 0; i < n; i++) { const W = race(ids[i % 5], s0 + i, four.map(j => setup(j, i))), o = g.ranking(W.riders); for (const r of W.riders) (out[key(r, W)] ??= []).push([r.time || 160, +(o[0] === r), r.time - o[0].time]) } table(label, out) }
  const S = Object.keys(g.STARTS), mix = (j, i) => S[(j + i + (i >> 2)) % 2]
  by('起始姿勢', (j, i) => ({ start: mix(j, i), skill: .8 }), r => r.start)
  by('集氣', (j, i) => ({ start: mix(j, i), skill: .8, shake: [0, 2, 4, 6][(j + i) % 4] }), r => `每秒${r.set.shake}下`)
  by('滑行姿勢', (j, i) => ({ start: mix(j, i), skill: .8, style: { pose: [undefined, 'sit', 'stand', 'lie'][j] } }), r => r.set.style.pose || '混用')
  by('技術', (j, i) => ({ start: mix(j, i), skill: [.3, .55, .8, 1][j] }), r => 'skill' + r.set.skill)
  by('換水道頻率', (j, i) => ({ start: mix(j, i), skill: .8, style: { hop: [0, 5, 14, 7][j] } }), r => ({ 0: '不換', 5: '常換', 14: '偶爾', 7: '一般' })[r.set.style.hop])
  const T = {}, gap = [], st = {}
  for (let i = 0; i < n; i++) { const W = race(ids[i % 5], s0 + i, four.map(j => ({ start: mix(j, i), skill: .7, human: !j }))), o = g.ranking(W.riders); (T[ids[i % 5]] ??= []).push(o[0].time); gap.push([o.at(-1).time - o[0].time, o[1].time - o[0].time]); for (const r of W.riders) for (const [k, v] of Object.entries(r.stats)) st[k] = (st[k] || 0) + v / n / 4 }
  console.log('冠軍時間', Object.entries(T).map(([k, v]) => k + ' ' + f(mean(v))).join('  ')); console.log('首尾差', f(mean(gap.map(v => v[0]))), '前兩名差', f(mean(gap.map(v => v[1])))); console.log('每人每關', Object.entries(st).map(([k, v]) => k + ' ' + f(v)).join('  '))
}
