import { closureWarnings, exits, letterStart, planar, posts, starts, teams, teamLabels, type Destination, type Point, type Team } from '../../shared/data/villalar.ts';
import { TICK_MS } from '../../shared/schema/plaza.ts';
import { LetterPosition, VillalarActor, VillalarState, type Command } from '../../shared/schema/villalar.ts';

export const radii = [1550, 1000, 560, 260, 100, 30, 0] as const;
export type RoundConfig = {
  starts: Record<Team, Point>; posts: Record<Team, Point>; letter: Point;
  lobby: number; bell: number; choice: number; warnings: readonly number[]; outsidePerSecond: number; health: number;
};
export const standardRound: RoundConfig = {
  starts, posts, letter:letterStart, lobby:5, bell:300, choice:30,
  warnings:closureWarnings, outsidePerSecond:9, health:100,
};
export const quickRound: RoundConfig = {
  ...standardRound, lobby:2, bell:18, choice:4, warnings:[2.5,1.5,1,1,1,1,1], outsidePerSecond:65,
};
export const fixtureRound: RoundConfig = {
  ...quickRound, bell:100, choice:12,
  starts:{comuneros:[1148.55,1429.8],realistas:[1151.45,1429.8]},
  posts:{comuneros:[1148.10,1427.3],realistas:[1151.90,1427.3]},
  health:60,
};

const ticks = (seconds:number) => Math.round(seconds*1000/TICK_MS);
const within = (actor:{x:number,z:number}, target:{x:number,z:number}, radius:number) =>
  (actor.x-target.x)**2 + (actor.z-target.z)**2 <= radius**2;
type VisibilityActor = Pick<VillalarActor,'x'|'y'|'z'>;

export class VillalarRound {
  readonly state = new VillalarState();
  readonly config: RoundConfig;
  private readonly obstructed: (a:VillalarActor,b:VillalarActor)=>boolean;
  private readonly walkable: (actor:VisibilityActor)=>boolean;
  private holder?: string;
  private entitled?: Team;
  private lastHit = new Map<string,number>();
  private leaves = new Set<string>();

  constructor(config: RoundConfig, walkable: (actor:VisibilityActor)=>boolean, obstructed: (a:VillalarActor,b:VillalarActor)=>boolean = ()=>false) {
    this.config = config;
    this.walkable = walkable;
    this.obstructed = obstructed;
    this.groundLetter(config.letter);
  }

  private groundLetter(point: Point) {
    const home = this.walkable(planar(point)) ? point : this.config.letter;
    const {x,z} = planar(home);
    this.state.letter = new LetterPosition({x,z});
    this.state.letterStatus = 'ground';
  }

  join(id: string, team: Team) {
    const peers = [...this.state.entities.values()].filter(actor=>actor.team===team).length;
    const [east,north] = this.config.starts[team];
    const p = planar([east+peers*1.3,north]);
    const goal = planar(this.config.letter);
    const actor = new VillalarActor({...p, team, health:this.config.health, rotY:Math.atan2(goal.x-p.x,goal.z-p.z)});
    this.state.entities.set(id,actor);
    return actor;
  }

  leave(id:string) { this.leaves.add(id); }

  private eliminate(id:string, actor:VillalarActor) {
    actor.alive = false;
    actor.moving = false;
    actor.cure = false;
    if (this.holder === id) {
      this.holder = undefined;
      actor.carrying = false;
      this.groundLetter([actor.x,-actor.z]);
      this.state.notice = 'La carta ha caído y vuelve a estar disponible';
    }
  }

  private decide(destination:Destination, notice:string) {
    if (this.state.destination) return;
    this.state.destination = destination;
    this.state.chooseBy = 0;
    this.state.notice = notice;
  }

  private fallback(notice:string) {
    const center = this.state.round%2===1 ? 'A' : 'B';
    this.decide(center,`${notice}. Cierre ${center}`);
  }

  private interact(id:string, actor:VillalarActor) {
    const { state } = this;
    if (this.holder===id && within(actor,planar(this.config.posts[actor.team as Team]),2.35)) {
      this.holder=undefined;
      actor.carrying=false;
      state.letterStatus='delivered';
      this.entitled=actor.team as Team;
      state.firstDelivery=actor.team;
      const choiceAvailable=!state.destination;
      if (choiceAvailable) state.chooseBy=state.tick+ticks(this.config.choice);
      for (const ally of state.entities.values()) {
        if (ally.alive && ally.team===actor.team) ally.cure=true;
      }
      state.notice=choiceAvailable
        ? `${teamLabels[this.entitled]} entregan la carta. Pueden elegir el cierre`
        : `${teamLabels[this.entitled]} entregan la carta. El cierre ya está fijado`;
    } else if (state.letterStatus==='ground' && within(actor,state.letter,2.1)) {
      actor.carrying=true;
      this.holder=id;
      state.letter=undefined!;
      state.letterStatus='carried';
      state.notice='Han recogido la carta';
    }
  }

  private startClosure() {
    const {state} = this;
    state.phase='closing';
    state.nextRadius=radii[0];
    state.radius=3200;
    state.nextAt=state.tick+ticks(this.config.warnings[0]);
    state.notice=`Toque de reunión. El terreno se cerrará hacia ${state.destination}`;
  }

  step(actions:ReadonlyMap<string,Command>) {
    const {state} = this;
    state.tick++;
    let lastCause = '';
    for (const id of this.leaves) {
      const actor=state.entities.get(id);
      if (actor?.alive && (state.phase==='search' || state.phase==='closing')) {
        this.eliminate(id,actor);
        lastCause='abandono';
      }
      state.entities.delete(id);
      this.lastHit.delete(id);
    }
    this.leaves.clear();
    if (state.phase==='lobby') {
      const present = new Set([...state.entities.values()].map(actor=>actor.team));
      if (!teams.every(team=>present.has(team))) {
        state.startAt=0;
        state.notice='Esperando a los dos bandos';
      } else if (!state.startAt) {
        state.startAt=state.tick+ticks(this.config.lobby);
        state.notice='Ambos bandos listos';
      } else if (state.tick>=state.startAt) {
        state.phase='search';
        state.bellAt=state.tick+ticks(this.config.bell);
        state.notice='La carta está en el camino';
      }
      return;
    }
    if (state.phase==='ended') return;

    // Deadline decisions precede any command received for this same step.
    if (!state.destination && state.chooseBy && state.tick>=state.chooseBy) this.fallback('Elección agotada');
    if (!state.destination && state.tick>=state.bellAt && !state.chooseBy) this.fallback('Toque sin entrega');
    if (state.phase==='search' && state.tick>=state.bellAt && state.destination) this.startClosure();
    if (state.phase==='closing' && state.nextAt && state.tick>=state.nextAt) {
      state.radius=state.nextRadius;
      state.stage++;
      const next = radii[state.stage];
      state.nextRadius=next ?? 0;
      state.nextAt=next===undefined ? 0 : state.tick+ticks(this.config.warnings[state.stage]);
      state.notice=state.radius>0 ? `Área reducida hacia el cierre ${state.destination}` : 'El área se ha cerrado por completo';
    }

    const blows = new Map<string,number>();
    for (const [id,action] of actions) {
      const actor=state.entities.get(id);
      if (!actor?.alive) continue;
      if (action==='interact') {
        this.interact(id,actor);
      } else if (action==='recover' && actor.cure && actor.health < 100) {
        actor.health=Math.min(100,actor.health+30);
        actor.cure=false;
      } else if ((action==='A' || action==='B') && !state.destination && state.chooseBy && this.entitled===actor.team) {
        this.decide(action,`${teamLabels[this.entitled]} eligen el cierre ${action}`);
      } else if (action==='challenge' && state.tick-(this.lastHit.get(id)??-Infinity)>=ticks(.75)) {
        let target:string|undefined;
        let distance=2.15**2;
        for (const [otherId,other] of state.entities) {
          if (!other.alive || other.team===actor.team) continue;
          const squared=(actor.x-other.x)**2+(actor.z-other.z)**2;
          if (squared<=distance && !this.obstructed(actor,other)) { target=otherId;distance=squared; }
        }
        if (target) {
          this.lastHit.set(id,state.tick);
          blows.set(target,(blows.get(target)??0)+55);
        }
      }
    }
    // Apply effects in a second pass so that mutual elimination gets one result.
    const center = state.destination ? planar(exits[state.destination as Destination]) : undefined;
    for (const [id,actor] of state.entities) {
      if (!actor.alive) continue;
      actor.health=Math.max(0,actor.health-(blows.get(id)??0));
      const outside=state.phase==='closing' && center && (state.radius===0 || !within(actor,center,state.radius));
      if (outside) actor.resistance=Math.max(0,actor.resistance-this.config.outsidePerSecond*TICK_MS/1000);
      if (!actor.health || !actor.resistance) {
        this.eliminate(id,actor);
        const cause=actor.health ? 'cierre' : 'encuentro';
        lastCause=lastCause && lastCause!==cause ? 'efectos simultáneos' : cause;
      }
    }

    const standing = new Set([...state.entities.values()].filter(actor=>actor.alive).map(actor=>actor.team));
    if (standing.size<2) {
      state.winner=standing.values().next().value ?? 'empate';
      state.ending=lastCause;
      state.phase='ended';
      state.nextAt=0;
      state.chooseBy=0;
      state.notice=state.winner==='empate' ? 'Empate' : `Victoria de ${teamLabels[state.winner as Team]}`;
    }
  }

  reset() {
    const {state} = this;
    const round=state.round+1, tick=state.tick;
    const defaults=new VillalarState();
    for (const key of ['phase','startAt','bellAt','chooseBy','nextAt','stage','radius','nextRadius',
      'destination','firstDelivery','winner','ending','notice'] as const) {
      Object.assign(state,{[key]:defaults[key]});
    }
    state.round=round;
    state.tick=tick;
    this.holder=undefined;
    this.entitled=undefined;
    this.lastHit.clear();
    this.groundLetter(this.config.letter);
  }
}
