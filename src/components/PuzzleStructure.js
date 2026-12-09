/**
 * BLOCKWAY — 3D Puzzle Structure Component
 * Reusable container that organizes multiple ArrowBlocks into an aligned 3D grid structure.
 * Follows DESIGN_GUIDE.md specifications.
 */

import * as THREE from 'three';
import { ArrowBlock, getWorldSpanForDirection } from './ArrowBlock.js';

export class PuzzleStructure extends THREE.Group {
  /**
   * @param {Object} options
   * @param {number} [options.blockSize=0.75] - Dimension of each individual cube
   * @param {number} [options.gap=0.03] - Gap between adjacent blocks to highlight beveled seams
   * @param {number|string} [options.color=0x2563eb] - Level-wide unified block color (Cobalt Blue)
   * @param {Array<Object>} [options.layout] - Optional custom block configuration array
   */
  constructor(options = {}) {
    super();

    this.blockSize = options.blockSize || 0.75;
    this.gap = options.gap !== undefined ? options.gap : 0.03;
    this.color = options.color || 0x2563eb;
    this.template = options.template || null;
    this.stride = this.blockSize + this.gap;

    // Collection of instantiated ArrowBlock components
    this.blocks = [];

    // Default 3x3x1 compact puzzle layout with varied arrow directions
    const defaultLayout = options.layout || [
      // Row 1 (Back, z = -1)
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'right' },
      { x:  1, y: 0, z: -1, direction: 'forward' },

      // Row 2 (Center, z = 0)
      { x: -1, y: 0, z:  0, direction: 'left' },
      { x:  0, y: 0, z:  0, direction: 'backward' },
      { x:  1, y: 0, z:  0, direction: 'right' },

      // Row 3 (Front, z = 1)
      { x: -1, y: 0, z:  1, direction: 'left' },     // Clear (exits -X)
      { x:  0, y: 0, z:  1, direction: 'backward' }, // Clear (exits +Z, unlocks (0, 0, 0))
      { x:  1, y: 0, z:  1, direction: 'backward' }, // Clear (exits +Z)
    ];

    this.buildStructure(defaultLayout);
  }

  /**
   * Builds the 3D puzzle structure from a coordinate layout array.
   * Automatically computes the 3D bounding box center so the structure
   * is always perfectly centered at (0, 0, 0) in world space for OrbitControls.
   * @param {Array<{x: number, y: number, z: number, direction: string}>} layout
   */
  buildStructure(layout) {
    // Clear any existing blocks
    this.clearBlocks();

    if (!layout || layout.length === 0) return;

    // 1. Calculate bounding limits in grid space (accounting for multi-cell spans)
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;

    layout.forEach((data) => {
      const { sx, sy, sz } = getWorldSpanForDirection(data.sizeType || '1x1x1', data.direction);
      minX = Math.min(minX, data.x);
      maxX = Math.max(maxX, data.x + sx - 1);
      minY = Math.min(minY, data.y);
      maxY = Math.max(maxY, data.y + sy - 1);
      minZ = Math.min(minZ, data.z);
      maxZ = Math.max(maxZ, data.z + sz - 1);
    });

    // Midpoint offset to center the structure at origin
    this.centerOffset = {
      x: ((minX + maxX) / 2) * this.stride,
      y: ((minY + maxY) / 2) * this.stride,
      z: ((minZ + maxZ) / 2) * this.stride,
    };

    const occupiedCells = new Set();

    layout.forEach((data) => {
      const sizeType = data.sizeType || '1x1x1';
      const { sx, sy, sz } = getWorldSpanForDirection(sizeType, data.direction);

      // Guard against overlapping multi-cell placement
      const cells = [];
      for (let dx = 0; dx < sx; dx++) {
        for (let dy = 0; dy < sy; dy++) {
          for (let dz = 0; dz < sz; dz++) {
            const key = `${Math.round(data.x + dx)},${Math.round(data.y + dy)},${Math.round(data.z + dz)}`;
            if (occupiedCells.has(key)) {
              console.warn(`[PuzzleStructure] Skipping overlapping block at ${key} (${sizeType})`);
              return;
            }
            cells.push(key);
          }
        }
      }
      cells.forEach((k) => occupiedCells.add(k));

      const block = new ArrowBlock({
        size: this.blockSize,
        color: this.color,
        direction: data.direction,
        sizeType,
        template: sizeType === '1x1x1' ? this.template : undefined,
      });

      // Compute centered 3D position for the block's full span
      const posX = (data.x + (sx - 1) / 2) * this.stride - this.centerOffset.x;
      const posY = (data.y + (sy - 1) / 2) * this.stride - this.centerOffset.y;
      const posZ = (data.z + (sz - 1) / 2) * this.stride - this.centerOffset.z;

      block.position.set(posX, posY, posZ);
      block.setGridPosition(data.x, data.y, data.z);

      this.blocks.push(block);
      this.add(block);
    });
  }

  /**
   * Computes the bounding dimensions of the active blocks in world coordinates
   */
  getBounds() {
    if (this.blocks.length === 0) {
      return { minX: -1, maxX: 1, minY: -1, maxY: 1, minZ: -1, maxZ: 1, maxSpan: 2.5 };
    }

    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;

    this.blocks.forEach((b) => {
      const half = this.blockSize / 2;
      minX = Math.min(minX, b.position.x - half);
      maxX = Math.max(maxX, b.position.x + half);
      minY = Math.min(minY, b.position.y - half);
      maxY = Math.max(maxY, b.position.y + half);
      minZ = Math.min(minZ, b.position.z - half);
      maxZ = Math.max(maxZ, b.position.z + half);
    });

    const sizeX = maxX - minX;
    const sizeY = maxY - minY;
    const sizeZ = maxZ - minZ;

    return {
      minX, maxX, minY, maxY, minZ, maxZ,
      sizeX, sizeY, sizeZ,
      maxSpan: Math.max(sizeX, sizeY, sizeZ),
    };
  }

  /**
   * Updates all blocks to a new uniform level color (enforces monochromatic rule)
   * @param {number|string} newColor
   */
  setColor(newColor) {
    this.color = newColor;
    this.blocks.forEach((block) => block.setColor(newColor));
  }

  /**
   * Applies the active Store Cube+Arrow skin uniformly across all blocks in the puzzle.
   * @param {Object|null} skinConfig
   * @param {number|string} levelDefaultColor
   */
  applySkin(skinConfig, levelDefaultColor) {
    this._activeSkinConfig = skinConfig || null;
    this._levelDefaultColor = levelDefaultColor;
    const effectiveColor =
      skinConfig && skinConfig.blockColor !== null && skinConfig.blockColor !== undefined
        ? skinConfig.blockColor
        : levelDefaultColor;
    this.color = effectiveColor;
    this.blocks.forEach((block) => block.applySkin(skinConfig, levelDefaultColor));
  }

  /**
   * Removes blocks already cleared or accepted for exit prior to page refresh,
   * while preserving centerOffset so remaining blocks and Undo stay aligned.
   * @param {Set<string>|Array<string>} removedKeys
   */
  applySavedClearedBlocks(removedKeys) {
    if (!removedKeys) return;
    const keySet = removedKeys instanceof Set ? removedKeys : new Set(removedKeys);
    if (keySet.size === 0) return;

    const toRemove = this.blocks.filter((b) => {
      const k = `${Math.round(b.gridPosition.x)},${Math.round(b.gridPosition.y)},${Math.round(b.gridPosition.z)}`;
      return keySet.has(k);
    });
    toRemove.forEach((b) => this.removeBlock(b));
  }

  /**
   * Retrieves all blocks in this puzzle structure
   * @returns {Array<ArrowBlock>}
   */
  getBlocks() {
    return this.blocks;
  }

  /**
   * Finds a block at specific grid coordinates
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @returns {ArrowBlock|null}
   */
  getBlockAt(x, y, z) {
    return (
      this.blocks.find((b) => {
        if (b.isExiting) return false;
        const cells =
          typeof b.getOccupiedCells === 'function' ? b.getOccupiedCells() : [b.gridPosition];
        return cells.some(
          (c) =>
            Math.abs(c.x - x) < 0.01 &&
            Math.abs(c.y - y) < 0.01 &&
            Math.abs(c.z - z) < 0.01
        );
      }) || null
    );
  }

  /**
   * Restores a previously exited block back onto its grid coordinate (used by Undo).
   * @param {{ x: number, y: number, z: number, direction: string, sizeType?: string }} data
   * @returns {ArrowBlock|null}
   */
  restoreBlock(data) {
    if (!data) return null;

    const sizeType = data.sizeType || '1x1x1';
    const { sx, sy, sz } = getWorldSpanForDirection(sizeType, data.direction);

    for (let dx = 0; dx < sx; dx++) {
      for (let dy = 0; dy < sy; dy++) {
        for (let dz = 0; dz < sz; dz++) {
          if (this.getBlockAt(data.x + dx, data.y + dy, data.z + dz)) {
            return null;
          }
        }
      }
    }

    const offset = this.centerOffset || { x: 0, y: 0, z: 0 };
    const block = new ArrowBlock({
      size: this.blockSize,
      color: this.color,
      direction: data.direction,
      sizeType,
      template: sizeType === '1x1x1' ? this.template : undefined,
    });

    const posX = (data.x + (sx - 1) / 2) * this.stride - offset.x;
    const posY = (data.y + (sy - 1) / 2) * this.stride - offset.y;
    const posZ = (data.z + (sz - 1) / 2) * this.stride - offset.z;

    block.position.set(posX, posY, posZ);
    block.setGridPosition(data.x, data.y, data.z);
    if (this._activeSkinConfig || this._levelDefaultColor !== undefined) {
      block.applySkin(this._activeSkinConfig, this._levelDefaultColor ?? this.color);
    }
    this.blocks.push(block);
    this.add(block);
    return block;
  }

  /**
   * Removes a specific block from the internal tracking and 3D scene group
   * @param {ArrowBlock} block
   */
  removeBlock(block) {
    const index = this.blocks.indexOf(block);
    if (index !== -1) {
      this.blocks.splice(index, 1);
    }
    this.remove(block);
    block.dispose();
  }

  /**
   * Returns the count of remaining active blocks
   * @returns {number}
   */
  getRemainingCount() {
    return this.blocks.filter((b) => !b.isExiting).length;
  }

  /**
   * Disposes of and clears all blocks from the structure
   */
  clearBlocks() {
    while (this.blocks.length > 0) {
      const block = this.blocks.pop();
      this.remove(block);
      block.dispose();
    }
  }

  /**
   * Clean up WebGL resources
   */
  dispose() {
    this.clearBlocks();
  }
}
