import {
  ACESFilmicToneMapping, CanvasTexture, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial,
  PCFSoftShadowMap, PlaneGeometry, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';

export type Quality = 'low' | 'medium' | 'high';
const profiles = {
  low: { density: .85, shadowMap: 0, rate: 30 },
  medium: { density: 1.16, shadowMap: 1024, rate: 60 },
  high: { density: 1.5, shadowMap: 2048, rate: 60 },
};

export function makeVisuals() {
  const scene = new Scene();
  scene.background = new Color('#50584e');
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const sun = new DirectionalLight('#ffe3b6', 2.45);
  sun.position.set(-32, 52, 33);
  sun.castShadow = true;
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  sun.shadow.camera.far = 142;
  sun.shadow.normalBias = .12;
  sun.shadow.bias = -.00022;
  scene.add(sun, new HemisphereLight('#dbebef', '#887452', 1.75));

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(25, 20, 12, 0.50)');
  gradient.addColorStop(.57, 'rgba(25, 20, 12, 0.26)');
  gradient.addColorStop(1, 'rgba(25, 20, 12, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const shadow = new Mesh(new PlaneGeometry(.94, .94), new MeshBasicMaterial({
    map: new CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  return {
    scene, renderer, shadow,
    setQuality(quality: Quality) {
      const { density, shadowMap, rate } = profiles[quality];
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, density));
      renderer.shadowMap.enabled = shadowMap > 0;
      if (shadowMap && sun.shadow.mapSize.x !== shadowMap) {
        sun.shadow.mapSize.setScalar(shadowMap);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = shadowMap > 0;
      return rate;
    },
  };
}
