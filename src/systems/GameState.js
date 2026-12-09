/**
 * BLOCKWAY — Game State Management System
 * Manages player progression, level tracking, coins, completed levels,
 * active gameplay time tracking, and the 10-level gift cycle system.
 */

import { getLevelData } from '../levels/levelData.js';
import { getBaseBlockCountForLevel } from '../levels/EndlessLevelGenerator.js';
import { rewardSystem } from './RewardSystem.js';
import { giftSystem } from './GiftSystem.js';
import { activeTimeTracker } from './ActiveTimeTracker.js';
import { touchChallengeSystem } from './TouchChallengeSystem.js';

class GameStateManager {
  constructor() {
    this.currentLevel = 1;
    this.coins = 1250;              // Starting balance
    this.completedLevels = [];      // Array of level numbers completed (prevents duplicate rewards)
    this.adaptiveBlockBaseline = 0; // Monotonic performance-adapted block count baseline
    this.currentComplexity = 'normal'; // 'low' (struggling) | 'normal' | 'high' (improving)
    this.adaptivePuzzleHistory = {}; // levelNumber -> puzzleData (preserves variants across refreshes)
    this.performanceHistory = [];   // Array of completed level metrics { level, activeSeconds, mistakes, blockCount, timestamp }
    this.currentLevelMistakes = 0;  // Mistake counter for current active level
    this.currentLevelWrongBlocks = new Set(); // Tracks unique wrong blocks in active level
    this.activeLevelGiftShield = false; // True when Store Gift Shield protects current level
    this.listeners = [];

    this.loadState();
  }

  /**
   * Loads saved progress from localStorage (if available)
   */
  loadState() {
    try {
      // Clean up any obsolete storage keys from old gift system
      giftSystem.cleanObsoleteStorage();

      // Check for URL query parameters (e.g. ?level=1 or ?reset=true)
      let urlLevel = null;
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        if (params.has('reset')) {
          localStorage.removeItem('blockway_save_data');
          localStorage.removeItem('blockway_gift_system_data');
          localStorage.removeItem('blockway_gift_cycle_data');
          localStorage.removeItem('blockway_tutorial_completed');
          localStorage.removeItem('blockway_tutorial_shown');
          this.currentLevel = 1;
          this.coins = 1250;
          this.completedLevels = [];
          this.adaptiveBlockBaseline = 0;
          this.currentComplexity = 'normal';
          this.adaptivePuzzleHistory = {};
          this.performanceHistory = [];
          this.currentLevelMistakes = 0;
          if (this.currentLevelWrongBlocks) {
            this.currentLevelWrongBlocks.clear();
          }
          giftSystem.reset();
          touchChallengeSystem.reset();
          activeTimeTracker.startLevel(1);
          this.saveState();
          return;
        }
        if (params.has('level')) {
          const reqLvl = parseInt(params.get('level'), 10);
          if (!isNaN(reqLvl) && reqLvl >= 1) {
            urlLevel = reqLvl;
          }
        }
      }

      const saved = localStorage.getItem('blockway_save_data');
      if (saved) {
        const data = JSON.parse(saved);
        if (typeof data.level === 'number') this.currentLevel = Math.max(1, data.level);
        if (typeof data.coins === 'number') this.coins = Math.max(0, data.coins);
        if (Array.isArray(data.completedLevels)) {
          this.completedLevels = data.completedLevels;
        }
        if (typeof data.adaptiveBlockBaseline === 'number') {
          this.adaptiveBlockBaseline = Math.max(0, Math.min(500, data.adaptiveBlockBaseline));
        }
        if (typeof data.currentComplexity === 'string') {
          this.currentComplexity = data.currentComplexity;
        }
        if (data.adaptivePuzzleHistory && typeof data.adaptivePuzzleHistory === 'object') {
          this.adaptivePuzzleHistory = data.adaptivePuzzleHistory;
        }
        if (Array.isArray(data.performanceHistory)) {
          this.performanceHistory = data.performanceHistory;
        }
        this.activeLevelGiftShield = data.activeLevelGiftShield === true;
      } else {
        this.activeLevelGiftShield = false;
      }

      // If a specific level was requested via URL, override currentLevel while preserving history
      if (urlLevel !== null) {
        this.currentLevel = urlLevel;
      }
    } catch (e) {
      // Graceful fallback for sandboxed environments
    }
  }

  /**
   * Persists progress to localStorage
   */
  saveState() {
    try {
      const data = {
        level: this.currentLevel,
        coins: this.coins,
        completedLevels: this.completedLevels,
        adaptiveBlockBaseline: this.adaptiveBlockBaseline,
        currentComplexity: this.currentComplexity,
        adaptivePuzzleHistory: this.adaptivePuzzleHistory,
        performanceHistory: this.performanceHistory,
        activeLevelGiftShield: Boolean(this.activeLevelGiftShield),
      };
      localStorage.setItem('blockway_save_data', JSON.stringify(data));
    } catch (e) {
      // Ignore in restricted environments
    }
  }

  /**
   * Registers a listener to state changes
   * @param {function} listener
   */
  subscribe(listener) {
    this.listeners.push(listener);
    // Initial notification
    listener(this.getState());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  notify() {
    const state = this.getState();
    this.listeners.forEach((listener) => listener(state));
    this.saveState();
  }

  getState() {
    const giftStatus = giftSystem.getStatus(this.currentLevel);
    return {
      currentLevel: this.currentLevel,
      coins: this.coins,
      giftStatus,
      completedLevels: [...this.completedLevels],
      adaptiveBlockBaseline: this.adaptiveBlockBaseline,
      currentComplexity: this.currentComplexity,
      levelData: this.getCurrentLevelData(),
    };
  }

  /**
   * Returns a set of all canonical geometry signatures previously generated
   * in the player's adaptive progression history.
   * @returns {Set<string>}
   */
  getForbiddenGeometrySignatures() {
    const set = new Set();
    if (this.adaptivePuzzleHistory) {
      for (const entry of Object.values(this.adaptivePuzzleHistory)) {
        if (entry && entry.geometrySignature) {
          set.add(entry.geometrySignature);
        }
      }
    }
    return set;
  }

  /**
   * Returns a set of all canonical complete puzzle signatures previously generated
   * in the player's adaptive progression history.
   * @returns {Set<string>}
   */
  getForbiddenPuzzleSignatures() {
    const set = new Set();
    if (this.adaptivePuzzleHistory) {
      for (const entry of Object.values(this.adaptivePuzzleHistory)) {
        if (entry && entry.puzzleSignature) {
          set.add(entry.puzzleSignature);
        }
      }
    }
    return set;
  }

  /**
   * Returns canonical or player-persisted level data.
   * Handcrafted levels 1–20 are preserved 100% exactly without adaptive variation.
   * Procedural levels 21–5000 adapt to player performance and enforce uniqueness.
   *
   * @param {number} [levelNumber=this.currentLevel]
   * @returns {Object} Level configuration
   */
  getCurrentLevelData(levelNumber = this.currentLevel) {
    const lvl = Math.max(1, levelNumber);

    // Version 1.0 (Levels 1–1,000): Static, deterministic, shared level catalog
    // Every player receives identical layouts, configurations, and solutions.
    if (lvl <= 1000) {
      return getLevelData(lvl);
    }

    // Check if this level is already saved in adaptive history (preserves puzzle across session/refresh)
    if (this.adaptivePuzzleHistory && this.adaptivePuzzleHistory[lvl]) {
      return this.adaptivePuzzleHistory[lvl];
    }

    // Determine target block count
    let targetBlockCount = getBaseBlockCountForLevel(lvl);
    if (this.adaptiveBlockBaseline > 0) {
      targetBlockCount = Math.max(targetBlockCount, this.adaptiveBlockBaseline);
    }
    if (this.currentComplexity === 'low' && this.performanceHistory.length > 0) {
      // Requirement 7: If the player struggles, maintain the current block count unchanged
      const lastCompleted = this.performanceHistory[this.performanceHistory.length - 1];
      if (lastCompleted && typeof lastCompleted.blockCount === 'number') {
        targetBlockCount = Math.max(this.adaptiveBlockBaseline || 0, lastCompleted.blockCount);
      }
    }
    // Hard ceiling: 500 blocks maximum (Requirement 2)
    targetBlockCount = Math.min(500, targetBlockCount);

    const isAdaptive = Boolean(
      this.currentComplexity !== 'normal' ||
      targetBlockCount !== getBaseBlockCountForLevel(lvl)
    );

    const forbiddenGeometrySignatures = this.getForbiddenGeometrySignatures();
    const forbiddenPuzzleSignatures = this.getForbiddenPuzzleSignatures();

    const data = getLevelData(lvl, {
      adaptiveBlockCount: targetBlockCount,
      complexity: this.currentComplexity,
      isAdaptive,
      forbiddenGeometrySignatures,
      forbiddenPuzzleSignatures,
    });

    // If an adaptive variant was generated, persist in player history
    if (isAdaptive) {
      this.adaptivePuzzleHistory[lvl] = data;
      this.saveState();
    }

    return data;
  }

  /**
   * Generates a stable unique identifier for a block based on its grid coordinates or id.
   * @param {Object} block
   * @returns {string|null}
   */
  getBlockIdentifier(block) {
    if (!block) return null;
    if (block.id) return String(block.id);
    if (block.gridPosition && typeof block.gridPosition.x === 'number') {
      return `${block.gridPosition.x},${block.gridPosition.y},${block.gridPosition.z}`;
    }
    if (typeof block.x === 'number') {
      return `${block.x},${block.y},${typeof block.z === 'number' ? block.z : 0}`;
    }
    return null;
  }

  /**
   * Returns the count of distinct wrong blocks selected in the current active level
   * @returns {number}
   */
  getUniqueWrongBlocksCount() {
    return this.currentLevelWrongBlocks ? this.currentLevelWrongBlocks.size : 0;
  }

  /**
   * Evaluates a genuine player interaction on a block.
   * Feeds directly into active gameplay time tracking and records mistake count.
   * Tracks unique wrong blocks: repeat clicks on the same wrong block produce zero additional penalty.
   * @param {boolean} isCorrect
   * @param {Object} [details]
   */
  recordBlockSelection(isCorrect, details = {}) {
    activeTimeTracker.recordInteraction();
    if (!isCorrect && !this.activeLevelGiftShield) {
      this.currentLevelMistakes = (this.currentLevelMistakes || 0) + 1;
      const block = details.block || details;
      const blockId = this.getBlockIdentifier(block);
      if (blockId) {
        if (!this.currentLevelWrongBlocks) {
          this.currentLevelWrongBlocks = new Set();
        }
        this.currentLevelWrongBlocks.add(blockId);
      }
    }
    return {
      recorded: true,
      isCorrect,
      shieldProtected: Boolean(!isCorrect && this.activeLevelGiftShield),
      mistakes: this.currentLevelMistakes,
      uniqueWrongCount: this.getUniqueWrongBlocksCount(),
    };
  }

  /**
   * Activates Store Gift Shield protection for the current active level (clears existing penalties too).
   */
  activateGiftShield() {
    this.activeLevelGiftShield = true;
    this.currentLevelMistakes = 0;
    if (this.currentLevelWrongBlocks) {
      this.currentLevelWrongBlocks.clear();
    }
    this.notify();
  }

  /**
   * Evaluates player performance cadence every 5 completed levels (Requirement 9).
   * - Struggling player: keeps block count unchanged, reduces complexity to 'low'
   * - Improving player: increases complexity to 'high', allows block progression
   * - Normal player: balanced complexity, standard block progression
   * Monotonic non-decreasing invariant (Requirement 6) is strictly maintained.
   *
   * @returns {Object} Cadence summary
   */
  evaluatePerformanceCadence() {
    const recentHistory = this.performanceHistory.slice(-5);
    if (recentHistory.length === 0) {
      return {
        evaluated: true,
        completedLevelsCount: this.completedLevels.length,
        recentLevels: recentHistory,
        trend: 'normal',
        previousComplexity: this.currentComplexity,
        currentComplexity: this.currentComplexity,
        currentAdaptiveBaseline: this.adaptiveBlockBaseline,
      };
    }

    const totalMistakes = recentHistory.reduce((sum, h) => sum + (h.mistakes || 0), 0);
    const avgMistakes = totalMistakes / recentHistory.length;
    const previousComplexity = this.currentComplexity;
    let trend = 'normal';

    if (avgMistakes >= 2.0) {
      // Struggling player:
      // - Keep current block count unchanged (do not increase, do not decrease)
      // - Reduce puzzle complexity
      // - Simplify dependency relationships
      trend = 'struggling';
      this.currentComplexity = 'low';
      // adaptiveBlockBaseline stays unchanged
    } else if (avgMistakes <= 0.4) {
      // Improving player:
      // - Gradually increase puzzle complexity
      // - Allow block count to increase according to existing progression rules
      // - Never decrease block count
      trend = 'improving';
      this.currentComplexity = 'high';
      const currentLevelBase = getBaseBlockCountForLevel(this.currentLevel);
      if (currentLevelBase > this.adaptiveBlockBaseline) {
        this.adaptiveBlockBaseline = Math.min(500, currentLevelBase);
      }
    } else {
      // Normal performance:
      trend = 'normal';
      this.currentComplexity = 'normal';
      const currentLevelBase = getBaseBlockCountForLevel(this.currentLevel);
      if (currentLevelBase > this.adaptiveBlockBaseline) {
        this.adaptiveBlockBaseline = Math.min(500, currentLevelBase);
      }
    }

    return {
      evaluated: true,
      completedLevelsCount: this.completedLevels.length,
      recentLevels: recentHistory,
      avgMistakes,
      trend,
      previousComplexity,
      currentComplexity: this.currentComplexity,
      currentAdaptiveBaseline: this.adaptiveBlockBaseline,
    };
  }

  /**
   * Updates the adaptive block baseline.
   * Strictly enforces Requirement 6: Block count must NEVER decrease.
   * Strictly enforces Requirement 2: Maximum 500 blocks per level.
   * @param {number} count
   * @returns {number} The updated baseline
   */
  setAdaptiveBlockBaseline(count) {
    if (typeof count === 'number' && count > this.adaptiveBlockBaseline) {
      this.adaptiveBlockBaseline = Math.min(500, Math.round(count));
      this.notify();
    }
    return this.adaptiveBlockBaseline;
  }

  /**
   * Processes a level completion:
   * - Completes active time tracking for the level
   * - Awards generous coins strictly if this level hasn't been rewarded yet (prevents duplicates)
   * - Records performance metrics into history
   * - Triggers 5-level difficulty evaluation cadence (Requirement 9)
   * - Evaluates the 10-level gift cycle using Active Gameplay Time
   * - Updates UI once after completion calculation
   * 
   * @param {Object} [metrics={}]
   * @param {number} [metrics.activeSeconds]
   * @param {number} [metrics.mistakes]
   * @returns {Object} Completion summary
   */
  completeCurrentLevel(metrics = {}) {
    const level = this.currentLevel;
    const isFirstClear = rewardSystem.canAwardLevelReward(level, this.completedLevels);
    const levelData = this.getCurrentLevelData(level);
    const blockCount = levelData && levelData.layout ? levelData.layout.length : 10;

    // Get active gameplay time from tracker or metrics override
    let activeSeconds = typeof metrics.activeSeconds === 'number'
      ? metrics.activeSeconds
      : activeTimeTracker.getActiveSeconds();

    if (activeSeconds <= 0) {
      activeSeconds = 1.0; // Minimum floor for completion timing
    }

    const mistakes = typeof metrics.mistakes === 'number'
      ? metrics.mistakes
      : (this.currentLevelMistakes || 0);

    const uniqueWrongBlocks = typeof metrics.uniqueWrongBlocks === 'number'
      ? metrics.uniqueWrongBlocks
      : this.getUniqueWrongBlocksCount();

    let coinsAwarded = 0;
    let rewardBreakdown = null;
    let cadenceEvaluation = null;

    if (isFirstClear) {
      // First legitimate clear of this level:
      const rewardCalc = rewardSystem.calculateReward(level, {
        blockCount,
        isFirstClear: true,
      });
      coinsAwarded = rewardCalc.totalCoins;
      rewardBreakdown = rewardCalc.breakdown;
      this.coins += coinsAwarded;
      this.completedLevels.push(level);

      // Record performance metrics strictly for newly completed levels
      this.performanceHistory.push({
        level,
        activeSeconds,
        mistakes,
        uniqueWrongBlocks,
        blockCount,
        timestamp: Date.now(),
      });

      // Requirement 9: Difficulty evaluation happens only after every 5 newly completed levels
      if (this.completedLevels.length % 5 === 0) {
        cadenceEvaluation = this.evaluatePerformanceCadence();
      }
    } else {
      // Replay / Duplicate: 0 coins, no performance history append, no cadence evaluation
      rewardBreakdown = { base: 0, blockBonus: 0, milestoneBonus: 0, difficultyBonus: 0 };
    }

    // Reset mistakes and unique wrong block tracking for the completed level
    this.currentLevelMistakes = 0;
    this.activeLevelGiftShield = false;
    if (this.currentLevelWrongBlocks) {
      this.currentLevelWrongBlocks.clear();
    }

    // Evaluate Block-Based Gift Progress (Independent from time & adaptive systems)
    const giftResult = giftSystem.recordLevelCompletion(level, blockCount, uniqueWrongBlocks, isFirstClear);

    // Stop tracking active time for this level
    activeTimeTracker.completeLevel();

    // Notify listeners
    this.notify();

    return {
      level,
      coinsAwarded,
      rewardBreakdown,
      isFirstClear,
      activeSeconds,
      mistakes,
      uniqueWrongBlocks,
      cadenceEvaluation,
      giftResult,
      giftStatus: giftSystem.getStatus(level),
    };
  }

  /**
   * Awards the 2X Coin Rewarded Ad bonus for a periodic bonus level.
   * Strictly opt-in upon rewarded ad completion; does not affect level completion or gift rules.
   * @param {number} bonusCoins
   * @returns {number} New coin balance
   */
  claim2xAdBonus(bonusCoins) {
    const safeBonus = Math.max(0, Math.round(Number(bonusCoins) || 0));
    if (safeBonus <= 0) return this.coins;
    this.coins += safeBonus;
    this.notify();
    return this.coins;
  }

  /**
   * Claims an unlocked cycle gift reward
   * @returns {Object|null}
   */
  claimMysteryGift() {
    const claimResult = giftSystem.claimGift();
    if (claimResult && claimResult.success) {
      if (claimResult.rewardItem && claimResult.rewardItem.coinsBonus) {
        this.coins += claimResult.rewardItem.coinsBonus;
      }
      this.notify();
      return claimResult;
    }
    return null;
  }

  /**
   * Awards arbitrary coins (e.g. bonus / achievement)
   * @param {number} amount
   */
  addCoins(amount) {
    this.coins += Math.max(0, amount);
    this.notify();
  }

  /**
   * Safely spends coins for Store purchases (fails if insufficient balance)
   * @param {number} amount
   * @returns {boolean}
   */
  spendCoins(amount) {
    const cost = Math.max(0, Math.round(Number(amount) || 0));
    if (cost <= 0) return true;
    if (this.coins < cost) return false;
    this.coins -= cost;
    this.notify();
    return true;
  }

  /**
   * Clears temporary per-attempt tracking when restarting the current level
   * via Touch Challenge without modifying coins, Gift Progress, or completedLevels.
   */
  clearCurrentLevelAttemptState() {
    this.currentLevelMistakes = 0;
    this.activeLevelGiftShield = false;
    if (this.currentLevelWrongBlocks) {
      this.currentLevelWrongBlocks.clear();
    }
    activeTimeTracker.startLevel(this.currentLevel);
    this.saveState();
  }

  /**
   * Directly sets current level (e.g. tutorial replay)
   * @param {number} levelNumber
   */
  setLevel(levelNumber) {
    this.currentLevel = Math.max(1, levelNumber);
    this.currentLevelMistakes = 0;
    this.activeLevelGiftShield = false;
    if (this.currentLevelWrongBlocks) {
      this.currentLevelWrongBlocks.clear();
    }
    activeTimeTracker.startLevel(this.currentLevel);
    this.notify();
    return this.getState();
  }

  /**
   * Resets all saved gameplay progression, completed levels, coins, and Gift Progress to a clean Level 1 start.
   * @returns {Object} Fresh Level 1 GameState
   */
  resetProgress() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('blockway_save_data');
        localStorage.removeItem('blockway_tutorial_completed');
        localStorage.removeItem('blockway_tutorial_shown');
      }
    } catch (e) {}

    this.currentLevel = 1;
    this.coins = 1250;
    this.completedLevels = [];
    this.adaptiveBlockBaseline = 0;
    this.currentComplexity = 'normal';
    this.adaptivePuzzleHistory = {};
    this.performanceHistory = [];
    this.currentLevelMistakes = 0;
    this.activeLevelGiftShield = false;
    if (this.currentLevelWrongBlocks) {
      this.currentLevelWrongBlocks.clear();
    }

    giftSystem.reset();
    touchChallengeSystem.reset();
    activeTimeTracker.startLevel(1);
    this.notify();
    return this.getState();
  }

  /**
   * Advances to next level in progression
   */
  advanceToNextLevel() {
    this.currentLevel += 1;
    this.currentLevelMistakes = 0;
    this.activeLevelGiftShield = false;
    if (this.currentLevelWrongBlocks) {
      this.currentLevelWrongBlocks.clear();
    }
    activeTimeTracker.startLevel(this.currentLevel);
    this.notify();
    return this.getState();
  }
}

export const gameState = new GameStateManager();
