// 十位選手的名單與骨架。造型寫在 make/people.mjs，由 make/cast.mjs 雕成 cast.bin
export const KIND = { skin: 0, hair: 1, cloth: 2, gloss: 3, metal: 4, rubber: 5, felt: 6 }
const pair = f => [-1, 1].map(f)
// at 是關節，end 是末端，r 是大概粗細。最後一根給馬尾、長髮甩動用
export const BONES = [
  { name: 'hip', up: -1, at: [0, .86, 0], end: [0, .96, 0], r: .1 }, { name: 'chest', up: 0, at: [0, 1.02, 0], end: [0, 1.26, 0], r: .1 }, { name: 'head', up: 1, at: [0, 1.36, .01], end: [0, 1.6, .01], r: .1 },
  ...pair(s => [{ name: 'arm' + s, up: 1, at: [s * .172, 1.245, .01], end: [s * .335, 1.06, .01], r: .04 }, { name: 'fore' + s, up: s < 0 ? 3 : 5, at: [s * .335, 1.06, .01], end: [s * .52, .85, -.01], r: .035 }]).flat(),
  ...pair(s => [{ name: 'leg' + s, up: 0, at: [s * .085, .83, 0], end: [s * .09, .46, 0], r: .065 }, { name: 'shin' + s, up: s < 0 ? 7 : 9, at: [s * .09, .46, 0], end: [s * .092, .06, 0], r: .045 }]).flat(),
  { name: 'hair', up: 2, at: [0, 1.55, .12], end: [0, 1.3, .2], r: .03, extra: true },
]
// tall 是身高比例，trim 是泳裝配色
export const CAST = [
  { id: 'hai', name: '救生員阿海', tall: 1.05, trim: '#ffffff' }, { id: 'xia', name: '衝浪小夏', tall: .98, trim: '#fff4dc' }, { id: 'bear', name: '大熊', tall: 1.06, trim: '#ffe9b8' }, { id: 'lily', name: '莉莉', tall: 1, trim: '#ffd84d' }, { id: 'grandpa', name: '晨泳阿公', tall: .97, trim: '#ffffff' },
  { id: 'grandma', name: '花帽阿嬤', tall: .92, trim: '#ffd6ea' }, { id: 'jay', name: '金髮阿傑', tall: 1.03, trim: '#20344a' }, { id: 'maya', name: '泳將瑪雅', tall: 1.02, trim: '#ff7a1f' }, { id: 'leo', name: '雷歐', tall: 1.06, trim: '#12a3a0' }, { id: 'ai', name: '紅髮小艾', tall: .95, trim: '#ff5a4a' },
]
