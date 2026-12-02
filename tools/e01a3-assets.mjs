import assert from 'node:assert/strict';
import { NodeIO, Accessor } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, instance, join, joinPrimitives, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Color } from 'three';
import { fileURLToPath } from 'node:url';

const path = (name) => fileURLToPath(new URL(`../client/public/assets/e01a/${name}.glb`, import.meta.url));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});

const surface = await io.read(path('oficios-visual'));
const root = surface.getRoot();
const ao = root.listMaterials().find((material) => material.getName() === 'Oficios suelo');
assert.ok(ao?.getOcclusionTexture() && ao.getBaseColorTexture() !== ao.getOcclusionTexture());
if (!root.listExtensionsUsed().some((ext) => ext.extensionName.includes('meshopt_compression'))) {
  // Keep the forge end and the market end separate for spatial culling. Within
  // each sector, join identical material primitives without changing vertices.
  const west = /^(Premium_Fragua|Premium_Oficios|Premium_Calzada_[01])$/;
  const square = /^(Premium_Concejo|Premium_Granero|Premium_Mercado|Premium_Maleza|Premium_Calzada_[23])$/;
  await surface.transform(
    join({ filter: (node) => west.test(node.getName()) }),
    join({ filter: (node) => square.test(node.getName()) }),
    instance({ min: 2 }),
    weld(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  assert.ok(root.listExtensionsUsed().some((ext) => ext.extensionName === 'EXT_mesh_gpu_instancing'));
  await io.write(path('oficios-visual'), surface);
}
const actor = await io.read(path('viajero'));
await actor.transform(dequantize());
const body = actor.getRoot().listMeshes()[0];
const tint = {
  'Paño índigo': '#456246', 'Lino sin teñir': '#baad8a', Cuero: '#5d3c28',
  Latón: '#9a763b', 'Lana granate': '#854d38', Piel: '#a77251',
  Pelo: '#3e291d', Marfil: '#c4b598', Pupila: '#231811',
};
const shared = actor.createMaterial('Viajero · color por vértice').setMetallicFactor(0).setRoughnessFactor(.87);
for (const prim of body.listPrimitives()) {
  const color = new Color(tint[prim.getMaterial()?.getName()] ?? '#6b5144');
  const previous = prim.getAttribute('COLOR_0');
  const count = prim.getAttribute('POSITION').getCount();
  const data = new Float32Array(count * 3);
  const c = [];
  for (let i = 0; i < count; i++) {
    previous?.getElement(i, c);
    data.set([color.r * (c[0] ?? 1), color.g * (c[1] ?? 1), color.b * (c[2] ?? 1)], i * 3);
  }
  const access = actor.createAccessor().setType(Accessor.Type.VEC3).setArray(data).setBuffer(prim.getAttribute('POSITION').getBuffer());
  prim.setMaterial(shared);
  prim.setAttribute('COLOR_0', access);
  prim.setAttribute('TEXCOORD_0', null);
  prim.setAttribute('TANGENT', null);
}
const before = body.listPrimitives();
const joined = joinPrimitives(before);
for (const prim of before) prim.dispose();
body.addPrimitive(joined);
await actor.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: .38, error: .012 }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const rootActor = actor.getRoot();
assert.equal(rootActor.listSkins().length, 1);
assert.deepEqual(rootActor.listAnimations().map((a) => a.getName()).sort(), ['Idle_Stand', 'Run', 'Walk']);
console.log(`Viajero LOD: ${body.listPrimitives()[0].getIndices().getCount() / 3} triángulos, un material`);
await io.write(path('viajero-lod'), actor);
