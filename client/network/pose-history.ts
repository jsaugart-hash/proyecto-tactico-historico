import { type Pose, validStance } from '../../shared/schema/plaza.ts';

export type Snapshot = { tick: number; pose: Pose };
export const INTERPOLATION_TICKS = 3;

export function copyPose({ x, y, z, rotY, stance, moving }: Omit<Pose, 'stance'> & { stance: number }): Pose {
  return { x, y, z, rotY, stance: validStance(stance) ? stance : 0, moving };
}
export function interpolate(history: Snapshot[], tick: number): Pose {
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
