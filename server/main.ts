import type { Request, Response } from 'express';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { loadPlaza } from './physics/plaza.ts';
import { DEFAULT_VISION, PlazaVisibility } from './physics/visibility.ts';
import { PlazaRoom } from './rooms/plaza.ts';
import { loadVillalar } from './physics/villalar.ts';
import { VillalarRoom } from './rooms/villalar.ts';
import { fixtureRound, quickRound, standardRound } from './missions/villalar.ts';
import { visibilityScenarios, type VisibilityScenario } from './rooms/visibility-scenarios.ts';

const port = Number(process.env.E01B_PORT ?? 3081);
const bots = Number(process.env.E01B_BOTS ?? 0);
const latency = Number(process.env.E01B_LATENCY_MS ?? 0);
if (!Number.isInteger(bots) || bots < 0 || bots > 40 ||
    !Number.isFinite(latency) || latency < 0 || latency > 300) throw new Error('Configuración E01B inválida');

const map = await loadPlaza();
const visibility = process.env.E02_VISIBILITY === '0' ? undefined : new PlazaVisibility({
  near: Number(process.env.E02_VISION_NEAR ?? DEFAULT_VISION.near),
  far: Number(process.env.E02_VISION_FAR ?? DEFAULT_VISION.far),
  angle: Number(process.env.E02_VISION_ANGLE ?? DEFAULT_VISION.angle),
}, map.obstructed);
const scenario = process.env.E02_SCENARIO as VisibilityScenario | undefined;
if (scenario && (!Object.hasOwn(visibilityScenarios, scenario) || !visibility || bots)) {
  throw new Error('El escenario E02.1 requiere visibilidad y cero bots');
}
const battlefield=loadVillalar();
const profile=process.env.V01_PROFILE ?? 'standard';
if (!['standard','fast','fixture','puente','acceso'].includes(profile)) throw new Error('Perfil V01 inválido');
const bridgeReview = { ...standardRound, starts: { comuneros: [1149,2050] as const, realistas: [1151,2048] as const } };
const accessReview={...standardRound,starts:{comuneros:[1149,2039.8] as const,realistas:[1151,2037.8] as const}};
const baseConfig=profile==='acceso' ? accessReview : profile==='puente' ? bridgeReview : profile==='fixture' ? fixtureRound : profile==='fast' ? quickRound : standardRound;
const overrides=process.env.V01_WARNINGS_SECONDS?.split(',').map(Number);
const config={
  ...baseConfig,
  bell:Number(process.env.V01_BELL_SECONDS??baseConfig.bell),
  choice:Number(process.env.V01_CHOICE_SECONDS??baseConfig.choice),
  warnings:overrides??baseConfig.warnings,
};
if (config.warnings.length!==baseConfig.warnings.length ||
    ![config.bell,config.choice,...config.warnings].every(value=>Number.isFinite(value)&&value>=.05&&value<=3600)) {
  throw new Error('Intervalos de Villalar inválidos');
}
let plaza: PlazaRoom | undefined;
let villalar: VillalarRoom | undefined;
const server = new Server({
  greet: false,
  transport: new WebSocketTransport({ maxPayload: 512, perMessageDeflate: false }),
  express(app) {
    app.get('/villalar/session', (_req: Request, res: Response) => {
      if (!villalar) return res.sendStatus(503);
      res.json({roomId:villalar.roomId, profile, posts:config.posts, starts:config.starts});
    });
    app.get('/villalar/metrics', (req:Request,res:Response) => {
      if (!villalar) return res.sendStatus(503);
      const since=Number(req.query.since ?? villalar.state.tick);
      if (!Number.isSafeInteger(since) || since<0) return res.sendStatus(400);
      res.json(villalar.metrics(since, req.query.closing==='1'));
    });
    app.get('/session', (_req: Request, res: Response) => {
      if (!plaza) return res.sendStatus(503);
      res.json({ roomId: plaza.roomId, simulatedRttMs: latency, visibility: Boolean(visibility), scenario });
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
server.define('plaza', PlazaRoom, { world: map.world, bots, visibility, scenario });
server.define('villalar',VillalarRoom,{map:battlefield,config});
await server.listen(port, '127.0.0.1');
const room = await matchMaker.createRoom('plaza', {});
plaza = matchMaker.getLocalRoomById(room.roomId) as PlazaRoom;
const mission=await matchMaker.createRoom('villalar',{});
villalar=matchMaker.getLocalRoomById(mission.roomId) as VillalarRoom;
if (latency) server.simulateLatency(latency);
server.onShutdown(battlefield.dispose);
server.onShutdown(map.dispose);
console.log(`Plaza · http://127.0.0.1:${port} · sala ${room.roomId} · ${bots} bots · ${latency} ms RTT simulado`);
console.log(`Villalar · sala ${mission.roomId} · perfil ${profile}`);
