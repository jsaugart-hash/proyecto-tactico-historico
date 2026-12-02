import { Room, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import rapier from '@dimforge/rapier3d-compat';
import era from '@pth/config/era.json' with { type: 'json' };

class TechnicalRoom extends Room {
  maxClients = era.match.humanMax;
  private world?: rapier.World;

  onCreate() {
    const world = new rapier.World({ x: 0, y: -9.81, z: 0 });
    this.world = world;
    const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(0, 4, 0));
    world.createCollider(rapier.ColliderDesc.ball(0.25), body);
    world.createCollider(rapier.ColliderDesc.cuboid(5, 0.25, 5).setTranslation(0, -0.25, 0));
    world.timestep = 1 / 30;
    this.setSimulationInterval(() => world.step(), 1000 / 30);
    this.onMessage('snapshot', (client) => {
      client.send('snapshot', { era: era.id, height: body.translation().y });
    });
  }

  onDispose() {
    this.world?.free();
  }
}

await rapier.init();
const server = new Server({
  transport: new WebSocketTransport(),
  greet: false,
});
server.define('e00', TechnicalRoom);
await server.listen(Number(process.env.PORT ?? 2567), '127.0.0.1');
