// 離線雕角色：用距離場融合出人體、五官、頭髮與泳裝，存成 docs/cast.bin。改完造型後執行 node make/cast.mjs
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { BONES, KIND, CAST } from '../docs/cast.js'
import { PEOPLE } from './people.mjs'
const { hypot, abs, min, max, sin, cos, PI, floor } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v) }

// ───────── 形狀 ─────────
const bound = (f, lo, hi) => { f.lo = lo; f.hi = hi; return f }
const ell = ([a, b, c], r) => { const [p, q, s] = typeof r === 'number' ? [r, r, r] : r, m = min(p, q, s); return bound((x, y, z) => { x -= a; y -= b; z -= c; const k = hypot(x / p, y / q, z / s), g = hypot(x / p / p, y / q / q, z / s / s); return g < 1e-6 ? -m : k * (k - 1) / g }, [a - p, b - q, c - s], [a + p, b + q, c + s]) }
const cone = ([a, b, c], [d, e, f], r, s = r) => { const X = d - a, Y = e - b, Z = f - c, l = X * X + Y * Y + Z * Z || 1e-9, m = max(r, s); return bound((x, y, z) => { x -= a; y -= b; z -= c; const h = clamp((x * X + y * Y + z * Z) / l); return hypot(x - X * h, y - Y * h, z - Z * h) - r - (s - r) * h }, [min(a, d) - m, min(b, e) - m, min(c, f) - m], [max(a, d) + m, max(b, e) + m, max(c, f) + m]) }
const box = ([a, b, c], [p, q, s], r = .02) => bound((x, y, z) => { x = abs(x - a) - p + r; y = abs(y - b) - q + r; z = abs(z - c) - s + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r }, [a - p, b - q, c - s], [a + p, b + q, c + s])
const tor = ([a, b, c], R, r, sx = 1, sz = 1) => bound((x, y, z) => (hypot(hypot((x - a) / sx, (z - c) / sz) - R, (y - b))) * min(sx, sz) - r, [a - R * sx - r, b - r, c - R * sz - r], [a + R * sx + r, b + r, c + R * sz + r])
const smin = (a, b, k) => { if (!k) return min(a, b); const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4 }
const join = (k, ...a) => bound((x, y, z) => { let d = 1e3; for (const f of a) d = smin(d, f(x, y, z), k); return d }, [0, 1, 2].map(i => min(...a.map(f => f.lo[i]))), [0, 1, 2].map(i => max(...a.map(f => f.hi[i]))))
const clip = (f, g, k = .02) => bound((x, y, z) => -smin(-f(x, y, z), g(x, y, z), k), f.lo, f.hi) // 去掉 g<0 的部分
const grow = (f, e) => bound((x, y, z) => f(x, y, z) - e, f.lo.map(v => v - e), f.hi.map(v => v + e))
// 繞某點旋轉（先轉 x 再轉 z）
const turn = (f, [a, b, c], rx = 0, rz = 0) => { const X = cos(rx), Y = sin(rx), Z = cos(rz), W = sin(rz), m = max(...f.lo.map(abs), ...f.hi.map(abs)) * 1.8; return bound((x, y, z) => { x -= a; y -= b; z -= c; const u = x * Z + y * W, v = -x * W + y * Z; return f(u + a, v * X + z * Y + b, -v * Y + z * X + c) }, [a, b, c].map((v, i) => max(v - .6, -m)), [a, b, c].map(v => v + .6)) }
const mirror = f => bound((x, y, z) => f(abs(x), y, z), [-f.hi[0], f.lo[1], f.lo[2]], f.hi)

function net(f, h) {
  const lo = f.lo.map(v => v - 2 * h), [nx, ny, nz] = f.hi.map((v, i) => Math.ceil((v + 2 * h - lo[i]) / h) + 1), D = new Float32Array(nx * ny * nz), B = 4, st = [1, nx, nx * ny]
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h), skip = abs(c) > h * B * 2.2
    for (let e = k; e < min(k + B, nz); e++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++) D[a + b * nx + e * nx * ny] = skip ? c : f(lo[0] + a * h, lo[1] + b * h, lo[2] + e * h)
  }
  const id = new Int32Array(D.length).fill(-1), pos = [], nor = [], idx = [], e = h * .4, grad = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l] }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * nx + k * nx * ny, at = q => o + (q & 1) + (q >> 1 & 1) * nx + (q >> 2) * nx * ny; let m = 0, x = 0, y = 0, z = 0, c = 0
    for (let q = 0; q < 8; q++) if (D[at(q)] < 0) m |= 1 << q
    if (!m || m === 255) continue
    for (let a = 0; a < 3; a++) for (let q = 0; q < 8; q++) if (!(q >> a & 1) && (m >> q & 1) !== (m >> (q | 1 << a) & 1)) { const d0 = D[at(q)], t = d0 / (d0 - D[at(q) + st[a]]); x += (q & 1) + (a === 0 ? t : 0); y += (q >> 1 & 1) + (a === 1 ? t : 0); z += (q >> 2) + (a === 2 ? t : 0); c++ }
    x = lo[0] + (i + x / c) * h; y = lo[1] + (j + y / c) * h; z = lo[2] + (k + z / c) * h
    for (let r = 0; r < 2; r++) { const g = grad(x, y, z), d = clamp(f(x, y, z), -h * .6, h * .6); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d }
    id[o] = pos.length / 3; pos.push(x, y, z); nor.push(...grad(x, y, z))
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = i + j * nx + k * nx * ny, s = D[o] < 0; for (let a = 0; a < 3; a++) if (s !== D[o + st[a]] < 0) { const b = st[(a + 1) % 3], c = st[(a + 2) % 3], q = [id[o - b - c], id[o - c], id[o], id[o - b]]; if (min(...q) < 0) continue; s ? idx.push(q[0], q[1], q[2], q[0], q[2], q[3]) : idx.push(q[0], q[2], q[1], q[0], q[3], q[2]) } }
  return { pos, nor, idx }
}

// ───────── 上色 ─────────
const lin = c => { c = parseInt(c.slice(1), 16); return [c >> 16, c >> 8 & 255, c & 255].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }) }
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), near = (x, y, z, a, b, c, r) => clamp(1 - hypot(x - a, y - b, z - c) / r)
const PATTERN = ['plain', 'stripes', 'dots', 'side', 'racer', 'flower'] // 花紋由 body.js 的著色器畫，這裡只存編號

function sculpt(c) {
  const parts = [], solids = [], P = (f, col, o = {}) => { solids.push(f); parts.push({ f, col: typeof col === 'function' ? col : (v => () => v)(lin(col)), h: .012, kind: 'skin', ...o }) }
  const S = { w: 1, fem: 0, fit: 0, belly: 0, age: 0, arm: 1, leg: 1, jaw: 1, ...c.shape }, F = S.fem, W = S.w * (F ? .88 : 1), hipW = F ? 1.04 : .95 * S.w, sh = F ? .15 : .168 * S.w, B = S.belly
  // ── 身體：約五頭身。胸腔、腰、骨盆、臀、肩分開做再融合
  const torso = join(.09, ell([0, 1.15, .012], [.138 * W, .155, .096 * (F ? .92 : 1)]), ell([0, 1.0, .006], [(F ? .098 : .115) * W, .13, .082]), ell([0, .875, .006], [.13 * hipW, .092, .094]), ...(B ? [ell([0, .985, -.03 * B], [.112 + .045 * B, .13, .082 + .055 * B])] : []))
  const glute = mirror(ell([.062, .84, .052], [.074, .08, .058])), chest = F ? mirror(ell([.056, 1.148, -.058], [.06, .056, .044])) : mirror(ell([.068, 1.182, -.054 - .012 * S.fit], [.07, .05, .036 + .006 * S.fit]))
  const yoke = join(.07, mirror(cone([.03, 1.325, .022], [sh * .82, 1.262, .016], .034, .04)), mirror(ell([sh, 1.236, .01], (F ? .046 : .053 + .006 * S.fit) * S.arm)))
  const A = S.arm * (F ? .84 : 1 + .1 * S.fit), leg = S.leg * (F ? .98 : 1), dir = [.66, -.75, -.07]
  const arms = mirror(join(.03, cone([sh, 1.238, .01], [.335, 1.06, .01], .046 * A, .036 * A), ell([.235, 1.165, .0], [.044 * A, .052 * A, .044 * A]), cone([.335, 1.06, .01], [.468, .908, -.003], .036 * A, .024 * A), ell([.372, 1.016, .006], [.04 * A, .046 * A, .037 * A])))
  // 手：掌、四指、拇指
  const hx = q => [.468 + dir[0] * q, .908 + dir[1] * q, -.003 + dir[2] * q], palm = join(.02, cone(hx(0), hx(.03), .023 * A, .024), cone(hx(.035), hx(.07), .025, .026)), hands = mirror(join(.012, palm, ...[-1.5, -.5, .5, 1.5].map(i => { const a = hx(.075), b = hx(.142 - abs(i + .3) * .008), o = [.0, 0, .0165 * i]; return cone([a[0], a[1], a[2] + o[2]], [b[0] - .012, b[1], b[2] + o[2] * 1.25], .0112, .0085) }), cone([hx(.025)[0] - .008, hx(.025)[1], -.024], [hx(.07)[0] - .022, hx(.07)[1], -.052], .0125, .0095)))
  const legs = mirror(join(.035, cone([.084, .82, .004], [.09, .47, -.004], .084 * leg, .05 * leg), ell([.09, .66, -.012], [.074 * leg, .14, .072 * leg]), ell([.09, .462, -.012], [.046 * leg, .05, .045 * leg]), cone([.09, .45, 0], [.092, .1, .008], .046 * leg, .031), ell([.092, .345, .022], [.046 * leg, .098, .044 * leg])))
  const feet = mirror(join(.03, cone([.092, .1, .008], [.092, .06, .014], .031, .034), ell([.092, .034, .03], [.033, .034, .036]), cone([.094, .05, .0], [.099, .026, -.09], .036, .025), ell([.1, .02, -.1], [.044, .02, .034]), ...[0, 1, 2, 3, 4].map(i => ell([.072 + i * .0165, .017, -.137 + i * i * .0032], i ? [.0085, .0095, .015] : [.0125, .0125, .02]))))
  const body = join(.04, join(.05, torso, yoke, chest, glute, legs), arms)
  // ── 頭：顱骨、臉、下巴、顴骨、眉骨、眼窩、鼻、耳
  const N = (S.nose || 1) * (F ? .84 : 1), J = S.jaw * (F ? .84 : .97), base = join(.05, ell([0, 1.53, .014], [.112, .125, .132]), ell([0, 1.47, -.03], [.09 * J, .11, .1]), ell([0, 1.386, -.086], [.031 * J, .027, .03]), mirror(ell([.054, 1.458, -.082], [.034, .031, .034])), mirror(ell([.056 * J, 1.408, -.03], [.032 * J, .028, .04])))
  const socket = mirror(ell([.044, 1.5, -.142], [.03, .021, .024])), face = join(.018, clip(join(.022, base, mirror(cone([.02, 1.533, -.117], [.07, 1.535, -.096], .011, .012))), (x, y, z) => socket(x, y, z), .026), cone([0, 1.512, -.131], [0, 1.463, -.147], .0085 * N, .0125 * N), ell([0, 1.4585, -.149], [.0138 * N, .0115 * N, .0135 * N]), mirror(ell([.0125 * N, 1.456, -.141], [.0085 * N, .008 * N, .01])))
  const ears = mirror(join(.008, clip(ell([.121, 1.492, .012], [.013, .035, .023]), (x, y, z) => hypot((x - .134) / .01, (y - 1.496) / .022, (z - .006) / .013) - 1, .008), ell([.12, 1.464, .004], [.009, .012, .01])))
  const skull = join(.012, face, ears), neck = cone([0, 1.25, .022], [0, 1.43, .012], (F ? .046 : .056) * (.9 + .1 * W), F ? .044 : .054), whole = join(.045, body, neck)
  const skin = lin(c.skin), red = mix(skin, [skin[0], skin[1] * .52, skin[2] * .45], .75), pale = mix(skin, [1, .9, .82], .25), lip = c.lip ? lin(c.lip) : mix(skin, lin('#b0403a'), .45)
  const wob = (x, y, z) => .5 + .5 * sin(x * 23 + sin(z * 19) * 1.3) * sin(y * 21 + sin(x * 17))
  // 膚色不是單一顏色：臉頰、鼻頭、耳朵、關節、指尖偏紅，手心腳底偏淡
  const tone = (x, y, z) => { const a = abs(x); let k = Math.max(near(a, y, z, .062, 1.45, -.1, .042) * 1.1, near(x, y, z, 0, 1.457, -.155, .03), near(a, y, z, .13, 1.49, .02, .04), near(a, y, z, .335, 1.06, .04, .06) * .6, near(a, y, z, .09, .462, -.05, .07) * .55, near(a, y, z, .54, .81, 0, .07) * .55, near(a, y, z, .1, .015, -.12, .06) * .6); if (S.fit && y > 1 && y < 1.12 && z < 0) k = Math.max(k, .16 * step(.012, .002, abs(x)) + .12 * step(.006, 0, abs(abs((y - 1.06) % .05) - .0)) * step(.07, .05, a)); let q = mix(mix(skin, red, clamp(k) * .8), pale, .22 * wob(x, y, z)); if (c.freckles && y > 1.42 && y < 1.5 && z < -.06) { const u = x / .009, v = y / .009, i = floor(u), j = floor(v), h = sin(i * 127.1 + j * 311.7) * 43758.5, e = h - floor(h); if (e > .55 && hypot(u - i - .5, v - j - .5) < .34) q = mix(q, lin('#b8683c'), .55) } if (S.age && y > 1.4 && z < -.05) q = mix(q, red, .35 * step(.0035, 0, abs(abs(x) - .036 - (1.455 - y) * .35)) * step(1.4, 1.415, y) * step(1.468, 1.45, y)); return q }
  P(whole, tone, { h: .0185 }); P(hands, tone, { h: .0098, bones: [4, 6] }); P(feet, tone, { h: .0115, bones: [8, 10] }); P(skull, tone, { h: .0092, bones: [2] })
  const decal = (e, g, col, o = {}) => { const f = clip(grow(o.on || skull, e), (x, y, z) => (o.h || .006) * 2.4 - g(x, y, z), .001); if (o.lo) { f.lo = o.lo; f.hi = o.hi } P(f, col, { bones: [2], h: .006, edge: g, ...o }) } // 網格多留一圈，邊緣由著色器裁，線條才平滑
  // 眼睛：眼白、虹膜、瞳孔、反光各自一塊，邊緣才會俐落；眼皮蓋住上緣
  const ex = .043, ey = 1.499, ez = -.1035, er = F ? .0285 : .0265; P(mirror(ell([ex, ey, ez], er)), '#f4f1ec', { kind: 'gloss', h: .0062, bones: [2] }); P(mirror(ell([ex - .001, ey, ez - er + .006], [F ? .0148 : .0132, F ? .0155 : .0138, .0072])), c.eye, { kind: 'gloss', h: .0038, bones: [2] }); P(mirror(ell([ex - .001, ey, ez - er + .002], [F ? .0074 : .0066, F ? .008 : .0072, .0043])), '#0b090c', { kind: 'gloss', h: .0026, bones: [2] }); for (const s of [-1, 1]) P(ell([s * ex - .0045, ey + .0055, ez - er - .001], [.0027, .003, .0018]), '#ffffff', { kind: 'gloss', h: .0015, bones: [2] })
  const lid = (r, g) => clip(ell([ex, ey, ez], r), g, .002), droop = F ? 0 : .0025, edge = (x, y) => y - (ey + .0105 - droop - (abs(x) - ex) ** 2 * 9 + (abs(x) - ex) * (F ? .12 : -.02)); P(mirror(lid(er + .0032, edge)), (x, y, z) => edge(x, y) < .0036 ? lin(F ? '#120c0c' : '#2a1a14') : mix(skin, red, .35), { h: .0045, bones: [2] }); P(mirror(lid(er + .0022, (x, y) => ey - .0125 - y)), () => mix(skin, red, .4), { h: .0045, bones: [2] })
  if (F) P(mirror(cone([ex + .021, ey + .008, ez - .016], [ex + .033, ey + .015, ez - .006], .0028, .0012)), '#120c0c', { h: .0026, bones: [2] }) // 睫毛
  const brow = lin(c.brow || c.hair); decal(.006, (x, y) => { const a = abs(x), t = clamp((a - .018) / .054), m = 1.5365 + .0085 * sin(t * 2.9) - (F ? 0 : .002); return Math.max(abs(y - m) - (F ? .0034 : .0055) * (1 - .55 * t), .018 - a, a - .073) * .9 }, () => brow, { kind: 'felt', h: .0045, lo: [-.09, 1.51, -.16], hi: [.09, 1.57, -.05] })
  // 開心的嘴：嘴唇、牙齒、口腔
  const mouth = () => { const hw = F ? .029 : .033, up = x => 1.4195 + .0085 * (x / hw) ** 2, low = x => 1.402 + .026 * (x / hw) ** 2, g = e => (x, y) => Math.max(y - up(x) - e, low(x) - e - y) * .85, box2 = { lo: [-.05, 1.38, -.18], hi: [.05, 1.45, -.08] }; decal(.0036, g(F ? .0058 : .0045), () => lip, { h: .004, ...box2 }); decal(.0052, g(0), (x, y) => y > up(x) - .0078 ? lin('#fbf7f0') : lin('#7c1f26'), { h: .003, kind: 'gloss', ...box2 }) }
  if (!S.age) mouth(); else decal(.004, (x, y) => Math.max(abs(y - 1.409 - .011 * (x / .03) ** 2) - .0042, abs(x) - .032) * .9, () => mix(lip, lin('#7c1f26'), .3), { h: .0036, lo: [-.05, 1.38, -.18], hi: [.05, 1.45, -.08] })

  // ── 泳褲或連身泳衣：比身體大一圈，邊緣俐落、褲管外張
  const q = c.swim, u = lin(q.color), one = q.type === 'one'
  const suit = one ? grow(join(.045, join(.05, torso, chest, glute, legs), yoke), .0075) : join(.03, grow(join(.05, torso, glute), .012), mirror(cone([.083, .84, .004], [.097, .54, -.004], .097 * leg, .081 * leg)))
  const top = (x, y, z) => { const a = abs(x), t = z < 0 ? 1.215 - .05 * step(.075, 0, a) : 1.2 - .1 * step(.09, 0, a); return Math.max(min(y - t, abs(a - .08) - .017), a - .128 * W - .03 * step(1.18, 1.1, y)) }, hem = (x, y) => .765 + .07 * step(.05, .15, abs(x)) - y, cut = one ? (x, y, z) => Math.max(top(x, y, z), hem(x, y)) : (x, y) => Math.max(y - .925, .585 - y)
  P(clip(suit, (x, y, z) => min(.024 - cut(x, y, z), one || y > .765 ? 1 : abs(x) - .006), .003), () => u, { kind: 'cloth', h: .0105, pat: PATTERN.indexOf(q.pattern || 'plain') + (one ? 0 : 8), edge: cut })
  parts[0].hide = (x, y, z) => cut(x, y, z) < -.016 // 泳裝底下的皮膚不要，彎腰時才不會穿出來
  if (!one) { const z = -.1 - .055 * B * .9 - .018; P(join(.004, cone([-.006, .912, z], [-.026, .845, z - .012], .0042), cone([.006, .912, z], [.03, .852, z - .012], .0042), ell([0, .912, z - .002], .0085)), c.trim, { kind: 'cloth', h: .0048, bones: [0] }) }

  // ── 頭髮、鬍子、泳帽
  const hairCol = c.hair, hair = lin(hairCol), hairShade = (x, y, z) => mix(hair, hair.map(v => v * .55), .5 + .5 * sin(Math.atan2(x, z) * 34 + y * 40 + sin(y * 60) * 1.5))
  const cap = (e, { front, back, wave = 0, bald }) => decal(e, (x, y, z) => { const t = step(-.075, .07, z), a = abs(x), side = step(.075, .115, a) * step(-.09, -.05, z) * (z < .0 ? 1 : 0); let line = front + (back - front) * t - side * (front - 1.5) * step(-.02, -.05, z); if (hypot((y - 1.492) / .05, (z - .008) / .036) < 1 && a > .09) return .01; return Math.max(line - y, bald ? y - bald - .02 * (z > 0) : -1) }, hairShade, { kind: 'hair', h: .0095, on: wave ? bound((x, y, z) => base(x, y, z) - wave * sin(Math.atan2(x, z) * 17 + y * 30), base.lo.map(v => v - .01), base.hi.map(v => v + .01)) : base })
  const locks = (list, o = {}) => { const tip = o.tip && lin(o.tip); P(join(o.k ?? .014, ...list.map(([a, b, r, s]) => cone(a, b, r, s))), tip ? (x, y, z) => mix(hairShade(x, y, z), tip, step(.02, .06, base(x, y, z))) : hairShade, { kind: 'hair', h: o.h || .0085, bones: o.bones || [2], hang: o.at }) }
  const beard = (e, line) => decal(e, (x, y, z) => Math.max(y - line - .055 * step(.06, .1, abs(x)) - .012 * step(.03, 0, abs(x)) * (z < -.1), z - .02, 1.345 - y, (1 - hypot(x / .043, (y - 1.411) / .019)) * .019), hairShade, { kind: 'hair', h: .008 })
  const swimcap = (col, e, paint) => decal(e, (x, y, z) => 1.578 - .1 * step(-.06, .1, z) - y, (x, y, z) => paint?.(x, y, z) || lin(col), { kind: 'rubber', h: .01, on: join(.02, base, ears) })
  const bust = join(.05, torso, yoke, chest, neck), onto = ([x, y, z], e) => { const l = hypot(x, z - .012), d = [x / l, (z - .012) / l]; let q = .03; while (bust(d[0] * q, y, .012 + d[1] * q) < e && q < .3) q += .001; return [d[0] * q, y, .012 + d[1] * q] }
  const neckline = (r, y0) => join(.002, ...[...Array(24)].map((_, i) => { const at = j => { const a = j / 24 * PI * 2; return onto([sin(a), 1.335 - (1.335 - y0) * Math.max(0, cos(a) + .1) ** 1.1, -cos(a)], r * .8) }; return cone(at(i), at(i + 1), r) }))
  c.extra?.({ P, ell, cone, box, tor, join, clip, grow, turn, mirror, bound, lin, mix, step, skull, whole, decal, cap, locks, beard, swimcap, neckline, onto, mouth, hairCol, S })

  // ───────── 網格、權重、縫隙陰影 ─────────
  const out = { pos: [], nor: [], col: [], mat: [], bone: [], weight: [], idx: [] }, seg = BONES.map(b => ({ a: b.at, b: b.end, r: b.r }))
  const all = (x, y, z) => { let d = 1; for (const f of solids) { let o = 0; for (let i = 0; i < 3; i++) { const v = [x, y, z][i], e = max(f.lo[i] - v, v - f.hi[i], 0); o += e * e } if (o < d * d || d < 0 && !o) d = min(d, f(x, y, z)) } return d }
  for (const p of parts) {
    const m = net(p.f, p.h * 1.25), off = out.pos.length / 3
    for (let i = 0; i < m.pos.length; i += 3) {
      const [x, y, z] = m.pos.slice(i, i + 3), n = m.nor.slice(i, i + 3); out.pos.push(x, y, z); out.nor.push(...n)
      let ao = 1; for (const d of [.012, .035, .09]) ao *= clamp(1 - .7 * (d - all(x + n[0] * d, y + n[1] * d, z + n[2] * d)) / d * (.06 / (.03 + d)), .3); const col = p.col(x, y, z)
      out.col.push(...col.map(v => Math.round(clamp(v) ** (1 / 2.2) * 255)), 255); out.mat.push(KIND[p.kind], p.pat || 0, Math.round(clamp(ao) * 255), p.edge ? max(1, Math.round(clamp(.5 + p.edge(x, y, z) * 14) * 255)) : 0)
      let ws
      if (p.hang) { const k = step(.01, .09, hypot(x - p.hang[0], y - p.hang[1], z - p.hang[2])); ws = [[2, 1 - k], [11, k]] }
      else if (p.bones?.length === 1) ws = [[p.bones[0], 1]]
      else {
        ws = seg.map((s, j) => { if (p.bones ? !p.bones.includes(j) : BONES[j].extra || j > 2 && j < 11 && x * s.a[0] < -.0001 && abs(x) > .012) return [j, 0]; const X = s.b.map((v, e) => v - s.a[e]), l = X[0] ** 2 + X[1] ** 2 + X[2] ** 2, h = clamp(((x - s.a[0]) * X[0] + (y - s.a[1]) * X[1] + (z - s.a[2]) * X[2]) / l), d = max(0, hypot(x - s.a[0] - X[0] * h, y - s.a[1] - X[1] * h, z - s.a[2] - X[2] * h) - s.r); return [j, 1 / (d + .022) ** 4 * (x * s.a[0] < 0 ? 0 : 1)] }).sort((a, b) => b[1] - a[1]).slice(0, 4)
        const t = ws.reduce((q, e) => q + e[1], 0); ws = ws.map(([j, v]) => [j, v / t])
      }
      while (ws.length < 4) ws.push([0, 0]); let left = 255; ws.forEach(([j, v], e) => { const k = e === 3 ? left : min(left, Math.round(v * 255)); left -= k; out.bone.push(j); out.weight.push(k) }); if (left > 0) out.weight[out.weight.length - 4] += left
    }
    const gone = p.hide && Array.from({ length: m.pos.length / 3 }, (_, i) => p.hide(...m.pos.slice(i * 3, i * 3 + 3))); for (let i = 0; i < m.idx.length; i += 3) if (!gone || !(gone[m.idx[i]] && gone[m.idx[i + 1]] && gone[m.idx[i + 2]])) for (let j = 0; j < 3; j++) out.idx.push(m.idx[i + j] + off)
  }
  return out
}

const only = process.argv[2], head = [], chunks = []; let at = 0
for (const c of CAST) {
  if (only && c.id !== only) continue
  const o = sculpt({ ...PEOPLE[c.id], trim: c.trim }), n = o.pos.length / 3, put = (T, a) => { const b = Buffer.from(new T(a).buffer), pad = (4 - b.length % 4) % 4; chunks.push(b, Buffer.alloc(pad)); const s = at; at += b.length + pad; return [s, a.length] }
  const delta = (a, k) => a.map((v, i) => i < k ? v : v - a[i - k])
  head.push({ id: c.id, n, pos: put(Int16Array, delta(o.pos.map(v => Math.round(v * 16000)), 3)), nor: put(Int8Array, o.nor.map(v => Math.round(v * 127))), col: put(Uint8Array, o.col), mat: put(Uint8Array, o.mat), bone: put(Uint8Array, o.bone), weight: put(Uint8Array, o.weight), idx: put(Int16Array, delta(o.idx, 1).map(v => v << 16 >> 16)) })
  console.log(c.name, '頂點', n, '三角形', o.idx.length / 3); if (n > 65535) throw new Error('太多頂點')
}
const j = Buffer.from(JSON.stringify(head)), pad = (4 - (j.length + 4) % 4) % 4, size = Buffer.alloc(4); size.writeUInt32LE(j.length + pad)
const zip = gzipSync(Buffer.concat([size, j, Buffer.alloc(pad, 32), ...chunks]), { level: 9 })
writeFileSync(new URL(only ? `../docs/cast-${only}.bin` : '../docs/cast.bin', import.meta.url), zip); console.log('大小', (zip.length / 1e6).toFixed(1), 'MB')
