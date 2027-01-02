// 遠處和影子用粗的網格。頂點不動，只把鄰近的頂點併成一個，另外接兩份三角形清單在後面，畫的時候挑一份
/** near 遠看用的格子多大（公尺），shade 影子用的格子；回傳三段 [起點, 數量] */
export function coarse(g, near = .022, shade = .035) {
  if (g.userData.lod) return g.userData.lod
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, mat = g.attributes.mat, I = g.index, N = p.count, full = I.count, out = [I.array]
  for (const [s, tidy] of [[near, 1], [shade, 0]]) {
    const at = new Map(), rep = new Uint32Array(N), tri = [], seen = new Set(), q = v => Math.floor(v / s) + 256 & 511
    for (let i = 0; i < N; i++) {
      let k = (q(p.getX(i)) * 512 + q(p.getY(i))) * 512 + q(p.getZ(i))
      if (tidy) { // 法線方向、材質、貼圖位置差很多的不能併，接縫才不會拉花
        const kind = mat ? mat.getX(i) : 0, u = uv ? uv.getX(i) : 0, v = uv ? uv.getY(i) : 0, card = kind === 1 && u > 0
        k = card ? (q(p.getX(i) / 2) * 512 + q(p.getY(i) / 2)) * 512 + q(p.getZ(i) / 2) : k; k = (k * 8 + (n.getX(i) > 0) * 4 + (n.getY(i) > 0) * 2 + (n.getZ(i) > 0)) * 8 + kind; k = k * 1024 + (card ? Math.round(u * 1000) : (u * 16 & 31) * 32 + (v * 16 & 31))
      }
      if (!at.has(k)) at.set(k, i); rep[i] = at.get(k)
    }
    for (let i = 0; i < full; i += 3) { const a = rep[I.getX(i)], b = rep[I.getX(i + 1)], c = rep[I.getX(i + 2)]; if (a === b || b === c || a === c) continue; const x = Math.min(a, b, c), z = Math.max(a, b, c), k = (x * 65536 + (a + b + c - x - z)) * 65536 + z; if (seen.has(k)) continue; seen.add(k); tri.push(a, b, c) }
    out.push(tri)
  }
  const all = new I.array.constructor(out.reduce((s, a) => s + a.length, 0)), cut = []; let o = 0; for (const a of out) { all.set(a, o); cut.push([o, a.length]); o += a.length }
  g.setIndex(new I.constructor(all, 1)); g.setDrawRange(...cut[0]); return g.userData.lod = cut
}
/** 讓這個物件離鏡頭 far 公尺外自動換成粗的，影子一律用粗的 */
export function lodded(o, far = 9, ...size) {
  const range = (g, i) => g.setDrawRange(...coarse(g, ...size)[i]); range(o.geometry, 0)
  o.onBeforeRender = (r, s, cam, g) => { const e = o.matrixWorld.elements, c = cam.matrixWorld.elements; range(g, (e[12] - c[12]) ** 2 + (e[13] - c[13]) ** 2 + (e[14] - c[14]) ** 2 > far * far ? 1 : 0) }
  o.onBeforeShadow = (r, s, cam, light, g) => range(g, 2); return o
}
