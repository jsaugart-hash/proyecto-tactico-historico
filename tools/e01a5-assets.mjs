import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as pathJoin } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, dequantize, instance, join, meshopt, prune, simplify, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const file='client/public/assets/e01a/oficios-e01a5.glb';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder':MeshoptDecoder, 'meshopt.encoder':MeshoptEncoder,
});

const document=await io.read(file);
const root=document.getRoot();
const floor=root.listMaterials().find(m=>m.getName()==='Oficios suelo');
assert.ok(floor?.getOcclusionTexture() && floor.getEmissiveTexture() && floor.getNormalTexture());
if (root.listExtensionsUsed().some(e=>e.extensionName.includes('meshopt_compression'))) {
  console.log('La capa profesional ya está optimizada');
} else {
  const count=()=>root.listMeshes().flatMap(m=>m.listPrimitives()).reduce((sum,p)=>sum+(p.getIndices()?.getCount()??0)/3,0);
  const triangles=count();
  await document.transform(weld(),dedup());
  await MeshoptSimplifier.ready;
  const targets=root.listNodes().filter(n=>/^(Edificio_0[234]_|Cubierta_0[234]$)/.test(n.getName()));
  for (const mesh of new Set(targets.map(n=>n.getMesh()).filter(Boolean))) {
    for (const prim of mesh.listPrimitives()) {
      if ((prim.getIndices()?.getCount()??0)>=1200) {
        simplifyPrimitive(prim,{simplifier:MeshoptSimplifier,ratio:.55,error:.016});
      }
    }
  }
  await document.transform(
    join({filter:n=>/^(Edificio_02_|Cubierta_02$|Porche_02$|Premium_Fragua$)/.test(n.getName())}),
    join({filter:n=>/^(Edificio_0[34]_|Cubierta_0[34]$|Porche_04$|Premium_(Concejo|Granero|Mercado)$)/.test(n.getName())}),
    instance({min:2}),
    meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16}),
  );
  const encoder=process.env.E01A5_TOKTX;
  if (encoder) {
    const dir=await mkdtemp(pathJoin(tmpdir(),'e01a5-ktx-'));
    try {
      const color=floor.getBaseColorTexture();
      assert.equal(color.getMimeType(),'image/png');
      const source=pathJoin(dir,'calzada.png');
      const output=pathJoin(dir,'calzada.ktx2');
      await writeFile(source,color.getImage());
      execFileSync(encoder,['--t2','--encode','uastc','--uastc_quality','2','--zcmp','15',
        '--genmipmap','--assign_oetf','srgb',output,source],{stdio:'inherit'});
      color.setImage(await readFile(output)).setMimeType('image/ktx2');
      document.createExtension(KHRTextureBasisu).setRequired(true);
      console.log('Atlas de color KTX2:',color.getImage().length,'bytes');
    } finally { await rm(dir,{recursive:true,force:true}); }
  }
  await io.write(file,document);
  console.log('Triángulos de malla de la capa:',triangles,'→',count());
}

const actor = await io.read('client/public/assets/e01a/viajero-lod.glb');
const actorRoot = actor.getRoot();
const actorTriangles = () => actorRoot.listMeshes().flatMap(mesh => mesh.listPrimitives())
  .reduce((sum, primitive) => sum + primitive.getIndices().getCount() / 3, 0);
const originalActorTriangles = actorTriangles();
await actor.transform(
  dequantize(),
  simplify({ simplifier: MeshoptSimplifier, ratio: .42, error: .020 }),
  prune(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
assert.equal(actorRoot.listSkins().length, 1);
assert.deepEqual(actorRoot.listAnimations().map(animation => animation.getName()).sort(), ['Idle_Stand', 'Run', 'Walk']);
await io.write('client/public/assets/e01a/viajero-lod-e01a5.glb', actor);
console.log('Triángulos por viajero secundario:', originalActorTriangles, '→', actorTriangles());
