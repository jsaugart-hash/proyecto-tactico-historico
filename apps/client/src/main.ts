import {
  Color, DirectionalLight, HemisphereLight, LoadingManager, OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import basisScript from 'three/addons/libs/basis/basis_transcoder.js?url';
import basisWasm from 'three/addons/libs/basis/basis_transcoder.wasm?url';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import './style.css';

const stage = document.querySelector<HTMLElement>('#stage')!;
const status = document.querySelector<HTMLElement>('#status')!;
const rotate = document.querySelector<HTMLButtonElement>('#rotate')!;

async function showDiorama() {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  stage.append(renderer.domElement);
  const scene = new Scene();
  scene.background = new Color('#223833');
  const camera = new OrthographicCamera(0, 0, 0, 0, 0.1, 80);
  const target = new Vector3(0, 0.5, 0);
  let angle = Math.PI / 4;

  const sunlight = new DirectionalLight('#ffe3b7', 2.3);
  sunlight.position.set(-5, 10, 4);
  scene.add(sunlight, new HemisphereLight('#d4edee', '#79634e', 1.65));

  const transcoderFiles: Record<string, string> = {
    'basis_transcoder.js': basisScript,
    'basis_transcoder.wasm': basisWasm,
  };
  const manager = new LoadingManager().setURLModifier((url) => transcoderFiles[url] ?? url);
  const textures = new KTX2Loader(manager).detectSupport(renderer).setWorkerLimit(1);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textures);
  try {
    const { scene: diorama } = await loader.loadAsync(import.meta.env.BASE_URL + 'assets/diorama.glb');
    scene.add(diorama);
  } finally {
    textures.dispose();
  }

  function render() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    const aspect = width / height;
    const halfHeight = Math.max(5.3, 7.35 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    const direction = new Vector3(Math.sin(angle), Math.SQRT1_2, Math.cos(angle));
    camera.position.copy(target).addScaledVector(direction, 18);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
  }

  render();
  new ResizeObserver(render).observe(stage);
  rotate.addEventListener('click', () => {
    angle += Math.PI / 2;
    render();
  });
  rotate.disabled = false;
  status.hidden = true;
  stage.dataset.state = 'ready';
  renderer.domElement.addEventListener('webglcontextlost', () => {
    stage.dataset.state = 'error';
    status.textContent = 'Se perdió el contexto 3D. Recarga la página para volver a abrir el diorama.';
    status.hidden = false;
    rotate.disabled = true;
  });
}

showDiorama().catch((error: unknown) => {
  stage.dataset.state = 'error';
  status.textContent = 'No se pudo cargar el diorama 3D.';
  console.error(error);
});
