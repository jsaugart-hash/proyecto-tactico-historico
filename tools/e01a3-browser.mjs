import assert from 'node:assert/strict';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { chromium } from 'playwright-core';
import { plazaCamera, plazaSpawn } from '../client/engine/premium.ts';

const action=process.argv[2] ?? 'capture';
assert.ok(['capture','bench','portable'].includes(action));
const after=process.env.E01A_URL ?? 'http://127.0.0.1:3001/';
const before=process.env.E01A_BASELINE_URL ?? 'http://127.0.0.1:3005/';
const output=new URL('../docs/evidence/E01A.3/',import.meta.url);
const desktop={width:1920,height:1080};
const resume=process.env.E01A_CAPTURE_RESUME==='1';
async function alreadyCaptured(name) {
  if (!resume || name.startsWith('movil-')) return false;
  try { await access(new URL(name+'.png',output)); return true; } catch { return false; }
}
const landscape={width:1280,height:720};
const portrait={width:720,height:1280};
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_BIN ?? '/usr/bin/chromium',
  args:process.env.E01A_SWIFTSHADER==='1' ? ['--enable-unsafe-swiftshader'] : [],
});

async function usePage(viewport,mobile,url,fn) {
  const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,offline:!url});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  try {
    await fn(page);
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

async function setup(page,url) {
  if (url) await page.goto(new URL('?capture=1',url).href);
  else {
    const html=await readFile(new URL('../client/dist/Madrid-1180-E01A.3.html',import.meta.url),'utf8');
    await page.setContent(html,{waitUntil:'domcontentloaded'});
  }
  await page.waitForFunction(()=>window.e01a?.stats().drawCalls>0,{},{timeout:90_000});
}

async function view(page, overrides={}) {
  await page.evaluate(({camera,spawn,state})=>{
    const app=window.e01a;
    app.selectView(state.crowd?'crowd':'tactical');
    app.setCrowdCount(state.crowd ?? 1);
    app.setLighting?.(state.light ?? 'evening');
    if (!state.crowd) app.player.root.position.set(...spawn);
    app.player.root.rotation.y=1.28;
    app.player.root.visible=!state.hide;
    app.rig.setView(state.target ?? camera.target,state.span ?? camera.span,state.yaw ?? camera.yaw,state.pitch ?? camera.pitch,false);
    app.rig.update(app.player.root.position,0);
    if (!state.active) app.freezeActors();
  },{camera:plazaCamera,spawn:plazaSpawn,state:overrides});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}

async function shot(page,name,opts={}) {
  if (await alreadyCaptured(name)) return;
  await view(page,opts);
  if(opts.crowd) assert.equal(await page.evaluate(()=>window.e01a.stats().visibleCharacters),opts.crowd);
  await page.screenshot({path:fileURLToPath(new URL(name+'.png',output)),timeout:90_000});
  console.log(name);
}

async function capture() {
  if (process.env.E01A_CAPTURE_NEW_ONLY!=='1' && !await alreadyCaptured('00-comparativa-E01A.2')) await usePage(desktop,false,before,async page=>{
    await setup(page,before);
    await shot(page,'00-comparativa-E01A.2');
  });
  await usePage(desktop,false,after,async page=>{
    await setup(page,after);
    await shot(page,'00-comparativa-E01A.3');
    await shot(page,'01-tactica-cercana',{span:12});
    await shot(page,'02-tactica-estandar');
    await shot(page,'03-fachada-concejo',{target:[-14.4,3.8,-7.65],span:7.7,yaw:.29,pitch:.31});
    await shot(page,'04-pavimento',{target:[-9.83,.18,-1.9],span:5.0,yaw:.52,pitch:1.04});
    await shot(page,'05-olivo',{target:[-11.45,1.35,1.42],span:5.5,yaw:.63,pitch:.49});
    await shot(page,'06-viajero-en-plaza',{target:[-9.4,.74,-3.4],span:6.25,yaw:.68,pitch:.35});
    for(const light of ['morning','evening','soft']) await shot(page,'07-luz-'+light,{light});
    await shot(page,'08-quince-personajes',{crowd:15,pitch:.94});
    await shot(page,'09-equivalente-three',{hide:true});
  });
  const result={};
  for(const [name,viewport] of Object.entries({horizontal:landscape,vertical:portrait})){
    result[name]=[];
    await usePage(viewport,true,after,async page=>{
      await setup(page,after);
      for(const span of [12,16,20,24]){
        await shot(page,`movil-${name}-${span}m`,{span});
        const height=await page.evaluate(()=>{
          const app=window.e01a;
          const base=app.player.root.position.clone();
          const head=base.clone(); head.y+=1.80;
          const camera=app.rig.camera;
          return Math.abs(head.project(camera).y-base.project(camera).y)*innerHeight/2;
        });
        result[name].push({span,projectedCssHeight:height});
      }
    });
  }
  await writeFile(new URL('encuadres.json',output),JSON.stringify(result,null,2)+'\n');
}

async function bench() {
  const milliseconds=Number(process.env.E01A_BENCH_SECONDS ?? 20)*1000;
  assert.ok(milliseconds>=5000);
  const paired = new URL('rendimiento.json',output);
  const resumed = process.env.E01A_BENCH_RESUME==='1';
  const previous = resumed ? JSON.parse(await readFile(paired,'utf8')) : null;
  if (previous) assert.equal(previous.milliseconds,milliseconds);
  const versions=previous ? { 'E01A.2': previous.versions['E01A.2'] } : {};
  for(const [label,url] of Object.entries({'E01A.2':before,'E01A.3':after})){
    if (resumed && label==='E01A.2') continue;
    const results=[];
    await usePage(landscape,false,url,async page=>{
      await setup(page,url);
      const shots = label==='E01A.3' ? [[1,16],[15,16],[15,12]] : [[1,16],[15,16]];
      for(const [count,span] of shots){
        await view(page,{crowd:count,span,active:true});
        await page.waitForTimeout(3800);
        await page.evaluate(()=>window.e01a.beginSample());
        await page.waitForFunction(ms=>window.e01a.stats().testElapsedMs>=ms,milliseconds,
          {polling:500,timeout:milliseconds+90_000});
        const data=await page.evaluate(()=>window.e01a.endSample());
        assert.equal(data.visibleCharacters,count);
        results.push({count,span,...data});
        console.log(label,count,span,data.fps.toFixed(2),data.drawCalls,data.triangles);
      }
    });
    versions[label]=results;
  }
  await writeFile(new URL('rendimiento.json',output),JSON.stringify({
    viewport:landscape, browser:browser.version(), cpu:os.cpus()[0].model, threads:os.availableParallelism(),
    quality:'medium', milliseconds, camera:plazaCamera, versions,
  },null,2)+'\n');
}

async function portable() {
  await usePage(portrait,true,null,async page=>{
    const requests=[];
    page.on('request',req=>{if(/^https?:/.test(req.url())) requests.push(req.url());});
    await setup(page,null);
    const result=await page.evaluate(()=>{
      const app=window.e01a;
      const spans=['near','standard','street','wide'].map(value=>{
        const choice=document.querySelector('#distance');
        choice.value=value;
        choice.dispatchEvent(new Event('change'));
        return app.rig.span;
      });
      const position=app.player.root.position.clone().set(-5.7,0,-.8);
      app.world.move(position,0,-2.1);
      const light=document.querySelector('#lighting');
      light.value='soft';
      light.dispatchEvent(new Event('change'));
      return {spans,collision:position.toArray(),info:app.information,renderer:app.stats().renderer};
    });
    assert.deepEqual(result.spans,[12,16,20,24]);
    assert.deepEqual(result.info.visualBounds.filter((_,i)=>i!==1),[60,60]);
    assert.ok(result.collision[2]>-1.6,JSON.stringify(result));
    assert.deepEqual(requests,[]);
    console.log(JSON.stringify({offline:true,requests,...result},null,2));
  });
}

try {
  await mkdir(output,{recursive:true});
  await {capture,bench,portable}[action]();
} finally { await browser.close(); }
