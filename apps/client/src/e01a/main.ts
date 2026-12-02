import { AnimationMixer, MathUtils, Mesh, Vector3, type AnimationAction, type Texture } from 'three';
import { loadVillage } from './assets';
import { makeCamera } from './camera';
import { makeControls } from './controls';
import { createLocalMovement, type Stance } from './local-movement';
import { makeVegetation } from './vegetation';
import { makeVisuals, type Quality } from './visuals';
import './style.css';

const view = document.querySelector<HTMLElement>('#view')!;
const status = document.querySelector<HTMLElement>('#status')!;
const follow = document.querySelector<HTMLButtonElement>('#follow')!;
const stanceButton = document.querySelector<HTMLButtonElement>('#stance')!;
const select = document.querySelector<HTMLSelectElement>('#quality')!;
const params = new URLSearchParams(location.search);
const labels = ['De pie', 'Agachado', 'Tumbado'];
const speedForStance = [2.65, 1.65, .9];

const started = performance.now();

async function start() {
  const { scene, renderer, shadow, setQuality } = makeVisuals();
  view.append(renderer.domElement);
  const { village, vegetation, person, collision, map } = await loadVillage(renderer);
  const movement = await createLocalMovement(collision.scene, map.spawn);
  const plants = makeVegetation(vegetation.scene, map.plants);
  const model = person.scene;

  village.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = !object.name.startsWith('Suelo_') && object.name !== 'Corte_de_roca';
    object.receiveShadow = true;
  });
  model.traverse((object) => {
    if (object instanceof Mesh) object.receiveShadow = true;
  });
  model.position.copy(movement.position);
  model.rotateY(.25);
  scene.add(village.scene, model, plants.group);

  const mobile = matchMedia('(pointer: coarse)').matches;
  const visit = map.visits[params.get('vista') ?? ''];
  const framed = visit ? {
    ...visit, frozen: true, span: Math.max(visit.span, visit.span * .90 / (view.clientWidth / view.clientHeight)),
  } : mobile ? { target: map.spawn, span: 25, azimuth: .53 } : map.visits.general;
  const camera = makeCamera(framed, follow, !visit);
  camera.setOccluders(village.scene);
  const labelsForClips = [
    ['Idle_Stand', 'Walk', 'Run'], ['Crouch_Idle', 'Crouch_Walk'], ['Prone_Idle', 'Prone_Crawl'],
  ];
  const mixer = new AnimationMixer(model);
  const actions = new Map(person.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  for (const required of labelsForClips.flat()) {
    if (!actions.has(required)) throw new Error(`No se encontró la animación ${required}.`);
  }
  let animation: AnimationAction | undefined;
  const direction = new Vector3();

  function cycleStance() {
    movement.setStance(((movement.stance + 1) % 3) as Stance);
    stanceButton.textContent = labels[movement.stance];
    stanceButton.setAttribute('aria-label', `Cambiar postura. ${labels[movement.stance]}`);
  }
  const controls = makeControls(view, camera, cycleStance);
  stanceButton.addEventListener('click', cycleStance);
  document.querySelector('#orbit-left')!.addEventListener('click', () => camera.orbit(-Math.PI / 4));
  document.querySelector('#orbit-right')!.addEventListener('click', () => camera.orbit(Math.PI / 4));

  const requestedQuality = params.get('calidad');
  if (requestedQuality === 'low' || requestedQuality === 'medium' || requestedQuality === 'high') {
    select.value = requestedQuality;
  }
  let quality = select.value as Quality;
  let frameRate = 60;
  let width = 1;
  let height = 1;
  function size() {
    width = Math.max(1, view.clientWidth);
    height = Math.max(1, view.clientHeight);
    renderer.setSize(width, height, false);
  }
  function applyQuality() {
    quality = select.value as Quality;
    frameRate = setQuality(quality);
    size();
  }
  select.addEventListener('change', applyQuality);
  new ResizeObserver(size).observe(view);
  applyQuality();

  let ready = false;
  let previous = performance.now();
  let sampleAt = previous;
  let frames = 0;
  let fps = 0;
  let loadMs = 0;
  const diagnostics = params.has('diagnostico');
  let textures: Texture[] = [];
  if (diagnostics) {
    const maps = new Set<Texture>();
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) if (material.map) maps.add(material.map);
    });
    textures = [...maps];
  }

  let stopped = false;
  const still = diagnostics && params.has('foto');
  renderer.domElement.addEventListener('webglcontextlost', () => {
    stopped = true;
    view.dataset.state = 'error';
    status.textContent = 'Se perdió la imagen 3D. Vuelve a cargar la página.';
    status.hidden = false;
  });
  function tick(now: number) {
    if (stopped) return;
    requestAnimationFrame(tick);
    const elapsed = now - previous;
    if (elapsed < 1000 / frameRate - 1.5) return;
    const dt = Math.min(elapsed / 1000, .075);
    previous = now;
    const { direction: axes, running } = controls.read();
    const moving = axes.lengthSq() > .035;
    const sprinting = moving && running && movement.stance === 0;
    const angle = camera.azimuth;
    direction.set(axes.x * Math.cos(angle) + axes.y * Math.sin(angle), 0,
      -axes.x * Math.sin(angle) + axes.y * Math.cos(angle));
    movement.advance(dt, moving ? direction : direction.set(0, 0, 0),
      sprinting ? 4.5 : speedForStance[movement.stance]);
    model.position.copy(movement.position);
    if (moving) {
      const target = Math.atan2(direction.x, direction.z);
      model.rotation.y += MathUtils.euclideanModulo(target - model.rotation.y + Math.PI, 2 * Math.PI) * .23 - Math.PI * .23;
    }
    const label = labelsForClips[movement.stance][sprinting ? 2 : moving ? 1 : 0];
    const next = actions.get(label)!;
    if (next !== animation) {
      next.reset().fadeIn(.16).play();
      animation?.fadeOut(.16);
      animation = next;
    }
    mixer.update(dt);
    shadow.position.copy(model.position);
    shadow.position.y += .022;
    camera.update(dt, model.position, moving, width, height);
    plants.update(camera.target, quality, camera.span);
    renderer.render(scene, camera.camera);

    if (!ready) {
      if (still) stopped = true;
      view.dataset.state = 'ready';
      status.hidden = true;
      loadMs = performance.now() - started;
      ready = true;
    }
    if (diagnostics) {
      frames += 1;
      if (now - sampleAt >= 1000) {
        fps = frames * 1000 / (now - sampleAt);
        sampleAt = now;
        frames = 0;
      }
      view.dataset.metrics = JSON.stringify({
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        textures: textures.length,
        gpuTextures: renderer.info.memory.textures,
        compressedFormats: textures.filter((texture) => 'isCompressedTexture' in texture).map((texture) => texture.format),
        loadMs: Math.round(loadMs), fps: Math.round(fps * 10) / 10,
        quality, position: model.position.toArray(), clip: label, azimuth: camera.azimuth,
        span: camera.span, following: camera.following,
      });
    }
  }
  requestAnimationFrame(tick);
}

start().catch((error: unknown) => {
  view.dataset.state = 'error';
  status.textContent = 'No se pudo cargar la aldea en este navegador.';
  console.error(error);
});
