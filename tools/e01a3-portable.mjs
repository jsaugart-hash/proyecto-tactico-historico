import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const dir = 'client/dist';
const html=await readFile(join(dir,'index.html'),'utf8');
const script=html.match(/<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/);
const style=html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/);
assert.ok(script && style,'Se esperaba la salida JS y CSS de Vite');
const code=await readFile(join(dir,script[1]),'utf8');
const css=await readFile(join(dir,style[1]),'utf8');
const embedded={};
for(const name of [
  'recinto-visual.glb','recinto-colision.glb','viajero.glb',
  'oficios-visual.glb','oficios-colision.glb','viajero-lod.glb',
]){
  embedded[name]=(await readFile(join(dir,'assets/e01a',name))).toString('base64');
}
const notices=await Promise.all([
  readFile('node_modules/three/LICENSE','utf8'),
  readFile('node_modules/meshoptimizer/LICENSE.md','utf8'),
]);
const bundle=html
  .replace(script[0],()=>`<script>window.pthEmbeddedAssets=${JSON.stringify(embedded)}</script>\n<script type="module">\n${code.replace(/<\/script/gi,'<\\/script')}\n</script>`)
  .replace(style[0],()=>`<style>\n${css}\n</style>`)
  .replace("</body>",`<script type="text/plain" id="license-notices">\n${notices.join("\n\n")}\n</script>\n</body>`);
const output=join(dir,'Madrid-1180-E01A.3.html');
await writeFile(output,bundle);
console.log(output);
