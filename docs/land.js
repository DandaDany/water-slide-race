// 真實地形：沿著賽道長出山坡、遠山、岩石、樹和草。貼圖在開場時用顯示卡現算，不用下載
import * as THREE from 'three'
import { frame, clamp, smooth, rng } from './tracks.js'
const { sin, cos, abs, min, max, floor, PI, hypot, sqrt, sign } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const glsl = c => `vec3(${new THREE.Color(c).toArray().map(v => v.toFixed(4))})`

/** 每個場景的地面：kind 0 雪 1 草 2 沙；rock、soil 是暗到亮；rise 左邊山有多高、fall 右邊往下多陡、far 遠山高度 */
export const LAND = {
  snow: { kind: 0, rock: ['#2f2b2a', '#8b8178'], soil: ['#c9d3e2', '#f7f9fc'], path: ['#b8c4d6', '#eef2f8'], rise: 85, fall: .62, far: 620, floor: -46 },
  tropic: { kind: 1, rock: ['#3a3128', '#8f8371'], soil: ['#2c4412', '#7f9a3a'], path: ['#6b4f34', '#b5946a'], rise: 60, fall: .5, far: 260, floor: -14 },
  sunset: { kind: 2, rock: ['#4a3026', '#b58a6a'], soil: ['#77604a', '#c9ad8a'], path: ['#6b543e', '#b89a76'], rise: 95, fall: .75, far: 330, floor: -16 },
  ocean: { kind: 2, rock: ['#2a3b3c', '#7c9188'], soil: ['#8fa896', '#d9dcc0'], path: ['#8fa896', '#d9dcc0'], rise: 45, fall: .3, far: 0, floor: -60 },
}

// ───────── 雜訊 ─────────
const H = (() => { const R = rng(77); return Array.from({ length: 65536 }, () => R()) })(), at = (x, y) => H[(x * 73 + y * 179 + (x ^ y) * 31) & 65535]
const vn = (x, y) => { const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v }
const fbm = (x, y, n = 4) => { let a = 0, w = .5; for (let o = 0; o < n; o++, w *= .5) { a += vn(x, y) * w; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t + 7.1 } return a }
const ridge = (x, y, n = 5) => { let a = 0, w = .5, p = 1; for (let o = 0; o < n; o++, w *= .5) { const r = (1 - abs(2 * vn(x, y) - 1)) ** 2 * p; a += r * w; p = min(1, r * 1.6); const t = x * 1.7 - y * 1.1; y = x * 1.1 + y * 1.7; x = t + 3.7 } return a }

// ───────── 貼圖：A 岩石高度、地面高度、碎石、細粒；B 兩者的法線 ─────────
const BAKE = `precision highp float;varying vec2 u;uniform float kind,pass;uniform sampler2D src;
float h(vec2 p,float P){p=mod(p,P);p=fract(p*vec2(.1031,.1130)+P*.017);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*57.31);}
vec2 h2(vec2 p,float P){return vec2(h(p,P),h(p+vec2(17.,41.),P));}
float n(vec2 p,float P){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i,P),h(i+vec2(1,0),P),f.x),mix(h(i+vec2(0,1),P),h(i+vec2(1,1),P),f.x),f.y);}
float fb(vec2 p,float P){float a=0.,w=.5;for(int i=0;i<6;i++){a+=n(p,P)*w;p*=2.;P*=2.;w*=.5;}return a;}
float rd(vec2 p,float P){float a=0.,w=.55,k=1.;for(int i=0;i<6;i++){float r=1.-abs(2.*n(p,P)-1.);r*=r*k;k=min(1.,r*1.8);a+=r*w;p*=2.;P*=2.;w*=.5;}return a;}
vec3 vo(vec2 p,float P){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h2(i+g,P);float d=length(g+o-f);if(d<a){b=a;a=d;id=h(i+g+5.,P);}else b=min(b,d);}return vec3(a,b,id);}
float peb(vec2 p,float P){vec3 v=vo(p,P);return sqrt(max(0.,1.-pow(v.x/(.32+.3*v.z),2.)))*(.4+.6*v.z);}
float blades(vec2 p,float P,float s){float m=0.;vec2 i=floor(p),f=fract(p);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h2(i+g+s,P);float a=(h(i+g+s+9.,P)-.5)*2.2+1.57;vec2 d=vec2(cos(a),sin(a)),q=f-g-o;float t=clamp(dot(q,d)/1.05,0.,1.);float w=.085*(1.-t*.85);float e=length(q-d*t*1.05+vec2(-d.y,d.x)*t*t*.18);m=max(m,smoothstep(w,w*.35,e)*(.35+.65*t)*(.6+.4*o.x));}return m;}
void main(){
  if(pass<.5&&kind>2.5){vec2 w=vec2(n(u*6.,6.),n(u*6.+3.,6.))-.5,w2=vec2(n(u*18.+1.,18.),n(u*18.+7.,18.))-.5;float a=n(u*7.+w,7.)*.42+n(u*15.+w*1.6,15.)*.3+n(u*31.+w*2.+w2,31.)*.17+n(u*64.+w2*2.,64.)*.08+n(u*130.+w2*3.,130.)*.03,r=1.-abs(2.*n(u*11.+w*2.2+w2*.5,11.)-1.),r2=1.-abs(2.*n(u*25.+w*2.8+w2*1.4,25.)-1.);
    float f=pow(r,5.)*.55+pow(r2,4.)*.42+(fb(u*24.+w2*2.,24.)-.42)*.75;gl_FragColor=vec4(a*.78+r*r*.16+r2*r2*.08,clamp(f,0.,1.),fb(u*12.+w*2.,12.),fb(u*70.,70.));}
  else if(pass<.5){vec2 w=vec2(fb(u*5.,5.),fb(u*5.+3.,5.))-.5;
    vec3 c1=vo(u*6.+w*1.1,6.),c2=vo(u*17.+w*1.6,17.);float rock=rd(u*4.+w*.4,4.)*.62+smoothstep(0.,.16,c1.y-c1.x)*.16+c1.z*.12+smoothstep(0.,.2,c2.y-c2.x)*.07+fb(u*48.,48.)*.14;
    float g;if(kind<.5){float rp=sin((u.y*11.+w.x*2.6+w.y*.6)*6.2832)*.5+.5;g=fb(u*4.+w*.5,4.)*.62+rp*rp*.12*smoothstep(.35,.7,fb(u*3.+1.,3.))+fb(u*64.,64.)*.12;}
    else if(kind<1.5){g=fb(u*6.,6.)*.3;float b=0.;for(int k=0;k<5;k++)b=max(b,blades(u*(26.+float(k)*5.),26.+float(k)*5.,float(k)*13.)*(.7+.08*float(k)));g+=b*.62;}
    else{float rp=sin((u.y*15.+w.x*2.2)*6.2832)*.5+.5;g=fb(u*5.,5.)*.4+pow(rp,1.6)*.2+n(u*256.,256.)*.12+peb(u*34.,34.)*.22*step(.62,n(u*7.,7.));}
    float gv=max(max(peb(u*13.,13.),peb(u*27.+.3,27.)*.7),peb(u*58.,58.)*.5)*.8+fb(u*40.,40.)*.25;
    gl_FragColor=vec4(rock,g,gv,fb(u*90.,90.));}
  else if(pass<1.5)gl_FragColor=texture2D(src,u);
  else{vec2 e=vec2(1./1024.,0.);vec2 X=texture2D(src,u+e.xy).rg-texture2D(src,u-e.xy).rg,Y=texture2D(src,u+e.yx).rg-texture2D(src,u-e.yx).rg;vec2 k=vec2(9.,7.);gl_FragColor=vec4(.5-X.r*k.x,.5-Y.r*k.x,.5-X.g*k.y,.5-Y.g*k.y);}}`
const baked = {}
export function groundMaps(renderer, look) {
  if (baked[look]) return baked[look]
  const N = 1024, o = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }, out = () => new THREE.WebGLRenderTarget(N, N, { ...o, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }), raw = new THREE.WebGLRenderTarget(N, N, { ...o, type: THREE.HalfFloatType }), a = out(), b = out()
  const m = new THREE.ShaderMaterial({ depthTest: false, uniforms: { kind: { value: look === 'water' ? 3 : LAND[look].kind }, pass: { value: 0 }, src: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: BAKE }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), cam = new THREE.Camera(), was = renderer.getRenderTarget(); q.frustumCulled = false
  for (const [i, t] of [raw, a, b].entries()) { m.uniforms.pass.value = i; m.uniforms.src.value = i ? raw.texture : null; renderer.setRenderTarget(t); renderer.render(q, cam) }
  renderer.setRenderTarget(was); raw.dispose(); m.dispose(); q.geometry.dispose(); return baked[look] = [a.texture, b.texture]
}

// ───────── 雲：開場時算一次立體雲，存成天空貼圖 ─────────
const CLOUD = `precision highp float;varying vec2 u;uniform vec3 sd,sunC,skyC,lowC;uniform vec4 k;uniform float cover;
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float den(vec3 p,int o){float y=(p.y-1.)/k.z;if(y<0.||y>1.)return 0.;vec3 q=p*vec3(k.y,1.6,k.y*k.w)*1.05+k.x;float big=n3(q*.42+7.),a=0.,w=.5;for(int i=0;i<o;i++){a+=n3(q)*w;q=q*2.13+vec3(3.1,1.7,5.3);w*=.5;}float prof=smoothstep(0.,.12,y)*(1.-smoothstep(.25,1.,y)*.55);return clamp((a*prof-cover+(big-.5)*.6)*5.,0.,1.);}
void main(){float az=u.x*6.2831853,h=u.y*u.y;vec3 d=vec3(cos(az)*sqrt(1.-h*h),h,sin(az)*sqrt(1.-h*h));float e=max(h,.012)+.035,t0=1./e,t1=(1.+k.z)/e,ds=min((t1-t0)/44.,.32),T=1.;vec3 C=vec3(0.);float g=dot(d,sd),ph=.55+.35*pow(max(0.,g),3.)+1.3*pow(max(0.,g),24.);vec3 r=vec3(d.x,e,d.z);float t=t0+ds*h3(vec3(gl_FragCoord.xy,3.));
  for(int i=0;i<44;i++){vec3 p=r*t;float a=den(p,6);if(a>.01){float l=0.;for(int j=1;j<=5;j++)l+=den(p+sd*float(j)*float(j)*.028,4)*float(j)*.05;float sh=exp(-l*7.),y=(p.y-1.)/k.z;vec3 c=sunC*(sh*.95+.09)*ph*1.15+mix(lowC*.62,skyC*1.1,y)*.8;float fz=1.-exp(-t*.055);c=mix(c,lowC,fz);float w=1.-exp(-a*ds*15.);C+=T*w*c;T*=1.-w;if(T<.02)break;}t+=ds;}
  gl_FragColor=vec4(C,1.-T)*smoothstep(.0,.05,h);}`
/** k：[花樣, 橫向大小, 厚度, 拉長, 越大雲越少] */
export function cloudMap(renderer, L, k) {
  const rt = new THREE.WebGLRenderTarget(2048, 640, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping }), c = v => ({ value: new THREE.Color(v) }), m = new THREE.ShaderMaterial({ depthTest: false, blending: THREE.NoBlending, uniforms: { sd: { value: V(...L.sun[2]).normalize() }, sunC: c(L.sun[0]), skyC: c(L.mid), lowC: c(L.low), k: { value: new THREE.Vector4(...k) }, cover: { value: k[4] } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: CLOUD }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), was = renderer.getRenderTarget(); q.frustumCulled = false
  renderer.setRenderTarget(rt); renderer.render(q, new THREE.Camera()); renderer.setRenderTarget(was); m.dispose(); q.geometry.dispose(); return rt
}

// ───────── 地面材質：平的地方是雪／草／沙，陡的地方露出岩石 ─────────
export function groundMat(look, maps, U, W) {
  const L = LAND[look], sea = W.sea, m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 1 })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { t: U.t, detail: U.detail, gA: { value: maps[0] }, gB: { value: maps[1] }, sd: { value: V(...W.sun[2]).normalize() } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float path;varying float vP;varying vec3 vW,vG;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;vG=normalize(mat3(instanceMatrix)*normal);vP=0.;
      #else
      vW=(modelMatrix*vec4(position,1.)).xyz;vG=normal;vP=path;${sea ? 'transformed.y=max(transformed.y,0.);' : ''}
      #endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float t;uniform sampler2D detail,gA,gB;uniform vec3 sd;varying float vP;varying vec3 vW,vG;vec3 WN;float RG;' + (sea ? SEA(W) : ''))
      .replace('#include <color_fragment>', `vec3 N=normalize(vG);float D=length(vViewPosition),fa=smoothstep(25.,190.,D);vec2 p=vW.xz;float mac=texture2D(detail,p*.0045).r,mid=texture2D(detail,p*.021+.4).r;
        vec4 g1=texture2D(gA,p*.17),g2=texture2D(gA,p*.031+.37),b1=texture2D(gB,p*.17)-.5,b2=texture2D(gB,p*.031+.37)-.5;float gh=mix(g1.g,g2.g,.35+fa*.5);
        vec3 aN=abs(N);float wx=smoothstep(.35,.65,aN.x/(aN.x+aN.z+.001));vec2 qx=vW.zy,qz=vW.xy;float rs=${look === 'sunset' ? '.028' : '.034'};
        vec4 r1=mix(texture2D(gA,qz*rs),texture2D(gA,qx*rs),wx),r2=mix(texture2D(gA,qz*rs*4.3),texture2D(gA,qx*rs*4.3),wx);vec4 k1=mix(texture2D(gB,qz*rs),texture2D(gB,qx*rs),wx)-.5,k2=mix(texture2D(gB,qz*rs*4.3),texture2D(gB,qx*rs*4.3),wx)-.5;
        float rh=r1.r*.62+r2.r*.38;vec2 rn=k1.xy*1.5+k2.xy*1.1*(1.-fa*.7);vec3 RN=normalize(N+mix(vec3(rn.x,rn.y,0.),vec3(0.,rn.y,rn.x),wx)*1.5);
        vec2 gn=b1.zw*(1.-fa*.8)*${['.75', '1.5', '1.'][L.kind]}+b2.zw*.8;vec3 GN=normalize(N+vec3(gn.x,0.,gn.y)*${L.kind === 0 ? '.8' : '1.2'});
        float fb=smoothstep(120.,600.,D);if(fb>0.){vec4 w1=texture2D(gB,p*.0031)-.5,w2=texture2D(gB,p*.0097+.3)-.5;vec2 w=(w1.xy*1.3+w2.xy)*fb;N=normalize(N+vec3(w.x,0.,w.y)*1.1);RN=normalize(RN+vec3(w.x,0.,w.y)*1.2);GN=normalize(GN+vec3(w.x,0.,w.y)*.8);rh=mix(rh,texture2D(gA,p*.0097+.3).r,fb*.6);}
        float steep=1.-N.y,rk=smoothstep(.2,.36,steep+(rh-.42)*.42+(mac-.5)*.22);
        vec3 rc=mix(${glsl(L.rock[0])},${glsl(L.rock[1])},smoothstep(.12,.78,rh))*(.72+.55*mid);
        ${look === 'sunset' ? 'float st=texture2D(detail,vec2(vW.y*.031+mac*.25,.3)).r;rc*=mix(vec3(.72,.62,.62),vec3(1.22,1.08,.95),smoothstep(.3,.7,st));' : ''}
        vec3 gc=mix(${glsl(L.soil[0])},${glsl(L.soil[1])},smoothstep(.12,.85,gh+(mid-.5)*.5));
        ${look === 'snow' ? 'rk*=1.-smoothstep(.5,.78,RN.y+(g1.g-.5)*.5)*.92;gc=mix(gc,vec3(.78,.85,.96),smoothstep(.55,.2,gh)*.35);' : ''}
        ${look === 'tropic' ? 'gc=mix(gc,gc*vec3(1.5,1.12,.6)+vec3(.03,.02,0.),smoothstep(.45,.75,mac)*.6);gc*=.75+.5*g1.g;float sand=smoothstep(9.,3.5,vW.y+(mid-.5)*7.);vec3 sc=mix(vec3(.58,.45,.29),vec3(.86,.75,.56),g1.a*.6+mid*.5);gc=mix(gc,sc,sand);GN=normalize(mix(GN,N,sand*.8));' : ''}
        float pa=smoothstep(17.,7.,vP+(mid-.5)*16.+(g1.b-.4)*5.)*${look === 'ocean' ? '0.' : look === 'snow' ? '.55' : '.92'};vec3 pc=mix(${glsl(L.path[0])},${glsl(L.path[1])},smoothstep(.1,.8,g1.b*.7+mid*.4));gc=mix(gc,pc,pa);
        diffuseColor.rgb=mix(gc,rc,rk);WN=normalize(mix(GN,RN,rk));RG=mix(${['.62', '.95', '.9'][L.kind]},.86,rk);
        diffuseColor.rgb*=mix(1.,.55+.6*mix(gh,rh,rk),.55);
        ${sea ? 'float dp=-vW.y,wet=smoothstep(-1.3,-.2,dp+(mid-.5)*.8);diffuseColor.rgb*=1.-.45*wet;RG=mix(RG,.3,wet);' : ''}
        ${look === 'ocean' ? 'float ca=texture2D(detail,p*.07+vec2(t*.021,t*.013)).b*texture2D(detail,p*.093-vec2(t*.017,-t*.02)+.4).b;diffuseColor.rgb*=.8+ca*2.6*max(0.,N.y);' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=RG;`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(WN,0.)).xyz);')
      .replace('#include <fog_fragment>', FOG)
      .replace('#include <opaque_fragment>', `${look === 'snow' ? 'vec3 vv=normalize(vViewPosition);float gl=step(.93,texture2D(detail,p*2.3+vv.xy*.3).g*(.55+.5*texture2D(detail,p*5.1-vv.yx*.4).g))*(1.-fa)*(1.-rk);outgoingLight+=vec3(1.2)*gl*step(.3,dot(reflectedLight.directDiffuse,vec3(.333)));' : ''}
        ${sea ? `if(dp>0.){vec3 sw=sea(vec3(vW.x,0.,vW.z),smoothstep(1.5,11.,dp));outgoingLight=mix(outgoingLight*vec3(.6,.85,.85),sw,smoothstep(-.4,2.6,dp));float wv=sin(dp*2.3-t*.9+mid*9.)*.5+.5,fo=smoothstep(.5,.85,wv*(.45+texture2D(detail,p*.09+t*.008).b*.6+texture2D(detail,p*.23).r*.5))*smoothstep(3.4,.3,dp)*smoothstep(0.,.12,dp);outgoingLight=mix(outgoingLight,vec3(.92),fo*.85);}` : ''}
        ${look === 'snow' ? `float cv=smoothstep(-2.,-24.,vW.y+(texture2D(detail,p*.006+t*.0008).r-.5)*34.);outgoingLight=mix(outgoingLight,${glsl('#e3ebf5')},cv);` : ''}
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'ground' + look + !!sea; return m
}
/** 空氣感：越遠越淡，也越藍；看向太陽那邊偏暖 */
export const FOG = `#ifdef USE_FOG
  float ff=1.-exp(-pow(max(0.,vFogDepth)/fogFar,1.35)*2.6);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,ff);
#endif`

/** 海水：近岸和遠處共用同一個公式，接縫才看不出來 */
export const SEA = L => `vec3 sea(vec3 w,float deep){vec3 e=w-cameraPosition;float d=length(e);e/=d;vec4 n1=texture2D(detail,w.xz*.021+t*vec2(.008,.005)),n2=texture2D(detail,w.xz*.057-t*vec2(.012,.016)),n3=texture2D(detail,w.xz*.0026),n4=texture2D(detail,w.xz*.17+t*.03);float k=1./(1.+d*.007+d*d*.00002);vec3 n=normalize(vec3((n1.r-.5)*.55*k+(n2.r-.5)*.4*k+(n4.r-.5)*.16*k,1.,(n1.a-.5)*.3*k+(n2.g-.5)*.12*k+(n2.a-.5)*.3*k));float fr=.02+.98*pow(1.-max(0.,dot(-e,n)),5.);
  vec3 body=mix(${glsl(L.sea[1])},${glsl(L.sea[0])},deep)*(.7+.5*n3.r),sk=mix(${glsl(L.low)},${glsl(L.up)},clamp(reflect(e,n).y*1.3,0.,1.));vec3 c=mix(body,sk,min(.85,fr*.9));float cap=smoothstep(.6,.95,n1.b*n2.r*1.9)*smoothstep(.45,.7,n3.r)*k;c=mix(c,vec3(.9,.95,.97),cap*.6);
  float g=max(0.,dot(reflect(e,n),sd));return c+${glsl(L.sun[0])}*(pow(g,260.)*2.6*k+pow(g,22.)*.16);}`

// ───────── 地形 ─────────
export function makeLand(T, look) {
  const L = LAND[look], B = T.bowl, S = [], win = (a, w, f) => a.map((_, i) => f(a.slice(max(0, i - w), i + w + 1)))
  // 賽道中心線與五條水道裡最低的高度
  const low = win(Array.from({ length: T.end }, (_, u) => min(...T.lanes.map(l => l.P[u][1]))), 18, a => min(...a)), Y = win(low, 14, a => a.reduce((x, y) => x + y, 0) / a.length)
  for (let u = 0; u < T.end; u += 6) { const p = T.lanes[2].P[u], f = T.lanes[2].F[u]; S.push([p[0], p[2], Y[u] - 4.5, u, f[0], f[2]]) }
  const f0 = S[0]; for (let i = 1; i < 14; i++) S.unshift([f0[0] - f0[4] * i * 9, f0[1] - f0[5] * i * 9, f0[2] + i * 1.2, 0, f0[4], f0[5]])
  const hub = [B.hub[0], B.hub[2]], by = B.hub[1] - B.depth - 5; for (let i = 0; i < 12; i++) for (const r of [8, 22, 34]) S.push([hub[0] + cos(i / 12 * TAU) * r, hub[1] + sin(i / 12 * TAU) * r, by, T.length, B.fwd[0], B.fwd[2]])
  const xs = S.map(s => s[0]), zs = S.map(s => s[1]), G = 5, x0 = min(...xs) - 270, z0 = min(...zs) - 230, nx = Math.ceil((max(...xs) + 270 - x0) / G), nz = Math.ceil((max(...zs) + 60 - z0) / G), h = new Float32Array((nx + 1) * (nz + 1)), dist = new Float32Array(h.length), prog = new Float32Array(h.length)
  // 水道正下方一定要留空間：先記下每格上方最低的水道
  const cap = new Float32Array(h.length).fill(1e9), dip = (p, r, gap) => { const i0 = floor((p[0] - x0 - r) / G), i1 = Math.ceil((p[0] - x0 + r) / G), j0 = floor((p[2] - z0 - r) / G), j1 = Math.ceil((p[2] - z0 + r) / G); for (let j = max(0, j0); j <= min(nz, j1); j++) for (let i = max(0, i0); i <= min(nx, i1); i++) { const d = hypot(x0 + i * G - p[0], z0 + j * G - p[2]), c = p[1] - gap + max(0, d - r * .55) * .8, q = i + j * (nx + 1); if (c < cap[q]) cap[q] = c } }
  for (const l of T.lanes) for (let i = 0; i < l.P.length; i += 3) dip(l.P[i], 11, 3.4)
  for (let a = 0; a < 40; a++) dip([hub[0] + cos(a / 40 * TAU) * B.R0, by + 3, hub[1] + sin(a / 40 * TAU) * B.R0], 14, 3)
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

// ───────── 樹葉貼圖：四格＝闊葉、針葉、棕櫚葉、草 ─────────
let atlas
export function leafAtlas() {
  if (atlas) return atlas
  const N = 1024, h = N / 2, c = document.createElement('canvas'), x = c.getContext('2d'), R = rng(31); c.width = c.height = N
  const cell = (i, f) => { x.save(); x.beginPath(); x.rect(i % 2 * h + 3, (i >> 1) * h + 3, h - 6, h - 6); x.clip(); x.translate(i % 2 * h, (i >> 1) * h); f(); x.restore() }, hsl = (a, b, l) => `hsl(${a},${b}%,${l}%)`
  const leaf = (px, py, a, l, w, col, vein) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .45, -w, l, 0); x.quadraticCurveTo(l * .45, w, 0, 0); x.fill(); if (vein) { x.strokeStyle = vein; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 0); x.lineTo(l * .92, 0); x.stroke() } x.restore() }
  cell(0, () => { for (let i = 0; i < 620; i++) { const k = i / 620, a = R(TAU), r = sqrt(R()) * h * .44, l = 22 + k * 34 + R(-6, 6); leaf(h / 2 + cos(a) * r, h / 2 + sin(a) * r * .92, a + R(-1.1, 1.1), R(20, 36), R(6, 11), hsl(88 + R(-16, 18), R(36, 54), l * .8), hsl(80, 40, l + 10)) } })
  cell(1, () => { const twig = (px, py, a, L, d) => { x.strokeStyle = '#4a3624'; x.lineWidth = d ? 3 : 7; x.beginPath(); x.moveTo(px, py); x.lineTo(px + cos(a) * L, py + sin(a) * L); x.stroke(); for (let t = d ? .05 : .5; t < 1; t += d ? .035 : .06) for (const s of [-1, 1]) { const l = 26 * (1.15 - t * .45); x.strokeStyle = hsl(118 + R(-16, 22), R(24, 42), R(16, 36)); x.lineWidth = R(2, 3.6); x.beginPath(); const qx = px + cos(a) * L * t, qy = py + sin(a) * L * t; x.moveTo(qx, qy); x.lineTo(qx + cos(a + s * R(.6, 1)) * l, qy + sin(a + s * R(.6, 1)) * l); x.stroke() } }; twig(h / 2, h - 6, -PI / 2, h * .92, 0); for (let i = 0; i < 11; i++) for (const s of [-1, 1]) twig(h / 2, h * (.93 - i * .073), -PI / 2 + s * (1.05 - i * .025), h * (.45 - i * .033), 1) })
  cell(2, () => { x.strokeStyle = '#7f8a3c'; x.lineWidth = 9; x.beginPath(); x.moveTo(h / 2, h); x.lineTo(h / 2, 8); x.stroke(); for (let i = 0; i < 74; i++) { const t = i / 74, y = h - 26 - t * (h - 40), l = h * .47 * sin(PI * min(1, t * .8 + .2)) ** .6; for (const s of [-1, 1]) leaf(h / 2, y, s > 0 ? -.62 - t * .35 + R(-.05, .05) : PI + .62 + t * .35 + R(-.05, .05), l, R(5, 8.5), hsl(84 + R(-12, 14), R(40, 58), R(24, 46)), hsl(76, 40, 50)) } })
  cell(3, () => { for (let i = 0; i < 150; i++) { const px = h / 2 + R(-1, 1) * h * .3, lean = (px - h / 2) * .9 + R(-60, 60), t = h * R(.35, .96), w = R(3, 6); x.fillStyle = hsl(78 + R(-20, 18), R(38, 58), R(22, 48)); x.beginPath(); x.moveTo(px - w, h); x.quadraticCurveTo(px + lean * .2, h - t * .6, px + lean, h - t); x.quadraticCurveTo(px + lean * .2 + w, h - t * .55, px + w, h); x.fill() } })
  // 透明處也填綠色，縮小時邊緣才不會發黑
  const d = x.getImageData(0, 0, N, N), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = 58; p[i + 1] = 78; p[i + 2] = 30; p[i + 3] = 0 } atlas = new THREE.DataTexture(new Uint8Array(p.buffer), N, N); atlas.colorSpace = THREE.SRGBColorSpace; atlas.magFilter = THREE.LinearFilter; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.generateMipmaps = true; atlas.anisotropy = 4; atlas.needsUpdate = true; return atlas
}
export function leafMat(U, look, reach) {
  const m = new THREE.MeshStandardMaterial({ map: leafAtlas(), side: THREE.DoubleSide, alphaTest: .42, roughness: .72, envMapIntensity: .8, vertexColors: true })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { t: U.t, sunV: U.sunDir })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float t;varying vec3 vG;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvG=normalize(mat3(instanceMatrix)*normal);vec4 w4=modelMatrix*instanceMatrix*vec4(position,1.);float gust=sin(t*1.3+w4.x*.07+w4.z*.05)*.6+sin(t*3.1+w4.x*.4+w4.y*.5)*.4;transformed.xz+=gust*.018*position.y*vec2(1.,.6);
      vec3 ip=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;transformed*=smoothstep(${reach.toFixed(1)},${(reach * .82).toFixed(1)},distance(ip,cameraPosition));`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sunV;varying vec3 vG;')
      .replace('#include <alphatest_fragment>', 'vec2 tx=fwidth(vMapUv)*1024.;diffuseColor.a*=1.+max(0.,log2(max(tx.x,tx.y)))*.3;\n#include <alphatest_fragment>')
      .replace('#include <normal_fragment_maps>', `normal=normalize((viewMatrix*vec4(normalize(vG),0.)).xyz);${look === 'snow' ? 'float sn=smoothstep(.5,.95,vG.y+diffuseColor.g*3.2-.35+(gl_FrontFacing?.12:-.3));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97),sn);' : ''}`)
      .replace('#include <opaque_fragment>', 'float th=pow(max(0.,dot(normalize(vViewPosition),-normalize((viewMatrix*vec4(sunV,0.)).xyz))),3.);outgoingLight+=diffuseColor.rgb*vec3(1.2,1.25,.5)*th*1.1;\n#include <opaque_fragment>').replace('#include <fog_fragment>', FOG)
  }
  m.customProgramCacheKey = () => 'leaf' + look + reach; return m
}

// ───────── 植物：樹葉是貼圖卡片，法線朝外，光影才像一整團 ─────────
function cards() { const pos = [], nor = [], uv = [], col = [], idx = []; return {
  /** 四邊形：中心 c、右 r、上 u；格子 k；n 可以是 (點) => 法線 */
  quad(c, r, u, k, n, tone = 1, rows = 1, bend = () => [0, 0, 0]) { const b = pos.length / 3, ox = k % 2 * .5, oy = (k >> 1) * .5; for (let j = 0; j <= rows; j++) for (const i of [-1, 1]) { const v = j / rows, q = bend(v), p = c.clone().addScaledVector(r, i).addScaledVector(u, v * 2 - 1).add(V(...q)); pos.push(p.x, p.y, p.z); const m = typeof n === 'function' ? n(p) : n; nor.push(m.x, m.y, m.z); uv.push(ox + (i * .49 + .5) * .5, oy + (.99 - v * .98) * .5); col.push(tone, tone, tone) } for (let j = 0; j < rows; j++) { const a = b + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } },
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g } } }
const spin = (a, b, c, s) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c, 'YXZ')); return [V(s, 0, 0).applyQuaternion(q), V(0, s, 0).applyQuaternion(q)] }
export const FLORA = {
  broad(seed) { const R = rng(seed), o = cards(), blobs = Array.from({ length: 5 }, (_, i) => [V(i ? R(-2, 2) : 0, 6.2 + (i ? R(-1.2, 1.2) : 1), i ? R(-2, 2) : 0), i ? R(1.3, 2) : 2.3]); for (const [c, r] of blobs) for (let k = 0; k < 13; k++) { const a = R(TAU), e = Math.asin(R(-.55, 1)), d = V(cos(a) * cos(e), sin(e), sin(a) * cos(e)), p = c.clone().addScaledVector(d, r * R(.7, 1)), [x, y] = spin(R(-.7, .7), a, R(TAU), R(1.05, 1.5)); o.quad(p, x, y, 0, q => q.clone().sub(c).normalize().add(V(0, .35, 0)).normalize(), .55 + .5 * clamp((p.y - 4.2) / 4.6, 0, 1)) } return { leaf: o.geo(), trunk: [[0, -1, 0], [.15, 2.6, .1], [-.1, 5.8, -.1], .34, .16] } },
  pine(seed) { const R = rng(seed), o = cards(), N = 14; for (let i = 0; i < N; i++) { const q = i / N, y = 1.1 + q * 10.2, l = 3 * (1 - q) ** .85 + .35, n = q > .75 ? 4 : 6; for (let k = 0; k < n; k++) { const a = k / n * TAU + i * 1.1 + R(-.2, .2), d = V(cos(a), 0, sin(a)), s = V(-sin(a), 0, cos(a)), len = l * R(.85, 1.1), lift = R(-.42, -.24); o.quad(d.clone().multiplyScalar(len * .5).setY(y + lift * len * .3), s.multiplyScalar(len * .55), d.clone().multiplyScalar(len * .55).setY(lift * len * .5), 1, d.clone().multiplyScalar(.8).setY(.7).normalize(), .5 + q * .5, 2, v => [0, -.3 * v * v * len * .5, 0]) } } for (let k = 0; k < 3; k++) o.quad(V(0, 11.2, 0), V(cos(k * 1.05) * .5, 0, sin(k * 1.05) * .5), V(0, 1.3, 0), 1, V(0, .7, .7), 1); return { leaf: o.geo(), trunk: [[0, -1, 0], [0, 4, 0], [0, 11, 0], .26, .05] } },
  palm(seed) { const R = rng(seed), o = cards(), top = V(1.3, 8.6, .3); for (let k = 0; k < 15; k++) { const a = k * 2.4 + R(-.2, .2), lift = k < 6 ? R(.75, 1.1) : R(.1, .6), l = R(3.4, 4.3), d = V(cos(a), 0, sin(a)), s = V(-sin(a), 0, cos(a)); o.quad(top.clone(), s.multiplyScalar(l * .3), V(), 2, p => p.clone().sub(top).normalize().add(V(0, .9, 0)).normalize(), k < 6 ? 1.05 : .78, 5, v => { const r = l * v * (1 - .12 * v); return [d.x * r, l * (lift * v - (.55 + lift * .5) * v * v), d.z * r] }) } return { leaf: o.geo(), trunk: [[0, -1, 0], [.35, 4, .1], [1.3, 8.6, .3], .27, .17] } },
  shrub(seed) { const R = rng(seed), o = cards(); for (let k = 0; k < 12; k++) { const a = R(TAU), p = V(cos(a) * R(.2, 1), R(.3, 1.1), sin(a) * R(.2, 1)), [x, y] = spin(R(-.5, .3), a, R(TAU), R(.6, .95)); o.quad(p, x, y, 0, q => q.clone().normalize().add(V(0, .5, 0)).normalize(), .6 + p.y * .4) } return { leaf: o.geo() } },
  tuft(seed) { const R = rng(seed), o = cards(); for (let k = 0; k < 3; k++) { const a = k * 1.05 + R(.3); o.quad(V(0, .55, 0), V(cos(a) * .8, 0, sin(a) * .8), V(0, .62, 0), 3, V(0, 1, 0), R(.8, 1.05)) } return { leaf: o.geo() } },
}
/** 岩石：先切出大平面再加皺摺，才不會像馬鈴薯 */
export function boulder(seed, detail = 4) {
  const R = rng(seed), g = new THREE.IcosahedronGeometry(1, detail), cut = Array.from({ length: 11 }, () => [V(R(-1, 1), R(-.7, 1), R(-1, 1)).normalize(), R(.62, .9)]), a = g.attributes.position, p = V(), n = V()
  for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); for (const [d, k] of cut) { const o = p.dot(d) - k; if (o > 0) p.addScaledVector(d, -o * .92) } const w = fbm(p.x * 2.3 + seed, p.y * 2.9 + p.z * 2.1, 4) - .47, c = ridge(p.x * 1.7 + p.y + seed, p.z * 1.9 - p.y * .8, 3) - .3; p.multiplyScalar(1 + w * .22 + c * .12); a.setXYZ(i, p.x, p.y, p.z) }
  // 相同位置的點共用法線，表面才平順
  const M = new Map(), key = i => [a.getX(i), a.getY(i), a.getZ(i)].map(v => Math.round(v * 1e3)).join(); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < a.count; i++) { const k = key(i); M.has(k) ? M.get(k).add(n.fromBufferAttribute(N, i)) : M.set(k, V().fromBufferAttribute(N, i)) } for (let i = 0; i < a.count; i++) { n.copy(M.get(key(i))).normalize(); N.setXYZ(i, n.x, n.y, n.z) }
  g.deleteAttribute('uv'); g.setAttribute('path', new THREE.Float32BufferAttribute(new Float32Array(a.count), 1)); return g
}
