import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3, Box3 } from 'three';
import { loadPlaza } from './physics/plaza.ts';
import { moveActor } from '../shared/data/plaza-motion.ts';
import { SampleCollision } from '../shared/data/plaza-collision.ts';
import { InputQueue } from './rooms/plaza.ts';
import { parseIntent, STANCES, type Stance } from '../shared/schema/plaza.ts';

test('strict protocol and replay protection', () => {
  const queue = new InputQueue();
  const valid = { seq: 1, x: 1, z: 0, stance: 0 };
  for (const payload of [null, [], { ...valid, stance: 3 }, { ...valid, seq: 1.5 },
    { ...valid, x: NaN }, { ...valid, x: '1' }, { ...valid, x: 1, z: 1 },
    { ...valid, position: [1, 0, 1] }, { ...valid, x: 100 }, { ...valid, seq: 2 ** 32 }]) {
    assert.equal(parseIntent(payload), undefined);
    assert.equal(queue.push(payload), false);
  }
  assert.equal(queue.push(valid), true);
  assert.equal(queue.push({ ...valid, stance: 2 }), false);
  assert.deepEqual(queue.take(), valid);
  assert.equal(queue.take(), undefined);
  for (let seq = 2; seq <= 15; seq++) assert.equal(queue.push({ ...valid, seq }), true);
  assert.equal(queue.take()?.seq, 8);
});

test('each stance has its documented speed and clearance', () => {
  const box = (min: number[], max: number[]) =>
    new Box3(new Vector3(...min), new Vector3(...max));
  const world = new SampleCollision([
    { type: 'Floor', box: box([-10, -1, -10], [10, 0, 10]) },
    { type: 'Block', box: box([2, .5, -1], [4, 2, 1]) },
  ]);
  const start = { x: 0, y: 0, z: 0, rotY: 0, stance: 0 as Stance, moving: false };
  for (const [stance, { speed }] of STANCES.entries()) {
    const pose = moveActor(world, start, { seq: 1, x: 1, z: 0, stance: stance as Stance });
    assert.ok(Math.abs(pose.x - speed / 20) < .000001);
    assert.equal(pose.rotY, Math.PI / 2);
    assert.equal(pose.stance, stance);
  }
  const prone = { ...start, stance: 2 as Stance, x: 2.5 };
  assert.equal(moveActor(world, prone, { seq: 2, x: 0, z: 0, stance: 0 }).stance, 2);
});

test('Rapier-backed plaza stops at the wall and settles on six steps', async () => {
  const map = await loadPlaza();
  try {
    const wall = new Vector3(-5.7, 0, -.8);
    map.world.move(wall, 0, -2.1, 1.8);
    assert.ok(wall.z > -1.6);
    const stairs = new Vector3(-8.1, 0, -5.9);
    const heights = new Set<number>();
    for (let i = 0; i < 45; i++) {
      map.world.move(stairs, 0, -.10, 1.8);
      heights.add(Math.round(stairs.y * 100));
    }
    assert.deepEqual([...heights], [0,17,34,51,68,85,102]);
    const edge = new Vector3(29, 0, 29);
    map.world.move(edge, 5, 5);
    assert.ok(edge.x <= 29.735001 && edge.z <= 29.735001);
  } finally { map.dispose(); }
});
