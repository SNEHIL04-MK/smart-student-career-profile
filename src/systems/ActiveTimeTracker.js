/**
 * BLOCKWAY — Active Gameplay Time Tracker
 * 
 * Accurately measures genuine player interaction time during an active level.
 * 
 * Rules:
 * 1. Counts valid player interactions:
 *    - Camera rotation, pan, zoom (pointer/touch/wheel on canvas)
 *    - Block selection (taps on blocks, valid or invalid)
 *    - Undo, Hint, and other genuine gameplay controls
 * 2. Inactivity Timeout:
 *    - After 90 seconds without valid interaction, active-time accumulation pauses.
 *    - Resumes only when a new valid player interaction occurs.
 *    - Idle time beyond 90s is strictly excluded.
 * 3. Visibility & Pause Handling:
 *    - Immediately pauses when the browser tab becomes hidden or app goes into background.
 *    - Immediately pauses when the game is paused.
 * 4. Damping / Inertia Exclusion:
 *    - Automatic animation loops, rendering frames, and OrbitControls damping velocity
 *      do NOT count as player activity. Only direct user inputs trigger active state.
 */

export class ActiveTimeTracker {
  constructor(options = {}) {
    this.inactivityLimitMs = options.inactivityLimitMs || 90 * 1000; // 90 seconds in ms

    // State
    this.isTracking = false;
    this.isPaused = false;
    this.isHidden = false;
    this.currentLevel = 1;

    // Time accumulators (in milliseconds)
    this.accumulatedActiveMs = 0;
    this.lastInteractionTime = 0;
    this.lastFrameTime = 0;

    // Optional callback when inactivity pause triggers or state changes
    this.onStateChange = options.onStateChange || null;

    // Bind event handlers
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.handleWindowBlur = this.handleWindowBlur.bind(this);
    this.handleWindowFocus = this.handleWindowFocus.bind(this);

    this.attachLifecycleListeners();
  }

  /**
   * Attaches browser visibility and window blur/focus listeners
   */
  attachLifecycleListeners() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this.handleWindowBlur);
      window.addEventListener('focus', this.handleWindowFocus);
    }
  }

  /**
   * Detaches lifecycle listeners
   */
  detachLifecycleListeners() {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this.handleWindowBlur);
      window.removeEventListener('focus', this.handleWindowFocus);
    }
  }

  handleVisibilityChange() {
    if (typeof document === 'undefined') return;
    this.setHidden(document.visibilityState === 'hidden');
  }

  handleWindowBlur() {
    this.setHidden(true);
  }

  handleWindowFocus() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return; // Still hidden
    }
    this.setHidden(false);
  }

  /**
   * Sets tab hidden / background state
   * @param {boolean} hidden
   */
  setHidden(hidden) {
    const wasHidden = this.isHidden;
    this.isHidden = !!hidden;

    if (this.isHidden) {
      // Freezing accumulation immediately
      this.lastFrameTime = this.now();
    } else if (wasHidden) {
      // Resumed from background: reset frame reference so background time is NOT added
      this.lastFrameTime = this.now();
    }
  }

  /**
   * Returns current high-resolution timestamp
   * @returns {number}
   */
  now() {
    if (typeof performance !== 'undefined' && performance.now) {
      return performance.now();
    }
    return Date.now();
  }

  /**
   * Starts tracking active gameplay time for a new level
   * @param {number} levelNumber
   */
  startLevel(levelNumber) {
    const currentTime = this.now();
    this.currentLevel = Math.max(1, Number(levelNumber) || 1);
    this.accumulatedActiveMs = 0;
    this.lastInteractionTime = currentTime;
    this.lastFrameTime = currentTime;
    this.isTracking = true;
    this.isPaused = false;
  }

  /**
   * Records a valid, verified player interaction.
   * Can be camera gesture (drag/pinch/wheel), block tap, undo, hint, or UI control.
   */
  recordInteraction() {
    if (!this.isTracking || this.isPaused || this.isHidden) {
      return;
    }

    const currentTime = this.now();
    const timeSinceLast = currentTime - this.lastInteractionTime;

    // If we were paused by the 90s inactivity limit, reset frame reference so idle time is skipped
    if (timeSinceLast >= this.inactivityLimitMs) {
      this.lastFrameTime = currentTime;
    }

    this.lastInteractionTime = currentTime;
  }

  /**
   * Frame-by-frame update called in the application render loop.
   * Accumulates delta time ONLY if within 90s of the last valid player interaction.
   * @param {number} [customNow] - Optional timestamp for testing
   */
  update(customNow = null) {
    const currentTime = customNow !== null ? customNow : this.now();

    if (!this.isTracking) {
      this.lastFrameTime = currentTime;
      return;
    }

    if (this.isPaused || this.isHidden) {
      this.lastFrameTime = currentTime;
      return;
    }

    const deltaMs = Math.max(0, currentTime - this.lastFrameTime);
    this.lastFrameTime = currentTime;

    // Check time elapsed since last valid player interaction
    const idleDuration = currentTime - this.lastInteractionTime;

    if (idleDuration <= this.inactivityLimitMs) {
      // Valid active time: player has interacted within the last 90 seconds
      this.accumulatedActiveMs += deltaMs;
    } else {
      // Inactivity timeout exceeded (idle > 90s): accumulation is paused
    }
  }

  /**
   * Manually pauses active time accumulation (e.g. Pause Menu, Settings, Difficulty Selection)
   */
  pause() {
    this.isPaused = true;
    this.lastFrameTime = this.now();
  }

  /**
   * Manually resumes active time accumulation
   */
  resume() {
    this.isPaused = false;
    this.lastFrameTime = this.now();
  }

  /**
   * Stops tracking and returns the final active gameplay time for the level
   * @returns {{ level: number, activeSeconds: number, activeMinutes: number }}
   */
  completeLevel() {
    this.update(); // Flush any remaining frame delta
    this.isTracking = false;

    const activeSeconds = this.getActiveSeconds();
    const activeMinutes = this.getActiveMinutes();

    return {
      level: this.currentLevel,
      activeSeconds,
      activeMinutes,
    };
  }

  /**
   * Returns current accumulated active time in seconds (float)
   * @returns {number}
   */
  getActiveSeconds() {
    return Math.max(0, this.accumulatedActiveMs / 1000.0);
  }

  /**
   * Returns current accumulated active time in minutes (float)
   * @returns {number}
   */
  getActiveMinutes() {
    return this.getActiveSeconds() / 60.0;
  }

  /**
   * Formats active time as MM:SS string
   * @returns {string}
   */
  getFormattedTime() {
    const totalSec = Math.round(this.getActiveSeconds());
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  /**
   * Checks if currently in inactive idle state (>90s without input)
   * @returns {boolean}
   */
  isIdle() {
    if (!this.isTracking) return true;
    return (this.now() - this.lastInteractionTime) > this.inactivityLimitMs;
  }

  /**
   * Cleanup
   */
  dispose() {
    this.detachLifecycleListeners();
    this.isTracking = false;
  }
}

export const activeTimeTracker = new ActiveTimeTracker();
