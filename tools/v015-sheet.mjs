import {chromium} from 'playwright-core';import{writeFile}from'node:fs/promises';
const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--enable-unsafe-swiftshader']});try{
 const p=await b.newPage({viewport:{width:1280,height:800}});p.on('pageerror',e=>console.error(e));await p.goto('http://127.0.0.1:3240/tools/v015-review.html');await p.waitForFunction(()=>window.ready,null,{timeout:120000});
 await p.screenshot({path:'docs/evidence/V01.5/lamina-personajes.jpg',quality:94});
 await writeFile('docs/evidence/V01.5/deformacion.json',JSON.stringify(await p.evaluate(()=>window.review.audit()),null,2));
 for(const clip of ['Walk','Run','Crouch_Walk','Stand_To_Prone','Prone_Idle','Prone_Crawl','Prone_To_Stand']){await p.evaluate(c=>window.review.pose(c,.3),clip);await p.screenshot({path:'docs/evidence/V01.5/lamina-'+clip+'.jpg',quality:90});}
}finally{await b.close();}
