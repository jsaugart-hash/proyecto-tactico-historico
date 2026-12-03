import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { chromium } from 'playwright-core';

const mode = process.argv[2] ?? 'verify';
const url = process.env.E01A_URL ?? 'http://127.0.0.1:3000/';
const executablePath = process.env.CHROMIUM_BIN;
const software = process.env.E01A_SWIFTSHADER === '1';
const duration = Number(process.env.E01A_BENCH_SECONDS ?? 60);
const quality = process.env.E01A_QUALITY ?? 'medium';
const output = new URL('../docs/evidence/E01A/', import.meta.url);

const browser = await chromium.launch({
  executablePath,
  // This flag explicitly permits Chromium's local software renderer.
  args: software ? ['--enable-unsafe-swiftshader'] : [],
});

function endpoint(view, capture = false) {
  const pageUrl = new URL(url);
  if (view) pageUrl.searchParams.set('view', view);
  if (capture) pageUrl.searchParams.set('capture', '1');
  return pageUrl.href;
}

const viewport = mode === 'capture' ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('response', (response) => {
  if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`);
});
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.setDefaultTimeout(45_000);

async function ready() {
  await page.waitForFunction(() => window.e01a, {}, { timeout: 45_000 });
  await page.waitForFunction(() => window.e01a.stats().drawCalls > 0);
}

async function verify() {
  await page.goto(endpoint());
  await ready();
  const click = (id) => page.locator(id).evaluate((element) => element.click());
  const chooseQuality = (value) => page.locator('#quality').evaluate((select, option) => {
    select.value = option;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  await chooseQuality('low');
  const information = await page.evaluate(() => window.e01a.information);
  assert.deepEqual(information.floor, [60, .5, 60]);
  assert.ok(Math.abs(information.visualBounds[0] - 60) < .02);
  assert.ok(Math.abs(information.visualBounds[2] - 60) < .02);
  assert.ok(information.colliders > 40);
  assert.deepEqual(information.clips.map((clip) => clip.name).sort(), ['Idle_Stand', 'Run', 'Walk']);
  assert.ok(information.clips.every((clip) => clip.duration > .45 && clip.tracks > 6));
  assert.deepEqual(information.sockets, [true, true, true, true]);
  console.log("GLB, escala y rig verificados");
  const state = () => page.evaluate(() => window.e01a.state());
  const initial = await state();
  assert.equal(initial.follows, true);
  await click('#overview');
  assert.equal((await state()).follows, false);
  await click('#tactical');
  await click('#rotate-right');
  assert.ok((await state()).yaw > initial.yaw);
  await click('#zoom-in');
  assert.ok((await state()).span < initial.span);
  await click('#tactical');
  await chooseQuality('low');
  assert.equal((await state()).quality, 'low');
  await chooseQuality('high');
  assert.equal((await state()).quality, 'high');
  await chooseQuality('low');
  await click('#cutaway');
  assert.equal((await state()).cutaway, true);
  await click('#cutaway');
  assert.equal((await state()).cutaway, false);

  console.log("Vistas, zoom, calidad y cubierta manual verificados");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.down('KeyW');
  try {
    await page.waitForFunction(() => window.e01a.state().clip === 'Walk');
    await page.waitForFunction(({ x,z }) => {
      const current = window.e01a.state().position;
      return Math.hypot(current[0] - x,current[2] - z) > .12;
    }, { x: initial.position[0], z: initial.position[2] });
    const ringDrift = await page.evaluate(() => {
      const { ring, root } = window.e01a.player;
      const feet = root.getWorldPosition(root.position.clone());
      const marker = ring.getWorldPosition(feet.clone());
      return marker.sub(feet).sub(ring.position).length();
    });
    assert.ok(ringDrift < .000001, 'El indicador debe acompañar los pies durante Walk');
  } finally { await page.keyboard.up('KeyW'); }
  await page.keyboard.down('Shift');
  await page.keyboard.down('KeyD');
  try {
    await page.waitForFunction(() => window.e01a.state().clip === 'Run');
  } finally {
    await page.keyboard.up('KeyD');
    await page.keyboard.up('Shift');
  }
  await page.waitForFunction(() => window.e01a.state().clip === 'Idle_Stand');
  const final = await state();
  assert.notDeepEqual(final.position, initial.position);
  assert.notDeepEqual(final.focus, initial.focus);
  console.log("Teclado, clips y seguimiento verificados");
  const hits = await page.evaluate(() => {
    const { world, player } = window.e01a;
    const test = player.root.position.clone();
    const move = (start, dx, dz) => {
      test.set(...start);
      world.move(test, dx, dz);
      return test.toArray();
    };
    return {
      doorway: move([15.8,0,6.6], 0,-4),
      wall: move([18.48,0,6.6],0,-5),
      steps: move([-8.1,0,-5.9],0,-4.5),
      gate: move([-1,0,25.9],0,-6),
      groundEdge: move([29,0,25.9], 3, 0),
    };
  });
  assert.ok(hits.doorway[2] < 3.2 && Math.abs(hits.doorway[1] - .09) < .01, JSON.stringify(hits));
  assert.ok(hits.wall[2] >= 4.9, JSON.stringify(hits));
  assert.ok(Math.abs(hits.steps[1] - 1.02) < .01, JSON.stringify(hits));
  assert.ok(hits.gate[2] < 21, JSON.stringify(hits));
  assert.ok(hits.groundEdge[0] < 30, JSON.stringify(hits));
  await page.evaluate(() => {
    window.e01a.selectView("tactical");
    window.e01a.player.root.position.set(15.8,.09,2.6);
  });
  await page.waitForFunction(() => window.e01a.state().cutaway);
  await click('#metrics-toggle');
  await page.waitForFunction(() => document.getElementById('metrics')?.textContent?.includes('FPS'));
  assert.match(await page.locator('#metrics').textContent(), /FPS/);
  const desktop = await page.evaluate(() => window.e01a.stats());
  console.log("Colisiones, cubierta automática y métricas verificadas");
  await page.close();

  const mobile = await browser.newPage({
    viewport: { width: 412, height: 794 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  });
  try {
    await mobile.goto(endpoint());
    await mobile.waitForFunction(() => window.e01a);
    const mobileQuality = (value) => mobile.locator('#quality').evaluate((select, option) => {
      select.value = option;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
    await mobileQuality('high');
    assert.equal(await mobile.evaluate(() => window.e01a.stats().dpr),1.5);
    await mobileQuality('low');
    const pad = await mobile.locator('#touch-pad').boundingBox();
    assert.ok(pad);
    const cdp = await mobile.context().newCDPSession(mobile);
    const x = pad.x + pad.width * .5;
    const y = pad.y + pad.height * .25;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{x,y}] });
    await mobile.waitForFunction(() => window.e01a.state().clip === 'Walk');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await mobile.waitForFunction(() => window.e01a.state().clip === 'Idle_Stand');
  } finally { await mobile.close(); }
  console.log(JSON.stringify({ information, hits, desktop, mobile: 'táctil y DPR 1.5 verificados en emulación' }, null, 2));
}

const shots = [
  ['overview', '01-vista-general.png', true],
  ['tactical', '02-camara-tactica.png', false],
  ['market', '03-plaza-del-mercado.png', true],
  ['alley', '04-callejon-medieval.png', true],
  ['wall', '05-muralla-y-torre.png', true],
  ['character', '06-viajero.png', true],
  ['interior', '07-interior-posada.png', true],
  ['crowd', '08-quince-personajes.png', true],
];

async function capture() {
  await mkdir(output,{ recursive: true });
  await page.goto(endpoint('overview', true));
  await ready();
  const selected = process.env.E01A_CAPTURE_VIEW;
  const captureList = selected ? shots.filter(([view]) => view === selected) : shots;
  assert.ok(captureList.length, `Vista desconocida: ${selected}`);
  for (const [view, name, clean] of captureList) {
    await page.evaluate(({ view, clean }) => {
      document.body.classList.toggle('capture', clean);
      window.e01a.selectView(view);
    }, { view, clean });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    if (view === 'crowd') assert.equal(await page.evaluate(() => window.e01a.stats().visibleCharacters), 15);
    await page.screenshot({ path: fileURLToPath(new URL(name, output)), timeout: 60_000 });
    console.log(name);
  }
}

async function benchmark() {
  assert.ok(Number.isFinite(duration) && duration > 0);
  assert.ok(['low','medium','high'].includes(quality));
  await page.goto(endpoint('crowd', true));
  await ready();
  await page.evaluate((quality) => window.e01a.applyQuality(quality), quality);
  await page.waitForTimeout(5_000);
  await page.evaluate(() => window.e01a.beginSample());
  await page.waitForFunction(
    (ms) => window.e01a.stats().testElapsedMs >= ms, duration * 1000,
    { polling: 500, timeout: (duration + 120) * 1000 },
  );
  const results = await page.evaluate(() => window.e01a.endSample());
  assert.equal(results.visibleCharacters,15);
  assert.ok(results.frames > 3 && results.drawCalls > 0 && results.triangles > 0);
  const data = {
    capturedAt: new Date().toISOString(),
    browser: browser.version(),
    mode: 'Chromium headless',
    software: /swiftshader|llvmpipe|software/i.test(results.renderer),
    platform: `${os.platform()} ${os.arch()} ${os.release()}`,
    cpu: os.cpus()[0].model,
    availableThreads: os.availableParallelism(),
    quality, durationSecondsRequested: duration,
    ...results,
  };
  if (duration >= 60) {
    await mkdir(output,{ recursive: true });
    await writeFile(new URL(`rendimiento-${quality}.json`,output),JSON.stringify(data,null,2)+'\n');
  }
  console.log(JSON.stringify(data,null,2));
}

try {
  assert.ok(['verify','capture','bench'].includes(mode), `Modo desconocido: ${mode}`);
  await { verify, capture, bench: benchmark }[mode]();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
