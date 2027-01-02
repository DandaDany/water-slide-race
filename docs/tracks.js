// 賽道產生器：不碰畫面，node 可以直接跑。
// 一關 = 「並行段」（水道靠近，可以跳水道）、「特技段」（每條各走各的）、「合流區」（全部併成一條大的）交錯，最後衝出去飛進跳水池。
// 水道數 N 等於參賽人數（4 或 5）。
// 所有水道共用進度 u；同樣前進 1 的 u，每條水道的實際長度不同，這就是快慢的秘密。
const { sin, cos, PI, abs, min, max, hypot, sqrt, sign } = Math
export const HALF = 2.2, HUB = 5, PIPE = 2.35 // HUB 是合流區的水道代號；PIPE 是封閉水道的半徑
export const clamp = (v, a, b) => max(a, min(b, v))
export const rng = seed => { let n = seed % 2147483646 + 1; for (let i = 0; i < 4; i++) n = n * 16807 % 2147483647; return (a = 1, b) => { n = n * 16807 % 2147483647; const r = n / 2147483647; return b === undefined ? r * a : a + r * (b - a) } }
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => hypot(...a), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, mix = (a, b, t) => add(a, sub(b, a), t)
const rot = (v, k, a) => { const c = cos(a), s = sin(a), d = dot(k, v) * (1 - c), x = cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d] }
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
const UP = [0, 1, 0], TILT = -5 // 每段頭尾都用同樣的下坡角度，才能無縫相接

// ───────── 烏龜繪圖：每節是 [長度, 抬頭角度, 右轉角度]，角度緩進緩出 ─────────
const ease = t => smooth(t / .25) * smooth((1 - t) / .25) / .75
function turtle(segs) {
  let p = [0, 0, 0], f = rot([0, 0, -1], [1, 0, 0], TILT * PI / 180), u = rot(UP, [1, 0, 0], TILT * PI / 180)
  const out = [{ p, u }]
  for (const [l, pitch = 0, yaw = 0, tag] of segs) {
    const n = max(1, Math.round(l / .5)), ds = l / n
    for (let i = 0; i < n; i++) {
      const k = ease((i + .5) / n) / n * PI / 180, r = cross(f, u)
      if (pitch) { f = rot(f, r, pitch * k); u = rot(u, r, pitch * k) }
      if (yaw) { f = rot(f, UP, -yaw * k); u = rot(u, UP, -yaw * k) }
      f = unit(f); p = add(p, f, ds); out.push({ p, u, tag })
    }
  }
  return out
}
// 每個特技留兩個未知數 a、b（長度或坡度），用牛頓法解到終點剛好落在前方 D、下方 H
function fit(make, D, H, a = 12, b = 14, lo = [4, 3], hi = [130, 90]) {
  const miss = (a, b) => { const e = turtle(make(a, b)).at(-1).p; return [-e[2] - D, -e[1] - H] }
  for (let i = 0; i < 9; i++) {
    const o = miss(a, b), x = miss(a + 1, b), y = miss(a, b + 1), A = x[0] - o[0], C = x[1] - o[1], B = y[0] - o[0], E = y[1] - o[1], d = A * E - B * C || 1e-6
    a = clamp(a - (o[0] * E - B * o[1]) / d, lo[0], hi[0]); b = clamp(b - (A * o[1] - C * o[0]) / d, lo[1], hi[1])
  }
  const pts = turtle(make(a, b)), e = pts.at(-1).p, off = [-e[0], -H - e[1], -D - e[2]]
  return Object.assign(pts.map((q, i) => ({ ...q, p: add(q.p, off, smooth(i / (pts.length - 1))) })), { a, b, off: len(off) })
}

// ───────── 特技：out 表示往外側的方向（-1 左、1 右） ─────────
export const STUNTS = {
  loop: { name: '大迴圈', make: (D, H) => fit((a, b) => [[a], [14, -34], [b], [16, 34], [66, 360, 0, 'loop'], [30]], D, H), side: 'loop' },
  loop2: { name: '雙迴圈', make: (D, H) => fit((a, b) => [[a], [14, -36], [b], [16, 36], [50, 360, 0, 'loop'], [7], [50, 360, 0, 'loop'], [30]], D, H), side: 'loop' },
  cliff: { name: '斷崖', make: (D, H) => fit((a, b) => [[a], [13, -83], [b, 0, 0, 'fall'], [26, 83, 0, 'land'], [12]], D, H), land: true },
  trap: { name: '活門墜落', make: (D, H) => fit((a, b) => [[a], [6, -84, 0, 'trap'], [b, 0, 0, 'fall'], [26, 84, 0, 'land'], [14]], D, H), land: true },
  steps: { name: '三段跳崖', make: (D, H) => fit((a, b) => [[a], [9, -b], [7], [11, b], [6], [9, -b], [7], [11, b], [6], [9, -b], [7], [13, b], [a]], D, H, 14, 50, [3, 15], [60, 80]) },
  hills: { name: '雲霄飛車', make: (D, H) => fit((a, b) => [[a], [14, -b], [8], [18, b + 26], [16, -b - 26], [6], [16, b + 14], [13, -b * .5 - 14], [12, b * .5], [a]], D, H, 6, 46, [2, 20], [40, 75]) },
  climb: { name: '逆坡噴射', make: (D, H) => fit((a, b) => [[a], [16, 43], [20, 0, 0, 'jet'], [22, -112], [b, 0, 0, 'fall'], [28, 69, 0, 'land'], [10]], D, H), land: true },
  air: { name: '斷橋飛越', make: (D, H) => { const p = fit((a, b) => [[a], [12, -30], [b], [16, 48, 0, 'ramp'], [36, -44, 0, 'gap'], [16, 26, 0, 'land'], [10]], D, H); return p }, land: true },
  helix: { name: '螺旋塔', outer: true, make: (D, H, out) => fit((a, b) => [[a], [16, -b, 60 * out], [66, 0, 240 * out], [16, b, 60 * out], [a]], D, H, 40, 8, [4, -4], [90, 60]) },
  snake: { name: '大漏斗', outer: true, make: (D, H, out) => fit((a, b) => [[a], [14, -b, 50 * out], [30, 0, -100 * out], [30, 0, 100 * out], [30, 0, -100 * out], [14, b, 50 * out], [a]], D, H, 12, 10, [2, -4], [90, 60]) },
  cork: { name: '開瓶器', make(D, H, out) {
    const n = 220, R = 4.6, t0 = TILT * PI / 180, base = fit((a, b) => [[a], [16, -26], [b], [18, 26], [70, 0, 0, 'cork'], [6]], D, H), idx = base.flatMap((q, i) => q.tag === 'cork' ? [i] : []), a = idx[0], b = idx.at(-1)
    return base.map((q, i) => { if (i < a || i > b) return q; const th = 2 * PI * smooth((i - a) / (b - a)), f = [0, sin(t0), -cos(t0)], y = [0, cos(t0), sin(t0)]; return { p: add(add(q.p, [1, 0, 0], out * R * sin(th)), y, R * (1 - cos(th))), u: add([-out * sin(th), 0, 0], y, cos(th)), tag: 'cork' } })
  } },
}

// ───────── 並行段的主線變化 ─────────
const FLOWS = {
  sweep: s => [[20], [70, 0, 62 * s], [24], [80, 0, -84 * s], [30, 0, 22 * s], [14]],
  camel: () => [[18], [30, -20], [34, 36], [34, -34], [34, 34], [34, -30], [30, 14], [16]],
  hairpin: s => [[20], [104, 0, 128 * s], [22], [96, 0, -128 * s], [12]],
  dive: s => [[24], [30, -24], [34, 0, 20 * s], [36, 24], [60, 0, -40 * s], [30, 0, 20 * s], [16]],
  moguls: s => [[14], ...Array.from({ length: 5 }, (_, i) => [[18, -15], [18, 15 + (i % 2 ? 4 : -4)]]).flat(), [44, 0, 34 * s], [44, 0, -34 * s], [12]],
  surge: s => [[20], [26, -18], [30, 34], [22], [30, -34], [30, 18], [46, 0, 40 * s], [46, 0, -40 * s], [12]],
}

// ───────── 四個世界，加上每次都不同的驚喜關 ─────────
export const WORLDS = {
  candy: { name: '熱帶海島', type: '玻璃纖維水道', flows: ['sweep', 'camel', 'moguls'], splits: [
    { name: '叢林大迴圈', D: 118, H: 24, lanes: ['helix', 'loop', 'hills', 'loop2', 'snake'] },
    { name: '開瓶器大道', D: 126, H: 20, lanes: ['snake', 'cork', 'hills', 'loop', 'helix'] },
    { name: '棕櫚跳台', D: 122, H: 30, lanes: ['helix', 'air', 'steps', 'loop', 'snake'] } ] },
  sunset: { name: '夕陽海灣', type: '木造水槽', flows: ['dive', 'hairpin', 'surge'], splits: [
    { name: '落日斷崖', D: 96, H: 46, lanes: ['helix', 'cliff', 'trap', 'steps', 'snake'] },
    { name: '斷橋飛越', D: 124, H: 24, lanes: ['snake', 'air', 'hills', 'climb', 'helix'] },
    { name: '逆流燈塔', D: 118, H: 34, lanes: ['helix', 'climb', 'cliff', 'air', 'snake'] } ] },
  sky: { name: '雪山之巔', type: '結霜半管', flows: ['camel', 'surge', 'sweep'], splits: [
    { name: '雙子迴圈', D: 134, H: 26, lanes: ['snake', 'loop2', 'steps', 'loop', 'helix'] },
    { name: '冰壁墜落', D: 104, H: 62, lanes: ['helix', 'trap', 'cliff', 'climb', 'snake'] },
    { name: '雪峰飛越', D: 128, H: 28, lanes: ['helix', 'cork', 'air', 'loop', 'snake'] } ] },
  ocean: { name: '海底世界', type: '透明圓管', flows: ['hairpin', 'moguls', 'dive'], splits: [
    { name: '深海活門', D: 98, H: 50, lanes: ['helix', 'trap', 'cliff', 'climb', 'snake'] },
    { name: '鯨魚開瓶器', D: 128, H: 22, lanes: ['helix', 'cork', 'air', 'loop2', 'snake'] },
    { name: '海溝飛車', D: 122, H: 34, lanes: ['snake', 'loop', 'hills', 'steps', 'helix'] } ] },
}
// ───────── 合流區：open 是大水池，pipe 是大家擠在同一根大圓管，last 直接衝過終點 ─────────
const MERGES = {
  open: s => [[22], [40, -12, 26 * s], [40, 12, -26 * s], [36, -14, -24 * s], [36, 14, 24 * s], [18]],
  pipe: s => [[24], [46, 0, 56 * s], [46, 0, -56 * s], [22]],
  last: s => [[20], [34, -12, 20 * s], [34, 12, -20 * s], [30, -14], [22, 14], [12]],
}

// ───────── 亂鬥水道：一條 13 公尺寬的主水道，中間只分流一次 ─────────
// 左線蓋到一半就沒了，人會飛出場再落回主水道；右線中段是隨機傳送門
export const CHAOS = { name: '亂鬥水道', type: '寬主水道', look: 'candy', wide: 6.5, thin: 5.4,
  first: s => [[60], [70, -6, 40 * s], [60, 6, -40 * s], [60], [70, -8, -30 * s], [70, 8, 30 * s], [90], [60]],
  fork: [[30], [150], [30]], lip: .62,
  last: s => [[60], [80, -6, 50 * s], [80, 6, -50 * s], [70], [70, -8, -36 * s], [70, 8, 36 * s], [90], [60, -6, -30 * s], [60, 6, 30 * s], [90], [90, -5, 46 * s], [90, 5, -46 * s], [100], [50, -8], [50, 8], [60]] }

/** 驚喜關：隨機世界外觀，特技、順序、高低差全部重抽，保證每條水道都不同 */
const trackRng = seed => rng(seed * 7919 + 13)
/** 這個種子的驚喜關會用哪個場景 */
export const surpriseLook = seed => surprise(trackRng(seed)).look
function surprise(R) {
  const pick = a => a[Math.floor(R(a.length))], flows = Object.keys(FLOWS), world = pick(Object.keys(WORLDS)), used = new Set()
  const splits = [0, 1, 2].map(i => {
    const deep = i === 1, bag = Object.keys(STUNTS).filter(k => !STUNTS[k].outer).sort(() => R() - .5).sort((a, b) => used.has(a) - used.has(b))
    // 迴圈和開瓶器會往旁邊移，放中間會撞到鄰道
    const mid = bag.find(k => !/loop|cork/.test(k)), rest = bag.filter(k => k !== mid); bag.splice(0, 9, rest[0], mid, rest[1]); bag.forEach(k => used.add(k))
    const outer = R() < .5 ? ['helix', 'snake'] : ['snake', 'helix']
    return { name: '？？？', D: 134, H: deep ? 56 : R(24, 38), lanes: [outer[0], ...bag, outer[1]] }
  })
  return { ...WORLDS[world], look: world, name: '驚喜關', flows: flows.sort(() => R() - .5).slice(0, 3), splits }
}

export const GAP = 6.5 // 相鄰水道的標準間距
export function build(id, seed = 1, N = 4) {
  const chaos = id === 'chaos', racers = N; if (chaos) N = 2 // 亂鬥水道只有分流那段有「水道」，左右各一條；起點的位子另外排
  const R = trackRng(seed), W = chaos ? CHAOS : id === 'surprise' ? surprise(R) : WORLDS[id], look = W.look || id, mid = (N - 1) / 2, off = k => (k - mid) * GAP, pick = a => N > 4 ? a : a.filter((_, i) => i !== 2) // 四條時拿掉正中間那條的特技
  const raw = Array.from({ length: N }, () => []), sections = [], tubes = raw.map(() => []), merges = []
  let o = [0, 0, 0], yaw = 0, u = 0
  const world = (p, ang) => { const c = cos(ang), s = sin(ang); return [p[0] * c + p[2] * -s, p[1], p[0] * s + p[2] * c] }
  // 把一段（每條水道一串點）接到全域座標，並重新取樣成每 1 個 u 一點
  const push = (type, name, lanes, end, turn, extra) => {
    const L = lanes.map(q => { const d = [0]; for (let i = 1; i < q.length; i++) d.push(d[i - 1] + len(sub(q[i].p, q[i - 1].p))); return d }), n = Math.round(L.reduce((a, d) => a + d.at(-1), 0) / N), marks = []
    lanes.forEach((q, k) => {
      const d = L[k]; let j = 0; const mark = {}
      for (let i = 0; i < n; i++) {
        let t; if (type !== 'split') { t = (q.length - 1) * i / n; j = min(q.length - 2, Math.floor(t)); t -= j } else { const s = d.at(-1) * i / n; while (d[j + 1] < s) j++; t = (s - d[j]) / (d[j + 1] - d[j] || 1) }
        const tag = q[j + 1].tag
        raw[k].push({ p: add(o, world(mix(q[j].p, q[j + 1].p, t), yaw)), u: world(mix(q[j].u, q[j + 1].u, t), yaw), tag, flat: type !== 'split' })
        if (tag) { mark[tag] ??= [u + i, u + i]; mark[tag][1] = u + i }
      }
      marks.push(mark)
    })
    const S = { type, name, from: u, to: u + n, marks, ...extra }; sections.push(S); u += n; o = add(o, world(end, yaw)); yaw += turn; return S
  }
  let side = R() < .5 ? -1 : 1
  const head = q => Math.atan2(q[0], -q[2])
  if (chaos) {
    const main = (kind, segs) => { // 主水道：全程在合流區，所有人都在同一片水面上
      const sp = turtle(segs), L = sp.length - 1, e = sp[L], { wide, thin } = CHAOS, h = (d, left) => wide + (thin - wide) * smooth(d / 50) * (kind === 'last' ? 1 : smooth(left / 50))
      const Z = push('merge', kind, raw.map((_, k) => sp.map(({ p, u: up }, j) => { const f = unit(sub(sp[min(L, j + 1)].p, sp[max(0, j - 1)].p)); return { p: add(p, unit(cross(f, UP)), off(k) * h(j / 2, (L - j) / 2) / wide), u: up } })), e.p, head(sub(e.p, sp[L - 1].p)))
      merges.push(Object.assign(Z, { kind, wide, thin, fold: 0, at: u => ({ h: h(u - Z.from, Z.to - u), c: 0 }) }))
    }
    main('open', CHAOS.first(side))
    const sp = turtle(CHAOS.fork), L = sp.length - 1, e = sp[L]
    push('flow', 'fork', raw.map((_, k) => sp.map(({ p, u: up }, j) => {
      const s = j / 2, w = smooth(s / 70) * smooth((L / 2 - s) / 70), q = j / L
      return k ? { p: add(add(p, [1, 0, 0], off(k) + w * (11 + 2.2 * sin(s / 17))), UP, -2 * w), u: up } : { p: add(add(p, [1, 0, 0], off(k) - 11 * w), UP, 5 * w), u: up, tag: q > CHAOS.lip && q < .99 ? 'gap' : undefined }
    })), e.p, head(sub(e.p, sp[L - 1].p)))
    main('last', CHAOS.last(-side))
  } else W.flows.forEach((kind, i) => {
    const spine = turtle(FLOWS[kind](side)); side = -side
    const ph = raw.map(() => [R(6.28), R(6.28), R(.8, 1.25), R(.8, 1.25)]), M = spine.length - 1, last = spine[M]
    // 水道分上下層，中途互換高度；往低處跳容易，往高處跳要等換層
    const deal = () => { let a; do a = pick([-4.6, -2.2, 0, 2.5, 5]).sort(() => R() - .5); while (a.some((v, i) => i && abs(v - a[i - 1]) > 7.5)); return a }, tier = [deal(), deal()], swap = M / 4 + R(-14, 14)
    const lanes = raw.map((_, k) => spine.map(({ p, u: up }, j) => {
      const f = unit(sub(spine[min(M, j + 1)].p, spine[max(0, j - 1)].p)), r = unit(cross(f, UP)), s = j / 2, w = smooth(s / 34) * smooth((M - j) / 2 / 34), a = ph[k]
      const x = off(k) + w * ((k - mid) * .5 * (1 + sin(s / 31 * a[2] + ph[0][0])) + .7 * sin(s / 24 * a[3] + a[0])), g = smooth((s - swap + 30) / 60), y = w * (tier[0][k] * (1 - g) + tier[1][k] * g + .5 * sin(s / 21 * a[2] + a[1]))
      return { p: add(add(p, r, x), up, y), u: up }
    }))
    const F = push('flow', kind, lanes, last.p, head(sub(last.p, spine[M - 1].p)))
    if (!i) tubes.forEach(q => q.push([F.to - 138, F.to - 14])) // 第一段的後半：每條水道都鑽進自己的隧道
    const S = W.splits[i], stunts = pick(S.lanes)
    const parts = stunts.map((m, k) => {
      const out = k < mid ? -1 : 1, st = STUNTS[m], q = st.make(S.D, S.H, out), n = q.length - 1, loops = q.map((v, j) => v.tag === 'loop' ? j : -1).filter(j => j >= 0)
      return Object.assign(q.map((v, j) => {
        const t = j / n, fan = (k - mid + (N > 4 ? 0 : out / 2)) * 9.5 * smooth(t / .24) * smooth((1 - t) / .24)
        let drift = 0; if (loops.length) { const a = loops[0], b = loops.at(-1), S2 = st === STUNTS.loop2 ? 6.4 : 4; drift = S2 * (j < a ? -smooth((j / a - .3) / .7) : j > b ? smooth((n - j) / (n - b)) : -1 + 2 * (j - a) / (b - a)) }
        return { ...v, p: add(v.p, [off(k) + fan - out * drift, 0, 0]) }
      }), { a: q.a, b: q.b, off: q.off })
    })
    const Q = push('split', S.name, parts, [0, -S.H, -S.D], 0, { stunts, fits: parts.map(p => [p.a, p.b, p.off]) })
    stunts.forEach((m, k) => { if (STUNTS[m].outer) { const c = (Q.from + Q.to) / 2, h = min(66, (Q.to - Q.from) * .32); tubes[k].push([Math.round(c - h), Math.round(c + h)]) } }) // 外側繞遠路的螺旋和漏斗也包起來
    // 合流區：水道往中間靠，併成一條
    const type = ['open', 'pipe', 'last'][i], sp = turtle(MERGES[type](side)), L = sp.length - 1, e = sp[L]; side = -side
    const wide = N * GAP / 2, thin = type === 'pipe' ? wide : wide * .32, fold = type === 'pipe' ? PI / wide : .012, s = j => smooth(j / L / .24) * (type === 'last' ? 1 : smooth((L - j) / L / .24))
    const Z = push('merge', type, raw.map((_, k) => sp.map(({ p, u: up }, j) => { const f = unit(sub(sp[min(L, j + 1)].p, sp[max(0, j - 1)].p)); return { p: add(p, unit(cross(f, UP)), off(k) * (1 + (thin / wide - 1) * s(j))), u: up } })), e.p, head(sub(e.p, sp[L - 1].p)))
    merges.push(Object.assign(Z, { kind: type, wide, thin, fold, at: u => { const q = s((u - Z.from) / (Z.to - Z.from) * L); return { h: wide + (thin - wide) * q, c: fold * q } } }))
  })
  // 終點：衝出水道，飛進跳水池
  const fwd = world([0, 0, -1], yaw), pool = { p: add(add(o, fwd, 21), UP, -4.4), r: 13, fwd, right: world([1, 0, 0], yaw) }

  // 每條水道的切線、法線、曲率。最後多算一條「中線」，合流區用它當座標
  raw.push(raw[0].map((_, i) => ({ p: raw.slice(0, N).reduce((a, q) => add(a, q[i].p, 1 / N), [0, 0, 0]), u: [0, 1, 0], flat: true })))
  const lanes = raw.map(q => {
    const n = q.length, P = q.map(v => v.p), T = P.map((_, i) => sub(P[min(n - 1, i + 1)], P[max(0, i - 1)])), ds = T.map((t, i) => len(t) / (i && i < n - 1 ? 2 : 1)), F = T.map(unit)
    let N = q.map((v, i) => { let w = v.u; if (v.flat) { const c = add(F[min(n - 1, i + 4)], F[max(0, i - 4)], -1), r = unit(cross(F[i], UP)); w = add(add([0, 0, 0], UP), r, clamp(dot(c, r) / 8 * 20, -.6, .6)) } return unit(add(w, F[i], -dot(w, F[i]))) })
    for (let pass = 0; pass < 3; pass++) N = N.map((_, i) => { let s = [0, 0, 0]; for (let j = -3; j <= 3; j++) s = add(s, N[clamp(i + j, 0, n - 1)]); return unit(add(s, F[i], -dot(s, F[i]))) })
    const K = F.map((_, i) => { const a = max(0, i - 2), b = min(n - 1, i + 2); return add(F[b], F[a], -1).map(v => v / ((b - a) * ds[i])) })
    return { P, F, N, ds, kn: K.map((c, i) => dot(c, N[i])), kr: K.map((c, i) => dot(c, cross(F[i], N[i]))), tag: q.map(v => v.tag), length: ds.reduce((a, b) => a + b, 0) }
  }), hub = lanes.pop()
  // 整體抬高，最低點離海面 9 公尺
  const low = min(pool.p[1] - 18, ...lanes.map(l => min(...l.P.map(p => p[1])))), lift = 9 - low
  for (const l of [...lanes, hub]) for (const p of l.P) p[1] += lift; pool.p[1] += lift
  // 空中水道：外星人用，取各條的平均再抬高
  const sky = Array.from({ length: Math.ceil(u / 30) + 2 }, (_, i) => { const j = min(i * 30, u - 1), ps = lanes.map(l => l.P[j]), m = ps.reduce((a, p) => add(a, p, 1 / N), [0, 0, 0]); return [m[0], max(...ps.map(p => p[1])) + 13, m[2]] })
  // 越長的水道流速越快；再加一點隱藏的運氣。流速快的比較滑
  const mean = lanes.reduce((a, l) => a + l.length, 0) / N, luck = pick([-.018, -.009, 0, .009, .018]).sort(() => R() - .5)
  lanes.forEach((l, k) => { l.flow = clamp((l.length / mean) ** .85 + luck[k], .86, 1.16) }); const f0 = min(...lanes.map(l => l.flow)), f1 = max(...lanes.map(l => l.flow)); for (const l of lanes) l.slip = (l.flow - f0) / (f1 - f0 || 1)
  const room = racers > 4 ? 2.5 : 2.9, seats = chaos ? Array.from({ length: racers }, (_, i) => (i - (racers - 1) / 2) * room) : null // 起點並排的位子：離中線幾公尺
  return { id, seed, look, n: N, seats, mid, off, name: W.name, type: W.type, lanes, hub, tubes, merges, sections, pool, sky, end: u, length: u }
}

const lerpN = (a, i, f) => a[i] + (a[min(a.length - 1, i + 1)] - a[i]) * f
/** 水道 k 在進度 u 的座標框：位置 p、前 f、上 n、右 r、每單位 u 的實際長度 ds */
export function frame(T, k, u) {
  const l = k === HUB ? T.hub : T.lanes[k], c = clamp(u, 0, l.P.length - 1.001), i = Math.floor(c), t = c - i, f = unit(mix(l.F[i], l.F[i + 1], t)), n0 = mix(l.N[i], l.N[i + 1], t), n = unit(add(n0, f, -dot(n0, f)))
  return { p: mix(l.P[i], l.P[i + 1], t), f, n, r: cross(f, n), ds: lerpN(l.ds, i, t), kn: lerpN(l.kn, i, t), kr: lerpN(l.kr, i, t), tag: l.tag[i], down: -f[1] }
}
/** 合流區：在裡面就回傳它 */
export const mergeAt = (T, u) => T.merges.find(m => u >= m.from && u < m.to) || null
/** 這裡的水道捲得多彎：0 是開放式，越大越像圓管（1／半徑） */
export const curlAt = (T, k, u) => k === HUB ? mergeAt(T, u)?.at(u).c || 0 : T.tubes[k]?.some(([a, b]) => u >= a && u < b) ? 1 / PIPE : 0
/** 沿著捲起來的壁面走 x、再往內離壁面 y：位置、往內的法線、右邊 */
export function onWall(F, x, y, c) { if (!c) return { ...F, p: add(add(F.p, F.r, x), F.n, y) }; const a = x * c, s = sin(a), q = cos(a), n = add(F.n.map(v => v * q), F.r, -s), r = add(F.r.map(v => v * q), F.n, s); return { ...F, p: add(add(add(F.p, F.r, s / c), F.n, (1 - q) / c), n, y), n, r } }
/** 進度 u、橫向 x、離水面高度 y → 世界座標 */
export const spotAt = (T, k, u, x = 0, y = 0) => onWall(frame(T, k, u), x, y, curlAt(T, k, u)).p
export const sectionAt = (T, u) => T.sections.find(s => u < s.to) || null
export const bed = (look, x) => { const a = abs(x) / HALF; return look === 'sunset' ? max(0, a - .62) * 2.6 : look === 'ocean' ? 2.35 - sqrt(max(.2, 2.35 ** 2 - min(abs(x), 2.2) ** 2)) : look === 'sky' ? .85 * a ** 2 : 1.2 * a ** 2.2 }
export function skyAt(T, u) { const i = clamp(u / 30, 0, T.sky.length - 1.001), j = Math.floor(i), t = i - j, g = m => T.sky[clamp(m, 0, T.sky.length - 1)], [a, b, c, d] = [g(j - 1), g(j), g(j + 1), g(j + 2)]; return [0, 1, 2].map(e => .5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)) }
