/* roadside.js: Thai roadside props, houses, road decals. Own work, CC0. Needs three 0.188 and the files beside it.
   Units: metres, y up, base of every model at y=0, front = +z. */
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
/* layers of bld_*.webp and the length in metres that one repeat covers */
export const LAYER={fibre:0,zinc:1,tile:2,boards:3,plaster:4,concrete:5,bamboo:6,shutter:7},TILE=[1.9,1.5,1.75,2.2,2.5,2.5,2,1.9];
const N=8,Z=512;let RS=null;
const load=async(L,u,srgb,rep)=>{const t=await L.loadAsync(u);if(srgb)t.colorSpace=T.SRGBColorSpace;if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};
function toArray(img,srgb){const c=document.createElement('canvas');c.width=Z;c.height=Z*N;const x=c.getContext('2d',{willReadFrequently:true}),D=new Uint8Array(Z*Z*4*N);x.drawImage(img,0,0);
  for(let l=0;l<N;l++){const s=x.getImageData(0,l*Z,Z,Z).data;for(let y=0;y<Z;y++)D.set(s.subarray(y*Z*4,(y+1)*Z*4),(l*Z+(Z-1-y))*Z*4)}/* rows flipped so that v points up */
  const t=new T.DataArrayTexture(D,Z,Z,N);t.format=T.RGBAFormat;t.type=T.UnsignedByteType;t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t}
export async function loadRoadside(base){if(RS)return RS;const L=new T.TextureLoader(),im=new T.ImageLoader();
  const[bc,bn,pc,pn,dc,dn,cells,g]=await Promise.all([im.loadAsync(base+'bld_c.webp'),im.loadAsync(base+'bld_nr.webp'),load(L,base+'props_c.webp',1),load(L,base+'props_nr.webp'),load(L,base+'road_decals_c.webp',1),load(L,base+'road_decals_nr.webp'),fetch(base+'road_decals.json').then(r=>r.json()),new GLTFLoader().loadAsync(base+'props.glb')]);
  const props={};g.scene.updateMatrixWorld(true);g.scene.traverse(o=>{if(!o.isMesh)return;const q=o.geometry.clone(),d=new T.BufferGeometry();/* plain floats: safe to merge and to instance */
    for(const k of['position','normal','uv']){const a=q.attributes[k],b=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)b[i*a.itemSize+j]=a.getComponent(i,j);d.setAttribute(k,new T.BufferAttribute(b,a.itemSize))}d.setIndex(q.index);d.applyMatrix4(o.matrixWorld);d.normalizeNormals();props[o.name||o.parent.name]=d});
  /* glTF uv has v down; TextureLoader flips the picture */for(const k in props){const u=props[k].attributes.uv;for(let i=0;i<u.count;i++)u.setY(i,1-u.getY(i))}
  return RS={bldC:toArray(bc,true),bldN:toArray(bn,false),propC:pc,propN:pn,decC:dc,decN:dn,cells,props}}
/* ---------- materials: each returns [material, patch]; register with reg(material,id,patch) ---------- */
/* texture with normal in RG and roughness in B */
export const NR_ROUGH='float roughnessFactor=texture2D(normalMap,vNormalMapUv).b;',NR_NORMAL='{vec3 mapN;mapN.xy=texture2D(normalMap,vNormalMapUv).xy*2.-1.;mapN.z=sqrt(max(0.,1.-dot(mapN.xy,mapN.xy)));mapN.xy*=normalScale;normal=normalize(tbn*mapN);}';
const nrPatch=s=>{s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',NR_ROUGH).replace('#include <normal_fragment_maps>',NR_NORMAL)};
export const propsMaterial=()=>[new T.MeshStandardMaterial({map:RS.propC,normalMap:RS.propN,metalness:0,alphaTest:.45}),nrPatch];
export const decalMaterial=()=>[new T.MeshStandardMaterial({map:RS.decC,normalMap:RS.decN,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),nrPatch];
/* flap: |x| of the bird geometry drives the wing beat; phase from the instance position */
export const birdPatch=uT=>s=>{nrPatch(s);s.uniforms.uT=uT;s.vertexShader='uniform float uT;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  {float ph=0.;
#ifdef USE_INSTANCING
  ph=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7;
#endif
  float w=max(abs(position.x)-.018,0.),a=(sin(uT*17.+ph)*.9+.15)*smoothstep(.35,-.2,sin(uT*.8+ph));transformed.y+=w*sin(a);transformed.x-=sign(position.x)*w*(1.-cos(a));}`)};
export const bldMaterial=()=>[new T.MeshStandardMaterial({vertexColors:true,metalness:0}),s=>{Object.assign(s.uniforms,{bC:{value:RS.bldC},bN:{value:RS.bldN}});
  s.vertexShader='attribute vec2 aUV;attribute vec3 aL;varying vec2 vUVm;varying vec3 vL;varying vec3 vTn;varying vec3 vP;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  vUVm=aUV;vL=aL;vP=position;{vec3 ot=abs(normal.y)>.985?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),normal));
#ifdef USE_INSTANCING
  ot=mat3(instanceMatrix)*ot;
#endif
  vTn=normalMatrix*ot;}`);
  s.fragmentShader='uniform highp sampler2DArray bC,bN;varying vec2 vUVm;varying vec3 vL;varying vec3 vTn;varying vec3 vP;vec3 gNR;float gOn;\n'+s.fragmentShader.replace('#include <color_fragment>',`
  {float l=floor(vL.x+.5);gOn=step(0.,l);l=max(l,0.);vec3 t=texture(bC,vec3(vUVm,l)).rgb;gNR=texture(bN,vec3(vUVm,l)).rgb;
  /* second, larger read breaks the repeat; damp and dust climb the first half metre */
  float g=texture(bC,vec3(vUVm*.173+vP.xz*.021,4.)).g;if(l>.5&&l<1.5)t=mix(vec3(dot(t,vec3(.4,.4,.2)))*1.15+.02,t,smoothstep(.50,.66,g));t*=.72+1.05*g*g;float gr=smoothstep(.75,0.,vP.y+(g-.55)*1.6);t=mix(t,t*vec3(.60,.50,.40),gr*.75);
  diffuseColor.rgb*=mix(vec3(1.),t,gOn)*vColor.rgb;}`).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(vL.z,clamp(gNR.b*vL.z,.05,1.),gOn);').replace('#include <metalnessmap_fragment>','float metalnessFactor=vL.y;').replace('#include <normal_fragment_maps>',`if(gOn>.5){vec2 m=gNR.xy*2.-1.;vec3 n0=normal,tt=normalize(vTn*faceDirection-n0*dot(vTn*faceDirection,n0)),bb=cross(n0,tt);normal=normalize(tt*m.x+bb*m.y+n0*sqrt(max(.04,1.-dot(m,m))));}`)}];
/* ---------- geometry ---------- */
const M4=(x,y,z,rx,ry,rz)=>new T.Matrix4().makeRotationFromEuler(new T.Euler(rx||0,ry||0,rz||0)).setPosition(x||0,y||0,z||0),B=(w,h,d)=>new T.BoxGeometry(w,h,d),CY=(a,b,h,n)=>new T.CylinderGeometry(a,b,h,n||10);
/* parts {g, t:layer name, c:tint, m:matrix, r:roughness factor, k:metalness, turn:1 quarter turn, uv:[a,b] use the geometry's own uv times a,b}. The uv is laid in metres on every face: u level, v up the slope. */
export function build(parts){let n=0;const L=parts.map(p=>{const g=(p.g.index?p.g.toNonIndexed():p.g.clone());if(p.m)g.applyMatrix4(p.m);n+=g.attributes.position.count;return g}),P=new Float32Array(n*3),Nn=new Float32Array(n*3),C=new Float32Array(n*3),U=new Float32Array(n*2),A=new Float32Array(n*3),c=new T.Color(),a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),f=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),up=new T.Vector3(0,1,0);let o=0;
  parts.forEach((p,i)=>{const g=L[i],q=g.attributes.position,l=p.t==null?-1:LAYER[p.t],s=l<0?1:TILE[l]*(p.s||1);c.set(p.c||'#fff');P.set(q.array,o*3);Nn.set(g.attributes.normal.array,o*3);
    for(let j=0;j<q.count;j+=3){a.fromBufferAttribute(q,j);b.fromBufferAttribute(q,j+1).sub(a);d.fromBufferAttribute(q,j+2).sub(a);f.crossVectors(b,d).normalize();if(Math.abs(f.y)>.985)u.set(1,0,0);else u.crossVectors(up,f).normalize();v.crossVectors(f,u);
      for(let k=0;k<3;k++){a.fromBufferAttribute(q,j+k);const w=o+j+k;let x=a.dot(u)/s,y=a.dot(v)/s;if(p.turn){const e=x;x=y;y=-e}if(p.uv){const e=g.attributes.uv;x=e.getX(j+k)*p.uv[0];y=e.getY(j+k)*p.uv[1]}U[w*2]=x+i*.37;U[w*2+1]=y+i*.19;C[w*3]=c.r;C[w*3+1]=c.g;C[w*3+2]=c.b;A[w*3]=l;A[w*3+1]=p.k||0;A[w*3+2]=p.r||(l<0?.7:1)}}o+=q.count});
  const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(P,3));G.setAttribute('normal',new T.BufferAttribute(Nn,3));G.setAttribute('color',new T.BufferAttribute(C,3));G.setAttribute('aUV',new T.BufferAttribute(U,2));G.setAttribute('aL',new T.BufferAttribute(A,3));G.computeBoundingSphere();return G}
/* two sheets that meet at a ridge along z; w = span, h = rise, d = length, e = eaves; real thickness and a ridge cap */
function roof(P,t,w,h,d,y,x,z,c,e){e=e==null?.6:e;const a=Math.atan2(h,w/2),L=(w/2+e)/Math.cos(a);for(const s of[-1,1])P.push({g:B(L,.045,d),t,c,m:M4(x+s*(w/2+e)/2,y+h-Math.tan(a)*(w/2+e)/2,z,0,0,-s*a)});P.push({g:B(.34,.05,d+.06),t:'concrete',c:'#d8d2c8',m:M4(x,y+h+.035,z)});
  for(const q of[-d/2+.06,d/2-.06])for(const s of[-1,1])P.push({g:B(L,.17,.04),t:'boards',c:'#8b7a68',m:M4(x+s*(w/2+e)/2,y+h-Math.tan(a)*(w/2+e)/2-.10,z+q,0,0,-s*a)});return a}
function gableEnd(P,t,w,h,y,x,z,c,th){const s=new T.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(0,h);P.push({g:new T.ExtrudeGeometry(s,{depth:th||.08,bevelEnabled:false}),t,c,m:M4(x,y,z-(th||.08)/2)})}
/* window on a wall that faces +z (ry turns it): recess, frame, two shutters or glass with steel bars */
function win(P,x,y,z,ry,w,h,kind,c){const R=M4(x,y,z,0,ry),A=(g,o,m)=>P.push(Object.assign({g,m:R.clone().multiply(m)},o));A(B(w,h,.03),{c:kind==='open'?'#0d0f10':'#1a2326',r:kind==='open'?.95:.12},M4(0,0,.012));
  for(const s of[-1,1]){A(B(.08,h+.16,.10),{t:'boards',c:c||'#b9a88f',turn:1},M4(s*(w/2+.04),0,.04));A(B(w,.08,.10),{t:'boards',c:c||'#b9a88f'},M4(0,s*(h/2+.04),.04))}A(B(w+.30,.05,.17),{t:'concrete'},M4(0,-h/2-.10,.07));
  if(kind==='bars'){for(let i=1;i<8;i++)A(B(.012,h,.012),{c:'#c9ccc8',r:.5,k:.3},M4(-w/2+i*w/8,0,.07));for(const q of[-.25,.25])A(B(w,.012,.012),{c:'#c9ccc8',r:.5,k:.3},M4(0,q*h,.075));A(B(.05,h,.05),{c:'#d9d6cc',r:.6},M4(0,0,.035))}
  else for(const s of[-1,1])A(B(w/2,h,.035),{t:'boards',c:c||'#a88f72',turn:1},M4(s*(w/2+w/4*Math.cos(1.0)+.05),0,.06+w/4*Math.sin(1.0),0,-s*1.0))}
const latheG=(p,n)=>new T.LatheGeometry(p.map(a=>new T.Vector2(...a)),n||20);
/* glazed rainwater jar, 1.35 m */const jar=(P,x,z,s,c)=>{P.push({g:latheG([[0,0],[.36,0],[.40,.04],[.56,.35],[.63,.70],[.60,1.0],[.46,1.24],[.38,1.30],[.38,1.36],[.43,1.40],[.40,1.42],[.34,1.38],[.33,1.30],[0,1.27]],18),t:'plaster',c:c||'#9a5a3a',r:.5,uv:[2,1],m:M4(x,0,z).scale(new T.Vector3(s,s,s))});P.push({g:CY(.44,.44,.03,16),t:'zinc',m:M4(x,1.43*s,z).scale(new T.Vector3(s,1,s))})};
export const jars=()=>{const P=[];jar(P,0,0,1);jar(P,1.35,.15,.92,'#a4684a');return build(P)};
/* wooden house on concrete posts, about 7 x 9 m, 6.3 m high */
export function houseStilt(v){v=v||0;const P=[],zinc=v%2,rf=zinc?'zinc':'fibre',y0=2.3,wc=['#ffffff','#d8cdbd','#a9b7a8'][v%3];
  for(const x of[-2.7,0,2.7])for(const z of[-3.2,0,3.2]){P.push({g:B(.22,y0+1,.22),t:'concrete',m:M4(x,(y0-1)/2,z)});P.push({g:B(.5,.18,.5),t:'concrete',m:M4(x,.05,z)})}
  for(const z of[-3.2,0,3.2])P.push({g:B(6,.2,.12),t:'boards',c:'#8f7f70',m:M4(0,y0-.05,z)});P.push({g:B(6.1,.06,7.3),t:'boards',c:'#a89683',turn:1,m:M4(0,y0+.08,0)});
  const H=2.35,yw=y0+.1+H/2;P.push({g:B(5.6,H,.07),t:'boards',c:wc,m:M4(0,yw,-3.4)},{g:B(5.6,H,.07),t:'boards',c:wc,m:M4(0,yw,1.6)},{g:B(.07,H,5),t:'boards',c:wc,m:M4(-2.8,yw,-.9)},{g:B(.07,H,5),t:'boards',c:wc,m:M4(2.8,yw,-.9)});
  for(const x of[-2.8,2.8])for(const z of[-3.4,1.6,3.5])P.push({g:B(.13,H+.1,.13),t:'boards',c:'#94806c',turn:1,m:M4(x,yw,z)});
  gableEnd(P,'boards',5.9,1.55,y0+.1+H,0,-3.4,wc);gableEnd(P,'boards',5.9,1.55,y0+.1+H,0,1.6,wc);roof(P,rf,5.9,1.6,8.6,y0+.1+H,0,.15,'#fff',.75);
  /* veranda rail, stairs, door */for(let i=0;i<13;i++)if(i<8)P.push({g:B(.035,.8,.035),t:'boards',c:'#a08c76',m:M4(-2.7+i*.42,y0+.52,3.55)});P.push({g:B(3.4,.06,.07),t:'boards',c:'#a08c76',m:M4(-1.1,y0+.93,3.55)});for(const s of[-1,1])P.push({g:B(.05,.06,1.9),t:'boards',c:'#a08c76',m:M4(s*2.8,y0+.93,2.6)},{g:B(.05,.06,1.9),t:'boards',c:'#a08c76',m:M4(s*2.8,y0+.5,2.6)});
  for(let i=0;i<9;i++)P.push({g:B(1.05,.05,.27),t:'boards',c:'#a89683',m:M4(1.75,y0-.05-i*.25,3.75+i*.24)});for(const s of[-1,1])P.push({g:B(.06,.2,3.25),t:'boards',c:'#94806c',m:M4(1.75+s*.55,y0/2+.02,4.75,Math.atan2(2.25,2.16),0,0)});
  P.push({g:B(.95,1.95,.04),t:'boards',c:'#7d5f45',turn:1,m:M4(1.3,y0+1.1,1.66)});win(P,-1.2,y0+1.35,1.64,0,.95,1.05,'open');for(const z of[-2.4,-.3]){win(P,2.84,y0+1.35,z,Math.PI/2,.9,1.05,z<-1?'open':'shut');win(P,-2.84,y0+1.35,z,-Math.PI/2,.9,1.05,'open')}
  jar(P,-3.9,-2.2,1);jar(P,-3.95,-.8,.95,'#a4684a');P.push({g:CY(.05,.05,3.2,8),c:'#8fb0c4',r:.5,m:M4(-3.6,3.1,-2.7)});
  P.push({g:B(2.6,.06,1.9),t:'boards',c:'#b09c84',m:M4(-1.1,.48,-1.2)});for(const x of[-2.2,0])for(const z of[-2,-.4])P.push({g:B(.08,.46,.08),t:'boards',m:M4(x,.23,z)});return build(P)}
/* one-storey rendered brick house with a zinc lean-to, 8 x 7 m */
export function housePlaster(v){v=v||0;const P=[],c=['#f3e6c4','#bfe0d2','#f2d3c4','#e9e9e4'][v%4],H=2.9;P.push({g:B(8.6,1.5,7.8),t:'concrete',m:M4(0,-.53,0)},{g:B(7.6,H,6.4),t:'plaster',c,m:M4(0,.2+H/2,-.3)});for(const x of[-3.8,3.8])for(const z of[-3.5,2.9])P.push({g:B(.24,H,.24),t:'plaster',c:'#eee9dc',m:M4(x,.2+H/2,z)});P.push({g:B(7.72,.35,6.52),t:'plaster',c:'#8b7f73',m:M4(0,.38,-.3)});
  for(const z of[-3.42,2.82])gableEnd(P,'plaster',7.6,1.7,.2+H,0,z,c,.16);roof(P,v%2?'fibre':'tile',7.6,1.75,7.9,.2+H,0,-.3,'#fff',.7);
  /* porch */const a=.17;P.push({g:B(8.2,.035,2.6),t:'zinc',k:.35,m:M4(0,2.85,4.05,a,0,0)});for(const x of[-3.7,0,3.7])P.push({g:B(.15,2.6,.15),t:'plaster',c:'#eee9dc',m:M4(x,1.3,5.05)});P.push({g:B(8,.10,.06),c:'#7d8a8e',r:.5,k:.4,m:M4(0,2.60,5.05)},{g:B(8.2,1.2,2.3),t:'concrete',m:M4(0,-.49,4.4)});
  P.push({g:B(.95,2.05,.05),t:'boards',c:'#a97950',turn:1,m:M4(.4,1.25,2.93)});win(P,-2.1,1.65,2.90,0,1.5,1.15,'bars');win(P,2.4,1.65,2.90,0,1.5,1.15,'bars');for(const z of[-2,.8])for(const s of[-1,1])win(P,s*3.8,1.65,z,s*Math.PI/2,1.3,1.1,'bars');win(P,0,1.7,-3.5,Math.PI,1.2,.9,'bars');jar(P,4.75,-1.6,1);jar(P,4.8,-.2,.95,'#a4684a');return build(P)}
/* village shop: open front, half-raised roller shutter, zinc awning, plain sign board */
export function shop(v){const P=[],c=['#e6d9bd','#a9cfd2'][(v||0)%2];P.push({g:B(6.6,1.5,7.2),t:'concrete',m:M4(0,-.58,.8)});for(const s of[-1,1])P.push({g:B(.14,3.1,5),t:'plaster',c,m:M4(s*3,1.7,-.4)});P.push({g:B(6,3.1,.14),t:'plaster',c,m:M4(0,1.7,-2.9)},{g:B(6,.55,.2),t:'plaster',c,m:M4(0,2.98,2.05)},{g:B(.2,3.1,.24),t:'plaster',c,m:M4(0,1.7,2.05)});
  P.push({g:B(2.8,2.5,.05),t:'shutter',c:'#cfd6d8',m:M4(-1.5,1.45,2.03)},{g:B(2.8,.75,.05),t:'shutter',c:'#cfd6d8',m:M4(1.5,2.35,2.03)});for(const x of[-1.5,1.5])P.push({g:B(2.84,.24,.26),c:'#a8adab',r:.5,k:.3,m:M4(x,2.72,2.1)});
  roof(P,'fibre',6,1.1,5.6,3.24,0,-.4,'#fff',.45);gableEnd(P,'plaster',6,1.1,3.24,0,2.0,c,.14);gableEnd(P,'plaster',6,1.1,3.24,0,-2.9,c,.14);P.push({g:B(6.7,.03,2.7),t:'zinc',k:.35,m:M4(0,2.68,3.35,.16,0,0)});for(const x of[-3.1,0,3.1])P.push({g:CY(.035,.035,2.5,8),c:'#6d7f88',r:.5,k:.5,m:M4(x,1.25,4.5)});P.push({g:B(6.7,.06,.06),c:'#6d7f88',r:.5,k:.5,m:M4(0,2.47,4.5)});
  P.push({g:B(4.4,.75,.06),t:'plaster',c:'#4f93b3',r:.6,m:M4(0,3.27,2.52)});/* shelves and stock seen through the open bay */P.push({g:B(5.7,2.6,.05),c:'#2b2620',m:M4(0,1.5,-1.2)});const K=['#b5432f','#d8a53a','#3f7d5a','#d9d4c6','#365f8a','#8a4b7a'];for(let r=0;r<4;r++){P.push({g:B(2.5,.03,.42),t:'boards',m:M4(1.5,.45+r*.5,.0)});for(let i=0;i<13;i++)P.push({g:B(.12+.05*((i*7+r)%3),.18+.06*((i*5+r*3)%4),.2),c:K[(i*3+r*5)%6],r:.55,m:M4(.4+i*.185,.58+r*.5+.03*((i*5+r*3)%4),.06)})}
  P.push({g:B(1.7,.06,.38),t:'boards',m:M4(-1.7,.62,3.1)});for(const x of[-2.4,-1])P.push({g:B(.07,.45,.34),t:'boards',m:M4(x,.39,3.1)});return build(P)}
/* roadside rest shelter (sala), 4 x 3 m */
export function sala(){const P=[];P.push({g:B(4.6,1.5,3.6),t:'concrete',m:M4(0,-.55,0)});for(const x of[-1.9,1.9])for(const z of[-1.3,1.3])P.push({g:B(.2,2.45,.2),t:'plaster',c:'#f1eee4',m:M4(x,1.4,z)},{g:B(.26,.5,.26),t:'plaster',c:'#3f7a63',m:M4(x,.42,z)});P.push({g:B(4.05,.2,.16),t:'plaster',c:'#f1eee4',m:M4(0,2.7,1.3)},{g:B(4.05,.2,.16),t:'plaster',c:'#f1eee4',m:M4(0,2.7,-1.3)});
  P.push({g:B(3.7,.08,.45),t:'concrete',c:'#dcd8cc',m:M4(0,.64,-1.2)},{g:B(3.7,.42,.1),t:'plaster',c:'#f1eee4',m:M4(0,.38,-1.35)},{g:B(3.7,.6,.08),t:'plaster',c:'#f1eee4',m:M4(0,1.02,-1.4)});for(const s of[-1,1])P.push({g:B(.42,.08,1.9),t:'concrete',c:'#dcd8cc',m:M4(s*1.75,.64,0)},{g:B(.1,.42,1.9),t:'plaster',c:'#f1eee4',m:M4(s*1.8,.38,0)});
  const Q=[];roof(Q,'tile',3.0,1.15,4.7,2.8,0,0,'#e0896c',.6);const R=new T.Matrix4().makeRotationY(Math.PI/2);Q.forEach(p=>p.m.premultiply(R));P.push(...Q);const E=[];for(const z of[-1.95,1.95])gableEnd(E,'plaster',3,1.1,2.8,0,z,'#f1eee4');E.forEach(p=>p.m.premultiply(R));P.push(...E);return build(P)}
/* field hut: woven bamboo and old zinc, 3 x 2.6 m */
export function fieldHut(){const P=[];for(const x of[-1.35,1.35])for(const z of[-1.1,1.1])P.push({g:CY(.055,.07,2.6,7),t:'boards',c:'#c9b797',uv:[.15,1],m:M4(x,1.3,z)});P.push({g:B(2.9,.07,2.4),t:'boards',m:M4(0,.75,0)},{g:B(2.7,1.25,.04),t:'bamboo',m:M4(0,1.42,-1.12)},{g:B(.04,1.25,2.2),t:'bamboo',m:M4(-1.37,1.42,0)},{g:B(3.7,.03,1.9),t:'zinc',k:.3,m:M4(0,2.72,.75,.32,0,0)},{g:B(3.7,.03,1.9),t:'zinc',k:.3,m:M4(0,2.72,-.95,-.30,0,0)});for(let i=0;i<4;i++)P.push({g:B(.05,.05,3.4),t:'boards',m:M4(-1.4+i*.93,2.62,-.1)});for(const y of[.25,.5])P.push({g:B(.55,.05,.08),t:'boards',m:M4(.8,y,1.3)});return build(P)}
/* spun concrete pole 12 m (10 m above ground), steel cross-arm, pin insulators; wire points: x -.95 -.45 .45 .95 at y 9.98; low cable y 7.4 */
export const POLE={arm:9.75,wire:9.98,xs:[-.95,-.45,.45,.95],low:7.4};
export function pole(tr){const P=[{g:new T.CylinderGeometry(.115,.20,10.6,4,1).rotateY(Math.PI/4),t:'plaster',c:'#d8d3c6',m:M4(0,4.8,0)}];P[0].g=P[0].g.toNonIndexed();P[0].g.computeVertexNormals();const st={c:'#8c9294',r:.5,k:.7};P.push({...st,g:B(2.2,.10,.075),m:M4(0,POLE.arm,.13)});for(const s of[-1,1])P.push({...st,g:B(.82,.035,.01),m:M4(s*.36,POLE.arm-.30,.16,0,0,s*.72)});
  const ins=latheG([[0,0],[.018,0],[.018,.06],[.058,.065],[.062,.085],[.034,.10],[.034,.115],[.052,.12],[.054,.14],[.028,.155],[.03,.18],[.022,.21],[0,.215]],10);for(const x of POLE.xs)P.push({g:ins,c:'#5b2f22',r:.18,m:M4(x,POLE.arm+.05,.13)});P.push({...st,g:B(.07,.55,.03),m:M4(0,POLE.low,.16)});for(const y of[-.2,0,.2])P.push({g:CY(.04,.04,.07,10),c:'#ded9ce',r:.25,m:M4(0,POLE.low+y,.21)});for(const y of[POLE.low-.12,POLE.low+.12,POLE.arm])P.push({...st,g:B(.32,.035,.36),m:M4(0,y,0)});
  if(tr){P.push({g:CY(.34,.34,.95,18),c:'#a9b0ad',r:.45,k:.2,m:M4(-.62,6.35,.0)},{g:CY(.36,.36,.05,18),c:'#9aa19f',r:.45,m:M4(-.62,6.85,0)});for(let i=0;i<14;i++)P.push({g:B(.012,.7,.12),c:'#9aa19f',r:.45,m:M4(-.62+Math.cos(i*.449)*.39,6.35,Math.sin(i*.449)*.39,0,-i*.449+Math.PI/2)});for(const x of[-.8,-.62,-.44])P.push({g:ins,c:'#5b2f22',r:.18,m:M4(x,6.88,0).scale(new T.Vector3(1.2,1.2,1.2))});P.push({...st,g:B(.9,.06,.1),m:M4(-.4,5.86,0)})}return build(P)}
/* W-beam: cross-section [height, outward offset]; sweep it along the edge as world.js does now. 8 points instead of 5 */
export const WBEAM=[[.42,.012],[.435,-.006],[.475,-.072],[.515,-.072],[.555,.008],[.605,.008],[.645,-.072],[.685,-.072],[.725,-.006],[.74,.012]];
export const railPost=()=>build([{g:B(.012,1.1,.15),t:'plaster',c:'#dfe4e6',r:.55,k:.25,m:M4(0,.2,.0)},{g:B(.07,1.1,.012),t:'plaster',c:'#dfe4e6',r:.55,k:.25,m:M4(0,.2,.075)},{g:B(.07,1.1,.012),t:'plaster',c:'#dfe4e6',r:.55,k:.25,m:M4(0,.2,-.075)},{g:B(.10,.3,.13),t:'plaster',c:'#dfe4e6',r:.55,k:.25,m:M4(-.09,.58,0)}]);
/* concrete bridge parapet, 2 m bay along z; repeat every 2 m */
export const parapet=()=>build([{g:B(.35,.25,2),t:'concrete',m:M4(0,.12,0)},{g:B(.24,.75,.24),t:'plaster',c:'#efece2',m:M4(0,.62,-.88)},{g:B(.18,.16,2),t:'plaster',c:'#efece2',m:M4(0,.95,0)},{g:B(.14,.13,2),t:'plaster',c:'#efece2',m:M4(0,.58,0)}]);
/* bamboo-and-wire field fence, 3 m bay along z */
export const fieldFence=()=>{const P=[];for(let i=0;i<2;i++)P.push({g:CY(.03,.045,1.5,7),t:'boards',c:'#d3c2a2',uv:[.15,.7],m:M4(0,.6,-1.5+i*1.5,.04-i*.07,0,i*.05)});for(const y of[.4,.75,1.1])P.push({g:B(.006,.006,3),c:'#77736a',r:.6,k:.5,m:M4(0,y,0)});return build(P)};
export const cone=()=>build([{g:latheG([[.135,.03],[.105,.18],[.072,.40],[.045,.60],[.03,.70],[0,.70]],20),c:'#e2480f',r:.55},{g:latheG([[.093,.262],[.073,.402]],20),c:'#e9e9e6',r:.3},{g:latheG([[.066,.45],[.055,.535]],20),c:'#e9e9e6',r:.3},{g:B(.38,.035,.38),c:'#2a2826',r:.8,m:M4(0,.018,0)}]);
/* sign plate from props_c.webp (props material). kind: see SIGN; returns {plate, post}: post uses the building material */
export const SIGN={curveR:[0,0],curveL:[1,0],hill:[2,0],chevron:[3,0],blankRed:[0,1],speed:[1,1],guide:[2,1],board:[3,1]};
export function sign(kind,size){const[a,b]=SIGN[kind],s=size||.75,h=1.75,g=new T.PlaneGeometry(s,s),u=g.attributes.uv,q=3/256;for(let i=0;i<4;i++)u.setXY(i,(1024+(a+q+(1-2*q)*u.getX(i))*256)/2048,1-(512+(b+q+(1-2*q)*(1-u.getY(i)))*256)/1024);g.translate(0,h+s/2,.045);const P=[{g:CY(.03,.03,h+s+.1,10),t:'plaster',c:'#aab0b2',r:.5,k:.5,m:M4(0,(h+s+.1)/2,0)}];return{plate:g,post:build(P)}}
/* ---------- road surface ----------
   Replaces the patch of roadM in world.js. Material: map=asphalt_c, normalMap=asphalt_nh (B = height). u: {uN: noise, wear: road_wear}.
   Road uv must be metres/2 (2 m repeat); aL.y must not wrap at less than 24 m. */
export const roadPatch=(uN,wear)=>s=>{s.uniforms.uN=uN;s.uniforms.uWr={value:wear};s.vertexShader='attribute vec2 aL;varying vec2 vL;varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvL=aL;vW=(modelMatrix*vec4(position,1.)).xyz;');
  s.fragmentShader='varying vec2 vL;varying vec3 vW;uniform sampler2D uN,uWr;float rR=.86,rF=0.;\n'+s.fragmentShader.replace('#include <map_fragment>',`
  {float x=vL.x,y=vL.y,ax=abs(x),n1=texture2D(uN,vW.xz*.019).r,n2=texture2D(uN,vW.xz*.13).r,n3=texture2D(uN,vW.xz*.9).b,dist=length(vFogV);
  /* same photo twice, turned and rescaled, chosen by height: no visible grid */
  vec2 uvB=vec2(-vMapUv.y,vMapUv.x)*.731+.37;vec4 A=vec4(texture2D(map,vMapUv).rgb,texture2D(normalMap,vMapUv).b),Bq=vec4(texture2D(map,uvB).rgb,texture2D(normalMap,uvB).b);float mB=smoothstep(-.12,.12,(n2-.5)*.9+(Bq.a-A.a)*.35);vec3 c=mix(A.rgb,Bq.rgb,mB);float h=mix(A.a,Bq.a,mB);
  c=mix(vec3(dot(c,vec3(.333))),c,.8)*vec3(.92,.86,.76);
  /* worn surface: two sheets, 8 and 12 m long, faded in and out along the route */
  vec3 w1=texture2D(uWr,vec2(x/7.3+.5,y/8.)).rgb,w2=texture2D(uWr,vec2(.5-x/7.3,y/12.+.37)).rgb;float a1=smoothstep(.40,.62,n1),a2=smoothstep(.55,.33,n1);float tone=((w1.r-.5)*a1+(w2.r-.5)*a2)*1.9;c*=1.+clamp(tone,-.42,.5);
  float ck=max(w1.g*a1,w2.g*a2);c=mix(c,c*vec3(.50,.46,.40),ck*.8);float tar=max(w1.b*smoothstep(.55,.66,n1),w2.b*smoothstep(.42,.31,n1));c=mix(c,vec3(.022),tar*.88);
  /* wheel paths: stone tops polished, a little darker between; oil line */
  float wp=exp(-pow((ax-1.05)/.40,2.))+exp(-pow((ax-2.75)/.40,2.));c*=mix(.88,1.14,n1)*(1.-.16*wp*(.4+n2));c*=1.-.20*exp(-pow((ax-1.88)/.30,2.))*n1;
  /* paint: gone first from the stone tops, most in the wheel path and where the noise says so */
  float fw=max(fwidth(x),.002),t=mix(.98,.36,smoothstep(.42,.70,n2*.6+n3*.25+n1*.15)),cov=1.-smoothstep(t-.10,t+.10,mix(h,.5,smoothstep(8.,40.,dist)));cov*=1.-ck*.7;float ln=smoothstep(.055+fw,.055,abs(ax-3.18)),ds=mod(y,12.),dsh=smoothstep(0.,.05,ds)*(1.-smoothstep(4.95,5.,ds)),cn=smoothstep(.055+fw,.055,ax)*dsh;
  c=mix(c,vec3(.60,.59,.55)*(.80+.25*h),ln*cov);c=mix(c,vec3(.66,.36,.040)*(.80+.25*h),cn*cov);float pt=max(ln,cn)*cov;
  rR=clamp(.93-.16*wp*(.4+h)-.10*h,.5,1.);rR=mix(rR,.55,pt);rR=mix(rR,.38,tar);rF=max(pt*.55,tar*.85);
  /* dust and laterite creep in from the verge and settle low */
  float du=smoothstep(3.15,3.72,ax+(n2-.5)*.8+(.5-h)*.35);c=mix(c,vec3(.27,.19,.115)*(.6+.8*n3),du*.85);rR=mix(rR,.97,du);diffuseColor.rgb=c;}`).replace('#include <roughnessmap_fragment>','float roughnessFactor=rR;').replace('#include <normal_fragment_maps>','{vec3 mapN;mapN.xy=(texture2D(normalMap,vNormalMapUv).xy*2.-1.)*normalScale*(1.-rF);mapN.z=1.;normal=normalize(tbn*mapN);}')};
/* ---------- road decals ----------
   pt(m) -> [x,y,z,tx,tz] on the road centre line m metres into this segment (world.js pt(m/STEP)); len in metres; HW half width; rnd() 0..1.
   Returns one BufferGeometry that follows bends, slope and the 5.5 cm crown, or null. */
const PLAN=[['tar_patch',.85,1.9],['alligator',.8,1.9],['ravel_long',.55,2.9],['ravel_block',.4,2.8],['ravel_crack',.6,2.2],['ravel_a',.5,3.0],['sealed_crack',1.0,0],['skid',.35,1.9],['oil',.6,1.88],['oil_b',.6,1.88],['pothole_b',.12,3.1],['puddle_b',0,2.9]];
export function roadDecals(pt,len,HW,rnd,o){o=o||{};const P=[],N3=[],U=[],I=[],S=RS.cells.size[0];
  const add=(name,m0,a0,k,flip)=>{const c=RS.cells.cells[name],across=name==='sealed_crack',al=(across?c.m[1]:c.m[0])*k,wd=(across?c.m[0]:c.m[1])*k,nl=Math.max(1,Math.ceil(al/.6)),nw=Math.max(1,Math.ceil(wd/.6)),b=P.length/3,[X,Y,W,H]=c.px,p=2;if(m0<0||m0+al>len)return;
    for(let i=0;i<=nl;i++){const q=pt(m0+al*i/nl),nx=-q[4],nz=q[3];for(let j=0;j<=nw;j++){const a=Math.max(-HW,Math.min(HW,a0+wd*(j/nw-.5)));P.push(q[0]+nx*a,q[1]+.055*(1-(a/HW)*(a/HW))+.006,q[2]+nz*a);N3.push(0,1,0);let e=across?j/nw:i/nl,f=across?i/nl:j/nw;if(flip&1)e=1-e;if(flip&2)f=1-f;U.push((X+p+(W-2*p)*e)/S,1-(Y+p+(H-2*p)*f)/S)}}
    for(let i=0;i<nl;i++)for(let j=0;j<nw;j++){const a=b+i*(nw+1)+j,d=a+nw+1;I.push(a,a+1,d,a+1,d+1,d)}};
  const w=o.wear==null?1:o.wear;for(const[n,per100,lane]of PLAN){const e=per100*(n.startsWith('puddle')?(o.wet||0)*40:w*4)*len/100;let q=Math.floor(e)+(rnd()<e%1?1:0);while(q--)add(n,rnd()*len,lane?(rnd()<.5?-1:1)*(lane+(rnd()-.5)*.7):0,n==='sealed_crack'?1:.75+rnd()*.7,(rnd()*4)|0)}
  if(!I.length)return null;const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(P,3));G.setAttribute('normal',new T.Float32BufferAttribute(N3,3));G.setAttribute('uv',new T.Float32BufferAttribute(U,2));G.setIndex(I);
  /* wind upward */{const p=G.attributes.position,q=I;const A=k=>[p.getX(q[k]),p.getZ(q[k])],a=A(0),b=A(1),c=A(2);if((b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1])<0){const x=G.index.array;for(let i=0;i<x.length;i+=3){const t=x[i];x[i]=x[i+1];x[i+1]=t}}}G.computeBoundingSphere();return G}
