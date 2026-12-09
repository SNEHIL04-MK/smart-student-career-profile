/**
 * BLOCKWAY — Multi-Block Concurrent Exit Animation System Tests
 *
 * Verifies:
 * 1. One block clicked animates, completes, and removes cleanly.
 * 2. Two valid blocks clicked rapidly animate simultaneously.
 * 3. 5, 10, and 20 valid blocks clicked in quick succession run concurrently with no artificial limit.
 * 4. Multiple animations completing at different times (staggered) remove independently without interfering.
 * 5. Repeated clicks on the same animating block (exiting or wiggling) are ignored without duplicate callbacks.
 * 6. Invalid/blocked block clicks while other exit animations are running still trigger blocked feedback & wiggle.
 * 7. Dependency unlocking mid-exit allows dependent blocks to exit immediately while blocker is still animating.
 * 8. Level completion fires strictly once AND only after all blocks are removed and all exit animations finish.
 * 9. Safe reset() inside onLevelComplete during update(delta) without corrupting active animations.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { PuzzleEngine } from '../src/systems/PuzzleEngine.js';

function createMockBlock(x, y, z, direction = 'up') {
  return {
    gridPosition: { x, y, z },
    direction,
    position: new THREE.Vector3(x * 1.25, y * 1.25, z * 1.25),
    scale: new THREE.Vector3(1, 1, 1),
    isAnimating: false,
    isExiting: false,
    disposed: false,
    blockMaterial: {
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    },
    markingMaterial: {
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    },
    dispose() {
      this.disposed = true;
    },
  };
}

function createMockStructure(blocks) {
  return {
    blocks: [...blocks],
    getBlocks() {
      return this.blocks;
    },
    getRemainingCount() {
      return this.blocks.filter((b) => !b.isExiting).length;
    },
    removeBlock(block) {
      const idx = this.blocks.indexOf(block);
      if (idx !== -1) {
        this.blocks.splice(idx, 1);
      }
      block.dispose();
    },
  };
}

describe('BLOCKWAY Multi-Block Concurrent Exit Animation System', () => {

  test('1. Single block click starts exit animation, removes block, and completes 1-block level', () => {
    const block = createMockBlock(0, 0, 0, 'up');
    const structure = createMockStructure([block]);

    let validCount = 0;
    let removedCount = 0;
    let completedCount = 0;

    const engine = new PuzzleEngine({
      puzzleStructure: structure,
      onValidSelection: () => { validCount++; },
      onBlockRemoved: () => { removedCount++; },
      onLevelComplete: () => { completedCount++; },
    });

    engine.onBlockSelected(block);

    assert.equal(validCount, 1);
    assert.equal(block.isExiting, true);
    assert.equal(block.isAnimating, true);
    assert.equal(engine.getActiveExitCount(), 1);
    assert.equal(structure.getBlocks().length, 1, 'Block must stay in scene while animating');
    assert.equal(completedCount, 0);

    // Advance halfway (210ms)
    engine.update(0.21);
    assert.equal(structure.getBlocks().length, 1);
    assert.ok(block.position.y > 0, 'Block should have moved along +Y');
    assert.equal(completedCount, 0);

    // Finish animation (another 250ms -> total 460ms > 420ms)
    engine.update(0.25);
    assert.equal(structure.getBlocks().length, 0);
    assert.equal(block.disposed, true);
    assert.equal(removedCount, 1);
    assert.equal(completedCount, 1);
    assert.equal(engine.getActiveAnimationCount(), 0);
  });

  test('2. Two valid blocks clicked rapidly animate simultaneously and complete only after both finish', () => {
    const b1 = createMockBlock(0, 0, 0, 'left');
    const b2 = createMockBlock(1, 0, 0, 'right');
    const structure = createMockStructure([b1, b2]);

    let removedOrder = [];
    let completedCount = 0;

    const engine = new PuzzleEngine({
      puzzleStructure: structure,
      onBlockRemoved: (b) => { removedOrder.push(b); },
      onLevelComplete: () => { completedCount++; },
    });

    // Click b1 at t=0
    engine.onBlockSelected(b1);
    assert.equal(engine.getActiveExitCount(), 1);

    // Advance 100ms, then click b2 at t=0.10s
    engine.update(0.10);
    engine.onBlockSelected(b2);

    assert.equal(b1.isExiting, true);
    assert.equal(b2.isExiting, true);
    assert.equal(engine.getActiveExitCount(), 2);
    assert.equal(engine.getActiveAnimationCount(), 2);

    // Advance 330ms -> b1 is at 0.43s (finished), b2 is at 0.33s (still animating!)
    engine.update(0.33);
    assert.equal(removedOrder.length, 1);
    assert.equal(removedOrder[0], b1);
    assert.equal(b1.disposed, true);
    assert.equal(b2.disposed, false);
    assert.equal(structure.getBlocks().length, 1, 'b2 must still be in scene');
    assert.equal(structure.getRemainingCount(), 0, 'getRemainingCount is 0 because b2 is exiting');
    assert.equal(completedCount, 0, 'Level must NOT complete while b2 is still animating!');

    // Advance another 120ms -> b2 is at 0.45s (finished)
    engine.update(0.12);
    assert.equal(removedOrder.length, 2);
    assert.equal(removedOrder[1], b2);
    assert.equal(b2.disposed, true);
    assert.equal(structure.getBlocks().length, 0);
    assert.equal(completedCount, 1, 'Level must complete once final animation finishes');
    assert.equal(engine.getActiveExitCount(), 0);
  });

  for (const count of [5, 10, 20]) {
    test(`3. ${count} valid blocks clicked in quick succession all animate concurrently`, () => {
      const blocks = [];
      for (let i = 0; i < count; i++) {
        // Place along X, all pointing +Y ('up') so none block each other
        blocks.push(createMockBlock(i, 0, 0, 'up'));
      }
      const structure = createMockStructure(blocks);

      let validCount = 0;
      let removedCount = 0;
      let completedCount = 0;

      const engine = new PuzzleEngine({
        puzzleStructure: structure,
        onValidSelection: () => { validCount++; },
        onBlockRemoved: () => { removedCount++; },
        onLevelComplete: () => { completedCount++; },
      });

      // Click all blocks with 10ms stagger
      for (let i = 0; i < count; i++) {
        engine.onBlockSelected(blocks[i]);
        engine.update(0.01);
      }

      assert.equal(validCount, count);
      assert.equal(engine.getActiveExitCount(), count, `All ${count} blocks must animate concurrently`);
      assert.equal(engine.getActiveAnimationCount(), count);
      assert.equal(completedCount, 0);

      // Verify all blocks are moving along +Y independently
      for (let i = 0; i < count; i++) {
        assert.ok(blocks[i].position.y > 0, `Block ${i} should be moving`);
      }

      // Advance enough time for all staggered animations to finish
      for (let step = 0; step < 30; step++) {
        engine.update(0.02);
      }

      assert.equal(removedCount, count);
      assert.equal(structure.getBlocks().length, 0);
      assert.equal(completedCount, 1);
      assert.equal(engine.getActiveExitCount(), 0);
      assert.equal(engine.getActiveAnimationCount(), 0);
    });
  }

  test('4. Repeated clicks on the same animating block (exiting or wiggling) are ignored', () => {
    const validBlock = createMockBlock(0, 0, 0, 'up');
    const blockedBlock = createMockBlock(1, 0, 0, 'down');
    const blocker = createMockBlock(1, -1, 0, 'down');
    const structure = createMockStructure([validBlock, blockedBlock, blocker]);

    let validSelections = 0;
    let invalidSelections = 0;

    const engine = new PuzzleEngine({
      puzzleStructure: structure,
      onValidSelection: () => { validSelections++; },
      onInvalidSelection: () => { invalidSelections++; },
    });

    // Click valid block 5 times rapidly
    for (let i = 0; i < 5; i++) {
      engine.onBlockSelected(validBlock);
    }
    assert.equal(validSelections, 1, 'Duplicate clicks on exiting block must be ignored');
    assert.equal(engine.getActiveExitCount(), 1);

    // Click blocked block 5 times rapidly while validBlock is still exiting
    for (let i = 0; i < 5; i++) {
      engine.onBlockSelected(blockedBlock);
    }
    assert.equal(invalidSelections, 1, 'Duplicate clicks on wiggling block must be ignored');
    assert.equal(engine.getActiveAnimationCount(), 2, '1 exit + 1 wiggle running concurrently');
  });

  test('5. Invalid/blocked clicks work normally while other blocks are exiting', () => {
    const exitingBlock = createMockBlock(0, 0, 0, 'up');
    const blockedBlock = createMockBlock(2, 0, 0, 'right');
    const blocker = createMockBlock(3, 0, 0, 'right');
    const structure = createMockStructure([exitingBlock, blockedBlock, blocker]);

    let blockedMoves = 0;
    const engine = new PuzzleEngine({
      puzzleStructure: structure,
      onBlockedMove: () => { blockedMoves++; },
    });

    // Start exitingBlock
    engine.onBlockSelected(exitingBlock);
    assert.equal(engine.getActiveExitCount(), 1);

    // Click blockedBlock while exitingBlock is mid-flight
    engine.update(0.10);
    engine.onBlockSelected(blockedBlock);
    assert.equal(blockedMoves, 1, 'Blocked move must still trigger while another block exits');
    assert.equal(blockedBlock.isAnimating, true);
    assert.equal(blockedBlock.isExiting, false);
    assert.equal(engine.getActiveAnimationCount(), 2);

    // Finish wiggle (280ms) and exit (420ms)
    engine.update(0.35);
    assert.equal(blockedBlock.isAnimating, false);
    assert.equal(structure.getBlocks().length, 2, 'blockedBlock and blocker remain');
    assert.equal(exitingBlock.disposed, true);
  });

  test('6. Dependent block can start exiting immediately once its blocker starts exiting', () => {
    const front = createMockBlock(1, 0, 0, 'right');
    const behind = createMockBlock(0, 0, 0, 'right');
    const structure = createMockStructure([front, behind]);

    let completedCount = 0;
    const engine = new PuzzleEngine({
      puzzleStructure: structure,
      onLevelComplete: () => { completedCount++; },
    });

    // Initially behind is blocked by front
    assert.equal(engine.isPathClear(behind), false);

    // Click front -> starts exiting
    engine.onBlockSelected(front);
    assert.equal(front.isExiting, true);

    // Immediately click behind without waiting for front to finish!
    assert.equal(engine.isPathClear(behind), true);
    engine.onBlockSelected(behind);
    assert.equal(behind.isExiting, true);
    assert.equal(engine.getActiveExitCount(), 2);

    // Finish both
    engine.update(0.50);
    assert.equal(structure.getBlocks().length, 0);
    assert.equal(completedCount, 1);
  });

  test('7. Calling reset() inside onLevelComplete during update() safely aborts loop', () => {
    const b1 = createMockBlock(0, 0, 0, 'up');
    const b2 = createMockBlock(1, 0, 0, 'up');
    const structure1 = createMockStructure([b1, b2]);

    const nextBlock = createMockBlock(0, 0, 0, 'right');
    const structure2 = createMockStructure([nextBlock]);

    let completedCount = 0;
    const engine = new PuzzleEngine({
      puzzleStructure: structure1,
      onLevelComplete: () => {
        completedCount++;
        engine.reset(structure2);
        engine.onBlockSelected(nextBlock);
      },
    });

    engine.onBlockSelected(b1);
    engine.onBlockSelected(b2);
    engine.update(0.50);

    assert.equal(completedCount, 1);
    assert.equal(engine.isLevelCompleted, false, 'New level should not be marked completed');
    assert.equal(engine.getActiveExitCount(), 1, 'New level exit animation must remain intact');
    assert.equal(engine.getActiveAnimationCount(), 1);
  });
});
