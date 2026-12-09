/**
 * BLOCKWAY — End-to-End Gift Progress & Periodic 2X Ad Offer Tests
 * Verifies all 7 Gift Progress lifecycle scenarios and periodic 2X coin bonus cadence.
 */

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { giftSystem, GiftProgressManager } from '../src/systems/GiftSystem.js';
import { gameState } from '../src/systems/GameState.js';
import { shouldOffer2xCoinAd } from '../src/systems/AdRewardSystem.js';

const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => (mockStorage.has(key) ? mockStorage.get(key) : null),
  setItem: (key, value) => mockStorage.set(key, String(value)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

describe('BLOCKWAY Gift Progress E2E & Periodic 2X Ad Tests', () => {
  beforeEach(() => {
    mockStorage.clear();
    gameState.resetProgress();
  });

  test('1. Complete a 6-block level (Level 1) with no wrong selections -> +10%', () => {
    const levelData = gameState.getCurrentLevelData(1);
    assert.equal(levelData.layout.length, 6);

    const summary = gameState.completeCurrentLevel({ activeSeconds: 10 });
    assert.equal(summary.isFirstClear, true);
    assert.equal(summary.giftResult.netProgress, 10);
    assert.equal(giftSystem.getStatus(1).progress, 10);
  });

  test('2. Complete a level after one unique wrong selection -> 9.75%', () => {
    gameState.recordBlockSelection(false, { block: { gridPosition: { x: 0, y: 0, z: 0 } } });
    const summary = gameState.completeCurrentLevel({ activeSeconds: 12 });

    assert.equal(summary.uniqueWrongBlocks, 1);
    assert.equal(summary.giftResult.netProgress, 9.75);
    assert.equal(giftSystem.getStatus(1).progress, 9.75);
  });

  test('3. Tap the same wrong block multiple times -> still 1 unique wrong block penalty', () => {
    const block = { gridPosition: { x: 1, y: 0, z: 0 } };
    for (let i = 0; i < 6; i++) {
      gameState.recordBlockSelection(false, { block });
    }
    const summary = gameState.completeCurrentLevel({ activeSeconds: 12 });

    assert.equal(summary.mistakes, 6);
    assert.equal(summary.uniqueWrongBlocks, 1);
    assert.equal(summary.giftResult.netProgress, 9.75);
    assert.equal(giftSystem.getStatus(1).progress, 9.75);
  });

  test('4. Complete two consecutive levels -> accumulates cleanly', () => {
    const s1 = gameState.completeCurrentLevel({ activeSeconds: 10 });
    assert.equal(s1.giftResult.netProgress, 10);

    gameState.advanceToNextLevel();
    const s2 = gameState.completeCurrentLevel({ activeSeconds: 12 });
    assert.equal(s2.giftResult.netProgress, 10);
    assert.equal(giftSystem.getStatus(2).progress, 20);
  });

  test('5. Restart game -> saved Gift Progress and completedLevels restore intact without erasing', () => {
    gameState.completeCurrentLevel({ activeSeconds: 10 }); // Level 1 -> 10%
    gameState.advanceToNextLevel();
    gameState.recordBlockSelection(false, { block: { gridPosition: { x: 0, y: 0, z: 0 } } });
    gameState.completeCurrentLevel({ activeSeconds: 12 }); // Level 2 -> 10 + 9.75 = 19.75%
    gameState.advanceToNextLevel();

    // Verify localStorage has both keys saved
    assert.ok(mockStorage.get('blockway_gift_progress_data'));
    assert.ok(mockStorage.get('blockway_save_data'));

    // Simulate app restart
    const reloadedGiftManager = new GiftProgressManager();
    gameState.loadState();

    assert.equal(reloadedGiftManager.progress, 19.75);
    assert.equal(gameState.currentLevel, 3);
    assert.deepEqual(gameState.completedLevels, [1, 2]);
  });

  test('6. Reach 100% -> unlocks gift, and claim resets progress to 0%', () => {
    for (let lvl = 1; lvl <= 10; lvl++) {
      gameState.completeCurrentLevel({ activeSeconds: 10 });
      if (lvl < 10) gameState.advanceToNextLevel();
    }

    const status = giftSystem.getStatus(10);
    assert.equal(status.progress, 100);
    assert.equal(status.isGiftReady, true);
    assert.equal(status.unclaimedGifts, 1);

    const coinsBeforeClaim = gameState.coins;
    const claim = gameState.claimMysteryGift();
    assert.ok(claim && claim.success);
    assert.equal(giftSystem.getStatus(10).progress, 0);
    assert.equal(giftSystem.getStatus(10).isGiftReady, false);
    assert.ok(gameState.coins > coinsBeforeClaim);
  });

  test('7. Incomplete level does not award gift progress', () => {
    gameState.recordBlockSelection(true, { block: { gridPosition: { x: 0, y: 0, z: 0 } } });
    gameState.recordBlockSelection(false, { block: { gridPosition: { x: 1, y: 0, z: 0 } } });
    // Level not completed yet
    assert.equal(giftSystem.getStatus(1).progress, 0);
    assert.equal(gameState.completedLevels.length, 0);
  });

  test('8. 2X Coins Watch-Ad offer shows strictly on periodic bonus levels (4, 7, 10, 14...) and never every level', () => {
    assert.equal(shouldOffer2xCoinAd(1, 50, true), false);
    assert.equal(shouldOffer2xCoinAd(2, 50, true), false);
    assert.equal(shouldOffer2xCoinAd(3, 50, true), false);
    assert.equal(shouldOffer2xCoinAd(4, 50, true), true);
    assert.equal(shouldOffer2xCoinAd(5, 50, true), false);
    assert.equal(shouldOffer2xCoinAd(6, 50, true), false);
    assert.equal(shouldOffer2xCoinAd(7, 50, true), true);
    assert.equal(shouldOffer2xCoinAd(8, 50, true), false);
    assert.equal(shouldOffer2xCoinAd(9, 50, true), false);
    assert.equal(shouldOffer2xCoinAd(10, 103, true), true);
    assert.equal(shouldOffer2xCoinAd(14, 120, true), true);
    assert.equal(shouldOffer2xCoinAd(17, 130, true), true);
    // Replay or 0 coins never shows 2X Ad offer
    assert.equal(shouldOffer2xCoinAd(10, 0, false), false);
    assert.equal(shouldOffer2xCoinAd(4, 50, false), false);

    // 2X bonus adds exact doubled difference cleanly
    const before = gameState.coins;
    gameState.claim2xAdBonus(103);
    assert.equal(gameState.coins, before + 103);
  });
});
