// node --test test/balance.test.cjs
const test=require('node:test'),assert=require('node:assert');
const VR=require('../core.js');
const pkt=(...b)=>new DataView(Uint8Array.from(b).buffer);
test('balance is read and does not shift the crank data after it',()=>{
  const r=VR.parseCPM(pkt(0x23,0,200,0,97,5,0,0,4));   // balance, reference left, crank data
  assert.deepEqual([r.power,r.bal,r.balL,r.crank,r.crankT],[200,48.5,true,5,1024]);
  assert.equal(VR.parseCPM(pkt(0x21,0,200,0,97,5,0,0,4)).balL,false);
  const no=VR.parseCPM(pkt(0x23,0,200,0,255,5,0,0,4));assert.equal(no.bal,undefined);assert.equal(no.crank,5);
  assert.equal(VR.parseCPM(pkt(0x20,0,200,0,5,0,0,4)).bal,undefined)});
test('names of the fields in a packet',()=>assert.deepEqual(VR.cpmFields(0x23),['L/R balance','cadence']));
const row=(t,w,bal,left)=>[t,null,null,null,(t-1.8e9)*8,8,w,120,90,0,null,null,null].concat(bal==null?[]:[bal,left]);
test('mean is weighted by power and says when the leg is not known',()=>{
  assert.equal(VR.balance([row(1,100,40,1),row(2,300,50,1),row(3,0,0,1)]).p,47.5);
  assert.equal(VR.balance([row(1,100,40,1),row(2,300,50,0)]).left,false);assert.equal(VR.balance([row(1,100)]),null)});
test('reading back what goes in the file',()=>{
  assert.deepEqual(VR.readBal(0x80|52),{p:48,left:true});assert.deepEqual(VR.readBal(48),{p:48,left:false});
  assert.equal(VR.readBal(0xFF),null);assert.equal(VR.readBal(0xFFFF,true),null);assert.equal(VR.readBal(undefined),null)});
test('a ride without balance keeps the file it had',()=>{
  const a=VR.buildFIT([0,1,2].map(i=>row(1.8e9+i,150)),{}),b=VR.buildFIT([0,1,2].map(i=>row(1.8e9+i,150,48,1)),{});
  assert.ok(b.length>a.length)});
module.exports={row};
