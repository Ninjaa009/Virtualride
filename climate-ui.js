/* Shared by the finish screen and the local FIT history viewer. */
const ClimateUI=(()=>{
  const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—';
  const clock=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  const modes={none:'ไม่เปิดแอร์หรือพัดลม',ac:'แอร์',fan:'พัดลม',both:'แอร์ + พัดลม',mixed:'เปลี่ยนระหว่างปั่น'};
  const metrics=[
    ['temp','อุณหภูมิ','°C','#ffac56',1],['rh','ความชื้น','%','#54c2ef',1],
    ['dew','จุดน้ำค้าง','°C','#43cea4',1],['power','Power','W','#b19aff',0],['hr','HR','bpm','#ff7285',0]
  ];
  function plot(points,key,color,d){
    let lo=Infinity,hi=-Infinity;
    for(const p of points)if(p[key]!=null){lo=Math.min(lo,p[key]);hi=Math.max(hi,p[key])}
    if(!Number.isFinite(lo))return '<small>ไม่มีข้อมูล</small>';
    const span=Math.max(hi-lo,d?0.2:1),mid=(hi+lo)/2;
    let path='',last=null;
    for(const p of points){
      if(p[key]==null){last=null;continue}
      const x=p.sec/Math.max(1,points.at(-1).sec)*720,y=24-40*(p[key]-mid)/span;
      path+=(last==null||p.sec-last!==1?'M':'L')+x.toFixed(2)+' '+y.toFixed(1);
      last=p.sec;
    }
    return `<svg aria-hidden="true" viewBox="0 0 720 48" preserveAspectRatio="none"><path d="${path}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>
      <small>${fmt(hi,d)}<br>${fmt(lo,d)}</small>`;
  }
  function render(el,a,ftp,ride,save,others){
    const pts=a.points,end=pts.at(-1).sec,z=a.z2;
    const paired=pts.filter(p=>p.hr!=null&&p.power!=null),half=Math.floor(paired.length/2);
    const halfTemp=rows=>{
      const valid=rows.filter(p=>p.temp!=null);
      return valid.length?fmt(valid.reduce((s,p)=>s+p.temp,0)/valid.length):'—';
    };
    const trend=a.drift==null?'':' · อุณหภูมิเฉลี่ยครึ่งแรก → ครึ่งหลัง '+halfTemp(paired.slice(0,half))+' → '+halfTemp(paired.slice(half))+' °C';
    el.className='clim';
    el.innerHTML=`<h2>ROOM · สภาพห้อง</h2>
      <div class="kpi">${[['เฉลี่ย °C',a.temp],['ความชื้น %',a.rh],['จุดน้ำค้าง °C',a.dew],['EF · NP/HR',a.ef,3],['EF drift %',a.drift],['ข้อมูลครบ %',a.coverage*100,0]].map(([name,v,d])=>`<div><small>${name}</small><b>${fmt(v,d)}</b></div>`).join('')}</div>
      <small>EF drift วัดการลดลงของ NP/HR ครึ่งหลังเทียบครึ่งแรก ต้องมี Power และ HR คู่กันอย่างน้อย 20 นาที${trend}</small>
      <div class="tracks">${metrics.map(([key,label,unit,color,d])=>`<div><span>${label}<b></b></span>${plot(pts,key,color,d)}</div>`).join('')}<i></i></div>
      <label>เวลา <output></output> <input type="range" aria-label="เลือกเวลาบนกราฟ" min="0" max="${pts.length-1}" value="0"></label>
      <h3>สภาพการปั่น</h3>
      <select aria-label="สภาพการปั่น"><option value="">ยังไม่ระบุ</option>${Object.entries(modes).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>
      <div class="row"><button type="button">ระบุเวลาเปิดพัดลมตามกราฟ</button><button type="button">ล้างเวลา</button></div>
      <div class="effect"></div><small role="status"></small>
      <h3>Z2 · 56–75% FTP ${ftp?fmt(ftp,0)+' W':''}</h3>
      <small>นับช่วงต่อเนื่องอย่างน้อย 30 วินาทีในช่วงอุณหภูมิเดียวกันและมี HR · เปรียบเทียบเมื่อวัตต์ใกล้กัน ผลต่างอาจมาจากความล้าหรือความหนัก</small>
      <div class="bands"></div><div class="compare"></div>`;
    const q=s=>el.querySelector(s),slider=q('input'),select=q('select'),buttons=el.querySelectorAll('button');
    const values=el.querySelectorAll('.tracks b');
    slider.oninput=()=>{
      const p=pts[+slider.value];
      q('output').textContent=clock(p.sec);
      q('i').style.left=100*p.sec/(end||1)+'%';
      metrics.forEach(([key,,unit,,d],i)=>values[i].textContent=fmt(p[key],d)+' '+unit);
    };
    slider.oninput();
    select.value=ride?.cooling||'';
    let fan=ride?.fanSec??null;
    function effect(){
      buttons[1].hidden=fan==null;
      const out=q('.effect');
      if(fan==null){out.textContent='';return}
      const before=pts.filter(p=>p.sec>=fan-300&&p.sec<fan),after=pts.filter(p=>p.sec>=fan&&p.sec<fan+300);
      out.textContent='เปิดพัดลม '+clock(fan)+' · ';
      if(before.length!==300||after.length!==300){out.textContent+='ต้องมีข้อมูลต่อเนื่องก่อนและหลังฝั่งละ 5 นาที';return}
      const avg=(list,k)=>list.every(p=>p[k]!=null)?list.reduce((s,p)=>s+p[k],0)/300:null;
      out.textContent+='เฉลี่ย 5 นาทีก่อน → หลัง '+['hr','power','temp'].map((k,i)=>fmt(avg(before,k))+' → '+fmt(avg(after,k))+' '+['bpm','W','°C'][i]).join(' · ')+' (ยังสรุปเหตุและผลไม่ได้)';
    }
    effect();
    async function update(){
      effect();
      const status=q('[role=status]');
      try{await save({cooling:select.value,fanSec:fan,z2:z});status.textContent='บันทึกในเครื่องแล้ว'}
      catch{status.textContent='บันทึกไม่ได้ ข้อมูลนี้จะแสดงชั่วคราว'}
    }
    select.onchange=update;
    buttons[0].onclick=()=>{fan=pts[+slider.value].sec;if(fan>0)select.value='mixed';update()};
    buttons[1].onclick=()=>{fan=null;update()};
    el.hidden=false;
    if(!z.seconds){q('.bands').textContent='ยังไม่มีช่วง Z2 ที่เข้าเกณฑ์';return}
    q('.bands').innerHTML=a.bins.map(b=>`<div><span>${b.label}</span><meter min="0" max="${z.seconds}" value="${b.seconds}"></meter> ${clock(b.seconds)} · EF ${fmt(b.ef,3)}</div>`).join('');
    const compare=q('.compare');
    const row=(name,x)=>`<tr><td>${name}</td><td>${clock(x.seconds)}</td><td>${fmt(x.temp)}</td><td>${fmt(x.rh,0)}</td><td>${fmt(x.power,0)}</td><td>${fmt(x.hr,0)}</td><td>${fmt(x.ef,3)}</td></tr>`;
    compare.innerHTML='<div class="lwrap"><table class="ltab"><thead><tr><th>การปั่น</th><th>นาที</th><th>°C</th><th>%</th><th>W</th><th>HR</th><th>EF</th></tr></thead><tbody>'+row('ครั้งนี้',z)+'</tbody></table></div><small>ระบุสภาพการปั่นในประวัติครั้งอื่นเพื่อเทียบ Z2</small>';
    const table=compare.querySelector('tbody');
    others().then(list=>{
      if(!list.length||!el.contains(compare))return;
      list.sort((x,y)=>y.id-x.id);
      const pick=document.createElement('select');
      pick.setAttribute('aria-label','เลือกครั้งที่ต้องการเทียบ Z2');
      list.forEach((r,i)=>pick.add(new Option(new Date(r.id*1000).toLocaleString('th-TH')+' · '+modes[r.cooling],i)));
      pick.onchange=()=>table.innerHTML=row('ครั้งนี้',z)+row('เทียบ',list[+pick.value].z2);
      compare.querySelector('small').replaceWith(pick);pick.onchange();
    }).catch(()=>compare.querySelector('small').textContent='โหลดประวัติไม่ได้');
  }
  return {render};
})();
