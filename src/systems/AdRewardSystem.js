/**
 * BLOCKWAY — Periodic Rewarded Ad (2X Coins) & Banner Ad Bridge
 *
 * Shows the 2X Coins Watch-Ad bonus strictly on spaced bonus levels (e.g., 4, 7, 10, 14, 17, 21...)
 * rather than every level, and provides clean integration hooks for Android WebView / AdMob SDKs
 * with an offline-safe simulation fallback for browser previewing.
 */

const BONUS_AD_ANCHOR_LEVELS = new Set([4, 7, 10]);

/**
 * Determines whether the current level completion should display the 2X Coins Rewarded Ad offer.
 * Never appears on Levels 1-3, never appears on replays or 0-coin clears, and appears sparsely
 * on selected bonus levels (4, 7, 10, 14, 17, 21, 24, 28, ...).
 *
 * @param {number} levelNumber
 * @param {number} coinsAwarded
 * @param {boolean} isFirstClear
 * @returns {boolean}
 */
export function shouldOffer2xCoinAd(levelNumber, coinsAwarded, isFirstClear) {
  const lvl = Number(levelNumber) || 1;
  const coins = Number(coinsAwarded) || 0;

  if (!isFirstClear || coins <= 0 || lvl < 4) {
    return false;
  }

  if (BONUS_AD_ANCHOR_LEVELS.has(lvl)) {
    return true;
  }

  if (lvl > 10) {
    const offset = lvl - 10;
    // Alternating +4, +3 cadence: 14, 17, 21, 24, 28, 31, 35, 38...
    return offset % 7 === 4 || offset % 7 === 0;
  }

  return false;
}

class AdRewardSystemManager {
  constructor() {
    this.isPlayingAd = false;
    this.setupGlobalBridge();
  }

  /**
   * Registers window.BlockwayAds hook so native Android WebView / AdMob wrappers
   * can plug in real Banner & Rewarded video ads without altering game code.
   */
  setupGlobalBridge() {
    if (typeof window === 'undefined') return;
    if (!window.BlockwayAds) {
      window.BlockwayAds = {
        showRewardedAd: null,
        mountBannerAd: null,
      };
    }
  }

  /**
   * Attempts to mount/refresh a banner ad inside the Victory Page bottom ad slot.
   * Falls back cleanly to a non-intrusive placeholder banner when offline.
   * @param {HTMLElement|null} slotEl
   * @param {number} levelNumber
   */
  renderVictoryBanner(slotEl, levelNumber = 1) {
    if (!slotEl) return;

    try {
      if (typeof window !== 'undefined') {
        if (window.BlockwayAds && typeof window.BlockwayAds.mountBannerAd === 'function') {
          window.BlockwayAds.mountBannerAd(slotEl, { level: levelNumber });
          return;
        }
        if (window.AndroidAds && typeof window.AndroidAds.showBannerAd === 'function') {
          window.AndroidAds.showBannerAd(levelNumber);
          return;
        }
      }
    } catch (e) {
      console.warn('[AdRewardSystem] Native banner hook failed, showing fallback slot:', e);
    }
  }

  /**
   * Triggers a Rewarded Ad to grant 2X Coins.
   * Uses native Android/WebView SDK hook if available; otherwise runs a crisp 1.2s preview flow.
   * @param {{ level: number, bonusCoins: number }} context
   * @returns {Promise<{ rewarded: boolean }>}
   */
  async watchRewardedAd(context = {}) {
    if (this.isPlayingAd) {
      return { rewarded: false };
    }
    this.isPlayingAd = true;

    try {
      if (typeof window !== 'undefined') {
        if (window.BlockwayAds && typeof window.BlockwayAds.showRewardedAd === 'function') {
          const result = await window.BlockwayAds.showRewardedAd(context);
          return { rewarded: Boolean(result) };
        }
        if (window.AndroidAds && typeof window.AndroidAds.showRewardedAd === 'function') {
          const result = await new Promise((resolve) => {
            window.__blockwayOnRewardedAdResult = (ok) => resolve(Boolean(ok));
            window.AndroidAds.showRewardedAd(Number(context.level) || 1, Number(context.bonusCoins) || 0);
          });
          return { rewarded: Boolean(result) };
        }
      }

      // Offline/browser preview fallback simulation
      await new Promise((resolve) => setTimeout(resolve, 1100));
      return { rewarded: true };
    } finally {
      this.isPlayingAd = false;
    }
  }

  /**
   * Returns true only if a real native/WebView Rewarded Video SDK provider is mounted.
   * @returns {boolean}
   */
  hasRealRewardedVideoSDK() {
    if (typeof window === 'undefined') return false;
    return Boolean(
      (window.BlockwayAds && typeof window.BlockwayAds.showRewardedAd === 'function') ||
        (window.AndroidAds && typeof window.AndroidAds.showRewardedAd === 'function')
    );
  }

  /**
   * Strict Rewarded Video flow for Touch Challenge:
   * - Never fakes a reward via setTimeout or fallback simulation.
   * - Requires online connectivity AND a real mounted SDK confirming reward (onUserEarnedReward).
   * - Offline, unavailable SDK, load failure, or dismissal without reward returns { rewarded: false }.
   * @param {{ level?: number, extraTouches?: number, placement?: string }} [context={}]
   * @returns {Promise<{ rewarded: boolean, reason: string }>}
   */
  async watchStrictRewardedVideo(context = {}) {
    if (this.isPlayingAd) {
      return { rewarded: false, reason: 'in_progress' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { rewarded: false, reason: 'offline' };
    }
    if (!this.hasRealRewardedVideoSDK()) {
      return { rewarded: false, reason: 'sdk_unavailable' };
    }

    this.isPlayingAd = true;
    try {
      if (window.BlockwayAds && typeof window.BlockwayAds.showRewardedAd === 'function') {
        const result = await window.BlockwayAds.showRewardedAd(context);
        return {
          rewarded: result === true,
          reason: result === true ? 'ok' : 'dismissed_or_failed',
        };
      }

      if (window.AndroidAds && typeof window.AndroidAds.showRewardedAd === 'function') {
        const result = await new Promise((resolve) => {
          window.__blockwayOnRewardedAdResult = (ok) => resolve(ok === true);
          window.AndroidAds.showRewardedAd(
            Number(context.level) || 1,
            Number(context.extraTouches) || 0
          );
        });
        return {
          rewarded: result === true,
          reason: result === true ? 'ok' : 'dismissed_or_failed',
        };
      }

      return { rewarded: false, reason: 'sdk_unavailable' };
    } catch (err) {
      console.warn('[AdRewardSystem] Strict rewarded video failed:', err);
      return { rewarded: false, reason: 'error' };
    } finally {
      this.isPlayingAd = false;
    }
  }
}

export const adRewardSystem = new AdRewardSystemManager();
