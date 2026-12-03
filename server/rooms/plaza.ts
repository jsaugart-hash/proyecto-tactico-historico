import { Room, ServerError, type Client } from '@colyseus/core';
import { StateView } from '@colyseus/schema';
import type { PlazaVisibility } from '../physics/visibility.ts';
import { Vector3 } from 'three';
import { visibilityScenarios, type VisibilityScenario } from './visibility-scenarios.ts';
import type { SampleCollision } from '../../shared/data/plaza-collision.ts';
import { moveActor } from '../../shared/data/plaza-motion.ts';
import {
  MAX_ACTORS, MAX_PENDING, PROTOCOL, PlazaActor, PlazaState, TICK_MS, parseIntent, type Intent, type Stance,
} from '../../shared/schema/plaza.ts';

export class InputQueue {
  private latest = 0;
  private pending: Intent[] = [];

  push(payload: unknown) {
    const intent = parseIntent(payload);
    if (!intent || intent.seq <= this.latest) return false;
    this.latest = intent.seq;
    if (this.pending.length === MAX_PENDING) this.pending.shift();
    this.pending.push(intent);
    return true;
  }

  take() { return this.pending.shift(); }
}

type Sample = { tick: number; time: number; ms: number; visibilityMs: number; rays: number; humans: number; bots: number };

export class PlazaRoom extends Room<{ state: PlazaState }> {
  maxClients = MAX_ACTORS;
  autoDispose = false;
  patchRate = TICK_MS;
  maxMessagesPerSecond = 45;
  state = new PlazaState();
  private queues = new Map<string, InputQueue>();
  private spawnSlots = new Map<string, number>();
  private sampleBuffer: Sample[] = [];
  private sampleIndex = 0;
  private world!: SampleCollision;
  private bots = 0;
  private scenario?: VisibilityScenario;
  private visibility: PlazaVisibility | undefined;
  private observers = new Map<string, StateView>();
  private spawnPoints: Vector3[] = [];
  private skippedTicks = 0;
  private lastMovement = new Map<string, number>();

  onCreate({ world, bots, visibility, scenario }: {
    world: SampleCollision; bots: number; visibility?: PlazaVisibility; scenario?: VisibilityScenario;
  }) {
    this.world = world;
    this.visibility = visibility;
    this.scenario = scenario;
    this.bots = bots;
    this.maxClients -= bots;
    for (let i = 0; this.spawnPoints.length < MAX_ACTORS && i < 100; i++) {
      const feet = new Vector3(-9.4 + (i % 5) * .78, 0, -3.4 + Math.floor(i / 5) * .78);
      this.world.move(feet, 0, 0);
      if (this.world.canOccupy(feet, 1.8)) this.spawnPoints.push(feet);
    }
    if (this.spawnPoints.length < MAX_ACTORS) throw new Error('Faltan puntos de entrada transitables');
    for (let i = 0; i < bots; i++) this.state.entities.set(`bot-${i}`, this.spawn(i + MAX_ACTORS - bots, true));
    this.onMessage('intent', (client, payload: unknown) => this.queues.get(client.sessionId)?.push(payload));
    let next = performance.now() + TICK_MS;
    this.setSimulationInterval(() => {
      const now = performance.now();
      if (now - next >= 4 * TICK_MS) {
        const skipped = Math.floor((now - next) / TICK_MS) - 3;
        this.skippedTicks += skipped;
        next += skipped * TICK_MS;
      }
      while (next <= now) {
        this.step();
        next += TICK_MS;
      }
    }, 10);
  }

  onAuth(_client: Client, options: { version?: number }) {
    if (options.version !== PROTOCOL) throw new ServerError(400, 'Versión del protocolo incompatible');
    return true;
  }

  private spawn(slot: number, isBot = false) {
    const fixed = !isBot && this.scenario ? visibilityScenarios[this.scenario][slot] : undefined;
    if (fixed) return new PlazaActor({ ...fixed, isBot });
    const { x, y, z } = this.spawnPoints[slot];
    return new PlazaActor({ x, y, z, isBot });
  }

  onJoin(client: Client) {
    const used = new Set(this.spawnSlots.values());
    let slot = 0;
    while (used.has(slot)) slot++;
    this.spawnSlots.set(client.sessionId, slot);
    this.queues.set(client.sessionId, new InputQueue());
    this.state.entities.set(client.sessionId, this.spawn(slot));
    client.view = new StateView();
    this.observers.set(client.sessionId, client.view);
    this.updateView(client.sessionId, client.view);
  }

  onLeave(client: Client) {
    this.queues.delete(client.sessionId);
    this.spawnSlots.delete(client.sessionId);
    this.observers.delete(client.sessionId);
    this.lastMovement.delete(client.sessionId);
    this.state.entities.delete(client.sessionId);
  }

  private updateView(id: string, view: StateView) {
    const actors = this.state.entities;
    const observer = this.visibility?.observer(actors.get(id)!);
    for (const [otherId, actor] of actors) {
      const visible = otherId === id || !observer || this.visibility!.sees(observer, actor);
      const old = view.has(actor);
      if (visible && !old) view.add(actor);
      if (!visible && old) view.remove(actor);
    }
  }

  step() {
    const start = performance.now();
    const tick = this.state.tick + 1;
    let bot = 0;
    for (const [id, actor] of this.state.entities) {
      let intent = this.queues.get(id)?.take();
      if (actor.isBot) {
        const phase = tick * .032 + bot++ * 2.4;
        intent = { seq: 0, x: Math.cos(phase), z: Math.sin(phase), stance: (Math.floor(tick / 80 + bot) % 3) as Stance };
      }
      if (intent) {
        Object.assign(actor, moveActor(this.world, actor, intent));
        if (actor.moving) this.lastMovement.set(id, tick);
        if (!actor.isBot) actor.ack = intent.seq;
      } else {
        actor.moving = false;
      }
    }
    const visibilityStart = performance.now();
    if (this.visibility) this.visibility.rays = 0;
    for (const [id, view] of this.observers) this.updateView(id, view);
    const visibilityMs = performance.now() - visibilityStart;
    this.state.tick = tick;
    this.sampleBuffer[this.sampleIndex] = {
      tick, time: start, ms: performance.now() - start, visibilityMs, rays: this.visibility?.rays ?? 0,
      humans: this.queues.size, bots: this.bots,
    };
    this.sampleIndex = (this.sampleIndex + 1) % 3600;
  }

  metrics(since: number) {
    const samples = this.sampleBuffer.filter(sample => sample.tick > since).sort((a, b) => a.tick - b.tick);
    const timings = samples.map(sample => sample.ms).sort((a, b) => a - b);
    const visibilityTimings = samples.map(sample => sample.visibilityMs).sort((a,b) => a-b);
    const durationMs = samples.length > 1 ? samples.at(-1)!.time - samples[0].time : 0;
    return {
      tick: this.state.tick, humans: this.queues.size, bots: this.bots, firstTick: samples[0]?.tick,
      ticks: samples.length, durationMs, effectiveHz: durationMs ? (samples.length - 1) * 1000 / durationMs : 0,
      meanMs: timings.reduce((sum, ms) => sum + ms, 0) / (timings.length || 1),
      p95Ms: timings[Math.ceil(timings.length * .95) - 1] ?? 0, maxMs: timings.at(-1) ?? 0,
      over50Ms: timings.filter(ms => ms > TICK_MS).length, skippedTicks: this.skippedTicks,
      visibility: {
        active: Boolean(this.visibility),
        meanMs: visibilityTimings.reduce((sum, ms) => sum + ms, 0) / (timings.length || 1),
        p95Ms: visibilityTimings[Math.ceil(timings.length * .95) - 1] ?? 0,
        rays: samples.reduce((sum, sample) => sum + sample.rays, 0),
      },
      entitiesMovedSince: [...this.lastMovement.values()].filter(tick => tick > since).length,
      ticksWith50: samples.filter(sample => sample.humans + sample.bots === MAX_ACTORS).length,
    };
  }
}
