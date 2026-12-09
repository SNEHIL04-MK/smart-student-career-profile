/**
 * BLOCKWAY — Mobile Haptic Feedback System
 * Integrates with the Navigator Vibration API on supported mobile browsers.
 * Respects user preferences configured in the Settings menu.
 */

class HapticsManager {
  constructor() {
    this.enabled = true;
    this.isSupported = typeof navigator !== 'undefined' && 'vibrate' in navigator;
    this.loadPreference();
  }

  /**
   * Loads saved haptic preference from localStorage
   */
  loadPreference() {
    try {
      const saved = localStorage.getItem('blockway_haptics_enabled');
      if (saved !== null) {
        this.enabled = saved === 'true';
      }
    } catch (e) {
      // Graceful fallback in sandboxed contexts
    }
  }

  /**
   * Persists haptic preference to localStorage
   * @param {boolean} value
   */
  setEnabled(value) {
    this.enabled = !!value;
    try {
      localStorage.setItem('blockway_haptics_enabled', String(this.enabled));
    } catch (e) {}
  }

  /**
   * Triggers a vibration pattern if haptics are enabled and supported
   * @param {number|number[]} pattern
   */
  vibrate(pattern) {
    if (!this.enabled || !this.isSupported) return;
    try {
      navigator.vibrate(pattern);
    } catch (e) {
      // Ignore vibration errors silently
    }
  }

  /**
   * Very light tactile feedback on tapping a block (15ms)
   */
  selection() {
    this.vibrate(15);
  }

  /**
   * Crisp, clean tactile bump on valid block departure (35ms)
   */
  validMove() {
    this.vibrate(35);
  }

  /**
   * Distinctive double-thud vibration pattern for an obstructed/invalid move
   */
  invalidMove() {
    this.vibrate([40, 50, 40]);
  }

  /**
   * Celebratory ascending vibration pattern on level victory
   */
  levelComplete() {
    this.vibrate([60, 60, 80, 60, 140]);
  }

  /**
   * Shimmering crescendo vibration pattern when opening a mystery gift box
   */
  giftOpen() {
    this.vibrate([30, 40, 40, 50, 80, 60, 120]);
  }
}

export const haptics = new HapticsManager();
