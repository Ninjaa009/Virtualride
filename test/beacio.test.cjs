const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require.resolve('../beacio-test.html'),'utf8');
function page(){
  const nodes={},calls=[],ads=[],packets=[],listeners={};
  let now=0,tick;
  const element=id=>nodes[id]??={value:'sim',click(){return this.onclick()}};
  const peripheral={
    addEventListener(k,fn){listeners[k]=fn},removeEventListener(){},
    async send(packet){packets.push(packet);return this.result},
    async stopAdvertising(){this.advertising=false},
    async addService(s){calls.push(s)},
    async advertise(options){ads.push(options);this.advertising=true}
  };
  vm.runInNewContext(html.split('<script>')[1].split('</script>')[0],{
    window:{beacioIOS:{peripheral},addEventListener(){}},document:{getElementById:element},Date:{now:()=>now},
    setInterval(fn,ms){assert.equal(ms,1000);tick=fn},clearInterval(){},navigator:{bluetooth:{requestDevice:async()=>peripheral.dev}}
  });
  return {nodes,calls,ads,packets,listeners,peripheral,step:async ms=>{now+=ms;await tick()}};
}
test('one Cycling Power service, no optional metrics, 150/200 W little endian',async()=>{
  const {nodes,calls,ads,packets,step}=page();
  await nodes.start.click();await new Promise(setImmediate);
  assert.equal(calls.length,1);
  assert.equal(calls[0].uuid,'00001818-0000-1000-8000-00805f9b34fb');
  assert.deepEqual([...ads[0].serviceUUIDs],[calls[0].uuid]);
  assert.deepEqual(Array.from(calls[0].characteristics,c=>c.uuid.slice(4,8)),['2a63','2a65','2a5d']);
  assert.deepEqual([...calls[0].characteristics[1].value],[0,0,0,0]);
  assert.equal(packets[0].characteristicUuid,calls[0].characteristics[0].uuid);
  assert.deepEqual([...packets[0].value],[0,0,150,0]);
  await step(5000);
  assert.deepEqual([...packets[1].value],[0,0,200,0]);
  await nodes.stop.click();await step(1000);assert.equal(packets.length,2);
  await nodes.start.click();await new Promise(setImmediate);assert.equal(calls.length,1);assert.equal(ads.length,2);
});
test('can recover without subscription events and count successful submissions only',async()=>{
  const {nodes,peripheral,step,listeners}=page();
  peripheral.result={subscriberCount:0,sent:false};
  await nodes.start.click();await new Promise(setImmediate);
  assert.match(nodes.counts.textContent,/ผู้สมัครรับ 0/);
  peripheral.result={subscriberCount:1,sent:true};
  await step(1000);
  assert.match(nodes.counts.textContent,/ผู้สมัครรับ 1 .*ส่งแล้ว 1/);
  listeners.subscriptionchange({detail:{characteristicUuid:'2A63',subscriberCount:0}});
  peripheral.result={sent:false,subscriberCount:0};await step(1000);
  peripheral.result={sent:true,subscriberCount:1};await step(1000);
  assert.match(nodes.counts.textContent,/เรียกส่ง 4 .*ส่งแล้ว 2/);
});
test('live input strips extra crank data, expires stale readings and preserves signed watts',async()=>{
  const {nodes,peripheral,step,packets}=page();
  let notify;
  const ch={addEventListener(k,f){notify=f},async startNotifications(){}};
  peripheral.dev={name:'Meter',addEventListener(){},gatt:{connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async()=>ch})})}};
  nodes.mode.value='live';nodes.mode.onchange();
  await nodes.meter.click();await nodes.start.click();await new Promise(setImmediate);
  assert.equal(packets.length,0);
  ch.value=new DataView(Uint8Array.of(32,0,254,255,1,0,0,4).buffer);
  notify({target:ch});await step(1000);
  assert.deepEqual([...packets[0].value],[0,0,254,255]);
  await step(3000);assert.equal(packets.length,1);
});
test('duplicate service is not reused across unknown sessions',async()=>{
  const {nodes,peripheral,ads}=page();
  peripheral.addService=async s=>{throw new TypeError('Service '+s.uuid.toUpperCase()+' is already registered')};
  await nodes.start.click();await new Promise(setImmediate);
  assert.match(nodes.status.textContent,/Power ลงทะเบียน/);
  assert.equal(ads.length,0);
});
