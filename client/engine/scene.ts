import {
  AgXToneMapping, Box3, Color, DataTexture, DirectionalLight, Frustum, HemisphereLight, LoadingManager,
  EquirectangularReflectionMapping, LinearFilter, LinearSRGBColorSpace, PMREMGenerator,
  InstancedMesh, Matrix4, MeshLambertMaterial, MeshStandardMaterial, PCFShadowMap, Scene, Sphere, Vector3, WebGLRenderer, type Material, type Mesh, type Object3D, type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import basisJs from 'three/addons/libs/basis/basis_transcoder.js?raw';
import basisWasm from 'three/addons/libs/basis/basis_transcoder.wasm?url&inline';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createCharacterFactory, withCharacterLod } from './characters.ts';
import { crowdAppearances } from './crowd.ts';
import { softenRoofTiles } from './roof-tiles.ts';
import { readColliders, SampleCollision } from '../../shared/data/plaza-collision.ts';
import { DEFAULT_YAW, TacticalCamera } from './camera.ts';
import type { MotionInput } from '../ui/controls.ts';
import type { PlazaConnection } from '../network/plaza.ts';
import type { Pose, Stance } from '../../shared/schema/plaza.ts';


import { plazaCamera, plazaSpawn as SPAWN, plazaFormation as crowdFormation, lightPresets, type LightPreset } from './premium.ts';

const MARKET: [number, number, number] = [0, .8, 6];
export const tacticalDistances = {
  near: { span: 12, pitch: plazaCamera.pitch },
  standard: { span: 16, pitch: plazaCamera.pitch },
  street: { span: 20, pitch: plazaCamera.pitch },
  wide: { span: 24, pitch: plazaCamera.pitch },
};

const PITCH = Math.atan2(63.8, Math.hypot(51, 72));
const views = {
  overview: { target: [0, 1.2, 0], span: 57.375, yaw: DEFAULT_YAW, pitch: PITCH },
  tactical: { ...plazaCamera, ...tacticalDistances.standard },
  market: { target: MARKET, span: 17.8, yaw: .45, pitch: .70 },
  alley: { target: [-10.3, .92, -6.3], span: 11.6, yaw: .95, pitch: .68 },
  wall: { target: [-20.5, 2.45, -16.9], span: 16, yaw: -.38, pitch: .52 },
  character: { target: [0, .96, 0], span: 2.22, yaw: .48, pitch: .12 },
  interior: { target: [16.3, .35, 0], span: 9.5, yaw: .53, pitch: 1.18 },
  crowd: plazaCamera,
} satisfies Record<string, { target: [number, number, number]; span: number; yaw: number; pitch: number }>;

export type View = keyof typeof views;
export type Quality = 'low' | 'medium' | 'high';
const settings = {
  low: { dpr: .72, shadow: 0 },
  medium: { dpr: 1, shadow: 1024 },
  high: { dpr: 1.5, shadow: 2048 },
};

const noInput: MotionInput = { horizontal: 0, vertical: 0, running: false };
const isMesh = (object: Object3D): object is Mesh => 'isMesh' in object;
export function validView(value: string | null): value is View {
  return value !== null && Object.hasOwn(views, value);
}

function getGpu(renderer: WebGLRenderer) {
  const gl = renderer.getContext();
  const extensions = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    api: gl.getParameter(gl.VERSION) as string,
    renderer: gl.getParameter(extensions?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) as string,
  };
}

export async function makeScene(parent: HTMLElement, initialQuality: Quality = 'medium', multiplayer = false) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', 'Recinto medieval en tres dimensiones');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('Esta muestra requiere un navegador con WebGL 2.');
  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  parent.appendChild(canvas);

  const scene = new Scene();
  const rig = new TacticalCamera();
  const skyLight = new HemisphereLight(0xe4eeff, 0x96846e, 1.43);
  scene.add(skyLight);
  const sun = new DirectionalLight(0xffecd4, 2.57);
  sun.position.set(-36, 31, 20);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 2, far: 140 });
  sun.shadow.bias = -.00048;
  sun.shadow.normalBias = .045;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);

  const manager = new LoadingManager().setURLModifier((url) => {
    if (url.endsWith('basis_transcoder.js')) return `data:text/javascript,${encodeURIComponent(basisJs)}`;
    if (url.endsWith('basis_transcoder.wasm')) return basisWasm;
    return url;
  });
  const ktx = new KTX2Loader(manager).setTranscoderPath('/pth-basis/').detectSupport(renderer);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
  const assetUrl = `${import.meta.env.BASE_URL}assets/e01a/`;
  const assetScope = window as Window & { pthEmbeddedAssets?: Record<string, string> };
  const embedded = assetScope.pthEmbeddedAssets;
  delete assetScope.pthEmbeddedAssets;
  async function bytes(name: string) {
    if (embedded) {
      const binary = atob(embedded[name]);
      const data = new Uint8Array(binary.length);
      for (let i = 0; i < data.length; i++) data[i] = binary.charCodeAt(i);
      return data.buffer;
    }
    const response = await fetch(assetUrl + name);
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    return response.arrayBuffer();
  }
  const hdrLoader = new HDRLoader();
  const profiles = Object.keys(lightPresets) as LightPreset[];
  const [gltfs, skies] = await Promise.all([
    Promise.all([
      'recinto-visual.glb','recinto-colision.glb',multiplayer ? 'viajero-e021.glb' : 'viajero-e01a7.glb','oficios-e01a5.glb','oficios-colision.glb','viajero-lod-e01a5.glb',
      'mercader-e01a7.glb','mercader-lod-e01a7.glb',
    ].map(async (name) => loader.parseAsync(await bytes(name), assetUrl))),
    Promise.all(profiles.map(async (profile) => {
      const hdr = hdrLoader.parse(await bytes(`oficios-${profile}.hdr`));
      const texture = new DataTexture(hdr.data, hdr.width, hdr.height, undefined, hdr.type);
      texture.mapping = EquirectangularReflectionMapping;
      texture.colorSpace = LinearSRGBColorSpace;
      texture.minFilter = texture.magFilter = LinearFilter;
      texture.flipY = true;
      texture.needsUpdate = true;
      return [profile, texture] as const;
    })),
  ]);
  const [visual, collision, actor, premium, premiumCollision, actorLod, merchantModel, merchantLod] = gltfs;
  ktx.dispose();
  const sourceEnvironments = new Map(skies);
  const environments = new Map<LightPreset, ReturnType<PMREMGenerator['fromEquirectangular']>>();
  const pmrem = new PMREMGenerator(renderer);
  const matchingNames = /^(Edificio_0[234]_|Cubierta_0[234]$|Porche_0[24]$)/;
  const replaced: Object3D[] = [];
  visual.scene.traverse((object) => {
    if (matchingNames.test(object.name) && !matchingNames.test(object.parent?.name ?? '')) {
      replaced.push(object);
    }
  });
  if (replaced.length !== 8) throw new Error(`Se esperaban ocho mallas de fachada o cubierta: ${replaced.length}`);
  for (const object of replaced) object.removeFromParent();

  const world = new SampleCollision([...readColliders(collision.scene), ...readColliders(premiumCollision.scene)]);
  visual.scene.add(premium.scene);
  const roof = visual.scene.getObjectByName('Roof_Interior_Posada');
  if (!roof) throw new Error('El escenario no incluye la cubierta de la posada');
  const highFoliage: Object3D[] = [];
  const lowFoliage: Object3D[] = [];
  visual.scene.traverse((object) => {
    if (object.name.startsWith('Follaje_')) highFoliage.push(object);
    if (object.name.startsWith('FollajeLOD_')) lowFoliage.push(object);
    if (isMesh(object)) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.add(visual.scene);

  const initCharacter = createCharacterFactory(actor.scene, actor.animations);
  const initCrowdActor = createCharacterFactory(actorLod.scene, actorLod.animations);
  const outfits = crowdAppearances(actorLod.scene);
  const crowdVariants = new Map(outfits.map((outfit) => [outfit.name, 0]));
  const player = initCharacter(true);
  const merchant = withCharacterLod(
    createCharacterFactory(merchantModel.scene, merchantModel.animations)(),
    createCharacterFactory(merchantLod.scene, merchantLod.animations)(),
  );
  const merchantSlot = 8;
  scene.add(player.root);
  player.root.position.set(...SPAWN);
  const extras = new Map<number, ReturnType<typeof initCharacter>>();
  let crowdShadows: InstancedMesh | undefined;
  for (const [index, [x, z]] of crowdFormation.entries()) {
    if (index === 7) continue;
    const outfit = outfits[index % outfits.length];
    const character = index === merchantSlot ? merchant : initCrowdActor(false, outfit.appearance);
    if (character !== merchant) crowdVariants.set(outfit.name, crowdVariants.get(outfit.name)! + 1);
    character.root.position.set(x, 0, z);
    character.root.rotation.y = Math.PI * (index * .39 - .5);
    character.advance(index * .137);
    if (!crowdShadows) {
      crowdShadows = new InstancedMesh(character.shadow.geometry,character.shadow.material,14);
      crowdShadows.frustumCulled = false;
      crowdShadows.count = 0;
      scene.add(crowdShadows);
    }
    character.root.remove(character.shadow);
    character.root.visible = false;
    scene.add(character.root);
    extras.set(index, character);
  }

  const lowMaterials = new Map<Material, Material>();
  const standardMeshes = new Map<Mesh, MeshStandardMaterial>();
  const roofMaps = new Map<Texture, Texture>();
  let groundBasisMipLevels = 0;
  scene.traverse((object) => {
    if (!isMesh(object) || !(object.material instanceof MeshStandardMaterial)) return;
    const source = object.material;
    if (source.name === 'Oficios suelo' && source.map && 'isCompressedTexture' in source.map) {
      groundBasisMipLevels = source.map.mipmaps.length;
    }
    standardMeshes.set(object, source);
    if (!lowMaterials.has(source)) {
      if (source.name === 'Teja') softenRoofTiles(source, roofMaps);
      lowMaterials.set(source, new MeshLambertMaterial({
        color: source.color, map: source.map, vertexColors: source.vertexColors, side: source.side,
      }));
    }
  });

  const remoteActors = new Map<string, ReturnType<typeof initCrowdActor>>();
  let network: PlazaConnection | undefined;
  let stance: Stance = 0;
  let view: View = 'tactical';
  let tacticalDistance: keyof typeof tacticalDistances = 'standard';
  let crowdCount = 15;
  let freezeActors = false;
  let capturedFrame = false;
  let quality = initialQuality;
  let lighting: LightPreset = 'evening';
  function updateEnvironment() {
    if (quality === 'low') {
      scene.environment = null;
      return;
    }
    let map = environments.get(lighting);
    if (!map) {
      const source = sourceEnvironments.get(lighting)!;
      map = pmrem.fromEquirectangular(source);
      environments.set(lighting,map);
      source.dispose();
    }
    scene.environment = map.texture;
  }
  let cutaway = false;
  let roofOverride: boolean | null = null;
  let detailView = false;
  let lastFrameTime = 0;
  let previousFrame = performance.now();
  let measuring = false;
  let elapsed = 0;
  let frameSamples: number[] = [];
  let onFrame: (() => void) | null = null;
  let readInput = () => noInput;
  let mountTime = 0;
  let drawCalls = 0;
  let triangles = 0;
  let textures = 0;
  const movement = new Vector3();
  const previous = new Vector3();
  const frustum = new Frustum();
  const project = new Matrix4();
  const sphere = new Sphere(undefined, .95);
  const lightStage = new Color('#252923');

  function resize() {
    const { width, height } = parent.getBoundingClientRect();
    renderer.setSize(width, height, false);
    rig.setAspect(width / Math.max(1, height));
  }
  function applyQuality(mode: Quality) {
    quality = mode;
    const detailed = (tree: Object3D) => mode === 'high' || (mode === 'medium' && tree.name.includes('Premium'));
    for (const tree of highFoliage) tree.visible = detailed(tree);
    for (const tree of lowFoliage) tree.visible = !detailed(tree);
    updateEnvironment();
    const preset = settings[mode];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.dpr));
    renderer.shadowMap.enabled = preset.shadow > 0 && view !== 'character';
    for (const [mesh, source] of standardMeshes) {
      mesh.material = quality === 'low' ? lowMaterials.get(source)! : source;
    }
    if (preset.shadow > 0) {
      sun.shadow.mapSize.set(preset.shadow, preset.shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      renderer.shadowMap.needsUpdate = true;
    }
    resize();
  }
  function setLighting(preset: LightPreset) {
    lighting = preset;
    const light = lightPresets[preset];
    sun.color.setHex(light.sun);
    sun.intensity = light.strength;
    sun.position.set(light.angle[0],light.angle[1],light.angle[2]);
    skyLight.color.setHex(light.sky);
    skyLight.groundColor.setHex(light.ground);
    skyLight.intensity = light.fill;
    scene.environmentIntensity = light.ibl;
    updateEnvironment();
    renderer.shadowMap.needsUpdate = true;
  }
  function toggleRoof(value: boolean) {
    if (!roof || cutaway === value) return;
    cutaway = value;
    roof.visible = !cutaway;
    renderer.shadowMap.needsUpdate = true;
  }
  function selectView(newView: View) {
    if (network && newView !== 'tactical' && newView !== 'overview') newView = 'tactical';
    view = newView;
    roofOverride = null;
    const data = newView === 'tactical' ? { ...views.tactical, ...tacticalDistances[tacticalDistance] } : views[newView];
    rig.setView(data.target, data.span, data.yaw, data.pitch, newView === 'tactical');
    updateCrowd();
    const portrait = newView === 'character';
    visual.scene.visible = !portrait;
    scene.background = portrait ? lightStage : null;
    if (player.ring) player.ring.visible = !portrait;
    if (portrait) {
      player.root.position.set(0,0,0);
      player.root.rotation.y = 0;
    } else if (newView === 'interior') {
      player.root.position.set(16.05, .09, -.12);
      player.root.rotation.y = Math.PI;
    } else if (newView === 'crowd') {
      player.root.position.set(...SPAWN);
      player.root.rotation.y = 0;
    } else if (newView === 'alley') {
      player.root.position.set(-10.8, 0, -6.0);
      player.root.rotation.y = 1.17;
    } else if (newView === 'wall') {
      player.root.position.set(-18.9, 0, -17.8);
      player.root.rotation.y = -.45;
    } else if (newView === 'market') {
      player.root.position.set(...SPAWN);
    } else if (detailView) {
      player.root.position.set(...SPAWN);
    }
    detailView = !['tactical','overview'].includes(newView);
    if (newView === 'tactical') rig.focus.copy(player.root.position).y += .4;
    toggleRoof(newView === 'interior');
    if (portrait) {
      renderer.shadowMap.enabled = false;
      skyLight.intensity = 2.15;
    } else {
      renderer.shadowMap.enabled = settings[quality].shadow > 0;
      renderer.shadowMap.needsUpdate = true;
      skyLight.intensity = lightPresets[lighting].fill;
    }
    player.setClip('Idle_Stand');
    rig.update(player.root.position, 0);
  }
  function updateCrowd() {
    let visible = 1;
    for (const character of extras.values()) character.root.visible = network ? character === merchant : view === 'crowd' && visible++ < crowdCount;
  }
  function charactersInFrustum() {
    project.multiplyMatrices(rig.camera.projectionMatrix, rig.camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(project);
    return [player, ...extras.values(), ...remoteActors.values()].filter((character) => {
      if (!character.root.visible) return false;
      sphere.center.copy(character.root.position).y += .9;
      return frustum.intersectsSphere(sphere);
    }).length;
  }
  function stats() {
    const sample = [...frameSamples].sort((a,b) => a-b);
    const total = sample.reduce((sum,value) => sum + value, 0);
    const percentile = (fraction: number) => sample[Math.max(0, Math.ceil(sample.length * fraction) - 1)] ?? 0;
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      fps: total > 0 ? sample.length * 1000 / total : 0,
      frames: sample.length,
      windowMs: total,
      testElapsedMs: elapsed,
      p50Ms: percentile(.5),
      p95Ms: percentile(.95),
      p99Ms: percentile(.99),
      drawCalls, triangles, textures,
      visibleCharacters: charactersInFrustum(),
      dpr: renderer.getPixelRatio(),
      resolution: [canvas.width, canvas.height],
      jsHeapBytes: memory?.usedJSHeapSize ?? null,
      ...getGpu(renderer),
    };
  }
  function motionDirection(input: MotionInput) {
    return movement.set(
      Math.cos(rig.yaw) * input.horizontal - Math.sin(rig.yaw) * input.vertical,
      0,
      -Math.sin(rig.yaw) * input.horizontal - Math.cos(rig.yaw) * input.vertical,
    ).clampLength(0, 1);
  }

  const presentedActors = new WeakSet<Object3D>();

  function showPose(character: ReturnType<typeof initCharacter>, pose: Pose, dt: number) {
    const previousPosition = character.root.position;
    const displaced = presentedActors.has(character.root) &&
      Math.hypot(pose.x - previousPosition.x, pose.z - previousPosition.z) > .003;
    presentedActors.add(character.root);
    previousPosition.set(pose.x, pose.y, pose.z);
    character.root.rotation.y = pose.rotY;
    let pitch = 0, roll = 0, lift = 0;
    if (pose.stance === 2) {
      const forwardX = Math.sin(pose.rotY), forwardZ = Math.cos(pose.rotY);
      const support = (forward: number, side: number) => world.supportHeight(
        pose.x + forward * forwardX + side * forwardZ,
        pose.z + forward * forwardZ - side * forwardX, pose.y + .27,
      );
      const fore = support(.65, 0), aft = support(-.65, 0);
      const right = support(0, .28), left = support(0, -.28);
      const limit = (slope: number) => Math.max(-.37, Math.min(.37, Math.atan(slope)));
      pitch = -limit((fore - aft) / 1.3);
      roll = limit((right - left) / .56);
      lift = Math.max(0, (fore + aft) / 2 - pose.y, (right + left) / 2 - pose.y);
    }
    const blend = 1 - Math.exp(-dt * 14);
    character.body.rotation.x += (pitch - character.body.rotation.x) * blend;
    character.body.rotation.z += (roll - character.body.rotation.z) * blend;
    character.body.position.y += (lift - character.body.position.y) * blend;
    // A render can skip the tick that moved this actor. Animate the displacement too.
    character.showPosture(pose.stance, pose.moving || displaced);
    character.advance(dt);
  }

  function updateNetwork(dt: number, now: number) {
    if (network?.player) showPose(player, network.player, dt);
    if (view === 'tactical') updateAutomaticRoof();
    const poses = network!.remotePoses(now).sort((a, b) => distance(a[1]) - distance(b[1])).slice(0, 13);
    const visible = new Set(poses.map(([id]) => id));
    for (const [id, character] of remoteActors) {
      if (visible.has(id)) continue;
      character.root.removeFromParent();
      character.mixer.uncacheRoot(character.body);
      remoteActors.delete(id);
    }
    for (const [id, pose] of poses) {
      let character = remoteActors.get(id);
      if (!character) {
        character = initCharacter();
        remoteActors.set(id, character);
        scene.add(character.root);
      }
      showPose(character, pose, dt);
    }
    function distance(pose: Pose) {
      return (pose.x - rig.focus.x) ** 2 + (pose.z - rig.focus.z) ** 2;
    }
  }

  function updateAutomaticRoof() {
    const pos = player.root.position;
    toggleRoof(roofOverride ?? (pos.x > 12.15 && pos.x < 20.45 && Math.abs(pos.z) < 4.45));
  }

  function updatePlayer(dt: number) {
    if (view === 'character' || view === 'crowd') {
      player.mixer.update(dt);
      return;
    }

    const input = readInput();
    const scale = input.running ? 4.5 : 2.9;
    motionDirection(input).multiplyScalar(dt * scale);
    previous.copy(player.root.position);
    if (movement.lengthSq() > 0) world.move(player.root.position, movement.x, movement.z);
    const dx = player.root.position.x - previous.x;
    const dz = player.root.position.z - previous.z;
    if (Math.hypot(dx,dz) > .0005) {
      const target = Math.atan2(dx, dz);
      const delta = Math.atan2(Math.sin(target - player.root.rotation.y), Math.cos(target - player.root.rotation.y));
      player.root.rotation.y += delta * (1 - Math.exp(-dt * 17));
      player.setClip(input.running ? 'Run' : 'Walk');
    } else {
      player.setClip('Idle_Stand');
    }
    player.mixer.update(dt);
    if (view === 'tactical') updateAutomaticRoof();
  }
  function animate(now: number) {
    requestAnimationFrame(animate);
    if (freezeActors && capturedFrame) return;
    const delta = now - previousFrame;
    previousFrame = now;
    if (!mountTime) mountTime = now;
    const dt = Math.min(delta / 1e3, .10);
    if (delta > 0 && now - mountTime > 500) {
      frameSamples.push(delta);
      if (measuring) elapsed += delta;
      else if (frameSamples.length > 180) frameSamples.shift();
    }
    if (network) updateNetwork(dt, now);
    else if (!freezeActors) updatePlayer(dt);
    if (view === 'crowd' && !freezeActors) {
      const time = now * .001;
      for (const [index, character] of extras) {
        if (!character.root.visible) continue;
        const [x,z] = crowdFormation[index];
        const moving = index % 4 !== 0;
        const phase = time * .52 + index * 1.99;
        if (moving) {
          character.root.position.set(x + .37 * Math.cos(phase), 0, z + .37 * Math.sin(phase));
          character.root.rotation.y = -phase;
        }
        character.setClip(moving ? 'Walk' : 'Idle_Stand', moving ? .53 : 1);
        character.advance(dt);
      }
    }
    if (crowdShadows) {
      let i = 0;
      for (const character of extras.values()) {
        if (!character.root.visible) continue;
        character.root.updateMatrix();
        character.shadow.updateMatrix();
        project.multiplyMatrices(character.root.matrix,character.shadow.matrix);
        crowdShadows.setMatrixAt(i++,project);
      }
      crowdShadows.count = i;
      crowdShadows.instanceMatrix.needsUpdate = i > 0;
    }
    rig.update(player.root.position, dt);
    merchant.useDetail(rig.span <= 13);
    renderer.render(scene, rig.camera);
    capturedFrame = freezeActors;
    ({ calls: drawCalls, triangles } = renderer.info.render);
    textures = renderer.info.memory.textures;
    if (now - lastFrameTime >= 250) {
      onFrame?.();
      lastFrameTime = now;
    }
  }
  const information = {
    colliders: world.colliders.length,
    professionalReplacements: replaced.length,
    hdrProfiles: profiles.length,
    groundBasisMipLevels,
    crowdVariants: Object.fromEntries(crowdVariants),
    merchantSlot,
    roofTileMaps: roofMaps.size,
    floor: world.floor.getSize(new Vector3()).toArray(),
    visualBounds: new Box3().setFromObject(visual.scene).getSize(new Vector3()).toArray(),
    clips: actor.animations.map((clip) => ({ name: clip.name, duration: clip.duration, tracks: clip.tracks.length })),
    sockets: ['RightHand','LeftHand','Back','Head'].map((socket) => Boolean(actor.scene.getObjectByName(`Socket_${socket}`))),
  };
  window.addEventListener('resize', resize);
  setLighting(lighting);
  applyQuality(initialQuality);
  selectView('tactical');
  requestAnimationFrame(animate);

  return {
    rig, world, player, merchant, information, stats, selectView, applyQuality, setLighting,
    setTacticalDistance(distance: keyof typeof tacticalDistances) {
      tacticalDistance = distance;
      selectView('tactical');
    },
    setCrowdCount(count: number) {
      crowdCount = Math.max(1, Math.min(15, count));
      updateCrowd();
    },
    freezeActors() {
      freezeActors = true;
      capturedFrame = false;
      player.mixer.setTime(.34);
      for (const [index, character] of extras) {
        const [x,z] = crowdFormation[index];
        character.root.position.set(x,0,z);
        character.root.rotation.y = Math.PI * (index * .39 - .5);
        character.pose(index * .137);
      }
    },
    get view() { return view; },
    get quality() { return quality; },
    get roofHidden() { return cutaway; },
    toggleRoof() {
      roofOverride = !cutaway;
      toggleRoof(roofOverride);
    },
    setNetwork(connection: PlazaConnection) {
      network = connection;
      selectView('tactical');
    },
    networkIntent() {
      const { x, z } = motionDirection(readInput());
      return { x, z, stance };
    },
    setStance(value: Stance) { stance = value; },
    poseDiagnostics(id?: string) {
      return (id === undefined ? player : remoteActors.get(id))?.poseDiagnostics();
    },
    inspectInterpolation(id: string) { return network?.inspectInterpolation(id); },
    networkState() {
      if (!network) return;
      return {
        ...network.debug(),
        displayed: Object.fromEntries(Array.from(remoteActors, ([id, actor]) =>
          [id, { position: actor.root.position.toArray(), clip: actor.mode, bodyHeight: actor.body.scale.y, bodyPitch: actor.body.rotation.x }])),
      };
    },
    setInput(input: () => MotionInput) { readInput = input; },
    onFrame(callback: () => void) { onFrame = callback; },
    state() {
      return {
        view, quality, cutaway, position: player.root.position.toArray(), clip: player.mode,
        yaw: rig.yaw, span: rig.span, focus: rig.focus.toArray(), follows: rig.follow,
      };
    },
    beginSample() {
      frameSamples = [];
      elapsed = 0;
      measuring = true;
    },
    endSample() {
      measuring = false;
      return stats();
    },
  };
}
