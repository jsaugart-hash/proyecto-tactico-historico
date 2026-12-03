import type { Request, Response } from 'express';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { loadPlaza } from './physics/plaza.ts';
import { PlazaRoom } from './rooms/plaza.ts';

const port = Number(process.env.E01B_PORT ?? 3081);
const bots = Number(process.env.E01B_BOTS ?? 0);
const latency = Number(process.env.E01B_LATENCY_MS ?? 0);
if (!Number.isInteger(bots) || bots < 0 || bots > 40 ||
    !Number.isFinite(latency) || latency < 0 || latency > 300) throw new Error('Configuración E01B inválida');

const map = await loadPlaza();
let plaza: PlazaRoom | undefined;
const server = new Server({
  greet: false,
  transport: new WebSocketTransport({ maxPayload: 512, perMessageDeflate: false }),
  express(app) {
    app.get('/session', (_req: Request, res: Response) => {
      if (!plaza) return res.sendStatus(503);
      res.json({ roomId: plaza.roomId, simulatedRttMs: latency });
    });
    app.get('/metrics', (req: Request, res: Response) => {
      if (!plaza) return res.sendStatus(503);
      const since = Number(req.query.since ?? plaza.state.tick);
      if (!Number.isSafeInteger(since) || since < 0) return res.sendStatus(400);
      res.json(plaza.metrics(since));
    });
  },
});
matchMaker.controller.exposedMethods = ['joinById'];
matchMaker.controller.standardHttpStatus = true;
server.define('plaza', PlazaRoom, { world: map.world, bots });
await server.listen(port, '127.0.0.1');
const room = await matchMaker.createRoom('plaza', {});
plaza = matchMaker.getLocalRoomById(room.roomId) as PlazaRoom;
if (latency) server.simulateLatency(latency);
server.onShutdown(map.dispose);
console.log(`Plaza E01B · http://127.0.0.1:${port} · sala ${room.roomId} · ${bots} bots · ${latency} ms RTT simulado`);
