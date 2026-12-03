import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import os from 'node:os';
import { Client } from '@colyseus/sdk';
import { chromium } from 'playwright-core';
import { PROTOCOL, TICK_MS } from '../shared/schema/plaza.ts';

const server = process.env.E01B_SERVER ?? 'http://127.0.0.1:3081';
const url = process.env.E01B_URL ?? 'http://127.0.0.1:3080/';
const seconds = Number(process.env.E01B_LOAD_SECONDS ?? 60);
assert.ok(seconds >= 30 && seconds <= 120);
const get = async path => {
  const response = await fetch(server + path);
  assert.ok(response.ok, `HTTP ${response.status} ${path}`);
  return response.json();
};
const { roomId } = await get('/session');
assert.equal((await get('/metrics')).bots, 40);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
});
const pages = [];
const rooms = [];
const errors = [];
let timer;

try {
  for (let i = 0; i < 2; i++) {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('?mode=multi&quality=low', url).href);
    await page.waitForFunction(() => window.e01a?.networkState()?.authoritative, {}, {timeout:55_000});
    await page.evaluate(index => {
      const app = window.e01a;
      const start = performance.now();
      app.setInput(() => {
        const angle = (performance.now()-start) * .0014 + index;
        return { horizontal:.65 * Math.cos(angle), vertical:.65 * Math.sin(angle), running:false };
      });
    }, i);
    pages.push(page);
  }

  for (let i = 0; i < 8; i++) {
    const room = await new Client(server).joinById(roomId, { version: PROTOCOL });
    rooms.push(room);
  }
  let seq = 0;
  timer = setInterval(() => {
    seq++;
    for (const [i, room] of rooms.entries()) {
      const phase = seq * .046 + i * 1.1;
      room.send('intent', { seq, x: Math.cos(phase), z: Math.sin(phase), stance: (i+Math.floor(seq / 80)) % 3 });
    }
  }, TICK_MS);
  await sleep(600);
  const initial = await get('/metrics');
  assert.equal(initial.humans, 10);
  const last = rooms.at(-1);
  const moving = new Set();
  const previous = new Map();
  last.onStateChange(state => {
    for (const [id, actor] of state.entities) {
      const sample = [actor.x, actor.y, actor.z];
      const prior = previous.get(id);
      if (prior && sample.some((v, i) => Math.abs(v-prior[i]) > .001)) moving.add(id);
      previous.set(id, sample);
    }
  });
  if (!initial.visibility?.active) assert.equal(last.state.entities.size, 50);
  await Promise.all(pages.map(page => page.evaluate(() => window.e01a.beginSample())));
  const start = await get('/metrics');
  await sleep(seconds * 1000);
  const serverMetrics = await get(`/metrics?since=${start.tick}`);
  const clientMetrics = await Promise.all(pages.map(page => page.evaluate(() => window.e01a.endSample())));
  assert.equal(serverMetrics.ticks, serverMetrics.ticksWith50);
  const totalMoved = serverMetrics.visibility?.active ? serverMetrics.entitiesMovedSince : moving.size;
  assert.equal(totalMoved, 50, `${totalMoved}/50 se desplazaron`);
  assert.ok(serverMetrics.effectiveHz >= 19.8 && serverMetrics.effectiveHz <= 20.2);
  if (!serverMetrics.visibility?.active) {
    assert.equal(serverMetrics.skippedTicks - start.skippedTicks, 0);
    assert.equal(serverMetrics.over50Ms, 0);
  }
  assert.ok(clientMetrics.every(m => m.api.includes('WebGL 2') && m.visibleCharacters <= 15));
  assert.deepEqual(errors, []);

  const result = {
    node: process.version, cpu: os.cpus()[0].model, chromium: browser.version(), roomId,
    requestedSeconds: seconds, composition: { chromium: 2, sdkSimulatedHumans: 8, serverBots: 40 },
    entitiesObservedMoving: totalMoved, server: { ...serverMetrics, skippedTicks: serverMetrics.skippedTicks - start.skippedTicks },
    clients: clientMetrics,
  };
  const path = new URL(`../docs/evidence/${serverMetrics.visibility?.active ? 'E02.1' : 'E01B'}/`, import.meta.url);
  await mkdir(path, { recursive: true });
  await writeFile(new URL('carga-50.json', path), JSON.stringify(result, null, 2)+'\n');
  console.log(JSON.stringify(result, null, 2));
} finally {
  clearInterval(timer);
  await Promise.allSettled(rooms.map(room => room.leave()));
  await browser.close();
}
