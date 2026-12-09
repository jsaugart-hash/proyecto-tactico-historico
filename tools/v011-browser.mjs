import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtemp, writeFile } from 'node:fs/promises';
const stage=process.argv[2]??'final';
const v014=process.env.V014==='1';
const v013=process.env.V013==='1';
const access=v014 || v013 || process.env.V012==='1';
const out=process.env.V01_EVIDENCE_DIR??(process.env.V015==='1'?'docs/evidence/V01.5/':process.env.V0141==='1'?'docs/evidence/V01.4.1/':v014?'docs/evidence/V01.4/':v013?'docs/evidence/V01.3/':access?'docs/evidence/V01.2/':'docs/evidence/V01.1/');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/usr/bin/chromium',args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[];
try {
  const pages=[];
  for(const team of ['comuneros','realistas']) {
    const page=await browser.newPage({viewport:team==='comuneros'?{width:1280,height:800}:{width:640,height:400}});
    page.on('console',message=>{if(message.type()==='error' && !message.text().includes('favicon'))errors.push(message.text());});
    page.on('pageerror',e=>(console.error(e.message),errors.push(String(e))));
    const reference=process.env.V01_BASELINE_REF ?? (process.env.V0151_BASELINE==='1'?'641863fac1099ed2ac5e163a50eee67b7fe660c4':null);
    if(reference)for(const faction of ['comuneros','realistas']){
      const body=execFileSync('git',['show',reference+':client/public/assets/villalar/'+faction+'.glb'],{maxBuffer:32*1024*1024});
      await page.route('**/assets/villalar/'+faction+'.glb',route=>route.fulfill({body,contentType:'model/gltf-binary'}));
    }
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
  if(!access) await a.addStyleTag({content:'.v-title,.v-atlas,.v-dispatch,.v-controls,#v-stick{visibility:hidden}'});
  const snap=()=>a.evaluate(()=>window.v01.snapshot());
  await a.waitForTimeout(1200);
  await a.screenshot({path:out+stage+'-16m.jpg',quality:94});
  if(stage==='final'||stage==='antes'||stage==='review'||stage==='character'){
    console.log('Encuadre registrado');
    const start=await snap(),t=performance.now();
    await a.waitForTimeout(12000);
    const end=await snap(), seconds=(performance.now()-t)/1000;
    const metrics={chromium:browser.version(),gl:end.gl,renderer:end.gpu,size:a.viewportSize(),seconds,frames:end.frame-start.frame,fps:(end.frame-start.frame)/seconds,meanFrameMs:seconds*1000/(end.frame-start.frame),drawCalls:end.drawCalls,triangles:end.triangles};
    await writeFile(out+(stage==='antes'?'antes-metricas.json':'metricas.json'),JSON.stringify(metrics,null,2));
    if(v014)await writeFile(out+stage+'-estado.json',JSON.stringify({start,end},null,2));
    const points=[];
    async function frame(name){
      await a.screenshot({path:out+name+'.jpg',quality:91});
      const s=await snap();
      points.push({name,actor:s.state.entities[s.id],localDiagnostics:s.local,remoteDiagnostics:s.remotes,authorizedEntities:s.state.entities,clip:s.local.clip,remotes:Object.values(s.remotes).map(r=>r.clip),camera:s.camera});
    }
    if(access){
      for(let i=0;i<8;i++)await a.locator('#v-turn').dispatchEvent('click');
      await a.waitForTimeout(1000);await frame(stage==='antes'?'antes-opuesto':'opuesto');
      if(v014 && stage==='final'){const clean=await a.addStyleTag({content:'.v-title,.v-atlas,.v-dispatch,.v-controls,#v-stick{visibility:hidden}'});await frame('limpia-opuesta');await clean.evaluate(e=>e.remove());}
      for(let i=0;i<8;i++)await a.locator('#v-turn').dispatchEvent('click');
    }
    if(stage==='antes') {await writeFile(out+'antes-poses.json',JSON.stringify({start,end,points},null,2));await browser.close();process.exit(0);}
    if(v014){const clean=await a.addStyleTag({content:'.v-title,.v-atlas,.v-dispatch,.v-controls,#v-stick{visibility:hidden}'});await frame('limpia-acceso');await clean.evaluate(e=>e.remove());}
    if(stage==='review'){await browser.close();process.exit(0);}
    await a.mouse.move(640,400);await a.mouse.wheel(0,Math.log(.75)/.0014);
    await a.waitForTimeout(450);await frame('detalle-12m');
    if(process.env.V0151==='1'){
      for(let i=0;i<8;i++)await a.locator('#v-turn').dispatchEvent('click');
      await a.waitForTimeout(600);await frame('detalle-12m-opuesto');
      for(let i=0;i<8;i++)await a.locator('#v-turn').dispatchEvent('click');
    }
    if(stage==='character'){await browser.close();process.exit(0);}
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
    if(process.env.V015!=='1'){await go(a,1149,2038);if(access)await go(b,1150,2040);}
    await frame('01-acceso');
    let finishScreen;
    if(access){
      const directory=await mkdtemp(tmpdir()+'/villalar-hud-');
      const cdp=await a.context().newCDPSession(a);
      const samples=[];
      cdp.on('Page.screencastFrame',event=>{
        const file=directory+'/'+samples.length+'.jpg';
        samples.push({file,time:event.metadata.timestamp,done:writeFile(file,Buffer.from(event.data,'base64'))});
        void cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId});
      });
      await cdp.send('Page.startScreencast',{format:'jpeg',quality:90});
      finishScreen=async()=>{
        await cdp.send('Page.stopScreencast');
        await Promise.all(samples.map(sample=>sample.done));
        const lines=samples.flatMap(({file,time},i)=>['file '+file,'duration '+Math.max(.04,(samples[i+1]?.time??(time+.4))-time)]);
        await writeFile(directory+'/frames',lines.concat('file '+samples.at(-1).file).join('\n'));
        execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',directory+'/frames','-vf','fps=20','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',out+'cruce.mp4']);
      };
    }else await a.evaluate(()=>{
      const stream=document.querySelector('#v-scene canvas').captureStream(15);
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2400000});
      const chunks=[];
      window.stopFilm=()=>new Promise(resolve=>{
        recorder.onstop=()=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks));};
        recorder.stop();
      });
      recorder.ondataavailable=e=>chunks.push(e.data);recorder.start(500);
    });
    if(process.env.V015==='1'){
      const together=async(x,n)=>{await Promise.all([go(a,x,n),go(b,x+2.2,n)]);await go(a,x+.5,n);await a.waitForTimeout(600);};
      await together(1145,2037.5);await frame('02-piedra-tierra');
      for(const key of ['2','3','1']){
        await Promise.all([a.keyboard.press(key),b.keyboard.press(key)]);
        await together(1145,key==='2'?2036.5:key==='3'?2038:2037.5);
        await frame('ambos-postura-'+key);
      }
      await together(1140.2,2036.5);await frame('03-junto-tronco');
      for(let i=0;i<8;i++)await a.locator('#v-turn').dispatchEvent('click');
      for(const key of ['2','3','1']){
        await Promise.all(pages.map(p=>p.keyboard.press(key)));
        await together(1140.2,key==='2'?2035.5:key==='3'?2037:2036.5);
        await frame('postura-'+key);
        if(key==='3'){
          await a.evaluate(()=>window.v01.foliageCutaway(false));await a.waitForTimeout(1200);await frame('follaje-sin-recorte');
          await a.evaluate(()=>window.v01.foliageCutaway(true));await a.waitForTimeout(1200);await frame('follaje-con-recorte');
        }
        if(key==='3'){
          await a.mouse.wheel(0,Math.log(.75)/.0014);await frame('reptado-12m');
          await a.mouse.wheel(0,Math.log(4/3)/.0014);
        }
      }
      await together(1142,2037);await frame('recuperacion');
    }else if(process.env.V0141_LATERAL==='1'){
      // Both sides of the south cover, then both sides of the north cover.
      // Only intent commands; no teleport or client position override.
      for(const [label,x,n] of [['sur-interior',1140.2,2032],['sur-exterior',1135.8,2032],['norte-interior',1159.8,2068],['norte-exterior',1164.2,2068]]){
        const south=n<2050;
        if(!south && label==='norte-interior'){for(const page of pages){await go(page,1150,2025);await go(page,1150,2060);}}
        await go(a,x,south?2025:2060);await go(b,x,south?2025:2060);
        for(const stance of ['1','2','3']){
          await Promise.all(pages.map(p=>p.keyboard.press(stance)));
          await Promise.all([go(a,x,n-1),go(b,x,n-1)]);
          await frame(label+'-'+stance);
          await Promise.all([go(a,x,n+1),go(b,x,n+1)]);
          await a.mouse.wheel(0,Math.log(.75)/.0014);await a.waitForTimeout(1000);
          await a.mouse.wheel(0,Math.log(4/3)/.0014);
        }
        await Promise.all(pages.map(p=>p.keyboard.press('1')));
        // Clear wall ends before crossing to the other side.
        await go(a,x,south?2025:2075);await go(b,x,south?2025:2075);
      }
    }else{
    await a.keyboard.press('KeyE');
    await a.keyboard.press('KeyE');
    await a.keyboard.press('KeyE');
    if(access)await b.evaluate(()=>window.v01.course([1150,2065]));
    await a.keyboard.down('d');
    await a.waitForFunction(()=>{const s=window.v01.snapshot();return -s.state.entities[s.id].z>2047});
    await frame('02-cruce');
    await a.waitForFunction(()=>{const s=window.v01.snapshot();return -s.state.entities[s.id].z>2061},null,{timeout:240000});
    await a.keyboard.up('d');await frame('03-orilla');
    await go(b,1151,2065);await frame('espaldas');
    if(access){await Promise.all(pages.map(p=>p.keyboard.press('2')));await Promise.all(pages.map(p=>p.evaluate(()=>window.v01.course([1150,2072]))));await a.waitForFunction(()=>window.v01.snapshot().local.clip==='Crouch_Walk');await frame('agachados');}
    await b.keyboard.press('3');await a.keyboard.press('3');
    await Promise.all(pages.map(p=>p.evaluate(()=>window.v01.course([1150,2090]))));
    await a.waitForFunction(()=>window.v01.snapshot().local.clip==='Prone_Crawl');
    await frame('04-reptado');
    await Promise.all(pages.map(p=>p.evaluate(()=>window.v01.course(null))));
    await a.waitForFunction(()=>window.v01.snapshot().local.clip==='Prone_Idle');
    await frame('05-detenidos');
    }
    if(finishScreen)await finishScreen();else await writeFile(out+'secuencia.webm', Buffer.from(await a.evaluate(()=>window.stopFilm()),'base64'));
    if(errors.length) throw Error(errors.join('\n'));
    await writeFile(out+(stage==='antes'?'antes-metricas.json':'metricas.json'),JSON.stringify({chromium:browser.version(),gl:end.gl,renderer:end.gpu,size:{width:1280,height:800},videoSize:a.viewportSize(),seconds,frames:end.frame-start.frame,fps:(end.frame-start.frame)/seconds,meanFrameMs:seconds*1000/(end.frame-start.frame),drawCalls:end.drawCalls,triangles:end.triangles,points},null,2));
  }
} finally {await browser.close()}
