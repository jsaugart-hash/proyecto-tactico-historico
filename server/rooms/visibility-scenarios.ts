/** Reproducible starting positions for the loopback integration tests. */
export const visibilityScenarios = {
  cover: [
    { x: -13.6, y: 0, z: -7.2, rotY: Math.PI / 2 },
    { x: -8.1, y: 0, z: -5.9, rotY: -Math.PI / 2 },
  ],
  pose: [
    { x: -11.8, y: 0, z: -3.9, rotY: Math.PI / 2 },
    { x: -9.45, y: 0, z: -3.9, rotY: -Math.PI / 2 },
  ],
  low: [
    { x: -9.3, y: 0, z: -2.2, rotY: 0 },
    { x: -9.3, y: 0, z: 3.04, rotY: Math.PI },
  ],
} as const;
export type VisibilityScenario = keyof typeof visibilityScenarios;
