// 鏡頭：場景畫完之後的步驟。環境遮蔽＋接觸陰影 → 時間抗鋸齒（順便放大）→ 輝光、光束、自動曝光 → 景深 → 動態模糊、色調、膠片感
import * as THREE from 'three'
import { U, SWIFT } from './world.js'
const { min, max, round, hypot, exp } = Math, VIEWS = 4, FOLK = 6, vec4s = (n, ...a) => Array.from({ length: n }, () => new THREE.Vector4(...a)), vec3s = n => Array.from({ length: n }, () => new THREE.Vector3()), mats = n => Array.from({ length: n }, () => new THREE.Matrix4())
const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o })
const halton = (i, b) => { let f = 1, r = 0; for (; i; i = Math.floor(i / b)) r += (f /= b) * (i % b); return r }, JIT = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5])

// 每個畫格共用的資料：各分割畫面的範圍、鏡頭矩陣（都以鏡頭為原點，離起點再遠也不會抖）
const all = { box: { value: vec4s(VIEWS, 0, 0, 1, 1) }, n: { value: 1 }, inv: { value: mats(VIEWS) }, fwd: { value: mats(VIEWS) }, old: { value: mats(VIEWS) }, step: { value: vec3s(VIEWS) }, eye: { value: vec3s(VIEWS) }, zz: { value: vec4s(VIEWS, .15, 5200, 1, 0) }, jit: { value: new THREE.Vector2() }, frame: { value: 0 }, sun: U.sunDir, orb: U.orb, t: U.t,
  folk: { value: vec4s(FOLK, 0, -1e4, 0, 1) }, move: { value: vec3s(FOLK) }, up: { value: vec3s(FOLK) } }
const HEAD = `precision highp float;precision highp int;precision highp sampler2D;in vec2 u;uniform vec4 box[4],zz[4];uniform int n;uniform mat4 inv[4],fwd[4],old[4];uniform vec3 step_[4],eye[4];uniform vec2 jit;uniform float frame,t;uniform vec3 sun,orb;
int which(vec2 p){for(int i=0;i<n;i++){vec4 b=box[i];if(p.x>=b.x&&p.x<b.x+b.z&&p.y>=b.y&&p.y<b.y+b.w)return i;}return 0;}
float far(float d,int i){return zz[i].x*zz[i].y/(zz[i].y-d*(zz[i].y-zz[i].x));}
vec3 from(vec2 l,float d,int i){vec4 p=inv[i]*vec4(vec3(l,d)*2.-1.,1.);return p.xyz/p.w;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p+5.588238*mod(frame,8.),vec2(.06711056,.00583715))));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\n`
// 快的那條路：場景直接縮成四分之一大，四次取樣剛好蓋滿 4×4 點
const QUAD = `uniform sampler2D map;out vec4 o;void main(){vec2 e=1./vec2(textureSize(map,0));o=vec4(min((textureLod(map,u+e*vec2(-1.,-1.),0.).rgb+textureLod(map,u+e*vec2(1.,-1.),0.).rgb+textureLod(map,u+e*vec2(-1.,1.),0.).rgb+textureLod(map,u+e,0.).rgb)*.25,vec3(14.)),1.);}`
const pass = (frag, uniforms = {}, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { ...all, step_: all.step, ...uniforms }, vertexShader: 'in vec3 position;in vec2 uv;out vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: (SWIFT ? '#define SWIFT\n' : '') + HEAD + frag, ...o }), T = (v = null) => ({ value: v })

// ───────── 環境遮蔽與接觸陰影：從深度推回位置，看四周有沒有東西擋住天光，再往太陽走幾步看有沒有東西擋住陽光 ─────────
const AO = `uniform sampler2D dep;uniform float taps;out vec4 o;void main(){int i=which(u);vec4 b=box[i];ivec2 sz=textureSize(dep,0),c=ivec2(u*vec2(sz));vec2 px=1./vec2(sz);float d=texelFetch(dep,c,0).r;if(d>=1.){o=vec4(1.,1.,1e4,1.);return;}
  #define L(q) ((q-b.xy)/b.zw)
  #define AT(e) from(L((vec2(c+e)+.5)*px),texelFetch(dep,clamp(c+e,ivec2(0),sz-1),0).r,i)
  vec3 p=AT(ivec2(0)),x1=AT(ivec2(1,0))-p,x2=p-AT(ivec2(-1,0)),y1=AT(ivec2(0,1))-p,y2=p-AT(ivec2(0,-1));float z=far(d,i);vec3 N=normalize(cross(dot(x1,x1)<dot(x2,x2)?x1:x2,dot(y1,y1)<dot(y2,y2)?y1:y2));
  float r=ign(gl_FragCoord.xy),R=.75+z*.018,s=min(.5*R*zz[i].z/z,.16),a=0.;
  for(float k=0.;k<taps;k++){float f=sqrt((k+r)/taps),w=(k+r)*2.399963;vec2 q=L(u)+vec2(cos(w)/zz[i].w,sin(w))*f*s;if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))continue;vec3 v=from(q,textureLod(dep,b.xy+q*b.zw,0.).r,i)-p;float v2=dot(v,v);a+=max(0.,dot(v,N)-.0015*z-.01)/(v2+.06)*smoothstep(R*R*1.6,0.,v2);}
  float ao=pow(clamp(1.-a*1.9*R/taps,0.,1.),1.35),sh=1.,len=.34+z*.03;
  if(dot(N,sun)>.02&&z<90.){vec3 q0=p+N*(.008+z*.0016);for(float k=0.;k<taps;k++){float f=(k+r)/taps;vec3 q=q0+sun*len*f*f;vec4 e=fwd[i]*vec4(q,1.);vec2 g=e.xy/e.w*.5+.5;if(any(lessThan(g,vec2(0.)))||any(greaterThan(g,vec2(1.))))break;float h=e.w-far(textureLod(dep,b.xy+g*b.zw,0.).r,i);if(h>.006+z*.0012&&h<.16+len*.5){sh=f*.6;break;}}}
  float fade=smoothstep(60.,170.,z);o=vec4(mix(ao,1.,fade),mix(sh,1.,smoothstep(50.,90.,z)),z,1.);}`
const SOFT = `uniform sampler2D map;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(map,0)-1;vec4 a=texelFetch(map,c,0);vec3 s=vec3(a.rg,1.);for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec4 b=texelFetch(map,clamp(c+ivec2(x,y),ivec2(0),m),0);float w=exp(-abs(b.z-a.z)/(.02*a.z+.02));s+=vec3(b.rg,1.)*w;}o=vec4(s.rg/s.z,a.z,1.);}`

// ───────── 時間抗鋸齒：每格把鏡頭偏一點點，和前幾格疊起來；低解析度也能疊出高解析度。第二張輸出是每點的移動量和距離 ─────────
const TAA = `uniform sampler2D map,dep,ao,past;uniform float cut[4],useAo;uniform vec4 folk[${FOLK}];uniform vec3 move[${FOLK}],up[${FOLK}];layout(location=0) out vec4 o;layout(location=1) out vec4 o2;
  vec3 yc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}vec3 cy(vec3 c){float a=c.x-c.z;return vec3(a+c.y,c.x+c.z,a-c.y);}vec3 sq(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 un(vec3 c){return c/max(1e-3,1.-max(c.r,max(c.g,c.b)));}
  void main(){int i=which(u);vec4 b=box[i];vec2 sz=vec2(textureSize(map,0)),p=u*sz;ivec2 lo=ivec2(b.xy*sz+.5),hi=ivec2((b.xy+b.zw)*sz-.5),c=clamp(ivec2(floor(p+jit)),lo,hi),near=c;float d=1.,W=0.,best=0.;vec3 s=vec3(0.),m1=s,m2=s;
    float dc=texelFetch(dep,c,0).r;d=dc;
    #define NEAR(x,y) {ivec2 k=clamp(c+ivec2(x,y),lo,hi);float e=texelFetch(dep,k,0).r;if(e<d){d=e;near=k;}}
    NEAR(1,1)NEAR(-1,1)NEAR(1,-1)NEAR(-1,-1)
    vec2 ln=((vec2(near)+.5)/sz-b.xy)/b.zw,l=(u-b.xy)/b.zw;vec3 P=from(ln,d,i);float z=d<1.?far(d,i):1e4;vec3 mv=step_[i];float own=0.;
    if(z<90.)for(int k=0;k<${FOLK};k++){vec3 q=P-(folk[k].xyz-eye[i]),r=q-up[k]*.6*folk[k].w;float h=dot(q,up[k]),w=smoothstep(1.5,1.05,length(r)/folk[k].w)*smoothstep(.05,.16,h);mv-=move[k]*w;own=max(own,w);}
    vec4 A=fwd[i]*vec4(P,1.),B=old[i]*vec4(d<1.?P+mv:P,1.);vec2 v=(A.xy/A.w-B.xy/B.w)*.5,h=l-v;
    float dark=1.,zc=far(dc,i);if(useAo>.5&&dc<1.){vec2 hs=vec2(textureSize(ao,0)),g=u*hs-.5;ivec2 k=ivec2(floor(g));vec2 f=fract(g);vec3 q=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 e=texelFetch(ao,clamp(k+ivec2(x,y),ivec2(0),ivec2(hs)-1),0).rgb;float w=((x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)+.02)/(.02+abs(e.z-zc)/zc);q+=vec3(e.rg,1.)*w;}dark=mix(1.,q.x/q.z,.92)*mix(.5,1.,q.y/q.z);}
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 k=clamp(c+ivec2(x,y),lo,hi);vec3 q=yc(sq(max(texelFetch(map,k,0).rgb,vec3(0.))*dark));vec2 f=vec2(k)+.5-jit-p;float w=exp(-2.1*dot(f,f));s+=q*w;W+=w;best=max(best,w);m1+=q;m2+=q*q;}
    vec3 now=s/W;m1/=9.;vec3 sd=sqrt(max(vec3(0.),m2/9.-m1*m1));
    vec3 old3=now;float a=1.;if(cut[i]<.5&&all(greaterThan(h,vec2(0.)))&&all(lessThan(h,vec2(1.)))){ // 歷史畫面用銳利的取樣，轉彎時才不會越疊越糊
      vec2 hs=vec2(textureSize(past,0)),q=(b.xy+h*b.zw)*hs,e=floor(q-.5)+.5,f=q-e,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,t0=(e-1.)/hs,t3=(e+2.)/hs,t12=(e+w2/w12)/hs;vec2 L0=b.xy+1./hs,L1=b.xy+b.zw-1./hs;
      #define H(x,y) textureLod(past,clamp(vec2(x,y),L0,L1),0.).rgb
      vec3 g=H(t12.x,t0.y)*w12.x*w0.y+H(t0.x,t12.y)*w0.x*w12.y+H(t12.x,t12.y)*w12.x*w12.y+H(t3.x,t12.y)*w3.x*w12.y+H(t12.x,t3.y)*w12.x*w3.y;g/=(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y);
      old3=yc(sq(max(g,vec3(0.))));vec3 lo3=m1-sd*1.15,hi3=m1+sd*1.15,c0=(lo3+hi3)*.5,ex=(hi3-lo3)*.5+1e-4,dv=old3-c0,un3=abs(dv/ex);float mx=max(un3.x,max(un3.y,un3.z));if(mx>1.)old3=c0+dv/mx;
      float sp=length(v*vec2(textureSize(past,0))*b.zw);a=mix(.075,.2,clamp(sp/26.,0.,1.))*mix(.45,1.,smoothstep(.15,.8,best));}
    vec3 r=un(max(vec3(0.),cy(mix(old3,now,a))));if(any(equal(floatBitsToUint(vec4(r,1.))&0x7f800000u,uvec4(0x7f800000u))))r=vec3(0.);o=vec4(min(r,vec3(60.)),1.);o2=vec4(v,z,own);}`

// ───────── 輝光：一路縮小再一路放大 ─────────
const DOWN = `uniform sampler2D map;uniform float first;out vec4 o;void main(){vec2 e=1./vec2(textureSize(map,0));
  #define S(x,y) textureLod(map,u+vec2(x,y)*e,0.).rgb
  vec3 a=S(-2.,2.),b=S(0.,2.),c=S(2.,2.),d=S(-2.,0.),m=S(0.,0.),f=S(2.,0.),g=S(-2.,-2.),h=S(0.,-2.),i=S(2.,-2.),j=S(-1.,1.),k=S(1.,1.),l=S(-1.,-1.),q=S(1.,-1.);
  vec3 v=m*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+q)*.125;if(first>.5)v=min(v,vec3(14.));o=vec4(v,1.);}`
const RISE = `uniform sampler2D map,low;out vec4 o;void main(){vec2 e=1./vec2(textureSize(low,0));
  #define S(x,y) textureLod(low,u+vec2(x,y)*e,0.).rgb
  vec3 v=S(0.,0.)*4.+(S(-1.,0.)+S(1.,0.)+S(0.,1.)+S(0.,-1.))*2.+S(-1.,1.)+S(1.,1.)+S(-1.,-1.)+S(1.,-1.);o=vec4(mix(textureLod(map,u,0.).rgb,v/16.,.62),1.);}`
// 光束：從每一點往太陽的方向看，路上的天空越亮、光束越強
const SHAFT = `uniform sampler2D map,vel;uniform float power;out vec4 o;void main(){int i=which(u);vec4 b=box[i],s=fwd[i]*vec4(orb,0.);vec2 l=(u-b.xy)/b.zw;if(s.w<=.05||power<=0.){o=vec4(0.);return;}vec2 c=s.xy/s.w*.5+.5,d=(c-l)/18.;float j=ign(gl_FragCoord.xy);vec3 a=vec3(0.);float w=1.;for(float k=0.;k<18.;k++){vec2 q=l+d*(k+j);if(all(greaterThan(q,vec2(.002)))&&all(lessThan(q,vec2(.998)))){vec2 g=b.xy+q*b.zw;vec3 c=min(textureLod(map,g,0.).rgb,vec3(6.));
#ifdef SWIFT
a+=c*smoothstep(1.,3.,lum(c))*w;
#else
a+=c*step(3e3,textureLod(vel,g,0.).z)*w;
#endif
}w*=.94;}vec2 e=(c-l)*vec2(zz[i].w,1.);o=vec4(a/18.*power*smoothstep(.25,.7,s.w)*exp(-dot(e,e)*1.6),1.);}`
// 曝光像眼睛一樣慢慢適應：進隧道變亮，衝出洞口先白一下
const EYE = `uniform sampler2D map,was;uniform float rate,key;out vec4 o;void main(){int i=int(gl_FragCoord.x);vec4 b=box[i];float a=0.,w=0.;for(int y=0;y<7;y++)for(int x=0;x<9;x++){vec2 l=(vec2(x,y)+.5)/vec2(9.,7.),c=l-vec2(.5,.42);float k=exp(-dot(c,c)*3.);a+=log2(max(lum(textureLod(map,b.xy+l*b.zw,0.).rgb),1e-3))*k;w+=k;}float e=clamp(key/exp2(a/w),.62,2.3),p=texelFetch(was,ivec2(i,0),0).r;o=vec4(p>0.?mix(p,e,rate):e);}`
// 景深：focus 是（近焦、遠焦、近處模糊、遠處模糊），兩個焦距之間都清楚
const COC = 'uniform vec4 focus[4];float coc(float z,int i){vec4 f=focus[i];return z<f.x?min(1.,(f.x/max(z,.05)-1.)*.8)*f.z:z>f.y?(1.-f.y/z)*f.w:0.;}'
const BOKEH = `uniform sampler2D map,vel;${COC}out vec4 o;void main(){int i=which(u);vec4 b=box[i];vec2 sz=vec2(textureSize(map,0));float H=sz.y*b.w,z=textureLod(vel,u,0.).z,c=coc(z,i)*H,r=ign(gl_FragCoord.xy)*6.2832,R=max(focus[i].z,focus[i].w)*H;vec3 s=textureLod(map,u,0.).rgb;float w=1.,nr=0.;
  for(float k=1.;k<=18.;k++){float q=sqrt(k/18.)*R,a=k*2.399963+r;vec2 g=u+vec2(cos(a),sin(a))*q/sz;g=clamp(g,b.xy+1./sz,b.xy+b.zw-1./sz);float zs=textureLod(vel,g,0.).z,cs=coc(zs,i)*H;if(zs>z)cs=min(cs,c*1.5);float m=smoothstep(q-1.,q+.5,cs);s+=textureLod(map,g,0.).rgb*m;w+=m;if(zs<z&&zs<focus[i].x)nr+=m;}
  o=vec4(s/w,max(smoothstep(.35,1.6,c),min(1.,nr/7.)));}`
const LAST = `uniform sampler2D map,vel,glow,ray,dof,eyes;uniform vec4 fx[4];uniform vec3 tint,dark,light;uniform float shut,veil,useDof,crisp,vivid;${COC}out vec4 o;float h(float x){return fract(sin(x*127.1)*43758.5453);}
  // AgX：亮部像底片一樣慢慢褪成白，不會死白也不會變螢光色
  vec3 agx(vec3 v){const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104),I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);v=M*v;v=clamp((log2(max(v,1e-8))+12.47393)/16.5,0.,1.);vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;v=pow(max(v*1.05-.012,0.),vec3(1.34));v=mix(vec3(lum(v)),v,vivid);return clamp(I*v,0.,1.);}
  void main(){int i=which(u);vec4 b=box[i],f=fx[i];vec2 l=(u-b.xy)/b.zw,c=vec2(.5,.56),sz=vec2(textureSize(map,0)),px=sz*b.zw;if(f.z>0.){l+=vec2(sin(l.y*9.+t*7.),cos(l.x*8.+t*6.))*.012*f.z;}
    float bead=0.;if(f.w>.02){float ce=min(px.x,px.y)*.15;for(int k=0;k<2;k++){vec2 g=l*px/ce*(1.+float(k)*.8)+float(k)*3.7,id=floor(g),q=fract(g)-.5;float z=h(id.x*7.3+id.y*31.7+float(k)*3.),y=.1+.22*h(z*3.1);vec2 e=q-(vec2(h(z*9.),h(z*17.))-.5)*.5;float m=smoothstep(y,y*.55,length(e*vec2(1.,.8)))*step(h(z*5.3),f.w*.24);l-=e*m*1.7*ce/px;bead+=m*pow(max(0.,dot(e/y,vec2(-.55,.75))),4.)*.6;}} // 鏡頭上的水珠
    l=clamp(l,.002,.998);vec2 g=b.xy+l*b.zw,e=1./sz,d=l-c;float r=length(d*vec2(1.,.8));
#ifdef SWIFT
vec2 m=d*smoothstep(.2,.7,r)*f.x*.6;
#else
vec4 v=textureLod(vel,g,0.);vec2 m=v.xy*shut+d*smoothstep(.16,.75,r)*f.x*.6;
#endif
float ml=length(m);m*=min(1.,.045/max(ml,1e-5));float j=ign(gl_FragCoord.xy)-.5,mp=length(m*px);
    vec3 col=textureLod(map,g,0.).rgb;if(mp>1.5){vec3 s=col;float w=1.;for(float k=0.;k<6.;k++){vec2 q=b.xy+clamp(1.-abs(1.-abs(l+m*((k+.5+j)/6.-.5))),.002,.998)*b.zw;
#ifdef SWIFT
const float a=1.;
#else
vec4 z=textureLod(vel,q,0.);float a=z.z>v.z-.6?1.:min(1.,length(z.xy)*shut/max(ml,1e-5)*.9);
#endif
s+=textureLod(map,q,0.).rgb*a;w+=a;}col=s/w;}
    vec3 nb=(textureLod(map,g+vec2(e.x,0.),0.).rgb+textureLod(map,g-vec2(e.x,0.),0.).rgb+textureLod(map,g+vec2(0.,e.y),0.).rgb+textureLod(map,g-vec2(0.,e.y),0.).rgb)*.25,df=textureLod(map,g,0.).rgb-nb;col=max(vec3(0.),col+clamp(df,-.25*nb-.01,.25*nb+.01)*crisp*smoothstep(6.,0.,mp));

#ifndef SWIFT
    if(useDof>.5){vec4 q=textureLod(dof,g,0.);col=mix(col,q.rgb,q.a);}
#endif

    vec3 gl=textureLod(glow,g,0.).rgb;float ex=texelFetch(eyes,ivec2(i,0),0).r;col=mix(col,gl,.075)+max(vec3(0.),gl-1.5/ex)*.16+textureLod(ray,g,0.).rgb+bead*.5/ex;
    float a=atan(d.y,d.x)*22.,id=floor(a),z=h(id),ln=smoothstep(.5,.0,abs(fract(a)-.5)*(1.2+z*3.))*step(.62,z)*smoothstep(.34,.72,r+.08*sin(t*31.+z*40.))*f.y;col=mix(col,vec3(1.3/ex),ln*.14);
    col*=ex*tint;col*=1.-smoothstep(.35,1.05,r)*.38;col=agx(col);float y=lum(col);col+=dark*(1.-smoothstep(0.,.5,y))+light*smoothstep(.45,1.,y);col=mix(col,col*col*(3.-2.*col),.42);
    col+=(h(dot(gl_FragCoord.xy,vec2(.0671,.1137))+fract(t*7.13))-.5)*mix(.022,.008,y);o=vec4(mix(vec3(0.),clamp(col,0.,1.),veil),1.);}`

export class Lens {
  constructor(renderer) {
    this.r = renderer; this.scene = SWIFT ? rt({ depthBuffer: true, samples: 4, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }) : rt({ depthBuffer: true, depthTexture: Object.assign(new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)), minFilter: THREE.LinearFilter }); this.ao = [0, 1].map(() => rt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.past = [0, 1].map(() => rt({ count: 2 })); for (const p of this.past) p.textures[1].minFilter = p.textures[1].magFilter = THREE.NearestFilter
    this.down = Array.from({ length: 6 }, () => rt()); this.up = Array.from({ length: 5 }, () => rt()); this.ray = rt(); this.dof = rt(); this.eye = [0, 1].map(() => rt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); for (const e of this.eye) e.setSize(VIEWS, 1)
    const focus = this.focus = T(vec4s(VIEWS, 3, 45, .004, .003)); this.fx = T(vec4s(VIEWS)); this.cut = T([1, 1, 1, 1])
    this.m = { ao: pass(AO, { dep: T(this.scene.depthTexture), taps: T(10) }), soft: pass(SOFT, { map: T() }), taa: pass(TAA, { map: T(this.scene.texture), dep: T(this.scene.depthTexture), ao: T(), past: T(), cut: this.cut, useAo: T(1) }), down: pass(DOWN, { map: T(), first: T(0) }), rise: pass(RISE, { map: T(), low: T() }), ray: pass(SHAFT, { map: T(), vel: T(), power: T(0) }), eye: pass(EYE, { map: T(), was: T(), rate: T(1), key: T(.2) }), bokeh: pass(BOKEH, { map: T(), vel: T(), focus }),
      last: pass(LAST, { map: T(), vel: T(), glow: T(), ray: T(), dof: T(), eyes: T(), fx: this.fx, focus, tint: T(new THREE.Color(1, 1, 1)), dark: T(new THREE.Vector3()), light: T(new THREE.Vector3()), shut: T(.5), veil: T(1), useDof: T(1), crisp: T(.85), vivid: T(1.3) }) }
    if (SWIFT) { const { down, rise, ray, eye, last } = this.m; this.m = { quad: pass(QUAD, { map: T() }), down, rise, ray, eye, last } }
    this.kit = new THREE.Scene(); for (const k in this.m) this.kit.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m[k])) // 只用來預先編譯
    this.flat = new THREE.Scene(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.flat.add(this.q); this.cam = new THREE.Camera(); this.i = 0; this.seen = []; this.pose = []; this.dt = 1 / 60; this.fxOn = { ao: true, dof: true, ssr: true }
    this.keep = { vp: new THREE.Matrix4(), r: new THREE.Matrix4(), p: new THREE.Matrix4() }
  }
  /** w、h 是輸出大小，k 是實際繪製的比例 */
  size(w, h, k) {
    if (SWIFT) { const a = max(8, round(w * k)), b = max(8, round(h * k)); if (this.scene.width !== a || this.scene.height !== b) this.scene.setSize(a, b); if (this.w !== w || this.h !== h) { this.w = w; this.h = h; this.down.forEach((t, i) => t.setSize(max(2, w >> i + 2), max(2, h >> i + 2))); this.up.forEach((t, i) => t.setSize(max(2, w >> i + 2), max(2, h >> i + 2))); this.ray.setSize(max(2, w >> 3), max(2, h >> 3)) } return }
    const a = max(8, round(w * k)), b = max(8, round(h * k)); if (this.scene.width !== a || this.scene.height !== b) { this.scene.setSize(a, b); for (const t of this.ao) t.setSize(max(4, a >> 1), max(4, b >> 1)) }
    if (this.w !== w || this.h !== h) { this.w = w; this.h = h; for (const t of this.past) t.setSize(w, h); this.down.forEach((t, i) => t.setSize(max(2, w >> i + 1), max(2, h >> i + 1))); this.up.forEach((t, i) => t.setSize(max(2, w >> i + 1), max(2, h >> i + 1))); this.ray.setSize(max(2, w >> 3), max(2, h >> 3)); this.dof.setSize(max(2, w >> 1), max(2, h >> 1)); this.seen = [] }
  }
  /** 選手的位置：他們自己會動，不能當成風景來推算移動量 */
  folk(list) { for (let i = 0; i < FOLK; i++) { const a = list[i], f = all.folk.value[i], m = all.move.value[i]; if (!a) { f.y = -1e4; m.set(0, 0, 0); continue } const jump = hypot(a.p[0] - f.x, a.p[1] - f.y, a.p[2] - f.z); jump < 6 ? m.set(a.p[0] - f.x, a.p[1] - f.y, a.p[2] - f.z) : m.set(0, 0, 0); f.set(...a.p, a.size || 1); all.up.value[i].set(...a.n) } }
  begin(dt) { const s = this.scene, j = JIT[this.i % 16]; this.dt = dt; this.i++; U.hush.value = SWIFT ? 1 : .5 + this.i * .618034 % 1; all.frame.value = this.i; SWIFT ? all.jit.value.set(0, 0) : all.jit.value.set(...j); s.viewport.set(0, 0, s.width, s.height); s.scissorTest = false; this.r.setRenderTarget(s); this.r.clear() } // 先關裁切再綁定，否則只會清到最後一格
  /** 第 i 格分割畫面：設定範圍和鏡頭的微小偏移，接著就可以畫場景 */
  view(i, cam, [x, y, a, b], fx, focus) {
    const s = this.scene, X = round(x * s.width), Y = round((1 - y - b) * s.height), A = round(a * s.width), B = round(b * s.height), key = [x, y, a, b].join(), { vp, r, p } = this.keep; s.viewport.set(X, Y, A, B); s.scissor.set(X, Y, A, B); s.scissorTest = true; this.r.setRenderTarget(s)
    cam.aspect = A / B; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); r.extractRotation(cam.matrixWorld).transpose(); p.copy(cam.projectionMatrix); vp.multiplyMatrices(p, r)
    const was = this.pose[i] ??= { vp: new THREE.Matrix4(), at: new THREE.Vector3(), dir: new THREE.Vector3(), d2: new THREE.Vector3() }; cam.getWorldDirection(was.d2); const cut = this.seen[i] !== key || was.at.distanceTo(cam.position) > 7 || was.dir.dot(was.d2) < .8 || was.cam !== cam; this.cut.value[i] = cut ? 1 : 0; this.seen[i] = key
    all.box.value[i].set(x, 1 - y - b, a, b); all.fwd.value[i].copy(vp); all.old.value[i].copy(cut ? vp : was.vp); all.step.value[i].copy(cut ? cam.position : was.at).negate().add(cam.position); all.eye.value[i].copy(cam.position); all.zz.value[i].set(cam.near, cam.far, p.elements[5], cam.aspect); this.fx.value[i].set(fx[0], fx[1], fx[2], fx[3] || 0); this.focus.value[i].set(...focus)
    U.ssP.value.copy(cut ? vp : was.vp); U.ssE.value.copy(cut ? cam.position : was.at); U.ssB.value.set(x, 1 - y - b, a, b); U.ssOn.value = SWIFT || cut || !this.fxOn.ssr ? 0 : 1; const past = this.past[this.i & 1]; U.ssC.value = past.textures[0]; U.ssZ.value = past.textures[1]; U.ssF.value = this.i % 64
    was.vp.copy(vp); was.at.copy(cam.position); was.dir.copy(was.d2); was.cam = cam
    cam.projectionMatrix.elements[8] -= 2 * all.jit.value.x / A; cam.projectionMatrix.elements[9] -= 2 * all.jit.value.y / B; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); all.inv.value[i].multiplyMatrices(cam.projectionMatrix, r).invert()
  }
  /** 手機用：只有光暈、光束、曝光和最後調色，都在很小的圖上算 */
  quick(n) {
    const { m, down, up, eye, r } = this, col = this.scene.texture, e = this.i & 1; all.n.value = n
    this.draw(m.quad, down[0], { map: col }); for (let i = 1; i < 5; i++) this.draw(m.down, down[i], { map: down[i - 1].texture, first: 0 }); for (let i = 3; i >= 0; i--) this.draw(m.rise, up[i], { map: down[i].texture, low: (i < 3 ? up[i + 1] : down[4]).texture })
    this.draw(m.ray, this.ray, { map: down[1].texture }); this.draw(m.eye, eye[e], { map: down[3].texture, was: eye[1 - e].texture, rate: this.fresh ? 1 : 1 - exp(-this.dt * 2.6) }); this.fresh = false
    r.setRenderTarget(null); r.setViewport(0, 0, r.domElement.width, r.domElement.height); this.draw(m.last, null, { map: col, glow: up[0].texture, ray: this.ray.texture, eyes: eye[e].texture })
  }
  draw(m, to, set = {}) { for (const k in set) m.uniforms[k].value = set[k]; this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.flat, this.cam) }
  /** 場景都畫好了：跑完後面的步驟，輸出到畫布 */
  end(n) {
    if (SWIFT) return this.quick(n)
    const { m, past, down, up, ao, eye, r } = this, now = past[1 - (this.i & 1)], old = past[this.i & 1], on = this.fxOn; all.n.value = n
    if (on.ao) { this.draw(m.ao, ao[0]); this.draw(m.soft, ao[1], { map: ao[0].texture }) }
    this.draw(m.taa, now, { ao: ao[1].texture, past: old.textures[0], useAo: on.ao ? 1 : 0 }); const [col, vel] = now.textures
    down.forEach((t, i) => this.draw(m.down, t, { map: i ? down[i - 1].texture : col, first: i ? 0 : 1 })); for (let i = 4; i >= 0; i--) this.draw(m.rise, up[i], { map: down[i].texture, low: (i < 4 ? up[i + 1] : down[5]).texture })
    this.draw(m.ray, this.ray, { map: down[2].texture, vel }); const e = this.i & 1; this.draw(m.eye, eye[e], { map: down[4].texture, was: eye[1 - e].texture, rate: this.fresh ? 1 : 1 - exp(-this.dt * 2.6) }); this.fresh = false
    if (on.dof) this.draw(m.bokeh, this.dof, { map: down[0].texture, vel })
    r.setRenderTarget(null); r.setViewport(0, 0, r.domElement.width, r.domElement.height); this.draw(m.last, null, { map: col, vel, glow: up[0].texture, ray: this.ray.texture, dof: this.dof.texture, eyes: eye[e].texture, useDof: on.dof ? 1 : 0, shut: min(1, .007 / max(.004, this.dt)) })
  }
}
