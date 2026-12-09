/**
 * BLOCKWAY — Level Completion Screen Display, Animation & Data Binding Tests
 *
 * Tests all required scenarios:
 * 1. Level awarding both coins and gift progress (with staggered rollup animation).
 * 2. Level awarding zero coins.
 * 3. Level awarding zero gift progress (e.g., heavy wrong-block penalties).
 * 4. Gift progress crossing 100% (clamped total at 100%, unlock state flagged).
 * 5. Completion screen reopening (no duplicate credit, settled values match saved balances).
 * 6. Replay behavior (0 coins, 0 gift progress, saved balances preserved).
 * 7. Exact consistency between displayed totals and persisted GameState / GiftSystem balances.
 * 8. HTML & CSS structural verification (2-card layout, labels, progress bar).
 */

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  COIN_ANIM_START_MS,
  COIN_ANIM_END_MS,
  GIFT_ANIM_START_MS,
  GIFT_ANIM_END_MS,
  formatPercentValue,
  formatEarnedCoinsText,
  buildLevelCompleteViewModel,
  computeCompletionAnimationFrame,
} from '../src/systems/LevelCompletePresenter.js';

import { gameState } from '../src/systems/GameState.js';
import { giftSystem } from '../src/systems/GiftSystem.js';

const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => mockStorage.get(key) || null,
  setItem: (key, value) => mockStorage.set(key, String(value)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

describe('BLOCKWAY Level Completion Screen Display & Animation', () => {
  beforeEach(() => {
    mockStorage.clear();
    giftSystem.reset();
    gameState.currentLevel = 1;
    gameState.coins = 5000;
    gameState.completedLevels = [];
    gameState.performanceHistory = [];
    gameState.currentLevelMistakes = 0;
    if (gameState.currentLevelWrongBlocks) {
      gameState.currentLevelWrongBlocks.clear();
    }
  });

  test('1. Level awarding coins and gift progress displays earned, totals, and rolls up smoothly', () => {
    const startCoins = gameState.coins;
    const levelData = gameState.getCurrentLevelData(1);
    const summary = gameState.completeCurrentLevel({ activeSeconds: 12, mistakes: 0, uniqueWrongBlocks: 0 });
    const liveState = gameState.getState();

    assert.ok(summary.coinsAwarded > 0, 'Level 1 first clear must award coins');
    assert.equal(summary.giftResult.netProgress, 10, 'Level 1 (6 blocks) awards 10% gift progress');

    const vm = buildLevelCompleteViewModel({
      levelData,
      summary,
      liveCoins: liveState.coins,
      liveGiftStatus: liveState.giftStatus,
      isReopened: false,
    });

    assert.equal(vm.coins.earned, summary.coinsAwarded);
    assert.equal(vm.coins.totalBefore, startCoins);
    assert.equal(vm.coins.totalAfter, startCoins + summary.coinsAwarded);
    assert.equal(vm.coins.earnedText, `+${summary.coinsAwarded.toLocaleString()} Coins`);
    assert.equal(vm.coins.totalText, (startCoins + summary.coinsAwarded).toLocaleString());
    assert.equal(vm.coins.isZero, false);

    assert.equal(vm.gift.earned, 10);
    assert.equal(vm.gift.totalBefore, 0);
    assert.equal(vm.gift.totalAfter, 10);
    assert.equal(vm.gift.earnedText, '+10%');
    assert.equal(vm.gift.totalText, '10%');
    assert.equal(vm.gift.isZero, false);

    // At t=0: earned is ready, totals still at pre-level starting baseline
    const f0 = computeCompletionAnimationFrame(vm, 0, false);
    assert.equal(f0.coinDisplayTotal, startCoins);
    assert.equal(f0.giftDisplayTotal, 0);
    assert.equal(f0.done, false);

    // Mid-coin animation (coins moving before gift starts or mid-stagger)
    const fMid = computeCompletionAnimationFrame(vm, (COIN_ANIM_START_MS + COIN_ANIM_END_MS) / 2, false);
    assert.ok(fMid.coinDisplayTotal > startCoins && fMid.coinDisplayTotal < vm.coins.totalAfter);

    // Coins settle before gift finishes
    const fCoinsDone = computeCompletionAnimationFrame(vm, COIN_ANIM_END_MS, false);
    assert.equal(fCoinsDone.coinSettled, true);
    assert.equal(fCoinsDone.coinDisplayTotal, vm.coins.totalAfter);
    assert.equal(fCoinsDone.giftSettled, false);

    // Final settled frame
    const fEnd = computeCompletionAnimationFrame(vm, GIFT_ANIM_END_MS, false);
    assert.equal(fEnd.done, true);
    assert.equal(fEnd.coinDisplayText, vm.coins.totalText);
    assert.equal(fEnd.giftDisplayText, '10%');
    assert.equal(fEnd.giftDisplayTotal, 10);
  });

  test('2. Level awarding zero coins formats +0 Coins and preserves exact coin balance', () => {
    const levelData = gameState.getCurrentLevelData(1);
    const fakeZeroCoinSummary = {
      level: 1,
      coinsAwarded: 0,
      isFirstClear: true,
      giftResult: {
        netProgress: 20,
        prevProgress: 10,
        progress: 30,
        isReplay: false,
        justUnlocked: false,
        isGiftReady: false,
      },
      giftStatus: { progress: 30, isGiftReady: false },
    };

    const vm = buildLevelCompleteViewModel({
      levelData,
      summary: fakeZeroCoinSummary,
      liveCoins: 5153,
      liveGiftStatus: { progress: 30, isGiftReady: false },
      isReopened: false,
    });

    assert.equal(vm.coins.earned, 0);
    assert.equal(vm.coins.earnedText, '+0 Coins');
    assert.equal(vm.coins.totalText, '5,153');
    assert.equal(vm.coins.isZero, true);
    assert.equal(vm.coins.totalBefore, 5153);

    const frame = computeCompletionAnimationFrame(vm, 0, false);
    assert.equal(frame.coinSettled, true);
    assert.equal(frame.coinDisplayTotal, 5153);
  });

  test('3. Level awarding zero gift progress (full penalty) preserves cumulative gift progress', () => {
    giftSystem.progress = 42;
    gameState.currentLevel = 1; // 6 blocks: Normal 20%, penalty 0.50%/wrong block -> 40 wrong = 0% net
    const levelData = gameState.getCurrentLevelData(1);
    const summary = gameState.completeCurrentLevel({ activeSeconds: 20, mistakes: 40, uniqueWrongBlocks: 40 });
    const liveState = gameState.getState();

    assert.equal(summary.giftResult.netProgress, 0);
    assert.equal(liveState.giftStatus.progress, 42);

    const vm = buildLevelCompleteViewModel({
      levelData,
      summary,
      liveCoins: liveState.coins,
      liveGiftStatus: liveState.giftStatus,
      isReopened: false,
    });

    assert.equal(vm.gift.earned, 0);
    assert.equal(vm.gift.earnedText, '+0%');
    assert.equal(vm.gift.totalText, '42%');
    assert.equal(vm.gift.totalBefore, 42);
    assert.equal(vm.gift.totalAfter, 42);
    assert.equal(vm.gift.isZero, true);
  });

  test('4. Gift progress crossing 100% shows earned contribution and clamps Total Progress to 100%', () => {
    giftSystem.progress = 95;
    gameState.currentLevel = 2; // 8 blocks -> Normal 10% -> 95 + 10 = 105 -> clamped to 100%
    const levelData = gameState.getCurrentLevelData(2);
    const summary = gameState.completeCurrentLevel({ activeSeconds: 15, mistakes: 0, uniqueWrongBlocks: 0 });
    const liveState = gameState.getState();

    assert.equal(summary.giftResult.netProgress, 10);
    assert.equal(summary.giftResult.progress, 100);
    assert.equal(summary.giftResult.justUnlocked, true);

    const vm = buildLevelCompleteViewModel({
      levelData,
      summary,
      liveCoins: liveState.coins,
      liveGiftStatus: liveState.giftStatus,
      isReopened: false,
    });

    assert.equal(vm.gift.earned, 10);
    assert.equal(vm.gift.earnedText, '+10%');
    assert.equal(vm.gift.totalBefore, 95);
    assert.equal(vm.gift.totalAfter, 100);
    assert.equal(vm.gift.totalText, '100%');
    assert.equal(vm.gift.justUnlocked, true);
    assert.equal(vm.gift.isGiftReady, true);

    const fEnd = computeCompletionAnimationFrame(vm, GIFT_ANIM_END_MS, false);
    assert.equal(fEnd.giftDisplayTotal, 100);
    assert.equal(fEnd.giftDisplayText, '100%');
  });

  test('5. Reopening completion screen does not double-credit and preserves authoritative saved balances', () => {
    const startCoins = gameState.coins;
    giftSystem.progress = 42;
    const levelData = gameState.getCurrentLevelData(1);

    // Complete level ONCE
    const summary = gameState.completeCurrentLevel({ activeSeconds: 10, mistakes: 0, uniqueWrongBlocks: 0 });
    const savedCoins = gameState.coins;
    const savedGift = giftSystem.getStatus(1);

    // Simulate reopening modal without calling completeCurrentLevel() again
    const reopenedVm = buildLevelCompleteViewModel({
      levelData,
      summary,
      liveCoins: savedCoins,
      liveGiftStatus: savedGift,
      isReopened: true,
    });

    assert.equal(reopenedVm.coins.earned, summary.coinsAwarded);
    assert.equal(reopenedVm.coins.totalBefore, savedCoins, 'Reopened view should not re-animate from lower balance');
    assert.equal(reopenedVm.coins.totalAfter, savedCoins);
    assert.equal(reopenedVm.gift.earned, 10);
    assert.equal(reopenedVm.gift.totalAfter, 52);
    assert.equal(gameState.coins, startCoins + summary.coinsAwarded, 'Saved coins must not double-credit');
    assert.equal(giftSystem.progress, 52, 'Saved gift progress must not double-credit');
  });

  test('6. Replay behavior awards zero coins & zero gift progress while matching saved balances', () => {
    gameState.currentLevel = 1;
    const levelData = gameState.getCurrentLevelData(1);

    // First clear
    gameState.completeCurrentLevel({ activeSeconds: 10, mistakes: 0, uniqueWrongBlocks: 0 });
    const coinsAfterFirst = gameState.coins;
    const giftAfterFirst = giftSystem.progress;

    // Replay same level
    const replaySummary = gameState.completeCurrentLevel({ activeSeconds: 8, mistakes: 0, uniqueWrongBlocks: 0 });
    const liveState = gameState.getState();

    assert.equal(replaySummary.isFirstClear, false);
    assert.equal(replaySummary.coinsAwarded, 0);
    assert.equal(replaySummary.giftResult.netProgress, 0);
    assert.equal(gameState.coins, coinsAfterFirst);
    assert.equal(giftSystem.progress, giftAfterFirst);

    const vm = buildLevelCompleteViewModel({
      levelData,
      summary: replaySummary,
      liveCoins: liveState.coins,
      liveGiftStatus: liveState.giftStatus,
      isReopened: false,
    });

    assert.equal(vm.coins.earnedText, '+0 Coins');
    assert.equal(vm.coins.totalAfter, coinsAfterFirst);
    assert.equal(vm.gift.earnedText, '+0%');
    assert.equal(vm.gift.totalAfter, giftAfterFirst);
  });

  test('7. Displayed totals match persisted saved balances across save/reload', () => {
    gameState.currentLevel = 1;
    const levelData = gameState.getCurrentLevelData(1);
    const summary = gameState.completeCurrentLevel({ activeSeconds: 12, mistakes: 0, uniqueWrongBlocks: 0 });
    gameState.saveState();

    // Reload from localStorage
    gameState.loadState();
    const reloadedState = gameState.getState();
    const reloadedGift = giftSystem.getStatus(1);

    const vm = buildLevelCompleteViewModel({
      levelData,
      summary,
      liveCoins: reloadedState.coins,
      liveGiftStatus: reloadedGift,
    });

    assert.equal(vm.coins.totalAfter, reloadedState.coins);
    assert.equal(vm.gift.totalAfter, reloadedGift.progress);
  });

  test('8. Level Completion DOM keeps two-card layout and both This Level + Total elements', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    assert.ok(html.includes('id="level-complete-overlay"'));
    assert.ok(html.includes('id="reward-card-coins"'));
    assert.ok(html.includes('id="reward-card-gift"'));
    assert.ok(html.includes('id="reward-coin-text"'));
    assert.ok(html.includes('id="reward-coin-total"'));
    assert.ok(html.includes('id="reward-gift-text"'));
    assert.ok(html.includes('id="reward-gift-total"'));
    assert.ok(html.includes('id="reward-gift-bar"'));
    assert.ok(html.includes('id="btn-next-level"'));
  });
});
