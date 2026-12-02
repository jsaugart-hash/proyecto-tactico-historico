import { Group, InstancedMesh, Mesh, Object3D, Vector3, type Object3D as SceneNode } from 'three';
import type { Plant } from './assets';
import type { Quality } from './visuals';

export function makeVegetation(source: SceneNode, plants: Plant[]) {
  const group = new Group();
  const batches = new Map<string, Plant[]>();
  const matrix = new Object3D();
  for (const plant of plants) {
    const [kind, x, , z] = plant;
    const key = `${kind}:${Math.floor(x / 12)}:${Math.floor(z / 12)}`;
    const batch = batches.get(key);
    if (batch) batch.push(plant);
    else batches.set(key, [plant]);
  }

  source.updateMatrixWorld(true);
  const instanceMatrix = matrix.matrix.clone();
  function build(geometry: Mesh, entries: Plant[]) {
    const mesh = new InstancedMesh(geometry.geometry, geometry.material, entries.length);
    for (const [index, [, x, y, z, scale, angle]] of entries.entries()) {
      matrix.position.set(x, y, z);
      matrix.scale.setScalar(scale);
      matrix.rotation.y = angle;
      matrix.updateMatrix();
      mesh.setMatrixAt(index, instanceMatrix.multiplyMatrices(matrix.matrix, geometry.matrixWorld));
    }
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    return mesh;
  }

  const groups: { detailed: InstancedMesh; simple: InstancedMesh; center: Vector3 }[] = [];
  for (const entries of batches.values()) {
    const [kind] = entries[0];
    const near = source.getObjectByName(kind + '_cerca');
    const far = source.getObjectByName(kind + '_lejos');
    if (!(near instanceof Mesh) || !(far instanceof Mesh)) throw new Error(`Falta la malla de ${kind}.`);
    const detailed = build(near, entries);
    const simple = build(far, entries);
    if (kind === 'Olivo' || kind === 'Cipres') {
      detailed.castShadow = true;
      simple.castShadow = true;
    }
    group.add(detailed, simple);
    groups.push({ detailed, simple, center: detailed.boundingSphere!.center });
  }

  return {
    group,
    update(focus: Vector3, quality: Quality, span: number) {
      const threshold = quality === 'high' ? 23 : 15;
      for (const { detailed, simple, center } of groups) {
        const showDetail = quality !== 'low' && span < 22 && center.distanceToSquared(focus) < threshold * threshold;
        detailed.visible = showDetail;
        simple.visible = !showDetail;
      }
    },
  };
}
