// 離線雕水豚（其他動物在 make/blender/beach.py），存成 docs/beast.bin。改完造型後執行 node make/beast.mjs
// 正面朝 -z，腳下或水面是 y=0，單位公尺
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { clamp, step, bound, ell, cone, box, tor, join, clip, turn, mirror, lin, mix, near, net } from './shape.mjs'
const { abs, hypot, sin, cos, PI, min, max } = Math, KIND = { gloss: 0, skin: 12, fur: 13, wood: 3, cloth: 7 }
const move = (f, x, y, z) => bound((a, b, c) => f(a - x, b - y, c - z), [f.lo[0] + x, f.lo[1] + y, f.lo[2] + z], [f.hi[0] + x, f.hi[1] + y, f.hi[2] + z])
const noise = (x, y, z) => sin(x * 31 + sin(y * 23) * 2) * sin(y * 29 + sin(z * 19) * 2) * sin(z * 27 + x * 11)

// ───────── 水豚：頭是方的、眼睛又高又小、一臉沒事。頭和身體分開，特寫時頭要夠細 ─────────
const EYE = [.0765, .05, .004], AX = [.925, .17, -.34], UPY = (() => { const k = AX[1], v = [-AX[0] * k, 1 - AX[1] * k, -AX[2] * k], l = hypot(...v); return v.map(q => q / l) })()
// 眼睛自己的座標：往外、往上、離眼軸多遠
const eyeAt = (x, y, z) => { const q = [abs(x) - EYE[0], y - EYE[1], z - EYE[2]], o = q[0] * AX[0] + q[1] * AX[1] + q[2] * AX[2], u = q[0] * UPY[0] + q[1] * UPY[1] + q[2] * UPY[2], r2 = q[0] ** 2 + q[1] ** 2 + q[2] ** 2; return [o, u, Math.sqrt(max(0, r2 - o * o - u * u)), Math.sqrt(r2)] }
const lipY = z => -.06 + .024 * step(-.13, -.02, z), noseAt = (x, y, z) => hypot(x / 1.5, (y - .03) / .9, (z + .2) / 1.3)
function capy() {
  const skull = join(.065, ell([0, .018, .05], [.082, .088, .125]), box([0, -.006, -.088], [.063, .072, .096], .05), mirror(ell([.036, -.03, -.01], [.052, .068, .12])), ell([0, -.074, -.075], [.044, .03, .085]), cone([0, -.01, .12], [0, -.15, .58], .098, .21))
  const lips = join(.012, mirror(ell([.027, -.03, -.172], [.031, .034, .028])), ell([0, -.079, -.15], [.032, .02, .034])), nose = join(.02, ell([0, .032, -.182], [.03, .018, .017]), mirror(ell([.026, .036, -.182], [.016, .016, .017])))
  const brow = mirror(ell([.064, .07, .006], [.021, .015, .044])), ear = mirror(clip(ell([.063, .116, .092], [.02, .034, .026]), bound((x, y, z) => hypot((x - .074) / .8, y - .123, z - .078) - .021, [-1, -1, -1], [1, 1, 1]), .008))
  const socket = bound((x, y, z) => eyeAt(x, y, z)[3] - .018, [-1, -1, -1], [1, 1, 1]), nostril = mirror(cone([.015, .024, -.207], [.034, .041, -.194], .005, .0085))
  const split = bound((x, y, z) => max(abs(x) - .0012, y - .018, lipY(z) - y, z + .178), [-1, -1, -1], [1, 1, 1]), mouth = bound((x, y, z) => max(abs(y - lipY(z)) - .0024, z + .012), [-1, -1, -1], [1, 1, 1])
  let head = join(.02, join(.03, skull, brow, ear), lips); head = join(.012, head, nose); for (const [hole, k] of [[socket, .006], [nostril, .008], [split, .006], [mouth, .008]]) head = clip(head, hole, k)
  const coat = (x, y, z) => {
    const a = abs(x), n = noise(x * .6, y * .6, z * .6) * .5 + .5; let c = mix(lin('#5f4630'), lin('#7f6145'), n); c = mix(c, lin('#9a8064'), .6 * step(-.01, -.09, y) * step(.14, .0, z)); c = mix(c, lin('#94785a'), .45 * near(a, y, z, .075, -.01, -.02, .07)) // 臉頰和下巴比較淡
    c = mix(c, lin('#4b382b'), .6 * step(.065, .03, noseAt(x, y, z))); c = mix(c, lin('#b39a7c'), .5 * step(.036, .024, eyeAt(x, y, z)[3]) * step(.0, .012, eyeAt(x, y, z)[0])) // 鼻梁深、眼圈淡
    c = mix(c, lin('#43332b'), .9 * step(.03, .02, noseAt(x, y, z))); c = mix(c, lin('#4a3022'), .7 * near(a, y, z, .07, .12, .088, .034)); c = mix(c, lin('#7d5546'), .8 * step(.024, .017, hypot(a - .07, y - .121, z - .078)))
    if (abs(y - lipY(z)) < .0065 && z < .0) c = mix(c, lin('#2a1a14'), .85); if (a < .006 && y < .02 && y > lipY(z) && z < -.165) c = mix(c, lin('#2a1a14'), .7); if (hypot(a - .027, y - .034, z + .2) < .02) c = mix(c, lin('#120b09'), .75 * step(.02, .012, hypot(a - .027, y - .034, z + .204))); return c
  }
  const P = [[head, coat, 'fur', .0054, 1]], A = [EYE[0] - .03, EYE[1] - .03, EYE[2] - .03], B = [EYE[0] + .03, EYE[1] + .03, EYE[2] + .03]
  P.push([mirror(ell(EYE, .0192)), (x, y, z) => { const [o, u, s] = eyeAt(x, y, z), r = Math.atan2(hypot(u * 1.5, s), o), w = Math.atan2(hypot(u, s), o); return r < .6 ? lin('#050303') : mix(mix(lin('#4a2c17'), lin('#23130b'), step(.5, .85, w)), lin('#0d0705'), step(.85, 1.05, w)) }, 'gloss', .0022, 0])
  const lids = bound((x, y, z) => { const [o, u, s, r] = eyeAt(x, y, z), edge = .0065 - s * s * 18, up = max(r - .0216, edge - u); return max(up, .0192 - r - .002, -o - .002) }, A, B) // 上眼皮蓋住三分之一，看起來很淡定
  P.push([mirror(lids), (x, y, z) => { const [, u, s] = eyeAt(x, y, z); return mix(lin('#2a1a13'), lin('#6b4a34'), step(.002, .01, abs(u - .0065 + s * s * 18))) }, 'skin', .0022, 0])
  const body = join(.16, ell([0, -.2, .52], [.2, .215, .36]), ell([0, -.19, .86], [.21, .225, .24]), cone([0, -.05, .2], [0, -.16, .42], .12, .18), mirror(cone([.12, -.3, .36], [.13, -.5, .3], .06, .042)), mirror(cone([.13, -.28, .88], [.15, -.5, .84], .09, .05)), mirror(ell([.13, -.52, .27], [.045, .025, .07])), mirror(ell([.15, -.52, .8], [.045, .028, .09])))
  P.push([body, (x, y, z) => mix(mix(lin('#553922'), lin('#83602f'), clamp(.5 + noise(x * .4, y * .4, z * .4) * .5)), lin('#9a7544'), .5 * step(-.2, -.4, y)), 'fur', .017, 1])
  return P
}
const head = {}, chunks = []; let at = 0 // capy 是特寫用的細頭，buddy 是賽道上用的整隻
for (const [name, [make, rough]] of Object.entries({ capy: [() => capy().slice(0, -1), 1], buddy: [capy, 2.3] })) {
  const pos = [], nor = [], col = [], kind = [], fur = [], idx = []
  for (const [f, paint, k, h, hair] of make()) { const m = net(f, h * rough), off = pos.length / 3; for (let i = 0; i < m.pos.length; i += 3) { const p = m.pos.slice(i, i + 3); pos.push(...p); nor.push(...m.nor.slice(i, i + 3)); col.push(...paint(...p).map(v => Math.round(255 * clamp(v) ** (1 / 2.2)))); kind.push(KIND[k]); const a = abs(p[0]); fur.push(Math.round(255 * hair * (hair ? clamp(.28 + .72 * step(-.17, .06, p[2])) * step(.019, .027, eyeAt(...p)[3]) * step(.022, .036, noseAt(...p)) * (.35 + .65 * step(.05, .075, hypot(p[0], p[1] + .03, p[2] + .2))) * (p[1] > .1 && p[2] < .14 ? .35 : 1) : 1))) } for (const i of m.idx) idx.push(i + off) }
  const n = pos.length / 3, put = (T, a) => { const b = Buffer.from(new T(a).buffer), pad = (4 - b.length % 4) % 4; chunks.push(b, Buffer.alloc(pad)); const s = at; at += b.length + pad; return [s, a.length] }, delta = (a, k) => a.map((v, i) => i < k ? v : v - a[i - k])
  if (n > 65535) throw new Error(name + ' 太多頂點')
  head[name] = { n, pos: put(Int16Array, delta(pos.map(v => Math.round(v * 12000)), 3)), nor: put(Int8Array, nor.map(v => Math.round(v * 127))), col: put(Uint8Array, col), kind: put(Uint8Array, kind), fur: put(Uint8Array, fur), idx: put(Int16Array, delta(idx, 1).map(v => v << 16 >> 16)) }; console.log(name, '頂點', n, '三角形', idx.length / 3)
}
const j = Buffer.from(JSON.stringify(head)), pad = (4 - (j.length + 4) % 4) % 4, size = Buffer.alloc(4); size.writeUInt32LE(j.length + pad)
const zip = gzipSync(Buffer.concat([size, j, Buffer.alloc(pad, 32), ...chunks]), { level: 9 }); writeFileSync(new URL('../docs/beast.bin', import.meta.url), zip); console.log('大小', (zip.length / 1e3).toFixed(0), 'KB')
