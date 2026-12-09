/**
 * BLOCKWAY — Multi-Cell Rectangular Block Unlock Progression
 *
 * Unlock Schedule:
 * - 1x1x1: Level 1
 * - 2x1x1: Level 30
 * - 2x2x1: Level 70
 * - 3x2x1: Level 120
 * - By Level 200 & 201+: all four sizes available.
 *
 * Non-destructively merges eligible adjacent 1x1x1 cells at runtime without
 * modifying levels_1_1000.json, and verifies 100% multi-cell solvability before
 * committing any merge.
 */

import { getWorldSpanForDirection } from '../components/ArrowBlock.js';

export const BLOCK_UNLOCK_LEVELS = {
  '1x1x1': 1,
  '2x1x1': 30,
  '2x2x1': 70,
  '3x2x1': 120,
};

/**
 * Returns the list of block sizes unlocked at the given 1-based level number.
 * @param {number} levelNumber
 * @returns {Array<'1x1x1'|'2x1x1'|'2x2x1'|'3x2x1'>}
 */
export function getUnlockedBlockSizes(levelNumber) {
  const lvl = Math.max(1, Math.floor(Number(levelNumber) || 1));
  const sizes = ['1x1x1'];
  if (lvl >= BLOCK_UNLOCK_LEVELS['2x1x1']) sizes.push('2x1x1');
  if (lvl >= BLOCK_UNLOCK_LEVELS['2x2x1']) sizes.push('2x2x1');
  if (lvl >= BLOCK_UNLOCK_LEVELS['3x2x1']) sizes.push('3x2x1');
  return sizes;
}

/**
 * Returns gradual per-size max merge caps so newly unlocked sizes appear
 * gently (1–2 blocks at unlock) and scale smoothly by Level 200+.
 * @param {number} levelNumber
 */
export function getMultiCellQuotaForLevel(levelNumber) {
  const lvl = Math.max(1, Math.floor(Number(levelNumber) || 1));
  const quota = { '2x1x1': 0, '2x2x1': 0, '3x2x1': 0 };

  if (lvl >= 30) {
    if (lvl < 40) quota['2x1x1'] = 2;
    else if (lvl < 70) quota['2x1x1'] = 3;
    else if (lvl < 150) quota['2x1x1'] = 4;
    else quota['2x1x1'] = 5;
  }

  if (lvl >= 70) {
    if (lvl < 85) quota['2x2x1'] = 2;
    else if (lvl < 140) quota['2x2x1'] = 3;
    else quota['2x2x1'] = 4;
  }

  if (lvl >= 120) {
    if (lvl < 140) quota['3x2x1'] = 2;
    else if (lvl < 200) quota['3x2x1'] = 3;
    else quota['3x2x1'] = 4;
  }

  return quota;
}

function createSeededRng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCellsForEntry(entry) {
  const { sx, sy, sz } = getWorldSpanForDirection(entry.sizeType || '1x1x1', entry.direction);
  const cells = [];
  for (let dx = 0; dx < sx; dx++) {
    for (let dy = 0; dy < sy; dy++) {
      for (let dz = 0; dz < sz; dz++) {
        cells.push({
          x: Math.round(entry.x + dx),
          y: Math.round(entry.y + dy),
          z: Math.round(entry.z + dz),
        });
      }
    }
  }
  return cells;
}

function isBlockClearInList(entry, remainingEntries) {
  const dir = (entry.direction || 'forward').toLowerCase();
  const cellsA = getCellsForEntry(entry);

  for (const other of remainingEntries) {
    if (other === entry) continue;
    const cellsB = getCellsForEntry(other);

    for (const pos of cellsA) {
      for (const otherPos of cellsB) {
        const sameX = pos.x === otherPos.x;
        const sameY = pos.y === otherPos.y;
        const sameZ = pos.z === otherPos.z;

        if (dir === 'forward' && sameX && sameY && otherPos.z < pos.z) return false;
        if ((dir === 'backward' || dir === 'back') && sameX && sameY && otherPos.z > pos.z)
          return false;
        if (dir === 'left' && sameY && sameZ && otherPos.x < pos.x) return false;
        if (dir === 'right' && sameY && sameZ && otherPos.x > pos.x) return false;
        if (dir === 'up' && sameX && sameZ && otherPos.y > pos.y) return false;
        if (dir === 'down' && sameX && sameZ && otherPos.y < pos.y) return false;
      }
    }
  }
  return true;
}

/**
 * Verifies 100% solvability of a layout containing mixed 1x1x1 and multi-cell blocks.
 * @param {Array<Object>} layout
 * @returns {boolean}
 */
export function isMultiCellLayoutSolvable(layout) {
  if (!Array.isArray(layout) || layout.length === 0) return false;
  const remaining = [...layout];
  while (remaining.length > 0) {
    let removedAny = false;
    for (let i = remaining.length - 1; i >= 0; i--) {
      if (isBlockClearInList(remaining[i], remaining)) {
        remaining.splice(i, 1);
        removedAny = true;
      }
    }
    if (!removedAny) return false;
  }
  return true;
}

/**
 * Deterministically upgrades a level's 1x1x1 layout with unlocked rectangular
 * blocks (2x1x1 @ L30, 2x2x1 @ L70, 3x2x1 @ L120) without altering static JSON
 * or breaking solvability.
 * @param {number} levelNumber
 * @param {Array<Object>} baseLayout
 * @returns {Array<Object>}
 */
export function upgradeLayoutWithMultiCellBlocks(levelNumber, baseLayout) {
  if (!Array.isArray(baseLayout) || baseLayout.length === 0) return baseLayout;
  const lvl = Math.max(1, Math.floor(Number(levelNumber) || 1));

  // Levels 1-29 strictly use 1x1x1 only
  if (lvl < BLOCK_UNLOCK_LEVELS['2x1x1']) {
    return baseLayout;
  }

  // Clone cleanly so static catalog arrays are never mutated
  let current = baseLayout.map((b) => ({
    x: b.x,
    y: b.y,
    z: b.z,
    direction: b.direction,
    sizeType: b.sizeType || '1x1x1',
  }));

  const quota = getMultiCellQuotaForLevel(lvl);
  const rng = createSeededRng(lvl * 2654435761);
  // Try larger unlocked sizes first so 3x2x1 and 2x2x1 get fair chances
  const sizeOrder = ['3x2x1', '2x2x1', '2x1x1'].filter((s) => quota[s] > 0);

  for (const sizeType of sizeOrder) {
    let placed = 0;
    const maxForSize = quota[sizeType];

    while (placed < maxForSize) {
      const cellToIdx = new Map();
      current.forEach((b, idx) => {
        if ((b.sizeType || '1x1x1') === '1x1x1') {
          cellToIdx.set(`${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.z)}`, idx);
        }
      });

      const indices = Array.from(cellToIdx.values());
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }

      let mergedThisPass = false;

      for (const anchorIdx of indices) {
        const anchor = current[anchorIdx];
        if (!anchor) continue;
        const { sx, sy, sz } = getWorldSpanForDirection(sizeType, anchor.direction);

        const memberIndices = [];
        let allMatch = true;

        for (let dx = 0; dx < sx && allMatch; dx++) {
          for (let dy = 0; dy < sy && allMatch; dy++) {
            for (let dz = 0; dz < sz && allMatch; dz++) {
              const key = `${Math.round(anchor.x + dx)},${Math.round(anchor.y + dy)},${Math.round(anchor.z + dz)}`;
              const idx = cellToIdx.get(key);
              if (idx === undefined) {
                allMatch = false;
                break;
              }
              memberIndices.push(idx);
            }
          }
        }

        if (!allMatch || memberIndices.length !== sx * sy * sz) continue;

        const mergedBlock = {
          x: anchor.x,
          y: anchor.y,
          z: anchor.z,
          direction: anchor.direction,
          sizeType,
        };

        const memberSet = new Set(memberIndices);
        const candidate = [
          ...current.filter((_, idx) => !memberSet.has(idx)),
          mergedBlock,
        ];

        if (isMultiCellLayoutSolvable(candidate)) {
          current = candidate;
          placed += 1;
          mergedThisPass = true;
          break;
        }
      }

      if (!mergedThisPass) break;
    }
  }

  return current;
}
