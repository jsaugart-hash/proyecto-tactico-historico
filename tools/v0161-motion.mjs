import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const v162=process.argv.includes('--v162');
const out = v162?'docs/evidence/V01.6.2/':'docs/evidence/V01.6.1/';
const reference = v162?'1763be602d929665ed29c2a2b5bf8e22411e20e7':'490081e1be0bf866dfedac43f9621b6a30d72d4b';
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
  await page.evaluate(grid=>{
    document.querySelectorAll('header,footer').forEach(element=>element.remove());
    const r=window.review;
    r.renderer.setSize(720,450);
    r.showGrid=grid;
    r.camera.left=grid?-3.2:-2.56; r.camera.right=-r.camera.left;
    r.camera.top=1.6; r.camera.bottom=-1.6;
    r.camera.position.set(0,grid?1.98:1.42,8);
    r.camera.lookAt(0,.94,0);
    r.camera.updateProjectionMatrix();
    r.actors.forEach((actor,index)=>{
      actor.group.visible=index===0 || index===3;
      actor.group.position.set(index===0?-1.24:1.24,0,0);
      actor.group.rotation.y=index===0?1.48:-1.48;
    });
  },v162);
  return page;
}

async function duration(page, clip) {
  return page.evaluate(name=>window.review.actors[0].model.animations.find(item=>item.name===name).duration,clip);
}
async function pixels(page,clip,t,travel=0,rig=false) {
  const data = await page.evaluate(({clip,t,travel,rig})=>{
    const r=window.review;
    const spacing=r.showGrid?1.64:1.24;
    r.actors[0].group.position.x=-spacing+travel;
    r.actors[3].group.position.x=spacing-travel;
    r.showRig=rig;
    r.pose(clip,t);
    return r.renderer.domElement.toDataURL('image/jpeg',.92).split(',')[1];
  },{clip,t,travel,rig});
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
      const t=(i/fps)%seconds;
      const speed={Walk:1.4,Run:4.5,Prone_Crawl:1.6}[clip]??0;
      // Travel on the calibrated floor; alternate loop direction is avoided
      // by showing each cycle from its own centered interval.
      const travel=v162?(t-seconds*.5)*speed:0;
      await writeFile(file,await pixels(page,clip,t,travel));
    }
  }
  execFileSync('ffmpeg',['-v','error','-y','-framerate',String(fps),'-i',join(folder,'%04d.jpg'),
    '-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',out+name+'.mp4']);
}

async function details(page,before){
  for(const [index,team] of [[0,'comuneros'],[3,'realistas']]){
    for(const [clip,phase,height] of [['Crouch_Walk',.5,.65],['Prone_Crawl',.25,.25]]){
      const seconds=await duration(page,clip);
      await page.evaluate(({index,height})=>{
        const r=window.review;
        const x=index===0?-1.24:1.24;
        r.showGrid=false;
        r.actors.forEach((actor,i)=>actor.group.visible=i===index);
        r.actors[index].group.rotation.y=index===0?1.18:-1.18;
        r.camera.left=-.98;r.camera.right=.98;r.camera.top=.6125;r.camera.bottom=-.6125;
        r.camera.position.set(x,height+1.85,5);
        r.camera.lookAt(x,height,0);
        r.camera.updateProjectionMatrix();
      },{index,height});
      const name=`${before?'antes':'despues'}-${team}-${clip}.jpg`;
      await writeFile(out+'poses/'+name,await pixels(page,clip,phase*seconds));
    }
  }
}

await mkdir(out+'poses',{recursive:true});
try {
  const timing={};
  for (const before of [true,false]) {
    const page=await openStudio(before);
    if(process.argv.includes('--detalles')) {
      await details(page,before);
      await page.close();
      continue;
    }
    for (const clip of ['Walk','Run','Crouch_Walk','Prone_Idle','Prone_Crawl','Prone_To_Stand']) {
      const seconds=await duration(page,clip);
      const phases=clip==='Walk'||clip==='Run'||(v162&&clip==='Prone_Crawl')?[0,.125,.25,.375,.5,.625,.75,.875]:[.25,.5,.75];
      timing[clip]=phases.map(phase=>phase*seconds);
      for(const [index,t] of timing[clip].entries()) {
        await writeFile(out+`poses/${before?'antes':'despues'}-${clip}-${index}.jpg`,await pixels(page,clip,t,v162?(t-seconds*.5)*({Walk:1.4,Run:4.5,Prone_Crawl:1.6}[clip]??0):0,v162&&clip==='Prone_Crawl'));
      }
    }
    if(v162){
      // Three-quarter view of bag and cuff at the measured peak, same time in both assets.
      await page.evaluate(()=>{
        const r=window.review;
        r.showGrid=false;
        r.camera.left=-.62;r.camera.right=.62;r.camera.top=.3875;r.camera.bottom=-.3875;
        r.camera.position.set(-1.24,1.04,6);
        r.camera.lookAt(-1.24,1.02,0);r.camera.updateProjectionMatrix();
        r.actors[0].group.rotation.y=1.18;
        r.actors[3].group.visible=false;
      });
      await writeFile(out+`poses/${before?'antes':'despues'}-triangulo.jpg`,await pixels(page,'Run',31/240));
      await page.evaluate(()=>{
        const r=window.review;
        r.showGrid=true;
        r.camera.left=-3.2;r.camera.right=3.2;r.camera.top=1.6;r.camera.bottom=-1.6;
        r.camera.position.set(0,1.98,8);r.camera.lookAt(0,.94,0);r.camera.updateProjectionMatrix();
        r.actors[0].group.rotation.y=1.48;
        r.actors[3].group.visible=true;
      });
    }
    if(!before) {
      await film(page,'marcha-carrera',[['Walk',3],['Run',5]]);
      await film(page,'posturas',[['Stand_To_Crouch',1],['Crouch_Walk',4],['Crouch_To_Prone',1],
        ['Prone_Idle',1],['Prone_Crawl',6],['Prone_To_Stand',1]]);
    }
    await page.close();
  }
  if(!process.argv.includes('--detalles'))
    await writeFile(out+'poses/tiempos.json',JSON.stringify(timing,null,2));
} finally {
  await browser.close();
}
