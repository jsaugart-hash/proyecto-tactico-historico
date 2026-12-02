import { OrthographicCamera, Vector3 } from 'three';

export const DEFAULT_YAW = Math.atan2(51, 72);
const DEFAULT_PITCH = Math.atan2(63.8, Math.hypot(51, 72));
const followTarget = new Vector3();

export class TacticalCamera {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, .2, 230);
  readonly focus = new Vector3(1, .4, 6);
  yaw = DEFAULT_YAW;
  pitch = DEFAULT_PITCH;
  span = 46;
  aspect = 1;
  follow = true;

  setView(focus: readonly [number, number, number], span: number, yaw: number, pitch: number, follow = false) {
    this.focus.set(...focus);
    this.span = span;
    this.yaw = yaw;
    this.pitch = pitch;
    this.follow = follow;
    this.updateProjection();
  }

  setAspect(aspect: number) {
    this.aspect = aspect;
    this.updateProjection();
  }

  zoom(factor: number) {
    this.span = Math.max(3, Math.min(115, this.span * factor));
    this.updateProjection();
  }

  private updateProjection() {
    // Preserve usable horizontal coverage on portrait screens.
    const height = this.span / Math.min(1, this.aspect * 1.24);
    const width = height * this.aspect;
    this.camera.left = -width / 2;
    this.camera.right = width / 2;
    this.camera.top = height / 2;
    this.camera.bottom = -height / 2;
    this.camera.updateProjectionMatrix();
  }

  update(player: Vector3, dt: number) {
    if (this.follow) {
      followTarget.set(player.x, player.y + .40, player.z);
      this.focus.lerp(followTarget, 1 - Math.exp(-dt * 5.8));
    }
    const distance = 105;
    const planar = Math.cos(this.pitch) * distance;
    this.camera.position.set(
      this.focus.x + Math.sin(this.yaw) * planar,
      this.focus.y + Math.sin(this.pitch) * distance,
      this.focus.z + Math.cos(this.yaw) * planar,
    );
    this.camera.lookAt(this.focus);
    this.camera.updateMatrixWorld();
  }
}
