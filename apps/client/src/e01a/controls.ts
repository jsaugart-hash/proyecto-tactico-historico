import { Vector2 } from 'three';

export function makeControls(
  surface: HTMLElement,
  gestures: { pan: (x: number, y: number) => void; zoom: (ratio: number) => void },
  changeStance: () => void,
) {
  const keys = new Set<string>();
  const stick = document.querySelector<HTMLElement>('#joystick')!;
  const run = document.querySelector<HTMLButtonElement>('#run')!;
  const direction = new Vector2();
  const joystick = new Vector2();
  let stickId: number | undefined;
  let sprint = false;

  function moveStick(event: PointerEvent) {
    const bounds = stick.getBoundingClientRect();
    joystick.set((event.clientX - bounds.left - bounds.width / 2) / 33,
      (event.clientY - bounds.top - bounds.height / 2) / 33).clampLength(0, 1);
    stick.style.setProperty('--stick-x', `${joystick.x * 31}px`);
    stick.style.setProperty('--stick-y', `${joystick.y * 31}px`);
  }

  stick.addEventListener('pointerdown', (event) => {
    if (stickId !== undefined) return;
    stickId = event.pointerId;
    stick.setPointerCapture(stickId);
    moveStick(event);
  });
  stick.addEventListener('pointermove', (event) => {
    if (event.pointerId === stickId) moveStick(event);
  });
  stick.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId !== stickId) return;
    stickId = undefined;
    joystick.set(0, 0);
    stick.style.removeProperty('--stick-x');
    stick.style.removeProperty('--stick-y');
  });
  run.addEventListener('click', () => {
    sprint = !sprint;
    run.setAttribute('aria-pressed', String(sprint));
  });

  const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
  addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLElement && event.target.closest('select, input, textarea')) return;
    if (movement.has(event.code)) event.preventDefault();
    keys.add(event.code);
    if (event.code === 'KeyC' && !event.repeat) changeStance();
  });
  addEventListener('keyup', (event) => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());

  const pointers = new Map<number, Vector2>();
  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointers.size >= 2) return;
    pointers.set(event.pointerId, new Vector2(event.clientX, event.clientY));
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const next = new Vector2(event.clientX, event.clientY);
    const second = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (second) {
      const currentDistance = next.distanceTo(second);
      if (currentDistance > 10) gestures.zoom(last.distanceTo(second) / currentDistance);
    } else {
      gestures.pan(event.clientX - last.x, event.clientY - last.y);
    }
    last.copy(next);
  });
  surface.addEventListener('lostpointercapture', (event) => pointers.delete(event.pointerId));
  surface.addEventListener('wheel', (event) => {
    event.preventDefault();
    gestures.zoom(Math.exp(Math.sign(event.deltaY) * .13));
  }, { passive: false });

  return {
    read() {
      const has = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
      direction.set(joystick.x + has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft'),
        joystick.y + has('KeyS', 'ArrowDown') - has('KeyW', 'ArrowUp')).clampLength(0, 1);
      return { direction, running: sprint || keys.has('ShiftLeft') || keys.has('ShiftRight') };
    },
  };
}
