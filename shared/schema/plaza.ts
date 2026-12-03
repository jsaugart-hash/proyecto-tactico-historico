import { schema, t, type SchemaType } from '@colyseus/schema';

export const PROTOCOL = 2;
export const TICK_MS = 50;
export const MAX_ACTORS = 50;
export const MAX_PENDING = 8;
export const STANCES = [
  { label: 'De pie', height: 1.8, speed: 4.5 },
  { label: 'Agachado', height: 1.1, speed: 2.9 },
  { label: 'Tumbado', height: .4, speed: 1.6 },
] as const;
export type Stance = 0 | 1 | 2;
export type Intent = { seq: number; x: number; z: number; stance: Stance };
export type Pose = { x: number; y: number; z: number; rotY: number; stance: Stance; moving: boolean };

export function parseIntent(payload: unknown): Intent | undefined {
  if (!payload || typeof payload !== 'object' || Object.keys(payload).length !== 4) return;
  const { seq, x, z, stance } = payload as Intent;
  if (!Number.isInteger(seq) || seq < 1 || seq > 0xffffffff ||
      !Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x, z) > 1.000001 ||
      !validStance(stance)) return;
  return { seq, x, z, stance };
}

export const PlazaActor = schema({
  x: t.float32().default(0), y: t.float32().default(0), z: t.float32().default(0),
  rotY: t.float32().default(0), stance: t.uint8().default(0 as Stance),
  moving: t.boolean().default(false), ack: t.uint32().default(0), isBot: t.boolean().default(false),
}, 'PlazaActor');
export type PlazaActor = SchemaType<typeof PlazaActor>;

export const PlazaState = schema({
  version: t.uint8().default(PROTOCOL), eraId: t.string().default('medieval'),
  tick: t.uint32().default(0), entities: t.map(PlazaActor).view(),
}, 'PlazaState');
export type PlazaState = SchemaType<typeof PlazaState>;

export function validStance(stance: number): stance is Stance {
  return stance === 0 || stance === 1 || stance === 2;
}
