export type MotionInput = { horizontal: number; vertical: number; running: boolean };

export function bindControls(
  viewport: HTMLElement,
  pad: HTMLElement,
  callbacks: { turn: (radians: number) => void; zoom: (factor: number) => void; cutaway: () => void },
) {
  const keys = new Set<string>();
  const motionKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
  const thumb = pad.querySelector<HTMLElement>('.touch-thumb')!;
  let pointer: number | null = null;
  let orbit: number | null = null;
  let startX = 0;
  let touchHorizontal = 0;
  let touchVertical = 0;
  let touchRun = false;

  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable]'))) return;
    if (motionKeys.has(event.code)) {
      keys.add(event.code);
      if (!event.code.includes('Shift')) event.preventDefault();
    }
    if (!event.repeat && event.code === 'KeyR') callbacks.cutaway();
    if (event.code === 'KeyQ') callbacks.turn(-.13);
    if (event.code === 'KeyE') callbacks.turn(.13);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  viewport.addEventListener('wheel', (event) => {
    event.preventDefault();
    callbacks.zoom(Math.exp(Math.max(-300, Math.min(300, event.deltaY)) * .0014));
  }, { passive: false });
  viewport.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || orbit !== null) return;
    orbit = event.pointerId;
    startX = event.clientX;
    viewport.setPointerCapture(orbit);
  });
  viewport.addEventListener('pointermove', (event) => {
    if (event.pointerId !== orbit) return;
    callbacks.turn((startX - event.clientX) * .007);
    startX = event.clientX;
  });
  viewport.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === orbit) orbit = null;
  });

  function updateTouch(event: PointerEvent) {
    const rect = pad.getBoundingClientRect();
    const scale = rect.width * .35;
    const x = (event.clientX - rect.x - rect.width / 2) / scale;
    const y = (event.clientY - rect.y - rect.height / 2) / scale;
    const distance = Math.hypot(x, y);
    const strength = distance < .12 ? 0 : Math.min(1, distance);
    touchHorizontal = distance ? x * strength / distance : 0;
    touchVertical = distance ? -y * strength / distance : 0;
    touchRun = distance > 1.12;
    thumb.style.transform = `translate(${touchHorizontal * scale}px, ${-touchVertical * scale}px)`;
  }
  pad.addEventListener('pointerdown', (event) => {
    if (pointer !== null) return;
    pointer = event.pointerId;
    pad.setPointerCapture(pointer);
    updateTouch(event);
  });
  pad.addEventListener('pointermove', (event) => {
    if (pointer === event.pointerId) updateTouch(event);
  });
  pad.addEventListener('lostpointercapture', (event) => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    touchHorizontal = touchVertical = 0;
    touchRun = false;
    thumb.style.transform = '';
  });

  return (): MotionInput => ({
    horizontal: Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + touchHorizontal,
    vertical: Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')) + touchVertical,
    running: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchRun,
  });
}
