import { rename, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});

const villalar=process.argv.includes('--villalar');
const directory=villalar ? 'villalar' : 'e01a';
for (const name of villalar ? ['puente'] : ['recinto-visual','viajero']) {
  const file = fileURLToPath(new URL(`../client/public/assets/${directory}/${name}.glb`, import.meta.url));
  const before = (await stat(file)).size;
  const document = await io.read(file);
  for (const material of document.getRoot().listMaterials()) {
    const normal = material.getNormalTexture();
    if (normal && normal === material.getBaseColorTexture()) {
      throw new Error(`${name}/${material.getName()}: color y normales comparten la misma textura`);
    }
  }
  if (document.getRoot().listExtensionsUsed().some((extension) => extension.extensionName.includes('meshopt_compression'))) {
    console.log(`${name}: ya comprimido`);
    continue;
  }
  await document.transform(
    weld(),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 14 }),
  );
  const optimized = file.replace('.glb', '.optimizado.glb');
  await io.write(optimized, document);
  await rename(optimized, file);
  const after = (await stat(file)).size;
  console.log(`${name}: ${before.toLocaleString()} → ${after.toLocaleString()} bytes`);
}
