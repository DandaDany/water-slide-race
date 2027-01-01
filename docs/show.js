// 會動的東西：障礙、補給、選手身上的裝備、水花，以及五種特殊事件的動畫
import * as THREE from 'three'
import { V, C, G, U, part, merge, stick, propMat, airy, AIR } from './world.js'
import { Body } from './body.js'
import { BEAST, fur, coatMat } from './beast.js'
import { KIT } from './kit.js'
import { frame, skyAt, spotAt, bed, add, sub, mix, unit, cross, dot, smooth, clamp, curlAt, mergeAt, onWall, HUB } from './tracks.js'
import { spot, aim, legOf, legSpot, hazardX, padAt, leapOf, HUG, FLY, DIVE, COLORS, SUPPLY, ARMS, TOP, TRICK } from './game.js'
const { sin, cos, abs, min, max, PI, floor, atan2, exp, random, hypot } = Math, TAU = PI * 2, M = new THREE.Matrix4(), X = V(), Y = V(), Z = V()
/** 把座標框（位置、前、上、右）套到物件上；物件的正面朝 -z */
export const stand = (o, F, s = 1) => { M.makeBasis(X.set(...F.r), Y.set(...F.n), Z.set(-F.f[0], -F.f[1], -F.f[2])).setPosition(...F.p); M.decompose(o.position, o.quaternion, o.scale); o.scale.setScalar(s) }
const at = (T, k, u, x, y) => onWall(frame(T, k, u), x, y, curlAt(T, k, u)), floorOf = (T, k, u, x) => k === HUB || curlAt(T, k, u) ? 0 : bed(T.look, x) // 開放式水道的底是彎的，其他是平的或圓的

// ───────── 零件庫 ─────────
let mat; const paintM = () => mat ??= propMat() // 還沒換成 Blender 模型的零件共用的材質
/** 拿一個模型。正面朝 -z；除了水豚，都在 Blender 裡做好（make/blender） */
export const shape = n => {
  if (n === 'capy') { const m = new THREE.Mesh(BEAST.buddy, paintM()); m.castShadow = true; m.add(fur('buddy', 8, .036)); return m }
  const k = KIT[n].clone(); if (n === 'diver') { const d = KIT.duck.clone(); d.scale.setScalar(.58); d.position.set(0, .9, .02); k.add(d) } return k
}
const glow = (color, o = .5) => new THREE.MeshBasicMaterial({ color: C(color).multiplyScalar(2.2), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }) // 比白色還亮，才會有輝光
const bubbleM = new THREE.MeshPhysicalMaterial({ color: '#dff8ff', transparent: true, opacity: .2, roughness: .05, envMapIntensity: 2.2, depthWrite: false }), bubbleG = new THREE.SphereGeometry(.78, 24, 16), haloG = new THREE.RingGeometry(.86, 1.02, 40)
const sprite = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t }
const askM = () => new THREE.SpriteMaterial({ map: sprite(64, 64, g => { g.font = '900 54px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = '#1a6fb8'; g.lineWidth = 8; g.strokeText('?', 32, 51); g.fillText('?', 32, 51) }), transparent: true, depthWrite: false }); let ask
export const HALO = { ...Object.fromEntries(Object.entries(SUPPLY).map(([k, v]) => [k, v.color])), bowl: '#3a3c52' }
/** 手上拿的大小、被舉起來給人看的大小、中心點離握把多高 */
const HELD = { flip: [1.35, 2.5, .27], tuna: [1.05, 1.5, .62], oar: [1.02, 1.02, .7], ball: [1, 2.3, .14] }

// ───────── 水花粒子：固定數量重複使用 ─────────
export class Drops {
  constructor(scene, n = 4200) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-9999); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.life = new Float32Array(n)
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('vel', new THREE.BufferAttribute(this.v, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('look', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage))
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 720 }, cv: { value: V() }, lit: U.lit }, vertexShader: 'attribute vec4 look;attribute vec3 vel;varying vec3 c;varying float d,s,st,thin;varying vec2 dir;uniform float h;uniform vec3 cv;void main(){c=look.rgb;if(position.y<-9e3){d=s=0.;st=thin=1.;dir=vec2(1.,0.);gl_PointSize=1.;gl_Position=vec4(9.,9.,9.,1.);return;}vec4 m=modelViewMatrix*vec4(position,1.);d=-m.z;s=step(.5,look.a);vec4 m2=modelViewMatrix*vec4(position+(vel-cv)*.012,1.);vec2 e=m2.xy/max(.5,-m2.z)-m.xy/max(.5,-m.z);float L=length(e);dir=L>1e-5?e/L:vec2(1.,0.);st=1.+min(3.2,L*max(.5,-m.z)/look.a)*(1.-s);gl_PointSize=min(mix(90.,220.,s),look.a*h/max(.5,-m.z)*mix(1.,st,.5));st=min(st,max(1.,gl_PointSize/3.5));thin=min(1.,gl_PointSize/4.);thin*=thin;gl_PointSize=max(4.,gl_PointSize);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 c;varying float d,s,st,thin;varying vec2 dir;uniform vec3 lit;void main(){vec2 q=gl_PointCoord*2.-1.;q=vec2(dot(q,vec2(dir.x,-dir.y)),dot(q,dir.yx)*st);float r=dot(q,q);if(r>1.)discard;if(s>.5){gl_FragColor=vec4(c*lit*.85,(1.-r)*(1.-r)*.3*smoothstep(1.6,5.,d));return;}float z=sqrt(1.-r);vec3 n=vec3(q.x,-q.y,z);float l=.86+.2*n.y+pow(max(0.,dot(n,normalize(vec3(-.4,.7,.6)))),24.)*.9;gl_FragColor=vec4(c*l*lit,(1.-r*r*.7)*.62*smoothstep(1.6,4.,d)*thin);}' })
    const o = this.o = new THREE.Points(g, this.m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o)
  }
  /** 從 p 噴 n 顆，基本速度 v，散開 spread */
  burst(p, v, n, spread, color = '#eafcff', size = .1, life = .7) { const c = C(color); for (; n > 0; n--) { const i = this.i = (this.i + 1) % this.n, a = random() * TAU, z = random() * 2 - 1, s = spread * (.4 + random() * .6), q = Math.sqrt(1 - z * z); this.p.set([p[0] + (random() - .5) * .5, p[1] + random() * .2, p[2] + (random() - .5) * .5], i * 3); this.v.set([v[0] + cos(a) * q * s, v[1] + abs(z) * s, v[2] + sin(a) * q * s], i * 3); this.c.set([c.r, c.g, c.b, size * (.5 + random())], i * 4); this.life[i] = life * (.6 + random() * .8) } }
  /** 大水花：水珠往四周炸開，加上一團水霧。k 是力道，1 大約是從兩公尺落下 */
  splash(p, v, k = 1, color = '#eafcff') { const q = this.n / 4200; this.burst(p, add(v, [0, 3 + 3 * k, 0]), 70 * k * q, 4 + 4 * k, color, .1 + .05 * k, .9); this.burst(p, v.map(e => e * .8), 60 * k * q, 6 + 3 * k, '#ffffff', .06, .7); this.burst(p, add(v.map(e => e * .7), [0, 2, 0]), 10 * k * q, 2.5 + k, '#f4feff', .9 + .5 * k, .6) }
  step(dt) { for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) continue; if ((this.life[i] -= dt) <= 0) { this.p[i * 3 + 1] = -9999; continue } this.v[i * 3 + 1] -= 13 * dt; for (let k = 0; k < 3; k++) this.p[i * 3 + k] += this.v[i * 3 + k] * dt } for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true }
}

// ───────── 觸手：每一格重新算彎曲的管子 ─────────
class Tentacle {
  constructor(scene, r0 = .9, n = 34, m = 12, long = 12) { // long：大約幾公尺長，貼圖照粗細縮放，吸盤才會是圓的
    this.n = n; this.m = m; this.r0 = r0; const g = this.g = new THREE.BufferGeometry(), N = (n + 1) * (m + 1), idx = [], uv = new Float32Array(N * 2)
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { uv.set([j / m, -Math.log(1 - .72 * i / n) / .72 * long / (2 * TAU * r0)], (i * (m + 1) + j) * 2); if (i < n && j < m) { const q = i * (m + 1) + j; idx.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2) } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx)
    this.o = new THREE.Mesh(g, KIT.skin); this.o.frustumCulled = false; this.o.castShadow = true; scene.add(this.o)
  }
  /** f(0–1) 給出中心線上的點 */
  set(f, R, U) { const { n, m, r0 } = this, P = this.g.attributes.position.array, N = this.g.attributes.normal.array; let up = [0, 1, 0]; for (let i = 0; i <= n; i++) { const t = i / n, p = f(t), d = unit(sub(f(min(1, t + .02)), f(max(0, t - .02)))), s = unit(cross(d, U ? U(t) : up)), v = cross(s, d), r = R ? R(t) : r0 * (1 - t * .72); up = v; for (let j = 0; j <= m; j++) { const a = j / m * TAU, q = (i * (m + 1) + j) * 3, x = add(s.map(e => e * cos(a)), v, sin(a)); N.set(x, q); P.set(add(p, x, r), q) } } this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true }
}

// ───────── 五種事件 ─────────
function crest() { // 捲起來的大浪
  const N = 26, W = 12, pos = [], q = [], idx = []; for (let j = 0; j <= W; j++) for (let i = 0; i <= N; i++) { const t = i / N, x = (j / W * 2 - 1), h = 1 - .28 * x * x, a = -.5 + t * 4.4, r = 1.9 * (1 - t * .42), z = t < .3 ? 5 * (1 - t / .3) + .4 : .4 - 1.5 * (t - .3), y = t < .3 ? 2.2 * (t / .3) ** 2 : 2.2 + 1.5 * sin(min(PI, (t - .3) / .7 * PI * .95)); pos.push(x * 2.3, y * h, z - (t > .3 ? 1.6 * (1 - cos((t - .3) / .7 * PI)) : 0)); q.push(x * 3, t * 9, 0, 0) } for (let j = 0; j < W; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv2', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); g.computeVertexNormals(); return g
}
function barrel() { // 事件用的巨浪：正面是往內凹的水牆，頂端往前捲
  const N = 40, W = 18, pos = [], q = [], idx = []; for (let j = 0; j <= W; j++) for (let i = 0; i <= N; i++) { const t = i / N, x = j / W * 2 - 1, h = 1 - .42 * x * x + .05 * sin(x * 9), a = t < .62 ? -PI / 2 + t / .62 * 3.9 : 2.33 - (t - .62) / .38 * 2.33, R = t < .62 ? 2.4 : 2.85, low = t > .85 ? (t - .85) / .15 : 0; pos.push(x * 4.3, max(0, (2.5 + R * sin(a) * (1 - low) - 2.5 * low)) * h, R * cos(a) + low * 2.2 + x * x * 1.2); q.push(x * 5, t < .62 ? t / .62 * 7.6 : 7.6 - (t - .62) / .38 * 4, 0, 0) } for (let j = 0; j < W; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv2', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); g.computeVertexNormals(); return g
}
const waveM = () => { const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { t: U.t, wA: U.wA, wB: U.wB, sd: U.sunDir, lit: U.lit }, vertexShader: 'attribute vec4 uv2;varying vec2 q;varying vec3 n,w,tx;void main(){q=uv2.xy;mat3 m=mat3(modelMatrix);n=m*normal;tx=normalize(m[0]);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec2 q;varying vec3 n,w,tx;uniform float t;uniform vec3 sd,lit;uniform sampler2D wA,wB;${AIR}void main(){
  vec2 u1=vec2(q.x*.17,q.y*.07-t*.5),u2=vec2(q.x*.42+.3,q.y*.19-t*.9);vec4 a=texture2D(wA,u1),b=texture2D(wA,u2),c=texture2D(wA,vec2(q.x*1.1,q.y*.5-t*1.6));vec2 s=(texture2D(wB,u1).xy-.5)*1.3+(texture2D(wB,u2).xy-.5)*1.1;vec3 v=normalize(cameraPosition-w),N=normalize(n);if(dot(N,v)<0.)N=-N;vec3 T=normalize(tx-N*dot(tx,N)),B=cross(N,T);N=normalize(N+(T*s.x+B*s.y)*.8);
  float lip=smoothstep(5.8,8.2,q.y+a.r*1.6+b.g*1.2),f=clamp((a.g*.6+b.g*.7)*smoothstep(.35,.7,a.b+q.y*.035)*(.4+c.g*1.2)+lip*(.55+b.b*.7),0.,1.),fr=.03+.97*pow(1.-max(0.,dot(N,v)),5.),dif=max(0.,dot(N,sd)),back=pow(max(0.,dot(-v,sd)),2.)*.6+.25;
  vec3 col=mix(vec3(.006,.075,.095),vec3(.03,.3,.3),smoothstep(1.,7.5,q.y)*(.5+back))*(.7+.6*a.r)+vec3(.02,.16,.14)*dif;vec3 R=reflect(-v,N);R.y=abs(R.y);col*=dot(lit,vec3(.6));col=mix(col,air.w>.5?hue[2]*.5:heaven(R,2.),fr*.8);col+=airSun*pow(max(0.,dot(R,sd)),120.)*2.5;col=mix(col,lit*(.5+.5*dif+.2*c.b),f);gl_FragColor=vec4(aerial(col,w-cameraPosition),mix(.93,1.,f));}` }); airy(m); return m }

/** 事件動畫。隨時依事件狀態決定演到哪，誰先到就從誰開始演 */
export class Happening {
  constructor(world, W, e, drops, cast) {
    Object.assign(this, { world, W, e, drops, T: W.T }); const g = this.g = new THREE.Group(), T = W.T; world.scene.add(g); this.F = frame(T, e.k, e.u); this.side = e.k < T.mid ? -1 : 1; this.color = COLORS[e.k][1]; const up = [0, 1, 0]
    this.right = unit(cross([this.F.f[0], 0, this.F.f[2]], up)); this.home = add(add(frame(T, this.side < 0 ? 0 : T.n - 1, e.u + 14).p, this.right, this.side * 13), up, -1); g.visible = false
    if (e.type === 'octopus') {
      this.head = shape('kraken'); g.add(this.head); this.arms = Array.from({ length: 6 }, () => new Tentacle(g, .95)); this.slap = []
      if (!e.a) this.hand = new Tentacle(g, 1.25, 70, 18, 20); else { this.leg = new Tentacle(g, 1.5, 110, 20, 32)
      // 腿的最後位置：從身體鑽到水道下面，由斷口拱出來，搭到最快的水道，腳尖往外捲
      const L = legOf(W, e), core = q => { const s = legSpot(L, q); return add(s.p, s.n, -L.r(q)) }, D = core(0), A = add(this.home, up, 2), K = add(add(D, L.F[0], -10), up, -6), B = add(mix(A, K, .3), up, 4), tip = core(1), E = L.F.at(-1), out = unit(cross(E, up)).map(v => v * (e.k < e.to ? 1 : -1)); this.root = A
      this.rest = q => { if (q < .26) { const s = q / .26, w = 1 - s; return A.map((_, i) => w * w * w * A[i] + 3 * w * w * s * B[i] + 3 * w * s * s * K[i] + s * s * s * D[i]) } if (q < .9) return core((q - .26) / .64); const s = (q - .9) / .1 * 4.4, h = 2.1 - .33 * s; return add(add(add(tip, E, h * sin(s)), out, h * (1 - cos(s))), up, .12 * s * s) }
      this.fat = q => q < .26 ? 2.1 - .6 * q / .26 : q < .9 ? L.r((q - .26) / .64) : .5 - .38 * (q - .9) / .1; this.top = q => q < .26 ? mix(up, L.n[0], smooth(q / .26)) : q < .9 ? legSpot(L, (q - .26) / .64).n : L.n.at(-1)
      const hit = legSpot(L, .16).p; this.high = (q, t, wind) => { const M1 = add(mix(A, hit, .25), up, 20 + wind * 6), T1 = add(add(hit, up, 15 + wind * 7), L.F[0], -6 * wind), c = mix(mix(A, M1, q), mix(M1, T1, q), q), w = q * q; return [c[0] + sin(t * 2.2 + q * 5) * w * 2.2, c[1] + sin(t * 3 + q * 4) * w * 1.4 - max(0, q - .8) * 14, c[2] + cos(t * 1.9 + q * 5) * w * 2.2] }
      }
    }
    if (e.a) { // 會斷的水道：碎片往外炸，兩頭留下參差的斷口
      this.planks = Array.from({ length: 34 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.3 + random() * .9, .1, .5 + random() * 1.6), new THREE.MeshStandardMaterial({ color: i % 3 ? this.color : '#ffffff', roughness: .5 })); m.visible = false; m.userData = { x: (random() - .5) * 4, u: random() * (e.b - e.a), v: [(random() - .5) * 13, 5 + random() * 12, (random() - .5) * 13], w: random() * 9 }; g.add(m); return m })
      const bits = []; for (const [u, dir] of [[e.a, -1], [e.b, 1]]) { const o = new THREE.Object3D(); for (let x = -2.1; x < 2.15; x += .3) { const h = .5 + random() * 1.5; stand(o, at(T, e.k, u, x, bed(T.look, x) - .12)); o.updateMatrix(); bits.push(part(new THREE.ConeGeometry(.24, h, 4).rotateY(PI / 4).scale(1, 1, .45).translate(0, h / 2 - .12, 0).rotateX(dir * PI / 2 + (random() - .3) * .5).rotateY((random() - .5) * .5), random() < .3 ? '#ffffff' : this.color, 0).applyMatrix4(o.matrix)) } } this.torn = new THREE.Mesh(merge(bits), propMat()); this.torn.visible = false; g.add(this.torn)
    }
    if (e.type === 'pirates') { this.boat = shape('ship'); this.boat.scale.setScalar(1.25); g.add(this.boat); this.balls = Array.from({ length: 5 }, () => { const m = shape(e.end === 2 ? 'dog' : 'shell'); m.scale.setScalar(e.end === 2 ? 3.4 : 1); g.add(m); return m }); if (e.end === 1) { this.man = new Body(cast, 'leo'); g.add(this.man.root) } }
    if (e.type === 'aliens') {
      this.saucer = shape('ufo'); this.saucer.add(shape('ufo-glow')); this.dome = new THREE.Mesh(new THREE.SphereGeometry(2.1, 26, 14, 0, TAU, 0, PI / 2), new THREE.MeshPhysicalMaterial({ color: '#bff7ff', transparent: true, opacity: .3, roughness: .05, depthWrite: false })); this.dome.position.y = .7; this.dome.scale.y = 1.25; this.saucer.add(this.dome); this.saucer.scale.setScalar(.8); g.add(this.saucer); this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.5, 1, 30, 1, true).translate(0, -.5, 0), glow('#7dff8a', .3)); this.beam.renderOrder = 6; g.add(this.beam); const pts = [], N = 90, idx = [], S = [[-1.9, 1], [-1.2, .3], [0, 0], [1.2, .3], [1.9, 1]]
      for (let i = 0; i <= N; i++) { const u = e.u + 14 + i / N * 104, c = skyAt(T, u), f = unit(sub(skyAt(T, u + 1), c)), r = unit(cross(f, up)); for (const [x, y] of S) pts.push(...add(add(c, r, x), up, y - .15)) } for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5) } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); q.setIndex(idx)
      this.road = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: U.t }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform float t;void main(){float s=fract((p.x+p.z)*.09-t*1.6);vec3 c=mix(vec3(.1,.9,.45),vec3(.55,.25,1.),sin(p.x*.06+p.z*.05+t)*.5+.5);gl_FragColor=vec4(c*(.45+.9*smoothstep(.75,1.,s)),.55);}' })); this.road.renderOrder = 6; g.add(this.road)
    }
    if (e.type === 'wave') { const F = at(T, e.k, e.u, 0, 0), c = this.color; this.gate = shape('gate'); g.add(this.gate); stand(this.gate, F); waveMat ??= waveM(); this.big = new THREE.Mesh(barrel(), waveMat); this.big.visible = false; this.big.renderOrder = 4; g.add(this.big) }
    if (e.type === 'jet') { this.ski = shape(e.end === 1 ? 'bowl' : 'jet'); this.ski.scale.setScalar(1.25); this.load = e.end === 1 ? 2.6 : 1.25; if (e.end === 2) { const c = shape('capy'); c.scale.setScalar(.72); c.position.set(0, 1.08, -.25); this.ski.add(c) } this.chute = shape('chute'); this.halo = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.1, 44).rotateX(-PI / 2), glow(this.color, .8)); this.plane = shape('plane'); g.add(this.ski, this.chute, this.halo, this.plane) }
    this.mark = 0
  }
  update(dt, t, lead) {
    const { e, g, T, W, drops } = this, a = e.on ? t - e.on : -1, last = min(...W.riders.map(r => r.time || r.sea ? 1e9 : r.u)), gone = last > e.u + 150; g.visible = a >= 0 && !gone; if (!g.visible) return
    const f0 = e.fired ? t - e.fired : -1, rise = smooth(a / 1.8), up = [0, 1, 0], yaw = atan2(-this.F.f[0], -this.F.f[2])
    if (e.type === 'octopus') {
      const f = e.fired ? t - e.fired : -1, p = add(this.home, up, -16 * (1 - rise) + sin(t * 1.3) * .6), prey = W.riders.find(r => r.carry?.kind === 'leg'), look = prey ? spot(W, prey).p : frame(T, e.k, f > .5 ? e.u + 8 : e.u - 14).p; if (a < 1.6 && random() < dt * 26) drops.splash(add(p, up, 2), [0, 6, 0], .5)
      this.head.position.set(...p); this.head.rotation.set(sin(t * 1.7) * .08, atan2(p[0] - look[0], p[2] - look[2]), sin(t * 1.1) * .1); const sq = 1 + sin(t * 2.6) * .05; this.head.scale.set(1.12 / sq, 1.12 * sq, 1.12 / sq)
      // 要讓人滑的那條腿：高高舉起、砸下去，之後就固定不動
      if (this.hand) { // 沒有打斷水道的結局：伸手擊掌，或是抓錯人
        const c = e.hit ? t - e.hit : -1, F = at(T, e.k, e.u, this.side * 2.5, 2.1), prey = e.end === 2 && W.slow?.kind === 'octopus' && W.riders.find(r => r.id === W.slow.to && r.sea?.v), g = prey && spot(W, prey), A = add(this.home, up, 2), far = add(add(F.p, this.right, this.side * 3), up, 3.5 + sin(t * 2) * .8), goal = g && g.q < g.out ? add(g.p, up, .6) : c > 0 && c < .35 ? add(F.p, F.r, -this.side * 3.4 * sin(c / .35 * PI)) : mix(far, F.p, smooth((f - .6) / .7))
        this.reach = this.reach && dt ? mix(this.reach, goal, 1 - exp(-dt * (g ? 22 : 12))) : goal; const H = this.reach, K = add(mix(A, H, .55), up, 13 + sin(t * 1.6)), end = add(H, this.right, -this.side * .4); this.hand.set(q => { const w = 1 - q, p = [0, 1, 2].map(i => w * w * A[i] + 2 * w * q * K[i] + q * q * end[i]), z = max(0, q - .86) / .14; return add(add(p, up, z * z * 1.5), this.right, this.side * z * z * 1.1 * sin(z * 2)) }, q => 1.5 - 1.05 * q + .3 * exp(-(((q - .93) / .05) ** 2)))
        if (c > 0 && !this.five) { this.five = 1; drops.splash(F.p, F.f.map(v => v * 12), 1.3); drops.burst(F.p, F.f.map(v => v * 14), 50, 8, '#ffd23a', .2, .8) }
      } else if (f < 2.4) { const k = clamp((f - .5) / .3, 0, 1) ** 2.4, wind = smooth(f / .45), sink = up.map(v => v * -18 * (1 - rise)), jolt = f > .8 ? exp(-(f - .8) * 5) * sin(f * 42) * .5 : 0; this.leg.set(q => { const h = k < 1 && add(this.high(q, t, wind), sink), r = k && this.rest(q); return k === 1 ? add(r, up, jolt * sin(q * PI)) : k ? mix(h, r, k) : h }, this.fat, q => k === 1 ? this.top(q) : k ? mix(up, this.top(q), k) : up) } else if (!this.still) { this.still = true; this.leg.set(this.rest, this.fat, this.top) }
      // 其他的腳一直揮，揮到水面就打出水花
      this.arms.forEach((arm, i) => { const d = i * 1.05 + yaw + .5, base = add(p, [cos(d) * 3, 1, sin(d) * 3]), r = 8.5 + i % 2 * 3, beat = sin(t * (1.5 + i * .13) + i * 1.9), lift = 5 + beat * 6.5; arm.set(q => { const s = d + sin(t * 1.1 + i + q * 2.4) * .7 * q; return [base[0] + cos(s) * r * q, base[1] - 2 * q + lift * sin(q * PI * .75 + .2) * q + sin(t * 3 + i * 2 - q * 6) * q * 1.5 + max(0, q - .72) * (10 + beat * 7), base[2] + sin(s) * r * q] }); if (beat < -.92 && !this.slap[i]) { this.slap[i] = 1; drops.splash([base[0] + cos(d) * r, base[1] - 1.5, base[2] + sin(d) * r], [0, 3, 0], .9) } else if (beat > 0) this.slap[i] = 0 })
      if (e.a) this.crack(f, dt); if (e.a && f > .8 && f < 14 && random() < dt * 40) { const s = random() < .5 ? -1 : 1, F = frame(T, e.k, e.a - .3); drops.burst(add(F.p, F.r, s * 1.5), add(F.f.map(v => v * 9), F.r, s * 2), 4, 1.6, '#eafcff', .16, 1) } // 斷口的水往下倒
    }
    if (e.type === 'pirates') {
      const p = add(add(this.home, this.right, this.side * 7), up, 6 - 14 * (1 - rise) + sin(t * 1.2) * .7), drift = -26 * (1 - rise); this.boat.position.set(...add(p, this.F.f, drift)); this.boat.rotation.set(sin(t * .9) * .04, yaw, sin(t * 1.1) * .07 + (e.fired && t - e.fired < .7 ? this.side * -.12 * sin((t - e.fired) * 9) : 0)); const f = e.fired ? t - e.fired : -1
      this.balls.forEach((b, i) => { const q = (f - i * .1) / .75; b.visible = q > 0 && q < 1; if (b.visible) { if (this.man) { b.visible = false; return } const A = add(add(p, this.right, -this.side * 3), this.F.f, (i - 2) * 2.4), B = spotAt(T, e.k, e.u - 3 + i * 4.2, 0, .2); b.rotation.set(t * 9, t * 7, 0); b.position.set(...add(mix(A, B, q), up, 7 * q * (1 - q))); drops.burst(b.position.toArray(), [0, 0, 0], 1, 1, '#6d6a72', .3, .6) } })
      if (f >= 0 && this.mark < 1) { this.mark = 1; for (let i = 0; i < 5; i++) drops.burst(add(add(p, this.right, -this.side * 3.4), this.F.f, (i - 2) * 2.4), this.right.map(v => v * -this.side * 7), 22, 4, i % 2 ? '#ffd27a' : '#dcdce2', .42, .8) }
      if (e.a) this.crack(f, dt)
      if (this.man) { const r = W.riders.find(q => q.stuck?.look === 'leo'), A = add(p, this.right, -this.side * 3), q = clamp((f - .3) / .9, 0, 1), F = at(T, e.k, e.u, 0, .1); this.man.root.visible = f > .3 && !e.hit && f < 20; if (this.man.root.visible) { const C = add(mix(A, F.p, q), up, 9 * q * (1 - q)); stand(this.man.root, { ...F, f: F.f.map(v => -v), r: F.r.map(v => -v), p: C }, 1.1); if (q < 1) this.man.root.rotateX(t * 9); this.man.update(q < 1 ? 'ko' : 'cheer', dt, { flail: q < 1 ? .9 : .1 }); if (q < 1) drops.burst(C, [0, 1, 0], 2, 1, '#9a98a2', .3, .7); else if (!this.wet) { this.wet = 1; drops.splash(F.p, [0, 4, 0], 1.3) } } } // 砲彈是一個海盜
    }
    if (e.type === 'aliens') {
      const rise = smooth(f0 / 1), on = f0 < 5, r = W.riders.find(q => q.carry?.kind === 'ufo'), base = add(this.F.p, up, 11), S = r && spot(W, r).p, p = add(S ? add(S, up, 7.5) : add(base, up, sin(t * 2) * .4 + 60 * (1 - rise) ** 2), this.right, 14 * (1 - rise) * this.side); this.saucer.position.lerp(X.set(...p), S ? min(1, dt * 9) : 1); this.saucer.rotation.set(sin(t * 3) * .08, t * 1.8, cos(t * 2.6) * .08); const low = S || spotAt(T, e.k, e.u, 0, .1), h = max(1, this.saucer.position.y - low[1])
      this.beam.position.copy(this.saucer.position).y -= .5; this.beam.scale.set(1, h, 1); this.beam.material.opacity = rise * (.22 + .12 * sin(t * 13)) * (on || S ? 1 : .6); this.road.visible = rise > .6 && !e.end; if (e.hit && !this.zap) { this.zap = 1; for (const r of W.riders) if (r.big > t || r.swap === e.hit) { const q = spot(W, r).p; drops.burst(add(q, up, 1), [0, 6, 0], 60, 8, '#a8ffb0', .24, 1) } } if (random() < dt * 20) drops.burst([low[0], low[1] + random() * h, low[2]], [0, 5, 0], 1, 1.5, '#a8ffb0', .12, .8)
    }
    if (e.type === 'wave') { const q = at(T, e.k, e.u, 0, 0); if (random() < dt * 40) { const s = random() < .5 ? -1 : 1; drops.burst(add(add(q.p, q.r, s * 2.4), q.n, .5), add(q.n.map(v => v * 5), q.f, 9), 3, 2.5, '#eafcff', .15, .6) } this.gate.scale.setScalar(max(.01, rise * (1 + .02 * sin(t * 6))))
      if (f0 >= 0) this.hero ??= W.riders.filter(r => !r.bot && r.u < e.u).sort((x, y) => y.u - x.u)[0]; const r = this.hero, on = f0 >= 0 && r && (r.surf > t || r.u < e.u + 4), size = this.size = clamp((this.size || 0) + (on ? 1.1 : -1.3) * dt, 0, 1); this.big.visible = this.close && size > 0 && !!r // 只在特寫出現，平常跟拍的鏡頭會被包進浪裡
      if (e.end === 1 && e.hit && t - e.hit < 1.3) for (let i = 0; i < 5; i++) drops.burst(add(q.p, q.r, (random() - .5) * 2.4), add(q.n.map(v => v * (17 + random() * 8)), q.f, 6), 5, 2.2, '#f2feff', .22, 1.2) // 噴上天
      if (this.big.visible) { const u = max(3, r.u - 9 - 3 * (1 - size)), B = at(T, e.k, u, 0, -.6); stand(this.big, B); this.big.scale.set(1.25, 1.5 * max(.02, smooth(size)), 1.4); for (let i = 0; i < 3; i++) if (random() < dt * 60) drops.burst(add(add(B.p, B.r, (random() - .5) * 7), up, 7 * size), B.f.map(v => v * r.v * .9), 4, 3, '#f2feff', .13, .8) } }
    if (e.type === 'jet') { const q = at(T, e.k, e.u, 0, .25), drop = f0 < 0 ? 0 : clamp(f0 / 2, 0, 1) ** .8, fly = add(add(q.p, up, 25), q.f, -70 + 62 * (f0 + 1)); this.plane.visible = f0 > -.5 && f0 < 5; stand(this.plane, { ...q, p: fly, n: up, r: unit(cross(q.f, up)) }, 1.5); this.halo.visible = !e.taken; this.ski.visible = !e.taken && f0 > .12; stand(this.halo, q); this.halo.scale.setScalar(1 + .12 * sin(t * 6)); stand(this.ski, { ...q, p: add(q.p, up, 22 * (1 - drop) + .1 * sin(t * 4) + (e.end === 1 ? .75 : 0)) }, this.load); this.chute.position.copy(this.ski.position); this.chute.position.y += drop > .98 ? min(9, (f0 - 1.9) * 5) : 0; this.chute.rotation.z = sin(t * 1.6) * .16 * (1 - drop) + (drop > .98 ? min(1.2, (f0 - 1.9) * .8) : 0); this.chute.visible = f0 > .12 && f0 < 4 }
  }
  /** 水道斷掉的那一刻和之後的碎片 */
  crack(f, dt) {
    if (f <= .8) return; const { e, T, drops } = this
    if (this.mark < 2) { this.mark = 2; this.onBreak?.(); this.torn.visible = true; const n = 8; for (let i = 0; i < n; i++) { const q = spotAt(T, e.k, e.a + (i + .5) / n * (e.b - e.a), 0, .4); drops.splash(q, [0, 5, 0], 1.5); drops.burst(q, [0, 6, 0], 16, 11, i % 2 ? this.color : '#ffb24a', .3, 1.1) } for (const m of this.planks) { m.visible = true; m.position.set(...spotAt(T, e.k, e.a + m.userData.u, m.userData.x, .3)) } }
    for (const m of this.planks) { if (f > 5) { m.visible = false; continue } m.userData.v[1] -= 15 * dt; m.position.x += m.userData.v[0] * dt; m.position.y += m.userData.v[1] * dt; m.position.z += m.userData.v[2] * dt; m.rotation.x += m.userData.w * dt; m.rotation.z += m.userData.w * .7 * dt }
  }
  dispose() { this.man?.dispose(); this.g.removeFromParent(); this.ski?.removeFromParent(); this.g.traverse(o => { if (o.isMesh && !KIT[o.name]) { o.geometry.dispose(); if (o !== this.big && o.material !== KIT.skin) o.material.dispose() } }) }
}

// ───────── 水幕：身體兩側掀起的水牆、落水炸開的水冠。用貼圖蝕出破碎的邊，比大量粒子省 ─────────
const sheet = (rows, cols, f) => { const pos = [], q = [], idx = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const [x, y, z, a, b, s] = f(i / rows, j / cols); pos.push(x, y, z); q.push(a, b, s) } for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(idx); return g }
const sheetM = (move, vert) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: U.t, wA: U.wA, lit: U.lit, k: { value: 0 }, lean: { value: 0 }, seed: { value: random() } }, vertexShader: `attribute vec3 q;varying vec3 vq;uniform float k,lean;void main(){vq=q;vec3 p=position;${vert}gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader: `varying vec3 vq;uniform float t,k,seed;uniform vec3 lit;uniform sampler2D wA;void main(){vec2 p=vec2(vq.x*.42-t*${move},vq.y*.3-t*.3);vec4 a=texture2D(wA,p*.55+seed),b=texture2D(wA,p*vec2(1.5,1.1)+seed*1.7),c=texture2D(wA,p*vec2(3.7,2.1)-seed);
  float n=a.r*.42+b.r*.34+c.r*.24,e=mix(.2,.78,pow(vq.y,.75))+(1.-k)*.35,o=smoothstep(e-.02,e+.16,n),web=clamp(b.g*.7+c.g*.9,0.,1.);o*=mix(.3,1.,smoothstep(.15,.6,web+(1.-vq.y)*.25));if(o<.02)discard;gl_FragColor=vec4(lit*(.5+.35*smoothstep(e,e+.3,n)+.4*web),o*.8);}` })
let wingG, crownG
const wings = () => { wingG ??= merge2([-1, 1].map(s => sheet(22, 6, (a, b) => [s * (.26 + a * .75 + b * (.25 + .45 * a)), sin(b * 1.9) * 1.05 * sin(PI * min(1, a * 1.04 + .02)) ** .7 * (1 - .3 * a), -.5 + a * 3.7, a * 2, b + (a > .7 ? (a - .7) * 1.4 : 0), s]))); return new THREE.Mesh(wingG, sheetM(1.5, 'p.y*=(.35+k*.9)*(1.+q.z*lean*.7);p.x*=.85+k*.3;')) }
const crown = () => { crownG ??= sheet(6, 44, (b, a) => { const r = .75 + b * .5 + b * b * .4, w = 1 + .12 * sin(a * TAU * 7) * b; return [cos(a * TAU) * r * w, b * (1.15 - .3 * b) * w, sin(a * TAU) * r * w * 1.25, a * 6, b, 0] }); return new THREE.Mesh(crownG, sheetM(.1, 'float g=lean;p.xz*=.6+g*2.3;p.y*=sin(min(1.,g*1.15+.12)*3.1416)*1.9;')) }
const merge2 = a => { const g = new THREE.BufferGeometry(); let n = 0; const idx = []; for (const x of a) { idx.push(...Array.from(x.index.array, v => v + n)); n += x.attributes.position.count } for (const k of ['position', 'q']) g.setAttribute(k, new THREE.Float32BufferAttribute(a.flatMap(x => [...x.attributes[k].array]), 3)); g.setIndex(idx); return g }

// ───────── 一位選手在畫面上的所有東西 ─────────
/** 抓人的海鷗，第二、三個子物件是翅膀 */
function gull() { const g = new THREE.Group(); g.add(shape('gull')); for (const s of [-1, 1]) { const w = shape('gull-wing'); w.scale.x = s; g.add(w) } return g }
const blobM = new THREE.MeshBasicMaterial({ color: '#03202e', transparent: true, opacity: .16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), blobG = new THREE.CircleGeometry(1, 26).rotateX(-PI / 2)
let waveG, waveMat
export class RiderView {
  constructor(cast, scene, r, drops, items) {
    this.r = r; this.scene = scene; this.drops = drops; this.cast = cast; this.items = items; this.body = new Body(cast, r.look); scene.add(this.body.root); this.hold = new THREE.Group(); scene.add(this.hold); this.on = {}; this.v = [0, 0, 0]; this.last = null; this.spin = 0; this.size = 1; this.flat = 0
    for (const n of ['ring', 'tube', 'kid', 'surf', 'jet', 'bowl', 'stars', 'capy']) { const m = this.on[n] = shape(n); m.visible = false; this.hold.add(m) } this.pal = shape('capy'); this.pal.scale.setScalar(.38); this.body.bones[2].add(this.pal);
    this.arms = {}; for (const n in HELD) { const m = this.arms[n] = shape(n); m.visible = false; scene.add(m) } this.lost = r.lost; this.armed = r.armed; this.loose = null; this.pal.position.set(0, .48, .08)
    this.bar = shape('bar'); this.bar.visible = false; scene.add(this.bar); this.by = 1.9; this.pump = 0
    this.gull = gull(); this.gull.visible = false; scene.add(this.gull); this.blob = new THREE.Mesh(blobG, blobM); this.blob.renderOrder = 3; scene.add(this.blob); waveG ??= crest(); waveMat ??= waveM(); this.wave = new THREE.Mesh(waveG, waveMat); this.wave.visible = false; this.wave.renderOrder = 4; scene.add(this.wave)
    this.jets = new THREE.Mesh(new THREE.ConeGeometry(.34, 2.6, 14, 1, true).rotateX(PI / 2).translate(0, 0, 1.5), glow('#8ff0ff', .5)); this.jets.renderOrder = 6; this.hold.add(this.jets); this.wings = wings(); this.crown = crown(); for (const o of [this.wings, this.crown]) { o.frustumCulled = false; o.renderOrder = 5; o.visible = false; scene.add(o) } this.pitch = 0
  }
  update(W, dt, t) {
    const r = this.r, S = this.S = spot(W, r), b = this.body, done = r.time && r.after > .1, far = r.sea?.v && S.q < S.out, out = r.ko || far, act = r.atk
    const go = r.launch?.at != null && leapOf(W, r), lie = r.start === 'lie', pose = this.pose = r.launch ? !go ? lie ? 'plank' : 'bar' : go[0] === 'rise' ? lie ? 'crouch' : 'dip' : go[0] === 'run' ? 'run' : 'feet' : r.sea ? far ? 'ko' : S.q < S.out ? 'fly' : 'hang' : r.time ? r.after < DIVE ? 'feet' : 'cheer' : r.ko ? 'ko' : act ? r.arm > 1 || act.kind !== act.way ? (act.way === 'kick' ? ['over', 'down'] : ['back', 'side'])[t - act.t < act.for * .7 ? 0 : 1] : act.kind : r.capy ? this.tall ? 'holdTall' : 'hold' : t - r.toss < .12 ? 'over' : t - r.toss < .42 ? 'down' : r.trick ? 'tuck' : r.stun > t ? 'dizzy' : r.hang > t ? 'hang' : r.carry?.kind === 'ufo' ? 'carry' : (r.hop || r.air && r.y > .35) && !this.own ? 'fly' : r.gear?.type === 'jet' ? 'drive' : r.gear?.type === 'surf' || r.surf > t ? 'stand' : this.own ? 'sit' : r.heavy > t ? 'sit' : r.pose === 'lie' && (r.pal || r.big > t || r.look2.fat > t) ? 'sit' : r.pose, F = frame(W.T, r.k, r.u) // 身體有變化時坐起來，才看得到
    this.spin = r.stun > t ? this.spin + dt * 11 : r.ko ? this.spin + dt * r.ko.side * 7 * max(.15, 1 - (t - r.ko.t) / r.ko.for) : this.spin * exp(-dt * 7); const trick = r.kick && t - r.kick < .75 ? (t - r.kick) / .75 : 0, gearUp = { surf: .22, jet: .5 }[r.gear?.type] || 0, ride = r.surf > t && !r.air ? 2.05 * min(1, (r.surf - t) * 2, (3 - r.surf + t) * 3 + .1) : 0, float = r.launch ? 0 : r.time ? r.after < DIVE ? 0 : -.72 * b.tall + .05 * sin(t * 2.6 + r.slot) : .05 + .03 * sin(t * 7 + r.u) + gearUp + ride + (r.ko ? .25 * abs(sin((t - r.ko.t) * 9)) * max(0, 1 - (t - r.ko.t)) : 0)
    this.size += ((r.big > t ? 2.3 : 1) - this.size) * min(1, dt * 7); this.flat += ((r.flat > t ? 1 : 0) - this.flat) * min(1, dt * (r.flat > t ? 30 : 6)); b.tilt.scale.set(b.tall * (1 + .45 * this.flat), b.tall * (1 - .86 * this.flat), b.tall * (1 + .45 * this.flat))
    const up = r.kick && t - r.kick < .75 && !r.air ? sin(trick * PI) * 1.5 : 0, p = add(S.p, S.n, float + up); stand(b.root, { ...S, p }, this.size); if (this.spin) b.root.rotateY(this.spin); if (trick) b.root.rotateX(-trick * TAU); if (r.trick) { const q = smooth((t - r.trick.t) / TRICK); b.root.translateY(.8); if (r.trick.n % 2) b.root.rotateZ(q * TAU); else b.root.rotateX(-q * TAU); b.root.translateY(-.8) } if (r.sea && S.q < S.out) b.root.rotateX(far ? (t - r.sea.t) * 9 : S.q * 14); if (r.steer && !r.hop && !r.ko) b.root.rotateZ(-r.steer * .16)
    if (act) { const g = W.riders.find(q => q.id === r.atk.to); if (g) { const d = sub(spot(W, g).p, S.p); b.root.rotateY(atan2(-dot(d, S.r), dot(d, S.f))) } } // 出手時轉向對方
    this.pitch += ((r.air ? clamp(r.vy * .05, -.55, .5) : 0) - this.pitch) * min(1, dt * 9); if (abs(this.pitch) > .01) b.root.rotateX(this.pitch) // 往上飛時仰起，往下掉時前傾
    const v = this.last ? sub(p, this.last).map(q => q / max(dt, .004)) : [0, 0, 0], a = sub(v, this.v).map(q => clamp(q / max(dt, .004), -60, 60)), push = V(a[0] * S.r[0] + a[1] * S.r[1] + a[2] * S.r[2], a[0] * S.n[0] + a[1] * S.n[1] + a[2] * S.n[2], -(a[0] * S.f[0] + a[1] * S.f[1] + a[2] * S.f[2])).multiplyScalar(.35); if (len3(v) > 130) push.set(0, 0, 0); this.v = v; this.last = p
    // 起跳前：手抓著橫桿，搖手機就拉單槓（站）或伏地挺身（躺）。橫桿會跟著身高和姿勢升降，起跳時往上彈開
    const L0 = r.launch, wait = L0 && !go, hang = wait || go[0] === 'rise' && !lie; this.pump += ((L0 ? min(1, L0.pump * .8 + (wait ? r.power * .25 : 0)) : 0) - this.pump) * min(1, dt * 16); this.by += ((!wait ? go && go[0] === 'rise' && !lie ? 1.9 : 2.42 : lie ? .4 : 1.9 * b.tall) - this.by) * min(1, dt * (go ? 22 : 11)); if (!dt) this.by = lie ? .4 : 1.9 * b.tall; this.bar.visible = r.u < 40 && r.k < HUB; if (this.bar.visible) stand(this.bar, padAt(W.T, r.launch ? r.k : this.k0 ?? r.k, .4, this.by)); if (r.launch) this.k0 = r.k
    if (wait && r.power > .5 && random() < dt * 40 * r.power) this.drops.burst(add(b.at(1, X).toArray(), S.r, (random() - .5) * .7), [0, 1.5, 0], 1, 1.2, r.power > .85 ? '#ffd23a' : '#ffffff', .05, .6)
    b.update(pose, dt, { lift: wait ? this.pump * (lie ? .2 : .36) : 0, stride: pose === 'run' ? t * 25 : undefined, grip: hang ? [lie ? .3 : .27, this.by / b.tall, (.4 - L0.s) / b.tall] : null, push, steer: r.steer || 0, look: clamp(-(r.vx || 0) * .08, -.5, .5), wave: r.v > 20 ? 1.2 : .8, flail: out ? .95 : r.stuck?.type === 'mate' ? .25 : 0 })
    // 吃了東西，身體會變
    const L = b.look, ease = (k, on, s) => L[k].value += ((on ? 1 : 0) - L[k].value) * min(1, dt * s); ease('belly', r.look2.fat > t, 5); ease('pump', r.look2.pump > t, 6); this.pal.visible = r.pal && !r.capy && !this.own
    if (L.belly.value > .05) L.belly.value *= 1 + .05 * sin(t * 15) * min(1, r.v / 30) * dt * 8;
    // 手上的武器：平常扛著，出手時照「橫掃」或「往下劈」轉過去；摔倒就飛掉
    const id = act && this.arms[act.kind] ? act.kind : ARMS[r.arm].id, gun = this.gun = this.arms[id], show = gun && !r.capy && !r.sea && !r.time && !r.launch && !out && !this.own; for (const n in this.arms) if (this.arms[n] !== this.loose?.m) this.arms[n].visible = false
    if (show && gun !== this.loose?.m) { const q = act ? clamp((t - act.t) / (act.for + .2), 0, 1) : t - r.toss < .42 ? (t - r.toss) / .42 : 0, k = smooth((q - .3) / .45), pop = max(0, 1 - (t - r.armed) * 2.5); gun.visible = true; gun.position.copy(b.bones[6].localToWorld(X.set(.29, 0, 0))); gun.quaternion.copy(b.root.quaternion).multiply(QA.setFromEuler(!q ? EA.set(flatOut(pose) ? -.9 : .3 + .06 * sin(t * 9), 0, -.3) : act?.way === 'kick' || !act ? EA.set(1 - 3 * k, 0, 0) : EA.set(-1.15 * smooth(q * 4), 0, -1.7 + 3.1 * k, 'ZXY'))); gun.scale.setScalar(HELD[id][0] * this.size * (1 + .9 * pop)) }
    if (r.armed !== this.armed) { this.armed = r.armed; this.drops.burst(add(p, S.n, 1.1), S.f.map(q => q * r.v), 30, 5, '#ffd23a', .12, .7) }
    if (r.lost !== this.lost) { this.lost = r.lost; const m = this.arms[ARMS[r.arm + 1]?.id]; if (m && !this.own) { m.visible = true; m.position.set(...add(p, S.n, .9)); this.loose = { m, t, v: add(add(S.f.map(q => q * r.v * .75), S.n, 8), S.r, (random() - .5) * 7) } } }
    if (this.loose) { const L = this.loose; L.v[1] -= 15 * dt; L.m.position.addScaledVector(X.set(...L.v), dt); L.m.rotateX(dt * 13); L.m.rotateZ(dt * 7); if (t - L.t > 1.1) { L.m.visible = false; this.loose = null } }
    // 身上的東西
    stand(this.hold, { ...S, p }, this.size); if (this.spin) this.hold.rotateY(this.spin); const o = this.on, seat = b.seat, flat = pose === 'lie'; for (const n in o) o[n].visible = false
    if (r.ring) { o.ring.visible = true; o.ring.position.set(0, seat + (this.own ? -.12 : flat ? .08 : .1), flat ? .1 : .02); o.ring.rotation.set(flat ? -1.25 : .1, t * .6, 0, 'XYZ'); o.ring.scale.setScalar(.98) }
    if (r.stuck?.type === 'tube') { o.tube.visible = true; o.tube.position.set(0, seat + .05, .05); o.tube.rotation.set(.1 + sin(t * 9) * .1, t * 2, sin(t * 8) * .12); o.tube.scale.setScalar(.92) } if (r.stuck?.type === 'kid') { o.kid.visible = true; const q = this.hold.worldToLocal(b.at(1, X)); o.kid.position.set(q.x, q.y - .05, q.z + .42); o.kid.rotation.set(-.2, sin(t * 10) * .25, sin(t * 7) * .15); o.kid.scale.setScalar(.8) }
    if (r.heavy > t) { o.bowl.visible = true; o.bowl.position.set(0, seat + .34, -.42); o.bowl.rotation.y = 2.6; o.bowl.scale.setScalar(1.15) } if (r.ko) { o.stars.visible = true; const q = this.hold.worldToLocal(b.at(2, X)); o.stars.position.set(q.x, q.y + .38, q.z); o.stars.rotation.y = t * 7 } if (r.capy) { o.capy.visible = !this.own; o.capy.scale.setScalar(.8); o.capy.position.set(0, seat + .62, -.62); o.capy.rotation.set(0, 1.5, 0) } else if (r.pal && this.own && r.gear?.type === 'jet') { o.capy.visible = true; o.capy.scale.setScalar(.62); o.capy.position.set(.1, .5 + .03 * sin(t * 9), -1.35); o.capy.rotation.set(0, 1.9 + .25 * sin(t * 1.7), -(r.steer || 0) * .2) } // 水豚坐在車頭，側著臉看你
    // 被一起拉下水的人：抱著你的背不放
    const mate = r.stuck?.type === 'mate'; if (mate && (this.mate?.key !== r.stuck.look)) { const id = typeof r.stuck.look === 'string' ? r.stuck.look : this.items?.lookOf(r.stuck.look) || 'bear'; if (this.mate?.body.id !== id) { this.mate?.body.dispose(); this.mate = { body: new Body(this.cast, id) }; this.scene.add(this.mate.body.root) } this.mate.key = r.stuck.look; this.mate.body.snap = true }
    if (this.mate) { const m = this.mate.body; m.root.visible = mate && !this.own; if (mate) { stand(m.root, { ...S, p: add(add(p, S.f, -.95), S.n, .06) }); m.root.rotateZ(sin(t * 6) * .18); m.update('cling', dt, { push, flail: .35 }) } else this.mate.key = null }
    const gear = r.surf > t && !r.gear ? 'surf' : r.gear?.type; if (gear) { const m = o[gear]; m.visible = true; m.position.set(0, gear === 'jet' ? -.42 : -.12, 0); m.rotation.set(0, 0, -(r.steer || 0) * .12) } this.jets.visible = !r.time && gear === 'jet'; if (this.jets.visible) { const fast = (r.gear?.plus || 0) + (r.plusTo > t ? r.plus : 0); this.jets.position.set(0, .2, .35); this.jets.scale.set(1, 1, .5 + fast * .06 + random() * .25); this.jets.material.opacity = .28 + random() * .2; this.jets.material.color.set(gear === 'jet' ? '#ffb84a' : '#8ff0ff') }
    // 海鷗、浪、影子
    this.gull.visible = !!r.sea && S.q > S.out - .13; if (this.gull.visible) { stand(this.gull, { ...S, p: add(p, [0, 1, 0], 2.25 + (S.q < S.out ? (S.out - S.q) * 30 : 0)) }, 1.15); for (const [i, s] of [[1, 1], [2, -1]]) this.gull.children[i].rotation.z = s * sin(t * 15) * .65 }
    this.wave.visible = r.surf > t; if (this.wave.visible) stand(this.wave, { ...S, p: add(S.p, S.f, -.7) }, .66 * min(1, (r.surf - t) * 2, (3 - r.surf + t) * 4 + .1))
    const leg = r.carry?.kind === 'leg', air = r.hop || r.carry && !leg || r.sea; this.blob.visible = !air && !r.time && !r.launch && !this.own; if (this.blob.visible) { stand(this.blob, leg ? { ...S, p: add(S.p, S.n, .05 - r.y) } : at(W.T, r.k, r.u, r.x, max(floorOf(W.T, r.k, r.u, r.x) + .05, .17))); const s = (flat ? .55 : .5) * (1 - min(.5, r.y * .12)) * this.size; this.blob.scale.set(s, 1, s * (flat ? 1.9 : 1.35)) }
    // 水花
    const d = this.drops, wet = !r.time && !r.launch && !air && !r.air && r.v > 8, fast = clamp((r.v - 8) / 34, 0, 1) * (r.ko ? .3 : 1), W1 = this.wings.material.uniforms, hot = Math.min(1, fast * .8 + (r.plusTo > t || r.gear || r.dash ? .3 : 0) + abs(F.kr) * 1.5)
    W1.k.value += ((wet ? hot : 0) - W1.k.value) * min(1, dt * (wet ? 7 : 16)); W1.lean.value = r.steer || 0; this.wings.visible = W1.k.value > .04 && !this.own; if (this.wings.visible) stand(this.wings, { ...S, p: add(S.p, S.n, .06 + gearUp) })
    if (wet && !this.own && random() < dt * 60 * fast) for (const s of [-1, 1]) d.burst(add(add(p, S.r, s * .45), S.f, .1), add(add(S.f.map(q => q * r.v * .7), S.r, s * (2.4 + r.v * .09 + max(0, -s * (r.steer || 0)) * 4)), S.n, 2.2 + r.v * .07), r.v > 32 ? 8 : 5, 2.6, '#f2feff', .032, .55)
    if (r.dash && wet && !this.own) for (const s of [-1, 1]) if (random() < dt * 50) d.burst(add(add(p, S.r, s * .5), S.f, -.3), add(add(S.f.map(q => q * r.v * .45), S.r, s * 5), S.n, 5), 4, 2.2, '#ffffff', .05, .6)
    if (wet && !this.own && fast > .5 && random() < dt * 14) d.burst(add(p, S.f, -.9), S.f.map(q => q * r.v * .75), 1, 1.2, '#f4feff', .8, .45)
    if (r.ko && random() < dt * 30) d.burst(add(p, S.n, .2), add(S.f.map(q => q * r.v * .8), S.n, 3), 5, 3.5, '#f2feff', .09, .6) // 手腳亂甩，水花四濺
    if (r.air && r.y > .4 && random() < dt * 40) d.burst(p, S.f.map(q => q * r.v * .8), 2, 1.2, '#eafcff', .07, .6) // 身上甩下來的水
    if (r.land && r.land !== this.landed) { this.landed = r.land; const k = clamp((r.slam || 6) / 9, .35, r.time ? .7 : 1.6); d.splash(add(S.p, S.n, .15), S.f.map(q => q * r.v * .62), k); if (r.time) for (const n of [0, 1]) d.burst(S.p, [0, 6 + n * 3, 0], 70, 4, '#f2feff', .035, 1); this.ring = { t, k }; b.vy -= (r.slam || 6) * .2 }
    this.crown.visible = !!this.ring && t - this.ring.t < .62; if (this.crown.visible &&= !this.own) { const q = (t - this.ring.t) / .62, c = this.crown.material.uniforms; c.lean.value = q; c.k.value = 1.1 - q * q * 1.1; stand(this.crown, { ...S, p: add(add(S.p, S.n, .05 - (r.air ? r.y : 0)), S.f, .5 - q * 3) }, .55 + this.ring.k * .55) }
    if (r.stats.hits !== this.hits) { if (this.hits !== undefined) d.burst(add(p, S.n, .6), S.f.map(q => q * 6), 34, 7, '#fff2b0', .14, .6); this.hits = r.stats.hits } if (r.got && r.got.t !== this.got) { this.got = r.got.t; d.burst(add(p, S.n, .8), S.f.map(q => q * r.v), 22, 4.5, HALO[r.got.type] || '#8fa8ff', .13, .6) } if (r.sea && !this.fell) { this.fell = 1; d.splash(p, [0, 4, 0], 1.4) } if (!r.sea) this.fell = 0; if (r.kick && r.kick !== this.kick) { this.kick = r.kick; d.burst(p, S.f.map(q => q * r.v), 40, 6, '#ffe27a', .13, .8) }
    const hurt = r.ko?.t || r.sea?.v && r.sea.t || r.flat > t && r.flat; if (hurt && hurt !== this.hurt) { this.hurt = hurt; this.burst = t; d.burst(add(p, S.n, .7), S.f.map(q => q * r.v * .5), 46, 8, '#ffe27a', .12, .7); d.burst(p, add(S.f.map(q => q * r.v * .6), S.n, 4), 46, 7, '#f2feff', .09, .8) } // 被打中：炸開
  }
  /** 每個畫面各自決定：身後的不畫 */
  detail(cam, far) { const p = this.last; if (!p) return; const to = X.set(p[0] - cam.position.x, p[1] - cam.position.y, p[2] - cam.position.z), d = to.length(), seen = d < 6 || d < far && to.dot(cam.getWorldDirection(Y)) > d * .3; this.body.root.visible = this.hold.visible = seen; if (!seen && this.gun) this.gun.visible = false }
  dispose() { this.body.dispose(); this.mate?.body.dispose(); for (const o of [...Object.values(this.arms), this.hold, this.bar, this.gull, this.blob, this.wave, this.wings, this.crown]) o.removeFromParent(); this.wings.material.dispose(); this.crown.material.dispose() }
}
const len3 = v => hypot(v[0], v[1], v[2]), QA = new THREE.Quaternion(), EA = new THREE.Euler(), flatOut = p => p === 'lie'

let whiskers
/** 碰到水豚：抱起來、舉高、臉貼到鏡頭上。掛在鏡頭前面，後面照樣是真的風景 */
export class Hug {
  constructor(scene) {
    this.g = new THREE.Group(); this.c = new THREE.Group(); this.g.visible = false; scene.add(this.g)
    this.c.add(new THREE.Mesh(BEAST.capy, coatMat()), fur('capy', 16, .026, 1, .008), new THREE.Mesh(whiskers ??= merge([-1, 1].flatMap(s => Array.from({ length: 9 }, (_, i) => { const a = [s * (.05 + .006 * (i % 3)), -.012 - .013 * (i / 3 | 0), -.165 + .016 * (i % 3)], b = [s * (.1 + .01 * (i % 3)), a[1] - .004 * i + .012, a[2] + .012], c = [s * (.15 + .012 * (i % 4)), b[1] - .02 - .003 * i, b[2] + .035]; return [stick(a, b, .0009, .0007, '#cfc3b0'), stick(b, c, .0007, .0002, '#e8dfd0')] }).flat())), paintM())); this.g.add(this.c)
  }
  /** q 是抱了幾秒 */
  pose(cam, r, t) {
    const q = r.capy ? t - r.capy.t : 9; this.g.visible = q < HUG; if (!this.g.visible) return; this.g.position.copy(cam.position); this.g.quaternion.copy(cam.quaternion); const tall = cam.aspect < 1 ? 1 : 0
    // 一開始濕背塞滿畫面 → 雙手舉起來看側臉 → 臉貼到鏡頭 → 慢慢轉過去看風景
    const K = [[0, -.1, -.35, -.5, 3.0, .5, .1], [.35, .02, -.2, -.44, 2.9, .35, 0], [.95, -.05, -.06, -.95, 1.85, .06, .05], [2.3, .03, -.02, -.84, 1.62, .0, -.05], [2.75, .1, .01, -.4, 1.35, .04, .05], [3.3, .06, .01, -.35, 1.32, -.05, -.06], [3.75, 0, -.08, -.85, 2.2, 0, 0], [HUG, .02, -.16, -1.05, 2.9, .05, .03]], i = max(0, K.findLastIndex(k => q >= k[0])), a = K[i], b = K[i + 1] || a, w = smooth((q - a[0]) / (b[0] - a[0] || 1)), k = a.map((v, j) => v + (b[j] - v) * w)
    this.c.position.set(k[1] + sin(t * 9) * .008, k[2] + sin(t * 11.3) * .012, k[3] - tall * .12); this.c.rotation.set(k[5], k[4] + sin(t * 1.7) * .06, k[6]); this.c.scale.setScalar(1.35)
  }
  hide() { this.g.visible = false }
  dispose() { this.g.removeFromParent(); this.c.children[0].material.dispose() }
}

/** 障礙、遞道具的人、洗澡的阿伯 */
export const TUBE_ITEM = .95
export class Items {
  constructor(W, scene) {
    this.W = W; ask ??= askM(); this.g = new THREE.Group(); scene.add(this.g); this.crew = []; this.men = []; this.list = W.items.map(it => {
      const o = new THREE.Group(), F = at(W.T, it.k, it.u, it.x, floorOf(W.T, it.k, it.u, it.x) + .08), u = o.userData; u.F = F; this.g.add(o)
      if (it.supply) { const h = new THREE.Mesh(haloG, glow('#ffffff', .75)), s = new THREE.Sprite(ask); h.material.depthWrite = true; s.scale.setScalar(.8); o.add(h, s); Object.assign(u, { halo: h, q: s }); if (it.side) { const E = this.edge(it); u.dock = shape('dock'); stand(u.dock, E.side < 0 ? { ...E, f: E.f.map(v => -v), r: E.r.map(v => -v) } : E); this.g.add(u.dock); u.flag = shape('flag-ask'); stand(u.flag, { ...E, p: add(add(E.p, E.r, it.side * .75), E.f, .6) }); this.g.add(u.flag); u.hold = { ...F, p: add(add(E.p, E.r, -it.side * 1.15), E.n, 1.36) }; stand(o, u.hold) } else { const b = new THREE.Mesh(bubbleG, bubbleM); b.renderOrder = 4; o.add(b); u.b = b; stand(o, F) } return [it, o] }
      const m = u.m = it.type === 'uncle' ? shape('foam') : shape(it.type === 'diver' ? 'duck' : it.type); o.add(m); if (it.type === 'diver') { u.man = shape('diver'); o.add(u.man); u.man.scale.setScalar(1.15) } m.scale.setScalar({ duck: 1, diver: 1.15, kid: 1.15, tube: 1.05, plug: curlAt(W.T, it.k, it.u) < .3 ? 1.6 : 1.15, seal: curlAt(W.T, it.k, it.u) < .3 ? 1.9 : 1.35, crab: it.k === HUB ? 1.9 : 1.4, capy: 1.45, puffer: .95 }[it.type] || 1); u.s = m.scale.x; if (it.type === 'log') m.scale.x = .55; stand(o, F); return [it, o]
    })
  }
  /** 遞道具的人站在水道邊緣外面 */
  edge(it) { const T = this.W.T, m = it.k === HUB && mergeAt(T, it.u), x = it.side * (m ? m.at(it.u).h + 1.05 : 3.35), F = frame(T, it.k, it.u); return { ...F, side: it.side, p: add(add(F.p, F.r, x), F.n, .62) } }
  /** 路邊的人：固定幾位輪流站到最近的位子 */
  people(cast, looks, n) { for (const b of [...this.crew, ...this.men]) b.body.dispose(); const make = id => { const body = new Body(cast, id); body.root.visible = false; this.g.add(body.root); return { body, it: null } }; this.crew = looks.slice(0, n).map(make); this.men = [0, 1].map(() => { const m = make('grandpa'), c = shape('cap'); m.body.bones[2].add(c); return m }); this.near = [] }
  /** who：真人選手，用來決定誰該出現、障礙什麼時候動起來 */
  update(t, dt = 0, who = []) {
    const { W } = this, T = W.T, now = W.t, close = (it, far) => who.some(r => it.u > r.u - 9 && it.u < r.u + far && (r.k === it.k || it.side && r.k < HUB && abs(r.k - it.k) < 2))
    for (const [it, o] of this.list) {
      const u = o.userData; o.visible = it.gone <= now; if (u.dock) u.dock.visible = u.flag.visible = true
      if (it.supply) {
        const g = it.type === 'arm' ? who.reduce((a, q) => abs(q.u - it.u) < abs(a.u - it.u) ? q : a, who[0]) : 0, kind = g ? ARMS[min(TOP, g.arm + 1)].id : it.type === 'arm' ? 'flip' : it.type // 武器：舉起來的就是你會拿到的那一把
        if (u.type !== kind) { u.type = kind; if (u.m) o.remove(u.m); u.m = u.h = null; if (kind) { const h = HELD[kind]; u.m = new THREE.Group(); const m = shape(kind); if (h) m.position.y = -h[2] * h[1]; m.scale.setScalar(h ? h[1] * (it.side ? 1 : .62) : ({ surf: .62, ring: .95, bowl: 1.25, pail: 1.15 }[kind] || 1.15) * (it.side ? 1.5 : .95)); u.m.add(m); o.add(u.m) } u.halo.material.color.set(HALO[it.type] || '#ffffff'); u.q.visible = !kind; if (u.flag && KIT['flag-' + it.type]) u.flag.geometry = KIT['flag-' + it.type].geometry }
        if (u.flag) u.flag.rotateY(sin(t * 2.3 + it.id) * dt * .25)
        if (!o.visible) continue; const y = it.side ? 0 : .95 + sin(t * 3 + it.id) * .1; if (u.b) u.b.position.y = y; u.halo.position.y = u.q.position.y = y; if (u.m) { u.m.position.y = y; u.m.rotation.set({ surf: 1.1, ring: 1.15 }[kind] ?? .15, it.side ? sin(t * 2 + it.id) * .5 : t * 1.8, 0) } u.halo.rotation.z = t; u.halo.scale.setScalar((it.side ? 1.25 : 1) * (1 + .06 * sin(t * 5 + it.id))); continue
      }
      if (!o.visible && it.type !== 'uncle') continue; const m = u.m, r = who.reduce((a, q) => q.k === it.k && it.u - q.u > -4 && (!a || abs(it.u - q.u) < abs(it.u - a.u)) ? q : a, null), d = r ? it.u - r.u : 99, hit = it.hit ? now - it.hit : 9
      if (it.type === 'crab') { const x = hazardX(it, now); stand(o, at(T, it.k, it.u, x, floorOf(T, it.k, it.u, x) + .05)); m.rotation.set(0, PI, sin(t * 14) * .07); m.position.y = abs(sin(t * 14)) * .05 }
      else if (it.type === 'diver') { const k = u.up = (u.up || 0) + ((d < 19 ? 1 : 0) - (u.up || 0)) * min(1, dt * 7); u.man.position.y = (-1.02 + k * .98) * u.s; u.man.rotation.set(0, PI + sin(t * 1.3) * .2, 0); m.visible = k < .12; m.position.y = sin(t * 3.2 + it.id) * .07; m.rotation.y = PI; if (k > .15 && !u.out) { u.out = 1; this.splash?.(u.F, .7) } if (d > 60) u.out = 0 }
      else if (it.type === 'uncle') { m.rotation.y = t * .3; m.position.y = sin(t * 2) * .03 }
      else if (it.type === 'puffer') { const q = hit < 1.1 ? 2.3 - .4 * hit : .95 + .05 * sin(t * 4); m.scale.setScalar(m.scale.x + (q - m.scale.x) * min(1, dt * 22)); m.rotation.set(0, PI + sin(t + it.id) * .4, sin(t * 2.2) * .1); m.position.y = sin(t * 3 + it.id) * .06 }
      else if (it.type === 'capy') { m.position.y = .5 + sin(t * 2.1 + it.id) * .05; m.rotation.set(sin(t * 1.7) * .05, PI - .5 + sin(t * .5) * .2, 0) }
      else if (it.type === 'seal') { m.rotation.y = PI + .25 * sin(it.id * 9); m.scale.set(u.s, u.s * (1 + .035 * sin(t * 1.6)), u.s); if (!u.z) { u.z = new THREE.Mesh(bubbleG, bubbleM); u.z.position.set(.1, .55 * u.s, 1.25 * u.s); o.add(u.z) } u.z.scale.setScalar(.12 + .2 * (.5 + .5 * sin(t * 1.6))) }
      else if (it.type === 'plug') { m.position.y = sin(t * 2 + it.id) * .04; m.rotation.y = it.id + sin(t) * .1 }
      else if (it.type === 'kid') { const k = d < 9 && d > 0 && !r.stuck ? 1 - d / 9 : 0; m.position.set(r ? (r.x - it.x) * k : 0, sin(k * PI) * 1.1 + sin(t * 3.2 + it.id) * .07, k * 1.5); m.rotation.set(-k * 1.1, PI + sin(t * 2 + it.id) * .3, 0) }
      else if (it.type === 'log') { m.position.y = sin(t * 2.6 + it.id) * .05; m.rotation.x = sin(t * 1.9 + it.id) * .12 }
      else { m.position.y = sin(t * 3.2 + it.id) * .07; m.rotation.set(sin(t * 2.3 + it.id) * .08, it.type === 'duck' ? PI + sin(t * .8 + it.id) * .5 : t * .7 + it.id, cos(t * 2.7 + it.id) * .08) }
    }
    if (!this.crew.length) return
    // 派人：離真人最近的幾個位子才有人
    const post = (team, want, free) => { for (const q of team) if (q.it && !want.includes(q.it)) { q.it = null; q.body.root.visible = false } for (const it of want) { if (team.some(q => q.it === it)) continue; const q = team.find(q => !q.it); if (!q) break; q.it = it; q.body.snap = true; q.up = 0 } }, far = it => min(...who.map(r => abs(it.u - r.u) + (r.k === it.k ? 0 : 14)))
    if ((this.turn = (this.turn || 0) + 1) % 6 === 1) this.want = [this.list.filter(([it]) => it.side && close(it, 75) && it.gone < 1e8).map(e => e[0]).sort((a, b) => far(a) - far(b)).slice(0, this.crew.length), this.list.filter(([it]) => it.type === 'uncle' && close(it, 60)).map(e => e[0]).slice(0, 2)]
    post(this.crew, this.want[0]); post(this.men, this.want[1])
    for (const q of this.crew) if (q.it) { const it = q.it, b = q.body, E = this.edge(it), o = this.list[W.items.indexOf(it)][1]; b.root.visible = it.gone < 1e8; stand(b.root, { ...E, f: E.f.map(v => -v), r: E.r.map(v => -v), p: add(E.p, E.r, -it.side * .12) }, 1.5); b.update(it.took && now - it.took < 1.6 ? 'cheer' : it.side > 0 ? 'offer' : 'offerL', dt, { look: it.side * .5 }); const h = b.at(it.side > 0 ? 6 : 4, X); if (o.visible) { o.position.copy(h).addScaledVector(Y.set(...E.r), -it.side * .55).addScaledVector(Y.set(...E.n), .25) } }
    for (const q of this.men) if (q.it) { const it = q.it, b = q.body, F = at(T, it.k, it.u, it.x, 0), d = min(...who.filter(r => r.k === it.k && r.u < it.u + 3).map(r => it.u - r.u), 99); q.up += ((d < 34 ? 1 : 0) - q.up) * min(1, dt * 9); if (q.up > .2 && !q.out) { q.out = 1; this.splash?.(F, 1.3) } if (q.up < .1) q.out = 0; b.root.visible = q.up > .05; stand(b.root, { ...F, f: F.f.map(v => -v), r: F.r.map(v => -v), p: add(F.p, F.n, -2.2 * (1 - q.up) - .3) }, 1.4); b.look.belly.value = .8; b.update(it.hit && now - it.hit < 1.5 ? 'sad' : 'wash', dt, { wave: 2.5 }) }
  }
  lookOf(id) { return this.crew.find(q => q.it?.id === id)?.body.id || this.crew[id % this.crew.length]?.body.id }
  /** 只畫附近的 */
  /** near：第一人稱時，貼到臉上的大東西先收起來，鏡頭才不會跑進去 */
  range(u, near0 = -14) { for (const [it, o] of this.list) { const near = it.u > u + (near0 > 1 || ['plug', 'seal'].includes(it.type) ? near0 : -14) && it.u < u + 170; o.visible = o.visible && near; if (it.type === 'capy' && o.userData.m) o.userData.m.children[0].visible = it.u < u + 45; if (o.userData.dock) o.userData.dock.visible = o.userData.flag.visible = near } }
  dispose() { this.g.removeFromParent(); for (const q of [...this.crew, ...this.men]) q.body.dispose(); for (const [, o] of this.list) o.userData.halo?.material.dispose() }
}

/** 換水道的落點預告：綠＝到得了、黃＝勾邊、紅＝會掉下去 */
export class Aim {
  constructor(scene) { this.o = new THREE.Mesh(new THREE.RingGeometry(.75, 1.15, 40).rotateX(-PI / 2), glow('#4dff8a', .95)); this.arc = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 10, 8), glow('#4dff8a', .9), 14); this.arc.frustumCulled = false; this.o.renderOrder = this.arc.renderOrder = 7; this.o.material.depthTest = false; scene.add(this.o, this.arc); this.show(false) }
  show(v) { this.o.visible = this.arc.visible = v }
  set(W, r, dir, t) { const a = dir && !r.hop && !r.sea && !r.time && !r.carry && aim(W, r, dir); this.show(!!a && a.result !== 'lie'); if (!this.o.visible) return; const c = { ok: '#3dff86', edge: '#ffd23a', sea: '#ff4a4a' }[a.result], S = spot(W, r).p, u = r.u + r.v * .8, F = a.to < 0 ? at(W.T, r.k, u, dir * 7, -1) : at(W.T, a.to, u, -dir * (a.result === 'edge' ? 1.7 : .8), .5); this.o.material.color.set(c); this.arc.material.color.set(c); stand(this.o, F, 1 + .12 * sin(t * 12)); for (let i = 0; i < 14; i++) { const q = ((i + t * 5) % 14) / 14; this.arc.setMatrixAt(i, M.makeTranslation(...add(mix(S, F.p, q), [0, 1, 0], 4 * 2.6 * q * (1 - q) + .5))) } this.arc.instanceMatrix.needsUpdate = true }
}
/** 特技入口：光圈提示完美起跳的時機；活門、噴射也在這裡演 */
const sign = (text, a, b) => new THREE.MeshStandardMaterial({ roughness: .7, side: THREE.DoubleSide, map: sprite(512, 128, g => { for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * 32, y * 32, 32, 32) } g.font = '900 92px sans-serif'; g.textAlign = 'center'; g.lineWidth = 16; g.strokeStyle = '#fff'; g.fillStyle = '#d8231f'; g.strokeText(text, 256, 97); g.fillText(text, 256, 97) }) })
/** 打得到誰：那個人頭上出現拳頭，時速破百變成爆炸，代表會打飛。有水球時，前面的人身上出現紅色瞄準圈，這時甩手機就丟 */
const markM = t => new THREE.SpriteMaterial({ map: sprite(128, 128, g => { if (t) { g.font = '100px sans-serif'; g.textAlign = 'center'; g.fillText(t, 64, 100); return } g.lineWidth = 11; g.strokeStyle = '#ff2a1f'; g.beginPath(); g.arc(64, 64, 40, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { const c = [1, 0, -1, 0][i], s = [0, 1, 0, -1][i]; g.beginPath(); g.moveTo(64 + c * 26, 64 + s * 26); g.lineTo(64 + c * 60, 64 + s * 60); g.stroke() } }), depthTest: false, depthWrite: false, transparent: true, fog: false })
export class Prey {
  constructor(scene) { this.g = new THREE.Group(); this.m = ['👊', '💥', ''].map(markM); this.s = new THREE.Sprite(this.m[0]); this.o = new THREE.Mesh(new THREE.RingGeometry(.8, 1.12, 40).rotateX(-PI / 2), glow('#ffd23a', .9)); this.s.renderOrder = this.o.renderOrder = 8; this.g.add(this.s, this.o); scene.add(this.g); this.g.visible = false }
  set(W, r, t, cam) {
    const far = !r.foe && r.lock, g = W.riders.find(q => q.id === (r.foe || far?.to)); this.g.visible = !!g; if (!g) return; const S = spot(W, g), hot = r.v >= FLY, k = 1 + .18 * sin(t * 16); stand(this.g, { ...S, p: add(S.p, S.n, .12) }); this.o.visible = !far
    if (far) { const d = hypot(...sub(cam.position.toArray(), S.p)), q = 1 - smooth((W.t - far.t) / .25); this.s.material = this.m[2]; this.s.position.y = .7; this.s.material.rotation = t * 1.5 + q * 3; this.s.scale.setScalar(max(1.7, d * .13) * (1 + q * 2) * (1 + .1 * sin(t * 22))); return }
    this.s.material = this.m[hot ? 1 : 0]; this.s.position.y = 2; this.s.scale.setScalar((hot ? 1.5 : 1.15) * k); this.o.scale.setScalar(k); this.o.material.color.set(hot ? '#ff4a2a' : '#ffd23a')
  }
  dispose() { this.g.removeFromParent(); for (const m of this.m) m.dispose() }
}
export class Kicks {
  constructor(W, scene) { this.W = W; this.g = new THREE.Group(); scene.add(this.g); this.list = []; this.joke = []
    if (W.joke) { const A = sign('終點', '#111418', '#ffffff'), B = sign('🤪 騙你的', '#ff8fc0', '#ffe27a'), pole = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: .5 }); for (let k = 0; k < W.T.n; k++) { const o = new THREE.Group(), b = new THREE.Group(), w = new THREE.PlaneGeometry(5.6, 1.4); stand(o, at(W.T, k, W.joke, 0, 0)); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 5.4, 12), pole); p.position.set(s * 2.9, 2.2, 0); p.castShadow = true; o.add(p) } const f = new THREE.Mesh(w, A), q = new THREE.Mesh(w, B); q.rotation.x = PI; q.position.z = -.02; f.position.z = .02; b.add(f, q); b.position.y = 4.2; o.add(b); this.g.add(o); this.joke.push({ k, b, o, q: 0 }) } }
    for (const S of W.T.sections) if (S.kicks) S.kicks.forEach((u, k) => { const F = at(W.T, k, u, 0, 1.6), o = new THREE.Mesh(new THREE.TorusGeometry(2.9, .16, 10, 44), glow('#ffe14a', .85)); o.material.depthWrite = true; stand(o, F); o.renderOrder = 5; const far = [0, 1, 2].map(i => { const q = new THREE.Mesh(new THREE.TorusGeometry(2.75, .07, 6, 36), glow('#ffffff', .4)); stand(q, at(W.T, k, u - 7 - i * 7, 0, 1.6)); q.renderOrder = 5; this.g.add(q); return q }); this.g.add(o); this.list.push({ u, k, o, far, name: S.stunts[k], from: S.from, m: S.marks[k] }) }) }
  update(t, dt = 0) { for (const j of this.joke) { const on = this.W.riders.some(r => r.k === j.k && r.u > this.W.joke - 13 && r.u < this.W.joke + 30 && !r.bot); j.q += ((on ? 1 : 0) - j.q) * min(1, dt * 11); j.b.rotation.x = j.q * PI * 3 }
    for (const q of this.list) { q.o.material.opacity = .6 + .35 * sin(t * 9); q.o.scale.setScalar(1 + .04 * sin(t * 9)); q.far.forEach((f, i) => { f.material.opacity = .15 + .5 * max(0, sin(t * 8 + i * 1.6)) }) } }
  range(u, k) { for (const j of this.joke) j.o.visible = this.W.joke > u - 8 && this.W.joke < u + 190; for (const q of this.list) { const v = (k === undefined || q.k === k) && q.u > u - 5 && q.u < u + 130; q.o.visible = v; for (const f of q.far) f.visible = v } }
  /** 逆坡的噴泉 */
  spray(drops, near) { for (const q of this.list) if (q.m.jet && abs(q.u - near) < 120 && random() < .7) { const u = q.m.jet[0] + random() * (q.m.jet[1] - q.m.jet[0]), F = frame(this.W.T, q.k, u), s = random() < .5 ? -1 : 1; drops.burst(add(add(F.p, F.r, s * 2.1), F.n, .8), add(add(F.f.map(v => v * 12), F.r, -s * 3), F.n, 5), 3, 2, '#eafcff', .15, .6) } }
  dispose() { this.g.removeFromParent(); this.g.traverse(o => o.isMesh && (o.geometry.dispose(), o.material.map?.dispose(), o.material.dispose())) }
}
