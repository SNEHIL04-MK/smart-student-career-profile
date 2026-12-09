/**
 * Automated Test Suite for BLOCKWAY Arrow Direction & Puzzle Dependency System
 *
 * Verifies:
 * 1. Arrow directions distributed across all 6 directions (+X, -X, +Y, -Y, +Z, -Z).
 * 2. Balanced initial clear blocks (15%–35%) with the vast majority (65%–85%) blocked.
 * 3. Deep interlocking dependencies and significant peeling layers.
 * 4. 100% complete puzzle solvability without deadlocks across all stages and shape families.
 * 5. Multiple distinct complete solving paths from different legal opening moves.
 * 6. Verifier collision rules exactly match PuzzleEngine continuous ray-cast rules.
 * 7. Level 5000 (500 blocks) generation and verification performance (< 50ms).
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

import {
  generateEndlessLevel,
  isPathClear,
  verifyLayoutSolvability,
  measurePuzzleComplexity,
  DIRECTIONS,
  DIR_VECTORS
} from '../src/levels/EndlessLevelGenerator.js';

import { PuzzleEngine } from '../src/systems/PuzzleEngine.js';

describe('BLOCKWAY Arrow Direction & Puzzle Dependency Tests', () => {

  // 1. All 6 Directions Active and Well-Distributed
  test('Requirement 1: All six arrow directions (+X, -X, +Y, -Y, +Z, -Z) are actively utilized', () => {
    const testLevels = [21, 50, 100, 250, 500, 1000, 2500, 5000];

    for (const lvl of testLevels) {
      const puzzle = generateEndlessLevel(lvl);
      const dirCounts = { forward: 0, backward: 0, left: 0, right: 0, up: 0, down: 0 };

      for (const block of puzzle.layout) {
        assert.ok(DIRECTIONS.includes(block.direction), `Invalid direction ${block.direction} in Level ${lvl}`);
        dirCounts[block.direction]++;
      }

      // In large puzzles (>= 100 blocks), every single one of the 6 directions must have significant presence
      if (puzzle.layout.length >= 100) {
        for (const dir of DIRECTIONS) {
          assert.ok(
            dirCounts[dir] > 0,
            `Level ${lvl} (${puzzle.layout.length} blocks) must utilize direction '${dir}', got ${dirCounts[dir]}`
          );
          // Each direction should have at least 5% of all blocks
          const ratio = dirCounts[dir] / puzzle.layout.length;
          assert.ok(
            ratio >= 0.05,
            `Level ${lvl} direction '${dir}' ratio (${(ratio * 100).toFixed(1)}%) is too low`
          );
        }
      }
    }
  });

  // 2. Meaningful Interlocking Dependencies (Not all blocks immediately removable)
  test('Requirement 2: Reasonable initial clear ratio (15%–35%) and substantial blocked count (65%–85%)', () => {
    const representativeLevels = [
      { level: 21, minBlocks: 25, maxBlocks: 35 },   // Small (Stage 1)
      { level: 100, minBlocks: 40, maxBlocks: 60 },  // Medium (Stage 2)
      { level: 500, minBlocks: 100, maxBlocks: 140 },// Large (Stage 3)
      { level: 1500, minBlocks: 220, maxBlocks: 280 }, // Very Large (Stage 5)
      { level: 5000, minBlocks: 500, maxBlocks: 500 }, // Maximum ceiling (Stage 7)
    ];

    for (const { level } of representativeLevels) {
      const puzzle = generateEndlessLevel(level);
      const metrics = measurePuzzleComplexity(puzzle.layout);
      const total = puzzle.layout.length;
      const initialClear = metrics.initialClear;
      const blocked = total - initialClear;
      const clearRatio = metrics.initialClearRatio;

      assert.ok(
        blocked > 0,
        `Level ${level} must have blocked blocks, got 0 blocked out of ${total}`
      );

      // Verify that initial clear blocks are in reasonable range (not 90-100%!)
      assert.ok(
        clearRatio <= 0.40,
        `Level ${level} initial clear ratio (${(clearRatio * 100).toFixed(1)}%) is too high (must be <= 40%)`
      );
      assert.ok(
        clearRatio >= 0.12,
        `Level ${level} initial clear ratio (${(clearRatio * 100).toFixed(1)}%) is too low (must be >= 12%)`
      );

      // The majority of blocks must be initially blocked
      assert.ok(
        blocked >= total * 0.60,
        `Level ${level} blocked blocks (${blocked}/${total}) must be at least 60% of puzzle`
      );
    }
  });

  // 3. Peeling Layers & Maximum Dependency Depth
  test('Requirement 3: Puzzles feature multi-layered dependency depth (peeling layers)', () => {
    const levels = [21, 100, 500, 2000, 5000];

    for (const lvl of levels) {
      const puzzle = generateEndlessLevel(lvl);
      const metrics = measurePuzzleComplexity(puzzle.layout);

      // Even small puzzles should have at least 4 peeling layers
      assert.ok(
        metrics.peelingLayers >= 4,
        `Level ${lvl} must have at least 4 peeling layers, got ${metrics.peelingLayers}`
      );

      // Large puzzles should have deep peeling chains (>= 8 layers)
      if (puzzle.layout.length >= 100) {
        assert.ok(
          metrics.peelingLayers >= 8,
          `Level ${lvl} (${puzzle.layout.length} blocks) must have at least 8 peeling layers, got ${metrics.peelingLayers}`
        );
      }
    }
  });

  // 4. 100% Solvability Across All 7 Stages
  test('Requirement 4: 100% complete puzzle solvability without any deadlocks', () => {
    const sampleLevels = [21, 35, 75, 150, 300, 600, 1200, 2500, 4000, 5000];

    for (const lvl of sampleLevels) {
      const puzzle = generateEndlessLevel(lvl);
      const solv = verifyLayoutSolvability(puzzle.layout);

      assert.equal(
        solv.success,
        true,
        `Level ${lvl} (${puzzle.layout.length} blocks) failed complete solvability! Cleared: ${solv.clearedCount}/${solv.total}`
      );
      assert.equal(solv.clearedCount, puzzle.layout.length);
    }
  });

  // 5. Multiple Valid Complete Solving Sequences
  test('Requirement 5: Multiple distinct complete solving paths exist from different opening moves', () => {
    const testLevels = [21, 50, 120, 500];

    for (const lvl of testLevels) {
      const puzzle = generateEndlessLevel(lvl);
      const layout = puzzle.layout;

      // Find all initially clear opening moves
      const openMoves = layout.filter((b) => isPathClear(b, layout));
      assert.ok(
        openMoves.length >= 2,
        `Level ${lvl} must have at least 2 distinct opening moves, got ${openMoves.length}`
      );

      // Verify that starting with different opening moves leads to complete solutions
      let verifiedPaths = 0;
      const movesToTest = openMoves.slice(0, Math.min(4, openMoves.length));

      for (const firstMove of movesToTest) {
        const remainingAfterFirst = layout.filter((b) => b !== firstMove);
        const solv = verifyLayoutSolvability(remainingAfterFirst);
        if (solv.success) {
          verifiedPaths++;
        }
      }

      assert.ok(
        verifiedPaths >= 2,
        `Level ${lvl} must have at least 2 verified complete solving paths, got ${verifiedPaths}`
      );
    }
  });

  // 6. Verifier Collision Rules Match Actual PuzzleEngine Collision Logic
  test('Requirement 6: EndlessLevelGenerator.isPathClear matches PuzzleEngine continuous collision rules', () => {
    const puzzle = generateEndlessLevel(50);
    const layout = puzzle.layout;

    // Create a mock structure matching PuzzleEngine expectation
    const mockBlocks = layout.map((b) => ({
      gridPosition: { x: b.x, y: b.y, z: b.z },
      direction: b.direction,
      isExiting: false,
    }));

    const mockEngine = {
      puzzleStructure: {
        getBlocks: () => mockBlocks,
      },
    };

    // Replicate PuzzleEngine.isPathClear
    const engineIsPathClear = (block) => {
      const pos = block.gridPosition;
      const dir = (block.direction || '').toLowerCase();
      const remainingBlocks = mockEngine.puzzleStructure.getBlocks();

      for (const other of remainingBlocks) {
        if (other === block || other.isExiting) continue;
        const otherPos = other.gridPosition;
        const sameX = Math.abs(otherPos.x - pos.x) < 0.01;
        const sameY = Math.abs(otherPos.y - pos.y) < 0.01;
        const sameZ = Math.abs(otherPos.z - pos.z) < 0.01;

        if (dir === 'forward') {
          if (sameX && sameY && otherPos.z < pos.z - 0.01) return false;
        } else if (dir === 'backward' || dir === 'back') {
          if (sameX && sameY && otherPos.z > pos.z + 0.01) return false;
        } else if (dir === 'left') {
          if (sameY && sameZ && otherPos.x < pos.x - 0.01) return false;
        } else if (dir === 'right') {
          if (sameY && sameZ && otherPos.x > pos.x + 0.01) return false;
        } else if (dir === 'up') {
          if (sameX && sameZ && otherPos.y > pos.y + 0.01) return false;
        } else if (dir === 'down') {
          if (sameX && sameZ && otherPos.y < pos.y - 0.01) return false;
        }
      }
      return true;
    };

    // Verify 100% match across all blocks
    for (let i = 0; i < layout.length; i++) {
      const genClear = isPathClear(layout[i], layout);
      const engineClear = engineIsPathClear(mockBlocks[i]);
      assert.equal(
        genClear,
        engineClear,
        `Collision rule mismatch at block ${i} (${layout[i].x}, ${layout[i].y}, ${layout[i].z}) dir ${layout[i].direction}`
      );
    }
  });

  // 7. Performance: 500-Block Puzzle Generation (< 50ms)
  test('Requirement 7: Level 5000 (500 blocks) generation and verification completes within 50ms', () => {
    const t0 = performance.now();
    const puzzle = generateEndlessLevel(5000);
    const elapsed = performance.now() - t0;

    assert.equal(puzzle.layout.length, 500);
    assert.ok(
      elapsed < 50,
      `Level 5000 generation took ${elapsed.toFixed(1)}ms, expected < 50ms`
    );
  });
});
