import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'e01a-baseline-'));
const archive = execFileSync('git', ['archive', 'e01a-restauracion'], { maxBuffer: 128 << 20 });
execFileSync('tar', ['-x', '-C', root], { input: archive });
symlinkSync(join(process.cwd(), 'node_modules'), join(root, 'node_modules'), 'dir');

// This temporary checkout changes only experiment controls. Its geometry,
// rendering, quality presets and production dependencies come from the tag.
const path = join(root, 'client/engine/scene.ts');
const original = readFileSync(path, 'utf8');
const anchor = "  let view: View = 'tactical';";
if (!original.includes(anchor)) throw new Error('La revisión E01A no coincide con el instrumental');
const patched = original
  .replace(anchor, `${anchor}\n  let freezeActors = false;`)
  .replace('    updatePlayer(dt);', '    if (!freezeActors) updatePlayer(dt);')
  .replace("    if (view === 'crowd') {\n      const time", "    if (view === 'crowd' && !freezeActors) {\n      const time")
  .replace('      for (const [index, character] of extras) {\n        const [x,z]',
    '      for (const [index, character] of extras) {\n        if (!character.root.visible) continue;\n        const [x,z]')
  .replace('    rig, world, player, information, stats, selectView, applyQuality,', `
    rig, world, player, information, stats, selectView, applyQuality,
    setCrowdCount(count: number) {
      let visible = 1;
      for (const character of extras.values()) character.root.visible = view === 'crowd' && visible++ < count;
    },
    freezeActors() {
      freezeActors = true;
      player.mixer.setTime(.34);
      for (const [index, character] of extras) {
        const [x,z] = crowdFormation[index];
        character.root.position.set(x,0,z);
        character.root.rotation.y = Math.PI * (index * .39 - .5);
        character.mixer.setTime(index * .137);
      }
    },
  `);
writeFileSync(path,patched);
execFileSync('npm',['run','build'],{cwd:root,stdio:'inherit'});
console.log(join(root, 'client/dist'));
