import { Client } from '@colyseus/sdk';
import type { SampleCollision } from '../../shared/data/plaza-collision.ts';
import { moveActor } from '../../shared/data/plaza-motion.ts';
import { MAX_PENDING, PROTOCOL, PlazaState, TICK_MS, type Intent, type Pose, validStance } from '../../shared/schema/plaza.ts';

type Snapshot = { tick: number; pose: Pose };
const INTERPOLATION_TICKS = 3;

function copyPose({ x, y, z, rotY, stance, moving }: Omit<Pose, 'stance'> & { stance: number }): Pose {
  return { x, y, z, rotY, stance: validStance(stance) ? stance : 0, moving };
}
function interpolate(history: Snapshot[], tick: number): Pose {
  const next = history.findIndex(sample => sample.tick >= tick);
  if (next === 0) return history[0].pose;
  if (next < 0) return history.at(-1)!.pose;
  const before = history[next - 1];
  const after = history[next];
  const alpha = (tick - before.tick) / (after.tick - before.tick);
  const a = before.pose, b = after.pose;
  const angle = Math.atan2(Math.sin(b.rotY - a.rotY), Math.cos(b.rotY - a.rotY));
  return {
    ...(alpha < 1 ? a : b),
    x: a.x + alpha * (b.x - a.x), y: a.y + alpha * (b.y - a.y), z: a.z + alpha * (b.z - a.z),
    rotY: a.rotY + alpha * angle,
  };
}

export async function connectPlaza(world: SampleCollision, readIntent: () => Omit<Intent, 'seq'>, disconnected: () => void) {
  const endpoint = new URL('/e01b/', location.href);
  const response = await fetch(new URL('session', endpoint));
  if (!response.ok) throw new Error('Servidor de la plaza no disponible');
  const { roomId } = await response.json() as { roomId: string };
  const room = await new Client(endpoint.href).joinById<PlazaState>(roomId, { version: PROTOCOL }, PlazaState);
  room.reconnection.enabled = false;
  const id = room.sessionId;
  let authoritative: Pose | undefined;
  let predicted: Pose | undefined;
  let ack = 0, seq = 0, tick = -1;
  let lastArrival = 0, renderTick = -Infinity;
  let pending: Intent[] = [];
  let reconciliations = 0, maxCorrection = 0;
  let closed = false;
  const others = new Map<string, Snapshot[]>();

  room.onStateChange((state: PlazaState) => {
    const self = state.entities.get(id);
    if (!self || state.version !== PROTOCOL || tick >= state.tick) return;
    tick = state.tick;
    lastArrival = performance.now();
    ack = self.ack;
    pending = pending.filter(intent => intent.seq > ack);
    authoritative = copyPose(self);
    const replay = pending.reduce((pose, intent) => moveActor(world, pose, intent), authoritative);
    if (predicted) {
      const correction = Math.hypot(replay.x - predicted.x, replay.y - predicted.y, replay.z - predicted.z);
      if (correction > .001) {
        reconciliations++;
        maxCorrection = Math.max(maxCorrection, correction);
      }
    }
    predicted = replay;
    for (const otherId of others.keys()) {
      if (!state.entities.has(otherId)) others.delete(otherId);
    }
    for (const [otherId, actor] of state.entities) {
      if (otherId === id) continue;
      const history = others.get(otherId) ?? [];
      history.push({ tick, pose: copyPose(actor) });
      if (history.length > 12) history.shift();
      others.set(otherId, history);
    }
  });

  // One intent per fixed step, independently of the rendering frame rate.
  const inputTimer = window.setInterval(() => {
    if (!predicted || pending.length >= MAX_PENDING) return;
    const intent = { seq: ++seq, ...readIntent() };
    room.send('intent', intent);
    pending.push(intent);
    predicted = moveActor(world, predicted, intent);
  }, TICK_MS);
  room.onLeave(() => {
    closed = true;
    clearInterval(inputTimer);
    others.clear();
    disconnected();
  });
  const leave = () => { if (!closed) void room.leave(); };
  window.addEventListener('pagehide', leave, { once: true });
  return {
    id,
    get player() { return predicted; },
    remotePoses(now: number) {
      // Hold the most recent pose if the buffer runs dry. Never extrapolate through walls.
      const estimate = tick - INTERPOLATION_TICKS + (now - lastArrival) / TICK_MS;
      renderTick = Math.min(tick, Math.max(renderTick, estimate));
      return Array.from(others, ([key, history]) => [key, interpolate(history, renderTick)] as const);
    },
    inspectInterpolation(otherId: string) {
      const history = others.get(otherId);
      if (!history) return;
      for (let i = history.length - 1; i > 0; i--) {
        const from = history[i - 1], to = history[i];
        if (Math.hypot(to.pose.x - from.pose.x, to.pose.y - from.pose.y, to.pose.z - from.pose.z) <= .001) continue;
        const middle = (from.tick + to.tick) / 2;
        return { from, to, tick: middle, pose: interpolate(history, middle) };
      }
    },
    debug() {
      return {
        id, roomId, tick, ack, seq, pending: pending.length, authoritative, predicted, renderTick, closed,
        reconciliations, maxCorrection,
        remoteHistory: Object.fromEntries(Array.from(others, ([key, history]) =>
          [key, { first: history[0].tick, samples: history.length }])),
        remotes: Object.fromEntries(Array.from(others, ([key, history]) => [key, history.at(-1)!.pose])),
      };
    },
  };
}

export type PlazaConnection = Awaited<ReturnType<typeof connectPlaza>>;
