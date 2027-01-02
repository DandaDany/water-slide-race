// 真實地形：沿著賽道長出山坡、遠山、岩石、樹和草。表面用掃描的實拍材質（photo.js），水波紋和雲是開場時用顯示卡現算的
import * as THREE from 'three'
import { frame, clamp, smooth, rng } from './tracks.js'
import { PHOTO, ROCK, floraMaps } from './photo.js'
import { airy, glassy, MIRROR, SWIFT } from './world.js'
const { sin, cos, abs, min, max, floor, PI, hypot, sqrt, sign } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const glsl = c => `vec3(${new THREE.Color(c).toArray().map(v => v.toFixed(4))})`

/** 每個場景的地面。tint 是四種實拍材質（地面、第二種、路邊、岩壁）的調色，size 是每公尺重複幾次；rise 左邊山有多高、fall 右邊往下多陡、far 遠山高度 */
export const LAND = {
  snow: { tint: [[3.7, 3.85, 4.05], [3.5, 3.7, 3.95], [3.5, 3.65, 3.9], [.5, .6, .8]], size: [.16, .05, .3, .11], rise: 85, fall: .62, far: 620, floor: -46 },
  tropic: { tint: [[.4, .88, .34], [.5, .95, .34], [1.25, 1.02, .74], [1.05, 1.08, .92]], size: [.42, .045, .3, .075], rise: 60, fall: .5, far: 260, floor: -14 },
  sunset: { tint: [[.95, .8, .66], [1.05, .82, .62], [1.1, .88, .68], [1.35, 1.02, .82]], size: [.24, .12, .3, .1], rise: 95, fall: .75, far: 330, floor: -16 },
  ocean: { tint: [[1.5, 1.45, 1.2], [1.3, 1.35, 1.2], [1.3, 1.35, 1.2], [1.1, 1.25, 1.2]], size: [.3, .2, .2, .16], rise: 45, fall: .3, far: 0, floor: -60 },
}

// ───────── 雜訊 ─────────
const H = (() => { const R = rng(77); return Array.from({ length: 65536 }, () => R()) })(), at = (x, y) => H[(x * 73 + y * 179 + (x ^ y) * 31) & 65535]
const vn = (x, y) => { const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v }
const fbm = (x, y, n = 4) => { let a = 0, w = .5; for (let o = 0; o < n; o++, w *= .5) { a += vn(x, y) * w; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t + 7.1 } return a }
const ridge = (x, y, n = 5) => { let a = 0, w = .5, p = 1; for (let o = 0; o < n; o++, w *= .5) { const r = (1 - abs(2 * vn(x, y) - 1)) ** 2 * p; a += r * w; p = min(1, r * 1.6); const t = x * 1.7 - y * 1.1; y = x * 1.1 + y * 1.7; x = t + 3.7 } return a }

// ───────── 水波紋：A 高度、水花、大塊、細粒；B 兩者的法線 ─────────
const BAKE = `precision highp float;varying vec2 u;uniform float pass;uniform sampler2D src;
float h(vec2 p,float P){p=mod(p,P);p=fract(p*vec2(.1031,.1130)+P*.017);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*57.31);}
float n(vec2 p,float P){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i,P),h(i+vec2(1,0),P),f.x),mix(h(i+vec2(0,1),P),h(i+vec2(1,1),P),f.x),f.y);}
float fb(vec2 p,float P){float a=0.,w=.5;for(int i=0;i<6;i++){a+=n(p,P)*w;p*=2.;P*=2.;w*=.5;}return a;}
void main(){
  if(pass<.5){vec2 w=vec2(n(u*6.,6.),n(u*6.+3.,6.))-.5,w2=vec2(n(u*18.+1.,18.),n(u*18.+7.,18.))-.5;float a=n(u*7.+w,7.)*.42+n(u*15.+w*1.6,15.)*.3+n(u*31.+w*2.+w2,31.)*.17+n(u*64.+w2*2.,64.)*.08+n(u*130.+w2*3.,130.)*.03,r=1.-abs(2.*n(u*11.+w*2.2+w2*.5,11.)-1.),r2=1.-abs(2.*n(u*25.+w*2.8+w2*1.4,25.)-1.);
    float f=pow(r,5.)*.55+pow(r2,4.)*.42+(fb(u*24.+w2*2.,24.)-.42)*.75;gl_FragColor=vec4(a*.78+r*r*.16+r2*r2*.08,clamp(f,0.,1.),fb(u*12.+w*2.,12.),fb(u*70.,70.));}
  else if(pass<1.5)gl_FragColor=texture2D(src,u);
  else{vec2 e=vec2(1./1024.,0.);vec2 X=texture2D(src,u+e.xy).rg-texture2D(src,u-e.xy).rg,Y=texture2D(src,u+e.yx).rg-texture2D(src,u-e.yx).rg;gl_FragColor=vec4(.5-X.r*9.,.5-Y.r*9.,.5-X.g*7.,.5-Y.g*7.);}}`
let baked
export function waterMaps(renderer, again) {
  if (baked && !again) return baked.map(t => t.texture)
  const N = 1024, o = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }, out = () => new THREE.WebGLRenderTarget(N, N, { ...o, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: SWIFT ? 4 : 8 }), raw = new THREE.WebGLRenderTarget(N, N, { ...o, type: THREE.HalfFloatType }), [a, b] = baked ||= [out(), out()]
  const m = new THREE.ShaderMaterial({ depthTest: false, uniforms: { pass: { value: 0 }, src: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: BAKE }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), cam = new THREE.Camera(), was = renderer.getRenderTarget(); q.frustumCulled = false
  for (const [i, t] of [raw, a, b].entries()) { m.uniforms.pass.value = i; m.uniforms.src.value = i ? raw.texture : null; renderer.setRenderTarget(t); renderer.render(q, cam) }
  renderer.setRenderTarget(was); raw.dispose(); m.dispose(); q.geometry.dispose(); return [a.texture, b.texture]
}

// ───────── 地面材質：平的地方是雪／草／沙，陡的地方露出岩壁。每種都疊兩個尺寸，才看不出重複 ─────────
const v3 = a => `vec3(${a.map(v => v.toFixed(3))})`, VERT = (sea, rock) => [['#include <common>', `#include <common>\n${rock ? 'varying vec2 vR;' : 'attribute float path;varying float vP;'}varying vec3 vW,vG;`], ['#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;vG=normalize(mat3(instanceMatrix)*normal);
      #else
      vW=(modelMatrix*vec4(position,1.)).xyz;vG=normal;
      #endif
      ${rock ? 'vR=uv;' : 'vP=path;'}${sea && !rock ? 'transformed.y=max(transformed.y,0.);' : ''}`]]
const WALL = (L, k = 1) => `vec3 aN=abs(N);float wx=smoothstep(.35,.65,aN.x/(aN.x+aN.z+.001));vec2 qx=vW.zy*${(L.size[3] * k).toFixed(4)},qz=vW.xy*${(L.size[3] * k).toFixed(4)};vec4 wb=mix(pb(qz,3.),pb(qx,3.),wx),wb2=mix(pb(qz*.21+.3,3.),pb(qx*.21+.3,3.),wx);vec3 wc=mix(mix(pc(qz,3.),pc(qx,3.),wx),mix(pc(qz*.21+.3,3.),pc(qx*.21+.3,3.),wx),.3+.45*fa)*${v3(L.tint[3])};wb=vec4(wb.xy*(1.-.6*fa)+wb2.xy*1.1,mix(wb.zw,wb2.zw,.4));vec3 RN=normalize(N+mix(vec3(wb.x,wb.y,0.),vec3(0.,wb.y,wb.x),wx)*1.15);`
export function groundMat(look, U, W) {
  const L = LAND[look], sea = W.sea, m = new THREE.MeshStandardMaterial({ roughness: 1 })
  m.onBeforeCompile = s => {
    airy(s); glassy(s); Object.assign(s.uniforms, { t: U.t, detail: U.detail, pA: U.pA, pB: U.pB, wA: U.wA, wB: U.wB, sd: U.sunDir }); for (const r of VERT(sea)) s.vertexShader = s.vertexShader.replace(...r)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float t;uniform sampler2D detail,wA,wB;uniform vec3 sd;varying float vP;varying vec3 vW,vG;vec3 WN;float RG;').replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + (sea ? MIRROR + SEA(W) : '')).replace('#include <normal_pars_fragment>', '#include <normal_pars_fragment>\n' + PHOTO)
      .replace('#include <color_fragment>', `vec3 N=normalize(vG);float D=length(vViewPosition),fa=smoothstep(14.,120.,D),fb=smoothstep(120.,600.,D);vec2 p=vW.xz,g0=p*${L.size[0]},g1=vec2(.8*p.x+.6*p.y,.8*p.y-.6*p.x)*${(L.size[0] * .19).toFixed(4)};float mac=texture2D(detail,p*.0045).r,mid=texture2D(detail,p*.021+.4).r,k0=.28+.5*fa;
        if(fb>0.){vec2 w=(texture2D(wB,p*.0011).xy-.5)*2.4+(texture2D(wB,p*.0043+.3).xy-.5)*1.5;N=normalize(N+vec3(w.x,0.,w.y)*fb);}
        vec4 b0=pb(g0,0.),b1=pb(g1,0.);b0.zw=mix(b0.zw,b1.zw,k0);vec2 gn=b0.xy*(1.-.75*fa)+vec2(.8*b1.x-.6*b1.y,.6*b1.x+.8*b1.y)*.7;vec3 gc=${look === 'snow' ? 'mix(vec3(.21),mix(pc(g0,0.),pc(g1,0.),k0),.35)' : 'mix(pc(g0,0.),pc(g1,0.),k0)'}*${v3(L.tint[0])};
        float w1=smoothstep(.52,.64,mac+(mid-.5)*.5+(b0.w-.5)*.25);if(w1>.002){vec2 q=p*${L.size[1]};vec4 b=pb(q,1.);gc=mix(gc,${look === 'snow' ? 'mix(vec3(.21),pc(q,1.),.35)' : 'pc(q,1.)'}*${v3(L.tint[1])},w1);gn=mix(gn,b.xy,w1);b0.zw=mix(b0.zw,b.zw,w1);}
        ${look === 'tropic' || look === 'sunset' ? `float beach=smoothstep(9.,3.,vW.y+(mid-.5)*7.);` : 'float beach=0.;'}float pa=max(beach,smoothstep(17.,7.,vP+(mid-.5)*16.+(.5-b0.w)*7.)*${look === 'ocean' ? '0.' : look === 'snow' ? '.6' : '.95'});
        if(pa>.002){vec2 q=p*${L.size[2]};vec4 b=pb(q,2.),b2=pb(q*.23+.4,2.);vec3 c=${look === 'snow' ? 'mix(vec3(.21),pc(q,2.),.35)' : 'mix(pc(q,2.),pc(q*.23+.4,2.),.35+.3*fa)'}*${v3(L.tint[2])};${look === 'tropic' ? 'c=mix(c,c*vec3(1.5,1.36,1.18)+.05,beach);' : ''}gc=mix(gc,c,pa);gn=mix(gn,b.xy*(1.-.7*fa)+b2.xy*.6,pa);b0.zw=mix(b0.zw,b.zw,pa);}
        float rg=b0.z;vec3 GN=normalize(N+vec3(gn.x,0.,gn.y)*${look === 'tropic' ? '1.1' : '.95'});gc*=.72+.56*mid;${look === 'tropic' ? 'gc*=mix(vec3(.62,.72,.6),vec3(1.25,1.12,.95),smoothstep(.3,.7,mac*.6+texture2D(detail,p*.0137+.2).r*.4));' : ''}WN=GN;RG=rg;diffuseColor.rgb=gc;
        float steep=1.-N.y,rk=smoothstep(.17,.33,steep+(mac-.5)*.2);if(rk>.002){${WALL(L)}rk=smoothstep(.2,.36,steep+(wb.w-.5)*.34+(mac-.5)*.2);
          ${look === 'sunset' ? 'float st=texture2D(detail,vec2(vW.y*.031+mac*.25,.3)).r;wc*=mix(vec3(.66,.52,.5),vec3(1.32,1.12,.95),smoothstep(.3,.7,st));' : ''}
          ${look === 'snow' ? 'rk*=1.-smoothstep(.42,.72,RN.y+(b0.w-.5)*.4)*.96;' : look === 'tropic' ? 'wc=mix(wc,gc*.9,smoothstep(.55,.8,RN.y+(mid-.5)*.5)*.8);' : ''}
          wc*=.75+.5*mid;diffuseColor.rgb=mix(gc,wc,rk);WN=normalize(mix(GN,RN,rk));RG=mix(rg,wb.z,rk);}
        ${sea ? 'float dp=-vW.y,wet=smoothstep(-1.3,-.2,dp+(mid-.5)*.8);diffuseColor.rgb*=1.-.5*wet;RG=mix(RG,.18,wet);' : ''}
        ${look === 'ocean' ? 'float ca=texture2D(detail,p*.07+vec2(t*.021,t*.013)).b*texture2D(detail,p*.093-vec2(t*.017,-t*.02)+.4).b;' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(RG,.06,1.);`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(WN,0.)).xyz);')
      .replace('#include <opaque_fragment>', `${look === 'snow' ? 'vec3 vv=normalize(vViewPosition);float gl=step(.93,texture2D(detail,p*2.3+vv.xy*.3).g*(.55+.5*texture2D(detail,p*5.1-vv.yx*.4).g))*(1.-fa)*(1.-rk);outgoingLight+=vec3(2.2)*gl*step(.3,dot(reflectedLight.directDiffuse,vec3(.333)));outgoingLight+=diffuseColor.rgb*vec3(.03,.07,.14)*(1.-rk);' : ''}${look === 'ocean' ? 'outgoingLight*=.75+ca*3.4*max(0.,N.y);' : ''}
        ${sea ? `if(dp>0.){vec3 sw=sea(vec3(vW.x,0.,vW.z),smoothstep(1.5,11.,dp));vec4 mi=mirror(vec3(vW.x,0.,vW.z),seaR,2.5,1.75);sw+=(mi.rgb-heaven(seaR,2.5))*seaF*mi.a;outgoingLight=mix(outgoingLight*vec3(.55,.88,.9),sw,smoothstep(-.4,2.6,dp));float wv=sin(dp*2.3-t*.9+mid*9.)*.5+.5,fo=smoothstep(.5,.85,wv*(.45+texture2D(detail,p*.09+t*.008).b*.6+texture2D(detail,p*.23).r*.5))*smoothstep(3.4,.3,dp)*smoothstep(0.,.12,dp);outgoingLight=mix(outgoingLight,airSun*.55+heaven(vec3(0.,1.,0.),6.)*.7,fo*.85);}` : ''}
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'ground' + look + !!sea; return m
}
/** 掃描的岩石：自己的貼圖，朝上的面積著雪、苔或沙，近看再疊一層岩壁的細節 */
export function rockMat(look, U) {
  const L = LAND[look], m = new THREE.MeshStandardMaterial({ roughness: 1 })
  m.onBeforeCompile = s => {
    airy(s); Object.assign(s.uniforms, { t: U.t, detail: U.detail, pA: U.pA, pB: U.pB }); for (const r of VERT(false, true)) s.vertexShader = s.vertexShader.replace(...r)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float t;uniform sampler2D detail;varying vec2 vR;varying vec3 vW,vG;vec3 WN;float RG;vec2 nb;').replace('#include <normal_pars_fragment>', '#include <normal_pars_fragment>\n' + PHOTO)
      .replace('#include <color_fragment>', `vec3 N=normalize(vG);float fa=1.,mid=texture2D(detail,vW.xz*.05).r;vec4 r=pb(vR,4.);nb=r.xy;RG=r.z;vec3 c=pc(vR,4.)*${look === 'sunset' ? 'vec3(1.15,.9,.74)' : look === 'snow' ? 'vec3(.95,1.,1.1)' : 'vec3(1.1)'};${WALL(L, 3)}c*=.5+1.1*clamp(dot(wc,vec3(.33))/.16,0.,1.4);WN=normalize(RN-N+.0001)*min(1.,length(RN-N));
        vec2 g=vW.xz*${L.size[0]};float top=smoothstep(${{ snow: '.35,.6', tropic: '.72,.95', sunset: '.8,1.', ocean: '.6,.95' }[look]},N.y+(r.w-.5)*.3+(mid-.5)*.45+WN.y*.3)*${look === 'snow' ? '1.' : '.75'};c=mix(c,${look === 'snow' ? 'mix(vec3(.21),pc(g,0.),.35)' : 'pc(g,0.)'}*${v3(L.tint[0])},top);RG=mix(RG,pb(g,0.).z,top);nb*=1.-.7*top;diffuseColor.rgb=c;
        ${look === 'ocean' ? 'float ca=texture2D(detail,vW.xz*.07+vec2(t*.021,t*.013)).b*texture2D(detail,vW.xz*.093-vec2(t*.017,-t*.02)+.4).b;' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(RG,.1,1.);`).replace('#include <normal_fragment_maps>', 'normal=normalize(bend(normal,vR,nb)+(viewMatrix*vec4(WN*.45,0.)).xyz);')
      .replace('#include <opaque_fragment>', `${look === 'ocean' ? 'outgoingLight*=.75+ca*3.*max(0.,N.y);' : ''}\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'rock' + look; return m
}
/** 海水：近岸和遠處共用同一個公式，接縫才看不出來。反射是真的天空，陽光在浪尖閃 */
export const SEA = L => `vec3 seaN,seaR;float seaF;vec3 sea(vec3 w,float deep){vec3 e=w-cameraPosition;float d=length(e);e/=d;float k=1./(1.+d*.006+d*d*.00001);
  vec2 a=(texture2D(wB,w.xz*.0061+t*vec2(.0035,.002)).xy-.5)*1.3+(texture2D(wB,w.xz*.017-t*vec2(.006,.009)).xy-.5)*.9+(texture2D(wB,w.xz*.049+t*vec2(.019,-.011)).xy-.5)*.6*k+(texture2D(wB,w.xz*.16+t*vec2(-.03,.04)).xy-.5)*.5*k;vec3 n=seaN=normalize(vec3(a.x*.62*k,1.,a.y*.62*k));seaR=reflect(e,n);seaR.y=abs(seaR.y)+.015;seaF=.02+.98*pow(1.-max(0.,dot(-e,n)),5.);seaF=min(seaF,.8);
  float big=texture2D(detail,w.xz*.0026).r,h=texture2D(wA,w.xz*.017-t*vec2(.006,.009)).r;vec3 body=mix(${glsl(L.sea[1])},${glsl(L.sea[0])},deep)*(.55+.55*big+.25*h)*(heaven(vec3(0.,1.,0.),6.)*.55+airSun*.2)+${glsl(L.sea[1])}*airSun*pow(max(0.,dot(e,sd)*.5+.5),4.)*h*h*.12;
  vec3 c=mix(body,heaven(seaR,2.5),seaF);vec4 f=texture2D(wA,w.xz*.031+t*.006);float cap=smoothstep(.62,.95,f.g*1.1+h*.35)*smoothstep(.48,.72,big)*k;c=mix(c,airSun*.5+heaven(vec3(0.,1.,0.),6.)*.6,cap*.75);
  float g=max(0.,dot(seaR,sd));return c+airSun*(pow(g,900.)*16.*k+pow(g,160.)*.7+pow(g,18.)*.05);}`

// ───────── 地形 ─────────
export function makeLand(T, look) {
  const L = LAND[look], B = T.pool, S = [], win = (a, w, f) => a.map((_, i) => f(a.slice(max(0, i - w), i + w + 1)))
  // 賽道中心線與五條水道裡最低的高度
  const low = win(Array.from({ length: T.end }, (_, u) => min(...T.lanes.map(l => l.P[u][1]))), 18, a => min(...a)), Y = win(low, 14, a => a.reduce((x, y) => x + y, 0) / a.length)
  for (let u = 0; u < T.end; u += 6) { const p = T.hub.P[u], f = T.hub.F[u]; S.push([p[0], p[2], Y[u] - 4.5, u, f[0], f[2]]) }
  const f0 = S[0]; for (let i = 1; i < 14; i++) S.unshift([f0[0] - f0[4] * i * 9, f0[1] - f0[5] * i * 9, f0[2] + i * 1.2, 0, f0[4], f0[5]])
  const hub = [B.p[0], B.p[2]], by = B.p[1] - 5; for (let i = 0; i < 12; i++) for (const r of [5, 14, 24]) S.push([hub[0] + cos(i / 12 * TAU) * r, hub[1] + sin(i / 12 * TAU) * r, by, T.length, B.fwd[0], B.fwd[2]])
  const xs = S.map(s => s[0]), zs = S.map(s => s[1]), G = 5, x0 = min(...xs) - 270, z0 = min(...zs) - 230, nx = Math.ceil((max(...xs) + 270 - x0) / G), nz = Math.ceil((max(...zs) + 60 - z0) / G), h = new Float32Array((nx + 1) * (nz + 1)), dist = new Float32Array(h.length), prog = new Float32Array(h.length)
  // 水道正下方一定要留空間：先記下每格上方最低的水道
  const cap = new Float32Array(h.length).fill(1e9), dip = (p, r, gap) => { const i0 = floor((p[0] - x0 - r) / G), i1 = Math.ceil((p[0] - x0 + r) / G), j0 = floor((p[2] - z0 - r) / G), j1 = Math.ceil((p[2] - z0 + r) / G); for (let j = max(0, j0); j <= min(nz, j1); j++) for (let i = max(0, i0); i <= min(nx, i1); i++) { const d = hypot(x0 + i * G - p[0], z0 + j * G - p[2]), c = p[1] - gap + max(0, d - r * .55) * .8, q = i + j * (nx + 1); if (c < cap[q]) cap[q] = c } }
  for (const l of T.lanes) for (let i = 0; i < l.P.length; i += 3) dip(l.P[i], 11, 3.4)
  dip([hub[0], by + 3, hub[1]], 28, 3) // 整個池底都不能有土冒出來
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * G, z = z0 + j * G, q = i + j * (nx + 1); let w = 0, y = 0, sd = 0, best = 1e9, bu = 0
    for (const s of S) { const dx = x - s[0], dz = z - s[1], d2 = dx * dx + dz * dz, k = 1 / (d2 * d2 + 9e3); w += k; y += s[2] * k; sd += (dx * -s[5] + dz * s[4]) * k; if (d2 < best) { best = d2; bu = s[3] } }
    y /= w; sd = sd / w; const d = sqrt(best), side = clamp(sd / 40, -1, 1), o = max(0, d - 26), n = fbm(x * .012 + 3, z * .012 + 9), r = ridge(x * .0062 + 1.3, z * .0062 + 4.1)
    // 左邊是山，走到山脊再往下；右邊往山谷或海傾斜，視野才開闊
    const up = smooth(o / 130) * L.rise * (.35 + 1.25 * r) - smooth((o - 150) / 130) * L.rise * .55, down = -o * L.fall * (.75 + .5 * n) + smooth(o / 60) * 46 * (r - .32), t = smooth(side * .5 + .5)
    let v = y + (n - .5) * min(7, 1.5 + o * .2) + up * (1 - t) + down * t; v = min(v, cap[q]); const rim = smooth(min(x - x0, x0 + nx * G - x, z - z0, (z0 + nz * G - z) * 2) / 110), fl = L.floor + n * 5; h[q] = max(fl, fl + (v - fl) * rim); dist[q] = d; prog[q] = bu
  }
  const height = (x, z) => { const a = clamp((x - x0) / G, 0, nx - .001), b = clamp((z - z0) / G, 0, nz - .001), i = floor(a), j = floor(b), u = a - i, v = b - j, q = i + j * (nx + 1), n = nx + 1; return (h[q] * (1 - u) + h[q + 1] * u) * (1 - v) + (h[q + n] * (1 - u) + h[q + n + 1] * u) * v }
  const geos = [], C = 24
  for (let J = 0; J < nz; J += C) for (let I = 0; I < nx; I += C) {
    const w = min(C, nx - I), d = min(C, nz - J), pos = [], nor = [], pa = [], idx = []
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) { const a = I + i, b = J + j, q = a + b * (nx + 1), l = h[q - (a > 0)], r = h[q + (a < nx)], f = h[q - (b > 0) * (nx + 1)], k = h[q + (b < nz) * (nx + 1)], n = V(l - r, G * 2, f - k).normalize(); pos.push(x0 + a * G, h[q], z0 + b * G); nor.push(n.x, n.y, n.z); pa.push(dist[q]) }
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const a = i + j * (w + 1), b = a + w + 1; (i + j) % 2 ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, b, b + 1, a, b + 1, a + 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('path', new THREE.Float32BufferAttribute(pa, 1)); g.setIndex(idx); geos.push(g)
  }
  if (L.far) { // 遠山：一圈粗網格
    const cx = (min(...xs) + max(...xs)) / 2, cz = (min(...zs) + max(...zs)) / 2, N = 220, M = 44, pos = [], idx = [], pa = []
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = i / N * TAU, r = 420 + 3300 * (j / M) ** 1.5, x = cx + cos(a) * r , z = cz + sin(a) * max(r, 420) * 1.35, out = hypot(max(0, x0 - x, x - x0 - nx * G), max(0, z0 - z, z - z0 - nz * G)), k = smooth((out - 40) / 620), sea = look === 'snow' ? .55 + .45 * smooth(-cos(a) * 1.4 + .4) : smooth(-cos(a) * 1.6 + .1 + .5 * (vn(i * .21, 4) - .5)); pos.push(x, L.floor - 14 + k * L.far * sea * (.14 + 1.15 * ridge(x * .0009 + 2, z * .0009 + 5, 6)), z); pa.push(999) }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = i + j * (N + 1), b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('path', new THREE.Float32BufferAttribute(pa, 1)); g.setIndex(idx); g.computeVertexNormals(); geos.push(g)
  }
  const inside = (x, z) => x > x0 + 12 && x < x0 + nx * G - 12 && z > z0 + 12 && z < z0 + nz * G - 12, at = a => (x, z) => a[clamp(Math.round((x - x0) / G), 0, nx) + clamp(Math.round((z - z0) / G), 0, nz) * (nx + 1)]
  return { geos, height, inside, away: at(dist), prog: at(prog), box: [x0, z0, x0 + nx * G, z0 + nz * G], slope: (x, z) => hypot(height(x + 3, z) - height(x - 3, z), height(x, z + 3) - height(x, z - 3)) / 6 }
}

// ───────── 樹葉：實拍葉子拼成的貼圖，有葉脈的凹凸，逆光時會透光 ─────────
export function leafMat(U, look, reach) {
  const { map, nor } = floraMaps(), m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, alphaTest: .5, roughness: reach < 100 ? .85 : .6, envMapIntensity: reach < 100 ? .75 : 1, vertexColors: true, alphaToCoverage: SWIFT })
  m.onBeforeCompile = s => {
    airy(s); Object.assign(s.uniforms, { t: U.t, sunV: U.sunDir, nor: { value: nor }, ssF: U.ssF })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float t;varying vec3 vG;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvG=normalize(mat3(instanceMatrix)*normal);vec4 w4=modelMatrix*instanceMatrix*vec4(position,1.);float gust=sin(t*1.3+w4.x*.07+w4.z*.05)*.6+sin(t*3.1+w4.x*.4+w4.y*.5)*.4;transformed.xz+=gust*.018*position.y*vec2(1.,.6);
      vec3 ip=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;transformed*=smoothstep(${reach.toFixed(1)},${(reach * .82).toFixed(1)},distance(ip,cameraPosition));`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sunV;uniform sampler2D nor;uniform float ssF;varying vec3 vG;').replace('#include <normal_pars_fragment>', '#include <normal_pars_fragment>\n' + PHOTO)
      // 邊緣用細點打散，靠時間抗鋸齒疊成柔邊；越遠葉子越實，樹才不會變稀疏
      .replace('#include <alphatest_fragment>', 'vec2 tx=fwidth(vMapUv)*2048.;diffuseColor.a*=1.+max(0.,log2(max(tx.x,tx.y)))*.18;' + (SWIFT ? 'diffuseColor.a=clamp((diffuseColor.a-.5)/max(fwidth(diffuseColor.a),1e-4)+.5,0.,1.);if(diffuseColor.a<.02)discard;' : 'if(diffuseColor.a<mix(.3,.7,fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(ssF,8.),vec2(.06711056,.00583715))))))discard;'))
      .replace('#include <normal_fragment_maps>', `vec2 nv=vec2(vMapUv.x*.5,vMapUv.y),nm=vec2(texture2D(nor,nv).r,1.-texture2D(nor,nv+vec2(.5,0.)).r)*2.-1.;normal=bend(normalize((viewMatrix*vec4(normalize(vG),0.)).xyz),vMapUv,nm*.9);diffuseColor.rgb*=${look === 'sunset' ? 'vec3(2.1,1.9,1.5)' : reach < 100 ? 'vec3(1.5,2.7,1.2)' : 'vec3(1.9,2.3,1.4)'};${look === 'snow' ? 'float sn=smoothstep(.45,.9,vG.y+diffuseColor.g*3.2-.3+(gl_FrontFacing?.12:-.3));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97),sn);' : ''}`)
      .replace('#include <opaque_fragment>', `float th=pow(max(0.,dot(normalize(vViewPosition),-normalize((viewMatrix*vec4(sunV,0.)).xyz))),2.5);outgoingLight+=diffuseColor.rgb*vec3(1.1,1.25,.45)*airSun*(th*.34+.05)*${look === 'snow' ? '.4' : '1.'};\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'leaf' + look + reach; return m
}

// ───────── 植物：樹葉是貼圖卡片，法線朝外，光影才像一整團 ─────────
const CELL = { broad: [0, 0, .5, .5], fir: [.5, 0, .5, .5], palm: [0, .5, .25, .5], fernA: [.25, .5, .125, .5], fernB: [.375, .5, .125, .5], grassA: [.5, .5, .25, .25], grassB: [.75, .5, .25, .25], dry: [.75, .75, .25, .25], shrub: [.5, .75, .25, .25] }
function cards() { const pos = [], nor = [], uv = [], col = [], idx = []; return {
  /** 四邊形：中心 c、右 r、上 u；格子 k；n 可以是 (點) => 法線 */
  quad(c, r, u, k, n, tone = 1, rows = 1, bend = () => [0, 0, 0]) { const b = pos.length / 3, [ox, oy, w, h] = CELL[k]; for (let j = 0; j <= rows; j++) for (const i of [-1, 1]) { const v = j / rows, q = bend(v), p = c.clone().addScaledVector(r, i).addScaledVector(u, v * 2 - 1).add(V(...q)); pos.push(p.x, p.y, p.z); const m = typeof n === 'function' ? n(p) : n; nor.push(m.x, m.y, m.z); uv.push(ox + (i * .495 + .5) * w, oy + (.995 - v * .99) * h); col.push(tone, tone, tone) } for (let j = 0; j < rows; j++) { const a = b + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } },
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g } } }
const spin = (a, b, c, s) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c, 'YXZ')); return [V(s, 0, 0).applyQuaternion(q), V(0, s, 0).applyQuaternion(q)] }
export const FLORA = {
  broad(seed) { const R = rng(seed), o = cards(), blobs = Array.from({ length: 7 }, (_, i) => [V(i ? R(-2.4, 2.4) : 0, 6 + (i ? R(-1.5, 1.5) : 1.2), i ? R(-2.4, 2.4) : 0), i ? R(1.1, 1.8) : 2.1]); for (const [c, r] of blobs) for (let k = 0; k < 17; k++) { const a = R(TAU), e = Math.asin(R(-.6, 1)), d = V(cos(a) * cos(e), sin(e), sin(a) * cos(e)), p = c.clone().addScaledVector(d, r * R(.55, 1)), [x, y] = spin(R(-.9, .5), a, R(TAU), R(.75, 1.15)); o.quad(p, x, y, 'broad', q => q.clone().sub(c).normalize().add(V(0, .35, 0)).normalize(), .5 + .55 * clamp((p.y - 4) / 4.6, 0, 1)) } return { leaf: o.geo(), trunk: [[0, -1, 0], [.15, 2.6, .1], [-.1, 5.8, -.1], .34, .16] } },
  pine(seed) { const R = rng(seed), o = cards(), N = 17; for (let i = 0; i < N; i++) { const q = i / N, y = .9 + q * 10.4, l = 3.1 * (1 - q) ** .85 + .4, n = q > .75 ? 5 : 7; for (let k = 0; k < n; k++) { const a = k / n * TAU + i * 1.1 + R(-.25, .25), d = V(cos(a), 0, sin(a)), s = V(-sin(a), 0, cos(a)), len = l * R(.8, 1.12), lift = R(-.5, -.2); o.quad(d.clone().multiplyScalar(len * .5).setY(y + lift * len * .3), s.multiplyScalar(len * .5), d.clone().multiplyScalar(len * .55).setY(lift * len * .5), 'fir', d.clone().multiplyScalar(.8).setY(.7).normalize(), .5 + q * .5, 3, v => [0, -.34 * v * v * len * .5, 0]) } } for (let k = 0; k < 3; k++) o.quad(V(0, 11.2, 0), V(cos(k * 1.05) * .55, 0, sin(k * 1.05) * .55), V(0, 1.3, 0), 'fir', V(0, .7, .7), 1); return { leaf: o.geo(), trunk: [[0, -1, 0], [0, 4, 0], [0, 11, 0], .26, .05] } },
  palm(seed) { const R = rng(seed), o = cards(), top = V(1.3, 8.6, .3); for (let k = 0; k < 19; k++) { const a = k * 2.4 + R(-.2, .2), lift = k < 7 ? R(.75, 1.1) : R(-.05, .6), l = R(3.3, 4.4), d = V(cos(a), 0, sin(a)), s = V(-sin(a), 0, cos(a)); o.quad(top.clone(), s.multiplyScalar(l * .25), V(), 'palm', p => p.clone().sub(top).normalize().add(V(0, .9, 0)).normalize(), k < 7 ? 1.05 : .78, 7, v => { const r = l * v * (1 - .12 * v); return [d.x * r, l * (lift * v - (.55 + lift * .5) * v * v), d.z * r] }) } return { leaf: o.geo(), trunk: [[0, -1, 0], [.35, 4, .1], [1.3, 8.6, .3], .27, .17] } },
  shrub(seed) { const R = rng(seed), o = cards(); for (let k = 0; k < 20; k++) { const a = R(TAU), p = V(cos(a) * R(.1, 1), R(.2, 1.05), sin(a) * R(.1, 1)), [x, y] = spin(R(-.9, .2), a, R(TAU), R(.45, .75)); o.quad(p, x, y, 'shrub', q => q.clone().normalize().add(V(0, .5, 0)).normalize(), .55 + p.y * .5) } return { leaf: o.geo() } },
  /** 草叢：一般是綠草，dry 是乾草 */
  tuft(seed, k = seed % 2 ? 'grassA' : 'grassB') { const R = rng(seed), o = cards(); for (let i = 0; i < 4; i++) { const a = i * .8 + R(.3), r = R(.62, .85); o.quad(V(R(-.2, .2), .46, R(-.2, .2)), V(cos(a) * r, 0, sin(a) * r), V(0, .5, 0), k, V(0, 1, 0), R(.8, 1.05)) } return { leaf: o.geo() } },
  fern(seed) { const R = rng(seed), o = cards(), n = 15; for (let k = 0; k < n; k++) { const a = k * 2.4 + R(-.2, .2), lift = R(.55, 1.5), l = R(.8, 1.15), d = V(cos(a), 0, sin(a)), s = V(-sin(a), 0, cos(a)); o.quad(V(), s.multiplyScalar(l * .15), V(), k % 2 ? 'fernA' : 'fernB', V(d.x * .4, .9, d.z * .4).normalize(), R(.8, 1.1), 5, v => [d.x * l * v, l * (lift * v - lift * .78 * v * v), d.z * l * v]) } return { leaf: o.geo() } },
}
