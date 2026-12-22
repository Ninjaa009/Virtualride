import {AnimationMixer, Group} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

const TAU = 2 * Math.PI;
const wheels = ['Wheel_Front', 'Wheel_Rear'];
let assets, pending;

// Keep each GLB separate. Only fetch the pair when the player chooses Canyon TT.
export function loadCanyon(base) {
  if (pending) return pending;
  const loader = new GLTFLoader();
  pending = Promise.all(['TT_Bike', 'TT_Rider'].map(async name => {
    const {scene, animations} = await loader.loadAsync(base + name + '.glb');
    const clip = animations.find(a => a.name === 'Pedal_Loop');
    if (!clip || !(clip.duration > 0)) throw new Error(name + ': missing Pedal_Loop');
    return {scene, clip};
  })).then(([bike, rider]) => {
    for (const name of [...wheels, 'Crank']) {
      if (!bike.scene.getObjectByName(name)) throw new Error('Missing ' + name);
    }
    // Wheel rotation in the supplied clip assumes a fixed gear. The simulation
    // already knows road speed, including when the rider is coasting.
    bike.clip.tracks = bike.clip.tracks.filter(track =>
      !wheels.some(name => track.name === name + '.quaternion'));
    assets = [bike, rider];
  }).catch(error => {
    pending = null; // a failed download must be retryable without reloading the ride
    throw error;
  });
  return pending;
}

export function CanyonRider() {
  if (!assets) throw new Error('Canyon TT is not loaded');
  const g = new Group(), model = new Group();
  model.rotation.y = -Math.PI / 2; // GLB forward +X, route forward +Z
  g.add(model);
  const players = assets.map(({scene, clip}) => {
    const root = clone(scene);
    model.add(root);
    const mixer = new AnimationMixer(root);
    mixer.clipAction(clip).play();
    return {mixer, duration:clip.duration};
  });
  const skeletons = new Set();
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (o.isSkinnedMesh) {
      skeletons.add(o.skeleton);
      o.frustumCulled = false;
    }
  });
  const [front, rear] = wheels.map(name => model.getObjectByName(name));
  // Keep the front hub's steering-axis correction and both initial orientations.
  const f0 = front.rotation.z, r0 = rear.rotation.z;
  return {
    g, aeroOnly:true, wheelRadius:.34,
    bike:{front, rear, crank:model.getObjectByName('Crank')},
    pose(ca, wa) {
      const phase = (ca / TAU) % 1;
      for (const {mixer, duration} of players) mixer.setTime(phase * duration);
      front.rotation.z = f0 - wa;
      rear.rotation.z = r0 - wa;
    },
    dispose() {
      for (const {mixer} of players) {
        mixer.stopAllAction();
        mixer.uncacheRoot(mixer.getRoot());
      }
      for (const skeleton of skeletons) skeleton.dispose();
    }
  };
}
