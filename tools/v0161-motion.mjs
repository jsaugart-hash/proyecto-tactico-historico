import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const out = 'docs/evidence/V01.6.1/';
const reference = '490081e1be0bf866dfedac43f9621b6a30d72d4b';
const browser = await chromium.launch({
  executablePath:'/usr/bin/chromium', args:['--enable-unsafe-swiftshader'],
});
const host = process.env.V01_STUDIO_URL ?? 'http://127.0.0.1:3240';
const teams = ['comuneros','realistas'];

async function openStudio(before) {
  const page = await browser.newPage({viewport:{width:720,height:450}});
  if (before) for (const team of teams) {
    const body = execFileSync('git',['show',`${reference}:client/public/assets/villalar/${team}.glb`],
      {maxBuffer:24*1024*1024});
    await page.route(`**/assets/villalar/${team}.glb`, route=>route.fulfill({body,contentType:'model/gltf-binary'}));
  }
  await page.goto(host+'/tools/v015-review.html');
  await page.waitForFunction(()=>window.ready,null,{timeout:120000});
  await page.evaluate(()=>{
    document.querySelectorAll('header,footer').forEach(element=>element.remove());
    const r=window.review;
    r.renderer.setSize(720,450);
    r.camera.left=-2.56; r.camera.right=2.56;
    r.camera.top=1.6; r.camera.bottom=-1.6;
    r.camera.position.set(0,1.42,8);
    r.camera.lookAt(0,.94,0);
    r.camera.updateProjectionMatrix();
    r.actors.forEach((actor,index)=>{
      actor.group.visible=index===0 || index===3;
      actor.group.position.set(index===0?-1.24:1.24,0,0);
      actor.group.rotation.y=index===0?1.48:-1.48;
    });
  });
  return page;
}

async function duration(page, clip) {
  return page.evaluate(name=>window.review.actors[0].model.animations.find(item=>item.name===name).duration,clip);
}
async function pixels(page,clip,t) {
  const data = await page.evaluate(({clip,t})=>{
    const r=window.review;
    r.pose(clip,t);
    return r.renderer.domElement.toDataURL('image/jpeg',.92).split(',')[1];
  },{clip,t});
  return Buffer.from(data,'base64');
}

async function film(page,name,clips) {
  const folder=await mkdtemp(join(tmpdir(),'villalar-v161-'));
  let frame=0;
  const fps=30;
  for (const [clip,repeats] of clips) {
    const seconds=await duration(page,clip);
    for(let i=0;i<Math.round(seconds*repeats*fps);i++) {
      const file=join(folder,String(frame++).padStart(4,'0')+'.jpg');
      await writeFile(file,await pixels(page,clip,(i/fps)%seconds));
    }
  }
  execFileSync('ffmpeg',['-v','error','-y','-framerate',String(fps),'-i',join(folder,'%04d.jpg'),
    '-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',out+name+'.mp4']);
}

await mkdir(out+'poses',{recursive:true});
try {
  const timing={};
  for (const before of [true,false]) {
    const page=await openStudio(before);
    for (const clip of ['Walk','Run','Crouch_Walk','Prone_Idle','Prone_Crawl','Prone_To_Stand']) {
      const seconds=await duration(page,clip);
      const phases=clip==='Walk'||clip==='Run'?[0,.125,.25,.375,.5,.625,.75,.875]:[.25,.5,.75];
      timing[clip]=phases.map(phase=>phase*seconds);
      for(const [index,t] of timing[clip].entries()) {
        await writeFile(out+`poses/${before?'antes':'despues'}-${clip}-${index}.jpg`,await pixels(page,clip,t));
      }
    }
    if(!before) {
      await film(page,'marcha-carrera',[['Walk',3],['Run',5]]);
      await film(page,'posturas',[['Stand_To_Crouch',1],['Crouch_Walk',4],['Crouch_To_Prone',1],
        ['Prone_Idle',1],['Prone_Crawl',6],['Prone_To_Stand',1]]);
    }
    await page.close();
  }
  await writeFile(out+'poses/tiempos.json',JSON.stringify(timing,null,2));
} finally {
  await browser.close();
}
