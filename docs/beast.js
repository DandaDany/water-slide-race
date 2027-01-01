// 雕好的動物，以及水豚的毛：一層一層往外長的殼，每層只留下毛尖，濕的時候會黏成一束一束
import * as THREE from 'three'
import { U } from './world.js'
const { min } = Math; export const BEAST = {}
export async function loadBeasts(url = 'beast.bin') {
  const buf = await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))), base = 4 + size
  for (const [name, c] of Object.entries(head)) {
    const get = (T, [at, n]) => new T(buf, base + at, n), g = BEAST[name] = new THREE.BufferGeometry(), sum = (a, k, f) => { for (let i = k; i < a.length; i++) a[i] += a[i - k]; return f ? a.map(f) : a }
    g.setAttribute('position', new THREE.BufferAttribute(sum(Float32Array.from(get(Int16Array, c.pos)), 3, v => v / 12000), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(get(Int8Array, c.nor), v => v / 127), 3)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(get(Uint8Array, c.col), v => (v / 255) ** 2.2), 3)); g.setAttribute('kind', new THREE.BufferAttribute(Float32Array.from(get(Uint8Array, c.kind)), 1)); g.setAttribute('fur', new THREE.BufferAttribute(get(Uint8Array, c.fur), 1, true)); g.setIndex(new THREE.BufferAttribute(Uint16Array.from(sum(Int32Array.from(get(Int16Array, c.idx)), 1)), 1))
  }
}
const made = {}
/** 毛。layers 層數，long 毛長，fine 毛的粗細（越大越細） */
export function fur(name, layers, long, fine) {
  const key = [name, layers, long, fine].join(); made[key] ??= coat(name, layers, long, fine); const o = new THREE.Mesh(...made[key]); o.frustumCulled = false; return o
}
function coat(name, layers, long, fine) {
  const g = new THREE.InstancedBufferGeometry(), b = BEAST[name]; g.index = b.index; for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.instanceCount = layers
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, envMapIntensity: .7, side: THREE.DoubleSide })
  m.onBeforeCompile = s => {
    s.uniforms.t = U.t; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fur;varying vec3 vP,vD;varying float vH,vF;uniform float t;').replace('#include <begin_vertex>', `float h=(float(gl_InstanceID)+1.)/${layers.toFixed(1)};vec3 dir=vec3(0.,-.5,1.);dir=normalize(dir-normal*dot(dir,normal)+1e-4);vP=position;vH=h;vF=fur;vD=normalize(normalMatrix*mix(dir,normal,.25));vec3 transformed=position+(normal*h*(1.-.35*h)+dir*h*h*1.5+vec3(sin(t*3.+position.z*9.),0.,0.)*h*h*.12)*fur*${long};`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP,vD;varying float vH,vF;float h3(vec3 p){p=fract(p*.3183+vec3(.1,.27,.43));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      vec4 cell(vec3 p){vec3 i=floor(p),f=fract(p);float d=9.;vec3 id=i;for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 o=vec3(x,y,z),q=o+vec3(h3(i+o),h3(i+o+7.3),h3(i+o+13.1))-f;float e=dot(q,q);if(e<d){d=e;id=i+o;}}return vec4(id,sqrt(d));}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nif(vF<.03)discard;vec3 st=vec3(1.,.9,.17)*${fine};vec4 c=cell(vP*st),w=cell(vP*st*.27+3.);float r=h3(c.xyz),tall=(.45+.55*r)*(.7+.45*(1.-w.w));if(c.w>mix(.62,.16,vH/tall)||vH>tall)discard; // 一根一根的毛，越往尖端越細；濕毛黏成束\n      diffuseColor.rgb*=mix(.28,1.25,vH)*(.75+.5*h3(w.xyz+3.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.56,.3),smoothstep(.55,1.,vH)*r*.55);`)
      .replace('#include <opaque_fragment>', `vec3 V=normalize(vViewPosition),D=normalize(vD);float sp=0.;\n#if NUM_DIR_LIGHTS>0\nfloat dh=dot(D,normalize(V+directionalLights[0].direction));sp=pow(max(0.,1.-dh*dh),38.)*.5;\n#endif\nfloat rim=pow(1.-abs(dot(normal,V)),2.5);outgoingLight+=vec3(.95,.97,1.)*sp*vH*.35*min(1.,diffuseColor.r*9.)+diffuseColor.rgb*rim*.5;\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'fur' + layers + long + fine; return [g, m]
}
