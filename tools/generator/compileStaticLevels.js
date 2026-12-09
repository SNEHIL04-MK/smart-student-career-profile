/**
 * BLOCKWAY — Static Level Catalog Compiler (Levels 1–1,000)
 *
 * Compiles the verified, deterministic, versioned static level data for Version 1.0.
 *
 * Requirements:
 *  - Exactly 1,000 levels.
 *  - Stages 1–4 (Level 1: 6 blocks up to Level 1,000: 200 blocks).
 *  - Hard limit: No level exceeds 200 blocks.
 *  - Handcrafted Levels 1–3: Completely unchanged.
 *  - Handcrafted Levels 4–20: Preserved original block counts, themes, and minimal remediation (Option A).
 *  - Procedural Levels 21–1,000: Deterministic generation with unique 3D geometries and puzzle configurations.
 *  - Rule A (<= 2 same direction per line).
 *  - Rule B (Zero face-to-face opposing arrows at any distance).
 *  - Rule C (No artificial line-length limits).
 *  - 100% PuzzleEngine continuous line-of-sight solvability with 0 deadlocks.
 *
 * Exports JSON catalog to: src/data/levels_1_1000.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

import { getRemediatedLevels1to20 } from './RemediateHandcraftedLevels.js';
import { generateDeterministicPuzzle, getApprovedBlockCount, getStageForLevel, STAGE_CONFIG } from './PuzzleGenerator.js';
import { validateAllRules, getCanonicalGeometrySignature, getCanonicalPuzzleSignature } from './PuzzleValidator.js';
import { ENDLESS_THEMES } from '../../src/levels/EndlessLevelGenerator.js';
import { rewardSystem } from '../../src/systems/RewardSystem.js';

console.log('================================================================');
console.log('BLOCKWAY: COMPILING STATIC LEVEL DATA (LEVELS 1–1,000)');
console.log('================================================================\n');

const startTime = performance.now();
const compiledLevels = [];
const geoSignatures = new Set();
const puzzleSignatures = new Set();

// ---------------------------------------------------------------------------
// 1. Handcrafted Levels 1–20
// ---------------------------------------------------------------------------
console.log('Compiling Handcrafted Levels 1–20...');
const handcrafted = getRemediatedLevels1to20();

for (const h of handcrafted) {
  const val = validateAllRules(h.layout);
  if (!val.valid) {
    throw new Error(`Handcrafted Level ${h.level} failed validation: ${val.errors.join('; ')}`);
  }

  const geoSig = val.signatures.geometry;
  const puzSig = val.signatures.puzzle;

  if (geoSignatures.has(geoSig)) {
    throw new Error(`Duplicate geometry signature in Handcrafted Level ${h.level}`);
  }
  if (puzzleSignatures.has(puzSig)) {
    throw new Error(`Duplicate puzzle signature in Handcrafted Level ${h.level}`);
  }

  geoSignatures.add(geoSig);
  puzzleSignatures.add(puzSig);

  compiledLevels.push({
    level: h.level,
    name: h.name,
    stage: 1,
    blockCount: h.blockCount,
    color: h.color,
    colorHex: h.colorHex,
    rewardCoins: h.rewardCoins,
    giftIncrement: h.giftIncrement || 25,
    layout: h.layout,
    geometrySignature: geoSig,
    puzzleSignature: puzSig,
    peelLayers: val.tierResults.solvability.totalLayers,
    initialClearRatio: Number((val.tierResults.solvability.initialClearRatio * 100).toFixed(1)),
    isHandcrafted: true,
  });
}
console.log(`Handcrafted Levels 1–20 compiled successfully (${compiledLevels.length}/20).\n`);

// ---------------------------------------------------------------------------
// 2. Procedural Levels 21–1,000
// ---------------------------------------------------------------------------
console.log('Synthesizing & Compiling Procedural Levels 21–1,000...');

for (let lvl = 21; lvl <= 1000; lvl++) {
  const stageInfo = getStageForLevel(lvl);
  const targetCount = getApprovedBlockCount(lvl);

  if (targetCount > 200) {
    throw new Error(`Level ${lvl} exceeds Version 1.0 limit of 200 blocks! Target: ${targetCount}`);
  }

  const puzzle = generateDeterministicPuzzle(lvl, {
    blockCount: targetCount,
    existingGeoSignatures: geoSignatures,
    existingPuzzleSignatures: puzzleSignatures,
    maxAttempts: 60,
  });

  if (!puzzle.success || !puzzle.layout) {
    throw new Error(`Failed to synthesize Level ${lvl}: ${puzzle.error}`);
  }

  const val = validateAllRules(puzzle.layout);
  if (!val.valid) {
    throw new Error(`Level ${lvl} failed validation: ${val.errors.join('; ')}`);
  }

  const geoSig = val.signatures.geometry;
  const puzSig = val.signatures.puzzle;

  if (geoSignatures.has(geoSig)) {
    throw new Error(`Duplicate geometry signature in Level ${lvl}`);
  }
  if (puzzleSignatures.has(puzSig)) {
    throw new Error(`Duplicate puzzle signature in Level ${lvl}`);
  }

  geoSignatures.add(geoSig);
  puzzleSignatures.add(puzSig);

  const themeIndex = (lvl - 21) % ENDLESS_THEMES.length;
  const theme = ENDLESS_THEMES[themeIndex];
  const rewardCoins = rewardSystem.getLevelReward(lvl, { blockCount: puzzle.blockCount });

  compiledLevels.push({
    level: lvl,
    name: `${puzzle.archetype} ${lvl}`,
    stage: stageInfo.stage,
    blockCount: puzzle.blockCount,
    color: theme.color,
    colorHex: theme.colorHex,
    rewardCoins,
    giftIncrement: 20,
    layout: puzzle.layout,
    geometrySignature: geoSig,
    puzzleSignature: puzSig,
    peelLayers: val.tierResults.solvability.totalLayers,
    initialClearRatio: Number((val.tierResults.solvability.initialClearRatio * 100).toFixed(1)),
    isHandcrafted: false,
    archetype: puzzle.archetype,
  });

  if (lvl % 100 === 0) {
    console.log(`[Compiled] Level ${lvl}/1000 | Stage ${stageInfo.stage} | Blocks: ${puzzle.blockCount} | Peeling Layers: ${val.tierResults.solvability.totalLayers}`);
  }
}

// ---------------------------------------------------------------------------
// 3. Validation & Catalog Assembly
// ---------------------------------------------------------------------------
if (compiledLevels.length !== 1000) {
  throw new Error(`Expected exactly 1000 levels, got ${compiledLevels.length}`);
}

const maxBlocksFound = Math.max(...compiledLevels.map(l => l.blockCount));
if (maxBlocksFound > 200) {
  throw new Error(`Maximum block count across Version 1.0 exceeds 200! Found: ${maxBlocksFound}`);
}

const catalog = {
  version: '1.0.0',
  format: 'blockway-level-catalog',
  compiledAt: new Date().toISOString(),
  totalLevels: compiledLevels.length,
  maxBlocks: maxBlocksFound,
  stages: [
    { stage: 1, levels: '1–50',   minBlocks: 6,   maxBlocks: 35 },
    { stage: 2, levels: '51–200',  minBlocks: 35,  maxBlocks: 65 },
    { stage: 3, levels: '201–500', minBlocks: 65,  maxBlocks: 120 },
    { stage: 4, levels: '501–1000',minBlocks: 120, maxBlocks: 200 }
  ],
  levels: compiledLevels
};

const outputDir = path.resolve('src/data');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const outputPath = path.join(outputDir, 'levels_1_1000.json');
fs.writeFileSync(outputPath, JSON.stringify(catalog), 'utf8');

const duration = ((performance.now() - startTime) / 1000).toFixed(2);
const fileSizeMB = (fs.statSync(outputPath).size / (1024 * 1024)).toFixed(2);

console.log('\n================================================================');
console.log(`COMPILATION COMPLETE IN ${duration}s`);
console.log(`Total Levels: ${catalog.totalLevels}`);
console.log(`Max Blocks: ${catalog.maxBlocks} (<= 200)`);
console.log(`Unique Geometries: ${geoSignatures.size}/1000`);
console.log(`Unique Puzzle Configurations: ${puzzleSignatures.size}/1000`);
console.log(`Output File: ${outputPath} (${fileSizeMB} MB)`);
console.log('================================================================\n');
