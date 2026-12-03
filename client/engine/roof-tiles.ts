import { MathUtils, Source, type MeshStandardMaterial, type Texture } from 'three';

export function softenRoofTiles(material: MeshStandardMaterial, maps: Map<Texture, Texture>) {
  const original = material.map;
  if (!original) return;
  let softened = maps.get(original);
  if (!softened) {
    const image = original.image as CanvasImageSource & { width: number; height: number };
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    const luminance = (i: number) => .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
    let total = 0;
    for (let i = 0; i < data.length; i += 4) total += luminance(i);
    const mean = total / (data.length / 4);
    for (let i = 0; i < data.length; i += 4) {
      const light = luminance(i);
      const value = MathUtils.lerp(mean, light, .58);
      data[i] = value + .54 * (data[i] - light);
      data[i + 1] = value + .54 * (data[i + 1] - light);
      data[i + 2] = value + .54 * (data[i + 2] - light);
    }
    context.putImageData(pixels, 0, 0);
    softened = original.clone();
    softened.source = new Source(canvas);
    softened.needsUpdate = true;
    maps.set(original, softened);
  }
  material.map = softened;
  material.normalScale.multiplyScalar(.84);
}
