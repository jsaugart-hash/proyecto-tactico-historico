import { Vector3 } from 'three';
import type { SampleCollision } from './plaza-collision.ts';
import { STANCES, TICK_MS, type Intent, type Pose, validStance } from '../schema/plaza.ts';

export function moveActor(world: SampleCollision, pose: Omit<Pose, 'stance'> & { stance: number }, intent: Intent): Pose {
  const feet = new Vector3(pose.x, pose.y, pose.z);
  const height = STANCES[intent.stance].height;
  const stance = world.canOccupy(feet, height) ? intent.stance : validStance(pose.stance) ? pose.stance : 0;
  const speed = STANCES[stance].speed * TICK_MS / 1000;
  if (intent.x || intent.z) world.move(feet, intent.x * speed, intent.z * speed, STANCES[stance].height);
  const dx = feet.x - pose.x;
  const dz = feet.z - pose.z;
  const moving = Math.hypot(dx, dz) > .0005;
  return { x: feet.x, y: feet.y, z: feet.z, rotY: moving ? Math.atan2(dx, dz) : pose.rotY, stance, moving };
}
