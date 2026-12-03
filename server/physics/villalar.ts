import RAPIER from '@dimforge/rapier3d-compat';
import { buildings, covers, waterBlocks, villalarWorld } from '../../shared/data/villalar.ts';
import { ACTOR_RADIUS } from '../../shared/data/plaza-collision.ts';
import { STANCES } from '../../shared/schema/plaza.ts';

export function loadVillalar() {
  const physics = new RAPIER.World({x:0,y:0,z:0});
  const LAND = 0x00010001, WATER = 0x00020002, MOVE = 0x00030003;
  for (const [solids, group] of [[buildings,LAND],[covers,LAND],[waterBlocks,WATER]] as const) {
    for (const item of solids) {
      physics.createCollider(RAPIER.ColliderDesc.cuboid(item.width/2,item.height/2,item.depth/2)
        .setTranslation(item.east,item.height/2,-item.north).setCollisionGroups(group));
    }
  }
  physics.step();
  const shapes = new Map<number,RAPIER.Cylinder>(STANCES.map(({height}) =>
    [height-.01,new RAPIER.Cylinder((height-.01)/2,ACTOR_RADIUS)]));
  const rotation = {x:0,y:0,z:0,w:1};
  const ray = new RAPIER.Ray({x:0,y:0,z:0},{x:0,y:0,z:0});
  return {
    world:villalarWorld((x,y,z,height) =>
      physics.intersectionWithShape({x,y:y+height/2,z},rotation,shapes.get(height)!,undefined,MOVE)!==null),
    obstructed(x:number,y:number,z:number,dx:number,dy:number,dz:number) {
      Object.assign(ray.origin,{x,y,z});
      Object.assign(ray.dir,{x:dx,y:dy,z:dz});
      return physics.castRay(ray,.9999,true,undefined,LAND)!==null;
    },
    dispose:()=>physics.free(),
  };
}
