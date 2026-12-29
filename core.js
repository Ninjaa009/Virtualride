/* Virtual Ride — pure functions (no DOM). Loaded by the page and by node tests.
   Sample layout: [ts(unix s), lat|null, lon|null, ele|null, odo(m), v(m/s), power, hr|null, cad|null, rr[]|0, a1|null, target|null, artifact%|null, balance %|null, 1 when that % is the left leg (0: the meter does not say which), extras|null: values of VR.EXT in that order] */
var VR = (function(){
  var FIT_EPOCH = 631065600;

  /* ---------- geometry & route ---------- */
  function hav(a1,o1,a2,o2){var R=6371008.8,r=Math.PI/180,dA=(a2-a1)*r,dO=(o2-o1)*r;var h=Math.sin(dA/2)*Math.sin(dA/2)+Math.cos(a1*r)*Math.cos(a2*r)*Math.sin(dO/2)*Math.sin(dO/2);return 2*R*Math.asin(Math.min(1,Math.sqrt(h)))}
  function smooth(ele,cum,w){var out=new Array(ele.length),lo=0,hi=0,sum=0,n=0;
    for(var i=0;i<ele.length;i++){
      while(hi<ele.length&&cum[hi]<=cum[i]+w){sum+=ele[hi];n++;hi++}
      while(cum[lo]<cum[i]-w){sum-=ele[lo];n--;lo++}
      out[i]=sum/n}
    return out}
  function buildRoute(pts,name){
    var lat=[],lon=[],ele=[],cum=[];
    for(var k=0;k<pts.length;k++){var p=pts[k];if(!isFinite(p.lat)||!isFinite(p.lon))continue;
      if(lat.length){var dd=hav(lat[lat.length-1],lon[lon.length-1],p.lat,p.lon);if(dd<0.5)continue;cum.push(cum[cum.length-1]+dd)}else cum.push(0);
      lat.push(p.lat);lon.push(p.lon);ele.push(p.ele)}
    if(lat.length<2)throw new Error('ไม่พบจุดพิกัดในไฟล์ GPX');
    var last=0,f=ele.find(function(e){return isFinite(e)});if(f!==undefined)last=f;
    for(var i=0;i<ele.length;i++){if(isFinite(ele[i]))last=ele[i];else ele[i]=last}
    var sm=smooth(ele,cum,25),asc=0;for(i=1;i<sm.length;i++)if(sm[i]>sm[i-1])asc+=sm[i]-sm[i-1];
    return {name:name,lat:lat,lon:lon,ele:sm,cum:cum,total:cum[cum.length-1],asc:asc}}
  function at(r,d){var c=r.cum,lo=0,hi=c.length-1;
    if(d<=0)return pt(r,0,0);if(d>=r.total)return pt(r,hi-1,1);
    while(hi-lo>1){var m=(lo+hi)>>1;if(c[m]<=d)lo=m;else hi=m}
    return pt(r,lo,(d-c[lo])/((c[lo+1]-c[lo])||1))}
  function pt(r,i,t){return{lat:r.lat[i]+(r.lat[i+1]-r.lat[i])*t,lon:r.lon[i]+(r.lon[i+1]-r.lon[i])*t,ele:r.ele[i]+(r.ele[i+1]-r.ele[i])*t}}
  function grade(r,d){var h=40,a=d-h,b=d+h;if(r.total<2*h)return 0;
    if(a<0){a=0;b=2*h}if(b>r.total){b=r.total;a=b-2*h}
    var g=(at(r,b).ele-at(r,a).ele)/(b-a);return Math.max(-0.25,Math.min(0.25,g))}
  /* grade of the next `len` metres split in `cells` pieces; wraps when loop */
  function gradeAhead(r,d,len,cells,loop){var out=[],step=len/cells;
    for(var i=0;i<cells;i++){var a=d+i*step,b=a+step;
      if(!loop&&a>=r.total){out.push(null);continue}
      if(loop){a%=r.total;b=a+step;if(b>r.total){out.push(grade(r,a+step/2));continue}}
      b=Math.min(b,r.total);if(b-a<5){out.push(null);continue}
      out.push(Math.max(-0.25,Math.min(0.25,(at(r,b).ele-at(r,a).ele)/(b-a))))}
    return out}

  /* ---------- physics: m·1.03·dv/dt = 0.976·P/v − m·g·(sinθ+Crr·cosθ) − ½ρ·CdA·v² ---------- */
  function step(s,p,dt){var th=Math.atan(p.grade),n=Math.max(1,Math.ceil(dt/0.05)),h=dt/n;
    for(var k=0;k<n;k++){var v=s.v;
      var F=p.P*0.976/Math.max(v,1)-p.m*9.81*(Math.sin(th)+p.crr*Math.cos(th))-0.5*1.2*p.cda*v*v;
      s.v=Math.max(0,v+F/(p.m*1.03)*h);s.d+=s.v*h;s.odo+=s.v*h}
    return s}

  /* ---------- analysis ---------- */
  /* split samples into contiguous 1 Hz runs so rolling windows never bridge a pause */
  function runs(sm){var out=[],cur=[];for(var i=0;i<sm.length;i++){if(cur.length&&sm[i][0]-sm[i-1][0]>2){out.push(cur);cur=[]}cur.push(sm[i][6]||0)}if(cur.length)out.push(cur);return out}
  function np(sm){var rs=runs(sm),s4=0,n=0,tot=0,cnt=0;
    rs.forEach(function(p){for(var i=0;i<p.length;i++){tot+=p[i];cnt++}
      if(p.length<30)return;var w=0;for(i=0;i<p.length;i++){w+=p[i];if(i>=30)w-=p[i-30];if(i>=29){var a=w/30;s4+=a*a*a*a;n++}}});
    if(!n)return cnt?tot/cnt:0;return Math.pow(s4/n,0.25)}
  function best(sm,sec){var rs=runs(sm),b=0;
    rs.forEach(function(p){if(p.length<sec)return;var w=0;for(var i=0;i<p.length;i++){w+=p[i];if(i>=sec)w-=p[i-sec];if(i>=sec-1&&w/sec>b)b=w/sec}});
    return b||null}
  var PZ=[0.55,0.75,0.90,1.05,1.20,1.50],HZ=[0.81,0.90,0.94,1.00];
  function zoneOf(v,lims,ref){for(var i=0;i<lims.length;i++)if(v<lims[i]*ref)return i;return lims.length}
  /* mean pedal balance weighted by power, so coasting does not count: {p: %, left: p is the left leg} or null */
  function balance(sm){var s=0,w=0,left=true;sm.forEach(function(x){if(x[13]!=null&&x[6]>0){s+=x[13]*x[6];w+=x[6];if(!x[14])left=false}});
    return w?{p:s/w,left:left}:null}
  /* FIT left_right_balance: 7 bits of whole % (per second) or 14 bits of 0.01 % (lap, session); the top bit says the value is the right leg */
  function fitBal(p,left,big){if(p==null)return big?0xFFFF:0xFF;var k=big?100:1,t=big?0x8000:0x80;return left?t|Math.round((100-p)*k):Math.round(p*k)}
  function readBal(v,big){if(v==null||v===(big?0xFFFF:0xFF))return null;var k=big?100:1,p=(v&(big?0x3FFF:0x7F))/k;return v&(big?0x8000:0x80)?{p:100-p,left:true}:{p:p,left:false}}
  /* HR where DFA a1 crosses 0.75 (linear fit a1 = m·hr + b on ramp-like data) */
  function a1Threshold(sm,target){target=target||0.75;var xs=[],ys=[];
    sm.forEach(function(s){if(s[7]&&s[10]!=null&&s[10]>0.25&&s[10]<1.5){xs.push(s[7]);ys.push(s[10])}});
    if(xs.length<60)return null;
    var n=xs.length,mx=0,my=0,i;for(i=0;i<n;i++){mx+=xs[i];my+=ys[i]}mx/=n;my/=n;
    var sxx=0,sxy=0,syy=0;for(i=0;i<n;i++){sxx+=(xs[i]-mx)*(xs[i]-mx);sxy+=(xs[i]-mx)*(ys[i]-my);syy+=(ys[i]-my)*(ys[i]-my)}
    var lo=Math.min.apply(null,xs),hi=Math.max.apply(null,xs);
    if(sxx<=0||hi-lo<15)return {n:n,why:'range'};
    var m=sxy/sxx,b=my-m*mx,r2=syy>0?(sxy*sxy)/(sxx*syy):0;
    if(m>=0)return {n:n,why:'slope'};
    var hr=(target-b)/m;
    return {hr:hr,n:n,r2:r2,m:m,b:b,inRange:hr>=lo-5&&hr<=hi+5}}
  function stats(sm,ftp,lthr){
    var n=sm.length,o={t:n,elapsed:n?sm[n-1][0]-sm[0][0]+1:0,km:n?(sm[n-1][4]-sm[0][4])/1000:0};
    var p=0,mp=0,h=0,hn=0,mh=0,c=0,cn=0,mv=0,pz=[0,0,0,0,0,0,0],hz=[0,0,0,0,0],asc=0;
    for(var i=0;i<n;i++){var s=sm[i];p+=s[6]||0;if(s[6]>mp)mp=s[6];if(s[5]>mv)mv=s[5];
      if(s[7]){h+=s[7];hn++;if(s[7]>mh)mh=s[7];if(lthr)hz[zoneOf(s[7],HZ,lthr)]++}
      if(s[8]){c+=s[8];cn++}
      if(ftp)pz[zoneOf(s[6]||0,PZ,ftp)]++;
      if(i&&s[3]!=null&&sm[i-1][3]!=null&&s[3]>sm[i-1][3])asc+=s[3]-sm[i-1][3]}
    o.ap=n?p/n:0;o.maxP=mp;o.ahr=hn?h/hn:0;o.maxhr=mh;o.acad=cn?c/cn:0;o.maxV=mv;o.asc=asc;
    o.spd=n?o.km*1000/n*3.6:0;o.np=np(sm);
    o.if=ftp?o.np/ftp:0;o.tss=ftp?n*o.np*o.if/(ftp*3600)*100:0;
    o.best={s5:best(sm,5),m1:best(sm,60),m5:best(sm,300),m20:best(sm,1200)};
    o.pz=pz;o.hz=hz;o.a1=a1Threshold(sm);
    return o}

  /* ---------- FIT ---------- */
  var TBL=[0x0000,0xCC01,0xD801,0x1400,0xF001,0x3C00,0x2800,0xE401,0xA001,0x6C00,0x7800,0xB401,0x5000,0x9C01,0x8801,0x4400];
  function crc16(bytes,from,to){var c=0;for(var i=from;i<to;i++){var b=bytes[i],t=TBL[c&15];c=(c>>4)&0x0FFF;c=c^t^TBL[b&15];t=TBL[c&15];c=(c>>4)&0x0FFF;c=c^t^TBL[(b>>4)&15]}return c}
  /* what a power meter may send besides watts, cadence and balance: key in parseCPM, name in the FIT file (15 characters at most), unit */
  function roomValue(room,key,now){
    var item=room && room[key];
    return item && now-item.time<15000 ? item.value : null;
  }
  var EXT=[['tq','Torque','Nm'],['fmax','Max force','N'],['fmin','Min force','N'],['tmax','Max torque','Nm'],['tmin','Min torque','Nm'],
    ['amax','Max angle','deg'],['amin','Min angle','deg'],['tds','Top dead spot','deg'],['bds','Bottom dead spt','deg'],['kj','Meter energy','kJ'],['temp','Room temp','degC'],['rh','Room humidity','%']];
  /* opt: {tzOffsetSec, ftp, lthr, laps:[startIndex...], lapTrig:[0 manual|1 time|...]} */
  function buildFIT(sm,opt){
    opt=opt||{};
    if(!sm.length)throw new Error('ไม่มีข้อมูลการปั่น');
    var B=[],defs={};
    function w(v,n){v=Math.round(v)>>>0;for(var i=0;i<n;i++)B.push((v>>>(8*i))&255)}
    function def(l,g,f){defs[l]=f;B.push(0x40|l,0,0,g&255,(g>>8)&255,f.length);f.forEach(function(x){B.push(x[0],x[1],x[2])})}
    function dat(l,vals){B.push(l);defs[l].forEach(function(f,i){w(vals[i],f[1])})}
    var devDefs={};
    function defDev(l,g,f,dv){defs[l]=f;devDefs[l]=dv;B.push(0x60|l,0,0,g&255,(g>>8)&255,f.length);f.forEach(function(x){B.push(x[0],x[1],x[2])});B.push(dv.length);dv.forEach(function(x){B.push(x[0],x[1],x[2])})}
    var f32=new DataView(new ArrayBuffer(4));
    function wf(v){if(v==null||!isFinite(v)){B.push(255,255,255,255);return}f32.setFloat32(0,v,true);for(var i=0;i<4;i++)B.push(f32.getUint8(i))}
    function wstr(t,n){for(var i=0;i<n;i++)B.push(i<t.length?t.charCodeAt(i)&127:0)}
    var E=0,U8=2,U16=0x84,S32=0x85,U32=0x86,U32Z=0x8C;
    function ft(u){return Math.floor(u)-FIT_EPOCH}
    function c16(v){return Math.max(0,Math.min(65534,v))}
    var n=sm.length,first=sm[0][0],last=sm[n-1][0],tz=opt.tzOffsetSec||0,ftp=opt.ftp||0;
    var S=stats(sm,ftp,opt.lthr);
    var timer=n*1000,elapsed=(last-first+1)*1000,dist=sm[n-1][4]-sm[0][4],odo0=sm[0][4];
    def(0,0,[[0,1,E],[1,2,U16],[2,2,U16],[3,4,U32Z],[4,4,U32]]);
    dat(0,[4,255,1,(opt.serial||20261209)>>>0,ft(first)]);
    /* DFA a1 + artifact % as developer fields "Alpha1"/"Artifacts" (the names intervals.icu reads from alphaHRV-style files) */
    var hasA1=sm.some(function(x){return x[10]!=null});
    var ext=EXT.map(function(e,i){return i}).filter(function(i){return sm.some(function(x){return x[15]&&x[15][i]!=null})});
    if(hasA1||ext.length){
      B.push(0x47,0,0,207&255,0,3, 1,16,0x0D, 2,2,U16, 3,1,U8);
      B.push(0x07);for(var q=0;q<16;q++)B.push([0x56,0x52,0x2D,0x41,0x31][q]||q);w(255,2);B.push(0);
      B.push(0x48,0,0,206&255,0,6, 0,1,U8, 1,1,U8, 2,1,U8, 3,16,0x07, 8,8,0x07, 14,2,U16);
      if(hasA1){B.push(0x08,0,0,0x88);wstr('Alpha1',16);wstr('',8);w(20,2);
        B.push(0x08,0,1,0x88);wstr('Artifacts',16);wstr('%',8);w(20,2)}
      ext.forEach(function(i){B.push(0x08,0,i+2,0x88);wstr(EXT[i][1],16);wstr(EXT[i][2],8);w(20,2)})}
    def(1,21,[[253,4,U32],[0,1,E],[1,1,E]]);
    dat(1,[ft(first),0,0]);
    var RF=[[253,4,U32],[0,4,S32],[1,4,S32],[2,2,U16],[5,4,U32],[6,2,U16],[7,2,U16],[3,1,U8],[4,1,U8]];
    var hasBal=sm.some(function(x){return x[13]!=null});
    if(hasBal)RF.push([30,1,U8]);
    if(hasA1||ext.length)defDev(2,20,RF,(hasA1?[[0,4,0],[1,4,0]]:[]).concat(ext.map(function(i){return [i+2,4,0]})));else def(2,20,RF);
    var SC=2147483648/180,hrvDef=false;
    for(var i=0;i<n;i++){var s=sm[i];
      if(i&&s[0]-sm[i-1][0]>1){dat(1,[ft(sm[i-1][0]),0,4]);dat(1,[ft(s[0]),0,0])}
      var gps=s[1]!=null&&s[2]!=null;
      dat(2,[ft(s[0]),gps?s[1]*SC:0x7FFFFFFF,gps?s[2]*SC:0x7FFFFFFF,s[3]!=null?c16((s[3]+500)*5):0xFFFF,(s[4]-odo0)*100,Math.min(65534,s[5]*1000),c16(s[6]||0),s[7]?Math.min(254,s[7]):255,s[8]!=null?Math.min(254,s[8]):255].concat(hasBal?[fitBal(s[13],s[14])]:[]));
      if(hasA1){wf(s[10]);wf(s[10]!=null&&s[12]!=null?s[12]:null)}
      ext.forEach(function(i){wf(s[15]?s[15][i]:null)});
      var rr=s[9];
      if(rr&&rr.length){
        if(!hrvDef){def(6,78,[[0,10,U16]]);hrvDef=true}
        for(var k=0;k<rr.length;k+=5){B.push(6);for(var j=0;j<5;j++){var v=rr[k+j];w(v!=null?Math.min(65534,v):0xFFFF,2)}}}}
    dat(1,[ft(last),0,4]);
    /* laps */
    var L=(opt.laps&&opt.laps.length?opt.laps.slice():[0]).filter(function(x){return x>=0&&x<n}).sort(function(a,b){return a-b});
    if(L[0]!==0)L.unshift(0);
    L=L.filter(function(x,ix){return ix===0||x!==L[ix-1]});
    def(3,19,[[254,2,U16],[253,4,U32],[2,4,U32],[7,4,U32],[8,4,U32],[9,4,U32],[0,1,E],[1,1,E],[24,1,E],[19,2,U16],[20,2,U16],[33,2,U16],[15,1,U8],[16,1,U8],[17,1,U8],[13,2,U16],[14,2,U16]].concat(hasBal?[[34,2,U16]]:[]));
    function big(x){var b=balance(x);return hasBal?[b?fitBal(b.p,b.left,true):0xFFFF]:[]}
    L.forEach(function(a,ix){var b=ix+1<L.length?L[ix+1]:n,seg=sm.slice(a,b),ls=stats(seg,ftp),t0=seg[0][0],t1=seg[seg.length-1][0];
      dat(3,[ix,ft(t1),ft(t0),(t1-t0+1)*1000,seg.length*1000,(seg[seg.length-1][4]-seg[0][4])*100,9,1,(opt.lapTrig&&opt.lapTrig[ix]!=null)?opt.lapTrig[ix]:(ix===L.length-1?7:0),
        c16(ls.ap),c16(ls.maxP),c16(ls.np),ls.ahr?Math.min(254,ls.ahr):255,ls.maxhr?Math.min(254,ls.maxhr):255,ls.acad?Math.min(254,ls.acad):255,c16(ls.spd/3.6*1000),c16(ls.maxV*1000)].concat(big(seg)))});
    def(4,18,[[254,2,U16],[253,4,U32],[2,4,U32],[7,4,U32],[8,4,U32],[9,4,U32],[5,1,E],[6,1,E],[0,1,E],[1,1,E],[25,2,U16],[26,2,U16],[20,2,U16],[21,2,U16],[16,1,U8],[17,1,U8],[18,1,U8],[22,2,U16],[14,2,U16],[15,2,U16],[34,2,U16],[35,2,U16],[36,2,U16],[45,2,U16]].concat(hasBal?[[37,2,U16]]:[]));
    dat(4,[0,ft(last),ft(first),elapsed,timer,dist*100,2,58,8,1,0,L.length,c16(S.ap),c16(S.maxP),S.ahr?S.ahr:255,S.maxhr?S.maxhr:255,S.acad?S.acad:255,c16(S.asc),c16(S.spd/3.6*1000),c16(S.maxV*1000),
      c16(S.np),ftp?c16(S.tss*10):0xFFFF,ftp?c16(S.if*1000):0xFFFF,ftp?c16(ftp):0xFFFF].concat(big(sm)));
    def(5,34,[[253,4,U32],[0,4,U32],[1,2,U16],[2,1,E],[3,1,E],[4,1,E],[5,4,U32]]);
    dat(5,[ft(last),timer,1,0,26,1,ft(last)+tz]);
    var out=new Uint8Array(14+B.length+2),dv=new DataView(out.buffer);
    out[0]=14;out[1]=0x10;dv.setUint16(2,2132,true);dv.setUint32(4,B.length,true);out[8]=46;out[9]=70;out[10]=73;out[11]=84;
    dv.setUint16(12,crc16(out,0,12),true);
    out.set(B,14);
    dv.setUint16(14+B.length,crc16(out,0,14+B.length),true);
    return out}

  /* ---------- ERG that lets the legs recover ----------
     Keeps ERG on but asks for easy watts while the rider is stopped or paused, or when cadence falls under 50 rpm for 2.5 s;
     once the legs turn again (60 rpm for 2 s) the target comes back over 15 s.
     s = {easy, lowT, okT, upT} is kept by the caller; i = {t ms, tgt W, cad rpm or null, power W, moving, ftp}. Returns watts to send. */
  var ERG={LOW:50,OK:60,LOW_MS:2500,OK_MS:2000,UP_MS:15000};
  function ergEase(s,i){
    var easy=Math.min(i.tgt,Math.max(50,Math.round(i.ftp*0.4))),
      lost=i.cad===0&&i.power>=easy*0.5,cad=lost?null:i.cad,       // 0 rpm at real power is a cadence reading gone missing
      low=cad!=null?cad<ERG.LOW:i.power<easy*0.3,ok=cad!=null?cad>=ERG.OK:i.power>=easy*0.5;
    if(!i.moving){s.easy=true;s.okT=s.lowT=null;return easy}
    if(s.easy){
      if(!ok){s.okT=null;return easy}
      if(s.okT==null)s.okT=i.t;
      if(i.t-s.okT<ERG.OK_MS)return easy;
      s.easy=false;s.lowT=null;s.upT=i.t}
    if(low){if(s.lowT==null)s.lowT=i.t;if(i.t-s.lowT>=ERG.LOW_MS){s.easy=true;s.okT=null;return easy}}else s.lowT=null;
    var f=s.upT==null?1:(i.t-s.upT)/ERG.UP_MS;
    if(f>=1){s.upT=null;return i.tgt}
    return easy+(i.tgt-easy)*f}

  /* ---------- BLE parsers ---------- */
  function parseIBD(dv){var f=dv.getUint16(0,true),o=2,r={};
    if(!(f&1)){r.speed=dv.getUint16(o,true)/100;o+=2}
    if(f&2)o+=2;
    if(f&4){r.cad=dv.getUint16(o,true)/2;o+=2}
    if(f&8)o+=2;if(f&16)o+=3;if(f&32)o+=2;
    if(f&64){r.power=dv.getInt16(o,true);o+=2}
    if(f&128)o+=2;if(f&256)o+=5;
    if(f&512&&o<dv.byteLength){r.hr=dv.getUint8(o);o+=1}
    return r}
  function parseCPM(dv){var f=dv.getUint16(0,true),r={power:dv.getInt16(2,true)},o=4;
    if(f&1){var b=dv.getUint8(o++);if(b<=200){r.bal=b/2;r.balL=!!(f&2)}}   // 0xFF and the like: no value
    function has(bit,n){if(!(f&bit))return false;var p=o;o+=n;return p+n<=dv.byteLength?(at=p,true):false}
    var at=0;
    if(has(4,2)){r.at=dv.getUint16(at,true)/32;r.atCrank=!!(f&8)}           // sum of torque, Nm; from the crank or from the wheel
    has(16,6);
    if(has(32,4)){r.crank=dv.getUint16(at,true);r.crankT=dv.getUint16(at+2,true)}
    if(has(64,4)){r.fmax=dv.getInt16(at,true);r.fmin=dv.getInt16(at+2,true)}
    if(has(128,4)){r.tmax=dv.getInt16(at,true)/32;r.tmin=dv.getInt16(at+2,true)/32}
    if(has(256,3)){r.amax=dv.getUint8(at)|(dv.getUint8(at+1)&15)<<8;r.amin=dv.getUint8(at+1)>>4|dv.getUint8(at+2)<<4}
    if(has(512,2))r.tds=dv.getUint16(at,true);
    if(has(1024,2))r.bds=dv.getUint16(at,true);
    if(has(2048,2))r.kj=dv.getUint16(at,true);
    return r}
  /* names of what a Cycling Power Measurement packet carries besides power (flag bits 0-11; bits 1 and 3 only qualify the one before) */
  var CPM_F={0:'L/R balance',2:'torque',4:'wheel',5:'cadence',6:'max/min force',7:'max/min torque',8:'max/min angle',9:'top dead spot',10:'bottom dead spot',11:'energy'};
  function cpmFields(f){return Object.keys(CPM_F).filter(function(b){return f>>b&1}).map(function(b){return CPM_F[b]})}
  function parseHR(dv){var f=dv.getUint8(0),o,hr,rr=[];
    if(f&1){hr=dv.getUint16(1,true);o=3}else{hr=dv.getUint8(1);o=2}
    if(f&8)o+=2;
    if(f&16)for(;o+1<dv.byteLength;o+=2)rr.push(dv.getUint16(o,true)*1000/1024);
    return {hr:hr,rr:rr}}
  /* FTMS control point indication [0x80, opcode, result] */
  var CP_RES={1:'สำเร็จ',2:'ไม่รองรับคำสั่ง',3:'ค่าไม่ถูกต้อง',4:'ล้มเหลว',5:'ไม่ได้รับสิทธิ์ควบคุม'};
  function parseCP(dv){if(dv.byteLength<3||dv.getUint8(0)!==0x80)return null;var r=dv.getUint8(2);return {op:dv.getUint8(1),code:r,ok:r===1,text:CP_RES[r]||('รหัส '+r)}}

  /* ---------- HRV ---------- */
  function dfa(rr){var n=rr.length;if(n<60)return null;
    var m=0,i,t;for(i=0;i<n;i++)m+=rr[i];m/=n;
    var y=new Float64Array(n),c=0;for(i=0;i<n;i++){c+=rr[i]-m;y[i]=c}
    var xs=[],ys=[];
    for(var s=4;s<=16;s++){var nb=Math.floor(n/s);if(nb<2)continue;var tot=0;
      for(var b=0;b<nb;b++){var o=b*s,st=0,sy=0,stt=0,sty=0;
        for(t=0;t<s;t++){var v=y[o+t];st+=t;sy+=v;stt+=t*t;sty+=t*v}
        var sl=(s*sty-st*sy)/(s*stt-st*st),ic=(sy-sl*st)/s;
        for(t=0;t<s;t++){var r=y[o+t]-(ic+sl*t);tot+=r*r}}
      var F=Math.sqrt(tot/(nb*s));if(F>0){xs.push(Math.log10(s));ys.push(Math.log10(F))}}
    if(xs.length<3)return null;
    var k=xs.length,mx=0,my=0;for(i=0;i<k;i++){mx+=xs[i];my+=ys[i]}mx/=k;my/=k;
    var nu=0,de=0;for(i=0;i<k;i++){nu+=(xs[i]-mx)*(ys[i]-my);de+=(xs[i]-mx)*(xs[i]-mx)}
    return nu/de}

  /* ---------- intervals.icu workout_doc → flat segments [{d,a,b,t}] (watts; null = no power target) ---------- */
  var ZONE=[0,50,65,83,98,113,135,160];
  function flattenWorkout(doc,ftpFallback){
    var F=(doc&&doc.ftp)||ftpFallback,out=[];
    function w(p,v){if(v==null)return null;switch(p.units){case '%ftp':return v*F/100;case 'w':return v;case 'power_zone':return F*(ZONE[Math.round(v)]||60)/100;default:return null}}
    function walk(steps){(steps||[]).forEach(function(s){
      if(s.steps){var r=s.reps||1;for(var i=0;i<r;i++)walk(s.steps);return}
      var d=s.duration||(s.distance?s.distance/8.33:0);if(!d)return;
      var p=(s._power&&s._power.units)?s._power:s.power,a=null,b=null;
      if(p){if(p.start!=null||p.end!=null){a=w(p,p.start!=null?p.start:p.end);b=w(p,p.end!=null?p.end:p.start);
          if(!s.ramp&&a!=null&&b!=null){a=b=(a+b)/2}}
        else a=b=w(p,p.value)}
      out.push({d:d,a:a,b:b,t:s.text||(s.warmup?'Warm-up':s.cooldown?'Cooldown':'')})})}
    walk(doc&&doc.steps);return out}
  /* HR cap written in a plan's text, e.g. "cap 144" or "HR ≤ 132" */
  function hrCapFrom(text){if(!text)return null;var m=String(text).match(/cap\s*(\d{2,3})/i)||String(text).match(/HR\s*[≤<]=?\s*(\d{2,3})/i);var v=m?+m[1]:null;return v&&v>80&&v<220?v:null}

  return {hav:hav,buildRoute:buildRoute,at:at,grade:grade,gradeAhead:gradeAhead,step:step,np:np,best:best,stats:stats,a1Threshold:a1Threshold,
    roomValue:roomValue,ergEase:ergEase,buildFIT:buildFIT,crc16:crc16,parseIBD:parseIBD,parseCPM:parseCPM,cpmFields:cpmFields,EXT:EXT,balance:balance,readBal:readBal,parseHR:parseHR,parseCP:parseCP,dfa:dfa,flattenWorkout:flattenWorkout,hrCapFrom:hrCapFrom,PZ:PZ,HZ:HZ}
})();
if(typeof module!=='undefined')module.exports=VR;
