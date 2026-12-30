/* 3D view: a full-screen layer over the dashboard. It only reads ride state (position, speed, power, cadence)
   and mirrors the dashboard's own read-outs, so recording, ERG/SIM and uploads never depend on it.
   Nothing here is downloaded until the 3D button is tapped. */
(function(){
'use strict';
const $=id=>document.getElementById(id),cl=(v,a,b)=>v<a?a:v>b?b:v;
const CAM=['chase','pov','side','front','drone'],CN={chase:'หลัง',pov:'ตานักปั่น',side:'ข้าง',front:'หน้า',drone:'โดรน'},TN={morning:'เช้า',noon:'กลางวัน',evening:'เย็น'},PN={auto:'อัตโนมัติ',stand:'ยืนโยก',sit:'นั่ง'},QN={high:'สูง',medium:'กลาง',low:'ต่ำ'};
const KEEP=/v3keep/.test(location.search);/* test hook: stay open on a software renderer */
const BIKE={road:false,tt:true,tri:'tri',canyon:'canyon'};
const ASSETS='3d/assets2/';/* a new folder name whenever files in it change: Bluefy keeps old copies */
const PAIR=[[2.0,'#e8a13a','#101216',8],[2.4,'#3d8f5f','#f2f4f6',15],[2.8,'#b8432f','#f2f4f6',23]];
let A=null,box=null,R=null,W=null,me=null,bots=[],route=null,scenic=false,busy=false,open=false,raf=0,last=0,t0=0,ac=0,an=0,slow=0,eased=0,d=0,v=0,mt=0,base=null;
const cfg=Object.assign({cam:'chase',time:'morning',q:'',bots:false,tt:false,pose:'auto'},(()=>{try{return JSON.parse(localStorage.getItem('vr_3d'))||{}}catch(e){return{}}})());
const save=()=>{try{localStorage.setItem('vr_3d',JSON.stringify(dm?Object.assign({},cfg,{time:dm.time}):cfg))}catch(e){}};
if(!Object.values(BIKE).includes(cfg.tt))cfg.tt=false;
if(!QN[cfg.q])cfg.q=navigator.maxTouchPoints>1?(Math.min(screen.width,screen.height)<600?'low':'medium'):'high';

/* scenery for rides without a route: an invented 8.7 km loop, never written to the file */
function scenery(){const P=[[0,0],[400,-50],[850,40],[1250,-70],[1680,0],[2020,210],[2160,560],[2020,900],[1700,1060],[1350,1000],[1060,1110],[1130,1310],[1430,1330],[1590,1460],[1440,1620],[1140,1590],[980,1720],[1120,1880],[1000,2040],[720,1960],[520,1700],[300,1440],[40,1230],[-190,960],[-330,600],[-270,220]],n=P.length,xy=[];
  for(let i=0;i<n;i++)for(let k=0;k<40;k++){const t=k/40,a=P[(i-1+n)%n],b=P[i],c=P[(i+1)%n],e=P[(i+2)%n],f=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-e[j])*t*t+(3*b[j]-a[j]-3*c[j]+e[j])*t*t*t);xy.push([f(0),f(1)])}
  xy.push(xy[0]);const k=111320*Math.cos(15.7*Math.PI/180),r=VR.buildRoute(xy.map(p=>({lat:15.7-p[1]/110574,lon:100.1+p[0]/k,ele:34})),'scenery');r.lakes=[[760,-440,1050,415],[-560,420,230,330]];return r}

const CSS=`#v3{position:fixed;inset:0;z-index:15;background:#0b1014;color:#f1f5f8;overflow:hidden;font:15px/1.35 var(--sans)}#v3 canvas.gl{position:absolute;inset:0;width:100%;height:100%;display:block}
#v3 .q{position:absolute;background:rgba(9,14,18,.68);border:1px solid rgba(255,255,255,.14);border-radius:6px}#v3 .n{font-family:var(--mono);font-variant-numeric:tabular-nums;font-weight:500}#v3 .l{font:12px var(--mono);color:#b4c0ca}
#v3 .pw{left:calc(10px + env(safe-area-inset-left));top:calc(10px + env(safe-area-inset-top));width:220px;padding:8px 12px 10px}#v3 .pw .n.b{font-size:66px;line-height:.95;letter-spacing:-.04em}#v3 .b.on{color:#34e3a0}#v3 .b.lo{color:#4cc9f0}#v3 .b.hi{color:#ff6f86}
#v3 .r3{display:grid;grid-template-columns:repeat(2,1fr);gap:5px 10px;margin-top:6px}#v3 .r3 b{display:block;font-size:22px;line-height:1.15}
#v3 .sg{left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);width:min(460px,calc(100% - 480px));padding:8px 14px 10px;display:grid;gap:7px}#v3 .s1{display:flex;align-items:baseline;gap:10px;font-size:16px}#v3 .s1 b{flex:none;font-size:21px;color:#4cc9f0}#v3 .s1 span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#v3 .sb{display:flex;align-items:flex-end;gap:1px;height:24px}#v3 .sb i{flex:1 1 0;min-width:1px;background:rgba(255,255,255,.26);border-radius:1px}#v3 .sb i.dn{background:rgba(76,201,240,.45)}#v3 .sb i.on{background:#ffc24b}
#v3 .s2{display:grid;grid-template-columns:1fr 1fr;gap:12px}#v3 .s2 b{display:block;font-size:32px;line-height:1.05;white-space:nowrap}#v3 #v3stg{color:#ffc24b}#v3 .s3{display:flex;align-items:baseline;gap:10px;border-top:1px solid rgba(255,255,255,.18);padding-top:6px}#v3 .s3 b{flex:none;font-size:23px;line-height:1.1;white-space:nowrap;margin-left:6px}#v3 .s3 .nt{flex:1;min-width:0;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#v3 .s3.soon b,#v3 .s3.soon .nt{color:#ffc24b}#v3 .sg.fr .sb,#v3 .sg.fr .s3{display:none}
#v3 .hot{color:#ffc24b}
#v3 .gr{right:calc(10px + env(safe-area-inset-right));top:calc(10px + env(safe-area-inset-top));width:220px;padding:8px 12px 10px;display:grid;grid-template-columns:1fr 1fr;gap:4px 10px}#v3 .gr b{display:block;font-size:22px;line-height:1.15}
#v3 .bt{left:calc(10px + env(safe-area-inset-left));right:calc(10px + env(safe-area-inset-right));bottom:calc(10px + env(safe-area-inset-bottom));padding:8px 10px}#v3 .bt canvas{display:block;width:100%;height:40px;margin-bottom:7px}#v3 .cs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
#v3 button,#v3 select{flex:none;min-height:44px;padding:0 13px;border-radius:5px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#f1f5f8;font:13px var(--sans)}#v3 select{color-scheme:dark;background-color:#242d34;cursor:pointer}#v3 button:disabled{opacity:.65}#v3 select[aria-busy=true]{color:#4cc9f0}
#v3 button.go{background:#f1f5f8;color:#0a0f13;font-weight:600;min-width:92px}#v3 button[aria-pressed=true]{background:#f1f5f8;color:#0a0f13}#v3 .sp{flex:1}
#v3 .ld{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:14px;background:#0b1014;text-align:center;padding:20px}#v3 .ld i{display:block;width:220px;height:3px;background:#1d262d}#v3 .ld i b{display:block;height:100%;width:0;background:#4cc9f0}#v3 [hidden]{display:none!important}
@media(max-width:1040px){#v3 .pw,#v3 .gr{width:186px}#v3 .pw .n.b{font-size:54px}#v3 .r3 b,#v3 .gr b{font-size:18px}#v3 .sg{width:min(440px,calc(100% - 408px));padding:6px 10px 8px;gap:5px}#v3 .s2 b{font-size:26px}#v3 .s3 b{font-size:17px}}
@media(max-width:820px){#v3 .pw,#v3 .gr{width:164px;padding:6px 10px 8px}#v3 .pw .n.b{font-size:46px}#v3 .r3 b,#v3 .gr b{font-size:17px}#v3 .l{font-size:12px}#v3 #v3time{letter-spacing:-.06em}#v3 .sg{width:calc(100% - 360px)}#v3 .s2 b{font-size:24px}}
@media(max-width:700px){#v3 .sg{top:calc(196px + env(safe-area-inset-top));left:10px;right:10px;transform:none;width:auto}}
@media(max-width:480px){#v3 .cs{gap:4px}#v3 button.go{min-width:64px}#v3 button,#v3 select{padding:0 6px}}
@media(max-height:480px){#v3 .bt canvas,#v3 .sb{display:none!important}#v3 .s2 b{font-size:22px}}`;

function dom(){const s=document.createElement('style');s.id='v3css';s.textContent=CSS;if(!$('v3css'))document.head.append(s);box=document.createElement('div');box.id='v3';box.setAttribute('role','region');box.setAttribute('aria-label','มุมมอง 3D');
  box.innerHTML=`<section class="q pw"><span class="n b" id="v3pw">0</span> <span class="l">W</span><div class="l" id="v3tg"></div><div class="r3"><div><b class="n" id="v3hr" style="color:#ff8095">--</b><span class="l">bpm</span></div><div><b class="n" id="v3cad" style="color:#c9b1ff">--</b><span class="l">rpm</span></div><div><b class="n" id="v3a1" style="color:#34e3a0">--</b><span class="l">DFA α1</span></div><div><b class="n" id="v3kc" style="color:#ffc24b">0</b><span class="l">kcal</span></div></div></section>
<section class="q sg" id="v3sg"><div class="s1"><b class="n" id="v3no"></b><span id="v3ti"></span></div><div class="sb" id="v3sb" aria-hidden="true"></div>
<div class="s2"><div><b class="n" id="v3stg">—</b><span class="l">เป้าตอนนี้</span></div><div><b class="n" id="v3left">0:00</b><span class="l" id="v3ll">เหลือ</span></div></div>
<div class="s3" id="v3nb"><span class="l">ต่อไป</span><span class="nt" id="v3nt"></span><b class="n" id="v3nw"></b><b class="n" id="v3nd"></b></div></section>
<section class="q gr"><div><b class="n" id="v3spd">0</b><span class="l">km/h</span></div><div><b class="n" id="v3gr">0%</b><span class="l">ความชัน</span></div><div><b class="n" id="v3dist">0</b><span class="l">km</span></div><div><b class="n" id="v3time">0</b><span class="l">เวลาปั่น</span></div></section>
<section class="q bt"><canvas id="v3pf"></canvas><div class="cs"><button class="go" id="v3go">START</button><button id="v3dm">DEMO</button><button id="v3lap">LAP</button><button id="v3m">−5%</button><button id="v3p">+5%</button><button id="v3cam"></button><select id="v3tt" aria-label="จักรยาน"><option value="road">จักรยาน: ถนน</option><option value="tt">จักรยาน: TT</option><option value="tri">จักรยาน: ไตรกีฬา</option><option value="canyon">จักรยาน: Canyon TT</option></select><button id="v3ps"></button><button id="v3t"></button><button id="v3q"></button><button id="v3bot">เพื่อนปั่น</button><span class="sp"></span><button id="v3x">กลับหน้าหลัก</button></div></section>
<div class="ld" id="v3ld"><span id="v3lt">กำลังโหลด 3D</span><i><b id="v3lb"></b></i><button id="v3c">ยกเลิก</button></div>`;
  document.body.append(box);const C=(a,f)=>$(a).addEventListener('click',f),fwd=id=>()=>{const b=$(id);if(b&&!b.disabled)b.click();mirror()};
  C('v3go',()=>{demo(false);fwd('go')()});C('v3dm',()=>demo(!dm));C('v3lap',fwd('lap'));C('v3m',fwd('wo-m'));C('v3p',fwd('wo-p'));C('v3x',()=>close());C('v3c',()=>close());
  C('v3cam',()=>{if(dm){/* in the demo the button steps through the cameras and back to the automatic one */const i=CAM.indexOf(dm.cam)+1;dm.cam=i<CAM.length?CAM[i]:null;W&&W.setCamera(dm.cam||dm.sc.cam);lab();return}cfg.cam=CAM[(CAM.indexOf(cfg.cam)+1)%CAM.length];W&&W.setCamera(cfg.cam);save();lab()});C('v3t',()=>{const k=Object.keys(TN);cfg.time=k[(k.indexOf(cfg.time)+1)%3];if(dm)dm.time=cfg.time;W&&W.setTime(cfg.time);save();lab()});
  $('v3tt').addEventListener('change',selectBike);C('v3ps',()=>{const k=Object.keys(PN);cfg.pose=k[(k.indexOf(cfg.pose)+1)%3];if(me)me.mode=cfg.pose;save();lab()});
  C('v3bot',()=>{cfg.bots=!cfg.bots;save();lab();if(cfg.bots)group();else bots.forEach(b=>W.hide(b.r))});C('v3q',()=>{const k=Object.keys(QN);cfg.q=k[(k.indexOf(cfg.q)+1)%3];save();lab();rebuild('กำลังปรับความละเอียดภาพ')});lab()}
function bikeError(e){
  A.log('3D · Canyon TT: '+e.message);
  A.say('โหลด Canyon TT ไม่สำเร็จ ใช้รถเดิมต่อได้ ลองเลือกใหม่อีกครั้ง',5000)
}
async function selectBike(){
  const el=$('v3tt'), key=el.value, tt=BIKE[key];
  if(!W||!me)return;
  const option=el.querySelector('[value=canyon]');
  const loading=on=>{el.setAttribute('aria-busy',String(on));option.textContent=on?'กำลังโหลด Canyon TT…':'จักรยาน: Canyon TT'};
  loading(false);
  try{
    if(key==='canyon'){
      loading(true);
      await World3D.loadCanyon(ASSETS);
    }
    // A different selection or closing 3D while the models load wins.
    if(el!==$('v3tt')||el.value!==key||!W)return;
    if(tt!==cfg.tt){me=W.swap(me,{tt});if(dm&&!okSc(dm.sc))scene();cfg.tt=tt;save()}
  }catch(e){
    if(el!==$('v3tt')||el.value!==key)return;
    bikeError(e)
  }finally{
    if(el===$('v3tt')&&el.value===key){loading(false);lab()}
  }
}
function lab(){
  $('v3cam').textContent='กล้อง: '+(dm?dm.cam?CN[dm.cam]:'อัตโนมัติ':CN[cfg.cam]);$('v3dm').setAttribute('aria-pressed',!!dm);
  const lock=cfg.tt==='canyon';
  $('v3ps').disabled=lock||!!dm;$('v3bot').disabled=!!dm;
  $('v3ps').textContent=lock?'ท่า: แอโร':'ท่า: '+PN[cfg.pose];
  const menu=$('v3tt');
  if(menu.getAttribute('aria-busy')!=='true')menu.value=Object.keys(BIKE).find(k=>BIKE[k]===cfg.tt);
  $('v3t').textContent=TN[cfg.time];$('v3q').textContent='ภาพ: '+QN[cfg.q];$('v3bot').setAttribute('aria-pressed',cfg.bots)}
const loadJS=src=>new Promise((ok,no)=>{if(window.World3D)return ok();const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(new Error('โหลดไฟล์ 3D ไม่ได้ เช็กอินเทอร์เน็ต'))};document.head.append(s)});
const pos=()=>scenic?A.st.phys.odo%route.total:A.st.phys.d;

async function show(){if(open||busy)return;if(A.eink()){A.say('ธีม E-ink ใช้มุมมอง 3D ไม่ได้');return}open=busy=true;dom();document.body.style.overflow='hidden';
  try{await loadJS('3d/world3d.js?v=10');if(!open)return;await World3D.loadAssets(ASSETS,p=>{if(box){$('v3lt').textContent='กำลังโหลดโมเดลและพื้นผิว '+Math.round(p*100)+'%';$('v3lb').style.width=p*100+'%'}});if(!open)return;
    if(cfg.tt==='canyon'){
      $('v3lt').textContent='กำลังโหลด Canyon TT…';
      try{await World3D.loadCanyon(ASSETS)}
      catch(e){if(!open)return;cfg.tt=true;lab();bikeError(e)}
      if(!open)return
    }
    const cv=document.createElement('canvas');cv.className='gl';box.prepend(cv);R=new World3D.THREE.WebGLRenderer({canvas:cv,antialias:false,powerPreference:'high-performance'});R.debug.onShaderError=(g,p)=>A.log('3D · shader: '+(g.getProgramInfoLog(p)||'').slice(0,160));cv.addEventListener('webglcontextlost',e=>{e.preventDefault();if(open)close('หน่วยความจำภาพไม่พอ กลับมาหน้าหลักแล้ว · การบันทึกยังทำงานปกติ')});
    await wait('กำลังสร้างโลกจากเส้นทาง');if(!open)return;build();$('v3ld').hidden=true;t0=last=performance.now();slow=ac=an=0;raf=requestAnimationFrame(frame);A.log('เปิดมุมมอง 3D · '+cfg.q)}
  catch(e){A.log('3D: '+e.message);close('เปิด 3D ไม่ได้: '+e.message)}finally{busy=false}}
const wait=t=>{$('v3lt').textContent=t;$('v3ld').hidden=false;return new Promise(r=>setTimeout(r,60))};
function build(){if(W)W.dispose();route=A.st.route;scenic=!route;if(scenic)route=scenery();W=World3D.create(R,route,{time:cfg.time,quality:cfg.q,lakes:route.lakes,safe:cfg.safe});W.src=A.st.route;W.setCamera(cfg.cam);me=W.addRider({tt:cfg.tt,mode:cfg.pose,jersey:'#0f8fb3',accent:'#ffc24b',bike:'#e9edf0',helmet:'#f4f6f8',lat:-1.25});bots=[];d=pos();v=A.st.phys.v;if(cfg.bots)group();if(dm){d=dm.d;W.setCamera(dm.cam||dm.sc.cam);if(dm.sc.bots)group()}W.warm(d);profile();size();eased=0;seen=0}
async function rebuild(t){if(busy||!R)return;busy=true;cancelAnimationFrame(raf);await wait(t);try{if(open){build();$('v3ld').hidden=true;t0=last=performance.now();raf=requestAnimationFrame(frame)}}catch(e){close('สร้างฉากไม่สำเร็จ: '+e.message)}finally{busy=false}}
function group(){if(!bots.length)bots=PAIR.map((b,i)=>({w:b[0],off:b[3],r:W.addRider({jersey:b[1],accent:b[2],bike:['#c33b2d','#1d2126','#2f6fb0'][i],helmet:i%2?'#1b1e23':'#f1f3f5',skin:['#c98d64','#b27a52','#d9a27a'][i],lag:[.35,.8,.55][i],lat:[-.5,-2.2,-.6][i],lo:true}),ph:i*2.1}))}
function size(){if(!W||!box)return;W.resize(innerWidth,innerHeight,box.querySelector('.bt').offsetHeight);profile()}
addEventListener('resize',()=>{if(open)size()});

/* read a few pixels right after drawing: is the whole picture black? */
let seen=0;function black(){const g=R.getContext(),w=g.drawingBufferWidth,h=g.drawingBufferHeight,p=new Uint8Array(4);g.bindFramebuffer(g.FRAMEBUFFER,null);for(let i=0;i<12;i++){g.readPixels(w*(.12+.25*(i%4))|0,h*(.2+.3*(i/4|0))|0,1,1,g.RGBA,g.UNSIGNED_BYTE,p);if(Math.max(p[0],p[1],p[2])>5)return false}return true}
/* ---- demo: rides by itself through a list of scenes. It keeps its own speed and distance and never touches the ride state, so nothing is recorded ---- */
let dm=null;const SC=[
  {n:'จอดรอ เท้าแตะพื้น',s:6,p:0,cam:'front',stop:1},{n:'ออกตัว',s:9,p:260,c:78,cam:'chase'},{n:'ปั่นสบาย',s:11,p:165,c:90,cam:'side'},{n:'รถสวน',s:11,p:190,c:92,cam:'pov',pass:-1},
  {n:'ลุกยืนโยก',s:11,p:390,c:72,cam:'front',stand:1},{n:'มุมโดรน',s:15,p:210,c:90,cam:'drone'},{n:'ปั่นกับเพื่อน',s:13,p:200,c:91,cam:'chase',bots:1},{n:'รถแซง',s:10,p:180,c:89,cam:'chase',pass:1},
  {n:'ปล่อยไหล',s:7,p:0,c:0,cam:'side'},{n:'เบรกหยุด',s:7,p:0,cam:'chase',stop:1}];
const okSc=q=>!(q.stand&&me&&me.aeroOnly);/* the aero-only bike has no standing pose */
function demo(on){if(!!dm===!!on||!W||!me)return;if(on){if(A.st.running)return;dm={d:scenic?470:pos(),v:0,p:0,cad:0,hr:96,i:-1,t:0,T:0,go:0,cam:null,time:cfg.time,f:0,ft:0,fps:0,kj:0};d=dm.d;W.warm(d);W.jump();$('v3a1').nextElementSibling.textContent='fps';scene()}
  else{const t=dm.time;dm=null;me.mode=cfg.pose;bots.forEach(b=>W.hide(b.r));if(cfg.time!==t){cfg.time=t;W.setTime(t)}W.setCamera(cfg.cam);v=0;$('v3a1').nextElementSibling.textContent='DFA α1';barKey='';$('v3sb').innerHTML=''}lab();mirror()}
function scene(){do dm.i=(dm.i+1)%SC.length;while(!okSc(SC[dm.i]));if(dm.i===0&&dm.T>1){/* another time of day on every lap of the list */const k=Object.keys(TN);cfg.time=k[(k.indexOf(cfg.time)+1)%3];W.setTime(cfg.time)}
  dm.sc=SC[dm.i];dm.t=0;me.mode=dm.sc.stand?'stand':cfg.pose==='stand'?'auto':cfg.pose;if(dm.sc.bots)group();else bots.forEach(b=>W.hide(b.r));if(dm.sc.pass)W.pass(dm.sc.pass,dm.d);if(!dm.cam)W.setCamera(dm.sc.cam);lab()}
function demoTick(dt,raw){const q=dm.sc,L=route.total;dm.t+=dt;dm.T+=dt;dm.f++;dm.ft+=raw;if(dm.ft>1){dm.fps=Math.round(dm.f/dm.ft);dm.f=dm.ft=0}
  /* power, cadence and heart rate glide to the scene's values; speed follows from drag, rolling and slope */const e=1-Math.exp(-dt*1.6),live=q.p>0?1+.05*Math.sin(dm.T*1.7)+.03*Math.sin(dm.T*4.1):0;dm.p+=(q.p*live-dm.p)*e;if(dm.p<3&&!q.p)dm.p=0;dm.cad+=((q.c||0)-dm.cad)*(1-Math.exp(-dt*(q.c?2.2:5)));if(dm.cad<2&&!q.c)dm.cad=0;dm.hr+=(92+dm.p*.27-dm.hr)*(1-Math.exp(-dt/14));dm.kj+=dm.p*dt/1000;
  if(q.stop)dm.v=dm.v>.25?Math.max(0,dm.v-2.6*dt):0;else dm.v=Math.max(0,dm.v+(Math.min(300,dm.p*.97/Math.max(dm.v,1.2))-.19*dm.v*dm.v-80*9.81*(.005+cl(VR.grade(route,dm.d),-.12,.15)))/84*dt);
  if(dm.v>17)dm.v=17;dm.d+=dm.v*dt;dm.go+=dm.v*dt;if(W.loop)dm.d%=L;else if(dm.d>L-30){dm.d=20;W.warm(20);W.jump()}d=dm.d;v=dm.v;if(dm.t>=q.s)scene()}
function demoHud(){const q=dm.sc;let j=dm.i;do j=(j+1)%SC.length;while(!okSc(SC[j]));const n=SC[j],mm=x=>(x/60|0)+':'+String(Math.floor(x%60)).padStart(2,'0');tx('v3pw',String(Math.round(dm.p)));$('v3pw').className='n b';tx('v3hr',String(Math.round(dm.hr)));tx('v3cad',String(Math.round(dm.cad)));tx('v3a1',dm.fps?String(dm.fps):'--');tx('v3kc',String(Math.round(dm.kj/.96)));
  tx('v3spd',(dm.v*3.6).toFixed(1));tx('v3gr',(VR.grade(route,dm.d)*100).toFixed(1)+'%');tx('v3dist',(dm.go/1000).toFixed(2));tx('v3time',mm(dm.T));tx('v3tg','DEMO · ไม่บันทึก');tx('v3go','START');$('v3lap').disabled=true;$('v3m').hidden=$('v3p').hidden=true;$('v3sg').classList.remove('fr');
  tx('v3no','DEMO');tx('v3ti',q.n);tx('v3stg',q.p+' W');$('v3stg').nextSibling.textContent='วัตต์จำลอง';tx('v3left',mm(Math.max(0,Math.ceil(q.s-dm.t))));tx('v3ll','ฉากถัดไปใน');$('v3left').classList.remove('hot');$('v3nb').classList.remove('soon');if($('v3sb').children.length){$('v3sb').innerHTML='';barKey=''}
  tx('v3nt',n.n);tx('v3nw',n.p+' W');tx('v3nd',mm(n.s));mark()}
const tooSlow=()=>close('เครื่องนี้แสดง 3D ไม่ทัน กลับมาหน้าหลักแล้ว · การบันทึกยังทำงานปกติ');
function frame(t){if(!open)return;raf=requestAnimationFrame(frame);const raw=(t-last)/1000;last=t;if(document.hidden||!W)return;if(A.st.route!==W.src){rebuild('กำลังสร้างโลกจากเส้นทางใหม่');return}
  if($('modal').classList.contains('show'))return;
  if(dm&&A.st.running)demo(false);const dt=cl(raw,0,.1),s=A.st,on=s.running&&!s.auto;if(dm)demoTick(dt,raw);else{const tv=on?s.phys.v:0;/* the ride advances 10 times a second: glide between those steps. Paused: brake to a stop in about two seconds;
     the few metres rolled on screen are given back while riding again, never by rolling backwards. */if(on)v+=(tv-v)*Math.min(1,dt*6);else v=v>.25?Math.max(0,v-4.2*dt):0;const T=pos();d+=v*dt;let e=T-d;if(Math.abs(e)>25){d=T;W.warm(d);W.jump()}else if(on)d+=e>0?e*Math.min(1,dt*2.5):Math.max(e*Math.min(1,dt*.6),-.4*v*dt);if(!W.loop)d=cl(d,0,route.total-.5)}
  // A reported 0 rpm is coasting. Only estimate cadence for power-only data.
  const P=on?s.power:0,hasCad=s.cad!=null&&Date.now()-s.cT<=3000;
  const c=on&&hasCad?Math.max(0,s.cad):P>5?80:0,L=[{r:me,d,v,cad:dm?dm.cad:c,eff:(dm?dm.p:P)/A.cfg.ftp}];
  if(dm?dm.sc.bots:cfg.bots)bots.forEach(b=>{/* companions hold a loose group, they do not affect speed */const o=b.off+3*Math.sin(t*.00011+b.ph);let q=d+o;q=W.loop?(q+route.total)%route.total:cl(q,0,route.total-1);L.push({r:b.r,d:q,v,cad:v>1?c||84:0,eff:b.w/2.6})});
  W.update(dt,L);if(!cfg.safe&&seen<41&&++seen%20===0&&black()){/* some GPU drivers show nothing with the new effects: remember that and draw without them */cfg.safe=true;save();A.log('3D · ภาพดำ เปลี่ยนเป็นโหมดปลอดภัย');rebuild('ปรับภาพให้เข้ากับเครื่องนี้');return}
  mt+=raw;if(mt>.2){mt=0;mirror()}
  /* step quality down when slow; give up rather than starve the trainer link */if(t-t0<5000||KEEP)return;/* first seconds are shader compilation */if(raw<1){ac+=raw;an++}else if(++slow>6){tooSlow();return}if(ac>3){const f=an/ac;box.dataset.fps=Math.round(f);if(f<25&&eased<4){eased++;W.ease()}else if(f<10){if(++slow>3){tooSlow();return}}else slow=0;ac=an=0}}

const tx=(a,b)=>{const e=$(a),q=typeof b==='string'?b:$(b[0]).textContent;if(e.textContent!==q)e.textContent=q};
function mirror(){if(!box||!$('v3pw'))return;$('v3dm').hidden=A.st.running;if(dm){demoHud();return}const s=A.st,w=A.wo;tx('v3pw',['m-pw']);$('v3pw').className='n b '+$('m-pw').className;tx('v3hr',['m-hr']);tx('v3cad',['m-cad']);tx('v3a1',['m-a1']);tx('v3spd',['m-spd']);tx('v3dist',['m-dist']);tx('v3time',['m-time']);tx('v3gr',['m-grade']);tx('v3tg',$('m-ftp').textContent+' FTP');tx('v3go',['go']);$('v3lap').disabled=$('lap').disabled;
tx('v3kc',$('ride-kcal').textContent.replace(/[^\d]/g,'')||'0');
  /* the step panel: number of the step, target now, time left, and the next step with its watts */
  const p=A.plan(),wo=!!p;$('v3m').hidden=$('v3p').hidden=!wo;$('v3sg').classList.toggle('fr',!wo||!!p.done);
  if(!wo){tx('v3no',['seg-k']);tx('v3ti','ปั่นอิสระ · ยังไม่ได้โหลดแผนซ้อม');tx('v3stg',$('seg-aw').textContent+' W');$('v3stg').nextSibling.textContent='เฉลี่ย LAP นี้';tx('v3left',['seg-left']);tx('v3ll','เวลา LAP');$('v3left').classList.remove('hot')}
  else if(p.done){tx('v3no','จบแผน');tx('v3ti',p.name);tx('v3stg',p.n+'/'+p.n);$('v3stg').nextSibling.textContent='สเต็ปที่ทำครบ';tx('v3left',['m-time']);tx('v3ll','เวลาปั่น')}
  else{tx('v3no','สเต็ป '+(p.i+1)+'/'+p.n);tx('v3ti',p.step);tx('v3stg',p.w);$('v3stg').nextSibling.textContent='เป้าตอนนี้';tx('v3left',p.time);tx('v3ll','เหลือ');$('v3left').classList.toggle('hot',p.left<=10);$('v3nb').classList.toggle('soon',p.left<=10);
    tx('v3nt',p.next?p.next.step:'จบแผน');tx('v3nw',p.next?p.next.w:'');tx('v3nd',p.next?p.next.time:'');bars(p)}
  mark()}
/* one bar per step, as wide as it is long and as high as it is hard */
let barKey='';function bars(p){const e=$('v3sb'),S=A.wo.segs,k=A.wo.name+S.length+':'+A.wo.total;if(barKey!==k||!e.children.length){barKey=k;const mx=Math.max(...S.map(g=>Math.max(g.a||0,g.b||0)),1);e.innerHTML=S.map(g=>'<i style="flex-grow:'+Math.max(1,g.d)+';height:'+Math.round(22+78*(g.a==null?.3:Math.max(g.a,g.b)/mx))+'%"></i>').join('')}
  if(e.dataset.i!==String(p.i)){e.dataset.i=p.i;[...e.children].forEach((x,i)=>{x.className=i<p.i?'dn':i===p.i?'on':''})}}
const col=g=>g<-.015?'#3c7f9c':g<.015?'#5f6d78':g<.035?'#6fae5a':g<.06?'#e0b040':g<.085?'#ee7f38':'#e8455a';
function profile(){const c=$('v3pf');if(!c)return;c.hidden=scenic;if(scenic)return;const r=c.getBoundingClientRect(),k=Math.min(2,devicePixelRatio||1),w=c.width=Math.max(2,r.width*k|0),h=c.height=Math.max(2,r.height*k|0);base=document.createElement('canvas');base.width=w;base.height=h;const x=base.getContext('2d'),N=Math.max(40,w/(3*k)|0),e=[];let lo=1e9,hi=-1e9;for(let i=0;i<=N;i++){const q=VR.at(route,route.total*i/N).ele;e.push(q);lo=Math.min(lo,q);hi=Math.max(hi,q)}const Y=q=>h-3*k-(h-12*k)*(q-lo)/Math.max(40,hi-lo);
  for(let i=0;i<N;i++){x.fillStyle=col(VR.grade(route,route.total*(i+.5)/N));x.beginPath();x.moveTo(w*i/N,h);x.lineTo(w*i/N,Y(e[i]));x.lineTo(w*(i+1)/N+.7,Y(e[i+1]));x.lineTo(w*(i+1)/N+.7,h);x.fill()}base.Y=q=>Y(VR.at(route,q).ele);mark()}
function mark(){if(scenic||!base)return;const c=$('v3pf'),x=c.getContext('2d'),k=Math.min(2,devicePixelRatio||1),q=d/route.total*c.width;x.clearRect(0,0,c.width,c.height);x.globalAlpha=.42;x.drawImage(base,0,0);x.globalAlpha=1;x.save();x.beginPath();x.rect(0,0,q,c.height);x.clip();x.drawImage(base,0,0);x.restore();x.fillStyle='#fff';x.beginPath();x.arc(cl(q,5*k,c.width-5*k),Math.max(5*k,base.Y(d)),4.5*k,0,7);x.fill()}
function close(msg){if(!open)return;if(dm){cfg.time=dm.time;dm=null}open=false;cancelAnimationFrame(raf);try{if(W)W.dispose();if(R){R.dispose();R.forceContextLoss()}}catch(e){}W=R=me=null;bots=[];route=base=null;if(box)box.remove();box=null;document.body.style.overflow='';if(msg)A.say(msg,6000);dispatchEvent(new Event('resize'))}
window.View3D={init(a){A=a;const b=$('open3d');if(b)b.addEventListener('click',show);/* link that opens the demo at once: ?demo */if(/[?&]demo\b/.test(location.search))setTimeout(()=>show().then(()=>demo(true)),600)},show,demo,close,get state(){return{open,busy,dm,d,v,scenic,fps:box&&box.dataset.fps,W,R}}};
})();
