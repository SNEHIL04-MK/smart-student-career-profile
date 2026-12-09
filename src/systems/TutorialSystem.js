/**
 * BLOCKWAY — Interactive First-Time Player Tutorial System
 * Guides new players progressively through Level 1 without blocking gameplay.
 * Steps:
 * 1. "TAP ANY BLOCK TO SELECT IT"
 * 2. "MOVE BLOCKS IN THE DIRECTION OF THEIR ARROWS"
 * 3. "BLOCKED? CLEAR THE PATH FIRST!"
 * 4. "CLEAR ALL BLOCKS TO WIN!"
 * Persists completion in localStorage and never shows again unless replayed from Settings.
 */

import { audioSystem } from './AudioSystem.js';
import { haptics } from './Haptics.js';

class TutorialSystemManager {
  constructor() {
    this.storageKey = 'blockway_tutorial_completed';
    this.step = 0; // 0 = inactive, 1..4 = active tutorial steps
    this.isActive = false;
    this.highlightedBlocks = [];
    this.puzzleStructure = null;
    this.animTime = 0;

    // DOM Element References
    this.banner = null;
    this.stepTag = null;
    this.iconEl = null;
    this.textEl = null;
    this.dots = [];
    this.toast = null;

    this.initDOM();
  }

  /**
   * Initializes DOM references
   */
  initDOM() {
    if (typeof document === 'undefined') return;

    this.banner = document.getElementById('tutorial-banner');
    this.stepTag = document.getElementById('tutorial-step-tag');
    this.iconEl = document.getElementById('tutorial-icon');
    this.textEl = document.getElementById('tutorial-text');
    this.dots = Array.from(document.querySelectorAll('.tutorial-dots .dot'));
    this.toast = document.getElementById('tutorial-toast');
  }

  /**
   * Checks whether the player has already finished the tutorial
   * @returns {boolean}
   */
  isCompleted() {
    try {
      return localStorage.getItem(this.storageKey) === 'true';
    } catch (e) {
      return false;
    }
  }

  /**
   * Starts the tutorial if Level 1 is loaded and tutorial is not yet completed
   * @param {import('../components/PuzzleStructure.js').PuzzleStructure} puzzleStructure
   * @param {number} levelNumber
   */
  checkStart(puzzleStructure, levelNumber) {
    this.puzzleStructure = puzzleStructure;

    if (levelNumber === 1 && !this.isCompleted()) {
      this.startTutorial();
    } else {
      this.dismissTutorial();
    }
  }

  /**
   * Begins the tutorial sequence at Step 1
   */
  startTutorial() {
    this.isActive = true;
    this.setStep(1);
    console.log('🎓 [Tutorial] First-Time Interactive Tutorial Started.');
  }

  /**
   * Sets the active tutorial step and updates instruction visuals
   * @param {number} newStep
   */
  setStep(newStep) {
    if (!this.isActive) return;
    this.step = newStep;

    this.clearHighlights();

    if (!this.banner) this.initDOM();
    if (!this.banner) return;

    this.banner.classList.remove('hidden');
    this.banner.setAttribute('aria-hidden', 'false');

    // Update progress dots
    this.dots.forEach((dot, idx) => {
      dot.classList.toggle('active', idx === newStep - 1);
    });

    switch (newStep) {
      case 1:
        // Step 1: Tap any block
        if (this.stepTag) this.stepTag.textContent = 'STEP 1/4';
        if (this.iconEl) this.iconEl.textContent = '👆';
        if (this.textEl) this.textEl.textContent = 'TAP ANY BLOCK TO SELECT IT';

        // Highlight top elevated block (0, 1, 0)
        this.highlightBlockAt(0, 1, 0, 0x38bdf8);
        break;

      case 2:
        // Step 2: Move blocks in arrow direction
        if (this.stepTag) this.stepTag.textContent = 'STEP 2/4';
        if (this.iconEl) this.iconEl.textContent = '➔';
        if (this.textEl) this.textEl.textContent = 'MOVE BLOCKS IN THE DIRECTION OF THEIR ARROWS';

        // Highlight an unobstructed block with clear path
        this.highlightClearBlock(0x38bdf8);
        break;

      case 3:
        // Step 3: Obstructed block warning
        if (this.stepTag) this.stepTag.textContent = 'STEP 3/4';
        if (this.iconEl) this.iconEl.textContent = '⛔';
        if (this.textEl) this.textEl.textContent = 'BLOCKED? CLEAR THE PATH FIRST!';

        // Highlight the blocked block (0, 0, 0) in coral warning and obstacle (0, 0, 1) in cyan
        this.highlightBlockAt(0, 0, 0, 0xf87171); // Blocked piece
        this.highlightBlockAt(0, 0, 1, 0x38bdf8); // Obstacle piece
        break;

      case 4:
        // Step 4: Clear all to win
        if (this.stepTag) this.stepTag.textContent = 'STEP 4/4';
        if (this.iconEl) this.iconEl.textContent = '🏆';
        if (this.textEl) this.textEl.textContent = 'CLEAR ALL BLOCKS TO WIN!';
        break;

      default:
        this.dismissTutorial();
        break;
    }
  }

  /**
   * Triggered when player taps any block
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   */
  onBlockTapped(block) {
    if (!this.isActive) return;

    if (this.step === 1) {
      // Step 1 fulfilled: player tapped a block!
      this.setStep(2);
    }
  }

  /**
   * Triggered when a block successfully departs along a clear path
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   * @param {number} remainingCount
   */
  onBlockRemoved(block, remainingCount) {
    if (!this.isActive) return;

    if (this.step === 2) {
      // Step 2 fulfilled: player moved a block in its arrow direction!
      this.setStep(3);
    } else if (this.step === 3) {
      // If player cleared the obstacle or a piece, transition to final step
      this.setStep(4);
    }
  }

  /**
   * Triggered when player attempts to move an obstructed block
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   */
  onBlockedMoveAttempted(block) {
    if (!this.isActive) return;

    if (this.step === 2) {
      // Advance to step 3 to explain why it was blocked
      this.setStep(3);
    } else if (this.step === 3) {
      // Pulse instruction banner
      if (this.banner) {
        this.banner.classList.add('pulse-alert');
        setTimeout(() => this.banner && this.banner.classList.remove('pulse-alert'), 600);
      }
    }
  }

  /**
   * Triggered when Level 1 is completely cleared
   */
  onLevelComplete() {
    if (!this.isActive) return;

    console.log('🎉 [Tutorial] Tutorial Completed! Saving progress.');
    this.markCompleted();
    this.showCompletionToast();
    this.dismissTutorial();
  }

  /**
   * Displays the celebratory "TUTORIAL COMPLETED!" toast
   */
  showCompletionToast() {
    if (!this.toast) this.initDOM();
    if (!this.toast) return;

    this.toast.classList.remove('hidden');
    setTimeout(() => {
      if (this.toast) this.toast.classList.add('hidden');
    }, 2800);
  }

  /**
   * Saves completion in localStorage so tutorial never appears again
   */
  markCompleted() {
    try {
      localStorage.setItem(this.storageKey, 'true');
    } catch (e) {}
  }

  /**
   * Resets tutorial completion (used by Settings > Replay Tutorial)
   */
  resetTutorial() {
    try {
      localStorage.removeItem(this.storageKey);
    } catch (e) {}
    this.step = 0;
    this.isActive = false;
    this.clearHighlights();
    console.log('🔄 [Tutorial] Tutorial progress reset for replay.');
  }

  /**
   * Hides tutorial banner and removes 3D highlights
   */
  dismissTutorial() {
    this.isActive = false;
    this.step = 0;
    this.clearHighlights();

    if (this.banner) {
      this.banner.classList.add('hidden');
      this.banner.setAttribute('aria-hidden', 'true');
    }
  }

  // --- 3D Block Highlighting Helpers ---

  highlightBlockAt(x, y, z, colorHex = 0x38bdf8) {
    if (!this.puzzleStructure) return;
    const block = this.puzzleStructure.getBlockAt(x, y, z);
    if (block && typeof block.setTutorialHighlight === 'function') {
      block.setTutorialHighlight(true, colorHex);
      this.highlightedBlocks.push(block);
    }
  }

  /**
   * Evaluates if a block's exit trajectory is currently unobstructed
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   * @returns {boolean}
   */
  isBlockClear(block) {
    if (!this.puzzleStructure || !block || !block.gridPosition) return false;
    const pos = block.gridPosition;
    const dir = block.direction;
    const blocks = this.puzzleStructure.getBlocks();

    for (const other of blocks) {
      if (other === block || other.isExiting) continue;
      const otherPos = other.gridPosition;
      if (!otherPos) continue;

      const sameX = otherPos.x === pos.x;
      const sameY = otherPos.y === pos.y;
      const sameZ = otherPos.z === pos.z;

      if (dir === 'forward') {
        if (sameX && sameY && otherPos.z < pos.z - 0.01) return false;
      } else if (dir === 'backward' || dir === 'back') {
        if (sameX && sameY && otherPos.z > pos.z + 0.01) return false;
      } else if (dir === 'left') {
        if (sameY && sameZ && otherPos.x < pos.x - 0.01) return false;
      } else if (dir === 'right') {
        if (sameY && sameZ && otherPos.x > pos.x + 0.01) return false;
      } else if (dir === 'up') {
        if (sameX && sameZ && otherPos.y > pos.y + 0.01) return false;
      } else if (dir === 'down') {
        if (sameX && sameZ && otherPos.y < pos.y - 0.01) return false;
      }
    }
    return true;
  }

  highlightClearBlock(colorHex = 0x38bdf8) {
    if (!this.puzzleStructure) return;
    const blocks = this.puzzleStructure.getBlocks();
    for (const b of blocks) {
      if (!b.isExiting && this.isBlockClear(b) && typeof b.setTutorialHighlight === 'function') {
        b.setTutorialHighlight(true, colorHex);
        this.highlightedBlocks.push(b);
        break;
      }
    }
  }

  clearHighlights() {
    this.highlightedBlocks.forEach((b) => {
      if (typeof b.setTutorialHighlight === 'function') {
        b.setTutorialHighlight(false);
      }
    });
    this.highlightedBlocks = [];
  }

  /**
   * Indicates whether tutorial blocks are currently in an active breathing pulse state.
   * @returns {boolean}
   */
  hasActivePulse() {
    return this.isActive && this.highlightedBlocks.length > 0;
  }

  /**
   * Subtle breathing pulse animation on highlighted tutorial blocks
   * @param {number} delta
   */
  update(delta) {
    if (!this.isActive || this.highlightedBlocks.length === 0) return;

    this.animTime += delta;
    const pulse = 0.35 + Math.sin(this.animTime * 5.0) * 0.22;

    this.highlightedBlocks.forEach((block) => {
      if (block.blockMaterial && !block._isHighlighting && !block.isAnimating) {
        block.blockMaterial.emissiveIntensity = pulse;
      }
    });
  }
}

export const tutorialSystem = new TutorialSystemManager();
