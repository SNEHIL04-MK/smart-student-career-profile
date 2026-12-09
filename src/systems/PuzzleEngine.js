/**
 * BLOCKWAY — Puzzle Engine System
 * Implements the core Block Exit and Removal gameplay mechanics:
 * 1. Ray / path clearance evaluation along arrow trajectories.
 * 2. Tactile invalid-move wiggle animation with visual feedback.
 * 3. Smooth exit slide animation, removal from grid, and memory cleanup.
 * 4. Animation queue & debounce locks to prevent overlapping interactions.
 */

import * as THREE from 'three';
import { audioSystem } from './AudioSystem.js';
import { tutorialSystem } from './TutorialSystem.js';

export class PuzzleEngine {
  /**
   * @param {Object} options
   * @param {import('../components/PuzzleStructure.js').PuzzleStructure} options.puzzleStructure
   * @param {function} [options.onBlockRemoved]
   * @param {function} [options.onLevelComplete]
   */
  constructor(options = {}) {
    if (!options.puzzleStructure) {
      throw new Error('[PuzzleEngine] Missing required option: puzzleStructure');
    }

    this.puzzleStructure = options.puzzleStructure;
    this.onBlockRemoved = options.onBlockRemoved || null;
    this.onLevelComplete = options.onLevelComplete || null;
    this.onBlockedMove = options.onBlockedMove || null;
    this.onValidSelection = options.onValidSelection || null;
    this.onInvalidSelection = options.onInvalidSelection || null;
    this.canAttemptTouch = options.canAttemptTouch || null;
    this.onTouchAttempt = options.onTouchAttempt || null;
    this.onUndoRestoredBlock = options.onUndoRestoredBlock || null;

    // Active animation jobs (supports unlimited concurrent block animations)
    this.activeAnimations = [];
    this.activeExitCount = 0;
    this.exitHistory = [];
    this.isLevelCompleted = false;
    this._generation = 0;
  }

  /**
   * Maps a string direction to a normalized 3D step vector
   * @param {string} direction
   * @returns {THREE.Vector3}
   */
  getDirectionVector(direction) {
    const dir = (direction || '').toLowerCase();
    switch (dir) {
      case 'forward':
        return new THREE.Vector3(0, 0, -1); // -Z (away from camera)
      case 'backward':
      case 'back':
        return new THREE.Vector3(0, 0, 1);  // +Z (towards camera)
      case 'left':
        return new THREE.Vector3(-1, 0, 0); // -X (left)
      case 'right':
        return new THREE.Vector3(1, 0, 0);  // +X (right)
      case 'up':
        return new THREE.Vector3(0, 1, 0);  // +Y (up)
      case 'down':
        return new THREE.Vector3(0, -1, 0); // -Y (down)
      default:
        return new THREE.Vector3(0, 0, -1);
    }
  }

  /**
   * Determines whether the complete path in the block's arrow direction is clear of all other remaining blocks
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   * @returns {boolean}
   */
  isPathClear(block) {
    const dir = (block.direction || '').toLowerCase();
    const remainingBlocks = this.puzzleStructure.getBlocks();
    const cellsA =
      typeof block.getOccupiedCells === 'function'
        ? block.getOccupiedCells()
        : [block.gridPosition];

    for (const other of remainingBlocks) {
      // Exclude self and any blocks already exiting the scene
      if (other === block || other.isExiting) continue;

      const cellsB =
        typeof other.getOccupiedCells === 'function'
          ? other.getOccupiedCells()
          : [other.gridPosition];

      for (const pos of cellsA) {
        for (const otherPos of cellsB) {
          const sameX = Math.abs(otherPos.x - pos.x) < 0.01;
          const sameY = Math.abs(otherPos.y - pos.y) < 0.01;
          const sameZ = Math.abs(otherPos.z - pos.z) < 0.01;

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
      }
    }

    return true; // Path is 100% unobstructed
  }

  /**
   * Primary entry point when a block is selected via touch or click
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   */
  onBlockSelected(block) {
    // Prevent duplicate interaction on the same animating/exiting block or stale/completed state.
    // Concurrent selections of other valid or invalid blocks are always allowed.
    if (!block || this.isLevelCompleted || block.isAnimating || block.isExiting) {
      return;
    }

    // Guard against stale block references no longer present in the active structure
    const blocks = this.puzzleStructure.getBlocks();
    if (!blocks.includes(block)) {
      return;
    }

    // Touch Challenge guard: reject new selections once remaining touches reach 0
    if (typeof this.canAttemptTouch === 'function' && !this.canAttemptTouch(block)) {
      return;
    }

    const clear = this.isPathClear(block);

    // Synchronously mark valid block as exiting before listeners/animation start
    // so rapid duplicate taps on the same block are always ignored
    if (clear) {
      block.isExiting = true;
    }

    // Register touch consumption & pending-exit persistence before starting animation
    if (typeof this.onTouchAttempt === 'function') {
      this.onTouchAttempt(block, clear);
    }

    if (!clear) {
      this.handleBlockedMove(block);
    } else {
      this.handleValidExit(block);
    }
  }

  /**
   * Handles an obstructed move: plays tactile wiggle animation and coral warning glow
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   */
  handleBlockedMove(block) {
    block.isAnimating = true;

    // Trigger invalid move error sound, collision impact, and haptic buzz
    audioSystem.playInvalidMove();
    audioSystem.playCollision();

    // Notify interactive tutorial system
    tutorialSystem.onBlockedMoveAttempted(block);

    // Notify registered listeners (e.g. gameplay mistake tracking & gift evaluation)
    if (this.onBlockedMove) {
      this.onBlockedMove(block);
    }
    if (this.onInvalidSelection) {
      this.onInvalidSelection(block);
    }

    console.log(
      `⛔ [BLOCKWAY] Move blocked! Block at (${block.gridPosition.x}, ${block.gridPosition.y}, ${block.gridPosition.z}) cannot move [${block.direction}] — path is obstructed.`
    );

    const basePos = block.position.clone();
    const dirVec = this.getDirectionVector(block.direction);
    // Wiggle perpendicular to direction for maximum readability
    const perpVec = new THREE.Vector3(-dirVec.z, 0, dirVec.x);
    if (perpVec.lengthSq() === 0) perpVec.set(1, 0, 0);

    const duration = 0.28; // 280ms
    let elapsed = 0;

    // Apply subtle coral/red error emissive tint without changing base color
    if (block.blockMaterial) {
      block.blockMaterial.emissive.setHex(0xef4444);
      block.blockMaterial.emissiveIntensity = 0.55;
    }

    this.activeAnimations.push({
      update: (delta) => {
        elapsed += delta;
        const progress = Math.min(elapsed / duration, 1.0);

        // Decaying sine oscillation
        const decay = 1.0 - progress;
        const offset = Math.sin(progress * Math.PI * 8) * 0.06 * decay;

        block.position.copy(basePos).addScaledVector(perpVec, offset);

        // Fade out emissive tint
        if (block.blockMaterial) {
          block.blockMaterial.emissiveIntensity = 0.55 * decay;
        }

        if (progress >= 1.0) {
          // Restore exact rest state
          block.position.copy(basePos);
          if (block.blockMaterial) {
            block.blockMaterial.emissive.setHex(0x000000);
            block.blockMaterial.emissiveIntensity = 0.0;
          }
          block.isAnimating = false;
          return true; // Mark animation finished
        }
        return false;
      },
    });
  }

  /**
   * Handles a clear exit: flashes the arrow, accelerates outward, and disposes
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   */
  handleValidExit(block) {
    block.isExiting = true;
    block.isAnimating = true;
    this.activeExitCount += 1;

    // Trigger satisfying 3D movement exit swoosh & valid haptic bump
    audioSystem.playValidMove();

    // Notify registered listeners of legitimate valid player selection
    if (this.onValidSelection) {
      this.onValidSelection(block);
    }

    console.log(
      `🚀 [BLOCKWAY] Valid move! Clearing block at (${block.gridPosition.x}, ${block.gridPosition.y}, ${block.gridPosition.z}) moving [${block.direction}]...`
    );

    const startPos = block.position.clone();
    const dirVec = this.getDirectionVector(block.direction);
    const exitDistance = 6.2; // Slides completely off the pedestal stage
    const duration = 0.42;    // 420ms snappy slide
    let elapsed = 0;

    // Flash markings (arrows and exit dot) with brilliant white bloom as specified in DESIGN_GUIDE.md
    const markMat = block.markingMaterial || block.arrowMaterial;
    if (markMat) {
      markMat.emissive.setHex(0xffffff);
      markMat.emissiveIntensity = 1.0;
    }
    if (block.blockMaterial) {
      block.blockMaterial.emissive.setHex(0x60a5fa);
      block.blockMaterial.emissiveIntensity = 0.6;
    }

    this.activeAnimations.push({
      type: 'exit',
      block,
      update: (delta) => {
        elapsed += delta;
        const progress = Math.min(elapsed / duration, 1.0);

        // Quadratic ease-in acceleration for crisp kinetic departure
        const easeIn = progress * progress * (1.5 - 0.5 * progress);
        block.position.copy(startPos).addScaledVector(dirVec, exitDistance * easeIn);

        // Smooth shrink and fade at the tail end of the slide
        if (progress > 0.6) {
          const fadeProgress = (progress - 0.6) / 0.4;
          const currentScale = 1.0 - fadeProgress * 0.7;
          block.scale.set(currentScale, currentScale, currentScale);
        }

        // Decay emissive glow
        const glowDecay = Math.max(1.0 - progress * 2.0, 0.0);
        if (markMat) {
          markMat.emissiveIntensity = glowDecay;
        }
        if (block.blockMaterial) {
          block.blockMaterial.emissiveIntensity = 0.6 * glowDecay;
        }

        if (progress >= 1.0) {
          block.isAnimating = false;
          this.activeExitCount = Math.max(0, this.activeExitCount - 1);

          // Record exited block snapshot for Undo before removal
          this.exitHistory.push({
            x: block.gridPosition.x,
            y: block.gridPosition.y,
            z: block.gridPosition.z,
            direction: block.direction,
            sizeType: block.sizeType || '1x1x1',
          });

          // Remove block from structure, scene, and memory
          this.puzzleStructure.removeBlock(block);

          const remaining = this.puzzleStructure.getRemainingCount();
          const remainingInScene = this.puzzleStructure.getBlocks().length;
          console.log(`✅ [BLOCKWAY] Block cleared! Remaining blocks in puzzle: ${remaining}`);

          if (typeof this.onBlockRemoved === 'function') {
            this.onBlockRemoved(block, remaining);
          }

          // Trigger level completion ONLY when all blocks have actually been removed
          // from the structure/scene AND all concurrent exit animations have finished.
          if (remaining === 0 && remainingInScene === 0 && this.activeExitCount === 0 && !this.isLevelCompleted) {
            this.isLevelCompleted = true; // Ensure completion triggers strictly ONCE!
            console.log('🎉 [BLOCKWAY] LEVEL COMPLETE! All 3D blocks successfully cleared!');
            
            // Trigger victory fanfare achievement sound & celebration haptic pattern
            audioSystem.playLevelComplete();

            if (typeof this.onLevelComplete === 'function') {
              this.onLevelComplete();
            }
          }

          return true; // Mark animation finished
        }
        return false;
      },
    });
  }

  /**
   * Returns the number of currently running animations (exits + blocked wiggles)
   * @returns {number}
   */
  getActiveAnimationCount() {
    return this.activeAnimations.length;
  }

  /**
   * Returns the number of currently running concurrent exit animations
   * @returns {number}
   */
  getActiveExitCount() {
    return this.activeExitCount;
  }

  /**
   * Resets the engine state for loading the next puzzle level
   * @param {import('../components/PuzzleStructure.js').PuzzleStructure} [newStructure]
   */
  reset(newStructure = null) {
    if (newStructure) {
      this.puzzleStructure = newStructure;
    }
    this._generation += 1;
    this.isLevelCompleted = false;
    this.activeExitCount = 0;
    this.activeAnimations = [];
    this.exitHistory = [];
  }

  /**
   * Returns true if at least one exited block can be restored with Undo.
   * @returns {boolean}
   */
  canUndo() {
    return !this.isLevelCompleted && this.exitHistory.length > 0;
  }

  /**
   * Restores the most recently removed block back to its original position.
   * Does not alter saved rewards, coins, or puzzle rules.
   * @returns {import('../components/ArrowBlock.js').ArrowBlock|null}
   */
  undoLastMove() {
    if (!this.canUndo() || typeof this.puzzleStructure.restoreBlock !== 'function') {
      return null;
    }
    const last = this.exitHistory.pop();
    const restored = this.puzzleStructure.restoreBlock(last);
    if (restored && typeof this.onUndoRestoredBlock === 'function') {
      this.onUndoRestoredBlock(last);
    }
    if (restored && typeof restored.highlight === 'function') {
      restored.highlight(280);
    }
    return restored;
  }

  /**
   * Finds an unobstructed active block that can be safely cleared next.
   * Pure read-only lookup for the Hint UI button.
   * @returns {import('../components/ArrowBlock.js').ArrowBlock|null}
   */
  findHintBlock() {
    if (this.isLevelCompleted) return null;
    const blocks = this.puzzleStructure.getBlocks();
    for (const block of blocks) {
      if (!block.isExiting && !block.isAnimating && this.isPathClear(block)) {
        return block;
      }
    }
    return null;
  }

  /**
   * Checks whether any block exit animations or collision wiggles are currently active.
   * Used by the rendering loop to ensure animations complete fully without frame drops.
   * @returns {boolean}
   */
  hasActiveAnimations() {
    return this.activeAnimations.length > 0 || this.activeExitCount > 0;
  }

  /**
   * Updates all active animations on each render frame
   * @param {number} delta - Frame delta time in seconds
   */
  update(delta) {
    if (this.activeAnimations.length === 0) return;

    const currentGen = this._generation;
    for (let i = this.activeAnimations.length - 1; i >= 0; i--) {
      const anim = this.activeAnimations[i];
      const finished = anim.update(delta);
      if (this._generation !== currentGen) {
        // Engine was reset or disposed during a callback; abort loop safely
        return;
      }
      if (finished) {
        this.activeAnimations.splice(i, 1);
      }
    }
  }

  /**
   * Clean up
   */
  dispose() {
    this._generation += 1;
    this.activeAnimations = [];
    this.activeExitCount = 0;
    this.isLevelCompleted = false;
  }
}
