import type { Pose } from '../../shared/schema/plaza.ts';

export const DEFAULT_VISION = {
  near: 10,
  far: 32,
  angle: 110,
  // Eye/target points measured from the supporting surface in world metres.
  eye: [1.65, 1, .30],
  target: [1.63, .97, .29],
} as const;

export type VisibilityConfig = { near: number; far: number; angle: number };
export type Obstructed = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => boolean;

export class PlazaVisibility {
  private readonly nearSquared: number;
  private readonly farSquared: number;
  private readonly coneCosSquared: number;
  private readonly obstructed: Obstructed;
  rays = 0;

  constructor(config: VisibilityConfig, obstructed: Obstructed) {
    const { near, far, angle } = config;
    if (!(near > 0 && far >= near && far <= 150 && angle > 0 && angle <= 180)) {
      throw new Error('Configuración de visibilidad inválida');
    }
    this.nearSquared = near ** 2;
    this.farSquared = far ** 2;
    this.coneCosSquared = Math.cos(angle * Math.PI / 360) ** 2;
    this.obstructed = obstructed;
  }

  observer(actor: Omit<Pose, 'stance'> & { stance: number }) {
    return {
      x: actor.x, y: actor.y + DEFAULT_VISION.eye[actor.stance], z: actor.z,
      forwardX: Math.sin(actor.rotY), forwardZ: Math.cos(actor.rotY),
    };
  }

  sees(observer: ReturnType<PlazaVisibility['observer']>, target: Omit<Pose, 'stance'> & { stance: number }) {
    const dx = target.x - observer.x, dz = target.z - observer.z;
    const squared = dx * dx + dz * dz;
    if (squared > (target.stance === 2 ? this.nearSquared : this.farSquared)) return false;
    const forward = dx * observer.forwardX + dz * observer.forwardZ;
    if (forward < 0 || forward * forward < squared * this.coneCosSquared) return false;
    const dy = target.y + DEFAULT_VISION.target[target.stance] - observer.y;
    if (squared + dy * dy < 1e-10) return true;
    this.rays++;
    return !this.obstructed(observer.x, observer.y, observer.z, dx, dy, dz);
  }
}
