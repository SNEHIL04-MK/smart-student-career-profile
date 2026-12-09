/**
 * BLOCKWAY — Generous Coin Economy & Reward System
 * 
 * Features:
 * - Configured Level 1–20 schedule preserved as the strict minimum baseline.
 * - Dynamic rewards factoring in level number, block count, puzzle difficulty,
 *   and special milestone completion bonuses.
 * - Higher levels yield noticeably higher rewards reflecting player effort.
 * - Replay protection: Replaying completed levels awards strictly 0 coins.
 * - Endless level scaling with natural plateaus and milestone bonuses.
 */

export const INITIAL_LEVEL_REWARDS = [
  7,   // Level 1
  15,  // Level 2
  19,  // Level 3
  23,  // Level 4
  28,  // Level 5
  32,  // Level 6
  37,  // Level 7
  43,  // Level 8
  48,  // Level 9
  54,  // Level 10
  61,  // Level 11
  68,  // Level 12
  75,  // Level 13
  83,  // Level 14
  92,  // Level 15
  101, // Level 16
  111, // Level 17
  122, // Level 18
  134, // Level 19
  147, // Level 20
];

class RewardSystemManager {
  constructor() {
    this.schedule = [...INITIAL_LEVEL_REWARDS];
  }

  /**
   * Retrieves the baseline schedule reward for a level.
   * @param {number} levelNumber
   * @returns {number}
   */
  getBaseReward(levelNumber) {
    if (levelNumber <= 0) return this.schedule[0];

    // Levels 1–20: Exact baseline schedule
    if (levelNumber <= this.schedule.length) {
      return this.schedule[levelNumber - 1];
    }

    // Levels 21+: Endless baseline progression with difficulty plateaus
    const offset = levelNumber - 20;

    // Plateau logic: repeat baseline on specific cycles to vary pacing
    if (offset % 5 === 3 || offset % 7 === 0) {
      return this.getBaseReward(levelNumber - 1);
    }

    const baseIncrement = 147 + offset * 7;
    const variation = Math.floor(Math.sin(offset * 0.72) * 4);
    return Math.max(150, baseIncrement + variation);
  }

  /**
   * Generous coin reward calculation factoring in level, block count, difficulty,
   * first-time completion, and milestone bonuses.
   * @param {number} levelNumber
   * @param {Object} [options]
   * @param {number} [options.blockCount]
   * @param {boolean} [options.isFirstClear=true]
   * @returns {{ totalCoins: number, breakdown: Object, isReplay: boolean }}
   */
  calculateReward(levelNumber, options = {}) {
    const { blockCount = 10, isFirstClear = true } = options;

    // Replay protection: already completed levels award 0 coins
    if (!isFirstClear) {
      return {
        totalCoins: 0,
        breakdown: { base: 0, blockBonus: 0, milestoneBonus: 0, difficultyBonus: 0 },
        isReplay: true,
      };
    }

    // 1. Minimum baseline reward
    const baseReward = this.getBaseReward(levelNumber);

    // 2. Block Count Scaling (rewarding players for clearing larger structures)
    // Extra coins for blocks above baseline minimum
    const blockBonus = Math.max(0, Math.floor((blockCount - 6) * 1.5));

    // 3. Special Milestone Completion Bonuses
    let milestoneBonus = 0;
    if (levelNumber === 5) {
      milestoneBonus = 15; // Gateway Arch Tier 1 Completion
    } else if (levelNumber === 10) {
      milestoneBonus = 25; // Twin Towers Tier 2 Completion
    } else if (levelNumber === 15) {
      milestoneBonus = 40; // Skybridge Hub Tier 3 Completion
    } else if (levelNumber === 20) {
      milestoneBonus = 75; // Master Monolith Finale Grand Milestone
    } else if (levelNumber > 20 && levelNumber % 10 === 0) {
      milestoneBonus = 60 + Math.min(180, Math.floor((levelNumber - 20) * 2.5));
    } else if (levelNumber > 20 && levelNumber % 5 === 0) {
      milestoneBonus = 30 + Math.min(90, Math.floor((levelNumber - 20) * 1.2));
    }

    // 4. Difficulty / Tier Complexity Bonus
    let difficultyBonus = 0;
    if (levelNumber >= 16 && levelNumber <= 20) {
      difficultyBonus = 20; // Advanced 4-layer puzzles
    } else if (levelNumber >= 11 && levelNumber <= 15) {
      difficultyBonus = 12; // Hard 3-layer puzzles
    } else if (levelNumber >= 6 && levelNumber <= 10) {
      difficultyBonus = 6;  // Medium puzzles
    } else if (levelNumber > 20) {
      difficultyBonus = Math.min(60, 25 + Math.floor((levelNumber - 20) * 0.9));
    }

    // Total reward is guaranteed to be >= base schedule
    const totalCoins = Math.max(baseReward, baseReward + milestoneBonus + blockBonus + difficultyBonus);

    return {
      totalCoins,
      breakdown: {
        base: baseReward,
        blockBonus,
        milestoneBonus,
        difficultyBonus,
      },
      isReplay: false,
    };
  }

  /**
   * Shorthand helper returning total coins for a level
   * @param {number} levelNumber
   * @param {Object} [options]
   * @returns {number}
   */
  getLevelReward(levelNumber, options = {}) {
    return this.calculateReward(levelNumber, options).totalCoins;
  }

  /**
   * Validates whether a coin reward should be awarded (prevents duplicate rewards)
   * @param {number} levelNumber
   * @param {Array<number>} completedLevels
   * @returns {boolean}
   */
  canAwardLevelReward(levelNumber, completedLevels = []) {
    return !completedLevels.includes(levelNumber);
  }
}

export const rewardSystem = new RewardSystemManager();
