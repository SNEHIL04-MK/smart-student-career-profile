/**
 * BLOCKWAY — Multi-Cell Rectangular Blocks (2x1x1, 2x2x1, 3x2x1) & Unlock Progression Tests
 */

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => (mockStorage.has(key) ? mockStorage.get(key) : null),
  setItem: (key, value) => mockStorage.set(key, String(value)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

const { BLOCK_MODEL_URLS } = await import('../src/systems/assetLoader.js');
const { ArrowBlock, getWorldSpanForDirection } = await import('../src/components/ArrowBlock.js');
const { PuzzleStructure } = await import('../src/components/PuzzleStructure.js');
const { PuzzleEngine } = await import('../src/systems/PuzzleEngine.js');
const { touchChallengeSystem } = await import('../src/systems/TouchChallengeSystem.js');
const {
  BLOCK_UNLOCK_LEVELS,
  getUnlockedBlockSizes,
  isMultiCellLayoutSolvable,
} = await import('../src/levels/MultiCellUnlockManager.js');
const { getLevelData, LEVELS_1_1000 } = await import('../src/levels/levelData.js');

/**
 * Creates a lightweight headless THREE.Group template so ArrowBlock & PuzzleStructure
 * can be instantiated and tested in Node without WebGL.
 */
function createMockTemplate(name = 'MockTemplate') {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'Cobalt_Blue_Mat', color: 0x2563eb })
  );
  body.name = `Cube_Body_${name}`;
  const arrow = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.02, 0.4),
    new THREE.MeshStandardMaterial({ name: 'White_Marking_Mat', color: 0xffffff })
  );
  arrow.name = `Arrow_Top_${name}`;
  group.add(body, arrow);
  return group;
}

describe('BLOCKWAY Rectangular Multi-Cell Blocks & Unlock Progression', () => {
  beforeEach(() => {
    mockStorage.clear();
    touchChallengeSystem.reset();
    ArrowBlock.setTemplates({
      '1x1x1': createMockTemplate('1x1x1'),
      '2x1x1': createMockTemplate('2x1x1'),
      '2x2x1': createMockTemplate('2x2x1'),
      '3x2x1': createMockTemplate('3x2x1'),
    });
  });

  test('1. All 4 GLB models exist in public/models and are mapped in assetLoader', () => {
    for (const [sizeType, url] of Object.entries(BLOCK_MODEL_URLS)) {
      const rel = url.replace(/^\//, '');
      const fullPath = path.resolve(process.cwd(), 'public', rel);
      assert.equal(fs.existsSync(fullPath), true, `Missing GLB for ${sizeType}: ${fullPath}`);
      assert.ok(fs.statSync(fullPath).size > 1000, `GLB too small for ${sizeType}`);
    }
  });

  test('2. Grid spans & occupied cells are exact across all 4 sizes and 6 directions', () => {
    assert.deepEqual(getWorldSpanForDirection('1x1x1', 'right'), { sx: 1, sy: 1, sz: 1 });
    assert.deepEqual(getWorldSpanForDirection('2x1x1', 'right'), { sx: 2, sy: 1, sz: 1 });
    assert.deepEqual(getWorldSpanForDirection('2x1x1', 'forward'), { sx: 1, sy: 1, sz: 2 });
    assert.deepEqual(getWorldSpanForDirection('2x1x1', 'up'), { sx: 1, sy: 2, sz: 1 });
    assert.deepEqual(getWorldSpanForDirection('2x2x1', 'right'), { sx: 2, sy: 1, sz: 2 });
    assert.deepEqual(getWorldSpanForDirection('3x2x1', 'right'), { sx: 3, sy: 1, sz: 2 });
    assert.deepEqual(getWorldSpanForDirection('3x2x1', 'backward'), { sx: 2, sy: 1, sz: 3 });
    assert.deepEqual(getWorldSpanForDirection('3x2x1', 'up'), { sx: 1, sy: 3, sz: 2 });

    const block3x2 = new ArrowBlock({ sizeType: '3x2x1', direction: 'right' });
    block3x2.setGridPosition(1, 0, 2);
    const cells = block3x2.getOccupiedCells();
    assert.equal(cells.length, 6);
    assert.deepEqual(cells[0], { x: 1, y: 0, z: 2 });
    assert.deepEqual(cells[5], { x: 3, y: 0, z: 3 });
  });

  test('3. PuzzleStructure prevents overlaps, resolves getBlockAt across all occupied cells & restores via Undo', () => {
    const structure = new PuzzleStructure({
      layout: [
        { x: 0, y: 0, z: 0, direction: 'right', sizeType: '2x2x1' },
        // Overlaps (1, 0, 1) inside the 2x2x1 block -> must be skipped safely
        { x: 1, y: 0, z: 1, direction: 'up', sizeType: '1x1x1' },
        { x: 2, y: 0, z: 0, direction: 'right', sizeType: '2x1x1' },
      ],
    });

    assert.equal(structure.getBlocks().length, 2);
    const slab = structure.getBlockAt(1, 0, 1);
    assert.ok(slab);
    assert.equal(slab.sizeType, '2x2x1');

    const engine = new PuzzleEngine({ puzzleStructure: structure });
    // Slab at (0..1, 0, 0..1) moving right is blocked by 2x1x1 at (2..3, 0, 0)
    assert.equal(engine.isPathClear(slab), false);

    // Clear the 2x1x1 blocker first
    const bar = structure.getBlockAt(3, 0, 0);
    assert.ok(bar);
    assert.equal(bar.sizeType, '2x1x1');
    assert.equal(engine.isPathClear(bar), true);

    engine.onBlockSelected(bar);
    engine.update(0.5);
    assert.equal(structure.getRemainingCount(), 1);
    assert.equal(engine.isPathClear(slab), true);

    // Undo restores the 2x1x1 block with its original sizeType
    const restored = engine.undoLastMove();
    assert.ok(restored);
    assert.equal(restored.sizeType, '2x1x1');
    assert.equal(structure.getRemainingCount(), 2);
  });

  test('4. Touch Challenge counts 1 touch per rectangular block (not cell count) & supports concurrent exits', () => {
    const layout = [
      { x: 0, y: 0, z: 0, direction: 'left', sizeType: '3x2x1' },
      { x: 4, y: 0, z: 0, direction: 'right', sizeType: '2x2x1' },
    ];
    const structure = new PuzzleStructure({ layout });
    touchChallengeSystem.initOrRestoreLevel(120, layout);
    // 2 blocks -> 2 * 3 = 6 touches (NOT 10 cells * 3)
    assert.equal(touchChallengeSystem.remainingTouches, 6);

    const engine = new PuzzleEngine({
      puzzleStructure: structure,
      canAttemptTouch: () => touchChallengeSystem.canAttemptTouch(),
      onTouchAttempt: (b, isValid) => {
        if (isValid) touchChallengeSystem.recordAcceptedValidExitStart(b.gridPosition);
        else touchChallengeSystem.recordBlockedTouch();
      },
      onBlockRemoved: (b) => touchChallengeSystem.promotePendingExitToCleared(b.gridPosition),
    });

    const blocks = structure.getBlocks();
    engine.onBlockSelected(blocks[0]);
    engine.onBlockSelected(blocks[1]);
    assert.equal(engine.getActiveExitCount(), 2);
    assert.equal(touchChallengeSystem.remainingTouches, 4);

    engine.update(0.5);
    assert.equal(engine.isLevelCompleted, true);
    assert.equal(structure.getRemainingCount(), 0);
  });

  test('5. Unlock progression schedule (1, 30, 70, 120, 200+) & static catalog preservation + solvability', () => {
    assert.equal(BLOCK_UNLOCK_LEVELS['1x1x1'], 1);
    assert.equal(BLOCK_UNLOCK_LEVELS['2x1x1'], 30);
    assert.equal(BLOCK_UNLOCK_LEVELS['2x2x1'], 70);
    assert.equal(BLOCK_UNLOCK_LEVELS['3x2x1'], 120);

    assert.deepEqual(getUnlockedBlockSizes(1), ['1x1x1']);
    assert.deepEqual(getUnlockedBlockSizes(29), ['1x1x1']);
    assert.deepEqual(getUnlockedBlockSizes(30), ['1x1x1', '2x1x1']);
    assert.deepEqual(getUnlockedBlockSizes(70), ['1x1x1', '2x1x1', '2x2x1']);
    assert.deepEqual(getUnlockedBlockSizes(120), ['1x1x1', '2x1x1', '2x2x1', '3x2x1']);
    assert.deepEqual(getUnlockedBlockSizes(200), ['1x1x1', '2x1x1', '2x2x1', '3x2x1']);
    assert.deepEqual(getUnlockedBlockSizes(201), ['1x1x1', '2x1x1', '2x2x1', '3x2x1']);

    // Static JSON levels 1-1000 remain untouched (1x1x1 only on disk)
    assert.equal(LEVELS_1_1000.length, 1000);
    assert.equal(LEVELS_1_1000[29].layout.every((b) => !b.sizeType || b.sizeType === '1x1x1'), true);

    // Upgraded runtime levels across unlock milestones remain 100% solvable
    for (const lvl of [1, 29, 30, 70, 120, 200, 250, 500]) {
      const data = getLevelData(lvl, { withMultiCell: true });
      assert.equal(isMultiCellLayoutSolvable(data.layout), true, `Level ${lvl} must remain solvable`);
    }
  });
});
