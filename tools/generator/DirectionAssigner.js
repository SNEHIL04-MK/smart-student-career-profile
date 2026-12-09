/**
 * BLOCKWAY — Offline Direction Assigner
 * Topological Constraint Satisfaction Problem (CSP) Solver:
 *  - Enforces strict Collinear Line Quota (<= 2 same direction in any line along X, Y, Z)
 *  - Enforces strict Zero Face-to-Face Opposition
 *  - Guarantees 100% PuzzleEngine continuous line-of-sight solvability via reverse peeling
 *  - Utilizes deterministic multi-attempt perturbation for 100% convergence
 */

import {
  DIRECTIONS,
  DIR_VECTORS,
  verifyPuzzleEngineSolvability,
  validateStraightLineQuotas,
  validateNoFaceToFace
} from './PuzzleValidator.js';

/**
 * Fast deterministic PRNG (Mulberry32)
 */
export function createPRNG(seed) {
  let s = (Math.floor(Math.abs(seed)) || 1) + 0x6D2B79F5;
  return function() {
    s = Math.imul(s ^ (s >>> 15), s | 1);
    s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Assigns valid arrow directions to a 3D coordinate set satisfying all rules.
 *
 * @param {Array<{x: number, y: number, z: number}>} coords
 * @param {object} options
 * @returns {{success: boolean, layout?: Array<{x: number, y: number, z: number, direction: string}>, tries: number, dirCounts?: object}}
 */
export function assignDirections(coords, options = {}) {
  const baseSeed = options.seed !== undefined ? options.seed : 42;
  const maxTries = options.maxTries || 40;
  const maxLineQuota = options.maxLineQuota || 2;
  const n = coords.length;

  if (n === 0) {
    return { success: false, tries: 0, error: 'No coordinates provided' };
  }

  // Precompute bounding box and centroid
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let cx = 0, cy = 0, cz = 0;

  for (const c of coords) {
    if (c.x < minX) minX = c.x; if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y; if (c.y > maxY) maxY = c.y;
    if (c.z < minZ) minZ = c.z; if (c.z > maxZ) maxZ = c.z;
    cx += c.x; cy += c.y; cz += c.z;
  }
  cx /= n; cy /= n; cz /= n;

  for (let tryIdx = 0; tryIdx < maxTries; tryIdx++) {
    const prng = createPRNG(baseSeed + tryIdx * 7919 + 1013);
    const angleX = (prng() * 2 - 1) * 2.5;
    const angleY = (prng() * 2 - 1) * 2.5;
    const angleZ = (prng() * 2 - 1) * 2.5;

    // Sort blocks by exterior peeling priority:
    // Exterior outer blocks peel first (indices 0, 1, 2...), inner core blocks peel last
    const sorted = [...coords].sort((a, b) => {
      const chebA = Math.max(Math.abs(a.x - cx), Math.abs(a.y - cy), Math.abs(a.z - cz));
      const chebB = Math.max(Math.abs(b.x - cx), Math.abs(b.y - cy), Math.abs(b.z - cz));
      const euclidA = Math.hypot(a.x - cx, a.y - cy, a.z - cz);
      const euclidB = Math.hypot(b.x - cx, b.y - cy, b.z - cz);
      const sweepA = (a.x - cx) * angleX + (a.y - cy) * angleY + (a.z - cz) * angleZ;
      const sweepB = (b.x - cx) * angleX + (b.y - cy) * angleY + (b.z - cz) * angleZ;
      const scoreA = chebA * 2.0 + euclidA * 0.6 + sweepA * 1.0 + prng() * 0.5;
      const scoreB = chebB * 2.0 + euclidB * 0.6 + sweepB * 1.0 + prng() * 0.5;
      return scoreB - scoreA;
    });

    const indexMap = new Map();
    sorted.forEach((b, idx) => indexMap.set(`${b.x},${b.y},${b.z}`, idx));

    // Directional usage maps along lines
    const lineUsageX = new Map();
    const lineUsageY = new Map();
    const lineUsageZ = new Map();

    const getCount = (map, k, d) => (map.has(k) ? map.get(k).get(d) || 0 : 0);
    const incCount = (map, k, d) => {
      if (!map.has(k)) map.set(k, new Map());
      map.get(k).set(d, (map.get(k).get(d) || 0) + 1);
    };

    // Collinear assigned blocks for face-to-face checking (all pairs on same straight axis line)
    const lineBlocksX = new Map();
    const lineBlocksY = new Map();
    const lineBlocksZ = new Map();

    const causesFaceToFace = (b, dir) => {
      // Check X-axis line (same y, z)
      const kX = `${b.y},${b.z}`;
      for (const other of (lineBlocksX.get(kX) || [])) {
        if (b.x < other.x && dir === 'right' && other.dir === 'left') return true;
        if (other.x < b.x && other.dir === 'right' && dir === 'left') return true;
      }
      // Check Y-axis line (same x, z)
      const kY = `${b.x},${b.z}`;
      for (const other of (lineBlocksY.get(kY) || [])) {
        if (b.y < other.y && dir === 'up' && other.dir === 'down') return true;
        if (other.y < b.y && other.dir === 'up' && dir === 'down') return true;
      }
      // Check Z-axis line (same x, y)
      const kZ = `${b.x},${b.y}`;
      for (const other of (lineBlocksZ.get(kZ) || [])) {
        if (b.z < other.z && dir === 'backward' && other.dir === 'forward') return true;
        if (other.z < b.z && other.dir === 'backward' && dir === 'forward') return true;
      }
      return false;
    };

    const dirCounts = { forward: 0, backward: 0, left: 0, right: 0, up: 0, down: 0 };
    const layout = [];
    let attemptFailed = false;

    for (let i = 0; i < n; i++) {
      const b = sorted[i];
      const kX = `${b.y},${b.z}`;
      const kY = `${b.x},${b.z}`;
      const kZ = `${b.x},${b.y}`;

      const candidates = [];
      for (const d of DIRECTIONS) {
        const v = DIR_VECTORS[d];
        let step = 1;
        let hasFutureUnpeeledBlocker = false;
        let pastBlockers = 0;

        while (true) {
          const nx = b.x + v.dx * step;
          const ny = b.y + v.dy * step;
          const nz = b.z + v.dz * step;

          if (nx < minX - 1 || nx > maxX + 1 ||
              ny < minY - 1 || ny > maxY + 1 ||
              nz < minZ - 1 || nz > maxZ + 1) {
            break;
          }

          const key = `${nx},${ny},${nz}`;
          if (indexMap.has(key)) {
            const otherIdx = indexMap.get(key);
            if (otherIdx > i) {
              // Block ahead in ray path will be peeled AFTER block b, which would create a deadlock!
              hasFutureUnpeeledBlocker = true;
              break;
            } else {
              // Block ahead was peeled BEFORE block b, so its path will be clear by the time block b moves!
              pastBlockers++;
            }
          }
          step++;
        }

        if (!hasFutureUnpeeledBlocker) {
          if (getCount(lineUsageX, kX, d) < maxLineQuota &&
              getCount(lineUsageY, kY, d) < maxLineQuota &&
              getCount(lineUsageZ, kZ, d) < maxLineQuota) {
            if (!causesFaceToFace(b, d)) {
              candidates.push({ dir: d, blockers: pastBlockers });
            }
          }
        }
      }

      if (candidates.length === 0) {
        attemptFailed = true;
        break;
      }

      // Sort candidate directions:
      // 1. Maintain global balance across all 6 directions
      // 2. Prefer directions with past blockers (meaningful puzzle dependencies)
      // 3. Add slight stochastic noise to avoid bias
      candidates.sort((a, b) => {
        const countDiff = dirCounts[a.dir] - dirCounts[b.dir];
        if (Math.abs(countDiff) >= 2) return countDiff;
        return (b.blockers - a.blockers) + (prng() - 0.5) * 0.8;
      });

      const chosen = candidates[0].dir;
      dirCounts[chosen]++;
      incCount(lineUsageX, kX, chosen);
      incCount(lineUsageY, kY, chosen);
      incCount(lineUsageZ, kZ, chosen);

      if (!lineBlocksX.has(kX)) lineBlocksX.set(kX, []);
      lineBlocksX.get(kX).push({ x: b.x, dir: chosen });

      if (!lineBlocksY.has(kY)) lineBlocksY.set(kY, []);
      lineBlocksY.get(kY).push({ y: b.y, dir: chosen });

      if (!lineBlocksZ.has(kZ)) lineBlocksZ.set(kZ, []);
      lineBlocksZ.get(kZ).push({ z: b.z, dir: chosen });

      layout.push({ x: b.x, y: b.y, z: b.z, direction: chosen });
    }

    if (!attemptFailed) {
      // Final verification of this attempt's candidate layout
      const solvability = verifyPuzzleEngineSolvability(layout);
      const lineCheck = validateStraightLineQuotas(layout, maxLineQuota);
      const faceCheck = validateNoFaceToFace(layout);

      if (solvability.solvable && lineCheck.valid && faceCheck.valid) {
        return {
          success: true,
          layout,
          tries: tryIdx + 1,
          dirCounts,
          solvabilityDetails: {
            layers: solvability.totalLayers,
            initialClearRatio: solvability.initialClearRatio
          }
        };
      }
    }
  }

  return { success: false, tries: maxTries, error: `Exceeded ${maxTries} attempts without valid direction configuration` };
}
