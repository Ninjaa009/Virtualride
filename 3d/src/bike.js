import * as T from 'three';
import {V,M,merge,matRM,box,tube,pipe,loft} from './util.js';
const PI=Math.PI,K='#0d0e10',CB='#17191c',AL='#a9b0b8',cyl=(r,h,s)=>new T.CylinderGeometry(r,r,h,s||24);
const bothX=(L)=>L.concat(L.map(p=>({...p,m:new T.Matrix4().makeScale(-1,1,1).multiply(p.m||new T.Matrix4())})));
let shared={};
function parts(tt){if(shared[tt])return shared[tt];const tri=tt==='tri';/* 'tri': our own open-spar triathlon bike, same contact points as the TT bike */
  /* ---- wheel: tyre, 50 mm carbon rim, spokes, hub, rotor ---- */
  const wheel=rear=>{const r=.337,P=[];const ty=[];for(let i=0;i<=14;i++){const a=i/14*PI*1.25-PI*.125;ty.push(new T.Vector2(r-.0135+Math.sin(a)*.0145,-Math.cos(a)*.0142))}P.push({g:new T.LatheGeometry(ty,72),c:'#121213',r:.86});
    const d=tt?(rear?.27:.085):.05,rp=[[r-.016,-.0125],[r-.024,-.0142],[r-.04,-.0138],[r-d-.006,-.0085],[r-d-.015,-.003],[r-d-.016,0],[r-d-.015,.003],[r-d-.006,.0085],[r-.04,.0138],[r-.024,.0142],[r-.016,.0125]].map(a=>new T.Vector2(...a));P.push({g:new T.LatheGeometry(rp,72),c:'#101114',r:.32});
    P.push({g:cyl(.016,.1,20),c:'#1c1e22',r:.35,k:.5},{g:cyl(.026,.004,24),c:'#25282d',r:.35,k:.6,m:M(0,.03,0)},{g:cyl(.026,.004,24),c:'#25282d',r:.35,k:.6,m:M(0,-.03,0)});
    const n=rear?(tt?0:24):tri?0:tt?16:20;if(tri&&!rear)P.push(...blades(r-d-.0108));for(let i=0;i<n;i++){const a=i/n*PI*2,s=i%2?1:-1,o=(i%4<2?.42:-.42);P.push({g:tube(V(Math.cos(a+o)*.025,.03*s,Math.sin(a+o)*.025),V(Math.cos(a)*(r-d-.012),.001*s,Math.sin(a)*(r-d-.012)),.0011,.0011,4),c:'#2a2c30',r:.3,k:.7})}
    P.push({g:new T.RingGeometry(.05,.08,48,1),c:'#b9bec4',r:.28,k:1,m:M(0,.043,0,-PI/2)},{g:new T.RingGeometry(.05,.08,48,1),c:'#b9bec4',r:.28,k:1,m:M(0,.0425,0,PI/2)});for(let i=0;i<5;i++){const a=i/5*PI*2;P.push({g:box(.05,.002,.008),c:'#15171a',m:M(Math.cos(a)*.035,.043,Math.sin(a)*.035,0,-a,0)})}
    if(rear){[.05,.0465,.043,.0395,.036,.033,.03,.027,.0245,.022,.02].forEach((q,i)=>P.push({g:new T.CylinderGeometry(q*1.12,q*1.12,.0016,36,1),c:'#9aa1a9',r:.28,k:1,m:M(0,-.022-i*.0032,0)}))}
    /* rim decals */
    if(!(tt&&rear))for(let i=0;i<2;i++)for(const s of[1,-1]){const g=new T.RingGeometry(r-(tt?.078:.048),r-(tt?.034:.026),20,1,i*PI-.36,.72);P.push({g,c:'#c9ced3',r:.4,m:M(0,.0146*s,0,-PI/2*s)})}
    if(tri&&rear){/* a rising curve drawn as arcs, one longer than the other */for(const s of[1,-1])for(let i=0;i<7;i++)P.push({g:new T.RingGeometry(.112+i*.024,.112+i*.024+.0035+i*.0012,72,1,.5+i*.16,1.1+i*.52),c:i<4?T2:T3,r:.4,m:M(0,.0150*s,0,-PI/2*s)})}
    if(tt&&!tri&&rear)for(const s of[1,-1])for(const[a,c,k]of[[.10,.112,'#c9ced3'],[.262,.268,'#c9ced3']])P.push({g:new T.RingGeometry(a,c,64,1),c:k,r:.4,m:M(0,.0150*s,0,-PI/2*s)});
    return merge(P).rotateZ(-PI/2)};
  /* ---- crankset (rider's right = -x) ---- */
  const crank=(()=>{const P=[],ring=(R,n,t,x)=>{const s=new T.Shape(),N=n*4;for(let i=0;i<=N;i++){const a=i/N*PI*2,q=R+(i%4<2?.0028:-.0016);i?s.lineTo(Math.cos(a)*q,Math.sin(a)*q):s.moveTo(Math.cos(a)*q,Math.sin(a)*q)}const h=new T.Path();h.absarc(0,0,R-.016,0,PI*2,true);s.holes.push(h);P.push({g:new T.ExtrudeGeometry(s,{depth:t,bevelEnabled:false,curveSegments:40}),c:'#2b2f35',r:.3,k:.85,m:M(x,0,0,0,PI/2)})};ring(.105,52,.003,-.0465);ring(.075,36,.003,-.039);
    for(let i=0;i<4;i++){const a=i*PI/2+.6;P.push({g:loft([[-.045,0,0,.012,.006],[-.045,Math.sin(a)*.05,Math.cos(a)*.05,.01,.005],[-.045,Math.sin(a)*.094,Math.cos(a)*.094,.012,.004]],10),c:'#1a1c20',r:.35,k:.3})}
    P.push({g:cyl(.0145,.13,20),c:'#1b1d21',r:.4,k:.6,m:M(0,0,0,0,0,PI/2)});
    const arm=(s,x)=>P.push({g:loft([[x,s*.022,0,.017,.009],[x+.004*Math.sign(x),0,0,.02,.011],[x+.006*Math.sign(x),-s*.06,0,.0135,.0085],[x+.01*Math.sign(x),-s*.12,0,.012,.008],[x+.012*Math.sign(x),-s*.1725,0,.0145,.008],[x+.012*Math.sign(x),-s*.187,0,.009,.006]],18,3),c:'#16181b',r:.28,k:.35},{g:cyl(.005,.045,10),c:AL,r:.3,k:1,m:M(x+.03*Math.sign(x),-s*.1725,0,0,0,PI/2)},{g:loft([[Math.sign(x)*.094,-s*.1725,-.036,.03,.007],[Math.sign(x)*.1,-s*.1725,0,.034,.0095],[Math.sign(x)*.1,-s*.1725,.03,.024,.006]],14),c:'#1a1b1e',r:.5});
    arm(1,.058);arm(-1,-.062);return merge(P)})();
  /* ---- unpainted parts ---- */
  const X=[];const A=(g,c,r,k,m)=>X.push({g,c,r,k,m});
  /* saddle */
  A(loft([[0,.925,-0.365,.05,.01,,2.4],[0,.934,-0.355,.066,.017,,2.4],[0,.94,-0.310,.072,.0195,,2.6],[0,.937,-0.250,.055,.018,,2.6],[0,.934,-0.190,.031,.016,,2.4],[0,.932,-0.130,.021,.0145,,2.2],[0,.929,-0.105,.014,.009]],26,4),'#101113',.55,0);
  X.push(...bothX([{g:pipe([[.022,.922,-.35],[.02,.905,-.31],[.02,.905,-.24],[.014,.92,-.18]],.0035,16,8),c:AL,r:.3,k:1}]));A(box(.045,.02,.05).rotateX(.1).translate(0,.9,-.275),CB,.4,.3);
  if(tt)X.forEach(p=>p.g.translate(0,0,.078));
  /* cockpit: aero top, drops, hoods, levers */
  const bar=[];if(!tt){bar.push({g:loft([[0,.952,.395,.014,.024,,3],[.05,.952,.4,.011,.021,,3],[.12,.952,.404,.0108,.0185,,2.8],[.155,.952,.409,.0128,.0145,,2.3],[.170,.952,.4125,.0132,.0135]],18,4),c:CB,r:.62});
  bar.push({g:pipe([[.160,.952,.4100],[.178,.952,.4175],[.192,.951,.4325],[.2005,.950,.4530],[.2045,.948,.476],[.2055,.94,.505],[.207,.905,.522],[.209,.868,.508],[.211,.842,.47],[.213,.836,.42],[.214,.838,.385]],.0133,64,14),c:'#141517',r:.85},{g:new T.SphereGeometry(.0135,12,8),c:CB,m:M(.214,.838,.385)});
  bar.push({g:loft([[.2045,.948,.468,.0145,.0165],[.205,.952,.5,.0165,.021],[.2052,.958,.535,.0165,.0215],[.2054,.972,.562,.016,.0205],[.2056,.996,.578,.0145,.018],[.2056,1.008,.5815,.0125,.0150]],18,4),c:'#17181a',r:.72},{g:new T.SphereGeometry(1,16,10),c:'#17181a',r:.72,m:M(.2056,1.008,.5815,0,0,0,.0125,.0105,.0150)});
  bar.push({g:loft([[.206,.957,.572,.007,.006],[.2065,.93,.586,.0085,.0045],[.208,.89,.588,.0095,.0035],[.211,.85,.578,.0085,.003],[.213,.828,.568,.005,.002]],12,4),c:'#1c1e22',r:.3,k:.6});X.push(...bothX(bar));
  A(loft([[0,.936,.312,.0235,.020,,2.8],[0,.943,.335,.0225,.0195,,2.8],[0,.950,.365,.0205,.0165,,2.8],[0,.952,.392,.0215,.0135,,2.8],[0,.952,.408,.0215,.012,,2.8]],22,3),CB,.45,.1);A(cyl(.0225,.022,28),CB,.5,.1,M(0,.934,.3165,-.27));
  A(box(.05,.012,.08),'#0a0b0c',.35,0,M(0,.975,.44,-.12));A(box(.043,.002,.062),'#0c2b36',.12,0,M(0,.9822,.4395,-.12));
  }else{/* base bar with bullhorns, riser, arm cups, extensions and shifters */
    bar.push({g:loft([[0,.892,.372,.012,.034,,3],[.06,.892,.376,.010,.031,,3],[.14,.892,.388,.0095,.026,,3],[.165,.892,.3950,.0125,.0185,,2.4],[.182,.892,.4035,.0135,.0150]],18,4),c:CB,r:.5});
    bar.push({g:pipe([[.178,.892,.402],[.192,.892,.416],[.2015,.893,.44],[.2045,.895,.475],[.205,.898,.52],[.2052,.906,.555]],.0145,40,14),c:'#141517',r:.85});bar.push({g:loft([[.2052,.904,.548,.0145,.0155],[.2054,.913,.567,.0140,.0152]],16,3),c:'#17181a',r:.6},{g:new T.SphereGeometry(1,16,10),c:'#17181a',r:.6,m:M(.2054,.913,.567,0,0,0,.0142,.0150,.0142)},{g:loft([[.2055,.899,.566,.006,.007],[.206,.872,.582,.008,.0045],[.207,.83,.585,.009,.0035],[.209,.79,.575,.006,.002]],12,4),c:'#1c1e22',r:.3,k:.6});
    bar.push({g:loft([[.03,.905,.352,.011,.012],[.052,.922,.348,.011,.012],[.082,.940,.350,.013,.014]],14,3),c:CB,r:.45});
    const cx=m0.cup;/* cups sit under the baked forearm */bar.push({g:cup(),c:'#101113',r:.85,m:M(cx[0],cx[1],cx[2],cx[3],cx[4],0)});
    bar.push({g:pipe([[.062,.960,.32],[.058,.962,.42],[.054,.966,.51],[.053,.985,.575],[.053,1.020,.612],[.053,1.062,.628]],.0112,40,14),c:'#141517',r:.8},{g:loft([[.053,1.058,.6265,.0118,.0118],[.053,1.080,.633,.013,.0135],[.053,1.100,.638,.0112,.0118]],14,3),c:'#202328',r:.5});X.push(...bothX(bar));
    A(loft([[0,.868,.330,.0235,.03,,2.8],[0,.892,.352,.022,.024,,2.8],[0,.905,.375,.02,.013,,2.8]],20,3),CB,.45,.1);A(box(.05,.012,.08),'#0a0b0c',.35,0,M(0,.985+(tri?.021:0),.47,-.12));A(box(.043,.002,.062),'#0c2b36',.12,0,M(0,.9922+(tri?.021:0),.4695,-.12));A(box(.12,.008,.02),CB,.5,.1,M(0,.972,.47,-.1));}
  /* disc calipers, derailleur, chain */
  A(box(.02,.05,.036),'#1c1e22',.4,.4,M(.046,.4,.462,.4));A(box(.02,.05,.036),'#1c1e22',.4,.4,M(.046,.372,-.418,-.6));
  A(loft([[-.052,.318,-.502,.01,.014],[-.058,.285,-.5,.012,.012],[-.058,.25,-.478,.009,.01]],12,3),'#1b1d21',.3,.5);A(loft([[-.052,.258,-.475,.006,.013],[-.052,.22,-.452,.005,.012],[-.052,.178,-.44,.005,.011]],10,2),'#1b1d21',.3,.5);
  A(cyl(.0165,.005,18),'#101113',.5,0,M(-.047,.25,-.47,0,0,PI/2));A(cyl(.0165,.005,18),'#101113',.5,0,M(-.047,.186,-.443,0,0,PI/2));
  const ch='#8d949c',cz=-.075,cy=.272,cr=.107;A(pipe([[-.045,cy+cr,cz+.01],[-.046,.38,-.3],[-.044,.337+.041,-.488]],.0032,4,6),ch,.3,1);A(pipe([[-.045,cy-cr,cz],[-.047,.18,-.26],[-.047,.168,-.44]],.0032,4,6),ch,.3,1);
  const arc=[];for(let i=0;i<=16;i++){const a=PI/2-i/16*PI;arc.push([-.045,cy+Math.sin(a)*cr,cz+Math.cos(a)*cr])}A(pipe(arc,.0032,32,6),ch,.3,1);A(pipe([[-.044,.378,-.488],[-.044,.36,-.527],[-.044,.31,-.524],[-.046,.272,-.488]],.0032,16,6),ch,.3,1);
  /* bottles + cages */
  const bt=(y,z,a,c,cap)=>{const m=M(0,y,z,a);A(loft([[0,-.085,0,.033,.033],[0,-.08,0,.036,.036],[0,.0,0,.0365,.0365],[0,.012,0,.0335,.0335],[0,.03,0,.0335,.0335],[0,.042,0,.0365,.0365],[0,.066,0,.0365,.0365],[0,.078,0,.03,.03]],28,2),c,.42,0,m);A(loft([[0,.078,0,.031,.031],[0,.09,0,.03,.03],[0,.097,0,.014,.014],[0,.114,0,.012,.012]],22),cap,.5,0,m);[1,-1].forEach(s=>A(pipe([[.02*s,-.09,-.036],[.039*s,-.05,-.005],[.036*s,.0,.02],[.0,.02,.039]].map(p=>p),.0032,20,6),'#131416',.5,.1,m))};
  if(!tt){bt(.485,.103,.64,'#e9edf0','#15181c');bt(.52,-.095,-.32,'#30363d','#e9edf0')}
  A(cyl(.005,.15,8),AL,.3,1,M(0,.337,-.49,0,0,PI/2));A(cyl(.005,.13,8),AL,.3,1,M(0,.337,.503,0,0,PI/2));
  if(tri){/* drink bottle lying between the arms, with its straw, and a slim tail light */
    A(loft([[0,.952,.318,.012,.012],[0,.955,.330,.030,.027],[0,.962,.42,.0335,.031],[0,.970,.50,.029,.027],[0,.975,.535,.013,.012]],28,3),'#dfe7ee',.25,0);A(loft([[0,.984,.386,.013,.018],[0,1.000,.388,.012,.016]],18,2),T3,.5,0);A(pipe([[0,.995,.39],[0,1.05,.375],[0,1.105,.345],[0,1.118,.318]],.0034,20,8),'#1a1c20',.6,0);
    A(box(.016,.034,.008),'#e2342b',.3,0,M(0,.858,-.209,.42))}
  return shared[tt]={front:wheel(false),rear:wheel(true),crank,misc:merge(X)}}
/* triathlon colours: night blue running into coral and amber */
const T1='#16205a',T2='#ff5a4a',T3='#ffb02e';
/* three swept blades for the front wheel, in the wheel's own plane */
function blades(R){const L=[];for(let k=0;k<3;k++){const s=new T.Shape(),w=.050;s.moveTo(.006,-.020);s.bezierCurveTo(R*.35,-.030,R*.62,.012,Math.sqrt(R*R-.0009),.030);s.lineTo(Math.sqrt(R*R-.0095),.030+w*1.35);s.bezierCurveTo(R*.62,.058,R*.34,.030,.006,.022);s.closePath();const g=new T.ExtrudeGeometry(s,{depth:.007,bevelEnabled:true,bevelThickness:.0045,bevelSize:.0045,bevelSegments:3,curveSegments:18});g.translate(0,0,-.0035);g.rotateX(PI/2);g.rotateY(k*PI*2/3);L.push({g,c:CB,r:.36,k:.05})}return L}
const m0={cup:[.108,.940,.352,-.10,-.10]};
/* padded arm cup: a short open trough */
function cup(){const P=[],I=[],n=14,q=8;for(const s of[0,1])for(let j=0;j<=q;j++)for(let i=0;i<=n;i++){const a=(i/n-.5)*2.1,r=.048+(s?.009:0),z=(j/q-.5)*.095*(1-.25*Math.pow(Math.abs(i/n-.5)*2,3));P.push(Math.sin(a)*r,.044-Math.cos(a)*r,z)}const w=n+1,o=w*(q+1);for(let j=0;j<q;j++)for(let i=0;i<n;i++){const a=j*w+i;I.push(a,a+w,a+1,a+1,a+w,a+w+1);const b=a+o;I.push(b,b+1,b+w,b+1,b+w+1,b+w)}for(let i=0;i<n;i++){let a=i;I.push(a,a+1,a+o,a+1,a+1+o,a+o);a=q*w+i;I.push(a,a+o,a+1,a+1,a+o,a+1+o)}for(let j=0;j<q;j++){let a=j*w;I.push(a,a+o,a+w,a+w,a+o,a+w+o);a=j*w+n;I.push(a,a+w,a+o,a+w,a+w+o,a+o)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();return g}
function decal(){const c=document.createElement('canvas');c.width=1024;c.height=128;const x=c.getContext('2d');x.fillStyle='#fff';x.font='italic 800 104px "IBM Plex Sans Thai","Arial Narrow",Arial,sans-serif';x.textBaseline='middle';x.fillText('VIRTUALRIDE',24,68);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
let dtx=null,partM=null;
/* painted frame: colour a, accent b */
export function Bike(a,b,tt){const tri=tt==='tri',S=parts(tri?'tri':!!tt),F=[],g=new T.Group();
  const f=(s,c,sg,sub)=>F.push({g:loft(s,sg||26,sub||4),c});const BB=[0,.272,-.075];
  if(!tt){
  f([[0,.305,-.045,.036,.04],[0,.42,.057,.0225,.036,,2.6],[0,.56,.18,.0215,.034,,2.6],[0,.70,.302,.024,.034,,2.6],[0,.745,.342,.024,.026]],a);                      // down tube
  f([[0,.875,.318,.0185,.024,,2.6],[0,.868,.2,.0165,.02,,2.8],[0,.853,.0,.0145,.0165,,2.8],[0,.836,-.19,.0125,.014,,2.8],[0,.832,-.225,.012,.013]],a);               // top tube
  f([[0,.262,-.078,.034,.034],[0,.33,-.1,.021,.03],[0,.55,-.168,.0165,.027,,2.6],[0,.74,-.222,.0165,.026,,2.6],[0,.862,-.254,.017,.025,,2.6]],a);                     // seat tube
  f([[0,.862,-.254,.0128,.021,,2.4],[0,.895,-.268,.0125,.02,,2.4]],K);                                                                                               // seat post
  f([[0,.93,.316,.0215,.0255],[0,.86,.336,.0225,.029],[0,.78,.358,.0235,.031],[0,.715,.376,.026,.031]],a);                                                           // head tube
  }else if(tri){a=T1;b=T2;
  /* one spar sweeps from the head tube down to the cranks; the saddle floats on a beam growing out of it, nothing touches the rear wheel */
  f([[0,.815,.338,.0215,.040,T1,2.8],[0,.752,.262,.0205,.052,T1,2.8],[0,.660,.150,.0205,.060,T1,2.8],[0,.545,.045,.0215,.060,T1,2.8],[0,.420,-.030,.0245,.054,T1,2.6],[0,.300,-.070,.034,.044,T1,2.4]],T1,30,6);
  f([[0,.735,.235,.0135,.030,T1,2.6],[0,.752,.130,.0165,.034,T1,2.8],[0,.768,.020,.0165,.032,'#7d2f62',2.8],[0,.790,-.085,.0160,.031,T2,2.8],[0,.832,-.155,.0150,.031,'#ff7a40',2.8],[0,.890,-.190,.0130,.029,T3,2.8],[0,.905,-.194,.0122,.028,T3,2.8]],T2,28,6);
  f([[0,.878,.318,.0215,.034,T1,2.8],[0,.82,.334,.0225,.042,T1,2.8],[0,.76,.352,.0235,.042,T1,2.8],[0,.70,.372,.026,.034,T1]],T1);
  }else{
  f([[0,.300,-.045,.034,.046,,2.6],[0,.41,.055,.0205,.052,,2.8],[0,.55,.18,.0195,.050,,2.8],[0,.68,.295,.0215,.048,,2.8],[0,.735,.345,.022,.03,,2.6]],a);
  f([[0,.845,.325,.0185,.030,,2.6],[0,.838,.2,.016,.026,,2.8],[0,.832,.0,.0145,.024,,2.8],[0,.828,-.135,.0135,.024,,2.8],[0,.826,-.175,.012,.014]],a);
  /* seat tube hugs the rear wheel */
  f([[0,.262,-.078,.034,.038],[0,.33,-.092,.021,.046,,2.6],[0,.50,-.128,.0165,.050,,2.8],[0,.68,-.160,.0165,.044,,2.8],[0,.845,-.182,.0165,.036,,2.8]],a);
  f([[0,.84,-.182,.0125,.033,,2.8],[0,.905,-.194,.0122,.032,,2.8]],K);
  f([[0,.878,.318,.0215,.034,,2.8],[0,.82,.334,.0225,.042,,2.8],[0,.76,.352,.0235,.042,,2.8],[0,.70,.372,.026,.034]],a);
  }
  F.push({g:new T.CylinderGeometry(.043,.043,.074,28),c:a,m:M(BB[0],BB[1],BB[2],0,0,PI/2)});
  const s=[];s.push({g:loft([[.012,.712,.378,.018,.026],[.028,.69,.386,.015,tt?.036:.027],[.045,.62,.402,.0105,tt?.042:.025,,2.6],[.05,.48,.44,.0085,.02,,2.6],[.052,.36,.49,.0075,.013],[.052,.33,.503,.008,.009]],20,4),c:b});          // fork
  if(tri)s.push({g:loft([[.014,.330,-.085,.013,.030,T1,2.6],[.032,.345,-.180,.0100,.031,'#5a2a66',2.8],[.050,.352,-.330,.0085,.025,T2,2.8],[.057,.343,-.455,.0075,.017,T3,2.4],[.058,.337,-.500,.0065,.011,T3]],20,5),c:T2});else s.push({g:loft([[.012,.276,-.115,.013,.018],[.03,.29,-.2,.0095,.016],[.052,.318,-.38,.008,.012],[.058,.337,-.49,.0065,.011]],18,4),c:a});                       // chainstay
  if(!tri)s.push({g:loft([tt?[.01,.60,-.150,.008,.016]:[.01,.72,-.224,.008,.013],tt?[.026,.575,-.19,.007,.014]:[.026,.68,-.25,.007,.011],[.048,tt?.46:.5,-.38,.006,.01],[.057,.345,-.488,.0065,.009]],16,4),c:b});F.push(...bothX(s));
  F.push({g:loft([[0,.715,.377,.028,.03],[0,.695,.384,.03,.029]],22),c:b});
  const fm=new T.Mesh(merge(F.map(p=>({...p,r:.32,k:.12}))),matRM({clearcoat:1,clearcoatRoughness:.06}));
  partM=partM||matRM({clearcoat:0});const ms=[fm,new T.Mesh(S.misc,partM),new T.Mesh(S.rear,partM),new T.Mesh(S.front,partM),new T.Mesh(S.crank,partM)];
  ms[2].position.set(0,.337,-.49);ms[3].position.set(0,.337,.503);ms[4].position.set(...BB);ms.forEach(m=>{m.castShadow=true;m.receiveShadow=true;g.add(m)});
  dtx=dtx||decal();const dm=new T.MeshStandardMaterial({map:dtx,transparent:true,roughness:.35,color:b,polygonOffset:true,polygonOffsetFactor:-2});
  for(const sg of[1,-1]){const q=new T.Mesh(new T.PlaneGeometry(.225,.0283),dm);q.position.set(.0232*sg,.622,.2345);const e=Math.atan2(.395,.347);q.rotation.set(0,sg*PI/2,0);q.rotateZ(sg>0?-e:e);g.add(q)}if(tri)g.children.slice(-2).forEach((q,i)=>{const e=.80;q.position.set(.0222*(i?-1:1),.610,.108);q.rotation.set(0,(i?-1:1)*PI/2,0);q.rotateZ(i?e:-e);q.scale.setScalar(1.25);q.material=q.material.clone();q.material.color.set('#fff')});else if(tt)g.children.slice(-2).forEach(q=>q.position.y-=.012);
  return{g,rear:ms[2],front:ms[3],crank:ms[4]}}
