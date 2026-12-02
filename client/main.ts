import './style.css';
import { makeScene, tacticalDistances, validView, type Quality, type View } from './engine/scene.ts';
import type { LightPreset } from './engine/premium.ts';
import { bindControls } from './ui/controls.ts';
import { makeMinimap } from './ui/minimap.ts';

declare global {
  interface Window { e01a?: Awaited<ReturnType<typeof makeScene>> }
}

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function start() {
  const viewport = byId('viewport');
  const status = byId('status');
  try {
    const app = await makeScene(viewport);
    const minimap = makeMinimap(byId<HTMLCanvasElement>('minimap'), app.world);
    const lighting = byId<HTMLSelectElement>('lighting');
    lighting.addEventListener('change', () => app.setLighting(lighting.value as LightPreset));
    const roof = byId<HTMLButtonElement>('cutaway');
    const quality = byId<HTMLSelectElement>('quality');
    const tactical = byId<HTMLButtonElement>('tactical');
    const distance = byId<HTMLSelectElement>('distance');
    const overview = byId<HTMLButtonElement>('overview');
    const metrics = byId<HTMLOutputElement>('metrics');
    const toggleMetrics = byId<HTMLButtonElement>('metrics-toggle');

    const pressed = (element: HTMLElement, value: boolean) => element.setAttribute('aria-pressed', String(value));
    function select(view: View) {
      app.selectView(view);
      pressed(tactical, view === 'tactical');
      pressed(overview, view === 'overview');
      pressed(roof, app.roofHidden);
    }
    const cutaway = () => {
      app.toggleRoof();
      pressed(roof, app.roofHidden);
    };

    app.setInput(bindControls(viewport, byId('touch-pad'), {
      turn: (radians) => app.rig.yaw += radians,
      zoom: (factor) => app.rig.zoom(factor),
      cutaway,
    }));
    tactical.addEventListener('click', () => select('tactical'));
    overview.addEventListener('click', () => select('overview'));
    distance.addEventListener('change', () => {
      app.setTacticalDistance(distance.value as keyof typeof tacticalDistances);
      pressed(tactical, true);
      pressed(overview, false);
      pressed(roof, app.roofHidden);
    });
    roof.addEventListener('click', cutaway);
    quality.addEventListener('change', () => app.applyQuality(quality.value as Quality));
    byId('rotate-left').addEventListener('click', () => app.rig.yaw -= Math.PI / 8);
    byId('rotate-right').addEventListener('click', () => app.rig.yaw += Math.PI / 8);
    byId('zoom-in').addEventListener('click', () => app.rig.zoom(.82));
    byId('zoom-out').addEventListener('click', () => app.rig.zoom(1.22));
    toggleMetrics.addEventListener('click', () => {
      metrics.hidden = !metrics.hidden;
      pressed(toggleMetrics, !metrics.hidden);
    });

    app.onFrame(() => {
      minimap(app.player.root.position, app.player.root.rotation.y);
      pressed(roof, app.roofHidden);
      if (!metrics.hidden) {
        const sample = app.stats();
        metrics.textContent = `${sample.fps.toFixed(1)} FPS · ${sample.p95Ms.toFixed(1)} ms p95 · ${sample.drawCalls} envíos · ${sample.triangles.toLocaleString('es')} triángulos`;
      }
    });

    const params = new URLSearchParams(location.search);
    const requestedView = params.get('view');
    if (validView(requestedView)) select(requestedView);
    if (params.get('capture') === '1') document.body.classList.add('capture');
    window.e01a = app;
    status.hidden = true;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'El recinto no pudo cargarse.';
    console.error(error);
  }
}

void start();
