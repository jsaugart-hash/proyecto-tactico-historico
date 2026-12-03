import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = 'client/dist';
const version = process.argv[2] ?? 'E01A.5';
const screenshots = {
  'E01A.5': '00-comparativa-E01A.5.png',
  'E01A.6': '01-despues-16m.png',
  'E01A.7': '01-despues-16m.png',
  'E01A.7.1': '01-despues-16m.png',
};
assert.ok(Object.hasOwn(screenshots, version), 'Versión portátil desconocida');
const html=await readFile(join(dir,'index.html'),'utf8');
const script=html.match(/<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/);
const style=html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/);
assert.ok(script && style,'Se esperaba la salida JS y CSS de Vite');
const code=await readFile(join(dir,script[1]),'utf8');
const css=await readFile(join(dir,style[1]),'utf8');
const basisDefaults=/new URL\([`"'](?:\/|\.\/)?assets\/basis_transcoder-[\w-]+\.(js|wasm)[`"'],[`"']{2}\+import\.meta\.url\)\.toString\(\)/g;
assert.equal([...code.matchAll(basisDefaults)].length,2,'Se esperaban dos rutas de respaldo de Basis en Vite');
// The scene supplies its own embedded Basis files. These unused defaults must
// also be origin-independent when a local preview hosts the document itself.
const portableCode=code.replace(basisDefaults,(_,extension)=>JSON.stringify(`/pth-basis/basis_transcoder.${extension}`));
const screenshot=fileURLToPath(new URL(`../docs/evidence/${version}/${screenshots[version]}`,import.meta.url));
const preview=execFileSync('magick',[screenshot,'-resize','1440x>','-strip','-quality','83','jpeg:-']).toString('base64');
const previewStyle=`
  .portable-preview { position: absolute; inset: 0; margin: 0; display: grid; place-items: center; overflow: hidden; }
  .portable-preview img { width: 100%; height: 100%; object-fit: contain; }
  #status { z-index: 3; }
  #status[hidden] + .portable-preview { display: none; }
  #viewer:has(.portable-preview):has(#status:not([hidden])) :is(.view-panel,.map-panel,.toolbar,.touch-pad) { display: none; }
`;
const embedded={};
for(const name of [
  'recinto-visual.glb','recinto-colision.glb',
  ...(['E01A.7','E01A.7.1'].includes(version)
    ? ['viajero-e01a7.glb','mercader-e01a7.glb','mercader-lod-e01a7.glb']
    : ['viajero.glb']),
  'oficios-e01a5.glb','oficios-colision.glb','viajero-lod-e01a5.glb',
  'oficios-morning.hdr','oficios-evening.hdr','oficios-soft.hdr',
]){
  embedded[name]=(await readFile(join(dir,'assets/e01a',name))).toString('base64');
}
const notices=await Promise.all([
  readFile('node_modules/three/LICENSE','utf8'),
  readFile('node_modules/meshoptimizer/LICENSE.md','utf8'),
  readFile(new URL('licenses/basis-universal.txt',import.meta.url),'utf8'),
]);
const bundle=html
  .replace(script[0],()=>`<script>window.pthEmbeddedAssets=${JSON.stringify(embedded)}</script>\n<script type="module">\n${portableCode.replace(/<\/script/gi,'<\\/script')}\n</script>`)
  .replace(style[0],()=>`<style>\n${css}\n${previewStyle}\n</style>`)
  .replace('</main>',`  <figure class="portable-preview"><img src="data:image/jpeg;base64,${preview}" alt="Vista táctica de la Plaza de los Oficios en ${version}" /></figure>
      <noscript><style>#status { display: none; }</style><p class="status" style="z-index: 3">La vista 3D necesita JavaScript y WebGL 2.</p></noscript>
    </main>`)
  .replace("</body>",`<script type="text/plain" id="license-notices">\n${notices.join("\n\n")}\n</script>\n</body>`);
const output=join(dir,`Madrid-1180-${version}.html`);
await writeFile(output,bundle);
console.log(output);
