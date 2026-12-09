/**
 * BLOCKWAY — Level Configurations & Static Catalog (Levels 1–1,000)
 * Version 1.0 features 1,000 verified, deterministic, precompiled 3D levels.
 *
 * Requirements:
 * - Version 1.0: Exactly 1,000 levels (Stages 1–4, max 200 blocks).
 * - Shared static level data: Identical level layouts, block configurations, and solutions for all players.
 * - Levels 1–3: Exactly preserved in their original state.
 * - Levels 4–20: Faithfully preserved block counts and silhouettes with Option A rule remediation.
 * - Levels 21–1,000: Deterministic, rule-compliant, solver-verified layouts.
 * - Team-led updates: Supports dynamic level catalog replacement without full rebuild.
 */

import catalog from '../data/levels_1_1000.json' with { type: 'json' };
import { rewardSystem } from '../systems/RewardSystem.js';
import { generateEndlessLevel } from './EndlessLevelGenerator.js';
import { upgradeLayoutWithMultiCellBlocks } from './MultiCellUnlockManager.js';

/**
 * Historical baseline reference: Original 20 Handcrafted Levels before Option A remediation
 */
export const ORIGINAL_HANDCRAFTED_LEVELS = [
  // =========================================================================
  // TIER 1: BEGINNER (Levels 1–5) — Small 3D formations, 6 to 12 blocks, 2–3 layers
  // =========================================================================
  {
    level: 1,
    name: 'First Steps',
    color: 0x2563eb, // Cobalt Blue (Level 1 Reference)
    colorHex: '#2563EB',
    rewardCoins: 7,
    giftIncrement: 25,
    layout: [
      // Ground Layer (Y = 0, 4 blocks)
      { x: 0, y: 0, z: 0, direction: 'backward' }, // Obstructed by (0, 0, 1) — used for Tutorial Step 3
      { x: 1, y: 0, z: 0, direction: 'right' },
      { x: 0, y: 0, z: 1, direction: 'backward' }, // Clear — exits +Z (unlocks (0, 0, 0))
      { x: 1, y: 0, z: 1, direction: 'backward' },
      // Upper Step (Y = 1, 2 blocks stacked vertically)
      { x: 0, y: 1, z: 0, direction: 'up' },       // Clear — exits +Y
      { x: 1, y: 1, z: 0, direction: 'forward' },  // Clear — exits -Z
    ],
  },
  {
    level: 2,
    name: 'Double Decker',
    color: 0x059669, // Emerald Green (Level 2 Reference)
    colorHex: '#059669',
    rewardCoins: 15,
    giftIncrement: 25,
    layout: [
      // Bottom Layer (Y = 0, 4 blocks)
      { x: 0, y: 0, z: 0, direction: 'up' },       // Blocked vertically by (0, 1, 0)
      { x: 1, y: 0, z: 0, direction: 'right' },    // Clear +X
      { x: 0, y: 0, z: 1, direction: 'left' },     // Clear -X
      { x: 1, y: 0, z: 1, direction: 'up' },       // Blocked vertically by (1, 1, 1)
      // Top Layer (Y = 1, 4 blocks)
      { x: 0, y: 1, z: 0, direction: 'forward' },  // Clear -Z (unlocks (0, 0, 0))
      { x: 1, y: 1, z: 0, direction: 'forward' },  // Clear -Z
      { x: 0, y: 1, z: 1, direction: 'backward' }, // Clear +Z
      { x: 1, y: 1, z: 1, direction: 'right' },    // Clear +X (unlocks (1, 0, 1))
    ],
  },
  {
    level: 3,
    name: 'The Podium',
    color: 0xea580c, // Amber Coral (Level 3 Reference)
    colorHex: '#EA580C',
    rewardCoins: 19,
    giftIncrement: 25,
    layout: [
      // Base Tier (Y = 0, 6 blocks)
      { x: -1, y: 0, z: 0, direction: 'left' },
      { x:  0, y: 0, z: 0, direction: 'backward' }, // Blocked by (0, 0, 1)
      { x:  1, y: 0, z: 0, direction: 'right' },
      { x: -1, y: 0, z: 1, direction: 'left' },
      { x:  0, y: 0, z: 1, direction: 'backward' }, // Clear +Z
      { x:  1, y: 0, z: 1, direction: 'right' },
      // Elevated Podium Tier (Y = 1, 3 blocks centered)
      { x: -1, y: 1, z: 0, direction: 'forward' },
      { x:  0, y: 1, z: 0, direction: 'up' },
      { x:  1, y: 1, z: 0, direction: 'forward' },
    ],
  },
  {
    level: 4,
    name: 'Corner Spire',
    color: 0x7c3aed, // Royal Amethyst (Level 4 Reference)
    colorHex: '#7C3AED',
    rewardCoins: 23,
    giftIncrement: 25,
    layout: [
      // Base L-shape (Y = 0, 6 blocks)
      { x: 0, y: 0, z: 0, direction: 'backward' }, // Blocked by (0, 0, 1)
      { x: 0, y: 0, z: 1, direction: 'backward' }, // Blocked by (0, 0, 2)
      { x: 0, y: 0, z: 2, direction: 'backward' }, // Clear +Z
      { x: 1, y: 0, z: 0, direction: 'right' },    // Blocked by (2, 0, 0)
      { x: 2, y: 0, z: 0, direction: 'right' },    // Clear +X
      { x: 1, y: 0, z: 1, direction: 'right' },    // Clear +X
      // Mid Spire (Y = 1, 2 blocks)
      { x: 0, y: 1, z: 0, direction: 'left' },
      { x: 0, y: 1, z: 1, direction: 'up' },       // Blocked vertically by (0, 2, 1)
      // Spire Crown (Y = 2, 2 blocks)
      { x: 0, y: 2, z: 0, direction: 'up' },
      { x: 0, y: 2, z: 1, direction: 'forward' },  // Clear -Z (unlocks (0, 1, 1))
    ],
  },
  {
    level: 5,
    name: 'Gateway Arch',
    color: 0x0d9488, // Teal Slate (Level 5 Reference)
    colorHex: '#0D9488',
    rewardCoins: 28,
    giftIncrement: 25,
    layout: [
      // Left Column (X = -1, Y = 0..1, Z = 0)
      { x: -1, y: 0, z: 0, direction: 'backward' }, // Blocked by buttress (-1, 0, 1)
      { x: -1, y: 1, z: 0, direction: 'backward' }, // Blocked by buttress (-1, 1, 1)
      // Right Column (X = 1, Y = 0..1, Z = 0)
      { x:  1, y: 0, z: 0, direction: 'backward' }, // Blocked by buttress (1, 0, 1)
      { x:  1, y: 1, z: 0, direction: 'backward' }, // Blocked by buttress (1, 1, 1)
      // Archway Top Lintel (Y = 2, 3 blocks)
      { x: -1, y: 2, z: 0, direction: 'up' },
      { x:  0, y: 2, z: 0, direction: 'up' },
      { x:  1, y: 2, z: 0, direction: 'up' },
      // Depth Buttresses (Z = 1)
      { x: -1, y: 0, z: 1, direction: 'backward' },
      { x: -1, y: 1, z: 1, direction: 'backward' },
      { x:  1, y: 0, z: 1, direction: 'backward' },
      { x:  1, y: 1, z: 1, direction: 'backward' },
      // Gate Passage Center Block (Ground, launches up through archway)
      { x:  0, y: 0, z: 0, direction: 'up' },       // Blocked by arch lintel (0, 2, 0)
    ],
  },

  // =========================================================================
  // TIER 2: MEDIUM (Levels 6–10) — 13 to 18 blocks, 3 layers, intricate paths
  // =========================================================================
  {
    level: 6,
    name: 'Mini Pyramid',
    color: 0xdc2626, // Ruby Crimson
    colorHex: '#DC2626',
    rewardCoins: 32,
    giftIncrement: 25,
    layout: [
      // Base 3x3 (Y = 0, 9 blocks)
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'forward' },
      { x:  1, y: 0, z: -1, direction: 'forward' },
      { x: -1, y: 0, z:  0, direction: 'left' },
      { x:  0, y: 0, z:  0, direction: 'up' },        // Blocked vertically by (0, 1, 0)
      { x:  1, y: 0, z:  0, direction: 'right' },
      { x: -1, y: 0, z:  1, direction: 'left' },
      { x:  0, y: 0, z:  1, direction: 'backward' },
      { x:  1, y: 0, z:  1, direction: 'backward' },
      // Mid Tier (Y = 1, 4 blocks)
      { x: -1, y: 1, z:  0, direction: 'left' },
      { x:  1, y: 1, z:  0, direction: 'right' },
      { x:  0, y: 1, z:  1, direction: 'backward' },
      { x:  0, y: 1, z:  0, direction: 'up' },        // Blocked vertically by Apex (0, 2, 0)
      // Apex Crown (Y = 2, 1 block)
      { x:  0, y: 2, z:  0, direction: 'up' },        // Clear +Y
    ],
  },
  {
    level: 7,
    name: 'The 3D Cross',
    color: 0xd97706, // Golden Honey
    colorHex: '#D97706',
    rewardCoins: 37,
    giftIncrement: 25,
    layout: [
      // Layer 0 (7 blocks cross)
      { x:  0, y: 0, z: -2, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'forward' }, // Blocked by (0, 0, -2)
      { x: -1, y: 0, z:  0, direction: 'left' },
      { x:  0, y: 0, z:  0, direction: 'up' },       // Blocked by (0, 1, 0)
      { x:  1, y: 0, z:  0, direction: 'right' },
      { x:  0, y: 0, z:  1, direction: 'backward' },// Blocked by (0, 0, 2)
      { x:  0, y: 0, z:  2, direction: 'backward' },
      // Layer 1 (5 blocks)
      { x:  0, y: 1, z: -1, direction: 'forward' },
      { x: -1, y: 1, z:  0, direction: 'left' },
      { x:  0, y: 1, z:  0, direction: 'up' },       // Blocked by (0, 2, 0)
      { x:  1, y: 1, z:  0, direction: 'right' },
      { x:  0, y: 1, z:  1, direction: 'backward' },
      // Layer 2 (3 blocks top)
      { x: -1, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 2, z:  0, direction: 'up' },
      { x:  1, y: 2, z:  0, direction: 'up' },
    ],
  },
  {
    level: 8,
    name: 'Spiral Steps',
    color: 0x4f46e5, // Indigo Sapphire
    colorHex: '#4F46E5',
    rewardCoins: 43,
    giftIncrement: 25,
    layout: [
      // Step 1: Base (Y = 0, 6 blocks)
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'forward' },
      { x:  1, y: 0, z: -1, direction: 'right' },
      { x: -1, y: 0, z:  0, direction: 'left' },
      { x:  0, y: 0, z:  0, direction: 'down' },
      { x: -1, y: 0, z:  1, direction: 'left' },
      // Step 2: (Y = 1, 4 blocks)
      { x:  0, y: 1, z:  0, direction: 'up' },       // Blocked by (0, 2, 0)
      { x:  1, y: 1, z:  0, direction: 'right' },
      { x:  0, y: 1, z:  1, direction: 'backward' },
      { x:  1, y: 1, z:  1, direction: 'backward' },
      // Step 3: (Y = 2, 4 blocks)
      { x:  0, y: 2, z:  0, direction: 'up' },       // Blocked by (0, 3, 0)
      { x: -1, y: 2, z:  0, direction: 'left' },
      { x:  0, y: 2, z: -1, direction: 'forward' },
      { x: -1, y: 2, z: -1, direction: 'forward' },
      // Step 4: Summit (Y = 3, 2 blocks)
      { x:  0, y: 3, z:  0, direction: 'up' },
      { x:  1, y: 3, z:  0, direction: 'right' },
    ],
  },
  {
    level: 9,
    name: 'Hollow Frame',
    color: 0x0284c7, // Sky Cerulean
    colorHex: '#0284C7',
    rewardCoins: 48,
    giftIncrement: 25,
    layout: [
      // Layer 0 (8 perimeter blocks, center is open)
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'up' },       // Blocked by (0, 1, -1)
      { x:  1, y: 0, z: -1, direction: 'forward' },
      { x: -1, y: 0, z:  0, direction: 'up' },       // Blocked by (-1, 1, 0)
      { x:  1, y: 0, z:  0, direction: 'up' },       // Blocked by (1, 1, 0)
      { x: -1, y: 0, z:  1, direction: 'forward' },  // Blocked by (-1, 0, 0) & (-1, 0, -1)
      { x:  0, y: 0, z:  1, direction: 'up' },       // Blocked by (0, 1, 1)
      { x:  1, y: 0, z:  1, direction: 'forward' },  // Blocked by (1, 0, 0) & (1, 0, -1)
      // Layer 1 (8 perimeter blocks)
      { x: -1, y: 1, z: -1, direction: 'left' },
      { x:  0, y: 1, z: -1, direction: 'forward' },
      { x:  1, y: 1, z: -1, direction: 'right' },
      { x: -1, y: 1, z:  0, direction: 'left' },
      { x:  1, y: 1, z:  0, direction: 'right' },
      { x: -1, y: 1, z:  1, direction: 'forward' },  // Blocked by (-1, 1, 0)
      { x:  0, y: 1, z:  1, direction: 'forward' },  // Blocked by (0, 1, -1)
      { x:  1, y: 1, z:  1, direction: 'forward' },  // Blocked by (1, 1, 0)
    ],
  },
  {
    level: 10,
    name: 'Twin Towers',
    color: 0xdb2777, // Rose Quartz
    colorHex: '#DB2777',
    rewardCoins: 54,
    giftIncrement: 25,
    layout: [
      // Left Tower (X = -1, Z = 0..1, Y = 0..2, 6 blocks)
      { x: -1, y: 0, z: 0, direction: 'up' },        // Blocked by (-1, 1, 0)
      { x: -1, y: 0, z: 1, direction: 'forward' },   // Blocked by (-1, 0, 0)
      { x: -1, y: 1, z: 0, direction: 'up' },        // Blocked by (-1, 2, 0)
      { x: -1, y: 1, z: 1, direction: 'backward' },
      { x: -1, y: 2, z: 0, direction: 'up' },
      { x: -1, y: 2, z: 1, direction: 'up' },
      // Right Tower (X = 1, Z = 0..1, Y = 0..2, 6 blocks)
      { x:  1, y: 0, z: 0, direction: 'up' },        // Blocked by (1, 1, 0)
      { x:  1, y: 0, z: 1, direction: 'forward' },   // Blocked by (1, 0, 0)
      { x:  1, y: 1, z: 0, direction: 'up' },        // Blocked by (1, 2, 0)
      { x:  1, y: 1, z: 1, direction: 'backward' },
      { x:  1, y: 2, z: 0, direction: 'up' },
      { x:  1, y: 2, z: 1, direction: 'up' },
      // Skybridge at Y = 2
      { x:  0, y: 2, z: 0, direction: 'forward' },
      { x:  0, y: 2, z: 1, direction: 'backward' },
      // Base Anchor connectors at Y = 0
      { x:  0, y: 0, z: 0, direction: 'up' },        // Blocked by (0, 1, 0) & (0, 2, 0)
      { x:  0, y: 0, z: 1, direction: 'up' },        // Blocked by (0, 1, 1) & (0, 2, 1)
      // Mid Balcony at Y = 1
      { x:  0, y: 1, z: 0, direction: 'up' },        // Blocked by (0, 2, 0)
      { x:  0, y: 1, z: 1, direction: 'up' },        // Blocked by (0, 2, 1)
    ],
  },

  // =========================================================================
  // TIER 3: HARD (Levels 11–15) — 20 to 24 blocks, multi-height blockages
  // =========================================================================
  {
    level: 11,
    name: 'Castle Ramparts',
    color: 0x16a34a, // Jade Leaf
    colorHex: '#16A34A',
    rewardCoins: 61,
    giftIncrement: 25,
    layout: [
      // Ground Wall (Y = 0, 10 blocks)
      { x: -2, y: 0, z: 0, direction: 'up' },        // Blocked by (-2, 1, 0)
      { x: -1, y: 0, z: 0, direction: 'up' },        // Blocked by (-1, 1, 0)
      { x:  0, y: 0, z: 0, direction: 'backward' }, // Blocked by (0, 0, 1)
      { x:  1, y: 0, z: 0, direction: 'up' },        // Blocked by (1, 1, 0)
      { x:  2, y: 0, z: 0, direction: 'up' },        // Blocked by (2, 1, 0)
      { x: -2, y: 0, z: 1, direction: 'left' },
      { x: -1, y: 0, z: 1, direction: 'forward' },  // Blocked by (-1, 0, 0)
      { x:  0, y: 0, z: 1, direction: 'backward' },
      { x:  1, y: 0, z: 1, direction: 'forward' },  // Blocked by (1, 0, 0)
      { x:  2, y: 0, z: 1, direction: 'right' },
      // Upper Wall Walkway (Y = 1, 6 blocks)
      { x: -2, y: 1, z: 0, direction: 'up' },        // Blocked by (-2, 2, 0)
      { x: -1, y: 1, z: 0, direction: 'up' },        // Blocked by (-1, 2, 0)
      { x:  1, y: 1, z: 0, direction: 'up' },        // Blocked by (1, 2, 0)
      { x:  2, y: 1, z: 0, direction: 'up' },        // Blocked by (2, 2, 0)
      { x:  0, y: 1, z: 0, direction: 'up' },
      { x:  0, y: 1, z: 1, direction: 'forward' },  // Blocked by (0, 1, 0)
      // Crenellations / Turrets (Y = 2, 4 blocks)
      { x: -2, y: 2, z: 0, direction: 'up' },
      { x:  2, y: 2, z: 0, direction: 'up' },
      { x: -1, y: 2, z: 0, direction: 'forward' },
      { x:  1, y: 2, z: 0, direction: 'forward' },
    ],
  },
  {
    level: 12,
    name: 'The Vault Core',
    color: 0x9333ea, // Electric Purple
    colorHex: '#9333EA',
    rewardCoins: 68,
    giftIncrement: 25,
    layout: [
      // Y = 0 (Base casing, 8 blocks)
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'up' },       // Blocked by (0, 1, -1)
      { x:  1, y: 0, z: -1, direction: 'forward' },
      { x: -1, y: 0, z:  0, direction: 'up' },       // Blocked by (-1, 1, 0)
      { x:  1, y: 0, z:  0, direction: 'up' },       // Blocked by (1, 1, 0)
      { x: -1, y: 0, z:  1, direction: 'forward' },  // Blocked by (-1, 0, 0) & (-1, 0, -1)
      { x:  0, y: 0, z:  1, direction: 'up' },       // Blocked by (0, 1, 1)
      { x:  1, y: 0, z:  1, direction: 'forward' },  // Blocked by (1, 0, 0) & (1, 0, -1)
      // Y = 1 (Center shell + core = 9 blocks)
      { x: -1, y: 1, z: -1, direction: 'left' },
      { x:  0, y: 1, z: -1, direction: 'forward' },
      { x:  1, y: 1, z: -1, direction: 'right' },
      { x: -1, y: 1, z:  0, direction: 'up' },       // Blocked by (-1, 2, 0)
      { x:  0, y: 1, z:  0, direction: 'up' },       // The Vault Core (blocked by roof cap (0, 2, 0))
      { x:  1, y: 1, z:  0, direction: 'up' },       // Blocked by (1, 2, 0)
      { x: -1, y: 1, z:  1, direction: 'backward' },
      { x:  0, y: 1, z:  1, direction: 'forward' },  // Blocked by Core (0, 1, 0)
      { x:  1, y: 1, z:  1, direction: 'right' },
      // Y = 2 (Roof cover, 4 blocks)
      { x: -1, y: 2, z:  0, direction: 'left' },
      { x:  1, y: 2, z:  0, direction: 'right' },
      { x:  0, y: 2, z: -1, direction: 'forward' },
      { x:  0, y: 2, z:  0, direction: 'forward' },  // Blocked by roof visor (0, 2, -1)
    ],
  },
  {
    level: 13,
    name: 'The Ziggurat',
    color: 0xe11d48, // Vivid Crimson
    colorHex: '#E11D48',
    rewardCoins: 75,
    giftIncrement: 25,
    layout: [
      // Terrace 1 (Y = 0, 11 blocks)
      { x: -2, y: 0, z:  0, direction: 'left' },
      { x:  2, y: 0, z:  0, direction: 'right' },
      { x:  0, y: 0, z: -2, direction: 'forward' },
      { x:  0, y: 0, z:  2, direction: 'backward' },
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'forward' },
      { x:  1, y: 0, z: -1, direction: 'forward' },
      { x: -1, y: 0, z:  1, direction: 'backward' },
      { x:  0, y: 0, z:  1, direction: 'backward' },
      { x:  1, y: 0, z:  1, direction: 'backward' },
      { x:  0, y: 0, z:  0, direction: 'down' },
      // Terrace 2 (Y = 1, 7 blocks)
      { x: -1, y: 1, z:  0, direction: 'left' },
      { x:  1, y: 1, z:  0, direction: 'right' },
      { x:  0, y: 1, z: -1, direction: 'forward' },
      { x:  0, y: 1, z:  1, direction: 'backward' },
      { x: -1, y: 1, z: -1, direction: 'left' },
      { x:  1, y: 1, z:  1, direction: 'right' },
      { x:  0, y: 1, z:  0, direction: 'up' },        // Blocked by apex
      // Terrace 3 Apex (Y = 2, 4 blocks)
      { x:  0, y: 2, z:  0, direction: 'up' },
      { x: -1, y: 2, z:  0, direction: 'up' },
      { x:  1, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 2, z:  1, direction: 'backward' },
    ],
  },
  {
    level: 14,
    name: 'Diamond Lattice',
    color: 0x0891b2, // Ocean Cyan
    colorHex: '#0891B2',
    rewardCoins: 83,
    giftIncrement: 25,
    layout: [
      // Base diamond ring (Y = 0, 10 blocks)
      { x:  0, y: 0, z: -2, direction: 'forward' },
      { x: -1, y: 0, z: -1, direction: 'up' },       // Blocked by (-1, 1, -1)
      { x:  1, y: 0, z: -1, direction: 'up' },       // Blocked by (1, 1, -1)
      { x: -2, y: 0, z:  0, direction: 'right' },    // Blocked by (0, 0, 0) & (2, 0, 0)
      { x:  2, y: 0, z:  0, direction: 'right' },
      { x: -1, y: 0, z:  1, direction: 'up' },       // Blocked by (-1, 1, 1)
      { x:  1, y: 0, z:  1, direction: 'up' },       // Blocked by (1, 1, 1)
      { x:  0, y: 0, z:  2, direction: 'forward' },  // Blocked by (0, 0, 0), (0, 0, -1), (0, 0, -2)
      { x:  0, y: 0, z:  0, direction: 'up' },       // Blocked by (0, 2, 0)
      { x:  0, y: 0, z: -1, direction: 'up' },       // Blocked by (0, 1, -1)
      // Mid tier (Y = 1, 8 blocks)
      { x:  0, y: 1, z: -1, direction: 'up' },       // Blocked by (0, 2, -1)
      { x: -1, y: 1, z:  0, direction: 'up' },       // Blocked by (-1, 2, 0)
      { x:  1, y: 1, z:  0, direction: 'up' },       // Blocked by (1, 2, 0)
      { x:  0, y: 1, z:  1, direction: 'up' },       // Blocked by (0, 2, 1)
      { x: -1, y: 1, z: -1, direction: 'forward' },
      { x:  1, y: 1, z: -1, direction: 'forward' },
      { x: -1, y: 1, z:  1, direction: 'backward' },
      { x:  1, y: 1, z:  1, direction: 'backward' },
      // Top Diamond Spire (Y = 2, 5 blocks)
      { x:  0, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 2, z: -1, direction: 'up' },
      { x:  0, y: 2, z:  1, direction: 'up' },
      { x: -1, y: 2, z:  0, direction: 'up' },
      { x:  1, y: 2, z:  0, direction: 'up' },
    ],
  },
  {
    level: 15,
    name: 'Skybridge Hub',
    color: 0xca8a04, // Topaz Gold
    colorHex: '#CA8A04',
    rewardCoins: 92,
    giftIncrement: 25,
    layout: [
      // West Tower (X = -2, 8 blocks across Y=0..3)
      { x: -2, y: 0, z: -1, direction: 'left' },
      { x: -2, y: 0, z:  0, direction: 'left' },
      { x: -2, y: 1, z: -1, direction: 'left' },
      { x: -2, y: 1, z:  0, direction: 'left' },
      { x: -2, y: 2, z: -1, direction: 'forward' },
      { x: -2, y: 2, z:  0, direction: 'up' },
      { x: -2, y: 3, z: -1, direction: 'up' },
      { x: -2, y: 3, z:  0, direction: 'up' },
      // East Tower (X = 2, 8 blocks across Y=0..3)
      { x:  2, y: 0, z: -1, direction: 'right' },
      { x:  2, y: 0, z:  0, direction: 'right' },
      { x:  2, y: 1, z: -1, direction: 'right' },
      { x:  2, y: 1, z:  0, direction: 'right' },
      { x:  2, y: 2, z: -1, direction: 'forward' },
      { x:  2, y: 2, z:  0, direction: 'up' },
      { x:  2, y: 3, z: -1, direction: 'up' },
      { x:  2, y: 3, z:  0, direction: 'up' },
      // Central Skyway Bridges at Y = 1 & Y = 2 (8 blocks)
      { x: -1, y: 1, z:  0, direction: 'backward' },
      { x:  0, y: 1, z:  0, direction: 'backward' },
      { x:  1, y: 1, z:  0, direction: 'backward' },
      { x: -1, y: 2, z: -1, direction: 'forward' },
      { x:  0, y: 2, z: -1, direction: 'forward' },
      { x:  1, y: 2, z: -1, direction: 'forward' },
      { x:  0, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 0, z:  0, direction: 'down' },
    ],
  },

  // =========================================================================
  // TIER 4: ADVANCED (Levels 16–20) — 26 to 32 blocks, 4 layers, complex locks
  // =========================================================================
  {
    level: 16,
    name: 'The Citadel',
    color: 0x6366f1, // Periwinkle Iris
    colorHex: '#6366F1',
    rewardCoins: 101,
    giftIncrement: 25,
    layout: [
      // 4 Corner Bastions at Y = 0 & Y = 1 (8 blocks)
      { x: -2, y: 0, z: -2, direction: 'left' },
      { x:  2, y: 0, z: -2, direction: 'right' },
      { x: -2, y: 0, z:  2, direction: 'left' },
      { x:  2, y: 0, z:  2, direction: 'right' },
      { x: -2, y: 1, z: -2, direction: 'forward' },
      { x:  2, y: 1, z: -2, direction: 'forward' },
      { x: -2, y: 1, z:  2, direction: 'backward' },
      { x:  2, y: 1, z:  2, direction: 'backward' },
      // Inner Keep Base (Y = 0, 8 blocks)
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'forward' },
      { x:  1, y: 0, z: -1, direction: 'forward' },
      { x: -1, y: 0, z:  0, direction: 'left' },
      { x:  1, y: 0, z:  0, direction: 'right' },
      { x: -1, y: 0, z:  1, direction: 'backward' },
      { x:  0, y: 0, z:  1, direction: 'backward' },
      { x:  1, y: 0, z:  1, direction: 'backward' },
      // Central Donjon (Y = 1, 5 blocks)
      { x: -1, y: 1, z:  0, direction: 'left' },
      { x:  1, y: 1, z:  0, direction: 'right' },
      { x:  0, y: 1, z: -1, direction: 'forward' },
      { x:  0, y: 1, z:  1, direction: 'backward' },
      { x:  0, y: 1, z:  0, direction: 'up' },
      // High Keep Tower (Y = 2 & Y = 3, 5 blocks)
      { x: -1, y: 2, z:  0, direction: 'up' },
      { x:  1, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 3, z: -1, direction: 'up' },
      { x:  0, y: 3, z:  0, direction: 'up' },
    ],
  },
  {
    level: 17,
    name: '3D Labyrinth',
    color: 0x059669, // Forest Mint
    colorHex: '#059669',
    rewardCoins: 111,
    giftIncrement: 25,
    layout: [
      // Layer 0: Winding maze paths (11 blocks)
      { x: -2, y: 0, z: -1, direction: 'left' },
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'forward' },
      { x:  1, y: 0, z: -1, direction: 'right' },
      { x:  2, y: 0, z: -1, direction: 'right' },
      { x: -2, y: 0, z:  1, direction: 'left' },
      { x: -1, y: 0, z:  1, direction: 'backward' },
      { x:  0, y: 0, z:  1, direction: 'backward' },
      { x:  1, y: 0, z:  1, direction: 'backward' },
      { x:  2, y: 0, z:  1, direction: 'right' },
      { x:  0, y: 0, z:  0, direction: 'down' },
      // Layer 1: Interlocking cross-corridors (10 blocks)
      { x: -2, y: 1, z:  0, direction: 'left' },
      { x: -1, y: 1, z:  0, direction: 'forward' },
      { x:  0, y: 1, z: -1, direction: 'forward' },
      { x:  0, y: 1, z:  1, direction: 'backward' },
      { x:  1, y: 1, z:  0, direction: 'backward' },
      { x:  2, y: 1, z:  0, direction: 'right' },
      { x: -1, y: 1, z: -1, direction: 'left' },
      { x:  1, y: 1, z: -1, direction: 'right' },
      { x: -1, y: 1, z:  1, direction: 'left' },
      { x:  1, y: 1, z:  1, direction: 'right' },
      // Layer 2: Overhead labyrinth bridges (7 blocks)
      { x: -1, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 2, z:  0, direction: 'up' },
      { x:  1, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 2, z: -1, direction: 'up' },
      { x:  0, y: 2, z:  1, direction: 'up' },
      { x: -2, y: 2, z:  0, direction: 'left' },
      { x:  2, y: 2, z:  0, direction: 'right' },
    ],
  },
  {
    level: 18,
    name: 'Helical Spire',
    color: 0xc026d3, // Fuchsia Berry
    colorHex: '#C026D3',
    rewardCoins: 122,
    giftIncrement: 25,
    layout: [
      // Helix Ring 0 (Y = 0, 8 blocks)
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'forward' },
      { x:  1, y: 0, z: -1, direction: 'right' },
      { x:  1, y: 0, z:  0, direction: 'right' },
      { x:  1, y: 0, z:  1, direction: 'backward' },
      { x:  0, y: 0, z:  1, direction: 'backward' },
      { x: -1, y: 0, z:  1, direction: 'left' },
      { x: -1, y: 0, z:  0, direction: 'left' },
      // Helix Ring 1 (Y = 1, 8 blocks twisted 45 deg)
      { x: -1, y: 1, z: -1, direction: 'left' },
      { x:  0, y: 1, z: -1, direction: 'forward' },
      { x:  1, y: 1, z: -1, direction: 'forward' },
      { x:  1, y: 1, z:  0, direction: 'right' },
      { x:  1, y: 1, z:  1, direction: 'right' },
      { x:  0, y: 1, z:  1, direction: 'backward' },
      { x: -1, y: 1, z:  1, direction: 'backward' },
      { x: -1, y: 1, z:  0, direction: 'left' },
      // Helix Ring 2 (Y = 2, 7 blocks)
      { x:  0, y: 2, z: -1, direction: 'forward' },
      { x:  1, y: 2, z:  0, direction: 'right' },
      { x:  0, y: 2, z:  1, direction: 'backward' },
      { x: -1, y: 2, z:  0, direction: 'left' },
      { x: -1, y: 2, z: -1, direction: 'up' },
      { x:  1, y: 2, z:  1, direction: 'up' },
      { x:  0, y: 2, z:  0, direction: 'up' },
      // Helix Crown (Y = 3, 6 blocks)
      { x: -1, y: 3, z:  0, direction: 'up' },
      { x:  1, y: 3, z:  0, direction: 'up' },
      { x:  0, y: 3, z: -1, direction: 'up' },
      { x:  0, y: 3, z:  1, direction: 'up' },
      { x:  0, y: 3, z:  0, direction: 'up' },
      { x:  1, y: 3, z:  1, direction: 'up' },
    ],
  },
  {
    level: 19,
    name: "Rubik's Matrix",
    color: 0xf97316, // Neon Orange
    colorHex: '#F97316',
    rewardCoins: 134,
    giftIncrement: 25,
    layout: [
      // Bottom Layer (Y = 0, 9 blocks)
      { x: -1, y: 0, z: -1, direction: 'forward' },
      { x:  0, y: 0, z: -1, direction: 'forward' },
      { x:  1, y: 0, z: -1, direction: 'right' },
      { x: -1, y: 0, z:  0, direction: 'left' },
      { x:  0, y: 0, z:  0, direction: 'down' },
      { x:  1, y: 0, z:  0, direction: 'right' },
      { x: -1, y: 0, z:  1, direction: 'left' },
      { x:  0, y: 0, z:  1, direction: 'backward' },
      { x:  1, y: 0, z:  1, direction: 'backward' },
      // Mid Layer (Y = 1, 8 perimeter blocks)
      { x: -1, y: 1, z: -1, direction: 'left' },
      { x:  0, y: 1, z: -1, direction: 'forward' },
      { x:  1, y: 1, z: -1, direction: 'right' },
      { x: -1, y: 1, z:  0, direction: 'left' },
      { x:  1, y: 1, z:  0, direction: 'right' },
      { x: -1, y: 1, z:  1, direction: 'left' },
      { x:  0, y: 1, z:  1, direction: 'backward' },
      { x:  1, y: 1, z:  1, direction: 'right' },
      // Top Layer (Y = 2, 9 blocks)
      { x: -1, y: 2, z: -1, direction: 'forward' },
      { x:  0, y: 2, z: -1, direction: 'up' },
      { x:  1, y: 2, z: -1, direction: 'right' },
      { x: -1, y: 2, z:  0, direction: 'up' },
      { x:  0, y: 2, z:  0, direction: 'up' },
      { x:  1, y: 2, z:  0, direction: 'up' },
      { x: -1, y: 2, z:  1, direction: 'left' },
      { x:  0, y: 2, z:  1, direction: 'up' },
      { x:  1, y: 2, z:  1, direction: 'backward' },
      // 4 Satellite Bastions at Y = 1 (30 blocks total)
      { x: -2, y: 1, z:  0, direction: 'left' },
      { x:  2, y: 1, z:  0, direction: 'right' },
      { x:  0, y: 1, z: -2, direction: 'forward' },
      { x:  0, y: 1, z:  2, direction: 'backward' },
    ],
  },
  {
    level: 20,
    name: 'Master Monolith',
    color: 0x2563eb, // Master Cobalt
    colorHex: '#2563EB',
    rewardCoins: 147,
    giftIncrement: 25,
    layout: [
      // Grand Finale: 32 blocks across 4 layers (Y = 0..3)
      // Layer 0: Monument Base (12 blocks)
      { x: -2, y: 0, z: -1, direction: 'forward' },  // Exits forward
      { x: -2, y: 0, z:  0, direction: 'forward' },  // Blocked by (-2, 0, -1)
      { x: -2, y: 0, z:  1, direction: 'forward' },  // Blocked by (-2, 0, 0) & (-2, 0, -1)
      { x:  2, y: 0, z:  1, direction: 'backward' }, // Exits backward
      { x:  2, y: 0, z:  0, direction: 'backward' }, // Blocked by (2, 0, 1)
      { x:  2, y: 0, z: -1, direction: 'backward' }, // Blocked by (2, 0, 0) & (2, 0, 1)
      { x:  1, y: 0, z: -2, direction: 'right' },    // Exits right
      { x:  0, y: 0, z: -2, direction: 'right' },    // Blocked by (1, 0, -2)
      { x: -1, y: 0, z: -2, direction: 'right' },    // Blocked by (0, 0, -2) & (1, 0, -2)
      { x: -1, y: 0, z:  2, direction: 'left' },     // Exits left
      { x:  0, y: 0, z:  2, direction: 'left' },     // Blocked by (-1, 0, 2)
      { x:  1, y: 0, z:  2, direction: 'left' },     // Blocked by (0, 0, 2) & (-1, 0, 2)
      // Layer 1: Core Sanctuary (10 blocks)
      { x: -1, y: 1, z: -1, direction: 'up' },        // Blocked by (-1, 2, -1)
      { x:  0, y: 1, z: -1, direction: 'up' },        // Blocked by (0, 3, -1)
      { x:  1, y: 1, z: -1, direction: 'up' },        // Blocked by (1, 2, -1)
      { x: -1, y: 1, z:  0, direction: 'up' },        // Blocked by (-1, 3, 0)
      { x:  0, y: 1, z:  0, direction: 'up' },        // Heart of Monolith (blocked by (0, 2, 0) & (0, 3, 0))
      { x:  1, y: 1, z:  0, direction: 'up' },        // Blocked by (1, 3, 0)
      { x: -1, y: 1, z:  1, direction: 'up' },        // Blocked by (-1, 2, 1)
      { x:  0, y: 1, z:  1, direction: 'up' },        // Blocked by (0, 2, 1)
      { x:  1, y: 1, z:  1, direction: 'up' },        // Blocked by (1, 2, 1)
      { x:  0, y: 1, z: -2, direction: 'forward' },
      // Layer 2: Upper Sanctuary Columns (6 blocks)
      { x: -1, y: 2, z: -1, direction: 'up' },
      { x:  1, y: 2, z: -1, direction: 'up' },
      { x: -1, y: 2, z:  1, direction: 'forward' },  // Blocked by (-1, 2, -1)
      { x:  1, y: 2, z:  1, direction: 'forward' },  // Blocked by (1, 2, -1)
      { x:  0, y: 2, z:  0, direction: 'up' },        // Blocked by Crown Spire (0, 3, 0)
      { x:  0, y: 2, z:  1, direction: 'forward' },  // Blocked by Column cap (0, 2, 0)
      // Layer 3: Crown Spire (4 blocks - All immediately removable!)
      { x: -1, y: 3, z:  0, direction: 'up' },
      { x:  1, y: 3, z:  0, direction: 'up' },
      { x:  0, y: 3, z: -1, direction: 'up' },
      { x:  0, y: 3, z:  0, direction: 'up' },
    ],
  },
];

// Active level catalog (can be hot-updated via updateLevelCatalog)
let activeCatalog = catalog;
let activeLevels = catalog.levels;

/**
 * Versioned static level catalog metadata
 */
export const LEVEL_CATALOG = activeCatalog;

/**
 * Array of all 1,000 Version 1.0 static levels
 */
export const LEVELS_1_1000 = activeLevels;

/**
 * Handcrafted Levels 1–20 (Option A Remediation integrated)
 * Preserves backward compatibility with existing tests and tools expecting LEVELS.length === 20.
 */
export const LEVELS = activeLevels.slice(0, 20);

/**
 * Allows team-led live updates or hot-patching of the level catalog
 * without requiring a complete game rebuild.
 * @param {Object} newCatalog
 * @returns {boolean}
 */
export function updateLevelCatalog(newCatalog) {
  if (newCatalog && Array.isArray(newCatalog.levels) && newCatalog.levels.length > 0) {
    activeCatalog = newCatalog;
    activeLevels = newCatalog.levels;
    return true;
  }
  return false;
}

/**
 * Returns total count of static levels available in the current catalog (1,000).
 * @returns {number}
 */
export function getStaticLevelCount() {
  return activeLevels.length;
}

/**
 * Returns all static levels in the active catalog.
 * @returns {Array<Object>}
 */
export function getAllLevels() {
  return activeLevels;
}

/**
 * Returns level data by 1-based index.
 * Version 1.0 (Levels 1–1,000): Returns static verified level data.
 * Future Expansions (Levels 1001+): Falls back to procedural generator.
 *
 * @param {number} levelNumber
 * @param {Object} [options={}]
 * @returns {Object} Level configuration
 */
export function getLevelData(levelNumber, options = {}) {
  const lvl = Math.max(1, levelNumber);

  // Version 1.0: Levels 1–1,000 loaded directly from static catalog
  if (lvl <= activeLevels.length) {
    const base = activeLevels[lvl - 1];
    const layout = options.withMultiCell
      ? upgradeLayoutWithMultiCellBlocks(lvl, base.layout)
      : base.layout;
    return {
      ...base,
      layout,
      level: lvl,
      name: base.name.startsWith('Level ') ? base.name : `Level ${lvl}: ${base.name}`,
      rewardCoins: base.rewardCoins || rewardSystem.getLevelReward(lvl, { blockCount: base.layout.length }),
    };
  }

  // Future expansion fallback (Levels 1001+)
  const endless = generateEndlessLevel(lvl, options);
  return options.withMultiCell
    ? { ...endless, layout: upgradeLayoutWithMultiCellBlocks(lvl, endless.layout) }
    : endless;
}
