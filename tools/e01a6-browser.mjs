import assert from 'node:assert/strict';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { chromium } from 'playwright-core';
import { plazaCamera, plazaSpawn } from '../client/engine/premium.ts';

const mode = process.argv[2] ?? 'capture';
assert.ok(['capture', 'bench'].includes(mode));
const version = process.argv[3] ?? 'E01A.6';
assert.ok(['E01A.6', 'E01A.7', 'E01A.7.1'].includes(version));
const silhouettes = version === 'E01A.7.1';
const redesigned = silhouettes || version === 'E01A.7';
const baseline = redesigned ? 'E01A.6' : 'E01A.5';
const before = process.env.E01A_BASELINE_URL ?? (redesigned ? 'http://127.0.0.1:3071/' : 'http://127.0.0.1:3061/');
const after = process.env.E01A_URL ?? (redesigned ? 'http://127.0.0.1:3072/' : 'http://127.0.0.1:3062/');
const output = new URL(`../docs/evidence/${version}/`, import.meta.url);
const desktop = { width: 1920, height: 1080 };
const landscape = { width: 1280, height: 720 };
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
});

async function session(url, viewport, work) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`);
  });
  try {
    await page.goto(new URL('?capture=1', url).href);
    await page.waitForFunction(() => window.e01a?.stats().drawCalls > 0, {}, { timeout: 45_000 })
      .catch(async error => {
        throw new Error(`${await page.locator('#status').textContent()}\n${errors.join('\n')}`, { cause: error });
      });
    const data = await page.evaluate(() => ({
      info: window.e01a.information, api: window.e01a.stats().api,
    }));
    assert.match(data.api, /WebGL 2/);
    if (url === after) {
      assert.deepEqual(Object.values(data.info.crowdVariants), redesigned ? [5,4,4] : [5,4,5]);
      assert.equal(data.info.roofTileMaps, 2);
    }
    await work(page);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

function frames(page) {
  return page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function view(page, overrides = {}) {
  await page.evaluate(({ camera, spawn, shot }) => {
    const app = window.e01a;
    app.selectView(shot.crowd ? 'crowd' : 'tactical');
    app.setCrowdCount(shot.crowd ?? 1);
    app.setLighting(shot.light ?? 'evening');
    if (!shot.crowd) app.player.root.position.set(...(shot.position ?? spawn));
    app.player.root.rotation.y = 1.28;
    app.rig.setView(shot.target ?? camera.target, shot.span ?? camera.span,
      camera.yaw, camera.pitch, false);
    app.rig.update(app.player.root.position, 0);
    if (!shot.active) app.freezeActors();
  }, { camera: plazaCamera, spawn: plazaSpawn, shot: overrides });
  await frames(page);
  if (overrides.crowd) {
    assert.equal(await page.evaluate(() => window.e01a.stats().visibleCharacters), overrides.crowd);
  }
}

async function image(page, name) {
  const buffer = await page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)), timeout: 90_000 });
  console.log(name);
  return buffer;
}

async function pair(page, { span = 12, light = 'evening', yaw = 1.28, clip = 'Idle_Stand', turn = 0 } = {}) {
  await page.evaluate(({ camera, span, light, yaw, clip, turn, silhouettes }) => {
    const app = window.e01a;
    app.selectView('crowd');
    app.setCrowdCount(1);
    app.setLighting(light);
    app.freezeActors();
    if (silhouettes) app.player.ring.visible = false;
    app.player.root.position.set(...(silhouettes ? [-10.05,0,-4.25] : [-11.43,0,-3.83]));
    app.merchant.root.position.set(...(silhouettes ? [-9.1,0,-2.8] : [-9.45,0,-3.83]));
    app.player.root.rotation.y = app.merchant.root.rotation.y = yaw;
    app.merchant.root.visible = true;
    for (const actor of [app.player, app.merchant]) {
      actor.setClip(clip);
      // Move beyond the crossfade and sample the same phase on both LOD meshes.
      actor.advance(.35);
      actor.pose(clip === 'Run' ? .20 : .35);
    }
    app.rig.setView([-10.44, .93, -3.83], span, camera.yaw + turn, camera.pitch, false);
  }, { camera: plazaCamera, span, light, yaw, clip, turn, silhouettes });
  await frames(page);
  assert.deepEqual(await page.evaluate(() => [window.e01a.stats().visibleCharacters,window.e01a.merchant.detailed]), [2,span <= 13]);
}

async function capture() {
  if (silhouettes) {
    await copyFile(new URL('../E01A.7/01-despues-16m.png', output), new URL('00-antes-16m.png', output));
  } else if (process.env.E01A_CAPTURE_LATEST_ONLY !== '1') {
    await session(before, desktop, async page => {
      await view(page, { crowd: 15 });
      await image(page, '00-antes-16m');
      await view(page, { span: 12 });
      await image(page, '02-antes-12m');
    });
  }
  await session(after, desktop, async page => {
    await view(page, { crowd: 15 });
    if (redesigned) assert.equal(await page.evaluate(() => window.e01a.merchant.detailed), false);
    await image(page, '01-despues-16m');
    if (silhouettes) {
      for (const [file, settings] of [
        ['02-pareja-habitual', {span:16}], ['03-pareja-lateral', {span:16,turn:Math.PI/2}],
        ['04-pareja-difusa', {span:16,light:'soft'}], ['05-reposo-12m', {}],
        ['06-marcha-12m', {clip:'Walk'}], ['07-carrera-12m', {clip:'Run'}],
      ]) {
        await pair(page, settings);
        await image(page, file);
      }
      return;
    }
    await view(page, { span: 12 });
    await image(page, '03-despues-12m');
    if (redesigned) {
      await pair(page);
      await image(page, '04-viajero-y-mercader-12m');
      await pair(page, { span: 4.5 });
      await image(page, '05-detalle-vestuario');
      await pair(page, { light: 'soft' });
      await image(page, '06-pareja-luz-difusa');
      await pair(page, { span: 4.5, yaw: 2.45, clip: 'Run' });
      await image(page, '07-capa-y-manto-en-carrera');
    } else {
      await view(page, { light: 'soft', position: [-9.55,0,-2.16] });
      await image(page, '04-aro-adoquin-difusa');
      await view(page, { light: 'soft', position: [-3.9,0,-.55] });
      await image(page, '05-aro-tierra-difusa');
    }

    const stairs = await page.evaluate(() => {
      const { player, world } = window.e01a;
      const ring = player.ring;
      const position = player.root.position.set(-8.1, 0, -5.9);
      const center = position.clone();
      const heights = new Set([0]);
      let maxOffset = 0;
      for (let i = 0; i < 45; i++) {
        world.move(position, 0, -.10);
        heights.add(position.y);
        ring.getWorldPosition(center);
        maxOffset = Math.max(maxOffset, Math.hypot(center.x - position.x,
          center.y - position.y - ring.position.y, center.z - position.z));
      }
      return { position: position.toArray(), heights: [...heights], maxOffset,
        ringHeight: ring.position.y, depthTest: ring.material.depthTest, depthWrite: ring.material.depthWrite,
        triangles: ring.geometry.index.count / 3 };
    });
    assert.ok(stairs.heights.length > 2 && Math.abs(stairs.position[1] - 1.02) < .01);
    assert.ok(stairs.maxOffset < .000001);
    assert.equal(stairs.depthTest, true);
    assert.equal(stairs.depthWrite, false);
    assert.equal(stairs.triangles, 2);
    await view(page, { span: 12, light: 'soft', position: stairs.position, target: [-10,2,-8] });
    if (redesigned) {
      await image(page, '08-aro-escalon');
      await writeFile(new URL('aro.json', output), JSON.stringify(stairs, null, 2) + '\n');
      return;
    }
    await image(page, '06-aro-escalon');

    await view(page, { span: 12, light: 'soft', position: [-19.8,0,-4.95], target: [-18.15,2.4,-2] });
    const depthImage = await image(page, '07-aro-oclusion-fragua');
    await page.evaluate(() => {
      window.e01a.player.ring.visible = false;
      window.e01a.freezeActors();
    });
    await frames(page);
    const hidden = await page.screenshot({ timeout: 90_000 });
    assert.ok(depthImage.equals(hidden), 'El aro detrás de la fragua no debe alterar los píxeles visibles');
    await writeFile(new URL('aro.json', output), JSON.stringify({ ...stairs, occludedBehindForge: true }, null, 2) + '\n');
  });
}

async function bench() {
  const milliseconds = Number(process.env.E01A_BENCH_SECONDS ?? 20) * 1000;
  assert.ok(milliseconds >= 5000);
  const versions = {};
  for (const [label, url] of (silhouettes ? [[version, after]] : [[baseline, before], [version, after]])) {
    await session(url, landscape, async page => {
      await view(page, { crowd: 15, active: true });
      await page.waitForTimeout(3800);
      await page.evaluate(() => window.e01a.beginSample());
      await page.waitForFunction(ms => window.e01a.stats().testElapsedMs >= ms, milliseconds,
        { polling: 500, timeout: milliseconds + 90_000 });
      const result = await page.evaluate(() => window.e01a.endSample());
      assert.equal(result.visibleCharacters, 15);
      assert.ok(result.drawCalls > 0 && result.triangles > 0);
      versions[label] = result;
      console.log(label, result.drawCalls, result.triangles, result.fps.toFixed(2), result.renderer);
    });
  }
  assert.ok(versions[version].drawCalls < 150);
  await writeFile(new URL('rendimiento.json', output), JSON.stringify({
    viewport: landscape, chromium: browser.version(), cpu: os.cpus()[0].model,
    quality: 'medium', light: 'evening', camera: plazaCamera, milliseconds, versions,
  }, null, 2) + '\n');
}

try {
  await mkdir(output, { recursive: true });
  await { capture, bench }[mode]();
} finally { await browser.close(); }
