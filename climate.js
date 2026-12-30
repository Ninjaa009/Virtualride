/* Room conditions and cycling efficiency from Virtual Ride's 1 Hz samples. */
var Climate=(function(core){
  const tempIndex=core.EXT.findIndex(e=>e[0]==='temp');
  const rhIndex=core.EXT.findIndex(e=>e[0]==='rh');

  // Magnus approximation over water. At 0% RH no finite dew point exists.
  function dew(temp,rh){
    if(!Number.isFinite(temp)||temp<=-243.12||!Number.isFinite(rh)||rh<=0||rh>100)return null;
    const gamma=Math.log(rh/100)+17.62*temp/(243.12+temp);
    const result=243.12*gamma/(17.62-gamma);
    return Number.isFinite(result)?result:null;
  }

  function mean(points,key){
    let sum=0,count=0;
    for(const p of points)if(p[key]!=null){sum+=p[key];count++}
    return count?sum/count:null;
  }

  // Same NP / mean HR definition as the EF tile, with both metrics paired.
  function efficiency(rows){
    if(!rows.length)return null;
    return core.np(rows)/(rows.reduce((sum,row)=>sum+row[7],0)/rows.length);
  }

  function totals(){
    return {seconds:0,power:0,hr:0,temp:0,rh:0,rhCount:0,windows:0,sum4:0};
  }
  // Pool fourth powers by the number of 30 s windows in each run.
  // This keeps even a single missing second from joining separate efforts.
  function summarize(t){
    const n=t.seconds,hr=n?t.hr/n:null;
    return {seconds:n,power:n?t.power/n:null,hr,temp:n?t.temp/n:null,
      rh:t.rhCount?t.rh/t.rhCount:null,ef:n?Math.pow(t.sum4/t.windows,0.25)/hr:null};
  }

  function analyze(samples,ftp){
    const paired=[],groups=new Map(),all=totals();
    let covered=0,run=[],band=null;
    function flush(){
      // Only keep continuous bouts in one 2 °C band long enough for NP.
      if(run.length>=30){
        if(!groups.has(band))groups.set(band,totals());
        const windows=run.length-29,sum4=windows*Math.pow(core.np(run),4);
        for(const t of [groups.get(band),all]){
          t.seconds+=run.length;
          t.windows+=windows;
          t.sum4+=sum4;
          for(const row of run){
            t.power+=row[6];
            t.hr+=row[7];
            t.temp+=row[15][tempIndex];
            const rh=row[15][rhIndex];
            if(Number.isFinite(rh)&&rh>=0&&rh<=100){t.rh+=rh;t.rhCount++}
          }
        }
      }
      run=[];
    }
    const points=samples.map((row,i)=>{
      const extras=row[15]||[],t=extras[tempIndex],h=extras[rhIndex];
      const temp=Number.isFinite(t)?t:null;
      const rh=Number.isFinite(h)&&h>=0&&h<=100?h:null;
      const power=Number.isFinite(row[6])&&row[6]>=0?row[6]:null;
      const hr=Number.isFinite(row[7])&&row[7]>0?row[7]:null;
      if(temp!=null&&rh!=null)covered++;
      if(power!=null&&hr!=null)paired.push(row);
      const z2=temp!=null&&hr!=null&&power!=null&&Number.isFinite(ftp)&&ftp>0&&
        power*100>=56*ftp&&power*100<=75*ftp;
      const next=z2?2*Math.floor(temp/2):null;
      if(run.length&&(next!==band||row[0]-samples[i-1][0]!==1))flush();
      band=next;
      if(z2)run.push(row);
      return {sec:row[0]-samples[0][0],temp,rh,dew:dew(temp,rh),power,hr};
    });
    flush();
    const bins=Array.from(groups.keys()).sort((a,b)=>a-b).map(low=>{
      const {ef,seconds}=summarize(groups.get(low));
      return {label:low+'–<'+(low+2)+' °C',ef,seconds};
    });
    // Match the ride report's minimum of ten minutes per half.
    const half=Math.floor(paired.length/2);
    let drift=null;
    if(half>=600){
      const first=efficiency(paired.slice(0,half));
      if(first>0)drift=100*(1-efficiency(paired.slice(half))/first);
    }
    return {temp:mean(points,'temp'),rh:mean(points,'rh'),dew:mean(points,'dew'),
      ef:efficiency(paired),drift,points,bins,z2:summarize(all),coverage:points.length?covered/points.length:0};
  }
  return {dew,analyze};
})(typeof module!=='undefined'?require('./core.js'):VR);
if(typeof module!=='undefined')module.exports=Climate;
