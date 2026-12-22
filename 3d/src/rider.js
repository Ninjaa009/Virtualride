import * as T from 'three';
import {V,M,merge,matRM,tube,pipe,loft,cl,ss,lerp,noise,GN} from './util.js';
import {Bike} from './bike.js';
let D=null;
/* loads the baked human (MakeHuman base, CC0) */
export async function loadRider(base){if(D)return D;const[m,b]=await Promise.all([fetch(base+'rider.json').then(r=>r.json()),fetch(base+'rider.bin').then(r=>r.arrayBuffer())]);
  /* four baked poses: 0 seated on the hoods, 1 standing, 2 aero bars, 3 standing on the base bar; each geometry carries a base pose and one to blend to */
  const f=(o,n)=>{const r=new Int16Array(b,o,n*3),R=new Float32Array(n*3);for(let i=0;i<n*3;i++)R[i]=r[i]/16000;return new T.BufferAttribute(R,3)},C={};
  const geo=(k,a,z)=>C[k+a]=C[k+a]||(()=>{const p=m.parts[k],n=p.n,g=new T.BufferGeometry(),N=i=>new T.BufferAttribute(Float32Array.from(new Int8Array(b,p['m'+i],n*3),v=>v/127),3);g.setAttribute('position',f(p['p'+a],n));g.setAttribute('normal',N(a));g.setAttribute('aR',f(p.r,n));g.morphAttributes.position=[f(p['p'+z],n)];g.morphAttributes.normal=[N(z)];
    g.setAttribute('skinIndex',new T.BufferAttribute(new Uint8Array(b,p.j,n*4),4));g.setAttribute('skinWeight',new T.BufferAttribute(new Uint8Array(b,p.w,n*4),4,true));g.setIndex(new T.BufferAttribute(new Uint16Array(b,p.i,p.t*3),1));g.boundingSphere=new T.Sphere(V(0,.9,0),1.3);return g})();
  return D={m,geo,gear:{}}}
const m3=(R,p,o)=>{const a=new T.Matrix4().set(R[0][0],R[0][1],R[0][2],0,R[1][0],R[1][1],R[1][2],0,R[2][0],R[2][1],R[2][2],0,0,0,0,1);return a.multiply(new T.Matrix4().makeTranslation(-o[0],-o[1],-o[2]))};
const BUMP=`vec3 bmp(vec3 P,vec3 N,float h){vec3 a=dFdx(P),b=dFdy(P);vec3 r1=cross(b,N),r2=cross(N,a);float d=dot(a,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*N-g);}`;
/* road helmet built on the rest-pose head: long vents are really cut into the shell */
function helmet(c1,c2,lo){const nu=lo?96:208,nv=lo?46:96,C=[0,1.652,.045],P=[],K=[],I=[],RM=[],a=new T.Color(c1),b=new T.Color(c2),dk=new T.Color('#08090a'),q=new T.Color();
  const slot=(x,z)=>{/* depth 0..1 */let d=0;for(const[u,w,z0,z1,taper]of[[0,.082,-.42,.74,.3],[.285,.078,-.62,.74,.4],[.54,.066,-.70,.56,.45],[.755,.05,-.55,.26,.3]]){const cx=u*(1-.18*z*z-.10*z),q0=(z-(z0+z1)/2)/((z1-z0)/2),wz=w*Math.sqrt(Math.max(0,1-Math.pow(Math.abs(q0),2.6))),e=wz>.004?1-ss(wz*.55,wz*1.05,Math.abs(Math.abs(x)-cx)):0,l=1;d=Math.max(d,e*l)}
    /* cross bridges keep it a helmet, not a rake */const br=ss(.02,.085,Math.abs(z-.10+.25*x*x))*ss(.02,.085,Math.abs(z+.32+.2*x*x));return d*br};
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const f=i/nu*Math.PI*2,sx=Math.sin(f),cz=Math.cos(f);/* rim height varies around the head */const rim=cz>0?lerp(.018,.058,cz*cz):lerp(.018,-.012,cz*cz);const t=j/nv,ph0=Math.asin(cl(rim/.125,-.9,.9)),ph=lerp(Math.PI/2,ph0,Math.pow(t,.92)),h=Math.sin(ph),w=Math.cos(ph);
    let x=sx*w,z=cz*w;const tail=z<0?1+.12*Math.pow(-z,3)*(1-Math.max(0,h)*.5):1,d=slot(x,z)*ss(1.0,.86,t),ridge=.0025*Math.cos(Math.abs(x)*22)*(1-t)*(1-d),sh=1-d*.17;
    P.push(C[0]+x*(.1015+ridge)*sh,C[1]+h*(.128+ridge)*sh-(z<0?.004*z*z:0),C[2]+z*(.139+ridge)*tail*sh);const two=ss(.0,.02,Math.abs(x)-.66-.16*z);q.copy(a).lerp(b,two);q.lerp(dk,ss(.12,.5,d));if(t>.955)q.copy(dk);K.push(q.r,q.g,q.b);RM.push(lerp(.24,.85,ss(.1,.5,d)),0);if(i<nu&&j<nv){const o=j*(nu+1)+i;I.push(o,o+nu+1,o+1,o+1,o+nu+1,o+nu+2)}}
  const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(P,3));G.setAttribute('color',new T.Float32BufferAttribute(K,3));G.setIndex(I);G.computeVertexNormals();
  const N=G.attributes.normal;for(let j=0;j<=nv;j++){const o=j*(nu+1);const nx=N.getX(o)+N.getX(o+nu),ny=N.getY(o)+N.getY(o+nu),nz=N.getZ(o)+N.getZ(o+nu),l=Math.hypot(nx,ny,nz)||1;N.setXYZ(o,nx/l,ny/l,nz/l);N.setXYZ(o+nu,nx/l,ny/l,nz/l)}
  const L=[{g:G,r:.26}];
  for(const s of[1,-1]){L.push({g:pipe([[.094*s,1.672,.075],[.083*s,1.60,.075],[.055*s,1.548,.09],[.0,1.529,.099]],.0032,20,5),c:'#0c0d0f',r:.8},{g:pipe([[.094*s,1.668,-.0],[.089*s,1.625,.04],[.083*s,1.597,.073]],.003,12,5),c:'#0c0d0f',r:.8})}
  return merge(L.map(p=>({...p,r:p.r})))}
/* time-trial helmet: smooth closed shell, short tail, big visor */
function aeroHelmet(c1,c2){const nu=112,nv=56,C=[0,1.650,.042],P=[],K=[],I=[],RM=[],a=new T.Color(c1),b=new T.Color(c2),dk=new T.Color('#0b0c0e'),q=new T.Color();
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const f=i/nu*Math.PI*2,sx=Math.sin(f),cz=Math.cos(f),t=j/nv,rim=cz>0?lerp(-.030,.046,ss(.45,.95,cz)):lerp(-.030,-.040,cz*cz),ph=lerp(Math.PI/2,Math.asin(cl(rim/.125,-.9,.9)),Math.pow(t,.94)),h=Math.sin(ph),w=Math.cos(ph),x=sx*w,z=cz*w,bk=Math.max(0,-z);
    /* the tail stretches back and narrows */const tail=1+.62*Math.pow(bk,2.2)*(1-.25*Math.max(0,h)),nr=1-.42*Math.pow(bk,2.4);P.push(C[0]+x*.106*nr,C[1]+h*.129*(1-.10*bk*bk)-.012*bk*bk,C[2]+z*.143*tail);const s=ss(.0,.015,.30-Math.abs(x)-.35*h*0)*ss(-.02,.02,h-.55);q.copy(a).lerp(b,s);if(t>.97)q.copy(dk);K.push(q.r,q.g,q.b);RM.push(.16,0);if(i<nu&&j<nv){const o=j*(nu+1)+i;I.push(o,o+nu+1,o+1,o+1,o+nu+1,o+nu+2)}}
  const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(P,3));G.setAttribute('color',new T.Float32BufferAttribute(K,3));G.setIndex(I);G.computeVertexNormals();const N=G.attributes.normal;for(let j=0;j<=nv;j++){const o=j*(nu+1),nx=N.getX(o)+N.getX(o+nu),ny=N.getY(o)+N.getY(o+nu),nz=N.getZ(o)+N.getZ(o+nu),l=Math.hypot(nx,ny,nz)||1;N.setXYZ(o,nx/l,ny/l,nz/l);N.setXYZ(o+nu,nx/l,ny/l,nz/l)}
  const L=[{g:G,r:.18}];for(const s of[1,-1])L.push({g:pipe([[.096*s,1.63,.06],[.083*s,1.585,.07],[.055*s,1.545,.088],[0,1.529,.099]],.0032,20,5),c:'#0c0d0f',r:.8});return merge(L)}
/* one-piece shield glasses */
function lens(){const P=[],I=[],n=36,m=10;for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){const u=i/n*2-1,v=j/m,a=u*1.22,nose=Math.exp(-u*u*46)*.017*(1-v),out=Math.pow(Math.abs(u),4)*.012;const y=lerp(1.6235+nose+out*1.3,1.674-out*.6,v),r=.0845+.006*Math.sin(v*Math.PI);P.push(Math.sin(a)*r,y,.0655+Math.cos(a)*(r+.0105)-(v-.5)*(v-.5)*.012);if(i<n&&j<m){const o=j*(n+1)+i;I.push(o,o+1,o+n+1,o+1,o+n+2,o+n+1)}}
  const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(P,3));G.setIndex(I);G.computeVertexNormals();return G}
function frameG(){const L=[],top=[];for(let i=0;i<=18;i++){const u=i/18*2-1,a=u*1.22,o=Math.pow(Math.abs(u),4)*.012;top.push([Math.sin(a)*.0855,1.675-o*.6,.0655+Math.cos(a)*.0955])}L.push({g:pipe(top,.0026,54,6),c:'#0d0e10',r:.4});for(const s of[1,-1])L.push({g:pipe([[.0803*s,1.664,.0985],[.0915*s,1.663,.06],[.0935*s,1.66,.015],[.088*s,1.645,-.012]],.0026,16,6),c:'#0d0e10',r:.4});return merge(L)}
/* carbon-soled road shoe around the rest foot; s=+1 left */
function shoe(s,c1,c2){const L=[],x=.187,yaw=.09*s,e=(z,y,rx,ry,c,p)=>[x*s+(z-.02)*yaw*0+(.0)*s,y,z,rx,ry,c,p||2.3];
  L.push({g:loft([e(-.066,.034,.012,.018,c1),e(-.058,.040,.027,.034,c1),e(-.035,.044,.034,.041,c1),e(0,.043,.036,.0405,c1),e(.04,.0375,.038,.0375,c1),e(.08,.031,.0435,.032,c1),e(.12,.0255,.0485,.0265,c1),e(.155,.0215,.048,.0225,c1),e(.185,.019,.041,.0195,c1),e(.205,.0175,.029,.016,c1),e(.216,.017,.012,.010,c1)],30,4),r:.34});
  L.push({g:loft([[x*s,.092,-.036,.030,.034,c1],[x*s,.075,-.028,.0335,.041,c1],[x*s,.055,-.018,.035,.045,c1]].map(a=>a),26,4),r:.42});
  L.push({g:loft([e(-.062,.006,.024,.006,'#101113',3),e(-.02,.007,.029,.006,'#101113',3),e(.05,.005,.033,.0055,'#101113',3),e(.12,.0015,.0455,.0055,'#101113',3),e(.17,.003,.043,.0055,'#101113',3),e(.208,.009,.025,.005,'#101113',3)],22,4),r:.3});
  L.push({g:new T.BoxGeometry(.05,.01,.062),c:'#c23b2c',r:.6,m:M(x*s,-.008,.118)});
  for(const z of[.035,.095])L.push({g:new T.CylinderGeometry(.0118,.0128,.008,22),c:'#1a1c1f',r:.35,k:.4,m:M((x+.026)*s,.0705-z*.24,z,.28,0,-.72*s)},{g:new T.CylinderGeometry(.0085,.0085,.0095,18),c:c2,r:.4,m:M((x+.0265)*s,.0712-z*.24,z,.28,0,-.72*s)});
  for(const z of[.022,.05,.08,.108])L.push({g:pipe([[(x-.024)*s,.071-z*.24,z-.004],[x*s,.0835-z*.27,z],[(x+.024)*s,.071-z*.24,z+.004]],.0011,10,4),c:'#22252a',r:.6});return merge(L)}
/* materials: kit and skin are painted in rest space, so any colours work and edges stay razor sharp */
let logo=null;function logoTex(){if(logo)return logo;const c=document.createElement('canvas');c.width=1024;c.height=256;const x=c.getContext('2d');x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font='800 150px "IBM Plex Sans Thai",Arial,sans-serif';x.fillText('VIRTUAL RIDE',512,132,980);logo=new T.CanvasTexture(c);logo.anisotropy=8;return logo}
function kitMat(o){const m=new T.MeshPhysicalMaterial({roughness:.66,sheen:.5,sheenRoughness:.45,sheenColor:new T.Color('#9fb0c0'),side:T.DoubleSide});const u={uA:{value:new T.Color(o.a)},uB:{value:new T.Color(o.b)},uC:{value:new T.Color(o.c||'#101216')},uL:{value:logoTex()}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader='attribute vec3 aR;varying vec3 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=aR;');
    s.fragmentShader='varying vec3 vR;uniform vec3 uA,uB,uC;uniform sampler2D uL;float kH=0.;\n'+GN+BUMP+'\n'+s.fragmentShader.replace('#include <color_fragment>',`
    vec3 r=vR;float ax=abs(r.x),as=(ax-.221)*.656-(r.y-1.399)*.755;bool arm=ax>.2&&r.y>.9;float fw=max(fwidth(r.y),.0004);
    if(arm?as>.19:(r.y+.35*r.z>1.508||r.y<.615))discard;
    float waist=1.005+.02*r.z;float jer=smoothstep(waist-fw,waist+fw,r.y);
    /* jersey: angled chest blocks, side panels, sleeve bands */
    float dg=r.y-ax*.42-(r.z>0.?0.:.0);float b1=smoothstep(1.262,1.264,dg)*(1.-smoothstep(1.300,1.302,dg)),b2=smoothstep(1.314,1.316,dg)*(1.-smoothstep(1.323,1.325,dg));
    vec3 J=mix(uA,uA*.62,smoothstep(1.26,1.02,dg)*.75);J=mix(J,uB,max(b1,b2));/* side panel: one strip from the waist to the armpit, widening upwards */float sz=abs(r.z-.004-.05*(r.y-1.10))-(.020+.10*max(0.,r.y-1.06)),sf=max(fwidth(r.z),.0005),side=(1.-smoothstep(-sf,sf,sz))*step(.085,ax)*(1.-smoothstep(1.243,1.244,r.y-.25*abs(r.z)));if(!arm)J=mix(J,uC,side);
    if(arm){J=mix(uA,uB,smoothstep(.128,.13,as)*(1.-smoothstep(.142,.144,as)));J=mix(J,uC,smoothstep(.160,.1615,as));}
    if(r.y+.35*r.z>1.478)J=uC;
    vec2 lu=vec2(-r.x/.23+.5,(r.y-1.215)/.055+.5);if(!arm&&r.z<0.&&lu.x>0.&&lu.x<1.&&lu.y>0.&&lu.y<1.){float t=texture2D(uL,lu).r;J=mix(J,dot(uA,vec3(.33))>.55?uC:vec3(.93),t);}
    /* bib shorts */
    vec3 S=uC;float leg=abs(ax-.0)-0.;float st=smoothstep(.0,.003,.012-abs(r.z-.006-(r.y-.8)*.12))*step(.13,ax);S=mix(S,uB,st);float hem=1.-smoothstep(.668,.6695,r.y);S=mix(S,uC*1.9+.012,hem);
    vec3 col=mix(S,J,jer);
    /* seams and height for wrinkles, knit, stitched edges */
    float seam=0.;if(r.z>0.&&jer>.5)seam=max(seam,1.-smoothstep(.0008,.0022,ax));seam=max(seam,(1.-smoothstep(.0006,.0018,abs(r.y-waist)))*.9);if(r.z<-.03&&jer>.5&&ax<.13&&r.y<1.165){seam=max(seam,1.-smoothstep(.0006,.0018,abs(r.y-1.163)));seam=max(seam,1.-smoothstep(.0006,.0016,abs(ax-.045)));}
    if(arm)seam=max(seam,1.-smoothstep(.0006,.0018,abs(as-.160)));if(jer<.5)seam=max(seam,1.-smoothstep(.0006,.0018,abs(r.y-.669)));col*=1.-.55*seam;
    float wr=0.;float bel=exp(-pow((r.y-1.09)/.09,2.))*step(0.,r.z)*jer,hip=exp(-pow((r.y-.925)/.055,2.)),pit=exp(-pow((r.y-1.33)/.07,2.))*smoothstep(.12,.2,ax);
    wr+=bel*.0042*(vn(vec2(r.x*7.,r.y*42.+2.*vn(r.xy*9.)))-.5)*1.6;wr+=hip*.0040*(vn(vec2(ax*9.+r.z*6.,r.y*52.+ax*14.))-.5)*1.6;wr+=pit*.0040*(vn(vec2((r.y+ax)*8.,(r.y-ax)*44.))-.5)*1.6;wr+=.0022*(vn3(r*vec3(26.,15.,26.))-.5);
    float near=1.-smoothstep(.0004,.0009,fwidth(r.x)+fwidth(r.y));wr+=near*.00009*sin(r.x*2600.)*sin(r.y*2600.);wr-=seam*.0011;kH=wr;
    col*=.93+.14*vn3(r*vec3(60.,42.,60.));diffuseColor.rgb=col;`).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=bmp(-vViewPosition,normal,kH);')};m.userData.u=u;return m}
function skinMat(o){const m=new T.MeshPhysicalMaterial({roughness:.52,sheen:.2,sheenRoughness:.6,sheenColor:new T.Color('#e8a890')});const u={uK:{value:new T.Color(o.skin||'#ad7a5a')},uS:{value:new T.Color(o.sock||'#eef1f3')},uB:{value:new T.Color(o.b)},uH:{value:new T.Color('#15110f')}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader='attribute vec3 aR;varying vec3 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=aR;');
    s.fragmentShader='varying vec3 vR;uniform vec3 uK,uS,uB,uH;float kH=0.,kR=.52;\n'+GN+BUMP+'\n'+s.fragmentShader.replace('#include <color_fragment>',`
    vec3 r=vR,c=uK;float n=vn3(r*38.),n2=vn3(r*160.);c*=.90+.16*n+.06*(n2-.5);
    float red=exp(-dot((r-vec3(sign(r.x)*.146,.51,.07))*vec3(1.,1.,.8),(r-vec3(sign(r.x)*.146,.51,.07)))/.0022)*.5;c=mix(c,c*vec3(1.16,.84,.78),red);
    if(r.y>1.5){float lip=exp(-pow((r.y-1.588)/.0065,2.)-pow(r.x/.022,2.))*step(.13,r.z);c=mix(c,c*vec3(.95,.60,.56),lip);float bd=smoothstep(1.625,1.585,r.y)*smoothstep(.06,.11,r.z)*(1.-lip);c=mix(c,uH*1.6,bd*(.13+.14*n2));c=mix(c,c*vec3(1.10,.88,.84),smoothstep(.03,.05,abs(r.x))*smoothstep(1.60,1.63,r.y)*.5*step(.05,r.z));
      float hr=smoothstep(.0,.006,r.y-(1.655+.35*max(0.,r.z-.02)))*step(r.z,.125);hr=max(hr,smoothstep(.02,.012,r.z)*smoothstep(1.575,1.59,r.y)*step(abs(r.x),.081)*step(r.z,.012));c=mix(c,uH*(.7+.9*n2),hr);kR=mix(kR,.75,hr);}
    float sock=(1.-smoothstep(.2145,.2155,r.y));if(sock>0.){vec3 k=uS;k=mix(k,uB,smoothstep(.186,.187,r.y)*(1.-smoothstep(.197,.198,r.y)));c=mix(c,k*(.9+.1*sin(r.x*1500.)*sin(r.z*1500.)),sock);kR=mix(kR,.85,sock);kH+=sock*(.0009+.0009*sin(atan(r.z-.0,abs(r.x)-.19)*46.));}
    kH+=(1.-sock)*(.0007*(n-.5)+.00025*(n2-.5));
    /* fingerless gloves in the wrist-to-knuckle zone */
    float gx=length(vec2(abs(r.x)-.522,r.y-1.08)),along=(abs(r.x)-.522)*.47+(r.y-1.08)*-.52+(r.z-.203)*.85;if(r.y>.9&&abs(r.x)>.45){float gl=smoothstep(-.004,-.002,along)*(1.-smoothstep(.128,.130,along));c=mix(c,vec3(.022,.024,.028)*(1.+.5*vn3(r*220.)),gl);kR=mix(kR,.8,gl);kH+=gl*(.0016+.0002*sin(r.x*2200.)*sin(r.z*2200.));}
    diffuseColor.rgb=c;`).replace('#include <roughnessmap_fragment>','float roughnessFactor=kR;').replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=bmp(-vViewPosition,normal,kH);')};return m}
let lensG=null,frG=null,gearM=null,hatM=null;
/* o:{a,b,c,bike,bikeB,helmet,skin,lens,lo}
   o.rig: another bike {g,rear,front,crank} in place of ours. o.fit: where that bike puts the body (rider space, metres):
   {BB:[0,y,z],CR,px (pedal offset sideways),hip:[dy,dz],pitch (+ = lower back),hand:[dx,dy,dz],elbow (outwards),stop:[dx,dy,dz]}; hands are measured from the baked poses */
export function Rider(o){const{m}=D,g=new T.Group(),F=o.fit,bk=o.rig||Bike(o.bike||'#e9edf0',o.bikeB||o.a,o.tt),PA=m.poses[o.tt?2:0],PB=m.poses[o.tt?3:1],pi=o.tt?[2,3]:[0,1];g.add(bk.g);
  const vv=(P,k)=>V(...P.bones[k]),RA=m.order.map(k=>vv(PA,k)),RB=m.order.map(k=>vv(PB,k)),rest=RA.map(v=>v.clone()),ix=k=>m.order.indexOf(k);
  const bones=m.order.map((k,i)=>{const b=new T.Bone();b.position.copy(RA[i]);b.name=k;g.add(b);return b}),inv=bones.map(b=>new T.Matrix4().makeTranslation(-b.position.x,-b.position.y,-b.position.z)),sk=new T.Skeleton(bones,inv);
  const suit=new T.SkinnedMesh(D.geo(o.lo?'suit0':'suit1',...pi),kitMat(o)),skin=new T.SkinnedMesh(D.geo('skin',...pi),skinMat(o));for(const q of[suit,skin]){q.bind(sk,new T.Matrix4());q.castShadow=q.receiveShadow=true;q.frustumCulled=false;g.add(q)}
  gearM=gearM||matRM({});hatM=hatM||matRM({clearcoat:.55,clearcoatRoughness:.2,side:T.DoubleSide});const key=(o.tt?'tt':'')+(o.helmet||'#f2f4f6')+(o.a);const hg=D.gear[key]=D.gear[key]||(o.tt?aeroHelmet(o.helmet||'#f2f4f6',o.a):helmet(o.helmet||'#f2f4f6',o.helmetB||'#14161a',o.lo));lensG=lensG||lens();frG=frG||frameG();
  const qm=R=>new T.Quaternion().setFromRotationMatrix(m3(R,0,[0,0,0])),hA=qm(PA.headR),hB=qm(PB.headR),hq=new T.Quaternion(),hO=new T.Matrix4().makeTranslation(-m.headO[0],-m.headO[1],-m.headO[2]);
  const hb=new T.Group();hb.matrixAutoUpdate=false;bones[1].add(hb);const add=(G,mt,p,sh)=>{const q=new T.Mesh(G,mt);q.castShadow=sh!==false;q.receiveShadow=true;p.add(q);return q};
  add(hg,hatM,hb);if(!o.tt)add(frG,gearM,hb,false);const ln=add(lensG,new T.MeshPhysicalMaterial({color:o.lens||'#1b2f4a',metalness:1,roughness:.07,side:T.DoubleSide,iridescence:.9,iridescenceIOR:1.8,envMapIntensity:1.5}),hb,false);if(o.tt){ln.scale.set(1.08,1.28,1.05);ln.position.set(0,-.462,.004)}
  [['footL',1,'L'],['footR',-1,'R']].forEach(([n,s,k])=>{const f=new T.Group();f.matrixAutoUpdate=false;f.matrix.copy(m3(m['footR'+k],0,m['footO'+k]));bones[ix(n)].add(f);const sg=D.gear['shoe'+s+(o.shoe||'')]=D.gear['shoe'+s+(o.shoe||'')]||shoe(s,o.shoe||'#eceff1','#c23b2c');add(sg,gearM,f)});
  /* solvers: the ball of the foot stays on the pedal axle and the hands stay on the bar, however the bike leans under the rider */
  const BB=F?F.BB:m.BB,CR=F?F.CR:m.CR,PX=F?F.px:.118,HA=F?V(...F.hand):V(),HB=F?V(...F.stop):V(),hd=V(),X=V(1,0,0),Zz=V(0,0,1),legs=[['L',1],['R',-1]].map(([k,s])=>{const R=m['footR'+k],o0=m['footO'+k],b0=m['ball'+k],q=[b0[0]-o0[0],-.004-o0[1],b0[2]-o0[2]-.012],off=V(R[0][0]*q[0]+R[0][1]*q[1]+R[0][2]*q[2],R[1][0]*q[0]+R[1][1]*q[1]+R[1][2]*q[2],R[2][0]*q[0]+R[2][1]*q[1]+R[2][2]*q[2]);
    const a=ix('thigh'+k),b=ix('shin'+k),c=ix('foot'+k),fl=new T.Quaternion().setFromAxisAngle(V(0,1,0),.20*s).multiply(new T.Quaternion().setFromRotationMatrix(m3(R,0,[0,0,0])).invert());return{s,a,b,c,fl,d1:RA[b].clone().sub(RA[a]).normalize(),d2:RA[c].clone().sub(RA[b]).normalize(),L1:RA[a].distanceTo(RA[b]),L2:RA[b].distanceTo(RA[c]),off}}),arms=['L','R'].map(k=>({a:ix('uarm'+k),b:ix('farm'+k),c:ix('hand'+k)}));
  const an=V(),d=V(),pl=V(),kn=V(),o2=V(),hp=V(),d1=V(),d2=V(),qx=new T.Quaternion(),q1=new T.Quaternion(),qL=new T.Quaternion(),rq=new T.Quaternion(),root=bones[0],head=bones[1];let lw=-1;
  function setW(w){lw=w;for(let i=0;i<bones.length;i++){rest[i].lerpVectors(RA[i],RB[i],w);sk.boneInverses[i].makeTranslation(-rest[i].x,-rest[i].y,-rest[i].z)}suit.morphTargetInfluences[0]=skin.morphTargetInfluences[0]=w;hb.matrix.makeRotationFromQuaternion(hq.slerpQuaternions(hA,hB,w)).multiply(hO);hb.matrixWorldNeedsUpdate=true}
  /* two-bone reach from S to E; pole = bend direction */
  const reach=(S,E,L1,L2,pole)=>{d.copy(E).sub(S);let q=d.length();d.multiplyScalar(1/q);q=Math.min(q,L1+L2-.0015);const x=(L1*L1-L2*L2+q*q)/(2*q),h=Math.sqrt(Math.max(0,L1*L1-x*x));pole.addScaledVector(d,-pole.dot(d)).normalize();return kn.copy(S).addScaledVector(d,x).addScaledVector(pole,h)};
  /* stopped: off the saddle in front of its nose, bike leaning on the left leg, left foot flat on the road, right foot ready on the pedal.
     The back straightens until the arms are almost long; hips and hands decide the angle, so it fits both cockpits. */
  const ST={x:.055,y:.932,z:.02,lean:-.10,foot:V(.300,.086,.055)},PS=o.tt?RB:RA,hi=ix('thighL'),up=(()=>{const h=PS[hi],a=PS[ix('uarmL')],e=PS[ix('farmL')],q=PS[ix('handL')].clone().add(o.tt?HB:HA),L=(a.distanceTo(e)+e.distanceTo(q))*.955;let lo=0,hh=1.1;for(let i=0;i<24;i++){const f=(lo+hh)/2,y=a.y-h.y,z=a.z-h.z,Y=y*Math.cos(f)+z*Math.sin(f)+ST.y,Z=z*Math.cos(f)-y*Math.sin(f)+ST.z;let D=0;for(const s of[1,-1]){const c=Math.cos(ST.lean),n=Math.sin(ST.lean);D=Math.max(D,Math.hypot(a.x*s+ST.x-(q.x*s*c-q.y*n),Y-(q.y*c+q.x*s*n),Z-q.z))}D<L?lo=f:hh=f}return lo})();
  const sr=V(),sq=new T.Quaternion(),st3=V();
  return{g,bones,bike:bk,up,pose(ca,wa,eff,t,w,s){w=w||0;s=s||0;const uF=ss(.16,.70,s),uB=ss(.26,1,s),arc=Math.sin(Math.PI*uB);const e=w*w*(3-2*w);if(e!==lw)setW(e);const S=Math.sin(ca);bk.rear.rotation.x=bk.front.rotation.x=wa;bk.crank.rotation.x=ca;
    /* seated: hips rock about the hands. standing: the bike swings away from the pushing leg while the body stays over it */
    const sw=S*.008*(.5+eff)*(1-e)*(o.tt?.5:1),lean=lerp(-e*(.085+.045*Math.min(1.4,eff))*S-(1-e)*.006*eff*S,ST.lean,uB);bk.g.rotation.z=lean;qL.setFromAxisAngle(Zz,lean);
    root.rotation.set(0,0,sw+e*.030*S);root.position.set(sw*.985-e*(.022*S)+e*.030*S*1.0,e*(.011*Math.cos(2*ca+.5)-.004),e*.008*Math.sin(2*ca));rq.setFromEuler(root.rotation);
    if(F&&uB<=0){/* another bike: hips over its saddle, back turned about the hips */const h=rest[hi];hp.set(0,h.y,h.z).applyQuaternion(rq).add(root.position);sr.set(hp.x,hp.y+F.hip[0],hp.z+F.hip[1]);rq.premultiply(sq.setFromAxisAngle(X,F.pitch));root.position.copy(sr).sub(hp.set(0,h.y,h.z).applyQuaternion(rq));root.quaternion.copy(rq)}
    if(uB>0){/* hips slide forward and down, the back comes up; breathing while waiting */const h=rest[hi],f=-(up*uB+.010*uB*Math.sin((t||0)*1.9));sr.set(ST.x,ST.y,ST.z);sq.setFromAxisAngle(X,f);st3.set(0,h.y,h.z).applyQuaternion(sq);if(F)rq.premultiply(qx.setFromAxisAngle(X,F.pitch));rq.slerp(sq,uB);
      hp.set(0,h.y,h.z).applyQuaternion(rq);const px=root.position.x,py=root.position.y,pz=root.position.z;root.position.set(lerp(px,ST.x,uB)-hp.x,lerp(h.y+py+(F?F.hip[0]:0),ST.y,uB)+.045*arc-hp.y,lerp(h.z+pz+(F?F.hip[1]:0),ST.z,uB)-hp.z);root.quaternion.copy(rq)}
    hp.copy(rest[1]).applyQuaternion(rq).add(root.position);head.position.set(hp.x+Math.sin(ca*2)*.0012,hp.y+Math.cos(ca*2)*.0015*eff,hp.z);head.rotation.z=-root.rotation.z*.8;head.rotation.y=.05*Math.sin((t||0)*.31)*Math.sin((t||0)*.13);if(uB>0){const k=Math.sin((t||0)*.42);head.rotation.y+=uB*.42*Math.sign(k)*ss(.45,.95,Math.abs(k));head.rotation.z*=1-uB}
    for(const l of legs){const a=ca+(l.s>0?0:Math.PI),tl=-.10+.17*Math.sin(a+.5)+(-.05)*Math.cos(a)+e*.10;qx.setFromAxisAngle(X,-tl);o2.copy(l.off).applyQuaternion(qx);an.set(PX*l.s,BB[1]-Math.cos(a)*CR+.011,BB[2]-Math.sin(a)*CR).sub(o2);an.x=PX*l.s;an.applyQuaternion(qL);
      hp.copy(rest[l.a]).applyQuaternion(rq).add(root.position);if(l.s>0&&uF>0){/* unclip, swing out, reach for the road: the foot hovers until the hips are low enough */const b=Math.sin(Math.PI*uF);sr.copy(ST.foot);sr.x+=.10*b;an.lerp(sr,uF);an.y+=.05*b;an.x+=.03*b;d.copy(an).sub(hp);const q=d.length(),mx=(l.L1+l.L2)*.988;if(q>mx)an.copy(hp).addScaledVector(d,mx/q)}
      pl.set(.05*l.s+(l.s>0?.12*uF:0),0,1);reach(hp,an,l.L1,l.L2,pl);const T1=bones[l.a],T2=bones[l.b],T3=bones[l.c];
      T1.position.copy(hp);T1.quaternion.setFromUnitVectors(l.d1,pl.copy(kn).sub(hp).normalize());T2.position.copy(kn);T2.quaternion.setFromUnitVectors(l.d2,pl.copy(an).sub(kn).normalize());T3.position.copy(an);T3.quaternion.copy(qL).multiply(qx);if(l.s>0&&uF>0)T3.quaternion.slerp(l.fl,uF)}
    for(const l of arms){const A=rest[l.a],E=rest[l.b],H=rest[l.c];d1.copy(E).sub(A);d2.copy(H).sub(E);const L1=d1.length(),L2=d2.length();hp.copy(A).applyQuaternion(rq).add(root.position);an.copy(H);if(F){hd.lerpVectors(HA,HB,e);if(l===arms[1])hd.x*=-1;an.add(hd)}an.applyQuaternion(qL);pl.copy(E).sub(A).addScaledVector(o2.copy(H).sub(A).normalize(),-d1.dot(o2));if(F){/* elbows a little wider, up on the pads */pl.normalize();pl.x+=(l===arms[0]?1:-1)*F.elbow*(1-e)}reach(hp,an,L1,L2,pl);d1.normalize();d2.normalize();
      const T1=bones[l.a],T2=bones[l.b],T3=bones[l.c];T1.position.copy(hp);T1.quaternion.setFromUnitVectors(d1,pl.copy(kn).sub(hp).normalize());T2.position.copy(kn);T2.quaternion.setFromUnitVectors(d2,pl.copy(an).sub(kn).normalize());T3.position.copy(an);T3.quaternion.copy(qL)}}}}
