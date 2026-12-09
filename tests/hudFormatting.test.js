/**
 * BLOCKWAY — Top HUD Layout, Formatting & Responsive CSS Verification Tests
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function formatHudLevelLabel(name, levelNumber) {
  const lvlNum = levelNumber || 1;
  let rawTitle = name ? String(name) : '';
  rawTitle = rawTitle
    .replace(/^Level\s+\d+\s*:\s*/i, '')
    .replace(new RegExp(`\\s+${lvlNum}$`), '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    levelLabel: `LEVEL ${lvlNum}`,
    titleLabel: (rawTitle || `STAGE ${lvlNum}`).toUpperCase(),
  };
}

describe('BLOCKWAY Top HUD Layout & Typography Checks', () => {
  test('1. HTML defines all three HUD sections and five interactive/info elements', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    assert.ok(html.includes('id="game-hud"'));
    assert.ok(html.includes('class="hud-left"'));
    assert.ok(html.includes('id="btn-settings"'));
    assert.ok(html.includes('id="btn-pause"'));
    assert.ok(html.includes('class="hud-center"'));
    assert.ok(html.includes('id="level-display"'));
    assert.ok(html.includes('id="level-number"'));
    assert.ok(html.includes('id="level-subtitle"'));
    assert.ok(html.includes('class="hud-right"'));
    assert.ok(html.includes('id="coin-counter"'));
    assert.ok(html.includes('id="hud-gift-pill"'));
    assert.ok(html.includes('id="gift-status-text"'));
  });

  test('2. CSS implements 3-column non-overlapping grid, safe areas, ellipsis, and narrow mobile breakpoint', () => {
    const css = fs.readFileSync('src/styles/main.css', 'utf8');
    assert.ok(css.includes('grid-template-columns: auto minmax(0, 1fr) auto'));
    assert.ok(css.includes('env(safe-area-inset-top'));
    assert.ok(css.includes('env(safe-area-inset-left'));
    assert.ok(css.includes('env(safe-area-inset-right'));
    assert.ok(css.includes('text-overflow: ellipsis'));
    assert.ok(css.includes('@media (max-width: 359px)'));
    assert.ok(css.includes('tabular-nums'));
  });

  test('3. Level title formatter strips redundant prefixes, underscores, and handles long titles', () => {
    assert.deepEqual(formatHudLevelLabel('Level 1: First Steps', 1), {
      levelLabel: 'LEVEL 1',
      titleLabel: 'FIRST STEPS',
    });

    assert.deepEqual(formatHudLevelLabel('Level 21: interlocking_rings 21', 21), {
      levelLabel: 'LEVEL 21',
      titleLabel: 'INTERLOCKING RINGS',
    });

    const longRes = formatHudLevelLabel('Level 999: Extraordinary Multidimensional Architectural Monolith 999', 999);
    assert.equal(longRes.levelLabel, 'LEVEL 999');
    assert.equal(longRes.titleLabel, 'EXTRAORDINARY MULTIDIMENSIONAL ARCHITECTURAL MONOLITH');
  });
});
