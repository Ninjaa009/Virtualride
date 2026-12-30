const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require.resolve('../beacio-test.html'),'utf8');
function page(fail){
  const nodes={},calls=[],ads=[];
  const element=id=>nodes[id]??={value:id==='channels'?'both':'sim',querySelector:key=>element(id+key),click(){return this.onclick()}};
  const peripheral={
    addEventListener(){},removeEventListener(){},send(){},
    async stopAdvertising(){this.advertising=false},
    async addService({uuid}){calls.push(uuid);if(fail(uuid))throw new TypeError('Service '+uuid.toUpperCase()+' is already registered')},
    async advertise({serviceUUIDs}){ads.push(serviceUUIDs);this.advertising=true}
  };
  vm.runInNewContext(html.split('<script>')[1].split('</script>')[0],{
    window:{beacioIOS:{peripheral},addEventListener(){}},document:{getElementById:element},
    setInterval(){},clearInterval(){}
  });
  return {nodes,calls,ads};
}
test('duplicate HR allows an explicit Power-only retry without registering Power twice',async()=>{
  const {nodes,calls,ads}=page(id=>id.startsWith('0000180d'));
  await nodes.start.click();
  assert.match(nodes.status.textContent,/HR ลงทะเบียน/);
  assert.doesNotMatch(nodes.status.textContent,/Pass/);
  assert.equal(nodes.powerOnly.hidden,false);
  assert.equal(ads.length,0);
  nodes.powerOnly.click();
  await new Promise(setImmediate);
  assert.equal(ads.length,1);
  assert.equal(ads[0].length,1);
  assert.equal(ads[0][0],calls[0]);
  await nodes.stop.click();
  await nodes.start.click();
  assert.equal(calls.length,2);
  assert.equal(ads.length,2);
});
test('unrecognized existing Power service cannot receive readings',async()=>{
  const {nodes,ads}=page(()=>true);
  await nodes.start.click();
  assert.match(nodes.status.textContent,/POWER ลงทะเบียน/);
  assert.equal(nodes.powerOnly.hidden,true);
  assert.equal(ads.length,0);
});
