import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { Client } from '@colyseus/sdk';
import { PROTOCOL } from '../shared/schema/plaza.ts';

const endpoint = process.env.E01B_SERVER ?? 'http://127.0.0.1:3081';
const { roomId } = await (await fetch(endpoint + '/session')).json();
const client = new Client(endpoint);
await assert.rejects(() => client.joinById(roomId, { version: PROTOCOL + 1 }), /Versión/);
const room = await client.joinById(roomId, { version: PROTOCOL });
try {
  await new Promise(resolve => room.onStateChange.once(resolve));
  const self = () => room.state.entities.get(room.sessionId).toJSON();
  room.send('intent', { seq: 1, x: 1, z: 0, stance: 1 });
  for (let i = 0; self().ack !== 1 && i < 30; i++) await sleep(50);
  await sleep(150);
  const accepted = self();
  assert.equal(accepted.ack, 1);
  assert.equal(accepted.stance, 1);
  for (const data of [
    { seq: 2, x: -1, z: 0, stance: 9 },
    { seq: 1, x: -1, z: 0, stance: 2 },
    { seq: 3, x: -1, z: 0, stance: 2, position: [20, 0, 20] },
  ]) {
    room.send('intent', data);
    await sleep(180);
    assert.deepEqual(self(), accepted);
  }
  console.log(JSON.stringify({ incompatibleVersionRejected: true, accepted,
    invalidStanceIgnored: true, duplicateIgnored: true, injectedPositionIgnored: true }, null, 2));
} finally { await room.leave(); }
