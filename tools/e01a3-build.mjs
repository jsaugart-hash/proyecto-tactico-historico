import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const directory = 'client/dist';
const path = `${directory}/Madrid-1180-E01A.2.html`;
const previous = await readFile(path).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
});

try {
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','client'],{stdio:'inherit'});
} finally {
  if (previous) {
    await mkdir(directory,{recursive:true});
    await writeFile(path,previous);
  }
}
