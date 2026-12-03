import { Client } from '@colyseus/sdk';
import type { Point, Team } from '../../shared/data/villalar.ts';
import { villalarWorld } from '../../shared/data/villalar.ts';
import { moveActor } from '../../shared/data/plaza-motion.ts';
import { MAX_PENDING, TICK_MS, type Intent, type Pose } from '../../shared/schema/plaza.ts';
import { VILLALAR_PROTOCOL, VillalarState, type Command } from '../../shared/schema/villalar.ts';
import { copyPose, interpolate, INTERPOLATION_TICKS, type Snapshot } from '../network/pose-history.ts';

const socketBase = new URL('/e01b/',location.href);
export async function missionSettings() {
  const response=await fetch(new URL('villalar/session',socketBase));
  if(!response.ok) throw new Error('Servidor de Villalar no disponible');
  return response.json() as Promise<{roomId:string; profile:string; posts:Record<Team,Point>; starts:Record<Team,Point>}>;
}

export async function enterMission(roomId:string, team:Team, readIntent:()=>Omit<Intent,'seq'>, lost:()=>void) {
  const room=await new Client(socketBase.href).joinById<VillalarState>(roomId,{version:VILLALAR_PROTOCOL,team},VillalarState);
  room.reconnection.enabled=false;
  const id=room.sessionId;
  const world=villalarWorld();
  const remotes=new Map<string,{team:Team; samples:Snapshot[]}>();
  let seq=0, newest=-1, arrival=0, renderTick=-Infinity;
  let predicted:Pose|undefined;
  let pending:Intent[]=[];
  const playing=()=>room.state.phase==='search' || room.state.phase==='closing';

  room.onStateChange(state=>{
    const actor=state.entities.get(id);
    if (!actor || state.tick<=newest) return;
    newest=state.tick;
    arrival=performance.now();
    const base=copyPose(actor);
    pending=pending.filter(command=>command.seq>actor.ack);
    predicted=actor.alive && playing() ? pending.reduce((pose,command)=>moveActor(world,pose,command),base) : base;
    for(const remoteId of remotes.keys()) {
      if (!state.entities.has(remoteId)) remotes.delete(remoteId);
    }
    for(const [remoteId, pose] of state.entities) {
      if(remoteId===id) continue;
      const remote=remotes.get(remoteId)??{team:pose.team as Team,samples:[]};
      remote.samples.push({tick:state.tick,pose:copyPose(pose)});
      if(remote.samples.length>12) remote.samples.shift();
      remotes.set(remoteId,remote);
    }
  });

  const timer=window.setInterval(()=>{
    if(!predicted || !playing() || !room.state.entities.get(id)?.alive || pending.length>=MAX_PENDING) return;
    const input={seq:++seq,...readIntent()};
    pending.push(input);
    room.send('intent',input);
    predicted=moveActor(world,predicted,input);
  },TICK_MS);
  room.onLeave(()=>{
    clearInterval(timer);
    remotes.clear();
    lost();
  });
  window.addEventListener('pagehide',()=>{void room.leave();},{once:true});

  return {
    id,
    get state() {return room.state;},
    get predicted() {return predicted;},
    action(command:Command) {room.send('action',command);},
    remotePoses(now:number) {
      renderTick=Math.min(newest,Math.max(renderTick,newest-INTERPOLATION_TICKS+(now-arrival)/TICK_MS));
      return Array.from(remotes,([id,remote])=>({id,team:remote.team,pose:interpolate(remote.samples,renderTick)}));
    },
  };
}

export type MissionConnection = Awaited<ReturnType<typeof enterMission>>;
