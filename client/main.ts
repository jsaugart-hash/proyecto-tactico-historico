import './style.css';
import { makeScene, tacticalDistances, validView, type Quality, type View } from './engine/scene.ts';
import type { LightPreset } from './engine/premium.ts';
import { bindControls } from './ui/controls.ts';
import { makeMinimap } from './ui/minimap.ts';
import type { Stance } from '../shared/schema/plaza.ts';

declare global {
  interface Window { e01a?: Awaited<ReturnType<typeof makeScene>> }
}

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function start() {
  const viewport = byId('viewport');
  const status = byId('status');
  try {
    const params = new URLSearchParams(location.search);
    if (params.get('scenario') === 'villalar') {
      await (await import('./villalar/main.ts')).mountVillalar();
      return;
    }
    const requestedQuality = params.get('quality');
    const initialQuality = requestedQuality === 'low' || requestedQuality === 'high' ? requestedQuality : 'medium';
    const multiplayer = params.get('mode') === 'multi';
    const app = await makeScene(viewport, initialQuality, multiplayer);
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
    quality.value = initialQuality;
    quality.addEventListener('change', () => app.applyQuality(quality.value as Quality));
    byId('rotate-left').addEventListener('click', () => app.rig.yaw -= Math.PI / 8);
    byId('rotate-right').addEventListener('click', () => app.rig.yaw += Math.PI / 8);
    byId('zoom-in').addEventListener('click', () => app.rig.zoom(.82));
    byId('zoom-out').addEventListener('click', () => app.rig.zoom(1.22));
    toggleMetrics.addEventListener('click', () => {
      metrics.hidden = !metrics.hidden;
      pressed(toggleMetrics, !metrics.hidden);
    });

    const session = byId('session');
    const sessionStatus = byId('session-status');
    const buttons = Array.from(session.querySelectorAll('button'));
    app.onFrame(() => {
      minimap(app.player.root.position, app.player.root.rotation.y);
      pressed(roof, app.roofHidden);
      if (!session.hidden) {
        const network = app.networkState();
        if (network?.authoritative && !network.closed) {
          sessionStatus.textContent = `En línea · ${Object.keys(network.remotes).length} a la vista`;
          for (const [index, button] of buttons.entries()) pressed(button, network.authoritative.stance === index);
        }
      }
      if (!metrics.hidden) {
        const sample = app.stats();
        metrics.textContent = `${sample.fps.toFixed(1)} FPS · ${sample.p95Ms.toFixed(1)} ms p95 · ${sample.drawCalls} envíos · ${sample.triangles.toLocaleString('es')} triángulos`;
      }
    });

    const requestedView = params.get('view');
    if (multiplayer) {
      session.hidden = false;
      document.body.classList.add('multiplayer');
      document.getElementById('mode-link')!.textContent = 'Modo local';
      (document.getElementById('mode-link') as HTMLAnchorElement).href = '?';
      const chooseStance = (index: number) => app.setStance(index as Stance);
      buttons.forEach((button, index) => button.addEventListener('click', () => chooseStance(index)));
      window.addEventListener('keydown', (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey ||
            (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable]'))) return;
        if (['Digit1', 'Digit2', 'Digit3'].includes(event.code)) chooseStance(Number(event.code.at(-1)) - 1);
      });
      const { connectPlaza } = await import('./network/plaza.ts');
      app.setNetwork(await connectPlaza(app.world, app.networkIntent, () => {
        sessionStatus.textContent = 'Desconectado · recarga para volver a entrar';
      }));
    } else if (validView(requestedView)) select(requestedView);
    if (params.get('capture') === '1') document.body.classList.add('capture');
    window.e01a = app;
    status.hidden = true;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'El recinto no pudo cargarse.';
    console.error(error);
  }
}

void start();
