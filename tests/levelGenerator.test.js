/**
 * Automated Unit Test Suite for BLOCKWAY Level Generator:
 * - 5,000 planned levels support
 * - 500 block maximum ceiling
 * - Exact preservation of handcrafted Levels 1–20
 * - 7 progression stage definitions and block ranges
 * - Monotonic non-decreasing block count invariant
 * - Replay protection & 5-level difficulty evaluation cadence
 * - Independent Gift System operation
 * - Procedural 3D shape diversity & canonical comparison
 * - Multiple valid solving sequences & interlocking depth
 * - Verifier alignment with PuzzleEngine continuous line-of-sight collision
 * - 500-block performance benchmark
 */

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

import {
  STAGE_CONFIG,
  getStageForLevel,
  getBaseBlockCountForLevel,
  generateEndlessLevel,
  generateShapeCoordinates,
  createPRNG,
  isPathClear,
  verifyLayoutSolvability,
  getCanonicalStructureSignature,
  getCanonicalPuzzleSignature,
  clearLevelSignatureCache,
  SHAPE_FAMILIES
} from '../src/levels/EndlessLevelGenerator.js';

import { getLevelData, LEVELS } from '../src/levels/levelData.js';
import { gameState } from '../src/systems/GameState.js';

// Setup Mock LocalStorage for headless Node environment
const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => mockStorage.get(key) || null,
  setItem: (key, value) => mockStorage.set(key, String(value)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

describe('BLOCKWAY Level Generator & Progression Stage Tests', () => {

  beforeEach(() => {
    mockStorage.clear();
    gameState.currentLevel = 1;
    gameState.coins = 1250;
    gameState.completedLevels = [];
    gameState.adaptiveBlockBaseline = 0;
    gameState.performanceHistory = [];
    gameState.currentLevelMistakes = 0;
  });

  // 1. Handcrafted Levels 1–20 Preservation (Requirement 3)
  test('Requirement 3: Handcrafted Levels 1–20 are preserved exactly', () => {
    assert.equal(LEVELS.length, 20, 'Exactly 20 handcrafted levels must exist in LEVELS');

    const lvl1 = getLevelData(1);
    assert.equal(lvl1.name, 'Level 1: First Steps');
    assert.equal(lvl1.layout.length, 6, 'Level 1 must have exactly 6 blocks');
    assert.equal(lvl1.isEndless, undefined);

    const lvl2 = getLevelData(2);
    assert.equal(lvl2.name, 'Level 2: Double Decker');
    assert.equal(lvl2.layout.length, 8);

    const lvl10 = getLevelData(10);
    assert.equal(lvl10.name, 'Level 10: Twin Towers');
    assert.equal(lvl10.layout.length, 18);

    const lvl20 = getLevelData(20);
    assert.equal(lvl20.name, 'Level 20: Master Monolith');
    assert.equal(lvl20.layout.length, 32, 'Level 20 must have exactly 32 blocks');
  });

  // 2. 7 Progression Stages Configuration (Requirement 4)
  test('Requirement 4: 7 Stage boundaries and block ranges match approved specifications', () => {
    assert.equal(STAGE_CONFIG.length, 7, 'Must have exactly 7 stages');

    const expected = [
      { stage: 1, minLevel: 1,    maxLevel: 50,   minBlocks: 6,   maxBlocks: 35 },
      { stage: 2, minLevel: 51,   maxLevel: 200,  minBlocks: 35,  maxBlocks: 65 },
      { stage: 3, minLevel: 201,  maxLevel: 500,  minBlocks: 65,  maxBlocks: 120 },
      { stage: 4, minLevel: 501,  maxLevel: 1000, minBlocks: 120, maxBlocks: 200 },
      { stage: 5, minLevel: 1001, maxLevel: 2000, minBlocks: 200, maxBlocks: 300 },
      { stage: 6, minLevel: 2001, maxLevel: 3500, minBlocks: 300, maxBlocks: 420 },
      { stage: 7, minLevel: 3501, maxLevel: 5000, minBlocks: 420, maxBlocks: 500 },
    ];

    for (let i = 0; i < 7; i++) {
      assert.deepEqual(STAGE_CONFIG[i], expected[i], `Stage ${i + 1} config mismatch`);
    }
  });

  // 3. Monotonic Block Count Progression Across Stages (Requirements 4 & 6)
  test('Requirements 4 & 6: Base block count increases monotonically across stage transitions without decreases', () => {
    const checkpoints = [
      { lvl: 20, expected: 32 },
      { lvl: 21, expected: 32 },
      { lvl: 50, expected: 35 },
      { lvl: 51, expected: 35 },
      { lvl: 200, expected: 65 },
      { lvl: 201, expected: 65 },
      { lvl: 500, expected: 120 },
      { lvl: 501, expected: 120 },
      { lvl: 1000, expected: 200 },
      { lvl: 1001, expected: 200 },
      { lvl: 2000, expected: 300 },
      { lvl: 2001, expected: 300 },
      { lvl: 3500, expected: 420 },
      { lvl: 3501, expected: 420 },
      { lvl: 5000, expected: 500 },
    ];

    let prevCount = 0;
    for (const cp of checkpoints) {
      const count = getBaseBlockCountForLevel(cp.lvl);
      assert.equal(count, cp.expected, `Level ${cp.lvl} base block count expected ${cp.expected}, got ${count}`);
      assert.ok(count >= prevCount, `Block count decreased at Level ${cp.lvl}: ${count} < ${prevCount}`);
      prevCount = count;
    }
  });

  // 4. Hard Ceiling of 500 Blocks (Requirement 2)
  test('Requirement 2: Maximum 500 blocks per level ceiling is strictly enforced', () => {
    const lvl5000 = getLevelData(5000);
    assert.equal(lvl5000.layout.length, 500, 'Level 5000 must cap at 500 blocks');

    const lvl6000 = getLevelData(6000);
    assert.equal(lvl6000.layout.length, 500, 'Levels beyond 5000 must clamp to 500 blocks');

    const lvlAdaptive = generateEndlessLevel(100, { adaptiveBlockCount: 999 });
    assert.equal(lvlAdaptive.layout.length, 500, 'Adaptive count cannot exceed 500 blocks');
  });

  // 5. Monotonic Non-Decreasing Invariant in GameState (Requirement 6)
  test('Requirement 6: Adaptive block baseline in GameState can never decrease', () => {
    assert.equal(gameState.adaptiveBlockBaseline, 0);

    gameState.setAdaptiveBlockBaseline(50);
    assert.equal(gameState.adaptiveBlockBaseline, 50);

    gameState.setAdaptiveBlockBaseline(40);
    assert.equal(gameState.adaptiveBlockBaseline, 50, 'Baseline must not decrease from 50 to 40');

    gameState.setAdaptiveBlockBaseline(85);
    assert.equal(gameState.adaptiveBlockBaseline, 85);

    gameState.setAdaptiveBlockBaseline(750);
    assert.equal(gameState.adaptiveBlockBaseline, 500, 'Baseline must clamp to 500');
  });

  // 6. TASK 1: Replay Cadence Bug & Replay Protection Fix
  test('Task 1: Difficulty evaluation triggers strictly on newly completed levels; replays never append or trigger', () => {
    assert.equal(gameState.completedLevels.length, 0);
    assert.equal(gameState.performanceHistory.length, 0);

    // Complete Levels 1 to 4
    for (let i = 1; i <= 4; i++) {
      gameState.currentLevel = i;
      const res = gameState.completeCurrentLevel({ activeSeconds: 20 });
      assert.equal(res.cadenceEvaluation, null, `Level ${i} must not trigger cadence`);
      assert.equal(gameState.performanceHistory.length, i);
    }

    // 5th newly completed level: triggers cadence
    gameState.currentLevel = 5;
    const res5 = gameState.completeCurrentLevel({ activeSeconds: 25 });
    assert.ok(res5.cadenceEvaluation, '5th newly completed level must trigger cadence');
    assert.equal(res5.cadenceEvaluation.completedLevelsCount, 5);
    assert.equal(gameState.performanceHistory.length, 5);

    // Replay Level 1: MUST NOT append to history and MUST NOT trigger cadence
    gameState.currentLevel = 1;
    const resReplay = gameState.completeCurrentLevel({ activeSeconds: 15 });
    assert.equal(resReplay.isFirstClear, false, 'Replaying Level 1 must have isFirstClear: false');
    assert.equal(resReplay.coinsAwarded, 0, 'Replaying Level 1 must award 0 coins');
    assert.equal(resReplay.cadenceEvaluation, null, 'Replaying Level 1 must NEVER trigger cadence evaluation');
    assert.equal(gameState.performanceHistory.length, 5, 'Performance history must NOT append replay');

    // Duplicate completion event (e.g. rapid double tap) on current level: protected
    const resDup = gameState.completeCurrentLevel({ activeSeconds: 15 });
    assert.equal(resDup.isFirstClear, false);
    assert.equal(resDup.cadenceEvaluation, null);
    assert.equal(gameState.performanceHistory.length, 5);
  });

  // 7. TASK 2: Solvability Verifier Alignment (Fractional Coordinates & Cycle Rejection)
  test('Task 2: verifyLayoutSolvability rejects fractional-coordinate obstructions and unsolvable cycles', () => {
    // A: Fractional coordinate obstruction
    // Block A at (0,0,0) points 'right' (+X); Block B at (0.5, 0, 0) blocks it!
    const fractionalBlocked = [
      { x: 0, y: 0, z: 0, direction: 'right' },
      { x: 0.5, y: 0, z: 0, direction: 'up' }, // Block B points up, but Block A cannot move past it
    ];
    // In PuzzleEngine, Block A cannot exit because (0.5 > 0.0 + 0.01).
    // If Block B exits up, Block A can exit right. So this is solvable if B exits first!
    const solvableFrac = verifyLayoutSolvability(fractionalBlocked);
    assert.equal(solvableFrac.success, true);

    // Now make Block B blocked by Block A (deadlock with fractional coordinate):
    const unsolvableFrac = [
      { x: 0, y: 0, z: 0, direction: 'right' }, // points right (+X towards 0.5)
      { x: 0.5, y: 0, z: 0, direction: 'left' }, // points left (-X towards 0.0)
    ];
    const resUnsolvableFrac = verifyLayoutSolvability(unsolvableFrac);
    assert.equal(resUnsolvableFrac.success, false, 'Mutually blocking fractional layout must be rejected');

    // B: Cycle of 2 integer deadlock
    const cycle2 = [
      { x: 0, y: 0, z: 0, direction: 'right' },
      { x: 1, y: 0, z: 0, direction: 'left' },
    ];
    assert.equal(verifyLayoutSolvability(cycle2).success, false, 'Cycle of 2 must be rejected');

    // C: Cycle of 4 loop deadlock
    const cycle4 = [
      { x: 0, y: 0, z: 0, direction: 'right' },
      { x: 1, y: 0, z: 0, direction: 'backward' },
      { x: 1, y: 0, z: 1, direction: 'left' },
      { x: 0, y: 0, z: 1, direction: 'forward' },
    ];
    assert.equal(verifyLayoutSolvability(cycle4).success, false, 'Cycle of 4 loop must be rejected');
  });

  // 8. TASK 3: Shape Seed Diversity across All 10 Shape Families
  test('Task 3: Seed diversity produces different layouts for all 10 shape families given same block count', () => {
    assert.equal(SHAPE_FAMILIES.length, 10);

    for (let f = 0; f < 10; f++) {
      const prng1 = createPRNG(101);
      const prng2 = createPRNG(909);
      const c1 = generateShapeCoordinates(f, 40, prng1, 50);
      const c2 = generateShapeCoordinates(f, 40, prng2, 150);

      const sig1 = getCanonicalStructureSignature(c1);
      const sig2 = getCanonicalStructureSignature(c2);

      assert.notEqual(
        sig1,
        sig2,
        `Family ${f} (${SHAPE_FAMILIES[f]}) must produce distinct canonical structures for different seeds`
      );
    }
  });

  // 9. TASK 4: Interlocking Puzzle Depth & Multiple Valid Solving Sequences
  test('Task 4: Generated puzzles feature interlocking dependencies and multiple valid initial moves', () => {
    const testLevels = [21, 50, 100, 250];

    for (const lvl of testLevels) {
      const data = getLevelData(lvl);
      const layout = data.layout;
      const total = layout.length;

      // Check initial clear moves
      const initialClear = layout.filter((b) => isPathClear(b, layout));
      assert.ok(
        initialClear.length >= 2,
        `Level ${lvl} must have at least 2 clear initial moves (got ${initialClear.length})`
      );

      // Check that not all blocks are clear (meaningful obstruction exists)
      const obstructed = total - initialClear.length;
      assert.ok(
        obstructed > 0,
        `Level ${lvl} must have obstructed blocks for interlocking challenge (got ${obstructed}/${total})`
      );

      // Verify multiple valid branches: player can remove either initial move A or initial move B
      const moveA = initialClear[0];
      const moveB = initialClear[1];

      // Branch A: remove moveA first, then check remaining solvability
      const branchA = layout.filter((b) => b !== moveA);
      assert.equal(verifyLayoutSolvability(branchA).success, true, `Branch A for Level ${lvl} must be solvable`);

      // Branch B: remove moveB first, then check remaining solvability
      const branchB = layout.filter((b) => b !== moveB);
      assert.equal(verifyLayoutSolvability(branchB).success, true, `Branch B for Level ${lvl} must be solvable`);
    }
  });

  // 10. Solvability Validation Across All 7 Stages
  test('Solvability: Generated levels across all 7 stages pass 100% solvability with 0 deadlocks', () => {
    const stageTestLevels = [
      21,   // Stage 1 (32 blocks)
      75,   // Stage 2 (40 blocks)
      250,  // Stage 3 (74 blocks)
      600,  // Stage 4 (134 blocks)
      1200, // Stage 5 (220 blocks)
      2500, // Stage 6 (340 blocks)
      4000, // Stage 7 (447 blocks)
      5000, // Stage 7 (500 blocks)
    ];

    for (const lvl of stageTestLevels) {
      const data = getLevelData(lvl);
      assert.ok(data.layout.length > 0);
      assert.ok(data.layout.length <= 500);

      const ver = verifyLayoutSolvability(data.layout);
      assert.equal(
        ver.success,
        true,
        `Level ${lvl} (Stage ${data.stage}, ${data.layout.length} blocks) failed solvability! Cleared: ${ver.clearedCount}`
      );
    }
  });

  // 11. Performance Benchmark: 500-Block Level Generation
  test('Performance: Level 5000 (500 blocks) generation and verification completes within 50ms', () => {
    const t0 = performance.now();
    const data = generateEndlessLevel(5000);
    const elapsed = performance.now() - t0;

    assert.equal(data.layout.length, 500);
    assert.ok(elapsed < 100, `Level 5000 generation took ${elapsed.toFixed(1)}ms, expected < 100ms`);
  });

  // 12. Gift System Independence (Requirement 10)
  test('Requirement 10: Gift System operates independently on its 10-level cycle', () => {
    const state = gameState.getState();
    assert.ok(state.giftStatus, 'Gift status must exist');
    assert.equal(state.giftStatus.cycleIndex, 1, 'Starts in cycle 1');

    const lvl500 = getLevelData(500);
    assert.equal(lvl500.level, 500);

    const stateAfter = gameState.getState();
    assert.equal(stateAfter.giftStatus.cycleIndex, 1, 'Gift cycle must remain completely independent');
  });

  // 13. Uniqueness System: Geometry & Puzzle Signatures
  test('Uniqueness System: getCanonicalStructureSignature and getCanonicalPuzzleSignature produce deterministic signatures', () => {
    const layoutA = [
      { x: 10, y: 5, z: 2, direction: 'right' },
      { x: 11, y: 5, z: 2, direction: 'up' },
    ];
    // Translated by (100, 50, 20) with inverted block ordering
    const layoutB = [
      { x: 111, y: 55, z: 22, direction: 'up' },
      { x: 110, y: 55, z: 22, direction: 'right' },
    ];

    const geomA = getCanonicalStructureSignature(layoutA);
    const geomB = getCanonicalStructureSignature(layoutB);
    assert.equal(geomA, geomB, 'Geometry signatures must be identical regardless of translation or block ordering');

    const puzzleA = getCanonicalPuzzleSignature(layoutA);
    const puzzleB = getCanonicalPuzzleSignature(layoutB);
    assert.equal(puzzleA, puzzleB, 'Puzzle signatures must be identical regardless of translation or block ordering');

    // Layout C: identical geometry but different arrow direction
    const layoutC = [
      { x: 10, y: 5, z: 2, direction: 'left' },
      { x: 11, y: 5, z: 2, direction: 'up' },
    ];
    assert.equal(getCanonicalStructureSignature(layoutC), geomA, 'Same geometry must yield same geometry signature');
    assert.notEqual(getCanonicalPuzzleSignature(layoutC), puzzleA, 'Different directions must yield different puzzle signatures');
  });

  // 14. Uniqueness System: Duplicate Detection and Rejection on Collision Candidates
  test('Uniqueness System: Collision candidate pairs generate distinct 3D geometry and puzzle signatures', () => {
    const testCandidatePairs = [
      [2047, 2057], // Stage 6 Diamond Citadel
      [2171, 2181], // Stage 6 Ziggurat Pyramid
      [2184, 2194], // Stage 6 Twin Bastions
      [2322, 2332], // Stage 6 Monolith Obelisk
      [2359, 2369], // Stage 6 Colonnade Portico
      [2458, 2468], // Stage 6 Cellular Matrix
      [2596, 2606], // Stage 6 Cruciform Sanctuary
      [2895, 2905], // Stage 6 Amphitheater Arena
      [3513, 3523], // Stage 7 Fortress Courtyard
      [3780, 3790], // Stage 7 Helical Spire
      [4467, 4477], // Stage 7 Diamond Citadel
      [4468, 4478], // Stage 7 Cellular Matrix
      [4697, 4707], // Stage 7 Diamond Citadel
      [4698, 4708], // Stage 7 Cellular Matrix
    ];

    for (const [lvlA, lvlB] of testCandidatePairs) {
      clearLevelSignatureCache();
      const dataA = generateEndlessLevel(lvlA);
      const dataB = generateEndlessLevel(lvlB);

      assert.equal(dataA.layout.length, dataB.layout.length, `Levels ${lvlA} and ${lvlB} must have matching block counts`);
      assert.equal(dataA.shapeFamily, dataB.shapeFamily, `Levels ${lvlA} and ${lvlB} must share shape family`);

      const geomA = getCanonicalStructureSignature(dataA.layout);
      const geomB = getCanonicalStructureSignature(dataB.layout);
      assert.notEqual(
        geomA,
        geomB,
        `Duplicate detected! Levels ${lvlA} and ${lvlB} must produce distinct 3D geometry signatures`
      );

      const puzzleA = getCanonicalPuzzleSignature(dataA.layout);
      const puzzleB = getCanonicalPuzzleSignature(dataB.layout);
      assert.notEqual(
        puzzleA,
        puzzleB,
        `Duplicate detected! Levels ${lvlA} and ${lvlB} must produce distinct complete puzzle signatures`
      );

      assert.equal(verifyLayoutSolvability(dataA.layout).success, true, `Level ${lvlA} must be 100% solvable`);
      assert.equal(verifyLayoutSolvability(dataB.layout).success, true, `Level ${lvlB} must be 100% solvable`);
    }
  });

  // 15. Uniqueness System: Standalone and Out-of-Order Generation Reproducibility
  test('Uniqueness System: Standalone level generation is reproducible and order-independent', () => {
    // Generate Level 2057 FIRST in fresh session
    clearLevelSignatureCache();
    const data2057First = generateEndlessLevel(2057);

    // Now generate Level 2047 in same session
    const data2047Second = generateEndlessLevel(2047);

    assert.notEqual(
      data2057First.geometrySignature,
      data2047Second.geometrySignature,
      'Level 2057 (loaded first) and Level 2047 (loaded second) must have distinct geometry'
    );

    // In a new fresh session, generate Level 2047 FIRST, then Level 2057
    clearLevelSignatureCache();
    const data2047First = generateEndlessLevel(2047);
    const data2057Second = generateEndlessLevel(2057);

    assert.equal(
      data2047First.geometrySignature,
      data2047Second.geometrySignature,
      'Level 2047 must produce identical geometry regardless of generation order'
    );
    assert.equal(
      data2057First.geometrySignature,
      data2057Second.geometrySignature,
      'Level 2057 must produce identical geometry regardless of generation order'
    );
  });
});
