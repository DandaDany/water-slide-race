// 雕好的動物，以及水豚的毛：一層一層往外長的殼，每層只留下毛尖，濕的時候會黏成一束一束
import * as THREE from 'three'
import { U, airy } from './world.js'
const { min } = Math; export const BEAST = {}
export async function loadBeasts(url = 'beast.bin') {
  const buf = await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))), base = 4 + size
  for (const [name, c] of Object.entries(head)) {
    const get = (T, [at, n]) => new T(buf, base + at, n), g = BEAST[name] = new THREE.BufferGeometry(), sum = (a, k, f) => { for (let i = k; i < a.length; i++) a[i] += a[i - k]; return f ? a.map(f) : a }
    g.setAttribute('position', new THREE.BufferAttribute(sum(Float32Array.from(get(Int16Array, c.pos)), 3, v => v / 12000), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(get(Int8Array, c.nor), v => v / 127), 3)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(get(Uint8Array, c.col), v => (v / 255) ** 2.2), 3)); g.setAttribute('kind', new THREE.BufferAttribute(Float32Array.from(get(Uint8Array, c.kind)), 1)); g.setAttribute('fur', new THREE.BufferAttribute(get(Uint8Array, c.fur), 1, true)); g.setIndex(new THREE.BufferAttribute(Uint16Array.from(sum(Int32Array.from(get(Int16Array, c.idx)), 1)), 1))
  }
}
const made = {}
/** 把太密的網格併成 s 公尺一格，只留有毛的面：毛要疊很多層，面數會乘上層數 */
function thin(g, s) {
  const p = g.attributes.position, n = g.attributes.normal, f = g.attributes.fur, I = g.index, at = new Map(), rep = new Uint32Array(p.count), out = []
  for (let i = 0; i < p.count; i++) { const q = a => Math.floor(a / s) + 512, k = ((q(p.getX(i)) * 1024 + q(p.getY(i))) * 1024 + q(p.getZ(i))) * 8 + (n.getX(i) > 0) * 4 + (n.getY(i) > 0) * 2 + (n.getZ(i) > 0); if (!at.has(k)) at.set(k, i); rep[i] = at.get(k) }
  for (let i = 0; i < I.count; i += 3) { const a = rep[I.getX(i)], b = rep[I.getX(i + 1)], c = rep[I.getX(i + 2)]; if (a !== b && b !== c && a !== c && f.getX(a) + f.getX(b) + f.getX(c) > .08) out.push(a, b, c) }
  return new THREE.BufferAttribute(Uint16Array.from(out), 1)
}
/** 一張畫滿細毛的貼圖：紅＝這裡的毛有多高、綠＝這根毛的深淺、藍＝從毛根到毛尖走了多少。四邊接得起來 */
let hairs; const hairT = { get value() { return hairs ??= comb() } }
function comb() {
  const N = 512, d = new Uint8Array(N * N * 4); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < 5200; i++) {
    const x = R() * N, y = R() * N, L = 46 + R() * 62, w = 1.5 + R() * 1.6, tall = .4 + .6 * R(), tone = R() * 255, lean = (R() - .5) * 16 + Math.sin(x * .049 + y * .024) * 9, curl = (R() - .5) * 12 // 鄰近的毛往同一邊倒，才像一束一束
    for (let j = 0; j < L; j++) { const q = j / L, r = w * (1 - q * .75), cx = x + lean * q + curl * q * q; for (let k = Math.ceil(cx - r); k <= cx + r; k++) { const e = (k - cx) / r, h = 255 * tall * (1 - e * e * .6) * min(1, q * 7) * (1 - .55 * q), o = (((k % N) + N) % N + (y + j & N - 1) * N) * 4; if (h > d[o]) { d[o] = h; d[o + 1] = tone; d[o + 2] = q * 255 } } }
  }
  for (let i = 3; i < d.length; i += 4) d[i] = 255
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
// 毛往後順：繞著身體的軸攤開貼圖，鼻頭正面改用正投影。回傳 (高度, 深淺, 根到尖)
const COMB = `uniform sampler2D hairT;varying vec3 vP,vO;varying float vF;
  vec3 comb(float big){vec2 a=vec2(atan(vP.x,vP.y+.03)*.7957747*big,vP.z*8.5),b=vec2(vP.x,-vP.y)*8.5;float f=smoothstep(.62,.86,-vO.z);vec2 u=f>.5?b:a;vec3 h=textureGrad(hairT,u,dFdx(f>.5?b:vec2(vP.x+vP.y,vP.z)*8.5),dFdy(f>.5?b:vec2(vP.x+vP.y,vP.z)*8.5)).rgb;return h;}
  vec3 coat(vec3 c,vec3 h,float top){float k=mix(.34,1.18,smoothstep(0.,.75,max(top,h.r)));c*=k*(.72+.56*h.g);return mix(c,c*vec3(1.45,1.36,1.2)+vec3(.018,.014,.009),smoothstep(.45,1.,h.b)*h.g*.6);}`
/** 毛。layers 層數，long 毛長，big 身體多粗（毛要畫幾圈），cell 網格多細 */
export function fur(name, layers, long, big = 1, cell = .014) {
  const key = [name, layers, long, big].join(); made[key] ??= shells(name, layers, long, big, cell); const o = new THREE.Mesh(...made[key]); o.frustumCulled = false; return o
}
function shells(name, layers, long, big, cell) {
  const g = new THREE.InstancedBufferGeometry(), b = BEAST[name]; g.index = thin(b, cell); for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.instanceCount = layers
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, envMapIntensity: .65 })
  m.onBeforeCompile = s => {
    airy(s); Object.assign(s.uniforms, { t: U.t, hush: U.hush, hairT })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fur;varying vec3 vP,vO,vD;varying float vH,vF;uniform float t,hush;').replace('#include <begin_vertex>', `float h=(${(layers - 1).toFixed(1)}-float(gl_InstanceID)+hush)/${layers.toFixed(1)};vec3 dir=vec3(0.,-.35,1.);dir=normalize(dir-normal*dot(dir,normal)+1e-4);vP=position;vO=normal;vH=h;vF=fur;vD=normalize(normalMatrix*mix(dir,normal,.3));vec3 transformed=position+(normal*h*(1.-.4*h)+dir*h*h*1.1+vec3(sin(t*3.+position.z*9.),0.,0.)*h*h*.1)*fur*${long};`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vD;varying float vH;${COMB}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nif(vF<.03)discard;vec3 hr=comb(${big.toFixed(1)});if(hr.r<vH*.92+.06)discard;diffuseColor.rgb=coat(diffuseColor.rgb,hr,vH);`)
      .replace('#include <opaque_fragment>', `vec3 V=normalize(vViewPosition),D=normalize(vD+dFdx(hr.r)*.4);float sp=0.;\n#if NUM_DIR_LIGHTS>0\nfloat dh=dot(D,normalize(V+directionalLights[0].direction));sp=pow(max(0.,1.-dh*dh),60.);\n#endif\nfloat rim=pow(1.-abs(dot(normal,V)),2.5);outgoingLight+=diffuseColor.rgb*airSun*sp*vH*(.1+hr.g*.25)+diffuseColor.rgb*(rim*.4*vH+airSun*.07);\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'fur' + layers + long + big; return [g, m]
}
/** 近看的水豚：皮毛底層、濕亮的鼻頭和眼睛 */
export function coatMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .9 })
  m.onBeforeCompile = s => {
    airy(s); s.uniforms.hairT = hairT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fur,kind;varying vec3 vP,vO;varying float vF,vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vO=normal;vF=fur;vK=kind;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vK;${COMB}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vK<1.?.03:vK<12.5?.45:mix(.38,.62,smoothstep(0.,.15,vF));')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 hr=comb(1.);if(vK>12.5)diffuseColor.rgb=mix(diffuseColor.rgb*.8,coat(diffuseColor.rgb,hr,0.),smoothstep(0.,.15,vF));')
      .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*airSun*.07;if(vK<1.){vec3 V=normalize(vViewPosition);outgoingLight+=airSun*.5*smoothstep(.97,.985,dot(reflect(-V,normal),normalize(vec3(-.25,.75,.6))));}\n#include <opaque_fragment>') // 眼睛裡的亮點
  }
  return m
}
