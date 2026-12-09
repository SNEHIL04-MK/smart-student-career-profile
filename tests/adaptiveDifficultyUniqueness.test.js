/**
 * Comprehensive Automated Test Suite for BLOCKWAY:
 * Integration of Adaptive Difficulty System with 5,000-Level Uniqueness System.
 *
 * Covers 12 Approved Audit Categories:
 * 1. Struggling player retains current block count unchanged
 * 2. Complexity reduction without reducing block count (more initial clear blocks, shallower peeling depth)
 * 3. Improving player increases complexity and allows block count progression
 * 4. Block count never decreases across all transitions
 * 5. Adaptive variants differ in geometry from baseline levels
 * 6. Duplicate detection rejects collisions with all 4,980 baseline levels
 * 7. Duplicate detection rejects collisions with saved player history
 * 8. Deterministic regeneration after refresh (same saved level produces same puzzle)
 * 9. Solvability of all adaptive variants under PuzzleEngine continuous collision rules
 * 10. Gift progress runs independently of adaptive difficulty changes
 * 11. Performance evaluation triggers strictly every 5 completed levels (replays never trigger)
 * 12. 500-block ceiling performance benchmark (< 50ms)
 */

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

import {
  STAGE_CONFIG,
  getStageForLevel,
  getBaseBlockCountForLevel,
  generateEndlessLevel,
  isPathClear,
  verifyLayoutSolvability,
  measurePuzzleComplexity,
  getCanonicalStructureSignature,
  getCanonicalPuzzleSignature,
  getBaselineGeometrySignature,
  getBaselinePuzzleSignature,
  isBaselineGeometryCollision,
  clearLevelSignatureCache,
} from '../src/levels/EndlessLevelGenerator.js';

import { getLevelData, LEVELS } from '../src/levels/levelData.js';
import { gameState } from '../src/systems/GameState.js';
import { giftSystem } from '../src/systems/GiftSystem.js';

// Setup Mock LocalStorage for headless Node environment
const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => mockStorage.get(key) || null,
  setItem: (key, value) => mockStorage.set(key, String(value)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

describe('BLOCKWAY Adaptive Difficulty & Uniqueness Integration Tests', () => {

  beforeEach(() => {
    mockStorage.clear();
    clearLevelSignatureCache();
    gameState.currentLevel = 21;
    gameState.coins = 1250;
    gameState.completedLevels = [];
    gameState.adaptiveBlockBaseline = 0;
    gameState.currentComplexity = 'normal';
    gameState.adaptivePuzzleHistory = {};
    gameState.performanceHistory = [];
    gameState.currentLevelMistakes = 0;
    giftSystem.reset();
  });

  // =========================================================================
  // 1. Struggling player retains current block count unchanged
  // =========================================================================
  test('Test 1: Struggling player retains current block count unchanged', () => {
    // Complete 5 levels (Levels 21–25) with high mistakes (average 3.0 mistakes/level)
    for (let lvl = 21; lvl <= 24; lvl++) {
      gameState.currentLevel = lvl;
      gameState.completeCurrentLevel({ activeSeconds: 45, mistakes: 3 });
    }

    gameState.currentLevel = 25;
    const completion = gameState.completeCurrentLevel({ activeSeconds: 50, mistakes: 4 });

    // Cadence triggers on 5th newly completed level
    assert.ok(completion.cadenceEvaluation, 'Cadence evaluation must trigger on 5th completed level');
    assert.equal(completion.cadenceEvaluation.trend, 'struggling', 'Trend should be evaluated as struggling');
    assert.equal(completion.cadenceEvaluation.currentComplexity, 'low', 'Complexity should be reduced to low');

    // Block count baseline must remain unchanged (do not increase, do not decrease)
    const baselineBefore = gameState.adaptiveBlockBaseline;
    gameState.evaluatePerformanceCadence();
    assert.equal(gameState.adaptiveBlockBaseline, baselineBefore, 'Block count baseline must NOT increase when struggling');

    // Advance to Level 26: block count must be maintained at current count
    gameState.advanceToNextLevel();
    assert.equal(gameState.currentLevel, 26);
    const nextLevelData = gameState.getState().levelData;
    const lastBlockCount = gameState.performanceHistory[gameState.performanceHistory.length - 1].blockCount;
    assert.equal(nextLevelData.layout.length, lastBlockCount, 'Level 26 must maintain block count unchanged');
  });

  // =========================================================================
  // 2. Complexity reduction without reducing block count
  // =========================================================================
  test('Test 2: Complexity reduction without reducing block count (more initial clear blocks, shallower peeling depth)', () => {
    const testLevel = 80; // Stage 2 level
    const targetBlocks = getBaseBlockCountForLevel(testLevel);

    const lowComplexityLevel = generateEndlessLevel(testLevel, {
      complexity: 'low',
      adaptiveBlockCount: targetBlocks,
      isAdaptive: true,
    });

    const highComplexityLevel = generateEndlessLevel(testLevel, {
      complexity: 'high',
      adaptiveBlockCount: targetBlocks,
      isAdaptive: true,
    });

    // 1. Both must have the EXACT SAME block count (never reduce block count)
    assert.equal(lowComplexityLevel.layout.length, targetBlocks);
    assert.equal(highComplexityLevel.layout.length, targetBlocks);
    assert.equal(lowComplexityLevel.layout.length, highComplexityLevel.layout.length);

    // 2. Measure topological complexity metrics
    const metricsLow = measurePuzzleComplexity(lowComplexityLevel.layout);
    const metricsHigh = measurePuzzleComplexity(highComplexityLevel.layout);

    // Low complexity must provide more initial accessible moves
    assert.ok(
      metricsLow.initialClear > metricsHigh.initialClear,
      `Low complexity must have more initial clear blocks (Low: ${metricsLow.initialClear}, High: ${metricsHigh.initialClear})`
    );

    // Low complexity must provide shallower dependency depth (fewer peeling layers)
    assert.ok(
      metricsLow.peelingLayers <= metricsHigh.peelingLayers,
      `Low complexity must have shallower peeling depth (Low: ${metricsLow.peelingLayers}, High: ${metricsHigh.peelingLayers})`
    );

    // Both must be 100% solvable
    assert.ok(verifyLayoutSolvability(lowComplexityLevel.layout).success);
    assert.ok(verifyLayoutSolvability(highComplexityLevel.layout).success);
  });

  // =========================================================================
  // 3. Improving player increases complexity and allows block count progression
  // =========================================================================
  test('Test 3: Improving player increases complexity and allows block count progression', () => {
    // Complete 5 levels (Levels 21–25) with zero mistakes and fast active time
    for (let lvl = 21; lvl <= 24; lvl++) {
      gameState.currentLevel = lvl;
      gameState.completeCurrentLevel({ activeSeconds: 15, mistakes: 0 });
    }

    gameState.currentLevel = 25;
    const completion = gameState.completeCurrentLevel({ activeSeconds: 12, mistakes: 0 });

    assert.ok(completion.cadenceEvaluation, 'Cadence evaluation must trigger on 5th level');
    assert.equal(completion.cadenceEvaluation.trend, 'improving', 'Trend must be improving');
    assert.equal(completion.cadenceEvaluation.currentComplexity, 'high', 'Complexity must increase to high');

    // Block count baseline is allowed to progress according to approved progression rules
    const expectedBase = getBaseBlockCountForLevel(25);
    assert.ok(
      gameState.adaptiveBlockBaseline >= expectedBase,
      'Adaptive block baseline should advance with progression'
    );
  });

  // =========================================================================
  // 4. Block count never decreases across all transitions
  // =========================================================================
  test('Test 4: Block count never decreases across all transitions', () => {
    const recordedBlockCounts = [];

    // Simulate 35 levels (Levels 21–55) with alternating performance:
    // struggling (high mistakes), improving (0 mistakes), normal (1 mistake)
    const mistakeProfiles = [
      4, 3, 4, 3, 3, // Levels 21–25: struggling -> complexity low
      0, 0, 0, 0, 0, // Levels 26–30: improving -> complexity high
      1, 1, 1, 1, 1, // Levels 31–35: normal
      5, 4, 3, 4, 5, // Levels 36–40: struggling -> complexity low
      0, 0, 0, 0, 0, // Levels 41–45: improving -> complexity high
      0, 0, 0, 0, 0, // Levels 46–50: improving -> complexity high
      2, 3, 4, 3, 2, // Levels 51–55: struggling -> complexity low
    ];

    for (let i = 0; i < mistakeProfiles.length; i++) {
      const lvl = 21 + i;
      gameState.currentLevel = lvl;
      const state = gameState.getState();
      const currentBlocks = state.levelData.layout.length;
      recordedBlockCounts.push(currentBlocks);

      gameState.completeCurrentLevel({ activeSeconds: 25, mistakes: mistakeProfiles[i] });
    }

    // Invariant: Block count must NEVER decrease at any transition
    for (let i = 1; i < recordedBlockCounts.length; i++) {
      assert.ok(
        recordedBlockCounts[i] >= recordedBlockCounts[i - 1],
        `Block count decreased at level ${21 + i}: ${recordedBlockCounts[i]} < ${recordedBlockCounts[i - 1]}`
      );
    }
  });

  // =========================================================================
  // 5. Adaptive variants differ in geometry from baseline levels
  // =========================================================================
  test('Test 5: Adaptive variants differ in geometry from baseline levels', () => {
    // Test representative levels across all 7 stages
    const testLevels = [25, 80, 250, 750, 1500, 2500, 4200];

    for (const lvl of testLevels) {
      const baseline = generateEndlessLevel(lvl);
      const adaptiveLow = generateEndlessLevel(lvl, { isAdaptive: true, complexity: 'low' });
      const adaptiveHigh = generateEndlessLevel(lvl, { isAdaptive: true, complexity: 'high' });

      // Canonical 3D geometry signatures must be genuinely different
      assert.notEqual(
        adaptiveLow.geometrySignature,
        baseline.geometrySignature,
        `Level ${lvl} low-complexity adaptive geometry must not match baseline`
      );
      assert.notEqual(
        adaptiveHigh.geometrySignature,
        baseline.geometrySignature,
        `Level ${lvl} high-complexity adaptive geometry must not match baseline`
      );

      // Complete puzzle signatures must also differ
      assert.notEqual(adaptiveLow.puzzleSignature, baseline.puzzleSignature);
      assert.notEqual(adaptiveHigh.puzzleSignature, baseline.puzzleSignature);
    }
  });

  // =========================================================================
  // 6. Duplicate detection rejects collisions with all 4,980 baseline levels
  // =========================================================================
  test('Test 6: Duplicate detection rejects collisions with all 4,980 baseline levels', () => {
    // Generate baseline signatures for a sample of levels
    const sampleLevels = [25, 50, 100, 300, 800, 1500, 3000, 4800];
    for (const lvl of sampleLevels) {
      getBaselineGeometrySignature(lvl);
    }

    // Generate adaptive variants and verify that none collide with any baseline level
    for (const lvl of sampleLevels) {
      const adaptive = generateEndlessLevel(lvl, { isAdaptive: true, complexity: 'low' });
      const targetCount = adaptive.layout.length;

      // Verify that isBaselineGeometryCollision returns false for the approved adaptive variant
      const collides = isBaselineGeometryCollision(adaptive.geometrySignature, targetCount);
      assert.equal(
        collides,
        false,
        `Adaptive variant for Level ${lvl} must have 0 collisions with baseline catalog`
      );
    }
  });

  // =========================================================================
  // 7. Duplicate detection rejects collisions with saved player history
  // =========================================================================
  test('Test 7: Duplicate detection rejects collisions with saved player history', () => {
    const forbiddenGeom = new Set();
    const forbiddenPuz = new Set();
    const generatedVariants = [];

    // Generate 10 adaptive variants in sequence
    for (let lvl = 21; lvl <= 30; lvl++) {
      const variant = generateEndlessLevel(lvl, {
        isAdaptive: true,
        complexity: 'low',
        forbiddenGeometrySignatures: forbiddenGeom,
        forbiddenPuzzleSignatures: forbiddenPuz,
      });

      // Verify no collision with previous variants
      assert.ok(
        !forbiddenGeom.has(variant.geometrySignature),
        `Variant for Level ${lvl} must not collide with player history`
      );
      assert.ok(
        !forbiddenPuz.has(variant.puzzleSignature),
        `Variant for Level ${lvl} complete puzzle signature must not collide with player history`
      );

      forbiddenGeom.add(variant.geometrySignature);
      forbiddenPuz.add(variant.puzzleSignature);
      generatedVariants.push(variant);
    }

    // All 10 variants must have 100% mutually unique geometry signatures
    const uniqueGeoms = new Set(generatedVariants.map((v) => v.geometrySignature));
    assert.equal(uniqueGeoms.size, 10, 'All generated variants in player history must be unique');
  });

  // =========================================================================
  // 8. Deterministic regeneration after refresh (same saved level produces same puzzle)
  // =========================================================================
  test('Test 8: Deterministic regeneration after refresh (same saved level produces same puzzle)', () => {
    gameState.currentLevel = 1045;
    gameState.currentComplexity = 'low';

    // 1. Generate and retrieve initial level data
    const initialLevelData = gameState.getState().levelData;
    assert.ok(initialLevelData.isAdaptive, 'Level 1045 should be an adaptive variant');

    // 2. Persist state to mock storage
    gameState.saveState();
    const rawSaved = mockStorage.get('blockway_save_data');
    assert.ok(rawSaved, 'State must be saved in localStorage');

    // 3. Simulate page refresh / restart: retrieve level from GameState
    // GameState.loadState() loads adaptivePuzzleHistory from localStorage
    gameState.loadState();
    const reloadedLevelData = gameState.getState().levelData;

    // 4. Verify 100% exact match
    assert.equal(
      reloadedLevelData.geometrySignature,
      initialLevelData.geometrySignature,
      'Geometry signature must match exactly across refresh'
    );
    assert.equal(
      reloadedLevelData.puzzleSignature,
      initialLevelData.puzzleSignature,
      'Puzzle signature must match exactly across refresh'
    );
    assert.equal(
      reloadedLevelData.layout.length,
      initialLevelData.layout.length,
      'Block count must match exactly across refresh'
    );

    // Verify all blocks match coordinate-for-coordinate and direction-for-direction
    for (let i = 0; i < initialLevelData.layout.length; i++) {
      const b1 = initialLevelData.layout[i];
      const b2 = reloadedLevelData.layout[i];
      assert.deepEqual(b1, b2, `Block ${i} mismatch after reload`);
    }
  });

  // =========================================================================
  // 9. Solvability of all adaptive variants under PuzzleEngine rules
  // =========================================================================
  test('Test 9: Solvability of all adaptive variants under PuzzleEngine rules', () => {
    const representativeLevels = [25, 80, 250, 750, 1500, 2500, 4500];

    for (const lvl of representativeLevels) {
      for (const comp of ['low', 'high']) {
        const variant = generateEndlessLevel(lvl, { isAdaptive: true, complexity: comp });
        const result = verifyLayoutSolvability(variant.layout);

        assert.ok(
          result.success,
          `Level ${lvl} (${comp}) must be 100% solvable: ${result.clearedCount}/${result.total} cleared`
        );
        assert.equal(result.remaining, 0, `Level ${lvl} (${comp}) must have 0 remaining blocks`);
        assert.equal(result.clearedCount, variant.layout.length);

        // Verify multiple valid initial moves exist
        const initialMoves = variant.layout.filter((b) => isPathClear(b, variant.layout));
        assert.ok(
          initialMoves.length >= 2,
          `Level ${lvl} (${comp}) must offer multiple valid initial moves (found ${initialMoves.length})`
        );

        // Verify that starting from two different initial moves both lead to valid solutions
        const move1 = initialMoves[0];
        const move2 = initialMoves[1];
        const rem1 = variant.layout.filter((b) => b !== move1);
        const rem2 = variant.layout.filter((b) => b !== move2);
        assert.ok(verifyLayoutSolvability(rem1).success, `Path starting with move 1 must solve completely`);
        assert.ok(verifyLayoutSolvability(rem2).success, `Path starting with move 2 must solve completely`);
      }
    }
  });

  // =========================================================================
  // 10. Gift progress runs independently of adaptive difficulty changes
  // =========================================================================
  test('Test 10: Gift progress runs independently of adaptive difficulty changes', () => {
    gameState.currentLevel = 1;
    gameState.completedLevels = [];
    gameState.performanceHistory = [];
    giftSystem.reset();

    // Play Levels 1–3: Struggling performance (3 mistakes on unique blocks)
    for (let lvl = 1; lvl <= 3; lvl++) {
      gameState.currentLevel = lvl;
      // Level 1-3 have <= 40 blocks: normal progress 10%, 0.25% penalty per wrong block
      gameState.completeCurrentLevel({ activeSeconds: 40, mistakes: 3, uniqueWrongBlocks: 3 });
    }

    const statusAfter3 = giftSystem.getStatus(4);
    // 3 levels * (10 - 3 * 0.25) = 3 * 9.25 = 27.75%
    assert.equal(statusAfter3.progress, 27.75, 'Gift progress should accumulate 27.75% after 3 levels');
    assert.equal(statusAfter3.isGiftReady, false, 'Gift not yet ready');

    // Play Levels 4–11: Performance improves (0 mistakes, 10% per level -> +80% = 107.75% -> clamped to 100%)
    for (let lvl = 4; lvl <= 11; lvl++) {
      gameState.currentLevel = lvl;
      gameState.completeCurrentLevel({ activeSeconds: 15, mistakes: 0, uniqueWrongBlocks: 0 });
    }

    const giftStatus = giftSystem.getStatus(11);
    assert.equal(giftStatus.progress, 100, 'Gift progress reaches 100%');
    assert.equal(giftStatus.isGiftReady, true, 'Gift must be ready to open');
    assert.equal(giftStatus.unclaimedGifts, 1, 'Exactly 1 unclaimed gift');

    // Difficulty evaluation ran independently on Level 5 completion
    const lvl5Metrics = gameState.performanceHistory.find((h) => h.level === 5);
    assert.ok(lvl5Metrics, 'Level 5 metrics must be logged');
  });

  // =========================================================================
  // 11. Performance evaluation triggers strictly every 5 completed levels
  // =========================================================================
  test('Test 11: Performance evaluation triggers strictly every 5 completed levels', () => {
    gameState.completedLevels = [];
    gameState.performanceHistory = [];

    // Complete Levels 21–24: cadence must NOT trigger
    for (let lvl = 21; lvl <= 24; lvl++) {
      gameState.currentLevel = lvl;
      const res = gameState.completeCurrentLevel({ activeSeconds: 30, mistakes: 1 });
      assert.equal(res.cadenceEvaluation, null, `Cadence should not trigger on Level ${lvl}`);
    }

    // Complete Level 25 (5th newly completed level): cadence MUST trigger
    gameState.currentLevel = 25;
    const res5 = gameState.completeCurrentLevel({ activeSeconds: 30, mistakes: 1 });
    assert.ok(res5.cadenceEvaluation, 'Cadence must trigger on 5th completed level');
    assert.equal(res5.cadenceEvaluation.completedLevelsCount, 5);

    // Replay Level 25: Replaying already completed level must NOT trigger cadence
    const replayRes = gameState.completeCurrentLevel({ activeSeconds: 30, mistakes: 1 });
    assert.equal(replayRes.isFirstClear, false);
    assert.equal(replayRes.cadenceEvaluation, null, 'Replay must NEVER trigger cadence evaluation');
    assert.equal(gameState.completedLevels.length, 5, 'Replay must not duplicate completed levels');

    // Complete Levels 26–29: cadence must NOT trigger
    for (let lvl = 26; lvl <= 29; lvl++) {
      gameState.currentLevel = lvl;
      const res = gameState.completeCurrentLevel({ activeSeconds: 30, mistakes: 1 });
      assert.equal(res.cadenceEvaluation, null, `Cadence should not trigger on Level ${lvl}`);
    }

    // Complete Level 30 (10th newly completed level): cadence MUST trigger
    gameState.currentLevel = 30;
    const res10 = gameState.completeCurrentLevel({ activeSeconds: 30, mistakes: 1 });
    assert.ok(res10.cadenceEvaluation, 'Cadence must trigger on 10th completed level');
    assert.equal(res10.cadenceEvaluation.completedLevelsCount, 10);
  });

  // =========================================================================
  // 12. 500-block ceiling performance (< 50ms)
  // =========================================================================
  test('Test 12: 500-block ceiling performance (< 50ms)', () => {
    // Pre-cache baseline signature to benchmark pure generation and solvability
    getBaselineGeometrySignature(5000);

    const t0 = performance.now();
    const lvl5000 = generateEndlessLevel(5000, {
      isAdaptive: true,
      complexity: 'high',
    });
    const solvability = verifyLayoutSolvability(lvl5000.layout);
    const duration = performance.now() - t0;

    assert.equal(lvl5000.layout.length, 500, 'Level 5000 must have exactly 500 blocks');
    assert.ok(solvability.success, 'Level 5000 must be 100% solvable');
    assert.ok(
      duration < 50.0,
      `Level 5000 generation and solvability verification must complete within 50ms (took ${duration.toFixed(2)}ms)`
    );
  });
});
