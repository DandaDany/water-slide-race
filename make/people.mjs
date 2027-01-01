// 十位海灘肌肉選手：每個人練壞的地方不一樣，光看影子就分得出來
const L = [-1, 1], TAU = Math.PI * 2, { sin, cos, abs, max, min } = Math
const shades = (t, o = {}) => { // 太陽眼鏡：y 是高度，up 往頭頂戴
  const { P, ell, cone, join, mirror } = t, { y = 1.5, z = -.128, lens = '#1d2430', frame = '#20242c' } = o
  P(mirror(ell([.044, y, z], [.036, .029, .016])), lens, { kind: 'gloss', h: .006, bones: [2] }); P(join(.004, mirror(cone([.076, y + .008, z + .008], [.124, y + .012, z + .14], .005)), cone([-.016, y + .008, z - .008], [.016, y + .008, z - .008], .006)), frame, { kind: 'rubber', h: .006, bones: [2] })
}
const goggles = (t, o = {}) => { // 泳鏡：戴在眼睛或推到額頭
  const { P, ell, cone, join, mirror, decal } = t, { y = 1.5, z = -.122, lens = '#27b8e8', frame = '#14202e', band = y } = o
  P(mirror(ell([.043, y, z], [.036, .025, .02])), frame, { kind: 'rubber', h: .006, bones: [2] }); P(mirror(ell([.043, y, z - .008], [.029, .019, .018])), lens, { kind: 'gloss', h: .005, bones: [2] }); P(cone([-.012, y, z - .01], [.012, y, z - .01], .006), frame, { kind: 'rubber', h: .006, bones: [2] })
  decal(o.on ?? .007, (x, yy, zz) => max(abs(yy - band - (zz + .1) * (o.rise ?? .06)) - .011, -.118 - zz), frame, { kind: 'rubber', h: .008 })
}
const flower = ({ P, ell, join }, [x, y, z], col, r = .024, bone = 2, out = [0, 0, -1]) => { // 五瓣花，朝 out
  const a = abs(out[1]) > .9 ? [1, 0, 0] : [out[2], 0, -out[0]], n = Math.hypot(...a), u = a.map(v => v / n), w = [out[1] * u[2] - out[2] * u[1], out[2] * u[0] - out[0] * u[2], out[0] * u[1] - out[1] * u[0]]
  P(join(.008, ...[0, 1, 2, 3, 4].map(k => ell([0, 1, 2].map(i => [x, y, z][i] + r * .82 * (u[i] * cos(k * TAU / 5) + w[i] * sin(k * TAU / 5))), r * .62))), col, { kind: 'felt', h: .007, bones: [bone] }); P(ell([x + out[0] * r * .5, y + out[1] * r * .5, z + out[2] * r * .5], r * .42), '#ffcf3a', { kind: 'felt', h: .005, bones: [bone] })
}

const step = (a, b, v) => { v = max(0, min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v) }
const gold = (t, y = 1.2, r = .0085) => t.P(t.neckline(r, y), '#ffc93a', { kind: 'metal', h: .005, bones: [1] })
const band = (t, side, u, col, r = .03, w = .03) => t.P(t.cone(t.at(u).map((v, i) => i ? v : v * side), t.at(u + w).map((v, i) => i ? v : v * side), r, r), col, { kind: 'cloth', h: .006, bones: [side < 0 ? 4 : 6] }) // 護腕

export const PEOPLE = {
  // 從不練腿的救生員
  hai: { skin: '#c27a48', hair: '#1f1713', stubble: .5, shape: { up: 1.28, leg: .5, waist: .84, cut: 1.1, neck: 1.1, hs: .8, glute: .8 }, face: { mouth: 'grin', jaw: 1.16, chin: 1.35, brow: { t: 1.15, a: .25, one: .009 }, lid: .5 }, eye: '#5a3a22', swim: { type: 'brief', color: '#e5322d' },
    extra: t => {
      const { P, cap, locks, cone, ell, join } = t; cap(.012, { front: 1.6, back: 1.46, wave: .002 }); locks([...Array(40)].map((_, i) => { const a = (i % 8) / 7 - .5, b = (i / 8 | 0) / 4; return [[a * .15, 1.61 + .03 * (1 - 4 * a * a) * (1 - b * .4), -.085 + b * .15], [a * .17, 1.69 + .004 * sin(i * 5), -.1 + b * .165], .019, .0155] }), { k: .01 }) // 平頭
      P(join(.006, cone([0, 1.505, -.139], [0, 1.47, -.162], .0125, .0155), t.mirror(cone([.02, 1.455, -.128], [.066, 1.478, -.108], .008, .007))), '#f7fbff', { h: .005, bones: [2] }) // 鼻樑白防曬
      P(t.neckline(.006, 1.14), '#ffd23a', { kind: 'cloth', h: .0048, bones: [1] }); const w = t.onto([0, 1.135, -1], .012); P(join(.004, cone([w[0] - .016, w[1] - .012, w[2]], [w[0] + .02, w[1] - .012, w[2]], .015), ell([w[0] + .027, w[1] - .014, w[2]], .018)), '#ff5a1f', { kind: 'metal', h: .005, bones: [1] })
    } },
  // 划水划出來的大肩膀
  xia: { skin: '#d08f5c', hair: '#5a3420', shape: { fem: 1, up: 1.2, leg: .9, waist: .88, hs: .84, neck: 1.1 }, face: { mouth: 'grin', brow: { a: .1 }, lid: .15 }, eye: '#4a2f1c', lip: '#c4544f', swim: { type: 'one', color: '#12b5b0', pattern: 'stripes' },
    extra: t => {
      const { P, cap, locks, join, ell } = t; cap(.017, { front: 1.6, back: 1.45, wave: .004 }); locks([[[0, 1.6, .11], [0, 1.57, .19], .036, .044], [[0, 1.57, .19], [.01, 1.42, .235], .046, .04], [[.01, 1.42, .235], [-.01, 1.24, .225], .038, .008], [[.014, 1.5, .22], [.036, 1.3, .245], .024, .006], [[-.014, 1.5, .22], [-.04, 1.31, .235], .024, .006]], { bones: [2, 11], at: [0, 1.6, .1] })
      P(ell([0, 1.59, .135], [.032, .032, .026]), '#ff7a5a', { kind: 'cloth', h: .007, bones: [2] }); locks(L.flatMap(s => [[[s * .02, 1.625, -.095], [s * .105, 1.56, -.072], .018, .012], [[s * .105, 1.56, -.072], [s * .118, 1.44, -.05], .012, .004]])); shades(t, { y: 1.638, z: -.103, lens: '#ff8a4a', frame: '#fff4e2' })
    } },
  // 拉卡車的大肚大力士
  bear: { skin: '#eaa87c', hair: '#6b3f22', shape: { up: 1.3, leg: 1.16, waist: 1.3, belly: 1.25, cut: .8, neck: 1.25, hs: .86, fore: 1.15 }, face: { mouth: 'grin', jaw: 1.15, nose: 1.35, cheek: 1.3, brow: { t: 1.35 }, lid: .2 }, eye: '#3f5b3a', swim: { type: 'trunks', color: '#1c7fd0', pattern: 'flower' },
    extra: t => {
      const { P, cap, beard, ell, clip, join, bound, decal } = t; cap(.014, { front: 1.59, back: 1.45, wave: .004 }); beard(.024, 1.455)
      decal(.007, (x, y) => max(Math.hypot(x / .1, (y - 1.19) / .055) - 1, 0) * .05 - .002 + (y < 1.15 ? .03 * abs(x) : 0), () => t.lin('#7d4d2c'), { on: t.bodyF, bones: [1], kind: 'hair', h: .008, lo: [-.14, 1.1, -.24], hi: [.14, 1.28, -.04] }) // 胸毛
      const brim = bound((x, y, z) => { const r = Math.hypot(x, z - .01), h = 1.612 + .03 * ((r - .13) / .13) ** 2 * (abs(x) / (r + .01)); return max(abs(y - h) - .006, r - .255) * .8 }, [-.27, 1.57, -.26], [.27, 1.7, .28]) // 草帽
      const weave = (x, y, z) => sin(Math.hypot(x, z) * 420) * .5 + sin(Math.atan2(x, z) * 46) * .5 > 0 ? t.lin('#e8c778') : t.lin('#d3a955'); P(join(.02, brim, clip(ell([0, 1.62, .01], [.137, .125, .15]), (x, y) => y - 1.605)), weave, { kind: 'cloth', h: .009, bones: [2] }); P(clip(ell([0, 1.62, .01], [.143, .131, .156]), (x, y) => min(y - 1.618, 1.652 - y), .004), '#d8443c', { kind: 'cloth', h: .008, bones: [2] })
    } },
  // 每天都是練腿日
  lily: { skin: '#7a4528', hair: '#241814', shape: { fem: 1, up: .95, leg: 1.55, waist: .9, glute: 1.25, hs: .84 }, face: { mouth: 'clench', brow: { a: .35 }, lid: .2, lips: 1.15 }, eye: '#2e1c12', lip: '#b0404e', swim: { type: 'one', color: '#ff5f7e', pattern: 'dots' },
    extra: t => {
      const { P, cap, bound, join, ell, tor, mirror, turn } = t; cap(.014, { front: 1.6, back: 1.46 }); const curls = f => bound((x, y, z) => f(x, y, z) + .009 * (sin(x * 95) * sin(y * 95 + 1) * sin(z * 95 + 2)), f.lo.map(v => v - .01), f.hi.map(v => v + .01))
      P(curls(join(.03, ell([-.085, 1.67, .045], .078), ell([.085, 1.67, .045], .078))), t.hairCol, { kind: 'hair', h: .008, bones: [2] }); P(mirror(ell([.062, 1.633, .035], [.03, .024, .034])), '#ffd84d', { kind: 'cloth', h: .007, bones: [2] })
      for (const s of L) { P(turn(tor([s * .129, 1.43, .012], .024, .004), [s * .129, 1.43, .012], Math.PI / 2, 0), '#ffd062', { kind: 'metal', h: .004, bones: [2] }); band(t, s, .43, '#ffd84d', .037) }
    } },
  // 一百年前的老派大力士
  grandpa: { skin: '#dc9a72', hair: '#e9ebec', shape: { up: 1.08, leg: .66, waist: 1.02, belly: .25, cut: 1.25, age: 1, hs: .86, neck: 1 }, face: { mouth: 'smile', jaw: 1.02, nose: 1.3, cheek: 1.2, brow: { t: 1.5, a: .15 }, lid: .4 }, eye: '#4c4a44', brow: '#e4e6e8', swim: { type: 'singlet', color: '#1f2f6e', pattern: 'stripes' },
    extra: t => {
      const { cap, locks } = t; cap(.017, { front: 1.8, back: 1.45, wave: .004, bald: 1.565 }); const c = L.flatMap(s => { const p = [[.004, 1.442, -.158], [.034, 1.43, -.15], [.066, 1.428, -.132], [.094, 1.446, -.118], [.104, 1.47, -.116], [.094, 1.486, -.12], [.083, 1.478, -.124]].map(q => [q[0] * s, q[1], q[2]]), r = [.0155, .0165, .013, .0095, .0075, .006, .004]; return p.slice(1).map((q, i) => [p[i], q, r[i], r[i + 1]]) }); locks(c, { h: .0052, k: .004 }) // 翹鬍子
      for (const s of L) band(t, s, .42, '#8a5a34', .034, .045)
    } },
  // 菜籃提出來的金剛前臂
  grandma: { skin: '#edbb97', hair: '#d9d6da', shape: { fem: 1, up: 1.3, leg: 1.05, waist: 1.24, belly: .5, fore: 2.15, age: 1, hs: .9, neck: 1.15 }, face: { mouth: 'clench', nose: 1.25, cheek: 1.25, brow: { a: .4, t: 1.2 }, lid: .3 }, eye: '#4a3a30', brow: '#b9b2b4', lip: '#d8324e', swim: { type: 'one', color: '#6b3fc0', pattern: 'flower' },
    extra: t => {
      const { swimcap } = t; swimcap('#ff8fbf', .016); const cs = ['#ffffff', '#ffe04d', '#ff5f93', '#8fe3ff'], n = [[0, .98], [.75, .82], [-.75, .82], [1.5, .86], [-1.5, .86], [2.3, .84], [-2.3, .84], [3.1, .8], [.38, .42], [-.6, .45], [1.4, .44], [-1.55, .45], [2.4, .4], [-2.6, .42], [0, .02]]
      n.forEach(([a, e], i) => { const d = [sin(a) * sin(e * 1.3), cos(e * 1.3), -cos(a) * sin(e * 1.3)]; flower(t, [d[0] * .137, 1.525 + d[1] * .145, .012 + d[2] * .15], cs[i % 4], .027, 2, d) }); for (const s of L) t.P(t.ell([s * .129, 1.445, .008], .011), '#fff6ea', { kind: 'gloss', h: .004, bones: [2] })
      const g = []; for (let i = 0; i < 22; i++) { g.push(t.ell(t.drape(i / 22 * TAU, .009, 1.24), .0125)) } t.P(t.join(0, ...g), '#fff6ea', { kind: 'gloss', h: .005, bones: [1] }) // 珍珠項鍊
    } },
  // 曬痕是背心形狀的金髮型男
  jay: { skin: '#d8794a', hair: '#f0cf6a', shape: { up: 1.16, leg: .8, waist: .74, cut: 1.3, hs: .78, neck: 1.15 }, face: { mouth: 'smirk', jaw: 1.2, chin: 1.45, brow: { one: .013, a: .1 }, lid: .55 }, eye: '#2f7fb8', brow: '#a87f30', swim: { type: 'brief', color: '#a5d92a', pattern: 'flower' },
    tan: (x, y, z) => { const a = abs(x), neckl = z < 0 ? 1.3 - .09 * step(.07, 0, a) : 1.31, strap = y < 1.235 ? a < .165 : a > .055 && a < .115; return y > .9 && y < 1.36 && strap && (y < neckl || a > .055) ? step(.9, .91, y) : 0 },
    extra: t => {
      const { cap, locks, P, decal } = t, o = [], tail = []; cap(.016, { front: 1.6, back: 1.42, wave: .004 }); for (let i = 0; i < 30; i++) { const a = i * 2.39996, e = Math.sqrt((i + .5) / 30) * 1.1, d = [sin(a) * sin(e), cos(e), -cos(a) * sin(e)], b = [d[0] * .105, 1.53 + d[1] * .115, .015 + d[2] * .12], l = .05 + .014 * sin(i * 7); o.push([b, [b[0] + d[0] * l * .6, b[1] + d[1] * l + .01, b[2] + d[2] * l + .03], .026, .006]) } locks(o, { k: .012, tip: '#fff0b0' })
      for (let i = 0; i < 13; i++) { const a = (i / 12 - .5) * 2.2, p = [sin(a) * .1, 1.5, .02 + cos(a) * .11], q = [sin(a) * .115, 1.4, .05 + cos(a) * .12]; tail.push([p, q, .024, .022], [q, [sin(a) * .14, 1.27 + .02 * sin(i * 4), .09 + cos(a) * .11], .022, .006]) } locks(tail, { bones: [2, 11], at: [0, 1.5, .1], k: .006, tip: '#fff0b0' }) // 前短後長
      decal(.019, (x, y, z) => abs(y - 1.572 + (z + .1) * .05) - .013, '#ff3d8b', { kind: 'cloth', h: .008 })
    } },
  // 手臂張開比人還高的泳將
  maya: { skin: '#ad6a40', hair: '#1c1512', shape: { fem: 1, up: 1.38, leg: 1, waist: .86, cut: 1.2, hs: .8, neck: 1.25 }, face: { mouth: 'smirk', jaw: 1.08, brow: { a: .3 }, lid: .2 }, eye: '#3a2417', lip: '#a8484f', swim: { type: 'one', color: '#16244f', pattern: 'racer' },
    extra: t => { t.swimcap('#ff7a1f', .01, (x, y, z) => abs(x) < .02 ? t.lin('#ffffff') : null); goggles(t, { lens: '#5a7dff', on: .016 }); gold(t, 1.2, .0055); const w = t.onto([0, 1.19, -1], .01); t.P(t.turn(t.bound((x, y, z) => max(Math.hypot(x - w[0], y - w[1] + .03) - .026, abs(z - w[2] + .004) - .005), [w[0] - .03, w[1] - .06, w[2] - .012], [w[0] + .03, w[1], w[2] + .005]), w), '#ffc93a', { kind: 'metal', h: .0045, bones: [1] }) } },
  // 戴鯊魚面具的摔角手，全場最大隻
  leo: { skin: '#5e3218', hair: '#12708f', shape: { up: 1.5, leg: 1.3, waist: 1.05, cut: 1.05, neck: 1.45, hs: .8 }, face: { mouth: 'roar', jaw: 1.2, chin: 1.3, brow: { t: .01 }, lid: 0 }, eye: '#20130c', swim: { type: 'brief', color: '#12708f', pattern: 'side' },
    extra: t => {
      const { P, decal, lin, join, cone, clip, ell, mirror, bound, skull } = t, teal = lin('#16809f'), white = lin('#f3f7f7'), dark = lin('#0b2f3e')
      decal(.0085, (x, y, z) => { if (z > 0) return 1.352 - y; const a = abs(x), eye = .0 - (Math.hypot((a - .0445) / .034, (y - 1.5 - (a - .04) * .25) / .024) - 1) * .022, mouth = -(Math.hypot(x / .052, (y - 1.408) / .034) - 1) * .03; return max(eye, mouth, 1.352 - y) }, (x, y, z) => { const a = abs(x), e = Math.hypot((a - .0445) / .045, (y - 1.5 - (a - .04) * .25) / .034), m = Math.hypot(x / .07, (y - 1.408) / .05); if (e < 1 && z < 0) return white; if (m < 1.05 && z < 0) return m < .9 ? white : dark; return y < 1.448 + .03 * sin(a * 40) && z < .02 ? white : teal }, { kind: 'cloth', h: .0062 })
      P(clip(join(.03, cone([0, 1.63, -.03], [0, 1.69, .03], .03, .022), cone([0, 1.69, .03], [0, 1.78, .1], .022, .006), cone([0, 1.63, .06], [0, 1.7, .07], .03, .018)), (x) => .016 - abs(x), .006), '#16809f', { kind: 'cloth', h: .006, bones: [2] }) // 背鰭
      P(mirror(join(.01, cone([.118, 1.5, .03], [.18, 1.49, .075], .016, .006), cone([.118, 1.47, .03], [.168, 1.465, .07], .014, .006))), '#16809f', { kind: 'cloth', h: .0055, bones: [2] })
      for (const s of L) band(t, s, .4, '#f3f7f7', .043, .06); gold(t, 1.2, .011)
    } },
  // 迷你但最兇的小鋼砲
  ai: { skin: '#f2b893', hair: '#c4451c', shape: { fem: 1, up: 1.25, leg: 1.2, waist: .98, hs: .96, arm: 1.2, neck: 1.1 }, face: { mouth: 'roar', brow: { a: .3, t: 1.1 }, cheek: 1.15 }, eye: '#2f8f5a', brow: '#9a3a1a', lip: '#dd5560', freckles: 1, swim: { type: 'one', color: '#ffc928', pattern: 'side' },
    extra: t => {
      const { cap, locks, P, ell } = t, o = []; cap(.019, { front: 1.602, back: 1.42, wave: .006 }); for (let i = 0; i < 7; i++) o.push([[-.03 + i * .016, 1.64, -.075], [-.09 + i * .031, 1.572 - abs(i - 3) * .008, -.105 + abs(i - 3) * .006], .017, .008]); locks(o, { k: .01 }) // 瀏海
      for (const s of L) { const b = []; for (let i = 0; i < 9; i++) { const y = 1.47 - i * .033, o = Math.sin(i * Math.PI / 2) * .012; b.push([[s * (.122 + o), y, .045], [s * (.126 - o), y - .03, .045], .024 - i * .001, .022 - i * .001]) } b.push([[s * .124, 1.18, .045], [s * .126, 1.13, .04], .012, .022]); locks(b, { k: .006, bones: [2, 11], at: [s * .118, 1.47, .035] }); P(ell([s * .124, 1.19, .045], [.019, .011, .019]), '#ff5a4a', { kind: 'cloth', h: .006, bones: [2, 11], hang: [s * .118, 1.47, .035] }) }
      flower(t, [.112, 1.575, -.058], '#ffffff', .026, 2, [.75, .2, -.63])
    } },
}
