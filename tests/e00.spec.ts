import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('carga el GLB comprimido, renderiza el diorama y permite girar', async ({ page }, info) => {
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  const asset = page.waitForResponse((response) => response.url().endsWith('/assets/diorama.glb'));
  await page.goto('/');
  const response = await asset;
  expect(response.ok()).toBe(true);
  const glb = await response.body();
  expect(glb.toString('ascii', 0, 4)).toBe('glTF');
  const jsonEnd = 20 + glb.readUInt32LE(12);
  const manifest = JSON.parse(glb.toString('utf8', 20, jsonEnd));
  expect(manifest.extensionsRequired).toEqual(expect.arrayContaining([
    'EXT_meshopt_compression', 'KHR_texture_basisu',
  ]));
  expect(manifest.images).toEqual([expect.objectContaining({ mimeType: 'image/ktx2' })]);
  await expect(page.locator('#stage')).toHaveAttribute('data-state', 'ready');
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  const initial = await canvas.screenshot();
  const colors = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const sample = document.createElement('canvas');
    sample.width = sample.height = 64;
    const context = sample.getContext('2d')!;
    context.drawImage(image, 0, 0, 64, 64);
    const pixels = context.getImageData(0, 0, 64, 64).data;
    const colors = new Set<number>();
    for (let index = 0; index < pixels.length; index += 4) {
      colors.add((pixels[index] << 16) | (pixels[index + 1] << 8) | pixels[index + 2]);
    }
    return colors.size;
  }, initial.toString('base64'));
  expect(colors).toBeGreaterThan(30);

  if (process.env.E00_CAPTURES === '1') {
    await mkdir('docs/capturas', { recursive: true });
    await page.screenshot({ path: `docs/capturas/e00-${info.project.name}.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Girar vista' }).click();
  await expect.poll(async () => (await canvas.screenshot()).equals(initial)).toBe(false);
  expect(failures).toEqual([]);
});

test('la sala devuelve un estado calculado por Rapier en el servidor', async ({}, info) => {
  test.skip(info.project.name !== 'escritorio', 'La prueba de servidor es independiente del viewport.');
  const { Client } = await import('@colyseus/sdk');
  const room = await new Client('ws://127.0.0.1:2567').joinOrCreate('e00');
  try {
    async function snapshot() {
      return new Promise<{ era: string; height: number }>((resolve) => {
        const unsubscribe = room.onMessage('snapshot', (payload: { era: string; height: number }) => {
          unsubscribe();
          resolve(payload);
        });
        room.send('snapshot');
      });
    }
    const first = await snapshot();
    expect(first.era).toBe('mediterraneo-medieval');
    expect(first.height).toBeGreaterThan(1);
    await expect.poll(async () => (await snapshot()).height).toBeCloseTo(0.25, 1);
  } finally {
    await room.leave();
  }
});
