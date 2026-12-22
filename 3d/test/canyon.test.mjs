import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from 'three';
import {CanyonRider, loadCanyon} from '../src/canyon.js';

test('Canyon TT pedals and wheels follow separate inputs', async t => {
  // Read the actual shipped files, including GLTFLoader's bone and track bindings.
  const base = 'https://assets.invalid/';
  const progress = globalThis.ProgressEvent;
  globalThis.ProgressEvent ??= class {};
  t.after(() => {
    if (!progress) delete globalThis.ProgressEvent;
  });
  let offline = true;
  const requests = [];
  t.mock.method(globalThis, 'fetch', async request => {
    const name = new URL(request.url).pathname.slice(1);
    assert.ok(['TT_Bike.glb','TT_Rider.glb'].includes(name));
    requests.push(name);
    if (offline) return new Response(null,{status:404});
    return new Response(await readFile(new URL('../assets/'+name,import.meta.url)));
  });
  await assert.rejects(loadCanyon(base));
  offline = false;
  requests.length = 0;
  await Promise.all([loadCanyon(base),loadCanyon(base)]);
  assert.deepEqual(requests.sort(), ['TT_Bike.glb','TT_Rider.glb']);

  const r = CanyonRider();
  t.after(() => r.dispose());
  const world = name => r.g.getObjectByName(name).getWorldPosition(new Vector3());
  assert.ok(world('Wheel_Front').z > world('Wheel_Rear').z);
  const footLength = Math.hypot(39,17) * .34/93;
  for (let i=0; i<=192; i++) {
    r.pose(2*Math.PI*i/192,0);
    for (const side of ['L','R']) {
      const foot = r.g.getObjectByName('Foot_'+side);
      const cleat = foot.localToWorld(new Vector3(0,footLength,0));
      assert.ok(cleat.distanceTo(world('Pedal_'+side)) < .001, 'foot left pedal');
    }
  }
  const {front,rear} = r.bike;
  const f0 = front.rotation.z, r0 = rear.rotation.z;
  r.pose(.8,0);
  const ankle = world('Foot_R'), pedal = world('Pedal_R');
  r.pose(.8,1.5);
  assert.ok(ankle.distanceTo(world('Foot_R')) < 1e-6);
  assert.ok(pedal.distanceTo(world('Pedal_R')) < 1e-6);
  assert.ok(Math.abs(front.rotation.z-f0+1.5) < 1e-6);
  assert.ok(Math.abs(rear.rotation.z-r0+1.5) < 1e-6);
});
