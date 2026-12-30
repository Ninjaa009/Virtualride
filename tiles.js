/* Virtual Ride — tiles view: pages of big numbers in the manner of a bike computer.
   Every page is one list in order of importance. − and + show fewer or more of it, so the numbers grow or shrink and nothing is lost.
   EDIT (or a long press) turns on: drag to reorder, tap to swap, × to take off. Reads ride state only; app.js calls draw() twice a second. */
const Tiles=(function(){
const has=(b,f)=>f!=null&&!!(f>>b&1);
const hms=s=>{s=Math.max(0,Math.round(s));const p=n=>String(n).padStart(2,'0');return Math.floor(s/3600)+':'+p(Math.floor(s%3600/60))+':'+p(s%60)};
const ms=s=>{s=Math.max(0,Math.round(s));return s>=3600?hms(s):Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const n0=v=>v==null||!isFinite(v)?null:Math.round(v),fx=(v,d)=>v==null||!isFinite(v)?null:v.toFixed(d);
const mean=(a,i,nz)=>{let s=0,n=0;for(const x of a)if(x[i]!=null&&(!nz||x[i])){s+=x[i];n++}return n?s/n:null};
const top=(a,i)=>{let m=null;for(const x of a)if(x[i]!=null&&(m==null||x[i]>m))m=x[i];return m};
const extMean=(a,i)=>{let s=0,n=0;for(const x of a)if(x[15]&&x[15][i]!=null){s+=x[15][i];n++}return n?s/n:null};
const E=k=>VR.EXT.findIndex(e=>e[0]===k);
const split=b=>b?Math.round(b.p)+'/'+(100-Math.round(b.p)):null,side=b=>b?b.left?'ซ้าย / ขวา':'มิเตอร์ไม่บอกว่าข้างไหน':null;
const zone=(v,lim,ref)=>{let i=0;while(i<lim.length&&v>=lim[i]*ref)i++;return i};
/* why a pedal number is missing: bit = its flag in the power packet */
const why=(c,b)=>c.st.tKind==='trainer'?'ต้องต่อ power meter':c.flags==null?'รอ power meter':has(b,c.flags)?'รอค่าจากมิเตอร์':'มิเตอร์ไม่ส่งค่านี้';
const pm=(k,b,d)=>c=>{const v=c.st.pm[k];return[fx(v,d||0),v==null?why(c,b):'เฉลี่ย '+(fx(c.memo('x'+k,()=>extMean(c.sm,E(k))),d||0)||'—')]};
const leg=left=>c=>{const b=c.bal(),v=b&&c.p3*(left?b.p:100-b.p)/100;return[n0(b?v:null),b?b.left?(left?Math.round(b.p):100-Math.round(b.p))+'%':side(b):why(c,0)]};
const bst=s=>c=>[n0(c.memo('b'+s,()=>VR.best(c.sm,s))),'สูงสุดของรอบนี้'];

/* id: [group, short name on the tile, unit, name in the list, widest text, read(c) → [value, small line, look]] */
const M={
  pw3:['pw','PWR 3 s','W','วัตต์ เฉลี่ย 3 วินาที',3,c=>[n0(c.p3),Math.round(c.p3/c.cfg.ftp*100)+'% FTP'+(c.st.tgt!=null?' · เป้า '+Math.round(c.st.tgt):''),{cls:c.live&&c.st.tgt?Math.abs(c.p3/c.st.tgt-1)<=.05?'on':c.p3<c.st.tgt?'lo':'hi':'pw',z:[zone(c.p3,VR.PZ,c.cfg.ftp),7]}]],
  pw:['pw','PWR','W','วัตต์ ขณะนี้',3,c=>[n0(c.st.power),'ขณะนี้',{cls:'pw'}]],
  pw10:['pw','PWR 10 s','W','วัตต์ เฉลี่ย 10 วินาที',3,c=>[n0(mean(c.sm.slice(-10),6)),'',{cls:'pw'}]],
  pw30:['pw','PWR 30 s','W','วัตต์ เฉลี่ย 30 วินาที',3,c=>[n0(mean(c.sm.slice(-30),6)),'',{cls:'pw'}]],
  pftp:['pw','% FTP','%','% FTP',3,c=>[n0(c.p3/c.cfg.ftp*100),'FTP '+c.cfg.ftp+' W']],
  pz:['pw','POWER ZONE','','โซนกำลัง',2,c=>{const z=zone(c.p3,VR.PZ,c.cfg.ftp);return['Z'+(z+1),Math.round(c.p3/c.cfg.ftp*100)+'% FTP',{z:[z,7]}]}],
  wkg:['pw','W/KG','W/kg','วัตต์ต่อน้ำหนักตัว',4,c=>[fx(c.p3/c.cfg.rider,2),'น้ำหนัก '+c.cfg.rider+' kg']],
  avg:['pw','AVG PWR','W','วัตต์เฉลี่ยทั้งรอบ',3,c=>[n0(c.ap()),'']],
  np:['pw','NP','W','Normalized Power',3,c=>[n0(c.np()),c.n<30?'ต้องปั่นครบ 30 วินาที':'']],
  max:['pw','MAX PWR','W','วัตต์สูงสุด',4,c=>[n0(c.memo('max',()=>top(c.sm,6))),'']],
  if:['pw','IF','','Intensity Factor',4,c=>[fx(c.np()&&c.np()/c.cfg.ftp,2),'NP ÷ FTP']],
  tss:['pw','TSS','','Training Stress Score',3,c=>[n0(c.np()?c.n*(c.np()/c.cfg.ftp)**2/36:0),'']],
  vi:['pw','VI','','Variability Index (NP ÷ เฉลี่ย)',4,c=>[fx(c.np()&&c.ap()?c.np()/c.ap():null,2),'NP ÷ เฉลี่ย']],
  kcal:['pw','KCAL','kcal','แคลอรี่ ประมาณจากวัตต์',4,c=>[n0(c.joules()/(4184*.24)),'ประมาณจากวัตต์']],
  kj:['pw','WORK','kJ','งานรวมจากวัตต์',4,c=>[n0(c.joules()/1000),'']],
  b5:['pw','BEST 5 s','W','ดีที่สุด 5 วินาที',4,bst(5)],b60:['pw','BEST 1 m','W','ดีที่สุด 1 นาที',3,bst(60)],
  b300:['pw','BEST 5 m','W','ดีที่สุด 5 นาที',3,bst(300)],b1200:['pw','BEST 20 m','W','ดีที่สุด 20 นาที',3,bst(1200)],

  cad:['pd','CAD','rpm','รอบขา',3,c=>[n0(c.st.cad),'เฉลี่ย '+(n0(c.memo('ac',()=>mean(c.sm,8,true)))||'—'),{cls:'cad'}]],
  acad:['pd','AVG CAD','rpm','รอบขาเฉลี่ย ไม่นับตอนหยุด',3,c=>[n0(c.memo('ac',()=>mean(c.sm,8,true))),'',{cls:'cad'}]],
  bal:['pd','L/R','%','สมดุลซ้าย/ขวา 10 วินาที',5,c=>[split(c.bal()),side(c.bal())||why(c,0),{lr:c.bal()&&c.bal().p}]],
  abal:['pd','AVG L/R','%','สมดุลซ้าย/ขวา เฉลี่ยทั้งรอบ',5,c=>{const b=c.memo('ab',()=>VR.balance(c.sm));return[split(b),side(b)||why(c,0),{lr:b&&b.p}]}],
  lw:['pd','LEFT','W','วัตต์ขาซ้าย',3,leg(true)],rw:['pd','RIGHT','W','วัตต์ขาขวา',3,leg(false)],
  tq:['pd','TORQUE','Nm','แรงบิดเฉลี่ยต่อรอบขา',4,c=>{const m=c.st.power>0?c.st.pm.tq:null,v=m!=null?m:c.st.power>0&&c.st.cad>0?c.st.power/(c.st.cad*Math.PI/30):null;return[fx(v,1),m!=null?'จากมิเตอร์':'คำนวณจากวัตต์ + รอบขา']}],
  fmax:['pd','MAX FORCE','N','แรงกดสูงสุดในรอบขา',4,pm('fmax',6)],fmin:['pd','MIN FORCE','N','แรงกดต่ำสุดในรอบขา',4,pm('fmin',6)],
  tmax:['pd','MAX TORQUE','Nm','แรงบิดสูงสุดในรอบขา',4,pm('tmax',7,1)],tmin:['pd','MIN TORQUE','Nm','แรงบิดต่ำสุดในรอบขา',4,pm('tmin',7,1)],
  amax:['pd','MAX ANGLE','°','มุมขาจานที่ออกแรงมากสุด',3,pm('amax',8)],amin:['pd','MIN ANGLE','°','มุมขาจานที่ออกแรงน้อยสุด',3,pm('amin',8)],
  tds:['pd','TOP DEAD SPOT','°','มุม dead spot บน',3,pm('tds',9)],bds:['pd','BOTTOM DEAD SPOT','°','มุม dead spot ล่าง',3,pm('bds',10)],
  mkj:['pd','METER ENERGY','kJ','พลังงานที่มิเตอร์นับเอง',4,c=>[n0(c.st.pm.kj),c.st.pm.kj==null?why(c,11):'ค่าสะสมในมิเตอร์']],
  batt:['pd','PM BATTERY','%','แบตเตอรี่ power meter',3,c=>[n0(c.st.batt),c.st.batt==null?c.st.tKind==='power'?'มิเตอร์ไม่บอกแบต':'รอ power meter':c.st.batt<=20?'ใกล้หมด':'']],

  hr:['hr','HR','bpm','หัวใจ',3,c=>[n0(c.st.hr),c.st.hr?Math.round(c.st.hr/c.cfg.lthr*100)+'% LTHR'+(c.cap?' · cap '+c.cap:''):'ต่อสายคาดอก',{cls:'hr',alarm:c.cap&&c.st.hr>c.cap,z:c.st.hr?[zone(c.st.hr,VR.HZ,c.cfg.lthr),5]:null}]],
  phr:['hr','% LTHR','%','% LTHR',3,c=>[n0(c.st.hr&&c.st.hr/c.cfg.lthr*100),'LTHR '+c.cfg.lthr,{cls:'hr'}]],
  ahr:['hr','AVG HR','bpm','หัวใจเฉลี่ย',3,c=>[n0(c.memo('ah',()=>mean(c.sm,7))),'',{cls:'hr'}]],
  mhr:['hr','MAX HR','bpm','หัวใจสูงสุด',3,c=>[n0(c.memo('mh',()=>top(c.sm,7))),'',{cls:'hr'}]],
  a1:['hr','DFA α1','','DFA α1',4,c=>[fx(c.st.a1,2),c.st.a1!=null?'artifact '+c.st.art.toFixed(1)+'%':c.st.hrStrap?'RR '+(c.st.a1n||0)+'/60':'ต้องใช้สายคาดอก',{cls:'a1'}]],
  ef:['hr','EF','','Efficiency Factor (NP ÷ HR)',4,c=>{const h=c.memo('ah',()=>mean(c.sm,7));return[fx(c.np()&&h?c.np()/h:null,2),'NP ÷ HR เฉลี่ย']}],

  temp:['rd','ROOM TEMP','°C','อุณหภูมิห้อง',5,c=>[fx(VR.roomValue(c.st.room,'temp',Date.now()),1),'M5 · SHT']],
  dew:['rd','DEW POINT','°C','จุดน้ำค้าง',5,c=>{const now=Date.now(),read=k=>VR.roomValue(c.st.room,k,now);return [fx(Climate.dew(read('temp'),read('rh')),1),'M5 · SHT']}],
  rh:['rd','HUMIDITY','%RH','ความชื้นในห้อง',5,c=>[fx(VR.roomValue(c.st.room,'rh',Date.now()),1),'M5 · SHT']],
  time:['rd','TIME','','เวลาปั่น',7,c=>[hms(c.n),'ไม่นับตอนหยุด']],
  el:['rd','ELAPSED','','เวลารวมตั้งแต่เริ่ม',7,c=>[hms(c.st.startWall?(Date.now()-c.st.startWall)/1000:0),'รวมตอนหยุด']],
  clk:['rd','CLOCK','','นาฬิกา',5,()=>[new Date().toTimeString().slice(0,5),'']],
  spd:['rd','SPD','km/h','ความเร็ว',4,c=>[fx(c.st.phys.v*3.6,1),'']],
  aspd:['rd','AVG SPD','km/h','ความเร็วเฉลี่ย',4,c=>[fx(c.n?c.dist(c.sm)/c.n*3.6:null,1),'']],
  dist:['rd','DIST','km','ระยะทาง',5,c=>[fx(c.st.phys.odo/1000,2),c.st.route?'เส้นทาง '+(c.st.route.total/1000).toFixed(1)+' km':'']],
  left:['rd','TO GO','km','ระยะที่เหลือของเส้นทาง',5,c=>[c.st.route?fx((c.st.route.total-c.st.phys.d)/1000,1):null,c.st.route?'':'ไม่มีเส้นทาง']],
  grade:['rd','GRADE','%','ความชัน',5,c=>[fx(c.st.g*100,1),c.st.route?'':'ไม่มีเส้นทาง']],
  ele:['rd','ALT','m','ความสูง',4,c=>[c.st.route?n0(VR.at(c.st.route,c.st.phys.d).ele):null,c.st.route?'':'ไม่มีเส้นทาง']],
  asc:['rd','ASCENT','m','ไต่สะสม',4,c=>[n0(c.memo('as',()=>{let a=0;for(let i=1;i<c.n;i++)if(c.sm[i][3]!=null&&c.sm[i][3]>c.sm[i-1][3]&&c.sm[i-1][3]!=null)a+=c.sm[i][3]-c.sm[i-1][3];return a})),'']],

  lpw:['lp','LAP PWR','W','วัตต์เฉลี่ยของ lap',3,c=>[n0(mean(c.lap,6)),'lap '+c.lapN,{cls:'pw'}]],
  lnp:['lp','LAP NP','W','NP ของ lap',3,c=>[n0(c.lap.length>=30?c.memo('ln',()=>VR.np(c.lap)):null),c.lap.length<30?'ต้องครบ 30 วินาที':'']],
  lhr:['lp','LAP HR','bpm','หัวใจเฉลี่ยของ lap',3,c=>[n0(mean(c.lap,7)),'',{cls:'hr'}]],
  lcad:['lp','LAP CAD','rpm','รอบขาเฉลี่ยของ lap',3,c=>[n0(mean(c.lap,8,true)),'',{cls:'cad'}]],
  lbal:['lp','LAP L/R','%','สมดุลซ้าย/ขวาของ lap',5,c=>{const b=c.memo('lb',()=>VR.balance(c.lap));return[split(b),side(b)||why(c,0),{lr:b&&b.p}]}],
  ltime:['lp','LAP TIME','','เวลาของ lap',5,c=>[ms(c.lap.length),'lap '+c.lapN]],
  ldist:['lp','LAP DIST','km','ระยะของ lap',5,c=>[fx(c.dist(c.lap)/1000,2),'']],
  lpre:['lp','LAST LAP','W','วัตต์เฉลี่ยของ lap ก่อน',3,c=>[n0(mean(c.prev,6)),c.prev.length?ms(c.prev.length):'ยังไม่มี lap ก่อนหน้า']],

  tgt:['pl','TARGET','W','วัตต์เป้าหมายตามแผน',3,c=>[n0(c.st.tgt),c.wo.segs.length?c.st.tgt==null?'ช่วงนี้ไม่มีเป้าวัตต์':Math.round(c.st.tgt/c.cfg.ftp*100)+'% FTP':'ยังไม่ได้โหลดแผน',{cls:'tgt'}]],
  dev:['pl','VS TARGET','%','ต่างจากเป้า',4,c=>{const d=c.st.tgt&&c.live?Math.round((c.p3/c.st.tgt-1)*100):null;return[d==null?null:(d>0?'+':'')+d,'']}],
  sleft:['pl','STEP LEFT','','เวลาที่เหลือของช่วงนี้',5,c=>[c.plan&&!c.plan.done?ms(Math.ceil(c.plan.left)):null,c.plan&&!c.plan.done?c.plan.step+' · '+(c.plan.i+1)+'/'+c.plan.n:'ไม่มีแผนที่กำลังเดิน']],
  next:['pl','NEXT STEP','','ช่วงถัดไปของแผน',9,c=>[c.plan&&c.plan.next?c.plan.next.w.replace(/ W$/,''):null,c.plan&&c.plan.next?c.plan.next.step+' · '+c.plan.next.time:'']]};
const GR=[['pw','กำลัง'],['pd','ขาปั่น · จาก power meter'],['hr','หัวใจ'],['rd','เวลาและเส้นทาง'],['lp','LAP'],['pl','แผนซ้อม']];
const PAGES=['หลัก','ขาปั่น','LAP'],MAX=16;
const defaults=()=>({on:false,cur:0,p:[
  {n:8,m:['pw3','hr','cad','time','np','lpw','ltime','kcal','avg','tss','if','bal','a1','wkg','spd','dist']},
  {n:7,m:['bal','pw3','cad','tq','lw','rw','abal','fmax','tmax','amax','tds','bds','batt']},
  {n:6,m:['lpw','ltime','lhr','lcad','lnp','pw3','lbal','lpre','ldist']}]});

/* how many tiles go in each row; the first row is the most important, so it never holds more than the others */
function rows(n,wide){
  if(n<1)return[];
  const r=wide?n<=2?1:n<=8?2:n<=12?3:4:n<=2?n:1+Math.ceil((n-1)/2);
  if(!wide){if(n<=2)return Array(n).fill(1);return n%2?[1].concat(Array(r-1).fill(2)):[1,1].concat(Array((n-2)/2).fill(2))}
  const a=Array(r).fill(Math.floor(n/r));for(let i=0;i<n%r;i++)a[r-1-i]++;return a}
/* rectangles for n tiles in W×H; the first row is taller, and rows get no lower than minH (the page scrolls then) */
function layout(n,W,H,gap,minH){
  const rs=rows(n,W>H*1.05&&W>=560);if(!rs.length)return{h:0,r:[]};
  const f=rs.length>1?1.45:1,sum=f+rs.length-1,u=Math.max(minH,(H-gap*(rs.length-1))/sum),out=[];let y=0;
  rs.forEach((k,i)=>{const h=i?u:u*f,w=(W-gap*(k-1))/k;for(let j=0;j<k;j++)out.push({x:j*(w+gap),y,w,h});y+=h+gap});
  return{h:y-gap,r:out}}
/* saved settings may come from another version of the app: keep only what exists here */
function clean(s){const d=defaults();if(!s||!Array.isArray(s.p))return d;
  return{on:!!s.on,cur:PAGES[s.cur]?s.cur:0,p:d.p.map((q,i)=>{const x=s.p[i];if(!x||!Array.isArray(x.m))return q;
    const m=[...new Set(x.m)].filter(k=>Object.prototype.hasOwnProperty.call(M,k));return m.length?{m,n:Math.min(MAX,m.length,Math.max(1,Math.round(x.n)||1))}:q})}}
/* changes to a page {m: ids in order, n: how many of them are on screen} */
const op={
  less:p=>{if(p.n>1)p.n--},
  more:p=>{if(p.n<Math.min(MAX,p.m.length)){p.n++;return true}return false},
  drop:(p,id)=>{const i=p.m.indexOf(id);if(i<0||i>=p.n||p.n<2)return;p.m.splice(i,1);p.n--;p.m.splice(p.n,0,id)},   // first in line to come back
  add:(p,id)=>{const i=p.m.indexOf(id);if(i>=0&&i<p.n||p.n>=MAX)return false;if(i>=0)p.m.splice(i,1);p.m.splice(p.n,0,id);p.n++;return true},
  swap:(p,old,id)=>{const i=p.m.indexOf(old),j=p.m.indexOf(id);if(i<0||old===id)return;if(j>=0)p.m[j]=old;p.m[i]=id;if(j<0)p.m.splice(p.n,0,old)},
  move:(p,id,to)=>{const i=p.m.indexOf(id);if(i<0||i===to||to<0||to>=p.n)return;p.m.splice(i,1);p.m.splice(to,0,id)}};

let A,s,box,grid,edit=false,nodes={},drag=null,memo={},memoK='',raf=0;
const $=id=>document.getElementById(id),save=()=>A.save(s),page=()=>s.p[s.cur];
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const set=(e,t)=>{if(e.textContent!==t)e.textContent=t};

function ctx(){
  const {st,cfg,wo}=A,sm=st.samples,n=sm.length,L=st.laps,a=L[L.length-1]||0,k=[st.startWall,n,L.length,cfg.ftp].join();
  if(k!==memoK){memoK=k;memo={}}
  const get=(key,f)=>key in memo?memo[key]:memo[key]=f();
  const c={st,cfg,wo,sm,n,memo:get,flags:st.tKind==='power'?A.flags():null,cap:A.cap(),live:st.running&&!st.auto,plan:A.plan(),
    p3:st.pw.length?st.pw.reduce((x,y)=>x+y,0)/st.pw.length:0,lapN:L.length,
    dist:q=>q.length?q[q.length-1][4]-q[0][4]:0,joules:()=>get('j',()=>{let j=0;for(const x of sm)j+=x[6];return j}),
    ap:()=>n?c.joules()/n:null,np:()=>n<30?null:get('np',()=>VR.np(sm)),
    bal:()=>st.bal==null&&!(n&&sm[n-1][13]!=null)?null:get('bl'+(n?'':st.bal),()=>VR.balance(sm.slice(-10))||(st.bal!=null?{p:st.bal,left:st.balL}:null))};
  c.lap=get('lap',()=>sm.slice(a));c.prev=get('prev',()=>L.length>1?sm.slice(L[L.length-2],a):[]);return c}

function node(id){
  if(nodes[id])return nodes[id];
  const d=el('div','tl'),m=M[id];d.dataset.id=id;d.tabIndex=-1;
  const k=el('div','tk');k.append(el('b','',m[1]),el('i','',m[2]));
  const v=el('div','tv'),u=el('div','ts'),z=el('div','tz'),x=el('button','tx','×');x.setAttribute('aria-label','เอา '+m[3]+' ออก');
  x.addEventListener('click',e=>{e.stopPropagation();op.drop(page(),id);save();place()});
  d.append(k,v,u,z,x);d.v=v;d.u=u;d.z=z;d.k=k;d.len=m[4];grid.append(d);nodes[id]=d;return d}
function size(d){const w=d.w,h=d.h,fs=Math.min(h*.52,(w-24)/(.62*d.len));d.v.style.fontSize=Math.max(16,fs).toFixed(1)+'px';
  d.classList.toggle('sm',h<92);const o=Math.max(11,Math.min(18,h*.085));d.k.style.fontSize=d.u.style.fontSize=o.toFixed(1)+'px'}
function place(){
  if(!s.on)return;const p=page(),W=grid.clientWidth,H=box.querySelector('.tg').clientHeight;if(!W||!H)return;
  const ids=p.m.slice(0,p.n),q=layout(p.n,W,H,8,edit?46:68);grid.style.height=Math.max(H,q.h)+'px';
  for(const id in nodes)if(!ids.includes(id)){nodes[id].remove();delete nodes[id]}
  ids.forEach((id,i)=>{const d=node(id),r=q.r[i];d.r=r;d.w=r.w;d.h=r.h;d.style.width=r.w+'px';d.style.height=r.h+'px';
    if(!drag||drag.id!==id||!drag.on)d.style.transform='translate('+r.x+'px,'+r.y+'px)';size(d)});
  bar();draw()}
function bar(){
  const p=page();box.classList.toggle('ed',edit);document.body.classList.toggle('tved',edit);
  [...$('tvT').children].forEach((b,i)=>b.setAttribute('aria-selected',i===s.cur));
  set($('tvN'),p.n+' ช่อง');$('tvL').disabled=p.n<2;$('tvM').disabled=p.n>=MAX;
  set($('tvE'),edit?'เสร็จ':'แก้ไข');$('tvE').classList.toggle('pri',edit);$('tvA').hidden=$('tvD').hidden=$('tvH').hidden=!edit}
function draw(){
  if(!s||!s.on||!box.clientWidth)return;const c=ctx(),pal=A.pal();
  for(const id in nodes){const d=nodes[id],[v,sub,o]=M[id][5](c),t=v==null?'—':String(v),k=o||{};
    if(t.length>d.len){d.len=t.length;size(d)}                        // a longer number than expected: shrink rather than cut
    set(d.v,t);set(d.u,sub||'');const cls='tl '+(v==null?'no':k.cls||'')+(k.alarm?' alarm':'')+(d.h<92?' sm':'')+(drag&&drag.on&&drag.id===id?' drag':'');if(d.className!==cls)d.className=cls;
    const key=k.z?'z'+k.z+pal.pz[0]:k.lr!=null?'l':'';
    if(d.z.dataset.k!==key){d.z.dataset.k=key;d.z.className='tz'+(k.lr!=null?' lr':'');d.z.textContent='';
      if(k.z)for(let i=0;i<k.z[1];i++){const b=el('i');if(i===k.z[0]){b.className='c';b.style.background=(k.z[1]===7?pal.pz:pal.hz)[i]}d.z.append(b)}
      if(k.lr!=null)d.z.append(el('i'),el('u'))}
    if(k.lr!=null)d.z.lastChild.style.left=k.lr+'%'}}

function setEdit(v){edit=v;bar();place()}
function go(i){s.cur=(i+PAGES.length)%PAGES.length;save();place();box.querySelector('.tg').scrollTop=0}
function show(v){s.on=v;save();document.body.classList.toggle('tv',v);$('tvBtn').setAttribute('aria-pressed',v);if(!v)setEdit(false);
  if(v)place();else A.back()}

/* the list of everything there is: a tap puts it on the page or takes it off; with `old` it takes the place of that tile */
function pick(old){
  const D=el('dialog','tpick'),p=page(),h=el('header'),x=el('button','','ปิด'),c=ctx();
  h.append(el('b','',old?'เปลี่ยนจาก '+M[old][1]:'เลือกช่อง · '+PAGES[s.cur]),x);D.append(h);
  if(!old)D.append(el('p','note','แตะเพื่อเพิ่มหรือเอาออก · ตัวเลขทางขวาคือค่าตอนนี้'));
  for(const [g,name] of GR){D.append(el('h3','',name));const L=el('div','tpl');
    for(const id in M)if(M[id][0]===g){const b=el('button'),[v]=M[id][5](c),shown=()=>{const i=p.m.indexOf(id);return i>=0&&i<p.n};
      const mark=()=>b.setAttribute('aria-pressed',shown());b.dataset.id=id;
      b.append(el('b','',M[id][1]),el('span','',M[id][3]),el('em','',v==null?'—':v+(M[id][2]?' '+M[id][2]:'')));mark();
      b.addEventListener('click',()=>{
        if(old){op.swap(p,old,id);D.close()}
        else if(shown()){if(p.n<2)return A.say('ต้องเหลืออย่างน้อย 1 ช่อง');op.drop(p,id)}
        else if(!op.add(p,id))return A.say('หน้าละไม่เกิน '+MAX+' ช่อง');
        mark();save();place()});
      L.append(b)}
    D.append(L)}
  x.onclick=()=>D.close();D.onclick=e=>{if(e.target===D)D.close()};D.onclose=()=>D.remove();document.body.append(D);D.showModal()}

function pointer(){
  let hold=0,start=null,tap=null;const wrap=box.querySelector('.tg');
  const end=()=>{clearTimeout(hold);const was=drag&&drag.on;drag=null;start=null;if(was){save();place()}return was};
  wrap.addEventListener('pointerdown',e=>{if(e.button||e.target.closest('.tx'))return;const t=e.target.closest('.tl');start={x:e.clientX,y:e.clientY,id:t&&t.dataset.id};
    clearTimeout(hold);
    if(edit&&t){drag={id:start.id,on:false};try{wrap.setPointerCapture(e.pointerId)}catch(x){}}
    else if(t)hold=setTimeout(()=>{start=null;setEdit(true)},550)});
  wrap.addEventListener('pointermove',e=>{if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(Math.hypot(dx,dy)>10)clearTimeout(hold);if(!drag)return;
    if(!drag.on&&Math.hypot(dx,dy)<10)return;
    const d=nodes[drag.id],b=grid.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
    if(!drag.on){drag.on=true;drag.ox=start.x-b.left-d.r.x;drag.oy=start.y-b.top-d.r.y;drag.w=d.w;drag.h=d.h;d.classList.add('drag')}
    const p=page(),to=p.m.slice(0,p.n).findIndex(id=>{const r=nodes[id].r;return x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h});
    if(to>=0&&p.m[to]!==drag.id){op.move(p,drag.id,to);place()}
    d.style.transform='translate('+(x-drag.ox/drag.w*d.w)+'px,'+(y-drag.oy/drag.h*d.h)+'px)'});
  wrap.addEventListener('pointerup',e=>{const a=start,moved=end();if(!a||moved)return;const dx=e.clientX-a.x,dy=e.clientY-a.y;
    if(edit){if(a.id&&Math.hypot(dx,dy)<10)tap=a.id}
    else if(Math.abs(dx)>60&&Math.abs(dx)>2*Math.abs(dy))go(s.cur+(dx<0?1:-1))});
  wrap.addEventListener('click',()=>{const id=tap;tap=null;if(edit&&id)pick(id)});   // after the tap is over, so it cannot land on the list
  wrap.addEventListener('pointercancel',end)}

function init(a){A=a;s=clean(a.load());box=$('tv');grid=box.querySelector('.tgi');
  PAGES.forEach((n,i)=>{const b=el('button','',n);b.setAttribute('role','tab');b.addEventListener('click',()=>go(i));$('tvT').append(b)});
  $('tvBtn').addEventListener('click',()=>show(!s.on));
  $('tvL').addEventListener('click',()=>{op.less(page());save();place()});
  $('tvM').addEventListener('click',()=>{if(op.more(page())){save();place()}else pick()});
  $('tvE').addEventListener('click',()=>setEdit(!edit));$('tvA').addEventListener('click',()=>pick());
  $('tvD').addEventListener('click',e=>{const b=e.currentTarget,off=()=>{delete b.dataset.c;b.textContent='ค่าเริ่มต้น'};
    if(!b.dataset.c){b.dataset.c=1;b.textContent='แตะอีกครั้ง';setTimeout(off,4000);return}off();s.p[s.cur]=defaults().p[s.cur];save();place()});
  pointer();new ResizeObserver(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(place)}).observe(box);
  if(s.on)show(true)}
return{init,draw,show,get on(){return!!(s&&s.on)},M,rows,layout,clean,op,defaults,MAX}})();
if(typeof module!=='undefined')module.exports=Tiles;
