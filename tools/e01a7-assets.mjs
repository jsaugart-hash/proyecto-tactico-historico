import assert from 'node:assert/strict';
import { stat, writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});
const published = 'client/public/assets/e01a';
const raw = 'assets-blender/characters/derived';
const reference = (await io.read(published + '/viajero.glb')).getRoot();
const sockets = ['Socket_Back', 'Socket_Head', 'Socket_LeftHand', 'Socket_RightHand'];

function clipSignature(root) {
  return root.listAnimations().map(clip => ({
    name: clip.getName(),
    tracks: clip.listChannels().map(ch => [
      ch.getTargetNode().getName(), ch.getTargetPath(),
      ch.getSampler().getInput().getCount(),
      ch.getSampler().getInput().getMax([])[0],
    ]).sort(),
  })).sort((a,b) => a.name.localeCompare(b.name));
}

function measure(root) {
  const skins = root.listSkins();
  assert.equal(skins.length, 1);
  assert.deepEqual(skins[0].listJoints().map(j => j.getName()), reference.listSkins()[0].listJoints().map(j => j.getName()));
  assert.ok(sockets.every(name => root.listNodes().some(node => node.getName() === name)));
  assert.deepEqual(clipSignature(root), clipSignature(reference));
  const primitives = root.listMeshes().flatMap(mesh => mesh.listPrimitives());
  assert.ok(primitives.every(p => p.getAttribute('JOINTS_0') && p.getAttribute('WEIGHTS_0')));
  return { triangles: primitives.reduce((sum,p) => sum + p.getIndices().getCount()/3, 0), primitives: primitives.length };
}

const measured = {
  'Viajero E01A.6': measure(reference),
  'Secundario E01A.6': measure((await io.read(published + '/viajero-lod-e01a5.glb')).getRoot()),
};
for (const [source, file, label, reduced] of [
  ['viajero-e01a7', 'viajero-e01a7', 'Viajero E01A.7.1', false],
  ['mercader-e01a7', 'mercader-e01a7', 'Mercader E01A.7.1', false],
  ['mercader-e01a7', 'mercader-lod-e01a7', 'Mercader LOD E01A.7.1', true],
]) {
  const doc = await io.read(`${raw}/${source}.glb`);
  await doc.transform(weld(), dedup());
  if (reduced) {
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: .42, error: .029 }));
  }
  await doc.transform(prune(), meshopt({
    encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 14,
  }));
  const path = `${published}/${file}.glb`;
  await io.write(path, doc);
  measured[label] = { ...measure(doc.getRoot()), bytes: (await stat(path)).size };
}
assert.ok(measured['Mercader LOD E01A.7.1'].triangles < measured['Mercader E01A.7.1'].triangles * .7);
await writeFile('docs/evidence/E01A.7.1/modelos.json', JSON.stringify(measured, null, 2) + '\n');
console.log(measured);
