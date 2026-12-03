import { readFile } from 'node:fs/promises';
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ACTOR_RADIUS, readColliders, SampleCollision } from '../../shared/data/plaza-collision.ts';
import { STANCES } from '../../shared/schema/plaza.ts';

const BLOCK_GROUP = 0x00010001;
const STEP_GROUP = 0x00020002;
const VISION_GROUP = 0x00030003;

export async function loadPlaza() {
  await RAPIER.init();
  const loader = new GLTFLoader();
  const colliders = (await Promise.all(['recinto', 'oficios'].map(async name => {
    const file = new URL(`../../client/public/assets/e01a/${name}-colision.glb`, import.meta.url);
    const bytes = await readFile(file);
    const glb = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
    return readColliders(glb.scene);
  }))).flat();

  const physics = new RAPIER.World({ x: 0, y: 0, z: 0 });
  for (const { type, box } of colliders) {
    if (type !== 'Block' && type !== 'Step') continue;
    const size = box.getSize(new Vector3()).multiplyScalar(.5);
    const center = box.getCenter(new Vector3());
    physics.createCollider(RAPIER.ColliderDesc.cuboid(size.x, size.y, size.z)
      .setTranslation(center.x, center.y, center.z)
      .setCollisionGroups(type === 'Block' ? BLOCK_GROUP : STEP_GROUP));
  }
  physics.step(); // Build the query broad phase once for the static obstacles.
  const shapes = new Map<number, RAPIER.Cylinder>(STANCES.map(({ height }) =>
    [height - .01, new RAPIER.Cylinder((height - .01) / 2, ACTOR_RADIUS)]));
  const rotation = { x: 0, y: 0, z: 0, w: 1 };
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
  return {
    obstructed(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
      // A direction of B - A gives the segment parameter the range [0, 1].
      Object.assign(ray.origin, { x, y, z });
      Object.assign(ray.dir, { x: dx, y: dy, z: dz });
      return physics.castRay(ray, .9999, true, undefined, VISION_GROUP) !== null;
    },
    world: new SampleCollision(colliders, (x, y, z, height) =>
      physics.intersectionWithShape({ x, y: y + height / 2, z }, rotation, shapes.get(height)!, undefined, BLOCK_GROUP) !== null),
    dispose: () => physics.free(),
  };
}
