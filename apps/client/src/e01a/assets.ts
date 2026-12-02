import { LoadingManager, type WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import basisScript from 'three/addons/libs/basis/basis_transcoder.js?url';
import basisWasm from 'three/addons/libs/basis/basis_transcoder.wasm?url';

export type Point = [number, number, number];
export type Visit = { target: Point; span: number; azimuth: number; frozen?: boolean };
export type Plant = [kind: string, x: number, y: number, z: number, scale: number, angle: number];
export type MapData = {
  spawn: Point;
  plants: Plant[];
  visits: Record<string, Visit>;
};

export async function loadVillage(renderer: WebGLRenderer) {
  const sources: Record<string, string> = {
    'basis_transcoder.js': basisScript,
    'basis_transcoder.wasm': basisWasm,
  };
  const manager = new LoadingManager().setURLModifier((url) => sources[url] ?? url);
  const textureLoader = new KTX2Loader(manager).detectSupport(renderer).setWorkerLimit(2);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textureLoader);
  const base = import.meta.env.BASE_URL + 'e01a/';
  try {
    const [village, vegetation, person, collision, response] = await Promise.all([
      loader.loadAsync(base + 'aldea.glb'),
      loader.loadAsync(base + 'vegetacion.glb'),
      loader.loadAsync(base + 'personaje.glb'),
      loader.loadAsync(base + 'colision.glb'),
      fetch(base + 'escena.json'),
    ]);
    if (!response.ok) throw new Error('No se pudo leer la distribución de la aldea.');
    const map = await response.json() as MapData;
    return { village, vegetation, person, collision, map };
  } finally {
    textureLoader.dispose();
  }
}
