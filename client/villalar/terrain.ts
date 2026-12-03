import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial,
  Object3D, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Sprite, SpriteMaterial, Vector3, type Scene,
} from 'three';
import {
  bridge, buildings, covers, exits, fords, hornija, letterStart, lineAt, mapSize, molinos, posts, routes, starts,
  type Point, type Team,
} from '../../shared/data/villalar.ts';

export const fabric = { comuneros:'#a65364', realistas:'#8bb6ce' };
export const ink = { comuneros:'#98455a', realistas:'#739fb9' };

function random(seed:number) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)|0;
    return (seed>>>0)/4294967296;
  };
}

function grain(color:string, repeatX:number, repeatY:number, seed:number) {
  const tile=document.createElement('canvas');
  tile.width=tile.height=256;
  const ctx=tile.getContext('2d')!;
  const rng=random(seed);
  ctx.fillStyle=color;
  ctx.fillRect(0,0,256,256);
  for (let i=0;i<6200;i++) {
    const light=rng();
    ctx.fillStyle=light<.51 ? `rgba(18,19,10,${.05+rng()*.16})` : `rgba(220,190,126,${.05+rng()*.16})`;
    ctx.fillRect(rng()*256,rng()*256,.5+rng()*4,.5+rng()*3);
  }
  const texture=new CanvasTexture(tile);
  texture.wrapS=texture.wrapT=RepeatWrapping;
  texture.repeat.set(repeatX,repeatY);
  texture.colorSpace=SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

function strip(points: readonly Point[], halfWidth:number, height:number, material:MeshLambertMaterial) {
  const vertices:number[]=[];
  const uv:number[]=[];
  let distance=0;
  for (const [i,point] of points.entries()) {
    const before=points[Math.max(0,i-1)], after=points[Math.min(points.length-1,i+1)];
    const dx=after[0]-before[0], dz=after[1]-before[1];
    const length=Math.hypot(dx,dz);
    for(const side of [-1,1]) {
      vertices.push(point[0]+side*dz/length*halfWidth,height,-point[1]+side*dx/length*halfWidth);
      uv.push((side+1)/2,distance/4);
    }
    const next=points[i+1];
    if(next) distance+=Math.hypot(next[0]-point[0],next[1]-point[1]);
  }
  const indices=[];
  for(let i=0;i<points.length-1;i++) indices.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new Mesh(geometry,material);
}

export function marker(scene:Scene, label:string, color:string, [east,north]:Point, size=1) {
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=70;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#21231e';
  ctx.beginPath();ctx.roundRect(2,5,316,60,8);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle='#f0e2c6';
  ctx.font='25px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(label,160,36);
  const texture=new CanvasTexture(canvas);
  texture.colorSpace=SRGBColorSpace;
  const caption=new Sprite(new SpriteMaterial({map:texture,depthTest:false}));
  caption.scale.set(3.08*size,.67*size,1);
  caption.position.y=2.38*size;
  const pole=new Mesh(new CylinderGeometry(.027,.039,1.8*size,5),new MeshLambertMaterial({color:0x73563b}));
  pole.position.y=.9*size;
  const pennant=new Mesh(new PlaneGeometry(.66*size,.39*size),new MeshBasicMaterial({color,side:DoubleSide}));
  pennant.position.set(.35*size,1.62*size,0);
  pennant.rotation.y=.35;
  const root=new Group();
  root.position.set(east,0,-north);
  root.add(pole,pennant,caption);
  scene.add(root);
  return root;
}

function box(scene:Scene, point:Point, width:number, depth:number, height:number, color:number) {
  const object=new Mesh(new BoxGeometry(width,height,depth),new MeshLambertMaterial({color}));
  object.position.set(point[0],height/2,-point[1]);
  scene.add(object);
  return object;
}

export function landscape(scene:Scene) {
  const carpet=new Mesh(new PlaneGeometry(...mapSize),new MeshLambertMaterial({map:grain('#74704b',160,240,1521)}));
  carpet.rotation.x=-Math.PI/2; carpet.position.set(mapSize[0]/2,-.025,-mapSize[1]/2);
  scene.add(carpet);

  const wet=new MeshLambertMaterial({color:0x687d7f,map:grain('#c2b9a2',1,1,13),side:DoubleSide});
  const riverEdge=new MeshLambertMaterial({color:0x756951,side:DoubleSide});
  for (const [points,width] of [[hornija,7],[molinos,6]] as const) {
    scene.add(strip(points,width+2.3,-.008,riverEdge),strip(points,width,.003,wet));
  }
  const trail=new MeshLambertMaterial({map:grain('#95836b',1,1,11),side:DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
  for (const team of Object.keys(routes) as Team[]) {
    for (const path of routes[team]) scene.add(strip(path,1.85,.012,trail));
  }
  scene.add(strip([exits.A,exits.B],1.6,.01,trail));
  scene.add(strip([[875,690],[910,865],[985,1160],letterStart],2.65,.011,trail));
  for (const north of fords) {
    const east=lineAt(hornija,north,1)!;
    scene.add(strip([[east-14,north],[east+14,north]],4.7,.032,trail));
    marker(scene,'Vado', '#b69e6e',[east-9,north]);
  }

  for (const item of buildings) {
    box(scene,[item.east,item.north],item.width,item.depth,item.height,0x92745c);
    const roof=new Mesh(new ConeGeometry(item.width*.72,3,4),new MeshLambertMaterial({color:0x624835}));
    roof.position.set(item.east,item.height,-item.north);
    roof.rotation.y=Math.PI/4;
    scene.add(roof);
  }
  for (const item of covers) {
    box(scene,[item.east,item.north],item.width,item.depth,item.height,0x6d6959);
    const long=item.width>item.depth;
    const length=long?item.width:item.depth;
    for(let i=0;i<length/1.35;i++) {
      const along=i*1.35-length/2+.63;
      const stone=new Mesh(new BoxGeometry(long?1.24:item.width-.18,.13,long?item.depth-.18:1.24),
        new MeshLambertMaterial({color:i%3===0?0x9e9277:0x8c8671}));
      stone.position.set(item.east+(long?along:0),item.height-.055,-item.north+(long?0:along));
      scene.add(stone);
    }
  }

  const deck=box(scene,bridge,11.8,20,.14,0x7d6a53);
  deck.position.y=-.018;
  for (const side of [-1,1]) {
    const parapet=box(scene,[bridge[0]+side*6.4,bridge[1]],.65,20,1.05,0x8b8274);
    parapet.position.y=.49;
  }
  marker(scene,'Puente del Fierro','#b1a58d',[1139,2050],1.22);
  marker(scene,'Acceso a Villalar','#b1a58d',[865,745],1.45);
  marker(scene,'Cierre A','#d3ac69',exits.A,1.16);
  marker(scene,'Cierre B','#d3ac69',exits.B,1.16);
  for (const team of Object.keys(starts) as Team[]) marker(scene,'Salida',ink[team],starts[team]);

  const rng=random(1521);
  const vegetationAnchors=[letterStart,[780,1275],[1300,1390],...Object.values(starts),...Object.values(posts),
    bridge,exits.A,exits.B,[1130,1910],[1180,2150],[865,745]] as Point[];
  const tuft=new InstancedMesh(new ConeGeometry(.18,.48,4),new MeshLambertMaterial({color:0xffffff}),vegetationAnchors.length*165);
  const shade=new Color();
  const placement=new Object3D();
  let i=0;
  for (const [east,north] of vegetationAnchors) {
    for (let sample=0;sample<165;sample++) {
      const dx=(rng()-.5)*68,dz=(rng()-.5)*68;
      if (Math.hypot(dx,dz)<2.4) continue;
      const scale=.35+rng()*1.34;
      placement.position.set(east+dx,scale*.19,-north+dz);
      placement.scale.set(scale,scale,scale);
      placement.rotation.set(0,rng()*Math.PI,0);
      placement.updateMatrix();
      tuft.setMatrixAt(i,placement.matrix);
      tuft.setColorAt(i++,shade.setHSL(.127+rng()*.05,.25+rng()*.14,.25+rng()*.15));
    }
  }
  tuft.count=i;
  scene.add(tuft);

  const puddle=new MeshLambertMaterial({color:0x918b75,side:DoubleSide});
  for (const [x,n] of [letterStart,bridge,...Object.values(posts)]) {
    // Uneven puddles beside the routes, laid flat on the prototype soil.
    scene.add(strip([[x-3.2,n+2.1],[x-3.8,n+4.7],[x-3.4,n+6]],.62,.023,puddle));
  }
}

export function teamAppearance(model:Object3D,team:Team) {
  // The original arms and body remain skinned. The royalist mantle rides the same spine bone.
  model.traverse(object=>{
    if (!(object instanceof Mesh) || Array.isArray(object.material)) return;
    if (object.material.name.includes('Lana del Viajero')) {
      if (team==='realistas') object.visible=false;
      else {
        const wool=(object.material as MeshStandardMaterial).clone();
        wool.map=null;
        wool.color.set(fabric.comuneros);
        object.material=wool;
      }
    }
  });
  if (team==='comuneros') return;
  const spine=model.getObjectByName('Spine');
  if (!spine) throw new Error('El rig de Villalar carece de Spine');
  model.updateMatrixWorld(true);
  const rings=[
    {width:.088,depth:.078,y:1.495},
    {width:.205,depth:.125,y:1.426},
    {width:.346,depth:.213,y:1.344},
  ];
  const vertices:number[]=[], indices:number[]=[];
  for(const [row,ring] of rings.entries()) {
    for(let i=0;i<32;i++) {
      const angle=Math.PI*2*i/32;
      const side=Math.abs(Math.cos(angle));
      const position=new Vector3(ring.width*Math.cos(angle),ring.y+row*.051*side*side,-.018+ring.depth*Math.sin(angle));
      spine.worldToLocal(position);
      vertices.push(...position);
      if(row<rings.length-1) {
        const a=row*32+i,b=row*32+(i+1)%32;
        indices.push(a,b,a+32,b,b+32,a+32);
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mantle=new Mesh(geometry,new MeshLambertMaterial({color:fabric.realistas,side:DoubleSide}));
  mantle.name='Manto realista';
  spine.add(mantle);
}
