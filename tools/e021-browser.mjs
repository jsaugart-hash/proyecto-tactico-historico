import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { Client } from '@colyseus/sdk';
import { chromium } from 'playwright-core';
import { PROTOCOL } from '../shared/schema/plaza.ts';

const scenario = process.argv[2] ?? 'cover';
const url = process.env.E02_URL ?? 'http://127.0.0.1:3110/';
const endpoint = new URL('/e01b/', url).href;
const session = await (await fetch(endpoint + 'session')).json();
assert.equal(session.visibility, true);
assert.equal(session.scenario, scenario);
const directory = new URL(`../docs/evidence/${process.env.E02_EVIDENCE ?? 'E02.1'}/`, import.meta.url);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
});
const errors = [];
const state = page => page.evaluate(() => window.e01a.networkState());
const wait = (page, predicate, argument) => page.waitForFunction(predicate, argument,
  { timeout: 62000, polling: 50 });

async function join(touch = false) {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 }, hasTouch: touch });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('?mode=multi&quality=low', url).href);
  await wait(page, () => window.e01a?.networkState()?.authoritative);
  assert.match(await page.evaluate(() => window.e01a.stats().api), /WebGL 2/);
  return page;
}

async function visible(page, id, expected) {
  await wait(page, ({id,expected}) => {
    const n = window.e01a.networkState();
    return [n.remotes, n.displayed, n.remoteHistory].every(record => (id in record) === expected);
  }, {id,expected});
}

async function camera(page, span, yaw = .42) {
  const focus = scenario === 'cover' ? [-10.15, .95, -7.3] :
    scenario === 'pose' ? [-10.2, .75, -3.95] : [-9.3, .75, .40];
  await page.evaluate(({ focus, span, yaw }) => window.e01a.rig.setView(focus, span, yaw, .73, false),
    {focus,span,yaw});
}
async function shot(page, file) {
  await page.screenshot({path: new URL(file + '.png', directory).pathname, timeout: 60000});
}

async function startMove(page, x, z, speed) {
  await page.evaluate(({x,z,speed}) => {
    const app = window.e01a;
    const c = Math.cos(app.rig.yaw), s = Math.sin(app.rig.yaw);
    app.setInput(() => {
      const me = app.networkState().predicted;
      const dx = (x - me.x) / (.05 * speed), dz = (z - me.z) / (.05 * speed);
      return { horizontal: c * dx - s * dz, vertical: -s * dx - c * dz, running: false };
    });
  }, {x,z,speed});
}

async function arrive(page, x, z) {
  await wait(page, ({x,z}) => {
    const auth = window.e01a.networkState().authoritative;
    return Math.hypot(auth.x-x, auth.z-z) < .045 && !auth.moving;
  }, {x,z});
  await page.evaluate(() => window.e01a.setInput(() => ({horizontal:0,vertical:0,running:false})));
}

async function drive(page, x, z, speed = 4.5) {
  await startMove(page,x,z,speed);
  await arrive(page,x,z);
}

async function stance(page, number) {
  await page.keyboard.press(`Digit${number+1}`);
  await wait(page, stance => window.e01a.networkState().authoritative.stance === stance, number);
}

async function cover(a,b) {
  let aid = (await state(a)).id;
  const bid = (await state(b)).id;
  const steps = [];
  let hiddenTick;
  async function capture(label, expected) {
    await visible(a,bid,expected);
    const sa = await state(a), sb = await state(b);
    if (!expected && hiddenTick === undefined) hiddenTick = sa.tick;
    if (expected && hiddenTick !== undefined) assert.ok(sa.remoteHistory[bid].first > hiddenTick);
    const screens = await Promise.all([a,b].map(page => page.evaluate(() => window.e01a.state())));
    steps.push({label, expected, a:sa, b:sb, cameras:screens});
    for (const [letter,page] of [['A',a],['B',b]]) await shot(page, `${label}-${letter}`);
    console.log(label, sa.tick, sb.authoritative);
  }

  for (const page of [a,b]) await camera(page,16);
  await visible(b,aid,true);
  await capture('01-a-la-vista',true);
  await drive(b,-8.1,-8.90);
  await capture('02-entrada-muro',false);
  const hidden = await state(a);
  await a.locator('#rotate-right').click();
  await a.locator('#zoom-out').click();
  await a.locator('#cutaway').click();
  await wait(a, n => window.e01a.networkState().tick >= n + 2, hidden.tick);
  await visible(a,bid,false);
  const changedCamera = await a.evaluate(() => window.e01a.state());
  assert.notEqual(changedCamera.cutaway,steps.at(-1).cameras[0].cutaway);
  assert.notEqual(changedCamera.yaw,steps.at(-1).cameras[0].yaw);
  assert.notEqual(changedCamera.span,steps.at(-1).cameras[0].span);
  await a.locator('#cutaway').click();
  await camera(a,16);
  await stance(b,2);
  await wait(b, () => window.e01a.player.mode === 'Prone_Idle');
  await startMove(b,-8.1,-9.6,1.6);
  await wait(b, () => window.e01a.player.mode === 'Prone_Crawl');
  await shot(b,'06-reptar-escalones');
  const slope = await b.evaluate(() => ({
    pitch: window.e01a.player.body.rotation.x, height: window.e01a.player.root.position.y,
    configuredClip: window.e01a.player.mode,
  }));
  assert.ok(Math.abs(slope.pitch) > .02 && slope.height > .5);
  await arrive(b,-8.1,-9.6);
  await capture('03-movimiento-oculto',false);
  assert.ok(Math.abs(steps[2].b.authoritative.z - steps[1].b.authoritative.z) > .5);
  assert.equal(steps[2].b.authoritative.stance,2);

  await a.context().close();
  const client = await new Client(endpoint.slice(0,-1)).joinById(session.roomId, { version: PROTOCOL });
  const firstDecodedState = await new Promise(resolve => client.onStateChange.once(s => resolve(s.toJSON())));
  assert.deepEqual(Object.keys(firstDecodedState.entities),[client.sessionId]);
  assert.ok(!(bid in firstDecodedState.entities));
  await client.leave();
  a = await join();
  assert.notEqual((await state(a)).id,aid);
  aid = (await state(a)).id;
  await camera(a,16);
  await visible(a,bid,false);
  const reconnected = await state(a);

  await stance(b,0);
  await drive(b,-8.1,-8.90);
  await capture('04-salida-cobertura',false);
  await drive(b,-8.1,-7.8);
  await capture('05-reaparicion',true);
  return { steps, firstDecodedState, reconnected, newObserver:aid, changedCamera, slope };
}

async function low(a,b) {
  const aid = (await state(a)).id, bid = (await state(b)).id;
  const records = [];
  for (const span of [16,12]) {
    for (const [number,label] of ['pie','agachado','tumbado'].entries()) {
      await stance(b, number);
      await Promise.all([a,b].map(page => camera(page,span)));
      await visible(a,bid,number === 0);
      await visible(b,aid,number === 0);
      await wait(b, name => window.e01a.player.mode === name, ['Idle_Stand','Crouch_Idle','Prone_Idle'][number]);
      for (const [letter,page] of [['A',a],['B',b]]) await shot(page,`bajo-${span}m-${label}-${letter}`);
      records.push({span, label, a:await state(a), b:await state(b)});
    }
  }
  await stance(b,1);
  await camera(b,12,1.45);
  await startMove(b,-8,3.04,2.9);
  await wait(b, () => window.e01a.player.mode === 'Crouch_Walk');
  await shot(b,'agachado-marcha-12m');
  await arrive(b,-8,3.04);
  return records;
}

async function prone(a,b) {
  const bid = (await state(b)).id;
  const evidence = [];
  const pair = [[a,bid],[b,undefined]];
  for (const [page] of pair) await camera(page,16);

  async function clip(name) {
    await Promise.all(pair.map(async ([page,id], index) => {
      await wait(page, ({id,name}) => window.e01a.poseDiagnostics(id)?.clip === name, {id,name})
        .catch(async error => {
          const snapshot = await state(page);
          throw new Error(JSON.stringify({ client:index, expected:name, snapshot }), {cause:error});
        });
    }));
  }
  async function record(label, span, expected, save = true) {
    const poses = await Promise.all(pair.map(([page,id]) =>
      page.evaluate(id => window.e01a.poseDiagnostics(id), id)));
    assert.ok(poses.every(pose => pose && expected.includes(pose.clip)), JSON.stringify(poses));
    if (expected.every(value => value === 'Prone_Idle' || value === 'Prone_Crawl')) {
      assert.ok(poses.every(pose => pose.chestY < -.80 && Math.abs(pose.rootPitch) < .02));
    }
    evidence.push({label, span, poses, target: (await state(b)).authoritative});
    console.log(label, poses.map(pose => pose.clip).join('/'));
    if (save) {
      await shot(a,`reptado-${label}-A`);
      await shot(b,`reptado-${label}-B`);
    }
  }

  await visible(a,bid,true);
  await clip('Idle_Stand');
  await record('01-pie',16,['Idle_Stand']);
  await stance(b,2);
  await clip('Stand_To_Prone');
  await record('02-descenso',16,['Stand_To_Prone'],false);
  await clip('Prone_Idle');
  await record('03-tumbado',16,['Prone_Idle']);

  for (const [index, control, direction] of [[0,'KeyD',1],[1,'ArrowLeft',-1],[2,'joystick',1]]) {
    const span = index === 0 ? 16 : 12;
    await Promise.all(pair.map(([page]) => camera(page,span,index ? .85 : .42)));
    const from = (await state(b)).authoritative;
    await b.bringToFront();
    let stop;
    if (control === 'joystick') {
      const pad = await b.locator('#touch-pad').boundingBox();
      assert.ok(pad);
      const cdp = await b.context().newCDPSession(b);
      await cdp.send('Input.dispatchTouchEvent', {
        type:'touchStart', touchPoints:[{x:pad.x+pad.width*.86,y:pad.y+pad.height*.5}],
      });
      stop = async () => {
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await cdp.detach();
      };
    } else {
      await b.keyboard.down(control);
      stop = () => b.keyboard.up(control);
    }
    try {
      await clip('Prone_Crawl');
      await wait(b, ({x, direction}) => direction * (window.e01a.networkState().authoritative.x-x) > .12,
        {x:from.x,direction});
      await record(`04-avance-${control}`,span,['Prone_Crawl','Prone_Idle']);
    } finally { await stop(); }
    await clip('Prone_Idle');
    assert.equal((await state(b)).authoritative.stance,2);
    await record(`05-parado-${control}`,span,['Prone_Idle'],index===2);
  }
  await stance(b,0);
  await clip('Prone_To_Stand');
  await record('06-incorporacion',12,['Prone_To_Stand'],false);
  await clip('Idle_Stand');
  await record('07-de-pie',12,['Idle_Stand']);
  return evidence;
}

try {
  const run = {cover, low, pose:prone}[scenario];
  assert.ok(run);
  const a = await join(), b = await join(scenario === 'pose');
  const result = await run(a,b);
  assert.deepEqual(errors,[]);
  const renderer = await b.evaluate(() => window.e01a.stats().renderer);
  await writeFile(new URL({cover:'traza-observadores.json',low:'cobertura-baja.json',pose:'reptado.json'}[scenario],directory),
    JSON.stringify({chromium: browser.version(), renderer, result}, null, 2)+'\n');
  console.log(`E02.1 ${scenario} OK`);
} finally { await browser.close(); }
