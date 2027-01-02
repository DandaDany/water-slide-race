// 純遊戲規則，不碰畫面，node test.js 可以直接跑。距離單位公尺，時間單位秒。
import { build, frame, sectionAt, skyAt, bed, add, sub, len, mix, unit, cross, smooth, clamp, rng, mergeAt, curlAt, onWall, HUB, GAP, WORLDS } from './tracks.js'
export { clamp }
const { abs, max, min, hypot, PI, sin, floor, round, sign } = Math
export const BASE = 26, RIDE = 1.45, G = 15, LIFT = 29, STAGES = 3
/** 整場的快慢。1 是原速；只改這裡，跳躍距離和斷口都不用重算 */
export const SPEED = .84
/** 畫面上的時速。到 100 攻擊就會把人打飛出水道 */
export const kmh = v => v * 3.6 * SPEED, FLY = 100 / 3.6 / SPEED
/** 幾個人比賽就有幾條水道；真人不夠就由電腦補滿 */
export const racers = humans => max(4, humans + 1)
export const POINTS = [10, 7, 5, 3, 2]
export const COLORS = [['紅', '#ff5a4d'], ['黃', '#ffc21a'], ['綠', '#2fcf7f'], ['藍', '#2fa8ff'], ['紫', '#a06bff']]

export const POSES = {
  lie: { name: '躺平', steer: .45, jump: 0, hop: 0, reach: .7 }, // 衝刺時的姿勢：不好轉彎，也不能跳
  sit: { name: '坐姿', steer: 1, jump: 6.6, hop: 7.2, reach: .85 },
  stand: { name: '站姿', steer: 1.3, jump: 8.8, hop: 8.8, reach: .95 },
}
/** 衝刺：手機放平就躺下來衝，燒體力。use 每秒燒多少，back 每秒自己回多少，min 是燒光後至少要回到多少才能再衝 */
export const DASH = { speed: 1.2, use: 26, back: 4.5, min: 12 }
/** 起跳：手機直拿是站，平放是躺。站的先進水道；躺的要爬起來助跑，但衝得更快。back 離滑水口幾公尺，rise／run／fly 各幾秒，v 是入水速度，plus 是氣集滿再加多少，to 是落水點 */
export const STARTS = {
  stand: { name: '站', back: .4, off: .5, rise: .2, run: 0, fly: .62, v: 25, plus: 17, to: 7 },
  lie: { name: '躺', back: 1.25, off: 3.3, rise: .45, run: .5, fly: .6, v: 37, plus: 21, to: 11 },
}
export const DIVE = 1.25 // 衝出終點後，飛多久落進池子
/** 武器五級：打中人或拿到武器升一級，特技和完美起跳各算半級，摔倒降一級。reach 打多遠，ko 對方躺幾秒，cool 隔多久能再出手 */
export const ARMS = [null, { id: 'fist', name: '空手', reach: 1, ko: 1.6, cool: 1.5 }, { id: 'flip', name: '藍白拖', reach: 1.15, ko: 1.8, cool: 1.3 }, { id: 'tuna', name: '凍鮪魚', reach: 1.35, ko: 2.1, cool: 1.2 }, { id: 'oar', name: '船槳', reach: 1.7, ko: 2.2, cool: .9 }, { id: 'ball', name: '水球', reach: 1.2, ko: 2, cool: .8 }]
export const BALLS = 3, TOP = ARMS.length - 1 // 最高級是水球，可以丟前面的人；丟完變回船槳
// 路邊的人遞的道具，五種五個顏色，看旗子就知道。w 是領先和墊底的人遇到的機會
export const SUPPLY = {
  arm: { name: '武器', color: '#ff3b30', tip: '升一級', w: [32, 30] }, energy: { name: '體力', color: '#25d366', tip: '補滿，可以衝刺', w: [34, 22] }, surf: { name: '衝浪板', color: '#1e90ff', tip: '馬上加速', plus: 12, for: 3, w: [18, 24] },
  ring: { name: '游泳圈', color: '#ffffff', tip: '擋一次，不會摔倒', w: [13, 10] }, pail: { name: '水球桶', color: '#ffc21a', tip: '直接拿到三顆水球', w: [3, 14] },
}
/** 水道上的黃色箭頭：滑過去就被水柱推一把。放在彎道內側、飛起來之前、特技入口前 */
export const RUSH = { plus: 11, for: 1.3, r: 1.05 }
export const TRAP = '#15161c' // 黑旗子的人遞的是保齡球，不要拿
// 障礙：r 是中心離多近才算碰到，h 是跳多高才過得去（9 表示跳不過，只能閃）
export const HAZARD = {
  duck: { name: '小鴨', r: .68, h: .8 }, log: { name: '浮木', r: 1.1, h: .8 }, kid: { name: '小孩', r: 1.1, h: 1.3 }, tube: { name: '亂漂的游泳圈', r: .66, h: .9 },
  crab: { name: '橫著走的螃蟹', r: .8, h: .9 }, diver: { name: '假扮小鴨的潛水員', r: .62, h: 9 }, uncle: { name: '洗澡的阿伯', r: 1.95, h: 1.15 }, puffer: { name: '河豚', r: .68, h: .8 },
  capy: { name: '水豚', r: .9, h: 1.2 }, seal: { name: '睡著的海豹', r: 2.3, h: 9 }, plug: { name: '卡住的大泳圈', r: 2.7, h: 9 },
}
/** 螃蟹會橫著走，其他障礙不動 */
export const hazardX = (it, t) => it.type === 'crab' ? it.x + it.w * sin(t * 1.25 + it.id) : it.x
// 每種事件有三種結局：第一關都是第一種，之後才會亂來
export const EVENTS = {
  octopus: { name: '章魚來了', icon: '🐙', good: true, tip: '滑上牠的腿', ends: ['腿橋', '擊掌', '抓錯人'] },
  pirates: { name: '海盜開砲', icon: '🏴‍☠️', good: false, tip: '快換水道', ends: ['打斷水道', '射出海盜', '射出熱狗'] },
  aliens: { name: '外星人降臨', icon: '🛸', good: true, tip: '撿游泳圈', ends: ['上空中水道', '跟前面的人對調', '變巨人'] },
  wave: { name: '人造浪', icon: '🌊', good: true, tip: '去衝浪', ends: ['衝浪', '噴上天', '浪裡有水豚'] },
  jet: { name: '空投水上摩托車', icon: '🪂', good: true, tip: '搶摩托車', ends: ['摩托車', '投錯成保齡球', '水豚已經坐在上面'] },
}

/** 排出三關：前兩關輪流用四個世界，最後一關固定是驚喜關，分數加倍 */
export function plan(rand = Math.random, last = []) {
  const all = Object.keys(WORLDS).sort(() => rand() - .5).sort((a, b) => last.includes(a) - last.includes(b))
  return [all[0], all[1], 'surprise']
}

/** 事件放在水道 k；章魚腿搭到 k 以外最快的那條 */
export function place(W, e, k) { const f = W.T.lanes.map((l, i) => i === k ? -1 : l.flow); return Object.assign(e, { k, to: f.indexOf(max(...f)), fake: (k + 1 + floor(W.R(W.T.n - 1))) % W.T.n, leg: null }) }
const SMALL = ['duck', 'crab', 'puffer', 'diver'], CAST_OF = { candy: ['crab', 'log'], sunset: ['puffer', 'log'], sky: ['duck', 'uncle'], ocean: ['diver', 'puffer'] } // 每個世界的兩種招牌障礙
/** 前面這段水道是什麼形狀：crest 人會飛起來的地方、out 彎道外側在哪邊（-1 左、1 右） */
export function shapeOf(T, k, a, b) {
  let crest = 0, bend = 0; for (let u = a; u < b; u++) { const F = frame(T, k, u); if (!crest && -30 * 30 * F.kn - G * max(F.n[1], .4) > 2.5) crest = u; bend += F.kr / (b - a) }
  return { crest, out: crest || abs(bend) < .011 ? 0 : -sign(bend) }
}
/** deck 指定這一關先用哪幾種事件，沒指定就隨機；level 是第幾關（0 起），越後面越會騙人 */
export function makeStage(id, seed, deck = [], N = 4, level = 0) {
  const T = build(id, seed, N), R = rng(seed * 31 + 7), items = [], off = () => (R() < .5 ? -1 : 1) * R(.4, 1) // 障礙偏一邊，另一邊一定過得去
  const put = (type, k, u, x = 0, o) => items.push({ id: items.length, type, k, u, x, gone: 0, supply: type === null, ...o })
  const lend = (k, u, side, x = 1.25) => put(null, k, u, side * x, { side }), side = () => R() < .5 ? -1 : 1 // 水道旁有人拿著道具，要靠過去拿
  const rush = (k, u, x = 0, o) => put(null, k, u, x, { type: 'rush', always: 'rush', ...o })
  // ── 一段水道的編排。學瑪利歐賽車：一關只用兩種招牌障礙，先單獨出現一次讓人看懂，再排成隊形，最後混在一起；
  // 每一句都是「有人遞道具 → 一組障礙 → 加速水流 → 喘口氣」，位置看水道的形狀決定
  const sign2 = id === 'surprise' ? [...SMALL].sort(() => R() - .5).slice(0, 1).concat(R() < .5 ? 'log' : 'uncle') : CAST_OF[T.look], [A, B] = sign2
  let flowNo = 0
  const one = (type, k, u, x, o) => put(type, k, u, x, type === 'crab' ? { w: o?.w ?? 1.15, ...o } : o)
  function verse(S, k, n) {
    let u = S.from + (S.from ? 26 : 76) + (k % 2) * 9 + R(8), i = 0; const end = S.to - 24
    while (u < end) {
      if (inTube(k, u, 30)) { u += 12; continue }
      const at = shapeOf(T, k, u + 22, u + 62), s = at.out || side(), last = n + i > 2, bar = B === 'log' || B === 'uncle'; let v = u + 24 // at.out：彎道外側，人會被甩過去的那一邊
      lend(k, u, -s)
      if (at.crest) { // 前面會飛起來：加速衝上去，從一整排頭上飛過
        rush(k, at.crest - 15); for (const x of [-1.15, 0, 1.15]) one('duck', k, at.crest + 7, x, { row: true }); v = at.crest + 30
      } else if (at.out) { // 彎道：障礙排在外側，貼著內側過就吃得到加速
        const m = last ? 3 : 2; for (let j = 0; j < m; j++) one(last && j === 1 && !bar ? B : A, k, v + j * 9, s * .95, { w: .35, way: -s }); rush(k, v + (m - 1) * 4.5, -s * .9); v += m * 9 + 8; if (bar && n + i && v < end) { one(B, k, v, 0, { r: 2, row: true }); v += 12 } // 出彎接一個要跳過去的
      } else { // 直線：單一 → 左右穿梭 → 一道牆只留一個洞 → 要跳過去的
        const kind = (n + i + k) % 3
        if (!n && !i) one(A, k, v, s * .6, { way: -s })
        else if (!i) one('kid', k, v, s * .85, { way: -s }) // 每段開頭有個小孩在玩水，撞到會被抱住
        else if (kind === 0) { for (let j = 0; j < (last ? 3 : 2); j++) one(j % 2 ? bar ? A : B : A, k, v + j * 17, (j % 2 ? -s : s) * .62, { way: j % 2 ? s : -s, w: .5 }); v += last ? 34 : 17 }
        else if (kind === 1 || !bar) { one(SMALL.includes(A) && A !== 'crab' ? A : 'duck', k, v, s * 1.2, { way: -s }); one(SMALL.includes(A) && A !== 'crab' ? A : 'duck', k, v, 0, { way: -s }); if (last) { one('duck', k, v + 22, -s * 1.2, { way: s }); one('duck', k, v + 22, 0, { way: s }); v += 22 } }
        else one(B, k, v, 0, { r: 2, row: true })
        rush(k, v + 16, n + i ? -s * .7 : 0); v += 24
      }
      u = v + R(16, 26); i++
    }
  }
  const inTube = (k, u, pad = 0) => T.tubes[k]?.some(([a, b]) => u > a - pad && u < b + pad)
  for (const S of T.sections) {
    if (S.type === 'merge') { // 合流區
      const L = S.to - S.from, u = q => S.from + L * q, rim = q => S.at(u(q)).h - 1.05
      if (S.kind === 'pipe') { // 大圓管：地上是障礙，天花板是好道具
        const Q = S.wide / PI; for (const [q, type] of [[.42, 'seal'], [.72, 'plug']]) put(type, HUB, u(q), R(-.5, .5) * Q); for (const q of [.55, .82]) for (const s of [-1, 1]) put(null, HUB, u(q), s * R(2.1, 2.85) * Q); rush(HUB, u(.3), 0, { r: 1.5 }); rush(HUB, u(.63), (R() < .5 ? -1 : 1) * 1.3 * Q)
      } else { for (const q of S.kind === 'last' ? [.5] : [.3, .58, .8]) for (const s of [-1, 1]) lend(HUB, u(q + s * .03), s, rim(q)); for (const q of S.kind === 'last' ? [.26, .66, .86] : [.2, .44, .69]) rush(HUB, u(q), 0, { r: 1.5 }); // 加速水流只有中間一條，大家都會擠過來
        put(S.kind === 'last' ? 'uncle' : 'capy', HUB, u(.53), R(-1.2, 1.2), { r: S.kind === 'last' ? 1.2 : 1 }); put('crab', HUB, u(S.kind === 'last' ? .76 : .88), 0, { w: 2.6 }) }
      continue
    }
    for (let k = 0; k < N; k++) {
      if (S.type === 'flow') verse(S, k, flowNo)
      else {
        // 特技段不放障礙，只有人遞東西；入口前有加速水流。另外標出「完美起跳」的位置
        const m = S.marks[k], first = m.loop || m.fall || m.gap || m.cork || m.jet
        S.kicks ??= []; S.kicks[k] = round(first ? first[0] : S.from + (S.to - S.from) * .12)
        const calm = u => abs(frame(T, k, u).down) < .3 && !T.lanes[k].tag[floor(u)] && !inTube(k, u, 6)
        if (calm(S.kicks[k] - 13)) rush(k, S.kicks[k] - 13)
        for (let u = S.from + 20, n = k; u < S.to - 8; u += R(34, 46)) if (calm(u) && abs(u - S.kicks[k]) > 14) n++ % 2 ? rush(k, u, side() * .6) : lend(k, u, side())
      }
    }
    if (S.type === 'flow') flowNo++
  }
  // 隧道裡：底下睡著海豹或卡著大泳圈，要轉上去；道具都在天花板附近
  T.tubes.forEach((q, k) => q.forEach(([a, b]) => { let n = floor(R(2)); for (let u = a + 26; u < b - 12; u += R(29, 34)) { if (n++ % 2) { const s = side(); put(null, k, u, s * R(1.9, 2.8) * 2.35); rush(k, u - 13, s * 1.1 * 2.35) } else put(R() < .5 ? 'seal' : 'plug', k, u, R(-.35, .35) * 2.35, { r: 1.7 }) } }))
  // 事件放在第 2 段以後的並行段尾巴
  const flows = T.sections.filter(s => s.type === 'flow').slice(1), kinds = [...new Set([...deck, ...Object.keys(EVENTS).sort(() => R() - .5)])], best = T.lanes.reduce((b, l, k) => l.flow > T.lanes[b].flow ? k : b, 0)
  const W = { T, items, best, level, riders: [], shots: [], t: 0, R, slow: null, joke: level ? T.sections.filter(s => s.type === 'flow')[2].from + 34 : 0 } // joke：假的終點
  W.events = [0, 1].map(i => {
    const s = flows.splice(floor(R(flows.length)), 1)[0], type = kinds[i], arm = type === 'octopus', u = s.to - 74, end = level ? floor(R(3)) : 0
    return place(W, { type, u, end, warn: u - 158, pick: true, on: 0, fired: 0, taken: 0, ...(!end && (arm || type === 'pirates')) && { a: u - 4, b: u + (arm ? 26 : 15) } }, floor(R(N))) // a–b 是會斷掉的路段
  }).sort((a, b) => a.u - b.u)
  for (const e of W.events) { // 事件會落在哪條水道，要等真人到了才決定，所以每條都清空
    const ufo = e.type === 'aliens'
    for (let i = items.length; i--;) { const q = items[i]; if (q.k < HUB && q.u > e.u - (q.supply ? ufo ? 52 : 21 : 75) && q.u < e.u + 31) items.splice(i, 1) }
    if (ufo && !e.end) for (let k = 0; k < N; k++) { const s = side(); items.push({ id: 900 + k, type: 'ring', k, u: e.u - 36, x: s * 1.1, side: s, gone: 0, supply: true, always: 'ring' }) } // 外星人只收有游泳圈的人，所以路上一定有人給
  }
  return W
}

/** 章魚腿：從斷口拱起來，跨過中間的水道，搭到最快的那條。top 是腿背中線，選手直接滑在上面 */
export const LEG = 58
export function legOf(W, e) {
  if (e.leg) return e.leg
  const { T } = W, best = e.to, N = LEG, P = [], up = [0, 1, 0]; let h = []
  for (let i = 0; i <= N; i++) {
    const q = i / N, u = e.a + q * LEG, p = mix(frame(T, e.k, u).p, frame(T, best, u).p, smooth(q)); let y = 2.6 * sin(PI * q)
    for (let l = 0; l < T.n; l++) { if (l === e.k) continue; const c = frame(T, l, u).p, d = hypot(p[0] - c[0], p[2] - c[2]); if (l === best ? d > 1.4 && d < 3.8 : d < 4.6) y = max(y, c[1] + (l === best ? 2 : 4.4) - p[1]) }
    P.push(p); h.push(y)
  }
  const near = f => h.map((_, i) => f(h.slice(max(0, i - 5), i + 6))); h = near(a => max(...a)); for (let i = 0; i < 2; i++) h = near(a => a.reduce((x, y) => x + y, 0) / a.length) // 取附近最高再抹平，才不會有折角
  let top = P.map((p, i) => add(p, up, h[i] * smooth(i / 9) * smooth((N - i) / 8) + 1.05 * smooth(i / 9)))
  for (let k = 0; k < 60; k++) top = top.map((p, i) => !i || i === N ? p : mix(p, mix(top[i - 1], top[i + 1], .5), .6)) // 頭尾不動，中間磨圓
  const F = top.map((_, i) => unit(sub(top[min(N, i + 1)], top[max(0, i - 1)])))
  const n = F.map((f, i) => { const w = mix(mix(frame(T, e.k, e.a + i).n, up, smooth(i / 10)), frame(T, best, e.a + i).n, smooth((i - N + 8) / 8)), d = w[0] * f[0] + w[1] * f[1] + w[2] * f[2]; return unit(add(w, f, -d)) })
  return e.leg = { top, F, n, long: top.reduce((a, p, i) => a + (i ? len(sub(p, top[i - 1])) : 0), 0), r: q => 1.5 - q }
}
/** 腿上 q（0–1）、橫向 x、離表面 y 的位置。腿背是圓的，偏一邊人就跟著斜 */
export function legSpot(L, q, x = 0, y = 0) {
  const g = clamp(q, 0, 1) * (L.top.length - 1), i = min(L.top.length - 2, floor(g)), t = g - i, f = unit(mix(L.F[i], L.F[i + 1], t)), n = unit(mix(L.n[i], L.n[i + 1], t)), r = cross(f, n), R = L.r(q), a = x / R, c = Math.cos(a), s = sin(a)
  const out = add(n.map(v => v * c), r, s); return { p: add(add(mix(L.top[i], L.top[i + 1], t), n, -R), out, R + y), f, n: out, r: cross(f, out), q }
}

export function makeRider(id, name, start, i, extra) {
  const S = STARTS[start] ? start : 'stand', wait = extra?.u === undefined // 測試會直接放在半路，就不用起跳
  return {
    id, name, start: S, power: 0, launch: wait ? { at: null, s: STARTS[S].back, pump: 0 } : null, k: i, x: 0, vx: 0, u: 0, v: wait ? 0 : 27, y: 0, vy: 0, air: false, pose: 'sit', steer: 0,
    stam: 70, dash: false, arm: 1, xp: 0, balls: 0, armed: -9, lost: -9, lock: null, rest: 0, trick: null, tricks: 0, left: 0, ring: false, gear: null, plus: 0, plusTo: 0,
    stun: 0, safe: 0, hang: 0, hop: null, sea: null, carry: null, stuck: null, toss: -9, kicked: -1, alert: null, last: -99,
    atk: null, cool: 0, mute: 0, clash: 0, ko: null, flat: 0, foe: null, mercy: 0, capy: null, pal: false, big: 0, heavy: 0, look2: {}, // look2：身體變化到幾秒為止
    n: null, want: 0, time: 0, event: '', buzz: '', events: 0,
    stats: { falls: 0, hops: 0, bumps: 0, bumped: 0, food: 0, top: 0, hits: 0, stuck: 0, fooled: 0, kicks: 0, blocks: 0, rides: 0, air: 0, kos: 0, knocked: 0, capy: 0, squash: 0, miss: 0, tricks: 0, flops: 0, snipes: 0 }, ...extra,
  }
}
export const say = (r, buzz) => { r.buzz = buzz; r.events++ }
/** 比賽中只有這兩個會跳字，其他用動作、震動和聲音表達 */
export const SHOUT = { aimed: '⚠️', joke: '騙你的！' }
export const ranking = riders => [...riders].sort((a, b) => (a.time || 1e9) - (b.time || 1e9) || b.u - a.u)

/** 預測往 dir 跳會怎樣：ok 成功、edge 掛在邊緣、sea 掉下去、far 遠到不用試，留在原地 */
export function aim(W, r, dir) {
  const { T } = W, P = POSES[r.auto ? 'stand' : r.pose], to = r.k + dir, u = r.u + r.v * .75
  if (r.k >= HUB || mergeAt(T, r.u + r.v * .95) || curlAt(T, r.k, r.u) || curlAt(T, r.k, u)) return null // 合流區和隧道裡不用換水道
  if (to < 0 || to >= T.n) return { to: -1, d: 99, reach: 0, result: 'far' }
  const b = frame(T, to, u).p, c = frame(T, r.k, u).p
  // 看水平距離；目標較低可以跳更遠，較高就難
  const drop = c[1] - b[1], d = hypot(b[0] - c[0], b[2] - c[2]), reach = P.hop * (1 + .12 * (r.v - BASE) / BASE) + (drop > 0 ? min(2.4, drop * .45) : max(-6, drop * .6))
  return { to, d, reach, drop, result: !P.hop ? 'lie' : d <= reach ? 'ok' : d <= reach * 1.17 ? 'edge' : d <= reach * 1.5 ? 'sea' : 'far' }
}
const boost = (r, plus, sec, t) => { r.plus = max(plus, r.plusTo > t ? r.plus : 0); r.plusTo = max(r.plusTo, t + sec) }
/** 武器加 n 級，不滿一級的先存在 xp。已經有水球就補水球 */
function arm(W, r, n = 1) { r.xp += n; const up = floor(r.xp); if (!up) return; r.xp -= up; if (r.arm === TOP) r.balls = BALLS; else if ((r.arm = min(TOP, r.arm + up)) === TOP) r.balls = BALLS; if (r.arm === TOP) r.xp = 0; r.armed = W.t }
/** 摔倒：武器降一級 */
function disarm(W, r) { r.trick = r.lock = null; r.tricks = r.balls = r.xp = 0; if (r.arm > 1) { r.arm--; r.lost = W.t } }
/** 游泳圈或背上的水豚可以擋一次 */
const guard = r => r.ring ? !(r.ring = false) : r.pal ? !(r.pal = false) : false
const hurt = (W, r, sec, keep) => { r.v *= keep; r.stun = W.t + sec; r.safe = W.t + sec + 1.6; r.plusTo = r.gear ? r.plusTo : 0; r.stats.hits++; disarm(W, r) }
/** 離開水道：v 有給就是被打飛的拋物線，沒給就是直直掉下去。最後由海鷗叼回來 */
function fall(W, r, back = r.u, k = r.k, v = null) { r.sea = { t: W.t, k, u: back, from: spot(W, r).p, v, for: v ? 3 : 2.5 }; r.v = 0; r.air = r.flew = false; r.y = r.vy = 0; r.hop = r.carry = r.gear = r.stuck = r.atk = r.ko = r.capy = null; r.plusTo = 0; r.stats.falls++; disarm(W, r); say(r, v ? 'launch' : 'sea') }
/** 抱住水豚：這幾秒鏡頭都是牠的臉，之後牠會跟著你，幫你擋一次 */
export const HUG = 4.6
const hug = (W, r) => { r.capy = { t: W.t, end: W.t + HUG }; r.safe = W.t + HUG + .4; r.stats.capy++; r.stuck = null; say(r, 'capy') }

// ───────── 起跳 ─────────
/** 滑水口後面的平台：往後 s 公尺、離甲板 y 公尺 */
export function padAt(T, k, s = 0, y = 0) { const F = frame(T, k, 0), f = unit([F.f[0], 0, F.f[2]]); return { p: add(add(F.p, f, -s), [0, 1, 0], .12 + y), f, n: [0, 1, 0], r: cross(f, [0, 1, 0]) } }
/** 起跑前抓著橫桿：站和躺可以一直換。開始倒數（on）後，每搖一下手機多一點氣，停下來會慢慢漏掉 */
export function hold(W, inputs, dt, on = true) {
  for (const r of W.riders) {
    const i = inputs(r), L = r.launch, now = i.shake || 0, n = on ? clamp(now - (L.n ?? now), 0, 3) : 0; L.n = now; if (STARTS[i.start]) r.start = i.start
    r.power = clamp(r.power + n * .075 - .1 * dt, 0, 1); L.pump = n ? 1 : max(0, L.pump - 5 * dt); L.s += (STARTS[r.start].back - L.s) * min(1, 10 * dt); if (n) say(r, 'pump')
  }
}
/** 起跳演到哪：rise 站的往下蹲、躺的撐起來；run 助跑；jump 跳出去，腳先進水道 */
export function leapOf(W, r) { const S = STARTS[r.start], q = W.t - r.launch.at; return q < S.rise ? ['rise', q / S.rise] : q < S.rise + S.run ? ['run', (q - S.rise) / S.run] : ['jump', clamp((q - S.rise - S.run) / S.fly, 0, 1)] }

// ───────── 攻擊：兩個人距離重疊時甩手機。上下甩是踢，左右甩是打 ─────────
const able = (W, r) => !(r.time || r.sea || r.carry || r.hop || r.ko || r.capy || r.u < 60)
/** 兩人橫向差多少；圓管裡繞一圈算最近的那邊 */
const apart = (W, a, b) => { const c = curlAt(W.T, a.k, a.u), d = abs(a.x - b.x); return c > .11 ? min(d, 2 * PI / c - d) : d }
function touch(W, r, g, k = 1) {
  const du = abs(g.u - r.u), long = ARMS[r.arm].reach; k *= long; if (du > 3.6 * k) return false
  if (g.k === r.k) return r.k < HUB || apart(W, r, g) < 3 * k
  // 隔壁水道也踢得到：跳過去踢一腳再跳回來
  if (r.k >= HUB || g.k >= HUB || abs(g.k - r.k) > 1 || du > 2.7 * k || curlAt(W.T, r.k, r.u) || curlAt(W.T, g.k, g.u)) return false
  return len(sub(frame(W.T, r.k, r.u).p, frame(W.T, g.k, g.u).p)) < 8.2 * k / long * (1 + (long - 1) * .4)
}
/** 現在打得到誰 */
export function foe(W, r) { if (!able(W, r)) return null; let best = null, n = 9; for (const g of W.riders) { const d = abs(g.u - r.u); if (g !== r && d < n && g.safe <= W.t && able(W, g) && touch(W, r, g)) { best = g; n = d } } return best }
/** 打中：暈倒、身體亂甩、落後；攻擊的人時速破百就直接打飛出水道 */
export function knock(W, r, g, kind, v = 0) {
  const { t, T } = W, A = ARMS[kind === 'ball' ? TOP : r.arm]; r.cool = max(r.cool, t + A.cool); r.last = t; r.stats.kos++; W.slow = { t, by: r.id, to: g.id, kind, fly: false }; r.safe = max(r.safe, t + .8)
  if (g.big > t || guard(g)) { g.safe = t + 1.2; g.stats.blocks++; r.v *= .85; r.stats.kos--; W.slow = null; say(g, 'block'); say(r, 'block'); return }
  const F = frame(T, g.k, g.u), side = sign(g.k === r.k ? g.x - r.x : g.k - r.k) || (W.R() < .5 ? -1 : 1); g.stats.knocked++; g.mercy = t + 6; boost(r, 5, 1.2, t); if (kind !== 'ball') arm(W, r); say(r, kind)
  if (max(r.v, r.atk?.v || 0, v) >= FLY) { W.slow.fly = true; const v = add(add(F.f.map(v => v * (r.v * .5)), F.r, side * 10), [0, 1, 0], 14); return fall(W, g, g.u, g.k, v) }
  disarm(W, g); g.ko = { t, for: A.ko, kind, side }; g.v *= .55; g.stuck = g.gear = g.atk = null; g.plusTo = 0; g.vx = side * 3; say(g, 'ko')
}

/** 全場往前算一小步 */
export function tick(W, inputs, dt) {
  W.t += dt
  const { T, t, items, riders } = W, order = ranking(riders)
  const real = riders.filter(r => !r.bot && !r.time)
  // 電腦選手會靠近真人，才撞得到、打得起來：離很遠就追或等，同一條水道就貼上來並排；剛打完真人的先讓他喘口氣
  for (const r of riders) {
    r.band = r.tail = 0
    if (r.bot && real.length) {
      const g = real.reduce((a, q) => abs(q.u - r.u) < abs(a.u - r.u) ? q : a), d = g.u - r.u, calm = g.mercy > t, close = r.k === g.k && !calm && !(r.ai?.ram > t); r.slot2 ??= W.R(-1, 1)
      r.band = clamp(d / 110, -1, 1) * .15 + (calm ? 0 : clamp((d + (close ? 0 : r.slot2 * 6)) / 9, -1, 1) * .09); if (close && abs(d) < 26) r.tail = g.v + clamp(d * 1.7, -7, 9)
    }
    step(W, r, inputs(r), dt, order.indexOf(r) / max(1, riders.length - 1))
  }
  for (const r of riders) if (r.atk) {
    const a = r.atk, g = riders.find(q => q.id === a.to)
    if (!a.done && t >= a.t + a.for) { a.done = true; if (able(W, r) && g && g.safe <= t && able(W, g) && touch(W, r, g, 1.35)) knock(W, r, g, a.kind); else if (able(W, r)) { r.stun = t + .45; r.v *= .85; r.stats.miss++; say(r, 'miss') } } // 揮空的人自己滑倒
    if (r.atk && t > a.t + a.for + .35) r.atk = null
  }
  // 同水道互撞
  for (let i = 0; i < riders.length; i++) for (let j = i + 1; j < riders.length; j++) {
    const a = riders[i], b = riders[j]; if (a.k !== b.k || abs(a.u - b.u) > 2.1 || apart(W, a, b) > 1.3 || [a, b].some(r => r.hop || r.sea || r.carry || r.time || r.u < 60)) continue
    // 從上面掉下來：把下面的人壓扁，自己彈起來
    const [up, low] = a.y > b.y ? [a, b] : [b, a]
    if (up.air && up.vy < -1 && up.y - low.y > .5 && up.y - low.y < 1.9 && !(low.flat > t)) { up.vy = 7; up.stats.squash++; low.flat = t + 1.3; low.v *= .6; low.stats.knocked++; disarm(W, low); W.slow = { t, by: up.id, to: low.id, kind: 'squash' }; say(up, 'perfect'); say(low, 'flat'); continue }
    if (abs(a.y - b.y) > 1 || a.clash > t || b.clash > t || a.ko || b.ko || a.atk || b.atk) continue
    const push = r => r.v + abs(r.vx) * 3 + (r.big > t ? 99 : 0), [hit, got] = push(a) > push(b) ? [a, b] : [b, a], way = sign(got.x - hit.x) || (W.R() < .5 ? -1 : 1)
    if (hit.big > t && !(got.big > t) && got.safe <= t) { knock(W, hit, got, 'big'); continue }
    // 撞開：速度差越大飛得越遠。被撞的人往旁邊彈，重的那下還會打轉；從後面追撞就把前面的人頂出去
    const hard = clamp(.35 + abs(hit.vx - got.vx) * .07 + abs(hit.v - got.v) * .05, .35, 1), tail = abs(hit.x - got.x) < .5 && hit.u < got.u; hit.clash = got.clash = t + .5; hit.last = t; hit.stats.bumps++; got.stats.bumped++
    got.vx = way * (7 + 9 * hard); hit.vx = -way * (3 + 3 * hard); got.shove = { t, way, hard, by: hit.id }; hit.shove = { t, way: -way, hard: hard * .5, by: got.id }
    if (tail) { got.v += 4; hit.v *= .98 } else if (got.ring) hit.v *= .9; else { got.v *= .9; hit.v += 1.5 } if (hard > .8 && !got.ring && !tail && got.safe <= t) { got.stun = t + .3; got.stam = max(0, got.stam - 10) } say(got, 'bump'); say(hit, 'bump')
  }
  for (const s of W.shots) if (!s.done && t >= s.t + s.for) {
    const r = riders.find(q => q.id === s.to); s.done = true
    if (!r || r.time || r.sea) continue
    if (s.type === 'ball') { // 換水道或飛在空中就躲得掉
      const a = riders.find(q => q.id === s.from); s.hit = !(r.hop || r.air && r.y > .7 || !able(W, r) || r.safe > t); if (s.hit) { a.stats.snipes++; knock(W, a, r, 'ball', s.v) } else say(r, 'dodge'); continue
    }
    if (!r.stuck && !r.capy) { r.stuck = { type: 'kid', left: 7 }; r.stats.stuck++; say(r, 'stuck') }
  }
}

/** 一圈特技要幾秒 */
export const TRICK = .55
/** 還要幾秒才飛過斷口 */
function gapLeft(T, r) { const tag = T.lanes[r.k]?.tag; let n = 0; while (tag?.[floor(r.u) + n] === 'gap') n++; return n * frame(T, r.k, r.u).ds / max(r.v, 5) }
/** 從圓管的天花板掉下來：落到正下方的另一面 */
function plunge(r, c) { const a = r.x * c; r.y = 2 * abs(Math.cos(a)) / c; r.x = sign(a) * (PI - abs(a)) / c; r.vx = r.vy = 0; r.air = r.flew = true }

const spend = r => { if (!--r.balls) r.arm-- }
/** 有水球時，前面的人會閃紅光一小段時間，這時甩手機就丟過去 */
function aimAt(W, r, hit) {
  const { t, T } = W; if (r.arm < TOP || r.foe || r.atk || r.stun > t || !able(W, r)) { r.lock = null; return }
  const ok = g => g !== r && able(W, g) && g.safe <= t && g.u - r.u > 7 && g.u - r.u < 62 && (g.k === r.k || r.k < HUB && g.k < HUB && !curlAt(T, r.k, r.u) && !curlAt(T, g.k, g.u))
  if (r.lock) { const g = W.riders.find(q => q.id === r.lock.to); if (t > r.lock.end || !ok(g)) { r.lock = null; r.rest = t + 1.6 } }
  else if (t > r.rest && r.cool <= t && !W.items.some(i => !i.supply && i.k === r.k && i.u > r.u && i.u < r.u + 32)) { const g = W.riders.filter(ok).sort((a, b) => a.u - b.u)[0]; if (g) { r.lock = { to: g.id, t, end: t + 2.4 }; say(r, 'lock') } } // 前面有障礙要跳時先不瞄準
  if (!r.lock || !(hit.punch || hit.kick || hit.hop || hit.jump)) return
  const g = W.riders.find(q => q.id === r.lock.to); W.shots.push({ type: 'ball', from: r.id, to: g.id, t, v: r.v, for: clamp((g.u - r.u) / 42, .5, 1.15) }); r.toss = t; r.cool = t + ARMS[TOP].cool; r.mute = t + .6; r.rest = t + 1.6; r.lock = null; spend(r); say(r, 'toss'); say(g, 'aimed')
}
/** 特技做完平安落水：武器升一級、回體力 */
function praise(W, r) { if (!r.tricks) return; arm(W, r, r.tricks / 2); r.stam = min(100, r.stam + 30 * r.tricks); r.stats.tricks += r.tricks; boost(r, 7, 1.3, W.t); r.tricks = 0; say(r, 'trick') }
const REST = { steer: 0, pose: 'sit' }
function step(W, r, input, dt, behind) {
  const { T, t, items } = W, keys = ['jump', 'hop', 'shake', 'kick', 'punch'], now = r.n ??= Object.fromEntries(keys.map(k => [k, input[k] || 0]))
  if (r.time) { r.v = max(0, r.v - 30 * dt); if (r.after < DIVE && r.after + dt >= DIVE) { r.land = t; r.slam = 15; say(r, 'splash') } r.after += dt; return }
  const hit = {}; for (const k of keys) { hit[k] = k === 'shake' ? clamp((input[k] || 0) - now[k], 0, 4) : (input[k] || 0) !== now[k]; now[k] = input[k] || 0 }
  if (r.launch) {
    const S = STARTS[r.start], L = r.launch; L.at ??= t; if (t - L.at < S.rise + S.run + S.fly) return
    r.launch = null; r.u = S.to; r.v = S.v + S.plus * r.power; r.land = t; r.slam = 7 + 6 * r.power; boost(r, 7 * r.power, 2, t); r.safe = t + 1; say(r, r.power > .85 ? 'perfect' : 'land')
  }
  if (r.ko) { if (t > r.ko.t + r.ko.for) { r.ko = null; r.safe = t + 2.2; boost(r, 10, 2.2, t); say(r, 'rage') } else { input = { ...REST, dir: 1, pose: input.pose === 'auto' ? 'auto' : 'sit' }; for (const k of keys) hit[k] = false } } // 爬起來的人短暫無敵，還有一次復仇加速
  if (r.capy && t > r.capy.end) { r.capy = null; r.pal = true; say(r, 'pal') }
  r.steer = clamp(input.steer, -1, 1)
  // 打得到人的時候，甩手機就是攻擊，不會變成跳或換水道
  const prey = foe(W, r); r.foe = prey && r.cool <= t && !r.atk ? prey.id : null
  if (r.foe && r.stun <= t) { const way = hit.punch || hit.hop ? 'punch' : hit.kick || hit.jump ? 'kick' : '', A = ARMS[r.arm]; if (way) { r.atk = { kind: r.arm > 1 ? A.id : way, way, to: prey.id, t, v: r.v, for: r.bot ? .5 : .16 }; r.cool = t + A.cool; r.mute = t + .6; r.foe = r.lock = null; if (r.arm === TOP) spend(r); if (r.bot && !prey.bot) say(prey, 'aimed') } }
  aimAt(W, r, hit)
  if (r.mute > t) hit.hop = hit.jump = false
  if (r.stuck) {
    r.stuck.left -= hit.shake + dt * .8
    if (r.stuck.left <= 0) { // 小孩甩掉後會飛去抱前面的人
      const g = r.stuck.type === 'kid' && hit.shake && W.riders.filter(q => q !== r && !q.time && !q.stuck && q.u > r.u && q.u < r.u + 45).sort((a, b) => a.u - b.u)[0]; if (g) W.shots.push({ type: 'kid', from: r.id, to: g.id, t, for: .8 })
      say(r, 'free'); r.stuck = null; r.safe = max(r.safe, t + .6)
    }
  }
  if (r.sea) { // 海鷗把人叼回原水道
    if (t - r.sea.t < r.sea.for) return
    const s = r.sea; r.k = s.k; r.u = s.u; r.x = r.vx = 0; r.v = 15; r.safe = t + 2; r.sea = null; r.last = -99; if (s.v) { boost(r, 10, 2.4, t); say(r, 'rage') }
  }
  const from = r.u
  if (r.carry?.kind === 'leg') { // 滑在章魚腿上：照樣能左右移動，只是不會掉下去
    const c = r.carry, L = legOf(W, c.e); r.pose = POSES[input.pose] ? input.pose : 'sit'; r.x += (r.steer * .95 - r.x) * min(1, 5 * dt); r.y = max(0, r.y - 8 * dt); r.v += (44 - r.v) * min(1, 2.2 * dt); r.u += r.v * dt * LEG / L.long; r.stats.top = max(r.stats.top, r.v)
    if (r.u >= c.e.a + LEG) { r.k = c.to; r.vx = 0; r.x *= .5; r.y = .3; r.vy = 5; r.air = r.flew = true; boost(r, 9, 2, t); r.safe = t + 1; r.carry = null; say(r, 'boost') }
    return pass(W, r, from, behind)
  }
  if (r.carry) { // 飛碟載著走
    r.u += r.carry.v * dt; r.stam = min(100, r.stam + 4 * dt)
    if (r.u >= r.carry.end) { r.k = r.carry.to; r.x = r.vx = 0; r.v = 34; boost(r, 9, 2, t); r.safe = t + 1; r.carry = null; say(r, 'boost') }
    return pass(W, r, from, behind)
  }
  // auto：手機沒有姿勢按鍵。衝刺就躺平，要跳就站起來，其他時候坐著
  r.auto = input.pose === 'auto'; if (hit.jump || hit.hop) r.act = t + .3
  const was = r.dash; r.dash = !!input.dash && r.stam > (was ? 0 : DASH.min) && r.stun <= t && !r.ko && !r.capy && !r.gear && !r.hop && !(r.act > t); if (r.dash && !was) { r.v += 2; say(r, 'dash') }
  if (!r.hop) r.pose = !r.auto ? POSES[input.pose] ? input.pose : 'sit' : r.act > t || r.surf > t ? 'stand' : r.dash && !r.air && !r.atk ? 'lie' : 'sit'
  const P = POSES[r.pose], F = frame(T, r.k, r.u), lane = T.lanes[r.k] || { flow: 1, slip: 0 }, stunned = r.stun > t || !!r.ko, S = sectionAt(T, r.u), zone = r.k === HUB && mergeAt(T, r.u), c = curlAt(T, r.k, r.u), pipe = c > .11

  // 換水道：獨立的動作，只看 hop，不看傾斜
  if (hit.hop && !r.hop && (!r.air || r.flew) && !stunned && r.k < HUB) { // 飛在空中也能換
    const dir = input.dir < 0 ? -1 : 1, a = aim(W, r, dir)
    if (a?.result === 'lie' || a?.result === 'far') say(r, 'no')
    else if (a) { r.hop = { from: r.k, to: a.to, dir, t, for: .62 + min(a.d, 12) * .022, result: a.result, x: r.x, y: r.y, d: a.d }; r.air = r.flew = false; r.y = r.vy = 0; r.ring && a.result === 'edge' && (r.hop.result = 'ok') }
  }
  // 起跳；特技入口抓準時機有加速。倒掛在天花板上跳，就是往下掉
  if (r.trick && t >= r.trick.t + TRICK) { r.trick = null; r.tricks++ }
  if (r.air && r.flew && !r.trick && !stunned && r.left > .3 && (hit.jump || hit.kick)) { r.trick = { t, n: r.tricks }; say(r, 'spin') } // 騰空時往上翻：做特技，來不及轉完就摔
  else if (hit.jump) r.want = t + .22
  if (S?.kicks && r.kicked !== S.from && hit.jump) {
    const late = (S.kicks[r.k] - r.u) * F.ds / max(r.v, 5)
    if (late < .34 && late > -.22) { r.kicked = S.from; r.kick = t; boost(r, 9, 1.7, t); r.stats.kicks++; r.stam = min(100, r.stam + 20); arm(W, r, .5); r.want = 0; say(r, 'perfect') }
  }
  if (r.want > t && !r.air && !r.hop && !stunned && P.jump) { r.want = 0; if (pipe && abs(r.x * c) > 1.9) plunge(r, c); else { r.vy = P.jump; r.air = true } }

  // 速度
  const slip = r.ring ? 0 : lane.slip, tag = F.tag
  if (r.gear && r.gear.to < t) r.gear = null
  let goal = BASE * lane.flow * (r.dash ? DASH.speed : 1) * (1 + r.band) * (1 + (F.down > .087 ? .85 : .35) * (F.down - .087)) * (r.stuck ? .74 : 1) * (r.capy ? .84 : 1) * (r.heavy > t ? .7 : 1) * (r.big > t ? 1.16 : 1)
  if (tag === 'jet') goal = max(goal, 31); if (tag === 'loop' || tag === 'cork') goal = max(goal, 21)
  if (r.hang > t) goal = 11
  const draft = W.riders.some(q => q !== r && q.k === r.k && !q.sea && !q.carry && q.u - r.u > 2.2 && q.u - r.u < 15)
  r.draft = draft; if (draft) goal *= 1.045
  goal += (r.plusTo > t ? r.plus : 0) + (r.gear ? r.gear.plus : 0)
  if (r.tail) goal = clamp(r.tail, goal * .8, goal * 1.3)
  if (stunned || r.flat > t) goal = r.ko ? 7 : 9
  r.v += (goal - r.v) * min(1, (stunned ? 3 : goal > r.v ? (r.plusTo > t || r.gear || r.dash || r.tail ? 2.4 : .95) : r.tail ? 2 : .8) * dt)
  r.stam = clamp(r.stam + (r.dash ? -DASH.use * (draft ? .4 : 1) : DASH.back) * dt, 0, 100) // 跟在別人後面衝刺比較省
  r.stats.top = max(r.stats.top, r.v)
  r.u += r.v * dt / F.ds

  // 左右
  const grip = P.steer * (stunned ? .3 : 1)
  const left = zone && zone.kind !== 'last' ? zone.to - r.u : 99, near = clamp(1 - left / 45, 0, 1); r.steer *= 1 - near
  if (zone && !pipe) { // 合流區很寬：傾斜是往那邊滑，不傾斜就維持原位
    const h = zone.at(r.u).h, h0 = zone.at(from).h; r.x *= h / h0; r.vx += (r.steer * 10.5 * min(1, .4 + grip * .6) - r.vx) * min(1, 6 * dt); r.x = clamp(r.x + r.vx * dt, .7 - h, h - .7)
  } else if (pipe) { // 圓管：傾斜多少就轉到多高，傾到底就是天花板。太慢上不去
    const w = 4.6, top = PI * clamp((r.v - 12) / 9, .3, .96); r.vx += ((r.steer * top / c - r.x) * w * w - 2 * .9 * w * r.vx) * dt; r.x += r.vx * dt; if (!r.air && abs(r.x * c) > 1.9 && r.v < 16) plunge(r, c)
  } else { // 傾斜只決定在水道裡的位置，牆永遠擋得住
    const wide = 1.75, w = 6.4 * (.55 + .45 * grip) * (1 - .3 * slip), damp = 1 - .5 * slip
    const target = clamp(r.steer * RIDE * min(1, .5 + grip * .6) - clamp(F.kr * r.v * r.v * .011, -.55, .55), -wide, wide)
    r.vx += ((target - r.x) * w * w - 2 * damp * w * r.vx) * dt; r.x += r.vx * dt
    if (abs(r.x) > wide) { r.x = clamp(r.x, -wide, wide); r.vx *= -.25 }
  }
  if (near) { const s = zone.at(r.u).h / zone.wide; r.x += (T.off(clamp(round(r.x / s / GAP + T.mid), 0, T.n - 1)) * s - r.x) * min(1, dt * 9 * near) } // 快到出口，會被導進最近的水道
  if (pipe && r.k < HUB && !curlAt(T, r.k, r.u) && abs(r.x * c) > .7) { const a = r.x * c; r.y += (1 - Math.cos(a)) / c; r.x = clamp(sin(a) / c, -1.6, 1.6); r.vx = 0; r.vy = 0; r.air = r.flew = true } // 出隧道時還掛在上面，就掉回水道
  // 騰空：坡頂往下彎得比重力還快，人就離開水道，照拋物線飛，再落回水面。貼著水道的座標裡，彎曲會變成一股往外的力
  const lift = c ? 0 : -r.v * r.v * F.kn, gap = tag === 'gap', pull = c ? -G : min(lift, LIFT) - G * max(F.n[1], .4) - max(0, r.y - 3.4) * 9
  if (!r.air && !r.hop && (gap || pull > 1.5 && r.v > 16)) { r.air = r.flew = true; r.vy = gap ? 2 : .6 }
  if (r.air) {
    r.vy += (gap ? -3 : pull) * dt; r.y += r.vy * dt; r.top = max(r.top || 0, r.y); if (gap) r.y = max(r.y, .1)
    r.left = gap ? gapLeft(T, r) : (r.vy + Math.sqrt(max(0, r.vy * r.vy + 2 * max(5, -pull) * r.y))) / max(5, -pull)
    if (r.y <= 0) { r.slam = clamp(-r.vy + (r.flew ? 2 : 0), 2, 16); r.y = r.vy = 0; r.air = false; r.land = t; if (r.flew && r.slam > 5) { r.stats.air++; if (abs(r.steer) < .5 && !stunned) boost(r, 4, .8, t) } r.flew = false; r.top = r.left = 0
      if (r.trick && t < r.trick.t + TRICK * .86) { if (guard(r)) say(r, 'block'); else { hurt(W, r, .5, .6); r.stats.hits--; r.stats.flops++; say(r, 'hit') } } else { if (r.trick) r.tricks++; praise(W, r) } r.trick = null }
  } else r.left = 0

  if (r.hop && t >= r.hop.t + r.hop.for) {
    const h = r.hop; r.hop = null
    if (h.result === 'sea') return fall(W, r, r.u - 8, h.from)
    r.k = h.to; r.x = -h.dir * (h.result === 'edge' ? 1.7 : .8); r.vx = 0; r.land = t; r.slam = 7; r.stats.hops++
    if (h.result === 'edge') { r.hang = t + 1; r.v *= .6; r.safe = t + .5; say(r, 'edge') } else { r.safe = max(r.safe, t + .3); say(r, 'land') } r.trick = null; praise(W, r)
  }
  pass(W, r, from, behind)
}

// 處理這一步經過的補給、障礙、事件
function pass(W, r, from, behind) {
  const { T, t, items, events } = W, P = POSES[r.pose], busy = r.hop || r.carry, zone = mergeAt(T, r.u)
  if (zone && r.k < HUB && !busy) { const h = bed(T.look, r.x); r.x += T.off(r.k); r.k = HUB; r.vx = 0; r.alert = null; if (h > .1) { r.y += h; r.air = true } } // 進合流區；貼在水道邊上的人從邊上滑下來
  else if (!zone && r.k === HUB && r.u < T.end) { const k = clamp(round(r.x / GAP + T.mid), 0, T.n - 1); r.x = clamp(r.x - T.off(k), -1.6, 1.6); r.vx = 0; r.k = k } // 離開時進最近的水道
  if (W.joke && !r.bot && from < W.joke && r.u >= W.joke) say(r, 'joke')
  const c = curlAt(T, r.k, r.u), edge = r.k === HUB && zone ? zone.at(r.u).h - .85 : 1.5
  for (const it of items) {
    if (it.k !== r.k || it.u < from - 1 || it.u > r.u + 130) continue
    if (it.supply && !it.type && it.gone <= t) { // 有人靠近才決定內容：落後的人比較容易遇到好補給；第二關起偶爾有人遞保齡球
      if (W.level && it.side && W.R() < .1) it.type = 'bowl'; else { let n = 0; const list = Object.entries(SUPPLY).map(([k, s]) => [k, n += s.w[0] + (s.w[1] - s.w[0]) * behind]), pick = W.R(n); it.type = list.find(e => e[1] >= pick)[0] }
    }
    if (busy || it.u <= from || it.u > r.u || it.gone > t || !it.type) continue
    let dx = abs(hazardX(it, t) - r.x); if (c > .11) dx = min(dx, 2 * PI / c - dx)
    if (it.supply) {
      if (dx > P.reach + (it.side ? 0 : .5) || r.y > 4.6 || r.ko) continue
      if (it.type === 'rush') { if (dx <= (it.r || RUSH.r) && r.y < .8) { it.hit = t; boost(r, RUSH.plus, RUSH.for, t); r.v = min(r.v + 4, 46); r.rush = t; say(r, 'rush') } continue }
      const s = SUPPLY[it.type]; r.got = { type: it.type, t, side: it.side || 0 }
      if (it.type === 'bowl') { r.heavy = t + 2.8; r.stats.fooled++ } if (it.type === 'arm') arm(W, r); if (it.type === 'pail') arm(W, r, TOP); if (it.type === 'ring') r.ring = true
      if (it.type === 'energy') { r.stam = 100; r.look2.pump = t + 5; r.stats.food++ } if (it.type === 'surf') r.gear = { type: 'surf', plus: s.plus, to: t + s.for, from: t }
      say(r, { bowl: 'heavy', surf: 'boost', energy: 'food', ring: 'item' }[it.type] || 'arm'); it.took = t; it.type = it.always || null; it.gone = t + (it.always ? .3 : 1.6)
      if (it.side && it.side * r.x > edge && !r.stuck && !it.always) { r.stuck = { type: 'mate', left: 6, look: it.id }; r.stats.stuck++; it.gone = 1e9; say(r, 'grab') } // 靠太近，把遞東西的人一起拉下水
      continue
    }
    const H = HAZARD[it.type]; if (dx > (it.r || H.r) || r.y > H.h || r.safe > t || r.gear?.type === 'jet' || r.big > t || r.ko || r.capy) continue
    it.hit = t
    if (it.type === 'capy') { if (!r.pal) { it.gone = t + 7; hug(W, r) } continue }
    if (guard(r)) { r.safe = t + .9; say(r, 'block'); continue }
    if (it.type === 'kid' || it.type === 'tube') { if (!r.stuck) { r.stuck = { type: it.type, left: 7 }; r.stats.stuck++; it.gone = t + 4; say(r, 'stuck') } continue }
    if (it.type === 'puffer') { r.air = r.flew = true; r.vy = 10; r.v *= .85; r.safe = t + 1; r.stats.hits++; say(r, 'boing'); continue } // 河豚脹大，把人彈上天
    hurt(W, r, .4, .7); say(r, it.type === 'uncle' ? 'uncle' : 'hit')
  }
  for (const e of events) {
    // 真人到了才開始，跑在前面的電腦選手不會先把動畫演完；而且就發生在他那條水道
    if (!e.on) { if (r.bot || r.u < e.warn) continue; e.on = t; if (e.pick) place(W, e, r.hop?.to >= 0 ? r.hop.to : r.k < HUB ? r.k : clamp(round(r.x / GAP + T.mid), 0, T.n - 1)) }
    if (!e.fired && !r.bot && r.u > e.u - 95) { e.fired = t; r.safe = max(r.safe, t + 1.6) } // 鏡頭會轉去看，這段時間不會撞到東西
    const live = e.fired && t - e.fired > .8 // 腿砸下來、砲彈打到，水道才斷
    if (!r.bot && r.u >= e.u) e.done = true
    if (from < e.warn && r.u >= e.warn) { const fake = t - r.last < 5; r.alert = { type: e.type, k: fake ? e.fake : e.k, fake, u: e.u }; if (fake) r.stats.fooled++; say(r, 'warn') }
    if (e.a && e.type === 'pirates') {
      if (live && !busy && r.k === e.k && r.y < .3 && r.u > e.a && r.u < e.b) { r.alert = null; fall(W, r, e.u + 24); return }
    } else if (e.a) {
      if (live && !busy && !r.sea && r.k === e.k && r.u >= e.a && r.u < e.b) event(W, r, e)
    } else if (from < e.u && r.u >= e.u && !busy && r.k === e.k && (!r.bot || e.done)) event(W, r, e)
    if (from < e.u + 16 && r.u >= e.u + 16) r.alert = null
  }
  if (r.u >= T.length) { r.slot = W.riders.filter(q => q.time).length; r.time = t; r.after = 0; r.capy = r.ko = r.atk = r.stuck = r.gear = null; say(r, 'win') }
}
function event(W, r, e) {
  const t = W.t, to = e.to, go = (kind, v, sec) => { r.carry = { kind, from: r.k, to, t, v, u: r.u, end: min(r.u + v * sec, W.T.end - 12) }; r.air = false; r.y = r.vy = 0; r.stats.rides++; r.stuck = null }, other = () => { const o = ranking(W.riders).filter(q => q === r || able(W, q)), i = o.indexOf(r); return o[i - 1] || o[i + 1] }
  r.alert = null; e.hit = t; r.ko = r.trick = null
  if (e.type === 'octopus') {
    if (!e.end) { const was = spot(W, r).p; r.air = r.flew = false; r.vy = 0; r.stuck = null; r.stats.rides++; r.carry = { kind: 'leg', e, to, t }; r.carry.off = sub(was, spot(W, r).p); say(r, 'octopus') } // 半路跳過來的人，離腿還有一段，慢慢靠上去
    if (e.end === 1) { boost(r, 17, 2.4, t); r.stats.rides++; r.five = t; say(r, 'five') } // 擊掌
    if (e.end === 2) { const g = other(); boost(r, 8, 1.6, t); say(r, 'octopus'); if (g) { const F = frame(W.T, g.k, g.u); g.stats.knocked++; g.mercy = t + 9; fall(W, g, g.u, g.k, add(add(F.f.map(v => v * 14), F.r, 9), [0, 1, 0], 17)); W.slow = { t, by: r.id, to: g.id, kind: 'octopus', fly: true } } } // 抓錯人
  }
  if (e.type === 'pirates') {
    if (e.end === 1) { r.stuck = { type: 'mate', left: 7, look: 'leo' }; r.stats.stuck++; say(r, 'grab') } // 射過來的是海盜本人
    if (e.end === 2) { r.stam = 100; r.look2.fat = t + 9; r.stats.food += 3; boost(r, 11, 2.2, t); say(r, 'food') }
  }
  if (e.type === 'aliens') {
    if (!e.end) { if (r.ring) { r.ring = false; go('ufo', 42, 3); say(r, 'aliens') } else { r.stun = t + .35; r.v *= .85; say(r, 'no') } }
    if (e.end === 1) { const g = other(); if (g) { for (const k of ['k', 'u', 'x']) [r[k], g[k]] = [g[k], r[k]]; for (const q of [r, g]) { q.vx = 0; q.safe = t + 1.5; q.swap = t; say(q, 'swap') } } }
    if (e.end === 2) { r.big = t + 7; r.stuck = null; say(r, 'big') }
  }
  if (e.type === 'wave') {
    if (r.pose === 'lie' && !r.auto) { hurt(W, r, .5, .7); say(r, 'hit') }
    else if (e.end === 1) { r.air = r.flew = true; r.vy = 15; boost(r, 14, 2.6, t); r.stats.rides++; say(r, 'wave') }
    else { const up = r.auto || r.pose === 'stand'; boost(r, up ? 13 : 7, up ? 3.2 : 2.6, t); r.stats.rides++; if (e.end === 2 && !r.pal) hug(W, r); else { r.surf = t + 3; say(r, 'wave') } }
  }
  if (e.type === 'jet' && !e.taken) { e.taken = r.id; if (e.end === 1) { r.heavy = t + 2.6; r.stats.fooled++; say(r, 'heavy') } else { r.gear = { type: 'jet', plus: 19, to: t + 2.8, from: t }; r.stats.rides++; if (e.end === 2) r.pal = true; say(r, 'jet') } }
}

/** 選手在世界裡的位置與方向（畫面用） */
export function spot(W, r) {
  const S = stance(W, r), a = r.atk, g = a && W.riders.find(q => q.id === a.to); if (!g || g.sea) return S
  const q = clamp((W.t - a.t) / (a.for + .35), 0, 1), G = stance(W, g), far = len(sub(G.p, S.p)); if (far > 11) return S
  return { ...S, p: add(mix(S.p, G.p, sin(PI * q) * max(0, 1 - 1 / max(far, 1))), S.n, sin(PI * q) * (.25 + far * .13)) } // 出手時整個人撲過去，再彈回來
}
/** 完賽的人依名次在池子裡排開 */
export const poolAt = (T, slot) => add(add(T.pool.p, T.pool.right, (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * 2.3), T.pool.fwd, .5 - slot * 1.2)
function stance(W, r) {
  const { T, t } = W, F = frame(T, r.k, r.u), c = curlAt(T, r.k, r.u),
    at = (F, x, y = 0) => add(add(F.p, F.r, x), F.n, y + (r.k === HUB ? 0 : bed(T.look, x)))
  if (r.launch) {
    const S = STARTS[r.start], L = r.launch, lie = r.start === 'lie'; if (L.at === null) return padAt(T, r.k, L.s)
    const [part, q] = leapOf(W, r); if (part === 'rise') return padAt(T, r.k, L.s + (S.off - L.s) * smooth(q), lie ? .5 * sin(PI * q) : 0)
    if (part === 'run') return padAt(T, r.k, S.off * (1 - q ** 1.2) + .12, .07 * abs(sin(q * PI * 4)))
    const A = padAt(T, r.k, lie ? .12 : S.off), F = frame(T, r.k, S.to); return { p: add(mix(A.p, at(F, 0), q), [0, 1, 0], (1.5 + 1.1 * r.power) * 4 * q * (1 - q)), f: unit(mix(A.f, F.f, q)), n: unit(mix(A.n, F.n, q)), r: F.r, q }
  }
  if (r.time) { const P = T.pool, q = min(1, r.after / DIVE), A = frame(T, HUB, T.end); return { p: add(mix(add(A.p, A.r, r.x), poolAt(T, r.slot), q * (1.3 - .3 * q)), [0, 1, 0], 2.2 * 4 * q * (1 - q)), f: unit(mix(A.f, P.fwd, q)), n: unit(mix(A.n, [0, 1, 0], q)), r: P.right, q } } // 衝出終點，飛進跳水池
  if (r.sea) {
    const s = r.sea, q = (t - s.t) / s.for, B = frame(T, s.k, s.u), out = s.v ? .5 : .35, air = v => s.v ? add(add(s.from, s.v, v), [0, 1, 0], -9.5 * v * v) : [s.from[0], s.from[1] - 14 * min(1, v / s.for / .35) ** 2, s.from[2]], down = air(min(q, out) * s.for)
    return { ...B, p: q < out ? down : add(mix(down, B.p, smooth((q - out) / (1 - out))), [0, 1, 0], 4 * sin(PI * clamp((q - out) / (1 - out), 0, 1))), n: [0, 1, 0], q, out }
  }
  if (r.hop) {
    const h = r.hop, q = clamp((t - h.t) / h.for, 0, 1), A = frame(T, h.from, r.u), B = h.to < 0 ? { ...A, p: add(A.p, A.r, h.dir * 9) } : frame(T, h.to, r.u), a = at(A, h.x, h.y || 0), e = h.result === 'ok' ? .8 : 1.8, b = add(add(B.p, B.r, -h.dir * e), B.n, h.result === 'sea' ? -5 : bed(T.look, e))
    return { p: add(mix(a, b, q * (h.result === 'sea' ? .86 : 1)), [0, 1, 0], (1.5 + h.d * .16) * 4 * q * (1 - q)), f: unit(mix(A.f, B.f, q)), n: unit(mix(A.n, B.n, q)), r: unit(mix(A.r, B.r, q)), q }
  }
  if (r.carry) {
    if (r.carry.kind === 'leg') { const c = r.carry, S = legSpot(legOf(W, c.e), (r.u - c.e.a) / LEG, r.x, r.y); return c.off ? { ...S, p: add(S.p, c.off, 1 - smooth((t - c.t) / .45)) } : S }
    const c = r.carry, q = clamp((r.u - c.u) / (c.end - c.u), 0, 1), A = frame(T, c.from, r.u), B = frame(T, c.to, r.u)
    const s = skyAt(T, r.u), up = smooth(q / .22) * smooth((1 - q) / .22), p = mix(q < .5 ? A.p : B.p, s, up), f = unit(sub(skyAt(T, r.u + 2), s))
    return { p, f, n: [0, 1, 0], r: unit(cross(f, [0, 1, 0])), q }
  }
  return c || r.k === HUB ? onWall(F, r.x, r.y, c) : { ...F, p: at(F, r.x, r.y) }
}

/** 電腦選手；skill 0–1，越低越常反應不過來。style 只給測試用：固定姿勢或打法 */
export function brain(W, r, skill = .8, style = {}) {
  const { T, items, t } = W, b = r.ai ??= { jump: 0, hop: 0, shake: 0, kick: 0, punch: 0, dir: 1, seed: (r.id.length * 7 + r.id.charCodeAt(r.id.length - 1)) % 17, next: 4, atk: 0 }
  const out = { steer: 0, pose: style.pose || 'lie' }, luck = n => abs(sin(n * 12.9898 + b.seed * 4.1) * 43758.5453 % 1)
  if (r.stuck && t > (b.sh || 0)) { b.shake++; b.sh = t + .17 + (1 - skill) * .3 }
  const S = sectionAt(T, r.u), c = curlAt(T, r.k, r.u), zone = r.k === HUB && mergeAt(T, r.u), near = items.filter(i => i.k === r.k && i.u > r.u + .5 && i.u < r.u + 30 && i.gone <= t).sort((a, c) => a.u - c.u), bad = near.find(i => !i.supply), good = near.find(i => i.supply && (i.type !== 'bowl' || luck(i.id) > skill + .3)), gap = bad ? (bad.u - r.u) / max(r.v, 8) : 9, awake = bad && luck(bad.id) < .25 + .75 * skill, leap = lim => { if (gap < lim && !r.air && t > (b.j || 0)) { b.jump++; b.j = t + .6 } }
  // 體力夠又沒障礙就衝；騰空夠久就做特技；鎖定了就丟水球，被瞄準有時候躲得掉
  b.dash = b.dash ? r.stam > 4 : r.stam > 45 + 45 * luck(floor(t / 5)); out.dash = b.dash && !(awake && gap < 1.5) && !r.stuck
  if (r.air && r.left > .7 && !r.trick && !r.foe && luck(floor(t * 1.5)) < skill * .7) b.kick++
  if (r.lock && t > r.lock.t + .4 + 1.3 * luck(r.lock.t)) { const q = W.riders.find(q => q.id === r.lock.to); if ((q.bot || q.mercy < t) && luck(r.lock.end) < .3 + .5 * skill) b.punch++ }
  if (W.shots.some(s => s.to === r.id && s.type === 'ball' && !s.done && s.t + s.for - t < .3 && luck(s.t) < skill * .4)) leap(9)
  // 有人在旁邊就出手；剛被打過的真人先放過
  const g = W.riders.find(q => q.id === r.foe); if (g && t > b.atk && (g.bot || g.mercy < t)) { b.atk = t + 2.5 + luck(t) * 5; if (luck(t * 7) < .25 + skill * .5) b[luck(t * 3) < .5 ? 'kick' : 'punch']++ }
  if (c > .11) { // 圓管：障礙在底下就轉上去，順便拿天花板的道具
    const way = good ? sign(good.x) : b.seed % 2 ? 1 : -1; out.pose = style.pose || 'sit'; if (good) out.steer = clamp(good.x * c / 3, -1, 1); if (bad && gap < 1.5 && luck(bad.id) < .55 + .45 * skill) out.steer = way * max(.62, abs(out.steer))
  } else if (zone) { // 合流區：找道具、找人打、閃障礙
    const prey = t > (b.ram || 0) && W.riders.filter(q => q !== r && q.k === HUB && !q.ko && q.safe <= t && (q.bot || q.mercy < t) && abs(q.u - r.u) < 9).sort((a, c) => a.bot - c.bot || abs(a.u - r.u) - abs(c.u - r.u))[0]; if (r.clash > t) b.ram = t + .5 + 1.3 * luck(floor(t)); let x = zone.to - r.u < 40 ? T.off(b.seed % T.n) : prey && skill > .35 ? prey.x : good ? good.x : r.x
    if (awake) { const X = hazardX(bad, t + gap), far = (bad.r || HAZARD[bad.type].r) + 1.1; if (abs(X - r.x) < far) x = X + (r.x > X ? far : -far) * 1.2 } out.steer = clamp((x - r.x) / 1.6, -1, 1); out.pose = style.pose || 'sit'
  } else {
    if (good) out.steer = clamp(good.x * .86 / RIDE, -1, 1)
    const mate = W.riders.find(q => q !== r && q.k === r.k && abs(q.u - r.u) < 2.4 && !q.ko && !q.sea && q.mercy < t && q.safe <= t); if (mate && t > (b.ram || 0)) { out.steer = sign(mate.x - r.x) || 1; if (r.clash > t) b.ram = t + .7 + 1.5 * luck(floor(t)) } // 並排時用肩膀撞過去
    if (awake && gap < .85) {
      if (bad.row || bad.type === 'uncle' || bad.type === 'log' && luck(bad.id + .5) < .5) { out.steer = 0; out.pose = 'stand'; leap(.34) }
      else { if (!style.pose) out.pose = 'sit'; out.steer = bad.way || (hazardX(bad, t + gap) > 0 ? -1 : 1) }
    }
  }
  if (S?.kicks && r.kicked !== S.from && b.k !== S.from) { const s = (S.kicks[r.k] - r.u) / max(r.v, 8); if (s < .1) { b.k = S.from; if (luck(S.from) < skill * .8) b.jump++ } }
  if (!r.hop && !r.air && S?.type === 'flow' && r.k < HUB) {
    let dir = 0; const A = r.alert && EVENTS[r.alert.type], want = A && luck(r.alert.u) < skill
    if (want && A.good && r.k !== r.alert.k) dir = sign(r.alert.k - r.k)
    if (want && !A.good && r.k === r.alert.k) dir = r.k > T.mid ? -1 : 1
    if (want && r.alert.type === 'wave' && r.k === r.alert.k && r.alert.u - r.u < 30) out.pose = 'stand'
    const near = W.riders.filter(q => !q.bot && q.k < HUB && !q.time && !q.sea && abs(q.u - r.u) < 50).sort((a, c) => abs(a.u - r.u) - abs(c.u - r.u))[0], beside = near && near.k !== r.k && W.riders.filter(q => q !== near && q.k === near.k && abs(q.u - near.u) < 25).length < 2 // 附近有真人就往他那條擠，一條最多擠兩個電腦
    if (!dir && t > b.next && style.hop !== 0 && !(near && !beside && near.k === r.k)) { dir = beside ? sign(near.k - r.k) : r.k === 0 ? 1 : r.k === T.n - 1 ? -1 : luck(floor(t)) < .5 ? -1 : 1; b.next = t + (style.hop || (beside ? 1.6 : 7)) * (.6 + luck(t)) }
    if (dir && gap > .9 && t > (b.h || 0)) {
      out.pose = style.pose === 'sit' ? 'sit' : 'stand'; const a = aim(W, { ...r, pose: out.pose }, dir)
      if (r.pose === out.pose && a && (a.result === 'ok' || luck(t * 3) > .5 + skill)) { b.hop++; b.dir = dir; b.h = t + 1.2 } else b.next = max(b.next, t)
    }
  }
  return Object.assign(out, { jump: b.jump, hop: b.hop, shake: b.shake, kick: b.kick, punch: b.punch, dir: b.dir })
}

/** 賽後搞笑獎：每個獎給數字最高的人，沒人做過就不頒 */
export const AWARDS = [['海灘流氓', 'kos', '打趴最多人'], ['人肉沙包', 'knocked', '被打趴最多次'], ['水豚的兄弟', 'capy', '抱過最多水豚'], ['海鷗的老朋友', 'falls', '被海鷗叼最多次'], ['人體壓路機', 'squash', '壓扁最多人'], ['行走的搖籃', 'stuck', '最常被抱住'], ['水上美食家', 'food', '吃最多東西'], ['最好騙的人', 'fooled', '被騙最多次'], ['空氣拳冠軍', 'miss', '揮空最多次'], ['跳跳蛙', 'hops', '換水道最多次'], ['水球狙擊手', 'snipes', '水球丟中最多次'], ['空中體操選手', 'tricks', '完成最多特技'], ['起跳藝術家', 'kicks', '完美起跳最多次'], ['人體魚雷', 'top', '衝最快'], ['障礙物鑑定師', 'hits', '撞最多障礙']]
export function awards(totals) {
  const out = [], taken = {}
  for (const [name, key, why] of AWARDS) {
    const best = [...totals].sort((a, b) => b.stats[key] - a.stats[key])[0]
    if (!best || !best.stats[key] || (key === 'top' ? 0 : totals.filter(r => r.stats[key] === best.stats[key]).length > 1) || (taken[best.id] || 0) >= 2) continue
    taken[best.id] = (taken[best.id] || 0) + 1; out.push({ id: best.id, name, why, value: key === 'top' ? `${round(kmh(best.stats.top))} km/h` : `${best.stats[key]} 次` })
  }
  return out
}
