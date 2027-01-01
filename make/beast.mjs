// 離線雕動物：水豚、海豹、螃蟹、河豚、潛水員，存成 docs/beast.bin。改完造型後執行 node make/beast.mjs
// 正面朝 -z，腳下或水面是 y=0，單位公尺
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { clamp, step, bound, ell, cone, box, tor, join, clip, turn, mirror, lin, mix, near, net } from './shape.mjs'
const { abs, hypot, sin, cos, PI, min, max } = Math, KIND = { gloss: 0, skin: 12, fur: 13, wood: 3, cloth: 7 }
const move = (f, x, y, z) => bound((a, b, c) => f(a - x, b - y, c - z), [f.lo[0] + x, f.lo[1] + y, f.lo[2] + z], [f.hi[0] + x, f.hi[1] + y, f.hi[2] + z])
const noise = (x, y, z) => sin(x * 31 + sin(y * 23) * 2) * sin(y * 29 + sin(z * 19) * 2) * sin(z * 27 + x * 11)

// ───────── 水豚：頭是方的、眼睛又高又小、一臉沒事。頭和身體分開，特寫時頭要夠細 ─────────
function capy() {
  const skull = join(.07, ell([0, .018, .05], [.082, .088, .125]), box([0, -.006, -.09], [.064, .074, .098], .052), mirror(ell([.034, -.022, -.01], [.05, .07, .12])), ell([0, -.068, -.07], [.042, .03, .085]), cone([0, -.01, .12], [0, -.15, .58], .098, .21))
  const brow = mirror(ell([.064, .068, .008], [.02, .016, .042])), ear = mirror(clip(ell([.06, .112, .098], [.017, .034, .025]), bound((x, y, z) => hypot((x - .068) / .8, y - .118, z - .088) - .019, [-1, -1, -1], [1, 1, 1]), .008))
  const socket = bound((x, y, z) => hypot(abs(x) - .083, (y - .05) * 1.15, z - .006) - .0155, [-1, -1, -1], [1, 1, 1]), nostril = bound((x, y, z) => hypot((abs(x) - .03) / 1.1, (y - .036) / .7, z + .187) - .0105, [-1, -1, -1], [1, 1, 1])
  const mouth = bound((x, y, z) => max(abs(y + .05 + .012 * step(-.17, -.04, z)) - .0022, z + .015, hypot(x * .2, 0) - .2), [-1, -1, -1], [1, 1, 1])
  const head = clip(clip(clip(join(.03, skull, brow, ear), socket, .006), nostril, .01), bound((x, y, z) => max(mouth(x, y, z), -.5), [-1, -1, -1], [1, 1, 1]), .007)
  const coat = (x, y, z) => { const a = abs(x); let c = mix(lin('#5d3f26'), lin('#8a6238'), clamp(.5 + noise(x * .6, y * .6, z * .6) * .5)); c = mix(c, lin('#a98049'), .55 * step(-.01, -.08, y) * step(.1, .0, z)); c = mix(c, lin('#3a271b'), .8 * clamp(near(x, y, z, 0, .035, -.19, .06) * 1.6)); c = mix(c, lin('#2b1d15'), .75 * max(near(a, y, z, .08, .05, .006, .034), near(a, y, z, .068, .118, .088, .03))); if (abs(y + .05 + .012 * step(-.17, -.04, z)) < .005 && z < -.01) c = mix(c, lin('#21140e'), .8); return c }
  const P = [[head, coat, 'fur', .0058, 1]]
  P.push([mirror(ell([.0745, .0485, .006], .0172)), (x, y, z) => mix(lin('#0b0605'), lin('#2c1508'), near(abs(x), y, z, .09, .044, .0, .02)), 'gloss', .003, 0])
  const lid = mirror(clip(ell([.0752, .0495, .006], .0192), bound((x, y, z) => y - .0515 + (z - .006) * .18, [-1, -1, -1], [1, 1, 1]), .001)); P.push([bound((x, y, z) => max(ell([.0752, .0495, .006], .0192)(abs(x), y, z), .0525 - y - (z - .006) * .15), [-.1, .04, -.02], [.1, .075, .035]), () => lin('#3a2619'), 'skin', .003, .0]) // 上眼皮蓋住三分之一，看起來很淡定
  const body = join(.16, ell([0, -.2, .52], [.2, .215, .36]), ell([0, -.19, .86], [.21, .225, .24]), cone([0, -.05, .2], [0, -.16, .42], .12, .18), mirror(cone([.12, -.3, .36], [.13, -.5, .3], .06, .042)), mirror(cone([.13, -.28, .88], [.15, -.5, .84], .09, .05)), mirror(ell([.13, -.52, .27], [.045, .025, .07])), mirror(ell([.15, -.52, .8], [.045, .028, .09])))
  P.push([body, (x, y, z) => mix(mix(lin('#553922'), lin('#83602f'), clamp(.5 + noise(x * .4, y * .4, z * .4) * .5)), lin('#9a7544'), .5 * step(-.2, -.4, y)), 'fur', .017, 1])
  return P
}
// ───────── 睡著的海豹：側躺的大香腸，眼睛瞇成一條線 ─────────
function seal() {
  const body = join(.22, ell([0, .3, .1], [.42, .33, .78]), ell([0, .24, .78], [.26, .2, .42]), ell([0, .36, -.55], [.27, .26, .34]), ell([0, .42, -.86], [.2, .19, .22])), muzzle = join(.05, mirror(ell([.06, .36, -1.04], [.085, .07, .08])), ell([0, .31, -.98], [.08, .05, .09]))
  const all = join(.07, body, muzzle, mirror(cone([.34, .2, -.2], [.72, .06, .12], .1, .05)), mirror(ell([.66, .06, .1], [.17, .035, .12])), mirror(cone([.08, .2, 1.1], [.2, .12, 1.42], .09, .05)), mirror(ell([.2, .12, 1.42], [.12, .04, .17])))
  const spots = (x, y, z) => { const s = clamp(noise(x * .22 + .4, y * .22, z * .22) * 6 - .9); let c = mix(mix(lin('#8d949a'), lin('#d5d3c8'), step(.4, .12, y)), lin('#2c3138'), s * .85 * step(.1, .35, y)); const a = abs(x), lid = abs(y - .485 + (a - .11) ** 2 * 5) < .014 && a > .05 && a < .18 && z < -.9; if (lid) c = lin('#14161a'); if (near(x, y, z, 0, .415, -1.115, .04) > .3) c = lin('#121417'); if (abs(x) < .004 && y < .4 && z < -1.05) c = lin('#26292d'); return c }
  const whisk = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) whisk.push(cone([s * .1, .36 - i * .018, -1.09], [s * (.3 + i * .01), .39 - i * .05, -1.02], .0045, .002))
  return [[all, spots, 'skin', .024, 0], [join(0, ...whisk), () => lin('#e8e6dc'), 'gloss', .006, 0]]
}
// ───────── 螃蟹：舉著兩隻大螯橫著走 ─────────
function crab() {
  const shell = clip(join(.04, ell([0, .3, 0], [.4, .17, .28]), ...Array.from({ length: 9 }, (_, i) => { const a = PI * (.08 + i / 8 * .84); return cone([cos(a) * .35, .3, -sin(a) * .22], [cos(a) * .43, .31, -sin(a) * .29], .04, .012) })), bound((x, y, z) => y - .17, [-1, -1, -1], [1, 1, 1]), .05)
  const red = lin('#d8401f'), dark = lin('#8c1f12'), tan = lin('#f3c08a'), col = (x, y, z) => mix(mix(red, lin('#f06a2c'), clamp(.5 + noise(x * .3, y * .3, z * .3) * .8)), tan, step(.24, .17, y)), P = [[shell, col, 'gloss', .016, 0]]
  const claw = mirror(join(.03, cone([.36, .28, -.14], [.56, .34, -.3], .05, .055), cone([.56, .34, -.3], [.58, .62, -.36], .05, .06), ell([.56, .74, -.36], [.13, .17, .085]))), pinch = mirror(join(.02, cone([.5, .84, -.36], [.46, 1.06, -.37], .06, .014), cone([.64, .84, -.36], [.6, 1.03, -.37], .045, .012)))
  P.push([claw, (x, y, z) => mix(red, lin('#f2743a'), clamp(y * 1.2 - .3)), 'gloss', .016, 0], [pinch, (x, y, z) => mix(red, lin('#fff0dc'), step(.9, 1.03, y)), 'gloss', .012, 0])
  for (let i = 0; i < 4; i++) { const z = -.04 + i * .09, r = .34; P.push([mirror(join(.015, cone([.3, .24, z], [.58 + i * .01, .4, z + (i - 1.2) * .06], .05, .042), cone([.58 + i * .01, .4, z + (i - 1.2) * .06], [.74, .0, z + (i - 1) * .11], .042, .02))), (x, y) => mix(dark, red, step(.02, .3, y)), 'gloss', .014, 0]) }
  P.push([mirror(cone([.09, .4, -.2], [.11, .58, -.25], .024, .02)), () => red, 'gloss', .01, 0], [mirror(ell([.112, .62, -.255], .06)), (x, y, z) => hypot(abs(x) - .118, y - .622, z + .31) < .026 ? lin('#0c0c10') : lin('#fffdf4'), 'gloss', .008, 0], [bound((x, y, z) => hypot(hypot(x, (y - .29 - x * x * 1.4) * 1) - .0, z + .275) - .0, [-.1, .2, -.3], [.1, .3, -.25]), () => dark, 'gloss', .02, 0].slice(0, 0))
  return P.filter(p => p.length)
}
// ───────── 河豚：一碰就脹成一顆刺球 ─────────
function puffer() {
  const R = .42, body = join(.05, ell([0, .42, 0], [R, R * .95, R]), ell([0, .42, -.4], [.1, .075, .07]), ell([0, .44, .45], [.07, .12, .1])), spikes = []
  for (let i = 0; i < 90; i++) { const y = 1 - (i + .5) / 45, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = [cos(a) * r, y, sin(a) * r]; if (d[2] < -.72) continue; spikes.push(cone([d[0] * R * .95, .42 + d[1] * R * .9, d[2] * R * .95], [d[0] * (R + .13), .42 + d[1] * (R + .12), d[2] * (R + .13)], .036, .012)) }
  const col = (x, y, z) => { const t = step(.3, .5, y), s = clamp(noise(x * .25 + .3, y * .25, z * .25) * 4 - .6); return mix(mix(lin('#fbf6e6'), lin('#e0a52c'), t), lin('#6b4312'), s * t * .9) }
  return [[body, col, 'skin', .018, 0], [join(.012, ...spikes), (x, y) => mix(lin('#fff8e4'), lin('#c98a22'), step(.35, .6, y)), 'gloss', .013, 0], [mirror(ell([.2, .56, -.33], [.1, .11, .08])), (x, y, z) => hypot(abs(x) - .215, y - .56) < .05 && z < -.36 ? lin('#0b0b10') : lin('#ffffff'), 'gloss', .01, 0],
    [join(.01, ell([0, .452, -.475], [.085, .026, .045]), ell([0, .385, -.465], [.07, .026, .045])), () => lin('#d9776a'), 'skin', .008, 0], [ell([0, .419, -.465], [.06, .02, .035]), () => lin('#3a1210'), 'skin', .008, 0], [mirror(ell([.5, .42, .04], [.14, .1, .018])), () => lin('#f2c04a'), 'skin', .012, 0], [ell([0, .46, .6], [.02, .16, .13]), () => lin('#f2c04a'), 'skin', .012, 0]]
}
// ───────── 假扮小鴨的潛水員：小鴨戴在頭上，面罩後面在瞪你 ─────────
function diver() {
  const suit = (x, y, z) => mix(lin('#15181f'), lin('#ffd21f'), (abs(abs(x) - .2) < .02 && y < .42) ? 1 : 0), hood = join(.06, ell([0, .78, 0], [.17, .2, .18]), cone([0, .6, .01], [0, .42, .02], .1, .16), ell([0, .3, .02], [.34, .2, .2]), mirror(cone([.3, .32, 0], [.46, .1, -.14], .095, .08)))
  const face = ell([0, .77, -.055], [.135, .16, .14]), skin = lin('#c98e68'), mask = bound((x, y, z) => box([0, .82, -.175], [.135, .07, .05], .04)(x, y, z), [-.15, .74, -.24], [.15, .9, -.12])
  return [[hood, suit, 'cloth', .016, 0], [face, (x, y, z) => hypot(x / 1.7, y - .69) < .028 ? lin('#8a4030') : skin, 'skin', .012, 0], [clip(mask, bound((x, y, z) => box([0, .82, -.2], [.105, .045, .09], .03)(x, y, z), [-1, -1, -1], [1, 1, 1]), .004), () => lin('#ff6a1f'), 'gloss', .009, 0], [box([0, .82, -.19], [.108, .048, .012], .01), (x, y) => { const a = abs(x), e = hypot((a - .05) / 1.25, y - .818); return e < .011 ? lin('#08080c') : e < .03 ? lin('#fbfbf4') : mix(lin('#7fb6c4'), lin('#d9f2f6'), clamp((y - .78) * 10 + x * 2)) }, 'gloss', .008, 0],
    [join(.02, cone([.06, .67, -.19], [.2, .7, -.14], .024, .022), cone([.2, .7, -.14], [.215, 1.12, -.02], .022, .022)), (x, y) => y > 1.02 ? lin('#ff3b30') : lin('#ffd21f'), 'gloss', .01, 0]]
}

const head = {}, chunks = []; let at = 0 // capy 是特寫用的細頭，buddy 是賽道上用的整隻
for (const [name, [make, rough]] of Object.entries({ capy: [() => capy().slice(0, -1), 1], buddy: [capy, 2.3], seal: [seal, 1.25], crab: [crab, 1.7], puffer: [puffer, 1.7], diver: [diver, 1.6] })) {
  const pos = [], nor = [], col = [], kind = [], fur = [], idx = []
  for (const [f, paint, k, h, hair] of make()) { const m = net(f, h * rough), off = pos.length / 3; for (let i = 0; i < m.pos.length; i += 3) { const p = m.pos.slice(i, i + 3); pos.push(...p); nor.push(...m.nor.slice(i, i + 3)); col.push(...paint(...p).map(v => Math.round(255 * clamp(v) ** (1 / 2.2)))); kind.push(KIND[k]); const a = abs(p[0]); fur.push(Math.round(255 * hair * (hair ? clamp(.28 + .72 * step(-.17, .06, p[2])) * (1 - step(.022, .012, hypot(a - .083, p[1] - .05, p[2] - .006))) * (p[1] > .1 && p[2] < .14 ? .35 : 1) : 1))) } for (const i of m.idx) idx.push(i + off) }
  const n = pos.length / 3, put = (T, a) => { const b = Buffer.from(new T(a).buffer), pad = (4 - b.length % 4) % 4; chunks.push(b, Buffer.alloc(pad)); const s = at; at += b.length + pad; return [s, a.length] }, delta = (a, k) => a.map((v, i) => i < k ? v : v - a[i - k])
  if (n > 65535) throw new Error(name + ' 太多頂點')
  head[name] = { n, pos: put(Int16Array, delta(pos.map(v => Math.round(v * 12000)), 3)), nor: put(Int8Array, nor.map(v => Math.round(v * 127))), col: put(Uint8Array, col), kind: put(Uint8Array, kind), fur: put(Uint8Array, fur), idx: put(Int16Array, delta(idx, 1).map(v => v << 16 >> 16)) }; console.log(name, '頂點', n, '三角形', idx.length / 3)
}
const j = Buffer.from(JSON.stringify(head)), pad = (4 - (j.length + 4) % 4) % 4, size = Buffer.alloc(4); size.writeUInt32LE(j.length + pad)
const zip = gzipSync(Buffer.concat([size, j, Buffer.alloc(pad, 32), ...chunks]), { level: 9 }); writeFileSync(new URL('../docs/beast.bin', import.meta.url), zip); console.log('大小', (zip.length / 1e3).toFixed(0), 'KB')
