import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright-core';import{writeFile,mkdir}from'node:fs/promises';
const out=process.env.V01_EVIDENCE_DIR??'docs/evidence/V01.5.1/';const prefix=process.argv[2]??'';await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--enable-unsafe-swiftshader']});try{
 const p=await b.newPage({viewport:{width:1280,height:800}});p.on('pageerror',e=>{throw e});
 if(process.env.V0151_BASELINE==='1')for(const team of ['comuneros','realistas']){
  const body=execFileSync('git',['show','641863fac1099ed2ac5e163a50eee67b7fe660c4:client/public/assets/villalar/'+team+'.glb'],{maxBuffer:10*1024*1024});await p.route('**/client/public/assets/villalar/'+team+'.glb',route=>route.fulfill({body,contentType:'model/gltf-binary'}));
 }
 await p.goto('http://127.0.0.1:3240/tools/v015-review.html');await p.waitForFunction(()=>window.ready,null,{timeout:120000});await p.locator('header').evaluate((el,label)=>el.textContent=label,process.env.V01_SHEET_LABEL??(process.env.V0151_BASELINE==='1'?'Villalar, 1521 · V01.5 · Comunero / Realista':'Villalar, 1521 · V01.5.1 · Comunero / Realista'));
 if(process.env.V01_AUDIT_CLONES==='1'){
  const audit=await p.evaluate(async()=>{
   const {clone}=await import('three/addons/utils/SkeletonUtils.js');
   const {AnimationMixer}=await import('three');
   return window.review.actors.filter((_,index)=>index%3===0).map(({team,model})=>{
    const a=clone(model.scene),b=clone(model.scene);
    const skin=root=>root.getObjectByProperty('isSkinnedMesh',true);
    const source=skin(model.scene),left=skin(a),right=skin(b);
    a.updateMatrixWorld(true);
    b.updateMatrixWorld(true);
    const initial=right.skeleton.bones.map(bone=>bone.matrixWorld.clone());
    const mixer=new AnimationMixer(a);
    const clip=model.animations.find(item=>item.name==='Prone_Crawl');
    mixer.clipAction(clip).play();
    mixer.setTime(clip.duration*.4);
    a.updateMatrixWorld(true);
    b.updateMatrixWorld(true);
    const sockets=['Socket_Head','Socket_Back','Socket_LeftHand','Socket_RightHand'];
    const valid=sockets.every(name=>{
     const node=a.getObjectByName(name);
     return node&&node!==b.getObjectByName(name)&&node.matrixWorld.elements.every(Number.isFinite);
    });
    const isolated=left.skeleton.bones.every((bone,i)=>bone!==right.skeleton.bones[i]&&bone!==source.skeleton.bones[i])
     &&right.skeleton.bones.every((bone,i)=>bone.matrixWorld.equals(initial[i]))
     &&left.skeleton.bones.some((bone,i)=>!bone.matrixWorld.equals(initial[i]));
    if(!valid||!isolated)throw Error('Clonado o sockets: '+team);
    return {team,joints:left.skeleton.bones.length,sockets,isolated};
   });
  });
  await writeFile(out+'clonado.json',JSON.stringify(audit,null,2));
 }
 await p.screenshot({path:out+prefix+'lamina-personajes.jpg',quality:94});
 for(const clip of ['Walk','Run','Crouch_Walk','Stand_To_Prone','Prone_Idle','Prone_Crawl','Prone_To_Stand']){await p.evaluate(c=>{const r=window.review;const duration=r.actors[0].model.animations.find(a=>a.name===c).duration;r.pose(c,duration*.5);},clip);await p.screenshot({path:out+prefix+'lamina-'+clip+'.jpg',quality:94});}
 await p.evaluate(()=>{const r=window.review;r.actors[2].group.rotation.y=-Math.PI/2;r.actors[5].group.rotation.y=-Math.PI/2;r.pose('Idle_Stand',.5);});
 await p.screenshot({path:out+prefix+'lamina-lateral-opuesta.jpg',quality:94});
 // Close views use the exact same material pipeline and integrated GLB.
 for(const [team,index] of [['comuneros',0],['realistas',3]]){
  await p.evaluate(i=>{const r=window.review;r.actors.forEach((a,j)=>{a.group.visible=j===i;a.group.position.set(0,0,0);a.group.rotation.y=0;});r.pose('Idle_Stand',.5);},index);
  for(const [name,y,span,yaw] of [['rostro',1.64,.52,-.30],['manos',.86,.52,-.30],['caida-lateral',1.28,1.05,Math.PI/2]]){
   await p.evaluate(({y,span,yaw,index})=>{const r=window.review;r.actors[index].group.rotation.y=yaw;r.camera.left=-span*.8;r.camera.right=span*.8;r.camera.top=span*.5;r.camera.bottom=-span*.5;r.camera.position.set(0,y+.04,6);r.camera.lookAt(0,y,0);r.camera.updateProjectionMatrix();r.renderer.render(r.scene,r.camera);},{y,span,yaw,index});
   await p.screenshot({path:out+prefix+team+'-'+name+'.jpg',quality:94});
  }
 }
}finally{await b.close();}
