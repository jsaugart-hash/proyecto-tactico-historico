import {
  AnimationMixer, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry,
  DoubleSide, Color, SkinnedMesh, type AnimationClip, type Object3D, type Skeleton,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export const CLIP_NAMES = ['Idle_Stand', 'Walk', 'Run'] as const;
type ClipName = (typeof CLIP_NAMES)[number];

export function createCharacterFactory(model: Object3D, clips: AnimationClip[]) {
  const source = new Map(clips.map((clip) => [clip.name, clip]));
  for (const name of CLIP_NAMES) {
    if (!source.has(name)) throw new Error(`El viajero no incluye el clip ${name}`);
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const falloff = context.createRadialGradient(32, 32, 3, 32, 32, 31);
  falloff.addColorStop(0, '#120f0bd1');
  falloff.addColorStop(.52, '#17120da8');
  falloff.addColorStop(1, '#17120d00');
  context.fillStyle = falloff;
  context.fillRect(0, 0, 64, 64);
  const shadowGeometry = new PlaneGeometry(1.34, 1.34).rotateX(-Math.PI / 2);
  const shadowMaterial = new MeshBasicMaterial({
    map: new CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  });
  const marker = new RingGeometry(.50, .521, 56).rotateX(-Math.PI / 2);
  const markerMaterial = new MeshBasicMaterial({
    color: new Color('#e5bd69'), side: DoubleSide, transparent: true, opacity: .8, depthWrite: false,
  });

  return (selected = false) => {
    const root = new Group();
    const body = clone(model);
    const skins = new Map<string, Skeleton>();
    body.traverse((object) => {
      if (!(object instanceof SkinnedMesh)) return;
      const key = object.skeleton.bones.map((bone) => bone.uuid).join(':');
      const shared = skins.get(key);
      if (shared) object.skeleton = shared;
      else skins.set(key, object.skeleton);
    });
    root.add(body);
    const shadow = new Mesh(shadowGeometry, shadowMaterial);
    shadow.position.y = .022;
    root.add(shadow);
    const ring = new Mesh(marker, markerMaterial);
    ring.position.y = .032;
    if (selected) root.add(ring);
    const mixer = new AnimationMixer(body);
    const actions = Object.fromEntries(CLIP_NAMES.map((name) => [name, mixer.clipAction(source.get(name)!)]));
    let mode: ClipName = 'Idle_Stand';
    actions[mode].play();
    return {
      root, body, ring, shadow, mixer,
      get mode() { return mode; },
      setClip(name: ClipName, speed = 1) {
        if (name !== mode) {
          actions[mode].fadeOut(.17);
          actions[name].reset().fadeIn(.17).play();
          mode = name;
        }
        actions[name].setEffectiveTimeScale(speed);
      },
    };
  };
}
