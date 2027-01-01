// Blender 做的模型。原始檔和做法在 make/blender，輸出成 GLB 放在 kit/；每包共用一組圖集，所以整包只要一種材質
import * as THREE from 'three'
import { GLTFLoader } from './vendor/gltf.js'
export const KIT = {}
/** 風景模型共用的材質。每個世界一張圖集，由 photo.js 換上，所以一次只佔一張的記憶體 */
const blank = () => Object.assign(new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1), { needsUpdate: true })
export const LAND = new THREE.MeshStandardMaterial({ map: Object.assign(blank(), { colorSpace: THREE.SRGBColorSpace }), normalMap: blank(), normalScale: new THREE.Vector2(1, -1), roughnessMap: blank(), metalnessMap: blank(), roughness: 1, metalness: 1, side: THREE.DoubleSide }), KELP = LAND.clone()
const weak = document.body?.dataset.weak, small = (t, n) => { const i = t?.image; if (!i || i.width <= n) return; const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(i, 0, 0, n, n); i.close?.(); t.image = c; t.needsUpdate = true }
/** 載入一包，之後用 KIT[名字] 拿到可以直接複製的物件 */
export const loadKit = name => new GLTFLoader().loadAsync(`kit/${name}.glb`).then(g => g.scene.traverse(o => {
  if (!o.isMesh) return; const m = o.material; KIT[o.name] = o; o.position.set(0, 0, 0); if (!m.map) { m.dispose(); o.material = LAND; return }
  if (o.name.endsWith('-glow')) { o.material = new THREE.MeshBasicMaterial({ map: m.map, color: new THREE.Color(3, 3, 3) }); return } o.castShadow = true // 名字有 -glow 的是自己會亮的燈
  for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) { m[k].anisotropy = 4; small(m[k], k === 'map' ? weak ? 1024 : 2048 : k === 'normalMap' && !weak ? 1024 : 512) } // 粗糙度看不出細節，一律縮小省記憶體
}))
/** 章魚腳的皮：一格可以上下左右接起來的貼圖 */
export async function loadSkin() {
  const [map, normalMap] = await Promise.all(['color', 'normal'].map(n => new THREE.TextureLoader().loadAsync(`kit/arm-${n}.webp`))); map.colorSpace = THREE.SRGBColorSpace
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4 } KIT.skin = new THREE.MeshStandardMaterial({ map, normalMap, roughness: .24, side: THREE.DoubleSide })
}
