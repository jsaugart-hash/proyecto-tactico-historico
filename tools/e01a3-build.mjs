import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const directory = 'client/dist';
const paths = ['E01A.2','E01A.3'].map((version) => `${directory}/Madrid-1180-${version}.html`);
const previous = await Promise.all(paths.map((path) => readFile(path).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
})));

try {
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','client'],{stdio:'inherit'});
} finally {
  await mkdir(directory,{recursive:true});
  await Promise.all(paths.map((path,index) => previous[index] && writeFile(path,previous[index])));
}
