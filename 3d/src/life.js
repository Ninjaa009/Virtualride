/* life.js: animals, people and vehicles (Mint, CC0), simplified to two detail levels and real sizes; one texture sheet and one material.
   Units: metres, y up, base at y=0, front = +z. */
import * as T from 'three';
import {NR_ROUGH,NR_NORMAL} from './roadside.js';
let D=null;
export async function loadLife(base){if(D)return D;const L=new T.TextureLoader(),[J,b,c,nr]=await Promise.all([fetch(base+'life.json').then(r=>{if(!r.ok)throw new Error('life '+r.status);return r.json()}),fetch(base+'life.bin').then(r=>{if(!r.ok)throw new Error('life '+r.status);return r.arrayBuffer()}),L.loadAsync(base+'life_c.webp'),L.loadAsync(base+'life_nr.webp')]);
  c.colorSpace=T.SRGBColorSpace;c.anisotropy=nr.anisotropy=8;const G={};
  for(const k in J)G[k]=J[k].lod.map(l=>{const g=new T.BufferGeometry(),p=new Int16Array(b,l.p,l.n*3),P=new Float32Array(l.n*3),n=new Int8Array(b,l.m,l.n*4),N=new Float32Array(l.n*3),u=new Uint16Array(b,l.u,l.n*2),U=new Float32Array(l.n*2),q=J[k].q/32767;
    for(let i=0;i<l.n;i++){for(let a=0;a<3;a++){P[i*3+a]=p[i*3+a]*q;N[i*3+a]=n[i*4+a]/127}U[i*2]=u[i*2]/65535;U[i*2+1]=u[i*2+1]/65535}
    g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.setAttribute('uv',new T.BufferAttribute(U,2));g.setIndex(new T.BufferAttribute(new Uint16Array(b,l.i,l.t*3),1));g.computeBoundingBox();return g});
  return D={G,c,nr}}
/* returns [material, patch] for reg(); graze: heads of the cattle sway slowly */
export const lifeMaterial=(uT,graze)=>[new T.MeshStandardMaterial({map:D.c,normalMap:D.nr,metalness:0}),s=>{s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',NR_ROUGH).replace('#include <normal_fragment_maps>',NR_NORMAL);
  if(graze){s.uniforms.uT=uT;s.vertexShader='uniform float uT;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  #ifdef USE_INSTANCING
  {float ph=instanceMatrix[3].x*1.7+instanceMatrix[3].z*2.3,w=smoothstep(.45,1.15,position.z);transformed.x+=w*.13*sin(uT*.45+ph)*smoothstep(-.2,.6,sin(uT*.13+ph*.7));transformed.y-=w*.10*(.5+.5*sin(uT*.31+ph*1.9));transformed.x+=smoothstep(-.8,-1.1,position.z)*(1.-smoothstep(.9,1.4,position.y))*.09*sin(uT*1.9+ph);}
  #endif`)}}];
