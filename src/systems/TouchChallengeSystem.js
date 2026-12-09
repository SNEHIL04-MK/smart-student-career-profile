/**
 * BLOCKWAY — Touch Challenge System
 *
 * Independent gameplay touch-limit system:
 * - Initial Touch Count = totalBlocks * 3
 * - Extra Rewarded Video Touch Points = totalBlocks + 15
 * - Persists mid-level cleared & pending-exit block keys atomically alongside
 *   remainingTouches in localStorage['blockway_touch_challenge_data'] so refreshes
 *   during a 420ms exit animation restore the exact logical puzzle & counter state.
 * - Completely isolated from GiftSystem, RewardSystem, Coins, and completedLevels.
 */

export const TOUCH_CHALLENGE_STORAGE_KEY = 'blockway_touch_challenge_data';

/**
 * Computes initial touch allowance for a level.
 * @param {number} totalBlocks
 * @returns {number}
 */
export function calculateInitialTouchCount(totalBlocks) {
  const blocks = Math.max(0, Math.floor(Number(totalBlocks) || 0));
  return blocks * 3;
}

/**
 * Computes extra touch points granted after a verified rewarded video completion.
 * @param {number} totalBlocks
 * @returns {number}
 */
export function calculateExtraTouchPoints(totalBlocks) {
  const blocks = Math.max(0, Math.floor(Number(totalBlocks) || 0));
  return blocks + 15;
}

/**
 * Formats an integer grid coordinate into a deterministic block key.
 * @param {{ x: number, y: number, z: number }} gridPos
 * @returns {string|null}
 */
export function getBlockCoordinateKey(gridPos) {
  if (!gridPos) return null;
  const x = Math.round(Number(gridPos.x) || 0);
  const y = Math.round(Number(gridPos.y) || 0);
  const z = Math.round(Number(gridPos.z) || 0);
  return `${x},${y},${z}`;
}

/**
 * Computes a deterministic layout signature so saved touch state never restores
 * onto a mismatched puzzle layout.
 * @param {Array<{ x: number, y: number, z: number, direction?: string }>} layout
 * @returns {string}
 */
export function computeLayoutSignature(layout = []) {
  if (!Array.isArray(layout) || layout.length === 0) return '0:';
  const tokens = layout
    .map((b) => `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.z)}:${b.direction || ''}`)
    .sort();
  let hash = 2166136261;
  const joined = tokens.join('|');
  for (let i = 0; i < joined.length; i++) {
    hash ^= joined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${layout.length}:${(hash >>> 0).toString(16)}`;
}

export class TouchChallengeManager {
  constructor() {
    this.storageKey = TOUCH_CHALLENGE_STORAGE_KEY;
    this.level = 1;
    this.totalBlocks = 0;
    this.layoutSignature = '0:';
    this.remainingTouches = 0;
    this.clearedBlockKeys = [];
    this.pendingExitBlockKeys = [];
    this.extraTouchesGranted = 0;

    this.load();
  }

  /**
   * Loads saved Touch Challenge snapshot from localStorage (if present).
   */
  load() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;

      this.level = Math.max(1, Math.floor(Number(data.level) || 1));
      this.totalBlocks = Math.max(0, Math.floor(Number(data.totalBlocks) || 0));
      this.layoutSignature =
        typeof data.layoutSignature === 'string' ? data.layoutSignature : '0:';
      this.remainingTouches = Math.max(0, Math.floor(Number(data.remainingTouches) || 0));
      this.extraTouchesGranted = Math.max(0, Math.floor(Number(data.extraTouchesGranted) || 0));
      this.clearedBlockKeys = Array.isArray(data.clearedBlockKeys)
        ? Array.from(new Set(data.clearedBlockKeys.filter((k) => typeof k === 'string')))
        : [];
      this.pendingExitBlockKeys = Array.isArray(data.pendingExitBlockKeys)
        ? Array.from(
            new Set(
              data.pendingExitBlockKeys.filter(
                (k) => typeof k === 'string' && !this.clearedBlockKeys.includes(k)
              )
            )
          )
        : [];
    } catch (e) {}
  }

  /**
   * Persists the current Touch Challenge snapshot synchronously to localStorage.
   */
  save() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({
          level: this.level,
          totalBlocks: this.totalBlocks,
          layoutSignature: this.layoutSignature,
          remainingTouches: this.remainingTouches,
          clearedBlockKeys: this.clearedBlockKeys,
          pendingExitBlockKeys: this.pendingExitBlockKeys,
          extraTouchesGranted: this.extraTouchesGranted,
        })
      );
    } catch (e) {}
  }

  /**
   * Initializes a level or restores matching in-progress Touch Challenge state on refresh.
   * @param {number} level
   * @param {Array} layout
   * @returns {{ restored: boolean, removedKeys: Set<string>, status: Object }}
   */
  initOrRestoreLevel(level, layout = []) {
    const lvl = Math.max(1, Math.floor(Number(level) || 1));
    const blocks = Array.isArray(layout) ? layout.length : 0;
    const sig = computeLayoutSignature(layout);

    this.load();

    const matchesSavedRun =
      this.level === lvl &&
      this.totalBlocks === blocks &&
      this.layoutSignature === sig &&
      blocks > 0;

    if (matchesSavedRun) {
      return {
        restored: true,
        removedKeys: this.getCombinedRemovedBlockKeys(),
        status: this.getStatus(),
      };
    }

    this.level = lvl;
    this.totalBlocks = blocks;
    this.layoutSignature = sig;
    this.remainingTouches = calculateInitialTouchCount(blocks);
    this.clearedBlockKeys = [];
    this.pendingExitBlockKeys = [];
    this.extraTouchesGranted = 0;
    this.save();

    return {
      restored: false,
      removedKeys: new Set(),
      status: this.getStatus(),
    };
  }

  /**
   * Explicitly restarts the current level's Touch Challenge state to totalBlocks * 3.
   * @param {number} level
   * @param {Array} layout
   */
  restartLevel(level, layout = []) {
    const lvl = Math.max(1, Math.floor(Number(level) || 1));
    const blocks = Array.isArray(layout) ? layout.length : 0;

    this.level = lvl;
    this.totalBlocks = blocks;
    this.layoutSignature = computeLayoutSignature(layout);
    this.remainingTouches = calculateInitialTouchCount(blocks);
    this.clearedBlockKeys = [];
    this.pendingExitBlockKeys = [];
    this.extraTouchesGranted = 0;
    this.save();
    return this.getStatus();
  }

  /**
   * Returns true if at least one touch point remains.
   * @returns {boolean}
   */
  canAttemptTouch() {
    return this.remainingTouches > 0;
  }

  /**
   * Records an eligible blocked (invalid) tap: decrements remainingTouches by 1 and saves.
   * Never adds to pendingExitBlockKeys or clearedBlockKeys.
   */
  recordBlockedTouch() {
    if (this.remainingTouches <= 0) {
      return { consumed: false, remainingTouches: 0, depleted: true };
    }
    this.remainingTouches = Math.max(0, this.remainingTouches - 1);
    this.save();
    return {
      consumed: true,
      remainingTouches: this.remainingTouches,
      depleted: this.remainingTouches === 0,
    };
  }

  /**
   * Atomically decrements remainingTouches by 1 AND records the valid exiting block key
   * in pendingExitBlockKeys BEFORE its 420ms exit animation starts.
   * @param {{ x: number, y: number, z: number }} gridPos
   */
  recordAcceptedValidExitStart(gridPos) {
    if (this.remainingTouches <= 0) {
      return { consumed: false, remainingTouches: 0, depleted: true, key: null };
    }
    const key = getBlockCoordinateKey(gridPos);
    this.remainingTouches = Math.max(0, this.remainingTouches - 1);

    if (key && !this.clearedBlockKeys.includes(key) && !this.pendingExitBlockKeys.includes(key)) {
      this.pendingExitBlockKeys.push(key);
    }

    this.save();
    return {
      consumed: true,
      remainingTouches: this.remainingTouches,
      depleted: this.remainingTouches === 0,
      key,
    };
  }

  /**
   * Registers a Rocket/booster-initiated exit in pendingExitBlockKeys immediately
   * before its 420ms exit animation starts, WITHOUT decrementing remainingTouches.
   * Rejects invalid/duplicate keys and keys already in clearedBlockKeys.
   * @param {{ x: number, y: number, z: number }} gridPos
   * @returns {{ recorded: boolean, key: string|null }}
   */
  recordPendingBoosterExitStart(gridPos) {
    const key = getBlockCoordinateKey(gridPos);
    if (!key) {
      return { recorded: false, key: null };
    }
    if (this.clearedBlockKeys.includes(key) || this.pendingExitBlockKeys.includes(key)) {
      return { recorded: false, key };
    }
    this.pendingExitBlockKeys.push(key);
    this.save();
    return { recorded: true, key };
  }

  /**
   * Moves an exited block key from pendingExitBlockKeys to clearedBlockKeys once its
   * exit animation finishes and the block is removed from the scene.
   * @param {{ x: number, y: number, z: number }} gridPos
   */
  promotePendingExitToCleared(gridPos) {
    const key = getBlockCoordinateKey(gridPos);
    if (!key) return;

    this.pendingExitBlockKeys = this.pendingExitBlockKeys.filter((k) => k !== key);
    if (!this.clearedBlockKeys.includes(key)) {
      this.clearedBlockKeys.push(key);
    }
    this.save();
  }

  /**
   * Removes a restored block key from clearedBlockKeys when Undo restores it.
   * Never refunds spent touch points.
   * @param {{ x: number, y: number, z: number }} gridPos
   */
  unmarkClearedBlock(gridPos) {
    const key = getBlockCoordinateKey(gridPos);
    if (!key) return;

    const beforeCleared = this.clearedBlockKeys.length;
    const beforePending = this.pendingExitBlockKeys.length;
    this.clearedBlockKeys = this.clearedBlockKeys.filter((k) => k !== key);
    this.pendingExitBlockKeys = this.pendingExitBlockKeys.filter((k) => k !== key);

    if (
      this.clearedBlockKeys.length !== beforeCleared ||
      this.pendingExitBlockKeys.length !== beforePending
    ) {
      this.save();
    }
  }

  /**
   * Returns deduplicated union of cleared and pending-exit block coordinate keys.
   * @returns {Set<string>}
   */
  getCombinedRemovedBlockKeys() {
    return new Set([...this.clearedBlockKeys, ...this.pendingExitBlockKeys]);
  }

  /**
   * Grants totalBlocks + 15 extra touches strictly after confirmed rewarded video completion.
   * @returns {{ granted: number, remainingTouches: number }}
   */
  grantRewardedVideoTouches() {
    const granted = calculateExtraTouchPoints(this.totalBlocks);
    this.remainingTouches = Math.max(0, this.remainingTouches + granted);
    this.extraTouchesGranted += granted;
    this.save();
    return {
      granted,
      remainingTouches: this.remainingTouches,
    };
  }

  isLow() {
    if (this.remainingTouches <= 0 || this.totalBlocks <= 0) return false;
    const lowThreshold = Math.max(5, Math.ceil(this.totalBlocks * 0.4));
    return this.remainingTouches <= lowThreshold;
  }

  isDepleted() {
    return this.remainingTouches <= 0;
  }

  getStatus() {
    return {
      level: this.level,
      totalBlocks: this.totalBlocks,
      remainingTouches: this.remainingTouches,
      extraTouchesGranted: this.extraTouchesGranted,
      extraRewardAmount: calculateExtraTouchPoints(this.totalBlocks),
      initialTouches: calculateInitialTouchCount(this.totalBlocks),
      isLow: this.isLow(),
      isDepleted: this.isDepleted(),
    };
  }

  /**
   * Clears all Touch Challenge state and removes its localStorage key.
   */
  reset() {
    this.level = 1;
    this.totalBlocks = 0;
    this.layoutSignature = '0:';
    this.remainingTouches = 0;
    this.clearedBlockKeys = [];
    this.pendingExitBlockKeys = [];
    this.extraTouchesGranted = 0;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(this.storageKey);
      }
    } catch (e) {}
  }
}

export const touchChallengeSystem = new TouchChallengeManager();
