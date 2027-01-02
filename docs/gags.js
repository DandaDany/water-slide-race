// 亂鬥水道的機關：旋轉鮪魚、巨人肚皮彈床、巨型馬桶、傳送門，以及分流前的告示牌。位置和時機都讀 game.js，這裡只負責畫
// 灰盒階段：鮪魚和巨人用現有模型放大，馬桶和傳送門是簡單幾何，之後要換成正式模型
import * as THREE from 'three'
import { V, G, U, part, merge, propMat } from './world.js'
import { Body } from './body.js'
import { shape, stand } from './show.js'
import { GAGS, tunaAt, toiletAt, gagLane } from './game.js'
import { frame, add, mergeAt, HUB } from './tracks.js'
const { sin, cos, PI, abs, max, min, random } = Math, TAU = PI * 2

/** 告示牌：深底白字，遠遠就讀得到 */
function board(w, h, color, lines) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d'); g.fillStyle = '#08293a'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = color; g.fillRect(0, 0, c.width, 22); g.fillRect(0, c.height - 22, c.width, 22); g.textAlign = 'center'; g.textBaseline = 'middle'
  lines.forEach(([text, size, x, y, fill = '#fff']) => { g.font = `900 ${size}px "PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif`; g.fillStyle = fill; g.fillText(text, x * c.width, y * c.height) })
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: false, color: '#d8d8d8' }))
}
/** 平貼在水面上的圈：標出機關碰得到的範圍 */
const zone = (r, color, w = .28, o = .85) => { const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 56).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })); m.position.y = .2; m.renderOrder = 4; return m }
const swirl = (a, b, speed) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: U.t, k: { value: 1 }, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) } }, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 q;uniform float t,k;uniform vec3 a,b;void main(){float r=length(q);if(r>1.)discard;float s=sin(atan(q.y,q.x)*3.+9.*(1.-r)+t*${speed.toFixed(1)}*k);gl_FragColor=vec4(mix(a,b,smoothstep(-.2,.5,s))*(.35+.65*r),.96);}` })

export class Gags {
  constructor(W, scene, cast, drops) {
    Object.assign(this, { W, drops }); const T = W.T, g = this.g = new THREE.Group(); scene.add(g); this.bodies = []; this.signs = []; this.mat = propMat()
    const sign = (u, mesh, y = 6.4, half = 6.6, k = HUB) => { const o = new THREE.Group(); stand(o, frame(T, k, u)); mesh.position.y = y; const poles = new THREE.Mesh(merge([-1, 1].map(s => part(G.tube(.14, .14, y + 1, 10), '#f4f2ec', 0, { p: [s * half, (y - 1) / 2, 0] })).concat(part(G.box(half * 2, .16, .16), '#f4f2ec', 0, { p: [0, y + .9, 0] }))), this.mat); poles.castShadow = true; o.add(mesh, poles); g.add(o); this.signs.push([u, o]) }
    this.list = W.gags.map(it => {
      const S = GAGS[it.type], o = new THREE.Group(), k = gagLane(it), F = frame(T, k, it.u), u = { it, o }; stand(o, { ...F, p: add(F.p, F.r, it.x) }); g.add(o)
      if (k === HUB) sign(it.u - 42, board(7.6, 1.9, S.color, [[S.name, 190, .5, .36], [S.tip, 84, .5, .76, '#ffe27a']])); else sign(it.u - 42, board(5.6, 1.9, S.color, [[S.name, 170, .5, .34], ['終點？起點？前？後？', 92, .5, .74, '#ffe27a']]), 5.2, 3, k) // 支線比較窄，牌子也跟著窄
      if (it.type === 'tuna') {
        const spin = u.spin = new THREE.Group(), fish = shape('tuna'), box = new THREE.Box3().setFromObject(fish), size = box.getSize(V()), k = S.len / max(size.x, size.y, size.z), axis = size.y >= max(size.x, size.z) ? 'y' : size.x > size.z ? 'x' : 'z', hold = new THREE.Group() // 不管模型原本朝哪，都轉成從軸心往外指
        fish.position.sub(box.getCenter(V())); hold.add(fish); hold.scale.setScalar(k); if (axis === 'y') hold.rotation.z = -PI / 2; if (axis === 'z') hold.rotation.y = PI / 2; hold.position.set(S.len / 2, .95, 0); spin.add(hold); o.add(spin)
        const post = new THREE.Mesh(merge([0, 1, 2, 3].map(i => part(G.tube(.5, .5, .5, 20), i % 2 ? '#ffffff' : '#f01818', 0, { p: [0, .25 + i * .5, 0] }))), this.mat); post.castShadow = true; o.add(post, zone(S.len, '#ff3b30'))
        const way = u.way = new THREE.Group(); for (const [s, c] of [[it.way, '#25d366'], [-it.way, '#ff3b30']]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.2).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: arrow(s === it.way), transparent: true, depthWrite: false })); m.material.color.set(c); m.position.set(s * 2.9, .24, 7.4); m.renderOrder = 5; way.add(m) } o.add(way) // 綠箭頭那邊會被往前送，紅叉那邊會被打回來
      }
      if (it.type === 'belly') {
        const b = u.body = new Body(cast, 'uncle'); this.bodies.push(b); b.root.scale.setScalar(6.8); b.look.belly.value = 1.25; b.root.rotation.y = PI; b.root.position.y = -.3; const ring = zone(1, '#ffe14a', .12); ring.scale.set(S.rx, 1, S.ru); o.add(b.root, ring) // 腳朝著來的人躺平
      }
      if (it.type === 'toilet') {
        const china = '#f3f6f7'; u.pot = new THREE.Mesh(merge([part(G.ring(S.r + .35, .42, 14, 48), china, 0, { r: [PI / 2, 0, 0], p: [0, .16, 0], s: [1, 1.14, 1] }), part(G.ball(28, 18), china, 0, { p: [0, 2.2, -3.6], s: [2.3, 2.6, .42] }), part(G.box(4.6, 2.5, 1.3), china, 0, { p: [0, 1.25, -4.9] }), part(G.box(4.9, .3, 1.6), '#dfe7ea', 0, { p: [0, 2.6, -4.9] }), part(G.tube(.12, .12, 1.1, 10), '#c9a13a', 4, { p: [1.7, 1.9, -4.1], r: [0, 0, PI / 2] })]), this.mat); u.pot.castShadow = true
        u.water = new THREE.Mesh(new THREE.CircleGeometry(S.r + .2, 44).rotateX(-PI / 2), swirl('#0b5f8a', '#bfefff', 5)); u.water.position.y = .22; u.water.renderOrder = 4; u.ring = zone(S.pull, '#2fa8ff', .3); o.add(u.pot, u.water, u.ring)
      }
      if (it.type === 'portal') {
        u.face = new THREE.Mesh(new THREE.CircleGeometry(1.55, 48), swirl('#3b0f8a', '#f3b8ff', 4)); u.face.position.y = 1.75; u.face.renderOrder = 6; const rim = new THREE.Mesh(merge([part(G.ring(1.7, .2, 12, 48), '#a06bff', 9)]), this.mat); rim.position.y = 1.75; const ring = new THREE.Group(); ring.scale.setScalar((it.r ?? S.r) / S.r); ring.add(u.face, rim); o.add(ring) // 看起來多大，就碰得到多大
      }
      return u
    })
    const f = W.fling, big = board(12, 2.6, '#ffffff', [['⬅ 飛出場', 108, .25, .36, '#ff8a7a'], ['越快飛越遠', 66, .25, .74], ['傳送門 ➡', 108, .75, .36, '#d9b8ff'], ['終點起點前後隨機', 58, .75, .74]]); sign(f.from - 52, big, 6.8)
    // 左線的盡頭：斷口前的黃黑警示
    { const o = new THREE.Group(), F = frame(T, 0, f.u - 1); stand(o, F); const lip = new THREE.Mesh(merge(Array.from({ length: 8 }, (_, i) => part(G.box(.55, .22, .5), i % 2 ? '#15161c' : '#ffc21a', 0, { p: [(i - 3.5) * .55, abs(i - 3.5) > 2.6 ? 1.05 : .08, 0] }))), this.mat), b = board(4.4, 1.5, '#ffc21a', [['沒有路了！', 190, .5, .5, '#ffc21a']]); b.position.y = 4.6; o.add(lip, b); g.add(o); this.signs.push([f.u, o]) }
  }
  update(t, dt) {
    const { W, drops } = this, now = W.t
    for (const u of this.list) {
      const { it } = u, hit = now - it.hit, splash = (p, k) => drops.splash(p, [0, 4, 0], k); if (!u.o.visible) continue
      if (u.spin) u.spin.rotation.y = tunaAt(it, now) // 模型的前方是 -z，所以角度直接對得上規則
      if (u.body) { const k = hit < 1.2 ? 1.5 * sin(hit * 19) * Math.exp(-hit * 3.4) : 0; u.body.look.belly.value = 1.25 + .04 * sin(t * 1.5) - k * .5; u.body.update('lie', dt, { wave: .3, plain: true }) }
      if (u.water) { const [part, q] = toiletAt(it, now), go = part === 'flush' ? 1 : part === 'warn' ? .3 + .5 * q : .12; u.spinT = (u.spinT || 0) + dt * go * 2.4; u.water.rotation.y = u.spinT * 2; u.water.position.y = .22 - (part === 'flush' ? .5 * sin(PI * q) : 0); u.ring.material.color.set(part === 'calm' ? '#25d366' : part === 'warn' && floor2(t * 8) ? '#ffffff' : '#ff3b30'); u.ring.scale.setScalar(part === 'flush' ? 1 - .25 * (q * 3 % 1) : 1); if (part !== 'calm' && random() < dt * (part === 'warn' ? 14 : 30)) { const a = random() * TAU, d = part === 'warn' ? random() * 1.6 : 2; drops.burst(u.o.localToWorld(V(cos(a) * d, .3, sin(a) * d)).toArray(), [0, 4, 0], 3, 1.5, '#dff8ff', .12, .6) } }
      if (it.hit > 0 && it.hit !== u.was) { u.was = it.hit; splash(u.o.localToWorld(V(0, .6, 0)).toArray(), it.type === 'portal' ? .6 : 1.2) }
    }
  }
  range(u) { for (const q of this.list) q.o.visible = q.it.u > u - 16 && q.it.u < u + 190; for (const [at, o] of this.signs) o.visible = at > u - 2 && at < u + 150 }
  dispose() { for (const b of this.bodies) b.dispose(); this.g.removeFromParent(); this.g.traverse(o => { if (o.isMesh && (o.material === this.mat || o.material.isMeshBasicMaterial || o.material.isShaderMaterial)) { o.geometry.dispose(); o.material.map?.dispose?.(); o.material.dispose() } }) }
}
const floor2 = v => Math.floor(v) % 2
const arrows = {}
function arrow(ok) { const c = arrows[ok] ??= Object.assign(document.createElement('canvas'), { width: 128, height: 192 }), g = c.getContext('2d'); g.clearRect(0, 0, 128, 192); g.strokeStyle = '#fff'; g.lineWidth = 30; g.lineCap = g.lineJoin = 'round'; g.beginPath(); if (ok) { g.moveTo(64, 170); g.lineTo(64, 34); g.moveTo(20, 80); g.lineTo(64, 30); g.lineTo(108, 80) } else { g.moveTo(24, 50); g.lineTo(104, 142); g.moveTo(104, 50); g.lineTo(24, 142) } g.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t }
