import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const folder = 'docs/capturas/e01a';
type Metrics = {
  calls: number; triangles: number; textures: number; gpuTextures: number; compressedFormats: number[];
  loadMs: number; fps: number; quality: string; position: [number, number, number];
  clip: string; azimuth: number; span: number; following: boolean;
};

async function read(page: Page): Promise<Metrics> {
  const blob = await page.locator('#view').getAttribute('data-metrics');
  return JSON.parse(blob ?? '{}') as Metrics;
}

async function open(page: Page, view = '') {
  await page.goto('/e01a.html?diagnostico=1' + (view ? '&vista=' + view : ''));
  await expect(page.locator('#view')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Barranco de la Encina' })).toBeVisible();
}

function distance(a: Metrics, b: Metrics) {
  return Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
}

test('la aldea es navegable y la cámara, la postura y los perfiles responden', async ({ page, context }, info) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const mapRequest = page.waitForResponse((response) => response.url().endsWith('/e01a/aldea.glb'));
  const physicsRequest = page.waitForResponse((response) => response.url().endsWith('/e01a/colision.glb'));
  await open(page);
  const mapResponse = await mapRequest;
  expect(mapResponse.ok()).toBe(true);
  expect((await physicsRequest).ok()).toBe(true);
  const glb = await mapResponse.body();
  const manifest = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  expect(manifest.extensionsRequired).toEqual(expect.arrayContaining(['KHR_texture_basisu', 'EXT_meshopt_compression']));
  expect(manifest.images.every((image: { mimeType: string }) => image.mimeType === 'image/ktx2')).toBe(true);
  const metrics = await read(page);
  expect(metrics.triangles).toBeGreaterThan(10_000);
  expect(metrics.textures).toBeGreaterThan(3);
  await page.selectOption('#quality', 'low');
  await expect.poll(async () => (await read(page)).quality, { timeout: 15_000 }).toBe('low');

  const orbitBefore = (await read(page)).azimuth;
  await page.getByRole('button', { name: 'Girar cámara a la derecha' }).click();
  await expect.poll(async () => (await read(page)).azimuth - orbitBefore, { timeout: 15_000 }).toBeGreaterThan(.20);
  const before = await read(page);
  if (info.project.name === 'movil') {
    const client = await context.newCDPSession(page);
    const stick = page.locator('#joystick');
    await expect(stick).toBeVisible();
    const box = (await stick.boundingBox())!;
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ ...start, y: start.y - 34 }],
    });
    try {
      await expect.poll(async () => distance(before, await read(page)), { timeout: 15_000 }).toBeGreaterThan(.30);
    } finally {
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    const beforePinch = (await read(page)).span;
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: 120, y: 380, id: 1 }, { x: 235, y: 380, id: 2 }],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: 85, y: 380, id: 1 }, { x: 270, y: 380, id: 2 }],
    });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await read(page)).span, { timeout: 15_000 }).toBeLessThan(beforePinch - .6);
  } else {
    await page.locator('#view').click({ position: { x: 620, y: 438 } });
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    try {
      await expect.poll(async () => (await read(page)).clip, { timeout: 15_000 }).toBe('Run');
      await expect.poll(async () => distance(before, await read(page)), { timeout: 15_000 }).toBeGreaterThan(.45);
    } finally {
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
    }
    await page.mouse.move(620, 438);
    const span = (await read(page)).span;
    await page.mouse.wheel(0, -250);
    await expect.poll(async () => (await read(page)).span, { timeout: 15_000 }).toBeLessThan(span - .30);
    await page.mouse.down();
    await page.mouse.move(690, 480, { steps: 4 });
    await page.mouse.up();
    await expect(page.getByRole('button', { name: 'Seguir personaje' })).toHaveAttribute('aria-pressed', 'false');
  }

  await page.locator('#stance').click();
  await expect(page.locator('#stance')).toHaveText('Agachado');
  await expect.poll(async () => (await read(page)).clip, { timeout: 15_000 }).toBe('Crouch_Idle');
  await page.locator('#stance').click();
  await expect(page.locator('#stance')).toHaveText('Tumbado');
  await expect.poll(async () => (await read(page)).clip, { timeout: 15_000 }).toBe('Prone_Idle');
  expect(errors).toEqual([]);
});

async function capture(page: Page, file: string, view: string, quality: string) {
  const shot = await page.context().newPage();
  try {
    await shot.goto(`/e01a.html?diagnostico=1&foto=1&vista=${view}&calidad=${quality}`);
    await expect(shot.locator('#view')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
    await shot.screenshot({ path: file, timeout: 35_000 });
  } finally {
    await shot.close();
  }
}

test('capturas y métricas de los perfiles', async ({ page }, info) => {
  test.skip(process.env.E01A_CAPTURES !== '1', 'Activar E01A_CAPTURES=1 para recoger evidencias.');
  test.setTimeout(240_000);
  await mkdir(folder, { recursive: true });
  const result: Record<string, Metrics> = {};
  if (info.project.name === 'escritorio') {
    await page.goto('/e01a.html?diagnostico=1&vista=general&calidad=low');
    await expect(page.locator('#view')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
    await expect.poll(async () => (await read(page)).fps, { timeout: 30_000 }).toBeGreaterThan(0);
    result.general = await read(page);
    await page.goto('about:blank');
    for (const visit of ['general', 'plaza', 'fachada', 'vegetacion', 'personaje']) {
      await capture(page, `${folder}/${visit}.png`, visit, 'high');
    }
  } else {
    for (const profile of ['low', 'medium', 'high']) {
      await page.goto(`/e01a.html?diagnostico=1&calidad=${profile}`);
      await expect(page.locator('#view')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
      await expect.poll(async () => (await read(page)).fps, { timeout: 30_000 }).toBeGreaterThan(0);
      result[profile] = await read(page);
    }
    await page.goto('about:blank');
    await capture(page, `${folder}/tactil.png`, '', 'medium');
  }
  await writeFile(`${folder}/metricas-${info.project.name}.json`, JSON.stringify(result, null, 2) + '\n');
});
