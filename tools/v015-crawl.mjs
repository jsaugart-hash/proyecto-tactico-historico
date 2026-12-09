import {chromium} from 'playwright-core';import{writeFile}from'node:fs/promises';
const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--enable-unsafe-swiftshader']});try{
 const p=await b.newPage({viewport:{width:640,height:400}});await p.goto('http://127.0.0.1:3240/tools/v015-review.html');await p.waitForFunction(()=>window.ready,null,{timeout:120000});
 await p.evaluate(()=>{
  const r=window.review;r.renderer.setSize(640,400);r.camera.left=-2.2;r.camera.right=2.2;r.camera.top=1.375;r.camera.bottom=-1.375;r.camera.position.set(0,4,7);r.camera.lookAt(0,.35,0);r.camera.updateProjectionMatrix();
  r.actors.forEach((a,i)=>{a.group.visible=i===0||i===3;if(a.group.visible){a.group.position.set(i===0?-.95:.95,0,0);a.group.rotation.y=.35;}});
  r.pose('Prone_Crawl',0);let last=performance.now();
  function loop(now){const dt=(now-last)/1000;last=now;r.actors.forEach(a=>a.mixer.update(dt));r.renderer.render(r.scene,r.camera);requestAnimationFrame(loop);}requestAnimationFrame(loop);
  const chunks=[];const recorder=new MediaRecorder(r.renderer.domElement.captureStream(24),{mimeType:'video/webm;codecs=vp8'});recorder.ondataavailable=e=>chunks.push(e.data);recorder.start(500);
  window.stopFilm=()=>new Promise(resolve=>{recorder.onstop=()=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks));};recorder.stop();});
 });
 await p.waitForTimeout(10000);await writeFile((process.env.V0151==='1'?'docs/evidence/V01.5.1/':'docs/evidence/V01.5/')+'ciclo-reptado.webm',Buffer.from(await p.evaluate(()=>window.stopFilm()),'base64'));
}finally{await b.close();}
