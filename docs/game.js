// 純遊戲規則，不碰畫面，node test.js 可以直接跑。距離單位公尺，時間單位秒。
import { build, frame, sectionAt, skyAt, bed, add, sub, len, mix, unit, cross, smooth, clamp, rng, LANES, BOWL, WORLDS } from './tracks.js'
export { clamp }
const { abs, max, min, hypot, PI, sin, floor } = Math
export const BASE = 26, RIDE = 1.45, G = 15, LIFT = 29, STAGES = 3, RIDERS = 6
export const POINTS = [10, 7, 5, 3, 2, 1]
export const COLORS = [['紅', '#ff5a4d'], ['黃', '#ffc21a'], ['綠', '#2fcf7f'], ['藍', '#2fa8ff'], ['紫', '#a06bff']]

export const POSES = {
  lie: { name: '躺平', speed: 1.06, steer: .3, jump: 0, hop: 0, drain: 1.3, reach: .75 }, // 最快、最省力，但不能跳
  sit: { name: '坐姿', speed: 1, steer: 1, jump: 6.6, hop: 7.2, drain: 1.6, reach: 1.1 },
  stand: { name: '站姿', speed: .975, steer: 1.3, jump: 8.8, hop: 8.8, drain: 1.8, reach: 1.7 },
}
export const STARTS = {
  steady: { name: '穩坐出發', info: '自帶游泳圈：不打滑，還能擋一次', v: 23 },
  dive: { name: '俯衝出發', info: '開場最快，前 3 秒很難轉彎', v: 50 },
  leap: { name: '助跑出發', info: '第一次換水道跳得特別遠', v: 41 },
}
// 補給：體力 stam；加速道具越快的越短
export const SUPPLY = {
  corn: { name: '爆米花', stam: 14, w: [40, 12] }, coco: { name: '椰子水', stam: 34, w: [22, 16] },
  ice: { name: '冰棒', stam: 20, grip: 6, w: [14, 12] }, energy: { name: '能量飲料', stam: 18, plus: 6, for: 2.4, w: [9, 17] },
  dog: { name: '熱狗', stam: 60, w: [4, 13] }, ring: { name: '游泳圈', w: [5, 8] },
  float: { name: '浮板', plus: 6, for: 5.6, w: [4, 11] }, surf: { name: '衝浪板', plus: 11, for: 3, w: [2, 11] },
}
export const GEAR = { float: '浮板', surf: '衝浪板', jet: '水上摩托車' }
export const HAZARD = { duck: '小鴨', log: '浮木', kid: '小孩', tube: '亂漂的游泳圈' }
export const HIT = { duck: .66, log: 1.1, kid: .6, tube: .66 } // 中心離多近才算碰到，和畫面上看到的大小一致
export const AMMO = { bomb: '水球', soap: '肥皂', ink: '墨魚' }
export const EVENTS = {
  octopus: { name: '章魚來了', icon: '🐙', good: true, tip: '滑上牠的腿' },
  pirates: { name: '海盜開砲', icon: '🏴‍☠️', good: false, tip: '快換水道' },
  aliens: { name: '外星人降臨', icon: '🛸', good: true, tip: '撿游泳圈' },
  wave: { name: '人造浪', icon: '🌊', good: true, tip: '去衝浪' },
  jet: { name: '空投水上摩托車', icon: '🪂', good: true, tip: '搶摩托車' },
}

/** 排出三關：前兩關輪流用四個世界，最後一關固定是驚喜關，分數加倍 */
export function plan(rand = Math.random, last = []) {
  const all = Object.keys(WORLDS).sort(() => rand() - .5).sort((a, b) => last.includes(a) - last.includes(b))
  return [all[0], all[1], 'surprise']
}

/** 事件放在水道 k；章魚腿搭到 k 以外最快的那條 */
export function place(W, e, k) { const f = W.T.lanes.map((l, i) => i === k ? -1 : l.flow); return Object.assign(e, { k, to: f.indexOf(max(...f)), fake: (k + 1 + floor(W.R(LANES - 1))) % LANES, leg: null }) }
/** deck 指定這一關先用哪幾種事件，沒指定就隨機 */
export function makeStage(id, seed, deck = []) {
  const T = build(id, seed), R = rng(seed * 31 + 7), items = [], off = () => (R() < .5 ? -1 : 1) * R(.4, 1) // 障礙偏一邊，另一邊一定過得去
  const put = (type, k, u, x = 0) => items.push({ id: items.length, type, k, u, x, gone: 0, supply: type === null })
  for (const S of T.sections) for (let k = 0; k < LANES; k++) {
    if (S.type === 'flow') {
      let u = S.from + (S.from ? 30 : 90) + R(18)
      while (u < S.to - 10) {
        const a = R()
        if (a < .3) put(['duck', 'log', 'duck', 'kid', 'duck', 'tube'][floor(R(6))], k, u, off())
        else if (a < .66) put(null, k, u, R(-1, 1))
        u += R(27, 41)
      }
    } else {
      // 特技段只放補給，頭尾平穩處才放小鴨；另外標出「完美起跳」的位置
      const m = S.marks[k], first = m.loop || m.fall || m.gap || m.cork || m.jet
      S.kicks ??= []; S.kicks[k] = Math.round(first ? first[0] : S.from + (S.to - S.from) * .24)
      const calm = u => abs(frame(T, k, u).down) < .3 && !T.lanes[k].tag[floor(u)]
      for (let u = S.from + 14; u < S.to - 8; u += R(26, 40)) if (calm(u) && abs(u - S.kicks[k]) > 12) put(R() < .15 ? 'duck' : null, k, u, off())
    }
  }
  for (let u = T.end + 34; u < T.length - 16; u += R(20, 30)) { const a = R(); put(a < .3 ? 'duck' : a < .38 ? 'kid' : a < .46 ? 'tube' : null, BOWL, u, R(-2.8, 2.8)) }
  // 事件放在第 2 段以後的並行段尾巴
  const flows = T.sections.filter(s => s.type === 'flow').slice(1), kinds = [...new Set([...deck, ...Object.keys(EVENTS).sort(() => R() - .5)])], best = T.lanes.reduce((b, l, k) => l.flow > T.lanes[b].flow ? k : b, 0)
  const W = { T, items, best, riders: [], shots: [], t: 0, R }
  W.events = [0, 1].map(i => {
    const s = flows.splice(floor(R(flows.length)), 1)[0], type = kinds[i], arm = type === 'octopus', u = s.to - (s.to > T.end - 5 ? 132 : 74) // 最後一段提早演，免得還沒演完就進漩渦碗
    return place(W, { type, u, warn: u - 158, pick: true, on: 0, fired: 0, taken: 0, ...(arm || type === 'pirates') && { a: u - 4, b: u + (arm ? 26 : 15) } }, floor(R(LANES))) // a–b 是會斷掉的路段
  }).sort((a, b) => a.u - b.u)
  for (const e of W.events) { // 事件會落在哪條水道，要等真人到了才決定，所以五條都清空
    const ufo = e.type === 'aliens'
    for (let i = items.length; i--;) { const q = items[i]; if (q.k !== BOWL && q.u > e.u - (q.supply ? ufo ? 52 : 21 : 75) && q.u < e.u + 31) items.splice(i, 1) }
    if (ufo) for (let k = 0; k < LANES; k++) items.push({ id: 'ufo' + k, type: 'ring', k, u: e.u - 36, x: R(-.5, .5), gone: 0, supply: true, always: 'ring' }) // 外星人只收有游泳圈的人，所以路上一定給一個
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
    for (let l = 0; l < LANES; l++) { if (l === e.k) continue; const c = frame(T, l, u).p, d = hypot(p[0] - c[0], p[2] - c[2]); if (l === best ? d > 1.4 && d < 3.8 : d < 4.6) y = max(y, c[1] + (l === best ? 2 : 4.4) - p[1]) }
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
  const S = STARTS[start] || STARTS.steady
  return {
    id, name, start: STARTS[start] ? start : 'steady', k: i % LANES, x: i < LANES ? 0 : .6, vx: 0, u: i < LANES ? 10 : 5, v: S.v, y: 0, vy: 0, air: false, pose: 'sit', steer: 0,
    stam: 100, ring: start === 'steady', far: start === 'leap', dive: start === 'dive' ? 3 : 0, gear: null, plus: 0, plusTo: 0, grip: 0,
    stun: 0, safe: 0, hang: 0, hop: null, sea: null, carry: null, stuck: null, kicked: -1, alert: null, ammo: null, out: 0, last: -99, dizzy: 0,
    n: null, want: 0, time: 0, event: '', buzz: '', events: 0,
    stats: { falls: 0, hops: 0, bumps: 0, bumped: 0, food: 0, top: 0, hits: 0, stuck: 0, fooled: 0, kicks: 0, blocks: 0, rides: 0, air: 0, lanes: [] }, ...extra,
  }
}
export const say = (r, buzz) => { r.buzz = buzz; r.events++ }
/** 比賽中只有這些會跳字，其他用動作、震動和聲音表達 */
export const SHOUT = { perfect: '完美！', aimed: '🎯', block: '🛡️', no: '🚫' }
/** 整場的快慢。1 是原速；只改這裡，跳躍距離和斷口都不用重算 */
export const SPEED = .75
export const ranking = riders => [...riders].sort((a, b) => (a.time || 1e9) - (b.time || 1e9) || b.u - a.u)

/** 預測往 dir 跳會怎樣：ok 成功、edge 掛在邊緣、sea 掉下去、far 遠到不用試，留在原地 */
export function aim(W, r, dir) {
  const P = POSES[r.auto ? 'stand' : r.pose], to = r.k + dir
  if (r.u >= W.T.end - 14 || r.k === BOWL) return null
  if (to < 0 || to >= LANES) return { to: -1, d: 99, reach: 0, result: 'far' }
  const u = r.u + r.v * .75, b = frame(W.T, to, u).p, c = frame(W.T, r.k, u).p
  // 看水平距離；目標較低可以跳更遠，較高就難
  const drop = c[1] - b[1], d = hypot(b[0] - c[0], b[2] - c[2]), reach = P.hop * (1 + .12 * (r.v - BASE) / BASE) * (r.far ? 1.35 : 1) + (drop > 0 ? min(2.4, drop * .45) : max(-6, drop * .6))
  return { to, d, reach, drop, result: !P.hop ? 'lie' : d <= reach ? 'ok' : d <= reach * 1.17 ? 'edge' : d <= reach * 1.5 ? 'sea' : 'far' }
}
const boost = (r, plus, sec, t) => { r.plus = max(plus, r.plusTo > t ? r.plus : 0); r.plusTo = max(r.plusTo, t + sec) }
const hurt = (W, r, sec, keep) => { r.v *= keep; r.stun = W.t + sec; r.safe = W.t + sec + 1.6; r.plusTo = r.gear ? r.plusTo : 0; r.stats.hits++; if (r.k === BOWL) { r.out = min(9, r.out + 4); r.dizzy = W.t + 1.6 } }
function fall(W, r, back = r.u, k = r.k) { r.sea = { t: W.t, k, u: back, from: spot(W, r).p }; r.v = 0; r.air = r.flew = false; r.y = r.vy = 0; r.hop = r.carry = r.gear = null; r.plusTo = 0; r.stats.falls++; say(r, 'sea') }

function toss(W, r, g) { W.shots.push({ type: r.ammo, from: r.id, to: g.id, t: W.t, for: 1.3 }); say(g, 'aimed'); say(r, 'tick'); r.ammo = null }

/** 全場往前算一小步 */
export function tick(W, inputs, dt) {
  W.t += dt
  const { T, t, items, riders } = W, order = ranking(riders)
  for (const r of riders) step(W, r, inputs(r), dt, order.indexOf(r) / max(1, riders.length - 1))
  // 同水道互撞
  for (let i = 0; i < riders.length; i++) for (let j = i + 1; j < riders.length; j++) {
    const a = riders[i], b = riders[j]
    if (a.k !== b.k || abs(a.u - b.u) > 1.7 || abs(a.x - b.x) > 1.05 || abs(a.y - b.y) > 1 || [a, b].some(r => r.hop || r.sea || r.carry || r.time || r.safe > t || r.u < 60)) continue
    const push = r => r.v + abs(r.vx) * 3, [hit, got] = push(a) > push(b) ? [a, b] : [b, a], side = Math.sign(got.x - hit.x) || 1
    got.x = clamp(got.x + side * .9, -1.75, 1.75); hit.x = clamp(hit.x - side * .3, -1.75, 1.75); hit.safe = got.safe = t + 1.1; hit.last = t; hit.stats.bumps++; got.stats.bumped++
    if (got.ring) { say(got, 'bump'); say(hit, 'bump'); hit.v *= .88 }
    else { got.v *= .8; got.stam = max(0, got.stam - 8); hit.v *= .95; say(got, 'bump'); say(hit, 'bump') }
  }
  for (const s of W.shots) if (!s.done && t >= s.t + s.for) {
    const r = riders.find(q => q.id === s.to); s.done = true
    if (!r || r.time || r.sea) continue
    if (r.ammo) { r.ammo = null; r.stats.blocks++; s.blocked = true; say(r, 'block'); continue }
    hurt(W, r, 1, .55); r.splat = { type: s.type, to: t + 2.6 }; say(r, 'hit')
  }
}

function step(W, r, input, dt, behind) {
  const { T, t, items } = W, now = r.n ??= { jump: input.jump, hop: input.hop, shake: input.shake, shoot: input.shoot }
  if (r.time) { r.v = max(0, r.v - 9 * dt); r.after += dt; return }
  const hit = { jump: input.jump !== now.jump, hop: input.hop !== now.hop, shake: clamp(input.shake - now.shake, 0, 4), shoot: input.shoot !== now.shoot }
  Object.assign(now, { jump: input.jump, hop: input.hop, shake: input.shake, shoot: input.shoot })
  r.steer = clamp(input.steer, -1, 1)
  if (hit.shoot && r.ammo) {
    const g = W.riders.find(q => q.id === input.target && q !== r && !q.time)
    if (g) toss(W, r, g)
  }
  if (r.stuck) {
    r.stuck.left -= hit.shake + dt * .8
    if (r.stuck.left <= 0) { say(r, 'free'); r.stuck = null; r.safe = t + .6 }
  }
  if (r.sea) { // 海鷗把人叼回原水道
    if (t - r.sea.t < 2.5) return
    r.k = r.sea.k; r.u = min(r.sea.u, T.end - 20); r.x = r.vx = 0; r.v = 15; r.safe = t + 1.5; r.sea = null; r.last = -99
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
  // auto：手機沒有姿勢按鍵。要跳就站起來，要閃就坐著，一秒沒動作就躺平加速
  r.auto = input.pose === 'auto'; if (hit.jump || hit.hop) r.act = t + .3; if (r.act > t || r.air || abs(r.steer) > .22) r.tuck = t + 1
  if (!r.hop) r.pose = !r.auto ? POSES[input.pose] ? input.pose : 'sit' : r.act > t || r.surf > t ? 'stand' : r.tuck > t ? 'sit' : 'lie'
  const P = POSES[r.pose], F = frame(T, r.k, r.u), lane = T.lanes[r.k], bowl = r.k === BOWL, stunned = r.stun > t, S = sectionAt(T, r.u)

  // 換水道：獨立的動作，只看 hop，不看傾斜
  if (hit.hop && !r.hop && (!r.air || r.flew) && !stunned && !bowl) { // 飛在空中也能換
    const dir = input.dir < 0 ? -1 : 1, a = aim(W, r, dir)
    if (a?.result === 'lie' || a?.result === 'far') say(r, 'no')
    else if (a) { r.hop = { from: r.k, to: a.to, dir, t, for: .62 + min(a.d, 12) * .022, result: a.result, x: r.x, y: r.y, d: a.d }; r.far = r.air = r.flew = false; r.y = r.vy = 0; r.ring && a.result === 'edge' && (r.hop.result = 'ok') }
  }
  // 漩渦碗裡不能換道，同一個動作改成把道具丟給前一名；自己第一就丟後一名
  if (hit.hop && bowl && r.ammo) { const o = ranking(W.riders).filter(q => q === r || !q.time), i = o.indexOf(r), g = o[i - 1] || o[i + 1]; if (g) toss(W, r, g) }
  // 起跳；特技入口抓準時機有加速
  if (hit.jump) r.want = t + .22
  if (S?.kicks && r.kicked !== S.from && hit.jump) {
    const late = (S.kicks[r.k] - r.u) * F.ds / max(r.v, 5)
    if (late < .34 && late > -.22) { r.kicked = S.from; r.kick = t; boost(r, 9, 1.7, t); r.stats.kicks++; r.want = 0; say(r, 'perfect') }
  }
  if (r.want > t && !r.air && !r.hop && !stunned && P.jump) { r.vy = P.jump; r.air = true; r.want = 0 }

  // 速度
  const slip = bowl || r.ring || r.grip > t ? 0 : lane.slip, tag = F.tag
  if (r.gear && r.gear.to < t) r.gear = null
  let goal = BASE * (bowl ? 1.02 : lane.flow) * P.speed * (.86 + .14 * r.stam / 100) * (1 + (F.down > .087 ? .85 : .35) * (F.down - .087)) * (r.stuck ? .74 : 1)
  if (tag === 'jet') goal = max(goal, 31); if (tag === 'loop' || tag === 'cork') goal = max(goal, 21)
  if (r.hang > t) goal = 11
  const draft = !bowl && W.riders.some(q => q !== r && q.k === r.k && !q.sea && !q.carry && q.u - r.u > 2.2 && q.u - r.u < 15)
  r.draft = draft; if (draft) goal *= 1.045
  goal += (r.plusTo > t ? r.plus : 0) + (r.gear ? r.gear.plus : 0)
  if (stunned) goal = 9
  r.v += (goal - r.v) * min(1, (stunned ? 3 : goal > r.v ? (r.plusTo > t || r.gear ? 2.4 : .95) : .8) * dt)
  r.stam = max(0, r.stam - P.drain * (draft ? .35 : 1) * (r.gear ? .3 : 1) * dt)
  r.stats.top = max(r.stats.top, r.v)
  const rad = bowl && F.radius ? F.radius / (F.radius - r.x + r.out) : 1
  r.u += r.v * dt * (bowl ? rad : 1 / F.ds)
  if (!bowl) (r.stats.lanes[r.k] ??= { d: 0, t: 0 }, r.stats.lanes[r.k].d += r.v * dt, r.stats.lanes[r.k].t += dt)

  // 左右：傾斜只決定在水道裡的位置，牆永遠擋得住
  const wide = bowl ? 3.4 : 1.75, grip = P.steer * (r.dive > t ? .35 : 1) * (stunned ? .3 : 1), w = 6.4 * (.55 + .45 * grip) * (1 - .3 * slip), damp = 1 - .5 * slip
  const target = clamp(r.steer * (bowl ? 3.1 : RIDE) * min(1, .5 + grip * .6) - (bowl ? 0 : clamp(F.kr * r.v * r.v * .011, -.55, .55)), -wide, wide)
  r.vx += ((target - r.x) * w * w - 2 * damp * w * r.vx) * dt; r.x += r.vx * dt
  if (abs(r.x) > wide) { r.x = clamp(r.x, -wide, wide); r.vx *= -.25 }
  // 騰空：坡頂往下彎得比重力還快，人就離開水道，照拋物線飛，再落回水面。貼著水道的座標裡，彎曲會變成一股往外的力
  const lift = -r.v * r.v * F.kn, gap = tag === 'gap', pull = min(lift, LIFT) - G * max(F.n[1], .4) - max(0, r.y - 3.4) * 9
  if (!r.air && !r.hop && !bowl && (gap || pull > 1.5 && r.v > 16)) { r.air = r.flew = true; r.vy = gap ? 2 : .6 }
  if (r.air) {
    r.vy += (gap ? -3 : pull) * dt; r.y += r.vy * dt; r.top = max(r.top || 0, r.y); if (gap) r.y = max(r.y, .1)
    if (r.y <= 0) { r.slam = clamp(-r.vy + (r.flew ? 2 : 0), 2, 16); r.y = r.vy = 0; r.air = false; r.land = t; if (r.flew && r.slam > 5) { r.stats.air++; if (abs(r.steer) < .5 && !stunned) boost(r, 4, .8, t) } r.flew = false; r.top = 0 }
  }
  if (bowl) r.out = max(0, r.out - (r.dizzy > t ? .3 : 2) * dt)

  if (r.hop && t >= r.hop.t + r.hop.for) {
    const h = r.hop; r.hop = null
    if (h.result === 'sea') return fall(W, r, r.u - 8, h.from)
    r.k = h.to; r.x = -h.dir * (h.result === 'edge' ? 1.7 : .8); r.vx = 0; r.land = t; r.slam = 7; r.stats.hops++
    if (h.result === 'edge') { r.hang = t + 1; r.v *= .6; r.safe = t + .5; say(r, 'edge') } else { r.safe = max(r.safe, t + .7); say(r, 'land') }
  }
  pass(W, r, from, behind)
}

// 處理這一步經過的補給、障礙、事件
function pass(W, r, from, behind) {
  const { T, t, items, events } = W, P = POSES[r.pose], busy = r.hop || r.carry
  if (r.k !== BOWL && !busy && r.u >= T.end) { r.x = clamp((r.k - 2) * 1.3 + r.x * .3, -3, 3); r.entry = r.k; r.k = BOWL; r.alert = null }
  if (!r.armed && r.u > T.end - 90) { r.armed = true; r.ammo = Object.keys(AMMO)[floor(W.R(3))]; say(r, 'item') }
  for (const it of items) {
    if (it.k !== r.k || it.u < from - 1 || it.u > r.u + 80) continue
    if (it.supply && !it.type && it.gone <= t) { // 有人靠近才決定內容：落後的人比較容易遇到好補給
      let n = 0; const list = Object.entries(SUPPLY).map(([k, s]) => [k, n += s.w[0] + (s.w[1] - s.w[0]) * behind]), pick = W.R(n); it.type = list.find(e => e[1] >= pick)[0]
    }
    if (busy || it.u <= from || it.u > r.u || it.gone > t || !it.type) continue
    const dx = abs(it.x - r.x)
    if (it.supply) {
      if (dx > P.reach || r.y > 4.6) continue
      const s = SUPPLY[it.type]; r.got = { type: it.type, t }
      if (s.stam) { r.stam = min(100, r.stam + s.stam); r.stats.food++ } if (s.grip) r.grip = t + s.grip
      if (it.type === 'ring') r.ring = true; else if (GEAR[it.type]) r.gear = { type: it.type, plus: s.plus, to: t + s.for, from: t }; else if (s.plus) boost(r, s.plus, s.for, t)
      say(r, GEAR[it.type] ? 'boost' : 'food'); it.type = it.always || null; it.gone = t + (it.always ? .3 : 1.6); continue
    }
    if (dx > HIT[it.type] || r.y > .8 || r.safe > t || r.gear?.type === 'jet') continue
    if (r.ring) { r.ring = false; r.safe = t + .9; say(r, 'block'); continue }
    if (it.type === 'kid' || it.type === 'tube') { if (!r.stuck) { r.stuck = { type: it.type, left: 7 }; r.stats.stuck++; it.gone = t + 4; if (r.k === BOWL) r.out = min(9, r.out + 2.5); say(r, 'stuck') } continue }
    hurt(W, r, .4, .7); say(r, 'hit')
  }
  for (const e of events) {
    // 真人到了才開始，跑在前面的電腦選手不會先把動畫演完；而且就發生在他那條水道
    if (!e.on) { if (r.bot || r.u < e.warn) continue; e.on = t; if (e.pick) place(W, e, r.hop?.to >= 0 ? r.hop.to : r.k) }
    if (!e.fired && !r.bot && r.u > e.u - 95) { e.fired = t; r.safe = max(r.safe, t + 1.6) } // 鏡頭會轉去看，這段時間不會撞到東西
    const live = e.fired && t - e.fired > .8 // 腿砸下來、砲彈打到，水道才斷
    if (!r.bot && r.u >= e.u) e.done = true
    if (from < e.warn && r.u >= e.warn) { const fake = t - r.last < 5; r.alert = { type: e.type, k: fake ? e.fake : e.k, fake, u: e.u }; if (fake) r.stats.fooled++; say(r, 'warn') }
    if (e.type === 'pirates') {
      if (live && !busy && r.k === e.k && r.y < .3 && r.u > e.a && r.u < e.b) { r.alert = null; fall(W, r, e.u + 24); return }
    } else if (e.type === 'octopus') {
      if (live && !busy && !r.sea && r.k === e.k && r.u >= e.a && r.u < e.b) event(W, r, e)
    } else if (from < e.u && r.u >= e.u && !busy && r.k === e.k && (!r.bot || e.done)) event(W, r, e)
    if (from < e.u + 16 && r.u >= e.u + 16) r.alert = null
  }
  if (r.u >= T.length) { r.slot = W.riders.filter(q => q.time).length; r.time = t; r.after = 0; say(r, 'win') }
}
function event(W, r, e) {
  const t = W.t, to = e.to, go = (kind, v, sec) => { r.carry = { kind, from: r.k, to, t, v, u: r.u, end: min(r.u + v * sec, W.T.end - 12) }; r.air = false; r.y = r.vy = 0; r.stats.rides++; r.stuck = null }
  r.alert = null
  if (e.type === 'octopus') { // 半路跳過來的人，離腿還有一段，慢慢靠上去
    const was = spot(W, r).p; r.air = r.flew = false; r.vy = 0; r.stuck = null; r.stats.rides++; r.carry = { kind: 'leg', e, to, t }; r.carry.off = sub(was, spot(W, r).p); say(r, 'octopus')
  }
  if (e.type === 'aliens') { if (r.ring) { r.ring = false; go('ufo', 42, 3); say(r, 'aliens') } else { r.stun = t + .35; r.v *= .85; say(r, 'no') } }
  if (e.type === 'wave') { if (r.pose === 'lie' && !r.auto) { hurt(W, r, .5, .7); say(r, 'hit') } else { const up = r.auto || r.pose === 'stand'; boost(r, up ? 13 : 7, up ? 3.2 : 2.6, t); r.surf = t + 3; r.stats.rides++; say(r, 'wave') } }
  if (e.type === 'jet' && !e.taken) { e.taken = r.id; r.gear = { type: 'jet', plus: 19, to: t + 2.8, from: t }; r.stats.rides++; say(r, 'jet') }
}

/** 選手在世界裡的位置與方向（畫面用） */
export function spot(W, r) {
  const { T, t } = W, F = frame(T, r.k, r.time ? min(r.u, T.length) - r.slot * 2.5 * smooth(r.after) : r.u), // 完賽的人依名次排開
    at = (F, x, y = 0) => add(add(F.p, F.r, x), F.n, y + (r.k === BOWL ? 0 : bed(T.look, x)))
  if (r.sea) {
    const q = (t - r.sea.t) / 2.5, B = frame(T, r.sea.k, r.sea.u), down = [r.sea.from[0], r.sea.from[1] - 14 * min(1, q / .35) ** 2, r.sea.from[2]]
    return { ...B, p: q < .35 ? down : add(mix(down, B.p, smooth((q - .35) / .65)), [0, 1, 0], 4 * sin(PI * clamp((q - .35) / .65, 0, 1))), n: [0, 1, 0], q }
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
  if (r.k === BOWL) {
    const w = smooth((r.u - T.end) / 26), p = at(F, r.x - r.out, r.y)
    if (w >= 1 || r.entry === undefined) return { ...F, p }
    const L = frame({ ...T, end: 1e9 }, r.entry, T.end - 1.01), q = add(add(add(L.p, L.f, r.u - T.end + 1), L.r, r.x * .3), [0, 1, 0], r.y)
    return { p: mix(q, p, w), f: unit(mix(L.f, F.f, w)), n: unit(mix(L.n, F.n, w)), r: unit(mix(L.r, F.r, w)) }
  }
  return { ...F, p: at(F, r.x, r.y) }
}

/** 電腦選手；skill 0–1，越低越常反應不過來。style 只給測試用：固定姿勢或打法 */
export function brain(W, r, skill = .8, style = {}) {
  const { T, items, t } = W, b = r.ai ??= { jump: 0, hop: 0, shake: 0, shoot: 0, dir: 1, seed: (r.id.length * 7 + r.id.charCodeAt(r.id.length - 1)) % 17, next: 4, keep: W.R() < .4 }
  const out = { steer: 0, jump: b.jump, hop: b.hop, shake: b.shake, shoot: b.shoot, dir: b.dir, pose: style.pose || 'lie', target: null }, luck = n => abs(sin(n * 12.9898 + b.seed * 4.1) * 43758.5453 % 1)
  if (r.stuck && t > (b.sh || 0)) { b.shake++; b.sh = t + .17 + (1 - skill) * .3 }
  const S = sectionAt(T, r.u), near = items.filter(i => i.k === r.k && i.u > r.u + .5 && i.u < r.u + 30 && i.gone <= t).sort((a, c) => a.u - c.u), bad = near.find(i => !i.supply), good = near.find(i => i.supply), gap = bad ? (bad.u - r.u) / max(r.v, 8) : 9
  if (good) out.steer = clamp(good.x / RIDE, -1, 1)
  if (bad && gap < .85 && luck(bad.id) < .25 + .75 * skill) {
    if (bad.type === 'log' && luck(bad.id + .5) < .5) { out.pose = style.pose === 'stand' ? 'stand' : 'sit'; if (gap < .26 && !r.air && t > (b.j || 0)) { b.jump++; b.j = t + .6 } }
    else { if (!style.pose) out.pose = 'sit'; out.steer = bad.x > 0 ? -1 : 1 }
  }
  if (S?.kicks && r.kicked !== S.from && b.k !== S.from) { const s = (S.kicks[r.k] - r.u) / max(r.v, 8); if (s < .1) { b.k = S.from; if (luck(S.from) < skill * .8) b.jump++ } }
  if (!r.hop && !r.air && S?.type === 'flow') {
    let dir = 0; const A = r.alert && EVENTS[r.alert.type], want = A && luck(r.alert.u) < skill
    if (want && A.good && r.k !== r.alert.k) dir = Math.sign(r.alert.k - r.k)
    if (want && !A.good && r.k === r.alert.k) dir = r.k > 2 ? -1 : 1
    if (want && r.alert.type === 'wave' && r.k === r.alert.k && r.alert.u - r.u < 30) out.pose = 'stand'
    if (!dir && t > b.next && style.hop !== 0) { dir = r.k === 0 ? 1 : r.k === 4 ? -1 : luck(floor(t)) < .5 ? -1 : 1; b.next = t + (style.hop || 7) * (.6 + luck(t)) }
    if (dir && gap > .9 && t > (b.h || 0)) {
      out.pose = style.pose === 'sit' ? 'sit' : 'stand'; const a = aim(W, { ...r, pose: out.pose }, dir)
      if (r.pose === out.pose && a && (a.result === 'ok' || luck(t * 3) > .5 + skill)) { b.hop++; b.dir = dir; b.h = t + 1.2 } else b.next = max(b.next, t)
    }
  }
  if (r.ammo && r.u > T.end + 40 && !b.keep && t > (b.s || (b.s = t + W.R(5)))) { const g = ranking(W.riders).find(q => q !== r && !q.time); if (g) { b.shoot++; out.target = g.id } }
  return Object.assign(out, { jump: b.jump, hop: b.hop, shake: b.shake, shoot: b.shoot, dir: b.dir })
}

/** 賽後搞笑獎：每個獎給數字最高的人，沒人做過就不頒 */
export const AWARDS = [['海鷗的老朋友', 'falls', '掉下去最多次'], ['碰碰車之王', 'bumps', '撞人最多次'], ['行走的搖籃', 'stuck', '最常被抱住'], ['水上美食家', 'food', '吃最多東西'], ['跳跳蛙', 'hops', '換水道最多次'], ['最好騙的人', 'fooled', '收到最多假通知'], ['起跳藝術家', 'kicks', '完美起跳最多次'], ['人體魚雷', 'top', '衝最快'], ['空中飛人', 'air', '騰空最多次'], ['免費搭車客', 'rides', '搭最多便車'], ['障礙物鑑定師', 'hits', '撞最多障礙']]
export function awards(totals) {
  const out = [], taken = {}
  for (const [name, key, why] of AWARDS) {
    const best = [...totals].sort((a, b) => b.stats[key] - a.stats[key])[0]
    if (!best || !best.stats[key] || (key === 'top' ? 0 : totals.filter(r => r.stats[key] === best.stats[key]).length > 1) || (taken[best.id] || 0) >= 2) continue
    taken[best.id] = (taken[best.id] || 0) + 1; out.push({ id: best.id, name, why, value: key === 'top' ? `${Math.round(best.stats.top * 3.6)} km/h` : `${best.stats[key]} 次` })
  }
  return out
}
