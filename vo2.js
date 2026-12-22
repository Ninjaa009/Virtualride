/* VO2max estimate from ordinary training: the same file is used by Virtualride and Treadmill Control.
   Both apps live on one origin, so the log in localStorage is shared: a run logged on the treadmill shows up in Virtualride and the other way round.

   Method (the idea behind watch estimates: oxygen cost of the work against how hard the heart works for it)
   1. Smooth the load with the same delay the heart has (75 s), cut the session into 2-minute blocks.
   2. Keep only blocks where heart rate can be trusted: warmed up, steady, not recovering from something harder, no walking.
   3. Oxygen cost of the block: cycling 10.8·W/kg + 7 (ACSM); running from power, 11.5·W/kg + 3.5, or from speed and grade when there is no power.
   4. %HR reserve ≈ %VO2 reserve, so VO2max = 3.5 + (cost − 3.5) / %HRR. Harder blocks count more, late blocks less (heart drift).
   5. Sessions feed a one-dimensional Kalman filter: the trend moves slowly and has an uncertainty band.
   Blocks are stored, not only the result, so a new HRmax or resting HR recalculates the whole history and never makes a false step. */
const VO2=(()=>{
  const LOG='vo2_log',CFG='vo2_cfg',LEN=120,DT=5,TAU=75,WARM=360,FORGET=1800,MINF=0.45;
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  const rd=(k,d)=>{try{return Object.assign({},d,JSON.parse(localStorage.getItem(k)||'{}'))}catch(e){return Object.assign({},d)}};
  const wr=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
  const cfg=()=>rd(CFG,{bike:null,run:null,rest:null,kg:null});
  const setCfg=o=>{const c=Object.assign(cfg(),o);wr(CFG,c);return c};
  const ready=(sport,c)=>{c=c||cfg();return c.rest>=25&&c.rest<=100&&c[sport]>=130&&c[sport]<=220&&c[sport]-c.rest>=60};

  const cost={
    bike:(w,kg)=>10.8*w/kg+7,
    runW:(w,kg)=>11.5*w/kg+3.5,
    runV:(v,g)=>(0.2+0.9*Math.max(0,g||0))*v*60+3.5};   // v in m/s, g as a fraction

  /* d = {t:[s], hr:[bpm], w:[W], v:[m/s], g:[fraction]} ; any gap over 20 s counts as standing still */
  function blocks(d,sport,kg){
    const n=d.t.length,end=n?d.t[n-1]-d.t[0]:0;
    if(!(kg>=30&&kg<=200))return{segs:[],why:'ยังไม่มีน้ำหนักตัว'};
    if(end<WARM+4*LEN)return{segs:[],why:'เซสชันสั้นเกินไป (ต้องราว 15 นาทีขึ้นไป)'};
    const m=Math.floor(end/DT),H=[],Q=[],V=[],G=[];let j=0;
    const hasW=d.w&&d.w.filter(x=>x>0).length>n*0.5,hasV=d.v&&d.v.some(x=>x>0);
    if(!d.hr||d.hr.filter(x=>x>40).length<n*0.5)return{segs:[],why:'ไม่มีข้อมูล HR พอ'};
    if(!hasW&&(sport==='bike'||!hasV))return{segs:[],why:'ไม่มีข้อมูล Power'};
    for(let i=0;i<m;i++){const a=d.t[0]+i*DT,q=[],h=[],v=[],g=[];let last=j;
      while(j<n&&d.t[j]<a+DT){last=j;q.push(d.w?d.w[j]||0:0);h.push(d.hr[j]);if(hasV)v.push(d.v[j]||0);if(d.g)g.push(d.g[j]||0);j++}
      if(!q.length&&last<n&&last>0&&a-d.t[last-1]<20){const k=last-1;q.push(d.w?d.w[k]||0:0);h.push(d.hr[k]);if(hasV)v.push(d.v[k]||0);if(d.g)g.push(d.g[k]||0)}
      const hh=h.filter(x=>x>40&&x<230);H.push(hh.length?mean(hh):null);V.push(v.length?mean(v):hasV?0:null);G.push(g.length?mean(g):0);
      const w=q.length?mean(q):0;
      Q.push(!q.length?3.5:sport==='bike'?(w>0?cost.bike(w,kg):3.5):hasW?(w>0?cost.runW(w,kg):3.5):(V[i]>0.5?cost.runV(V[i],G[i]):3.5))}
    /* load as the heart sees it, and a slowly fading memory of the hardest recent load */
    const L=[],P=[],k=1-Math.exp(-DT/TAU),f=Math.exp(-DT/FORGET);let e=Q[0],p=0;
    for(const q of Q){e+=k*(q-e);L.push(e);p=Math.max(e,p*f);P.push(p)}
    const segs=[],c=LEN/DT;
    for(let i=WARM/DT;i+c<=m;i+=c){
      const l=L.slice(i,i+c),h=H.slice(i,i+c).filter(x=>x!=null);if(h.length<c*0.9)continue;
      const a=mean(l),q=c>>1,raw=Q.slice(i,i+c).filter(x=>x>5).length;
      if(raw<c*0.8||a<12)continue;                                         // mostly standing still
      if(sport==='run'&&hasV&&mean(V.slice(i,i+c))<1.7)continue;            // walking costs differently
      if(sport==='run'&&hasW&&mean(G.slice(i,i+c))>0.02&&d.treadmill)continue; // footpod power does not see belt incline
      if(Math.abs(mean(l.slice(q))-mean(l.slice(0,q)))/a>0.12)continue;    // load still changing
      if(mean(P.slice(i,i+c))/a>1.10)continue;                              // heart still coming down from harder work
      segs.push([+a.toFixed(1),Math.round(mean(h)),Math.round(i*DT/60)])}
    let hm=0;for(let i=2;i<m;i++)if(H[i]&&H[i-1]&&H[i-2])hm=Math.max(hm,Math.min(H[i],H[i-1],H[i-2]));   // highest rate held for 15 s
    return segs.length>=4?{segs,hm:Math.round(hm)}:{segs:[],why:'ช่วงที่ปั่น/วิ่งนิ่งพอมีไม่ถึง 8 นาที'}}

  /* one session -> {v, se, n, f} or {why} */
  function value(e,c){
    c=c||cfg();if(!ready(e.sport,c))return{why:'ยังไม่ได้ตั้ง HRmax / HR พัก'};
    const X=[];
    for(const [q,h,t] of e.segs){const f=(h-c.rest)/(c[e.sport]-c.rest);if(f<MINF)continue;
      X.push([3.5+(q-3.5)/f,Math.min(1,Math.max(0.1,(f-0.35)/0.4))*(t>50?Math.exp(-(t-50)/40):1),f])}
    if(X.length<4)return{why:'เบาเกินไปที่จะประเมิน (HR ต่ำกว่า 45% ของ HR reserve)'};
    /* pull outliers in: weighted mean, then once more without blocks far from the median */
    const md=X.map(x=>x[0]).sort((a,b)=>a-b)[X.length>>1],Y=X.filter(x=>Math.abs(x[0]-md)<md*0.15);
    const sw=Y.reduce((s,x)=>s+x[1],0),v=Y.reduce((s,x)=>s+x[0]*x[1],0)/sw,sd=Math.sqrt(Y.reduce((s,x)=>s+x[1]*(x[0]-v)**2,0)/sw);
    const f=Y.reduce((s,x)=>s+x[2]*x[1],0)/sw;
    /* day-to-day scatter measured on real sessions: about 1.4 units indoors on the bike, 2.3 on runs (heat, terrain); more when short or easy */
    const x2=sd*sd/Math.max(1,sw)+Math.max(0,0.7-f)*12,se=Math.sqrt((e.sport==='bike'?1.4:2.3)**2+x2);
    if(!(v>15&&v<95))return{why:'ค่าที่ได้ผิดปกติ — ตรวจ HR และ Power'};
    return{v,se,n:Y.length,f,q:x2<0.7&&Y.length>=6?'สูง':x2<2.2?'กลาง':'ต่ำ'}}

  const list=()=>{const l=rd(LOG,{e:[]}).e;return Array.isArray(l)?l:[]};
  const over=(a,b)=>a.sport===b.sport&&Math.min(a.at+a.dur,b.at+b.dur)-Math.max(a.at,b.at)>0.3*Math.min(a.dur,b.dur);
  const rank={vr:2,tm:2,icu:1};
  /* e = {id, sport, at (ms), dur (ms), kg, src, name, segs}. The same session from a watch and from the app is kept once. */
  function add(es){
    let l=list();for(const e of [].concat(es)){
      const old=l.filter(x=>x.id===e.id||over(x,e));
      if(old.some(x=>x.id!==e.id&&((rank[x.src]||0)>(rank[e.src]||0)||((rank[x.src]||0)===(rank[e.src]||0)&&x.segs.length>=e.segs.length))))continue;
      l=l.filter(x=>!old.includes(x));l.push(e)}
    l.sort((a,b)=>a.at-b.at);if(l.length>600)l=l.slice(-600);
    return wr(LOG,{v:1,e:l})}
  const remove=id=>wr(LOG,{v:1,e:list().filter(x=>x.id!==id)});
  function session(d,o){const b=blocks(d,o.sport,o.kg);if(!b.segs.length)return{why:b.why};
    const e={id:o.id,sport:o.sport,at:o.at,dur:Math.round((d.t[d.t.length-1]-d.t[0])*1000),kg:o.kg,src:o.src,name:String(o.name||'').slice(0,60),segs:b.segs,hm:b.hm};
    return{e,r:value(e)}}

  /* trend: random walk with 0.12 units/√day, sessions as noisy readings */
  function trend(sport,c,l){
    c=c||cfg();const out=[];let x=null,P=0,t=0;
    for(const e of (l||list()).filter(e=>e.sport===sport)){const r=value(e,c);if(r.v==null)continue;
      const days=x==null?0:(e.at-t)/864e5;P+=0.0144*days;t=e.at;
      const R=r.se*r.se;
      if(x==null){x=r.v;P=R+4}else{const K=P/(P+R),z=r.v-x,lim=2.5*Math.sqrt(P+R);x+=K*Math.max(-lim,Math.min(lim,z));P*=1-K}
      out.push({at:e.at,raw:r.v,v:x,sd:Math.sqrt(P),q:r.q,n:r.n,f:r.f,e})}
    return out}
  /* change over the last `days`: real only when it is larger than its own uncertainty */
  function change(T,days){if(T.length<4)return null;const z=T[T.length-1],a=[...T].reverse().find(p=>p.at<=z.at-days*864e5);
    if(!a)return null;const d=z.v-a.v,s=Math.hypot(z.sd,a.sd);return{d,real:Math.abs(d)>1.64*s,days:Math.round((z.at-a.at)/864e5)}}

  /* fill from intervals.icu. get(path) returns parsed JSON for https://intervals.icu/api/v1/<path>. The key stays with the caller. */
  const kind=t=>/ride|cycl/i.test(t||'')?'bike':/run/i.test(t||'')?'run':null;
  const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  /* HRmax and weight come from the intervals.icu sport settings, resting HR is the median of a year of wellness.
     The median is on purpose: a new watch can move resting HR by 15 bpm overnight, and that must not bend the whole curve. */
  async function remote(get){
    const now=new Date(),got={},j=await get('athlete/0')||{};
    for(const s of ['bike','run']){const x=(j.sportSettings||[]).find(x=>(x.types||[]).some(t=>kind(t)===s));if(x&&x.max_hr>=130&&x.max_hr<=220)got[s]=x.max_hr}
    const w=j.icu_weight||j.weight;if(w>30)got.kg=+(+w).toFixed(1);
    try{const W=await get(`athlete/0/wellness?oldest=${ymd(new Date(now-365*864e5))}&newest=${ymd(now)}`),r=W.map(x=>x.restingHR).filter(x=>x>25&&x<100).sort((a,b)=>a-b);if(r.length)got.rest=r[r.length>>1]}catch(e){}
    if(!got.bike||!got.run||!got.kg){              // not set there: the highest rate really recorded in the last 15 months
      const A=await get(`athlete/0/activities?oldest=${ymd(new Date(now-456*864e5))}&newest=${ymd(now)}`);
      for(const s of ['bike','run']){if(got[s])continue;const m=A.filter(a=>kind(a.type)===s&&a.max_heartrate>100&&a.max_heartrate<215&&(a.moving_time||0)>=600).map(a=>a.max_heartrate).sort((a,b)=>b-a);
        /* one lone spike is usually the strap, so the top value needs company within 4 bpm */
        const i=m.findIndex((x,k)=>k+1<m.length&&x-m[k+1]<=4);if(i>=0)got[s]=m[i]}
      const q=A.map(a=>a.icu_weight).find(x=>x>30);if(!got.kg&&q)got.kg=+(+q).toFixed(1)}
    return got}
  /* values typed in the app are marked as own and win until the person goes back to intervals.icu */
  function own(o){const c=cfg();return setCfg(Object.assign({},o,{own:Object.assign({},c.own,...Object.keys(o).map(k=>({[k]:true})))}))}
  /* one update: settings, then only what is new since the last one. o = {days, kg(), local(), step, stop} */
  const SYNC='vo2_sync',sync0=()=>rd(SYNC,{at:0,from:null}),covers=(m,days)=>m.from!=null&&m.from<=Date.now()-days*864e5+2*864e5;
  async function sync(get,o){
    const got=await remote(get),c=cfg(),n={};for(const k in got)if(!(c.own&&c.own[k]))n[k]=got[k];if(!n.kg&&!c.kg)n.kg=o.kg();setCfg(n);
    if(o.local)await o.local();
    const now=Date.now(),m=sync0(),cov=covers(m,o.days),start=now-o.days*864e5,since=cov?Math.max(start,m.at-14*864e5):start;   // two weeks back catches late uploads
    const r=await backfill(get,Object.assign({},o,{days:(now-since)/864e5,kg:cfg().kg}));
    if(!(o.stop&&o.stop())&&!r.bad)wr(SYNC,{at:now,from:cov?m.from:start});
    return r}
  async function backfill(get,o){                // o = {days, kg, step(done,total,text), stop()}
    const now=new Date(),have=new Set(list().map(e=>e.id)),A=await get(`athlete/0/activities?oldest=${ymd(new Date(now-o.days*864e5))}&newest=${ymd(now)}`);
    const from=now-o.days*864e5,seen=rd('vo2_skip',{x:[]}).x,sk=new Set(seen);
    const todo=A.filter(a=>kind(a.type)&&a.average_heartrate>0&&(a.moving_time||0)>=900&&+new Date(a.start_date||a.start_date_local)>=from&&!have.has(a.id)&&!sk.has(a.id)&&(kind(a.type)==='run'||a.icu_average_watts>0||a.icu_weighted_avg_watts>0));
    let n=0,ok=0,bad=0;
    for(const a of todo){if(o.stop&&o.stop())break;if(o.step)o.step(n,todo.length,a.name||'');n++;
      const at=+new Date(a.start_date||a.start_date_local);if(list().some(x=>over(x,{sport:kind(a.type),at,dur:(a.elapsed_time||a.moving_time)*1000})))continue;   // same session from another device
      try{const S=await get(`activity/${encodeURIComponent(a.id)}/streams.json?types=time,watts,heartrate,velocity_smooth,grade_smooth`),g=k=>{const s=S.find(x=>x.type===k);return s&&s.data};
        const t=g('time'),hr=g('heartrate');if(!t||!hr){if(Date.now()-at>2*864e5)sk.add(a.id);continue}
        const s=kind(a.type),gr=g('grade_smooth'),r=session({t,hr,w:g('watts'),v:s==='run'?g('velocity_smooth'):null,g:gr&&gr.map(x=>(x||0)/100)},{id:a.id,sport:s,at,kg:a.icu_weight>30?+(+a.icu_weight).toFixed(1):o.kg,src:'icu',name:a.name});
        if(r.e){add(r.e);ok++}else sk.add(a.id)}
      catch(e){bad++;if(bad>=3&&!ok)throw e}}
    wr('vo2_skip',{x:[...sk].slice(-800)});if(o.step)o.step(n,todo.length,'');
    return{found:todo.length,ok,bad}}

  /* progress chart as an SVG string. pal: {ink,dim,line,panel,bike,run}; mono=true separates the sports by dash and marker shape */
  function chart(W,H,pal,o){
    o=o||{};const c=cfg(),now=Date.now(),days=o.days||180,t0=now-days*864e5,S=['bike','run'].map(s=>({s,T:trend(s,c).filter(p=>p.at>=t0)}));
    const all=S.flatMap(x=>x.T);if(!all.length)return'';
    const L=34,R=58,T=12,B=24,pw=W-L-R,ph=H-T-B,a=Math.max(t0,Math.min(...all.map(p=>p.at))-2*864e5),X=t=>L+(t-a)/(now-a)*pw;
    let lo=Math.min(...all.map(p=>Math.min(p.raw,p.v-1.64*p.sd))),hi=Math.max(...all.map(p=>Math.max(p.raw,p.v+1.64*p.sd)));lo=Math.floor((lo-1)/2)*2;hi=Math.ceil((hi+1)/2)*2;
    const Y=v=>T+(hi-Math.max(lo,Math.min(hi,v)))/(hi-lo)*ph,st=hi-lo>16?5:2,F=x=>x.toFixed(1);let s='';
    for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st)s+=`<line x1="${L}" x2="${L+pw}" y1="${F(Y(v))}" y2="${F(Y(v))}" stroke="${pal.line}"/><text x="${L-6}" y="${F(Y(v)+4)}" text-anchor="end" font-size="11" fill="${pal.dim}">${v}</text>`;
    /* month ticks, or every few days on a short range */
    const span=(now-a)/864e5,d=new Date(a);d.setHours(0,0,0,0);const mon=span>75,every=span>35?14:7,room=mon?Math.ceil(span/30/Math.max(3,pw/56)):1;let k=0;
    for(mon?d.setDate(1):0;+d<=now;mon?d.setMonth(d.getMonth()+1):d.setDate(d.getDate()+every)){if(+d<a||k++%room)continue;const x=X(+d);if(x>L+pw-14)continue;
      s+=`<line x1="${F(x)}" x2="${F(x)}" y1="${T+ph}" y2="${T+ph+4}" stroke="${pal.dim}"/><text x="${F(x)}" y="${H-6}" text-anchor="middle" font-size="11" fill="${pal.dim}">${d.toLocaleDateString('th-TH',mon?{month:'short'}:{day:'numeric',month:'short'})}</text>`}
    const lab=[];
    for(const {s:sp,T:q} of S){if(!q.length)continue;const col=pal[sp],dash=pal.mono&&sp==='run'?' stroke-dasharray="7 4"':'';
      const z=q[q.length-1],pts=q.concat([{at:now,v:z.v,sd:Math.sqrt(z.sd**2+0.0144*(now-z.at)/864e5)}]);
      s+=`<path d="M${pts.map(p=>F(X(p.at))+' '+F(Y(p.v+1.64*p.sd))).join('L')}L${[...pts].reverse().map(p=>F(X(p.at))+' '+F(Y(p.v-1.64*p.sd))).join('L')}Z" fill="${col}" opacity="${pal.mono?.1:.14}"/>`;
      q.forEach(p=>{const x=X(p.at),y=Y(p.raw);s+=sp==='bike'?`<circle cx="${F(x)}" cy="${F(y)}" r="2.6" fill="${col}" opacity=".55"/>`:`<path d="M${F(x)} ${F(y-3.8)}l3.6 6.4h-7.2z" fill="${col}" opacity=".55"/>`});
      s+=`<path d="M${pts.map(p=>F(X(p.at))+' '+F(Y(p.v))).join('L')}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round"${dash}/>`;
      lab.push({y:Y(z.v),col:pal[sp+'T']||col,t:(sp==='bike'?'ปั่น ':'วิ่ง ')+z.v.toFixed(1)})}
    lab.sort((p,q)=>p.y-q.y);if(lab.length===2&&lab[1].y-lab[0].y<16){const m=(lab[0].y+lab[1].y)/2;lab[0].y=m-8;lab[1].y=m+8}
    lab.forEach(q=>{s+=`<text x="${L+pw+6}" y="${F(q.y+4)}" font-size="12.5" font-weight="600" fill="${q.col}">${q.t}</text>`});
    return`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="แนวโน้ม VO2max">${s}</svg>`}

  /* ---------- panel shared by both apps ----------
     o = {get, kg(), pal(), nokey(): text or null, local(): add sessions saved on this device}.
     Opening the panel updates it from intervals.icu by itself, at most every 10 minutes; what is stored here shows at once */
  const CSS=`.vo2{display:grid;gap:12px;--vl:var(--line,var(--ln));--vd:var(--dim2,var(--mu,var(--dim)))}
.vo2 .vs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:var(--vl);border:1px solid var(--vl);border-radius:8px;overflow:hidden}
.vo2 .vs>div{background:var(--panel,var(--p));padding:10px 12px;display:grid;gap:2px;align-content:start}
.vo2 .vs small{font-size:13px;color:var(--vd)}.vo2 .vs b{font-size:34px;font-weight:400;line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.vo2 .vs b i{font-style:normal;font-size:14px;letter-spacing:0;color:var(--vd);margin-left:6px}
.vo2 .vr{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.vo2 .vr button[aria-pressed=true]{border-color:currentColor;font-weight:600}
.vo2 .vc{min-height:60px}.vo2 .vc svg{display:block;max-width:100%;height:auto}
.vo2 p{margin:0;font-size:13px;color:var(--vd)}.vo2 p.vw{color:var(--warn)}
.vo2 .vf{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}.vo2 .vf label{display:grid;gap:4px;font-size:13px;color:var(--vd)}
.vo2 summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:14px}.vo2 summary::-webkit-details-marker{display:none}.vo2 summary::after{content:none!important}.vo2 summary::before{content:'';width:7px;height:7px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg);margin:0 10px 0 3px}.vo2 details[open] summary::before{transform:rotate(45deg) translate(-2px,-2px)}
.vo2 details>*+*{margin-top:8px}.vo2 details>summary+*{margin-top:0}.vo2 details+details{border-top:1px solid var(--vl)}.vo2 details{padding-bottom:4px}
.vo2 .vtb{overflow-x:auto}.vo2 table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
.vo2 th{font-weight:500;color:var(--vd);text-align:right;padding:4px 6px;border-bottom:1px solid var(--vl)}.vo2 td{text-align:right;padding:6px;border-bottom:1px solid var(--vl);white-space:nowrap}
.vo2 th:first-child,.vo2 td:first-child{text-align:left}`;
  const NAME={bike:'ปั่น',run:'วิ่ง'};
  function chgText(T){const c=change(T,28);if(!c)return T.length<4?`เก็บข้อมูลอยู่ · ${T.length} จาก 4 เซสชัน`:'ข้อมูลยังไม่ครบ 28 วัน';
    const n=(c.d>=0?'+':'−')+Math.abs(c.d).toFixed(1);return c.real?`${c.d>0?'▲':'▼'} ${n} ใน ${c.days} วัน`:`${n} ใน ${c.days} วัน · ยังไม่ต่างชัดเจน`}
  function panel(root,o){
    if(!document.getElementById('vo2css')){const e=document.createElement('style');e.id='vo2css';e.textContent=CSS;document.head.append(e)}
    const ui=root._v||(root._v={days:180,busy:false,msg:'',warn:false,open:{}}),c=cfg(),L=list();
    const need=!ready('bike',c)&&!ready('run',c),nk=o.nokey&&o.nokey(),fmtD=t=>new Date(t).toLocaleDateString('th-TH',{day:'numeric',month:'short'}),m0=sync0(),mine=Object.keys(c.own||{}).length>0;
    const when=t=>{const d=new Date(t),h=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');return d.toDateString()===new Date().toDateString()?h:fmtD(t)+' '+h};
    const stat=s=>{const T=trend(s,c,L),z=T[T.length-1];return`<div><small>${NAME[s]}</small><b>${z?z.v.toFixed(1):'–'}<i>${z?'±'+(1.64*z.sd).toFixed(1):''}</i></b><small>${z?chgText(T):ready(s,c)?'ยังไม่มีเซสชันที่ประเมินได้':'ยังไม่ได้ตั้ง HRmax'}</small></div>`};
    const hot=['bike','run'].map(s=>{const m=Math.max(0,...L.filter(e=>e.sport===s&&e.at>Date.now()-90*864e5).map(e=>e.hm||0));return c[s]&&m>c[s]+1?{s,m}:null}).filter(Boolean);
    const rows=L.map(e=>({e,r:value(e,c)})).filter(x=>x.r.v!=null).slice(-10).reverse();
    const esc=t=>String(t).replace(/[&<>"]/g,x=>'&#'+x.charCodeAt(0)+';');
    root.classList.add('vo2');
    root.innerHTML=`<div class="vs">${stat('bike')}${stat('run')}</div><p>ml/kg/min · ค่าประมาณจาก HR เทียบกับ Power</p>
      <div class="vc"></div>
      <div class="vr">${[[90,'3 เดือน'],[180,'6 เดือน'],[365,'1 ปี']].map(([d,t])=>`<button type="button" data-d="${d}" aria-pressed="${ui.days===d}">${t}</button>`).join('')}
        <button type="button" data-a="fill">${ui.busy?'หยุด':'อัปเดตจาก intervals.icu'}</button></div>
      <p class="vm${ui.warn?' vw':''}" role="status">${esc(ui.msg||nk||(m0.at?'อัปเดตล่าสุด '+when(m0.at):''))}</p>
      ${hot.map(h=>`<div class="vr"><p class="vw">HR ${NAME[h.s]}เคยขึ้นถึง ${h.m} สูงกว่า HRmax ที่ตั้งไว้ (${c[h.s]})</p><button type="button" data-h="${h.s}" data-m="${h.m}">ใช้ ${h.m}</button></div>`).join('')}
      <details data-k="set" ${need||ui.open.set?'open':''}><summary>HRmax · HR พัก · น้ำหนัก</summary>
        <div class="vf fl">${[['bike','HRmax ปั่น'],['run','HRmax วิ่ง'],['rest','HR พัก'],['kg','น้ำหนัก (kg)']].map(([k,t])=>`<label>${t}<input type="number" inputmode="decimal" data-c="${k}" value="${c[k]??''}"></label>`).join('')}</div>
        ${mine?'<div class="vr"><button type="button" data-a="icu">กลับไปใช้ค่าจาก intervals.icu</button></div>':''}
        <p>${mine?'มีค่าที่แก้เองในเครื่องนี้ เครื่องอื่นจะไม่เห็นค่านี้':'อ่านจาก intervals.icu แก้ที่นั่นแล้วทุกเครื่องได้ค่าเดียวกัน'} · HR พักใช้ค่ากลางของ 1 ปี</p>
        <p>HRmax ผิด 5 bpm ทำให้ทั้งเส้นเลื่อนราว 1–2 หน่วย แต่รูปแนวโน้มแทบไม่เปลี่ยน · แก้แล้วคำนวณย้อนหลังใหม่ทั้งหมด · น้ำหนักใหม่ใช้กับเซสชันถัดไป</p></details>
      ${rows.length?`<details data-k="rows" ${ui.open.rows?'open':''}><summary>เซสชันล่าสุด</summary><div class="vtb"><table><tr><th>วันที่</th><th>VO₂max</th><th>ความมั่นใจ</th><th>%HRR</th><th>ช่วงที่ใช้</th></tr>${rows.map(({e,r})=>`<tr><td>${fmtD(e.at)} · ${NAME[e.sport]}</td><td>${r.v.toFixed(1)}</td><td>${r.q}</td><td>${Math.round(r.f*100)}</td><td>${r.n*2} นาที</td></tr>`).join('')}</table></div></details>`:''}
      <details data-k="how" ${ui.open.how?'open':''}><summary>ค่านี้คิดอย่างไร</summary><p>ตัดเซสชันเป็นช่วงละ 2 นาที ใช้เฉพาะช่วงที่กำลังนิ่งและ HR ไม่ได้ค้างจากช่วงหนัก แปลง Power เป็นออกซิเจนที่ใช้ แล้วต่อไปถึง HRmax จุดคือค่าของแต่ละเซสชัน เส้นคือแนวโน้ม แถบคือช่วงความไม่แน่นอน 90%</p><p>ไม่ใช่ค่าจากห้องแล็บ ตัวเลขอาจเพี้ยนได้หลายหน่วย ความร้อน การนอน และคาเฟอีนทำให้แต่ละวันแกว่ง ให้ดูทิศทางของเส้นมากกว่าจุดเดียว</p></details>`;
    const cv=root.querySelector('.vc'),W=Math.max(280,Math.min(900,cv.clientWidth||root.clientWidth||600));
    cv.innerHTML=chart(W,Math.round(Math.max(190,Math.min(280,W*0.42))),o.pal(),{days:ui.days})||'<p>ยังไม่มีข้อมูลในช่วงนี้</p>';
    const again=()=>panel(root,o),say=(t,w)=>{ui.msg=t;ui.warn=!!w;const m=root.querySelector('.vm');if(m){m.textContent=t;m.classList.toggle('vw',!!w)}};
    root.querySelectorAll('details').forEach(d=>d.ontoggle=()=>{ui.open[d.dataset.k]=d.open});
    root.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{ui.days=+b.dataset.d;again()});
    root.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>{own({[b.dataset.h]:+b.dataset.m});ui.open.set=true;again()});
    root.querySelectorAll('[data-c]').forEach(i=>i.onchange=()=>{const v=parseFloat(i.value),k=i.dataset.c,lim={bike:[130,220],run:[130,220],rest:[25,100],kg:[30,200]}[k];
      if(v>=lim[0]&&v<=lim[1])own({[k]:v});ui.open.set=true;ui.msg='';again()});
    const typing=()=>{const a=document.activeElement;return a&&a.tagName==='INPUT'&&root.contains(a)?a:null};
    const run=async auto=>{
      if(ui.busy){if(!auto)ui.stop=true;return}if(nk){if(!auto)say(nk,true);return}
      ui.busy=true;ui.stop=false;ui.tried=Date.now();ui.triedDays=ui.days;root.querySelector('[data-a=fill]').textContent='หยุด';say('กำลังอัปเดตจาก intervals.icu…');
      try{const r=await sync(o.get,{days:ui.days,kg:o.kg,local:o.local,stop:()=>ui.stop,step:(i,n,t)=>{if(n)say(`กำลังอ่าน ${Math.min(i+1,n)}/${n} ${t}`)}});
        ui.msg=(ui.stop?'หยุดแล้ว':'อัปเดตแล้ว '+when(Date.now()))+(r.ok?` · เพิ่ม ${r.ok} เซสชัน`:'')+(r.bad?` · อ่านไม่ได้ ${r.bad}`:'');ui.warn=!!r.bad
      }catch(e){const t=e&&e.message||String(e),net=(typeof navigator!=='undefined'&&navigator.onLine===false)||/fetch|load failed|network|เชื่อมต่อ/i.test(t);
        ui.msg=net?'ต่อ intervals.icu ไม่ได้ · แสดงข้อมูลที่เก็บไว้ในเครื่อง':'อัปเดตไม่ได้: '+t;ui.warn=!net||!auto}
      ui.busy=false;const a=typing();if(a){say(ui.msg,ui.warn);a.addEventListener('blur',()=>setTimeout(()=>panel(root,o),0),{once:true})}else panel(root,o)};
    root.querySelector('[data-a=fill]').onclick=()=>run(false);
    const back=root.querySelector('[data-a=icu]');if(back)back.onclick=()=>{setCfg({own:{}});ui.open.set=true;if(ui.busy)again();else run(false)};
    const now=Date.now(),cov=covers(m0,ui.days);
    if(!nk&&!ui.busy&&(now-m0.at>6e5||!cov)&&(now-(ui.tried||0)>6e5||(!cov&&ui.days>(ui.triedDays||0))))run(true)}
  /* one line for a session summary */
  function line(e){const r=value(e);if(r.v==null)return{v:'–',t:r.why};const T=trend(e.sport),i=T.findIndex(p=>p.e.id===e.id),p=T[i];
    return{v:r.v.toFixed(1),t:`${p?`แนวโน้ม${NAME[e.sport]} ${p.v.toFixed(1)} ±${(1.64*p.sd).toFixed(1)} · `:''}ความมั่นใจ${r.q} · ใช้ ${r.n*2} นาทีที่กำลังนิ่ง ที่ ${Math.round(r.f*100)}% HRR`}}
  const csv=()=>{const o=['date,sport,vo2max_session,vo2max_trend,trend_sd,confidence,name'];for(const s of ['bike','run'])trend(s).forEach(p=>o.push([new Date(p.at).toISOString(),s,p.raw.toFixed(2),p.v.toFixed(2),p.sd.toFixed(2),{สูง:'high',กลาง:'medium',ต่ำ:'low'}[p.q],'"'+(p.e.name||'').replace(/"/g,'""')+'"'].join(',')));return o.join('\n')};

  return{panel,line,csv,cfg,setCfg,ready,blocks,value,list,add,remove,session,trend,change,remote,own,sync,backfill,chart,cost,kind}})();
if(typeof module!=='undefined')module.exports=VO2;
