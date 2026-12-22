import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from 'three';
import {CanyonRider, loadCanyon} from '../src/canyon.js';
import {loadRider} from '../src/rider.js';

test('Canyon TT pedals and wheels follow separate inputs', async t => {
  // Read the actual shipped files, including GLTFLoader's bone and track bindings.
  const base = 'https://assets.invalid/';
  const progress = globalThis.ProgressEvent;
  globalThis.ProgressEvent ??= class {};
  t.after(() => {
    if (!progress) delete globalThis.ProgressEvent;
  });
  // The jersey wordmark is drawn on a canvas; Node has none, and the test never renders.
  const doc = globalThis.document;
  const ctx = new Proxy({}, {get: () => () => {}, set: () => true});
  globalThis.document ??= {
    createElement: () => ({getContext: () => ctx}),
    // Texture loading: the pictures themselves do not matter here.
    createElementNS: () => ({
      addEventListener(type, fn) { if (type === 'load') this.onload = fn },
      removeEventListener() {},
      set src(_) { queueMicrotask(() => this.onload.call(this)) }
    })
  };
  t.after(() => {
    if (!doc) delete globalThis.document;
  });
  let offline = true;
  const requests = [];
  t.mock.method(globalThis, 'fetch', async request => {
    const name = new URL(request.url || request).pathname.slice(1);
    assert.ok(['TT_Bike.glb','rider.json','rider.bin'].includes(name));
    requests.push(name);
    if (offline) return new Response(null,{status:404});
    return new Response(await readFile(new URL('../assets2/'+name,import.meta.url)));
  });
  await assert.rejects(loadCanyon(base));
  offline = false;
  requests.length = 0;
  await Promise.all([loadCanyon(base),loadCanyon(base)]);
  assert.deepEqual(requests, ['TT_Bike.glb']);
  await loadRider(base);

  const r = CanyonRider();
  t.after(() => r.dispose());
  const world = name => {r.g.updateMatrixWorld(true);return r.g.getObjectByName(name).getWorldPosition(new Vector3())};
  assert.ok(world('Wheel_Front').z > world('Wheel_Rear').z);
  // The ball of each foot must follow its own pedal: a constant small distance, never drifting.
  for (const [foot,pedal] of [['footL','Pedal_L'],['footR','Pedal_R']]) {
    const gap = [];
    for (let i=0; i<=192; i++) {
      r.pose(2*Math.PI*i/192,0,.8,0,0,0);
      const f = world(foot), p = world(pedal);
      gap.push([f.y-p.y, f.z-p.z, f.x-p.x]);
    }
    for (const g of gap) {
      assert.ok(g[0] > .07 && g[0] < .19, foot+' height over pedal '+g[0]);
      assert.ok(Math.abs(g[2]) < .02, foot+' beside pedal '+g[2]);
      assert.ok(Math.abs(g[1]+.10) < .05, foot+' ankle behind pedal '+g[1]);
    }
  }
  const {front,rear} = r.bike;
  const f0 = front.rotation.z, r0 = rear.rotation.z;
  r.pose(.8,0);
  const ankle = world('footR'), pedal = world('Pedal_R');
  r.pose(.8,1.5);
  assert.ok(ankle.distanceTo(world('footR')) < 1e-6);
  assert.ok(pedal.distanceTo(world('Pedal_R')) < 1e-6);
  assert.ok(Math.abs(front.rotation.z-f0+1.5) < 1e-6);
  assert.ok(Math.abs(rear.rotation.z-r0+1.5) < 1e-6);
  r.pose(1.22,1.5,0,2,1,1);
  assert.ok(world('footL').y < .13, 'left foot on the road');
  assert.ok(world('handL').y < .95 && world('handR').y < .95, 'hands on the lower bar');
});
