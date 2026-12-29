// node --test test/tiles.test.cjs
const test=require('node:test'),assert=require('node:assert');
const VR=globalThis.VR=require('../core.js'),T=require('../tiles.js');
test('every field of a power packet is read, in order',()=>{
  const b=[];const u16=v=>b.push(v&255,v>>8&255);
  u16(0xFFF);u16(210);b.push(97);u16(3200);b.push(0,0,0,0,0,0);u16(7);u16(2048);u16(412);u16(-38);u16(64*32);u16(-3*32);b.push(95,0x30,0x11);u16(355);u16(172);u16(640);
  const r=VR.parseCPM(new DataView(Uint8Array.from(b).buffer));
  assert.deepEqual([r.power,r.bal,r.balL,r.at,r.atCrank,r.crank,r.crankT],[210,48.5,true,100,true,7,2048]);
  assert.deepEqual([r.fmax,r.fmin,r.tmax,r.tmin,r.amax,r.amin,r.tds,r.bds,r.kj],[412,-38,64,-3,95,275,355,172,640])});
test('a packet that is cut short gives what it has',()=>{
  const r=VR.parseCPM(new DataView(Uint8Array.from([0x60,0,100,0,1,0,0,4,9]).buffer));assert.equal(r.crank,1);assert.equal(r.fmax,undefined)});
test('extras go in the file as named fields; names fit',()=>{
  assert.ok(VR.EXT.every(e=>e[1].length<16&&e[2].length<8));
  const row=(i,x)=>[1.8e9+i,null,null,null,i*8,8,200,120,90,0,null,null,null,48,1].concat(x?[x]:[]);
  const x=[21.2,412,null,null,null,null,null,355,172,null],f=Buffer.from(VR.buildFIT([row(0,x),row(1,x),row(2)],{}));
  for(const n of['Torque','Max force','Top dead spot','Bottom dead spt'])assert.ok(f.includes(n),n);
  assert.ok(!f.includes('Min force'));assert.ok(!f.includes('Alpha1'))});
test('rows hold every tile, the first row never the most',()=>{
  for(const w of[true,false])for(let n=1;n<=T.MAX;n++){const r=T.rows(n,w);assert.equal(r.reduce((a,b)=>a+b,0),n);assert.ok(r[0]<=Math.max(...r)&&r.every(k=>k>0&&k<=5))}
  assert.equal(T.layout(9,1100,600,8,68).r.length,9)});
test('fewer and more lose nothing; a removed tile is the next to come back',()=>{
  const p={n:3,m:['pw3','hr','cad','np']};T.op.less(p);T.op.more(p);assert.deepEqual(p.m,['pw3','hr','cad','np']);
  T.op.drop(p,'hr');assert.deepEqual([p.n,p.m],[2,['pw3','cad','hr','np']]);T.op.more(p);assert.deepEqual(p.m.slice(0,p.n),['pw3','cad','hr']);
  T.op.add(p,'bal');assert.deepEqual([p.n,p.m],[4,['pw3','cad','hr','bal','np']]);
  T.op.swap(p,'cad','np');assert.deepEqual(p.m,['pw3','np','hr','bal','cad']);T.op.swap(p,'pw3','tss');assert.equal(p.m[0],'tss');assert.ok(p.m.includes('pw3'));
  T.op.move(p,'bal',0);assert.equal(p.m[0],'bal');assert.equal(new Set(p.m).size,p.m.length)});
test('bad or old settings do not break the page',()=>{
  assert.equal(T.clean(null).p.length,3);const c=T.clean({cur:9,p:[{n:99,m:['pw3','pw3','gone','constructor']},{m:[]}]});
  assert.deepEqual(c.p[0],{n:1,m:['pw3']});assert.equal(c.cur,0);assert.ok(c.p[1].m.length)});

test('room measurements expire and zero humidity is valid',()=>{
  const room={rh:{value:0,time:100},temp:{value:25.6,time:100}};
  assert.equal(VR.roomValue(room,'rh',101),0);
  assert.equal(VR.roomValue(room,'temp',15100),null);
  assert.equal(VR.roomValue(null,'rh',101),null);
});
