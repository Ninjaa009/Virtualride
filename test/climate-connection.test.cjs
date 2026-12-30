const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

// Exercise the handler installed by the device drawer with a fake Web Bluetooth device.
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const source = app.slice(app.indexOf('let climateSession;'), app.indexOf('function stopDemo'));
function drawer(device) {
  let click, watchdog;
  const status = { textContent: 'ยังไม่ได้เชื่อมต่อ' };
  const button = { addEventListener: (_, cb) => { click = cb; } };
  vm.runInNewContext(source, {
    $: id => id === 'cClimate' ? button : status,
    noBT: () => false, U: id => id, S: {}, M5: {}, st: {}, isM5: () => false,
    VR: require('../core.js'),
    navigator: { bluetooth: { requestDevice: async () => device } },
    setInterval: fn => { watchdog = fn; }, clearInterval: () => {}
  });
  return { status, click, tick: () => watchdog() };
}
test('missing Environmental Sensing service identifies old firmware', async () => {
  const page = drawer({
    addEventListener() {}, removeEventListener() {},
    gatt: { connect: async () => ({ getPrimaryService() {
      throw Object.assign(new Error('no service'), {name:'NotFoundError'});
    } }) }
  });
  await page.click();
  assert.match(page.status.textContent, /1\.5/);
});
test('connected BLE without readings identifies sensor-side timeout', async () => {
  const ch = { addEventListener() {}, startNotifications: async () => {} };
  const page = drawer({
    addEventListener() {}, removeEventListener() {},
    gatt: { connect: async () => ({ getPrimaryService: async () => ({getCharacteristic: async () => ch}) }) }
  });
  await page.click();
  page.tick();
  assert.match(page.status.textContent, /BLE เชื่อมแล้ว แต่ยังไม่ได้ค่า/);
});
