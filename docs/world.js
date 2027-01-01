// 場景：水道、水面、天空、海與四個世界的造景。材質細節來自一張共用的紋理，四分割時才跑得動
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from './vendor/merge.js'
import { frame, onWall, bed, add, sub, len, mix, unit, cross, smooth, clamp, rng, mergeAt, curlAt, BOWL, HUB, PIPE, GAP } from './tracks.js'
import { COLORS } from './game.js'
import { PHOTO, ROCK } from './photo.js'
import { SEA, FLORA, makeLand, waterMaps, groundMat, rockMat, leafMat } from './land.js'
const { sin, cos, abs, min, max, floor, PI, hypot, sqrt, atan2 } = Math, TAU = PI * 2
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c)
const glsl = c => `vec3(${C(c).toArray().map(v => v.toFixed(4))})`
export const U = { t: { value: 0 }, detail: { value: null }, wake: { value: Array.from({ length: 6 }, () => new THREE.Vector4(-9, 0, 0, 0)) }, fogA: { value: C('#fff') }, sunDir: { value: V(0, 1, 0) }, orb: { value: V(0, 1, 0) }, wA: { value: null }, wB: { value: null }, pA: { value: null }, pB: { value: null },
  skyT: { value: Object.assign(new THREE.DataTexture(new Uint8Array([66, 92, 138, 255, 92, 118, 152, 255, 124, 140, 158, 255, 152, 152, 148, 255]), 1, 4), { magFilter: THREE.LinearFilter, needsUpdate: true }) }, // 先用一條漸層，實拍天空載好再換
   sky: { value: new THREE.Vector4(1, 0, 0, 0) }, air: { value: new THREE.Vector4(.001, 40, 0, 0) }, airSun: { value: C('#fff') }, hue: { value: [C('#fff'), C('#fff'), C('#fff')] }, lit: { value: C('#fff') }, hush: { value: 1 }, // sky：亮度、太陽方位、鮮豔度、遠方統一的亮霧佔多少；lit：白色的東西在這個世界有多亮；hush：毛的層次每格錯開一點，疊起來就看不出一層一層；air：濃度、霧層厚度、霧層高度、是不是水底
  ssC: { value: null }, ssZ: { value: null }, ssP: { value: new THREE.Matrix4() }, ssE: { value: V() }, ssB: { value: new THREE.Vector4(0, 0, 1, 1) }, ssOn: { value: 0 }, ssF: { value: 0 } }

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
// ───────── 空氣：所有材質共用。遠處混進那個方向的真實天色，低處有薄霧，往太陽看時空氣會發亮；水底則是越遠越藍、紅色最先消失 ─────────
export const AIR = `uniform sampler2D skyT;uniform vec4 sky,air;uniform vec3 airSun,airDir,hue[3];
vec3 heaven(vec3 d,float lod){vec2 q=vec2(fract((atan(d.z,d.x)-sky.y)/6.2831853+.5),min(acos(clamp(d.y,-1.,1.))*.62679,.985));vec3 c=(exp2(textureLod(skyT,q,lod).rgb*5.04439)-1.)*.25*sky.x;return max(vec3(0.),mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,sky.z));}
vec3 haze(vec3 d){vec3 z=heaven(normalize(vec3(d.x,max(d.y,.03)+.05,d.z)),4.);return mix(mix(z,vec3(dot(z,vec3(.3333))),.25),vec3(.62),sky.w)*hue[0];}
vec3 aerial(vec3 c,vec3 r){float l=length(r);vec3 d=r/max(l,1e-3);float g=max(0.,dot(d,airDir));
if(air.w>.5){vec3 z=mix(hue[0],hue[1],smoothstep(-.6,.35,d.y));z=mix(z,hue[2],smoothstep(.2,1.,d.y)*.8)+airSun*pow(g,5.)*.3;return mix(z,c,exp(-l*vec3(2.6,1.15,1.)*air.x));}
float k=d.y/air.y,e=abs(k)*l<1e-3?l:(1.-exp(-k*l))/k,f=1.-exp(-l*air.x-min(e*exp(-(cameraPosition.y-air.z)/air.y)*air.x*3.,60.));return mix(c,haze(d)+airSun*(pow(g,7.)*.55+pow(g,60.)*.6)*min(1.,l*.004),f);}`
/** 材質編譯時補上空氣要用的參數 */
export const airy = s => Object.assign(s.uniforms, { skyT: U.skyT, sky: U.sky, air: U.air, airSun: U.airSun, airDir: U.orb, hue: U.hue })
Object.assign(THREE.ShaderChunk, { fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vAir;\n#endif', fog_vertex: '#ifdef USE_FOG\nvAir=mvPosition.xyz*mat3(viewMatrix);\n#endif', fog_pars_fragment: `#ifdef USE_FOG\nvarying vec3 vAir;${AIR}\n#endif`, fog_fragment: '#ifdef USE_FOG\ngl_FragColor.rgb=aerial(gl_FragColor.rgb,vAir);\n#endif' })
THREE.Material.prototype.onBeforeCompile = airy
// 反射：拿上一格畫面當鏡子，沿著反射方向一步一步找會打到什麼；找不到就用天空
export const MIRROR = `uniform sampler2D ssC,ssZ;uniform mat4 ssP;uniform vec3 ssE;uniform vec4 ssB;uniform float ssOn,ssF;
vec4 mirror(vec3 W,vec3 R,float t,float grow){if(ssOn<.5)return vec4(0.);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(ssF,8.),vec2(.06711056,.00583715)))),a=0.;t*=.6+.8*j;vec3 O=W-ssE;
for(int k=0;k<10;k++){vec4 q=ssP*vec4(O+R*t,1.);if(q.w<.05)break;vec2 g=q.xy/q.w*.5+.5;if(any(lessThan(g,vec2(0.)))||any(greaterThan(g,vec2(1.))))break;float z=textureLod(ssZ,ssB.xy+g*ssB.zw,0.).z,d=q.w-z;
if(d>0.&&d<(t-a)*1.3+.12){float b=t;for(int m=0;m<3;m++){float c=(a+b)*.5;q=ssP*vec4(O+R*c,1.);g=q.xy/q.w*.5+.5;if(q.w>textureLod(ssZ,ssB.xy+g*ssB.zw,0.).z)b=c;else a=c;}vec2 e=smoothstep(vec2(0.),vec2(.14),g)*smoothstep(vec2(1.),vec2(.86),g);return vec4(min(textureLod(ssC,ssB.xy+g*ssB.zw,0.).rgb,vec3(8.)),e.x*e.y);}a=t;t=t*grow+.04;}return vec4(0.);}`
export const glassy = s => Object.assign(s.uniforms, { ssC: U.ssC, ssZ: U.ssZ, ssP: U.ssP, ssE: U.ssE, ssB: U.ssB, ssOn: U.ssOn, ssF: U.ssF })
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
    airy(s); glassy(s); Object.assign(s.uniforms, { t: U.t, detail: U.detail, wake: U.wake, wA: U.wA, wB: U.wB, pA: U.pA, pB: U.pB })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float t;${vHead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vMain}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float t;uniform sampler2D detail;uniform vec4 wake[6];${fHead}`).replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${BUMP}${PHOTO}${/mirror\(/.test(JSON.stringify(map)) ? MIRROR : ''}`)
    for (const [k, v] of Object.entries(map)) s.fragmentShader = s.fragmentShader.replace(`#include <${k}>`, v)
  }
  m.customProgramCacheKey = () => vHead + fHead + JSON.stringify(map) + m.defines?.LOOK; return m
}

// ───────── 造景材質：依零件種類決定紋路 ─────────
// 0 亮塑膠 1 岩石加青苔 2 葉子 3 木頭 4 金屬 5 雪 6 雲 7 布 8 珊瑚 9 發光 10 磚石 11 章魚皮 12 濕皮膚 13 濕的毛 14 樹皮。岩石、木頭、金屬、磚石、樹皮用實拍材質
const PBR = '[.24,.92,.7,.8,.28,.75,1.,.9,.7,.6,.9,.3,.26,.5,.9]'
export function propMat(o = {}) {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), 'attribute float kind;varying float vKd;varying vec3 vW,vN2,vO,vL2;\n#ifdef SKIN\nattribute vec2 skin;varying vec2 vSk;\n#endif\n', `vKd=kind;mat4 mm=modelMatrix;\n#ifdef SKIN\nvSk=skin;\n#endif
    #ifdef USE_INSTANCING
    mm=modelMatrix*instanceMatrix;
    #endif
    vec4 w4=mm*vec4(transformed,1.);vN2=normalize(mat3(mm)*normal);vW=w4.xyz;vL2=normal;vO=position*vec3(length(mm[0].xyz),length(mm[1].xyz),length(mm[2].xyz));if(kind>1.5&&kind<2.5){float s=sin(t*2.1+w4.x*.3+w4.z*.2)*.5+sin(t*3.7+w4.y);transformed.xz+=s*.05*vec2(1.,.6);}`,
    `varying float vKd;varying vec3 vW,vN2,vO,vL2;\n#ifdef SKIN\nvarying vec2 vSk;\n#endif\nfloat K,H,RG,MT;vec3 TW,tc,wy;vec4 dt,tx,ty,tz;vec2 tri(vec3 p){vec3 a=abs(vN2);return a.x>a.y&&a.x>a.z?p.zy:a.y>a.z?p.xz:p.xy;}`, {
      color_fragment: `#include <color_fragment>\nK=floor(vKd+.5);vec2 q=tri(vW);H=0.;float up=vN2.y;vec3 base=diffuseColor.rgb;RG=-1.;MT=K==4.?1.:0.;tx=ty=tz=vec4(0.);
        if(K==1.||K==3.||K==4.||K==8.||K==10.||K==14.){float l=K==1.?4.:K==8.?1.:K==3.?5.:K==4.?7.:K==14.?6.:3.,sc=K==3.?.55:K==4.?.3:K==14.?.5:K==8.?.6:.34;if(K==1.)l=3.;TW=pow(abs(normalize(vL2)),vec3(7.));TW/=TW.x+TW.y+TW.z;vec2 a=vO.zy*sc,b=vO.xz*sc,c=vO.xy*sc;tx=pb(a,l);ty=pb(b,l);tz=pb(c,l);tc=pc(a,l)*TW.x+pc(b,l)*TW.y+pc(c,l)*TW.z;dt=tx*TW.x+ty*TW.y+tz*TW.z;RG=dt.z;}
        #ifdef SKIN
        if(K==11.){vec4 a=texture2D(detail,vSk*vec2(1.,.07)),b=texture2D(detail,vSk*vec2(3.,.23)),c=texture2D(detail,vSk*vec2(8.,.62));float un=smoothstep(.13,.1,abs(vSk.x-.75));vec3 k=mix(vec3(.13,.028,.02),vec3(.5,.15,.085),smoothstep(.25,.75,a.r*.6+b.r*.45));k=mix(k,vec3(.62,.33,.2),smoothstep(.62,.8,b.r)*.6);k*=.7+.6*c.r;H=b.r*.7+c.r*.55+c.g*.12;
          vec2 g=vec2((abs(vSk.x-.75)-.052)/.045,fract(vSk.y*1.15+step(.75,vSk.x)*.5)*2.-1.);float r=length(g*vec2(1.,1.1));vec3 pale=mix(vec3(.55,.33,.26),vec3(.8,.62,.5),c.r);pale=mix(pale,vec3(.3,.12,.1),smoothstep(.62,.5,r)*smoothstep(.1,.3,r)*.8);float sk=smoothstep(1.,.8,r)*smoothstep(.5,.66,r);H=mix(H,sk*2.2+c.r*.2,un);k=mix(k,pale,un);base=k;}else
        #endif
        if(K==1.){base=mix(base,tc*1.25,.75);float moss=smoothstep(.45,.8,up+dt.w*.5-.3);base=mix(base,vec3(.12,.2,.035)*(.5+dt.w),moss*.85);}
        else if(K==10.){vec2 s=tri(vO)*vec2(.5,.8);s.x+=floor(s.y)*.5;vec2 f=fract(s);float e=min(min(f.x,1.-f.x)*2.,min(f.y,1.-f.y)*1.25)+(dt.w-.5)*.06,id=fract(sin(dot(floor(s),vec2(12.9,78.2)))*437.5);H=smoothstep(.0,.1,e);base*=(.5+1.9*dot(tc,vec3(.33))*2.)*mix(.4,.82+.36*id,smoothstep(.02,.09,e));float m=smoothstep(.5,.85,up*.6+texture2D(detail,q*.07).r+(1.-smoothstep(0.,.2,e))*.25-.1);base=mix(base,vec3(.12,.18,.05)*(.6+dt.w),m*.7);}
        else if(K==3.){base*=mix(1.,dot(tc,vec3(.333))/.07,.85);}
        else if(K==4.){vec4 a=texture2D(detail,tri(vO)*.7),b=texture2D(detail,tri(vO)*vec2(4.,.5));float gray=smoothstep(.3,.08,max(base.r,max(base.g,base.b))-min(base.r,min(base.g,base.b))),ru=smoothstep(.55,.75,a.r+a.b*.15)*gray*.7;base=mix(base*(.85+.3*b.a),tc*.9,ru);MT=1.-ru;RG=mix(.16+.3*a.r*b.a,.85,ru);tx*=ru;ty*=ru;tz*=ru;}
        else if(K==14.){base=tc*(.55+base/max(.02,dot(base,vec3(.33)))*.4);}
        else if(K==5.){vec4 a=texture2D(detail,q*1.1);H=texture2D(detail,q*.3).r*.8;base*=.9+.2*a.g;base+=step(.93,a.g)*.2;}
        else if(K==2.){vec4 a=texture2D(detail,q*.5);base*=.65+.7*a.r;H=a.r*.4;}
        else if(K==8.){vec4 a=texture2D(detail,q*.8),b=texture2D(detail,q*3.1);H=a.b*.8+b.r*.5;base*=(.45+4.*dot(tc,vec3(.333)))*(.7+.4*a.b+.35*b.b);}
        else if(K==6.){vec4 a=texture2D(detail,q*.035);H=a.r*2.;}
        else if(K==7.){vec2 w=sin(tri(vO)*260.);H=w.x*w.y*.12*smoothstep(.02,.004,fwidth(vO.x)+fwidth(vO.y));base*=.9+.2*texture2D(detail,tri(vO)*.6).r;}
        else if(K==12.){vec4 a=texture2D(detail,q*.9),b=texture2D(detail,q*.23);H=a.r*.35+b.r*.6;base*=.72+.34*a.r+.25*b.r;base=mix(base,vec3(.6,.64,.62),smoothstep(.72,.9,texture2D(detail,q*.41).b)*.35);}
        else if(K==13.){vec4 a=texture2D(detail,q*vec2(2.,7.));H=a.a*.5;base*=.55+.8*a.a;}
        else{vec4 a=texture2D(detail,tri(vO)*.9);RG=.16+.3*smoothstep(.35,.75,a.r)*a.a;base*=.94+.1*a.r;}
        diffuseColor.rgb=base;`,
      roughnessmap_fragment: `float rough[15]=float[15](${PBR.slice(1, -1)});float roughnessFactor=RG>=0.?clamp(RG,.06,1.):clamp(rough[int(K)]+(texture2D(detail,vW.xz*.2+vW.y*.2).r-.5)*.25,.08,1.);`,
      metalnessmap_fragment: 'float metalnessFactor=MT;',
      normal_fragment_maps: 'normal=bumpy(normal,H,K==10.?.05:K==6.?.6:.05);if(RG>=0.&&K>.5)normal=normalize(normal+(lean(vO.zy,tx.xy)*TW.x+lean(vO.xz,ty.xy)*TW.y+lean(vO.xy,tz.xy)*TW.z)*1.1);',
      opaque_fragment: `float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);if(K==12.||K==13.||K==2.)outgoingLight+=diffuseColor.rgb*rim*.45;if(K==6.)outgoingLight=mix(outgoingLight,diffuseColor.rgb,.45);if(K==9.)outgoingLight=diffuseColor.rgb*5.;\n#include <opaque_fragment>`,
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
// sky：實拍天空的亮度、畫面裡太陽的仰角（度）；air：空氣濃度、霧層厚度、霧層高度；haze：遠景的色調；ground：地面反射上來的光
export const LOOKS = {
  candy: { land: 'tropic', sky: [1, 47.9, 1.5, .3], air: [.0002, 34, 0], haze: [1.16, 1.5, 1.9], ground: [.2, .22, .09], sun: ['#ffedd2', 5.6, [-.52, .62, -.3]], sea: ['#06384e', '#2f9a94'], water: ['#2aa0b4', '#d9f6f8'], grade: { dark: [-.006, .004, .014], light: [.02, .008, -.016], vivid: 1.46, key: .34 } },
  sunset: { land: 'sunset', sky: [.5, 2, 1.3], air: [.00036, 30, 0], haze: [1.16, .95, .82], ground: [.34, .2, .12], sun: ['#ffb27a', 5.4, [.62, .25, -.7]], sea: ['#12303f', '#3d6f76'], water: ['#3a93a4', '#ffe9d2'], grade: { dark: [-.004, .004, .022], light: [.026, .006, -.02], vivid: 1.4, key: .22 } },
  sky: { land: 'snow', sky: [2.1, 12.9, 1.45, .06], air: [.00018, 46, -20], haze: [1, 1.2, 1.45], ground: [.62, .68, .78], sun: ['#ffe6c6', 5.4, [.62, .31, -.58]], sea: null, water: ['#4fb2d6', '#e6faff'], grade: { dark: [-.01, .002, .026], light: [.01, .006, 0], vivid: 1.42, key: .36 } },
  ocean: { land: 'ocean', up: '#8fe6e6', mid: '#1f8aa6', low: '#08405c', sky: [.8, 75, 1], air: [.0108, 30, 0], sun: ['#dcfff2', 4.6, [.16, .95, -.25]], sea: null, water: ['#3f9fb0', '#d8f6f8'], grade: { dark: [-.014, .004, .02], light: [.006, .012, 0], vivid: 1.42, key: .25 } },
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
const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)))
/** 封閉隧道的剖面：第三個數字是沿著壁面走的距離，材質用它當座標 */
const TUBE = [[ring(33, t => { const a = (t * 2 - 1) * PI; return [sin(a) * PIPE, PIPE - cos(a) * PIPE, a * PIPE] }), 0], [ring(25, t => { const a = (1 - t * 2) * PI, R = PIPE + .14; return [sin(a) * R, PIPE - cos(a) * R, a * PIPE] }), 2]], TUBEW = [[ring(11, t => { const a = (t * 2 - 1) * 1.12, R = PIPE - .07; return [sin(a) * R, PIPE - cos(a) * R, a * PIPE] }), 2.5]]
/** 合流區的剖面隨進度改變：h 半寬、c 捲起來的程度 */
const curl = (c, x, d = 0) => c > .001 ? [sin(x * c) * (1 / c - d), 1 / c - cos(x * c) * (1 / c - d)] : [x, d]
const wideStrips = m => [[u => { const { h, c } = m.at(u), up = 1 - min(1, c * 12); return ring(45, t => { const x = (t * 2 - 1) * h, e = max(0, (abs(x) - h + .75) / .75); return [...curl(c, x, e * e * 1.1 * up), x, x / h] }) }, 0],
  ...[-1, 1].map(s => [u => { const { h, c } = m.at(u), up = 1 - min(1, c * 12), q = curl(c, s * h, 1.1 * up); return ring(8, t => [q[0] + .2 * cos(t * TAU), q[1] + .2 * sin(t * TAU), s * h, s]) }, 1]),
  [u => { const { h, c } = m.at(u), up = 1 - min(1, c * 12); return ring(29, t => { const x = (1 - t * 2) * h, e = max(0, (abs(x) - h + .9) / .9); return [...curl(c, x, -.38 + e * e * 1.1 * up), x, x / h] }) }, 2]]
const wideWater = m => [[u => { const { h, c } = m.at(u), w = c > .1 ? min(h, 1.25 / c) : h - .35; return ring(25, t => { const x = (t * 2 - 1) * w; return [...curl(c, x, .07), x, x / w] }) }, 1]]
/** 沿水道掃出網格。rows 是要畫的進度；strips 是 [點或（進度→點）, 部位]。點是 [橫, 高, 壁面座標, 左右比例] */
function sweep(T, k, rows, strips, look) {
  const pos = [], nor = [], q = [], idx = [], side = pts => pts.map((_, i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [-y / l, x / l] }), still = strips.map(([p]) => typeof p === 'function' ? null : side(p))
  let dist = 0, last = null
  for (const u of rows) {
    const F = frame(T, k, u); if (last) dist += len(sub(F.p, last)); last = F.p
    strips.forEach(([p, part], s) => { const pts = still[s] ? p : p(u), n2 = still[s] || side(pts); pts.forEach(([x, y, along = x, k = 0], i) => { const [a, b] = n2[i]; pos.push(...add(add(F.p, F.r, x), F.n, y)); nor.push(...add(F.r.map(v => v * a), F.n, b)); q.push(along, dist, u, part + (part % 1 ? 0 : (k + 1) * .24)) }) })
  }
  const size = strips.map(([p]) => typeof p === 'function' ? p(rows[0]).length : p.length), w = size.reduce((a, b) => a + b, 0)
  for (let j = 0; j < rows.length - 1; j++) { let o = 0; for (const n of size) { for (let i = 0; i < n - 1; i++) { const a = j * w + o + i, b = a + w; idx.push(a, a + 1, b, a + 1, b + 1, b) } o += n } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); g.computeBoundingSphere(); return g
}
/** 水道材質。kind：'' 開放式、'tube' 封閉隧道、'hub' 合流區（顏色依出口分區）、'cave' 大家擠在一起的大圓管 */
function laneMat(look, color, kind = '', n = 4, wide = PIPE * PI) {
  const glass = look === 'ocean' && kind !== 'cave', shut = kind === 'tube' || kind === 'cave', m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, envMapIntensity: shut ? .5 : 1, transparent: glass, depthWrite: !glass }), hsl = {}
  const tint = c => { C(c).getHSL(hsl); return [C().setHSL(hsl.h, hsl.s * .8, hsl.l * .8), C().setHSL(hsl.h, hsl.s * .45, .72)] }, [paint, pale] = tint(color) // 真的塗料顏色沒那麼鮮豔：壓低飽和度
  // 圓管繞一圈回到原點：花紋的重複次數取整數，管頂才不會有接縫
  const px = k => shut ? (max(1, Math.round(k * wide * 2)) / (wide * 2)).toFixed(5) : k.toFixed(5)
  const body = {
    // 海島：綁在一起的竹竿，刷上水道的顏色，踩久的地方露出竹子
    candy: `uq=vec2(x*${px(.3)},s*.3);vec4 b=pb(uq,5.);nb=b.xy*1.3;vec3 wd=pc(uq,5.)*vec3(1.5,1.42,1.1);float m=texture2D(detail,vec2(x*${px(.13)},s*.034)).r,m2=texture2D(detail,vec2(x*${px(.6)},s*.11)).r;wd=mix(wd,wd*vec3(.75,1.,.5),smoothstep(.45,.75,m)*.6);
      float worn=smoothstep(.5,.72,m*.75+m2*.35+(b.w-.5)*.35);vec3 pa=PAINT*(.45+1.25*b.w)*(.85+.3*m2);vec3 c=pt>1.5?wd*.8:mix(pa,wd,worn*.85);rough=mix(.34,b.z,max(worn,step(1.5,pt)));float hp=abs(fract(s/5.4)*5.4-2.7);
      if(pt<.5){float ro=smoothstep(.13,.1,hp),tw=sin(x*26.+hp*40.)*.5+.5;c=mix(c,mix(vec3(.16,.11,.06),vec3(.5,.4,.25),tw),ro);H=ro*(.8+.5*tw);rough=mix(rough,.9,ro);nb*=1.-ro;}
      if(pt>.5&&pt<1.5){float rp=sin(s*15.+atan(vQ.x)*2.)*smoothstep(2.,.5,fwidth(s*15.)),wrap=smoothstep(.34,.3,hp);c=mix(PAINT*(.8+.35*m2),mix(vec3(.16,.11,.06),vec3(.55,.44,.28),rp*.5+.5),wrap);H=wrap*(.6+rp*.5);rough=mix(.3+.2*m2,.95,wrap);nb*=0.;}`,
    // 夕陽：木造礦車道，舊木板上釘著兩條鐵軌
    sunset: `uq=vec2(s*.27,x*${px(.27)});vec4 b=pb(uq,5.);nb=b.xy*1.2;float m=texture2D(detail,vec2(x*${px(.13)},s*.034)).r,m2=texture2D(detail,vec2(x*${px(.6)},s*.11)).r;vec3 wd=pc(uq,5.)*1.9;float worn=smoothstep(.5,.74,m*.75+m2*.35+(b.w-.5)*.3),gr=dot(wd,vec3(.33));vec3 c=pt>1.5?wd:mix(PAINT*(.25+4.*gr),wd,worn*.9);rough=mix(.42,b.z,worn);
      vec2 ru=vec2(x,s)*.4;vec3 iron=pc(ru,7.)*vec3(.55,.5,.5);float hoop=smoothstep(.15,.135,abs(fract(s/8.)*8.-4.));if(pt<.5||pt>1.5){c=mix(c,iron,hoop);metal=hoop*.5;rough=mix(rough,.55,hoop);H=hoop*.9;nb*=1.-hoop;}
      if(pt<.5){float rx=abs(RAIL),rail=smoothstep(.08,.07,rx),top=smoothstep(.055,.035,rx);c=mix(c,mix(iron*.7,vec3(.62,.6,.57),top),rail);metal=max(metal,rail*mix(.5,1.,top));rough=mix(rough,mix(.7,.2,top),rail);H=mix(H,1.6,rail);nb*=1.-rail;c*=1.-.45*smoothstep(.16,.085,rx)*(1.-rail);float bolt=length(vec2(rx-.13,abs(fract(s/1.1)*1.1-.55)));H+=smoothstep(.035,.02,bolt)*.8;c=mix(c,iron*.8,smoothstep(.035,.028,bolt));}
      if(pt>.5&&pt<1.5){float rp=sin(s*14.+atan(vQ.x)*2.)*smoothstep(2.,.5,fwidth(s*14.));c=mix(vec3(.17,.12,.07),vec3(.5,.4,.26),rp*.5+.5)*(.7+.5*m2);H=rp*.8;rough=.95;metal=0.;nb*=0.;}`,
    // 雪山：整條都是染色的冰雕。裂縫和氣泡在冰裡面，看過去有深淺
    sky: `uq=vec2(x,s);vec2 d1=sink(uq,.16),d2=sink(uq,.5),k1=vec2(${px(.17)},.05),k2=vec2(${px(.1)},.028);vec4 a=texture2D(detail,(uq+d2)*k2),b=texture2D(detail,(uq+d1)*k1*2.3),e=texture2D(detail,uq*vec2(${px(.9)},.16));float cr=smoothstep(.62,.95,texture2D(detail,(uq+d1)*k1+.3).b),c2=smoothstep(.7,1.,texture2D(detail,(uq+d2)*k1*1.7).b);
      vec3 deep=mix(vec3(.01,.09,.2),PAINT*.3,.55),lit=mix(vec3(.3,.62,.78),PAINT*1.2,.5),c=mix(deep,lit,clamp(a.r*.7+b.r*.35-.1,0.,1.));c=mix(c,vec3(.8,.93,1.),cr*.6+c2*.25);float fr0=smoothstep(.45,.8,e.a*.5+a.r*.5);c=mix(c,vec3(.72,.86,.95),fr0*.35);rough=.05+.35*fr0+.1*cr;H=fr0*.12;glow=lit*(.05+.1*a.r)+vec3(.5,.8,1.)*cr*.06;float joint=smoothstep(.05,.02,abs(fract(s/6.4)-.5)*6.4);H-=joint*.6;c*=1.-.35*joint;
      vec2 su=uq*vec2(${px(.3)},.3);vec4 sb=pb(su,0.);float sn=smoothstep(.55,.72,texture2D(detail,uq*vec2(${px(.13)},.05)).r*.45+smoothstep(1.2,2.2,abs(x))*.62+(sb.w-.5)*.25);if(pt>.5&&pt<1.5)sn=1.;if(pt>1.5)sn*=.2;if(pt<1.5${shut ? '&&pt>.5' : ''}){c=mix(c,mix(vec3(.21),pc(su,0.),.35)*vec3(3.5,3.65,3.85),sn);rough=mix(rough,.8,sn);glow*=1.-sn;uq=su;nb=sb.xy*sn*1.3;H*=1.-sn;}`,
    // 海底：透明壓克力管，不鏽鋼環加有顏色的墊圈
    ocean: `float q=abs(fract(s/5.)*5.-2.5),rb=smoothstep(.2,.185,q),gk=smoothstep(.34,.325,q)*(1.-rb);vec4 a=texture2D(detail,vec2(x*${px(.16)},s*.05)),d=texture2D(detail,vec2(x*${px(1.)},s*3.)),e=texture2D(detail,vec2(x*${px(.4)},s*.13));vec3 c=mix(vec3(.4,.7,.72),vec3(.56,.58,.6)*(.8+.3*d.a),rb);c=mix(c,PAINT,gk);metal=rb;H=rb*1.1+gk*.7;rough=mix(.04+.1*smoothstep(.4,.8,e.a),.22+.2*d.a,rb);rough=mix(rough,.45,gk);float alg=smoothstep(.56,.8,a.r+smoothstep(1.2,2.2,abs(x))*.2)*(.4+.9*e.r);c=mix(c,vec3(.09,.16,.07),alg*.7*(1.-rb));al=max(max(rb,gk),.08+alg*.35);if(pt<.5){float md=smoothstep(1.3,1.24,abs(x));al=max(al,md*.5);c=mix(c,PAINT,md*(1.-rb)*(1.-alg*.6)*.85);float bt=length(vec2(fract(x/.7)*.7-.35,q));H+=smoothstep(.07,.04,bt)*rb*.8;}if(pt>.5&&pt<1.5){c=mix(PAINT,vec3(.5),.2);al=1.;rough=.3;}`,
  }[look]
  // 隧道裡面：每個世界完全不同的內壁
  const big = kind === 'cave' ? '1.8' : '1.', inside = {
    // 竹編花隧道：竹竿縫透進陽光
    candy: `float up=smoothstep(1.2,3.2,abs(x)/${big}),gap=smoothstep(.34,.12,b.w);glow=vec3(1.,.86,.42)*gap*up*(.3+2.6*smoothstep(.35,.7,m))*1.6+wd*(.06+.1*up);float hp2=smoothstep(.3,.27,abs(fract(s/6.)*6.-3.));c=mix(c,PAINT*(.6+.5*b.w),hp2);glow=mix(glow,PAINT*.3,hp2);H=mix(H,1.6,hp2);`,
    // 礦坑：岩壁、木框、油燈和金礦
    sunset: `{vec2 w=vec2(x*${px(.14)},s*.14);vec4 r=pb(w,3.),r2=pb(w*vec2(3.,3.1),3.),k2=texture2D(detail,w*2.);float fl=smoothstep(1.7,1.3,abs(x)/${big});vec3 rk=mix(pc(w,3.),pc(w*vec2(3.,3.1),3.),.35)*1.3;float ore=smoothstep(.77,.85,k2.r+(r.w-.5)*.25);rk=mix(rk,vec3(1.,.62,.14)*(.5+r2.w),ore);float fr=abs(fract(s/7.)*7.-3.5),beam=smoothstep(.34,.32,fr);vec2 bu=vec2(x*.5,s*.5);vec3 bm=pc(bu,5.)*1.7;c=mix(rk,c,fl);metal=mix(ore,metal,fl);rough=mix(mix(r.z*.8,.3,ore),rough,fl);if(fl<.5){uq=w;nb=r.xy*1.6+r2.xy;}H*=fl;float be=beam*(1.-fl);c=mix(c,bm,be);if(be>.5){uq=bu;nb=pb(bu,5.).xy*1.2;metal=0.;rough=.75;}H=mix(H,5.,be);glow=vec3(1.,.5,.16)*(exp(-fr*1.05)*.5*c+ore*.35*(1.-fl)*c);}`,
    // 冰洞：陽光從冰層外面透進來
    sky: `{float up=smoothstep(.8,3.4,abs(x)/${big});glow=mix(vec3(.004,.05,.14),mix(vec3(.1,.58,.95),PAINT,.2),smoothstep(.25,.75,a.r)*(.25+.6*up)+b.r*.12)*(.45+.6*up)+vec3(.55,.88,1.)*(cr*.3+c2*.12)*(.4+up);c=mix(vec3(.05,.2,.38),vec3(.5,.8,.95),b.r*.7);vec4 wv=texture2D(wB,vec2(x*${px(.14)},s*.1))+texture2D(wB,vec2(x*${px(.3)},s*.23));uq=vec2(x,s);nb=(wv.xy-1.)*.9;rough=.06+.12*b.r;float rg=smoothstep(.16,.13,abs(fract(s/9.)*9.-4.5));glow+=PAINT*rg*1.2;H=rg*.5;}`,
    ocean: kind === 'cave' ? `{float rb2=pow(abs(sin(s*.42)),7.);vec4 k=texture2D(detail,vec2(x*${px(.09)},s*.045)),k2=texture2D(detail,vec2(x*${px(.5)},s*.21)),k3=texture2D(detail,vec2(x*${px(1.6)},s*.6));float vein=smoothstep(.5,.95,texture2D(detail,vec2(x*${px(.17)}+.2,s*.1)).b);c=mix(vec3(.3,.035,.045),vec3(.72,.24,.22),k.r*.6+k2.r*.4);c=mix(c,vec3(.2,.012,.05),vein*.6);c=mix(c,vec3(.8,.56,.48),rb2*.6);H=rb2*6.+k2.r*.8-vein*.5;vec4 wv=texture2D(wB,vec2(x*${px(.4)},s*.3));uq=vec2(x,s);nb=(wv.xy-.5)*1.1;rough=.08+.25*k3.r;metal=0.;al=1.;glow=c*(.16+.1*sin(t*2.2-s*.3))+vec3(.9,.25,.2)*rb2*.05;}` : `al=max(al,.14);glow=PAINT*gk*.9;`,
  }[look]
  const skin = look === 'ocean' && kind === 'cave' ? 'if(pt>1.5){vec4 k=texture2D(detail,vec2(x*.08,s*.02));float bel=smoothstep(2.5,1.2,abs(x)/1.8),gr=smoothstep(.3,.5,abs(fract(x*.9)-.5));c=mix(mix(vec3(.07,.15,.22),vec3(.16,.3,.4),k.r),vec3(.72,.78,.8)*(.55+.45*gr),bel);H=gr*bel*1.5;rough=.4;metal=0.;al=1.;glow=vec3(0.);}' : ''
  const colors = COLORS.slice(0, n).map(c => tint(c[1])), zone = `vec3 cs[${n}]=vec3[${n}](${colors.map(c => glsl(c[0])).join()}),ps[${n}]=vec3[${n}](${colors.map(c => glsl(c[1])).join()});float zz=clamp(fract(vQ.w+1e-4)/.48*${n}.,0.,${n}.-.001);vec3 PAINT=cs[int(zz)],PALE=ps[int(zz)];`
  return patch(m, 'attribute vec4 q;varying vec4 vQ;', 'vQ=q;', `uniform sampler2D wB;varying vec4 vQ;float H,rough,metal,al;vec2 uq,nb;vec3 glow;`, {
    color_fragment: `float x=vQ.x,s=vQ.y,pt=floor(vQ.w+1e-4);H=0.;rough=.3;metal=0.;al=1.;glow=vec3(0.);nb=vec2(0.);uq=vQ.xy;${kind === 'hub' || kind === 'cave' ? zone : `const vec3 PALE=${glsl(pale)},PAINT=${glsl(paint)};`}${body.replace('RAIL', kind === 'hub' || kind === 'cave' ? `(fract(x/${GAP}+${n % 2 ? '.5' : '0.'})*${GAP}-${GAP / 2})*.7-sign(fract(x/${GAP}+${n % 2 ? '.5' : '0.'})-.5)*.72` : 'x-sign(x)*.72')}${shut ? `if(pt<.5){${inside}}${skin}` : ''}diffuseColor.rgb=c;diffuseColor.a=al;`,
    roughnessmap_fragment: 'float roughnessFactor=rough;', metalnessmap_fragment: 'float metalnessFactor=metal;', normal_fragment_maps: 'normal=normalize(bumpy(normal,H,.035)+lean(uq,nb));',
    opaque_fragment: glass ? 'float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),3.);diffuseColor.a=min(1.,al+fr*.5);outgoingLight+=vec3(.25,.5,.5)*fr*.5+glow;\n#include <opaque_fragment>' : 'outgoingLight+=glow;\n#include <opaque_fragment>',
  })
}
// 薄薄一層清水：看得到底下的滑水道，靠反光、波紋和白沫看出水在流
const CLEAR = { transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
const WET = `float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.),al=clamp(diffuseColor.a+fr*.3,0.,1.),FR=(.025+.975*fr)*(1.-foam);vec4 mi=FR>.045?mirror(cameraPosition+vAir,reflect(normalize(vAir),inverseTransformDirection(normal,viewMatrix)),.22,1.62):vec4(0.);vec3 amb=reflectedLight.indirectDiffuse;amb=mix(amb,vec3(1.,.98,.95)*dot(amb,vec3(.4)),roof);outgoingLight=(reflectedLight.directDiffuse+amb)*al+reflectedLight.directSpecular*1.5+mix(reflectedLight.indirectSpecular*(1.-.85*roof),mi.rgb*FR,mi.a*(1.-foam));diffuseColor.a=al;\n#include <opaque_fragment>`
const THIN = 'gl_FragColor.rgb=aerial(gl_FragColor.rgb/max(gl_FragColor.a,.05),vAir)*max(gl_FragColor.a,.05);' // 顏色已乘上透明度，霧也要照比例
function waterMat(look, index, roof = 'step(2.,vQ.w)') { // roof：頭上有沒有東西擋住天空
  const [a, b] = LOOKS[look].water
  return patch(new THREE.MeshStandardMaterial({ color: a, roughness: .1, ...CLEAR }), 'attribute vec4 q;varying vec4 vQ;', 'vQ=q;', 'uniform sampler2D wA,wB;varying vec4 vQ;float foam,roof;vec2 slope;', {
    color_fragment: `roof=${roof};float x=vQ.x,s=vQ.y-t*11.,s2=vQ.y-t*7.5,e=vQ.w<.9?abs(x)/1.6:vQ.w<2.?abs(fract(vQ.w)/.24-1.):abs(x)/2.5,far=smoothstep(10.,70.,length(vViewPosition));vec2 u1=vec2(x*.21,s*.075),u2=vec2(x*.47+.3,s2*.2+.2),u3=vec2(x*1.15,s*.52);vec4 a1=texture2D(wA,u1),a2=texture2D(wA,u2),a3=texture2D(wA,u3),st=texture2D(detail,vec2(x*.34+.17,s*.017));
      slope=(texture2D(wB,u1).xy-.5)*vec2(1.,.45)+(texture2D(wB,u2).xy-.5)*vec2(1.,.6)+(texture2D(wB,u3).xy-.5)*vec2(.8,.7)*(1.-far);
      float lump=smoothstep(.36,.66,a1.b*.55+st.a*.5);foam=(a1.g*.55+a2.g*.75)*lump*(.45+a3.g*1.1)+smoothstep(.5,.75,st.a)*.3*(.2+a2.b*a3.a*2.6);foam+=smoothstep(.72,1.06,e+a1.b*.45-.2)*(.25+a2.g*.9+a3.g*.5);
      for(int i=0;i<6;i++){vec4 w=wake[i];if(abs(w.x-${index.toFixed(1)})<.5){float d=w.y-vQ.z;float dx=abs(x-w.z);if(d>-.8&&d<13.){float sp=.22+max(d,0.)*.075;foam+=(smoothstep(.36,.0,abs(dx-sp))*1.2+smoothstep(sp,.0,dx)*.4)*(.18+a2.g*.9+a3.g*.8)*smoothstep(13.,1.,d)*smoothstep(-.8,.3,d)*w.w;}}}
      foam=clamp(foam*.72,0.,1.);vec3 c=mix(diffuseColor.rgb*(.5+.6*a1.r),${glsl(b)},a2.r*a2.r*.35);diffuseColor.rgb=mix(c,vec3(.9,.94,.96)*(.8+.25*a3.b),foam);diffuseColor.a=mix(.16+.2*a1.r,.94-.3*roof,foam)*smoothstep(1.02,.86,e+(a2.b-.5)*.22);`,
    roughnessmap_fragment: 'float roughnessFactor=mix(.05,.8,foam);',
    // 沿水道的切線方向由座標變化推回來，波紋才會貼著彎曲的水道
    normal_fragment_maps: 'vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);vec2 qx=dFdx(vQ.xy),qy=dFdy(vQ.xy);float dt2=qx.x*qy.y-qx.y*qy.x;if(abs(dt2)>1e-12){vec3 Tx=normalize((dpx*qy.y-dpy*qx.y)*sign(dt2)),By=normalize((dpy*qx.x-dpx*qy.x)*sign(dt2));normal=normalize(normal+(Tx*slope.x+By*slope.y)*(1.-.45*far)*1.15);}', opaque_fragment: WET, fog_fragment: THIN,
  })
}

// ───────── 天空、海 ─────────
function skyDome(L, look) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 28), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { t: U.t, detail: U.detail, sd: U.orb, disc: { value: 1 }, low: { value: V(...(L.ground || [0, 0, 0])).multiply(V(...C(L.sun[0]).toArray()).multiplyScalar(L.sun[1] / PI * unit(L.sun[2])[1]).addScalar(.35)) } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float t,disc;uniform sampler2D detail;uniform vec3 sd,low;${AIR}
      void main(){vec3 n=normalize(d);float h=n.y,s=max(0.,dot(n,sd));
      ${look === 'ocean' ? `vec3 c=mix(${glsl(L.low)},${glsl(L.mid)},smoothstep(-.35,.45,h));c=mix(c,${glsl(L.up)}*1.6,smoothstep(.4,1.,h));vec2 p=n.xz/(abs(h)+.35);float a=texture2D(detail,p*.22+t*.012).b*texture2D(detail,p*.31-t*.017).b;c+=vec3(.5,.9,.8)*a*smoothstep(.35,.95,h)*2.6;float ang=atan(n.z,n.x);float ray=textureLod(detail,vec2(ang*.4775+t*.006,.3),1.).r*textureLod(detail,vec2(ang*1.2732-t*.01,.7),1.).r;c+=vec3(.2,.5,.5)*smoothstep(.22,.5,ray)*smoothstep(-.2,.8,h)*.7;c=c*sky.x+airSun*pow(s,40.)*.5;`
    // 實拍天空只有 2048 寬：用雜訊把取樣點推歪一點，再替雲補上細部，放大才不糊
    : `vec2 p=n.xz/(max(h,0.)+.25);vec4 k=texture2D(detail,p*.19+t*.0005),k2=texture2D(detail,p*.71-t*.0007),k3=texture2D(detail,p*2.3);vec3 c=heaven(normalize(n+vec3(k2.r-.5,(k3.r-.5)*.6,k.g-.5)*.011),0.);float mx=max(c.r,max(c.g,c.b)),wh=smoothstep(.5,.92,min(c.r,min(c.g,c.b))/mx);c*=1.+((k2.r-.5)*.5+(k3.r-.5)*.4)*wh*.55;c=mix(c,haze(n),smoothstep(.13,-.01,h)*.8);c=mix(c,low,smoothstep(-.03,-.22,h));c+=airSun*disc*(pow(s,7.)*.1+pow(s,90.)*.35+smoothstep(.99955,.9998,s)*18.);`}
      gl_FragColor=vec4(c,1.);}` })); airy(m.material); m.renderOrder = -10; m.frustumCulled = false; return m
}
function seaPlane(L) {
  const m = new THREE.Mesh(new THREE.RingGeometry(1, 4600, 64, 5).rotateX(-PI / 2), new THREE.ShaderMaterial({ uniforms: { t: U.t, detail: U.detail, sd: U.sunDir, wA: U.wA, wB: U.wB }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w;uniform float t;uniform sampler2D detail,wA,wB;uniform vec3 sd;${AIR}${MIRROR}${SEA(L)}void main(){vec3 col=sea(w,1.);vec4 m=mirror(w,seaR,2.5,1.75);col+=(m.rgb-heaven(seaR,2.5))*seaF*m.a;gl_FragColor=vec4(aerial(col,w-cameraPosition),1.);}` })); airy(m.material); glassy(m.material); m.position.y = -.6; return m
}

// ───────── 造景零件 ─────────
const bush = (c, n = 9) => { const R = rng(c.length + n), o = []; for (let i = 0; i < n; i++) o.push(part(G.ico(1), (p, q) => blend(c, '#e8ff9a', q.y * .35), 2, { p: [R(-1.1, 1.1), R(0, .8), R(-1.1, 1.1)], s: R(.45, .85), bump: .16 })); return merge(o) }
function balloon(a, b) { const o = [part(G.ball(28, 18), p => floor((atan2(p.z, p.x) / TAU + 1) * 12) % 2 ? a : b, 7, { p: [0, 7, 0], s: [4, 4.6, 4] }), part(G.tube(.9, .75, 1.1, 14), '#a8713c', 3, { p: [0, .3, 0] }), part(G.ring(.92, .12, 6, 20), '#7a4d26', 3, { p: [0, .85, 0], r: [PI / 2, 0, 0] })]; for (let k = 0; k < 6; k++) { const t = k / 6 * TAU; o.push(stick([cos(t) * .85, .8, sin(t) * .85], [cos(t) * 2.2, 3.4, sin(t) * 2.2], .04, .04, '#f7ead2')) } return merge(o) }
function lighthouse() { const o = [part(G.tube(3.4, 2.2, 20, 28, 10), p => floor((p.y + 40) / 3.4) % 2 ? '#f8f1e6' : '#d8433b', 10, { p: [0, 10, 0] }), part(G.tube(3, 3, .5, 28), '#5a4a50', 4, { p: [0, 20.2, 0] }), part(G.tube(1.5, 1.5, 2.6, 16), '#ffe9a0', 9, { p: [0, 21.8, 0] }), part(G.cone(2.3, 2.2, 24), '#c23a35', 0, { p: [0, 24.2, 0] }), part(G.ring(2.9, .08, 6, 30), '#f0d9a8', 4, { p: [0, 21.4, 0], r: [PI / 2, 0, 0] })]; for (let k = 0; k < 14; k++) o.push(stick([cos(k * .449) * 2.9, 20.4, sin(k * .449) * 2.9], [cos(k * .449) * 2.9, 21.4, sin(k * .449) * 2.9], .05, .05, '#f0d9a8', 4)); return merge(o) }
function boat() { const o = [part(G.ball(26, 12), p => p.y > .02 ? '#7a4a2c' : '#c94f42', 3, { s: [1.5, 1.1, 4.2] }), part(G.box(2.4, .16, 6.4), '#a87345', 3, { p: [0, .35, 0] }), stick([0, .3, 0], [0, 8.4, 0], .13, .08, '#6b432b', 3)]; const g = new THREE.PlaneGeometry(4.6, 6, 8, 8), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setXYZ(i, 0, y, x * (1 - (y + 3) / 8.5) + .6); a.setX(i, .75 * sin((x / 4.6 + .5) * PI)) } g.computeVertexNormals(); const b = g.clone(); b.index.array.reverse(); for (const f of [g, b]) o.push(part(f, p => floor((p.y + 20) / 1.1) % 2 ? '#fff1da' : '#ff8a5c', 7, { p: [0, 4.6, 0] })); return merge(o) }
function ruin() { const R = rng(4), o = []; for (let k = 0; k < 9; k++) o.push(part(G.box(1.7, 1.15, 1.6), '#b9b2a2', 10, { p: [R(-2.6, 2.6), .5 + (k > 5 ? 1.1 : 0), R(-1.6, 1.6)], r: [R(-.08, .08), R(-.4, .4), R(-.08, .08)] })); for (const x of [-2.4, 2.4]) for (let y = 0; y < 5; y++) o.push(part(G.box(1.25, 1.1, 1.25), y > 3 ? '#cfc7b4' : '#b9b2a2', 10, { p: [x + R(-.06, .06), .5 + y * 1.1, 0], r: [0, R(-.08, .08), 0] })); o.push(part(G.box(6.4, 1, 1.5), '#cfc7b4', 10, { p: [0, 6, 0] }), bush('#4f9a3c', 5).applyMatrix4(new THREE.Matrix4().makeTranslation(-2.4, 6.6, 0)), bush('#5aa843', 6).applyMatrix4(new THREE.Matrix4().makeTranslation(2.9, .5, 1))); return merge(o) }
function coral(c, seed) { // 枝條越分越細，末端淡色的珊瑚蟲頭
  const R = rng(seed), o = [], tip = C(c).lerp(C('#fff'), .55).getStyle(), grow = (p, d, l, r, n) => { const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]; o.push(stick(p, q, r, r * .78, n ? c : C(c).lerp(C('#fff'), .25).getStyle(), 8, 7)); if (!n) return o.push(part(G.ball(7, 5), tip, 8, { p: q, s: r * 1.02 })); for (let k = 0, m = n > 2 ? 4 : 3; k < m; k++) { const a = (k + R(.1, .9)) / m * TAU, w = n > 2 ? .95 : .62; grow(q, unit([d[0] + cos(a) * w, d[1] * .9 + R(.15, .6), d[2] + sin(a) * w]), l * R(.62, .86), r * .7, n - 1) } }
  grow([0, -.3, 0], [0, 1, 0], .9, .34, 3); return merge(o)
}
const kelp = () => { const o = []; for (let k = 0; k < 5; k++) { const g = new THREE.PlaneGeometry(.8, 16, 1, 12).translate(0, 8, 0), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); a.setXYZ(i, a.getX(i) * (1 - y / 19) + sin(y * .5 + k) * .6, y, cos(y * .4 + k * 2) * .6) } g.computeVertexNormals(); const b = g.clone(); b.index.array.reverse(); for (const f of [g, b]) o.push(part(f, p => blend('#1c6b3a', '#9fe05a', p.y / 16), 2, { p: [cos(k * 1.3) * 1.2, 0, sin(k * 1.3) * 1.2], r: [0, k * 1.2, 0] })) } return merge(o) }
const fish = (a, b) => merge([part(G.ball(14, 10), p => (sin(p.z * 5) > .2 ? a : b), 0, { s: [.32, .55, 1] }), part(G.cone(.5, .7, 4), a, 0, { p: [0, 0, 1.15], r: [-PI / 2, 0, 0], s: [.25, 1, 1] }), part(G.cone(.25, .5, 4), b, 0, { p: [0, .6, 0], s: [.2, 1, 1] }), ...[-1, 1].map(s => part(G.ball(8, 6), '#14202a', 0, { p: [s * .24, .14, -.62], s: .09 }))])
function whale() { const g = new THREE.SphereGeometry(1, 40, 24), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), t = max(0, z); a.setXYZ(i, x * (1 - t * .72), y * (1 - t * .75) + t * t * .3, z * 2.5) } g.computeVertexNormals(); const o = [part(g, (p, n) => p.y < -.22 ? (sin(p.x * 26) > .35 ? '#b9d3df' : '#e6f2f6') : '#3f6f94', 5, { s: 9 })]; for (const s of [-1, 1]) o.push(part(G.ball(18, 10), '#365f80', 5, { p: [s * 9.5, -3, -6], s: [5.4, .5, 2.1], r: [0, s * -.5, s * -.35] }), part(G.ball(16, 10), '#365f80', 5, { p: [s * 3.6, 3.2, 23.6], s: [3.7, .45, 1.9], r: [0, s * .55, 0] }), part(G.ball(10, 8), '#10181f', 0, { p: [s * 7.4, -1.2, -13.6], s: .5 })); return merge(o) }

/** 小木屋：雪山是積雪屋頂，海島是茅草屋頂 */
function hut(roof, kind, wall = '#6b4a30') { const o = [part(G.box(6.4, .8, 5), '#7d766c', 10, { p: [0, -.2, 0] }), part(G.box(6, 3, 4.6), wall, 3, { p: [0, 1.6, 0] }), part(G.box(1.1, 2.1, .2), '#3a2618', 3, { p: [-1.4, 1.2, 2.32] })]; for (const x of [.6, 2]) o.push(part(G.box(.95, .95, .14), '#ffd48a', 9, { p: [x, 1.9, 2.32] }), part(G.box(1.2, .12, .24), '#3a2618', 3, { p: [x, 1.36, 2.34] })); for (let i = 0; i < 7; i++) for (const z of [-2.32, 2.32]) o.push(part(G.tube(.2, .2, 6.3, 8), wall, 3, { p: [0, .35 + i * .43, z], r: [0, 0, PI / 2] })); const tri = new THREE.CylinderGeometry(2.62, 2.62, 5.9, 3, 1).rotateZ(PI / 2).rotateX(-PI / 2); o.push(part(tri, wall, 3, { p: [0, 3.95, 0], s: [1, .62, 1] })); for (const z of [-1, 1]) o.push(part(new THREE.BoxGeometry(7.4, .42, 3.9, 14, 1, 8), roof, kind, { p: [0, 4.5, z * 1.5], r: [z * .62, 0, 0], bump: kind === 5 ? .02 : 0 })); o.push(part(G.box(.8, 2, .8), '#8a8078', 10, { p: [1.8, 5.4, -.9] })); return merge(o) }
const wood = ([a, b, c, r0, r1], col) => merge([stick(a, b, r0, (r0 + r1) / 2, col, 14), stick(b, c, (r0 + r1) / 2, r1, col, 14)])

// ───────── 組裝一個關卡的場景 ─────────
let props
const TREES = { broad: '#54432f', pine: '#3d2c20', palm: '#7d6a52' }, SEEDS = { A: 3, B: 11, C: 23 }
const PROPS = {
  hutS: () => hut('#eef3fa', 5), hutT: () => hut('#a88a55', 3, '#7a5a3a'), balloonA: () => balloon('#b8402f', '#e8dcc4'), balloonB: () => balloon('#2f5f94', '#d9b25a'), lighthouse, boat, ruin,
  coralA: () => coral('#ff6a55', 3), coralB: () => coral('#ffb23e', 9), coralC: () => coral('#f08adf', 14), kelp, fishA: () => fish('#d9822f', '#efe6d6'), fishB: () => fish('#3a66b0', '#d9c04a'), fishC: () => fish('#a9b4bc', '#5d6f7c'), whale,
}
for (const [n, k] of Object.entries(SEEDS)) { PROPS['shrub' + n] = () => FLORA.shrub(k); PROPS['tuft' + n] = () => FLORA.tuft(k); PROPS['dry' + n] = () => FLORA.tuft(k, 'dry'); PROPS['fern' + n] = () => FLORA.fern(k); for (const t in TREES) PROPS[t + n] = () => FLORA[t](k) }
/** 建場景。回傳 { scene, update(dt, camera), dispose } */
/** 隧道口的裝飾，中心在管子中央，朝 +z 是外面 */
function portal(look, R) {
  const o = [], at = (a, r, z = 0) => [cos(a) * r, sin(a) * r, z]
  if (look === 'candy') { o.push(part(G.ring(2.62, .2, 10, 60), '#7c5a2e', 3)); for (let i = 0; i < 74; i++) { const a = i / 74 * TAU, r = 2.62 + R(-.28, .34); o.push(part(G.ico(1), ['#3f8a2f', '#58a53c', '#2f7030'][i % 3], 2, { p: at(a, r, R(-.1, .3)), s: [R(.22, .4), R(.12, .2), R(.1, .2)], r: [0, 0, a + R(-1, 1)] })) } for (let i = 0; i < 19; i++) { const a = i / 19 * TAU + .1, c = ['#ff5f9a', '#ffd23a', '#ff7a3d', '#ffffff', '#c77bff'][i % 5], z = .38, q = at(a, 2.62 + R(-.16, .2), z), w = R(.15, .24); for (let j = 0; j < 5; j++) { const b = j / 5 * TAU + i; o.push(part(G.ball(8, 6), c, 0, { p: [q[0] + cos(b) * w, q[1] + sin(b) * w, z], s: [w * .78, w * .52, .05], r: [0, 0, b] })) } o.push(part(G.ball(8, 6), '#ffb300', 0, { p: [q[0], q[1], z + .05], s: w * .36 })) } }
  if (look === 'sunset') { const wood = () => ['#7a5433', '#8d6540', '#6b4729'][floor(R(3))], beam = (a, b, w) => o.push(stick(a, b, w, w, wood(), 3)); for (const s of [-1, 1]) { beam([s * 2.95, -3.1, .1], [s * 2.75, 2.75, .1], .26); beam([s * 2.8, 1.5, .1], [s * 1.3, 2.9, .1], .14); beam([s * 2.9, -1.1, .3], [s * 2.9, -1.1, -1.2], .15); o.push(part(G.box(.26, .36, .26), '#ffb347', 9, { p: [s * 2.35, 2.05, .5] }), part(G.cone(.24, .2, 4), '#2b211a', 4, { p: [s * 2.35, 2.33, .5], r: [0, PI / 4, 0] }), part(G.box(.3, .05, .3), '#2b211a', 4, { p: [s * 2.35, 1.85, .5] })) } beam([-3.5, 2.85, .1], [3.5, 2.95, .1], .3); beam([-3.1, 3.4, -.1], [3.2, 3.3, -.1], .18); o.push(part(G.ring(2.5, .1, 8, 50), '#4b3320', 3)); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) o.push(part(G.ball(8, 6), '#2b2b2e', 4, { p: [s * 2.8, 2.6 - i * 1.5, .36], s: .06 })) }
  if (look === 'sky') { for (let i = 0; i < 52; i++) { const a = i / 52 * TAU + R(-.05, .05), l = R(.5, 1.5), r = 2.5 + l * .42; o.push(part(G.cone(R(.16, .32), l, 5), ['#dff3ff', '#bfe4fb', '#9fd4f5'][i % 3], 0, { p: at(a, r, R(-.1, .25)), r: [R(-.25, .25), 0, a - PI / 2 + R(-.25, .25)] })) } for (let i = 0; i < 15; i++) { const a = PI * (.16 + .68 * i / 14), q = at(a, 2.42, .15), l = R(.35, .95) * sin(a); o.push(part(G.cone(.085, l, 6), '#e9f8ff', 0, { p: [q[0], q[1] - l / 2, .15], r: [PI, 0, 0] })) } o.push(part(G.ring(2.55, .22, 8, 40), '#eef8ff', 5)) }
  if (look === 'ocean') { o.push(part(G.ring(2.52, .2, 12, 64), '#b98a45', 4), part(G.ring(2.66, .09, 8, 64), '#e0b667', 4, { p: [0, 0, .22] })); for (let i = 0; i < 16; i++) o.push(part(G.tube(.1, .1, .16, 6), '#e8c98a', 4, { p: at(i / 16 * TAU, 2.55, .26), r: [PI / 2, 0, 0] })) }
  return merge(o)
}
/** 吞掉大圓管的鯨魚：嘴在入口，身體沿著管子彎，尾巴在出口上方 */
function gulp(T, m) {
  const r0 = m.wide / PI, L = m.to - m.from, a = m.from + L * .17, b = m.to - L * .2, seg = 60, n = 52, pos = [], col = [], idx = [], top = C('#2f4a63'), dark = C('#1c3046'), pale = C('#dfe5e2'), groove = C('#8fa3ab'), prof = q => r0 * (q < .3 ? 1.12 + .62 * smooth(q / .3) : 1.74 - .62 * smooth((q - .3) / .7))
  const spotW = (q, t, k = 1) => { const u = a + (b - a) * q, F = frame(T, HUB, u), c = add(F.p, F.n, r0), up = -cos(t), R = prof(q) * k, high = up > 0 ? 1 + .26 * up * sin(PI * min(1, q * 1.25)) : 1 + .12 * -up * sin(PI * min(1, q * 1.6)), lip = (1 - smooth(q / .1)) * (up > 0 ? 7.5 * up ** 1.4 : 3.6 * (-up) ** 2); return { p: add(add(add(c, F.r, sin(t) * R * (1 + .1 * sin(PI * q))), F.n, up * R * high), F.f, -lip), F, up } }
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= n; j++) { const q = (i / seg) ** 1.25, t = j / n * TAU, s = spotW(q, t), side = s.up; pos.push(...s.p); const c = side > -.18 ? top.clone().lerp(dark, .5 + .5 * sin(q * 31 + t * 5) * sin(t * 9 + q * 13)) : (j % 2 ? pale : groove).clone(); if (q > .93) c.lerp(dark, .4); col.push(c.r, c.g, c.b) }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n; j++) { const e = i * (n + 1) + j, f = e + n + 1; idx.push(e, e + 1, f, e + 1, f + 1, f) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const inner = g.clone(); inner.index.array.reverse(); inner.attributes.normal.array.forEach((v, i, A) => A[i] = -v)
  const skin = merge([[g, 1], [inner, .55]].map(([x, dim]) => { const y = part(x, '#ffffff', 12), A = y.attributes.color.array; for (let i = 0; i < A.length; i++) A[i] = col[x.index.array[i / 3 | 0] * 3 + i % 3] * dim; return y }))
  const bits = [], eyeAt = [-1, 1].map(s => spotW(.13, PI + s * 1.22, 1.01)); eyeAt.forEach(({ p, F }, i) => { const s = i ? -1 : 1, out = F.r.map(v => v * s), q = add(p, out, -.05); bits.push(part(G.ball(20, 14), '#0a0d12', 0, { p: q, s: [.52, .52, .52] }), part(G.ball(20, 14), '#31485d', 12, { p: add(q, out, -.2), s: [.78, .82, .78] }), part(G.ball(10, 8), '#ffffff', 9, { p: add(add(add(q, out, .36), F.n, .22), F.f, -.24), s: .1 })) })
  for (let j = 0; j < 26; j++) { const t = PI + (j / 25 - .5) * 2.5, A = spotW(.012, t, .97), B = add(A.p, A.F.n, -1.5 * max(.25, A.up)); bits.push(stick(A.p, B, .13, .03, '#e9e2cf', 3)) } // 鯨鬚
  const fin = (q, s, l, w, lift) => { const S = spotW(q, PI + s * 1.9), F = S.F, o = new THREE.Object3D(), dir = unit(add(add(F.r.map(v => v * -s), F.n, lift), F.f, .5)), y = unit(cross(dir, F.f)), x = part(G.ball(22, 12), '#27405a', 12, { s: [l, .28, w] }); const M = new THREE.Matrix4().makeBasis(V(...dir), V(...unit(cross(unit(cross(dir, y)), dir))), V(...unit(cross(dir, y)))).setPosition(...add(S.p, dir, l * .7)); x.applyMatrix4(M); bits.push(x) }; for (const s of [-1, 1]) fin(.34, s, 5.2, 1.5, -.35)
  const E = frame(T, HUB, b), C0 = add(add(E.p, E.n, r0 * 2.3), E.f, -2), rise = unit(add(E.f.map(v => v * .7), [0, 1, 0])); bits.push(stick(add(C0, E.f, -8), add(C0, rise, 5), 2.4, .7, '#27405a', 12)); for (const s of [-1, 1]) { const x = part(G.ball(26, 12), '#22394f', 12, { s: [3.6, .3, 1.5] }), d = unit(add(E.r.map(v => v * s), rise, .42)), z = unit(cross(d, rise)), y = unit(cross(z, d)); x.applyMatrix4(new THREE.Matrix4().makeBasis(V(...d), V(...z), V(...y)).setPosition(...add(add(C0, rise, 5.4), d, 3.1))); bits.push(x) }
  return [{ g: skin, a, b }, { g: merge(bits), a: a - 4, b: b + 8 }]
}

export function makeWorld(T, renderer, cuts = []) {
  U.detail.value ??= detailTexture(); [U.wA.value, U.wB.value] = waterMaps(renderer); props ??= {}
  const look = T.look, L = LOOKS[look], kind = L.land, scene = new THREE.Scene(), R = rng(T.seed + 99), junk = [], keep = o => (junk.push(o), o), M4 = new THREE.Matrix4(), ticks = [], near = [], broken = cuts.map(() => [])
  const dir = V(...L.sun[2]).normalize(), az = atan2(dir.z, dir.x), el = L.sky[1] * PI / 180, hot = C(L.sun[0]).multiplyScalar(L.sun[1] / PI), hz = L.haze && C().setRGB(...L.haze); U.sunDir.value.copy(dir); U.orb.value.set(cos(az) * cos(el), sin(el), sin(az) * cos(el)); U.sky.value.set(L.sky[0], az, L.sky[2], L.sky[3] || 0); U.air.value.set(...L.air, L.haze ? 0 : 1); U.airSun.value.copy(hot); U.hue.value = L.haze ? [hz, hz, hz] : [C(L.low), C(L.mid), C(L.up)].map(c => c.multiplyScalar(L.sky[0]))
  U.lit.value.copy(hot).lerp(C().setScalar(hot.g), .65).multiplyScalar(.55).add(C().setRGB(.42, .44, .48)); if (!L.haze) U.lit.value.multiply(C().setRGB(.5, .95, 1))
  scene.fog = new THREE.Fog('#fff', 1, 2000); const dome = skyDome(L, look); keep(dome.geometry); keep(dome.material); scene.add(dome)
  // 環境光和反射都來自這片天空。實拍天空載好之後要再呼叫一次
  let env; const light = () => { const e = new THREE.Scene(), gen = new THREE.PMREMGenerator(renderer), k = dome.material.uniforms.disc; env?.dispose(); k.value = 0; e.add(dome.clone()); env = gen.fromScene(e, 0, 1, 2500); k.value = 1; scene.environment = env.texture; gen.dispose() }; light()
  const sun = new THREE.DirectionalLight(L.sun[0], L.sun[1]), dusk = new THREE.DirectionalLight('#fff', 0); sun.position.set(...L.sun[2]).multiplyScalar(60); scene.add(sun, sun.target, dusk, dusk.target)
  // 山坡
  const land = makeLand(T, kind), gm = keep(groundMat(kind, U, L)), stone = keep(rockMat(kind, U)), leaf = keep(leafMat(U, kind, 420)), grass = keep(leafMat(U, kind, 62))
  for (const g of land.geos) { const m = new THREE.Mesh(keep(g), gm); m.receiveShadow = m.castShadow = true; scene.add(m) }
  if (L.sea) { const s = seaPlane(L); keep(s.geometry); keep(s.material); scene.add(s); ticks.push(c => { s.position.x = c.x; s.position.z = c.z }) }
  const pm = keep(propMat()), P = profile(look), N = T.n, paint = COLORS.slice(0, N), wm = paint.map((_, k) => keep(waterMat(look, k))), lm = paint.map(c => keep(laneMat(look, c[1]))), tm = paint.map(c => keep(laneMat(look, c[1], 'tube')))

  // 水道：分段成塊，看不到的不畫；斷橋的缺口留空
  const wet = look === 'sunset' ? [-1.8, -1.45, -.8, 0, .8, 1.45, 1.8] : [-1.62, -1.3, -.75, 0, .75, 1.3, 1.62], strips = [[P.inner, 0], ...P.rims.map(r => [r, 1]), [P.outer, 2]], waterStrip = [[wet.map(x => [x, max(bed(look, x) + .03, .15)]), 0]]
  for (let k = 0; k < N; k++) {
    const l = T.lanes[k], n = l.P.length, ends = [...T.tubes[k].flat(), ...T.merges.flatMap(m => [m.from, m.to])]; let run = []
    const flush = () => { if (run.length < 2) { run = []; return } const shut = curlAt(T, k, (run[0] + run.at(-1)) / 2); if (mergeAt(T, (run[0] + run.at(-1)) / 2)) { run = [run.at(-1)]; return } for (const [st, m, o] of shut ? [[TUBE, tm[k], 0], [TUBEW, wm[k], 2]] : [[strips, lm[k], 0], [waterStrip, wm[k], 2]]) { const x = new THREE.Mesh(keep(sweep(T, k, run, st, look)), m); x.renderOrder = o; x.userData.u = [run[0], run.at(-1)]; near.push(x); cuts.forEach((c, i) => c.k === k && run[0] >= c.a - .01 && run.at(-1) <= c.b + .01 && broken[i].push(x)); if (!o) x.receiveShadow = x.castShadow = true; else x.receiveShadow = true; scene.add(x) } run = [run.at(-1)] }
    for (let u = 0; u < n - 1;) {
      if (l.tag[floor(u)] === 'gap') { flush(); run = []; while (l.tag[floor(u)] === 'gap') u++; continue }
      run.push(u); if (run.length > 26 || ends.includes(u) || cuts.some(c => c.k === k && (u === c.a || u === c.b))) flush(); const bend = hypot(l.kn[floor(u)], l.kr[floor(u)]); const go = bend > .12 ? .8 : bend > .05 ? 1.5 : 2.8, stop = [...ends, ...cuts.flatMap(c => c.k === k ? [c.a, c.b] : [])].filter(q => q > u && q < u + go).sort((a, b) => a - b)[0]; u = stop ?? u + go
    }
    run.push(n - 1.001); flush()
  }
  // 合流區：一整片寬水道，或是大家擠在一起的大圓管
  const hubM = keep(laneMat(look, '#ffffff', 'hub', N)), caveM = keep(laneMat(look, '#ffffff', 'cave', N, T.merges.find(m => m.kind === 'pipe').wide)), hubW = keep(waterMat(look, HUB)), caveW = keep(waterMat(look, HUB, '1.'))
  for (const m of T.merges) { const S = wideStrips(m), Ww = wideWater(m); for (let a = m.from; a < m.to - 1; a += 22) { const b = min(m.to, a + 22), rows = Array.from({ length: 12 }, (_, i) => a + (b - a) * i / 11); for (const [st, mat, o] of [[S, m.kind === 'pipe' ? caveM : hubM, 0], [Ww, m.kind === 'pipe' ? caveW : hubW, 2]]) { const x = new THREE.Mesh(keep(sweep(T, HUB, rows, st, look)), mat); x.renderOrder = o; x.userData.u = [a, b]; x.receiveShadow = true; x.castShadow = !o; near.push(x); scene.add(x) } } }
  // 隧道口：海島是花圈、夕陽是礦坑木架、雪山是冰柱、海底是銅管法蘭
  { const g = keep(portal(look, R)), spots = T.tubes.flatMap((q, k) => q.flatMap(([a, b]) => [[k, a, 1], [k, b, -1]])), pipe = T.merges.find(m => m.kind === 'pipe'), long = pipe.to - pipe.from; if (look !== 'ocean') spots.push([HUB, pipe.from + long * .2, 1], [HUB, pipe.to - long * .2, -1])
    for (const [k, u, d] of spots) { const o = new THREE.Mesh(g, pm), F = frame(T, k, u), r = k === HUB ? pipe.wide / PI : PIPE; o.matrixAutoUpdate = false; o.matrix.makeBasis(V(...F.r).multiplyScalar(d), V(...F.n), V(...F.f).multiplyScalar(-d)).setPosition(...add(F.p, F.n, r)).scale(V(r / PIPE, r / PIPE, r / PIPE)); o.castShadow = true; o.userData.u = [u - 2, u + 2]; near.push(o); scene.add(o) }
    if (look === 'ocean') for (const q of gulp(T, pipe)) { const o = new THREE.Mesh(keep(q.g), pm); o.castShadow = true; o.userData.u = [q.a, q.b]; near.push(o); scene.add(o) } }
  // 漩渦碗與入口
  const B = T.bowl, bowlG = [], prof = Array.from({ length: 26 }, (_, i) => { const r = 3.4 + (B.R0 + 4.2 - 3.4) * i / 25; return [r, B.y(r)] }), lathe = pts => { const pos = [], nor = [], q = [], idx = [], N = 96; pts.forEach(([r, y], j) => { const a = pts[max(0, j - 1)], b = pts[min(pts.length - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy); for (let i = 0; i <= N; i++) { const t = i / N * TAU, c = cos(t), s = sin(t); pos.push(B.hub[0] + c * r, B.hub[1] + y, B.hub[2] + s * r); nor.push(-dy / l * c, dx / l, -dy / l * s); q.push(r - B.R0, 0, t / TAU, 0) } }); for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); return keep(g) }
  const bowlM = keep(patch(new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide }), 'attribute vec4 q;varying vec4 vQ;varying vec3 vL;', 'vQ=q;vL=position;', 'varying vec4 vQ;varying vec3 vL;float H;', { color_fragment: `float r=vQ.x+${B.R0.toFixed(1)},a=atan(vL.z-(${B.hub[2].toFixed(2)}),vL.x-(${B.hub[0].toFixed(2)}))/6.2832;float k=floor(fract(a*2.+r*.035)*${N}.);vec3 cs[${N}]=vec3[${N}](${paint.map(c => glsl(c[1])).join()});vec4 d=texture2D(detail,vec2(a*14.,r*.09));float ed=abs(fract(fract(a*2.+r*.035)*${N}.)-.5);vec3 c=mix(cs[int(k)]*.62,vec3(.62),.12+.4*step(.43,ed));float ring=smoothstep(.12,.06,abs(fract(r/4.)*4.-2.));c*=(1.-.35*ring)*(.86+.3*d.r);c*=.75+.5*texture2D(detail,vec2(a*5.,r*.04)).r;H=-ring;diffuseColor.rgb=c;`, roughnessmap_fragment: 'float roughnessFactor=.24;', normal_fragment_maps: 'normal=bumpy(normal,H,.04);' }))
  const bowl = new THREE.Mesh(lathe(prof), bowlM); bowl.receiveShadow = true; scene.add(bowl)
  const bw = keep(patch(new THREE.MeshStandardMaterial({ color: L.water[0], ...CLEAR }), 'varying vec3 vL;', 'vL=position;', 'uniform sampler2D wA,wB;varying vec3 vL;float foam,roof;vec2 slope;', {
    color_fragment: `roof=0.;vec2 v=vL.xz-vec2(${B.hub[0].toFixed(2)},${B.hub[2].toFixed(2)});float r=length(v),a=atan(v.y,v.x)/6.2831853,sw=t*(.1+1.1/(r+3.))-5./(r*.12+1.);vec2 u1=vec2(r*.07,a*4.-sw*1.6),u2=vec2(r*.17+.3,a*10.-sw*5.),u3=vec2(r*.42,a*24.-sw*13.);
      vec2 dx=dFdx(v),dy=dFdy(v);float R=max(r,.5);vec2 gx=vec2(dot(v,dx)/R,(v.x*dx.y-v.y*dx.x)/(R*R)/6.2831853),gy=vec2(dot(v,dy)/R,(v.x*dy.y-v.y*dy.x)/(R*R)/6.2831853);
      #define W(m,u,p,q) textureGrad(m,u,gx*vec2(p,q),gy*vec2(p,q))
      vec4 a1=W(wA,u1,.07,4.),a2=W(wA,u2,.17,10.),a3=W(wA,u3,.42,24.);slope=(W(wB,u1,.07,4.).xy-.5)+(W(wB,u2,.17,10.).xy-.5)*.9+(W(wB,u3,.42,24.).xy-.5)*.5;
      foam=(a1.g*.6+a2.g*.8)*smoothstep(.36,.66,a1.b)*(.4+a3.g*1.2)+smoothstep(10.,3.,r)*(.35+a2.g+a3.g*.6)+smoothstep(24.,27.5,r)*(.2+a2.g*.9);foam=clamp(foam,0.,1.);diffuseColor.rgb=mix(diffuseColor.rgb*(.5+.6*a1.r),vec3(.9,.94,.96)*(.8+.25*a3.b),foam);diffuseColor.a=mix(.36+.2*a1.r,.95,foam);`,
    roughnessmap_fragment: 'float roughnessFactor=mix(.05,.8,foam);', normal_fragment_maps: 'vec3 Tr=normalize(vec3(v.x,0.,v.y)),Ta=vec3(-Tr.z,0.,Tr.x);normal=normalize(normal+(viewMatrix*vec4(Tr*slope.x+Ta*slope.y,0.)).xyz*1.1);', opaque_fragment: WET, fog_fragment: THIN }))
  const pool = new THREE.Mesh(lathe(prof.slice(0, 23).map(([r, y]) => [r, y + .14])), bw); pool.renderOrder = 2; scene.add(pool)
  { const rows = 16, cols = 13, pos = [], q = [], idx = [], mid = frame({ ...T, end: 1e9 }, HUB, T.end - 1.01), wide = T.merges.at(-1).thin
    for (let j = 0; j <= rows; j++) { const w = j / rows * 26, F = frame(T, BOWL, T.end + w), e = smooth(w / 26), half = wide * (1 - e) + 4.6 * e; for (let i = 0; i < cols; i++) { const x = (i / (cols - 1) * 2 - 1) * half, a = add(add(add(mid.p, mid.f, w), mid.r, x), [0, 1, 0], -.12 + 1.1 * (abs(x) / half) ** 8), b = add(add(F.p, F.r, x), F.n, -.02); pos.push(...mix(a, b, e)); q.push(x * .4, w, T.end + w, 0) } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + cols; idx.push(a, a + 1, b, a + 1, b + 1, b) } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); g.computeVertexNormals(); const f = new THREE.Mesh(g, keep(laneMat(look === 'ocean' ? 'candy' : look, '#ffffff'))); scene.add(f); const h = g.clone(); h.translate(0, .12, 0); keep(h); const w = new THREE.Mesh(h, keep(waterMat(look, 9))); w.renderOrder = 2; scene.add(w) }

  // 找空位：離所有水道都夠遠才放
  const grid = new Map(), cell = 12, key = (x, z) => floor(x / cell) + ',' + floor(z / cell); T.lanes.forEach(l => { for (let i = 0; i < l.P.length; i += 4) { const p = l.P[i], k = key(p[0], p[2]); grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]) } }); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, p = [B.hub[0] + cos(a) * B.R0, B.hub[1], B.hub[2] + sin(a) * B.R0], k = key(p[0], p[2]); grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]) }
  const clear = (p, r, up = r, down = r) => { const n = Math.ceil((r + 2) / cell); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of grid.get(floor(p[0] / cell) + i + ',' + (floor(p[2] / cell) + j)) || []) if (hypot(q[0] - p[0], q[2] - p[2]) < r + 3.5 && q[1] > p[1] - down - 3 && q[1] < p[1] + up + 5) return false; return true }
  const CH = 24, lots = Array.from({ length: CH }, () => ({})), put = (name, u, p, s = 1, ry = 0, tilt = 0, tone = 1) => { const c = clamp(floor(u / T.length * CH), 0, CH - 1), m = M4.clone().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, 0, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s)); m.tone = tone; (lots[c][name] ??= []).push(m) }
  const beside = (u, side, gap, y = 0) => { const i = min(floor(u), T.end - 1), F = T.hub.F[i], r = unit(cross(F, [0, 1, 0])), e = side < 0 ? 0 : N - 1, o = T.lanes[e].P[i]; return add(add(o, r, side * gap), [0, 1, 0], y) }
  const pick = a => a[floor(R(a.length))], three = n => ['A', 'B', 'C'].map(k => n + k)
  /** 撒在地面上：離賽道 near～far 公尺（越近越多）；避開水道、海面和陡坡 */
  const grow = (names, n, near, far, size, { r = 1, up = 1, steep = .7, low = 1.5, high = 1e9, sink = .1, bias = 1.6, clump = 0, lean = 0, flat } = {}) => { for (let i = 0, k = 0; k < n && i < n * 4; i++) {
    const u = R(T.length), side = R() < .5 ? -1 : 1, d = near + (far - near) * R() ** bias, o = u < T.end ? beside(u, side, d) : (a => [B.hub[0] + cos(a) * (B.R0 + d), 0, B.hub[2] + sin(a) * (B.R0 + d)])(R(TAU)), x = o[0], z = o[2]; if (!land.inside(x, z)) continue
    const y = land.height(x, z), s = R(...size); if (y < low || y > high || land.slope(x, z) > steep || clump && sin(x * .061 + 1) * cos(z * .053) + sin(x * .021 + z * .031) < R(-1.2, 1.2) * (1 - clump) + clump * .35 || !clear([x, y, z], r * s, up * s, 0)) continue
    put(pick(names), u, [x, y - sink * s, z], flat ? [s, s * R(...flat), s * R(.8, 1.2)] : s, R(TAU), lean ? R(-lean, lean) : 0, R(.72, 1.12)); k++ } }
  // 支柱：從水道底部往下，碰到別條水道就不放
  const poles = COLORS.map(() => []), feet = [], hoops = []
  for (let k = 0; k < N; k++) for (let u = 16 + k * 7; u < T.end - 8; u += 31) { const z = mergeAt(T, u), F = z ? onWall(frame(T, HUB, u), z.kind === 'pipe' ? 0 : T.off(k) * z.at(u).h / z.wide, -.12, z.at(u).c) : frame(T, k, u); if (F.n[1] < .82 || T.lanes[k].tag[floor(u)] || z && (z.kind === 'pipe' ? k !== 1 : k % 3) || hypot(F.p[0] - B.hub[0], F.p[2] - B.hub[2]) < B.R0 + 6) continue; const top = add(F.p, F.n, -.3); let low = land.height(top[0], top[2]) - .6; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get(floor(top[0] / cell) + i + ',' + (floor(top[2] / cell) + j)) || []) if (q[1] < top[1] - 2 && hypot(q[0] - top[0], q[2] - top[2]) < 4.6) low = max(low, q[1] + 99); if (low > top[1] - 2.2) { for (const s of [-1]) hoops.push([k, u]); continue } poles[k].push([top, low]); feet.push([top[0], low + .6, top[2]]) }
  const unitPole = keep(G.tube(1, 1, 1, 14)), post = keep(part(unitPole, look === 'sunset' ? '#6b5038' : '#b9bdbd', look === 'sunset' ? 3 : 0)), base = keep(part(G.tube(1, .86, 1, 14), look === 'sky' ? '#e8eef4' : '#9a958c', look === 'sky' ? 5 : 10)), all = poles.flat(), solid = (g, n) => { const im = new THREE.InstancedMesh(g, pm, n); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im }
  if (all.length) { const im = solid(post, all.length), f = solid(base, all.length); all.forEach(([a, low], i) => { im.setMatrixAt(i, M4.compose(V(a[0], (a[1] + low) / 2, a[2]), new THREE.Quaternion(), V(.3, a[1] - low, .3))); f.setMatrixAt(i, M4.compose(V(feet[i][0], feet[i][1] - .3, feet[i][2]), new THREE.Quaternion(), V(.85, 1.3, .85))) }) }

  const fam = { tropic: 'B', snow: 'A', sunset: 'C', ocean: 'B' }[kind], rocks = Object.keys(ROCK).filter(n => n[0] === fam)
  if (kind === 'tropic') {
    grow([...three('broad'), ...three('palm'), 'broadA'], 1500, 7, 230, [.8, 1.6], { r: 3, up: 10, clump: .42, steep: .95, sink: .15 }); grow(three('palm'), 260, 5, 120, [.75, 1.25], { r: 2.6, up: 10, high: 60, lean: .12 }); grow(three('shrub'), 1700, 2.5, 110, [.7, 2.4], { up: 1.4, sink: .2, steep: 1.1 })
    grow(rocks, 170, 3, 110, [.6, 3.4], { up: 1, steep: 2, sink: .35, flat: [.6, 1], bias: 2 }); grow(three('tuft'), 22000, .6, 46, [.6, 1.5], { r: .3, bias: 1.5, steep: 1, low: 5 }); grow(three('fern'), 900, 1.5, 40, [.8, 1.9], { r: .6, bias: 1.5, steep: 1, low: 4, clump: .3 }); grow(['hutT'], 12, 14, 60, [.9, 1.15], { r: 5, up: 7, steep: .3, sink: .05 })
  }
  if (kind === 'snow') {
    grow(three('pine'), 1150, 7, 230, [.7, 1.6], { r: 2.8, up: 13, clump: .55, sink: .1, steep: .85 }); grow(rocks, 300, 3, 170, [.6, 5], { up: 1.1, steep: 3, sink: .3, flat: [.7, 1.4], bias: 1.7 }); grow(three('shrub'), 160, 3, 50, [.5, 1.1], { up: 1.3 }); grow(['hutS'], 12, 14, 70, [.9, 1.2], { r: 5, up: 7, steep: .4, sink: .02 })
  }
  if (kind === 'sunset') {
    grow(rocks, 420, 3, 190, [.7, 7], { up: 1.3, steep: 3, sink: .3, flat: [.7, 1.7], bias: 1.8 }); grow(three('palm'), 170, 6, 120, [.75, 1.3], { r: 2.6, up: 10, steep: .5, lean: .1, clump: .3 }); grow(three('shrub'), 900, 2.5, 120, [.4, 1.3], { up: 1.3, clump: .3 }); grow(three('dry'), 8000, 1, 48, [.45, 1], { r: .3, bias: 1.4, steep: .9, clump: .4 }); grow(['ruin'], 7, 12, 60, [.9, 1.3], { r: 5, up: 8, steep: .4 })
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
    const rock = ROCK[name], p = rock || build(name), tree = p.leaf, small = /tuft|dry|fern|shrub|coral|kelp/.test(name), layers = rock ? [[rock, stone, 1], [ROCK[name.toLowerCase()], stone, 2]] : tree ? [[p.leaf, /tuft|dry|fern/.test(name) ? grass : leaf], ...p.trunk ? [[p.wood ??= wood(p.trunk, TREES[name.slice(0, -1)]), pm]] : []] : [[p, pm]]
    for (const [g, m, lod] of layers) { const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((q, i) => { im.setMatrixAt(i, q); if (m === leaf || m === grass) im.setColorAt(i, tone.setRGB(q.tone * 1.05, q.tone, q.tone * .92)) }); im.computeBoundingSphere(); im.castShadow = !/tuft|dry|fern|boat|balloon/.test(name); im.userData.lod = lod; im.receiveShadow = true; im.userData.u = [c * T.length / CH, (c + 1) * T.length / CH]; im.userData.small = small; near.push(im); scene.add(im) } } })
  // 魚群繞著水道游
  if (look === 'ocean') { const kinds = ['fishA', 'fishB', 'fishC'].map(build), sets = kinds.map((g, j) => { const n = 130, im = new THREE.InstancedMesh(g, pm, n), seed = Array.from({ length: n }, (_, i) => ({ u: floor(i / 13) * 150 + R(-6, 6) + j * 50 + 30, a: floor(i / 13) % 2 ? 1 : -1, o: [R(-4, 4), R(-3, 3), R(-7, 7)], g: R(6, 15), s: R(.6, 1.1), p: R(9) })); im.frustumCulled = false; scene.add(im); return [im, seed] }); ticks.push((c, t, first) => { if (first) for (const [im, seed] of sets) { seed.forEach((f, i) => { const u = clamp(f.u + 26 * sin(t * .22 + floor(i / 13)), 5, T.end - 5), p = beside(u, f.a, f.g * .6 + 9, 1), dir = cos(t * .22 + floor(i / 13)) > 0 ? 0 : PI, F = T.hub.F[floor(u)]; im.setMatrixAt(i, M4.compose(V(p[0] + f.o[0] * .7, p[1] + f.o[1] + sin(t * 1.4 + f.p) * .5, p[2] + f.o[2]), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), atan2(-F[0], -F[2]) + dir + sin(t * 9 + f.p) * .16), V(f.s, f.s, f.s))) }); im.instanceMatrix.needsUpdate = true } }) }
  { // 對準賽道方向，範圍剛好包住整條賽道
    const c = T.hub.P[floor(T.end / 2)], s = dusk.shadow, cam = s.camera, q = V(); dusk.target.position.set(...c); dusk.position.copy(dusk.target.position).addScaledVector(dir, 900); cam.up.set(0, 0, -1); cam.position.copy(dusk.position); cam.lookAt(dusk.target.position); cam.updateMatrixWorld(true); const box = new THREE.Box3()
    for (const l of T.lanes) for (let i = 0; i < l.P.length; i += 8) box.expandByPoint(q.set(...l.P[i]).applyMatrix4(cam.matrixWorldInverse)); box.expandByPoint(q.set(...B.hub).applyMatrix4(cam.matrixWorldInverse)); box.expandByScalar(75)
    Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: 1, far: 1900 }); cam.updateProjectionMatrix(); const w = box.max.x - box.min.x, h = box.max.y - box.min.y, k = min(4096 / max(w, h), 4); s.mapSize.set(floor(w * k), floor(h * k)); s.bias = -.0008; s.normalBias = .5; s.radius = 2.2; s.autoUpdate = false; s.needsUpdate = true; dusk.castShadow = true }
  return { scene, dome, sun, light, land, broken, L, look, pm, clear, beside, keep, tick(cam, t, first = true) { for (const f of ticks) f(cam, t, first) },
    /** 只畫這位玩家附近的路段；岩石近的用細的模型 */
    range(u, ahead = 400) { for (const o of near) o.visible = !o.userData.gone && o.userData.u[1] > u - 60 && o.userData.u[0] < u + (o.userData.small ? ahead * .55 : ahead) && (!o.userData.lod || o.userData.lod === (o.userData.u[0] < u + 70 ? 1 : 2)) }, dispose() { env.dispose(); sun.dispose(); dusk.dispose(); for (const j of junk) j.dispose?.(); scene.traverse(o => o.isInstancedMesh && o.dispose()) } }
}
