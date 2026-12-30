const test=require('node:test'),assert=require('node:assert/strict');
const Climate=require('../climate.js');
function sample(sec,temp=25,rh=50,power=120,hr=100){
  const row=[1700000000+sec];
  row[6]=power;row[7]=hr;row[15]=[];
  row[15][10]=temp;row[15][11]=rh;
  return row;
}
const series=(length,make)=>Array.from({length},(_,i)=>make(i));
test('Magnus dew point uses percent RH and Celsius',()=>{
  assert.ok(Math.abs(Climate.dew(25,50)-13.85)<0.02);
  assert.equal(Climate.dew(0,100),0);
  for(const h of [null,NaN,0,-1,101])assert.equal(Climate.dew(20,h),null);
  assert.equal(Climate.dew(null,70),null);
});
test('absent readings remain null and coverage requires both channels',()=>{
  assert.deepEqual(Climate.analyze([]),{temp:null,rh:null,dew:null,ef:null,drift:null,points:[],bins:[],z2:{seconds:0,power:null,hr:null,temp:null,rh:null,ef:null},coverage:0});
  const r=Climate.analyze([sample(0),sample(1,0,null,200,null),sample(4,null,80,null,180),[1700000005]]);
  assert.equal(r.coverage,0.25);
  assert.equal(r.temp,12.5);assert.equal(r.rh,65);assert.equal(r.dew,Climate.dew(25,50));
  assert.equal(r.ef,1.2);
  assert.deepEqual(r.points[2],{sec:4,temp:null,rh:80,dew:null,power:null,hr:180});
});
test('positive drift for declining efficiency, only after two ten-minute halves',()=>{
  const rows=series(1200,i=>sample(i,24,70,150,i<600?120:150));
  assert.ok(Math.abs(Climate.analyze(rows).drift-20)<1e-9);
  rows[0][7]=0;
  assert.equal(Climate.analyze(rows).drift,null);
});
test('steady Z2 includes both limits and groups by sorted temperature band',()=>{
  const rows=series(60,i=>i<30?sample(i,26,60,112):sample(i,25.9,60,150));
  assert.deepEqual(Climate.analyze(rows,200).bins,[
    {label:'24–<26 °C',seconds:30,ef:1.5},{label:'26–<28 °C',seconds:30,ef:1.12}]);
  assert.deepEqual(Climate.analyze(rows).bins,[]);
});
test('pauses, missing HR, and out-of-zone efforts break a steady bout',()=>{
  for(const change of [row=>row[7]=null,row=>row[6]=111,row=>row[6]=151,row=>row[0]+=10]){
    const rows=series(45,i=>sample(i));
    change(rows[22]);
    assert.deepEqual(Climate.analyze(rows,200).bins,[]);
  }
});
test('Z2 pools valid windows without bridging one excluded second',()=>{
  const rows=series(62,i=>i<30?sample(i,24,60,120,100):sample(i,25,null,150,110));
  rows[30][6]=200;
  const {z2,bins}=Climate.analyze(rows,200);
  const expected=Math.pow((120**4+2*150**4)/3,0.25)/((30*100+31*110)/61);
  assert.equal(z2.seconds,61);
  assert.equal(z2.power,(30*120+31*150)/61);
  assert.equal(z2.hr,(30*100+31*110)/61);
  assert.equal(z2.temp,(30*24+31*25)/61);
  assert.equal(z2.rh,60);
  assert.ok(Math.abs(z2.ef-expected)<1e-10);
  assert.equal(bins[0].ef,z2.ef);
});
test('Z2 combines all accepted bands and excludes short efforts',()=>{
  const rows=series(72,i=>sample(i,i<30?20:i<60?28:30,null));
  assert.deepEqual(Climate.analyze(rows,200).z2,{seconds:60,power:120,hr:100,temp:24,rh:null,ef:1.2});
});
