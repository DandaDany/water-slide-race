// 場景：水道、水面、天空、海與四個世界的造景。材質細節來自一張共用的紋理，四分割時才跑得動
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from './vendor/merge.js'
import { frame, bed, add, sub, len, mix, unit, cross, smooth, clamp, rng, LANES, BOWL } from './tracks.js'
import { COLORS } from './game.js'
const { sin, cos, abs, min, max, floor, PI, hypot, sqrt, atan2 } = Math, TAU = PI * 2
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c)
const glsl = c => `vec3(${C(c).toArray().map(v => v.toFixed(4))})`
export const U = { t: { value: 0 }, detail: { value: null }, wake: { value: Array.from({ length: 6 }, () => new THREE.Vector4(-9, 0, 0, 0)) }, fogA: { value: C('#fff') }, sunDir: { value: V(0, 1, 0) } }

// ───────── 共用紋理：R 大斑駁、G 細顆粒、B 泡沫網、A 刷痕；四邊可以無縫接 ─────────
function detailTexture() {
  const N = 512, R = rng(5), H = Array.from({ length: 4096 }, () => R()), h = (x, y, p) => H[(((x % p + p) % p) * 57 + ((y % p + p) % p) * 131 + p * 17) & 4095], sm = t => t * t * (3 - 2 * t)
  const vn = (x, y, p) => { const i = floor(x), j = floor(y), u = sm(x - i), v = sm(y - j); return (h(i, j, p) * (1 - u) + h(i + 1, j, p) * u) * (1 - v) + (h(i, j + 1, p) * (1 - u) + h(i + 1, j + 1, p) * u) * v }
  const px = Array.from({ length: 144 }, () => [R(), R()]), out = new Uint8Array(N * N * 4), G = 12
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let a = 0, w = .5; for (let o = 0, p = 4; o < 5; o++, p *= 2, w *= .5) a += vn(u * p, v * p, p) * w
    let d = 9, e = 9; const wx = u * G + (vn(u * 8, v * 8, 8) - .5) * .7, wy = v * G + (vn(u * 8 + 3, v * 8 + 5, 8) - .5) * .7, ci = floor(wx), cj = floor(wy)
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = px[((ci + i + G) % G) + ((cj + j + G) % G) * G], r = hypot(ci + i + q[0] - wx, cj + j + q[1] - wy); if (r < d) { e = d; d = r } else if (r < e) e = r }
    const lace = max(0, 1 - (e - d) * 5.5), k = (x + y * N) * 4
    out[k] = a * 255 / .97; out[k + 1] = (vn(u * 128, v * 128, 128) * .55 + vn(u * 256, v * 256, 256) * .45) * 255; out[k + 2] = lace ** 1.6 * 255; out[k + 3] = clamp(vn(u * 96, v * 4, 4) * .5 + vn(u * 32, v * 8, 8) * .5, 0, 1) * 255
  }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
// 極亮的反光會讓半精度畫面變成無限大，光暈就會出現彩色方塊，所以先限制上限
THREE.ShaderChunk.opaque_fragment += '\ngl_FragColor.rgb=clamp(gl_FragColor.rgb,vec3(0.),vec3(8.));'
const BUMP = `vec3 bumpy(vec3 n,float h,float k){vec3 p=-vViewPosition,sx=dFdx(p),sy=dFdy(p),r1=cross(sy,n),r2=cross(n,sx);float d=dot(sx,r1);return normalize(abs(d)*n-sign(d)*k*(dFdx(h)*r1+dFdy(h)*r2));}`
// 霧帶一點太陽的暖色，遠景才有空氣感
const FOG = `#ifdef USE_FOG\nfloat ff=smoothstep(fogNear,fogFar,vFogDepth);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,ff*ff*.35+ff*.65);\n#endif`
function patch(m, vHead, vMain, fHead, map = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { t: U.t, detail: U.detail, wake: U.wake })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float t;${vHead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vMain}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float t;uniform sampler2D detail;uniform vec4 wake[6];${fHead}`).replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${BUMP}`).replace('#include <fog_fragment>', FOG)
    for (const [k, v] of Object.entries(map)) s.fragmentShader = s.fragmentShader.replace(`#include <${k}>`, v)
  }
  m.customProgramCacheKey = () => vHead + fHead + JSON.stringify(map) + m.defines?.LOOK; return m
}

// ───────── 造景材質：依零件種類決定紋路 ─────────
// 0 亮塑膠 1 岩石加青苔 2 葉子 3 木頭 4 金屬 5 糖霜 6 雲 7 布 8 珊瑚 9 發光 10 磚石
const PBR = '[.2,.92,.7,.75,.24,.55,1.,.85,.6,.6,.88]'
export function propMat(o = {}) {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .85, ...o }), 'attribute float kind;varying float vKd;varying vec3 vW,vN2;', `vKd=kind;
    #ifdef USE_INSTANCING
    vec4 w4=instanceMatrix*vec4(transformed,1.);vN2=normalize(mat3(instanceMatrix)*normal);
    #else
    vec4 w4=vec4(transformed,1.);vN2=normal;
    #endif
    w4=modelMatrix*w4;vN2=normalize(mat3(modelMatrix)*vN2);vW=w4.xyz;if(kind>1.5&&kind<2.5){float s=sin(t*2.1+w4.x*.3+w4.z*.2)*.5+sin(t*3.7+w4.y);transformed.xz+=s*.05*vec2(1.,.6);}`,
    `varying float vKd;varying vec3 vW,vN2;float K,H;vec4 dt;vec2 tri(vec3 p){vec3 a=abs(vN2);return a.x>a.y&&a.x>a.z?p.zy:a.y>a.z?p.xz:p.xy;}`, {
      color_fragment: `#include <color_fragment>\nK=floor(vKd+.5);vec2 q=tri(vW);H=0.;float up=vN2.y;vec3 base=diffuseColor.rgb;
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
      roughnessmap_fragment: `float rough[11]=float[11](${PBR.slice(1, -1)});float roughnessFactor=clamp(rough[int(K)]+(texture2D(detail,vW.xz*.2+vW.y*.2).r-.5)*.25,.08,1.);`,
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
  candy: { up: '#2b86e0', mid: '#7cc8f5', low: '#dff3fb', fog: ['#cfeaf6', 120, 640], sun: ['#fff0d2', 3.1, [-.45, .62, -.4]], hemi: ['#d6eeff', '#e9b7c9', 1.15], cloud: '#ffffff', sea: ['#0fa3b8', '#2f9fd6', '#c9fbff'], water: ['#19b4e6', '#8ff0ff'], blur: 1, tint: [1.02, 1, 1] },
  sunset: { up: '#2f4fa8', mid: '#f0907a', low: '#ffd592', fog: ['#f7bd92', 120, 620], sun: ['#ffb066', 3.6, [.25, .2, -.95]], hemi: ['#ffd9c4', '#6a5a86', 1.25], cloud: '#ffc9ae', sea: ['#2f5f8f', '#e59a80', '#ffe6b0'], water: ['#149cc4', '#bfeeff'], blur: 1, tint: [1.05, .99, .95] },
  sky: { up: '#2a63c9', mid: '#6fb0f2', low: '#e6effb', fog: ['#e4ecf8', 130, 620], sun: ['#fff4d6', 3.3, [.35, .55, -.6]], hemi: ['#eaf3ff', '#fff0d8', 1.35], cloud: '#ffffff', sea: null, water: ['#3aa6f0', '#c4f4ff'], blur: 1, tint: [1, 1, 1.02] },
  ocean: { up: '#5fe0ea', mid: '#1797b8', low: '#0b5f8c', fog: ['#1a86a8', 40, 330], sun: ['#c8fff2', 2.5, [.1, .95, -.2]], hemi: ['#a8f6ff', '#0c4a6a', 1.5], cloud: '#aefcff', sea: null, water: ['#27c3e8', '#d6ffff'], blur: 1, tint: [.96, 1.02, 1.03] },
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
  const glass = look === 'ocean', m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, envMapIntensity: glass ? 1.3 : .8, transparent: glass, depthWrite: !glass }), hue = C(color), hsl = {}; hue.getHSL(hsl)
  const pale = C().setHSL(hsl.h, min(1, hsl.s * .9), .82), deep = C().setHSL(hsl.h, hsl.s, hsl.l * .5)
  const body = {
    // 糖果：亮面塑膠，八公尺一段深淺相間、接縫與螺絲、糖果棒條紋邊
    candy: `float band=step(.5,fract(s/16.));vec3 c=mix(base,PALE,band*.62);float seam=fract(s/4.);float line=smoothstep(.035,.0,abs(seam-.5)*4.-.0);float bolt=length(vec2(fract(s/4.)*4.-2.35,abs(x)-1.75));H=-line*.7+smoothstep(.1,.05,bolt)*.8;c*=1.-.45*line;c=mix(c,vec3(.85,.9,.95),smoothstep(.09,.06,bolt));vec4 a=texture2D(detail,vec2(x*.22,s*.045));c*=.86+.26*a.r;c=mix(c,c*1.25+.05,smoothstep(.62,.8,texture2D(detail,vec2(x*.9,s*.02)).a)*.35);rough=.16+.22*a.r;
      if(pt>.5&&pt<1.5){float k=step(.5,fract(s/1.6+atan(vQ.x)*.8));c=mix(vec3(.96),base,k);rough=.2;H=0.;}if(pt>1.5){c=mix(DEEP,base,.55)*(.8+.3*a.r);float rib=smoothstep(.12,.0,abs(fract(s/4.)-.5)*4.-.12);H=rib*1.2;c*=1.-.25*rib;}`,
    // 夕陽：木板水槽，鐵箍、繩索，內側刷上水道顏色
    sunset: `float pl=x*2.4,id=floor(pl),e=abs(fract(pl)-.5);float cut=fract(s/6.+fract(sin(id*91.7)*43.)),r1=fract(sin(id*12.9+floor(s/6.+fract(sin(id*91.7)*43.))*4.1)*437.5);vec4 a=texture2D(detail,vec2(s*.035+r1,x*.35+r1)).rgba,b=texture2D(detail,vec2(x*1.1+r1,s*.05));float gr=b.a;vec3 wd=mix(vec3(.30,.145,.07),vec3(.62,.36,.18),gr*.8+r1*.35);float paint=smoothstep(.36,.52,a.r+.18+(abs(x)>1.3?.2:0.)*1.);vec3 c=mix(wd,mix(base,PALE,step(.5,fract(s/16.))*.45)*(.72+.45*gr),paint*.88);float gap=smoothstep(.44,.5,e)+smoothstep(.012,.0,min(cut,1.-cut));H=gr*.5-gap*1.2;c*=1.-.65*min(1.,gap);rough=.62-.25*paint+.2*gr;
      float hoop=smoothstep(.17,.15,abs(fract(s/8.)*8.-4.));if(pt<.5||pt>1.5){c=mix(c,vec3(.34,.29,.27)*(.7+.6*b.r),hoop);metal=hoop*.85;rough=mix(rough,.42,hoop);H=mix(H,.9,hoop);}if(pt>.5&&pt<1.5){float rp=sin(s*14.+atan(vQ.x)*2.)*smoothstep(2.,.5,fwidth(s*14.));c=mix(vec3(.5,.36,.2),vec3(.86,.7,.45),rp*.5+.5)*(.75+.4*b.g);H=rp*.8;rough=.9;metal=0.;}if(pt>1.5)c*=mix(vec3(1.),vec3(.6,.55,.6),1.-hoop);`,
    // 雲上：白瓷與大理石紋，金邊，中央彩色箭頭
    sky: `vec4 a=texture2D(detail,vec2(x*.1,s*.03)),b=texture2D(detail,vec2(x*.05+.3,s*.022+a.r*.12));vec3 c=mix(vec3(.93,.94,.97),vec3(.7,.75,.85),smoothstep(.35,.95,b.b)*.5);float ar=fract((s-abs(x)*1.3)/8.);float mid=smoothstep(1.5,1.4,abs(x));c=mix(c,mix(base,PALE,.25),mid*step(ar,.5)*.92);c=mix(c,base,smoothstep(.06,.03,abs(abs(x)-1.72)));float line=smoothstep(.03,.0,abs(fract(s/8.)-.5)*8.-.0);c*=1.-.3*line;H=-line*.6;rough=.12+.15*a.r;c*=.93+.1*a.r;
      if(pt>.5&&pt<1.5){c=vec3(1.,.72,.26);metal=1.;rough=.2+.12*a.g;H=.35*sin(s*5.);}if(pt>1.5){float r2=smoothstep(.2,.12,abs(fract(s/8.)*8.-4.));c=mix(mix(vec3(.9,.91,.96),base,.22),vec3(1.,.72,.26),r2);metal=r2;H=r2;rough=.25;}`,
    // 海底：透明水管，五公尺一圈彩色肋骨
    ocean: `float rb=smoothstep(.24,.18,abs(fract(s/5.)*5.-2.5));vec4 a=texture2D(detail,vec2(x*.16+s*.02,s*.05));vec3 c=mix(mix(base,vec3(.75,1.,1.),.35),base,rb);c*=.8+.4*a.r;H=rb*1.1;rough=.08+.2*a.r*.5+rb*.2;al=mix(.13+.1*a.b*a.r,.96,rb);if(pt<.5){float ar=fract((s-abs(x)*1.2)/10.);float md=smoothstep(1.25,1.15,abs(x));al=max(al,md*.5);c=mix(c,PALE,md*step(ar,.5)*.75);}if(pt>.5&&pt<1.5){c=mix(base,vec3(1.),.25);al=1.;rough=.2;}`,
  }[look]
  return patch(m, 'attribute vec4 q;varying vec4 vQ;', 'vQ=q;', `varying vec4 vQ;float H,rough,metal,al;`, {
    color_fragment: `float x=vQ.x,s=vQ.y,pt=vQ.w;H=0.;rough=.3;metal=0.;al=1.;vec3 base=diffuseColor.rgb;const vec3 PALE=${glsl(pale)},DEEP=${glsl(deep)};${body}diffuseColor.rgb=c;diffuseColor.a=al;`,
    roughnessmap_fragment: 'float roughnessFactor=rough;', metalnessmap_fragment: 'float metalnessFactor=metal;', normal_fragment_maps: 'normal=bumpy(normal,H,.035);',
    opaque_fragment: glass ? 'float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),2.5);diffuseColor.a=min(1.,al+fr*.55);outgoingLight+=diffuseColor.rgb*fr*.6;\n#include <opaque_fragment>' : 'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);outgoingLight+=diffuseColor.rgb*fr*.25;\n#include <opaque_fragment>',
  })
}
function waterMat(look, index, polar) {
  const [a, b] = LOOKS[look].water
  return patch(new THREE.MeshStandardMaterial({ color: a, transparent: true, side: THREE.DoubleSide, roughness: .1, envMapIntensity: 1.1, depthWrite: false }), 'attribute vec4 q;varying vec4 vQ;', 'vQ=q;', 'varying vec4 vQ;float H,foam;', {
    color_fragment: `float x=vQ.x,s=vQ.y-t*${polar ? '15.' : '11.'},e=abs(x)/${polar ? '30.' : '1.6'};vec4 n1=texture2D(detail,vec2(x*.3,s*.1)),n2=texture2D(detail,vec2(x*.62+.4,s*.17+.2)),st=texture2D(detail,vec2(x*.34+.17,s*.017));
      float lace=n1.b*(.35+n2.r*.9)+n2.b*.45,streak=smoothstep(.56,.78,st.a);foam=smoothstep(.5,.98,lace*(.65+n2.r*.6))*.8+streak*.3;${polar ? '' : 'foam+=smoothstep(.82,1.04,e+n1.r*.3-.1)*.75;'}
      for(int i=0;i<6;i++){vec4 w=wake[i];if(abs(w.x-${polar ? '5.' : index.toFixed(1)})<.5){float d=w.y-vQ.z;float dx=abs(x-w.z);if(d>-.8&&d<13.){float sp=.22+max(d,0.)*.075;foam+=(smoothstep(.34,.0,abs(dx-sp))*1.1+smoothstep(sp,.0,dx)*(.35+.9*n1.b))*smoothstep(13.,1.,d)*smoothstep(-.8,.3,d)*w.w;}}}
      foam=clamp(foam,0.,1.);vec3 c=mix(diffuseColor.rgb*(.72+.5*n1.r),${glsl(b)},n2.r*n2.r*.65);diffuseColor.rgb=mix(c,vec3(.97,1.,1.),foam);diffuseColor.a=mix(.62,.97,foam);H=n1.r*.7+n2.r*.6+foam*.35;`,
    roughnessmap_fragment: 'float roughnessFactor=mix(.07,.7,foam);', normal_fragment_maps: 'normal=bumpy(normal,H,.075);',
    opaque_fragment: `float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);diffuseColor.a=min(1.,diffuseColor.a+fr*.3);outgoingLight+=diffuseColor.rgb*.1+${glsl(a)}*.2*(1.-foam);\n#include <opaque_fragment>`,
  })
}

// ───────── 天空、海 ─────────
function skyDome(L, look) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { t: U.t, detail: U.detail, sd: { value: V(...L.sun[2]).normalize() } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float t;uniform sampler2D detail;uniform vec3 sd;void main(){vec3 n=normalize(d);float h=n.y;vec3 c=mix(${glsl(L.low)},${glsl(L.mid)},smoothstep(-.02,.24,h));c=mix(c,${glsl(L.up)},smoothstep(.16,.8,h));float s=max(0.,dot(n,sd));
      ${look === 'ocean' ? `vec2 p=n.xz/(abs(h)+.35);float a=texture2D(detail,p*.22+t*.012).b*texture2D(detail,p*.31-t*.017).b;c+=vec3(.5,.9,.8)*a*smoothstep(.1,.8,h)*1.6;float ang=atan(n.z,n.x);float ray=textureLod(detail,vec2(ang*.4775+t*.006,.3),1.).r*textureLod(detail,vec2(ang*1.2732-t*.01,.7),1.).r;c+=vec3(.35,.75,.7)*smoothstep(.22,.5,ray)*smoothstep(-.35,.75,h)*.8;`
    : `vec2 p=n.xz/(max(h,0.)+.12);float a=texture2D(detail,p*.07+t*.0011).r,b=texture2D(detail,p*.19+t*.002).r,q=a*.72+b*.34;float dn=texture2D(detail,(p+sd.xz*.5)*.07+t*.0011).r;float cl=smoothstep(.5,.72,q)*smoothstep(.015,.16,h);vec3 cc=mix(${glsl(L.cloud)},${glsl(L.cloud)}*mix(vec3(1.),${glsl(L.mid)},.55),clamp((dn-a)*4.+.4,0.,1.));c=mix(c,cc,cl*.92);`}
      c+=${glsl(L.sun[0])}*(pow(s,90.)*.5+pow(s,8.)*.16+smoothstep(.9992,.9996,s)*3.);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })); m.renderOrder = -10; m.frustumCulled = false; return m
}
function seaPlane(L) {
  const [a, b, c] = L.sea, m = new THREE.Mesh(new THREE.CircleGeometry(1700, 48).rotateX(-PI / 2), new THREE.ShaderMaterial({ uniforms: { t: U.t, detail: U.detail, sd: { value: V(...L.sun[2]).normalize() } }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w;uniform float t;uniform sampler2D detail;uniform vec3 sd;void main(){vec3 e=w-cameraPosition;float d=length(e);e/=d;vec4 n1=texture2D(detail,w.xz*.012+t*.006),n2=texture2D(detail,w.xz*.031-t*.011),n3=texture2D(detail,w.xz*.0021);float k=1./(1.+d*.006);vec3 n=normalize(vec3((n1.r-.5)*.9*k+(n2.r-.5)*.5*k,1.,(n1.a-.5)*.4*k+(n2.g-.5)*.4*k));float fr=pow(1.-max(0.,dot(-e,n)),4.);
      vec3 col=mix(${glsl(a)}*(.6+.7*n3.r),${glsl(b)},fr*.85+n1.r*.12);col=mix(col,${glsl(c)},smoothstep(.55,.95,n1.b*n2.r*1.7)*.4*k*1.4);vec3 r=reflect(e,n);col+=${glsl(L.sun[0])}*(min(.55,pow(max(0.,dot(r,sd)),130.)*k*1.6)+.16*pow(max(0.,dot(r,sd)),9.));col=mix(col,${glsl(L.fog[0])},smoothstep(250.,1500.,d));gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>\n}` })); return m
}

// ───────── 造景零件 ─────────
const rock = (c = '#8b8078', d = 4, b = .22) => part(G.ico(d), c, 1, { bump: b })
function isle(top, stone, R) { // 浮空島：上平下尖
  const g = new THREE.IcosahedronGeometry(1, 5), a = g.attributes.position; for (let i = 0; i < a.count; i++) { let x = a.getX(i), y = a.getY(i), z = a.getZ(i); const f = 1 + .16 * sin(x * 4 + R) * cos(z * 5) + .08 * sin(x * 11 + z * 9), taper = y < 0 ? 1 + y * .62 : 1; a.setXYZ(i, x * f * taper, y > 0 ? y * .16 * f : y * (1.15 + .3 * sin(x * 6 + z * 7)), z * f * taper) } g.computeVertexNormals(); return part(g, (p, n) => n.y > .55 && p.y > -.1 ? top : stone, 1)
}
function palm(h = 7, warm) { const o = [], P = t => [.16 * h * t * t, h * t, .04 * h * t]; for (let i = 0; i < 5; i++) o.push(stick(P(i / 5), P((i + 1) / 5), .3 - i * .03, .33 - i * .03, i % 2 ? '#8a6040' : '#a0734c', 3)); const T = P(1)
  for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, g = new THREE.PlaneGeometry(.95, 4.4, 2, 7).translate(0, 2.2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 4.4, x = p.getX(i) * sin(PI * min(1, y * .95 + .08)) ** .7; p.setXYZ(i, x, y * 3.6, 2.5 * y * y + abs(x) * .5) } g.computeVertexNormals(); const back = g.clone(); back.index.array.reverse(); const nn = back.attributes.normal; for (let i = 0; i < nn.count * 3; i++) nn.array[i] *= -1; for (const f of [g, back]) o.push(part(f, warm ? '#6d8f3a' : '#3fae4a', 2, { p: T, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(1.05, a, 0, 'YXZ')) })) }
  for (let k = 0; k < 4; k++) o.push(part(G.ball(8, 6), '#6b3f22', 3, { p: [T[0] + cos(k * 1.6) * .3, T[1] - .25, T[2] + sin(k * 1.6) * .3], s: .24 })); return merge(o) }
const bush = (c, n = 9) => { const R = rng(c.length + n), o = []; for (let i = 0; i < n; i++) o.push(part(G.ico(1), (p, q) => blend(c, '#e8ff9a', q.y * .35), 2, { p: [R(-1.1, 1.1), R(0, .8), R(-1.1, 1.1)], s: R(.45, .85), bump: .16 })); return merge(o) }
const puff = (n = 7, a = '#ffffff', b = '#c3d9f2') => { const R = rng(n * 7), o = []; for (let i = 0; i < n; i++) o.push(part(G.ico(2), (p, q) => blend(b, a, q.y * .55 + .55), 6, { p: [(i - (n - 1) / 2) * .75, R(-.1, .25), R(-.45, .45)], s: [R(.6, 1) * (1.15 - abs(i - (n - 1) / 2) / n), R(.5, .8), R(.55, .85)], bump: .1 })); return merge(o) }
function lolly(a, b, deep = 30) { const o = [stick([0, -deep, 0], [0, 0, 0], .28, .28, stripeY('#ffffff', a, 1.6), 0), part(G.ball(30, 20), (p) => { const r = hypot(p.x, p.y), t = atan2(p.y, p.x) / TAU * 3 + r * .75; return ((t % 1) + 1) % 1 < .5 ? a : b }, 0, { p: [0, 2.6, 0], s: [2.9, 2.9, .75] }), part(G.ring(2.9, .24, 8, 40), '#ffffff', 5, { p: [0, 2.6, 0] })]; return merge(o) }
function balloon(a, b) { const o = [part(G.ball(28, 18), p => floor((atan2(p.z, p.x) / TAU + 1) * 12) % 2 ? a : b, 7, { p: [0, 7, 0], s: [4, 4.6, 4] }), part(G.tube(.9, .75, 1.1, 14), '#a8713c', 3, { p: [0, .3, 0] }), part(G.ring(.92, .12, 6, 20), '#7a4d26', 3, { p: [0, .85, 0], r: [PI / 2, 0, 0] })]; for (let k = 0; k < 6; k++) { const t = k / 6 * TAU; o.push(stick([cos(t) * .85, .8, sin(t) * .85], [cos(t) * 2.2, 3.4, sin(t) * 2.2], .04, .04, '#f7ead2')) } return merge(o) }
function cake() { const o = [], T = [['#ffd3e0', 7, 0, 3], ['#fff3dc', 5.4, 3, 2.6], ['#b9f0dc', 3.8, 5.6, 2.4]]; for (const [c, r, y, h] of T) { o.push(part(G.tube(r, r, h, 40), c, 5, { p: [0, y + h / 2, 0] })); for (let k = 0; k < r * 5; k++) { const a = k / (r * 5) * TAU, d = .5 + .35 * sin(k * 2.7); o.push(part(G.ball(10, 7), '#ffffff', 0, { p: [cos(a) * r, y + h - d * .35, sin(a) * r], s: [.55, .5 + d, .4], r: [0, -a, 0] })) } } for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; o.push(part(G.ball(14, 10), '#e8202e', 0, { p: [cos(a) * 2.8, 8.4, sin(a) * 2.8], s: .55 })) } o.push(part(G.ball(18, 12), '#e8202e', 0, { p: [0, 9, 0], s: 1.15 }), stick([0, 9.8, 0], [.5, 11.4, 0], .07, .05, '#4f9a3c')); return merge(o) }
function rainbow() { const cs = ['#ff4f5e', '#ff9a3c', '#ffd93c', '#4fd07a', '#3fa8ff', '#9a6bff'], o = cs.map((c, i) => part(G.ring(15 - i * .85, .46, 10, 56, PI), c, 0)); for (const s of [-1, 1]) o.push(puff(5).applyMatrix4(new THREE.Matrix4().compose(V(s * 13, -.6, 0), new THREE.Quaternion(), V(3.4, 2.6, 3)))); return merge(o) }
function lighthouse() { const o = [part(G.tube(3.4, 2.2, 20, 28, 10), p => floor((p.y + 40) / 3.4) % 2 ? '#f8f1e6' : '#d8433b', 10, { p: [0, 10, 0] }), part(G.tube(3, 3, .5, 28), '#5a4a50', 4, { p: [0, 20.2, 0] }), part(G.tube(1.5, 1.5, 2.6, 16), '#ffe9a0', 9, { p: [0, 21.8, 0] }), part(G.cone(2.3, 2.2, 24), '#c23a35', 0, { p: [0, 24.2, 0] }), part(G.ring(2.9, .08, 6, 30), '#f0d9a8', 4, { p: [0, 21.4, 0], r: [PI / 2, 0, 0] })]; for (let k = 0; k < 14; k++) o.push(stick([cos(k * .449) * 2.9, 20.4, sin(k * .449) * 2.9], [cos(k * .449) * 2.9, 21.4, sin(k * .449) * 2.9], .05, .05, '#f0d9a8', 4)); return merge(o) }
function lantern() { const o = [stick([0, -26, 0], [0, 3, 0], .2, .16, '#5e3b2c', 3), stick([0, 2.6, 0], [1.6, 3, 0], .09, .07, '#5e3b2c', 3), part(G.ball(18, 12), '#ff9d4a', 9, { p: [1.6, 2, 0], s: [.62, .75, .62] })]; for (const y of [1.3, 2.7]) o.push(part(G.tube(.3, .3, .16, 12), '#3a2430', 0, { p: [1.6, y, 0] })); return merge(o) }
function boat() { const o = [part(G.ball(26, 12), p => p.y > .02 ? '#7a4a2c' : '#c94f42', 3, { s: [1.5, 1.1, 4.2] }), part(G.box(2.4, .16, 6.4), '#a87345', 3, { p: [0, .35, 0] }), stick([0, .3, 0], [0, 8.4, 0], .13, .08, '#6b432b', 3)]; const g = new THREE.PlaneGeometry(4.6, 6, 8, 8), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setXYZ(i, 0, y, x * (1 - (y + 3) / 8.5) + .6); a.setX(i, .75 * sin((x / 4.6 + .5) * PI)) } g.computeVertexNormals(); const b = g.clone(); b.index.array.reverse(); for (const f of [g, b]) o.push(part(f, p => floor((p.y + 20) / 1.1) % 2 ? '#fff1da' : '#ff8a5c', 7, { p: [0, 4.6, 0] })); return merge(o) }
function temple() { const o = [part(G.tube(6.6, 7, 1, 40), '#e6dcc8', 10, { p: [0, .3, 0] }), part(G.tube(6, 6, .5, 40), '#fff6e6', 10, { p: [0, 1, 0] })]; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, x = cos(a) * 5, z = sin(a) * 5; o.push(part(G.tube(.52, .44, 6.4, 14, 4), '#f6efe0', 10, { p: [x, 4.4, z] }), part(G.tube(.7, .7, .3, 14), '#ffce6a', 4, { p: [x, 7.7, z] }), part(G.tube(.7, .6, .3, 14), '#ffce6a', 4, { p: [x, 1.4, z] })) } o.push(part(G.tube(6, 6, .7, 40), '#fff6e6', 10, { p: [0, 8.2, 0] }), part(new THREE.SphereGeometry(5.3, 32, 14, 0, TAU, 0, PI / 2), '#5a8fe0', 0, { p: [0, 8.5, 0] }), part(G.ball(12, 9), '#ffce6a', 4, { p: [0, 14.1, 0], s: .7 })); return merge(o) }
function ruin() { const R = rng(4), o = []; for (let k = 0; k < 9; k++) o.push(part(G.box(1.7, 1.15, 1.6), '#b9b2a2', 10, { p: [R(-2.6, 2.6), .5 + (k > 5 ? 1.1 : 0), R(-1.6, 1.6)], r: [R(-.08, .08), R(-.4, .4), R(-.08, .08)] })); for (const x of [-2.4, 2.4]) for (let y = 0; y < 5; y++) o.push(part(G.box(1.25, 1.1, 1.25), y > 3 ? '#cfc7b4' : '#b9b2a2', 10, { p: [x + R(-.06, .06), .5 + y * 1.1, 0], r: [0, R(-.08, .08), 0] })); o.push(part(G.box(6.4, 1, 1.5), '#cfc7b4', 10, { p: [0, 6, 0] }), bush('#4f9a3c', 5).applyMatrix4(new THREE.Matrix4().makeTranslation(-2.4, 6.6, 0)), bush('#5aa843', 6).applyMatrix4(new THREE.Matrix4().makeTranslation(2.9, .5, 1))); return merge(o) }
function coral(c, seed) { const R = rng(seed), o = []; const grow = (p, d, l, r, n) => { const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]; o.push(stick(p, q, r, r * .74, c, 8), part(G.ball(8, 6), C(c).lerp(C('#fff'), .3).getStyle(), 8, { p: q, s: r * .95 })); if (n) for (let k = 0; k < 3; k++) grow(q, unit([d[0] + R(-.8, .8), d[1] + R(-.1, .5), d[2] + R(-.8, .8)]), l * .74, r * .72, n - 1) }; grow([0, 0, 0], [0, 1, 0], 2.2, .5, 2); return merge(o) }
const kelp = () => { const o = []; for (let k = 0; k < 5; k++) { const g = new THREE.PlaneGeometry(.8, 16, 1, 12).translate(0, 8, 0), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); a.setXYZ(i, a.getX(i) * (1 - y / 19) + sin(y * .5 + k) * .6, y, cos(y * .4 + k * 2) * .6) } g.computeVertexNormals(); const b = g.clone(); b.index.array.reverse(); for (const f of [g, b]) o.push(part(f, p => blend('#1c6b3a', '#9fe05a', p.y / 16), 2, { p: [cos(k * 1.3) * 1.2, 0, sin(k * 1.3) * 1.2], r: [0, k * 1.2, 0] })) } return merge(o) }
const fish = (a, b) => merge([part(G.ball(14, 10), p => (sin(p.z * 5) > .2 ? a : b), 0, { s: [.32, .55, 1] }), part(G.cone(.5, .7, 4), a, 0, { p: [0, 0, 1.15], r: [-PI / 2, 0, 0], s: [.25, 1, 1] }), part(G.cone(.25, .5, 4), b, 0, { p: [0, .6, 0], s: [.2, 1, 1] }), ...[-1, 1].map(s => part(G.ball(8, 6), '#14202a', 0, { p: [s * .24, .14, -.62], s: .09 }))])
function whale() { const g = new THREE.SphereGeometry(1, 40, 24), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), t = max(0, z); a.setXYZ(i, x * (1 - t * .72), y * (1 - t * .75) + t * t * .3, z * 2.5) } g.computeVertexNormals(); const o = [part(g, (p, n) => p.y < -.22 ? (sin(p.x * 26) > .35 ? '#b9d3df' : '#e6f2f6') : '#3f6f94', 5, { s: 9 })]; for (const s of [-1, 1]) o.push(part(G.ball(18, 10), '#365f80', 5, { p: [s * 9.5, -3, -6], s: [5.4, .5, 2.1], r: [0, s * -.5, s * -.35] }), part(G.ball(16, 10), '#365f80', 5, { p: [s * 3.6, 3.2, 23.6], s: [3.7, .45, 1.9], r: [0, s * .55, 0] }), part(G.ball(10, 8), '#10181f', 0, { p: [s * 7.4, -1.2, -13.6], s: .5 })); return merge(o) }

// ───────── 組裝一個關卡的場景 ─────────
let props
const PROPS = {
  rockA: () => rock('#8d8178', 4, .2), rockB: () => rock('#a08c7a', 4, .28), redRock: () => rock('#a3604a', 4, .22), isleG: () => isle('#7fb84a', '#8d7a68', 3), isleC: () => isle('#fff0f6', '#f2a8c4', 5), isleW: () => isle('#a9cf5e', '#cfc2ae', 8),
  palm: () => palm(7.5), palmW: () => palm(9, 1), bush: () => bush('#4f9f3c'), bushP: () => bush('#ff9ac0', 8), bushM: () => bush('#7fe0c0', 8), cloudA: () => puff(7), cloudB: () => puff(4), cloudF: () => puff(4), cloudP: () => puff(6, '#ffe6f0', '#f7a8c6'), cloudS: () => puff(7, '#ffd9b8', '#b0608a'),
  lollyA: () => lolly('#ff4f8a', '#fff4f8'), lollyB: () => lolly('#3fb8ff', '#fffbe8'), lollyC: () => lolly('#9a6bff', '#ffe9ff'), lollyD: () => lolly('#ff4f8a', '#fff4f8', 1.5), lollyE: () => lolly('#3fb8ff', '#fffbe8', 1.5), balloonA: () => balloon('#ff5a5f', '#fff3df'), balloonB: () => balloon('#3f8fff', '#ffe27a'), cake, rainbow, lighthouse, lantern, boat, temple, ruin,
  coralA: () => coral('#ff6f7f', 3), coralB: () => coral('#ffb03c', 9), coralC: () => coral('#b06bff', 14), kelp, fishA: () => fish('#ff9a2f', '#fff3e0'), fishB: () => fish('#3f7bff', '#ffe14a'), fishC: () => fish('#ff5f9a', '#ffd9ea'), whale,
}
/** 建場景。回傳 { scene, update(dt, camera), dispose } */
export function makeWorld(T, renderer, cuts = []) {
  U.detail.value ??= detailTexture(); props ??= {}
  const look = T.look, L = LOOKS[look], scene = new THREE.Scene(), R = rng(T.seed + 99), junk = [], keep = o => (junk.push(o), o), M4 = new THREE.Matrix4(), ticks = [], near = [], broken = cuts.map(() => [])
  scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2]); const dome = skyDome(L, look); keep(dome.geometry); keep(dome.material); scene.add(dome)
  { const e = new THREE.Scene(), gen = new THREE.PMREMGenerator(renderer); e.add(dome.clone()); const rt = keep(gen.fromScene(e, .015, 1, 2500)); scene.environment = rt.texture; gen.dispose() }
  const sun = new THREE.DirectionalLight(L.sun[0], L.sun[1]); sun.position.set(...L.sun[2]).multiplyScalar(60); scene.add(sun, sun.target, new THREE.HemisphereLight(L.hemi[0], L.hemi[1], L.hemi[2] * .55)); scene.environmentIntensity = .62
  if (L.sea) { const s = seaPlane(L); keep(s.geometry); keep(s.material); scene.add(s); ticks.push(c => { s.position.x = c.x; s.position.z = c.z }) }
  const pm = keep(propMat()), P = profile(look), wm = COLORS.map((_, k) => keep(waterMat(look, k))), lm = COLORS.map(c => keep(laneMat(look, c[1])))

  // 水道：分段成塊，看不到的不畫；斷橋的缺口留空
  const wet = look === 'sunset' ? [-1.8, -1.45, -.8, 0, .8, 1.45, 1.8] : [-1.62, -1.3, -.75, 0, .75, 1.3, 1.62], strips = [[P.inner, 0], ...P.rims.map(r => [r, 1]), [P.outer, 2]], waterStrip = [[wet.map(x => [x, max(bed(look, x) + .03, .15)]), 0]]
  for (let k = 0; k < LANES; k++) {
    const l = T.lanes[k], n = l.P.length; let run = []
    const flush = () => { if (run.length < 2) { run = []; return } const cut = frame(T, k, run[0]); for (const [st, m, o] of [[strips, lm[k], 0], [waterStrip, wm[k], 2]]) { const x = new THREE.Mesh(keep(sweep(T, k, run, st, look)), m); x.renderOrder = o; x.userData.u = [run[0], run.at(-1)]; near.push(x); cuts.forEach((c, i) => c.k === k && run[0] >= c.a - .01 && run.at(-1) <= c.b + .01 && broken[i].push(x)); if (!o) x.receiveShadow = true; scene.add(x) } run = [run.at(-1)] }
    for (let u = 0; u < n - 1;) {
      if (l.tag[floor(u)] === 'gap') { flush(); run = []; while (l.tag[floor(u)] === 'gap') u++; continue }
      run.push(u); if (run.length > 26 || cuts.some(c => c.k === k && (u === c.a || u === c.b))) flush(); const bend = hypot(l.kn[floor(u)], l.kr[floor(u)]); const go = bend > .12 ? .8 : bend > .05 ? 1.5 : 2.8, stop = cuts.flatMap(c => c.k === k ? [c.a, c.b] : []).find(q => q > u && q < u + go); u = stop ?? u + go
    }
    run.push(n - 1.001); flush()
  }
  // 漩渦碗與入口
  const B = T.bowl, bowlG = [], prof = Array.from({ length: 26 }, (_, i) => { const r = 3.4 + (B.R0 + 4.2 - 3.4) * i / 25; return [r, B.y(r)] }), lathe = pts => { const pos = [], nor = [], q = [], idx = [], N = 96; pts.forEach(([r, y], j) => { const a = pts[max(0, j - 1)], b = pts[min(pts.length - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy); for (let i = 0; i <= N; i++) { const t = i / N * TAU, c = cos(t), s = sin(t); pos.push(B.hub[0] + c * r, B.hub[1] + y, B.hub[2] + s * r); nor.push(-dy / l * c, dx / l, -dy / l * s); q.push(r - B.R0, 0, t / TAU, 0) } }); for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); return keep(g) }
  const bowlM = keep(patch(new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide, envMapIntensity: .55 }), 'attribute vec4 q;varying vec4 vQ;varying vec3 vL;', 'vQ=q;vL=position;', 'varying vec4 vQ;varying vec3 vL;float H;', { color_fragment: `float r=vQ.x+${B.R0.toFixed(1)},a=atan(vL.z-(${B.hub[2].toFixed(2)}),vL.x-(${B.hub[0].toFixed(2)}))/6.2832;float k=floor(fract(a*2.+r*.035)*5.);vec3 cs[5]=vec3[5](${COLORS.map(c => glsl(c[1])).join()});vec4 d=texture2D(detail,vec2(a*14.,r*.09));float ed=abs(fract(fract(a*2.+r*.035)*5.)-.5);vec3 c=mix(cs[int(k)],vec3(.98),.06+.5*step(.43,ed));float ring=smoothstep(.12,.06,abs(fract(r/4.)*4.-2.));c*=(1.-.35*ring)*(.86+.3*d.r);c=pow(c,vec3(1.35));H=-ring;diffuseColor.rgb=c;`, roughnessmap_fragment: 'float roughnessFactor=.24;', normal_fragment_maps: 'normal=bumpy(normal,H,.04);' }))
  const bowl = new THREE.Mesh(lathe(prof), bowlM); bowl.receiveShadow = true; scene.add(bowl)
  const bw = keep(patch(new THREE.MeshStandardMaterial({ color: L.water[0], transparent: true, side: THREE.DoubleSide, envMapIntensity: .45, depthWrite: false }), 'attribute vec4 q;varying vec4 vQ;varying vec3 vL;', 'vQ=q;vL=position;', 'varying vec4 vQ;varying vec3 vL;float H,foam;', { color_fragment: `vec2 v=vL.xz-vec2(${B.hub[0].toFixed(2)},${B.hub[2].toFixed(2)});float r=length(v),a=atan(v.y,v.x)/6.2832,s=a*6.-t*(.16+1.6/(r+3.))+7./(r*.12+1.);vec4 n1=texture2D(detail,vec2(r*.15,s*2.)),n2=texture2D(detail,vec2(r*.24+.3,s*4.+.4));foam=smoothstep(.62,1.,n1.b*(.4+n2.r)+n2.b*.4)*.8+smoothstep(.66,.88,texture2D(detail,vec2(r*.16,s*.5)).a)*.5+smoothstep(9.,3.,r)*.8+smoothstep(24.5,27.5,r)*.5;foam=clamp(foam,0.,1.);diffuseColor.rgb=mix(mix(diffuseColor.rgb,${glsl(L.water[1])},n2.r*n2.r*.3),vec3(.97,1.,1.),foam);diffuseColor.a=mix(.2,.94,foam);H=n1.r+foam*.4;`, roughnessmap_fragment: 'float roughnessFactor=mix(.07,.7,foam);', normal_fragment_maps: 'normal=bumpy(normal,H,.09);' }))
  const pool = new THREE.Mesh(lathe(prof.slice(0, 23).map(([r, y]) => [r, y + .14])), bw); pool.renderOrder = 2; scene.add(pool)
  { const rows = 16, cols = 13, pos = [], q = [], idx = [], E = LANES.valueOf(), ends = T.lanes.map((_, k) => frame({ ...T, end: 1e9 }, k, T.end - 1.01)), mid = ends[2]
    for (let j = 0; j <= rows; j++) { const w = j / rows * 26, F = frame(T, BOWL, T.end + w), e = smooth(w / 26), half = 16.5 * (1 - e) + 4.6 * e; for (let i = 0; i < cols; i++) { const x = (i / (cols - 1) * 2 - 1) * half, a = add(add(add(mid.p, mid.f, w), mid.r, x), [0, 1, 0], -.12 + 1.1 * (abs(x) / half) ** 8), b = add(add(F.p, F.r, x), F.n, -.02); pos.push(...mix(a, b, e)); q.push(x * .4, w, T.end + w, 0) } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + cols; idx.push(a, a + 1, b, a + 1, b + 1, b) } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); g.computeVertexNormals(); const f = new THREE.Mesh(g, keep(laneMat(look === 'ocean' ? 'candy' : look, '#ffffff'))); scene.add(f); const h = g.clone(); h.translate(0, .12, 0); keep(h); const w = new THREE.Mesh(h, keep(waterMat(look, 9))); w.renderOrder = 2; scene.add(w) }

  // 找空位：離所有水道都夠遠才放
  const grid = new Map(), cell = 12, key = (x, z) => floor(x / cell) + ',' + floor(z / cell); T.lanes.forEach(l => { for (let i = 0; i < l.P.length; i += 4) { const p = l.P[i], k = key(p[0], p[2]); grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]) } }); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, p = [B.hub[0] + cos(a) * B.R0, B.hub[1], B.hub[2] + sin(a) * B.R0], k = key(p[0], p[2]); grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]) }
  const clear = (p, r, up = r, down = r) => { const n = Math.ceil((r + 2) / cell); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of grid.get(floor(p[0] / cell) + i + ',' + (floor(p[2] / cell) + j)) || []) if (hypot(q[0] - p[0], q[2] - p[2]) < r + 3.5 && q[1] > p[1] - down - 3 && q[1] < p[1] + up + 5) return false; return true }
  const CH = 15, lots = Array.from({ length: CH }, () => ({})), put = (name, u, p, s = 1, ry = 0, tilt = 0) => { const c = min(CH - 1, floor(u / T.length * CH)); (lots[c][name] ??= []).push(M4.clone().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, 0, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s))) }
  const beside = (u, side, gap, y = 0) => { const i = min(floor(u), T.end - 1), F = T.lanes[2].F[i], r = unit(cross(F, [0, 1, 0])), e = side < 0 ? 0 : 4, o = T.lanes[e].P[i]; return add(add(o, r, side * gap), [0, 1, 0], y) }
  const pick = a => a[floor(R(a.length))]
  /** 沿賽道每隔 gap 放一個，試幾次找得到空位才放 */
  const strew = (names, gap, near, far, y, size, o = {}) => { for (let u = o.from || 12; u < T.length; u += R(gap * .7, gap * 1.3)) for (let k = 0; k < 4; k++) { const p = beside(u, R() < .5 ? -1 : 1, R(near, far), R(...y)), s = R(...size); if (!clear(p, (o.r ?? 1) * s, (o.up ?? o.r ?? 1) * s, (o.down ?? o.r ?? 1) * s)) continue; const n = pick(names); put(n, u, p, o.s ? o.s(s) : s, o.face ? atan2(p[0] - beside(u, 1, -14)[0], p[2] - beside(u, 1, -14)[2]) + (o.turn || 0) : R(TAU)); o.after?.(p, s, u); break } }
  const island = (name, gap, near, far, y, size, deco, dy = .16) => strew([name], gap, near, far, y, size, { r: 1, up: .9, down: 1.5, after: (p, s, u) => { for (const [names, n, a, b, ds] of deco) for (let i = 0; i < n; i++) { const t = R(TAU), d = sqrt(R()) * .72 * s, q = R(...ds); put(pick(names), u, [p[0] + cos(t) * d, p[1] + s * dy * sqrt(max(0, 1 - (d / s) ** 2)) + (a || 0), p[2] + sin(t) * d], q, R(TAU)) } } })
  // 支柱：從水道底部往下，碰到別條水道就不放
  const poles = COLORS.map(() => []), hoops = [], ground = look === 'sky' || look === 'ocean' ? null : 0
  for (let k = 0; k < LANES; k++) for (let u = 16 + k * 7; u < T.end - 8; u += 31) { const F = frame(T, k, u); if (F.n[1] < .82 || T.lanes[k].tag[floor(u)] || hypot(F.p[0] - B.hub[0], F.p[2] - B.hub[2]) < B.R0 + 6) continue; const top = add(F.p, F.n, -.3); let low = ground === null ? top[1] - (look === 'sky' ? 34 : 40) : ground; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get(floor(top[0] / cell) + i + ',' + (floor(top[2] / cell) + j)) || []) if (q[1] < top[1] - 2 && hypot(q[0] - top[0], q[2] - top[2]) < 4.6) low = max(low, q[1] + 99); if (low > top[1] - 3) { for (const s of [-1]) hoops.push([k, u]); continue } poles[k].push([top, low]) }
  const unitPole = keep(G.tube(1, 1, 1, 12)); poles.forEach((list, k) => { if (!list.length) return; const g = keep(part(unitPole, '#ffffff', look === 'sunset' ? 3 : look === 'sky' ? 4 : look === 'ocean' ? 8 : 0)), m = keep(propMat({ color: { candy: '#ffffff', sunset: '#8a5a3c', sky: '#ffd27a', ocean: '#5aa7b0' }[look] })); const im = new THREE.InstancedMesh(g, m, list.length); list.forEach(([a, low], i) => im.setMatrixAt(i, M4.compose(V(a[0], (a[1] + low) / 2, a[2]), new THREE.Quaternion(), V(.34, a[1] - low, .34)))); im.frustumCulled = false; scene.add(im); if (look === 'candy') { const rings = new THREE.InstancedMesh(keep(part(G.tube(1.06, 1.06, 1, 12), COLORS[k][1], 0)), pm, list.length * 9); let n = 0; for (const [a, low] of list) for (let y = 0; y < 9; y++) { const h = a[1] - 2 - y * 4.6; rings.setMatrixAt(n++, M4.compose(V(a[0], h > low ? h : -999, a[2]), new THREE.Quaternion(), V(.35, 2.2, .35))) } rings.frustumCulled = false; scene.add(rings) } })

  if (look === 'candy') {
    island('isleC', 62, 16, 60, [-16, 6], [9, 17], [[['lollyD', 'lollyE'], 3, 1, 0, [.8, 1.5]], [['bushP', 'bushM'], 6, .1, 0, [1, 2]]]); strew(['cake'], 150, 26, 62, [-20, -4], [1.1, 1.9], { r: 7.5, up: 11, down: 3 }); strew(['lollyA', 'lollyB', 'lollyC'], 26, 5, 34, [-6, 3], [.8, 1.7], { r: 3, up: 6, down: 30 })
    strew(['cloudA', 'cloudB', 'cloudP'], 15, 14, 120, [-26, 30], [3.5, 10], { r: 2.6, s: s => [s, s * .8, s * .9] }); strew(['balloonA', 'balloonB'], 70, 14, 80, [0, 26], [1, 1.9], { r: 5, up: 12 })
    for (const s of T.sections) if (s.type === 'flow') put('rainbow', s.from + 20, add(frame(T, 2, s.from + 26).p, [0, 1, 0], 1.5), [1.42, 1.25, 1], -atan2(frame(T, 2, s.from + 26).f[0], -frame(T, 2, s.from + 26).f[2]))
  }
  if (look === 'sunset') {
    strew(['redRock', 'rockB'], 24, 16, 90, [-40, -6], [7, 16], { r: 1.15, up: 1.6, down: 2.2, s: s => [s, s * R(1.3, 2.2), s], after: (p, s, u) => { if (R() < .6) for (let i = 0; i < 3; i++) put(pick(['palmW', 'bush', 'palmW']), u, [p[0] + R(-.3, .3) * s, p[1] + s * 1.45, p[2] + R(-.3, .3) * s], R(.7, 1.3), R(TAU)) } })
    island('isleG', 66, 18, 60, [-22, 2], [9, 16], [[['palmW'], 5, 0, 0, [.8, 1.3]], [['bush'], 7, .1, 0, [.8, 1.6]], [['ruin'], 1, 0, 0, [.8, 1.1]]]); strew(['lighthouse'], 210, 24, 50, [-24, -8], [1, 1.4], { r: 4, up: 26, down: 4, after: (p, s, u) => put('rockB', u, [p[0], p[1] - 5 * s, p[2]], [7 * s, 8 * s, 7 * s], R(TAU)) })
    strew(['lantern'], 19, 4.5, 12, [-2, 1], [.9, 1.3], { r: 2.4, up: 4, down: 26 }); strew(['cloudS'], 26, 40, 150, [-20, 40], [6, 14], { r: 2.6, s: s => [s * 1.4, s * .5, s] })
    for (let i = 0; i < 26; i++) { const p = beside(R(T.length), R() < .5 ? -1 : 1, R(20, 220)); put('boat', i * 50, [p[0], .4, p[2]], R(1.4, 3.4), R(TAU)) }
  }
  if (look === 'sky') {
    island('isleW', 44, 15, 70, [-20, 8], [9, 18], [[['temple'], 1, 0, 0, [.8, 1.1]], [['bush', 'bushP', 'bush'], 8, .1, 0, [.9, 1.8]]]); island('isleG', 70, 18, 80, [-14, 14], [6, 12], [[['ruin'], 1, 0, 0, [.8, 1.2]], [['bush'], 6, .1, 0, [.8, 1.7]], [['palm'], 2, 0, 0, [.7, 1]]])
    strew(['cloudA', 'cloudB'], 6, 12, 150, [-34, -8], [6, 17], { r: 2.4, up: .8, s: s => [s * 1.2, s * .75, s] }); strew(['cloudA', 'cloudB'], 26, 20, 120, [8, 50], [4, 11], { r: 2.6 }); strew(['balloonA', 'balloonB'], 90, 16, 80, [2, 26], [1, 2], { r: 5, up: 12 })
    for (let i = 0; i < 330; i++) { const p = beside(i / 330 * T.end, R() < .5 ? -1 : 1, R(-60, 260)), s = R(18, 40); put('cloudF', i / 330 * T.length, [p[0], p[1] - R(52, 74), p[2]], [s * 1.5, s * .6, s], R(TAU)) }
  }
  if (look === 'ocean') {
    strew(['rockA', 'rockB'], 15, 12, 70, [-46, -4], [6, 15], { r: 1.15, up: 1.8, down: 2.4, s: s => [s, s * R(1.3, 2.4), s], after: (p, s, u) => { for (let i = 0; i < 6; i++) { const t = R(TAU), d = R(.2, .8) * s; put(pick(['coralA', 'coralB', 'coralC', 'kelp', 'coralA', 'coralB']), u, [p[0] + cos(t) * d, p[1] + s * 1.75 * sqrt(max(.05, 1 - (d / s) ** 2)), p[2] + sin(t) * d], R(.8, 1.9), R(TAU)) } } })
    island('isleG', 80, 16, 50, [-18, 4], [7, 13], [[['ruin'], 1, 0, 0, [.8, 1.2]], [['coralA', 'coralB', 'coralC'], 9, 0, 0, [.7, 1.6]], [['kelp'], 3, 0, 0, [.6, 1]]]); strew(['whale'], 330, 24, 40, [2, 16], [.8, 1.15], { r: 22, up: 8, from: 150 })
  }
  lots.forEach((lot, c) => { for (const [name, list] of Object.entries(lot)) { const g = props[name] ??= PROPS[name]().scale(1, 1, 1), im = new THREE.InstancedMesh(g, pm, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); im.userData.u = [c * T.length / CH, (c + 1) * T.length / CH]; im.userData.small = /coral|kelp|bush|flower|gem|shell/i.test(name); near.push(im); scene.add(im) } })
  // 魚群繞著水道游
  if (look === 'ocean') { const kinds = ['fishA', 'fishB', 'fishC'].map(n => props[n] ??= PROPS[n]()), sets = kinds.map((g, j) => { const n = 130, im = new THREE.InstancedMesh(g, pm, n), seed = Array.from({ length: n }, (_, i) => ({ u: floor(i / 13) * 150 + R(-6, 6) + j * 50 + 30, a: floor(i / 13) % 2 ? 1 : -1, o: [R(-4, 4), R(-3, 3), R(-7, 7)], g: R(6, 15), s: R(.6, 1.1), p: R(9) })); im.frustumCulled = false; scene.add(im); return [im, seed] }); ticks.push((c, t, first) => { if (first) for (const [im, seed] of sets) { seed.forEach((f, i) => { const u = clamp(f.u + 26 * sin(t * .22 + floor(i / 13)), 5, T.end - 5), p = beside(u, f.a, f.g * .6 + 9, 1), dir = cos(t * .22 + floor(i / 13)) > 0 ? 0 : PI, F = T.lanes[2].F[floor(u)]; im.setMatrixAt(i, M4.compose(V(p[0] + f.o[0] * .7, p[1] + f.o[1] + sin(t * 1.4 + f.p) * .5, p[2] + f.o[2]), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), atan2(-F[0], -F[2]) + dir + sin(t * 9 + f.p) * .16), V(f.s, f.s, f.s))) }); im.instanceMatrix.needsUpdate = true } }) }
  return { scene, sun, broken, L, look, pm, clear, beside, keep, tick(cam, t, first = true) { for (const f of ticks) f(cam, t, first) },
    /** 只畫這位玩家附近的路段 */
    range(u, ahead = 400) { for (const o of near) o.visible = !o.userData.gone && o.userData.u[1] > u - 60 && o.userData.u[0] < u + (o.userData.small ? ahead * .55 : ahead) }, dispose() { for (const j of junk) j.dispose?.(); scene.traverse(o => o.isInstancedMesh && o.dispose()) } }
}
