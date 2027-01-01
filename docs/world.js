// 場景：水道、水面、天空、海與四個世界的造景。材質細節來自一張共用的紋理，四分割時才跑得動
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from './vendor/merge.js'
import { frame, bed, add, sub, len, mix, unit, cross, smooth, clamp, rng, LANES, BOWL } from './tracks.js'
import { COLORS } from './game.js'
import { LAND, FOG, SEA, cloudMap, FLORA, boulder, makeLand, groundMaps, groundMat, leafMat } from './land.js'
const { sin, cos, abs, min, max, floor, PI, hypot, sqrt, atan2 } = Math, TAU = PI * 2
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c)
const glsl = c => `vec3(${C(c).toArray().map(v => v.toFixed(4))})`
export const U = { t: { value: 0 }, detail: { value: null }, wake: { value: Array.from({ length: 6 }, () => new THREE.Vector4(-9, 0, 0, 0)) }, fogA: { value: C('#fff') }, sunDir: { value: V(0, 1, 0) }, wA: { value: null }, wB: { value: null } }

// ───────── 共用紋理：R 大斑駁、G 細顆粒、B 泡沫網、A 刷痕；四邊可以無縫接 ─────────
function detailTexture() {
  const N = 512, R = rng(5), H = Array.from({ length: 4096 }, () => R()), h = (x, y, p) => H[(((x % p + p) % p) * 57 + ((y % p + p) % p) * 131 + p * 17) & 4095], sm = t => t * t * (3 - 2 * t)
  const vn = (x, y, p) => { const i = floor(x), j = floor(y), u = sm(x - i), v = sm(y - j); return (h(i, j, p) * (1 - u) + h(i + 1, j, p) * u) * (1 - v) + (h(i, j + 1, p) * (1 - u) + h(i + 1, j + 1, p) * u) * v }
  const px = Array.from({ length: 144 }, () => [R(), R()]), out = new Uint16Array(N * N * 4), half = THREE.DataUtils.toHalfFloat, G = 12
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let a = 0, w = .5; for (let o = 0, p = 4; o < 5; o++, p *= 2, w *= .5) a += vn(u * p, v * p, p) * w
    let d = 9, e = 9; const wx = u * G + (vn(u * 8, v * 8, 8) - .5) * .7, wy = v * G + (vn(u * 8 + 3, v * 8 + 5, 8) - .5) * .7, ci = floor(wx), cj = floor(wy)
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = px[((ci + i + G) % G) + ((cj + j + G) % G) * G], r = hypot(ci + i + q[0] - wx, cj + j + q[1] - wy); if (r < d) { e = d; d = r } else if (r < e) e = r }
    const lace = max(0, 1 - (e - d) * 5.5), k = (x + y * N) * 4
    out[k] = half(a / .97); out[k + 1] = half(vn(u * 128, v * 128, 128) * .55 + vn(u * 256, v * 256, 256) * .45); out[k + 2] = half(lace ** 1.6); out[k + 3] = half(clamp(vn(u * 96, v * 4, 4) * .5 + vn(u * 32, v * 8, 8) * .5, 0, 1))
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
// 極亮的反光會變成無限大，壓扁的三角形會算出非數字，光暈都會把它們放大成方塊，所以先擋掉。非數字要比對位元，顯示卡會把一般的比較最佳化掉
THREE.ShaderChunk.dithering_fragment += '\nif(any(equal(floatBitsToUint(gl_FragColor)&0x7f800000u,uvec4(0x7f800000u))))gl_FragColor=vec4(diffuse*.5,opacity);gl_FragColor.rgb=clamp(gl_FragColor.rgb,vec3(0.),vec3(8.));'
const BUMP = `vec3 bumpy(vec3 n,float h,float k){vec3 p=-vViewPosition,sx=dFdx(p),sy=dFdy(p),r1=cross(sy,n),r2=cross(n,sx);float d=dot(sx,r1);return normalize(abs(d)*n-sign(d)*k*(dFdx(h)*r1+dFdy(h)*r2));}`
// 兩張影子：第 1 盞燈是跟著玩家的清晰影子；第 2 盞亮度 0，只在開場畫一次，提供整座山的影子
{ const c = THREE.ShaderChunk, near = '#if UNROLLED_LOOP_INDEX < 1\n'
  c.lights_fragment_begin = c.lights_fragment_begin.replace(/(directionalLight = directionalLights\[ i \];[\s\S]*?)getShadow\([\s\S]*?vDirectionalShadowCoord\[ i \] \)([\s\S]*?)(RE_Direct\([^;]*;)/, `$1sunShadow()$2${near}$3\n#endif`)
  const at = i => `getShadow(directionalShadowMap[${i}],directionalLightShadows[${i}].shadowMapSize,directionalLightShadows[${i}].shadowIntensity,directionalLightShadows[${i}].shadowBias,directionalLightShadows[${i}].shadowRadius,vDirectionalShadowCoord[${i}])`
  c.shadowmap_pars_fragment += `
#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
float sunShadow(){
#if NUM_DIR_LIGHT_SHADOWS>1
vec2 e=abs(vDirectionalShadowCoord[0].xy-.5)*2.;float k=smoothstep(.82,.98,max(e.x,e.y));if(k<=0.)return ${at(0)};float f=${at(1)};return k>=1.?f:mix(${at(0)},f,k);
#else
return ${at(0)};
#endif
}
#endif`
}
function patch(m, vHead, vMain, fHead, map = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { t: U.t, detail: U.detail, wake: U.wake, wA: U.wA, wB: U.wB })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float t;${vHead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vMain}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float t;uniform sampler2D detail;uniform vec4 wake[6];${fHead}`).replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${BUMP}`).replace('#include <fog_fragment>', FOG)
    for (const [k, v] of Object.entries(map)) s.fragmentShader = s.fragmentShader.replace(`#include <${k}>`, v)
  }
  m.customProgramCacheKey = () => vHead + fHead + JSON.stringify(map) + m.defines?.LOOK; return m
}

// ───────── 造景材質：依零件種類決定紋路 ─────────
// 0 亮塑膠 1 岩石加青苔 2 葉子 3 木頭 4 金屬 5 雪 6 雲 7 布 8 珊瑚 9 發光 10 磚石 11 章魚皮
const PBR = '[.24,.92,.7,.8,.28,.75,1.,.9,.7,.6,.9,.3]'
export function propMat(o = {}) {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .85, ...o }), 'attribute float kind;varying float vKd;varying vec3 vW,vN2;\n#ifdef SKIN\nattribute vec2 skin;varying vec2 vSk;\n#endif\n', `vKd=kind;\n#ifdef SKIN\nvSk=skin;\n#endif
    #ifdef USE_INSTANCING
    vec4 w4=instanceMatrix*vec4(transformed,1.);vN2=normalize(mat3(instanceMatrix)*normal);
    #else
    vec4 w4=vec4(transformed,1.);vN2=normal;
    #endif
    w4=modelMatrix*w4;vN2=normalize(mat3(modelMatrix)*vN2);vW=w4.xyz;if(kind>1.5&&kind<2.5){float s=sin(t*2.1+w4.x*.3+w4.z*.2)*.5+sin(t*3.7+w4.y);transformed.xz+=s*.05*vec2(1.,.6);}`,
    `varying float vKd;varying vec3 vW,vN2;\n#ifdef SKIN\nvarying vec2 vSk;\n#endif\nfloat K,H;vec4 dt;vec2 tri(vec3 p){vec3 a=abs(vN2);return a.x>a.y&&a.x>a.z?p.zy:a.y>a.z?p.xz:p.xy;}`, {
      color_fragment: `#include <color_fragment>\nK=floor(vKd+.5);vec2 q=tri(vW);H=0.;float up=vN2.y;vec3 base=diffuseColor.rgb;
        #ifdef SKIN
        if(K==11.){vec4 a=texture2D(detail,vSk*vec2(1.,.07)),b=texture2D(detail,vSk*vec2(3.,.23)),c=texture2D(detail,vSk*vec2(8.,.62));float un=smoothstep(.13,.1,abs(vSk.x-.75));vec3 k=mix(vec3(.13,.028,.02),vec3(.5,.15,.085),smoothstep(.25,.75,a.r*.6+b.r*.45));k=mix(k,vec3(.62,.33,.2),smoothstep(.62,.8,b.r)*.6);k*=.7+.6*c.r;H=b.r*.7+c.r*.55+c.g*.12;
          vec2 g=vec2((abs(vSk.x-.75)-.052)/.045,fract(vSk.y*1.15+step(.75,vSk.x)*.5)*2.-1.);float r=length(g*vec2(1.,1.1));vec3 pale=mix(vec3(.55,.33,.26),vec3(.8,.62,.5),c.r);pale=mix(pale,vec3(.3,.12,.1),smoothstep(.62,.5,r)*smoothstep(.1,.3,r)*.8);float sk=smoothstep(1.,.8,r)*smoothstep(.5,.66,r);H=mix(H,sk*2.2+c.r*.2,un);k=mix(k,pale,un);base=k;}else
        #endif
        if(K==1.){vec4 a=texture2D(detail,q*.06),b=texture2D(detail,q*.31);H=a.r*.8+b.r*.45+b.g*.12;base*=.55+.75*a.r+.25*b.r;base=mix(base,base*.45,smoothstep(.35,.9,b.b)*.5);float moss=smoothstep(.25,.7,up+a.r*.7-.35+b.r*.25);base=mix(base,mix(vec3(.09,.2,.03),vec3(.3,.45,.08),b.r*1.1),moss*.92);H+=moss*b.g*.5;}
        else if(K==10.){vec2 s=q*vec2(.5,.8);s.x+=floor(s.y)*.5;vec2 f=fract(s);float e=min(min(f.x,1.-f.x)*2.,min(f.y,1.-f.y)*1.25),id=fract(sin(dot(floor(s),vec2(12.9,78.2)))*437.5);vec4 a=texture2D(detail,q*.22+id);H=smoothstep(.0,.13,e)*1.2+a.r*.45;base*=mix(.42,.82+.36*id,smoothstep(.02,.12,e))*(.7+.55*a.r);float m=smoothstep(.45,.85,up*.6+texture2D(detail,q*.07).r+(1.-smoothstep(0.,.2,e))*.25-.1);base=mix(base,vec3(.18,.3,.06)*(.6+a.r),m*.85);}
        else if(K==3.){vec4 a=texture2D(detail,q.yx*vec2(.9,.12));H=a.a*.7+a.r*.3;base*=.6+.7*a.a;}
        else if(K==5.){vec4 a=texture2D(detail,q*1.1);H=a.g*.9;base*=.86+.28*a.g;base+=step(.9,a.g)*.25;}
        else if(K==2.){vec4 a=texture2D(detail,q*.5);base*=.65+.7*a.r;H=a.r*.4;}
        else if(K==8.){vec4 a=texture2D(detail,q*.8);H=a.b*.8+a.g*.3;base*=.72+.5*a.b;}
        else if(K==6.){vec4 a=texture2D(detail,q*.035);H=a.r*2.;}
        else if(K==7.){H=texture2D(detail,q*3.).g*.2;}
        else{vec4 a=texture2D(detail,q*.25);H=a.r*.05;base*=.93+.12*a.r;}
        diffuseColor.rgb=base;`,
      roughnessmap_fragment: `float rough[12]=float[12](${PBR.slice(1, -1)});float roughnessFactor=clamp(rough[int(K)]+(texture2D(detail,vW.xz*.2+vW.y*.2).r-.5)*.25,.08,1.);`,
      metalnessmap_fragment: 'float metalnessFactor=K==4.?1.:0.;',
      normal_fragment_maps: 'normal=bumpy(normal,H,K==1.||K==10.?.16:K==6.?.6:.05);',
      opaque_fragment: `float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);outgoingLight+=diffuseColor.rgb*rim*(K==6.?.5:K==2.?.55:.2);if(K==6.)outgoingLight=mix(outgoingLight,diffuseColor.rgb,.45);if(K==9.)outgoingLight=diffuseColor.rgb*2.2;if(K==2.)outgoingLight+=diffuseColor.rgb*.16;\n#include <opaque_fragment>`,
    })
}
/** 零件：上色、標種類、放到位置；paint 可以是顏色或 (點, 法線) => 顏色 */
export function part(geo, paint, kind = 0, { p = [0, 0, 0], r = [0, 0, 0], s = 1, q, bump = 0, m } = {}) {
  let g = geo.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
  if (bump) { g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); const a = g.attributes.position, f = p[0] * 1.7 + p[2]; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), n = 1 + bump * (sin(x * 3.1 + f) * cos(z * 2.7 + f) + .6 * sin(y * 4.3 + x * 3.7 + f) + .35 * sin(z * 8.1 + y * 6.3) * sin(x * 7.7)); a.setXYZ(i, x * n, y * n, z * n) } g.computeVertexNormals() }
  g.applyMatrix4(new THREE.Matrix4().compose(V(...p), q || new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? V(s, s, s) : V(...s))); if (g.index) g = g.toNonIndexed()
  const a = g.attributes.position, n = g.attributes.normal, col = new Float32Array(a.count * 3), fixed = typeof paint !== 'function' && C(paint), c = V(), d = V(); for (let i = 0; i < a.count; i++) (fixed || C(paint(c.fromBufferAttribute(a, i), d.fromBufferAttribute(n, i)))).toArray(col, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(a.count).fill(kind), 1)); if (m) g.applyMatrix4(m); return g
}
export const merge = a => mergeGeometries(a)
export const G = { ball: (w = 16, h = 11) => new THREE.SphereGeometry(1, w, h), ico: d => new THREE.IcosahedronGeometry(1, d), tube: (a, b, h = 1, n = 12, rows = 1) => new THREE.CylinderGeometry(b, a, h, n, rows), box: (a, b, c) => new THREE.BoxGeometry(a, b, c), ring: (R, r, n = 10, m = 32, arc = TAU) => new THREE.TorusGeometry(R, r, n, m, arc), cone: (r, h, n = 10) => new THREE.ConeGeometry(r, h, n), cap: (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12) }
export const stick = (a, b, r0, r1, paint, kind = 0) => { a = V(...a); b = V(...b); const d = b.clone().sub(a), l = d.length(); return part(G.tube(r0, r1, l, 9), paint, kind, { p: a.lerp(b, .5).toArray(), q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()) }) }
const stripeY = (a, b, w) => c => floor(c.y / w) % 2 ? a : b, blend = (a, b, t) => C(a).lerp(C(b), clamp(t, 0, 1))

// ───────── 四個世界的設定 ─────────
export const LOOKS = {
  candy: { land: 'tropic', up: '#1d5fb0', mid: '#6fa9dc', low: '#cfe0ea', fog: ['#b4cbdc', 1, 2300], sun: ['#ffe9c8', 4.6, [-.52, .62, -.3]], hemi: ['#a9c8ea', '#5c6a38', 1], cloud: '#ffffff', sea: ['#0a4a63', '#3aa6a0', '#e8fbff'], water: ['#2aa0b4', '#d9f6f8'], puff: [3, 1, .75, 1, .5], tint: [1.02, 1, .97] },
  sunset: { land: 'sunset', up: '#27447e', mid: '#a893a8', low: '#f6c690', fog: ['#cfa896', 1, 2100], sun: ['#ffbd82', 5, [.5, .3, -.62]], hemi: ['#9fa6cc', '#6a5648', 1.15], cloud: '#ffd0ae', sea: ['#1c3f5c', '#5c8a90', '#ffe6c8'], water: ['#3a93a4', '#ffe9d2'], puff: [21, .55, .3, 1.9, .47], tint: [1.04, .99, .94] },
  sky: { land: 'snow', up: '#0d3f94', mid: '#4f8fd2', low: '#c3d8ec', fog: ['#a9c3de', 1, 2600], sun: ['#fff0d8', 4.7, [.5, .52, -.42]], hemi: ['#8fb4e6', '#c9d6ea', 1], cloud: '#ffffff', sea: null, water: ['#4fb2d6', '#e6faff'], puff: [40, .9, .55, 1.2, .535], tint: [1, 1, 1.02] },
  ocean: { land: 'ocean', up: '#7fdbe0', mid: '#1f8aa6', low: '#0a4a68', fog: ['#0f5f7e', 1, 260], sun: ['#e2fff0', 4.4, [.16, .95, -.25]], hemi: ['#7fd2e0', '#1c5a68', 1.05], cloud: '#aefcff', sea: null, water: ['#3f9fb0', '#d8f6f8'], tint: [1, 1.01, 1.01] },
}

// ───────── 水道剖面：四個世界各有不同造型 ─────────
function profile(look) {
  const b = x => bed(look, x), arc = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)))
  if (look === 'ocean') { const R = 2.35, w = a => [R * sin(a), R - R * cos(a)]; return { inner: arc(15, t => w(-2.15 + 4.3 * t)), outer: arc(9, t => [(R + .09) * sin(2.15 - 4.3 * t), R - (R + .09) * cos(2.15 - 4.3 * t)]), rims: [-1, 1].map(s => arc(7, t => [s * 1.97 + .13 * cos(t * TAU), R * 1.547 + .13 * sin(t * TAU)])) } }
  const wall = look === 'sunset' ? 1.25 : look === 'sky' ? .95 : 1.3, top = b(2.2)
  const inner = look === 'sunset' ? [[-2.3, wall], [-2.2, .99], [-1.85, .36], [-1.45, .06], [-1.36, 0], [-.45, 0], [.45, 0], [1.36, 0], [1.45, .06], [1.85, .36], [2.2, .99], [2.3, wall]] : arc(11, t => { const x = -2.2 + 4.4 * t; return [x, b(x)] })
  const r = look === 'sky' ? .17 : .15, y = look === 'sunset' ? wall : top, x = look === 'sunset' ? 2.36 : 2.3
  const rims = [-1, 1].map(s => look === 'sunset' ? [[2.24, y - .06], [2.24, y + .09], [2.52, y + .09], [2.52, y - .1], [2.24, y - .06]].map(([a, c]) => [a * s, c]) : arc(7, t => [s * (x + r * cos(t * TAU)), y + r * sin(t * TAU)]))
  const outer = look === 'sunset' ? [[2.5, y], [2.44, .9], [2.05, .1], [1.5, -.26], [0, -.3], [-1.5, -.26], [-2.05, .1], [-2.44, .9], [-2.5, y]] : arc(8, t => { const q = 2.42 - 4.84 * t; return [q, b(q * .92) - .2 - .22 * (1 - abs(q) / 2.42)] })
  return { inner, outer, rims }
}
/** 沿水道掃出網格。rows 是要畫的進度；strips 是 [點, 部位] */
function sweep(T, k, rows, strips, look) {
  const pos = [], nor = [], q = [], idx = [], n2 = strips.map(([pts]) => pts.map((_, i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [-y / l, x / l] }))
  let dist = 0, last = null
  for (const u of rows) {
    const F = frame(T, k, u); if (last) dist += len(sub(F.p, last)); last = F.p
    strips.forEach(([pts, part], s) => pts.forEach(([x, y], i) => { const [a, b] = n2[s][i]; pos.push(...add(add(F.p, F.r, x), F.n, y)); nor.push(...add(F.r.map(v => v * a), F.n, b)); q.push(x, dist, u, part) }))
  }
  const w = strips.reduce((a, [p]) => a + p.length, 0)
  for (let j = 0; j < rows.length - 1; j++) { let o = 0; for (const [pts] of strips) { for (let i = 0; i < pts.length - 1; i++) { const a = j * w + o + i, b = a + w; idx.push(a, a + 1, b, a + 1, b + 1, b) } o += pts.length } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); g.computeBoundingSphere(); return g
}
function laneMat(look, color) {
  const glass = look === 'ocean', m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, envMapIntensity: 1, transparent: glass, depthWrite: !glass }), hsl = {}; C(color).getHSL(hsl)
  // 真的玻璃纖維顏色沒那麼鮮豔：壓低飽和度
  const paint = C().setHSL(hsl.h, hsl.s * .8, hsl.l * .8), pale = C().setHSL(hsl.h, hsl.s * .45, .72)
  // 玻璃纖維：四公尺一節，接縫有法蘭和螺栓；水漬、刮痕和褪色
  const fibre = `vec4 a=texture2D(detail,vec2(x*.11,s*.021)),b=texture2D(detail,vec2(x*.7,s*.05)),d=texture2D(detail,vec2(x*.31,s*.29));float sf=abs(fract(s/4.)-.5)*4.,gap=smoothstep(.03,.012,abs(sf)),lip=smoothstep(.16,.13,sf);
      vec3 c=mix(PAINT,PAINT*1.18+.02,a.r);c=mix(c,PALE,smoothstep(.42,.75,a.r)*.22);float scr=smoothstep(.66,.8,b.a);c=mix(c,c*1.3+.03,scr*.3);float grime=smoothstep(.95,1.7,abs(x)+(a.r-.5)*.9)*(.35+.65*b.a);c=mix(c,c*vec3(.5,.47,.4),grime*.7);c*=1.-.6*gap;c*=1.-.14*lip*(1.-gap);c*=.9+.2*d.r;H=lip*.25-gap*.9+scr*.05;rough=.16+.2*a.r+.25*grime;
      if(pt>.5&&pt<1.5){c=mix(PAINT*1.1,PALE,.25)*(.85+.25*a.r);H=lip*.6;rough=.3;}
      if(pt>1.5){float rib=smoothstep(.2,.15,sf),bolt=smoothstep(.075,.05,length(vec2(sf-.1,fract(x*1.6)*.62-.31)));c=mix(vec3(.62,.6,.55),PAINT,.45)*(.62+.45*d.r);c*=mix(1.,.72,smoothstep(.4,.8,b.a));H=rib*1.4+bolt*.8;c=mix(c,vec3(.4),bolt*.8);rough=.55;}`
  const body = {
    candy: fibre,
    // 木造水槽：舊木板、鐵箍、麻繩，漆已經磨掉一半
    sunset: `float pl=x*2.4,id=floor(pl),e=abs(fract(pl)-.5);float cut=fract(s/6.+fract(sin(id*91.7)*43.)),r1=fract(sin(id*12.9+floor(s/6.+fract(sin(id*91.7)*43.))*4.1)*437.5);vec4 a=texture2D(detail,vec2(s*.035+r1,x*.35+r1)),b=texture2D(detail,vec2(x*1.1+r1,s*.05)),d=texture2D(detail,vec2(x*3.1+r1,s*.11+r1));float gr=b.a*.7+d.a*.3;vec3 wd=mix(vec3(.13,.075,.042),vec3(.44,.3,.18),gr*.85+r1*.3);wd=mix(wd,vec3(.36,.33,.29)*(.5+gr*.7),smoothstep(.4,.7,a.r)*.5);float worn=smoothstep(.34,.56,a.r+.2-smoothstep(.55,.8,d.a)*.25);vec3 c=mix(wd,PAINT*(.5+.75*gr),worn*.82);float gap=smoothstep(.44,.5,e)+smoothstep(.012,.0,min(cut,1.-cut));H=gr*.6-gap*1.3;c*=1.-.75*min(1.,gap);rough=.72-.3*worn+.15*gr;
      float hoop=smoothstep(.17,.15,abs(fract(s/8.)*8.-4.));if(pt<.5||pt>1.5){vec3 rust=mix(vec3(.2,.19,.19),vec3(.3,.13,.06),smoothstep(.4,.65,b.r+d.r*.3-.15));c=mix(c,rust*(.7+.6*b.r),hoop);metal=hoop*.6;rough=mix(rough,.5,hoop);H=mix(H,.9,hoop);}if(pt>.5&&pt<1.5){float rp=sin(s*14.+atan(vQ.x)*2.)*smoothstep(2.,.5,fwidth(s*14.));c=mix(vec3(.24,.18,.11),vec3(.58,.47,.31),rp*.5+.5)*(.7+.4*b.g);H=rp*.8;rough=.95;metal=0.;}`,
    // 雪山：同樣的玻璃纖維，但是結霜、兩側積雪
    sky: fibre + `float fr=smoothstep(.42,.72,a.r+smoothstep(1.,2.1,abs(x))*.36+(d.r-.5)*.3);if(pt<.5){c=mix(c,vec3(.74,.82,.92),fr*.38);rough=mix(rough,.6,fr);H+=fr*d.g*.25;}if(pt>.5&&pt<1.5){float sn=smoothstep(.25,.42,a.r+d.r*.25);c=mix(c,vec3(.86,.9,.97)*(.9+.12*d.g),sn);H=sn*(.9+d.r*.8);rough=mix(.35,.8,sn);}`,
    // 海底：透明壓克力管，不鏽鋼環加有顏色的墊圈
    ocean: `float q=abs(fract(s/5.)*5.-2.5),rb=smoothstep(.2,.17,q),gk=smoothstep(.34,.31,q)*(1.-rb);vec4 a=texture2D(detail,vec2(x*.16+s*.02,s*.05)),d=texture2D(detail,vec2(x*.5,s*.4));vec3 c=mix(vec3(.55,.8,.82),vec3(.5,.54,.56)*(.7+.5*d.r),rb);c=mix(c,PAINT,gk);metal=rb*.9;H=rb*1.1+gk*.5;rough=mix(.05+.12*a.r,.32,rb+gk);float alg=smoothstep(.55,.8,a.r+smoothstep(1.2,2.2,abs(x))*.2);c=mix(c,vec3(.12,.2,.12),alg*.5*(1.-rb));al=max(max(rb,gk)*.97,.1+alg*.3);if(pt<.5){float md=smoothstep(1.3,1.1,abs(x));al=max(al,md*.42);c=mix(c,PAINT,md*(1.-rb)*.8);}if(pt>.5&&pt<1.5){c=mix(PAINT,vec3(.5),.2);al=1.;rough=.35;}`,
  }[look]
  return patch(m, 'attribute vec4 q;varying vec4 vQ;', 'vQ=q;', `varying vec4 vQ;float H,rough,metal,al;`, {
    color_fragment: `float x=vQ.x,s=vQ.y,pt=vQ.w;H=0.;rough=.3;metal=0.;al=1.;const vec3 PALE=${glsl(pale)},PAINT=${glsl(paint)};${body}diffuseColor.rgb=c;diffuseColor.a=al;`,
    roughnessmap_fragment: 'float roughnessFactor=rough;', metalnessmap_fragment: 'float metalnessFactor=metal;', normal_fragment_maps: 'normal=bumpy(normal,H,.035);',
    opaque_fragment: glass ? 'float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),3.);diffuseColor.a=min(1.,al+fr*.5);outgoingLight+=vec3(.25,.5,.5)*fr*.5;\n#include <opaque_fragment>' : '#include <opaque_fragment>',
  })
}
// 薄薄一層清水：看得到底下的滑水道，靠反光、波紋和白沫看出水在流
const CLEAR = { transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
const WET = 'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);float al=clamp(diffuseColor.a+fr*.35,0.,1.);outgoingLight=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*al+reflectedLight.directSpecular*1.4+reflectedLight.indirectSpecular;diffuseColor.a=al;\n#include <opaque_fragment>'
function waterMat(look, index) {
  const [a, b] = LOOKS[look].water
  return patch(new THREE.MeshStandardMaterial({ color: a, roughness: .1, envMapIntensity: look === 'ocean' ? .45 : 1, ...CLEAR }), 'attribute vec4 q;varying vec4 vQ;', 'vQ=q;', 'uniform sampler2D wA,wB;varying vec4 vQ;float foam;vec2 slope;', {
    color_fragment: `float x=vQ.x,s=vQ.y-t*11.,s2=vQ.y-t*7.5,e=abs(x)/1.6,far=smoothstep(10.,70.,length(vViewPosition));vec2 u1=vec2(x*.21,s*.075),u2=vec2(x*.47+.3,s2*.2+.2),u3=vec2(x*1.15,s*.52);vec4 a1=texture2D(wA,u1),a2=texture2D(wA,u2),a3=texture2D(wA,u3),st=texture2D(detail,vec2(x*.34+.17,s*.017));
      slope=(texture2D(wB,u1).xy-.5)*vec2(1.,.45)+(texture2D(wB,u2).xy-.5)*vec2(1.,.6)+(texture2D(wB,u3).xy-.5)*vec2(.8,.7)*(1.-far);
      float lump=smoothstep(.36,.66,a1.b*.55+st.a*.5);foam=(a1.g*.55+a2.g*.75)*lump*(.45+a3.g*1.1)+smoothstep(.5,.75,st.a)*.3*(.2+a2.b*a3.a*2.6);foam+=smoothstep(.72,1.06,e+a1.b*.45-.2)*(.25+a2.g*.9+a3.g*.5);
      for(int i=0;i<6;i++){vec4 w=wake[i];if(abs(w.x-${index.toFixed(1)})<.5){float d=w.y-vQ.z;float dx=abs(x-w.z);if(d>-.8&&d<13.){float sp=.22+max(d,0.)*.075;foam+=(smoothstep(.36,.0,abs(dx-sp))*1.2+smoothstep(sp,.0,dx)*.4)*(.18+a2.g*.9+a3.g*.8)*smoothstep(13.,1.,d)*smoothstep(-.8,.3,d)*w.w;}}}
      foam=clamp(foam*.72,0.,1.);vec3 c=mix(diffuseColor.rgb*(.5+.6*a1.r),${glsl(b)},a2.r*a2.r*.35);diffuseColor.rgb=mix(c,vec3(.9,.94,.96)*(.8+.25*a3.b),foam);diffuseColor.a=mix(.16+.2*a1.r,.94,foam);`,
    roughnessmap_fragment: 'float roughnessFactor=mix(.05,.8,foam);',
    // 沿水道的切線方向由座標變化推回來，波紋才會貼著彎曲的水道
    normal_fragment_maps: 'vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);vec2 qx=dFdx(vQ.xy),qy=dFdy(vQ.xy);float dt2=qx.x*qy.y-qx.y*qy.x;if(abs(dt2)>1e-12){vec3 Tx=normalize((dpx*qy.y-dpy*qx.y)*sign(dt2)),By=normalize((dpy*qx.x-dpx*qy.x)*sign(dt2));normal=normalize(normal+(Tx*slope.x+By*slope.y)*(1.-.45*far)*1.15);}', opaque_fragment: WET,
  })
}

// ───────── 天空、海 ─────────
function skyDome(L, look, clouds) {
  const ground = L.land && LAND[L.land], m = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { t: U.t, detail: U.detail, sky: { value: clouds?.texture }, sd: { value: V(...L.sun[2]).normalize() } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float t;uniform sampler2D detail,sky;uniform vec3 sd;
      void main(){vec3 n=normalize(d);float h=n.y,s=max(0.,dot(n,sd));vec3 c=mix(${glsl(L.low)},${glsl(L.mid)},smoothstep(-.02,.2,h));c=mix(c,${glsl(L.up)},pow(smoothstep(.06,.85,h),.75));
      ${look === 'ocean' ? `c=mix(${glsl(L.low)},${glsl(L.mid)},smoothstep(-.35,.45,h));c=mix(c,${glsl(L.up)},smoothstep(.45,1.,h));vec2 p=n.xz/(abs(h)+.35);float a=texture2D(detail,p*.22+t*.012).b*texture2D(detail,p*.31-t*.017).b;c+=vec3(.5,.9,.8)*a*smoothstep(.35,.95,h)*1.4;float ang=atan(n.z,n.x);float ray=textureLod(detail,vec2(ang*.4775+t*.006,.3),1.).r*textureLod(detail,vec2(ang*1.2732-t*.01,.7),1.).r;c+=vec3(.2,.5,.5)*smoothstep(.22,.5,ray)*smoothstep(-.2,.8,h)*.7;`
    : `c+=${glsl(L.sun[0])}*(pow(s,6.)*.12+pow(s,48.)*.3);
      float ci=smoothstep(.5,.85,texture2D(detail,vec2(n.x/(h+.3)*.35+.2,n.z/(h+.3)*.09+t*.0006)).a)*smoothstep(.2,.6,h)*.3;c=mix(c,vec3(1.),ci);
      vec4 cl=textureLod(sky,vec2(fract(atan(n.z,n.x)/6.2831853+t*.00012),sqrt(max(h,0.))),0.);c=c*(1.-cl.a)+cl.rgb;
      ${ground ? `c=mix(c,${glsl(C(ground.soil[0]).lerp(C(ground.rock[1]), .4))}*.7,smoothstep(-.14,-.45,h));` : ''}`}
      c+=${glsl(L.sun[0])}*(pow(s,420.)*.9+smoothstep(.99935,.9997,s)*6.);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })); m.renderOrder = -10; m.frustumCulled = false; return m
}
function seaPlane(L) {
  const m = new THREE.Mesh(new THREE.RingGeometry(1, 4600, 64, 5).rotateX(-PI / 2), new THREE.ShaderMaterial({ uniforms: { t: U.t, detail: U.detail, sd: { value: V(...L.sun[2]).normalize() } }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w;uniform float t;uniform sampler2D detail;uniform vec3 sd;${SEA(L)}void main(){vec3 col=sea(w,1.);float ff=1.-exp(-pow(length(w-cameraPosition)/${L.fog[2].toFixed(1)},1.35)*2.6);gl_FragColor=vec4(mix(col,${glsl(L.fog[0])},ff),1.);\n#include <colorspace_fragment>\n}` })); m.position.y = -.6; return m
}

// ───────── 造景零件 ─────────
const bush = (c, n = 9) => { const R = rng(c.length + n), o = []; for (let i = 0; i < n; i++) o.push(part(G.ico(1), (p, q) => blend(c, '#e8ff9a', q.y * .35), 2, { p: [R(-1.1, 1.1), R(0, .8), R(-1.1, 1.1)], s: R(.45, .85), bump: .16 })); return merge(o) }
function balloon(a, b) { const o = [part(G.ball(28, 18), p => floor((atan2(p.z, p.x) / TAU + 1) * 12) % 2 ? a : b, 7, { p: [0, 7, 0], s: [4, 4.6, 4] }), part(G.tube(.9, .75, 1.1, 14), '#a8713c', 3, { p: [0, .3, 0] }), part(G.ring(.92, .12, 6, 20), '#7a4d26', 3, { p: [0, .85, 0], r: [PI / 2, 0, 0] })]; for (let k = 0; k < 6; k++) { const t = k / 6 * TAU; o.push(stick([cos(t) * .85, .8, sin(t) * .85], [cos(t) * 2.2, 3.4, sin(t) * 2.2], .04, .04, '#f7ead2')) } return merge(o) }
function lighthouse() { const o = [part(G.tube(3.4, 2.2, 20, 28, 10), p => floor((p.y + 40) / 3.4) % 2 ? '#f8f1e6' : '#d8433b', 10, { p: [0, 10, 0] }), part(G.tube(3, 3, .5, 28), '#5a4a50', 4, { p: [0, 20.2, 0] }), part(G.tube(1.5, 1.5, 2.6, 16), '#ffe9a0', 9, { p: [0, 21.8, 0] }), part(G.cone(2.3, 2.2, 24), '#c23a35', 0, { p: [0, 24.2, 0] }), part(G.ring(2.9, .08, 6, 30), '#f0d9a8', 4, { p: [0, 21.4, 0], r: [PI / 2, 0, 0] })]; for (let k = 0; k < 14; k++) o.push(stick([cos(k * .449) * 2.9, 20.4, sin(k * .449) * 2.9], [cos(k * .449) * 2.9, 21.4, sin(k * .449) * 2.9], .05, .05, '#f0d9a8', 4)); return merge(o) }
function boat() { const o = [part(G.ball(26, 12), p => p.y > .02 ? '#7a4a2c' : '#c94f42', 3, { s: [1.5, 1.1, 4.2] }), part(G.box(2.4, .16, 6.4), '#a87345', 3, { p: [0, .35, 0] }), stick([0, .3, 0], [0, 8.4, 0], .13, .08, '#6b432b', 3)]; const g = new THREE.PlaneGeometry(4.6, 6, 8, 8), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setXYZ(i, 0, y, x * (1 - (y + 3) / 8.5) + .6); a.setX(i, .75 * sin((x / 4.6 + .5) * PI)) } g.computeVertexNormals(); const b = g.clone(); b.index.array.reverse(); for (const f of [g, b]) o.push(part(f, p => floor((p.y + 20) / 1.1) % 2 ? '#fff1da' : '#ff8a5c', 7, { p: [0, 4.6, 0] })); return merge(o) }
function ruin() { const R = rng(4), o = []; for (let k = 0; k < 9; k++) o.push(part(G.box(1.7, 1.15, 1.6), '#b9b2a2', 10, { p: [R(-2.6, 2.6), .5 + (k > 5 ? 1.1 : 0), R(-1.6, 1.6)], r: [R(-.08, .08), R(-.4, .4), R(-.08, .08)] })); for (const x of [-2.4, 2.4]) for (let y = 0; y < 5; y++) o.push(part(G.box(1.25, 1.1, 1.25), y > 3 ? '#cfc7b4' : '#b9b2a2', 10, { p: [x + R(-.06, .06), .5 + y * 1.1, 0], r: [0, R(-.08, .08), 0] })); o.push(part(G.box(6.4, 1, 1.5), '#cfc7b4', 10, { p: [0, 6, 0] }), bush('#4f9a3c', 5).applyMatrix4(new THREE.Matrix4().makeTranslation(-2.4, 6.6, 0)), bush('#5aa843', 6).applyMatrix4(new THREE.Matrix4().makeTranslation(2.9, .5, 1))); return merge(o) }
function coral(c, seed) { const R = rng(seed), o = []; const grow = (p, d, l, r, n) => { const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]; o.push(stick(p, q, r, r * .74, c, 8), part(G.ball(8, 6), C(c).lerp(C('#fff'), .3).getStyle(), 8, { p: q, s: r * .95 })); if (n) for (let k = 0; k < 3; k++) grow(q, unit([d[0] + R(-.8, .8), d[1] + R(-.1, .5), d[2] + R(-.8, .8)]), l * .74, r * .72, n - 1) }; grow([0, 0, 0], [0, 1, 0], 2.2, .5, 2); return merge(o) }
const kelp = () => { const o = []; for (let k = 0; k < 5; k++) { const g = new THREE.PlaneGeometry(.8, 16, 1, 12).translate(0, 8, 0), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); a.setXYZ(i, a.getX(i) * (1 - y / 19) + sin(y * .5 + k) * .6, y, cos(y * .4 + k * 2) * .6) } g.computeVertexNormals(); const b = g.clone(); b.index.array.reverse(); for (const f of [g, b]) o.push(part(f, p => blend('#1c6b3a', '#9fe05a', p.y / 16), 2, { p: [cos(k * 1.3) * 1.2, 0, sin(k * 1.3) * 1.2], r: [0, k * 1.2, 0] })) } return merge(o) }
const fish = (a, b) => merge([part(G.ball(14, 10), p => (sin(p.z * 5) > .2 ? a : b), 0, { s: [.32, .55, 1] }), part(G.cone(.5, .7, 4), a, 0, { p: [0, 0, 1.15], r: [-PI / 2, 0, 0], s: [.25, 1, 1] }), part(G.cone(.25, .5, 4), b, 0, { p: [0, .6, 0], s: [.2, 1, 1] }), ...[-1, 1].map(s => part(G.ball(8, 6), '#14202a', 0, { p: [s * .24, .14, -.62], s: .09 }))])
function whale() { const g = new THREE.SphereGeometry(1, 40, 24), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), t = max(0, z); a.setXYZ(i, x * (1 - t * .72), y * (1 - t * .75) + t * t * .3, z * 2.5) } g.computeVertexNormals(); const o = [part(g, (p, n) => p.y < -.22 ? (sin(p.x * 26) > .35 ? '#b9d3df' : '#e6f2f6') : '#3f6f94', 5, { s: 9 })]; for (const s of [-1, 1]) o.push(part(G.ball(18, 10), '#365f80', 5, { p: [s * 9.5, -3, -6], s: [5.4, .5, 2.1], r: [0, s * -.5, s * -.35] }), part(G.ball(16, 10), '#365f80', 5, { p: [s * 3.6, 3.2, 23.6], s: [3.7, .45, 1.9], r: [0, s * .55, 0] }), part(G.ball(10, 8), '#10181f', 0, { p: [s * 7.4, -1.2, -13.6], s: .5 })); return merge(o) }

/** 小木屋：雪山是積雪屋頂，海島是茅草屋頂 */
function hut(roof, kind, wall = '#6b4a30') { const o = [part(G.box(6.4, .8, 5), '#7d766c', 10, { p: [0, -.2, 0] }), part(G.box(6, 3, 4.6), wall, 3, { p: [0, 1.6, 0] }), part(G.box(1.1, 2.1, .2), '#3a2618', 3, { p: [-1.4, 1.2, 2.32] })]; for (const x of [.6, 2]) o.push(part(G.box(.95, .95, .14), '#ffd48a', 9, { p: [x, 1.9, 2.32] }), part(G.box(1.2, .12, .24), '#3a2618', 3, { p: [x, 1.36, 2.34] })); for (let i = 0; i < 7; i++) for (const z of [-2.32, 2.32]) o.push(part(G.tube(.2, .2, 6.3, 8), wall, 3, { p: [0, .35 + i * .43, z], r: [0, 0, PI / 2] })); const tri = new THREE.CylinderGeometry(2.62, 2.62, 5.9, 3, 1).rotateZ(PI / 2).rotateX(-PI / 2); o.push(part(tri, wall, 3, { p: [0, 3.95, 0], s: [1, .62, 1] })); for (const z of [-1, 1]) o.push(part(new THREE.BoxGeometry(7.4, .42, 3.9, 14, 1, 8), roof, kind, { p: [0, 4.5, z * 1.5], r: [z * .62, 0, 0], bump: kind === 5 ? .02 : 0 })); o.push(part(G.box(.8, 2, .8), '#8a8078', 10, { p: [1.8, 5.4, -.9] })); return merge(o) }
const wood = ([a, b, c, r0, r1], col) => merge([stick(a, b, r0, (r0 + r1) / 2, col, 3), stick(b, c, (r0 + r1) / 2, r1, col, 3)])

// ───────── 組裝一個關卡的場景 ─────────
let props
const TREES = { broad: '#54432f', pine: '#3d2c20', palm: '#7d6a52' }, SEEDS = { A: 3, B: 11, C: 23 }
const PROPS = {
  hutS: () => hut('#eef3fa', 5), hutT: () => hut('#a88a55', 3, '#7a5a3a'), balloonA: () => balloon('#b8402f', '#e8dcc4'), balloonB: () => balloon('#2f5f94', '#d9b25a'), lighthouse, boat, ruin,
  coralA: () => coral('#c4525c', 3), coralB: () => coral('#c98a3a', 9), coralC: () => coral('#7f5aa8', 14), kelp, fishA: () => fish('#d9822f', '#efe6d6'), fishB: () => fish('#3a66b0', '#d9c04a'), fishC: () => fish('#a9b4bc', '#5d6f7c'), whale,
}
for (const [n, k] of Object.entries(SEEDS)) { PROPS['rock' + n] = () => boulder(k, n === 'A' ? 8 : 5); PROPS['shrub' + n] = () => FLORA.shrub(k); PROPS['tuft' + n] = () => FLORA.tuft(k); for (const t in TREES) PROPS[t + n] = () => FLORA[t](k) }
/** 建場景。回傳 { scene, update(dt, camera), dispose } */
export function makeWorld(T, renderer, cuts = []) {
  U.detail.value ??= detailTexture(); [U.wA.value, U.wB.value] = groundMaps(renderer, 'water'); props ??= {}
  const look = T.look, L = LOOKS[look], kind = L.land, scene = new THREE.Scene(), R = rng(T.seed + 99), junk = [], keep = o => (junk.push(o), o), M4 = new THREE.Matrix4(), ticks = [], near = [], broken = cuts.map(() => [])
  scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2]); const dome = skyDome(L, look, L.puff && keep(cloudMap(renderer, L, L.puff))); keep(dome.geometry); keep(dome.material); scene.add(dome)
  { const e = new THREE.Scene(), gen = new THREE.PMREMGenerator(renderer); e.add(dome.clone()); const rt = keep(gen.fromScene(e, .015, 1, 2500)); scene.environment = rt.texture; gen.dispose() }
  const sun = new THREE.DirectionalLight(L.sun[0], L.sun[1]), dusk = new THREE.DirectionalLight('#fff', 0); sun.position.set(...L.sun[2]).multiplyScalar(60); scene.add(sun, sun.target, dusk, dusk.target, new THREE.HemisphereLight(L.hemi[0], L.hemi[1], L.hemi[2] * .75)); scene.environmentIntensity = .55
  // 山坡
  const land = makeLand(T, kind), gm = keep(groundMat(kind, groundMaps(renderer, kind), U, L)), leaf = keep(leafMat(U, kind, 420)), grass = keep(leafMat(U, kind, 62)); U.sunDir.value.set(...L.sun[2]).normalize()
  for (const g of land.geos) { const m = new THREE.Mesh(keep(g), gm); m.receiveShadow = m.castShadow = true; scene.add(m) }
  if (L.sea) { const s = seaPlane(L); keep(s.geometry); keep(s.material); scene.add(s); ticks.push(c => { s.position.x = c.x; s.position.z = c.z }) }
  const pm = keep(propMat()), P = profile(look), wm = COLORS.map((_, k) => keep(waterMat(look, k))), lm = COLORS.map(c => keep(laneMat(look, c[1])))

  // 水道：分段成塊，看不到的不畫；斷橋的缺口留空
  const wet = look === 'sunset' ? [-1.8, -1.45, -.8, 0, .8, 1.45, 1.8] : [-1.62, -1.3, -.75, 0, .75, 1.3, 1.62], strips = [[P.inner, 0], ...P.rims.map(r => [r, 1]), [P.outer, 2]], waterStrip = [[wet.map(x => [x, max(bed(look, x) + .03, .15)]), 0]]
  for (let k = 0; k < LANES; k++) {
    const l = T.lanes[k], n = l.P.length; let run = []
    const flush = () => { if (run.length < 2) { run = []; return } const cut = frame(T, k, run[0]); for (const [st, m, o] of [[strips, lm[k], 0], [waterStrip, wm[k], 2]]) { const x = new THREE.Mesh(keep(sweep(T, k, run, st, look)), m); x.renderOrder = o; x.userData.u = [run[0], run.at(-1)]; near.push(x); cuts.forEach((c, i) => c.k === k && run[0] >= c.a - .01 && run.at(-1) <= c.b + .01 && broken[i].push(x)); if (!o) x.receiveShadow = x.castShadow = true; else x.receiveShadow = true; scene.add(x) } run = [run.at(-1)] }
    for (let u = 0; u < n - 1;) {
      if (l.tag[floor(u)] === 'gap') { flush(); run = []; while (l.tag[floor(u)] === 'gap') u++; continue }
      run.push(u); if (run.length > 26 || cuts.some(c => c.k === k && (u === c.a || u === c.b))) flush(); const bend = hypot(l.kn[floor(u)], l.kr[floor(u)]); const go = bend > .12 ? .8 : bend > .05 ? 1.5 : 2.8, stop = cuts.flatMap(c => c.k === k ? [c.a, c.b] : []).find(q => q > u && q < u + go); u = stop ?? u + go
    }
    run.push(n - 1.001); flush()
  }
  // 漩渦碗與入口
  const B = T.bowl, bowlG = [], prof = Array.from({ length: 26 }, (_, i) => { const r = 3.4 + (B.R0 + 4.2 - 3.4) * i / 25; return [r, B.y(r)] }), lathe = pts => { const pos = [], nor = [], q = [], idx = [], N = 96; pts.forEach(([r, y], j) => { const a = pts[max(0, j - 1)], b = pts[min(pts.length - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy); for (let i = 0; i <= N; i++) { const t = i / N * TAU, c = cos(t), s = sin(t); pos.push(B.hub[0] + c * r, B.hub[1] + y, B.hub[2] + s * r); nor.push(-dy / l * c, dx / l, -dy / l * s); q.push(r - B.R0, 0, t / TAU, 0) } }); for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); return keep(g) }
  const bowlM = keep(patch(new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide, envMapIntensity: .55 }), 'attribute vec4 q;varying vec4 vQ;varying vec3 vL;', 'vQ=q;vL=position;', 'varying vec4 vQ;varying vec3 vL;float H;', { color_fragment: `float r=vQ.x+${B.R0.toFixed(1)},a=atan(vL.z-(${B.hub[2].toFixed(2)}),vL.x-(${B.hub[0].toFixed(2)}))/6.2832;float k=floor(fract(a*2.+r*.035)*5.);vec3 cs[5]=vec3[5](${COLORS.map(c => glsl(c[1])).join()});vec4 d=texture2D(detail,vec2(a*14.,r*.09));float ed=abs(fract(fract(a*2.+r*.035)*5.)-.5);vec3 c=mix(cs[int(k)]*.62,vec3(.62),.12+.4*step(.43,ed));float ring=smoothstep(.12,.06,abs(fract(r/4.)*4.-2.));c*=(1.-.35*ring)*(.86+.3*d.r);c*=.75+.5*texture2D(detail,vec2(a*5.,r*.04)).r;H=-ring;diffuseColor.rgb=c;`, roughnessmap_fragment: 'float roughnessFactor=.24;', normal_fragment_maps: 'normal=bumpy(normal,H,.04);' }))
  const bowl = new THREE.Mesh(lathe(prof), bowlM); bowl.receiveShadow = true; scene.add(bowl)
  const bw = keep(patch(new THREE.MeshStandardMaterial({ color: L.water[0], envMapIntensity: .9, ...CLEAR }), 'varying vec3 vL;', 'vL=position;', 'uniform sampler2D wA,wB;varying vec3 vL;float foam;vec2 slope;', {
    color_fragment: `vec2 v=vL.xz-vec2(${B.hub[0].toFixed(2)},${B.hub[2].toFixed(2)});float r=length(v),a=atan(v.y,v.x)/6.2831853,sw=t*(.1+1.1/(r+3.))-5./(r*.12+1.);vec2 u1=vec2(r*.07,a*4.-sw*1.6),u2=vec2(r*.17+.3,a*10.-sw*5.),u3=vec2(r*.42,a*24.-sw*13.);
      vec2 dx=dFdx(v),dy=dFdy(v);float R=max(r,.5);vec2 gx=vec2(dot(v,dx)/R,(v.x*dx.y-v.y*dx.x)/(R*R)/6.2831853),gy=vec2(dot(v,dy)/R,(v.x*dy.y-v.y*dy.x)/(R*R)/6.2831853);
      #define W(m,u,p,q) textureGrad(m,u,gx*vec2(p,q),gy*vec2(p,q))
      vec4 a1=W(wA,u1,.07,4.),a2=W(wA,u2,.17,10.),a3=W(wA,u3,.42,24.);slope=(W(wB,u1,.07,4.).xy-.5)+(W(wB,u2,.17,10.).xy-.5)*.9+(W(wB,u3,.42,24.).xy-.5)*.5;
      foam=(a1.g*.6+a2.g*.8)*smoothstep(.36,.66,a1.b)*(.4+a3.g*1.2)+smoothstep(10.,3.,r)*(.35+a2.g+a3.g*.6)+smoothstep(24.,27.5,r)*(.2+a2.g*.9);foam=clamp(foam,0.,1.);diffuseColor.rgb=mix(diffuseColor.rgb*(.5+.6*a1.r),vec3(.9,.94,.96)*(.8+.25*a3.b),foam);diffuseColor.a=mix(.36+.2*a1.r,.95,foam);`,
    roughnessmap_fragment: 'float roughnessFactor=mix(.05,.8,foam);', normal_fragment_maps: 'vec3 Tr=normalize(vec3(v.x,0.,v.y)),Ta=vec3(-Tr.z,0.,Tr.x);normal=normalize(normal+(viewMatrix*vec4(Tr*slope.x+Ta*slope.y,0.)).xyz*1.1);', opaque_fragment: WET }))
  const pool = new THREE.Mesh(lathe(prof.slice(0, 23).map(([r, y]) => [r, y + .14])), bw); pool.renderOrder = 2; scene.add(pool)
  { const rows = 16, cols = 13, pos = [], q = [], idx = [], E = LANES.valueOf(), ends = T.lanes.map((_, k) => frame({ ...T, end: 1e9 }, k, T.end - 1.01)), mid = ends[2]
    for (let j = 0; j <= rows; j++) { const w = j / rows * 26, F = frame(T, BOWL, T.end + w), e = smooth(w / 26), half = 16.5 * (1 - e) + 4.6 * e; for (let i = 0; i < cols; i++) { const x = (i / (cols - 1) * 2 - 1) * half, a = add(add(add(mid.p, mid.f, w), mid.r, x), [0, 1, 0], -.12 + 1.1 * (abs(x) / half) ** 8), b = add(add(F.p, F.r, x), F.n, -.02); pos.push(...mix(a, b, e)); q.push(x * .4, w, T.end + w, 0) } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + cols; idx.push(a, a + 1, b, a + 1, b + 1, b) } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); g.computeVertexNormals(); const f = new THREE.Mesh(g, keep(laneMat(look === 'ocean' ? 'candy' : look, '#ffffff'))); scene.add(f); const h = g.clone(); h.translate(0, .12, 0); keep(h); const w = new THREE.Mesh(h, keep(waterMat(look, 9))); w.renderOrder = 2; scene.add(w) }

  // 找空位：離所有水道都夠遠才放
  const grid = new Map(), cell = 12, key = (x, z) => floor(x / cell) + ',' + floor(z / cell); T.lanes.forEach(l => { for (let i = 0; i < l.P.length; i += 4) { const p = l.P[i], k = key(p[0], p[2]); grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]) } }); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, p = [B.hub[0] + cos(a) * B.R0, B.hub[1], B.hub[2] + sin(a) * B.R0], k = key(p[0], p[2]); grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]) }
  const clear = (p, r, up = r, down = r) => { const n = Math.ceil((r + 2) / cell); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of grid.get(floor(p[0] / cell) + i + ',' + (floor(p[2] / cell) + j)) || []) if (hypot(q[0] - p[0], q[2] - p[2]) < r + 3.5 && q[1] > p[1] - down - 3 && q[1] < p[1] + up + 5) return false; return true }
  const CH = 24, lots = Array.from({ length: CH }, () => ({})), put = (name, u, p, s = 1, ry = 0, tilt = 0, tone = 1) => { const c = clamp(floor(u / T.length * CH), 0, CH - 1), m = M4.clone().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, 0, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s)); m.tone = tone; (lots[c][name] ??= []).push(m) }
  const beside = (u, side, gap, y = 0) => { const i = min(floor(u), T.end - 1), F = T.lanes[2].F[i], r = unit(cross(F, [0, 1, 0])), e = side < 0 ? 0 : 4, o = T.lanes[e].P[i]; return add(add(o, r, side * gap), [0, 1, 0], y) }
  const pick = a => a[floor(R(a.length))], three = n => ['A', 'B', 'C'].map(k => n + k)
  /** 撒在地面上：離賽道 near～far 公尺（越近越多）；避開水道、海面和陡坡 */
  const grow = (names, n, near, far, size, { r = 1, up = 1, steep = .7, low = 1.5, high = 1e9, sink = .1, bias = 1.6, clump = 0, lean = 0, flat } = {}) => { for (let i = 0, k = 0; k < n && i < n * 4; i++) {
    const u = R(T.length), side = R() < .5 ? -1 : 1, d = near + (far - near) * R() ** bias, o = u < T.end ? beside(u, side, d) : (a => [B.hub[0] + cos(a) * (B.R0 + d), 0, B.hub[2] + sin(a) * (B.R0 + d)])(R(TAU)), x = o[0], z = o[2]; if (!land.inside(x, z)) continue
    const y = land.height(x, z), s = R(...size); if (y < low || y > high || land.slope(x, z) > steep || clump && sin(x * .061 + 1) * cos(z * .053) + sin(x * .021 + z * .031) < R(-1.2, 1.2) * (1 - clump) + clump * .35 || !clear([x, y, z], r * s, up * s, 0)) continue
    put(pick(names), u, [x, y - sink * s, z], flat ? [s, s * R(...flat), s * R(.8, 1.2)] : s, R(TAU), lean ? R(-lean, lean) : 0, R(.72, 1.12)); k++ } }
  // 支柱：從水道底部往下，碰到別條水道就不放
  const poles = COLORS.map(() => []), feet = [], hoops = []
  for (let k = 0; k < LANES; k++) for (let u = 16 + k * 7; u < T.end - 8; u += 31) { const F = frame(T, k, u); if (F.n[1] < .82 || T.lanes[k].tag[floor(u)] || hypot(F.p[0] - B.hub[0], F.p[2] - B.hub[2]) < B.R0 + 6) continue; const top = add(F.p, F.n, -.3); let low = land.height(top[0], top[2]) - .6; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get(floor(top[0] / cell) + i + ',' + (floor(top[2] / cell) + j)) || []) if (q[1] < top[1] - 2 && hypot(q[0] - top[0], q[2] - top[2]) < 4.6) low = max(low, q[1] + 99); if (low > top[1] - 2.2) { for (const s of [-1]) hoops.push([k, u]); continue } poles[k].push([top, low]); feet.push([top[0], low + .6, top[2]]) }
  const unitPole = keep(G.tube(1, 1, 1, 14)), post = keep(part(unitPole, look === 'sunset' ? '#6b5038' : '#b9bdbd', look === 'sunset' ? 3 : 0)), base = keep(part(G.tube(1, .86, 1, 14), look === 'sky' ? '#e8eef4' : '#9a958c', look === 'sky' ? 5 : 10)), all = poles.flat(), solid = (g, n) => { const im = new THREE.InstancedMesh(g, pm, n); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im }
  if (all.length) { const im = solid(post, all.length), f = solid(base, all.length); all.forEach(([a, low], i) => { im.setMatrixAt(i, M4.compose(V(a[0], (a[1] + low) / 2, a[2]), new THREE.Quaternion(), V(.3, a[1] - low, .3))); f.setMatrixAt(i, M4.compose(V(feet[i][0], feet[i][1] - .3, feet[i][2]), new THREE.Quaternion(), V(.85, 1.3, .85))) }) }

  const rocks = three('rock')
  if (kind === 'tropic') {
    grow([...three('broad'), ...three('palm'), 'broadA'], 950, 7, 230, [.8, 1.55], { r: 3, up: 10, clump: .5, sink: .15 }); grow(three('palm'), 260, 5, 120, [.75, 1.25], { r: 2.6, up: 10, high: 60, lean: .12 }); grow(three('shrub'), 1000, 3, 80, [.8, 2.1], { up: 1.4, sink: .15 })
    grow(rocks, 170, 3, 110, [.6, 3.4], { up: 1, steep: 2, sink: .35, flat: [.6, 1], bias: 2 }); grow(three('tuft'), 9000, 1, 46, [.55, 1.25], { r: .3, bias: 1.3, steep: 1, low: 5 }); grow(['hutT'], 12, 14, 60, [.9, 1.15], { r: 5, up: 7, steep: .3, sink: .05 })
  }
  if (kind === 'snow') {
    grow(three('pine'), 1150, 7, 230, [.7, 1.6], { r: 2.8, up: 13, clump: .55, sink: .1, steep: .85 }); grow(rocks, 300, 3, 170, [.6, 5], { up: 1.1, steep: 3, sink: .3, flat: [.7, 1.4], bias: 1.7 }); grow(three('shrub'), 160, 3, 50, [.5, 1.1], { up: 1.3 }); grow(['hutS'], 12, 14, 70, [.9, 1.2], { r: 5, up: 7, steep: .4, sink: .02 })
  }
  if (kind === 'sunset') {
    grow(rocks, 420, 3, 190, [.7, 7], { up: 1.3, steep: 3, sink: .3, flat: [.7, 1.7], bias: 1.8 }); grow(three('palm'), 170, 6, 120, [.75, 1.3], { r: 2.6, up: 10, steep: .5, lean: .1, clump: .3 }); grow(three('shrub'), 900, 2.5, 120, [.4, 1.3], { up: 1.3, clump: .3 }); grow(three('tuft'), 4200, 1, 48, [.45, 1], { r: .3, bias: 1.4, steep: .9, clump: .4 }); grow(['ruin'], 7, 12, 60, [.9, 1.3], { r: 5, up: 8, steep: .4 })
    for (let u = 160, n = 0; u < T.end && n < 3; u += 40) for (const side of [1, -1]) { const p = beside(u, side, R(28, 55)), y = land.height(p[0], p[2]); if (n < 3 && y > 2 && land.slope(p[0], p[2]) < .6 && clear([p[0], y, p[2]], 6, 27, 2)) { put('lighthouse', u, [p[0], y - 1, p[2]], 1.15); u += 260; n++; break } }
  }
  if (kind === 'ocean') {
    grow(rocks, 360, 4, 120, [1, 9], { up: 1.5, steep: 9, low: -1e9, sink: .3, flat: [.8, 2], bias: 1.4 }); grow(['coralA', 'coralB', 'coralC'], 400, 3, 60, [.6, 1.9], { up: 5, steep: 2, low: -1e9 }); grow(['kelp'], 330, 4, 90, [.6, 1.3], { r: 2, up: 17, steep: 2, low: -1e9, clump: .4 }); grow(['ruin'], 9, 12, 50, [.9, 1.4], { r: 5, up: 8, steep: .8, low: -1e9 })
    for (let u = 150; u < T.end; u += R(230, 380)) for (let k = 0; k < 6; k++) { const p = beside(u, R() < .5 ? -1 : 1, R(24, 42), R(4, 18)); if (!clear(p, 24, 9, 9) || land.height(p[0], p[2]) > p[1] - 10) continue; put('whale', u, p, R(.8, 1.15), R(TAU)); break }
  }
  if (L.sea) for (let i = 0; i < 60; i++) { const a = R(TAU), d = R(150, 700), u = R(T.length), o = beside(min(u, T.end - 1), 1, 0), p = [o[0] + cos(a) * d, 0, o[2] + sin(a) * d]; if (land.inside(p[0], p[2]) ? land.height(p[0], p[2]) > -5 : cos(a) < .3) continue; put('boat', u, [p[0], -.2, p[2]], R(1.1, 2.2), R(TAU)) }
  if (kind === 'tropic' || kind === 'snow') for (let u = 60; u < T.end; u += R(90, 150)) for (let k = 0; k < 5; k++) { const p = beside(u, R() < .6 ? 1 : -1, R(30, 130), R(8, 50)); if (!clear(p, 7, 14, 5) || land.height(p[0], p[2]) > p[1] - 6) continue; put(pick(['balloonA', 'balloonB']), u, p, R(1.1, 1.9), R(TAU)); break }
  const tone = C(), build = n => props[n] ??= PROPS[n]()
  lots.forEach((lot, c) => { for (const [name, list] of Object.entries(lot)) {
    const p = build(name), tree = p.leaf, small = /tuft|shrub|coral|kelp/.test(name), layers = tree ? [[p.leaf, /tuft/.test(name) ? grass : leaf], ...p.trunk ? [[p.wood ??= wood(p.trunk, TREES[name.slice(0, -1)]), pm]] : []] : [[p, /rock/.test(name) ? gm : pm]]
    for (const [g, m] of layers) { const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((q, i) => { im.setMatrixAt(i, q); if (m === leaf || m === grass) im.setColorAt(i, tone.setRGB(q.tone * 1.05, q.tone, q.tone * .92)) }); im.computeBoundingSphere(); im.castShadow = !/tuft|boat|balloon/.test(name); im.receiveShadow = true; im.userData.u = [c * T.length / CH, (c + 1) * T.length / CH]; im.userData.small = small; near.push(im); scene.add(im) } } })
  // 魚群繞著水道游
  if (look === 'ocean') { const kinds = ['fishA', 'fishB', 'fishC'].map(build), sets = kinds.map((g, j) => { const n = 130, im = new THREE.InstancedMesh(g, pm, n), seed = Array.from({ length: n }, (_, i) => ({ u: floor(i / 13) * 150 + R(-6, 6) + j * 50 + 30, a: floor(i / 13) % 2 ? 1 : -1, o: [R(-4, 4), R(-3, 3), R(-7, 7)], g: R(6, 15), s: R(.6, 1.1), p: R(9) })); im.frustumCulled = false; scene.add(im); return [im, seed] }); ticks.push((c, t, first) => { if (first) for (const [im, seed] of sets) { seed.forEach((f, i) => { const u = clamp(f.u + 26 * sin(t * .22 + floor(i / 13)), 5, T.end - 5), p = beside(u, f.a, f.g * .6 + 9, 1), dir = cos(t * .22 + floor(i / 13)) > 0 ? 0 : PI, F = T.lanes[2].F[floor(u)]; im.setMatrixAt(i, M4.compose(V(p[0] + f.o[0] * .7, p[1] + f.o[1] + sin(t * 1.4 + f.p) * .5, p[2] + f.o[2]), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), atan2(-F[0], -F[2]) + dir + sin(t * 9 + f.p) * .16), V(f.s, f.s, f.s))) }); im.instanceMatrix.needsUpdate = true } }) }
  { // 對準賽道方向，範圍剛好包住整條賽道
    const c = T.lanes[2].P[floor(T.end / 2)], dir = V(...L.sun[2]).normalize(), s = dusk.shadow, cam = s.camera, q = V(); dusk.target.position.set(...c); dusk.position.copy(dusk.target.position).addScaledVector(dir, 900); cam.up.set(0, 0, -1); cam.position.copy(dusk.position); cam.lookAt(dusk.target.position); cam.updateMatrixWorld(true); const box = new THREE.Box3()
    for (const l of T.lanes) for (let i = 0; i < l.P.length; i += 8) box.expandByPoint(q.set(...l.P[i]).applyMatrix4(cam.matrixWorldInverse)); box.expandByPoint(q.set(...B.hub).applyMatrix4(cam.matrixWorldInverse)); box.expandByScalar(75)
    Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: 1, far: 1900 }); cam.updateProjectionMatrix(); const w = box.max.x - box.min.x, h = box.max.y - box.min.y, k = min(4096 / max(w, h), 4); s.mapSize.set(floor(w * k), floor(h * k)); s.bias = -.0008; s.normalBias = .5; s.radius = 2.2; s.autoUpdate = false; s.needsUpdate = true; dusk.castShadow = true }
  return { scene, dome, sun, land, broken, L, look, pm, clear, beside, keep, tick(cam, t, first = true) { for (const f of ticks) f(cam, t, first) },
    /** 只畫這位玩家附近的路段 */
    range(u, ahead = 400) { for (const o of near) o.visible = !o.userData.gone && o.userData.u[1] > u - 60 && o.userData.u[0] < u + (o.userData.small ? ahead * .55 : ahead) }, dispose() { sun.dispose(); dusk.dispose(); for (const j of junk) j.dispose?.(); scene.traverse(o => o.isInstancedMesh && o.dispose()) } }
}
