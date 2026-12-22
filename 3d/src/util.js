import * as T from 'three';
export const V=(x,y,z)=>new T.Vector3(x,y,z),lerp=(a,b,t)=>a+(b-a)*t,cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,x)=>{x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x)};
export function hash(x,y){let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296}
export function noise(x,y){const i=Math.floor(x),j=Math.floor(y);let f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);return lerp(lerp(hash(i,j),hash(i+1,j),f),lerp(hash(i,j+1),hash(i+1,j+1),f),g)}
export function fbm(x,y,o){let s=0,a=.5;for(let i=0;i<o;i++){s+=a*noise(x,y);x=x*2.03+17;y=y*2.03+9;a*=.5}return s/(1-Math.pow(.5,o))}
export function rng(s){return()=>{s=Math.imul(s^s>>>15,2246822519)+1|0;let t=Math.imul(s^s>>>13,3266489917);return((t^t>>>16)>>>0)/4294967296}}
export const GN=`float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s/.9375;}
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
/* merge parts {g,m,c,r(oughness),k(metalness)} -> one geometry with colour + 'aRM' */
export function merge(parts){let n=0,m=0;const L=parts.map(p=>{const g=p.g;if(!g.attributes.normal)g.computeVertexNormals();n+=g.attributes.position.count;m+=g.index?g.index.count:g.attributes.position.count;return g});
  const P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3),S=new Float32Array(n*2),I=n>65535?new Uint32Array(m):new Uint16Array(m);let o=0,q=0;const v=V(),nm=new T.Matrix3(),c=new T.Color();
  parts.forEach((p,k)=>{const g=L[k],a=g.attributes,cnt=a.position.count,mt=p.m||new T.Matrix4(),flip=mt.determinant()<0;nm.getNormalMatrix(mt);c.set(p.c||'#fff');
    for(let i=0;i<cnt;i++){v.fromBufferAttribute(a.position,i).applyMatrix4(mt).toArray(P,(o+i)*3);v.fromBufferAttribute(a.normal,i).applyMatrix3(nm).normalize().toArray(N,(o+i)*3);if(a.color){C[(o+i)*3]=a.color.getX(i);C[(o+i)*3+1]=a.color.getY(i);C[(o+i)*3+2]=a.color.getZ(i)}else c.toArray(C,(o+i)*3);S[(o+i)*2]=p.r==null?.45:p.r;S[(o+i)*2+1]=p.k||0}
    const M=g.index?g.index.count:cnt,at=i=>g.index?g.index.getX(i):i;for(let i=0;i<M;i+=3){I[q++]=at(i)+o;I[q++]=at(flip?i+2:i+1)+o;I[q++]=at(flip?i+1:i+2)+o}o+=cnt});
  const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(P,3));G.setAttribute('normal',new T.BufferAttribute(N,3));G.setAttribute('color',new T.BufferAttribute(C,3));G.setAttribute('aRM',new T.BufferAttribute(S,2));G.setIndex(new T.BufferAttribute(I,1));return G}
/* standard material reading roughness/metalness per vertex */
export function matRM(o){const m=new T.MeshPhysicalMaterial(Object.assign({vertexColors:true},o));m.onBeforeCompile=s=>{s.vertexShader='attribute vec2 aRM;varying vec2 vRM;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRM=aRM;');s.fragmentShader='varying vec2 vRM;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>','float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>','float metalnessFactor=vRM.y;')};return m}
export const M=(x,y,z,rx,ry,rz,sx,sy,sz)=>new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx||0,ry||0,rz||0)),V(sx||1,sy||sx||1,sz||sx||1));
export const box=(w,h,d)=>new T.BoxGeometry(w,h,d);
export function tube(a,b,r1,r2,seg){const d=b.clone().sub(a),g=new T.CylinderGeometry(r2==null?r1:r2,r1,d.length(),seg||20,1);return g.applyMatrix4(new T.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()),V(1,1,1)))}
export const pipe=(pts,r,seg,rs)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>V(...p)),false,'centripetal'),seg||24,r,rs||10);
/* superellipse loft; secs=[x,y,z,rx,ry,color?,power?]; samples a smooth spline between sections */
export function loft(secs,seg,sub){seg=seg||24;sub=sub||1;if(sub>1){const o=[],k=secs.length,cr=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);for(let i=0;i<k-1;i++)for(let q=0;q<sub;q++){const t=q/sub,A=secs[Math.max(0,i-1)],B=secs[i],C=secs[i+1],D=secs[Math.min(k-1,i+2)];o.push([0,1,2,3,4].map(j=>j>2?Math.max(1e-4,cr(A[j],B[j],C[j],D[j],t)):cr(A[j],B[j],C[j],D[j],t)).concat([t<.5?B[5]:C[5],lerp(B[6]||2,C[6]||2,t)]))}o.push(secs[k-1]);secs=o}
  const P=[],C=[],I=[],c=new T.Color(),n=secs.length;secs.forEach((s,i)=>{const a=secs[Math.max(0,i-1)],b=secs[Math.min(n-1,i+1)],t=V(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize(),sd=Math.abs(t.x)>.95?V(0,0,1):V(1,0,0),up=t.clone().cross(sd).normalize(),s2=up.clone().cross(t).normalize(),e=2/(s[6]||2);c.set(s[5]||'#fff');
    for(let k=0;k<seg;k++){const w=k/seg*Math.PI*2,x=Math.cos(w),y=Math.sin(w),u=Math.sign(x)*Math.pow(Math.abs(x),e)*s[3],v=Math.sign(y)*Math.pow(Math.abs(y),e)*s[4];P.push(s[0]+s2.x*u+up.x*v,s[1]+s2.y*u+up.y*v,s[2]+s2.z*u+up.z*v);C.push(c.r,c.g,c.b)}});
  for(let i=0;i<n-1;i++)for(let k=0;k<seg;k++){const a=i*seg+k,b=i*seg+(k+1)%seg;I.push(a,b,a+seg,b,b+seg,a+seg)}
  [0,n-1].forEach((i,e)=>{const s=secs[i],q=P.length/3;P.push(s[0],s[1],s[2]);c.set(s[5]||'#fff');C.push(c.r,c.g,c.b);for(let k=0;k<seg;k++){const a=i*seg+k,b=i*seg+(k+1)%seg;e?I.push(b,q,a):I.push(a,q,b)}});
  /* orientation from signed volume */
  let vol=0;for(let i=0;i<I.length;i+=3){const a=I[i]*3,b=I[i+1]*3,d=I[i+2]*3;vol+=P[a]*(P[b+1]*P[d+2]-P[b+2]*P[d+1])-P[a+1]*(P[b]*P[d+2]-P[b+2]*P[d])+P[a+2]*(P[b]*P[d+1]-P[b+1]*P[d])}
  if(vol<0)for(let i=0;i<I.length;i+=3){const t=I[i];I[i]=I[i+1];I[i+1]=t}
  const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(P,3));if(secs.some(s=>s[5]))G.setAttribute('color',new T.Float32BufferAttribute(C,3));G.setIndex(I);G.computeVertexNormals();return G}
