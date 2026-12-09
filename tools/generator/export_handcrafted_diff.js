import fs from 'node:fs';
import path from 'node:path';
import { LEVELS } from '../../src/levels/levelData.js';
import { getRemediatedLevels1to20 } from './RemediateHandcraftedLevels.js';
import { validateAllRules } from './PuzzleValidator.js';

const remediated = getRemediatedLevels1to20();
const outputData = [];

for (let lvl = 4; lvl <= 20; lvl++) {
  const orig = LEVELS[lvl - 1];
  const rem = remediated.find(r => r.level === lvl);

  const origVal = validateAllRules(orig.layout);
  const remVal = validateAllRules(rem.layout);

  outputData.push({
    level: lvl,
    name: orig.name,
    colorHex: orig.colorHex || '#2563EB',
    original: {
      blockCount: orig.layout.length,
      layout: orig.layout,
      valid: origVal.valid,
      errors: origVal.errors
    },
    remediated: {
      blockCount: rem.blockCount,
      layout: rem.layout,
      valid: remVal.valid,
      errors: remVal.errors,
      structuralChanges: rem.structuralChanges,
      directionalChanges: rem.directionalChanges
    }
  });
}

const outPath = path.join(process.cwd(), 'tools', 'generator', 'handcrafted_diff_4_20.json');
fs.writeFileSync(outPath, JSON.stringify(outputData, null, 2));
console.log('Exported handcrafted diff to:', outPath);
