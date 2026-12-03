import {
  AnimationMixer, CanvasTexture, DoubleSide, Group, LoopOnce, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3,
  SkinnedMesh, SRGBColorSpace, type AnimationClip, type Object3D, type Skeleton,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Stance } from '../../shared/schema/plaza.ts';

export const CLIP_NAMES = ['Idle_Stand', 'Walk', 'Run'] as const;
export const STEALTH_CLIPS = ['Crouch_Idle', 'Crouch_Walk', 'Prone_Idle', 'Prone_Crawl'] as const;
const POSTURES = ['Stand', 'Crouch', 'Prone'] as const;
type PostureName = (typeof POSTURES)[number];
export type ClipName = (typeof CLIP_NAMES)[number] | (typeof STEALTH_CLIPS)[number] |
  `${PostureName}_To_${PostureName}`;
const postureLoops = [
  ['Idle_Stand', 'Run'], ['Crouch_Idle', 'Crouch_Walk'], ['Prone_Idle','Prone_Crawl'],
] as const;

function travellerRing() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  // Both outlines share one depth-tested mesh.
  context.beginPath();
  context.arc(64, 64, 51, 0, 2 * Math.PI);
  context.strokeStyle = '#211b16';
  context.lineWidth = 19;
  context.stroke();
  context.strokeStyle = '#f1d28d';
  context.lineWidth = 12;
  context.stroke();
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const geometry = new PlaneGeometry(1.40, 1.40).rotateX(-Math.PI / 2);
  const material = new MeshBasicMaterial({
    map, side: DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
  });
  const ring = new Mesh(geometry, material);
  ring.position.y = .032;
  return ring;
}

export function createCharacterFactory(model: Object3D, clips: AnimationClip[]) {
  const source = new Map(clips.map((clip) => [clip.name, clip]));
  for (const name of CLIP_NAMES) {
    if (!source.has(name)) throw new Error(`El personaje no incluye el clip ${name}`);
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
  return (selected = false, appearance = model) => {
    const root = new Group();
    const body = clone(appearance);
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
    const ring = selected ? travellerRing() : null;
    if (ring) root.add(ring);
    const spine = body.getObjectByName('Spine');
    const hips = body.getObjectByName('Hips');
    const chest = spine ? new Vector3(0, 0, 1)
      .applyQuaternion(spine.getWorldQuaternion(new Quaternion()).invert()) : undefined;
    const mixer = new AnimationMixer(body);
    const actions = new Map(Array.from(source, ([name, clip]) => [name, mixer.clipAction(clip)]));
    let mode: ClipName = 'Idle_Stand';
    let displayedStance: Stance | undefined;
    let transition: { to: Stance; finished: boolean } | undefined;
    actions.get(mode)!.play();
    mixer.addEventListener('finished', ({ action }) => {
      if (transition && action === actions.get(mode)) transition.finished = true;
    });

    function play(name: ClipName, speed = 1, fade = .17, once = false) {
      const next = actions.get(name);
      if (!next) throw new Error(`El personaje no incluye el clip ${name}`);
      if (name !== mode) {
        const previous = actions.get(mode)!;
        if (fade) previous.fadeOut(fade);
        else previous.stop();
        next.reset();
        if (once) {
          next.setLoop(LoopOnce, 1);
          next.clampWhenFinished = true;
        }
        if (fade) next.fadeIn(fade);
        next.play();
        mode = name;
      }
      next.setEffectiveTimeScale(speed);
    }

    return {
      root, body, ring, shadow, mixer,
      get mode() { return mode; },
      poseDiagnostics() {
        return {
          clip: mode, time: actions.get(mode)!.time,
          chestY: spine && chest ? chest.clone().applyQuaternion(spine.getWorldQuaternion(new Quaternion())).y : null,
          hipsHeight: hips ? hips.getWorldPosition(new Vector3()).y - root.position.y : null,
          rootPitch: body.rotation.x,
        };
      },
      advance(dt: number) { mixer.update(dt); },
      pose(time: number) { mixer.setTime(time); },
      setClip(name: ClipName, speed = 1) { play(name, speed); },
      showPosture(stance: Stance, moving: boolean) {
        if (transition && !transition.finished) return;
        if (transition?.finished) {
          displayedStance = transition.to;
          transition = undefined;
          // Enter the completed posture's loop before applying any newer transition.
          play(postureLoops[displayedStance][Number(moving)], 1, .055);
        }
        if (displayedStance !== undefined && displayedStance !== stance) {
          const name = `${POSTURES[displayedStance]}_To_${POSTURES[stance]}` as const;
          transition = { to: stance, finished: false };
          play(name, 1, .075, true);
          return;
        }
        play(postureLoops[stance][Number(moving)], 1, displayedStance === undefined ? 0 : .13);
        displayedStance = stance;
      },
    };
  };
}

type Character = ReturnType<ReturnType<typeof createCharacterFactory>>;

export function withCharacterLod(close: Character, distant: Character) {
  distant.root.add(close.body);
  close.body.visible = false;
  return {
    ...distant,
    get mode() { return distant.mode; },
    get detailed() { return close.body.visible; },
    useDetail(enabled: boolean) {
      close.body.visible = enabled;
      distant.body.visible = !enabled;
    },
    advance(dt: number) {
      distant.advance(dt);
      close.advance(dt);
    },
    pose(time: number) {
      distant.pose(time);
      close.pose(time);
    },
    setClip(name: ClipName, speed = 1) {
      distant.setClip(name, speed);
      close.setClip(name, speed);
    },
  };
}
