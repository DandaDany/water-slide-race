// 實拍素材（Poly Haven，CC0）：掃描材質疊成一疊貼圖、天空 HDRI、樹葉、岩石。打包方式見 make/photo.py、make/rocks.mjs
import * as THREE from 'three'
import { U, SWIFT } from './world.js'
import { LAND, KELP } from './kit.js'
/** 每個世界用到的材質，順序就是貼圖的層：0 地面 1 第二種地面 2 路邊 3 岩壁 4 岩石模型 5 滑道 6 樹皮 7 金屬 */
export const LAYERS = {
  candy: ['grass', 'moss', 'sand', 'crag', 'rockB', 'bamboo', 'palm', 'rust'], sunset: ['mesa', 'sand', 'sand', 'cliff', 'rockC', 'plank', 'palm', 'rust'],
  sky: ['snow', 'snow', 'snow', 'cliff', 'rockA', 'plank', 'pine', 'rust'], ocean: ['sand', 'reef', 'reef', 'reef', 'rockB', 'plank', 'pine', 'rust'],
}
const SKY = { candy: 'sky-day', sunset: 'sky-dusk', sky: 'sky-snow' }, SIZE = document.body.dataset.weak ? 256 : Math.min(screen.width, screen.height) < 600 ? 512 : 1024
/** 貼在材質的片段著色器開頭；pc 是顏色，pb 是 (法線x, 法線y, 粗糙度, 高度) */
export const PHOTO = `uniform sampler2DArray pA,pB;vec3 pc(vec2 u,float l){vec3 c=texture(pA,vec3(u,l)).rgb;return c*c;}vec4 pb(vec2 u,float l){vec4 b=texture(pB,vec3(u,l));return vec4(b.xy*2.-1.,b.zw);}
vec3 lean(vec2 uv,vec2 n){vec3 p=-vViewPosition,a=dFdx(p),b=dFdy(p);vec2 c=dFdx(uv),d=dFdy(uv);float e=c.x*d.y-c.y*d.x;if(abs(e)<1e-14)return vec3(0.);float s=sign(e);vec3 T=(a*d.y-b*c.y)*s,B=(b*c.x-a*d.x)*s;return T*n.x*inversesqrt(max(dot(T,T),1e-20))+B*n.y*inversesqrt(max(dot(B,B),1e-20));}
vec3 bend(vec3 N,vec2 uv,vec2 n){return normalize(N+lean(uv,n));}
vec2 sink(vec2 uv,float h){vec3 p=-vViewPosition,a=dFdx(p),b=dFdy(p),N=normalize(cross(a,b)),V=normalize(vViewPosition),O=(N*dot(V,N)-V)/max(abs(dot(V,N)),.3)*h*.75,x=cross(b,N),y=cross(N,a);return dFdx(uv)*dot(O,x)/max(abs(dot(a,x)),1e-12)*sign(dot(a,x))+dFdy(uv)*dot(O,y)/max(abs(dot(b,y)),1e-12)*sign(dot(b,y));}`
const blobs = new Map(), fetchBlob = n => { if (!blobs.has(n)) blobs.set(n, fetch(`${n.includes('/') ? n : 'photo/' + n}.webp`).then(r => r.ok ? r.blob() : Promise.reject(Error(n + ' ' + r.status))).catch(e => { blobs.delete(n); throw e })); return blobs.get(n) }
const PACK = look => ['color', 'normal', 'orm'].map(n => `kit/${look}-${n}`), files = look => [...new Set(LAYERS[look])].flatMap(n => [n, n + '-n']).concat(SKY[look] || [], PACK(look))
/** 先把下一關的檔案抓好 */
export const warm = look => { for (const f of files(look)) fetchBlob(f).catch(() => {}) }
const bitmap = async (n, size) => createImageBitmap(await fetchBlob(n), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...size ? { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' } : {} })
const tex = (image, o) => Object.assign(new THREE.Texture(image), { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true, ...o })

const COPY = `varying vec2 u;uniform sampler2D a;uniform int mode;void main(){vec2 p=vec2(u.x,1.-u.y);if(mode==0){vec3 c=texture2D(a,p).rgb;c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));gl_FragColor=vec4(sqrt(c),1.);}else{vec2 h=clamp(p,.0006,.9994)*.5;gl_FragColor=vec4(texture2D(a,h).r,texture2D(a,h+vec2(.5,0.)).r,texture2D(a,h+vec2(0.,.5)).r,texture2D(a,h+.5).r);}}`
let A, B, quad, cam, now
/** 換成這個世界的貼圖。回傳 Promise，好了才揭幕。again：顯示卡被系統清空過，同一個世界也要重畫 */
export async function use(look, renderer, again) {
  if (!A) {
    [A, B] = [0, 1].map(() => new THREE.WebGLArrayRenderTarget(SIZE, SIZE, 8, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: SWIFT ? 4 : 8 })); U.pA.value = A.texture; U.pB.value = B.texture
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: null }, mode: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: COPY })); quad.frustumCulled = false; cam = new THREE.Camera()
  }
  if (now === look && !again) return; now = look; const L = LAYERS[look], from = {}
  const draw = (rt, layer, image, mode, last) => { const t = tex(image), was = renderer.getRenderTarget(), m = quad.material.uniforms; m.a.value = t; m.mode.value = mode; rt.texture.mipmapsAutoUpdate = last; renderer.setRenderTarget(rt, layer); renderer.render(quad, cam); renderer.setRenderTarget(was); t.dispose() }
  const sky = SKY[look] && bitmap(SKY[look]).then(b => { if (now !== look) return; U.skyT.value?.dispose(); U.skyT.value = tex(b, { wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) })
  const pack = Promise.all(PACK(look).map((n, i) => bitmap(n, document.body.dataset.weak && !i ? 1024 : 0))).then(all => { if (now !== look) return // 這個世界的風景模型圖集
    for (const [i, b] of all.entries()) { const t = tex(b, { wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, colorSpace: i ? '' : THREE.SRGBColorSpace }), was = LAND[['map', 'normalMap', 'roughnessMap'][i]]; renderer.initTexture(t); b.close(); was.dispose(); for (const m of [LAND, KELP]) if (i === 2) m.metalnessMap = m.roughnessMap = t; else m[i ? 'normalMap' : 'map'] = t } })
  await Promise.all(L.map(async (n, i) => { const [a, b] = await (from[n] ??= Promise.all([bitmap(n, SIZE), bitmap(n + '-n', SIZE * 2)])); if (now !== look) return; draw(A, i, a, 0, true); draw(B, i, b, 1, true) })); await sky; await pack
  for (const n in from) for (const b of await from[n]) b.close()
}
export const ROCK = {}; let flora
/** 所有世界共用的：樹葉貼圖和掃描岩石。開場前載好 */
export async function loadPhoto() {
  const [a, n, r] = await Promise.all([bitmap('flora', SIZE * 2), bitmap('flora-n'), fetch('photo/rocks.bin')]), o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }
  flora = { map: tex(a, { ...o, colorSpace: THREE.SRGBColorSpace }), nor: tex(n, o) }
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))), base = 4 + size
  for (const [name, c] of Object.entries(head)) {
    const get = (T, [at, n]) => new T(buf, base + at, n), sum = (a, k) => { for (let i = k; i < a.length; i++) a[i] += a[i - k]; return a }, g = ROCK[name] = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(sum(Float32Array.from(get(Int16Array, c.pos)), 3).map(v => v / 12000), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(get(Int8Array, c.nor), v => v / 127), 3)); g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(get(Uint16Array, c.uv), (v, i) => i % 2 ? 1 - v / 65535 : v / 65535), 2)); g.setIndex(new THREE.BufferAttribute(Uint16Array.from(sum(Int32Array.from(get(Int16Array, c.idx)), 1)), 1))
  }
}
export const floraMaps = () => flora
