export const plazaCamera = { target: [-9.8, 1.05, -3.35] as [number, number, number], span: 16, yaw: .42, pitch: .73 };
export const plazaSpawn: [number, number, number] = [-9.4, 0, -3.4];
export const plazaFormation: Array<[number, number]> = [
  [-8.65,1.8], [-7.05,.78], [-10.26,.15], [-7.85,-.37],
  [-11.01,-1.30], [-9.58,-1.49], [-8.23,-1.95], [-9.4,-3.4],
  [-11.74,-3.61], [-7.47,-3.77], [-11.18,-5.62], [-9.46,-5.84],
  [-7.16,-5.86], [-10.25,-7.83], [-7.04,-7.82],
];

export const lightPresets = {
  morning: { sun: 0xfff0d7, strength: 2.85, angle: [28,40,18], sky: 0xd7e9ff, ground: 0xa0886c, fill: 1.08, ibl: .33 },
  evening: { sun: 0xffd5a9, strength: 3.05, angle: [-37,22,18], sky: 0xdce9ff, ground: 0xa98b70, fill: .95, ibl: .32 },
  soft: { sun: 0xffebd8, strength: 1.36, angle: [-23,32,-31], sky: 0xe7eeff, ground: 0xb3a38b, fill: 1.52, ibl: .45 },
};
export type LightPreset = keyof typeof lightPresets;
