/* Settings page of the M5 bridge. The board speaks one JSON line at a time, over Bluetooth or the USB cable. */
(()=>{
const $=i=>document.getElementById(i),u=n=>'5652000'+n+'-4d35-4000-8000-566972747561',enc=new TextEncoder;
let send=null,close=null,st=null,scanning=false,heard=0,found=new Map,askT=0,dirty=false;
const msg=t=>{$('msg').textContent=t||''};
const noBle=!navigator.bluetooth,noUsb=!navigator.serial;
$('ble').hidden=noBle;$('usb').hidden=noUsb;if(noBle)$('usb').className='';
if(noBle&&noUsb)msg('เบราว์เซอร์นี้ต่อ M5 ไม่ได้ · บนคอมหรือ Android ใช้ Chrome · บน iPad หรือ iPhone ใช้ Bluefy');

function reader(line){let buf='';const d=new TextDecoder;return b=>{buf+=d.decode(b,{stream:true});let i;while((i=buf.indexOf('\n'))>=0){const l=buf.slice(0,i).trim();buf=buf.slice(i+1);if(l)line(l)}if(buf.length>2000)buf=''}}
function line(l){if(!send)return;if(l[0]==='~')l=l.slice(1);let o;try{o=JSON.parse(l)}catch(e){return}
  if(o.d){found.set(o.d,o);list()}
  else if(o.scan===0){scanning=false;$('scan').disabled=false;$('scan').textContent='ค้นหาอีกครั้ง';if(!found.size)msg('ไม่พบ power meter หรือเทรนเนอร์ · หมุนบันไดให้ตื่น และปิดแอปอื่นที่ต่ออยู่ แล้วค้นหาอีกครั้ง');else msg('แตะชื่อเพื่อเลือก')}
  else if(o.v){heard=Date.now();const first=!st;st=o;show();if(first)msg(o.ta?'':'ต่อกับ M5 แล้ว · กดค้นหา')}}

function show(){const on=!!send&&!!st;$('on').hidden=!on;$('join').hidden=!!send;$('lead').hidden=!!send;if(!on)return;
  $('room').textContent=Array.isArray(st.room)
    ? (st.room[0]/100).toFixed(1)+' °C · '+(st.room[1]/100).toFixed(1)+' %RH'
    : st.room===null?'กำลังรอ SHT · ตรวจสาย Grove':'เฟิร์มแวร์ '+st.v+' · อัปเดตเป็น 1.5';
  const live=st.s!=='none';$('p').textContent=live?st.p:'--';$('c').textContent=live?st.c:'--';$('k').textContent=live?(+st.k).toFixed(1):'--';
  $('tr').textContent=!st.ta?'ยังไม่ได้เลือก':st.t===2?st.tn+' · ต่อแล้ว'+'':'กำลังหา '+st.tn+'… หมุนบันไดให้ตื่น';
  const y=st.y??(st.e?2:0);$('kd').textContent=st.ta&&y?['','Power Meter','Smart Trainer'][y]:'รับจาก';$('mrow').hidden=!(st.e&&st.m>=0);
  $('mo').textContent=st.m===5?'ERG '+st.mv+' W · ทำงานอยู่':st.m===17?'ความชัน '+(st.mv/100).toFixed(1)+'% · ทำงานอยู่':st.m?'คุมแรงต้านอยู่':'ERG ปิดอยู่';
  $('wa').textContent=st.w||st.a?'ต่ออยู่ '+Math.max(1,st.w)+' เครื่อง':'รอนาฬิกาหรือ iPad มาต่อ';
  $('body').hidden=!st.q;if(st.q)st.q.forEach((v,i)=>{const e=$('q'+i);if(!dirty)e.value=v});
  $('forget').hidden=!st.ta;const t=st.s==='test';$('test').textContent=t?'หยุดค่าจำลอง':'ส่งค่าจำลอง 150 W';list()}
function list(){const L=$('list'),a=[...found.values()].sort((x,y)=>y.r-x.r);
  const key=a.map(o=>o.d+o.n+(st&&st.ta===o.d)).join('|');if(L.dataset.k===key)return;L.dataset.k=key;L.textContent='';
  for(const o of a){const li=document.createElement('li'),b=document.createElement('button'),n=document.createElement('span'),s=document.createElement('small'),on=st&&st.ta===o.d;
    n.textContent=o.n||'ไม่มีชื่อ '+o.d;s.textContent=on?'ใช้อยู่':(o.f?'Smart Trainer':'Power Meter')+(o.r>-65?' · ใกล้':'');b.className=on?'on':'';b.append(n,s);
    b.addEventListener('click',()=>{tell('USE '+o.d+' '+o.y+' '+(o.n||''));msg('กำลังให้ M5 ต่อ '+(o.n||o.d)+'…');setTimeout(()=>msg(''),6000)});li.append(b);L.append(li)}}

async function tell(s){if(!send)return;try{await send(enc.encode(s+'\n'))}catch(e){msg('ส่งคำสั่งไม่ได้: '+e.message)}}
function gone(t){const c=close;clearInterval(askT);send=close=st=null;scanning=dirty=false;found.clear();$('scan').disabled=false;$('scan').textContent='ค้นหา';show();msg(t);if(c)c()}
function begin(s,c){send=s;close=c;st=null;heard=0;msg('ต่อแล้ว กำลังอ่านค่า…');show();const t0=Date.now();
  askT=setInterval(()=>{if(!heard&&Date.now()-t0>7000)gone('M5 ไม่ตอบ · ลงโปรแกรมรุ่นล่าสุด จากหน้าติดตั้งก่อน');else if(heard&&Date.now()-heard>9000)gone('M5 เงียบไป · เชื่อมต่อใหม่อีกครั้ง');else if(c.usb)tell('HI')},3000);if(c.usb)tell('HI')}

$('ble').addEventListener('click',async()=>{let dev;
  try{dev=await navigator.bluetooth.requestDevice({filters:[{services:[u(1)]},{namePrefix:'VRide M5'}],optionalServices:[u(1)]});msg('กำลังเชื่อมต่อ…');
    const s=await(await dev.gatt.connect()).getPrimaryService(u(1));let c,e;
    try{c=await s.getCharacteristic(u(4));e=await s.getCharacteristic(u(5))}catch(x){dev.gatt.disconnect();msg('โปรแกรมใน M5 เป็นรุ่นเก่า · ลงรุ่นล่าสุด จากหน้าติดตั้งก่อน');return}
    const r=reader(line);e.addEventListener('characteristicvaluechanged',x=>r(x.target.value));await e.startNotifications();
    const off=()=>{dev.removeEventListener('gattserverdisconnected',lost);if(dev.gatt.connected)dev.gatt.disconnect()},lost=()=>{if(close===off)gone('M5 หลุด · เชื่อมต่อใหม่อีกครั้ง')};
    dev.addEventListener('gattserverdisconnected',lost);begin(b=>c.writeValueWithResponse?c.writeValueWithResponse(b):c.writeValue(b),off)}
  catch(x){if(x.name==='NotFoundError')msg('');else msg('ต่อไม่ได้: '+x.message)}});

$('usb').addEventListener('click',async()=>{let port;
  try{port=await navigator.serial.requestPort();msg('กำลังเชื่อมต่อ…');await port.open({baudRate:115200});
    try{await port.setSignals({dataTerminalReady:false,requestToSend:false})}catch(x){} // or the board stays in reset
    const w=port.writable.getWriter(),rd=port.readable.getReader(),r=reader(line);let ended=false;
    const off=async()=>{if(ended)return;ended=true;try{await rd.cancel()}catch(x){}try{rd.releaseLock();w.releaseLock();await port.close()}catch(x){}};off.usb=true;
    (async()=>{try{for(;;){const{value,done}=await rd.read();if(done)break;r(value)}}catch(x){}if(close===off)gone('สาย USB หลุด · เชื่อมต่อใหม่อีกครั้ง')})();
    begin(b=>w.write(b),off)}
  catch(x){if(x.name==='NotFoundError')msg('');else msg('เปิดพอร์ตไม่ได้: '+x.message+' · ปิดหน้าติดตั้งหรือโปรแกรมอื่นที่ใช้พอร์ตนี้อยู่')}});

$('scan').addEventListener('click',()=>{if(scanning)return;scanning=true;found.clear();list();$('scan').disabled=true;$('scan').textContent='กำลังค้นหา…';msg('หมุนบันไดให้ power meter ตื่น');tell('SCAN');
  setTimeout(()=>{if(scanning)line('{"scan":0}')},16000)});
$('forget').addEventListener('click',()=>{tell('FORGET');msg('เลิกใช้แล้ว · กดค้นหาเพื่อเลือกตัวใหม่')});
for(let i=0;i<4;i++)$('q'+i).addEventListener('input',()=>{dirty=true});
$('save').addEventListener('click',()=>{const a=[0,1,2,3].map(i=>$('q'+i));if(a.some(e=>!e.value||!e.checkValidity()&&!e.validity.stepMismatch)){msg('ค่าไม่อยู่ในช่วง · น้ำหนักตัว 30–200 · จักรยาน 3–30 · CdA 0.15–0.6 · Crr 0.002–0.012');return}
  tell('SET '+a.map(e=>+e.value).join(' '));msg('บันทึกแล้ว');setTimeout(()=>{dirty=false},2500)});
$('test').addEventListener('click',()=>tell(st&&st.s==='test'?'TEST 0':'TEST 1'));
})();
