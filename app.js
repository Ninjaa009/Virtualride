/* Virtual Ride — app controller. Depends on core.js (VR) and Leaflet (optional). */
{
const $=id=>document.getElementById(id);
const U=n=>'0000'+n.toString(16).padStart(4,'0')+'-0000-1000-8000-00805f9b34fb';
const S={FTMS:U(0x1826),IBD:U(0x2ad2),FCP:U(0x2ad9),CPS:U(0x1818),CPM:U(0x2a63),HRS:U(0x180d),HRM:U(0x2a37),BAS:U(0x180f),BAT:U(0x2a19)};
function load(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v?(d&&typeof d==='object'?Object.assign({},d,v):v):d}catch(e){return d}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
function del(k){try{localStorage.removeItem(k)}catch(e){}}
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const z2=n=>String(n).padStart(2,'0');
function hms(s){s=Math.max(0,Math.round(s));return Math.floor(s/3600)+':'+z2(Math.floor(s%3600/60))+':'+z2(s%60)}
function ms(s){s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+z2(s%60)}
const ymd=d=>d.getFullYear()+'-'+z2(d.getMonth()+1)+'-'+z2(d.getDate());
const dur=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.round(s%3600/60);return h?h+'h '+z2(m)+'m':m+' min'};
const r0=v=>v==null||!isFinite(v)?'—':String(Math.round(v));
const rw=v=>v==null||!isFinite(v)?'—':Math.round(v)+' W';

/* ---------- toast + diagnostics log ---------- */
const LOG=[];
function log(t){const d=new Date();LOG.push(z2(d.getHours())+':'+z2(d.getMinutes())+':'+z2(d.getSeconds())+'  '+t);if(LOG.length>300)LOG.shift();if(drawerTab==='diag')$('dglog').textContent=LOG.slice(-120).join('\n')}
let toastT=0;
function say(t,ms_){log(t);const el=$('toast');el.textContent=t;el.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('show'),ms_||2800)}

/* ---------- config ---------- */
const cfg=load('vr_cfg',{rider:70,bike:9,ftp:193,lthr:147,cda:0.32,crr:0.004,diff:50,hrcap:0,sim:true,loop:false,autop:true,ergez:true,autolap:true,sound:true,mapst:'dark'});
const up=load('vr_up',{auto:true,toS:true,toI:false,sid:'',ssec:'',iid:'',ikey:'',tok:null});
const saveCfg=()=>save('vr_cfg',cfg),saveUp=()=>save('vr_up',up);
/* canvas palette per theme; e-ink separates channels by line style (w = width, d = dash) */
const PAL={
  dark:{bg:'#090c0f',grid:'#151c22',dim:'#4a5762',mute:'#7f8d98',ink:'#e7edf1',
    pwr:{c:'#4cc9f0',w:1.4,d:[]},pwrFill:'rgba(76,201,240,.10)',tgt:{c:'rgba(255,194,75,.8)',w:1.4,d:[]},hr:{c:'#ff4d6a',w:1.8,d:[]},a1:{c:'#34e3a0',w:2.2,d:[]},
    ref:'rgba(52,227,160,.45)',refTxt:'#34e3a0',ftp:'rgba(76,201,240,.35)',ftpTxt:'#4cc9f0',
    pz:['#4a5762','#4cc9f0','#34e3a0','#ffc24b','#ff8a4a','#ff4d6a','#b392ff'],hz:['#4a5762','#4cc9f0','#34e3a0','#ffc24b','#ff4d6a'],
    wz:['#4a5762','#4cc9f0','#34e3a0','#ffc24b','#ff8a4a','#ff4d6a'],woFree:'rgba(127,141,152,.25)',woDone:'rgba(9,12,15,.62)',woCur:'#e7edf1',woFtp:'#1d262d',
    pt:'rgba(52,227,160,.55)',fit:'#e7edf1',thr:'#ffc24b',
    route:{color:'#7f8d98',weight:4,opacity:.8},done:{color:'#4cc9f0',weight:5,opacity:1},start:{color:'#090c0f',fillColor:'#34e3a0'},dot:{color:'#e7edf1',fillColor:'#4cc9f0'},
    fbRoute:'#4a5762',fbDot:'#4cc9f0',ahead:['#2b6f8a','#2a333b','#8a7a3a','#c9772f','#ff4d6a']},
  eink:{bg:'#ffffff',grid:'#cfcfcf',dim:'#444',mute:'#222',ink:'#000',
    pwr:{c:'#000',w:2.4,d:[]},pwrFill:'#ececec',tgt:{c:'#8a8a8a',w:4,d:[]},hr:{c:'#000',w:2,d:[2,3]},a1:{c:'#000',w:2.4,d:[9,3,2,3]},
    ref:'#9a9a9a',refTxt:'#000',ftp:'#9a9a9a',ftpTxt:'#000',
    pz:['#d9d9d9','#bfbfbf','#a6a6a6','#8c8c8c','#666666','#404040','#1a1a1a'],hz:['#d9d9d9','#b3b3b3','#8c8c8c','#595959','#1a1a1a'],
    wz:['#d9d9d9','#bfbfbf','#999999','#737373','#4d4d4d','#1a1a1a'],woFree:'#f0f0f0',woDone:'rgba(255,255,255,.72)',woCur:'#000',woFtp:'#000',
    pt:'#000',fit:'#000',thr:'#000',
    route:{color:'#000',weight:4,opacity:.35},done:{color:'#000',weight:6,opacity:1},start:{color:'#000',fillColor:'#fff'},dot:{color:'#fff',fillColor:'#000'},
    fbRoute:'#999',fbDot:'#000',ahead:['#f2f2f2','#d0d0d0','#9e9e9e','#555','#000']}};
let C=PAL[cfg.theme]||PAL.dark;
const eink=()=>cfg.theme==='eink';
function stroke(x,s,k){x.strokeStyle=s.c;x.lineWidth=s.w*k;x.setLineDash(s.d.map(v=>v*k))}
function applyTheme(){C=PAL[cfg.theme]||PAL.dark;document.documentElement.dataset.theme=eink()?'eink':'';
  const tc=document.querySelector('meta[name=theme-color]');if(tc)tc.content=C.bg;
  if(typeof setTiles==='function'){setTiles();if(st.route&&map)mapRoute(st.route)}mapCache=null;drawWo();drawAll();Tiles.draw()}

/* ---------- state ---------- */
const st={route:null,noRoute:false,phys:{v:0,d:0,odo:0},running:false,auto:false,zeroSince:null,samples:[],laps:[0],lapTrig:[],
  power:0,pT:0,cad:null,cT:0,bal:null,balL:false,bT:0,pm:{},pmT:0,batt:null,hr:null,hT:0,hrStrap:false,pw:[],g:0,lastTick:performance.now(),lastSec:0,demo:false,crankPrev:null,
  tDev:null,tMode:'',tKind:'',tPref:'trainer',hDev:null,ctl:null,startWall:0,pausedMs:0,pauseAt:0,
  rrOk:[],rrBad:[],rrPend:[],a1:null,a1T:0,art:0,a1n:0,tgt:null,lastBak:0};
const dg={tPk:[],hPk:[],rrPk:[],cp:null,cmd:null,erg:null,simG:null,wake:false,cpm:null,pm:null};
const wo={ev:null,segs:[],total:0,name:'',t:0,int:100,on:false,erg:true,lastW:null,lastWT:0,curI:-1,segIdx:0,cap:null,beepS:-1,ez:{easy:true}};

/* ---------- drawer + tabs ---------- */
const TABS=[['dev','อุปกรณ์'],['route','เส้นทาง'],['plan','แผนซ้อม'],['set','ค่าตั้ง'],['acct','บัญชี'],['prog','VO₂max'],['hist','ประวัติ'],['diag','ตรวจระบบ']];
let drawerTab='dev';
$('tabs').innerHTML=TABS.map(([id,t])=>'<button role="tab" id="tb-'+id+'" aria-selected="false">'+t+'</button>').join('');
TABS.forEach(([id])=>$('tb-'+id).addEventListener('click',()=>openTab(id)));
function openTab(id){drawerTab=id;TABS.forEach(([t])=>{$('tb-'+t).setAttribute('aria-selected',t===id);$('pn-'+t).classList.toggle('on',t===id)});
  if(id==='hist')listRides();if(id==='route')listRoutes();if(id==='diag'){renderDiag();$('dglog').textContent=LOG.slice(-120).join('\n')}}
function openDrawer(id){openTab(id||drawerTab);$('drawer').classList.add('show');$('drawer').setAttribute('aria-hidden','false')}
function closeDrawer(){$('drawer').classList.remove('show');$('drawer').setAttribute('aria-hidden','true')}
$('menuBtn').addEventListener('click',()=>openDrawer());$('dwClose').addEventListener('click',closeDrawer);$('dwShade').addEventListener('click',closeDrawer);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDrawer()});

/* ---------- settings ---------- */
['rider','bike','ftp','lthr','cda','crr','diff','hrcap'].forEach(k=>{const el=$(k);el.value=cfg[k];el.addEventListener('change',()=>{const v=parseFloat(el.value);if(isFinite(v)){cfg[k]=v;saveCfg();lastSentT=0;if(k==='ftp')drawWo();if(k==='rider')VO2.own({kg:v})}else el.value=cfg[k]})});
['sim','loop','autop','ergez','autolap','sound'].forEach(k=>{const el=$(k);el.checked=!!cfg[k];el.addEventListener('change',()=>{cfg[k]=el.checked;saveCfg();lastSentT=0;chips()})});
$('theme').value=cfg.theme||'dark';$('theme').addEventListener('change',()=>{cfg.theme=$('theme').value;saveCfg();applyTheme()});
$('mapst').value=cfg.mapst;$('mapst').addEventListener('change',()=>{cfg.mapst=$('mapst').value;saveCfg();setTiles()});

/* ---------- IndexedDB: rides + routes ---------- */
let dbP=null;
function db(){if(!dbP)dbP=new Promise((res,rej)=>{try{const r=indexedDB.open('vr',2);
  r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('rides'))d.createObjectStore('rides',{keyPath:'id'});if(!d.objectStoreNames.contains('routes'))d.createObjectStore('routes',{keyPath:'id'})};
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}});return dbP}
async function idb(store,mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(store,mode),rq=fn(t.objectStore(store));t.oncomplete=()=>res(rq&&rq.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}
const rideGet=id=>idb('rides','readonly',s=>s.get(id)),ridePut=r=>idb('rides','readwrite',s=>s.put(r)),rideDel=id=>idb('rides','readwrite',s=>s.delete(id)),rideAll=()=>idb('rides','readonly',s=>s.getAll());
const routeGet=id=>idb('routes','readonly',s=>s.get(id)),routePut=r=>idb('routes','readwrite',s=>s.put(r)),routeDel=id=>idb('routes','readwrite',s=>s.delete(id)),routeAll=()=>idb('routes','readonly',s=>s.getAll());

/* ---------- routes ---------- */
function parseGPX(txt,fname){
  const x=new DOMParser().parseFromString(txt,'application/xml');
  let nodes=[...x.getElementsByTagName('trkpt')];if(!nodes.length)nodes=[...x.getElementsByTagName('rtept')];
  const pts=nodes.map(p=>{const e=p.getElementsByTagName('ele')[0];return{lat:parseFloat(p.getAttribute('lat')),lon:parseFloat(p.getAttribute('lon')),ele:e?parseFloat(e.textContent):NaN}});
  const nm=x.getElementsByTagName('name')[0];
  return VR.buildRoute(pts,(nm&&nm.textContent.trim())||String(fname||'Route').replace(/\.gpx$/i,''))}
function setRoute(r,id){
  st.route=r;st.noRoute=false;st.routeId=id||null;st.phys.d=0;
  $('rname').textContent=r.name+' · '+(r.total/1000).toFixed(1)+' km · +'+Math.round(r.asc)+' m';
  if(id)save('vr_rt',id);
  mapCache=null;if(map){$('map').classList.remove('off');map.invalidateSize()}mapRoute(r);$('nomap').style.display='none';pre();drawAll()}
function setNoRoute(){st.route=null;st.noRoute=true;st.routeId=null;$('rname').textContent='ไม่มีเส้นทาง · ไม่มีแผนที่';save('vr_rt','none');
  if(map){[mR,mD,mDot,mStart].forEach(l=>l&&l.remove());mR=mD=mDot=mStart=null;mPts=null}
  $('map').classList.add('off');$('nomap').style.display='';st.g=0;$('ahead').classList.remove('show');pre();drawAll()}
async function addRoute(txt,fname,src){
  const r=parseGPX(txt,fname),id=(src||'gpx')+':'+r.name+':'+Math.round(r.total);
  try{await routePut({id,name:r.name,km:r.total/1000,asc:r.asc,src:src||'gpx',gpx:txt,added:Date.now()})}catch(e){}
  setRoute(r,id);listRoutes();return r}
$('gpx').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  if(st.samples.length){say('ปั่นค้างอยู่ — FINISH หรือ DISCARD ก่อนเปลี่ยนเส้นทาง');return}
  try{await addRoute(await f.text(),f.name,'gpx');say('โหลดเส้นทางแล้ว')}catch(err){say('อ่านไฟล์ไม่ได้: '+err.message)}});
$('rtNone').addEventListener('click',()=>{if(st.samples.length){say('ปั่นค้างอยู่');return}setNoRoute();say('ปั่นโดยไม่มีเส้นทาง · ความชัน 0%')});
async function listRoutes(){
  const L=$('rtLib');let all=[];try{all=await routeAll()}catch(e){L.innerHTML='<p class="note">เก็บคลังเส้นทางในเครื่องนี้ไม่ได้</p>';return}
  all.sort((a,b)=>b.added-a.added);L.textContent='';
  if(!all.length){L.innerHTML='<p class="note">ยังไม่มีเส้นทางในคลัง</p>';return}
  for(const r of all){const it=document.createElement('div');it.className='it'+(r.id===st.routeId?' sel':'');
    const hd=document.createElement('div');hd.className='hd2';const b=document.createElement('b');b.textContent=r.name;
    const sp=document.createElement('span');sp.textContent=r.km.toFixed(1)+' km · +'+Math.round(r.asc)+' m · '+(r.src==='strava'?'Strava':'GPX');hd.append(b,sp);
    const row=document.createElement('div');row.className='row';
    const use=document.createElement('button');use.textContent=r.id===st.routeId?'ใช้อยู่':'ใช้เส้นทางนี้';use.disabled=r.id===st.routeId;
    use.addEventListener('click',()=>{if(st.samples.length){say('ปั่นค้างอยู่');return}try{setRoute(parseGPX(r.gpx,r.name),r.id);listRoutes();say('เลือก '+r.name)}catch(e){say(e.message)}});
    const rm=document.createElement('button');rm.textContent='ลบ';rm.className='dng';
    rm.addEventListener('click',async ev=>{const x=ev.currentTarget;if(!x.dataset.c){x.dataset.c=1;x.textContent='แตะอีกครั้ง';setTimeout(()=>{delete x.dataset.c;x.textContent='ลบ'},4000);return}
      try{await routeDel(r.id)}catch(e){}listRoutes()});
    row.append(use,rm);it.append(hd,row);L.appendChild(it)}}
$('rtStrava').addEventListener('click',async()=>{
  const L=$('rtStravaList');$('rtnote').textContent='กำลังดึง Routes จาก Strava…';L.textContent='';
  try{const t=await sAccess();let aid=up.tok.aid;
    if(!aid){const a=await jfetch('https://www.strava.com/api/v3/athlete',{headers:{Authorization:'Bearer '+t}});aid=a.id;up.tok.aid=aid;saveUp()}
    const list=await jfetch('https://www.strava.com/api/v3/athletes/'+aid+'/routes?per_page=50',{headers:{Authorization:'Bearer '+t}});
    if(!list.length){$('rtnote').textContent='ไม่พบ Route ในบัญชี Strava';return}
    $('rtnote').textContent='แตะเพื่อโหลดเส้นทาง';
    list.forEach(r=>{const bt=document.createElement('button');bt.className='pick';
      const a=document.createElement('span');a.textContent=r.name;const b=document.createElement('small');b.textContent=((r.distance||0)/1000).toFixed(1)+' km · +'+Math.round(r.elevation_gain||0)+' m';
      bt.append(a,b);bt.addEventListener('click',async()=>{
        if(st.samples.length){say('ปั่นค้างอยู่');return}
        $('rtnote').textContent='กำลังโหลด '+r.name+'…';
        try{const rs=await fetch('https://www.strava.com/api/v3/routes/'+(r.id_str||r.id)+'/export_gpx',{headers:{Authorization:'Bearer '+(await sAccess())}});
          if(!rs.ok)throw new Error('HTTP '+rs.status);await addRoute(await rs.text(),r.name,'strava');$('rtnote').textContent='โหลด '+r.name+' แล้ว';say('โหลด '+r.name+' แล้ว')}
        catch(e){$('rtnote').textContent='โหลดไม่ได้: '+netErr(e)}});L.appendChild(bt)})}
  catch(e){$('rtnote').textContent=(/40[13]/.test(e.message)?'ต้องเชื่อมต่อ Strava ใหม่ในแท็บบัญชี เพื่ออนุญาตให้อ่าน Routes · ':'ดึงไม่ได้: ')+netErr(e)}});

/* ---------- bluetooth ---------- */
let q=Promise.resolve(),lastSent=null,lastSentT=0;
const OPN={0:'Request control',7:'Start/Resume',5:'Set target power',0x11:'Set sim params'};
function cmd(bytes){q=q.then(()=>{const c=st.ctl;if(!c)return;const a=new Uint8Array(bytes);dg.cmd={op:bytes[0],t:Date.now()};
    return c.writeValueWithResponse?c.writeValueWithResponse(a):c.writeValue(a)}).catch(e=>log('ส่งคำสั่ง '+(OPN[bytes[0]]||bytes[0])+' ไม่สำเร็จ: '+e.message));return q}
const simBytes=g=>{const cw=Math.min(255,Math.round(0.5*1.2*cfg.cda*100)),cr=Math.min(255,Math.round(cfg.crr*10000));return [0x11,0,0,g&255,(g>>8)&255,cr,cw]};
let testUntil=0;
function sim(){
  if(!st.ctl||Date.now()<testUntil)return;
  const now=Date.now();
  if(wo.on&&wo.erg&&st.tgt!=null){
    const e=wo.ez,was=e.easy,going=st.running&&!st.auto;
    const w=Math.round(cfg.ergez?VR.ergEase(e,{t:now,tgt:st.tgt,cad:st.cT?st.cad:null,power:st.power,moving:going,ftp:cfg.ftp}):st.tgt);
    if(cfg.ergez&&going&&st.cad>0&&w<st.tgt-1&&e.easy&&!was){beep(520,0.15);say('รอบขาตก · ลดแรงต้านให้ก่อน ปั่นให้ถึง 60 rpm แล้วจะค่อย ๆ เพิ่มกลับ')}
    if(was!==e.easy||!!e.upT!==!!wo.upS){wo.upS=!!e.upT;chips()}
    if(wo.lastW!==null&&w>wo.lastW&&now-wo.lastWT<500)return;   // a ramp needs no more than two commands a second
    if(wo.lastW!==null&&Math.abs(w-wo.lastW)<2&&now-wo.lastWT<10000)return;
    wo.lastW=w;wo.lastWT=now;lastSent=null;lastSentT=0;dg.erg=w;dg.simG=null;
    cmd([0x05,w&255,(w>>8)&255]);return}
  wo.lastW=null;dg.erg=null;
  if(!cfg.sim)return;
  if(now-lastSentT<2000)return;
  const g=Math.round((st.route?st.g:0)*100*cfg.diff/100*100);
  if(lastSent!==null&&Math.abs(g-lastSent)<10&&now-lastSentT<15000)return;
  lastSent=g;lastSentT=now;dg.simG=g/100;cmd(simBytes(g))}
function release(){if(st.ctl&&!cfg.sim)cmd(simBytes(0));lastSent=null;lastSentT=0;wo.lastW=null}
const pk=a=>{const t=Date.now();a.push(t);while(a.length&&a[0]<t-5000)a.shift()};
function onIBD(e){const r=VR.parseIBD(e.target.value),t=Date.now();pk(dg.tPk);
  if(r.power!=null){st.power=Math.max(0,r.power);st.pT=t}
  if(r.cad!=null){st.cad=r.cad;st.cT=t}
  if(r.hr&&!st.hrStrap){st.hr=r.hr;st.hT=t}}
const hex=v=>[...new Uint8Array(v.buffer,v.byteOffset,v.byteLength)].map(x=>x.toString(16).padStart(2,'0')).join(' ');
function onCPM(e){const r=VR.parseCPM(e.target.value),t=Date.now();pk(dg.tPk);
  const f=e.target.value.getUint16(0,true);if(!dg.cpm||dg.cpm.f!==f){log('แพ็กเก็ต power meter: '+(VR.cpmFields(f).join(', ')||'วัตต์อย่างเดียว')+' · '+hex(e.target.value))}dg.cpm={f,v:e.target.value};
  if(r.bal!=null){st.bal=r.bal;st.balL=r.balL;st.bT=t}
  st.power=Math.max(0,r.power);st.pT=t;
  const x=st.pm;st.pmT=t;for(const [k] of VR.EXT)if(k!=='tq')x[k]=r[k];
  if(r.crank!=null){const p=st.crankPrev,now={c:r.crank,t:r.crankT,at:r.atCrank?r.at:null};
    if(p){const dr=(r.crank-p.c+65536)%65536,dt=((r.crankT-p.t+65536)%65536)/1024;
      if(dr>0&&dt>0){st.cad=Math.min(200,dr/dt*60);st.cT=t;x.tq=now.at!=null&&p.at!=null?(now.at-p.at+2048)%2048/dr:null;st.crankPrev=now}}
    else st.crankPrev=now}}
function onCtl(e){const r=VR.parseCP(e.target.value);if(!r)return;dg.cp=Object.assign(r,{t:Date.now()});if(r.op===0)dg.ask=r;log('เทรนเนอร์ตอบ '+(OPN[r.op]||('op '+r.op))+': '+r.text)}
function onHR(e){const r=VR.parseHR(e.target.value),t=Date.now();pk(dg.hPk);st.hr=r.hr;st.hT=t;
  for(const v of r.rr){pk(dg.rrPk);
    if(v<300||v>2000){st.rrBad.push(t);continue}
    st.rrPend.push(Math.round(v));
    const ok=st.rrOk,n=ok.length;
    if(n>=5){const last=ok.slice(-5).map(x=>x.v).sort((a,b)=>a-b),med=last[2];if(Math.abs(v-med)/med>0.2){st.rrBad.push(t);continue}}
    ok.push({t,v})}}
function updA1(now){
  if(now-st.a1T<5000)return;st.a1T=now;
  const from=now-120000;
  while(st.rrOk.length&&st.rrOk[0].t<now-180000)st.rrOk.shift();
  while(st.rrBad.length&&st.rrBad[0]<from)st.rrBad.shift();
  const win=st.rrOk.filter(x=>x.t>=from).map(x=>x.v);
  st.art=win.length?st.rrBad.length/(win.length+st.rrBad.length)*100:0;
  const a=win.length>=60?VR.dfa(win):null;
  st.a1=a!=null&&isFinite(a)?a:null;st.a1n=win.length}
async function setupPowerSource(dev,preferred){
  chip('t','wait');$('devT').textContent='กำลังเชื่อมต่อ '+(dev.name||'')+'…';
  st.ctl=null;st.crankPrev=null;st.bal=null;st.pm={};st.batt=null;dg.cpm=dg.pm=null;
  const gatt=await dev.gatt.connect();let mode='',kind='';
  async function useFTMS(){const s=await gatt.getPrimaryService(S.FTMS),c=await s.getCharacteristic(S.IBD);
    c.addEventListener('characteristicvaluechanged',onIBD);await c.startNotifications();mode='FTMS';kind='trainer';
    try{const cp=await s.getCharacteristic(S.FCP);cp.addEventListener('characteristicvaluechanged',onCtl);await cp.startNotifications();
      st.ctl=cp;await cmd([0x00]);await cmd([0x07]);lastSent=null;lastSentT=0;wo.lastW=null}catch(e){st.ctl=null;log('Smart Trainer ไม่มี control point: '+e.message)}}
  async function usePowerMeter(){const s=await gatt.getPrimaryService(S.CPS),c=await s.getCharacteristic(S.CPM);
    c.addEventListener('characteristicvaluechanged',onCPM);await c.startNotifications();mode='Cycling Power';kind='power'}
  if(isM5(dev)){ // a stand-in for the trainer whichever button was pressed; as a power meter it could not pass ERG on
    dg.ask=null;await useFTMS();for(let i=0;st.ctl&&i<20&&!dg.ask;i++)await sleep(100);
    if(!st.ctl||(dg.ask&&dg.ask.code===4)){ // 4 is the M5's own "no control here"
      st.ctl=null;log('M5 ต่อ power meter อยู่ ใช้อ่านวัตต์อย่างเดียว');await usePowerMeter()}
  }else if(preferred==='power'){
    try{await usePowerMeter()}catch(e){log('ไม่พบ Cycling Power ลอง FTMS: '+e.message);await useFTMS()}
  }else{
    try{await useFTMS()}catch(e){log('ไม่พบ FTMS ลอง Cycling Power: '+e.message);await usePowerMeter()}
  }
  st.tKind=kind;
  st.tMode=mode+(st.ctl?' + control':' (อ่านอย่างเดียว)');
  const type=kind==='power'?'Power Meter':'Smart Trainer';
  $('devT').textContent=(dev.name||type)+' · '+type+' · '+st.tMode;log('เชื่อมต่อ '+type+' '+(dev.name||'')+' · '+st.tMode);chips();pre();
  if(kind==='power')probeMeter(gatt)}
/* what a power meter offers, for ตรวจระบบ and the log: some send pedal metrics only through a service of their own */
async function probeMeter(gatt){
  const short=u=>u.replace(/^0000(....)-0000-1000-8000-00805f9b34fb$/,'$1'),p=dg.pm={svc:[]};
  try{for(const s of await gatt.getPrimaryServices()){let c=[];try{c=(await s.getCharacteristics()).map(x=>short(x.uuid))}catch(e){}p.svc.push(short(s.uuid)+(c.length?' ('+c.join(' ')+')':''))}}catch(e){log('อ่านรายการ service ไม่ได้: '+e.message)}
  try{const b=await(await gatt.getPrimaryService(S.BAS)).getCharacteristic(S.BAT);st.batt=(await b.readValue()).getUint8(0);
    b.addEventListener('characteristicvaluechanged',e=>{st.batt=e.target.value.getUint8(0)});await b.startNotifications()}catch(e){}
  log('Power meter มี service: '+(p.svc.join(' · ')||'—'))}
async function setupHR(dev){
  chip('h','wait');$('devH').textContent='กำลังเชื่อมต่อ '+(dev.name||'')+'…';
  const gatt=await dev.gatt.connect();const s=await gatt.getPrimaryService(S.HRS);const c=await s.getCharacteristic(S.HRM);
  c.addEventListener('characteristicvaluechanged',onHR);await c.startNotifications();st.hrStrap=true;
  $('devH').textContent=(dev.name||'HR');log('เชื่อมต่อ HR '+(dev.name||''));chips();pre()}
const rcBusy={t:false,h:false},RC_TRIES=40; // about 5 minutes
async function reconnect(kind){
  const cur=()=>kind==='t'?st.tDev:st.hDev,dev=cur();if(!dev||rcBusy[kind])return;
  rcBusy[kind]=true;try{await reconnectLoop(kind,dev,cur)}finally{rcBusy[kind]=false}
  const d=cur();if(d&&d!==dev&&d._lost&&!d.gatt.connected)reconnect(kind)} // another device was chosen meanwhile and dropped too
async function reconnectLoop(kind,dev,cur){
  if(kind==='t'){st.ctl=null;st.tMode='';st.tKind=''}else st.hrStrap=false;chips();
  const name=kind==='t'?'แหล่งวัตต์':'HR';log(name+' หลุด');say(name+' หลุด · กำลังต่อใหม่ให้');if(st.running)beep(440,0.25);
  for(let i=1;i<=RC_TRIES;i++){
    chip(kind,'wait');(kind==='t'?$('devT'):$('devH')).textContent='หลุด · กำลังต่อใหม่ ครั้งที่ '+i;await sleep(Math.min(8000,1000+700*i));
    if(cur()!==dev)return;
    try{await (kind==='t'?setupPowerSource(dev,st.tPref):setupHR(dev));if(cur()!==dev)return;if(!dev.gatt.connected)throw new Error('หลุดอีกครั้ง');say('ต่อ'+(kind==='t'?'แหล่งวัตต์':' HR ')+'กลับมาแล้ว');return}catch(e){log('ต่อใหม่ครั้งที่ '+i+' ไม่ได้: '+e.message)}}
  if(cur()!==dev)return;
  chip(kind,'bad');(kind==='t'?$('devT'):$('devH')).textContent='หลุด — กดเชื่อมต่อใหม่';say('การเชื่อมต่อหลุด กดเชื่อมต่อใหม่ในเมนู')}
/* one listener per device, also when the same one is picked again */
function onDrop(kind,dev){if(dev._drop)return;dev._drop=true;
  dev.addEventListener('gattserverdisconnected',()=>{dev._lost=true;if((kind==='t'?st.tDev:st.hDev)===dev)reconnect(kind)})}
/* back from another app, or START after giving up: try again */
function retryLost(){for(const k of['t','h']){const d=k==='t'?st.tDev:st.hDev;if(d&&d._lost&&!d.gatt.connected)reconnect(k)}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)retryLost()});
function noBT(){if(navigator.bluetooth)return false;say('เบราว์เซอร์นี้ไม่รองรับ Bluetooth — บน iPad ให้เปิดใน Bluefy');return true}
async function connectPowerSource(preferred){
  if(noBT())return;
  try{const service=preferred==='power'?S.CPS:S.FTMS;
    const dev=await navigator.bluetooth.requestDevice({filters:[{services:[service]}],optionalServices:[S.FTMS,S.CPS,S.BAS,M5.SVC,U(0x181a)]});
    if(isM5(dev))await m5HasTrainer(dev);
    const old=st.tDev;st.tDev=dev;st.tPref=preferred;
    onDrop('t',dev);
    if(old&&old!==dev&&old.gatt&&old.gatt.connected)old.gatt.disconnect();
    await setupPowerSource(dev,preferred);stopDemo();say('เชื่อมต่อ '+(st.tKind==='power'?'Power Meter':'Smart Trainer')+' แล้ว')}
  catch(e){if(e.name!=='NotFoundError'){
    if(st.tDev&&(!st.tMode||!st.tDev.gatt.connected)){try{st.tDev.gatt.disconnect()}catch(x){}st.tDev=null;st.tMode='';st.tKind='';st.ctl=null}
    chip('t','bad');$('devT').textContent='เชื่อมต่อไม่ได้';
    say(/^M5 /.test(e.message)?e.message:'เชื่อมต่อไม่ได้: '+e.message+' (ปิดแอปอื่นที่เชื่อมอุปกรณ์นี้อยู่ก่อน)')}}
}
$('cT').addEventListener('click',()=>connectPowerSource('trainer'));
$('cP').addEventListener('click',()=>connectPowerSource('power'));
$('cH').addEventListener('click',async()=>{
  if(noBT())return;
  try{const dev=await navigator.bluetooth.requestDevice({filters:[{services:[S.HRS]}]});
    st.hDev=dev;onDrop('h',dev);await setupHR(dev);say('เชื่อมต่อ HR แล้ว')}
  catch(e){if(e.name!=='NotFoundError'){chip('h','bad');say('เชื่อมต่อ HR ไม่ได้: '+e.message)}}});
/* ---------- M5Stack bridge (see m5/): holds the power meter or trainer and passes it on to the watch and to this app ---------- */
const M5={SVC:'56520001-4d35-4000-8000-566972747561',STAT:'56520003-4d35-4000-8000-566972747561'};
const isM5=d=>/^VRide M5/.test(d&&d.name||'');
/* it has numbers to give only after a power meter or trainer was chosen on m5/ui.html */
async function m5HasTrainer(dev){let t=-1;
  try{const v=await(await(await(await dev.gatt.connect()).getPrimaryService(M5.SVC)).getCharacteristic(M5.STAT)).readValue();t=v.byteLength>2?v.getUint8(2):-1}catch(e){log('อ่านสถานะ M5 ไม่ได้: '+e.message)}
  if(t===2)return;try{dev.gatt.disconnect()}catch(e){}
  throw new Error(t===1?'M5 กำลังหา power meter อยู่ หมุนบันไดแล้วลองใหม่':'M5 ยังไม่ได้เลือก power meter หรือเทรนเนอร์ เปิดหน้าตั้งค่า M5 ก่อน')}
// Use the same GATT connection when the Atom is also the power source.
let climateSession;
$('cClimate').addEventListener('click',async()=>{
  if(noBT())return;
  const button=$('cClimate'), status=$('devClimate');
  button.disabled=true;
  let stage='picker';
  try{
    const serviceId=U(0x181a);
    const dev=isM5(st.tDev)&&st.tDev.gatt.connected ? st.tDev :
      await navigator.bluetooth.requestDevice({filters:[{namePrefix:'VRide M5'}],optionalServices:[serviceId,S.CPS,S.FTMS,S.BAS,M5.SVC]});
    if(climateSession)climateSession();
    st.room={};
    const listeners=[];
    let watchdog;
    function cleanup(){
      clearInterval(watchdog);
      for(const [target,event,fn] of listeners)target.removeEventListener(event,fn);
      st.room={}; climateSession=null; status.textContent='ยังไม่ได้เชื่อมต่อ';
    }
    function listen(target,event,fn){target.addEventListener(event,fn);listeners.push([target,event,fn]);}
    climateSession=cleanup;
    listen(dev,'gattserverdisconnected',cleanup);
    stage='connect';
    const gatt=await dev.gatt.connect();
    stage='service';
    const service=await gatt.getPrimaryService(serviceId);
    stage='notify';
    for(const [key,id] of [['temp',0x2a6e],['rh',0x2a6f]]){
      const ch=await service.getCharacteristic(U(id));
      listen(ch,'characteristicvaluechanged',()=>{
        const v=ch.value;
        if(v.byteLength!==2)return;
        st.room[key]={value:(key==='temp'?v.getInt16(0,true):v.getUint16(0,true))/100,time:Date.now()};
        status.textContent='รับค่าจาก M5 แล้ว';
      });
      await ch.startNotifications();
    }
    status.textContent='BLE เชื่อมแล้ว · รอค่าจาก SHT';
    watchdog=setInterval(()=>{
      if(VR.roomValue(st.room,'temp',Date.now())==null || VR.roomValue(st.room,'rh',Date.now())==null)
        status.textContent='BLE เชื่อมแล้ว แต่ยังไม่ได้ค่า · ตรวจ SHT45 ในหน้าตั้งค่า M5';
    },15000);
  }catch(e){
    if(stage!=='picker'||e.name!=='NotFoundError'){
      if(climateSession)climateSession();
      status.textContent=stage==='service' && e.name==='NotFoundError'
        ? 'M5 ไม่มีบริการวัดห้อง · แฟลชเฟิร์มแวร์ 1.5 แล้วเลือก M5 ใหม่'
        : 'BLE '+stage+' · '+e.name+' · '+e.message;
    }
  }finally{button.disabled=false;}
});
function stopDemo(){st.demo=false;$('demo').classList.remove('show');$('cD').textContent='โหมดทดลอง (ไม่มีแหล่งวัตต์)';chips();pre()}
$('cD').addEventListener('click',()=>{if(st.demo){stopDemo();return}
  st.demo=true;$('demo').classList.add('show');$('cD').textContent='ปิดโหมดทดลอง';chips();pre();say('โหมดทดลอง: เลื่อนแถบเพื่อกำหนดวัตต์')});
$('dw').addEventListener('input',()=>{$('dwv').textContent=$('dw').value+' W'});
$('tErg').addEventListener('click',async()=>{if(!st.ctl){say('เทรนเนอร์ไม่มี control point');return}
  testUntil=Date.now()+10000;log('ทดสอบ ERG 150 W');await cmd([0x05,150,0]);setTimeout(()=>{testUntil=0;release();log('จบทดสอบ ERG')},10000)});
$('tSim').addEventListener('click',async()=>{if(!st.ctl){say('เทรนเนอร์ไม่มี control point');return}
  testUntil=Date.now()+10000;log('ทดสอบ Sim 5%');await cmd(simBytes(500));setTimeout(()=>{testUntil=0;lastSent=null;lastSentT=0;release();log('จบทดสอบ Sim')},10000)});

/* ---------- header chips + pre-flight ---------- */
function chip(id,cls){const el=$('c-'+id);if(el)el.className='chip'+(cls?' '+cls:'')}
function chips(){
  chip('t',st.tDev&&st.tMode?'on':st.demo?'wait':'');$('c-t').textContent=st.demo&&!st.tDev?'DEMO':st.tKind==='power'?'PM':st.tKind==='trainer'?'TRN':'PWR';
  chip('h',st.hrStrap?'on':'');
  chip('s',st.ctl&&cfg.sim&&!(wo.on&&wo.erg)?'on':'');$('c-s').textContent=cfg.sim?'SIM '+cfg.diff+'%':'SIM';
  $('c-e').textContent=cfg.ergez&&st.ctl&&wo.on&&wo.erg&&st.running?wo.ez.easy?'ERG เบา':wo.ez.upT?'ERG ↑':'ERG':'ERG';
  chip('e',wo.on&&wo.erg&&st.ctl?'on':wo.on&&wo.erg?'wait':'')}
function pre(){
  const P=$('pre');
  if(st.running||st.samples.length){
    const t=st.auto?'AUTO-PAUSE — เริ่มปั่นแล้วจะบันทึกต่อเอง':st.running?'กำลังบันทึก · กด LAP เพื่อแบ่งช่วง':'หยุดพัก — กด RESUME เพื่อปั่นต่อ';
    if(P.dataset.t!==t){P.dataset.t=t;P.innerHTML='<span class="msg">'+esc(t)+'</span>'}return}
  const steps=[['route',st.route?'✓ ROUTE':st.noRoute?'✓ NO ROUTE':'1 ROUTE',!!(st.route||st.noRoute),false],
    ['dev',st.tDev&&st.tMode?'✓ '+(st.tKind==='power'?'POWER METER':'TRAINER'):st.demo?'✓ DEMO':'2 POWER SOURCE',!!(st.tMode||st.demo),false],
    ['dev',st.hrStrap?'✓ HR':'HR · ไม่บังคับ',st.hrStrap,true],
    ['plan',wo.segs.length?'✓ '+wo.name.slice(0,22):'PLAN · ไม่บังคับ',!!wo.segs.length,true]];
  const key=steps.map(s=>s[1]).join('|');if(P.dataset.t===key)return;P.dataset.t=key;
  P.innerHTML=steps.map((s,i)=>'<button class="step'+(s[2]?' ok':'')+(s[3]?' opt':'')+'" data-tab="'+s[0]+'">'+esc(s[1])+'</button>').join('');
  P.querySelectorAll('.step').forEach(b=>b.addEventListener('click',()=>openDrawer(b.dataset.tab)))}

/* ---------- audio ---------- */
let ac=null;
function audioUnlock(){try{if(!ac)ac=new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch(e){}}
function beep(f,d,v){if(!cfg.sound||!ac)return;try{const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;o.type='sine';g.gain.value=0;o.connect(g).connect(ac.destination);
  const t=ac.currentTime;g.gain.linearRampToValueAtTime(v||0.25,t+0.01);g.gain.linearRampToValueAtTime(0,t+d);o.start(t);o.stop(t+d+0.02)}catch(e){}}

/* ---------- ride control ---------- */
let wake=null;
async function lockScreen(){try{if(navigator.wakeLock){wake=await navigator.wakeLock.request('screen');dg.wake=true;wake.addEventListener('release',()=>{dg.wake=false})}}catch(e){dg.wake=false}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&st.running)lockScreen()});
function start(){
  audioUnlock();
  if(!st.tDev&&!st.demo){say('เชื่อมต่อ Smart Trainer / Power Meter หรือเปิดโหมดทดลองก่อน');openDrawer('dev');return}
  if(!st.route&&!st.noRoute){say('เลือกเส้นทาง หรือกด "ไม่ใช้เส้นทาง"');openDrawer('route');return}
  st.running=true;st.auto=false;st.zeroSince=null;
  if(!st.startWall)st.startWall=Date.now();if(st.pauseAt){st.pausedMs+=Date.now()-st.pauseAt;st.pauseAt=0}
  $('go').textContent='PAUSE';$('go').classList.add('run');$('fin').disabled=false;$('lap').disabled=false;
  closeDrawer();lockScreen();retryLost();log('เริ่ม/ปั่นต่อ');pre();chips();
  if(map&&follow&&st.route){const p=VR.at(st.route,st.phys.d);map.setView([p.lat,p.lon],Math.max(map.getZoom(),16),{animate:false})}}
function pause(t){st.running=false;st.auto=false;st.pauseAt=Date.now();$('go').textContent='RESUME';$('go').classList.remove('run');log(t||'หยุดพัก');if(t)say(t);backup();pre();chips();
  try{wake&&wake.release()}catch(e){}wake=null}
$('go').addEventListener('click',()=>st.running?pause():start());
document.addEventListener('keydown',e=>{if(e.code==='KeyL'&&st.running&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))$('lap').click()});
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&!$('modal').classList.contains('show')){e.preventDefault();$('go').click()}});
function newLap(trig){const n=st.samples.length,last=st.laps[st.laps.length-1];if(n-last<5)return false;
  st.lapTrig[st.laps.length-1]=trig;st.laps.push(n);log('LAP '+st.laps.length+(trig===1?' (แผน)':''));return true}
$('lap').addEventListener('click',()=>{if(newLap(0)){beep(1046,0.12);say('LAP '+st.laps.length,1400)}});

/* ---------- main loop ---------- */
function woAt(t){let s=0;for(let i=0;i<wo.segs.length;i++){const g=wo.segs[i];if(t<s+g.d)return{i,seg:g,f:(t-s)/g.d,left:s+g.d-t,start:s};s+=g.d}return null}
/* building the 3D world can hold the page for a few seconds while the rider keeps pedalling:
   fill those seconds at the last known power so time, distance and the plan stay right.
   Not used after the app was in the background. */
let wasHid=false;document.addEventListener('visibilitychange',()=>{wasHid=true});
function catchUp(gap,wall){const hid=wasHid;wasHid=false;if(!(gap>1.5&&gap<=12)||hid||document.hidden||!st.running||st.auto||!(st.power>0))return gap;
  const t0=wall-gap*1000,k=Math.floor(gap);for(const f of['pT','cT','hT'])if(t0-st[f]<3000)st[f]=wall-500;
  for(let i=0;i<k;i++){const g=st.route?VR.grade(st.route,st.phys.d):0;VR.step(st.phys,{P:st.power,grade:g,m:cfg.rider+cfg.bike,cda:cfg.cda,crr:cfg.crr},1);
    if(st.route&&st.phys.d>=st.route.total){if(cfg.loop)st.phys.d-=st.route.total;else{st.phys.d=st.route.total;break}}
    if(wo.on)wo.t+=1;record(t0+(i+1)*1000)}
  return gap-k}
function tick(){
  const now=performance.now();let dt=(now-st.lastTick)/1000;st.lastTick=now;
  const wall=Date.now();dt=catchUp(dt,wall);if(dt>1)dt=1;
  if(st.demo&&!st.tDev){st.power=+$('dw').value;st.pT=wall;st.cad=st.power>0?88:0;st.cT=wall}
  if(wall-st.pT>3000)st.power=0;
  if(wall-st.bT>3000)st.bal=null;
  if(wall-st.pmT>3000)st.pm={};
  if(wall-st.cT>3000)st.cad=st.tDev||st.demo?0:null;
  if(wall-st.hT>5000)st.hr=null;
  updA1(wall);
  if(!st.running)st.rrPend=[];
  st.pw.push(st.power);if(st.pw.length>30)st.pw.shift();
  /* auto-pause: no power and (almost) stopped for 3 s */
  if(st.running&&cfg.autop){
    const stopped=st.power<=0&&(st.phys.v<1.5||(!st.cad&&st.g>-0.02));
    if(stopped){if(st.zeroSince==null)st.zeroSince=wall;if(!st.auto&&wall-st.zeroSince>3000){st.auto=true;st.phys.v=0;log('auto-pause');pre()}}
    else{st.zeroSince=null;if(st.auto){st.auto=false;log('auto-resume');pre()}}}
  else if(st.auto){st.auto=false;pre()}
  const moving=st.running&&!st.auto;
  /* workout */
  st.tgt=null;
  if(wo.on){
    if(moving)wo.t+=dt;
    const c=woAt(wo.t);
    if(!c){wo.on=false;wo.t=wo.total;say('จบแผนซ้อมแล้ว · ปั่นต่ออิสระได้');beep(660,0.5);release();chips();segMode()}
    else{
      if(c.i!==wo.curI){const first=wo.curI<0;wo.curI=c.i;wo.segIdx=st.samples.length;wo.beepS=-1;
        if(!first){if(cfg.autolap)newLap(1);beep(1320,0.35,0.3)}}
      const sl=Math.ceil(c.left);if(moving&&sl<=3&&sl>=1&&sl!==wo.beepS&&wo.segs[c.i+1]){wo.beepS=sl;beep(880,0.1)}
      if(c.seg.a!=null)st.tgt=(c.seg.a+(c.seg.b-c.seg.a)*c.f)*wo.int/100}}
  if(st.demo&&!st.tDev&&wo.on&&wo.erg&&st.tgt!=null){st.power=st.tgt;$('dw').value=Math.round(st.tgt);$('dwv').textContent=Math.round(st.tgt)+' W'}
  /* physics + record */
  st.g=st.route?VR.grade(st.route,st.phys.d):0;
  if(moving){
    VR.step(st.phys,{P:st.power,grade:st.g,m:cfg.rider+cfg.bike,cda:cfg.cda,crr:cfg.crr},dt);
    const r=st.route;
    if(r&&st.phys.d>=r.total){
      if(cfg.loop){st.phys.d-=r.total;if(!wo.on&&cfg.autolap)newLap(4)}
      else{st.phys.d=r.total;st.phys.v=0;record(wall);pause('ถึงปลายทางแล้ว · กด FINISH เพื่อบันทึก');return}}
    record(wall)}
  hrAlarm(wall);
  sim()}
/* what the power meter adds to a second of riding; nothing while the legs rest */
function extras(){
  const pedaling=st.power>0, b=pedaling && st.bal!=null;
  const values=VR.EXT.map(([key])=>{
    if(key==='temp'||key==='rh')return VR.roomValue(st.room,key,Date.now());
    return pedaling && st.pm[key]!=null ? +st.pm[key].toFixed(2) : null;
  });
  return values.some(v=>v!=null)?[b?st.bal:null,b&&st.balL?1:0,values]:b?[st.bal,st.balL?1:0]:[];
}
function record(wall){
  const sec=Math.floor(wall/1000);if(sec<=st.lastSec)return;st.lastSec=sec;
  const p=st.route?VR.at(st.route,st.phys.d):null,rr=st.rrPend;st.rrPend=[];
  st.samples.push([sec,p?+p.lat.toFixed(7):null,p?+p.lon.toFixed(7):null,p?+p.ele.toFixed(1):null,+st.phys.odo.toFixed(2),+st.phys.v.toFixed(3),Math.round(st.power),st.hr?Math.round(st.hr):null,st.cad!=null?Math.round(st.cad):null,
    rr.length?rr:0,st.a1!=null?+st.a1.toFixed(3):null,st.tgt!=null?Math.round(st.tgt):null,st.a1!=null?+st.art.toFixed(1):null].concat(extras()));
  if(st.samples.length%15===0)backup()}
let hrAlT=0;
function hrCap(){return wo.on&&wo.cap?wo.cap:cfg.hrcap||0}
function hrAlarm(now){const cap=hrCap(),on=!!(cap&&st.hr&&st.hr>cap);$('t-hr').classList.toggle('alarm',on);
  if(on&&st.running&&now-hrAlT>20000){hrAlT=now;beep(440,0.18);setTimeout(()=>beep(330,0.25),220);say('HR '+st.hr+' เกิน cap '+cap+' — ลดวัตต์ลง')}}
setInterval(tick,100);

/* ---------- backup (crash safety) ---------- */
function backup(){if(!st.samples.length)return;
  if(save('vr_bak',{n:st.route?st.route.name:'Virtual Ride',s:st.samples,laps:st.laps,lt:st.lapTrig,d:st.phys.d,rid:st.routeId||(st.noRoute?'none':null),wt:wo.t}))st.lastBak=Date.now();
  else log('เก็บสำรองไม่ได้ (พื้นที่เต็ม)')}
{const bk=load('vr_bak',null);
  if(bk&&bk.s&&bk.s.length>=10){$('baktxt').textContent='พบการปั่นที่ยังไม่บันทึก: '+bk.n+' · '+hms(bk.s.length);$('bak').classList.add('show')}}
window.addEventListener('pagehide',()=>{if(st.samples.length)backup()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&st.samples.length)backup()});
$('bakSave').addEventListener('click',()=>{const b=load('vr_bak',null);if(b)saveFile(fitFile(b.s,b.laps,b.lt),t=>say(t))});
$('bakRest').addEventListener('click',async()=>{const b=load('vr_bak',null);if(!b||!b.s||!b.s.length)return;
  if(st.samples.length){say('มีการปั่นค้างอยู่แล้ว');return}
  if(b.rid==='none')setNoRoute();else if(b.rid&&b.rid!==st.routeId){try{const r=await routeGet(b.rid);if(r)setRoute(parseGPX(r.gpx,r.name),r.id)}catch(e){}}
  const last=b.s[b.s.length-1];
  Object.assign(st,{samples:b.s,laps:b.laps||[0],lapTrig:b.lt||[],lastSec:last[0],startWall:b.s[0][0]*1000,pauseAt:Date.now(),pausedMs:0});
  st.phys={v:0,d:b.d||0,odo:last[4]};if(wo.segs.length&&b.wt!=null){wo.t=b.wt;wo.curI=-1}
  st.pausedMs=Math.max(0,(last[0]-b.s[0][0]+1-b.s.length)*1000);
  $('bak').classList.remove('show');$('go').textContent='RESUME';$('fin').disabled=false;$('lap').disabled=false;pre();drawAll();
  say('กู้คืน '+Math.round(b.s.length/60)+' นาที · เชื่อมต่อแหล่งวัตต์แล้วกด RESUME');log('กู้คืนจาก backup')});
$('bakDrop').addEventListener('click',e=>{const b=e.currentTarget;if(b.dataset.c){del('vr_bak');$('bak').classList.remove('show')}else{b.dataset.c=1;b.textContent='แตะอีกครั้งเพื่อยืนยัน'}});

/* ---------- files ---------- */
function fname(sm){const d=new Date(sm[0][0]*1000);return 'VirtualRide_'+d.getFullYear()+'-'+z2(d.getMonth()+1)+'-'+z2(d.getDate())+'_'+z2(d.getHours())+z2(d.getMinutes())+'.fit'}
function fitFile(sm,laps,lt){return new File([VR.buildFIT(sm,{tzOffsetSec:-new Date().getTimezoneOffset()*60,ftp:cfg.ftp,lthr:cfg.lthr,laps:laps||st.laps,lapTrig:lt||st.lapTrig})],fname(sm),{type:'application/octet-stream'})}
function saveFile(f,msg){msg=msg||(t=>{$('svmsg').textContent=t});
  try{const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);
    msg('บันทึก '+f.name+' แล้ว · ถ้าไฟล์ไม่ขึ้น ใช้ SHARE แล้วเลือกบันทึกไปที่แอปไฟล์')}catch(e){msg('บันทึกไม่ได้: '+e.message)}}
async function shareFile(f,msg){msg=msg||(t=>{$('svmsg').textContent=t});
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:f.name});msg('ส่งไฟล์แล้ว')}else msg('เบราว์เซอร์นี้แชร์ไฟล์ไม่ได้ ใช้ SAVE FIT แทน')}
  catch(e){if(e.name!=='AbortError')msg('แชร์ไม่ได้: '+e.message)}}

/* ---------- finish & summary ---------- */
const PZN=['Z1','Z2','Z3','Z4','Z5','Z6','Z7'];
const HZN=['Z1','Z2','Z3','Z4','Z5'];
function zoneRows(arr,names,cols,lims,ref,unit){const tot=arr.reduce((a,b)=>a+b,0)||1;
  return arr.map((v,i)=>{const lo=i?Math.round(lims[i-1]*ref):0,hi=i<lims.length?Math.round(lims[i]*ref):null;
    return '<div class="zr"><span>'+names[i]+'</span><i title="'+lo+(hi?'–'+hi:'+')+' '+unit+'"><b style="width:'+(v/tot*100).toFixed(1)+'%;background:'+cols[i]+'"></b></i><span>'+ms(v)+' · '+Math.round(v/tot*100)+'%</span></div>'}).join('')}
let lastStats=null;
const rideKcal=joules=>Math.round(joules/(4184*0.24));
function vtFit(pts){
  // each α1 value describes the previous 2 minutes, so pair it with mean power and HR over that window
  const n=pts.length,cw=new Float64Array(n+1),cn=new Float64Array(n+1),ch=new Float64Array(n+1),chn=new Float64Array(n+1);
  for(let i=0;i<n;i++){const p=pts[i];cw[i+1]=cw[i]+(p.pw??0);cn[i+1]=cn[i]+(p.pw!=null?1:0);ch[i+1]=ch[i]+(p.hr??0);chn[i+1]=chn[i]+(p.hr!=null?1:0)}
  const X=[],H=[],Y=[];let j=0;
  for(let i=0;i<n;i++){const p=pts[i];if(p.a1==null||p.a1<0.25||p.a1>1.5)continue;while(pts[j].t<p.t-120)j++;
    const kw=cn[i+1]-cn[j],kh=chn[i+1]-chn[j];if(kw<60)continue;X.push((cw[i+1]-cw[j])/kw);H.push(kh?(ch[i+1]-ch[j])/kh:null);Y.push(p.a1)}
  if(Y.length<60)return{ok:false,n:Y.length,why:`มีค่า α1 ที่ใช้ได้ ${Y.length} จุด — ต้องการอย่างน้อย 60 (ต่อ H10 ให้ส่ง RR และปั่นเกิน ~4 นาที)`};
  const fit=(x,y)=>{const m=x.length,mx=x.reduce((s,v)=>s+v,0)/m,my=y.reduce((s,v)=>s+v,0)/m;let sxy=0,sxx=0,syy=0;for(let i=0;i<m;i++){sxy+=(x[i]-mx)*(y[i]-my);sxx+=(x[i]-mx)**2;syy+=(y[i]-my)**2}const b=sxx?sxy/sxx:0;return{b,a:my-b*mx,r2:sxx&&syy?sxy*sxy/(sxx*syy):0}};
  const fw=fit(X,Y),hx=[],hy=[];H.forEach((h,i)=>{if(h!=null){hx.push(h);hy.push(Y[i])}});const fh=hx.length>=60?fit(hx,hy):null;
  const minA=Math.min(...Y),maxA=Math.max(...Y),minW=Math.min(...X),maxW=Math.max(...X),at=(f,y)=>f&&f.b<0?(y-f.a)/f.b:null;
  const ok=fw.b<0&&fw.r2>=0.3&&maxW-minW>=25;
  return{ok,n:Y.length,fw,fh,X,Y,minA,maxA,minW,maxW,vt1:at(fw,0.75),vt2:at(fw,0.5),h1:at(fh,0.75),h2:at(fh,0.5),spans1:minA<0.75&&maxA>0.75,spans2:minA<0.5&&maxA>0.5,
    why:ok?'':fw.b>=0?'α1 ไม่ลดลงเมื่อวัตต์เพิ่ม — ความหนักในเซสชันนี้ยังต่างกันไม่พอ':maxW-minW<25?`ช่วงวัตต์แคบเกินไป (${Math.round(minW)}–${Math.round(maxW)} W) — ต้องมีหลายระดับความหนัก`:`ความสัมพันธ์ระหว่าง α1 กับวัตต์ยังไม่ชัด (r² ${fw.r2.toFixed(2)})`};
}
function drawVt(el,V,cp){
  const P={ok:C.ref,bad:C.thr,line:C.grid,dim:C.mute,ink:C.ink,acc:C.pwr.c},svg=el.querySelector('svg'),W=el.clientWidth,H=el.clientHeight;if(!W)return;
  const L=40,R=10,T=14,B=22,pw=W-L-R,ph=H-T-B,x0=Math.floor((V.minW-10)/10)*10,x1=Math.ceil((V.maxW+10)/10)*10,y0=0.2,y1=1.5;
  const X=x=>L+(x-x0)/(x1-x0)*pw,Y=y=>T+(1-(Math.min(y1,Math.max(y0,y))-y0)/(y1-y0))*ph;let s='';
  [0.5,0.75,1,1.25].forEach(y=>{s+=`<line x1="${L}" x2="${L+pw}" y1="${Y(y)}" y2="${Y(y)}" stroke="${y===0.75?P.ok:y===0.5?P.bad:P.line}" ${y===0.75||y===0.5?'stroke-dasharray="3 3"':''} stroke-width="1"/><text x="${L-6}" y="${Y(y)+3.5}" fill="${P.dim}" font-size="10.5" text-anchor="end">${y}</text>`});
  const st2=Math.max(1,Math.ceil(V.X.length/500));for(let i=0;i<V.X.length;i+=st2)s+=`<circle cx="${X(V.X[i]).toFixed(1)}" cy="${Y(V.Y[i]).toFixed(1)}" r="1.8" fill="${P.ink}" opacity=".28"/>`;
  s+=`<line x1="${X(x0)}" x2="${X(x1)}" y1="${Y(V.fw.a+V.fw.b*x0)}" y2="${Y(V.fw.a+V.fw.b*x1)}" stroke="${P.acc}" stroke-width="1.75"/>`;
  if(V.ok&&V.spans1&&V.vt1>=V.minW&&V.vt1<=V.maxW)s+=`<line x1="${X(V.vt1)}" x2="${X(V.vt1)}" y1="${T}" y2="${T+ph}" stroke="${P.acc}" stroke-width="1" stroke-dasharray="2 3"/><text x="${X(V.vt1)+4}" y="${T+10}" fill="${P.acc}" font-size="11" font-weight="600">≈VT1 ${Math.round(V.vt1)} W</text>`;
  s+=`<path d="M${L} ${T} V${T+ph} H${L+pw}" fill="none" stroke="${P.dim}" stroke-width="1"/>`;
  [x0,(x0+x1)/2,x1].forEach((x,k)=>{s+=`<line x1="${X(x)}" x2="${X(x)}" y1="${T+ph}" y2="${T+ph+4}" stroke="${P.dim}"/><text x="${X(x)}" y="${H-6}" fill="${P.dim}" font-size="10.5" text-anchor="${k===0?'start':k===2?'end':'middle'}">${Math.round(x)} W</text>`});
  s+=`<text x="${L}" y="9" fill="${P.ink}" font-size="11.5" font-weight="600">α1 เทียบ Power (เฉลี่ย 2 นาที)</text>`;
  svg.innerHTML=s;
}
/* left / right share; '?' when the meter does not say which leg its number is */
const balTxt=b=>b?(+b.p.toFixed(1))+' / '+(+(100-b.p).toFixed(1))+(b.left?'':' ?'):'—';
$('fin').addEventListener('click',()=>{
  if(st.running)pause();if(!st.samples.length){say('ยังไม่มีข้อมูล');return}
  const sm=st.samples,s=VR.stats(sm,cfg.ftp,cfg.lthr);lastStats=s;
  $('msub').textContent=new Date(sm[0][0]*1000).toLocaleString('th-TH',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' · '+(st.route?st.route.name:'ไม่มีเส้นทาง')+(wo.name&&wo.segs.length?' · '+wo.name:'');
  const a1=s.a1&&s.a1.hr&&s.a1.inRange?Math.round(s.a1.hr)+' bpm':'—';
  const K=[['TIME',hms(s.t)],['ELAPSED',hms(s.elapsed)],['DIST',s.km.toFixed(2)+' km'],['AVG',Math.round(s.ap)+' W'],['NP',Math.round(s.np)+' W'],['IF',s.if.toFixed(2)],['TSS',Math.round(s.tss)],
    ['AVG HR',s.ahr?Math.round(s.ahr)+'':'—'],['MAX HR',s.maxhr||'—'],['HR @ α1 0.75',a1],['BEST 5 s',rw(s.best.s5)],['BEST 1 m',rw(s.best.m1)],['BEST 5 m',rw(s.best.m5)],['BEST 20 m',rw(s.best.m20)]];
  const lr=VR.balance(sm);if(lr)K.push(['L / R %',balTxt({p:Math.round(lr.p),left:lr.left})]);
  for(const [i,t,u,d] of [[0,'AVG TORQUE','Nm',1],[1,'AVG MAX FORCE','N',0],[7,'TOP DEAD SPOT','°',0],[8,'BOTTOM DEAD SPOT','°',0]]){const a=sm.filter(r=>r[15]&&r[15][i]!=null);if(a.length)K.push([t,(a.reduce((q,r)=>q+r[15][i],0)/a.length).toFixed(d)+' '+u])}
  K.unshift(['พลังงานโดยประมาณ',rideKcal(sm.reduce((sum,row)=>sum+row[6],0))+' kcal']);
  const estimate=vtFit(sm.map(row=>({t:row[0],pw:row[6],hr:row[7],a1:row[12]<=5?row[10]:null})));
  $('power-fit').hidden=!estimate.fw;
  $('power-note').textContent=estimate.why||[ [0.75,estimate.spans1,estimate.vt1],[0.5,estimate.spans2,estimate.vt2] ].map(([level,spans,w])=>'α1 '+level+' ≈ '+(spans&&w>=estimate.minW&&w<=estimate.maxW?Math.round(w)+' W':'นอกช่วงข้อมูล')).join(' · ');
  if(estimate.fw)requestAnimationFrame(()=>drawVt($('power-fit'),estimate));
  $('kpi').innerHTML=K.map(k=>'<div><span class="k">'+k[0]+'</span><span class="num">'+esc(k[1])+'</span></div>').join('');
  $('zp').innerHTML=zoneRows(s.pz,PZN,C.pz,VR.PZ,cfg.ftp,'W');
  $('zh').innerHTML=s.ahr?zoneRows(s.hz,HZN,C.hz,VR.HZ,cfg.lthr,'bpm'):'<p class="note">ไม่มีข้อมูล HR</p>';
  $('a1note').textContent=!s.a1?'ต้องมีข้อมูล α1 อย่างน้อย 60 วินาที (สายคาดอก + ไม่หยุดพัก)':s.a1.why==='range'?'ช่วง HR แคบเกินไป (ต้องต่างกัน ≥ 15 bpm) จึงหาจุด 0.75 ไม่ได้':s.a1.why==='slope'?'α1 ไม่ได้ลดลงเมื่อ HR สูงขึ้น · ข้อมูลยังสรุปไม่ได้':
    'เส้นตรงจาก '+s.a1.n+' จุด · R² '+s.a1.r2.toFixed(2)+(s.a1.inRange?' · α1 0.75 ≈ '+Math.round(s.a1.hr)+' bpm':' · จุด 0.75 อยู่นอกช่วง HR ที่ปั่น');
  const L=st.laps.length?st.laps:[0];
  $('laps').innerHTML='<tr><th>#</th><th>TIME</th><th>KM</th><th>AVG W</th><th>NP</th><th>HR</th>'+(lr?'<th>L / R</th>':'')+'</tr>'+L.map((a,i)=>{const b=i+1<L.length?L[i+1]:sm.length,seg=sm.slice(a,b);if(!seg.length)return'';const ls=VR.stats(seg,cfg.ftp);
    return '<tr><td>'+(i+1)+'</td><td>'+ms(ls.t)+'</td><td>'+ls.km.toFixed(2)+'</td><td>'+Math.round(ls.ap)+'</td><td>'+Math.round(ls.np)+'</td><td>'+(ls.ahr?Math.round(ls.ahr):'—')+'</td>'+(lr?'<td>'+balTxt(VR.balance(seg))+'</td>':'')+'</tr>'}).join('');
  try{vo2Ride()}catch(e){log('VO2max: '+e.message)}
  $('modal').classList.add('show');requestAnimationFrame(()=>drawScatter(sm,s.a1));
  const panel=$('climateReport');panel.hidden=true;panel.dataset.ride=String(sm[0][0]);
  saveRide().then(()=>{
    if(up.auto&&(up.toS||up.toI))uploadAll();
    if(panel.dataset.ride!==String(sm[0][0]))return;
    return showClimate(panel,sm,cfg.ftp,sm[0][0]);
  }).catch(e=>log('Climate: '+e.message));
  });
function drawScatter(sm,fitL){
  const {x,W,H,k}=fit($('cv-scat'));x.clearRect(0,0,W,H);
  const pts=sm.filter(s=>s[7]&&s[10]!=null);x.font=(11*k)+'px "IBM Plex Mono",monospace';
  if(pts.length<10){x.fillStyle=C.mute;x.textAlign='center';x.fillText('ไม่มีข้อมูล α1',W/2,H/2);return}
  let lo=1e9,hi=0;pts.forEach(s=>{lo=Math.min(lo,s[7]);hi=Math.max(hi,s[7])});lo=Math.floor((lo-5)/10)*10;hi=Math.ceil((hi+5)/10)*10;
  const L=34*k,R=10*k,T=10*k,B=22*k,X=v=>L+(W-L-R)*(v-lo)/(hi-lo),Y=v=>T+(H-T-B)*(1-Math.min(1.6,Math.max(0,v))/1.6);
  x.strokeStyle=C.grid;x.lineWidth=k;x.fillStyle=C.dim;x.textAlign='right';
  [0.25,0.5,0.75,1,1.25,1.5].forEach(v=>{x.beginPath();x.moveTo(L,Y(v));x.lineTo(W-R,Y(v));x.stroke();x.fillText(v.toFixed(2),L-4*k,Y(v)+4*k)});
  x.textAlign='center';for(let h=lo;h<=hi;h+=10){x.fillText(h,X(h),H-6*k)}
  x.setLineDash([4*k,4*k]);x.strokeStyle=C.ref;x.beginPath();x.moveTo(L,Y(0.75));x.lineTo(W-R,Y(0.75));x.stroke();x.setLineDash([]);
  x.fillStyle=C.pt;pts.forEach(s=>{x.beginPath();x.arc(X(s[7]),Y(s[10]),2*k,0,7);x.fill()});
  if(fitL&&fitL.m!=null){x.strokeStyle=C.fit;x.lineWidth=(eink()?2.5:1.5)*k;x.beginPath();x.moveTo(X(lo),Y(fitL.m*lo+fitL.b));x.lineTo(X(hi),Y(fitL.m*hi+fitL.b));x.stroke();
    if(fitL.inRange){x.fillStyle=C.thr;x.beginPath();x.arc(X(fitL.hr),Y(0.75),5*k,0,7);x.fill();if(eink()){x.strokeStyle='#fff';x.lineWidth=2*k;x.stroke()}}}}
$('sv').addEventListener('click',()=>{try{saveFile(fitFile(st.samples))}catch(e){$('svmsg').textContent=e.message}});
$('sh').addEventListener('click',()=>shareFile(fitFile(st.samples)));
$('resume').addEventListener('click',()=>{$('modal').classList.remove('show')});
$('drop').addEventListener('click',e=>{const b=e.currentTarget;
  if(!b.dataset.c){b.dataset.c=1;b.textContent='TAP AGAIN';setTimeout(()=>{delete b.dataset.c;b.textContent='DISCARD'},4000);return}
  delete b.dataset.c;b.textContent='DISCARD';
  Object.assign(st,{samples:[],laps:[0],lapTrig:[],phys:{v:0,d:0,odo:0},startWall:0,pausedMs:0,pauseAt:0,lastSec:0,auto:false});
  del('vr_bak');$('bak').classList.remove('show');upDone={s:null,i:null};$('ups').innerHTML='';curRide=null;
  if(wo.segs.length){wo.t=0;wo.on=true;wo.curI=-1}
  $('modal').classList.remove('show');$('go').textContent='START';$('go').classList.remove('run');$('fin').disabled=true;$('lap').disabled=true;pre();chips();drawAll()});

/* ---------- ride history ---------- */
let curRide=null;
async function saveRide(){
  if(!st.samples.length)return;
  try{const sm=st.samples,s=lastStats||VR.stats(sm,cfg.ftp,cfg.lthr),f=fitFile(sm),id=sm[0][0];
    const summary={kpi:$('kpi').innerHTML,zp:$('zp').innerHTML,zh:$('zh').innerHTML,laps:$('laps').innerHTML,note:$('power-note').textContent,points:sm.map(r=>[r[0],r[6],r[7],r[10],r[12]])};
    const old=await rideGet(id).catch(()=>null);
    await ridePut({id,summary,z2:old?.cooling?Climate.analyze(sm,cfg.ftp).z2:null,cooling:old?.cooling,fanSec:old?.fanSec,fname:f.name,name:'Virtual Ride'+(st.route?' · '+st.route.name:'')+(wo.segs.length?' · '+wo.name:''),t:s.t,km:s.km,ap:s.ap,np:s.np,tss:s.tss,hr:s.ahr,fit:await f.arrayBuffer(),up:old&&old.t===s.t?old.up:{}});
    curRide=id;try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
    $('svmsg').textContent='เก็บการปั่นนี้ไว้ในเครื่องแล้ว · ดูย้อนหลังได้ที่เมนู → ประวัติ';log('เก็บการปั่นในเครื่อง '+f.name)}
  catch(e){$('svmsg').textContent='เก็บในเครื่องไม่ได้ ('+e.message+') · กด SAVE FIT ไว้ก่อน';log('เก็บการปั่นไม่ได้: '+e.message)}}
async function markUp(k,v){if(curRide==null)return;try{const r=await rideGet(curRide);if(r){r.up=r.up||{};r.up[k]=v;await ridePut(r)}}catch(e){}}
const recFile=r=>new File([r.fit],r.fname,{type:'application/octet-stream'});
// Decode the little-endian FIT layout written by Virtual Ride, including developer fields.
function readRideReport(buffer){
  const d=new DataView(buffer),defs=[],points=[],laps=[];
  let p=d.getUint8(0),end=p+d.getUint32(4,true),ftp=0,bal=null;
  if(end>d.byteLength)throw Error('FIT incomplete');
  while(p<end){
    const h=d.getUint8(p++),id=h&15;
    if(h&64){
      p+=2;const kind=d.getUint16(p,true);p+=2;const fields=[];
      function readFields(dev){const n=d.getUint8(p++);for(let i=0;i<n;i++){fields.push([d.getUint8(p),d.getUint8(p+1),dev]);p+=3}}
      readFields(false);if(h&32)readFields(true);defs[id]={kind,fields};continue;
    }
    const {kind,fields}=defs[id],v={},extra={};
    for(const [key,size,dev] of fields){
      if(dev&&size===4){const x=d.getFloat32(p,true);extra[key]=Number.isFinite(x)?x:null}
      else if(size===1)v[key]=d.getUint8(p);else if(size===2)v[key]=d.getUint16(p,true);else if(size===4)v[key]=d.getUint32(p,true);
      p+=size;
    }
    if(kind===20)points.push({ext:VR.EXT.map((_,i)=>extra[i+2]??null),t:v[253],pw:v[7],hr:v[3]===255?null:v[3],a1:extra[1]<=5?extra[0]:null,bal:VR.readBal(v[30])});
    if(kind===19)laps.push(v);
    if(kind===18&&v[45]<65535)ftp=v[45];
    if(kind===18)bal=VR.readBal(v[37],true);
  }
  return {points,laps,ftp,bal};
}
async function showClimate(panel,samples,ftp,id,record){
  const data=Climate.analyze(samples,ftp);
  if(!data.points.some(p=>p.temp!=null||p.rh!=null))return;
  const current=record||await rideGet(id).catch(()=>null);
  if(panel.dataset.ride&&panel.dataset.ride!==String(id))return;
  ClimateUI.render(panel,data,ftp,current,async patch=>{
    const stored=await idb('rides','readwrite',store=>{
      const req=store.get(id);
      req.onsuccess=()=>{if(req.result)store.put(Object.assign(req.result,patch))};
      return req;
    });
    if(!stored)throw Error('Missing ride');
    if(current)Object.assign(current,patch);
  },async()=> (await rideAll()).filter(r=>r.id!==id&&r.cooling&&r.z2?.seconds));
}
function openRideReport(r){
  let climateRows,rideFtp;
  const box=document.createElement('dialog');box.className='ride-report';
  const escText=esc;
  let body='';
  try{
    const {points,laps,ftp,bal:ses}=readRideReport(r.fit),v=vtFit(points);
    rideFtp=ftp;
    climateRows=points.map(p=>{const row=[p.t];row[6]=p.pw;row[7]=p.hr;row[15]=p.ext;return row});
    const paired=points.filter(p=>p.hr>0),half=Math.floor(paired.length/2);
    const efficiency=a=>a.reduce((s,p)=>s+p.pw,0)/a.reduce((s,p)=>s+p.hr,0);
    const drift=half>=600?100*(1-efficiency(paired.slice(half))/efficiency(paired.slice(0,half))):NaN;
    const vals=[['เวลาปั่น',hms(r.t)],['ระยะทาง',r.km.toFixed(2)+' km'],['ความเร็วเฉลี่ย',(r.km*3600/r.t).toFixed(1)+' km/h'],['Power เฉลี่ย',rw(r.ap)],['พลังงานโดยประมาณ',rideKcal(points.reduce((s,p)=>s+p.pw,0))+' kcal'],['Pw:HR decoupling',Number.isFinite(drift)?drift.toFixed(1)+'%':'—'],['NP / TSS',rw(r.np)+' / '+Math.round(r.tss)],['α1 ที่ใช้ได้',v.n+' จุด']],lapBal=laps.some(l=>VR.readBal(l[34],true));
    if(ses)vals.push(['L / R',balTxt(ses)]);
    body='<div class="kpi">'+vals.map(([k,x])=>'<div><small>'+k+'</small><b>'+x+'</b></div>').join('')+'</div><h3>แต่ละ Lap</h3><table class="ltab"><tr><th>Lap</th><th>เวลา</th><th>วัตต์เฉลี่ย</th><th>HR</th><th>HR สูงสุด</th>'+(lapBal?'<th>L / R</th>':'')+'</tr>'+laps.map((l,i)=>'<tr><td>'+(i+1)+'</td><td>'+ms(l[8]/1000)+'</td><td>'+l[19]+'</td><td>'+(l[15]===255?'—':l[15])+'</td><td>'+(l[16]===255?'—':l[16])+'</td>'+(lapBal?'<td>'+balTxt(VR.readBal(l[34],true))+'</td>':'')+'</tr>').join('')+'</table>';
    if(ftp){const zones=Array(7).fill(0);for(const p of points){let i=VR.PZ.findIndex(limit=>p.pw<limit*ftp);zones[i<0?6:i]++}
      body+='<h3>เวลาในโซนกำลัง · FTP '+ftp+' W</h3><div class="zone-strip">'+zones.map((n,i)=>'<i style="flex:'+n+';background:'+C.pz[i]+'"></i>').join('')+'</div><p>'+zones.map((n,i)=>n?'Z'+(i+1)+' '+ms(n)+' · '+Math.round(n/points.length*100)+'%':'').filter(Boolean).join('　')+'</p>'}
    const threshold=(w,spans)=>v.ok&&spans&&w>=v.minW&&w<=v.maxW?rw(w):'—';
    body+='<h3>VT1 จาก DFA α1</h3><strong>'+threshold(v.vt1,v.spans1)+'</strong><p>'+escText(v.why||('α1 = 0.75 · R² '+v.fw.r2.toFixed(2)+' · VT2 โดยประมาณ '+threshold(v.vt2,v.spans2)))+'</p>';
    if(v.fw){body+='<div class="scat"><svg width="100%" height="100%"></svg></div>';requestAnimationFrame(()=>{if(box.open)drawVt(box.querySelector('.scat'),v)})}
  }catch(e){body='<p>'+hms(r.t)+' · '+r.km.toFixed(2)+' km · '+rw(r.ap)+' · อ่านรายละเอียด FIT ไม่สำเร็จ</p>'}
  box.innerHTML='<header><b>'+escText(r.name)+'</b><button>ปิด</button></header><small>'+new Date(r.id*1000).toLocaleString('th-TH')+'</small>'+body;
  if(climateRows){
    const panel=document.createElement('section');panel.hidden=true;
    box.append(panel);showClimate(panel,climateRows,rideFtp,r.id,r).catch(e=>log('Climate: '+e.message));
  }
  document.body.append(box);box.querySelector('button').onclick=()=>box.close();box.onclose=()=>box.remove();box.showModal();
}

async function listRides(){
  let all;try{all=await rideAll()}catch(e){$('hnote').textContent='เครื่องนี้เก็บข้อมูลในแอปไม่ได้ · ใช้ SAVE FIT แทน';return}
  all.sort((a,b)=>b.id-a.id);$('hcount').textContent=all.length?'('+all.length+')':'';
  const L=$('hlist');L.textContent='';
  if(!all.length){L.innerHTML='<p class="note">ยังไม่มีการปั่นที่บันทึกไว้</p>';return}
  for(const r of all){
    const it=document.createElement('div');it.className='it';
    const hd=document.createElement('div');hd.className='hd2';
    const b=document.createElement('b');b.textContent=new Date(r.id*1000).toLocaleString('th-TH',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
    const sp=document.createElement('span');sp.textContent=r.name+' · '+hms(r.t)+' · '+r.km.toFixed(1)+' km · '+Math.round(r.ap)+' W'+(r.np?' · NP '+Math.round(r.np):'')+(r.tss?' · TSS '+Math.round(r.tss):'')+(r.hr?' · '+Math.round(r.hr)+' bpm':'');
    const bs=document.createElement('span'),bi=document.createElement('span');
    const badges=()=>{bs.className='badge'+(r.up&&r.up.s?' ok':'');bs.textContent=r.up&&r.up.s?'STRAVA ✓':'STRAVA –';bi.className='badge'+(r.up&&r.up.i?' ok':'');bi.textContent=r.up&&r.up.i?'INTERVALS ✓':'INTERVALS –'};badges();
    hd.append(b,sp,bs,bi);
    const msg=document.createElement('div');msg.className='imsg';const say2=t=>{msg.textContent=t};
    const row=document.createElement('div');row.className='row';
    const mk=(t,fn,cls)=>{const x=document.createElement('button');x.textContent=t;if(cls)x.className=cls;x.addEventListener('click',fn);row.appendChild(x);return x};
    mk('ดูสรุป',()=>openRideReport(r));
    mk('SAVE FIT',()=>saveFile(recFile(r),say2));
    mk('SHARE',()=>shareFile(recFile(r),say2));
    const ub=mk('UPLOAD',async()=>{
      if(!up.toS&&!up.toI){say2('ยังไม่ได้เลือกที่อัปโหลดในแท็บบัญชี');return}
      ub.disabled=true;const f=recFile(r),out=[];r.up=r.up||{};
      if(up.toS&&!r.up.s){say2('กำลังส่งขึ้น Strava…');try{const x=await upStrava(f,r.name);r.up.s=x.id||true;out.push(x.dup?'Strava: มีอยู่แล้ว':'Strava: สำเร็จ')}catch(e){out.push('Strava: '+netErr(e))}}
      if(up.toI&&!r.up.i){say2('กำลังส่งขึ้น intervals.icu…');try{const x=await upIcu(f,r.name);r.up.i=x.id||true;out.push(x.dup?'intervals: มีอยู่แล้ว':'intervals: สำเร็จ')}catch(e){out.push('intervals: '+netErr(e))}}
      try{await ridePut(r)}catch(e){}
      ub.disabled=false;badges();say2(out.length?out.join(' · '):'อัปโหลดครบแล้ว')});
    mk('ลบ',async e=>{const x=e.currentTarget;
      if(!x.dataset.c){x.dataset.c=1;x.textContent='แตะอีกครั้งเพื่อลบถาวร';setTimeout(()=>{delete x.dataset.c;x.textContent='ลบ'},4000);return}
      try{await rideDel(r.id);VO2.remove('vr'+r.id)}catch(err){}listRides()},'dng');
    it.append(hd,row,msg);L.appendChild(it)}}

/* ---------- VO2max (vo2.js, log shared with Treadmill Control) ---------- */
const vo2kg=()=>VO2.cfg().kg||cfg.rider;
function vo2Add(id,name,pts){                     // pts: [sec, W, HR]
  return VO2.session({t:pts.map(p=>p[0]),w:pts.map(p=>p[1]),hr:pts.map(p=>p[2]||0)},{id:'vr'+id,sport:'bike',at:id*1000,kg:vo2kg(),src:'vr',name})}
function vo2Ride(){const sm=st.samples,x=vo2Add(sm[0][0],'Virtual Ride'+(st.route?' · '+st.route.name:''),sm.map(s=>[s[0],s[6],s[7]]));
  if(x.e&&!(st.demo&&!st.tDev))VO2.add(x.e);
  const l=x.e?VO2.line(x.e):{v:'–',t:x.why};$('vo2v').textContent=l.v;$('vo2t').textContent=l.t}
let vo2Old=false;
async function vo2Local(){                         // rides already saved on this device, once per visit
  if(vo2Old||(!VO2.cfg().kg&&up.ikey))return;vo2Old=true;try{const have=new Set(VO2.list().map(e=>e.id));
    for(const r of await rideAll()){if(have.has('vr'+r.id))continue;try{const x=vo2Add(r.id,r.name,readRideReport(r.fit).points.map(p=>[p.t,p.pw,p.hr]));if(x.e)VO2.add(x.e)}catch(e){}}}catch(e){}}
async function openProg(){await vo2Local();
  VO2.panel($('vo2p'),{kg:()=>cfg.rider,local:vo2Local,get:p=>jfetch('https://intervals.icu/api/v1/'+p,{headers:icuAuth()}),nokey:()=>up.ikey?null:'ใส่ API Key ของ intervals.icu ในแท็บบัญชีก่อน จึงจะดึงประวัติได้',
    pal:()=>eink()?{ink:'#000',dim:'#222',line:'#cfcfcf',bike:'#000',run:'#000',mono:true}:{ink:C.ink,dim:C.mute,line:C.grid,bike:C.pwr.c,run:C.thr}})}
$('tb-prog').addEventListener('click',openProg);
$('vo2go').addEventListener('click',()=>{$('modal').classList.remove('show');openDrawer('prog');openProg()});
$('vo2csv').addEventListener('click',()=>saveFile(new File([VO2.csv()],'vo2max_'+ymd(new Date())+'.csv',{type:'text/csv'}),t=>say(t)));

/* ---------- uploads + accounts ---------- */
const REDIR=location.origin+location.pathname;
let upDone={s:null,i:null},upBusy=false;
['sid','ssec','iid','ikey'].forEach(k=>{const el=$(k);el.value=up[k]||'';el.addEventListener('change',()=>{up[k]=el.value.trim();if(k==='sid'||k==='ssec')up.tok=null;saveUp();upStat()})});
['auto','toS','toI'].forEach(k=>{const el=$(k);el.checked=!!up[k];el.addEventListener('change',()=>{up[k]=el.checked;saveUp()})});
function upStat(){$('st-s').textContent=up.tok?'· connected'+(up.tok.name?' ('+up.tok.name+')':''):'· not connected';$('st-i').textContent=up.iid&&up.ikey?'· key set':'· no key'}
const note=t=>{$('upnote').textContent=t;log(t)};
function netErr(e){return /fetch|load failed|network/i.test(e.message)?'ติดต่อเซิร์ฟเวอร์ไม่ได้ (เน็ตหลุด หรือเซิร์ฟเวอร์ไม่ยอมให้เว็บเรียกตรง)':e.message}
async function jfetch(u,o){const r=await fetch(u,o);const j=await r.json().catch(()=>null);if(!r.ok)throw new Error((j&&(j.message||j.error))||('HTTP '+r.status));return j}
const icuAuth=()=>({Authorization:'Basic '+btoa('API_KEY:'+up.ikey)});
async function sToken(body){
  const r=await fetch('https://www.strava.com/oauth/token',{method:'POST',body:new URLSearchParams(Object.assign({client_id:up.sid,client_secret:up.ssec},body))});
  const j=await r.json().catch(()=>({}));if(!r.ok||!j.access_token)throw new Error(j.message||('HTTP '+r.status));
  const a=j.athlete;up.tok={a:j.access_token,r:j.refresh_token,e:j.expires_at,aid:a?a.id:(up.tok&&up.tok.aid),name:a?[a.firstname,a.lastname].filter(Boolean).join(' '):(up.tok&&up.tok.name)};saveUp();upStat()}
async function sAccess(){if(!up.tok)throw new Error('ยังไม่ได้เชื่อมต่อ Strava');if(up.tok.e*1000<Date.now()+120000)await sToken({grant_type:'refresh_token',refresh_token:up.tok.r});return up.tok.a}
$('sConn').addEventListener('click',()=>{if(!up.sid||!up.ssec){note('ใส่ Client ID และ Client Secret ก่อน');return}
  location.href='https://www.strava.com/oauth/authorize?'+new URLSearchParams({client_id:up.sid,response_type:'code',redirect_uri:REDIR,approval_prompt:'auto',scope:'read,read_all,activity:write'})});
$('sTest').addEventListener('click',async()=>{note('กำลังทดสอบ Strava…');try{const j=await jfetch('https://www.strava.com/api/v3/athlete',{headers:{Authorization:'Bearer '+(await sAccess())}});note('Strava ใช้ได้: '+[j.firstname,j.lastname].filter(Boolean).join(' '))}catch(e){note('Strava: '+netErr(e))}});
$('iTest').addEventListener('click',async()=>{note('กำลังทดสอบ intervals.icu…');try{const j=await jfetch('https://intervals.icu/api/v1/athlete/'+encodeURIComponent(up.iid),{headers:icuAuth()});note('intervals.icu ใช้ได้: '+(j.name||up.iid))}catch(e){note('intervals.icu: '+netErr(e))}});
$('iSync').addEventListener('click',async()=>{note('กำลังดึงค่าจาก intervals.icu…');
  try{const j=await jfetch('https://intervals.icu/api/v1/athlete/'+encodeURIComponent(up.iid),{headers:icuAuth()});
    const ss=(j.sportSettings||[]).find(s=>(s.types||[]).some(t=>/ride/i.test(t)))||{},got=[];
    if(ss.ftp){cfg.ftp=ss.ftp;got.push('FTP '+ss.ftp)}if(ss.lthr){cfg.lthr=ss.lthr;got.push('LTHR '+ss.lthr)}
    const wt=j.icu_weight||j.weight;if(wt){cfg.rider=+(+wt).toFixed(1);got.push('น้ำหนัก '+cfg.rider)}
    saveCfg();['rider','ftp','lthr'].forEach(k=>$(k).value=cfg[k]);drawWo();note(got.length?'อัปเดต '+got.join(' · '):'ไม่พบค่า FTP/LTHR/น้ำหนักใน intervals.icu')}
  catch(e){note('ดึงไม่ได้: '+netErr(e))}});
{const qs=new URLSearchParams(location.search);
  if(qs.has('code')||qs.has('error')){history.replaceState(null,'',REDIR);setTimeout(()=>openDrawer('acct'),50);
    if(!qs.has('code'))note('ยกเลิกการเชื่อมต่อ Strava');
    else if(!(qs.get('scope')||'').includes('activity:write'))note('ต้องติ๊กอนุญาต "Upload your activities" ด้วย · กดเชื่อมต่อใหม่');
    else sToken({code:qs.get('code'),grant_type:'authorization_code'}).then(()=>note('เชื่อมต่อ Strava แล้ว')).catch(e=>note('เชื่อม Strava ไม่สำเร็จ: '+netErr(e)))}}
async function upStrava(file,name){
  const t=await sAccess(),fd=new FormData();fd.append('file',file);fd.append('data_type','fit');fd.append('name',name);fd.append('external_id',file.name);
  let r=await fetch('https://www.strava.com/api/v3/uploads',{method:'POST',headers:{Authorization:'Bearer '+t},body:fd});
  let j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.message||('HTTP '+r.status));
  for(let i=0;i<40&&!j.activity_id;i++){
    if(j.error){const m=String(j.error).match(/activities\/(\d+)/);if(/duplicate/i.test(j.error))return{id:m&&m[1],dup:true};throw new Error(j.error)}
    await sleep(2000);r=await fetch('https://www.strava.com/api/v3/uploads/'+j.id,{headers:{Authorization:'Bearer '+t}});j=await r.json().catch(()=>({}))}
  if(!j.activity_id)return{pending:true};
  try{await fetch('https://www.strava.com/api/v3/activities/'+j.activity_id,{method:'PUT',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({sport_type:'VirtualRide'})})}catch(e){}
  return{id:j.activity_id}}
async function upIcu(file,name){
  if(!up.iid||!up.ikey)throw new Error('ยังไม่ได้ใส่ Athlete ID / API Key');
  const fd=new FormData();fd.append('file',file);
  const r=await fetch('https://intervals.icu/api/v1/athlete/'+encodeURIComponent(up.iid)+'/activities?name='+encodeURIComponent(name),{method:'POST',headers:icuAuth(),body:fd});
  const j=await r.json().catch(()=>null);if(!r.ok)throw new Error((j&&j.error)||('HTTP '+r.status));
  return{id:j&&j[0]&&j[0].id,dup:r.status===200}}
function upLine(k,html){let el=$('ups-'+k);if(!el){el=document.createElement('div');el.id='ups-'+k;$('ups').appendChild(el)}el.innerHTML=html}
async function uploadAll(){
  if(upBusy||!st.samples.length)return;
  const doS=up.toS&&!!up.tok,doI=up.toI&&!!(up.iid&&up.ikey);
  if(!doS&&!doI){upLine('x','ยังไม่ได้ตั้งค่าบัญชีสำหรับอัปโหลด · ไฟล์เก็บอยู่ในประวัติแล้ว (เมนู → บัญชี)');return}
  upBusy=true;$('upl').disabled=true;
  const f=fitFile(st.samples),name='Virtual Ride'+(st.route?' · '+st.route.name:'')+(wo.segs.length?' · '+wo.name:''),jobs=[];
  if(doS&&!upDone.s)jobs.push((async()=>{upLine('s','STRAVA · กำลังอัปโหลด…');
    try{const r=await upStrava(f,name);upDone.s=true;markUp('s',r.id||true);
      upLine('s',r.pending?'STRAVA · ส่งแล้ว กำลังประมวลผล':'STRAVA · '+(r.dup?'มีกิจกรรมนี้อยู่แล้ว':'อัปโหลดแล้ว')+(r.id?' · <a href="https://www.strava.com/activities/'+esc(r.id)+'" target="_blank" rel="noopener">เปิดดู</a>':''))}
    catch(e){upLine('s','STRAVA · ไม่สำเร็จ · '+esc(netErr(e))+' · ไฟล์ยังเก็บอยู่ในประวัติ')}})());
  if(doI&&!upDone.i)jobs.push((async()=>{upLine('i','INTERVALS · กำลังอัปโหลด…');
    try{const r=await upIcu(f,name);upDone.i=true;markUp('i',r.id||true);
      upLine('i','INTERVALS · '+(r.dup?'มีกิจกรรมนี้อยู่แล้ว':'อัปโหลดแล้ว')+(r.id?' · <a href="https://intervals.icu/activities/'+esc(r.id)+'" target="_blank" rel="noopener">เปิดดู</a>':''))}
    catch(e){upLine('i','INTERVALS · ไม่สำเร็จ · '+esc(netErr(e))+' · ไฟล์ยังเก็บอยู่ในประวัติ')}})());
  await Promise.all(jobs);upBusy=false;$('upl').disabled=false}
$('upl').addEventListener('click',uploadAll);

/* ---------- planned workouts ---------- */
function loadWorkout(ev){
  const segs=VR.flattenWorkout(ev.workout_doc,cfg.ftp);
  if(!segs.length){$('plnote').textContent='แผนนี้ไม่มีขั้นตอนที่ใช้ได้';return}
  Object.assign(wo,{ev,segs,total:segs.reduce((a,s)=>a+s.d,0),name:ev.name||'Workout',t:0,int:100,on:true,lastW:null,curI:-1,cap:VR.hrCapFrom((ev.description||'')+' '+(ev.name||''))});
  save('vr_wo',{ev});$('wo-int').textContent='100%';segMode();chips();pre();drawWo();
  $('plnote').textContent='โหลด "'+wo.name+'" แล้ว'+(wo.cap?' · HR cap '+wo.cap:'')+' · แผนจะเดินเมื่อกด START';log('โหลดแผน '+wo.name)}
function stopWorkout(){wo.on=false;wo.segs=[];wo.name='';del('vr_wo');release();segMode();chips();pre();say('เลิกใช้แผน · ปั่นอิสระ')}
$('plStop').addEventListener('click',e=>{if(!wo.segs.length){$('plnote').textContent='ยังไม่ได้โหลดแผน';return}const b=e.currentTarget;
  if(!b.dataset.c){b.dataset.c=1;b.textContent='แตะอีกครั้งเพื่อยืนยัน';setTimeout(()=>{delete b.dataset.c;b.textContent='เลิกใช้แผน'},4000);return}
  delete b.dataset.c;b.textContent='เลิกใช้แผน';stopWorkout()});
$('plGet').addEventListener('click',async()=>{
  if(!up.iid||!up.ikey){$('plnote').textContent='ใส่ Athlete ID และ API Key ในแท็บบัญชีก่อน';return}
  $('plnote').textContent='กำลังดึงแผน…';$('plans').textContent='';
  try{const a=new Date(),b=new Date(Date.now()+6*864e5);
    const j=await jfetch('https://intervals.icu/api/v1/athlete/'+encodeURIComponent(up.iid)+'/events?oldest='+ymd(a)+'&newest='+ymd(b)+'&category=WORKOUT&resolve=true',{headers:icuAuth()});
    const all=(j||[]).filter(e=>e.workout_doc&&e.workout_doc.steps&&e.workout_doc.steps.length);
    const rides=all.filter(e=>/ride/i.test(e.type||'')),list=rides.length?rides:all;
    list.sort((x,y)=>(x.start_date_local||'').localeCompare(y.start_date_local||''));
    if(!list.length){$('plnote').textContent='ไม่พบแผนที่มีขั้นตอนใน 7 วันนี้';return}
    $('plnote').textContent='แตะเพื่อโหลดแผน';
    list.forEach(ev=>{const bt=document.createElement('button');bt.className='pick';
      const d=new Date((ev.start_date_local||'').slice(0,10)+'T00:00:00');
      const s1=document.createElement('span');s1.textContent=ev.name||'Workout';
      const s2=document.createElement('small');s2.textContent=d.toLocaleDateString('th-TH',{weekday:'short',day:'numeric',month:'short'})+' · '+(ev.type||'')+(ev.moving_time?' · '+dur(ev.moving_time):'');
      bt.append(s1,s2);bt.addEventListener('click',()=>loadWorkout(ev));$('plans').appendChild(bt)})}
  catch(e){$('plnote').textContent='ดึงแผนไม่ได้: '+netErr(e)}});
$('wo-m').addEventListener('click',()=>{wo.int=Math.max(50,wo.int-5);$('wo-int').textContent=wo.int+'%';drawWo()});
$('wo-p').addEventListener('click',()=>{wo.int=Math.min(150,wo.int+5);$('wo-int').textContent=wo.int+'%';drawWo()});
$('wo-skip').addEventListener('click',()=>{const c=woAt(wo.t);if(c)wo.t=c.start+c.seg.d+0.01});
$('erg').addEventListener('change',e=>{wo.erg=e.target.checked;if(!wo.erg)release();chips()});
function segMode(){$('seg').classList.toggle('wo',!!(wo.segs.length));drawWo()}
function zcol(w){const r=w/cfg.ftp,z=C.wz;return r<0.55?z[0]:r<0.75?z[1]:r<0.9?z[2]:r<1.05?z[3]:r<1.2?z[4]:z[5]}
function drawWo(){
  if(!wo.segs.length)return;
  const {x,W,H,k}=fit($('cv-wo'));x.clearRect(0,0,W,H);
  const mx=Math.max(cfg.ftp*1.3,...wo.segs.map(s=>Math.max(s.a||0,s.b||0)))*wo.int/100;let t=0;
  x.strokeStyle=C.woFtp;x.lineWidth=k;x.setLineDash([3*k,3*k]);const fy=H-H*cfg.ftp/mx;x.beginPath();x.moveTo(0,fy);x.lineTo(W,fy);x.stroke();x.setLineDash([]);
  for(const s of wo.segs){const x0=W*t/wo.total,x1=W*(t+s.d)/wo.total;
    if(s.a==null){x.fillStyle=C.woFree;x.fillRect(x0,H*0.6,Math.max(1,x1-x0-k),H*0.4)}
    else{const ya=H-H*(s.a*wo.int/100)/mx,yb=H-H*(s.b*wo.int/100)/mx;x.fillStyle=zcol((s.a+s.b)/2*wo.int/100);
      x.beginPath();x.moveTo(x0,H);x.lineTo(x0,ya);x.lineTo(Math.max(x0+k,x1-k),yb);x.lineTo(Math.max(x0+k,x1-k),H);x.closePath();x.fill()}
    t+=s.d}
  const px=W*Math.min(1,wo.t/wo.total);x.fillStyle=C.woDone;x.fillRect(0,0,px,H);x.fillStyle=C.woCur;x.fillRect(px-k,0,(eink()?3:2)*k,H)}

/* ---------- canvas helpers ---------- */
function fit(cv){const r=cv.getBoundingClientRect(),k=window.devicePixelRatio||1,W=Math.max(1,Math.round(r.width*k)),H=Math.max(1,Math.round(r.height*k));
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}return{x:cv.getContext('2d'),W,H,k}}

/* live chart: PWR (3 s), TGT, HR, α1 — 2 → 10 min window */
function drawLive(){
  const {x,W,H,k}=fit($('cv-live'));x.clearRect(0,0,W,H);
  const N=Math.max(120,Math.min(600,st.samples.length)),sm=st.samples.slice(-N),L=8*k,R=38*k,T=30*k,B=20*k,PW=W-L-R,PH=H-T-B;
  x.font=(eink()?'600 ':'')+(11*k)+'px "IBM Plex Mono",monospace';x.textBaseline='alphabetic';x.setLineDash([]);
  const last=sm[sm.length-1]||[];
  const lg=[['PWR',last[6]!=null?last[6]+' W':'--',C.pwr],['TGT',last[11]!=null?last[11]+' W':'--',C.tgt],['HR',last[7]?last[7]+'':'--',C.hr],['α1',last[10]!=null?last[10].toFixed(2):'--',C.a1]];
  let lx=10*k;x.textAlign='left';
  for(const [n,v,sty] of lg){stroke(x,sty,k);x.beginPath();x.moveTo(lx,12*k);x.lineTo(lx+14*k,12*k);x.stroke();x.setLineDash([]);
    x.fillStyle=C.mute;x.fillText(n,lx+18*k,16*k);const w1=x.measureText(n+' ').width;x.fillStyle=C.ink;x.fillText(v,lx+18*k+w1,16*k);lx+=18*k+w1+x.measureText(v).width+18*k}
  x.strokeStyle=C.grid;x.lineWidth=k;x.beginPath();for(let i=0;i<=4;i++){const y=T+PH*i/4;x.moveTo(L,y);x.lineTo(L+PW,y)}for(let i=0;i<=N;i+=60){const xx=L+PW*i/(N-1);x.moveTo(xx,T);x.lineTo(xx,T+PH)}x.stroke();
  if(sm.length<2){x.fillStyle=C.dim;x.textAlign='center';x.fillText('NO DATA · กราฟจะขึ้นเมื่อเริ่มบันทึก',L+PW/2,T+PH/2);return}
  const X=i=>L+PW*(N-sm.length+i)/(N-1);
  let pm=cfg.ftp*1.3,hm=0,hl=999;for(const s of sm){pm=Math.max(pm,s[6]||0,s[11]||0);if(s[7]){hm=Math.max(hm,s[7]);hl=Math.min(hl,s[7])}}
  const hLo=Math.min(90,hl-5),hHi=Math.max(180,hm+5);
  const YP=v=>T+PH-PH*v/pm,YH=v=>T+PH-PH*(v-hLo)/(hHi-hLo),YA=v=>T+PH-PH*Math.min(1.6,Math.max(0,v))/1.6;
  x.setLineDash([4*k,4*k]);x.lineWidth=k;x.strokeStyle=C.ref;x.fillStyle=C.refTxt;x.textAlign='left';
  for(const v of [0.75,0.5]){x.beginPath();x.moveTo(L,YA(v));x.lineTo(L+PW,YA(v));x.stroke();x.fillText(v.toFixed(2),L+PW+4*k,YA(v)+4*k)}
  x.strokeStyle=C.ftp;x.beginPath();x.moveTo(L,YP(cfg.ftp));x.lineTo(L+PW,YP(cfg.ftp));x.stroke();x.fillStyle=C.ftpTxt;x.fillText('FTP',L+PW+4*k,YP(cfg.ftp)+4*k);
  x.setLineDash([]);
  const line=(idx,Y,sty,skip0)=>{x.beginPath();let on=false;sm.forEach((s,i)=>{const v=s[idx];if(v==null||(skip0&&v===0)){on=false;return}on?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v));on=true});stroke(x,sty,k);x.stroke();x.setLineDash([])};
  const ps=sm.map((s,i)=>{let a=0,n=0;for(let j=Math.max(0,i-2);j<=i;j++){a+=sm[j][6]||0;n++}return a/n});
  x.beginPath();ps.forEach((v,i)=>i?x.lineTo(X(i),YP(v)):x.moveTo(X(i),YP(v)));x.lineTo(X(ps.length-1),T+PH);x.lineTo(X(0),T+PH);x.closePath();x.fillStyle=C.pwrFill;x.fill();
  line(11,YP,C.tgt);
  x.beginPath();ps.forEach((v,i)=>i?x.lineTo(X(i),YP(v)):x.moveTo(X(i),YP(v)));stroke(x,C.pwr,k);x.stroke();x.setLineDash([]);
  line(7,YH,C.hr,true);line(10,YA,C.a1);
  x.fillStyle=C.dim;x.textAlign='left';x.fillText('−'+Math.round(N/60)+' min',L,H-5*k);x.textAlign='right';x.fillText('now',L+PW,H-5*k)}

/* ---------- map ---------- */
let map=null,tiles=null,mR=null,mD=null,mDot=null,mStart=null,mPts=null,follow=true,mLastD=-1,mapCache=null;
const TILES={dark:['https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png','© OpenStreetMap © CARTO',{subdomains:'abcd'}],
  street:['https://tile.openstreetmap.org/{z}/{x}/{y}.png','© OpenStreetMap',{}],
  sat:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}','Imagery © Esri',{}]};
function initMap(){
  if(!window.L)return;
  try{$('map').classList.remove('off');
    map=L.map('map',{zoomControl:true,attributionControl:true,preferCanvas:true}).setView([15.7,100.13],12);setTiles();
    map.on('dragstart',()=>{follow=false;$('follow').classList.add('show')});
    $('follow').addEventListener('click',()=>{follow=true;$('follow').classList.remove('show');if(st.route){const p=VR.at(st.route,st.phys.d);map.setView([p.lat,p.lon],Math.max(map.getZoom(),16),{animate:false})}});
    new ResizeObserver(()=>map.invalidateSize()).observe($('map'))}
  catch(e){map=null;$('map').classList.add('off');log('แผนที่ใช้ไม่ได้: '+e.message)}}
function setTiles(){if(!map)return;if(tiles)tiles.remove();const t=TILES[eink()&&cfg.mapst==='dark'?'street':cfg.mapst]||TILES.dark;tiles=L.tileLayer(t[0],Object.assign({maxZoom:19,attribution:t[1]},t[2])).addTo(map)}
function mapRoute(r){
  if(!map)return;
  [mR,mD,mDot,mStart].forEach(l=>l&&l.remove());
  const n=r.lat.length,stp=Math.max(1,Math.floor(n/3000));mPts=[];
  for(let i=0;i<n;i+=stp)mPts.push([r.lat[i],r.lon[i],r.cum[i]]);
  if(mPts[mPts.length-1][2]!==r.total)mPts.push([r.lat[n-1],r.lon[n-1],r.total]);
  const ll=mPts.map(p=>[p[0],p[1]]);
  mR=L.polyline(ll,C.route).addTo(map);
  mD=L.polyline([],C.done).addTo(map);
  mStart=L.circleMarker(ll[0],Object.assign({radius:5,weight:2,fillOpacity:1},C.start)).addTo(map);
  mDot=L.circleMarker(ll[0],Object.assign({radius:8,weight:3,fillOpacity:1},C.dot)).addTo(map);
  map.invalidateSize();map.fitBounds(mR.getBounds(),{padding:[20,20],animate:false});mLastD=-1}
function updateMap(){
  if(!map||!mPts||!st.route)return;
  const d=st.phys.d;if(Math.abs(d-mLastD)<0.5)return;mLastD=d;
  const p=VR.at(st.route,d),cur=[p.lat,p.lon];mDot.setLatLng(cur);
  let lo=0,hi=mPts.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(mPts[m][2]<=d)lo=m;else hi=m}
  const done=[];for(let i=0;i<=lo;i++)done.push([mPts[i][0],mPts[i][1]]);done.push(cur);mD.setLatLngs(done);
  if(follow&&st.running)map.panTo(cur,eink()?{animate:false}:{animate:true,duration:0.45})}
function drawMapFallback(){
  const {x,W,H,k}=fit($('cv-map'));x.clearRect(0,0,W,H);const r=st.route;if(!r||map)return;
  if(!mapCache||mapCache.W!==W||mapCache.H!==H){
    const c=Math.cos(r.lat[0]*Math.PI/180),n=r.lat.length,stp=Math.max(1,Math.floor(n/1500));
    let a=1e9,b=-1e9,cc=1e9,dd=-1e9;for(let i=0;i<n;i++){const px=r.lon[i]*c,py=r.lat[i];a=Math.min(a,px);b=Math.max(b,px);cc=Math.min(cc,py);dd=Math.max(dd,py)}
    const pad=18*k,s=Math.min((W-2*pad)/((b-a)||1e-6),(H-2*pad)/((dd-cc)||1e-6)),ox=(W-(b-a)*s)/2,oy=(H-(dd-cc)*s)/2;
    const P=(la,lo)=>[ox+(lo*c-a)*s,oy+(dd-la)*s],pts=[];for(let i=0;i<n;i+=stp)pts.push([P(r.lat[i],r.lon[i]),r.cum[i]]);pts.push([P(r.lat[n-1],r.lon[n-1]),r.total]);
    mapCache={W,H,P,pts}}
  const {P,pts}=mapCache;x.lineJoin=x.lineCap='round';
  x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0][0],p[0][1]):x.moveTo(p[0][0],p[0][1]));x.strokeStyle=C.fbRoute;x.lineWidth=3*k;x.stroke();
  const cp=VR.at(r,st.phys.d),q2=P(cp.lat,cp.lon);x.fillStyle=C.fbDot;x.beginPath();x.arc(q2[0],q2[1],6*k,0,7);x.fill()}
function drawAhead(){
  const el=$('ahead');if(!st.route){el.classList.remove('show');return}el.classList.add('show');
  const g=VR.gradeAhead(st.route,st.phys.d,1000,10,cfg.loop),col=v=>{const a=C.ahead;return v==null?'transparent':v<-0.02?a[0]:v<0.02?a[1]:v<0.04?a[2]:v<0.07?a[3]:a[4]};
  const cells=$('ah-cells');if(cells.children.length!==10)cells.innerHTML='<i></i>'.repeat(10);
  g.forEach((v,i)=>{cells.children[i].style.background=col(v);cells.children[i].title=v==null?'':(v*100).toFixed(1)+'%'});
  let mx=-1,mi=-1;g.forEach((v,i)=>{if(v!=null&&v>mx){mx=v;mi=i}});
  $('ah-txt').textContent=mx>=0.03?'MAX '+(mx*100).toFixed(1)+'% · IN '+(mi*100)+' m':mx>-1?'MAX '+(mx*100).toFixed(1)+'%':'END'}
function drawAll(){if(Tiles.on)return;drawLive();if(map)updateMap();else drawMapFallback();drawAhead()}
new ResizeObserver(()=>{mapCache=null;drawAll();drawWo()}).observe($('cv-live'));

/* ---------- render (2 Hz) ---------- */
let gscale=0;
let rt=0;
function render(){
  rt++;if(eink()&&rt%2)return;const heavy=!eink()||rt%10===0;
  const p3=st.pw.length?st.pw.reduce((a,b)=>a+b,0)/st.pw.length:0,sm=st.samples,n=sm.length;
  const pw=$('m-pw');pw.textContent=Math.round(p3);$('m-pwi').textContent=Math.round(st.power)+' W';$('m-ftp').textContent=Math.round(p3/cfg.ftp*100)+'%';
  /* target + gauge */
  const tg=st.tgt;pw.className='';
  if(tg!=null){$('m-tgt').textContent=Math.round(tg)+' W';
    if(st.running&&!st.auto){const dv=p3/tg-1;pw.className=Math.abs(dv)<=0.05?'on':dv<0?'lo':'hi';$('m-dev').textContent=(dv>=0?'+':'')+Math.round(dv*100)+'%'}else $('m-dev').textContent='—'}
  else{$('m-tgt').textContent='—';$('m-dev').textContent='—'}
  const want=Math.ceil(Math.max(cfg.ftp*1.5,(tg||0)*1.4,p3*1.1)/50)*50;if(Math.abs(want-gscale)>=50||!gscale)gscale=want;
  const pc=v=>Math.min(100,v/gscale*100);$('g-mk').style.left=pc(p3)+'%';$('g-fill').style.width=pc(p3)+'%';
  const band=$('g-band');if(tg!=null){band.style.display='block';band.style.left=pc(tg*0.95)+'%';band.style.width=(pc(tg*1.05)-pc(tg*0.95))+'%'}else band.style.display='none';
  const scKey=gscale+':'+cfg.ftp;if($('g-sc').dataset.k!==scKey){$('g-sc').dataset.k=scKey;$('g-sc').innerHTML=[0,cfg.ftp,gscale].map((v,i)=>'<span class="sc" style="left:'+pc(v)+'%;'+(i===0?'transform:none':i===2?'transform:translateX(-100%)':'')+'">'+(i===1?'FTP '+v:v)+'</span>').join('')}
  /* stats */
  let sp=0;for(let i=0;i<n;i++)sp+=sm[i][6];
  $('ride-kcal').textContent=rideKcal(sp)+' kcal';
  const npv=n>=30?VR.np(sm):null;$('m-avg').textContent=n?Math.round(sp/n)+' W':'—';$('m-np').textContent=npv?Math.round(npv)+' W':'—';
  const ifv=npv?npv/cfg.ftp:0;$('m-tss').textContent=npv?Math.round(n*npv*ifv/(cfg.ftp*3600)*100):0;$('m-if').textContent='IF '+ifv.toFixed(2);
  $('m-spd').textContent=(st.phys.v*3.6).toFixed(1);$('m-dist').textContent=(st.phys.odo/1000).toFixed(2);
  $('m-time').textContent=hms(n);
  const el=st.startWall?(Date.now()-st.startWall-st.pausedMs-(st.pauseAt?Date.now()-st.pauseAt:0))/1000:0;$('m-el').textContent='elapsed '+hms(el);$('clock').textContent=hms(st.startWall?(Date.now()-st.startWall)/1000:0);
  $('m-grade').textContent=(st.g*100).toFixed(1)+'%';
  if(st.route){const e=VR.at(st.route,st.phys.d).ele;$('m-ele').textContent=Math.round(e)+' m · left '+((st.route.total-st.phys.d)/1000).toFixed(1)+' km';$('m-dtot').textContent='km · route '+(st.route.total/1000).toFixed(1)}
  else{$('m-ele').textContent=st.noRoute?'flat':'— m';$('m-dtot').textContent='km'}
  $('m-hr').textContent=st.hr?Math.round(st.hr):'--';
  const cap=hrCap();$('m-hrs').textContent=st.hr?Math.round(st.hr/cfg.lthr*100)+'% LTHR'+(cap?' · cap '+cap:''):(cap?'cap '+cap:'bpm');
  $('m-cad').textContent=st.cad!=null?Math.round(st.cad):'--';
  /* pedal balance over the last 10 s; the row shows only when the meter sends it */
  const lr=$('lr');lr.hidden=st.bal==null&&!(n&&sm[n-1][13]!=null);
  if(!lr.hidden){const b=VR.balance(sm.slice(-10))||(st.bal!=null?{p:st.bal,left:st.balL}:null);
    if(b){$('lr-l').textContent=(b.left?'L ':'')+Math.round(b.p);$('lr-r').textContent=(100-Math.round(b.p))+(b.left?' R':'');$('lr-m').style.left=b.p+'%'}
    const ra=heavy&&n%5===0||!$('lr-a').textContent?VR.balance(sm):0;if(ra!==0)$('lr-a').textContent=ra?'AVG '+balTxt(ra):'AVG —'}
  $('m-a1').textContent=st.a1!=null?st.a1.toFixed(2):'--';
  $('m-a1q').textContent=st.hrStrap?(st.a1!=null?'artifact '+st.art.toFixed(1)+'%'+(st.art>5?' · ไม่น่าเชื่อถือ':''):'RR '+(st.a1n||0)+'/60'):'ต้องใช้สายคาดอก';
  /* rec chip */
  const rc=$('c-rec');rc.className='chip rec'+(st.running?' show':'')+(st.auto?' auto':'');rc.textContent=st.auto?'AUTO-PAUSE':'REC';
  /* segment row */
  const li=st.laps.length,ls=st.laps[li-1]||0,lap=sm.slice(ls),lapAvg=a=>{let s=0,c=0;for(const x of a)if(x){s+=x;c++}return c?s/c:null};
  if(wo.segs.length){
    const c=woAt(wo.t);$('seg-k').textContent='PLAN · LAP '+li+(wo.int!==100?' · '+wo.int+'%':'');$('seg-title').textContent=wo.name+(wo.on?'':' · จบแล้ว');
    if(c){const nx=wo.segs[c.i+1],seg=sm.slice(wo.segIdx);
      $('seg-sub').textContent='STEP '+(c.i+1)+'/'+wo.segs.length+(c.seg.t?' · '+c.seg.t:'')+(c.seg.a==null?' · ไม่มีเป้าวัตต์ · ปั่นตาม HR/RPE':'');
      $('seg-tgt').textContent=st.tgt!=null?Math.round(st.tgt)+' W':'—';$('seg-lk').textContent='REMAIN';$('seg-left').textContent=ms(c.left);$('seg-left').classList.toggle('hot',c.left<=5&&!!nx);
      $('seg-aw').textContent=r0(lapAvg(seg.map(s=>s[6])));$('seg-ah').textContent=r0(lapAvg(seg.map(s=>s[7])));
      $('seg-nk').textContent='NEXT';$('seg-next').textContent=nx?(nx.a!=null?Math.round((nx.a+nx.b)/2*wo.int/100)+' W':'FREE')+' · '+ms(nx.d):'END'}
    else{$('seg-sub').textContent='ครบทุกช่วงแล้ว';$('seg-tgt').textContent='—';$('seg-left').textContent='0:00';$('seg-next').textContent='—'}
    if(heavy)drawWo()}
  else{$('seg-k').textContent='LAP '+li;$('seg-title').textContent=st.running||n?'ปั่นอิสระ':'พร้อม';$('seg-sub').textContent=st.ctl&&cfg.sim&&st.route?'Sim '+cfg.diff+'% · Crr '+cfg.crr+' · CdA '+cfg.cda:'กด LAP เพื่อแบ่งช่วง';
    $('seg-lk').textContent='LAP TIME';$('seg-left').textContent=ms(lap.length);$('seg-left').classList.remove('hot');
    $('seg-aw').textContent=r0(lapAvg(lap.map(s=>s[6])));$('seg-ah').textContent=r0(lapAvg(lap.map(s=>s[7])));
    $('seg-nk').textContent='LAP DIST';$('seg-next').textContent=lap.length?((lap[lap.length-1][4]-lap[0][4])/1000).toFixed(2):'0.00'}
  Tiles.draw();if(heavy)drawAll();if(drawerTab==='diag'&&$('drawer').classList.contains('show'))renderDiag()}
setInterval(render,500);

/* ---------- diagnostics ---------- */
function age(t){if(!t)return '—';const s=(Date.now()-t)/1000;return s<1?'<1 s':s<60?Math.round(s)+' s':Math.round(s/60)+' min'}
function renderDiag(){
  const c=(ok,t)=>'<span class="'+(ok===true?'ok':ok===false?'bad':'warn')+'">'+esc(t)+'</span>';
  const tr=dg.tPk.length/5,hr=dg.hPk.length/5,rr=dg.rrPk.length*12;
  const rows=[
    ['Web Bluetooth',navigator.bluetooth?c(true,'พร้อม'):c(false,'ไม่รองรับ — ใช้ Bluefy')],
    ['Power source',st.tDev?c(!!st.tMode,(st.tDev.name||'?')+' · '+(st.tKind==='power'?'Power Meter':'Smart Trainer')+' · '+(st.tMode||'กำลังต่อ')):st.demo?c(null,'DEMO'):c(false,'ยังไม่ได้เชื่อมต่อ')],
    ['Power data',st.tDev?c(tr>=1,tr.toFixed(1)+' pkt/s · power '+Math.round(st.power)+' W · '+age(st.pT)):'—'],
    ['Power meter ส่ง',dg.cpm?esc(['วัตต์'].concat(VR.cpmFields(dg.cpm.f)).join(' · '))+(dg.cpm.f&1?'':' · '+c(null,'ไม่มี L/R balance'))+'<br><small>'+hex(dg.cpm.v)+'</small>':'—'],
    ['แบต power meter',st.batt!=null?c(st.batt>20,st.batt+'%'):'—'],
    ['Service ในมิเตอร์',dg.pm?esc(dg.pm.svc.join(' · ')||'—'):'—'],
    ['Control point',st.ctl?c(true,'มี'):st.tDev?c(false,'ไม่มี (ERG/Sim ใช้ไม่ได้)'):'—'],
    ['Last command',dg.cmd?(OPN[dg.cmd.op]||dg.cmd.op)+' · '+age(dg.cmd.t)+' ago':'—'],
    ['Trainer reply',dg.cp?c(dg.cp.ok,(OPN[dg.cp.op]||dg.cp.op)+': '+dg.cp.text+' · '+age(dg.cp.t)+' ago'):'—'],
    ['Mode',dg.erg!=null?'ERG '+dg.erg+' W':dg.simG!=null?'SIM '+dg.simG.toFixed(1)+'%':'—'],
    ['HR strap',st.hDev?c(st.hrStrap,(st.hDev.name||'?')+' · '+hr.toFixed(1)+' pkt/s · '+(st.hr||'--')+' bpm'):c(null,'ยังไม่ได้เชื่อมต่อ')],
    ['RR intervals',st.hDev?c(rr>0,rr>0?Math.round(rr)+'/min · artifact '+st.art.toFixed(1)+'% · window '+(st.a1n||0):'ไม่ได้รับ RR (α1 ใช้ไม่ได้)'):'—'],
    ['Wake lock',navigator.wakeLock?(dg.wake?c(true,'จอเปิดค้าง'):c(st.running?false:null,st.running?'ไม่ได้ล็อก · ปิด Auto-Lock เอง':'จะล็อกเมื่อกด START')):c(null,'ไม่รองรับ · ปิด Auto-Lock ใน iPad เอง')],
    ['Recording',st.samples.length+' s · '+st.laps.length+' laps · backup '+age(st.lastBak)+' ago'],
    ['Strava',up.tok?c(true,'token หมดอายุ '+new Date(up.tok.e*1000).toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'})+' (ต่ออายุเอง)'):c(null,'ยังไม่ได้เชื่อมต่อ')],
    ['intervals.icu',up.iid&&up.ikey?c(true,up.iid):c(null,'ยังไม่ได้ใส่คีย์')],
    ['Route',st.route?st.route.name+' · '+(st.route.total/1000).toFixed(1)+' km':st.noRoute?'ไม่ใช้เส้นทาง':'—'],
    ['Plan',wo.segs.length?wo.name+' · '+wo.segs.length+' steps · '+dur(wo.total):'—']];
  $('dgt').innerHTML=rows.map(r=>'<tr><td>'+r[0]+'</td><td>'+r[1]+'</td></tr>').join('');
  $('dglog').textContent=LOG.slice(-120).join('\n')}
$('dgCopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(LOG.join('\n'));say('คัดลอก log แล้ว')}catch(e){say('คัดลอกไม่ได้')}});

/* ---------- screen lock ---------- */
let holdT=0;
$('lockBtn').addEventListener('click',()=>{$('lock').classList.add('show');say('ล็อกจอแล้ว · กดค้างที่มุมขวาล่างเพื่อปลดล็อก',2000)});
const unl=$('unl');
unl.addEventListener('pointerdown',e=>{e.preventDefault();unl.classList.add('hold');holdT=setTimeout(()=>{$('lock').classList.remove('show');unl.classList.remove('hold')},1200)});
['pointerup','pointerleave','pointercancel'].forEach(ev=>unl.addEventListener(ev,()=>{clearTimeout(holdT);unl.classList.remove('hold')}));

/* ---------- init ---------- */
initMap();applyTheme();upStat();chips();segMode();
(async()=>{const rid=load('vr_rt',null);
  if(rid==='none')setNoRoute();
  else if(rid){try{const r=await routeGet(rid);if(r)setRoute(parseGPX(r.gpx,r.name),r.id)}catch(e){}}
  else{const g0=load('vr_gpx',null);if(g0&&g0.t){try{await addRoute(g0.t,g0.n||'route.gpx','gpx');del('vr_gpx')}catch(e){}}}
  pre()})();
{const s=load('vr_wo',null);if(s&&s.ev)try{loadWorkout(s.ev)}catch(e){}}
pre();render();log('เปิดแอป · '+(navigator.bluetooth?'Bluetooth พร้อม':'ไม่มี Web Bluetooth'));
if(!/[?&]demo\b/.test(location.search)&&!st.route&&!st.noRoute&&!load('vr_rt',null)&&!load('vr_gpx',null))setTimeout(()=>{if(!st.route&&!st.noRoute)openDrawer('route')},400);
/* the plan as the 3D view shows it: which step, what is asked now, what comes next */
const segW=g=>{if(!g||g.a==null)return'ตาม HR / RPE';const a=Math.round(g.a*wo.int/100),b=Math.round(g.b*wo.int/100);return a===b?a+' W':a+' → '+b+' W'};
const segN=g=>g.t||(g.a!=null?Math.round((g.a+g.b)/2/cfg.ftp*100)+'% FTP':'ปั่นอิสระ');
function planNow(){if(!wo.segs.length)return null;const c=woAt(wo.t),n=wo.segs.length;if(!c)return{done:true,n,name:wo.name};const x=wo.segs[c.i+1];
  return{i:c.i,n,f:c.f,name:wo.name,step:segN(c.seg),left:c.left,time:ms(c.left),w:c.seg.a!=null?Math.round((c.seg.a+(c.seg.b-c.seg.a)*c.f)*wo.int/100)+' W':'ตาม HR',next:x?{step:segN(x),w:segW(x),time:ms(x.d)}:null}}
Tiles.init({st,wo,cfg,say,plan:planNow,cap:hrCap,pal:()=>C,flags:()=>dg.cpm&&dg.cpm.f,load:()=>load('vr_tiles',null),save:v=>save('vr_tiles',v),back:()=>{mapCache=null;if(map)map.invalidateSize();drawAll()}});
if(window.View3D)View3D.init({st,wo,cfg,say,log,eink,plan:planNow});
/* test hook (only with ?vrtest) */
if(/vrtest/.test(location.search))window.vrTest={st,wo,cfg,newLap,loadWorkout,setNoRoute,hr(h,rr){const b=[0x10,h];rr.forEach(v=>{const u=Math.round(v*1.024);b.push(u&255,u>>8)});onHR({target:{value:new DataView(new Uint8Array(b).buffer)}})}};
}
