// 十位選手的名單與骨架。造型寫在 make/people.mjs，由 make/cast.mjs 雕成 cast.bin
export const KIND = { skin: 0, hair: 1, cloth: 2, gloss: 3, metal: 4, rubber: 5, felt: 6 }
const pair = f => [-1, 1].map(f)
// at 是關節，end 是末端，r 是大概粗細。最後一根給馬尾、長髮甩動用
export const BONES = [
  { name: 'hip', up: -1, at: [0, .86, 0], end: [0, .96, 0], r: .115 }, { name: 'chest', up: 0, at: [0, 1.02, 0], end: [0, 1.2, 0], r: .165 }, { name: 'head', up: 1, at: [0, 1.37, .015], end: [0, 1.58, .015], r: .05 },
  ...pair(s => [{ name: 'arm' + s, up: 1, at: [s * .2, 1.285, .012], end: [s * .45, 1.285, .012], r: .055 }, { name: 'fore' + s, up: s < 0 ? 3 : 5, at: [s * .45, 1.285, .012], end: [s * .73, 1.285, .012], r: .045 }]).flat(),
  ...pair(s => [{ name: 'leg' + s, up: 0, at: [s * .098, .84, .004], end: [s * .104, .47, .002], r: .085 }, { name: 'shin' + s, up: s < 0 ? 7 : 9, at: [s * .104, .47, .002], end: [s * .106, .06, .01], r: .05 }]).flat(),
  { name: 'hair', up: 2, at: [0, 1.52, .1], end: [0, 1.3, .17], r: .03, extra: true },
]
// tall 是身高比例，trim 是泳裝配色
export const CAST = [
  { id: 'hai', name: '救生員阿海', tall: 1.05, trim: '#ffffff' }, { id: 'xia', name: '衝浪小夏', tall: .98, trim: '#fff4dc' }, { id: 'bear', name: '拉車大熊', tall: 1.06, trim: '#ffe9b8' }, { id: 'lily', name: '深蹲莉莉', tall: 1, trim: '#ffd84d' }, { id: 'grandpa', name: '大力士阿公', tall: .97, trim: '#ffffff' },
  { id: 'grandma', name: '金剛阿嬤', tall: .9, trim: '#ffd6ea' }, { id: 'jay', name: '金髮阿傑', tall: 1.03, trim: '#ff3d8b' }, { id: 'maya', name: '泳將瑪雅', tall: 1.02, trim: '#ff7a1f' }, { id: 'leo', name: '鯊魚雷歐', tall: 1.1, trim: '#f3f7f7' }, { id: 'ai', name: '鋼砲小艾', tall: .88, trim: '#ff5a4a' },
]
