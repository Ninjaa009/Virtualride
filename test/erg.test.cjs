// node --test test/erg.test.cjs
const test=require('node:test'),assert=require('node:assert');
const VR=require('../core.js');
// runs seconds of riding; f(sec) gives the fields that differ from a steady 200 W at 90 rpm
function ride(s,t0,sec,f){let w;for(let t=t0;t<=t0+sec;t+=0.1)w=VR.ergEase(s,Object.assign({t:Math.round(t*1000),tgt:200,cad:90,power:200,moving:true,ftp:193},f&&f(t)));return w}
test('start and pause: easy first, then up over 15 s',()=>{const s={easy:true};
  assert.equal(ride(s,0,1.5),77);const mid=ride(s,1.6,8);assert.ok(mid>110&&mid<170,mid);assert.equal(ride(s,10,10),200);
  assert.equal(ride(s,20,5,()=>({moving:false})),77);assert.equal(ride(s,25.1,1),77);assert.equal(ride(s,26.2,20),200)});
test('cadence under 50 releases, a short dip does not',()=>{const s={easy:false};
  assert.equal(ride(s,0,2,()=>({cad:45})),200);assert.equal(ride(s,2.1,3),200);
  assert.equal(ride(s,6,3,()=>({cad:45})),77);assert.equal(ride(s,9.1,5,()=>({cad:55,power:77})),77);assert.equal(ride(s,15,20),200)});
test('seated climbing cadence of 50-60 rpm keeps the target',()=>assert.equal(ride({easy:false},0,60,()=>({cad:52})),200));
test('trainer without cadence, or one that always says 0, still gets the target',()=>{for(const cad of[null,0]){
  const s={easy:true};assert.equal(ride(s,0,2,()=>({cad,power:70})),77);assert.equal(ride(s,2.1,20,()=>({cad,power:90})),200)}});
test('an easy target is never raised',()=>assert.equal(ride({easy:true},0,1,()=>({tgt:60})),60));
