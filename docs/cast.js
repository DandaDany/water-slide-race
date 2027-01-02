// 十五位選手的名單與骨架。造型寫在 make/blender/people.py，由 cast.py 做成 cast.bin
export const KIND = { skin: 0, hair: 1, cloth: 2, gloss: 3, metal: 4, rubber: 5, felt: 6 }
const pair = f => [-1, 1].map(f)
// at 是關節，end 是末端，r 是大概粗細。最後一根給馬尾、長髮甩動用
export const BONES = [
  { name: 'hip', up: -1, at: [0, .86, 0], end: [0, .96, 0], r: .115 }, { name: 'chest', up: 0, at: [0, 1.02, 0], end: [0, 1.2, 0], r: .165 }, { name: 'head', up: 1, at: [0, 1.37, .015], end: [0, 1.58, .015], r: .05 },
  ...pair(s => [{ name: 'arm' + s, up: 1, at: [s * .2, 1.285, .012], end: [s * .45, 1.285, .012], r: .055 }, { name: 'fore' + s, up: s < 0 ? 3 : 5, at: [s * .45, 1.285, .012], end: [s * .73, 1.285, .012], r: .045 }]).flat(),
  ...pair(s => [{ name: 'leg' + s, up: 0, at: [s * .098, .84, .004], end: [s * .104, .47, .002], r: .085 }, { name: 'shin' + s, up: s < 0 ? 7 : 9, at: [s * .104, .47, .002], end: [s * .106, .06, .01], r: .05 }]).flat(),
  { name: 'hair', up: 2, at: [0, 1.52, .1], end: [0, 1.3, .17], r: .03, extra: true },
]
// tall 身高比例、sh 肩寬比例、sex 0 男 1 女（決定用哪張皮膚細節圖）、trim 泳裝配色
export const CAST = [
  { id: 'hai', name: '救生員阿海', tall: 1.06, sh: 1, sex: 0, trim: '#ffffff' },
  { id: 'xia', name: '衝浪小夏', tall: 0.98, sh: 0.92, sex: 1, trim: '#fff4dc' },
  { id: 'bear', name: '拉車大熊', tall: 1.08, sh: 1.04, sex: 0, trim: '#ffe9b8' },
  { id: 'lily', name: '深蹲莉莉', tall: 1.0, sh: 0.95, sex: 1, trim: '#ffd84d' },
  { id: 'grandpa', name: '老派阿公', tall: 0.97, sh: 0.94, sex: 0, trim: '#ffffff' },
  { id: 'grandma', name: '金剛阿嬤', tall: 0.88, sh: 0.92, sex: 1, trim: '#ffd6ea' },
  { id: 'jay', name: '金髮阿傑', tall: 1.03, sh: 1, sex: 0, trim: '#ff3d8b' },
  { id: 'maya', name: '泳將瑪雅', tall: 1.08, sh: 0.98, sex: 1, trim: '#ff7a1f' },
  { id: 'leo', name: '鯊魚雷歐', tall: 1.15, sh: 1.1, sex: 0, trim: '#f3f7f7' },
  { id: 'ai', name: '鋼砲小艾', tall: 0.9, sh: 0.95, sex: 1, trim: '#ff5a4a' },
  { id: 'bo', name: '竹竿阿博', tall: 1.16, sh: 0.92, sex: 0, trim: '#ffe27a' },
  { id: 'mei', name: '圓圓阿美', tall: 0.95, sh: 0.94, sex: 1, trim: '#ffffff' },
  { id: 'uncle', name: '啤酒肚阿叔', tall: 0.92, sh: 0.95, sex: 0, trim: '#ffe9b8' },
  { id: 'bao', name: '小胖寶弟', tall: 0.78, sh: 0.8, sex: 0, trim: '#ffd23f' },
  { id: 'nini', name: '小隻妮妮', tall: 0.74, sh: 0.76, sex: 1, trim: '#ffffff' },
]
