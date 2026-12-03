import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const original = 'client/public/assets/e01a/viajero-e01a7.glb';
const edited = 'assets-blender/characters/derived/viajero-e021.glb';
const output = 'client/public/assets/e01a/viajero-e021.glb';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
});
const [game, source] = await Promise.all([io.read(original), io.read(edited)]);
const names = [
  'Crouch_Idle', 'Crouch_Walk', 'Prone_Idle', 'Prone_Crawl',
  'Stand_To_Crouch', 'Crouch_To_Stand', 'Crouch_To_Prone', 'Prone_To_Crouch', 'Stand_To_Prone', 'Prone_To_Stand',
];
const root = game.getRoot();
const nodes = new Map(root.listNodes().map(node => [node.getName(), node]));
const buffer = root.listBuffers()[0];
const copied = new Map();
function accessor(sourceAccessor) {
  if (!copied.has(sourceAccessor)) {
    copied.set(sourceAccessor, game.createAccessor().setBuffer(buffer)
      .setType(sourceAccessor.getType()).setArray(sourceAccessor.getArray().slice()));
  }
  return copied.get(sourceAccessor);
}
for (const name of names) {
  const action = source.getRoot().listAnimations().find(clip => clip.getName() === name);
  assert.ok(action, name);
  const clip = game.createAnimation(name);
  for (const track of action.listChannels()) {
    const sourceNode = track.getTargetNode();
    const target = nodes.get(sourceNode.getName());
    assert.ok(target, sourceNode.getName());
    for (const getter of ['getTranslation', 'getRotation', 'getScale']) {
      const current = sourceNode[getter]();
      const original = target[getter]();
      const sign = getter === 'getRotation' && current.reduce((d, v, i) => d + v * original[i], 0) < 0 ? -1 : 1;
      assert.ok(current.every((v, i) => Math.abs(v * sign - original[i]) < .0001),
        `${sourceNode.getName()} ${getter}`);
    }
    const originalSampler = track.getSampler();
    const sampler = game.createAnimationSampler()
      .setInput(accessor(originalSampler.getInput())).setOutput(accessor(originalSampler.getOutput()))
      .setInterpolation(originalSampler.getInterpolation());
    clip.addSampler(sampler).addChannel(game.createAnimationChannel()
      .setSampler(sampler).setTargetNode(target).setTargetPath(track.getTargetPath()));
  }
}
await io.write(output, game);
const loaded = await io.read(output);
assert.deepEqual(loaded.getRoot().listAnimations().map(anim => anim.getName()),
  ['Idle_Stand', 'Walk', 'Run', ...names]);
console.log(output);
