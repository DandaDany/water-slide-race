// 測試用的假顯示卡和假下載：讓 node 可以直接執行 display.js。three.js 是真的（docs/vendor），只有 WebGLRenderer 換成空殼
// 抓得到：程式丟錯、物件座標算壞、該出現的東西沒出現。抓不到：著色器編譯錯誤、畫面好不好看、跑得順不順
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
const DOCS = new URL('docs/', import.meta.url), THREE = new URL('vendor/three.module.js', DOCS).href, SHIM = 'fake:three'
const SOURCE = `export * from ${JSON.stringify(THREE)}
const gl = new Proxy({}, { get: (_, k) => k === 'isContextLost' ? () => false : () => 0 })
/** 畫的時候檢查每個看得到的物件：座標一定要是正常數字 */
export class WebGLRenderer {
  constructor({ canvas } = {}) { Object.assign(this, { domElement: canvas, shadowMap: {}, debug: {}, xr: {}, coordinateSystem: 2000, toneMapping: 0, autoClear: true, capabilities: { getMaxAnisotropy: () => 4, isWebGL2: true }, info: { programs: [{ isReady: () => true }], render: { triangles: 0, calls: 0 }, memory: {}, reset() { this.render.calls = 0 } }, target: null }); return new Proxy(this, { get: (t, k) => k in t || typeof k === 'symbol' || k === 'then' ? t[k] : () => {}, set: (t, k, v) => (t[k] = v, true) }) }
  getContext() { return gl } getRenderTarget() { return this.target } setRenderTarget(t) { this.target = t } getActiveCubeFace() { return 0 } getActiveMipmapLevel() { return 0 } getPixelRatio() { return 1 } getClearAlpha() { return 1 } getClearColor(c) { return c } getSize(v) { return v.set(390, 780) } getDrawingBufferSize(v) { return v.set(390, 780) } setSize(w, h) { this.domElement.width = w; this.domElement.height = h }
  render(scene, cam) {
    scene.updateMatrixWorld(); if (!cam.parent) cam.updateMatrixWorld(); const ok = (o, m) => { for (const v of m.elements) if (!Number.isFinite(v)) throw new Error('座標壞掉：' + (o.name || o.type)) }; ok(cam, cam.matrixWorld); ok(cam, cam.projectionMatrix)
    scene.traverseVisible(o => { if (!o.isMesh && !o.isPoints && !o.isSprite) return; if (!o.geometry || !o.material) throw new Error('沒有形狀或材質：' + o.type); ok(o, o.matrixWorld); this.info.render.calls++ })
  }
}`
/** 裝到全域；要在 fakedom 的 install 之後、載入 display.js 之前呼叫。回傳 frame(秒)：手動推進一格畫面 */
export function installGpu() {
  registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: SHIM, shortCircuit: true } : next(s, c), load: (u, c, next) => u === SHIM ? { format: 'module', source: SOURCE, shortCircuit: true } : next(u, c) })
  const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }), real = globalThis.fetch, missing = []
  set('Request', class { constructor(url) { this.url = String(url) } }); set('ProgressEvent', class extends Event {}); set('createImageBitmap', async () => ({ width: 4, height: 4, close() {} }))
  set('fetch', async q => { const url = q.url || String(q); if (url.startsWith('blob:')) return real(url); if (url === '/urls') return Response.json({ phoneUrl: '', touchUrl: '' }); if (url === '/state') return new Response(''); try { return new Response(readFileSync(new URL(url, DOCS))) } catch { missing.push(url); return new Response('', { status: 404 }) } })
  const make = document.createElementNS; document.createElementNS = (ns, tag) => { const e = make(ns, tag); if (tag === 'img') Object.defineProperty(e, 'src', { set() { setTimeout(() => { for (const f of e.on.load || []) f.call(e) }) } }); return e } // <img> 一設網址就算載好
  let jobs = [], now = performance.now(), id = 0; set('requestAnimationFrame', f => (jobs.push([++id, f]), id)); set('cancelAnimationFrame', n => { jobs = jobs.filter(j => j[0] !== n) })
  return { missing, frame: (dt = 1 / 60) => { now += dt * 1000; const list = jobs; jobs = []; for (const [, f] of list) f(now) } }
}
