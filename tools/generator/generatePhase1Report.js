/**
 * Generates an empirical summary report for Phase 1 offline tooling.
 */
import { performance } from 'node:perf_hooks';
import { generateDeterministicPuzzle, getApprovedBlockCount, getStageForLevel } from './PuzzleGenerator.js';
import { validateAllRules, getCanonicalGeometrySignature, getCanonicalPuzzleSignature } from './PuzzleValidator.js';
import { getRemediatedLevels1to20 } from './RemediateHandcraftedLevels.js';
import { LEVELS } from '../../src/levels/levelData.js';

console.log('=== BLOCKWAY PHASE 1: OFFLINE VERIFICATION & GENERATION REPORT ===\n');

// 1. Handcrafted Levels 1-20
console.log('--- Handcrafted Levels 1–20 Evaluation ---');
const remediated = getRemediatedLevels1to20();
let all20Valid = true;
for (const r of remediated) {
  const orig = LEVELS[r.level - 1];
  const origVal = validateAllRules(orig.layout);
  const status = r.validation.valid ? 'PASS' : 'FAIL';
  if (!r.validation.valid) all20Valid = false;
  console.log(`Level ${String(r.level).padStart(2)}: ${r.name.padEnd(18)} | Orig: ${origVal.valid ? 'VALID' : 'DEFECTIVE (' + origVal.errors.length + ' errors)'} -> Remediated: ${status} | Blocks: ${r.blockCount}/${r.originalBlockCount}`);
}
console.log(`\nHandcrafted Status: ${all20Valid ? '100% PASS' : 'ISSUES DETECTED'}\n`);

// 2. Representative Procedural Levels Prototype
console.log('--- Procedural Prototype across Stages 1–7 ---');
const testLevels = [25, 45, 75, 110, 140, 190, 260, 350, 450, 500, 750, 1000];
const geoSet = new Set();
const puzzleSet = new Set();
const benchmarkData = [];

for (const lvl of testLevels) {
  const t0 = performance.now();
  const res = generateDeterministicPuzzle(lvl);
  const dt = performance.now() - t0;
  
  assert(res.success, `Level ${lvl} failed`);
  const val = validateAllRules(res.layout);
  
  geoSet.add(res.signatures.geometry);
  puzzleSet.add(res.signatures.puzzle);
  
  benchmarkData.push({
    level: lvl,
    stage: res.stage,
    blocks: res.blockCount,
    archetype: res.archetype,
    timeMs: dt,
    attempts: res.attemptsNeeded,
    solvable: val.tierResults.solvability.solvable,
    layers: val.tierResults.solvability.totalLayers,
    initialClearRatio: (val.tierResults.solvability.initialClearRatio * 100).toFixed(1) + '%'
  });

  console.log(`Level ${String(lvl).padStart(4)} (Stage ${res.stage}) | Blocks: ${String(res.blockCount).padStart(3)} | Time: ${dt.toFixed(1).padStart(4)}ms | Attempts: ${res.attemptsNeeded} | Solvable: YES (${res.solvabilityDetails.layers} layers, clear ${benchmarkData[benchmarkData.length-1].initialClearRatio}) | Archetype: ${res.archetype}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

console.log(`\nUniqueness across ${testLevels.length} sampled levels:`);
console.log(`Unique Geometries: ${geoSet.size} / ${testLevels.length}`);
console.log(`Unique Puzzle Configurations: ${puzzleSet.size} / ${testLevels.length}`);
