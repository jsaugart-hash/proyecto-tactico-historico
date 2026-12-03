import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const mode = process.argv[2] ?? 'verify';
const url = process.env.E01B_URL ?? 'http://127.0.0.1:3080/';
const directory = new URL(`../docs/evidence/${process.env.E01B_EVIDENCE ?? 'E01B'}/`, import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
});
const state = page => page.evaluate(() => window.e01a.networkState());
const distance = (a,b) => Math.hypot(a.x - b.x, a.z - b.z);
const wait = (page, predicate, args) => page.waitForFunction(predicate, args, { timeout: 55_000, polling: 50 });

async function join({ touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 800, height: 450 }, hasTouch: touch });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('?mode=multi&quality=low', url).href);
  await wait(page, () => window.e01a?.networkState()?.authoritative).catch(async error => {
    throw new Error(JSON.stringify({ errors, status: await page.locator('#status').textContent() }), { cause:error });
  });
  const gpu = await page.evaluate(() => window.e01a.stats());
  assert.match(gpu.api, /WebGL 2/);
  return { context, page, errors, gpu };
}
const shot = (page, name) => page.screenshot({path: new URL(name + '.png', directory).pathname, timeout: 55_000});

async function drive(page, x, z, options = {}) {
  const { blocked = false } = options;
  await page.evaluate(([x,z]) => {
    const app = window.e01a;
    app.setInput(() => {
      const me = app.networkState().predicted;
      const dx = (x - me.x) / .225, dz = (z - me.z) / .225;
      const c = Math.cos(app.rig.yaw), s = Math.sin(app.rig.yaw);
      return { horizontal: c * dx - s * dz, vertical: -s * dx - c * dz, running: false };
    });
  }, [x,z]);
  if (blocked) await sleep(2200);
  else await wait(page, ([x,z]) => {
    const me = window.e01a.networkState().authoritative;
    return Math.hypot(me.x-x, me.z-z) < .035;
  }, [x,z]);
  await page.evaluate(() => window.e01a.setInput(() => ({horizontal:0, vertical:0, running:false})));
  await wait(page, () => !window.e01a.networkState().authoritative.moving);
  return (await state(page)).authoritative;
}

async function startMovement(source, key) {
  if (key) {
    await source.page.keyboard.down(key);
    return () => source.page.keyboard.up(key);
  }
  const pad = await source.page.locator('#touch-pad').boundingBox();
  assert.ok(pad, 'El joystick táctil debe estar visible');
  const cdp = await source.context.newCDPSession(source.page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: pad.x + pad.width * .5, y: pad.y + pad.height * .82 }],
  });
  return async () => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  };
}

async function verify(a, b) {
  const aid = (await state(a.page)).id, bid = (await state(b.page)).id;
  await wait(a.page, id => window.e01a.networkState().displayed[id], bid);
  await wait(b.page, id => window.e01a.networkState().displayed[id], aid);
  assert.equal((await state(a.page)).roomId, (await state(b.page)).roomId);
  const movement = {};
  for (const [source, observer, id, key, label] of [
    [a, b, aid, 'KeyD', 'A'], [b, a, bid, null, 'B'],
  ]) {
    const start = (await state(source.page)).authoritative;
    const stop = await startMovement(source, key);
    try {
      await wait(observer.page, ({ id, start }) => {
        const { remotes, displayed } = window.e01a.networkState();
        return Math.hypot(remotes[id].x-start.x, remotes[id].z-start.z) > .27 &&
          Math.hypot(displayed[id].position[0]-start.x, displayed[id].position[2]-start.z) > .12;
      }, { id, start });
    } finally { await stop(); }
    await wait(source.page, () => !window.e01a.networkState().authoritative.moving);
    const end = (await state(source.page)).authoritative;
    assert.ok(distance(start,end) > .27);
    movement[label] = { input: key ? 'keyboard' : 'touch joystick', start, end };
    console.log(`Movimiento de ${label} verificado`);
  }
  assert.equal(await a.page.evaluate(() => window.e01a.state().follows), true);
  // Stage the screenshots in a clear part of the plaza using ordinary inputs.
  await drive(a.page, -10.50, -4.45);
  await drive(b.page, -9, -4.2);
  await Promise.all([a.page, b.page].map(page => page.selectOption('#distance', 'near')));
  const postures = [];
  for (const stance of [1,2,0]) {
    await a.page.keyboard.press(`Digit${stance+1}`);
    await b.page.getByRole('button', { name: ['De pie','Agachado','Tumbado'][stance], exact: true }).tap();
    for (const [page, other] of [[a.page,bid],[b.page,aid]]) {
      await wait(page, ({ stance, other }) => {
        const { authoritative, remotes, displayed } = window.e01a.networkState();
        const representation = displayed[other];
        return authoritative.stance === stance && remotes[other]?.stance === stance && representation &&
          representation.bodyHeight === 1 &&
          representation.clip === ['Idle_Stand','Crouch_Idle','Prone_Idle'][stance];
      }, { stance, other });
    }
    postures.push({ stance, aSeesB: (await state(a.page)).displayed[bid], bSeesA: (await state(b.page)).displayed[aid] });
    await shot(a.page, `A-postura-${stance}`);
    await shot(b.page, `B-postura-${stance}`);
    console.log(`Postura ${stance} verificada en ambos clientes`);
  }
  await Promise.all([a.page, b.page].map(page => page.selectOption('#distance', 'standard')));
  await drive(a.page, -8.1, -3.4);
  await drive(a.page, -8.1, -5.9);
  const stairs = await drive(a.page, -8.1, -9.6);
  assert.ok(Math.abs(stairs.y - 1.02) < .005);
  await wait(b.page, ({ id, height }) => Math.abs((window.e01a.networkState().displayed[id]?.position[1] ?? Infinity)-height) < .01,
    { id: aid, height: stairs.y });
  await shot(a.page, 'A-escalones');
  // Stay on the north side and try crossing the solid market obstacle to the south.
  await drive(b.page, -8.62, -3.4);
  await drive(b.page, -5.7, -3.4);
  const wall = await drive(b.page, -5.7, -.8, { blocked: true });
  assert.ok(wall.z < -2.6 && wall.z > -3.4, JSON.stringify(wall));
  await shot(b.page, 'B-muro');
  await b.context.close();
  await wait(a.page, id => !(id in window.e01a.networkState().remotes) && !(id in window.e01a.networkState().displayed), bid);
  await shot(a.page, 'A-tras-desconexion');
  const returned = await join();
  try {
    const fresh = (await state(returned.page)).id;
    assert.notEqual(fresh, bid);
    await wait(a.page, id => {
      const keys = Object.keys(window.e01a.networkState().displayed);
      return keys.length === 1 && keys[0] === id;
    }, fresh);
    await shot(a.page, 'A-tras-reentrada');
    return { aid, bid, roomId: (await state(a.page)).roomId, movement, postures, stairs, wall, removed: bid, reentered: fresh };
  } finally { await returned.context.close(); }
}

async function latency(a, b) {
  const response = await fetch(new URL('/e01b/session', url));
  assert.ok(response.ok);
  const { simulatedRttMs } = await response.json();
  assert.equal(simulatedRttMs, 180);
  const aid = (await state(a.page)).id;
  await wait(b.page, id => window.e01a.networkState().displayed[id], aid);
  await b.page.evaluate(id => {
    const app = window.e01a;
    const samples = [];
    const timer = setInterval(() => {
      const n = app.networkState(), displayed = n.displayed[id];
      if (displayed) samples.push({
        tick: n.tick, renderTick: n.renderTick, authoritative: n.remotes[id],
        displayed: displayed.position, interpolation: app.inspectInterpolation(id),
      });
    }, 40);
    window.readLatencyTrace = () => { clearInterval(timer); return samples; };
  }, aid);
  const prediction = await a.page.evaluate(() => {
    const app = window.e01a;
    const start = app.networkState().authoritative;
    const started = performance.now();
    const moved = pose => Math.hypot(pose.x-start.x,pose.z-start.z) > .08;
    let predictedMs, confirmedMs, finalCommand;
    let inputs = 0;
    app.setInput(() => {
      // Count input samples instead of timing a key press against the software GPU.
      const moving = inputs++ < 12;
      queueMicrotask(() => {
        if (inputs === 12) finalCommand = app.networkState().seq;
        if (predictedMs === undefined && moved(app.networkState().predicted)) predictedMs = performance.now()-started;
      });
      return {horizontal: moving ? (inputs <= 6 ? -1 : 1) : 0, vertical:0, running:false};
    });
    return new Promise(resolve => {
      const timer = setInterval(() => {
        const n = app.networkState(), ms = performance.now()-started;
        if (confirmedMs === undefined && (moved(n.authoritative) || n.authoritative.moving)) confirmedMs = ms;
        const error = Math.hypot(n.predicted.x-n.authoritative.x,n.predicted.y-n.authoritative.y,n.predicted.z-n.authoritative.z);
        const settled = confirmedMs !== undefined && finalCommand !== undefined && n.ack >= finalCommand && !n.authoritative.moving && error < .005;
        if (!settled && ms < 20000) return;
        clearInterval(timer);
        resolve({ inputs, predictedMs, confirmedMs, error, convergedByMs: ms, reconciliations: n.reconciliations,
          maxCorrection: n.maxCorrection, final: n.authoritative });
      }, 10);
    });
  });
  assert.ok(prediction.predictedMs < prediction.confirmedMs, JSON.stringify(prediction));
  assert.ok(prediction.error < .005);
  await wait(b.page, () => window.readLatencyTrace && Object.keys(window.e01a.networkState().displayed).length > 0);
  const samples = await b.page.evaluate(() => window.readLatencyTrace());
  const probe = samples.find(s => s.interpolation)?.interpolation;
  assert.ok(probe && probe.from.tick < probe.to.tick, JSON.stringify(samples.slice(-3)));
  for (const axis of ['x','y','z']) {
    assert.ok(Math.abs((probe.from.pose[axis] + probe.to.pose[axis]) * .5 - probe.pose[axis]) < 1e-6);
  }
  assert.ok(samples.some(s => s.tick > s.renderTick));
  await wait(b.page, ({ id, final }) => {
    const n = window.e01a.networkState().displayed[id].position;
    return Math.hypot(n[0]-final.x,n[2]-final.z) < .015;
  }, { id: aid, final: prediction.final });
  await shot(a.page, 'latencia-A');
  await shot(b.page, 'latencia-B');
  return { simulatedRttMs, prediction, samples };
}

try {
  assert.ok(['verify','latency'].includes(mode));
  await mkdir(directory, { recursive: true });
  const a = await join();
  const b = await join({ touch: true });
  console.log('Dos contextos listos');
  const result = await (mode === 'verify' ? verify : latency)(a,b);
  assert.deepEqual([...a.errors,...b.errors], []);
  await writeFile(new URL(mode === 'verify' ? 'dos-clientes.json' : 'latencia.json',directory),
    JSON.stringify({ chromium: browser.version(), api: a.gpu.api, renderer: a.gpu.renderer, ...result }, null, 2)+'\n');
  console.log(`E01B ${mode} OK`);
} finally { await browser.close(); }
