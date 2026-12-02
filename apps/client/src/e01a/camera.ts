import { Box3, MathUtils, Mesh, OrthographicCamera, Ray, Vector3, type Object3D } from 'three';
import type { Visit } from './assets';

export function makeCamera(visit: Visit, followButton: HTMLButtonElement, follow: boolean) {
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 200);
  const target = new Vector3(...visit.target);
  const desired = target.clone();
  let azimuth = visit.azimuth;
  let desiredAngle = azimuth;
  let span = visit.span;
  let desiredSpan = span;
  let following = follow;
  let height = 1;

  function setFollow(value: boolean) {
    following = value;
    followButton.setAttribute('aria-pressed', String(value));
  }

  setFollow(following);
  followButton.addEventListener('click', () => {
    setFollow(!following);
    if (following) desiredSpan = Math.min(desiredSpan, 15);
  });

  const ray = new Ray();
  const intersection = new Vector3();
  const eye = new Vector3();
  const direction = new Vector3();
  const buildings: { bounds: Box3; pieces: Object3D[] }[] = [];

  return {
    camera,
    get following() { return following; },
    get target() { return target; },
    get azimuth() { return azimuth; },
    get span() { return span; },
    setOccluders(village: Object3D) {
      const byName = new Map<string, { anchor: Object3D; pieces: Object3D[] }>();
      const pieces: Mesh[] = [];
      village.traverse((part) => {
        if (part instanceof Mesh) pieces.push(part);
        if (part instanceof Mesh && (part.name.endsWith('_arquitectura') || part.name.startsWith('Torre_'))) {
          byName.set(part.name.replace(/_arquitectura$/, ''), { anchor: part, pieces: [] });
        }
      });
      for (const [prefix, set] of byName) {
        set.pieces = pieces.filter((part) => part.name === prefix || part.name.startsWith(prefix + '_'));
        buildings.push({ bounds: new Box3().setFromObject(set.anchor), pieces: set.pieces });
      }
    },
    orbit(turn: number) { desiredAngle += turn; },
    zoom(ratio: number) { desiredSpan = MathUtils.clamp(desiredSpan * ratio, 2.4, 76); },
    pan(dx: number, dy: number) {
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      setFollow(false);
      const metres = span / height;
      desired.x = MathUtils.clamp(desired.x + (-dx * Math.cos(azimuth) + dy * Math.sin(azimuth)) * metres, -33, 33);
      desired.z = MathUtils.clamp(desired.z + (dx * Math.sin(azimuth) + dy * Math.cos(azimuth)) * metres, -33, 33);
    },
    update(delta: number, position: Vector3, active: boolean, width: number, viewHeight: number) {
      height = viewHeight;
      if (following && active && desiredSpan > 24) desiredSpan = 17;
      if (following && active) desired.set(position.x, position.y + .8, position.z);
      if (following && desiredSpan < 24 && active === false && !visit.frozen) {
        desired.set(position.x, position.y + .8, position.z);
      }
      const easing = 1 - Math.exp(-delta * 9);
      azimuth = MathUtils.lerp(azimuth, desiredAngle, easing);
      span = MathUtils.lerp(span, desiredSpan, easing);
      target.lerp(desired, easing);
      const aspect = width / Math.max(1, height);
      camera.top = span / 2;
      camera.bottom = -camera.top;
      camera.right = camera.top * aspect;
      camera.left = -camera.right;
      direction.set(Math.sin(azimuth), .83, Math.cos(azimuth)).normalize();
      camera.position.copy(target).addScaledVector(direction, 103);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      eye.copy(position);
      eye.y += .93;
      ray.set(eye, direction);
      for (const { bounds, pieces } of buildings) {
        const hide = following && span < 29 && ray.intersectBox(bounds, intersection) !== null;
        for (const piece of pieces) piece.visible = !hide;
      }
    },
  };
}
