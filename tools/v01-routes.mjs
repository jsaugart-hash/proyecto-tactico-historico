import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import RAPIER from '@dimforge/rapier3d-compat';
import { loadVillalar } from '../server/physics/villalar.ts';
import { STANCES, TICK_MS } from '../shared/schema/plaza.ts';
import { moveActor } from '../shared/data/plaza-motion.ts';
import * as map from '../shared/data/villalar.ts';
import { radii } from '../server/missions/villalar.ts';

await RAPIER.init();
const physics=loadVillalar();
const speed=STANCES[0].speed;
const stride=speed*TICK_MS/1000;
const nominal={
  comuneros:[748,349,729],
  realistas:[733,345,701],
};
const routeResults={};

function measure(initial,path) {
  let pose=initial, steps=0, distance=0, bridgeTicks=0, stalledTicks=0;
  for(const end of path.slice(1)) {
    const target=map.planar(end);
    let unchanged=0;
    while(Math.hypot(target.x-pose.x,target.z-pose.z)>1e-5) {
      const dx=target.x-pose.x,dz=target.z-pose.z;
      const scale=Math.max(stride,Math.hypot(dx,dz));
      const next=moveActor(physics.world,pose,{seq:++steps,x:dx/scale,z:dz/scale,stance:0});
      const travelled=Math.hypot(next.x-pose.x,next.z-pose.z);
      distance+=travelled;
      const atBridge=Math.abs(next.z+map.bridge[1])<=10 && Math.abs(next.x-map.bridge[0])<6;
      if(atBridge) {
        bridgeTicks++;
        if(travelled<1e-5) stalledTicks++;
      }
      unchanged=travelled<1e-5 ? unchanged+1:0;
      assert.ok(unchanged<8 && steps<30000,`Ruta bloqueada en ${next.x},${-next.z} camino de ${end.join(',')}`);
      pose=next;
    }
  }
  return {pose,distance,seconds:steps*TICK_MS/1000,bridgeSeconds:bridgeTicks*TICK_MS/1000,waitSeconds:stalledTicks*TICK_MS/1000};
}
for(const team of map.teams) {
  let pose={...map.planar(map.starts[team]),rotY:0,moving:false,stance:0};
  const legs=map.routes[team].map((path,index)=>{
    const result=measure(pose,path);
    pose=result.pose;
    return {path,...result,designMetres:nominal[team][index],deltaSeconds:result.seconds-nominal[team][index]/speed};
  });
  const alternate=measure(pose,[map.exits.A,map.exits.B]);
  routeResults[team]={legs,alternate,totalA:legs.reduce((s,l)=>s+l.seconds,0),totalB:legs.reduce((s,l)=>s+l.seconds,0)+alternate.seconds};
}

// A static traversal graph measures how far a player inside one ring must move
// to reach any traversable node in the next. Add gates so that the 50 m grid
// can find the narrow crossings rather than drawing a chord across the water.
const block = [...map.waterBlocks,...map.buildings,...map.covers].map(item=>({
  minX:item.east-item.width/2-.265,maxX:item.east+item.width/2+.265,
  minY:item.north-item.depth/2-.265,maxY:item.north+item.depth/2+.265,
}));
function clear(a,b) {
  const x=b[0]-a[0],y=b[1]-a[1];
  for(const box of block) {
    if(Math.max(a[0],b[0])<box.minX || Math.min(a[0],b[0])>box.maxX ||
      Math.max(a[1],b[1])<box.minY || Math.min(a[1],b[1])>box.maxY) continue;
    const dx=x || 1e-10, dy=y || 1e-10;
    const u=(box.minX-a[0])/dx, v=(box.maxX-a[0])/dx;
    const p=(box.minY-a[1])/dy, q=(box.maxY-a[1])/dy;
    if(Math.max(0,Math.min(u,v),Math.min(p,q))<=Math.min(1,Math.max(u,v),Math.max(p,q))) return false;
  }
  return true;
}
const grid=50,nodes=[],keyed=new Map();
const add=(x,y)=>{
  const point=[x,y];
  if(!clear(point,point)) return;
  const key=x+','+y;
  if(!keyed.has(key)) keyed.set(key,nodes.push(point)-1);
};
for(let x=25;x<2000;x+=grid) for(let north=25;north<3000;north+=grid) add(x,north);
for (const [x,y] of [map.bridge,...Object.values(map.exits)]) add(x,y);
for (const d of [-48,-18,18,48]) add(map.bridge[0],map.bridge[1]+d);
for (const north of map.fords) {
  const x=map.lineAt(map.hornija,north,1);
  for(const offset of [-42,-18,0,18,42]) add(x+offset,north);
}
const graph=nodes.map(()=>[]);
for(let a=0;a<nodes.length;a++) {
  for(let b=a+1;b<nodes.length;b++) {
    const length=Math.hypot(nodes[a][0]-nodes[b][0],nodes[a][1]-nodes[b][1]);
    if(length<=78 && clear(nodes[a],nodes[b])) {
      graph[a].push([b,length]);
      graph[b].push([a,length]);
    }
  }
}
function margins(center) {
  const range=nodes.map(node=>Math.hypot(node[0]-center[0],node[1]-center[1]));
  return radii.map((radius,level)=>{
    if(radius===0) return {radius,worstMetres:0,marginSeconds:15};
    const distances=range.map(value=>value<=radius ? 0 : Infinity);
    const visited=new Uint8Array(nodes.length);
    for(let i=0;i<nodes.length;i++) {
      let best=-1, cost=Infinity;
      for(let j=0;j<nodes.length;j++) if(!visited[j]&&distances[j]<cost) { best=j;cost=distances[j]; }
      if(best<0) break;
      visited[best]=1;
      for(const [next,length] of graph[best]) distances[next]=Math.min(distances[next],cost+length);
    }
    const previous=radii[level-1]??3200;
    const valid=distances.filter((_,index)=>range[index]<=previous);
    const max=Math.max(...valid);
    assert.ok(Number.isFinite(max),`El anillo de ${radius} m tiene puntos inaccesibles`);
    return {radius,worstMetres:max,marginSeconds:Math.ceil(1.25*max/speed+22)};
  });
}
const safety={A:margins(map.exits.A),B:margins(map.exits.B)};
const warnings=safety.A.map((item,index)=>Math.max(item.marginSeconds,safety.B[index].marginSeconds));
assert.deepEqual(warnings,[...map.closureWarnings]);
const result={speed,mapSize:map.mapSize,routeResults,safety,warnings,grid,
  data:{hornija:map.hornija,molinos:map.molinos,bridge:map.bridge,village:map.village,exits:map.exits,fords:map.fords}};
physics.dispose();
await mkdir('docs/evidence/V01',{recursive:true});
await writeFile('docs/evidence/V01/recorridos.json',JSON.stringify(result,null,2)+'\n');
console.log(warnings,routeResults);
