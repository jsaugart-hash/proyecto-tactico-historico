import { bridge, exits, hornija, mapSize, molinos, routes, starts, village, type Point, type Team } from '../../shared/data/villalar.ts';
import type { VillalarState } from '../../shared/schema/villalar.ts';
import { fabric } from './terrain.ts';

export function drawAtlas(canvas:HTMLCanvasElement, state:VillalarState|undefined, ownId?:string) {
  const ctx=canvas.getContext('2d')!;
  const {width,height}=canvas;
  const inset=26;
  const scale=Math.min((width-2*inset)/mapSize[0],(height-2*inset)/mapSize[1]);
  const offset=(width-mapSize[0]*scale)/2;
  const screen=([x,north]:Point):[number,number]=>[offset+x*scale,height-inset-north*scale];
  ctx.fillStyle='#ded1b1';
  ctx.fillRect(0,0,width,height);
  ctx.strokeStyle='#594d4033';
  ctx.lineWidth=1;
  for(let east=0;east<=mapSize[0];east+=250) path([[east,0],[east,mapSize[1]]]);
  for(let north=0;north<=mapSize[1];north+=250) path([[0,north],[mapSize[0],north]]);
  function path(points:readonly Point[]) {
    ctx.beginPath();
    points.forEach((point,i)=>{
      const [x,y]=screen(point);
      if(i) ctx.lineTo(x,y);
      else ctx.moveTo(x,y);
    });
    ctx.stroke();
  }
  ctx.strokeStyle='#577b80';ctx.lineWidth=3.5;
  path(hornija);path(molinos);
  ctx.fillStyle='#88715d';
  for (const point of village) {
    const [x,y]=screen(point);
    ctx.fillRect(x-2,y-2,4,4);
  }
  for(const team of Object.keys(routes) as Team[]) {
    ctx.strokeStyle=team==='comuneros' ? '#841f3a' : '#2b5975';
    ctx.lineWidth=1.5;
    for(const [index,trail] of routes[team].entries()) {
      ctx.setLineDash(index ? [3,4] : []);
      path(trail);
    }
    ctx.setLineDash([]);
    dot(starts[team],ctx.strokeStyle,4);
  }
  function dot(point:Point,color:string,radius:number) {
    const [x,y]=screen(point);
    ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  function label(text:string,point:Point,xOffset=8,yOffset=0) {
    const [x,y]=screen(point);
    ctx.fillStyle='#352b22';ctx.font='15px Georgia';ctx.fillText(text,x+xOffset,y+yOffset);
  }
  for(const [key,point] of Object.entries(exits)) {
    const [x,y]=screen(point);
    ctx.fillStyle=state?.destination===key?'#886023':'#705741';
    ctx.fillRect(x-4,y-4,8,8);
  }
  label('A',exits.A,-13,-9);
  label('B',exits.B,8,-9);
  label('Puente',bridge,8,7);
  label('Villalar',[865,660],-20,20);
  label('N',[1875,2820],0,0);
  const target=exits[state?.destination as keyof typeof exits];
  if(target && state && state.phase==='closing') {
    const [x,y]=screen(target);
    for(const [radius,color,dash] of [[state.radius,'#875437',[]],[state.nextRadius,'#6e784d',[5,4]]] as const) {
      if(!radius) continue;
      ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([...dash]);
      ctx.beginPath();ctx.arc(x,y,radius*scale,0,Math.PI*2);ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  if(state?.letterStatus==='ground' && state.letter) dot([state.letter.x,-state.letter.z],'#563c21',4);
  for (const [id,actor] of state?.entities??[]) {
    if(actor.alive) {
      if(id===ownId) dot([actor.x,-actor.z],'#30281d',6);
      dot([actor.x,-actor.z],fabric[actor.team as Team],id===ownId ? 4 : 3);
    }
  }
}
