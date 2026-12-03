import { Room, ServerError, type Client } from '@colyseus/core';
import { StateView } from '@colyseus/schema';
import { teams, type Team } from '../../shared/data/villalar.ts';
import { moveActor } from '../../shared/data/plaza-motion.ts';
import { TICK_MS } from '../../shared/schema/plaza.ts';
import { VILLALAR_PROTOCOL, VillalarState, validCommand, type Command } from '../../shared/schema/villalar.ts';
import type { loadVillalar } from '../physics/villalar.ts';
import { DEFAULT_VISION, PlazaVisibility } from '../physics/visibility.ts';
import { VillalarRound, type RoundConfig } from '../missions/villalar.ts';
import { InputQueue } from './plaza.ts';

type Options = { map: ReturnType<typeof loadVillalar>; config: RoundConfig };
type Sample = { tick:number; time:number; cost:number; closing:boolean };

export class VillalarRoom extends Room<{ state: VillalarState }> {
  maxClients=10;
  autoDispose=false;
  patchRate=TICK_MS;
  maxMessagesPerSecond=45;
  state=new VillalarState();
  private round!: VillalarRound;
  private map!: Options['map'];
  private vision!: PlazaVisibility;
  private connections=new Map<string,{inputs:InputQueue;view:StateView}>();
  private actions=new Map<string,Command>();
  private history:Sample[]=[];
  private index=0;
  private skipped=0;

  onCreate({map,config}:Options) {
    this.map=map;
    this.vision=new PlazaVisibility(DEFAULT_VISION,map.obstructed);
    this.round=new VillalarRound(config, actor=>map.world.canOccupy(actor,1.8), (a,b)=>
      map.obstructed(a.x,a.y+DEFAULT_VISION.eye[a.stance],a.z,b.x-a.x,
        b.y+DEFAULT_VISION.target[b.stance]-a.y-DEFAULT_VISION.eye[a.stance],b.z-a.z));
    this.state=this.round.state;
    this.onMessage('intent',(client,payload:unknown)=>this.connections.get(client.sessionId)?.inputs.push(payload));
    this.onMessage('action',(client,payload:unknown)=>{
      if (validCommand(payload) && !this.actions.has(client.sessionId)) this.actions.set(client.sessionId,payload);
    });
    let next=performance.now()+TICK_MS;
    this.setSimulationInterval(()=>{
      const now=performance.now();
      if (now-next>=4*TICK_MS) {
        const skipped=Math.floor((now-next)/TICK_MS)-3;
        this.skipped+=skipped;
        next+=skipped*TICK_MS;
      }
      while (next<=now) {
        this.step();
        next+=TICK_MS;
      }
    },10);
  }

  onAuth(_client:Client,{version,team}:{version?:number;team?:Team}) {
    if (version!==VILLALAR_PROTOCOL) throw new ServerError(400,'Versión de Villalar incompatible');
    if (!team || !teams.includes(team)) throw new ServerError(400,'Elige un bando');
    if (this.state.phase!=='lobby') throw new ServerError(409,'Hay una ronda en curso');
    return true;
  }

  onJoin(client:Client,{team}:{team:Team}) {
    if (this.state.phase!=='lobby') throw new ServerError(409,'Hay una ronda en curso');
    if ([...this.state.entities.values()].filter(actor=>actor.team===team).length>=5)
      throw new ServerError(409,'Bando completo');
    const self=this.round.join(client.sessionId,team);
    const view=new StateView();
    client.view=view;
    this.connections.set(client.sessionId,{inputs:new InputQueue(),view});
    view.add(self);
    view.add(self,1);
    this.updateView(client.sessionId,view);
  }

  onLeave(client:Client) {
    this.connections.delete(client.sessionId);
    this.actions.delete(client.sessionId);
    this.round.leave(client.sessionId);
  }

  private updateView(id:string,view:StateView) {
    const self=this.state.entities.get(id);
    if (!self) return;
    const eye=this.vision.observer(self);
    for (const [otherId, actor] of this.state.entities) {
      if (otherId===id) continue;
      const visible=self.alive && actor.alive && this.vision.sees(eye,actor);
      if (visible && !view.has(actor)) view.add(actor);
      if (!visible && view.has(actor)) view.remove(actor);
    }
  }

  private step() {
    const time=performance.now();
    const playing=this.state.phase==='search' || this.state.phase==='closing';
    for (const [id,connection] of this.connections) {
      const actor=this.state.entities.get(id);
      const input=connection.inputs.take();
      if (!actor) continue;
      if (input) actor.ack=input.seq;
      if (input && actor.alive && playing) Object.assign(actor,moveActor(this.map.world,actor,input));
      else actor.moving=false;
    }
    const closing=this.state.phase==='closing';
    this.round.step(this.actions);
    this.actions.clear();
    if (!this.state.entities.size && this.state.phase!=='lobby') this.round.reset();
    for (const [id,connection] of this.connections) this.updateView(id,connection.view);
    this.history[this.index]={tick:this.state.tick,time,cost:performance.now()-time,closing};
    this.index=(this.index+1)%12000;
  }

  metrics(since:number, closing:boolean) {
    const samples=this.history.filter(sample=>sample.tick>since && (!closing || sample.closing)).sort((a,b)=>a.tick-b.tick);
    const costs=samples.map(sample=>sample.cost).sort((a,b)=>a-b);
    const durationMs=samples.length>1 ? samples.at(-1)!.time-samples[0].time : 0;
    return {
      tick:this.state.tick, round:this.state.round, phase:this.state.phase, clients:this.connections.size,
      skipped:this.skipped, ticks:samples.length, durationMs,
      effectiveHz:durationMs ? (samples.length-1)*1000/durationMs : 0,
      p95Ms:costs[Math.ceil(costs.length*.95)-1]??0, over50Ms:costs.filter(value=>value>50).length,
    };
  }
}
