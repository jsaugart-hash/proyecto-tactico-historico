import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EquirectangularReflectionMapping, PCFShadowMap, MeshLambertMaterial, MeshStandardMaterial } from 'three';
import './style.css';
import {
  AgXToneMapping, AmbientLight, DirectionalLight, Group, Mesh, MeshBasicMaterial, RingGeometry,
  Scene, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { exits, letterStart, posts, teamLabels, teams, type Point, type Team } from '../../shared/data/villalar.ts';
import { STANCES, TICK_MS, type Pose, type Stance } from '../../shared/schema/plaza.ts';
import { type Command } from '../../shared/schema/villalar.ts';
import { TacticalCamera } from '../engine/camera.ts';
import { createCharacterFactory } from '../engine/characters.ts';
import { bindControls } from '../ui/controls.ts';
import { drawAtlas } from './atlas.ts';
import { fabric, landscape, marker } from './terrain.ts';
import { enterMission, missionSettings, type MissionConnection } from './network.ts';

type Character = ReturnType<ReturnType<typeof createCharacterFactory>>;
type MissionDebug = {
  snapshot:()=>object; course:(point:Point|null)=>void; foliageCutaway:(enabled:boolean)=>void;
};
declare global { interface Window { v01?: MissionDebug } }

const shell = `
  <div id="v-scene" aria-label="Campo de Villalar en tres dimensiones"></div>
  <header class="v-title">
    <a class="v-return" href="./">← Escenarios</a>
    <h1>Villalar<span>, 1521</span></h1>
    <p>El correo extraviado</p>
  </header>
  <aside class="v-atlas" id="v-atlas" aria-label="Mapa de misión">
    <div><h2>Mapa de misión</h2><button id="v-map-toggle" aria-expanded="true" aria-controls="v-atlas-canvas">Ocultar</button></div>
    <canvas id="v-atlas-canvas" width="270" height="340" aria-label="Rutas, carta, puente y cierres A y B"></canvas>
  </aside>
  <section class="v-dispatch" aria-label="Estado de la misión">
    <p id="v-side"></p>
    <h2 id="v-phase">Reunión de bandos</h2>
    <p id="v-notice" role="status">Cargando el terreno…</p>
    <p id="v-timer" hidden></p>
    <div id="v-vitals" hidden>
      <label>Salud <meter id="v-health" min="0" max="100" value="100"></meter> <span id="v-health-value">100</span></label>
      <label>Resistencia <meter id="v-stamina" min="0" max="100" value="100"></meter> <span id="v-stamina-value">100</span></label>
    </div>
    <div id="v-choose" hidden><span>Elige el cierre</span><button data-action="A">A</button><button data-action="B">B</button></div>
    <a id="v-restart" href="?scenario=villalar" hidden>Volver a la entrada</a>
  </section>
  <section class="v-lobby" id="v-lobby" aria-label="Elegir bando">
    <h2>Elige bando</h2>
    <p>Recoge la carta y llévala a tu enlace. Los dos bandos acabarán en el mismo cierre.</p>
    <div>
      <button data-team="comuneros" disabled><i></i>Comuneros</button>
      <button data-team="realistas" disabled><i></i>Realistas</button>
    </div>
    <output id="v-join-status" role="status"></output>
  </section>
  <div class="touch-pad" id="v-stick" aria-label="Joystick" hidden><span class="touch-thumb"></span></div>
  <nav class="v-controls" id="v-controls" hidden aria-label="Controles">
    <span class="v-keys">WASD / flechas</span>
    <div aria-label="Postura">
      <button data-stance="0" aria-pressed="true" title="1">De pie</button>
      <button data-stance="1" aria-pressed="false" title="2">Agachado</button>
      <button data-stance="2" aria-pressed="false" title="3">Tumbado</button>
    </div>
    <div aria-label="Interacciones">
      <button id="v-interact" data-action="interact" title="F">Carta</button>
      <button data-action="recover" title="H" disabled>Cura</button>
      <button data-action="challenge" title="Espacio">Encuentro</button>
    </div>
    <div aria-label="Cámara">
      <button id="v-turn" type="button" aria-label="Girar cámara">↻</button>
      <button id="v-zoom-in" type="button" aria-label="Acercar cámara">+</button>
      <button id="v-zoom-out" type="button" aria-label="Alejar cámara">−</button>
    </div>
  </nav>`;

export async function mountVillalar() {
  const view=document.querySelector<HTMLElement>('#viewer')!;
  view.classList.add('v-view');
  view.innerHTML=shell;
  document.title='Villalar, 1521 · El correo extraviado';
  const at=<T extends HTMLElement=HTMLElement>(id:string)=>view.querySelector<T>('#'+id)!;
  const viewport=at('v-scene'), canvas=at<HTMLCanvasElement>('v-atlas-canvas');
  const notice=at('v-notice'), teamStatus=at('v-join-status');
  const teamButtons=Array.from(view.querySelectorAll<HTMLButtonElement>('[data-team]'));
  const stanceButtons=Array.from(view.querySelectorAll<HTMLButtonElement>('[data-stance]'));
  const actionButtons=Array.from(view.querySelectorAll<HTMLButtonElement>('[data-action]'));
  drawAtlas(canvas,undefined);

  const drawing=document.createElement('canvas');
  const gl=drawing.getContext('webgl2',{antialias:true,powerPreference:'high-performance'});
  if(!gl) {
    notice.textContent='Villalar necesita un navegador con WebGL 2';
    return;
  }
  const renderer=new WebGLRenderer({canvas:drawing,context:gl,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.35));
  renderer.toneMapping=AgXToneMapping;
  renderer.toneMappingExposure=.92;
  renderer.setClearColor(0x413f33);
  viewport.appendChild(renderer.domElement);
  const scene=new Scene(), camera=new TacticalCamera();
  const focus=new Vector3(letterStart[0],.4,-letterStart[1]);
  camera.setView(focus.toArray(),23,.38,.76,false);
  const light=new DirectionalLight(0xfff0db,2.1);
  light.position.set(1126,26,-2031);
  light.target.position.set(1150,0,-2050);
  scene.add(light.target);
  Object.assign(light.shadow.camera,{left:-30,right:30,top:30,bottom:-30,near:.1,far:100});
  light.shadow.mapSize.set(2048,2048);
  light.shadow.normalBias=.018;
  light.shadow.radius=2.5;
  light.castShadow=true;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=PCFShadowMap;
  const skyFill=new AmbientLight(0xc3cfda,.37);
  scene.add(light,skyFill);
  landscape(scene);
  const edge=new Mesh(new RingGeometry(.998,1,160),new MeshBasicMaterial({color:0xb1774b,transparent:true,opacity:.8,depthWrite:false}));
  edge.rotation.x=-Math.PI/2;
  edge.visible=false;
  scene.add(edge);

  function resize() {
    renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);
    camera.setAspect(viewport.clientWidth/Math.max(1,viewport.clientHeight));
  }
  window.addEventListener('resize',resize);
  resize();
  camera.update(focus,0);
  renderer.render(scene,camera.camera);

  const [settings,models,sector,sky]=await Promise.all([
    missionSettings(),
    Promise.all(teams.map(team=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      .loadAsync(import.meta.env.BASE_URL+'assets/villalar/'+team+'.glb'))),
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL+'assets/villalar/puente.glb'),
    new HDRLoader().loadAsync(import.meta.env.BASE_URL+'assets/e01a/oficios-soft.hdr'),
  ]).catch(error=>{
    notice.textContent=error instanceof Error ? error.message : 'Villalar no pudo iniciarse';
    throw error;
  });
  sky.mapping=EquirectangularReflectionMapping;
  scene.environment=sky;
  scene.environmentIntensity=.37;
  sector.scene.position.set(1150,0,-2050);
  // The scanned ground colour already contains the variation across the field.
  // Reserve per-pixel environment sampling for water, timber, cloth and stone.
  const willowLods:Mesh[]=[];
  const diffuseMaterials=new Map<MeshStandardMaterial,MeshLambertMaterial>();
  sector.scene.traverse(part=>{
    if (!(part instanceof Mesh)) return;
    if(part.name.startsWith('Sauce_LOD'))willowLods.push(part);
    if (/^(Juncales|Espigas|Espadañas|Follaje|Ramas|Sargas)/.test(part.name)
        && part.material instanceof MeshStandardMaterial) {
      const original=part.material;
      let diffuse=diffuseMaterials.get(original);
      if (!diffuse) {
        diffuse=new MeshLambertMaterial({color:original.color,map:original.map,side:original.side});
        diffuseMaterials.set(original,diffuse);
      }
      part.material=diffuse;
    }
    part.receiveShadow=!/^(Juncales|Espigas|Espadañas|Follaje|Ramas)/.test(part.name);
    part.castShadow=!/^(Orillas|Molinos|Calzada)/.test(part.name);
  });
  // Cut only foreground leaves around the already-authorized local avatar.
  let foliageCutawayEnabled=true;
  const foliageFocus={value:new Vector3(1e8,1e8,1e8)};
  for(const mesh of willowLods){
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    mesh.material=materials.map(source=>{
      const material=source.clone();
      material.onBeforeCompile=shader=>{
        shader.uniforms.localFoliageFocus=foliageFocus;
        shader.vertexShader='varying vec3 foliageWorld;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nfoliageWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
        shader.fragmentShader='uniform vec3 localFoliageFocus; varying vec3 foliageWorld;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          vec3 ray=normalize(localFoliageFocus-cameraPosition);
          vec3 relative=foliageWorld-localFoliageFocus;
          float along=dot(relative,ray);
          if(along<0.0 && length(relative-ray*along)<0.80)discard;`);
      };
      material.customProgramCacheKey=()=> 'villalar-local-foliage-v15';
      return material;
    });
    if(mesh.material.length===1)mesh.material=mesh.material[0];
  }
  scene.add(sector.scene);
  light.shadow.autoUpdate=false;
  light.shadow.needsUpdate=true;
  const factories=new Map(teams.map((team,index)=>{
    const model=models[index];
    return [team,createCharacterFactory(model.scene,model.animations)];
  }));
  for (const team of teams) marker(scene,`Enlace · ${teamLabels[team]}`,fabric[team],settings.posts[team]??posts[team],.91);
  const letter=marker(scene,'Carta','#d6ae6e',letterStart,.79);
  const actors=new Map<string,Character>();
  let mission: MissionConnection | undefined;
  let local: Character | undefined;
  let team:Team|undefined;
  let stance:Stance=0;
  let course:Point|null=null;
  let closed=false;
  let joining=false;
  let elapsed=0,frames=0;
  const current=new Vector3();
  const toggleMap=()=>{
    canvas.hidden=!canvas.hidden;
    at('v-map-toggle').setAttribute('aria-expanded',String(!canvas.hidden));
    at('v-map-toggle').textContent=canvas.hidden?'Mostrar':'Ocultar';
  };
  const readInput=bindControls(viewport,at('v-stick'),{
    turn:radians=>camera.yaw+=radians,
    zoom:factor=>camera.zoom(factor),
    cutaway:toggleMap,
  });

  function intent() {
    if (course && mission?.predicted) {
      const me=mission.predicted;
      const travel=STANCES[stance].speed*TICK_MS/1000;
      current.set((course[0]-me.x)/travel,0,(-course[1]-me.z)/travel).clampLength(0,1);
    } else {
      const axes=readInput();
      const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
      current.set(c*axes.horizontal-s*axes.vertical,0,-s*axes.horizontal-c*axes.vertical).clampLength(0,1);
    }
    return {x:current.x,z:current.z,stance};
  }

  async function join(which:Team) {
    if (joining || mission) return;
    joining=true;
    for (const button of teamButtons) button.disabled=true;
    teamStatus.textContent='Conectando…';
    try {
      mission=await enterMission(settings.roomId,which,intent,()=>{
        closed=true;
        notice.textContent='Conexión cerrada';
        at('v-restart').hidden=false;
      });
      team=which;
      local=factories.get(team)!(true);
      scene.add(local.root);
      at('v-lobby').hidden=true;
      at('v-controls').hidden=false;
      at('v-stick').hidden=false;
      at('v-vitals').hidden=false;
      at('v-side').textContent=teamLabels[team];
      at('v-side').style.color=fabric[team];
      const spawn=settings.starts[team];
      camera.setView([spawn[0],.4,-spawn[1]],16,.38,.76,true);
      focus.set(spawn[0],.4,-spawn[1]);
    } catch (error) {
      teamStatus.textContent=error instanceof Error ? error.message : 'No se pudo entrar';
      for (const button of teamButtons) button.disabled=false;
      joining=false;
    }
  }

  for (const button of teamButtons) {
    button.disabled=false;
    button.addEventListener('click',()=>void join(button.dataset.team as Team));
  }
  const action=(command:Command)=>mission?.action(command);
  for (const button of actionButtons) button.addEventListener('click',()=>action(button.dataset.action as Command));
  for (const button of stanceButtons) button.addEventListener('click',()=>stance=Number(button.dataset.stance) as Stance);
  at('v-map-toggle').addEventListener('click',toggleMap);
  at('v-turn').addEventListener('click',()=>camera.yaw+=Math.PI/8);
  at('v-zoom-in').addEventListener('click',()=>camera.zoom(.82));
  at('v-zoom-out').addEventListener('click',()=>camera.zoom(1.22));
  window.addEventListener('keydown',event=>{
    if(event.repeat || event.altKey || event.ctrlKey || event.metaKey || (event.code==='Space' && event.target instanceof HTMLButtonElement)) return;
    const commands:Record<string,Command>={KeyF:'interact',KeyH:'recover',Space:'challenge'};
    if(commands[event.code]) { event.preventDefault();action(commands[event.code]); }
    const index=['Digit1','Digit2','Digit3'].indexOf(event.code);
    if(index>=0) stance=index as Stance;
  });
  notice.textContent='Elige un bando para entrar';
  const present=new WeakSet<Group>();
  function show(actor:Character,pose:Pose,dt:number) {
    const position=actor.root.position;
    const displacement=present.has(actor.root)&&Math.hypot(pose.x-position.x,pose.z-position.z)>.003;
    present.add(actor.root);
    const southApproach=Math.abs(pose.x-1150)<16 && pose.z>-2052 && pose.z<-2016;
    actor.shadow.scale.set(southApproach ? .79 : 1,1,southApproach?(pose.stance===2?1.20:.92):1);
    position.set(pose.x,pose.y,pose.z);
    actor.root.rotation.y=pose.rotY;
    actor.showPosture(pose.stance,pose.moving||displacement);
    actor.advance(dt);
  }

  function updateHud() {
    if (!mission || closed) return;
    const state=mission.state;
    const you=state.entities.get(mission.id);
    if(!you) return;
    const phase=state.phase;
    at('v-phase').textContent=phase==='ended' ? state.notice : phase==='closing' ? `Cierre ${state.destination}` :
      phase==='search' ? 'El correo extraviado' : 'Reunión de bandos';
    notice.textContent=phase==='ended' ? (state.ending ? `Desenlace por ${state.ending}` : '') :
      !you.alive ? 'Has quedado fuera de la ronda' : you.carrying ? 'Llevas la carta. Entrégala en el enlace de tu bando.' : state.notice;
    at('v-restart').hidden=phase!=='ended';
    const deadline=phase==='lobby'?state.startAt:phase==='search'?(state.chooseBy||state.bellAt):state.nextAt;
    const timer=at('v-timer');
    timer.hidden=deadline<=state.tick || phase==='ended';
    const seconds=Math.max(0,Math.ceil((deadline-state.tick)*TICK_MS/1000));
    const time=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
    const label=phase==='lobby'?'Comienza en':phase==='closing'?'Próxima reducción':state.chooseBy?'Plazo de elección':'Toque de reunión';
    timer.textContent=`${label} · ${time}`;
    for (const [id,value] of [['v-health',you.health],['v-stamina',Math.ceil(you.resistance)]] as const) {
      at<HTMLMeterElement>(id).value=value;
      at(id+'-value').textContent=String(value);
    }
    const canPlay=you.alive&&['search','closing'].includes(phase);
    for(const button of actionButtons) {
      button.disabled=!canPlay || (button.dataset.action==='recover' && (!you.cure || you.health>=100));
    }
    at('v-choose').hidden=!canPlay || !state.chooseBy || state.firstDelivery!==team;
    at('v-interact').textContent=you.carrying?'Entregar':'Recoger';
    for(const button of stanceButtons) {
      button.disabled=!canPlay;
      button.setAttribute('aria-pressed',String(Number(button.dataset.stance)===you.stance));
    }
    drawAtlas(canvas,state,mission.id);
  }

  let previous=performance.now(), hudAt=0;
  function render(now:number) {
    requestAnimationFrame(render);
    const interval=Math.max(0,now-previous);
    previous=now;
    elapsed+=interval;
    frames++;
    const dt=Math.min(interval/1000,.13);
    if (mission) {
      const state=mission.state;
      const you=state.entities.get(mission.id);
      if (local && mission.predicted && you) {
        local.root.visible=you.alive;
        show(local,mission.predicted,dt);
        focus.copy(local.root.position);
      }
      const remotes=mission.remotePoses(now);
      for(const [id,actor] of actors) {
        if(remotes.some(remote=>remote.id===id)) continue;
        scene.remove(actor.root);
        actor.mixer.uncacheRoot(actor.body);
        actors.delete(id);
      }
      for(const remote of remotes) {
        let actor=actors.get(remote.id);
        if(!actor) {
          actor=factories.get(remote.team)!();
          actors.set(remote.id,actor);
          scene.add(actor.root);
        }
        show(actor,remote.pose,dt);
      }
      letter.visible=state.letterStatus==='ground' && Boolean(state.letter);
      if(letter.visible) letter.position.set(state.letter.x,0,state.letter.z);
      const center=exits[state.destination as keyof typeof exits];
      edge.visible=state.phase==='closing' && Boolean(center) && state.radius>0;
      if(edge.visible) {
        edge.scale.setScalar(state.radius);
        edge.position.set(center[0],.031,-center[1]);
      }
    }
    if(now-hudAt>150) {updateHud();hudAt=now;}
    const distance=Math.max(Math.abs(focus.x-1150),Math.abs(focus.z+2050));
    const skyBlend=Math.max(0,Math.min(1,(110-distance)/25));
    const sectorWasVisible=sector.scene.visible;
    sector.scene.visible=distance<190;
    // Rebuild static contact shadows when entering the sector after the lobby.
    if(sector.scene.visible && !sectorWasVisible)light.shadow.needsUpdate=true;
    scene.environmentIntensity=.29*skyBlend;
    const crossing=Math.max(0,Math.min(1,(32-distance)/12));
    skyFill.intensity=.31-.07*crossing;
    light.intensity=2.4-.30*skyBlend+.12*crossing;
    renderer.toneMappingExposure=1.13-.20*skyBlend;
    // Orthographic LOD: hysteresis prevents repeated swaps around the 14 m boundary.
    const nearLeaves=camera.span<13.7 ? true : camera.span>14.3 ? false : willowLods.find(m=>m.name.startsWith('Sauce_LOD0'))?.visible??false;
    for(const mesh of willowLods){
      const visible=mesh.name.startsWith(nearLeaves?'Sauce_LOD0':'Sauce_LOD1');
      if(mesh.visible!==visible){mesh.visible=visible;light.shadow.needsUpdate=true;}
    }
    if(foliageCutawayEnabled && local?.root.visible){foliageFocus.value.copy(local.root.position);foliageFocus.value.y+=.35;}
    else foliageFocus.value.set(1e8,1e8,1e8);
    camera.update(focus,dt);
    renderer.render(scene,camera.camera);
  }
  requestAnimationFrame(render);
  window.v01={
    course(point) {course=point;},
    foliageCutaway(enabled) {foliageCutawayEnabled=enabled;},
    snapshot() {
      const info=renderer.getContext();
      const gpu=info.getExtension('WEBGL_debug_renderer_info');
      return {id:mission?.id,state:mission?.state.toJSON(),camera:{yaw:camera.yaw,span:camera.span},
        foliageCutaway:{enabled:foliageCutawayEnabled,center:foliageFocus.value.toArray(),radius:.8},
        frame:frames,fps:frames*1000/Math.max(1,elapsed),
        drawCalls:renderer.info.render.calls, triangles:renderer.info.render.triangles,
        geometries:renderer.info.memory.geometries, textures:renderer.info.memory.textures,
        jsHeapBytes:(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize??null,
        gl:info.getParameter(info.VERSION),
        gpu:info.getParameter(gpu?.UNMASKED_RENDERER_WEBGL??info.RENDERER),
        local:local?.poseDiagnostics(),remotes:Object.fromEntries([...actors].map(([key,actor])=>[key,actor.poseDiagnostics()])),
      };
    },
  };
}
