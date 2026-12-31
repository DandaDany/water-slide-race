// 十位選手的造型：膚色、體型、五官、泳裝、頭髮和一點配件
const L = [-1, 1], TAU = Math.PI * 2, { sin, cos, abs, max, min } = Math
const shades = (t, o = {}) => { // 太陽眼鏡：y 是高度，up 往頭頂戴
  const { P, ell, cone, join, mirror } = t, { y = 1.5, z = -.128, lens = '#1d2430', frame = '#20242c' } = o
  P(mirror(ell([.044, y, z], [.036, .029, .016])), lens, { kind: 'gloss', h: .006, bones: [2] }); P(join(.004, mirror(cone([.076, y + .008, z + .008], [.124, y + .012, z + .14], .005)), cone([-.016, y + .008, z - .008], [.016, y + .008, z - .008], .006)), frame, { kind: 'rubber', h: .006, bones: [2] })
}
const goggles = (t, o = {}) => { // 泳鏡：戴在眼睛或推到額頭
  const { P, ell, cone, join, mirror, decal } = t, { y = 1.5, z = -.122, lens = '#27b8e8', frame = '#14202e', band = y } = o
  P(mirror(ell([.043, y, z], [.036, .025, .02])), frame, { kind: 'rubber', h: .006, bones: [2] }); P(mirror(ell([.043, y, z - .008], [.029, .019, .018])), lens, { kind: 'gloss', h: .005, bones: [2] }); P(cone([-.012, y, z - .01], [.012, y, z - .01], .006), frame, { kind: 'rubber', h: .006, bones: [2] })
  decal(o.on ?? .007, (x, yy, zz) => max(abs(yy - band - (zz + .1) * (o.rise ?? .06)) - .011, -.098 - zz), frame, { kind: 'rubber', h: .008 })
}
const flower = ({ P, ell, join }, [x, y, z], col, r = .024, bone = 2, out = [0, 0, -1]) => { // 五瓣花，朝 out
  const a = abs(out[1]) > .9 ? [1, 0, 0] : [out[2], 0, -out[0]], n = Math.hypot(...a), u = a.map(v => v / n), w = [out[1] * u[2] - out[2] * u[1], out[2] * u[0] - out[0] * u[2], out[0] * u[1] - out[1] * u[0]]
  P(join(.008, ...[0, 1, 2, 3, 4].map(k => ell([0, 1, 2].map(i => [x, y, z][i] + r * .82 * (u[i] * cos(k * TAU / 5) + w[i] * sin(k * TAU / 5))), r * .62))), col, { kind: 'felt', h: .007, bones: [bone] }); P(ell([x + out[0] * r * .5, y + out[1] * r * .5, z + out[2] * r * .5], r * .42), '#ffcf3a', { kind: 'felt', h: .005, bones: [bone] })
}

export const PEOPLE = {
  hai: { skin: '#c98a5e', hair: '#1f1713', shape: { w: 1.08, fit: 1 }, eye: '#5a3a22', swim: { type: 'trunks', color: '#e5322d', pattern: 'side' },
    extra: t => {
      const { P, cap, locks, cone, ell, join, tor, skull } = t; cap(.014, { front: 1.592, back: 1.46, wave: .003 }); locks([...Array(15)].map((_, i) => { const a = (i / 14 - .5) * 2.3; return [[sin(a) * .07, 1.61 + cos(a) * .02, -.06 - cos(a) * .04], [sin(a) * .1 + .02, 1.665 + .012 * sin(i * 5), -.085 - cos(a) * .035], .026, .01] }))
      P(ell([0, 1.462, -.158], [.021, .012, .012]), '#f7fbff', { h: .006, bones: [2] }) // 鼻樑白防曬
      const w = t.onto([0, 1.185, -1], .01); P(t.neckline(.0058, 1.19), '#ffd23a', { kind: 'cloth', h: .0045, bones: [1] }); P(join(.004, cone([w[0] - .012, w[1] - .014, w[2]], [w[0] + .016, w[1] - .014, w[2]], .012), ell([w[0] + .02, w[1] - .016, w[2]], .014)), '#ffd23a', { kind: 'metal', h: .005, bones: [1] })
    } },
  xia: { skin: '#e0a678', hair: '#5a3420', shape: { fem: 1 }, eye: '#4a2f1c', lip: '#d4605c', swim: { type: 'one', color: '#12b5b0', pattern: 'stripes' },
    extra: t => {
      const { P, cap, locks, cone, join, ell } = t; cap(.017, { front: 1.6, back: 1.45, wave: .004 }); locks([[[0, 1.6, .11], [0, 1.56, .19], .036, .042], [[0, 1.56, .19], [.01, 1.42, .235], .042, .038], [[.01, 1.42, .235], [-.01, 1.24, .225], .036, .008], [[.012, 1.5, .22], [.03, 1.3, .245], .022, .006], [[-.012, 1.5, .22], [-.035, 1.31, .235], .022, .006]], { bones: [2, 11], at: [0, 1.6, .1] })
      P(ell([0, 1.59, .135], [.03, .03, .024]), '#ff7a5a', { kind: 'cloth', h: .007, bones: [2] }); locks(L.flatMap(s => [[[s * .02, 1.625, -.095], [s * .105, 1.56, -.072], .018, .012], [[s * .105, 1.56, -.072], [s * .118, 1.44, -.05], .012, .004]])); shades(t, { y: 1.638, z: -.103, lens: '#ff8a4a', frame: '#fff4e2' })
    } },
  bear: { skin: '#f0bd98', hair: '#6b3f22', shape: { w: 1.16, belly: 1.15, arm: 1.2, leg: 1.16, jaw: 1.12 }, eye: '#3f5b3a', swim: { type: 'trunks', color: '#1c7fd0', pattern: 'flower' },
    extra: t => {
      const { P, cap, beard, ell, tor, clip, join, bound, mouth } = t; cap(.014, { front: 1.59, back: 1.45, wave: .004 }); beard(.021, 1.462); mouth()
      const brim = bound((x, y, z) => { const r = Math.hypot(x, z - .01), h = 1.612 + .03 * ((r - .13) / .13) ** 2 * (abs(x) / (r + .01)); return max(abs(y - h) - .006, r - .255) * .8 }, [-.27, 1.57, -.26], [.27, 1.7, .28]) // 草帽
      const weave = (x, y, z) => sin(Math.hypot(x, z) * 420) * .5 + sin(Math.atan2(x, z) * 46) * .5 > 0 ? t.lin('#e8c778') : t.lin('#d3a955'); P(join(.02, brim, clip(ell([0, 1.62, .01], [.137, .125, .15]), (x, y) => y - 1.605)), weave, { kind: 'cloth', h: .009, bones: [2] }); P(clip(ell([0, 1.62, .01], [.143, .131, .156]), (x, y) => min(y - 1.618, 1.652 - y), .004), '#d8443c', { kind: 'cloth', h: .008, bones: [2] })
    } },
  lily: { skin: '#7a4a30', hair: '#241814', shape: { fem: 1, w: 1.02 }, eye: '#2e1c12', lip: '#a83e4c', swim: { type: 'one', color: '#ff5f7e', pattern: 'dots' },
    extra: t => {
      const { P, cap, bound, join, ell, tor, mirror, turn } = t; cap(.014, { front: 1.6, back: 1.46 }); const curls = f => bound((x, y, z) => f(x, y, z) + .009 * (sin(x * 95) * sin(y * 95 + 1) * sin(z * 95 + 2)), f.lo.map(v => v - .01), f.hi.map(v => v + .01))
      P(curls(join(.03, ell([-.085, 1.67, .045], .078), ell([.085, 1.67, .045], .078))), t.hairCol, { kind: 'hair', h: .008, bones: [2] }); P(mirror(ell([.062, 1.633, .035], [.03, .024, .034])), '#ffd84d', { kind: 'cloth', h: .007, bones: [2] })
      for (const s of L) P(turn(tor([s * .131, 1.432, .012], .021, .0035), [s * .131, 1.432, .012], Math.PI / 2, 0), '#ffd062', { kind: 'metal', h: .004, bones: [2] })
    } },
  grandpa: { skin: '#e2ab86', hair: '#e9ebec', shape: { w: .98, belly: .55, age: 1 }, eye: '#4c4a44', brow: '#e4e6e8', swim: { type: 'trunks', color: '#27408f', pattern: 'stripes' },
    extra: t => {
      const { cap, locks, P, cone, join } = t; cap(.017, { front: 1.8, back: 1.45, wave: .004, bald: 1.565 }); locks(L.flatMap(s => [[[s * .004, 1.44, -.152], [s * .038, 1.43, -.136], .013, .012], [[s * .038, 1.43, -.136], [s * .062, 1.415, -.105], .012, .003]]), { h: .006 }); goggles(t, { y: 1.592, z: -.112, lens: '#ffb03a', frame: '#1b2a55', on: .02, band: 1.592, rise: -.02 })
    } },
  grandma: { skin: '#f0c3a2', hair: '#d9d6da', shape: { fem: 1, w: 1.04, belly: .5, age: 1, leg: 1.06 }, eye: '#4a3a30', brow: '#b9b2b4', lip: '#d64a5e', swim: { type: 'one', color: '#6b3fc0', pattern: 'flower' },
    extra: t => {
      const { swimcap } = t; swimcap('#ff8fbf', .016); const cs = ['#ffffff', '#ffe04d', '#ff5f93', '#8fe3ff'], n = [[0, .98], [.75, .82], [-.75, .82], [1.5, .86], [-1.5, .86], [2.3, .84], [-2.3, .84], [3.1, .8], [.38, .42], [-.6, .45], [1.4, .44], [-1.55, .45], [2.4, .4], [-2.6, .42], [0, .02]]
      n.forEach(([a, e], i) => { const d = [sin(a) * sin(e * 1.3), cos(e * 1.3), -cos(a) * sin(e * 1.3)]; flower(t, [d[0] * .137, 1.525 + d[1] * .145, .012 + d[2] * .15], cs[i % 4], .027, 2, d) }); for (const s of L) t.P(t.ell([s * .131, 1.448, .008], .0085), '#fff6ea', { kind: 'gloss', h: .004, bones: [2] })
    } },
  jay: { skin: '#f2c19c', hair: '#f0cf6a', shape: { w: .95, fit: .7 }, eye: '#2f7fb8', brow: '#b98f3c', swim: { type: 'trunks', color: '#a5d92a', pattern: 'flower' },
    extra: t => {
      const { P, cap, locks, ell, onto } = t, o = []; cap(.016, { front: 1.6, back: 1.44, wave: .004 }); for (let i = 0; i < 46; i++) { const a = i * 2.39996, e = Math.sqrt((i + .5) / 46) * 1.25, d = [sin(a) * sin(e), cos(e), -cos(a) * sin(e)], b = [d[0] * .105, 1.53 + d[1] * .115, .015 + d[2] * .12], l = .052 + .018 * sin(i * 7); o.push([b, [b[0] + d[0] * l + .01, b[1] + d[1] * l * 1.05 + .012, b[2] + d[2] * l - .014], .025, .004]) } locks(o, { k: .012, tip: '#fff0b0' })
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, q = onto([sin(a), 1.335 - .125 * max(0, cos(a) + .1) ** 1.1, -cos(a)], .007); P(ell(q, [.0115, .009, .0115]), i % 3 ? '#fdf3e0' : '#38b8d8', { kind: 'gloss', h: .005, bones: [1] }) }
    } },
  maya: { skin: '#b87a50', hair: '#1c1512', shape: { fem: 1, w: 1.06, fit: 1 }, eye: '#3a2417', lip: '#b8525a', swim: { type: 'one', color: '#16244f', pattern: 'racer' },
    extra: t => { t.swimcap('#ff7a1f', .01, (x, y, z) => abs(x) < .02 ? t.lin('#ffffff') : null); goggles(t, { lens: '#5a7dff', on: .016 }) } },
  leo: { skin: '#5a3522', hair: '#17100d', shape: { w: 1.1, fit: 1 }, eye: '#20130c', swim: { type: 'trunks', color: '#ff8a1f', pattern: 'stripes' },
    extra: t => {
      const { P, cap, locks, decal, cone } = t, o = [], tail = []; cap(.014, { front: 1.6, back: 1.45 }); for (let i = 0; i < 34; i++) { const a = i / 34 * TAU * 2, ring = i % 2, back = -cos(a), x = sin(a); if (back < -.25) continue; const e = ring ? .75 : 1.2, b = [x * sin(e) * .118, 1.535 + cos(e) * .125, .012 - cos(a) * sin(e) * .13], q = [b[0] * 1.2, b[1] - .07, b[2] * 1.2 + .012]; tail.push([b, q, .017, .016], [q, [q[0] * 1.03, 1.335 + .03 * sin(i * 3), q[2] + .012], .016, .011]) }
      for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.6; o.push([[sin(a) * .05, 1.64, -.03], [sin(a) * .105, 1.625 - abs(sin(a)) * .02, -.03 - cos(a) * .085], .018, .015]) } locks(o); locks(tail, { bones: [2, 11], at: [0, 1.6, .1], k: .004 })
      decal(.02, (x, y, z) => abs(y - 1.578 + (z + .1) * .06) - .015, '#12a3a0', { kind: 'cloth', h: .008 })
    } },
  ai: { skin: '#f7cfb4', hair: '#c4451c', shape: { fem: 1, w: .98 }, eye: '#2f8f5a', brow: '#9a3a1a', lip: '#e0606a', freckles: 1, swim: { type: 'one', color: '#ffc928', pattern: 'side' },
    extra: t => {
      const { cap, locks, P, ell } = t, o = []; cap(.019, { front: 1.602, back: 1.42, wave: .006 }); for (let i = 0; i < 7; i++) o.push([[-.03 + i * .016, 1.64, -.075], [-.09 + i * .031, 1.572 - abs(i - 3) * .008, -.105 + abs(i - 3) * .006], .017, .008]); locks(o, { k: .01 }) // 瀏海
      for (const s of L) { const b = []; for (let i = 0; i < 9; i++) { const y = 1.47 - i * .033; b.push([[s * (.118 + .012 * sin(i * PIx)), y, .035], [s * (.122 - .012 * sin(i * PIx)), y - .03, .03], .023 - i * .001, .021 - i * .001]) } b.push([[s * .12, 1.18, .03], [s * .122, 1.13, .025], .012, .02]); locks(b, { k: .006, bones: [2, 11], at: [s * .118, 1.47, .035] }); P(ell([s * .12, 1.19, .03], [.018, .01, .018]), '#ff5a4a', { kind: 'cloth', h: .006, bones: [2, 11], hang: [s * .118, 1.47, .035] }) }
      flower(t, [.112, 1.575, -.058], '#ffffff', .026, 2, [.75, .2, -.63])
    } },
}
const PIx = Math.PI * .5
