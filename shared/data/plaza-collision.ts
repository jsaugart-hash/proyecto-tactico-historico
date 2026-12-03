import { Box3, Raycaster, Vector3, type Intersection, type Object3D } from 'three';

type Collider =
  | { type: 'Block' | 'Step' | 'Floor'; box: Box3 }
  | { type: 'TerrainSurface'; box: Box3; object: Object3D };
export const ACTOR_RADIUS = .265;
const STEP_HEIGHT = .27;
const BODY_HEIGHT = 1.8;
const epsilon = .01;

export function readColliders(model: Object3D): Collider[] {
  const colliders: Collider[] = [];
  model.updateMatrixWorld(true);
  model.traverse((object) => {
    const prefix = object.name.split('_')[0];
    if (prefix === 'Block' || prefix === 'Step' || prefix === 'Floor') {
      colliders.push({ type: prefix, box: new Box3().setFromObject(object) });
    } else if (prefix === 'TerrainSurface') {
      colliders.push({ type: prefix, box: new Box3().setFromObject(object), object });
    }
  });
  return colliders;
}

function touches(box: Box3, x: number, z: number, radius: number) {
  const dx = x - Math.min(box.max.x, Math.max(box.min.x, x));
  const dz = z - Math.min(box.max.z, Math.max(box.min.z, z));
  return dx * dx + dz * dz < radius * radius;
}

/**
 * Kinematic map rules shared by the local game and the authoritative server. Collision hulls and metric transforms come
 * from the dedicated GLB, leaving the renderer and movement rules independent.
 */
export class SampleCollision {
  readonly floor: Box3;
  private readonly terrain: Object3D | undefined;
  private readonly down = new Raycaster(undefined, new Vector3(0, -1, 0), 0, 4);
  private readonly intersections: Intersection[] = [];

  readonly colliders: Collider[];
  private readonly intersectsBlock?: (x: number, y: number, z: number, height: number) => boolean;

  constructor(colliders: Collider[], intersectsBlock?: SampleCollision['intersectsBlock']) {
    this.colliders = colliders;
    this.intersectsBlock = intersectsBlock;
    const floor = colliders.find((collider) => collider.type === 'Floor');
    if (!floor) throw new Error('El GLB de colisión carece de Floor');
    this.floor = floor.box;
    const support = colliders.find((collider) => collider.type === 'TerrainSurface');
    this.terrain = support?.object;
  }

  private groundHeight(x: number, z: number) {
    if (!this.terrain || Math.max(Math.abs(x), Math.abs(z)) <= 25) return this.floor.max.y;
    this.intersections.length = 0;
    this.down.ray.origin.set(x, 2, z);
    this.down.intersectObject(this.terrain, true, this.intersections);
    return this.intersections[0]?.point.y ?? this.floor.max.y;
  }

  supportHeight(x: number, z: number, maximum: number) {
    let y = this.groundHeight(x, z);
    for (const { type, box } of this.colliders) {
      if (type !== 'Step' || box.max.y > maximum) continue;
      if (x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z) y = Math.max(y, box.max.y);
    }
    return y;
  }

  private tryStep(position: Vector3, dx: number, dz: number, height: number) {
    const x = Math.max(this.floor.min.x + ACTOR_RADIUS, Math.min(this.floor.max.x - ACTOR_RADIUS, position.x + dx));
    const z = Math.max(this.floor.min.z + ACTOR_RADIUS, Math.min(this.floor.max.z - ACTOR_RADIUS, position.z + dz));
    let y = this.groundHeight(x, z);
    for (const { type, box } of this.colliders) {
      if (type !== 'Step' || !touches(box, x, z, ACTOR_RADIUS)) continue;
      if (box.max.y > position.y + STEP_HEIGHT) return;
      y = Math.max(y, box.max.y);
    }
    if (!this.canOccupy({ x, y, z }, height)) return;
    position.set(x, y, z);
  }

  canOccupy({ x, y, z }: { x: number; y: number; z: number }, height: number) {
    if (this.intersectsBlock) return !this.intersectsBlock(x, y + epsilon, z, height - epsilon);
    return !this.colliders.some(({ type, box }) =>
      type === 'Block' && box.max.y > y + epsilon && box.min.y < y + height &&
      touches(box, x, z, ACTOR_RADIUS));
  }

  move(position: Vector3, dx: number, dz: number, height = BODY_HEIGHT) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .12));
    for (let i = 0; i < steps; i++) {
      // Separating axes lets the traveller slide along walls at oblique angles.
      this.tryStep(position, dx / steps, 0, height);
      this.tryStep(position, 0, dz / steps, height);
    }
  }
}
