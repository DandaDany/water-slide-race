// 角色：讀取雕好的模型，用彈簧帶動骨架，動作才會軟軟的
import * as THREE from 'three'
import { BONES, CAST } from './cast.js'
import { airy, U } from './world.js'
import { lodded } from './lod.js'
import { styled } from './poses.js'
export { CAST }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), { min, max, sin, cos, exp, abs } = Math

// ───────── 模型 ─────────
const picture = async url => { const t = new THREE.Texture(await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t }
const FACE = { value: null }, SKIN = { value: null } // 十五張臉加髮絲、男女共用的皮膚細節
let once // 選角畫面和遊戲共用同一份，不用下載兩次；失敗了下次再試
export const loadCast = () => once ??= fetchCast().catch(e => { once = null; throw e })
async function fetchCast(url = 'cast.bin') {
  const [face, skin] = await Promise.all([picture('kit/cast.webp'), picture('kit/skin.webp')]); FACE.value = face; SKIN.value = skin
  const buf = await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))), base = 4 + size, out = {}
  for (const c of head) {
    const get = (T, [at, n]) => new T(buf, base + at, n), g = new THREE.BufferGeometry(), A = (name, T, key, k, norm) => g.setAttribute(name, new THREE.BufferAttribute(get(T, c[key]), k, norm))
    // 位置與索引存的是前後差，先加回來
    const pos = new Float32Array(c.n * 3), d = get(Int16Array, c.pos), idx = new Uint16Array(c.idx[1]), e = get(Int16Array, c.idx); for (let i = 0; i < d.length; i++) pos[i] = d[i] / 16000 + (i < 3 ? 0 : pos[i - 3]); for (let i = 0; i < e.length; i++) idx[i] = e[i] + (i ? idx[i - 1] : 0)
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); A('normal', Int8Array, 'nor', 3, true); A('color', Uint8Array, 'col', 4, true); A('mat', Uint8Array, 'mat', 4); A('skinIndex', Uint8Array, 'bone', 4); A('skinWeight', Uint8Array, 'weight', 4, true); A('uv', Uint16Array, 'uv', 2, true)
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(V(0, .9, 0), 1.8); out[c.id] = g
  }
  return out
}
const NOISE = `float h31(vec3 p){p=fract(p*.3183099+vec3(.11,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nz(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float drop(vec3 p,float wet){vec3 i=floor(p),c=vec3(h31(i+1.3),h31(i+7.1),h31(i+13.7))*.36+.32;float r=.1+.2*h31(i+3.9);return smoothstep(r,r*.55,length(fract(p)-c))*step(.95-.35*wet,h31(i+21.3));}`
const BUMPY = (n, k) => `{float n=${n};vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);normal=normalize(normal-${k}*(cross(dy,normal)*dFdx(n)+cross(normal,dx)*dFdy(n))/max(dot(dx,cross(dy,normal)),1e-7));}`
// 泳裝花紋：p 是模型座標，回傳 0 底色、1 配色、2 黃色花心
const PATTERN = `float cloth(vec3 p,float id){float a=atan(p.x-(id>4.5&&p.y<.8?.09*sign(p.x):0.),-p.z),w=fwidth(p.y)+1e-4;if(id<.5)return 0.;
if(id<1.5){float f=abs(fract(p.y/.052)-.5)*.052;return smoothstep(.0155,.0155-w,f);}
if(id<2.5){float b=p.y/.055,i=floor(b);vec2 q=vec2(fract(a/.42+i*.5)-.5,fract(b)-.5)*vec2(.06,.055);return smoothstep(.0145+w,.0145,length(q));}
if(id<3.5)return smoothstep(.022+w,.022,abs(p.z-.005))*step(.1,abs(p.x));
if(id<4.5){float d=abs(abs(p.x)-.088-.06*abs(p.y-1.));return smoothstep(.0125+w,.0125,d);}
float b=p.y/.085,i=floor(b);vec2 q=vec2(fract(a/.75+i*.5)-.5,fract(b)-.5);float r=length(q),t=atan(q.y,q.x),v=w*12.;return max(smoothstep(.31+.1*cos(t*5.)+v,.31+.1*cos(t*5.),r),2.*smoothstep(.1+v,.1,r));}`
function bodyMat(who) {
  const k = CAST.indexOf(who), m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .9, side: THREE.DoubleSide }); Object.assign(m.userData, { cut: { value: 9 }, belly: { value: 0 }, pump: { value: 0 } })
  m.onBeforeCompile = s => {
    airy(s); Object.assign(s.uniforms, { trim: { value: new THREE.Color(who.trim) }, faces: FACE, skinMap: SKIN, fill: U.fill, tile: { value: new THREE.Vector3(k % 4, k / 4 | 0, who.sex) } }); for (const k in m.userData) s.uniforms[k] = m.userData[k]
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mat;varying vec4 vM;varying vec3 vB;varying vec2 vT;uniform float belly,pump;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 bd=position-vec3(0.,1.05,.05);float bl=belly*exp(-pow(length(bd*vec3(.9,1.05,1.))/.25,2.5))*mix(.62,1.,smoothstep(.13,-.05,position.z));bd=normalize(bd+vec3(0.,0.,-.03));objectNormal=normalize(mix(objectNormal,bd,min(1.,bl*1.2)));float pp=pump*max(smoothstep(.16,.27,abs(position.x))*smoothstep(.66,.5,abs(position.x)),exp(-pow(distance(position,vec3(0.,1.24,-.02))/.17,4.))*.7);`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=mat;vB=position;vT=uv;transformed+=bd*bl*.37+objectNormal*pp*.1;')
    // 種類：0 皮膚（帶水光）1 頭髮 2 布 3 亮面 4 金屬 5 橡膠 6 花瓣
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vM;varying vec3 vB;varying vec2 vT;uniform vec3 trim,tile,fill;uniform float cut;uniform sampler2D faces,skinMap;${NOISE}${PATTERN}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=kd<.5?mix(mix(.42,.62,wet),.12,bead):kd<1.5?.6:kd<2.5?.7:kd<3.5?.1:kd<4.5?.25:kd<5.5?.32:.8;`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kd>3.5&&kd<4.5?1.:0.;')
      .replace('#include <color_fragment>', `if(cut<1.2?vB.y>cut||abs(vB.x)>.25:vB.y>cut&&abs(vB.x)<.24)discard;\n#include <color_fragment>\nfloat kd=floor(vM.x+.5),lod=0.;if(vColor.a<.5)diffuseColor=vec4(texture2D(faces,vec2(tile.x+vT.x*2.,tile.y+1.-vT.y*2.)*.25).rgb,1.);vec3 pore=kd<.5?texture2D(skinMap,vec2((tile.z+vT.x)*.5,1.-vT.y)).xyz:vec3(.5,.5,1.);float card=kd>.5&&kd<1.5&&vT.x>0.?1.:0.,hue=.5;if(card>.5){vec2 h=texture2D(faces,(3.+vec2(vT.x,1.-vT.y))*.25).xy;float l=length(fwidth(vT))*512.;if(h.y*(1.+clamp(l-1.,0.,4.)*.35)<.42)discard;hue=h.x;diffuseColor.rgb*=.62+.7*h.x;}float ao=vM.z/255.,wet=kd<.5?nz(vB*13.):0.,px=length(fwidth(vB)),strand=0.,near=smoothstep(.006,.0015,px),bead=kd<.5&&near>0.?drop(vB*vec3(105.,85.,105.),wet)*near:0.;diffuseColor.rgb=pow(diffuseColor.rgb,vec3(2.2));if(vM.w>.5){float e=(vM.w/255.-.5)/14.;if(kd>.5&&kd<1.5)e+=(nz(vB*vec3(230.,40.,230.))-.5)*.007;if(e>0.)discard;}if(kd>1.5&&kd<2.5&&vM.w>.5){float e=(vM.w/255.-.5)/14.,id=floor(vM.y+.5),wide=step(7.5,id),k=cloth(vB,id-8.*wide),c=mix(.011,.023,wide),hem=clamp((e+c)/min(fwidth(e)+1e-5,.003)+1.,0.,1.);diffuseColor.rgb=mix(mix(diffuseColor.rgb,trim,min(k,1.)),vec3(1.,.62,.05),max(k-1.,0.));diffuseColor.rgb=mix(diffuseColor.rgb,trim,hem);}if(kd<.5)diffuseColor.rgb*=mix(vec3(.62,.36,.3),vec3(1.),ao)*mix(vec3(.5,.3,.25),vec3(1.),pore.z)*(.93+.12*wet)*(near>0.?1.+(nz(vB*260.)-.5)*.16*near:1.);else diffuseColor.rgb*=mix(.4,1.,ao);if(kd>.5&&kd<1.5&&card<.5){strand=nz(vB*vec3(190.,26.,190.));diffuseColor.rgb*=mix(1.,.55+.9*strand,smoothstep(.02,.004,px));}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif(kd>.5&&kd<1.5)material.specularF90=.2;') // 髮束是斜的薄片，不壓低邊緣反光會整片變灰藍
      .replace('#include <normal_fragment_maps>', `if(card>.5)normal*=faceDirection;if(kd<.5&&px<.02){vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vT),s1=dFdy(vT);vec3 a=cross(q1,normal),b=cross(normal,q0),T=a*s0.x+b*s1.x,B=a*s0.y+b*s1.y;float e=max(dot(T,T),dot(B,B));if(e>0.){float k=inversesqrt(e);vec2 w=(pore.xy*2.-1.)*1.25;normal=normalize(T*k*w.x+B*k*w.y+normal);}}if(kd<.5&&px<.006)${BUMPY('(nz(vB*240.)*.35+bead)', '.0008*near')}if(kd>.5&&kd<1.5&&px<.012)${BUMPY('strand', '.0022*smoothstep(.01,.003,px)')}if(kd>1.5&&kd<2.5&&px<.006)${BUMPY('sin(vB.x*420.+vB.z*420.)*sin(vB.y*504.)', '.0009*smoothstep(.006,.002,px)')}`)
      .replace('#include <opaque_fragment>', `float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6);outgoingLight+=diffuseColor.rgb*(kd<.5?vec3(.3,.2,.17):vec3(kd<1.5?.5:kd<2.5||kd>5.5?.4:.12))*rim*ao;outgoingLight*=mix(.78,1.,ao);outgoingLight+=diffuseColor.rgb*fill*(.55+.45*saturate(dot(normal,normalize(vViewPosition))))*ao;\n#include <opaque_fragment>`)
  }
  return m
}

// ───────── 姿勢：每根骨頭寫「朝哪個方向」，x 右、y 上、z 後；左右對稱時只寫右邊，不對稱再用 L 覆蓋 ─────────
const POSE = {
  sit: { y: .13, torso: [0, .9, .44], head: [0, 1, -.04], arm: [.86, .4, -.05], fore: [.4, .88, -.25], leg: [.16, .3, -.94], shin: [.05, -.24, -.97] },
  lie: { y: .11, torso: [0, .1, .99], head: [0, .52, .85], arm: [.5, -.05, .5], fore: [-.28, .05, -.95], leg: [.08, .02, -1], shin: [-.05, .0, -1] },
  stand: { y: .7, yaw: -1.05, torso: [.05, .95, -.28], head: [.05, 1, -.05], face: 1, arm: [.95, .12, .1], fore: [.86, .42, -.3], leg: [.6, -.76, -.24], shin: [.22, -.96, .16], L: { arm: [-.95, .3, 0], fore: [-.88, .1, -.42], leg: [-.6, -.76, -.24], shin: [-.24, -.96, .14] } },
  fly: { y: .82, torso: [0, .95, -.3], head: [0, 1, .1], arm: [.8, .62, -.1], fore: [.72, .7, .05], leg: [.45, -.55, -.7], shin: [.2, -.7, .68], L: { leg: [-.5, -.8, .3], shin: [-.2, -.6, .77] } },
  hang: { y: .9, torso: [0, .98, .15], head: [0, 1, .3], arm: [.35, .93, -.2], fore: [.1, .98, -.2], leg: [.14, -.95, .2], shin: [.03, -.8, .6] },
  dizzy: { y: .13, torso: [0, .98, .1], head: [.35, .9, 0], arm: [.9, -.2, -.3], fore: [.7, .3, -.6], leg: [.4, .2, -.86], shin: [.2, -.3, -.9] },
  carry: { y: .85, torso: [0, .9, -.42], head: [0, .9, .4], arm: [.9, .1, -.4], fore: [.9, .35, -.2], leg: [.22, -.9, .35], shin: [.12, -.85, .5] },
  cheer: { y: .84, torso: [0, 1, .04], head: [0, 1, .06], arm: [.97, .2, -.05], fore: [-.3, .94, -.1], leg: [.26, -.96, 0], shin: [.04, -1, .04] },
  sad: { y: .13, torso: [0, .93, -.36], head: [0, .8, -.6], arm: [.3, -.75, -.6], fore: [-.25, -.35, -.9], leg: [.16, .62, -.78], shin: [.04, -.86, -.5] },
  kick: { y: .78, torso: [0, .9, .42], head: [0, 1, -.15], arm: [.85, .2, .3], fore: [.7, .7, -.2], leg: [.1, .16, -1], shin: [.02, .1, -1], L: { leg: [-.2, -.95, .15], shin: [-.05, -.96, .3] } },
  punch: { y: .7, torso: [0, .93, -.36], head: [0, 1, -.05], arm: [.3, .12, -.95], fore: [.02, .14, -1], leg: [.4, -.72, -.55], shin: [.1, -.98, .15], L: { arm: [-.75, -.45, .2], fore: [.1, .6, -.8], leg: [-.35, -.72, .58], shin: [-.1, -.8, .58] } },
  back: { y: .7, torso: [.2, .95, .1], head: [0, 1, -.05], arm: [.85, .35, .5], fore: [.6, .6, .5], leg: [.4, -.72, -.55], shin: [.1, -.98, .15], L: { arm: [-.6, 0, -.7], fore: [-.1, .2, -1], leg: [-.35, -.72, .58], shin: [-.1, -.8, .58] } }, // 武器往旁邊拉開，再橫掃
  side: { y: .66, torso: [-.28, .9, -.36], head: [0, 1, -.05], arm: [-.15, .1, -1], fore: [-.6, .05, -.8], leg: [.4, -.72, -.55], shin: [.1, -.98, .15], L: { arm: [-.75, -.45, .2], fore: [-.3, .5, .6], leg: [-.35, -.72, .58], shin: [-.1, -.8, .58] } },
  over: { y: .74, torso: [0, .97, .22], head: [0, 1, 0], arm: [.35, .95, .25], fore: [0, .85, .5], leg: [.4, -.72, -.55], shin: [.1, -.98, .15], L: { arm: [-.5, .5, -.7], fore: [-.1, .5, -.85], leg: [-.35, -.72, .58], shin: [-.1, -.8, .58] } }, // 武器舉過頭，再往下劈；丟水球也是
  down: { y: .64, torso: [0, .84, -.55], head: [0, 1, -.1], arm: [.15, -.1, -1], fore: [0, -.45, -.9], leg: [.4, -.72, -.55], shin: [.1, -.98, .15], L: { arm: [-.75, -.45, .3], fore: [-.2, .3, .9], leg: [-.35, -.72, .58], shin: [-.1, -.8, .58] } },
  tuck: { y: .5, torso: [0, .9, -.45], head: [0, .9, -.45], arm: [.35, -.35, -.87], fore: [-.2, -.3, -.93], leg: [.14, .45, -.88], shin: [.04, -.85, .5] }, // 抱膝翻跟斗
  ko: { y: .12, torso: [0, .06, 1], head: [.25, .2, .95], arm: [.95, .15, .2], fore: [.8, .5, .2], leg: [.35, .25, -.9], shin: [.3, -.1, -.95] },
  offer: { y: .84, torso: [.34, .94, -.12], head: [.1, 1, -.1], arm: [.95, .28, -.28], fore: [.97, .1, -.32], leg: [.2, -.97, 0], shin: [.05, -1, .05], L: { arm: [-.5, -.8, 0], fore: [-.2, .3, -.9] } },
  offerL: { y: .84, torso: [-.34, .94, -.12], head: [-.1, 1, -.1], arm: [.5, -.8, 0], fore: [.2, .3, -.9], leg: [.2, -.97, 0], shin: [.05, -1, .05], L: { arm: [-.95, .28, -.28], fore: [-.97, .1, -.32] } },
  holdTall: { y: .13, torso: [0, .98, .18], head: [0, 1, -.05], arm: [.14, .1, -.98], fore: [-.38, .4, -.83], leg: [.3, .2, -.94], shin: [.1, -.24, -.97] }, // 直立畫面很窄，手要更靠中間
  hold: { y: .13, torso: [0, .98, .18], head: [0, 1, -.05], arm: [.3, .16, -.95], fore: [-.3, .42, -.86], leg: [.3, .2, -.94], shin: [.1, -.24, -.97] },
  wash: { y: .84, torso: [0, 1, .08], head: [0, 1, .1], arm: [.75, .62, .1], fore: [-.75, .55, .35], leg: [.3, -.95, 0], shin: [.05, -1, .05], L: { arm: [-.7, -.5, -.3], fore: [.75, .1, -.6] } },
  cling: { y: .2, torso: [0, .32, -.95], head: [0, .9, -.45], arm: [.35, .1, -.94], fore: [-.3, .05, -.95], leg: [.2, -.05, .98], shin: [.1, .2, .97] },
  bar: { y: .88, torso: [0, 1, .06], head: [0, 1, -.1], arm: [.3, .95, 0], fore: [-.05, 1, 0], leg: [.12, -1, -.02], shin: [.02, -1, .12] },
  dip: { y: .5, torso: [0, 1, -.1], head: [0, 1, .1], arm: [.3, .95, 0], fore: [-.05, 1, 0], leg: [.34, -.25, -.9], shin: [.04, -.9, .5] },
  plank: { y: .15, torso: [0, .34, -.94], head: [0, .9, -.4], arm: [.5, .1, -.85], fore: [-.2, .2, -.95], leg: [.13, -.02, 1], shin: [.05, 0, 1] },
  crouch: { y: .5, torso: [0, .78, -.62], head: [0, 1, -.2], arm: [.4, -.6, .7], fore: [.1, -.3, .95], leg: [.3, -.2, -.93], shin: [.05, -.9, .5] },
  run: { y: .84, torso: [0, .95, -.3], head: [0, 1, -.02], arm: [.2, -.8, 0], fore: [-.05, .3, -1], leg: [.05, -1, 0], shin: [0, -1, .3] },
  feet: { y: .5, torso: [0, .74, .68], head: [0, 1, .02], arm: [.72, .7, .1], fore: [.42, .9, -.05], leg: [.14, .2, -.97], shin: [.05, .06, -1] }, // 腳先進水道
  drive: { y: .5, torso: [0, .88, -.47], head: [0, 1, .1], arm: [.42, -.42, -.8], fore: [.05, -.12, -1], leg: [.56, -.3, -.77], shin: [.2, -.9, .4] },
}
const REST = BONES.map(b => V(...b.end).sub(V(...b.at)).normalize()), LIMB = [['arm', 3, 5], ['fore', 4, 6], ['leg', 7, 9], ['shin', 8, 10]]

export class Body {
  constructor(cast, id) {
    const who = CAST.find(c => c.id === id) || CAST[0], bones = BONES.map(b => { const o = new THREE.Bone(); o.name = b.name; return o })
    BONES.forEach((b, i) => { const up = b.up < 0 ? [0, 0, 0] : BONES[b.up].at; bones[i].position.set((b.at[0] - up[0]) * (b.name.startsWith('arm') ? who.sh : 1), b.at[1] - up[1], b.at[2] - up[2]); if (b.up >= 0) bones[b.up].add(bones[i]) })
    this.id = who.id; this.tall = who.tall; this.sh = who.sh; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.tilt.add(bones[0]); bones[0].updateWorldMatrix(true, true)
    const mesh = new THREE.SkinnedMesh(cast[who.id], bodyMat(who)); mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; lodded(mesh, 8.5); this.tilt.add(mesh); this.tilt.scale.setScalar(this.tall)
    this.mesh = mesh; this.look = mesh.material.userData; this.cut = this.look.cut; this.bones = bones; this.dir = {}; this.vel = {}; this.y = .3; this.vy = 0; this.yaw = 0; this.q = BONES.map(Q); this.t = Math.random() * 9
    for (const k of ['torso', 'head', ...LIMB.flatMap(([n]) => [n + 'R', n + 'L']), 'hair']) { this.dir[k] = V(0, 1, 0); this.vel[k] = V() }
    this.snap = true
  }
  /** pose 姿勢名，每個人有自己的版本，plain 就用共用的；push 是身體感受到的加速度（自己的座標）；steer 左右傾；look 頭往左右看 */
  update(pose, dt, { push = V(), steer = 0, look = 0, wave = 1, flail = 0, lift = 0, stride, grip, plain, customPose } = {}) {
    const P = customPose || (!plain && styled(this.id, pose)) || POSE[pose] || POSE.sit, t = this.t += dt, d = this.dir, fly = pose === 'fly' || pose === 'carry' ? 1 : .35, n = min(4, Math.ceil(dt / .012)), h = dt / n || 0
    const goal = (k, [x, y, z], s = 1, stiff = 130, damp = 13, loose = .012) => { const g = V(x * s, y, z).normalize(), v = this.vel[k], a = d[k]; if (this.snap) { a.copy(g); return } for (let i = 0; i < n; i++) { v.addScaledVector(g.clone().sub(a), stiff * h).addScaledVector(v, -damp * h).addScaledVector(push, -loose * stiff * .1 * h); a.addScaledVector(v, h) } a.normalize() }
    const sway = (f, a, p = 0) => sin(t * f + p) * a * wave
    this.yaw += ((P.yaw || 0) - this.yaw) * (this.snap ? 1 : 1 - exp(-dt * 9)); const c = cos(this.yaw), s = sin(this.yaw), spin = v => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
    goal('torso', [P.torso[0] + steer * .3, P.torso[1], P.torso[2]], 1, 95, 11, .03); goal('head', [P.head[0] + steer * .12 + sway(2.1, .05), P.head[1], P.head[2] + sway(3.3, .03)], 1, 75, 8, .05)
    LIMB.forEach(([name], n) => { for (const m of [1, -1]) {
      let v = m < 0 ? P.L?.[name] || [-P[name][0], P[name][1], P[name][2]] : P[name]; if (stride !== undefined) { const a = stride + (m > 0 ? 0 : Math.PI), s = sin(a), up = max(0, cos(a)); v = [[.25 * m, -.8, .75 * s], [-.1 * m, .35 + .4 * s, -.9], [.05 * m, -1, -.95 * s], [0, -1 + .5 * up, .25 - .95 * s + 1.5 * up]][n] } v = P.yaw && !P.w ? spin(v) : v; const up = n < 2, w = flail && (f => flail * sin(t * f + m * 2.1 + n * 1.7)) // flail：暈倒或被打飛時，手腳亂甩
      goal(name + (m > 0 ? 'R' : 'L'), [v[0] + (up ? steer * .2 : 0) + (P.wag && name === 'fore' ? sin(t * 7 + (P.L ? 0 : m)) * P.wag : 0) + (w && w(13)), v[1] + (up ? sway(9 * fly + 3, .1 * fly + .04, m + (name === 'fore')) : sway(6, .05 * fly, m * 2)) + (w && abs(w(10.3))), v[2] + (up ? sway(7, .06, m * 2) : sway(8, .12 * fly, m)) + (w && w(11.7) * .7)], 1, up ? 100 : 130, up ? 8 : 12, up ? .05 : .02)
    } })
    goal('hair', [sway(9, .16), -.72, .7 + sway(13, .1)], 1, 60, 4.5, .1)
    this.vy += ((P.y + lift - this.y) * 120 - this.vy * 13) * min(.03, dt); this.y = max(.04, this.y + this.vy * min(.03, dt)); if (this.snap) { this.y = P.y + lift; this.vy = 0 }
    // 方向轉成骨頭旋轉：軀幹先轉，四肢再扣掉軀幹的旋轉
    const q = this.q, yaw = Q().setFromAxisAngle(UP, this.yaw), T = Q().setFromUnitVectors(UP, d.torso), H = Q().setFromUnitVectors(UP, d.head)
    q[0].copy(T).multiply(yaw); q[1].copy(T).slerp(H, .25).multiply(yaw); q[2].copy(H).multiply(Q().setFromAxisAngle(UP, (P.face ? this.yaw * .12 : this.yaw) + look))
    if (grip) for (const m of [-1, 1]) { // 手抓住橫桿：從肩膀到握點，兩段手臂自己彎
      const a = V(m * .2 * this.sh, .265, .012).applyQuaternion(q[1]).add(V(0, .16, 0).applyQuaternion(q[0])), to = V(m * grip[0], grip[1] - this.y, grip[2]).sub(a), D = min(.53, max(.12, to.length())), u = to.normalize(), x = (.25 ** 2 - .3 ** 2 + D * D) / (2 * D), pole = V(m, -.45, .25); pole.addScaledVector(u, -pole.dot(u)).normalize()
      const el = u.clone().multiplyScalar(x).addScaledVector(pole, Math.sqrt(max(0, .0625 - x * x))), k = m > 0 ? 'R' : 'L'; d['arm' + k].copy(el).normalize(); d['fore' + k].copy(u).multiplyScalar(D).sub(el).normalize(); this.vel['arm' + k].set(0, 0, 0); this.vel['fore' + k].set(0, 0, 0)
    }
    for (const [name, l, r] of LIMB) for (const [i, k] of [[l, 'L'], [r, 'R']]) q[i].setFromUnitVectors(REST[i].clone().applyQuaternion(yaw), d[name + k]).multiply(yaw)
    q[11].copy(H).multiply(Q().setFromUnitVectors(REST[11], d.hair))
    BONES.forEach((b, i) => { this.bones[i].quaternion.copy(b.up < 0 ? q[0] : q[b.up].clone().invert().multiply(q[i])) })
    this.bones[0].position.set(0, this.y, 0); this.snap = false
  }
  /** 第一人稱只畫一部分，影子還是全身：9 全身、1.33 不畫頭、1 腰部以下、-9 都不畫 */
  part(n) { this.cut.value = n }
  /** 坐著時臀部離水面的高度 */
  get seat() { return this.y * this.tall }
  at(i, out = V()) { return this.bones[i].getWorldPosition(out) }
  dispose() { this.root.removeFromParent(); this.root.traverse(o => o.isMesh && (o.material.dispose(), o.skeleton?.dispose())) }
}
