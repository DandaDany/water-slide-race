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
const join = (k, ...a) => bound((x, y, z) => { let d = 1e3; for (const f of a) { const l = f.lo, h = f.hi; if (max(l[0] - x, x - h[0], l[1] - y, y - h[1], l[2] - z, z - h[2]) < d + k) d = smin(d, f(x, y, z), k) } return d }, [0, 1, 2].map(i => min(...a.map(f => f.lo[i]))), [0, 1, 2].map(i => max(...a.map(f => f.hi[i]))))
// 一條肌肉：從 a 到 b 的紡錘，w 半寬、d 半厚，n 是厚度朝的方向
const mus = (a, b, w, d, n = [0, 0, -1]) => {
  const Y = b.map((v, i) => v - a[i]), L = hypot(...Y), y3 = Y.map(v => v / L), q = n[0] * y3[0] + n[1] * y3[1] + n[2] * y3[2], z0 = n.map((v, i) => v - y3[i] * q), zl = hypot(...z0), Z = z0.map(v => v / zl), X = [y3[1] * Z[2] - y3[2] * Z[1], y3[2] * Z[0] - y3[0] * Z[2], y3[0] * Z[1] - y3[1] * Z[0]], c = a.map((v, i) => (v + b[i]) / 2), h = L * .56, m = min(w, d, h), e = [0, 1, 2].map(i => hypot(X[i] * w, y3[i] * h, Z[i] * d))
  return bound((x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const u = (x * X[0] + y * X[1] + z * X[2]) / w, v = (x * y3[0] + y * y3[1] + z * y3[2]) / h, t = (x * Z[0] + y * Z[1] + z * Z[2]) / d, k = hypot(u, v, t), g = hypot(u / w, v / h, t / d); return g < 1e-6 ? -m : k * (k - 1) / g }, c.map((v, i) => v - e[i]), c.map((v, i) => v + e[i]))
}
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
  const hs = c.shape?.hs ?? .82, NECK = [0, 1.37, .015], put = (v, i) => NECK[i] + (v - NECK[i]) * hs, back0 = (v, i) => NECK[i] + (v - NECK[i]) / hs, small = f => bound((x, y, z) => f(back0(x, 0), back0(y, 1), back0(z, 2)) * hs, f.lo.map(put), f.hi.map(put))
  const parts = [], solids = [], P = (f, col, o = {}) => { const head = o.bones?.includes(2); solids.push(head ? small(f) : f); parts.push({ f, head, col: typeof col === 'function' ? col : (v => () => v)(lin(col)), h: .012, kind: 'skin', ...o }) }
  const S = { up: 1, leg: 1, waist: 1, belly: 0, fem: 0, cut: 1, age: 0, neck: 1, hs: .82, arm: 1, fore: 1, glute: 1, ...c.shape }, F = S.fem, U = S.up, L = S.leg, B = S.belly, K = .016 / S.cut, A = S.arm * (F ? .8 : 1) * (.55 + .45 * U)
  // ── 身體：先疊骨架大小的底，再一條一條貼上肌肉。臉朝 -z
  const sx = .2 * (.8 + .2 * U), wd = S.waist * (F ? .92 : 1), dz = .8 + .2 * U
  const core = join(.06, ell([0, 1.18, .014], [.15 * (.75 + .25 * U), .165, .1 * dz]), ell([0, 1.0, .008], [.108 * wd, .13, .08 * (.5 + .5 * wd)]), ell([0, .885, .01], [(F ? .136 : .124) * (.6 + .4 * wd), .085, .088]), ...(B ? [ell([0, 1.015, -.035 * B], [.118 + .05 * B, .145, .088 + .062 * B])] : []))
  const pec = F ? mirror(join(.03, ell([.058, 1.158, -.072], [.06, .054, .044]), mus([.03, 1.225, -.062], [.19, 1.275, -.028], .042, .032))) : mirror(join(.022, mus([.012, 1.185, -.088], [.18, 1.262, -.052], .06 * (.7 + .3 * U), .046 * U), mus([.02, 1.155, -.084], [.155, 1.185, -.058], .05, .042 * U)))
  const back = [mirror(mus([.055, .965, .045], [sx * .96, 1.225, .025], .07 * (.6 + .4 * U), .05 * (.5 + .5 * U), [.5, 0, .86])), mirror(mus([.03, .9, .075], [.034, 1.2, .1], .03, .026)), mirror(mus([.03, 1.19, .098], [.16, 1.262, .082], .045, .034 * U)), mirror(mus([.02, 1.13, .092], [.05, 1.36, .07], .045, .034 * U))]
  const side = F || B > .6 ? [] : [0, 1, 2].map(i => mirror(mus([.118 + .008 * i, 1.088 + .036 * i, -.06 + .004 * i], [.15 + .01 * i, 1.118 + .034 * i, -.03 + .006 * i], .015, .016, [.7, 0, -.7])))
  const abs6 = B > .6 ? [] : [0, 1, 2].map(i => mirror(ell([.033 - .002 * i, 1.1 - .052 * i, -.082 - .002 * (1 - i) - .055 * B + .004 * (i > 1)], [.031, .0245, .017 * (F ? .6 : 1)]))).concat([mirror(mus([.03, .975, -.076 - .04 * B], [.016, .9, -.08], .026, .012)), mirror(mus([.098 * wd, .925, -.05], [.118 * wd, 1.07, -.035], .033, .03, [.6, 0, -.8]))])
  const at = (u, v = 0, w = 0) => [sx + u, 1.285 + v, .012 - w], up = (v, w) => [0, v, -w], tr = F ? .72 : .9, trap = [mirror(mus([.028, 1.395, .035], [sx * .86, 1.298, .03], .042 * tr * (.5 + .5 * U), .036 * tr * U, [.3, 1, .1]))], collar = mirror(cone([.018, 1.282, -.062], [sx * .66, 1.306, -.03], .0075, .0075)), D = A * (F ? 1.15 : 1.04)
  const delt = mirror(join(K * .8, mus(at(-.05, .012, .036), at(.125 * D, -.004, .018), .04 * D, .036 * D, up(.5, 1)), mus(at(-.035, .03, 0), at(.14 * D, .004, 0), .042 * D, .04 * D, up(1, 0)), mus(at(-.05, .012, -.036), at(.125 * D, -.004, -.018), .04 * D, .036 * D, up(.5, -1))))
  const glute = mirror(mus([.05, .9, .07], [.085, .795, .068], .072 * S.glute, .052 * S.glute, [.2, 0, 1]))
  // 手臂：雕的時候平舉，遊戲裡多半舉著手，肩膀才不會擠扁；u 沿手臂、v 朝上（彎手肘的內側）、w 朝前
  const fo = S.fore * A
  const arms = mirror(join(K, cone(at(.02), at(.25), .04 * A, .033 * A), mus(at(.055, .022 * A, .012), at(.235, .02 * A, .01), .037 * A, .043 * A, up(1, .35)), mus(at(.03, -.022 * A, .016), at(.215, -.022 * A, .012), .03 * A, .036 * A, up(-1, .45)), mus(at(.02, -.02 * A, -.02), at(.235, -.018 * A, -.018), .034 * A, .038 * A, up(-.8, -.6)), cone(at(.245), at(.485), .032 * fo, .0225 * (.5 + .5 * fo)), mus(at(.215, .014 * fo, -.008), at(.415, .012 * fo, -.004), .033 * fo, .034 * fo, up(1, -.3)), mus(at(.245, -.014 * fo, .01), at(.43, -.008, .006), .031 * fo, .03 * fo, up(-1, .3)), ell(at(.25, -.02, 0), .024 * A)))
  const hd = .9 + .18 * A, H = (u, v = 0, w = 0) => at(.485 + u * hd, v * hd, w * hd), hands = mirror(join(.0055, join(.011, cone(H(-.02), H(.02), .022 * hd, .024 * hd), ...[-1.5, -.5, .5, 1.5].map(i => cone(H(.03, 0, i * .01), H(.082, .002, i * .0185), .017 * hd, .0155 * hd))), ...[-1.5, -.5, .5, 1.5].flatMap(i => { const l = .046 - .004 * abs(i - .3); return [cone(H(.084, .002, i * .0195), H(.084 + l * .62, .016, i * .0215), .0118 * hd, .0112 * hd), cone(H(.084 + l * .62, .016, i * .0215), H(.084 + l * .62, .043, i * .021), .0112 * hd, .0104 * hd), cone(H(.084 + l * .62, .043, i * .021), H(.09, .05, i * .0205), .0104 * hd, .0094 * hd)] }), mus(H(.015, .006, .02), H(.06, .012, .036), .014 * hd, .015 * hd), cone(H(.05, .012, .036), H(.088, .03, .046), .0132 * hd, .012 * hd), cone(H(.088, .03, .046), H(.1, .058, .03), .012 * hd, .0104 * hd)))
  // 腿
  const q4 = (.35 + .65 * L), legs = mirror(join(K * 1.2, cone([.096, .84, .004], [.104, .48, .002], .08 * q4, .047 * (.6 + .4 * L)), mus([.148, .84, -.012], [.132, .53, -.016], .04 * L, .046 * q4, [.8, 0, -.5]), mus([.105, .86, -.045], [.104, .545, -.045], .045 * L, .036 * L), mus([.076, .68, -.028], [.078, .505, -.034], .032 * L, .034 * L, [-.5, 0, -.8]), mus([.078, .82, .05], [.088, .5, .032], .038 * L, .038 * L, [-.3, 0, 1]), mus([.128, .8, .05], [.122, .5, .03], .036 * L, .036 * L, [.4, 0, 1]), ell([.064, .755, .004], [.05 * q4, .1, .062 * q4]), ell([.104, .47, -.032], [.033, .038, .022]), cone([.104, .47, .004], [.106, .1, .012], .04 * (.6 + .4 * L), .029), mus([.13, .455, .022], [.122, .25, .026], .03 * L, .036 * L, [.5, 0, .85]), mus([.084, .46, .024], [.092, .225, .028], .03 * L, .038 * L, [-.5, 0, .85]), mus([.112, .44, -.018], [.11, .16, -.01], .02, .02)))
  const feet = mirror(join(.007, join(.026, cone([.106, .1, .012], [.106, .06, .018], .03, .034), ell([.106, .034, .034], [.034, .034, .037]), cone([.108, .052, .004], [.113, .027, -.092], .036, .026), ell([.114, .021, -.104], [.046, .021, .036])), ...[0, 1, 2, 3, 4].map(i => ell([.085 + i * .0172, .018, -.143 + i * i * .0033], i ? [.0088, .01, .016] : [.0132, .0135, .021]))))
  const nk = S.neck * (F ? .76 : 1), neck = join(.02, cone([0, 1.25, .03], [0, 1.46, .018], .078 * nk, .066 * nk), mirror(mus([.016, 1.275, -.05], [.062 * nk, 1.42, .0], .018 * nk, .02 * nk)))
  const torso = join(K, join(.03, core, ...back), pec, ...abs6, ...side), bodyF = clip(join(K, join(.022, torso, glute, legs), join(.03, neck, ...trap), delt, collar), ell([0, .985, -.1 - .085 * B], [.006, .009, .022]), .008), whole = join(.02, bodyF, arms)
  // ── 頭：顱、臉、下顎、顴骨、眉骨、眼窩、鼻、耳；嘴是真的挖開，有嘴唇和牙齒
  const G = { mouth: 'grin', jaw: 1, chin: 1, nose: 1, brow: {}, lid: 0, cheek: 1, ...c.face }, N = G.nose * (F ? .82 : 1), J = G.jaw * (F ? .8 : 1), ch = G.chin * (F ? .74 : 1), old = F ? S.age : 1
  const base = join(.045, ell([0, 1.538, .016], [.108, .114, .13]), ell([0, 1.465, -.03], [.086, .1, .096]), mirror(cone([.074 * J, 1.44, .004], [.044 * J, 1.392, -.074], .03, .03)), ell([0, 1.38, -.094], [.034 * ch, .026 * ch, .028 * ch]))
  const M = { grin: { w: .037, up: u => .008 + .006 * u * u, lo: u => -.022 + .03 * u * u, top: .0155 }, clench: { w: .037, up: u => .01 + .002 * u * u, lo: u => -.014 + .012 * u * u, top: .011, low: 1 }, roar: { w: .037, up: u => .019 - .008 * u * u, lo: u => -.036 + .024 * u * u, top: .0165, low: 1, tongue: 1 }, oh: { w: .019, up: u => .02 * Math.sqrt(max(0, 1 - u * u)), lo: u => -.02 * Math.sqrt(max(0, 1 - u * u)), top: .006 }, smirk: { w: .032, shut: 1, up: u => .002 + .006 * u + .004 * u * u, lo: u => .0016 + .006 * u + .004 * u * u }, smile: { w: .035, shut: 1, up: u => .0015 + .0085 * u * u, lo: u => .0085 * u * u }, pout: { w: .018, shut: 1, up: u => .0015 - .004 * u * u, lo: u => -.004 * u * u } }[G.mouth], my = 1.413, mg = (x, y) => { const u = clamp(x / M.w, -1.3, 1.3), v = y - my; return max(v - M.up(u), M.lo(u) - v, abs(x) - M.w) * .88 }
  const socket = mirror(ell([.043, 1.5, -.142], [.031, .021, .026])), cheeks = mirror(join(.02, ell([.06, 1.474, -.082], [.032, .022, .03]), ...(M.shut ? [] : [ell([.055, 1.448, -.1], [.024 * G.cheek, .021, .022])])))
  const shell = join(.014, clip(join(.02, base, cheeks, mirror(cone([.014, 1.531, -.121], [.07, 1.534, -.096], F ? .011 : .0155, F ? .011 : .014))), socket, .022), ...(old ? [mirror(cone([.032, 1.437, -.117], [.052, 1.41, -.1], .009, .008))] : [])), lipy = ell([0, my, -.1], [.042, .026, .036])
  const nose = join(.008, cone([0, 1.515, -.126], [0, 1.468, -.15 - .006 * (N - 1)], .0095 * N, .0125 * N), ell([0, 1.461, -.153 - .008 * (N - 1)], [.0155 * N, .0135 * N, .015 * N]), mirror(ell([.0145 * N, 1.457, -.141], [.0095 * N, .0095 * N, .0125])))
  const face = clip(clip(join(.012, join(.02, shell, lipy), nose), mirror(ell([.0075 * N, 1.4495, -.15], [.0042 * N, .006, .006])), .004), bound((x, y, z) => M.shut ? 1 : max(mg(x, y), z + .06), [-.05, 1.36, -.2], [.05, 1.46, -.06]), .005)
  const ears = mirror(join(.008, clip(ell([.118, 1.492, .012], [.014, .036, .024]), (x, y, z) => hypot((x - .132) / .01, (y - 1.497) / .022, (z - .006) / .013) - 1, .008), ell([.117, 1.463, .004], [.0095, .013, .011]))), skull = join(.012, face, ears)
  const skin = lin(c.skin), red = mix(skin, [skin[0], skin[1] * .5, skin[2] * .42], .8), pale = mix(skin, [1, .9, .82], .25), deep = skin.map((v, i) => v * [.72, .6, .55][i]), lip = c.lip ? lin(c.lip) : mix(skin, lin('#b0403a'), .5)
  const wob = (x, y, z) => .5 + .5 * sin(x * 23 + sin(z * 19) * 1.3) * sin(y * 21 + sin(x * 17))
  // 膚色不是單一顏色：關節、臉頰、鼻頭偏紅，肌肉交界偏深，再加上各人的曬痕
  const tone = (x, y, z) => { const a = abs(x); let q = mix(mix(skin, red, .62 * max(near(a, y, z, sx + .25, 1.27, .03, .06), near(a, y, z, .104, .47, -.05, .07), near(a, y, z, sx + .59, 1.29, 0, .07), near(a, y, z, .113, .015, -.13, .07), near(a, y, z, sx + .04, 1.35, 0, .08) * .5)), pale, .2 * wob(x, y, z)); if (!F && y > 1.1 && z < -.05) { const r = hypot(a - .098, y - 1.178); q = mix(q, mix(skin, lin('#7a3b2c'), .5), step(.0145, .011, r)) } const t = c.tan?.(x, y, z); return t ? mix(q, mix(skin, [1, .86, .76], .62), t) : q }
  const faceTone = (x, y, z) => { const a = abs(x); let q = mix(mix(skin, red, .8 * clamp(max(near(a, y, z, .06, 1.457, -.1, .045) * 1.1, near(x, y, z, 0, 1.46, -.155, .032) * 1.1, near(a, y, z, .125, 1.49, .02, .045)))), pale, .16 * wob(x, y, z)); if (c.stubble && y < 1.47 && z < .03) q = mix(q, mix(skin, lin(c.hair), .55), c.stubble * step(1.47, 1.44, y - .05 * step(.05, .1, a)) * step(1.33, 1.37, y)); if (c.freckles && y > 1.42 && y < 1.5 && z < -.06) { const u = x / .009, v = y / .009, i = floor(u), j = floor(v), h = sin(i * 127.1 + j * 311.7) * 43758.5, e = h - floor(h); if (e > .55 && hypot(u - i - .5, v - j - .5) < .34) q = mix(q, lin('#b8683c'), .55) } return q }
  P(whole, tone, { h: .0115 }); P(hands, tone, { h: .0084, bones: [4, 6] }); P(feet, tone, { h: .0105, bones: [8, 10] }); P(skull, faceTone, { h: .0078, bones: [2] })
  const decal = (e, g, col, o = {}) => { const on = o.on || skull, f = clip(o.thin ? bound((x, y, z) => on(x, y, z) - e * clamp(.12 - g(x, y, z) / .034, .12), on.lo.map(v => v - e), on.hi.map(v => v + e)) : grow(on, e), (x, y, z) => (o.h || .006) * 2.4 - g(x, y, z), .001); if (o.lo) { f.lo = o.lo; f.hi = o.hi } P(f, col, { bones: [2], h: .006, edge: g, ...o }) } // 網格多留一圈，邊緣由著色器裁，線條才平滑
  // 眼睛：眼白、虹膜、瞳孔、反光各自一塊，邊緣才會俐落；眼皮蓋住上緣
  const ex = .0425, ey = 1.499, ez = -.1035, er = F ? .0285 : .0262, ir = F ? 1.14 : 1; P(mirror(ell([ex, ey, ez], er)), '#f6f2ec', { kind: 'gloss', h: .0055, bones: [2] }); P(mirror(ell([ex - .002, ey, ez - er + .006], [.0128 * ir, .0134 * ir, .0072])), c.eye, { kind: 'gloss', h: .0034, bones: [2] }); P(mirror(ell([ex - .002, ey, ez - er + .002], [.0063 * ir, .0067 * ir, .0043])), '#0b090c', { kind: 'gloss', h: .0024, bones: [2] }); for (const s of [-1, 1]) P(ell([s * ex - .005, ey + .0055, ez - er - .001], [.0027, .003, .0018]), '#ffffff', { kind: 'gloss', h: .0014, bones: [2] })
  const lid = (r, g) => clip(ell([ex, ey, ez], r), g, .002), tilt = G.brow.a || 0, edge = (x, y) => y - (ey + .0125 - .009 * G.lid - (abs(x) - ex) ** 2 * 7 + (abs(x) - ex) * (F ? .14 : .1 + tilt * .35)); P(mirror(lid(er + .0042, edge)), (x, y) => edge(x, y) < .0042 ? lin(F ? '#120c0c' : '#2a1a14') : mix(skin, red, .4), { h: .0042, bones: [2] }); P(mirror(lid(er + (old ? .003 : .0018), (x, y) => ey - (old ? .0125 : .016) + .005 * G.lid - y)), () => mix(skin, red, old ? .45 : .2), { h: .0042, bones: [2] })
  if (F) P(mirror(join(.001, cone([ex + .02, ey + .009, ez - .017], [ex + .034, ey + .018, ez - .008], .003, .0012), cone([ex + .014, ey + .0115, ez - .021], [ex + .024, ey + .0225, ez - .019], .0026, .001))), '#120c0c', { h: .0024, bones: [2] }) // 睫毛
  const bt = (G.brow.t || 1) * (F ? .0042 : .0072), brow = lin(c.brow || c.hair); for (const s of [-1, 1]) { const rise = (G.brow.up || 0) + (s > 0 ? G.brow.one || 0 : 0), pt = [0, .33, .66, 1].map(u => { const x = .015 + .06 * u, y = 1.5395 + rise + tilt * .032 * (u - .35) + .007 * sin(u * 2.8); let z = -.17; while (z < 0 && shell(x, y, z) > .001) z += .001; return [s * x, y, z] }); P(join(.004, ...pt.slice(1).map((p, i) => cone(pt[i], p, bt * (1 - .1 * i), bt * (i > 1 ? .45 : .9 - .1 * i)))), (x, y, z) => mix(brow, brow.map(v => v * .5), .5 + .5 * sin(x * 900 + y * 500)), { kind: 'hair', h: .0036, bones: [2] }) }
  const lipR = (F ? .0052 : .0048) * (G.lips || 1), box2 = [[-.055, 1.355, -.19], [.055, 1.465, -.07]], flesh = join(.012, join(.02, shell, lipy), nose)
  P(bound((x, y, z) => hypot(abs(mg(x, y)) * (y > my ? 1.15 : .9), flesh(x, y, z) + .001) - lipR * (y > my ? .85 : 1.1), ...box2), () => lip, { h: .0032, bones: [2] })
  if (!M.shut) {
    const inside = e => (x, y, z) => max(abs(flesh(x, y, z) + e) - .004, mg(x, y) - .004)
    P(bound((x, y, z) => max(abs(flesh(x, y, z) + .034) - .003, mg(x, y) - .012), [-.06, 1.34, -.17], [.06, 1.47, -.05]), M.tongue || G.mouth === 'grin' ? (x, y) => y < my - .012 ? lin('#d4606a') : lin('#4a1016') : () => lin('#4a1016'), { kind: 'gloss', h: .0045, bones: [2] })
    const gap = x => .0016 * (1 - min(1, abs(sin((x / .0098) * PI / 1)) * 3.2)), row = lower => bound((x, y, z) => { const u = clamp(x / M.w, -1, 1), v = y - my, line = lower ? M.low ? M.lo(u) + .0105 : -1 : M.up(u) - M.top * (1 - .25 * u * u); return max(abs(flesh(x, y, z) + .0095) - .0038 + gap(x + (lower ? .003 : 0)), mg(x, y) - .003, lower ? v - min(line, M.up(u) - M.top * (1 - .25 * u * u) - .0012) : line - v) }, ...box2); P(row(0), '#fffdf7', { kind: 'gloss', h: .0029, bones: [2] }); if (M.low) P(row(1), '#fbf7ee', { kind: 'gloss', h: .0029, bones: [2] })
  }

  // ── 泳褲或連身泳衣：比身體大一圈，邊緣俐落、褲管外張
  const q = c.swim, u = lin(q.color), one = q.type === 'one' || q.type === 'singlet', low = q.type === 'singlet' ? .67 : q.type === 'trunks' ? .69 : 0, bulk = join(K, join(.022, torso, glute, legs), delt)
  const suit = !one && !low ? grow(join(.035, core, glute, legs), .0075) : low ? join(.03, grow(join(.05, core, torso, glute), .0085), grow(legs, .011)) : grow(bulk, .0068)
  const top = (x, y, z) => { const a = abs(x), t = z < 0 ? 1.225 - .055 * step(.085, 0, a) : 1.2 - .11 * step(.1, 0, a); return max(min(y - t, abs(a - .1) - .018), a - sx * .78 - .03 * step(1.18, 1.1, y)) }, hem = (x, y) => low ? low - y : .775 + .1 * step(.045, .165, abs(x)) - y, waist = .945 - .012 * (1 + B) * 1.2, cut = one ? (x, y, z) => max(top(x, y, z), hem(x, y)) : (x, y, z) => max(y - waist + (z < 0 ? .02 * B : -.012), hem(x, y))
  P(clip(suit, (x, y, z) => min(.024 - cut(x, y, z), !low || y > .765 ? 1 : abs(x) - .006), .003), () => u, { kind: 'cloth', h: .0094, pat: PATTERN.indexOf(q.pattern || 'plain') + (q.type === 'trunks' ? 8 : 0), edge: cut })
  parts[0].hide = (x, y, z) => cut(x, y, z) < -.016 // 泳裝底下的皮膚不要，彎腰時才不會穿出來
  if (q.type === 'trunks') { const z = -.1 - .088 * B; P(join(.004, cone([-.006, .9, z], [-.026, .835, z - .012], .0042), cone([.006, .9, z], [.03, .842, z - .012], .0042), ell([0, .9, z - .002], .0085)), c.trim, { kind: 'cloth', h: .0048, bones: [0] }) }

  // ── 頭髮、鬍子、泳帽
  const hairCol = c.hair, hair = lin(hairCol), hairShade = (x, y, z) => mix(hair, hair.map(v => v * .55), .5 + .5 * sin(Math.atan2(x, z) * 34 + y * 40 + sin(y * 60) * 1.5))
  const cap = (e, { front, back, wave = 0, bald }) => decal(e, (x, y, z) => { const t = step(-.075, .07, z), a = abs(x), side = step(.075, .115, a) * step(-.09, -.05, z) * (z < .0 ? 1 : 0); let line = front + (back - front) * t - side * (front - 1.5) * step(-.02, -.05, z); if (hypot((y - 1.49) / .04, (z - .01) / .025) < 1 && a > .09) return .01; return max(line - y, bald ? y - bald - .02 * (z > 0) : -1) }, hairShade, { kind: 'hair', thin: 1, h: .0095, on: wave ? bound((x, y, z) => base(x, y, z) - wave * sin(Math.atan2(x, z) * 17 + y * 30), base.lo.map(v => v - .01), base.hi.map(v => v + .01)) : base })
  const locks = (list, o = {}) => { const tip = o.tip && lin(o.tip); P(join(o.k ?? .014, ...list.map(([a, b, r, s]) => cone(a, b, r, s))), tip ? (x, y, z) => mix(hairShade(x, y, z), tip, step(.02, .06, base(x, y, z))) : hairShade, { kind: 'hair', h: o.h || .0085, bones: o.bones || [2], hang: o.at }) }
  const beard = (e, line) => decal(e, (x, y, z) => Math.max(y - line - .055 * step(.06, .1, abs(x)) - .012 * step(.03, 0, abs(x)) * (z < -.1), z - .02, 1.345 - y, (1 - hypot(x / .043, (y - 1.411) / .019)) * .019), hairShade, { kind: 'hair', thin: 1, h: .008 })
  const swimcap = (col, e, paint) => decal(e, (x, y, z) => 1.562 - .1 * step(-.07, .06, z) - y, (x, y, z) => paint?.(x, y, z) || lin(col), { kind: 'rubber', thin: 1, h: .01, on: join(.02, base, ears) })
  const bust = join(.03, core, neck, ...trap, pec), onto = ([x, y, z], e) => { const l = hypot(x, z - .012), d = [x / l, (z - .012) / l]; let q = .03; while (bust(d[0] * q, y, .012 + d[1] * q) < e && q < .4) q += .001; return [d[0] * q, y, .012 + d[1] * q] }
  const NR = .078 * nk + .022, drape = (a, e, y0) => { const x = NR * sin(a), c = cos(a), fall = (x, z) => { let y = 1.5; while (bust(x, y, z) > e && y > 1.1) y -= .0015; return y }; if (c <= 0) { const z = .03 - NR * .86 * c; return [x, max(fall(x, z), 1.35), z] } const ys = fall(NR, .03), y = ys - (ys - y0) * c ** 1.15; let z = -.34; while (bust(x, y, z) > e && z < .03) z += .0015; return [x, y, z] }
  const neckline = (r, y0) => join(.002, ...[...Array(24)].map((_, i) => { const at = j => drape(j / 24 * PI * 2, r * .8, y0); return cone(at(i), at(i + 1), r) }))
  c.extra?.({ P, mus, bodyF, at, H, hd, lid, ex, ey, ez, er, lip, ell, cone, box, tor, join, clip, grow, turn, mirror, bound, lin, mix, step, skull, whole, decal, cap, locks, beard, swimcap, neckline, drape, onto, hairCol, S })

  // ───────── 網格、權重、縫隙陰影 ─────────
  const out = { pos: [], nor: [], col: [], mat: [], bone: [], weight: [], idx: [] }, seg = BONES.map(b => ({ a: b.at, b: b.end, r: b.r }))
  const all = (x, y, z) => { let d = 1; for (const f of solids) { let o = 0; for (let i = 0; i < 3; i++) { const v = [x, y, z][i], e = max(f.lo[i] - v, v - f.hi[i], 0); o += e * e } if (o < d * d || d < 0 && !o) d = min(d, f(x, y, z)) } return d }
  for (const p of parts) {
    const m = net(p.f, p.h * 1.25), off = out.pos.length / 3
    for (let i = 0; i < m.pos.length; i += 3) {
      const raw = m.pos.slice(i, i + 3), [x, y, z] = p.head ? raw.map(put) : raw, n = m.nor.slice(i, i + 3); out.pos.push(x, y, z); out.nor.push(...n)
      let ao = 1; for (const d of [.012, .035, .09]) ao *= clamp(1 - .7 * (d - all(x + n[0] * d, y + n[1] * d, z + n[2] * d)) / d * (.06 / (.03 + d)), .3); const col = p.col(...raw)
      out.col.push(...col.map(v => Math.round(clamp(v) ** (1 / 2.2) * 255)), 255); out.mat.push(KIND[p.kind], p.pat || 0, Math.round(clamp(ao) * 255), p.edge ? max(1, Math.round(clamp(.5 + p.edge(...raw) * 14) * 255)) : 0)
      let ws
      if (p.hang) { const k = step(.01, .09, hypot(raw[0] - p.hang[0], raw[1] - p.hang[1], raw[2] - p.hang[2])); ws = [[2, 1 - k], [11, k]] }
      else if (p.bones?.length === 1) ws = [[p.bones[0], 1]]
      else {
        ws = seg.map((s, j) => { if (p.bones ? !p.bones.includes(j) : BONES[j].extra || j > 2 && j < 11 && x * s.a[0] < -.0001 && abs(x) > .012) return [j, 0]; const X = s.b.map((v, e) => v - s.a[e]), l = X[0] ** 2 + X[1] ** 2 + X[2] ** 2, h = clamp(((x - s.a[0]) * X[0] + (y - s.a[1]) * X[1] + (z - s.a[2]) * X[2]) / l), d = max(0, hypot(x - s.a[0] - X[0] * h, y - s.a[1] - X[1] * h, z - s.a[2] - X[2] * h) - s.r); return [j, 1 / (d + .032) ** 4 * (x * s.a[0] < 0 ? 0 : 1)] }).sort((a, b) => b[1] - a[1]).slice(0, 4)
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
