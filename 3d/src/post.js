/* Own post chain in place of EffectComposer + UnrealBloomPass: one multisampled HDR target (the composer kept two and
   swapped them), one resolve per frame, and the glow is added in the last pass instead of being blended back into the
   multisampled target. Bloom is a small down/up chain that starts at a quarter of the size. */
import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mat=(fragmentShader,uniforms,o)=>new T.ShaderMaterial(Object.assign({vertexShader:VS,fragmentShader,uniforms,depthTest:false,depthWrite:false,fog:false},o));
const LV=4;/* bloom levels: 1/4, 1/8, 1/16, 1/32 */
/* Q.safe: no sampled depth, no occlusion, no discarded samples, for a GPU driver that shows a black picture with them */
export function Post(renderer,scene,cam,Q){
  const AO=Q.bloom&&!Q.safe;
  const quad=new FullScreenQuad(),px=()=>({value:new T.Vector2(1,1)});let rt=null,bl=[];
  const U={tDiffuse:{value:null},tBloom:{value:null},ex:{value:1},px:px(),bs:{value:0},tD:{value:null},tA:{value:null},ap:px(),pj:{value:new T.Vector4()},nf:{value:new T.Vector2()},as:{value:0}};
  const DEP='uniform sampler2D tD;uniform vec2 nf;float dz(vec2 u){float z=texture2D(tD,u).r;return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}';let ao=[];
  /* only what is brighter than a sunlit white jersey may glow; 4 bilinear taps cover the whole 4x4 block, weighted so one hot pixel cannot flicker */
  const brightM=mat(`uniform sampler2D t;uniform vec2 px;uniform float ex;varying vec2 vUv;vec4 q(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(24.));float l=dot(c,vec3(.2126,.7152,.0722));c*=max(l-2.4/ex,0.)/max(l,1e-4);return vec4(c,1.)/(1.+l);}
    void main(){vec4 s=q(vec2(-1.,-1.))+q(vec2(1.,-1.))+q(vec2(-1.,1.))+q(vec2(1.,1.));gl_FragColor=vec4(s.rgb/s.a,1.);}`,{t:{value:null},px:px(),ex:U.ex});
  const downM=mat(`uniform sampler2D t;uniform vec2 px;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb*4.;c+=texture2D(t,vUv+vec2(-1.,-1.)*px).rgb+texture2D(t,vUv+vec2(1.,-1.)*px).rgb+texture2D(t,vUv+vec2(-1.,1.)*px).rgb+texture2D(t,vUv+px).rgb;gl_FragColor=vec4(c/8.,1.);}`,{t:{value:null},px:px()});
  const upM=mat(`uniform sampler2D t;uniform vec2 px;varying vec2 vUv;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){float a=float(i)*1.5708;vec2 d=vec2(cos(a),sin(a));c+=texture2D(t,vUv+d*px*2.).rgb+texture2D(t,vUv+vec2(d.x-d.y,d.x+d.y)*px).rgb*2.;}gl_FragColor=vec4(c/12.*.9,1.);}`,{t:{value:null},px:px()},{blending:T.AdditiveBlending,transparent:true});
  const gradeM=mat(DEP+`uniform sampler2D tDiffuse,tBloom,tA;uniform float ex,bs,as;uniform vec2 ap;uniform vec2 px;varying vec2 vUv;
    /* one contrast curve with a toe, a straight middle and a long shoulder (after Uchimura's GT curve): white kit keeps its folds where ACES flattened it */
    vec3 tone(vec3 x){const float m=.22,l0=.234,S0=m+l0,C=1./(1.-S0);vec3 t=clamp(x/m,0.,1.),w0=1.-t*t*(3.-2.*t),w2=step(vec3(S0),x);return m*pow(max(x/m,0.),vec3(1.7))*w0+x*(1.-w0-w2)+(1.-(1.-S0)*exp(-C*(x-S0)))*w2;}
    void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec3 n=texture2D(tDiffuse,vUv+vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,px.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,px.y)).rgb;c=max(c+(c-n*.25)*.12,0.);
    /* four nearest half-size texels, weighted by how well their depth fits this pixel; sunlit surfaces keep more of their light than shaded ones */
    if(as>0.){float d=dz(vUv);if(d<80.){vec2 g=vUv/ap-.5,f=fract(g),o=(floor(g)+.5)*ap;float s=0.,w=0.;for(int i=0;i<4;i++){vec2 j=vec2(i&1,i>>1),m=mix(1.-f,f,j);vec2 h=texture2D(tA,o+j*ap).rg;float k=(m.x*m.y+.01)/(.02+abs(h.y-d)/d);s+=h.x*k;w+=k;}float a=s/w;a=mix(a,1.,.55*smoothstep(.25,1.1,dot(c,vec3(.3,.6,.1))*ex));c*=mix(vec3(1.),mix(vec3(a),vec3(1.),(1.-a)*a*vec3(.45,.30,.25)),as);}}
    if(bs>0.)c+=texture2D(tBloom,vUv).rgb*bs;
    vec2 q=vUv-.5;c=max(c*(1.-dot(q,q)*.34)*ex*1.4-.016,0.);
    /* half per channel, half on the brightest one: colours stay true near white, and still bleach at the very top */
    float p=max(max(c.r,c.g),max(c.b,1e-4)),k=tone(vec3(p)).x;vec3 r=c/p;r+=(1.-r)*clamp((k-.75)*4.,0.,1.)*.35;c=mix(tone(c),r*k,.5);
    float l=dot(c,vec3(.2126,.7152,.0722));c=clamp(mix(vec3(l),c,1.11),0.,1.);
    c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(c,1.);}`,U);
  /* ambient occlusion at half size: 8 taps on a spiral turned per pixel in a 4x4 pattern, then a 4x4 blur that removes exactly that pattern and stops at edges.
     The reach grows with distance (.45 m next to the rider, 1.5 m at 35 m) so the feet of trees and houses get it too; gone by 80 m, where haze takes over */
  const aoM=mat(DEP+`uniform vec2 px;uniform vec4 pj;varying vec2 vUv;vec3 P(vec2 u){float d=dz(u);return vec3((u*2.-1.+pj.zw)*d/pj.xy,-d);}
    /* a half-size pixel sits on the corner of four depth texels: move to the middle of one, or the neighbours round to the same texel */
    void main(){vec2 U=vUv-.5*px;vec3 p=P(U);float d=-p.z;if(d>80.){gl_FragColor=vec4(1.,d,0.,1.);return;}
      vec3 a=P(U+vec2(px.x,0.))-p,b=p-P(U-vec2(px.x,0.)),c=P(U+vec2(0.,px.y))-p,e=p-P(U-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
      float R=.45+.03*d,rs=min(R*pj.y*.5/d,.16);vec2 g=mod(floor(gl_FragCoord.xy),4.);float f=mod(g.x*5.+g.y*7.+mod(g.y,2.)*2.,16.)/16.,s=0.;vec2 asp=vec2(px.x/px.y,1.);
      for(int i=0;i<8;i++){float r=(float(i)+f+.3)/8.5,w=(float(i)*2.4+f*6.2832);vec2 u=U+vec2(cos(w),sin(w))*asp*rs*r;if(u!=clamp(u,0.,1.))continue;vec3 v=P(u)-p;float vv=dot(v,v),vn=dot(v,n)-.004-.0025*d;float k=max(R*R-vv,0.)/(R*R);s+=k*k*max(vn/(sqrt(vv)+.02),0.);}
      gl_FragColor=vec4(mix(clamp(1.-s*.52,0.,1.),1.,smoothstep(28.,80.,d)),d,0.,1.);}`,{tD:U.tD,nf:U.nf,pj:U.pj,px:U.px});
  const blurM=mat(`uniform sampler2D t;uniform vec2 ap;varying vec2 vUv;void main(){vec2 c=texture2D(t,vUv).rg;float s=0.,w=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec2 q=texture2D(t,vUv+(vec2(x,y)-1.5+.5)*ap).rg;float k=max(0.,1.-abs(q.y-c.y)/(.03*c.y+.05));s+=q.x*k;w+=k;}gl_FragColor=vec4(s/max(w,1e-3),c.y,0.,1.);}`,{t:{value:null},ap:U.ap});
  const pass=(m,to)=>{quad.material=m;renderer.setRenderTarget(to);quad.render(renderer)};
  const free=()=>{if(rt){if(rt.depthTexture)rt.depthTexture.dispose();rt.dispose();rt=null}bl.concat(ao).forEach(b=>b.dispose());bl=[];ao=[]};
  /* tablets store all samples of a multisampled target to memory unless told that they are no longer needed */
  function discard(){if(!rt.samples||Q.safe)return;const gl=renderer.getContext(),f=renderer.properties.get(rt).__webglMultisampledFramebuffer;if(!f)return;renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER,f);gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT]);renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER,null)}
  return{ex:U.ex,
    setSize(w,h){free();rt=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:Q.ms,resolveDepthBuffer:!!AO,depthTexture:AO?new T.DepthTexture(w,h,T.UnsignedIntType):null});U.px.value.set(1/w,1/h);
      if(AO){const a=w+1>>1,b=h+1>>1;U.ap.value.set(1/a,1/b);for(let i=0;i<2;i++)ao.push(new T.WebGLRenderTarget(a,b,{type:T.HalfFloatType,format:T.RGFormat,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter}))}
      if(Q.bloom)for(let i=0;i<LV;i++)bl.push(new T.WebGLRenderTarget(Math.max(1,w>>i+2),Math.max(1,h>>i+2),{type:T.HalfFloatType,depthBuffer:false}))},
    render(){renderer.setRenderTarget(rt);renderer.render(scene,cam);discard();U.tDiffuse.value=rt.texture;U.bs.value=bl.length?.055:0;
      if(bl.length){const ac=renderer.autoClear;renderer.autoClear=false;brightM.uniforms.t.value=rt.texture;brightM.uniforms.px.value.copy(U.px.value);pass(brightM,bl[0]);
        for(let i=1;i<LV;i++){const s=bl[i-1];downM.uniforms.t.value=s.texture;downM.uniforms.px.value.set(1/s.width,1/s.height);pass(downM,bl[i])}
        for(let i=LV-1;i>0;i--){const s=bl[i];upM.uniforms.t.value=s.texture;upM.uniforms.px.value.set(.5/s.width,.5/s.height);pass(upM,bl[i-1])}U.tBloom.value=bl[0].texture;renderer.autoClear=ac}
      U.as.value=ao.length?1:0;if(ao.length){const e=cam.projectionMatrix.elements;U.tD.value=rt.depthTexture;U.pj.value.set(e[0],e[5],e[8],e[9]);U.nf.value.set(cam.near,cam.far);pass(aoM,ao[0]);blurM.uniforms.t.value=ao[0].texture;pass(blurM,ao[1]);U.tA.value=ao[1].texture}
      pass(gradeM,null)},
    dispose(){free();quad.dispose();[brightM,downM,upM,aoM,blurM,gradeM].forEach(m=>m.dispose())}}}
