/**
 * BLOCKWAY — Block-Based Gift Progress System
 * 
 * Rules:
 * 1. Progress and Penalty Tiers (based strictly on level total block count):
 *    - 1–40 blocks:   Normal 10%, Penalty 0.25% per unique wrong block
 *    - 41–100 blocks:  Normal 12%, Penalty 0.15% per unique wrong block
 *    - 101–120 blocks: Normal 15%, Penalty 0.15% per unique wrong block
 *    - 121–175 blocks: Normal 17%, Penalty 0.10% per unique wrong block
 *    - 176–250 blocks: Normal 18%, Penalty 0.10% per unique wrong block
 *    - 251–400 blocks: Normal 20%, Penalty 0.05% per unique wrong block
 *    - 401–500 blocks: Normal 25%, Penalty 0.05% per unique wrong block
 * 
 * 2. Unique Wrong Block Counting:
 *    - Each unique incorrectly selected block counts penalty once.
 *    - Repeat selections on the SAME wrong block produce ZERO additional penalty.
 *    - Selections on different wrong blocks each count once.
 *    - Tracking resets cleanly between levels.
 * 
 * 3. Level Independence & Clamping:
 *    - Level Net Progress = max(0, Normal Progress - (Unique Wrong Blocks * Penalty Rate)).
 *    - Never deducts from progress earned in previous levels.
 *    - Net progress can never fall below 0%.
 *    - Progress is added strictly upon level completion, not during gameplay.
 * 
 * 4. Gift Unlock & Continuous Loop:
 *    - Total progress accumulates across completed levels.
 *    - Reaching 100% unlocks 1 gift (isGiftReady = true).
 *    - Claiming/opening the gift resets total progress to 0%.
 *    - Subsequent completed levels accumulate towards next gift starting from 0%.
 * 
 * 5. Persistence & Migration:
 *    - Saves to 'blockway_gift_progress_data'.
 *    - Automatically removes obsolete 'blockway_gift_cycle_data' and 'blockway_gift_system_data'.
 */

export const GIFT_TIERS = [
  { minBlocks: 1,   maxBlocks: 40,  normalProgress: 10, penaltyPerWrongBlock: 0.25 },
  { minBlocks: 41,  maxBlocks: 100, normalProgress: 12, penaltyPerWrongBlock: 0.15 },
  { minBlocks: 101, maxBlocks: 120, normalProgress: 15, penaltyPerWrongBlock: 0.15 },
  { minBlocks: 121, maxBlocks: 175, normalProgress: 17, penaltyPerWrongBlock: 0.10 },
  { minBlocks: 176, maxBlocks: 250, normalProgress: 18, penaltyPerWrongBlock: 0.10 },
  { minBlocks: 251, maxBlocks: 400, normalProgress: 20, penaltyPerWrongBlock: 0.05 },
  { minBlocks: 401, maxBlocks: 500, normalProgress: 25, penaltyPerWrongBlock: 0.05 },
];

/**
 * Returns the matching gift tier for a given level block count
 * @param {number} blockCount
 * @returns {typeof GIFT_TIERS[0]}
 */
export function getGiftTier(blockCount) {
  const count = Number(blockCount) || 1;
  for (const tier of GIFT_TIERS) {
    if (count >= tier.minBlocks && count <= tier.maxBlocks) {
      return tier;
    }
  }
  if (count < 1) return GIFT_TIERS[0];
  return GIFT_TIERS[GIFT_TIERS.length - 1];
}

/**
 * Calculates level gift progress and penalties strictly per specification:
 * Level Net Progress = max(0, Normal Progress - (Unique Wrong Blocks * Penalty Rate))
 * 
 * @param {number} blockCount - Total blocks in the level
 * @param {number} [uniqueWrongCount=0] - Number of distinct wrong blocks selected
 * @returns {{
 *   blockCount: number,
 *   tier: typeof GIFT_TIERS[0],
 *   normalProgress: number,
 *   penaltyPerWrongBlock: number,
 *   uniqueWrongCount: number,
 *   totalPenalty: number,
 *   netProgress: number
 * }}
 */
export function calculateLevelGiftProgress(blockCount, uniqueWrongCount = 0) {
  const tier = getGiftTier(blockCount);
  const normalProgress = tier.normalProgress;
  const penaltyPerWrongBlock = tier.penaltyPerWrongBlock;
  const wrongs = Math.max(0, Math.floor(Number(uniqueWrongCount) || 0));

  // Round floating point operations cleanly
  const rawPenalty = wrongs * penaltyPerWrongBlock;
  const totalPenalty = Math.round(rawPenalty * 1000) / 1000;
  const netProgress = Math.max(0, Math.round((normalProgress - totalPenalty) * 100) / 100);

  return {
    blockCount: Number(blockCount) || 1,
    tier,
    normalProgress,
    penaltyPerWrongBlock,
    uniqueWrongCount: wrongs,
    totalPenalty,
    netProgress,
  };
}

export class GiftProgressManager {
  constructor() {
    this.storageKey = 'blockway_gift_progress_data';
    this.obsoleteCycleKey = 'blockway_gift_cycle_data';
    this.obsoleteSystemKey = 'blockway_gift_system_data';

    // State
    this.progress = 0;            // Accumulated progress (0..100)
    this.unclaimedGifts = 0;      // Count of unlocked gifts ready to open
    this.claimedGiftsCount = 0;   // Count of claimed gifts
    this.giftHistory = [];        // Claim audit log
    this.processedCompletionKeys = new Set(); // In-memory idempotency guard

    this.cleanObsoleteStorage();
    this.load();
  }

  /**
   * Cleans up legacy time-based gift cycle storage keys
   */
  cleanObsoleteStorage() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(this.obsoleteCycleKey);
        localStorage.removeItem(this.obsoleteSystemKey);
      }
    } catch (e) {}
  }

  /**
   * Records a level completion and awards block-based Gift Progress.
   * 
   * Strict Rules:
   * 1. Replays award 0% progress and never alter total progress.
   * 2. Net progress is added only after the level is completed.
   * 3. Previous progress is never decreased.
   * 4. When total reaches 100%, unlocks 1 gift.
   * 
   * @param {number} levelNumber
   * @param {number} blockCount
   * @param {number} [uniqueWrongCount=0]
   * @param {boolean} [isFirstClear=true]
   * @returns {Object} Completion gift summary
   */
  recordLevelCompletion(levelNumber, blockCount, uniqueWrongCount = 0, isFirstClear = true) {
    const lvl = Math.max(1, Number(levelNumber) || 1);
    const bCount = Math.max(1, Number(blockCount) || 1);
    const uWrong = Math.max(0, Math.floor(Number(uniqueWrongCount) || 0));

    // Replay protection: Replaying already completed level awards 0% progress
    if (!isFirstClear) {
      return {
        isReplay: true,
        level: lvl,
        blockCount: bCount,
        uniqueWrongCount: uWrong,
        normalProgress: 0,
        penaltyPerWrongBlock: 0,
        totalPenalty: 0,
        netProgress: 0,
        prevProgress: this.progress,
        progress: this.progress,
        isGiftReady: this.unclaimedGifts > 0,
        justUnlocked: false,
        unclaimedGifts: this.unclaimedGifts,
      };
    }

    // Idempotency protection against duplicate event triggers for the same level clear
    const completionKey = `L${lvl}`;
    if (this.processedCompletionKeys.has(completionKey)) {
      return {
        isDuplicateEvent: true,
        level: lvl,
        netProgress: 0,
        prevProgress: this.progress,
        progress: this.progress,
        isGiftReady: this.unclaimedGifts > 0,
        justUnlocked: false,
        unclaimedGifts: this.unclaimedGifts,
      };
    }
    this.processedCompletionKeys.add(completionKey);

    const calc = calculateLevelGiftProgress(bCount, uWrong);
    const netProgress = calc.netProgress;
    const prevProgress = this.progress;
    let justUnlocked = false;

    // Accumulate net progress (never reduces previous progress)
    const newTotal = Math.round((this.progress + netProgress) * 100) / 100;
    if (newTotal >= 100) {
      this.progress = 100;
      this.unclaimedGifts += 1;
      justUnlocked = true;
    } else {
      this.progress = newTotal;
    }

    this.save();

    return {
      isReplay: false,
      level: lvl,
      blockCount: bCount,
      uniqueWrongCount: calc.uniqueWrongCount,
      normalProgress: calc.normalProgress,
      penaltyPerWrongBlock: calc.penaltyPerWrongBlock,
      totalPenalty: calc.totalPenalty,
      netProgress,
      prevProgress,
      progress: this.progress,
      isGiftReady: this.unclaimedGifts > 0,
      justUnlocked,
      unclaimedGifts: this.unclaimedGifts,
    };
  }

  /**
   * Claims an unlocked gift reward and resets total progress to 0%
   * @returns {{ success: boolean, rewardItem: Object, claimedCount: number, remainingUnclaimed: number, progress: number } | null}
   */
  claimGift() {
    if (this.unclaimedGifts <= 0) {
      return null;
    }

    this.unclaimedGifts = Math.max(0, this.unclaimedGifts - 1);
    this.claimedGiftsCount += 1;
    this.progress = 0; // Reset progress to 0% for the next cycle

    const rewardItem = {
      id: `gift_reward_${this.claimedGiftsCount}`,
      type: 'coins_and_trial',
      name: 'Gift Reward Box',
      coinsBonus: 250 + (this.claimedGiftsCount * 25),
      timestamp: Date.now(),
    };

    this.giftHistory.push(rewardItem);
    this.save();

    return {
      success: true,
      rewardItem,
      claimedCount: this.claimedGiftsCount,
      remainingUnclaimed: this.unclaimedGifts,
      progress: this.progress,
    };
  }

  /**
   * Retrieves summary for UI presentation and system status
   * @param {number} [currentLevel=1]
   * @returns {Object}
   */
  getStatus(currentLevel = 1) {
    const lvl = Math.max(1, Number(currentLevel) || 1);
    return {
      progress: this.progress,
      isGiftReady: this.unclaimedGifts > 0,
      unclaimedGifts: this.unclaimedGifts,
      claimedGiftsCount: this.claimedGiftsCount,
      currentLevel: lvl,
      cycleIndex: 1, // Maintained for backwards-compatibility
    };
  }

  /**
   * Loads gift state from localStorage
   */
  load() {
    try {
      if (typeof localStorage === 'undefined') return;

      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const data = JSON.parse(raw);
        if (typeof data.progress === 'number') {
          this.progress = Math.max(0, Math.min(100, Math.round(data.progress * 100) / 100));
        }
        if (typeof data.unclaimedGifts === 'number') {
          this.unclaimedGifts = Math.max(0, Math.floor(data.unclaimedGifts));
        }
        if (typeof data.claimedGiftsCount === 'number') {
          this.claimedGiftsCount = Math.max(0, Math.floor(data.claimedGiftsCount));
        }
        if (Array.isArray(data.giftHistory)) {
          this.giftHistory = data.giftHistory;
        }
      }
    } catch (e) {
      console.warn('[GiftSystem] Could not parse save data, initializing fresh.');
    }
  }

  /**
   * Persists gift state to localStorage
   */
  save() {
    try {
      if (typeof localStorage === 'undefined') return;

      const data = {
        progress: this.progress,
        unclaimedGifts: this.unclaimedGifts,
        claimedGiftsCount: this.claimedGiftsCount,
        giftHistory: this.giftHistory,
      };
      localStorage.setItem(this.storageKey, JSON.stringify(data));
    } catch (e) {}
  }

  /**
   * Resets all gift data (e.g. for URL ?reset=true or test suite)
   */
  reset() {
    this.progress = 0;
    this.unclaimedGifts = 0;
    this.claimedGiftsCount = 0;
    this.giftHistory = [];
    this.processedCompletionKeys.clear();
    this.cleanObsoleteStorage();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(this.storageKey);
      }
    } catch (e) {}
  }
}

export const giftSystem = new GiftProgressManager();
