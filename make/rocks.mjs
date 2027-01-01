// 把掃描的岩石和蕨類減面、壓成一個小檔。用法：node make/rocks.mjs 素材資料夾。輸出 docs/photo/rocks.bin（和 beast.bin 同一種格式）
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptSimplifier as M } from '../node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js'
const src = process.argv[2]; await M.ready
function read(name) {
  const g = JSON.parse(readFileSync(`${src}/${name}.gltf`)), b = readFileSync(`${src}/${name}.bin`), get = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], o = b.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType]; if (v.byteStride && v.byteStride !== n / a.count * T.BYTES_PER_ELEMENT) throw Error('stride'); return new T(b.buffer.slice(o, o + n * T.BYTES_PER_ELEMENT)) }
  return g.nodes.filter(n => 'mesh' in n).map(n => { const p = g.meshes[n.mesh].primitives[0]; return { pos: get(p.attributes.POSITION), nor: get(p.attributes.NORMAL), uv: get(p.attributes.TEXCOORD_0), idx: Uint32Array.from(get(p.indices)) } })
}
const head = {}, parts = []; let at = 0, sum = 0
const put = a => { const p = (4 - at % 4) % 4; parts.push(Buffer.alloc(p), Buffer.from(a.buffer, a.byteOffset, a.byteLength)); at += p; const o = at; at += a.byteLength; return [o, a.length] }
function add(name, m, tris) {
  let idx = m.idx; if (tris && tris * 3 < idx.length) [idx] = M.simplifyWithAttributes(idx, m.pos, 3, Float32Array.from({ length: m.pos.length / 3 * 2 }, (_, i) => m.uv[i]), 2, [.6, .6], null, tris * 3, 1, ['LockBorder'].slice(tris < 900 ? 1 : 0))
  const map = new Map(), pos = [], nor = [], uv = [], out = []; let lo = 1e9, r = 0; for (let i = 0; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i + 1]); r = Math.max(r, Math.hypot(m.pos[i], m.pos[i + 2])) }
  const k = 1 / r; for (const i of idx) { if (!map.has(i)) { map.set(i, map.size); for (let c = 0; c < 3; c++) { pos.push(Math.round((m.pos[i * 3 + c] * k) * 12000)); nor.push(Math.round(m.nor[i * 3 + c] * 127)) } uv.push(Math.round(((m.uv[i * 2] % 1 + 1) % 1) * 65535), Math.round(((m.uv[i * 2 + 1] % 1 + 1) % 1) * 65535)) } out.push(map.get(i)) }
  const d = (a, k) => a.map((v, i) => i < k ? v : v - a[i - k]); head[name] = { pos: put(Int16Array.from(d(pos, 3))), nor: put(Int8Array.from(nor)), uv: put(Uint16Array.from(uv)), idx: put(Int16Array.from(d(out, 1))) }; sum += out.length / 3; console.log(name, out.length / 3, '面', map.size, '點')
}
const A = read('rock_moss_set_01'), B = read('rock_moss_set_02'), C = read('namaqualand_boulder_03'), F = read('fern_02')
A.slice(0, 5).forEach((m, i) => { add('A' + i, m, 1500); add('a' + i, m, 260) }); [0, 1, 2, 4, 6].forEach((j, i) => { add('B' + i, B[j], 1500); add('b' + i, B[j], 260) }); add('C0', C[0], 3200); add('c0', C[0], 420); [0, 1, 3].forEach((j, i) => add('F' + i, F[j], 1400))
const h = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (4 + h.length) % 4) % 4, 32), n = Buffer.alloc(4); n.writeUInt32LE(h.length + pad.length); const z = gzipSync(Buffer.concat([n, h, pad, ...parts]), { level: 9 }); writeFileSync(new URL('../docs/photo/rocks.bin', import.meta.url), z); console.log('共', sum, '面', z.length / 1000 | 0, 'KB')
