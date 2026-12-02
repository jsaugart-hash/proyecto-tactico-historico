import { DataTexture, EquirectangularReflectionMapping, RGBAFormat, Color } from 'three';

export const plazaCamera = { target: [-9.8, 1.05, -3.35] as [number, number, number], span: 16, yaw: .42, pitch: .73 };
export const plazaSpawn: [number, number, number] = [-9.4, 0, -3.4];
export const plazaFormation: Array<[number, number]> = [
  [-8.65,1.8], [-7.05,.78], [-10.26,.15], [-7.85,-.37],
  [-11.01,-1.30], [-9.58,-1.49], [-8.23,-1.95], [-9.4,-3.4],
  [-11.74,-3.61], [-7.47,-3.77], [-11.18,-5.62], [-9.46,-5.84],
  [-7.16,-5.86], [-10.25,-7.83], [-7.04,-7.82],
];

export const lightPresets = {
  morning: { sun: 0xfff0d7, strength: 2.65, angle: [-26,44,28], sky: 0xd7e9ff, ground: 0xa0886c, fill: 1.46, ibl: .075 },
  evening: { sun: 0xffd0a1, strength: 2.58, angle: [-37,22,-26], sky: 0xdce9ff, ground: 0xa98b70, fill: 1.47, ibl: .09 },
  soft: { sun: 0xffebd8, strength: 1.49, angle: [-23,32,-31], sky: 0xe7eeff, ground: 0xb3a38b, fill: 1.91, ibl: .12 },
};
export type LightPreset = keyof typeof lightPresets;

/** Small, locally generated linear sky probe. It contains no downloaded pixels. */
export function skyProbe() {
  const width = 64;
  const height = 32;
  const pixels = new Uint8Array(width * height * 4);
  const horizon = new Color(0xb9cce3);
  const zenith = new Color(0x7797be);
  const earth = new Color(0x807267);
  const color = new Color();
  for (let y = 0; y < height; y++) {
    const elevation = y / (height - 1) * 2 - 1;
    color.copy(horizon).lerp(elevation > 0 ? zenith : earth, Math.abs(elevation) ** .68);
    for (let x = 0; x < width; x++) {
      const shade = .85 + .15 * Math.cos(x / width * Math.PI * 2);
      const index = (y * width + x) * 4;
      pixels.set([color.r * shade * 255, color.g * shade * 255, color.b * shade * 255, 255], index);
    }
  }
  const texture = new DataTexture(pixels, width, height, RGBAFormat);
  texture.mapping = EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}
