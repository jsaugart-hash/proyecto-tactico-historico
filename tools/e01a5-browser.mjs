import assert from 'node:assert/strict';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { chromium } from 'playwright-core';
import { plazaCamera, plazaSpawn } from '../client/engine/premium.ts';

const action = process.argv[2] ?? 'capture';
assert.ok(['capture', 'bench', 'portable'].includes(action));
const after = process.env.E01A_URL ?? 'http://127.0.0.1:3001/';
const baselines = [
  ['E01A', process.env.E01A_BASELINE_URL ?? 'http://127.0.0.1:3002/'],
  ['E01A.2', process.env.E01A2_BASELINE_URL ?? 'http://127.0.0.1:3003/'],
  ['E01A.3', process.env.E01A3_BASELINE_URL ?? 'http://127.0.0.1:3004/'],
];
const version = process.argv[3] ?? 'E01A.5';
assert.ok(version === 'E01A.5' || (['E01A.6','E01A.7','E01A.7.1'].includes(version) && action === 'portable'));
const output = new URL(`../docs/evidence/${version}/`, import.meta.url);
const desktop = { width: 1920, height: 1080 };
const landscape = { width: 1280, height: 720 };
const portablePath = new URL(`../client/dist/Madrid-1180-${version}.html`, import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
});

async function usePage(viewport, url, work, mobile = false) {
  const page = await browser.newPage({
    viewport, deviceScaleFactor: 1, offline: !url, isMobile: mobile, hasTouch: mobile,
  });
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
      errors.push(`HTTP ${response.status()} ${response.url()}`);
    }
  });
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('404')) errors.push(message.text());
  });
  page.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  try {
    await page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = callback => raf(time => {
        if (!window.__pauseCapture) callback(time);
      });
    });
    if (url) await page.goto(new URL('?capture=1', url).href);
    // Managed Chromium blocks file: navigation, so load the exact bytes into
    // an about:blank document with its network disabled.
    else await page.setContent(await readFile(portablePath,'utf8'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await page.waitForFunction(() => window.e01a?.stats().drawCalls > 0, {}, { timeout: 100_000 })
      .catch(async error => {
        throw new Error(`${await page.locator('#status').textContent()}\n${errors.join('\n')}`, { cause: error });
      });
    if (!url || url === after) {
      const info = await page.evaluate(() => window.e01a.information);
      assert.equal(info.professionalReplacements, 8);
      assert.equal(info.hdrProfiles, 3);
      assert.equal(info.groundBasisMipLevels, 11);
    }
    await work(page, requests);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

async function view(page, overrides = {}) {
  await page.evaluate(({ camera, spawn, state }) => {
    const app = window.e01a;
    app.selectView(state.crowd ? 'crowd' : 'tactical');
    app.setCrowdCount?.(state.crowd ?? 1);
    app.setLighting?.(state.light ?? 'evening');
    if (!state.crowd) app.player.root.position.set(...spawn);
    app.player.root.rotation.y = 1.28;
    app.player.root.visible = !state.hide;
    app.rig.setView(state.target ?? camera.target, state.span ?? camera.span,
      state.yaw ?? camera.yaw, state.pitch ?? camera.pitch, false);
    app.rig.update(app.player.root.position, 0);
    if (!state.active) {
      if (app.freezeActors) app.freezeActors();
      else {
        app.player.mixer.setTime(.34);
        app.player.mixer.timeScale = 0;
      }
    }
  }, { camera: plazaCamera, spawn: plazaSpawn, state: overrides });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function exists(name) {
  if (process.env.E01A_CAPTURE_RESUME !== '1') return false;
  try {
    await access(new URL(name + '.png', output));
    return true;
  } catch { return false; }
}

async function shot(page, name, options = {}, pause = false) {
  if (await exists(name)) return;
  await view(page, options);
  if (options.crowd) {
    assert.equal(await page.evaluate(() => window.e01a.stats().visibleCharacters), options.crowd);
  }
  if (pause) await page.evaluate(() => { window.__pauseCapture = true; });
  await page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)), timeout: 100_000 });
  console.log(name);
}

async function capture() {
  if (process.env.E01A_CAPTURE_LATEST_ONLY !== '1') {
    for (const [label, url] of baselines) {
      const name = `00-comparativa-${label}`;
      if (!await exists(name)) await usePage(desktop, url, page => shot(page, name, {}, true));
    }
  }
  await usePage(desktop, after, async page => {
    await shot(page, '00-comparativa-E01A.5');
    await shot(page, '01-tactica-12m', { span: 12 });
    await shot(page, '02-tactica-16m');
    await shot(page, '03-fachada-concejo', { target: [-14.4, 3.8, -7.65], span: 7.7, yaw: .29, pitch: .31 });
    await shot(page, '04-pavimento', { target: [-9.83, .18, -1.9], span: 5, yaw: .52, pitch: 1.04 });
    await shot(page, '05-material-pbr', { target: [-13.94, 1.9, -.3], span: 3.7, yaw: 1.45, pitch: .17 });
    await shot(page, '06-utileria', { target: [-12.6, .65, -5.35], span: 3.4, yaw: .65, pitch: .45 });
    await shot(page, '07-vegetacion', { target: [-11.45, 1.35, 1.42], span: 5.5, yaw: .63, pitch: .49 });
    await shot(page, '08-luz-manana', { light: 'morning' });
    await shot(page, '09-luz-tarde', { light: 'evening' });
    await shot(page, '09b-luz-difusa', { light: 'soft' });
    await shot(page, '10-quince-personajes', { crowd: 15, pitch: .94 });
    await shot(page, '11-equivalente-three', { hide: true });
  });
}

async function bench() {
  const milliseconds = Number(process.env.E01A_BENCH_SECONDS ?? 20) * 1000;
  assert.ok(milliseconds >= 5000);
  const old = JSON.parse(await readFile(new URL('../docs/evidence/E01A.3/rendimiento.json', import.meta.url)));
  const results = [];
  await usePage(landscape, after, async page => {
    for (const [count, span, quality] of [[1, 16, 'medium'], [15, 16, 'medium'], [15, 12, 'medium'], [15, 16, 'low']]) {
      await page.evaluate(quality => window.e01a.applyQuality(quality), quality);
      await view(page, { crowd: count, span, active: true });
      await page.waitForTimeout(3800);
      await page.evaluate(() => window.e01a.beginSample());
      await page.waitForFunction(ms => window.e01a.stats().testElapsedMs >= ms, milliseconds,
        { polling: 500, timeout: milliseconds + 100_000 });
      const data = await page.evaluate(() => window.e01a.endSample());
      assert.equal(data.visibleCharacters, count);
      results.push({ count, span, quality, ...data });
      console.log(quality, count, span, data.fps.toFixed(2), data.drawCalls, data.triangles);
    }
  });
  await writeFile(new URL('rendimiento.json', output), JSON.stringify({
    viewport: landscape, browser: browser.version(), cpu: os.cpus()[0].model,
    threads: os.availableParallelism(), milliseconds, camera: plazaCamera,
    versions: { ...old.versions, 'E01A.5': results },
  }, null, 2) + '\n');
}

async function portable() {
  const fallback = await browser.newPage({ viewport: landscape, offline: true });
  try {
    await fallback.evaluate(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...options) {
        return type === 'webgl2' ? null : getContext.call(this, type, ...options);
      };
    });
    await fallback.setContent(await readFile(portablePath,'utf8'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await fallback.waitForFunction(() => document.getElementById('status').textContent.includes('WebGL 2'));
    const preview = fallback.locator('.portable-preview img');
    assert.ok(await preview.isVisible());
    assert.ok(await preview.evaluate(image => image.complete && image.naturalWidth > 1000));
    assert.ok(!await fallback.locator('.view-panel').isVisible());
  } finally { await fallback.close(); }

  await usePage({ width: 720, height: 1280 }, null, async (page, requests) => {
    assert.ok(!await page.locator('.portable-preview').isVisible());
    const result = await page.evaluate(() => {
      const app = window.e01a;
      const change = (selector, value) => {
        const element = document.querySelector(selector);
        element.value = value;
        element.dispatchEvent(new Event('change', { bubbles: true }));
      };
      const spans = ['near', 'standard', 'street', 'wide'].map(value => {
        change('#distance', value);
        return app.rig.span;
      });
      const position = app.player.root.position.clone().set(-5.7, 0, -.8);
      app.world.move(position, 0, -2.1);
      const profiles = ['morning', 'soft', 'evening'];
      for (const value of profiles) change('#lighting', value);
      change('#quality', 'low');
      return { spans, profiles, collision: position.toArray(), info: app.information,
        state: app.state(), renderer: app.stats().renderer };
    });
    assert.deepEqual(result.spans, [12,16,20,24]);
    assert.deepEqual(result.info.visualBounds.filter((_, i) => i !== 1), [60,60]);
    assert.deepEqual(result.info.clips.map(clip => clip.name).sort(), ['Idle_Stand', 'Run', 'Walk']);
    assert.deepEqual(result.info.sockets, [true, true, true, true]);
    if (version === 'E01A.6') {
      assert.equal(result.info.roofTileMaps, 2);
      assert.deepEqual(Object.values(result.info.crowdVariants), [5,4,5]);
    }
    if (['E01A.7','E01A.7.1'].includes(version)) {
      assert.equal(result.info.roofTileMaps, 2);
      assert.equal(result.info.merchantSlot, 8);
      assert.deepEqual(Object.values(result.info.crowdVariants), [5,4,4]);
    }
    assert.ok(result.collision[2] > -1.6, JSON.stringify(result));
    assert.equal(result.state.quality, 'low');
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.down('KeyW');
    try {
      await page.waitForFunction(() => window.e01a.state().clip === 'Walk', {}, { timeout: 45_000 });
      await page.waitForFunction(start => window.e01a.state().position
        .some((value, i) => Math.abs(value - start[i]) > .12), result.state.position, { timeout: 45_000 });
    } finally { await page.keyboard.up('KeyW'); }
    await page.waitForFunction(() => window.e01a.state().clip === 'Idle_Stand');
    let merchantLod;
    if (['E01A.7','E01A.7.1'].includes(version)) {
      merchantLod = await page.evaluate(async () => {
        const app = window.e01a;
        app.selectView('crowd');
        app.setCrowdCount(15);
        app.freezeActors();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return app.merchant.root.visible && !app.merchant.detailed;
      });
      assert.equal(merchantLod, true);
    }
    assert.deepEqual(requests, []);
    const evidence = { offline: true, document: 'local bytes in about:blank', fallbackWithoutWebGl2: true, requests, keyboardMoved: true, merchantLod, ...result };
    await writeFile(new URL('portatil.json', output), JSON.stringify(evidence, null, 2) + '\n');
    console.log(JSON.stringify(evidence));
  }, true);
}

try {
  await mkdir(output, { recursive: true });
  await { capture, bench, portable }[action]();
} finally { await browser.close(); }
