import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { VillalarRound, fixtureRound } from './missions/villalar.ts';
import { bridge, letterStart, lineAt, molinos, villalarWorld } from '../shared/data/villalar.ts';
import type { Command } from '../shared/schema/villalar.ts';

function fixture(allies = false) {
  const round = new VillalarRound(fixtureRound, () => true);
  const c=round.join('c','comuneros'), r=round.join('r','realistas');
  const ally=allies ? round.join('ally','comuneros') : undefined;
  while(round.state.phase==='lobby') round.step(new Map());
  return {round,c,r,ally};
}
const act=(round:VillalarRound,...actions:[string,Command][])=>round.step(new Map(actions));
const until=(round:VillalarRound,predicate:()=>boolean) => {
  for(let i=0;i<2000&&!predicate();i++) act(round);
  assert.ok(predicate());
};

test('letter race, legal delivery, one election and one cure per living ally', () => {
  const {round,c,r,ally}=fixture(true);
  act(round,['c','interact'],['r','interact']);
  assert.ok(c.carrying && !r.carrying && !round.state.letter);
  act(round,['c','interact']);
  assert.equal(round.state.letterStatus,'carried');
  c.z=-1427.3;
  act(round,['c','interact']);
  assert.equal(round.state.letterStatus,'delivered');
  assert.equal(round.state.firstDelivery,'comuneros');
  assert.ok(c.cure && ally!.cure && !r.cure);
  c.resistance=11;
  ally!.health=95;
  act(round,['r','B'],['c','recover'],['ally','recover']);
  assert.equal(round.state.destination,'');
  assert.equal(c.health,90);
  assert.equal(ally!.health,100);
  assert.equal(c.resistance,11);
  act(round,['c','A'],['ally','recover']);
  act(round,['c','B'],['ally','interact']);
  assert.equal(round.state.destination,'A');
  assert.ok(!c.cure && !ally!.cure);
  assert.equal(round.state.phase,'search');
  assert.equal(round.state.winner,'');
});

test('fall and abrupt departure drop exactly one ground letter for the other team', () => {
  const {round,c,r,ally}=fixture(true);
  act(round,['c','interact']);
  r.x=c.x+.5; r.z=c.z;
  c.health=55;
  act(round,['r','challenge']);
  assert.ok(!c.alive && ally!.alive);
  assert.equal(round.state.letterStatus,'ground');
  assert.equal(round.state.winner,'');
  act(round,['c','interact'],['r','interact']);
  assert.ok(!c.carrying && r.carrying);
  const oldX=r.x;
  round.leave('r');
  act(round);
  assert.equal(round.state.letter.x,oldX);
  assert.equal(round.state.winner,'comuneros');
  assert.equal(round.state.ending,'abandono');
});

test('last opposing life ends the round before the bell without delivery', () => {
  const {round,c,r}=fixture();
  r.x=c.x+.5; r.z=c.z;r.health=55;
  act(round,['c','challenge']);
  assert.equal(round.state.winner,'comuneros');
  assert.ok(round.state.tick<round.state.bellAt);
  assert.equal(round.state.letterStatus,'ground');
});

test('same-step fictional encounters draw even with action arrival order', () => {
  const {round,c,r}=fixture();
  c.health=r.health=55;
  r.x=c.x+.5; r.z=c.z;
  act(round,['r','challenge'],['c','challenge']);
  assert.equal(round.state.winner,'empate');
  assert.equal(round.state.ending,'encuentro');
});

test('timeout fallback and final zero radius resolve by reserve, including at the center', () => {
  const noLetter=fixture().round;
  until(noLetter,()=>noLetter.state.phase==='closing');
  assert.equal(noLetter.state.destination,'A');
  until(noLetter,()=>noLetter.state.phase==='ended');
  assert.equal(noLetter.state.winner,'empate');
  assert.equal(noLetter.state.ending,'cierre');
  const {round,r,c}=fixture();
  act(round,['r','interact']);
  r.z=-1427.3;
  act(round,['r','interact']);
  until(round,()=>!!round.state.destination);
  assert.equal(round.state.destination,'A');
  assert.equal(round.state.chooseBy,0);
  act(round,['r','B']);
  assert.equal(round.state.destination,'A');
  c.x=r.x=1150; c.z=r.z=-2250;
  until(round,()=>round.state.radius===0 && round.state.stage===7);
  assert.equal(round.state.phase,'closing');
  until(round,()=>round.state.phase==='ended');
  assert.equal(round.state.winner,'empate');
  assert.equal(round.state.ending,'cierre');
});

test('brooks block movement and the measured bridge channel reaches the north bank', () => {
  const world=villalarWorld();
  const approach=new Vector3(bridge[0],0,-bridge[1]+24);
  world.move(approach,0,-48);
  assert.ok(approach.z<-bridge[1]-23);
  const east=1180,north=lineAt(molinos,east,0)!;
  const water=new Vector3(east,0,-north+20);
  world.move(water,0,-40,.4);
  assert.ok(water.z>-north+5);
  assert.ok(world.canOccupy({x:letterStart[0],y:0,z:-letterStart[1]},1.8));
});
