// 選角畫面的全身展示：用遊戲裡同一份 3D 模型和每個人自己的姿勢。單人版、手機手把、大螢幕共用
// 有自己的小畫布；比賽開始就整個關掉，把顯示卡記憶體還給遊戲
import * as THREE from 'three'
import { loadCast, Body, CAST } from './body.js'
const LOW = -.16 // 台座下緣
const WIDE = 1.95 // 好幾個人並排時，一個人留多寬

/** box 是要放畫布的元素。show(角色陣列) 換人，stop() 關掉；關掉後再 show 會重新打開 */
export function makeSelect(box) {
  let gl, scene, cam, bodies = [], want = [], raf = 0, prev = 0, cast, canvas, token = 0
  let high = 0, wide = 0 // 鏡頭現在裝得下多高、半邊多寬
  const P = new THREE.Vector3()
  /** 量現在這個姿勢的頭頂和手伸到哪，鏡頭貼著人拍：人越大越好，但頭、手、腳都不能切到 */
  const measure = () => {
    let h = 1.5, w = .8; for (const b of bodies) { b.root.updateWorldMatrix(true, true); h = Math.max(h, b.at(2, P).y + .34 * b.tall); for (const i of [3, 4, 5, 6, 8, 10]) { if (i === 4 || i === 6) b.bones[i].localToWorld(P.set(i === 6 ? .36 : -.36, 0, 0)); else b.at(i, P); h = Math.max(h, P.y + .1); w = Math.max(w, Math.abs(P.x) + .14) } }
    const near = (a, b) => !a ? b : a + (b - a) * (b > a ? .5 : .07); high = near(high, h + .06); wide = near(wide, w) // 要變大時馬上退後，要變小時慢慢靠近
  }
  const fit = () => {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return false; const sharp = Math.min(devicePixelRatio, 2); if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) { gl.setPixelRatio(sharp); gl.setSize(w, h) }
    measure(); const need = Math.max(high - LOW, 2 * wide / (w / h)) * 1.04, mid = LOW + need / 2; cam.aspect = w / h; cam.position.set(0, mid + .12, need / 2 / Math.tan(cam.fov * Math.PI / 360) + .45); cam.lookAt(0, mid, 0); cam.updateProjectionMatrix(); return true // 高和寬都要裝得下，頭腳和手才不會被切掉
  }
  function open() {
    canvas = document.createElement('canvas'); box.replaceChildren(canvas); gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(24, 1, .1, 60); const sun = new THREE.DirectionalLight('#fff1dc', 3.1); sun.position.set(-2.4, 4.2, 4.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(1024); sun.shadow.normalBias = .02; Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -2, far: 14 })
    scene.add(sun, new THREE.HemisphereLight('#dff4ff', '#4f6f80', 1.9)); const rim = new THREE.PointLight('#7fd8ff', 30); rim.position.set(2.2, 2.8, -2.4); scene.add(rim)
  }
  function dress() {
    for (const b of bodies) { b.stage?.removeFromParent(); b.dispose() } high = wide = 0
    bodies = want.map((id, i) => {
      const b = new Body(cast, id), base = b.mesh.material.onBeforeCompile, x = (i - (want.length - 1) / 2) * WIDE; b.mesh.material.onBeforeCompile = s => { base(s); s.uniforms.fill = { value: new THREE.Vector3(.07, .06, .05) } } // 不跟著遊戲場景的補光變色
      b.root.rotation.y = Math.PI; b.root.position.x = x; b.at0 = performance.now(); b.stage = new THREE.Mesh(new THREE.CylinderGeometry(.74, .8, .13, 48), new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: .45 })); b.stage.position.set(x, -.075, 0); b.stage.receiveShadow = true; scene.add(b.root, b.stage); return b
    })
  }
  function loop(now) {
    if (!gl) return; raf = requestAnimationFrame(loop); if (document.hidden || now - prev < 30) return; const dt = Math.min(.05, (now - prev) / 1000); prev = now
    for (const b of bodies) { const s = (now - b.at0) / 1000; b.root.rotation.y = Math.PI + Math.sin(s * .7) * .38; b.update(s > .12 && s < .5 ? 'punch' : 'cheer', dt) } // 選到的時候先揮一拳，再擺自己的招牌姿勢
    if (fit()) gl.render(scene, cam)
  }
  async function show(list) {
    want = [...list]; const mine = ++token; try { cast ??= await loadCast() } catch { box.dataset.fail = 1; return } if (mine !== token) return
    try { if (!gl) open(); dress(); delete box.dataset.fail; box.dataset.look = want.join(); if (!raf) raf = requestAnimationFrame(loop) } catch (e) { console.warn(e); box.dataset.fail = 1 } // 這支裝置開不了 3D：名字和縮圖還是能選
  }
  function stop() {
    token++; cancelAnimationFrame(raf); raf = 0; if (!gl) return
    for (const b of bodies) { b.stage.geometry.dispose(); b.stage.material.dispose(); b.dispose() } bodies = []; gl.dispose(); gl.forceContextLoss(); gl = null; box.replaceChildren(); delete box.dataset.look
  }
  return { show, stop }
}
export { CAST }
