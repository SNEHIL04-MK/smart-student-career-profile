/**
 * BLOCKWAY — Selection System
 * Handles Raycaster-based block detection across mouse and touch inputs.
 * Ensures the entire 3D block (faces, edges, corners) is reliably selectable.
 * Distinguishes intentional taps from camera orbit/zoom gestures.
 */

import * as THREE from 'three';
import { audioSystem } from './AudioSystem.js';

export class SelectionSystem {
  /**
   * @param {Object} options
   * @param {THREE.Camera} options.camera - Active perspective camera
   * @param {HTMLElement} options.domElement - Game canvas element
   * @param {THREE.Object3D} options.targetStructure - PuzzleStructure group to raycast against
   * @param {function} [options.onSelect] - Optional selection callback
   * @param {number} [options.dragThreshold=14] - Max pixels pointer can drift before treated as camera drag
   * @param {number} [options.maxTapDuration=550] - Max milliseconds before a touch is considered a hold/drag
   */
  constructor(options = {}) {
    if (!options.camera || !options.domElement || !options.targetStructure) {
      throw new Error('[SelectionSystem] Missing required options (camera, domElement, targetStructure)');
    }

    this.camera = options.camera;
    this.domElement = options.domElement;
    this.targetStructure = options.targetStructure;
    this.onSelect = options.onSelect || null;
    this.dragThreshold = options.dragThreshold !== undefined ? options.dragThreshold : 14;
    this.maxTapDuration = options.maxTapDuration !== undefined ? options.maxTapDuration : 550;

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();
    this.enabled = true;

    // Gesture tracking state (multi-touch safe)
    this.pointerDownPos = new THREE.Vector2();
    this.pointerDownTime = 0;
    this.isPointerDown = false;
    this.activePointerId = null;
    this.activePointers = new Set();
    this.isMultiTouchGesture = false;
    this.hasExceededThreshold = false;

    // Bind event handlers
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onPointerCancel = this.onPointerCancel.bind(this);

    this.attachEvents();
  }

  /**
   * Attaches unified pointer events for mouse and touch
   */
  attachEvents() {
    this.domElement.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    this.domElement.addEventListener('pointermove', this.onPointerMove, { passive: true });
    this.domElement.addEventListener('pointerup', this.onPointerUp, { passive: true });
    this.domElement.addEventListener('pointercancel', this.onPointerCancel, { passive: true });
  }

  /**
   * Detaches pointer events
   */
  detachEvents() {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerCancel);
  }

  /**
   * Record pointer initial touch/click point.
   * Rejects duplicate pointerIds and marks multi-touch gestures (pinch/pan) to prevent accidental taps.
   */
  onPointerDown(event) {
    if (!this.enabled) return;

    // Only respond to primary mouse button or touch/pen contacts
    if (event.pointerType === 'mouse' && event.button !== undefined && event.button !== 0) return;

    const pointerId = event.pointerId !== undefined ? event.pointerId : 0;

    // Prevent duplicate pointerdown for same pointerId
    if (this.activePointers.has(pointerId)) return;

    this.activePointers.add(pointerId);

    // If more than one contact is active, lock out tap selection for the entire multi-touch gesture
    if (this.activePointers.size > 1) {
      this.isMultiTouchGesture = true;
      this.hasExceededThreshold = true;
      return;
    }

    this.isPointerDown = true;
    this.activePointerId = pointerId;
    this.hasExceededThreshold = false;
    this.isMultiTouchGesture = false;
    this.pointerDownPos.set(event.clientX, event.clientY);
    this.pointerDownTime = performance.now();
  }

  /**
   * Monitor pointer drift to prevent selection during camera orbit/pan
   */
  onPointerMove(event) {
    if (!this.isPointerDown || this.isMultiTouchGesture || this.activePointers.size > 1) return;

    const pointerId = event.pointerId !== undefined ? event.pointerId : 0;
    if (this.activePointerId !== null && pointerId !== this.activePointerId) return;

    const deltaX = event.clientX - this.pointerDownPos.x;
    const deltaY = event.clientY - this.pointerDownPos.y;
    const distance = Math.hypot(deltaX, deltaY);

    if (distance > this.dragThreshold) {
      this.hasExceededThreshold = true;
    }
  }

  /**
   * Handle pointer release and trigger raycasting if gesture was a clean single-finger tap
   */
  onPointerUp(event) {
    const pointerId = event.pointerId !== undefined ? event.pointerId : 0;
    this.activePointers.delete(pointerId);

    const wasPrimaryPointer = this.isPointerDown && (this.activePointerId === null || pointerId === this.activePointerId);
    const shouldEvaluateTap =
      wasPrimaryPointer &&
      !this.isMultiTouchGesture &&
      this.activePointers.size === 0;

    const downTime = this.pointerDownTime;
    const downX = this.pointerDownPos.x;
    const downY = this.pointerDownPos.y;
    const exceeded = this.hasExceededThreshold;

    // Reset gesture state only once all fingers have lifted
    if (this.activePointers.size === 0) {
      this.isPointerDown = false;
      this.activePointerId = null;
      this.hasExceededThreshold = false;
      this.isMultiTouchGesture = false;
    }

    if (!shouldEvaluateTap) {
      return;
    }

    const duration = performance.now() - downTime;
    const deltaX = event.clientX - downX;
    const deltaY = event.clientY - downY;
    const distance = Math.hypot(deltaX, deltaY);

    // Reject if gesture exceeded drag threshold or was held too long (camera orbit/drag)
    if (exceeded || distance > this.dragThreshold || duration > this.maxTapDuration) {
      return;
    }

    this.performRaycast(event.clientX, event.clientY);
  }

  /**
   * Reset tracking on gesture cancel
   */
  onPointerCancel(event) {
    if (event && event.pointerId !== undefined) {
      this.activePointers.delete(event.pointerId);
    } else {
      this.activePointers.clear();
    }

    if (this.activePointers.size === 0) {
      this.isPointerDown = false;
      this.activePointerId = null;
      this.hasExceededThreshold = false;
      this.isMultiTouchGesture = false;
    } else {
      this.isMultiTouchGesture = true;
      this.hasExceededThreshold = true;
    }
  }

  /**
   * Casts a ray into the 3D scene and detects the intersected ArrowBlock
   * Selects the nearest visible block hit by the raycaster.
   * @param {number} clientX
   * @param {number} clientY
   */
  performRaycast(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    // Convert screen coordinates to Normalized Device Coordinates (-1 to +1)
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // Test intersections against the puzzle structure and all its children
    const intersects = this.raycaster.intersectObjects(
      this.targetStructure.children,
      true
    );

    let selectedBlock = null;

    // Find the nearest visible, active ArrowBlock hit by the ray
    for (const hit of intersects) {
      const block = this.findArrowBlock(hit.object);
      if (block && !block.isExiting && typeof block.highlight === 'function') {
        selectedBlock = block;
        break; // Nearest visible block hit by the raycaster!
      }
    }

    if (selectedBlock) {
      this.handleBlockSelection(selectedBlock);
    }
  }

  /**
   * Resolves an intersected object or any of its ancestors to its containing ArrowBlock component
   * @param {THREE.Object3D} object
   * @returns {import('../components/ArrowBlock.js').ArrowBlock|null}
   */
  findArrowBlock(object) {
    let curr = object;
    while (curr) {
      if (curr.userData && curr.userData.block) {
        return curr.userData.block;
      }
      if (typeof curr.highlight === 'function' && curr.gridPosition) {
        return curr;
      }
      curr = curr.parent;
    }
    return null;
  }

  /**
   * Handles selection visual feedback and delegates to puzzle gameplay engine
   * @param {import('../components/ArrowBlock.js').ArrowBlock} block
   */
  handleBlockSelection(block) {
    console.log(
      `🎯 [Selection] Block tapped at (${block.gridPosition.x}, ${block.gridPosition.y}, ${block.gridPosition.z}) | Arrow: ${block.direction}`
    );

    // Notify external engine / listener if registered (which triggers exact valid/invalid SFX)
    if (typeof this.onSelect === 'function') {
      this.onSelect(block);
    } else {
      // Default fallback highlight if no gameplay engine is wired
      audioSystem.playTap();
      block.highlight(220);
    }
  }

  /**
   * Updates target structure (e.g., when a new level loads)
   * @param {THREE.Object3D} newStructure
   */
  setTargetStructure(newStructure) {
    this.targetStructure = newStructure;
  }

  /**
   * Enables or disables selection
   * @param {boolean} value
   */
  setEnabled(value) {
    this.enabled = value;
  }

  /**
   * Cleanup event listeners
   */
  dispose() {
    this.detachEvents();
  }
}
