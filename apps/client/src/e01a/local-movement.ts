import rapier from '@dimforge/rapier3d-compat';
import { Mesh, Vector3, type Object3D } from 'three';
import type { Point } from './assets';

const stepTime = 1 / 60;
const heights = [1.8, 1.1, 0.42] as const;
const radius = 0.19;

export type Stance = 0 | 1 | 2;

// This local rehearsal owns a private world. Authoritative rooms do not import it.
export async function createLocalMovement(collision: Object3D, spawn: Point) {
  await rapier.init();
  const world = new rapier.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = stepTime;
  collision.updateMatrixWorld(true);
  collision.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = object.geometry;
    const positions = geometry.getAttribute('position');
    const vertices = new Float32Array(positions.count * 3);
    const point = new Vector3();
    for (let index = 0; index < positions.count; index += 1) {
      point.fromBufferAttribute(positions, index).applyMatrix4(object.matrixWorld);
      vertices.set([point.x, point.y, point.z], index * 3);
    }
    const indices = geometry.index
      ? Uint32Array.from(geometry.index.array)
      : Uint32Array.from({ length: positions.count }, (_, index) => index);
    world.createCollider(rapier.ColliderDesc.trimesh(vertices, indices, rapier.TriMeshFlags.FIX_INTERNAL_EDGES));
  });

  // Keep the pawn on the authored 60 m parcel when exploring outside the wall.
  for (const sign of [-1, 1]) {
    world.createCollider(rapier.ColliderDesc.cuboid(.2, 4, 30).setTranslation(sign * 29.8, 1, 0));
    world.createCollider(rapier.ColliderDesc.cuboid(30, 4, .2).setTranslation(0, 1, sign * 29.8));
  }

  const rigidBody = world.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased()
    .setTranslation(spawn[0], spawn[1] + heights[0] / 2 + .03, spawn[2]));
  const capsule = (stance: Stance) => new rapier.Capsule(heights[stance] * .5 - radius, radius);
  const collider = world.createCollider(new rapier.ColliderDesc(capsule(0)), rigidBody);
  const controller = world.createCharacterController(.026);
  controller.enableAutostep(.24, .24, false);
  controller.enableSnapToGround(.24);
  controller.setMaxSlopeClimbAngle(Math.PI / 3);
  controller.setMinSlopeSlideAngle(Math.PI / 3);
  let stance: Stance = 0;
  let fall = 0;
  let accumulator = 0;
  const position = new Vector3(...spawn);

  return {
    position,
    get stance() { return stance; },
    setStance(next: Stance) {
      const current = rigidBody.translation();
      const shift = (heights[next] - heights[stance]) * .5;
      const center = { x: current.x, y: current.y + shift, z: current.z };
      const shape = capsule(next);
      if (shift > 0 && world.intersectionWithShape(
        { ...center, y: center.y + .05 }, { x: 0, y: 0, z: 0, w: 1 }, shape,
        undefined, undefined, collider, rigidBody,
      )) return;
      stance = next;
      collider.setShape(shape);
      rigidBody.setTranslation(center, true);
    },
    advance(delta: number, direction: Vector3, speed: number) {
      accumulator += Math.min(delta, .075);
      while (accumulator >= stepTime) {
        fall = Math.max(-18, fall - 9.81 * stepTime);
        controller.computeColliderMovement(collider, {
          x: direction.x * speed * stepTime,
          y: (fall - .45) * stepTime,
          z: direction.z * speed * stepTime,
        });
        if (controller.computedGrounded()) fall = 0;
        const movement = controller.computedMovement();
        const current = rigidBody.translation();
        rigidBody.setNextKinematicTranslation({
          x: current.x + movement.x, y: current.y + movement.y, z: current.z + movement.z,
        });
        world.step();
        accumulator -= stepTime;
      }
      const current = rigidBody.translation();
      position.set(current.x, current.y - heights[stance] * .5, current.z);
    },
  };
}
