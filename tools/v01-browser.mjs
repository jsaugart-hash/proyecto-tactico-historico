import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const mode=process.argv[2]??'comuneros';
const root=new URL(process.env.V01_URL??'http://127.0.0.1:3142/');
const scene=new URL('?scenario=villalar',root).href;
const out=process.env.V01_EVIDENCE_DIR
  ? pathToFileURL(resolve(process.env.V01_EVIDENCE_DIR)+'/')
  : new URL('../docs/evidence/V01/',import.meta.url);
await mkdir(out,{recursive:true});
const session=await(await fetch(new URL('/e01b/villalar/session',root))).json();
assert.equal(session.profile,'fixture');
const metrics=async(query='')=>(await fetch(new URL('/e01b/villalar/metrics'+query,root))).json();
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_BIN??'/usr/bin/chromium',
  args:['--enable-unsafe-swiftshader'],
});
const errors=[];
const snapshots=[];
const read=(page)=>page.evaluate(()=>window.v01.snapshot());
const wait=(page,fn,args)=>page.waitForFunction(fn,args,{polling:50,timeout:24000});
async function open(touch=false) {
  const page=await browser.newPage(touch ? {viewport:{width:844,height:390},hasTouch:true,isMobile:true} :
    {viewport:{width:960,height:600}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(scene);
  await wait(page,()=>window.v01);
  return page;
}
const file=(label,team)=>new URL(`${mode}-${label}-${team}.png`,out).pathname;
async function save(pages,label,shots=true) {
  snapshots.push({label,comuneros:await read(pages.comuneros),realistas:await read(pages.realistas)});
  if(shots) {
    for(const [team,page] of Object.entries(pages)) {
      if(!page.isClosed()) await page.screenshot({path:file(label,team),timeout:20000});
    }
  }
  console.log(mode,label);
}
const button=(page,name)=>page.locator(`[data-action="${name}"]`).click({timeout:8000});
async function stateIs(page,field,value,timeout=24000) {
  await page.waitForFunction(({field,value})=>window.v01.snapshot().state?.[field]===value,{field,value},
    {polling:50,timeout});
}
async function selfIs(page,field,value) {
  await wait(page,({field,value})=>{
    const snapshot=window.v01.snapshot();
    return snapshot.state?.entities[snapshot.id]?.[field]===value;
  },{field,value});
}
async function drive(page,point) {
  await page.evaluate(point=>window.v01.course(point),point);
  await wait(page,({east,north})=>{
    const n=window.v01.snapshot();
    const me=n.state.entities[n.id];
    return Math.hypot(me.x-east,me.z+north)<.075;
  },{east:point[0],north:point[1]}).catch(async error=>{throw new Error(JSON.stringify({point,received:await read(page)}),{cause:error});});
  await page.evaluate(()=>window.v01.course(null));
}

async function setup(touch=false) {
  const before=await metrics();
  assert.equal(before.clients,0);
  const c=await open(),r=await open(touch);
  const pages={comuneros:c,realistas:r};
  if(mode==='arte') await save(pages,'00-entrada');
  await Promise.all(Object.entries(pages).map(([team,page])=>page.locator('[data-team="'+team+'"]').click()));
  await Promise.all([stateIs(c,'phase','search'),stateIs(r,'phase','search')]);
  const start=await read(c);
  assert.match(start.gl,/WebGL 2/);
  const other=(await read(r)).id;
  await wait(c,id=>window.v01.snapshot().state.entities[id],other);
  const filtered=(await read(c)).state.entities[other];
  for(const key of ['health','carrying','cure','resistance']) assert.ok(!(key in filtered));
  return {pages,c,r,startTick:start.state.tick,before};
}

async function delivery(run,team) {
  const {pages}=run;
  const winner=pages[team];
  const loser=pages[team==='comuneros'?'realistas':'comuneros'];
  const you=(await read(winner)).id, other=(await read(loser)).id;
  await save(pages,'01-carta-en-tierra');
  await button(winner,'interact');
  await selfIs(winner,'carrying',true);
  await stateIs(loser,'letterStatus','carried');
  const received=(await read(loser)).state;
  assert.ok(!received.letter);
  if(received.entities[you]) assert.ok(!('carrying' in received.entities[you]));
  await save(pages,'02-carta-recogida',false);
  await drive(winner,session.posts[team]);
  await button(winner,'interact');
  await stateIs(loser,'firstDelivery',team);
  await selfIs(winner,'cure',true);
  const destination=team==='comuneros'?'A':'B';
  await save(pages,'03-primera-entrega',false);
  await button(winner,destination);
  await stateIs(loser,'destination',destination);
  assert.equal((await read(winner)).state.winner,'');
  await button(winner,'recover');
  await selfIs(winner,'health',90);
  assert.equal((await read(winner)).state.entities[you].cure,false);
  assert.equal((await read(winner)).state.entities[you].resistance,100);
  await winner.evaluate(()=>document.activeElement?.blur());
  await winner.keyboard.press('KeyH');
  await selfIs(winner,'health',90);
  await save(pages,'04-cierre-elegido-y-cura');
  await drive(winner,[team==='comuneros'?1150.15:1149.85,1429.8]);
  await button(winner,'challenge');
  await selfIs(loser,'health',5);
  await sleep(850);
  await button(winner,'challenge');
  await stateIs(loser,'phase','ended');
  const end=(await read(winner)).state;
  assert.equal(end.winner,team);
  assert.equal(end.ending,'encuentro');
  assert.equal(end.entities[other],undefined);
  await save(pages,'05-desenlace');
  return {winner:team,destination,early:end.tick<end.bellAt};
}

async function unattended(run) {
  const {pages,c,r}=run;
  await save(pages,'01-carta-en-tierra');
  await stateIs(c,'phase','closing',128000);
  const start=await read(c);
  assert.ok(start.state.destination==='A'||start.state.destination==='B');
  await save(pages,'02-toque-y-cierre');
  await wait(r,()=>{const v=window.v01.snapshot();return v.state.entities[v.id].resistance<100;});
  await save(pages,'03-resistencia-agotandose');
  await stateIs(c,'phase','ended');
  const {state}=await read(c);
  assert.equal(state.winner,'empate');
  assert.equal(state.ending,'cierre');
  assert.equal(state.letterStatus,'ground');
  await save(pages,'04-desenlace');
  const closing=await metrics(`?since=${start.state.tick}&closing=1`);
  assert.ok(closing.ticks>50 && closing.effectiveHz>=19.8);
  return {closing:{...closing,skippedDuringRun:closing.skipped-run.before.skipped},stage:state.stage};
}

async function race(run) {
  const {pages,c,r}=run;
  await Promise.all([button(c,'interact'),button(r,'interact')]);
  await Promise.all([stateIs(c,'letterStatus','carried'),stateIs(r,'letterStatus','carried')]);
  const who=[];
  for(const [team,page] of Object.entries(pages)){
    const snap=await read(page);
    if(snap.state.entities[snap.id].carrying) who.push(team);
  }
  assert.equal(who.length,1);
  await save(pages,'01-recogida-simultanea');
  const carrier=pages[who[0]],otherTeam=who[0]==='comuneros'?'realistas':'comuneros';
  const position=(await read(carrier)).state.entities[(await read(carrier)).id];
  await carrier.context().close();
  const survivor=pages[otherTeam];
  await stateIs(survivor,'winner',otherTeam);
  const end=await read(survivor);
  assert.equal(end.state.ending,'abandono');
  assert.equal(end.state.letterStatus,'ground');
  assert.ok(Math.hypot(end.state.letter.x-position.x,end.state.letter.z-position.z)<.01);
  await survivor.screenshot({path:file('02-carta-caida-y-victoria',otherTeam)});
  return {picked:who[0],survivor:otherTeam,end};
}

async function fall(run) {
  const {pages,c,r}=run;
  await button(r,'interact');
  await selfIs(r,'carrying',true);
  await save(pages,'01-portador');
  await drive(c,[1150.15,1429.8]);
  await button(c,'challenge');
  await selfIs(r,'health',5);
  await sleep(850);
  await button(c,'challenge');
  await stateIs(r,'phase','ended');
  const end=(await read(c)).state;
  assert.equal(end.winner,'comuneros');
  assert.equal(end.firstDelivery,'');
  assert.equal(end.letterStatus,'ground');
  assert.ok(end.tick<end.bellAt);
  assert.ok(Math.hypot(end.letter.x-session.starts.realistas[0],end.letter.z+session.starts.realistas[1])<.01);
  await save(pages,'02-caida-antes-del-toque');
  return {winner:end.winner,position:end.letter,early:true};
}

async function art(run) {
  const {pages,c,r}=run;
  const cid=(await read(c)).id,rid=(await read(r)).id;
  await button(c,'interact');
  await selfIs(c,'carrying',true);
  await save(pages,'01-pie-16m');
  // One camera is rotated to the rear of its player without moving the simulation.
  await c.locator('#v-turn').evaluate(control=>{
    for(let turn=0;turn<8;turn++) control.click();
  });
  await save(pages,'02-otro-giro-16m');
  await Promise.all([c.locator('[data-stance="2"]').click(),r.locator('[data-stance="2"]').tap()]);
  await Promise.all([selfIs(c,'stance',2),selfIs(r,'stance',2)]);
  await wait(c,([id])=>{const s=window.v01.snapshot();return s.local?.clip==='Prone_Idle'&&s.remotes[id]?.clip==='Prone_Idle';},[rid]);
  await save(pages,'03-tumbado-16m');
  await drive(c,[1146.8,1429.8]);
  await wait(c,id=>!window.v01.snapshot().state.entities[id]&&!window.v01.snapshot().remotes[id],rid);
  let before=await read(c);
  await c.locator('#v-turn').click();
  await c.locator('#v-zoom-out').click();
  await wait(c,prev=>window.v01.snapshot().state.tick>prev+3,before.state.tick);
  const after=await read(c);
  assert.ok(!after.state.entities[rid]&&!after.remotes[rid]);
  assert.notEqual(after.camera.yaw,before.camera.yaw);
  assert.notEqual(after.camera.span,before.camera.span);
  const other=await read(r);
  assert.ok(other.state.entities[cid]);
  await save(pages,'04-visibilidad-y-camara');
  await drive(r,[1153.2,1429.8]);
  await wait(r,id=>!window.v01.snapshot().state.entities[id],cid);
  const hiddenCarrier=(await read(r)).state;
  assert.equal(hiddenCarrier.letterStatus,'carried');
  assert.ok(!hiddenCarrier.letter && !hiddenCarrier.entities[cid]);
  return {before,after,hiddenCarrier,touchEmulation:true};
}

async function standingInput(page) {
  const actor = async () => {
    const snapshot = await read(page);
    return snapshot.state.entities[snapshot.id];
  };
  const walk = async (key) => {
    const start = await actor();
    await page.keyboard.down(key);
    try {
      await wait(page,({x,z})=>{
        const state = window.v01.snapshot();
        const current = state.state.entities[state.id];
        return state.local.clip==='Run' && Math.hypot(current.x-x,current.z-z)>.18;
      },start);
      return await actor();
    } finally {
      await page.keyboard.up(key);
      await wait(page,()=>window.v01.snapshot().local.clip==='Idle_Stand');
    }
  };
  const forward = await walk('w');
  const turned = await walk('d');
  assert.ok(Math.abs(Math.sin(forward.rotY-turned.rotY))>.6);
  return {forward,turned,stopped:await actor()};
}

async function crawl(run) {
  const {pages,c,r}=run;
  const standing = process.env.V01_VALIDATE_STANDING==='1'
    ? await Promise.all([standingInput(c),standingInput(r)]) : undefined;
  await Promise.all([c.locator('[data-stance="2"]').click(),r.locator('[data-stance="2"]').tap()]);
  await Promise.all([selfIs(c,'stance',2),selfIs(r,'stance',2)]);
  for(const page of [c,r]) await wait(page,()=>window.v01.snapshot().local?.clip==='Prone_Idle');
  const touch=await r.context().newCDPSession(r);
  const pad=await r.locator('#v-stick').boundingBox();
  assert.ok(pad);
  const x=Math.round(pad.x+pad.width/2),y=Math.round(pad.y+pad.height/2);
  const seen={};
  await Promise.all(Object.entries(pages).map(async ([team,page])=>{
    if (team==='comuneros') await page.keyboard.down('a');
    else {
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+24,y}]});
    }
    await wait(page,()=>window.v01.snapshot().local?.clip==='Prone_Crawl');
    const sample=await read(page);
    assert.ok(sample.local.chestY<-.8 && sample.camera.span===16);
    seen[team]=sample;
    await page.screenshot({path:file('01-reptado-16m',team)});
    if (team==='comuneros') await page.keyboard.up('a');
    else await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await wait(page,()=>window.v01.snapshot().local?.clip==='Prone_Idle');
    await selfIs(page,'stance',2);
  }));
  return standing?{standing,crawl:seen}:seen;
}

try {
  assert.ok(['comuneros','realistas','sin-carta','carrera','caida','arte','reptado'].includes(mode));
  const run=await setup(mode==='arte'||mode==='reptado');
  const result=mode==='sin-carta'?await unattended(run): mode==='carrera'?await race(run):
    mode==='caida'?await fall(run):mode==='arte'?await art(run):mode==='reptado'?await crawl(run):await delivery(run,mode);
  assert.deepEqual(errors,[]);
  await writeFile(new URL(mode+'.json',out),JSON.stringify({chromium:browser.version(),result,snapshots},null,2)+'\n');
  console.log('V01 OK',mode);
} finally { await browser.close(); }
