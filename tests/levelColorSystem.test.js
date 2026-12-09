import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { ArrowBlock } from '../src/components/ArrowBlock.js';
import { PuzzleStructure } from '../src/components/PuzzleStructure.js';
import { getLevelData } from '../src/levels/levelData.js';
import { STORE_SKINS, storeSystem } from '../src/systems/StoreSystem.js';

function createMockBlockTemplate(sizeType) {
  const group = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  const bodyMat = new THREE.MeshStandardMaterial({
    name: 'Cobalt_Blue_Mat',
    color: 0x2563eb,
    metalness: 0.0,
    roughness: 0.4,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.name = sizeType === '1x1x1' ? 'Cube' : 'Cube_Body_Mesh';

  const arrowGeo = new THREE.BoxGeometry(0.4, 0.01, 0.4);
  const arrowMat = new THREE.MeshStandardMaterial({
    name: 'White_Marking_Mat',
    color: 0xffffff,
    metalness: 0.0,
    roughness: 0.35,
  });
  const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
  arrowMesh.name = sizeType === '1x1x1' ? 'Arrow_Top' : 'Arrow_Top_Mesh';

  group.add(bodyMesh);
  group.add(arrowMesh);
  return group;
}

function setupMockTemplates() {
  ArrowBlock.setTemplates({
    '1x1x1': createMockBlockTemplate('1x1x1'),
    '2x1x1': createMockBlockTemplate('2x1x1'),
    '2x2x1': createMockBlockTemplate('2x2x1'),
    '3x2x1': createMockBlockTemplate('3x2x1'),
  });
}

test('BLOCKWAY Level-Wise Block Color System', async (t) => {
  setupMockTemplates();

  await t.test('1. Level 1 uses Cobalt Blue (#2563EB) and levels map deterministically', () => {
    const l1 = getLevelData(1);
    const l2 = getLevelData(2);
    const l3 = getLevelData(3);
    const l4 = getLevelData(4);
    const l5 = getLevelData(5);
    const l1001 = getLevelData(1001);

    assert.equal(l1.color, 0x2563eb);
    assert.equal(l1.colorHex, '#2563EB');

    const firstFiveColors = new Set([l1.color, l2.color, l3.color, l4.color, l5.color]);
    assert.equal(firstFiveColors.size, 5, 'Levels 1-5 should have distinct colors');

    // Deterministic on refresh/restart
    assert.equal(getLevelData(2).color, l2.color);
    assert.equal(getLevelData(120).color, getLevelData(120).color);
    assert.equal(typeof l1001.color, 'number');
    assert.equal(getLevelData(1001).color, l1001.color);
  });

  await t.test('2. All four block sizes match every Store skin color & level default fallback', () => {
    const l2 = getLevelData(2); // Emerald Green 0x059669

    const structure = new PuzzleStructure({
      color: l2.color,
      layout: [
        { x: 0, y: 0, z: 0, direction: 'right', sizeType: '1x1x1' },
        { x: 2, y: 0, z: 0, direction: 'right', sizeType: '2x1x1' },
        { x: 0, y: 0, z: 2, direction: 'right', sizeType: '2x2x1' },
        { x: 3, y: 0, z: 2, direction: 'right', sizeType: '3x2x1' },
      ],
    });

    // When no Store skin override (null), blocks use level default color + white arrows
    structure.applySkin(null, l2.color);
    for (const block of structure.getBlocks()) {
      assert.equal(block.blockMaterial.color.getHex(), l2.color);
      assert.ok(block.markingMaterials.length > 0);
      for (const markMat of block.markingMaterials) {
        assert.equal(markMat.color.getHex(), 0xffffff);
      }
    }

    // Every single non-featured Store skin (including Cobalt Blue) must apply its exact blockColor & arrowColor
    for (const skin of STORE_SKINS.filter((s) => !s.isFeatured)) {
      structure.applySkin(skin, l2.color);
      for (const block of structure.getBlocks()) {
        assert.equal(
          block.blockMaterial.color.getHex(),
          skin.blockColor,
          `${skin.id} should render exact blockColor`
        );
        for (const markMat of block.markingMaterials) {
          assert.equal(
            markMat.color.getHex(),
            skin.arrowColor,
            `${skin.id} should render exact arrowColor`
          );
        }
      }
    }

    structure.dispose();
  });

  await t.test('3. Store skin priority rule & Undo (restoreBlock) preserve expected colors', () => {
    const l3 = getLevelData(3); // 0xea580c
    const classicSkin = STORE_SKINS.find((s) => s.id === 'classic');
    const rubySkin = STORE_SKINS.find((s) => s.id === 'ruby');

    const structure = new PuzzleStructure({
      color: l3.color,
      layout: [
        { x: 0, y: 0, z: 0, direction: 'right', sizeType: '2x1x1' },
        { x: 0, y: 1, z: 0, direction: 'up', sizeType: '1x1x1' },
      ],
    });

    // Equipped Store skin overrides level color
    structure.applySkin(rubySkin, l3.color);
    for (const b of structure.getBlocks()) {
      assert.equal(b.blockMaterial.color.getHex(), rubySkin.blockColor);
      assert.equal(b.blockMaterial.metalness, rubySkin.metalness);
    }

    // Undo restores block with active Store skin preserved
    const removed = structure.getBlocks()[1];
    structure.removeBlock(removed);
    const restoredWithSkin = structure.restoreBlock({ x: 0, y: 1, z: 0, direction: 'up', sizeType: '1x1x1' });
    assert.ok(restoredWithSkin);
    assert.equal(restoredWithSkin.blockMaterial.color.getHex(), rubySkin.blockColor);
    assert.equal(restoredWithSkin.blockMaterial.metalness, rubySkin.metalness);

    // Switching back to Cobalt Blue renders exact Cobalt Blue (0x2563eb)
    structure.applySkin(classicSkin, l3.color);
    for (const b of structure.getBlocks()) {
      assert.equal(b.blockMaterial.color.getHex(), 0x2563eb);
    }

    structure.dispose();
  });

  await t.test('4. Featured CLASSIC STUDIO cycles Blue + synced colors & uses 2-Ad-only sync for 3rd+ colors', () => {
    storeSystem.reset();
    const featured = STORE_SKINS.find((s) => s.id === 'classic_studio');
    assert.ok(featured);
    assert.equal(featured.isFeatured, true);
    assert.equal(featured.adDiscountEligible, true);
    assert.equal(storeSystem.getRequiredAds(featured), 2);

    // 1. Player buys 2nd color (frost), then buys classic_studio (with coins or 2 ads + coins)
    let coins = 50000;
    const spend = (c) => {
      if (coins < c) return false;
      coins -= c;
      return true;
    };
    assert.equal(storeSystem.buyOrEquipSkin('frost', coins, spend).ok, true);
    assert.equal(storeSystem.buyOrEquipSkin('classic_studio', coins, spend).ok, true);
    assert.equal(storeSystem.needsClassicStudioSync(), false);

    // Cycles Blue -> frost -> Blue
    assert.equal(storeSystem.getEffectiveSkinForLevel(1).blockColor, 0x2563eb);
    assert.equal(storeSystem.getEffectiveSkinForLevel(2).id, 'frost');
    assert.equal(storeSystem.getEffectiveSkinForLevel(3).blockColor, 0x2563eb);

    // 2. Player buys 3rd color (jade) -> triggers 2-Ads-only sync (0 coins)
    assert.equal(storeSystem.buyOrEquipSkin('jade', coins, spend).ok, true);
    assert.equal(storeSystem.needsClassicStudioSync(), true);

    const coinsBeforeSync = coins;
    const ad1 = storeSystem.watchAdForClassicStudioSync();
    assert.equal(ad1.ok, true);
    assert.equal(ad1.synced, false);
    assert.equal(ad1.watched, 1);

    const ad2 = storeSystem.watchAdForClassicStudioSync();
    assert.equal(ad2.ok, true);
    assert.equal(ad2.synced, true);
    assert.equal(coins, coinsBeforeSync, 'No coins charged to add 3rd+ color to Classic Studio');
    assert.equal(storeSystem.needsClassicStudioSync(), false);

    storeSystem.equippedSkin = 'classic_studio';
    assert.equal(storeSystem.getEffectiveSkinForLevel(1).blockColor, 0x2563eb); // Blue
    assert.equal(storeSystem.getEffectiveSkinForLevel(2).id, 'frost');       // 2nd color
    assert.equal(storeSystem.getEffectiveSkinForLevel(3).id, 'jade');        // 3rd color
    assert.equal(storeSystem.getEffectiveSkinForLevel(4).blockColor, 0x2563eb); // Repeats
  });
});
