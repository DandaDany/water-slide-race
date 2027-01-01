// 雕塑工具：距離場的基本形狀、融合和轉成網格。cast.mjs 雕人，beast.mjs 雕動物
const { hypot, abs, min, max, sin, cos } = Math
export const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v) }

// ───────── 形狀 ─────────
export const bound = (f, lo, hi) => { f.lo = lo; f.hi = hi; return f }
export const ell = ([a, b, c], r) => { const [p, q, s] = typeof r === 'number' ? [r, r, r] : r, m = min(p, q, s); return bound((x, y, z) => { x -= a; y -= b; z -= c; const k = hypot(x / p, y / q, z / s), g = hypot(x / p / p, y / q / q, z / s / s); return g < 1e-6 ? -m : k * (k - 1) / g }, [a - p, b - q, c - s], [a + p, b + q, c + s]) }
export const cone = ([a, b, c], [d, e, f], r, s = r) => { const X = d - a, Y = e - b, Z = f - c, l = X * X + Y * Y + Z * Z || 1e-9, m = max(r, s); return bound((x, y, z) => { x -= a; y -= b; z -= c; const h = clamp((x * X + y * Y + z * Z) / l); return hypot(x - X * h, y - Y * h, z - Z * h) - r - (s - r) * h }, [min(a, d) - m, min(b, e) - m, min(c, f) - m], [max(a, d) + m, max(b, e) + m, max(c, f) + m]) }
export const box = ([a, b, c], [p, q, s], r = .02) => bound((x, y, z) => { x = abs(x - a) - p + r; y = abs(y - b) - q + r; z = abs(z - c) - s + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r }, [a - p, b - q, c - s], [a + p, b + q, c + s])
export const tor = ([a, b, c], R, r, sx = 1, sz = 1) => bound((x, y, z) => (hypot(hypot((x - a) / sx, (z - c) / sz) - R, (y - b))) * min(sx, sz) - r, [a - R * sx - r, b - r, c - R * sz - r], [a + R * sx + r, b + r, c + R * sz + r])
export const smin = (a, b, k) => { if (!k) return min(a, b); const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4 }
export const join = (k, ...a) => bound((x, y, z) => { let d = 1e3; for (const f of a) { const l = f.lo, h = f.hi; if (max(l[0] - x, x - h[0], l[1] - y, y - h[1], l[2] - z, z - h[2]) < d + k) d = smin(d, f(x, y, z), k) } return d }, [0, 1, 2].map(i => min(...a.map(f => f.lo[i]))), [0, 1, 2].map(i => max(...a.map(f => f.hi[i]))))
// 一條肌肉：從 a 到 b 的紡錘，w 半寬、d 半厚，n 是厚度朝的方向
export const mus = (a, b, w, d, n = [0, 0, -1]) => {
  const Y = b.map((v, i) => v - a[i]), L = hypot(...Y), y3 = Y.map(v => v / L), q = n[0] * y3[0] + n[1] * y3[1] + n[2] * y3[2], z0 = n.map((v, i) => v - y3[i] * q), zl = hypot(...z0), Z = z0.map(v => v / zl), X = [y3[1] * Z[2] - y3[2] * Z[1], y3[2] * Z[0] - y3[0] * Z[2], y3[0] * Z[1] - y3[1] * Z[0]], c = a.map((v, i) => (v + b[i]) / 2), h = L * .56, m = min(w, d, h), e = [0, 1, 2].map(i => hypot(X[i] * w, y3[i] * h, Z[i] * d))
  return bound((x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const u = (x * X[0] + y * X[1] + z * X[2]) / w, v = (x * y3[0] + y * y3[1] + z * y3[2]) / h, t = (x * Z[0] + y * Z[1] + z * Z[2]) / d, k = hypot(u, v, t), g = hypot(u / w, v / h, t / d); return g < 1e-6 ? -m : k * (k - 1) / g }, c.map((v, i) => v - e[i]), c.map((v, i) => v + e[i]))
}
export const clip = (f, g, k = .02) => bound((x, y, z) => -smin(-f(x, y, z), g(x, y, z), k), f.lo, f.hi) // 去掉 g<0 的部分
export const grow = (f, e) => bound((x, y, z) => f(x, y, z) - e, f.lo.map(v => v - e), f.hi.map(v => v + e))
// 繞某點旋轉（先轉 x 再轉 z）
export const turn = (f, [a, b, c], rx = 0, rz = 0) => { const X = cos(rx), Y = sin(rx), Z = cos(rz), W = sin(rz), m = max(...f.lo.map(abs), ...f.hi.map(abs)) * 1.8; return bound((x, y, z) => { x -= a; y -= b; z -= c; const u = x * Z + y * W, v = -x * W + y * Z; return f(u + a, v * X + z * Y + b, -v * Y + z * X + c) }, [a, b, c].map((v, i) => max(v - .6, -m)), [a, b, c].map(v => v + .6)) }
export const mirror = f => bound((x, y, z) => f(abs(x), y, z), [-f.hi[0], f.lo[1], f.lo[2]], f.hi)

/** 把距離場變成網格，h 是格子大小 */
export function net(f, h) {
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
export const lin = c => { c = parseInt(c.slice(1), 16); return [c >> 16, c >> 8 & 255, c & 255].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }) }
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), near = (x, y, z, a, b, c, r) => clamp(1 - hypot(x - a, y - b, z - c) / r)
