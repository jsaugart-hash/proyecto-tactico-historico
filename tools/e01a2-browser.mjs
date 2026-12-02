import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { chromium } from 'playwright-core';

const mode=process.argv[2] ?? 'capture';
assert.ok(['capture','bench','portable'].includes(mode));
const before=process.env.E01A_BASELINE_URL ?? 'http://127.0.0.1:3003/';
const after=process.env.E01A_URL ?? 'http://127.0.0.1:3001/';
const output=new URL('../docs/evidence/E01A.2/',import.meta.url);
const yaw=Math.atan2(51,72);
const tactical=[1.5,.4,7.6];
const shots=[
  ['01-general','overview',[0,1.2,0],57.375,yaw,Math.atan2(63.8,Math.hypot(51,72))],
  ['02-mercado','market',[0,.8,6],17.8,.45,.70],
  ['03-callejon','alley',[-10.3,.92,-6.3],11.6,.95,.68],
  ['04-concejo','alley',[-14.3,3.8,-7.7],8.4,.31,.38],
  ['05-muralla','wall',[-20.5,2.45,-16.9],16,-.38,.52],
  ['06-vegetacion','wall',[24.25,1.5,5.2],7.9,.95,.42],
  ['07-interior','interior',[16.3,.35,0],9.5,.53,1.18],
  ['08-viajero','character',[0,.96,0],2.22,.48,.12],
  ['09-tactica-cercana','tactical',tactical,14,yaw,.69],
  ['10-tactica-estandar','tactical',tactical,24,yaw,.69],
  ['11-tactica-amplia','tactical',tactical,34,yaw,.69],
  ['12-quince','crowd',[0,.65,8.5],18.5,.34,.93],
];
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_BIN ?? '/usr/bin/chromium',
  args:process.env.E01A_SWIFTSHADER==='1' ? ['--enable-unsafe-swiftshader'] : [],
});

async function configure(page,shot,freeze,count) {
  const [, view,target,span,heading,pitch]=shot;
  await page.evaluate(({view,target,span,heading,pitch,freeze,count})=>{
    const app=window.e01a;
    app.selectView(view);
    app.setCrowdCount(count);
    if(view==='tactical') {
      app.player.root.position.set(1.5,0,7.6);
      app.player.root.rotation.y=0;
    }
    app.rig.setView(target,span,heading,pitch,false);
    app.rig.update(app.player.root.position,0);
    if(freeze) app.freezeActors();
  },{view,target,span,heading,pitch,freeze,count});
}

async function revision(url,label) {
  const viewport=mode==='capture'?{width:1920,height:1080}:{width:1280,height:720};
  const page=await browser.newPage({viewport,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  try {
    const target=new URL(url);
    target.searchParams.set('capture','1');
    await page.goto(target.href);
    await page.waitForFunction(()=>window.e01a?.stats().drawCalls>0,{},{timeout:60_000});
    if(mode==='capture'){
      for(const shot of shots){
        await configure(page,shot,true,15);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        if(shot[1]==='crowd') assert.equal(await page.evaluate(()=>window.e01a.stats().visibleCharacters),15);
        const file=new URL(`${shot[0]}-${label}.png`,output);
        await page.screenshot({path:fileURLToPath(file),timeout:90_000});
        console.log(file.pathname.split('/').at(-1));
      }
    } else {
      const ms=Number(process.env.E01A_BENCH_SECONDS ?? 20)*1000;
      assert.ok(ms>=5_000);
      const results=[];
      for(const count of [1,5,15]){
        await configure(page,shots.at(-1),false,count);
        await page.evaluate(()=>window.e01a.applyQuality('medium'));
        await page.waitForTimeout(3500);
        await page.evaluate(()=>window.e01a.beginSample());
        await page.waitForFunction(duration=>window.e01a.stats().testElapsedMs>=duration,ms,{polling:500,timeout:ms+90_000});
        const data=await page.evaluate(()=>window.e01a.endSample());
        assert.equal(data.visibleCharacters,count);
        assert.ok(data.frames>3);
        results.push({count,...data});
        console.log(label,count,data.fps.toFixed(2),data.drawCalls,data.triangles);
      }
      await writeFile(new URL(`rendimiento-${label}.json`,output),JSON.stringify({
        revision:label, viewport, quality:'medium', durationRequestedMs:ms, chromium:browser.version(),
        cpu:os.cpus()[0].model, threads:os.availableParallelism(), platform:`${os.platform()} ${os.arch()}`, results,
      },null,2)+'\n');
    }
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

async function verifyPortable() {
  const page=await browser.newPage({
    viewport:{width:412,height:794},deviceScaleFactor:2,isMobile:true,hasTouch:true,offline:true,
  });
  const network=[];
  const errors=[];
  page.on('request',request=>{if(/^https?:/.test(request.url()))network.push(request.url());});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  try {
    const html=await readFile(new URL('../client/dist/Madrid-1180-E01A.2.html',import.meta.url),'utf8');
    // Managed Chromium blocks file://. Verify the exact artifact bytes in a
    // blank document with the network disconnected and no local dependencies.
    await page.setContent(html,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.e01a?.stats().drawCalls>0,{},{timeout:60_000});
    const result=await page.evaluate(()=>{
      const app=window.e01a;
      const control=document.querySelector('#distance');
      const spans=['near','standard','wide'].map(value=>{
        control.value=value;
        control.dispatchEvent(new Event('change'));
        return app.rig.span;
      });
      const position=app.player.root.position.clone().set(26,0,25.9);
      app.world.move(position,3.8,0);
      return {spans,position:position.toArray(),information:app.information,renderer:app.stats().renderer};
    });
    assert.deepEqual(result.spans,[14,24,34]);
    assert.ok(Math.abs(result.position[1])>.005 && result.position[0]<30,JSON.stringify(result));
    assert.deepEqual(result.information.floor,[60,.5,60]);
    assert.deepEqual(network,[]);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({offline:true,network,errors,...result},null,2));
  } finally { await page.close(); }
}

try {
  if (mode==='portable') {
    await verifyPortable();
  } else {
    await mkdir(output,{recursive:true});
    const select=process.env.E01A_REVISIONS;
    assert.ok(!select || ['E01A','E01A.2'].includes(select));
    if (!select || select==='E01A') await revision(before,'E01A');
    if (!select || select==='E01A.2') await revision(after,'E01A.2');
  }
} finally { await browser.close(); }
