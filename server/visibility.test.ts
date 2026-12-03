import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { loadPlaza } from './physics/plaza.ts';
import { DEFAULT_VISION, PlazaVisibility } from './physics/visibility.ts';
import { visibilityScenarios } from './rooms/visibility-scenarios.ts';

const actor = (x: number, z: number, stance = 0, y = 0, rotY = 0) =>
  ({ x, y, z, stance, rotY, moving: false });

test('cone, range bands and target posture are decided before casting', () => {
  const vision = new PlazaVisibility(DEFAULT_VISION, () => false);
  const a = vision.observer(actor(0, 0));
  assert.equal(vision.sees(a, actor(0, 10, 2)), true);
  assert.equal(vision.sees(a, actor(0, 10.01, 2)), false);
  assert.equal(vision.sees(a, actor(0, 10.01, 1)), true);
  assert.equal(vision.sees(a, actor(0, 32, 0)), true);
  assert.equal(vision.sees(a, actor(0, 32.01, 0)), false);
  assert.equal(vision.sees(a, actor(3, 0)), false);
  assert.equal(vision.sees(a, actor(0, -3)), false);
  assert.equal(vision.sees(vision.observer(actor(0, 0, 0, 0, Math.PI)), actor(0, -3)), true);
  assert.equal(vision.rays, 4);
});

test('Rapier detects the existing wall corner, low cover and height changes', async () => {
  const map = await loadPlaza();
  try {
    const vision = new PlazaVisibility(DEFAULT_VISION, map.obstructed);
    const [watcher, target] = visibilityScenarios.cover;
    const a = vision.observer({ ...watcher, stance: 0, moving: false });
    const stairs = new Vector3(target.x, target.y, target.z);
    const sequence = [-7.8, -8.9, -9.55, -8.9, -7.8];
    const visible = sequence.map(z => {
      map.world.move(stairs, 0, z - stairs.z);
      return vision.sees(a, actor(stairs.x, stairs.z, 0, stairs.y));
    });
    assert.deepEqual(visible, [true, false, false, false, true]);
    const [lowA, lowB] = visibilityScenarios.low;
    const eye = vision.observer({ ...lowA, stance:0, moving:false });
    assert.deepEqual([0,1,2].map(stance => vision.sees(eye, { ...lowB, stance, moving:false })),
      [true,false,false]);
    assert.ok(vision.sees(eye, { ...lowB, y:.55, stance:1, moving:false }));
    assert.equal(vision.sees(vision.observer({ ...lowA, stance:2, moving:false }), {
      ...lowB, stance:0, moving:false,
    }), false);
  } finally { map.dispose(); }
});
