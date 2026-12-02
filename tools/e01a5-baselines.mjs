import { execFileSync } from 'node:child_process';
import { mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const versions = [
  ['E01A','e01a-restauracion'],
  ['E01A.2','e01a.2-restauracion'],
  ['E01A.3','e01a.3-restauracion'],
];
for (const [label,tag] of versions) {
  const directory=mkdtempSync(join(tmpdir(),`plaza-${label}-`));
  const args=['archive',tag,'client','tools','package.json','package-lock.json'];
  const archive=execFileSync('git',args,{maxBuffer:96<<20});
  execFileSync('tar',['-x','-C',directory],{input:archive});
  symlinkSync(join(process.cwd(),'node_modules'),join(directory,'node_modules'),'dir');
  execFileSync('npm',['run','build'],{cwd:directory,stdio:'inherit'});
  console.log(`BASELINE ${label} ${join(directory,'client/dist')}`);
}
