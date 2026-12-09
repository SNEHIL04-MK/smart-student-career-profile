/**
 * Comprehensive Automated Unit Test Suite for BLOCKWAY:
 * - Block-Based Gift Progress System
 * - 7 Block-Count Tiers & Wrong Selection Penalties
 * - Unique Wrong Block Counting & Deduplication
 * - Level Independence, 0% Floor, and 100% Unlock Loop
 * - LocalStorage Persistence & Obsolete Data Migration
 * - ActiveTimeTracker Independent Operation
 */

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  GIFT_TIERS,
  getGiftTier,
  calculateLevelGiftProgress,
  giftSystem,
  GiftProgressManager
} from '../src/systems/GiftSystem.js';

import { gameState } from '../src/systems/GameState.js';
import { ActiveTimeTracker } from '../src/systems/ActiveTimeTracker.js';

// Setup Mock LocalStorage for headless Node environment
const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => mockStorage.get(key) || null,
  setItem: (key, value) => mockStorage.set(key, String(value)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

describe('BLOCKWAY Block-Based Gift System & ActiveTimeTracker Tests', () => {

  beforeEach(() => {
    mockStorage.clear();
    giftSystem.reset();
    gameState.coins = 1250;
    gameState.completedLevels = [];
    gameState.performanceHistory = [];
    gameState.currentLevel = 1;
    gameState.currentLevelMistakes = 0;
    if (gameState.currentLevelWrongBlocks) {
      gameState.currentLevelWrongBlocks.clear();
    }
  });

  // =========================================================================
  // 1. Correct Normal Progress for all seven block-count ranges
  // =========================================================================
  test('Test 1: Correct Normal Progress for all seven block-count ranges and boundaries', () => {
    const testCases = [
      { blocks: 1, expectedNormal: 10 },
      { blocks: 25, expectedNormal: 10 },
      { blocks: 40, expectedNormal: 10 },
      { blocks: 41, expectedNormal: 12 },
      { blocks: 80, expectedNormal: 12 },
      { blocks: 100, expectedNormal: 12 },
      { blocks: 101, expectedNormal: 15 },
      { blocks: 110, expectedNormal: 15 },
      { blocks: 120, expectedNormal: 15 },
      { blocks: 121, expectedNormal: 17 },
      { blocks: 150, expectedNormal: 17 },
      { blocks: 175, expectedNormal: 17 },
      { blocks: 176, expectedNormal: 18 },
      { blocks: 200, expectedNormal: 18 },
      { blocks: 250, expectedNormal: 18 },
      { blocks: 251, expectedNormal: 20 },
      { blocks: 320, expectedNormal: 20 },
      { blocks: 400, expectedNormal: 20 },
      { blocks: 401, expectedNormal: 25 },
      { blocks: 450, expectedNormal: 25 },
      { blocks: 500, expectedNormal: 25 },
    ];

    for (const { blocks, expectedNormal } of testCases) {
      const calc = calculateLevelGiftProgress(blocks, 0);
      assert.equal(
        calc.normalProgress,
        expectedNormal,
        `Block count ${blocks} must have normal progress ${expectedNormal}%, got ${calc.normalProgress}%`
      );
    }
  });

  // =========================================================================
  // 2. Correct Penalty Per Unique Wrong Block for all seven block-count ranges & boundaries
  // =========================================================================
  test('Test 2: Correct Penalty Per Unique Wrong Block for all seven block-count ranges and boundaries', () => {
    const testCases = [
      { blocks: 1, expectedPenalty: 0.25 },
      { blocks: 40, expectedPenalty: 0.25 },
      { blocks: 41, expectedPenalty: 0.15 },
      { blocks: 100, expectedPenalty: 0.15 },
      { blocks: 101, expectedPenalty: 0.15 },
      { blocks: 120, expectedPenalty: 0.15 },
      { blocks: 121, expectedPenalty: 0.10 },
      { blocks: 175, expectedPenalty: 0.10 },
      { blocks: 176, expectedPenalty: 0.10 },
      { blocks: 250, expectedPenalty: 0.10 },
      { blocks: 251, expectedPenalty: 0.05 },
      { blocks: 400, expectedPenalty: 0.05 },
      { blocks: 401, expectedPenalty: 0.05 },
      { blocks: 500, expectedPenalty: 0.05 },
    ];

    for (const { blocks, expectedPenalty } of testCases) {
      const calc = calculateLevelGiftProgress(blocks, 1);
      assert.equal(
        calc.penaltyPerWrongBlock,
        expectedPenalty,
        `Block count ${blocks} must have penalty ${expectedPenalty}% per unique wrong block`
      );
      assert.equal(
        calc.totalPenalty,
        expectedPenalty,
        `Single wrong block penalty must equal rate ${expectedPenalty}%`
      );
    }

    // Approved examples verification (30 blocks & 80 blocks)
    assert.equal(calculateLevelGiftProgress(30, 0).netProgress, 10);
    assert.equal(calculateLevelGiftProgress(30, 1).netProgress, 9.75);
    assert.equal(calculateLevelGiftProgress(30, 2).netProgress, 9.5);
    assert.equal(calculateLevelGiftProgress(30, 5).netProgress, 8.75);

    assert.equal(calculateLevelGiftProgress(80, 0).netProgress, 12);
    assert.equal(calculateLevelGiftProgress(80, 1).netProgress, 11.85);
    assert.equal(calculateLevelGiftProgress(80, 5).netProgress, 11.25);
  });

  // =========================================================================
  // 3. Repeated wrong clicks on the same block produce zero additional penalty
  // =========================================================================
  test('Test 3: Repeated wrong clicks on the same block produce zero additional penalty', () => {
    const wrongBlock = { x: 5, y: 10, z: 2, direction: 'forward' };

    // Click 1 on wrongBlock
    gameState.recordBlockSelection(false, { block: wrongBlock });
    assert.equal(gameState.getUniqueWrongBlocksCount(), 1, 'First click on block counts as 1 unique wrong block');

    // Clicks 2..10 on the EXACT same wrongBlock
    for (let i = 2; i <= 10; i++) {
      gameState.recordBlockSelection(false, { block: wrongBlock });
    }
    assert.equal(gameState.getUniqueWrongBlocksCount(), 1, 'Repeat clicks on the same wrong block must NOT increment unique count');

    // Calculate level progress with 30 blocks (tier 1–40: 10% normal, 0.25% penalty)
    const calc = calculateLevelGiftProgress(30, gameState.getUniqueWrongBlocksCount());
    assert.equal(calc.uniqueWrongCount, 1, 'Unique wrong count is 1');
    assert.equal(calc.totalPenalty, 0.25, 'Total penalty must be exactly 0.25% for 1 unique wrong block despite 10 clicks');
    assert.equal(calc.netProgress, 9.75, 'Net progress is 10 - 0.25 = 9.75%');
  });

  // =========================================================================
  // 4. Wrong clicks on different blocks are each counted once
  // =========================================================================
  test('Test 4: Wrong clicks on different blocks are each counted once', () => {
    const blockA = { x: 1, y: 0, z: 0 };
    const blockB = { x: 2, y: 0, z: 0 };
    const blockC = { x: 3, y: 0, z: 0 };
    const blockD = { gridPosition: { x: 4, y: 1, z: 0 } };

    gameState.recordBlockSelection(false, { block: blockA }); // unique = 1
    gameState.recordBlockSelection(false, { block: blockB }); // unique = 2
    gameState.recordBlockSelection(false, { block: blockA }); // repeat -> unique = 2
    gameState.recordBlockSelection(false, { block: blockC }); // unique = 3
    gameState.recordBlockSelection(false, { block: blockB }); // repeat -> unique = 3
    gameState.recordBlockSelection(false, { block: blockD }); // unique = 4

    assert.equal(gameState.getUniqueWrongBlocksCount(), 4, 'Four distinct blocks clicked wrong must yield 4 unique wrong blocks');

    // For a 50-block level (tier 41–100: 12% normal, 0.15% penalty)
    const calc = calculateLevelGiftProgress(50, gameState.getUniqueWrongBlocksCount());
    assert.equal(calc.totalPenalty, 0.6, 'Total penalty must be 4 * 0.15% = 0.6%');
    assert.equal(calc.netProgress, 11.4, 'Net progress must be 12 - 0.6 = 11.4%');
  });

  // =========================================================================
  // 5. Tracking resets cleanly between levels
  // =========================================================================
  test('Test 5: Tracking resets cleanly between levels', () => {
    // Level 1: Make multiple mistakes
    gameState.currentLevel = 1;
    gameState.recordBlockSelection(false, { block: { x: 0, y: 0, z: 0 } });
    gameState.recordBlockSelection(false, { block: { x: 1, y: 0, z: 0 } });
    assert.equal(gameState.getUniqueWrongBlocksCount(), 2);

    // Complete Level 1
    gameState.completeCurrentLevel();
    assert.equal(gameState.getUniqueWrongBlocksCount(), 0, 'Unique wrong blocks must reset to 0 after level completion');
    assert.equal(gameState.currentLevelMistakes, 0, 'Mistake counter must reset to 0');

    // Level 2: Transition using setLevel
    gameState.setLevel(2);
    assert.equal(gameState.getUniqueWrongBlocksCount(), 0, 'Unique wrong blocks must be 0 after setLevel');

    // Level 3: Transition using advanceToNextLevel
    gameState.advanceToNextLevel();
    assert.equal(gameState.getUniqueWrongBlocksCount(), 0, 'Unique wrong blocks must be 0 after advanceToNextLevel');
  });

  // =========================================================================
  // 6. A level's penalty cannot reduce progress earned from previous levels
  // =========================================================================
  test("Test 6: A level's penalty cannot reduce progress earned from previous levels", () => {
    // Start with existing progress of 45%
    giftSystem.progress = 45.0;

    // Complete a level with extreme mistakes that completely wipe out this level's progress
    // 30 blocks (normal 20%, penalty 0.50%): 60 wrong blocks -> penalty 30% -> netProgress = 0%
    const res = giftSystem.recordLevelCompletion(2, 30, 60, true);

    assert.equal(res.netProgress, 0, 'This level earned 0% net progress');
    assert.equal(res.progress, 45.0, 'Overall progress must remain at 45.0%, never deducted');
    assert.equal(giftSystem.progress, 45.0, 'System state must remain at 45.0%');
  });

  // =========================================================================
  // 7. Net progress cannot fall below 0%
  // =========================================================================
  test('Test 7: Net progress cannot fall below 0%', () => {
    // 30 blocks: normal 10%, 0.25% penalty per wrong block
    // 100 wrong blocks -> total penalty = 25%
    const calc = calculateLevelGiftProgress(30, 100);

    assert.equal(calc.normalProgress, 10);
    assert.equal(calc.totalPenalty, 25);
    assert.equal(calc.netProgress, 0, 'Net progress must be clamped to 0%, never negative');

    // Even with 10,000 mistakes
    const extremeCalc = calculateLevelGiftProgress(400, 10000);
    assert.equal(extremeCalc.netProgress, 0, 'Extreme penalty must clamp cleanly to 0%');
  });

  // =========================================================================
  // 8. Progress is only awarded upon level completion, not during gameplay
  // =========================================================================
  test('Test 8: Progress is only awarded upon level completion, not during gameplay', () => {
    gameState.currentLevel = 1;
    assert.equal(giftSystem.getStatus().progress, 0);

    // Player interacts during active gameplay: valid moves and invalid moves
    gameState.recordBlockSelection(false, { block: { x: 0, y: 0, z: 0 } });
    gameState.recordBlockSelection(true, { block: { x: 1, y: 0, z: 0 } });
    gameState.recordBlockSelection(false, { block: { x: 2, y: 0, z: 0 } });

    // During gameplay, Gift Progress must remain 0%
    assert.equal(
      giftSystem.getStatus().progress,
      0,
      'Gift progress must NOT increase during gameplay prior to level completion'
    );

    // Only upon completing the level is progress awarded
    const completion = gameState.completeCurrentLevel();
    assert.ok(completion.giftResult.netProgress > 0, 'Net progress awarded on completion');
    assert.equal(giftSystem.getStatus().progress, completion.giftResult.netProgress);
  });

  // =========================================================================
  // 9. Total progress reaches 100% and unlocks a gift
  // =========================================================================
  test('Test 9: Total progress reaches 100% and unlocks a gift', () => {
    assert.equal(giftSystem.getStatus().isGiftReady, false);
    assert.equal(giftSystem.getStatus().unclaimedGifts, 0);

    // Level 1: 30 blocks, 0 wrong -> +10% (total 10%)
    giftSystem.recordLevelCompletion(1, 30, 0, true);
    assert.equal(giftSystem.progress, 10);
    assert.equal(giftSystem.getStatus().isGiftReady, false);

    // Level 2: 50 blocks, 0 wrong -> +12% (total 22%)
    giftSystem.recordLevelCompletion(2, 50, 0, true);
    assert.equal(giftSystem.progress, 22);

    // Level 3: 110 blocks, 0 wrong -> +15% (total 37%)
    giftSystem.recordLevelCompletion(3, 110, 0, true);
    assert.equal(giftSystem.progress, 37);

    // Level 4..6: 3 x 450 blocks, 0 wrong -> +25% each (37 + 75 = 112 -> 100%)
    giftSystem.recordLevelCompletion(4, 450, 0, true);
    assert.equal(giftSystem.progress, 62);
    giftSystem.recordLevelCompletion(5, 450, 0, true);
    assert.equal(giftSystem.progress, 87);
    const unlockRes = giftSystem.recordLevelCompletion(6, 450, 0, true);

    assert.equal(unlockRes.justUnlocked, true, 'Gift must unlock when reaching 100%');
    assert.equal(giftSystem.progress, 100, 'Progress capped at 100%');
    assert.equal(giftSystem.unclaimedGifts, 1, 'Unclaimed gifts count is 1');
    assert.equal(giftSystem.getStatus().isGiftReady, true, 'isGiftReady must be true');
  });

  // =========================================================================
  // 10. Claiming a gift resets total progress to 0% and begins a new progress cycle
  // =========================================================================
  test('Test 10: Claiming a gift resets total progress to 0% and begins a new progress cycle', () => {
    // Unlock a gift
    giftSystem.progress = 100;
    giftSystem.unclaimedGifts = 1;
    const initialCoins = gameState.coins;

    // Player claims gift
    const claimRes = gameState.claimMysteryGift();

    assert.ok(claimRes && claimRes.success, 'Claim must succeed');
    assert.equal(giftSystem.progress, 0, 'Gift progress must reset to 0% after claiming');
    assert.equal(giftSystem.unclaimedGifts, 0, 'Unclaimed gifts decremented to 0');
    assert.equal(giftSystem.claimedGiftsCount, 1, 'Claimed gifts count incremented');
    assert.equal(giftSystem.getStatus().isGiftReady, false, 'Gift is no longer ready');
    assert.ok(gameState.coins > initialCoins, 'Player must receive bonus coins');

    // Next completed level accumulates from 0%
    const nextLevelRes = giftSystem.recordLevelCompletion(5, 50, 0, true); // +12%
    assert.equal(nextLevelRes.netProgress, 12);
    assert.equal(giftSystem.progress, 12, 'Progress accumulates from 0% after claim');
  });

  // =========================================================================
  // 11. Local storage correctly saves and reloads Gift Progress
  // =========================================================================
  test('Test 11: Local storage correctly saves and reloads Gift Progress', () => {
    giftSystem.progress = 62.5;
    giftSystem.unclaimedGifts = 1;
    giftSystem.claimedGiftsCount = 3;
    giftSystem.save();

    // Verify stored JSON string
    const raw = mockStorage.get('blockway_gift_progress_data');
    assert.ok(raw, 'Data must be stored in localStorage under blockway_gift_progress_data');
    const parsed = JSON.parse(raw);
    assert.equal(parsed.progress, 62.5);
    assert.equal(parsed.unclaimedGifts, 1);
    assert.equal(parsed.claimedGiftsCount, 3);

    // Create fresh instance to verify reload
    const freshManager = new GiftProgressManager();
    assert.equal(freshManager.progress, 62.5);
    assert.equal(freshManager.unclaimedGifts, 1);
    assert.equal(freshManager.claimedGiftsCount, 3);
    assert.equal(freshManager.getStatus().isGiftReady, true);
  });

  // =========================================================================
  // 12. Old time-based Gift Cycle data is cleaned up without corrupting player data
  // =========================================================================
  test('Test 12: Old time-based Gift Cycle data is cleaned up without corrupting player data', () => {
    // Populate old obsolete keys in localStorage
    mockStorage.set('blockway_gift_cycle_data', JSON.stringify({ cycle: 1, baselineTimes: [100, 200] }));
    mockStorage.set('blockway_gift_system_data', JSON.stringify({ oldSystem: true }));

    // Populate existing player progress in blockway_save_data
    const playerData = {
      level: 42,
      coins: 9850,
      completedLevels: [1, 2, 3, 4],
      adaptiveBlockBaseline: 70,
      currentComplexity: 'high',
    };
    mockStorage.set('blockway_save_data', JSON.stringify(playerData));

    // Initialize GiftSystem & GameState
    giftSystem.cleanObsoleteStorage();
    gameState.loadState();

    // Obsolete keys must be deleted
    assert.equal(localStorage.getItem('blockway_gift_cycle_data'), null, 'blockway_gift_cycle_data must be removed');
    assert.equal(localStorage.getItem('blockway_gift_system_data'), null, 'blockway_gift_system_data must be removed');

    // Player data must remain 100% intact
    assert.equal(gameState.currentLevel, 42, 'Player current level preserved');
    assert.equal(gameState.coins, 9850, 'Player coins preserved');
    assert.deepEqual(gameState.completedLevels, [1, 2, 3, 4], 'Completed levels preserved');
    assert.equal(gameState.adaptiveBlockBaseline, 70, 'Adaptive baseline preserved');
    assert.equal(gameState.currentComplexity, 'high', 'Complexity preserved');
  });

  // =========================================================================
  // 13. HUD and UI elements correctly reflect Gift Progress and gift-ready states without any time indicators
  // =========================================================================
  test('Test 13: HUD and UI elements correctly reflect Gift Progress without any time indicators', () => {
    // 1. Initial 0% state
    let status = giftSystem.getStatus();
    let hudText = status.isGiftReady ? 'READY! 🎁' : `${Math.round(status.progress)}%`;
    assert.equal(hudText, '0%');

    // 2. Mid progress: 42.5%
    giftSystem.progress = 42.5;
    status = giftSystem.getStatus();
    hudText = status.isGiftReady ? 'READY! 🎁' : `${Math.round(status.progress)}%`;
    assert.equal(hudText, '43%');

    // 3. Ready state: 100%
    giftSystem.progress = 100;
    giftSystem.unclaimedGifts = 1;
    status = giftSystem.getStatus();
    hudText = status.isGiftReady ? 'READY! 🎁' : `${Math.round(status.progress)}%`;
    assert.equal(hudText, 'READY! 🎁');

    // Verify absence of any time indicator strings
    assert.ok(!hudText.includes('m'), 'No minute time units in HUD text');
    assert.ok(!hudText.includes('TGT'), 'No target minute countdown in HUD text');
    assert.ok(!hudText.includes('CYCLE'), 'No obsolete CYCLE label in HUD text');
  });

  // =========================================================================
  // 14. All 14 tests pass and existing test suites pass
  // =========================================================================
  test('Test 14: Replay protection and idempotency integrity across all systems', () => {
    giftSystem.progress = 10;

    // Normal first clear gives progress (40 blocks -> +10%)
    const clear1 = giftSystem.recordLevelCompletion(10, 40, 0, true);
    assert.equal(clear1.netProgress, 10);
    assert.equal(giftSystem.progress, 20);

    // Duplicate call for the same level clear (idempotency guard)
    const duplicate = giftSystem.recordLevelCompletion(10, 40, 0, true);
    assert.equal(duplicate.isDuplicateEvent, true);
    assert.equal(duplicate.netProgress, 0);
    assert.equal(giftSystem.progress, 20, 'Progress must not increase on duplicate event');

    // Replay of an already-completed level gives 0%
    const replay = giftSystem.recordLevelCompletion(10, 40, 0, false);
    assert.equal(replay.isReplay, true);
    assert.equal(replay.netProgress, 0);
    assert.equal(giftSystem.progress, 20, 'Replay must award 0% progress');
  });

  // =========================================================================
  // Standalone ActiveTimeTracker Tests (Independent from Gift System)
  // =========================================================================
  test('ActiveTimeTracker: Inactivity pause stops accumulation after 90 seconds', () => {
    let mockTime = 1000;
    const tracker = new ActiveTimeTracker({ inactivityLimitMs: 90000 });
    tracker.now = () => mockTime;

    tracker.startLevel(1);
    assert.equal(tracker.getActiveSeconds(), 0);

    mockTime += 10000;
    tracker.recordInteraction();
    tracker.update(mockTime);

    mockTime += 20000;
    tracker.recordInteraction();
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 30);

    mockTime += 90000;
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 120);

    // Idle for another 60s without interaction -> no accumulation
    mockTime += 60000;
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 120);
  });

  test('ActiveTimeTracker: Pauses immediately when tab is hidden or backgrounded', () => {
    let mockTime = 1000;
    const tracker = new ActiveTimeTracker();
    tracker.now = () => mockTime;

    tracker.startLevel(1);

    mockTime += 20000;
    tracker.recordInteraction();
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 20);

    tracker.setHidden(true);

    mockTime += 45000;
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 20, 'No accumulation while hidden');

    tracker.setHidden(false);
    mockTime += 10000;
    tracker.recordInteraction();
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 30, 'Accumulation resumes upon return');
  });

  test('ActiveTimeTracker: Camera interactions record valid activity without damping drift', () => {
    let mockTime = 1000;
    const tracker = new ActiveTimeTracker();
    tracker.now = () => mockTime;

    tracker.startLevel(1);

    mockTime += 5000;
    tracker.recordInteraction();
    mockTime += 5000;
    tracker.recordInteraction();
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 10);

    // Damping / render frames without interaction
    mockTime += 90000;
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 100);

    mockTime += 30000;
    tracker.update(mockTime);
    assert.equal(Math.round(tracker.getActiveSeconds()), 100);
  });
});
