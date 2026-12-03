import { Color, Float32BufferAttribute, MathUtils, SkinnedMesh, type Object3D } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const outfits = [
  { name: 'Capucha granate', coat: '#995948', mantle: '#9a524d', hood: '#8f403b', linen: '#bea98d' },
  { name: 'Manto de lino', coat: '#7d733d', mantle: '#d3b480', hood: '#bc9864', linen: '#b39868' },
  { name: 'Túnica añil', coat: '#3c6686', mantle: '#537784', hood: '#426486', linen: '#b4b6a9' },
] as const;

// The crowd LOD packs the original material zones into linear vertex colours.
// In its bind coordinates y = -1 is the sole and y = 1 is the hood crown.
export function crowdAppearances(model: Object3D) {
  const source = model.getObjectByName('Viajero_indumentaria_y_rostro');
  if (!(source instanceof SkinnedMesh)) throw new Error('El LOD del grupo carece de malla con rig');
  const position = source.geometry.getAttribute('position');
  const normal = source.geometry.getAttribute('normal');
  const colors = source.geometry.getAttribute('color');

  return outfits.map((outfit, variant) => {
    const coat = new Color(outfit.coat);
    const mantle = new Color(outfit.mantle);
    const hood = new Color(outfit.hood);
    const linen = new Color(outfit.linen);
    const positions = new Float32BufferAttribute(position.count * 3, 3);
    const normals = new Float32BufferAttribute(position.count * 3, 3);
    const tint = new Float32BufferAttribute(position.count * 3, 3);

    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      const r = colors.getX(i);
      const g = colors.getY(i);
      const b = colors.getZ(i);
      const isCoat = g > r && g > b;
      const isLinen = r > .34 && g > .27 && b > .16;
      const isWool = r > g * 2.7 && r > .16 && r < .25 && y > .4;
      const isHood = isWool && y > .76;
      const fabric = isCoat ? coat : isLinen ? linen : isWool ? (isHood ? hood : mantle) : null;
      const light = isCoat ? g / .114 : isLinen ? r / .45 : r / .22;
      if (fabric) tint.setXYZ(i, fabric.r * light, fabric.g * light, fabric.b * light);
      else tint.setXYZ(i, r, g, b);

      const hoodWidth = variant === 0 && isHood ? .42 : 0;
      const shoulderWidth = variant === 1 && isWool && !isHood
        ? .36 * (1 - MathUtils.smoothstep(y, .48, .68)) : 0;
      const hem = variant === 2 && (isCoat || (isLinen && r < .41))
        && y > -.13 && Math.abs(x) < .24 ? .22 * (1 - MathUtils.smoothstep(y, -.07, .19)) : 0;
      const width = 1 + hoodWidth + shoulderWidth;
      const depth = 1 + hoodWidth + shoulderWidth * .4;
      positions.setXYZ(i, x * width, y - hem, z * depth);
      const nx = normal.getX(i) / width;
      const ny = normal.getY(i);
      const nz = normal.getZ(i) / depth;
      const length = Math.hypot(nx, ny, nz) || 1;
      normals.setXYZ(i, nx / length, ny / length, nz / length);
    }

    const appearance = clone(model);
    const mesh = appearance.getObjectByName(source.name) as SkinnedMesh;
    mesh.geometry = source.geometry.clone();
    mesh.geometry.setAttribute('position', positions);
    mesh.geometry.setAttribute('normal', normals);
    mesh.geometry.setAttribute('color', tint);
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
    return { name: outfit.name, appearance };
  });
}
