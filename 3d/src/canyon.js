import {AnimationMixer, Group} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {Rider} from './rider.js';

const TAU = 2 * Math.PI;
const wheels = ['Wheel_Front', 'Wheel_Rear'];
let asset, pending;

// The bike is a GLB, fetched only when the player chooses it. The person on it is the app's own
// rider (one continuous skin), fitted to this bike's saddle, pedals and bars.
export function loadCanyon(base) {
  if (pending) return pending;
  pending = new GLTFLoader().loadAsync(base + 'TT_Bike.glb?v=2').then(({scene, animations}) => {
    const clip = animations.find(a => a.name === 'Pedal_Loop');
    if (!clip || !(clip.duration > 0)) throw new Error('TT_Bike: missing Pedal_Loop');
    for (const name of [...wheels, 'Crank']) {
      if (!scene.getObjectByName(name)) throw new Error('Missing ' + name);
    }
    // Wheel rotation in the supplied clip assumes a fixed gear. The simulation
    // already knows road speed, including when the rider is coasting.
    clip.tracks = clip.tracks.filter(track =>
      !wheels.some(name => track.name === name + '.quaternion'));
    asset = {scene, clip};
  }).catch(error => {
    pending = null; // a failed download must be retryable without reloading the ride
    throw error;
  });
  return pending;
}

// Body size for this frame, and its contact points in metres (route space: z forward, y up).
const K = 1.04;
const at = a => a.map(v => v / K);
export const FIT = {
  BB: at([0, .26, -.093]), CR: .172 / K, px: .126 / K,
  hip: [.019, -.041], pitch: .02, elbow: .12, hand: [-.0255, -.016, .097], stop: [-.017, -.12, .01]
};
// Crank angle of the clip's first frame, seen from our solver (0 = left pedal at the bottom).
const PHASE = Math.PI / 2 + Math.atan2(.027, .17);

export function CanyonRider(o = {}) {
  if (!asset) throw new Error('Canyon TT is not loaded');
  const g = new Group(), bikeG = new Group(), model = clone(asset.scene);
  model.rotation.y = -Math.PI / 2; // GLB forward +X, route forward +Z
  model.scale.setScalar(1 / K);
  bikeG.add(model);
  model.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true });
  const mixer = new AnimationMixer(model), {clip} = asset;
  mixer.clipAction(clip).play();
  const spin = () => ({rotation:{x:0}}); // our solver turns its own wheels; these are turned below
  const rider = Rider({a:'#f3f5f7', b:'#e4574c', c:'#12151c', helmet:'#f4f6f8', skin:o.skin, lens:o.lens, lo:o.lo, tt:true,
    fit:FIT, rig:{g:bikeG, rear:spin(), front:spin(), crank:spin()}});
  rider.g.scale.setScalar(K);
  g.add(rider.g);
  const [front, rear] = wheels.map(name => model.getObjectByName(name));
  // Keep the front hub's steering-axis correction and both initial orientations.
  const f0 = front.rotation.z, r0 = rear.rotation.z;
  return {
    g, bones:rider.bones, aeroOnly:true, wheelRadius:.34,
    bike:{front, rear, crank:model.getObjectByName('Crank')},
    pose(ca, wa, eff = 0, t = 0, w = 0, s = 0) {
      rider.pose(ca, wa, eff, t, w, s);
      const p = (ca - PHASE) / TAU;
      mixer.setTime((p - Math.floor(p)) * clip.duration);
      front.rotation.z = f0 - wa;
      rear.rotation.z = r0 - wa;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      const sk = new Set();
      rider.g.traverse(m => { if (m.isSkinnedMesh) sk.add(m.skeleton) });
      for (const k of sk) k.dispose();
    }
  };
}
