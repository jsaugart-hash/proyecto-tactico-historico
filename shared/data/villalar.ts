import { Box3, Vector3 } from 'three';
import { SampleCollision } from './plaza-collision.ts';

export type Point = readonly [east: number, north: number];
export type Team = 'comuneros' | 'realistas';
export type Destination = 'A' | 'B';
export const teams = ['comuneros', 'realistas'] as const;
export const teamLabels = { comuneros: 'Comuneros', realistas: 'Realistas' };
export const mapSize: Point = [2000, 3000];
export const letterStart: Point = [1150, 1430];
export const closureWarnings = [319, 306, 323, 139, 130, 47, 15] as const;
export const bridge: Point = [1150, 2050];
export const exits = { A: [1150, 2250], B: [1195, 2250] } as const;
export const bend: Point = [1150, 1900];
export const starts = { comuneros: [480, 1100], realistas: [1810, 1110] } as const;
export const posts = { comuneros: [880, 1630], realistas: [1400, 1650] } as const;
export const routes: Record<Team, readonly (readonly Point[])[]> = {
  comuneros: [[starts.comuneros, [780, 1275], letterStart], [letterStart, [995, 1490], posts.comuneros],
    [posts.comuneros, bend, bridge, exits.A]],
  realistas: [[starts.realistas, letterStart], [letterStart, [1310, 1510], posts.realistas],
    [posts.realistas, bend, bridge, exits.A]],
};

export const hornija: Point[] = [[300,0],[250,700],[350,1400],[240,2100],[290,2600],[220,3000]];
export const molinos: Point[] = [[240,2100],[600,2130],bridge,[1500,2100],[2000,1980]];
export const fords = [450, 2450] as const;
export const village: Point[] = [[775,699],[836,724],[936,718],[855,645],[906,662]];

export type Footprint = { east: number; north: number; width: number; depth: number; height: number };
export const buildings: Footprint[] = village.map(([east,north], index) =>
  ({ east, north, width: 23 + index * 2, depth: 16, height: 5 + index % 2 }));
export const covers: Footprint[] = [
  {east:1133,north:1434,width:18,depth:2.6,height:1.16},
  {east:1167,north:1443,width:16,depth:2.6,height:1.15},
  {east:868,north:1637,width:14,depth:2.4,height:1.10},
  {east:1411,north:1657,width:2.4,depth:16,height:1.10},
  {east:1134,north:2242,width:11,depth:2,height:1.05},
  {east:1211,north:2249,width:2,depth:16,height:1.10},
  {east:1138,north:2032,width:2.6,depth:10,height:1.05},
  {east:1162,north:2068,width:2.6,depth:10,height:1.05},
];

export function planar(point: Point) {
  return {x:point[0], y:0, z:-point[1]};
}
export function lineAt(points: readonly Point[], value: number, axis: 0 | 1) {
  for (let i=1;i<points.length;i++) {
    const a=points[i-1], b=points[i];
    if (value >= a[axis] && value <= b[axis]) {
      const t=(value-a[axis])/(b[axis]-a[axis]);
      return a[1-axis] + t*(b[1-axis]-a[1-axis]);
    }
  }
  return undefined;
}

function banks(points: Point[], axis: 0 | 1, halfWidth: number, crossings: readonly number[]) {
  const edges = new Set(points.map(p => p[axis]));
  for (const center of crossings) {
    edges.add(center-6);
    edges.add(center+6);
  }
  const ends = [...edges].sort((a,b)=>a-b);
  const blocks: Footprint[] = [];
  for (let i=1;i<ends.length;i++) {
    const start=ends[i-1], end=ends[i], count=Math.ceil((end-start)/6);
    if (crossings.some(c => Math.abs((start+end)/2-c)<6)) continue;
    for (let part=0;part<count;part++) {
      const lo=start+(end-start)*part/count, hi=start+(end-start)*(part+1)/count;
      const sideA=lineAt(points,lo,axis)!, sideB=lineAt(points,hi,axis)!;
      const length=hi-lo, breadth=halfWidth*2+Math.abs(sideB-sideA);
      const along=(lo+hi)/2, across=(sideA+sideB)/2;
      blocks.push(axis===0
        ? {east:along,north:across,width:length,depth:breadth,height:.16}
        : {east:across,north:along,width:breadth,depth:length,height:.16});
    }
  }
  return blocks;
}

export const waterBlocks = [...banks(hornija,1,7,fords), ...banks(molinos,0,6,[bridge[0]])];

export function colliderBox({east,north,width,depth,height}: Footprint) {
  return new Box3(new Vector3(east-width/2,0,-north-depth/2),
    new Vector3(east+width/2,height,-north+depth/2));
}

export function villalarWorld(intersects?: (x:number,y:number,z:number,height:number)=>boolean) {
  const floor = new Box3(new Vector3(0,-1,-mapSize[1]), new Vector3(mapSize[0],0,0));
  return new SampleCollision([
    { type:'Floor', box:floor },
    ...[...buildings,...covers,...waterBlocks].map(item => ({type:'Block' as const,box:colliderBox(item)})),
  ],intersects);
}
