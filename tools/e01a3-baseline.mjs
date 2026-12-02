import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { plazaFormation, plazaSpawn } from '../client/engine/premium.ts';

const directory = mkdtempSync(join(tmpdir(), 'e01a2-base-'));
const archive = execFileSync('git',['archive','e01a.2-restauracion','client','package.json','package-lock.json'],{maxBuffer:96<<20});
execFileSync('tar',['-x','-C',directory],{input:archive});
symlinkSync(join(process.cwd(),'node_modules'),join(directory,'node_modules'),'dir');
const file=join(directory,'client/engine/scene.ts');
const source=readFileSync(file,'utf8');
const spawn=/const SPAWN: \[number, number, number\] = \[[^\]]+\];/;
const formation=/const crowdFormation: Array<\[number, number\]> = \[[\s\S]*?\n\];/;
assert.ok(spawn.test(source) && formation.test(source));
writeFileSync(file,source.replace(spawn,`const SPAWN: [number, number, number] = ${JSON.stringify(plazaSpawn)};`)
  .replace(formation,`const crowdFormation: Array<[number, number]> = ${JSON.stringify(plazaFormation)};`));
execFileSync('npm',['run','build'],{cwd:directory,stdio:'inherit'});
console.log(join(directory,'client/dist'));
