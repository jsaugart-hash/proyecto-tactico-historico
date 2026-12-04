import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const stage=process.argv[2]??'final';
const out='docs/evidence/V01.1/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/usr/bin/chromium',args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[];
try {
  const pages=[];
  for(const team of ['comuneros','realistas']) {
    const page=await browser.newPage({viewport:team==='comuneros'?{width:1280,height:800}:{width:640,height:400}});
    page.on('pageerror',e=>(console.error(e.message),errors.push(String(e))));
    await page.goto((process.env.V01_URL??'http://127.0.0.1:3180/')+'?scenario=villalar');
    await page.locator('[data-team="'+team+'"]').click({timeout:60000});
    pages.push(page);
  }
  const [a,b]=pages;
  await b.setViewportSize({width:160,height:100});
  await a.bringToFront();a.setDefaultTimeout(240000);b.setDefaultTimeout(240000);
  await a.waitForFunction(()=>window.v01.snapshot().state?.phase==='search' && Object.keys(window.v01.snapshot().remotes).length);
  await a.locator('#v-turn').click({clickCount:1});
  await a.locator('#v-turn').click();
  await a.addStyleTag({content:'.v-title,.v-atlas,.v-dispatch,.v-controls,#v-stick{visibility:hidden}'});
  const snap=()=>a.evaluate(()=>window.v01.snapshot());
  await a.waitForTimeout(1200);
  await a.screenshot({path:out+stage+'-16m.jpg',quality:94});
  if(stage==='final'){
    console.log('Encuadre registrado');
    const start=await snap(),t=performance.now();
    await a.waitForTimeout(12000);
    const end=await snap(), seconds=(performance.now()-t)/1000;
    const metrics={chromium:browser.version(),gl:end.gl,renderer:end.gpu,size:a.viewportSize(),seconds,frames:end.frame-start.frame,fps:(end.frame-start.frame)/seconds,drawCalls:end.drawCalls,triangles:end.triangles};
    await writeFile(out+'metricas.json',JSON.stringify(metrics,null,2));
    const points=[];
    async function frame(name){
      await a.screenshot({path:out+name+'.jpg',quality:91});
      const s=await snap();
      points.push({name,actor:s.state.entities[s.id],clip:s.local.clip,remotes:Object.values(s.remotes).map(r=>r.clip),camera:s.camera});
    }
    await a.mouse.move(640,400);await a.mouse.wheel(0,Math.log(.75)/.0014);
    await a.waitForTimeout(450);await frame('detalle-12m');
    await a.mouse.wheel(0,Math.log(4/3)/.0014);
    await a.setViewportSize({width:720,height:450});
    async function go(page,x,n){
      await page.evaluate(p=>window.v01.course(p),[x,n]);
      for(let i=0;;i++) {
        const s=await page.evaluate(()=>window.v01.snapshot());
        const me=s.state.entities[s.id];
        if(Math.hypot(me.x-x,me.z+n)<.28)break;
        if(i%8===0)console.log('Marcha',x,n,me.x,me.z,s.state.phase,me.ack);
        if(i>240)throw Error('No se alcanza el destino');
        await page.waitForTimeout(500);
      }
      await page.evaluate(()=>window.v01.course(null));
    }
    await go(a,1149,2038);await frame('01-acceso');
    await a.evaluate(()=>{
      const stream=document.querySelector('#v-scene canvas').captureStream(15);
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2400000});
      const chunks=[];
      window.stopFilm=()=>new Promise(resolve=>{
        recorder.onstop=()=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks));};
        recorder.stop();
      });
      recorder.ondataavailable=e=>chunks.push(e.data);recorder.start(500);
    });
    await a.keyboard.press('KeyE');
    await a.keyboard.press('KeyE');
    await a.keyboard.press('KeyE');
    await a.keyboard.down('d');
    await a.waitForFunction(()=>{const s=window.v01.snapshot();return -s.state.entities[s.id].z>2047});
    await frame('02-cruce');
    await a.waitForFunction(()=>{const s=window.v01.snapshot();return -s.state.entities[s.id].z>2061},null,{timeout:240000});
    await a.keyboard.up('d');await frame('03-orilla');
    await go(b,1151,2065);await frame('espaldas');await b.keyboard.press('3');await a.keyboard.press('3');
    await Promise.all(pages.map(p=>p.evaluate(()=>window.v01.course([1150,2090]))));
    await a.waitForFunction(()=>window.v01.snapshot().local.clip==='Prone_Crawl');
    await frame('04-reptado');
    await Promise.all(pages.map(p=>p.evaluate(()=>window.v01.course(null))));
    await a.waitForFunction(()=>window.v01.snapshot().local.clip==='Prone_Idle');
    await frame('05-detenidos');
    await writeFile(out+'secuencia.webm', Buffer.from(await a.evaluate(()=>window.stopFilm()),'base64'));
    if(errors.length) throw Error(errors.join('\n'));
    await writeFile(out+'metricas.json',JSON.stringify({chromium:browser.version(),gl:end.gl,renderer:end.gpu,size:{width:1280,height:800},videoSize:a.viewportSize(),seconds,frames:end.frame-start.frame,fps:(end.frame-start.frame)/seconds,drawCalls:end.drawCalls,triangles:end.triangles,points},null,2));
  }
} finally {await browser.close()}
