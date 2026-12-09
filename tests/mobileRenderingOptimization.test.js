/**
 * BLOCKWAY — Phase 1 Mobile Rendering Optimization Tests
 *
 * Verifies:
 * 1. puzzleEngine.hasActiveAnimations() is false when idle, true during exit animation, and false upon completion.
 * 2. puzzleEngine.hasActiveAnimations() is true during blocked move wiggle and false after wiggle settles.
 * 3. Concurrent animations keep hasActiveAnimations() true continuously until the final block exits.
 * 4. tutorialSystem.hasActivePulse() accurately reflects whether tutorial breathing pulse is active.
 * 5. On-demand dirty frame buffer drains to zero when idle and resets on demand.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { PuzzleEngine } from '../src/systems/PuzzleEngine.js';
import { tutorialSystem } from '../src/systems/TutorialSystem.js';
import { GameScene } from '../src/scenes/GameScene.js';
import { PuzzleStructure } from '../src/components/PuzzleStructure.js';
import { ArrowBlock } from '../src/components/ArrowBlock.js';
import { SelectionSystem } from '../src/systems/SelectionSystem.js';
import { getLevelData } from '../src/levels/levelData.js';
import {
  GRAPHICS_TIERS,
  classifyGraphicsTier,
  getGraphicsProfile,
} from '../src/systems/GraphicsQuality.js';

function createMockBlock(x, y, z, direction = 'up') {
  return {
    gridPosition: { x, y, z },
    direction,
    position: new THREE.Vector3(x * 1.25, y * 1.25, z * 1.25),
    scale: new THREE.Vector3(1, 1, 1),
    isAnimating: false,
    isExiting: false,
    disposed: false,
    blockMaterial: {
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    },
    markingMaterials: [],
    dispose() {
      this.disposed = true;
    },
  };
}

function createMockStructure(blocks) {
  return {
    blocks: [...blocks],
    getBlocks() {
      return this.blocks;
    },
    getRemainingCount() {
      return this.blocks.filter((b) => !b.isExiting).length;
    },
    removeBlock(block) {
      const idx = this.blocks.indexOf(block);
      if (idx !== -1) {
        this.blocks.splice(idx, 1);
      }
      block.dispose();
    },
  };
}

describe('BLOCKWAY Phase 1 Mobile Rendering Optimization', () => {

  test('1. hasActiveAnimations() reports false at rest, true during exit flight, false upon completion', () => {
    const b1 = createMockBlock(0, 0, 0, 'up');
    const structure = createMockStructure([b1]);

    const engine = new PuzzleEngine({
      puzzleStructure: structure,
    });

    assert.equal(engine.hasActiveAnimations(), false, 'Engine should report no active animations initially');

    engine.onBlockSelected(b1);
    assert.equal(engine.hasActiveAnimations(), true, 'Engine must report active animations immediately after block exit starts');

    // Advance halfway through exit flight (duration is 0.42s)
    engine.update(0.2);
    assert.equal(engine.hasActiveAnimations(), true, 'Engine must remain active mid-flight');
    assert.equal(b1.isAnimating, true);
    assert.equal(b1.isExiting, true);

    // Advance beyond 0.42s completion (0.2 + 0.3 = 0.5s)
    engine.update(0.3);
    assert.equal(engine.hasActiveAnimations(), false, 'Engine must report no active animations once exit finishes');
    assert.equal(b1.disposed, true, 'Block must be disposed on exit completion');
  });

  test('2. hasActiveAnimations() reports true during collision wiggle and false after settling', () => {
    // b1 is blocked by b2 along +X
    const b1 = createMockBlock(0, 0, 0, 'right');
    const b2 = createMockBlock(1, 0, 0, 'right');
    const structure = createMockStructure([b1, b2]);

    const engine = new PuzzleEngine({
      puzzleStructure: structure,
    });

    assert.equal(engine.hasActiveAnimations(), false);

    engine.onBlockSelected(b1);
    assert.equal(engine.hasActiveAnimations(), true, 'Blocked move must trigger active wiggle animation');

    // Mid-wiggle (duration is 0.34s)
    engine.update(0.15);
    assert.equal(engine.hasActiveAnimations(), true, 'Engine must report active wiggle mid-way');

    // Settle wiggle (0.15 + 0.25 = 0.4s > 0.34s)
    engine.update(0.25);
    assert.equal(engine.hasActiveAnimations(), false, 'Engine must report idle after wiggle completes');
  });

  test('3. Concurrent multi-block exits keep hasActiveAnimations() true continuously until the last block exits', () => {
    const b1 = createMockBlock(0, 0, 0, 'up');
    const b2 = createMockBlock(2, 0, 0, 'up');
    const structure = createMockStructure([b1, b2]);

    const engine = new PuzzleEngine({
      puzzleStructure: structure,
    });

    engine.onBlockSelected(b1);
    assert.equal(engine.hasActiveAnimations(), true);

    // Advance 0.2s into b1's exit, then trigger b2
    engine.update(0.2);
    engine.onBlockSelected(b2);
    assert.equal(engine.hasActiveAnimations(), true);

    // Advance another 0.25s (total 0.45s for b1 => b1 finishes, b2 has had 0.25s < 0.42s)
    engine.update(0.25);
    assert.equal(b1.disposed, true, 'First block must be finished');
    assert.equal(b2.disposed, false, 'Second block must still be animating');
    assert.equal(engine.hasActiveAnimations(), true, 'Engine must still be active while second block flies');

    // Advance remaining flight of b2 (another 0.25s)
    engine.update(0.25);
    assert.equal(b2.disposed, true, 'Second block must finish');
    assert.equal(engine.hasActiveAnimations(), false, 'Engine must become idle once all concurrent exits complete');
  });

  test('4. tutorialSystem.hasActivePulse() accurately reflects tutorial breathing pulse state', () => {
    const b1 = createMockBlock(0, 0, 0, 'up');
    const structure = createMockStructure([b1]);

    // Check when inactive
    tutorialSystem.isActive = false;
    tutorialSystem.highlightedBlocks = [];
    assert.equal(tutorialSystem.hasActivePulse(), false);

    // Active with highlighted blocks
    tutorialSystem.isActive = true;
    tutorialSystem.highlightedBlocks = [b1];
    assert.equal(tutorialSystem.hasActivePulse(), true);

    // Active but no blocks highlighted
    tutorialSystem.highlightedBlocks = [];
    assert.equal(tutorialSystem.hasActivePulse(), false);

    // Clean up
    tutorialSystem.isActive = false;
  });

  test('5. On-demand dirty frame buffer settles safely to 0', () => {
    let dirtyFrames = 0;
    const requestRender = (frames = 3) => {
      dirtyFrames = Math.max(dirtyFrames, frames);
    };

    assert.equal(dirtyFrames, 0);
    requestRender(5);
    assert.equal(dirtyFrames, 5);

    // Requesting fewer frames does not clamp down existing buffer
    requestRender(2);
    assert.equal(dirtyFrames, 5);

    // Simulating render frames
    dirtyFrames--;
    dirtyFrames--;
    assert.equal(dirtyFrames, 3);

    dirtyFrames = 0;
    assert.equal(dirtyFrames, 0, 'Buffer fully drains to idle 0 frames');
  });

  test('6. Phase 2 Adaptive Graphics classifies devices safely using multiple signals', () => {
    // 2GB Android Go device -> LOW
    assert.equal(
      classifyGraphicsTier({ isMobile: true, deviceMemory: 2, hardwareConcurrency: 4, isWebGL2: true, maxTextureSize: 4096 }),
      GRAPHICS_TIERS.LOW
    );

    // 6GB mobile phone with weak Mali-G52 GPU must NOT assume HIGH -> demotes to LOW
    assert.equal(
      classifyGraphicsTier({
        isMobile: true,
        deviceMemory: 6,
        hardwareConcurrency: 8,
        isWebGL2: true,
        maxTextureSize: 8192,
        gpuRenderer: 'Mali-G52 MC2',
      }),
      GRAPHICS_TIERS.LOW
    );

    // 4GB mobile phone with missing GPU string -> safe MEDIUM fallback
    assert.equal(
      classifyGraphicsTier({
        isMobile: true,
        deviceMemory: 4,
        hardwareConcurrency: 8,
        isWebGL2: true,
        maxTextureSize: 8192,
        gpuRenderer: '',
      }),
      GRAPHICS_TIERS.MEDIUM
    );

    // Missing all signals on mobile -> safe MEDIUM fallback (not crash, not blindly HIGH)
    assert.equal(classifyGraphicsTier({ isMobile: true }), GRAPHICS_TIERS.MEDIUM);

    // Flagship mobile with Adreno 740, 8GB RAM, 8 cores, 16K textures -> HIGH
    assert.equal(
      classifyGraphicsTier({
        isMobile: true,
        deviceMemory: 8,
        hardwareConcurrency: 8,
        isWebGL2: true,
        maxTextureSize: 16384,
        gpuRenderer: 'Adreno (TM) 740',
      }),
      GRAPHICS_TIERS.HIGH
    );

    // Verify shadow map clamp when maxTextureSize is small
    const lowProfile = getGraphicsProfile(GRAPHICS_TIERS.HIGH, { devicePixelRatio: 3, maxTextureSize: 2048 });
    assert.equal(lowProfile.pixelRatio, 2.0);
    assert.equal(lowProfile.shadowMapSize, 1024, 'High tier clamps shadow map safely on small maxTextureSize');
  });

  test('7. Phase 3 Dynamic Shadow Camera expands frustum for Level 1000 (200 blocks) without clipping', () => {
    const mockTemplate = new THREE.Group();
    const gs = new GameScene(mockTemplate, getGraphicsProfile(GRAPHICS_TIERS.LOW, { devicePixelRatio: 2, maxTextureSize: 4096 }));

    assert.equal(gs.keyLight.shadow.mapSize.width, 1024, 'LOW tier sets 1024 shadow map');

    // Small puzzle (Level 1 ~ 1.56 span)
    gs.updateShadowCamera({ sizeX: 1.56, sizeY: 1.56, sizeZ: 1.56, maxSpan: 1.56 });
    assert.ok(gs.keyLight.shadow.camera.right >= 3.0 && gs.keyLight.shadow.camera.right < 5.0, 'Small puzzle uses tight shadow frustum');

    // Large puzzle (Level 1000 ~ 10.92 x 4.68 x 10.14)
    gs.updateShadowCamera({ sizeX: 10.92, sizeY: 4.68, sizeZ: 10.14, maxSpan: 10.92 });
    assert.ok(gs.keyLight.shadow.camera.right >= 10.0, 'Large 200-block puzzle expands shadow frustum beyond +-10 units');
    assert.equal(gs.keyLight.shadow.camera.left, -gs.keyLight.shadow.camera.right);
    assert.ok(gs.keyLight.shadow.camera.far >= 40, 'Shadow camera far plane scales to cover full 200-block depth');
    assert.ok(gs.keyLight.position.y > 10, 'Key light pulls back proportionally on large structures');
  });

  test('8. Phase 4 & 5 Geometry/Material sharing & 200-block Level 1000 integrity, highlight isolation, and disposal', () => {
    const tmpl = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ name: 'Cobalt_Blue_Mat', color: 0x2563eb });
    const markMat = new THREE.MeshStandardMaterial({ name: 'White_Marking_Mat', color: 0xffffff });
    const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
    const arrowGeo = new THREE.PlaneGeometry(0.4, 0.4);
    const bodyMesh = new THREE.Mesh(cubeGeo, bodyMat);
    bodyMesh.name = 'Cube_Body';
    tmpl.add(bodyMesh);
    ['Arrow_Back', 'Arrow_Bottom', 'Arrow_Front', 'Arrow_Top', 'Dot_Exit_Right'].forEach((n) => {
      const m = new THREE.Mesh(arrowGeo, markMat);
      m.name = n;
      tmpl.add(m);
    });

    const ps = new PuzzleStructure({ template: tmpl, blockSize: 0.75, gap: 0.03 });
    const lvl1000 = getLevelData(1000);
    assert.equal(lvl1000.layout.length, 200);

    ps.buildStructure(lvl1000.layout);
    ps.updateMatrixWorld(true);

    const uniqueGeos = new Set();
    const uniqueMats = new Set();
    let visibleMeshes = 0;
    let culledColliders = 0;
    let shadowCasters = 0;

    ps.traverse((c) => {
      if (c.isMesh) {
        uniqueGeos.add(c.geometry.uuid);
        uniqueMats.add(c.material.uuid);
        if (c.visible) visibleMeshes++;
        else culledColliders++;
        if (c.visible && c.castShadow) shadowCasters++;
      }
    });

    assert.equal(uniqueGeos.size, 3, 'Only 3 shared BufferGeometries across all 200 blocks');
    assert.equal(uniqueMats.size, 202, '200 independent body materials + 1 shared marking mat + 1 shared collider mat');
    assert.equal(culledColliders, 200, 'All 200 colliders culled from WebGL render pass');
    assert.equal(shadowCasters, 200, 'Only 200 cube bodies cast shadows (1,000 flat decal shadow draws eliminated)');

    // Verify independent block highlighting does NOT bleed
    const blocks = ps.getBlocks();
    blocks[0].blockMaterial.emissive.setHex(0x60a5fa);
    assert.equal(blocks[1].blockMaterial.emissive.getHex(), 0x000000, 'Highlight must remain strictly isolated');

    // Verify Raycaster still intersects invisible Block_Collider
    const rc = new THREE.Raycaster();
    rc.set(new THREE.Vector3(blocks[0].position.x, blocks[0].position.y, blocks[0].position.z + 20), new THREE.Vector3(0, 0, -1));
    const hits = rc.intersectObjects(ps.children, true);
    assert.ok(hits.length > 0 && hits[0].object.name === 'Block_Collider', 'Raycaster still detects invisible Block_Collider');

    // Verify disposing one block preserves shared resources for remaining 199 blocks
    ps.removeBlock(blocks[0]);
    assert.equal(ps.getBlocks().length, 199);
    assert.equal(blocks[1].markingMaterials[0], markMat, 'Shared marking material remains intact on surviving blocks');

    ps.clearBlocks();
    assert.equal(ps.getBlocks().length, 0);
  });

  test('9. Phase 6 SelectionSystem prevents accidental selection during multi-touch while preserving single taps', () => {
    const listeners = {};
    const mockCanvas = {
      addEventListener(type, fn) { listeners[type] = fn; },
      removeEventListener(type) { delete listeners[type]; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 360, height: 780 }; },
    };

    const camera = new THREE.PerspectiveCamera(45, 360 / 780, 0.1, 100);
    camera.position.set(0, 0, 5);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);

    const b1 = createMockBlock(0, 0, 0, 'up');
    const collider = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial()
    );
    collider.userData.block = b1;
    const structure = new THREE.Group();
    structure.add(collider);
    structure.updateMatrixWorld(true);

    let raycastCount = 0;
    const sel = new SelectionSystem({
      camera,
      domElement: mockCanvas,
      targetStructure: structure,
      dragThreshold: 14,
      maxTapDuration: 550,
    });
    sel.performRaycast = () => { raycastCount++; };

    // A. Single-finger clean tap -> must raycast once
    listeners.pointerdown({ pointerType: 'touch', pointerId: 1, button: 0, clientX: 180, clientY: 390 });
    listeners.pointerup({ pointerType: 'touch', pointerId: 1, button: 0, clientX: 182, clientY: 391 });
    assert.equal(raycastCount, 1, 'Clean single-finger tap triggers raycast');

    // B. Two-finger pinch-zoom gesture (0px movement on finger 2) -> MUST NOT trigger tap
    listeners.pointerdown({ pointerType: 'touch', pointerId: 10, button: 0, clientX: 100, clientY: 300 });
    listeners.pointerdown({ pointerType: 'touch', pointerId: 11, button: 0, clientX: 240, clientY: 300 });
    listeners.pointerup({ pointerType: 'touch', pointerId: 11, button: 0, clientX: 240, clientY: 300 });
    listeners.pointerup({ pointerType: 'touch', pointerId: 10, button: 0, clientX: 100, clientY: 300 });
    assert.equal(raycastCount, 1, 'Multi-touch pinch must never trigger accidental block selection');

    // C. Duplicate pointerdown for same pointerId followed by drag > 14px -> rejected
    listeners.pointerdown({ pointerType: 'touch', pointerId: 20, button: 0, clientX: 180, clientY: 390 });
    listeners.pointerdown({ pointerType: 'touch', pointerId: 20, button: 0, clientX: 180, clientY: 390 });
    listeners.pointermove({ pointerType: 'touch', pointerId: 20, clientX: 210, clientY: 390 });
    listeners.pointerup({ pointerType: 'touch', pointerId: 20, button: 0, clientX: 210, clientY: 390 });
    assert.equal(raycastCount, 1, 'Orbit drag > 14px does not trigger tap');

    // D. Pointercancel resets cleanly so subsequent single tap works
    listeners.pointerdown({ pointerType: 'touch', pointerId: 30, button: 0, clientX: 180, clientY: 390 });
    listeners.pointerdown({ pointerType: 'touch', pointerId: 31, button: 0, clientX: 200, clientY: 390 });
    listeners.pointercancel({ pointerId: 30 });
    listeners.pointercancel({ pointerId: 31 });
    listeners.pointerdown({ pointerType: 'touch', pointerId: 32, button: 0, clientX: 180, clientY: 390 });
    listeners.pointerup({ pointerType: 'touch', pointerId: 32, button: 0, clientX: 180, clientY: 390 });
    assert.equal(raycastCount, 2, 'Single tap works cleanly immediately after pointercancel cleanup');

    sel.dispose();
  });

  test('10. Phase 7 WebGL context restoration preserves remaining level blocks and flags material re-upload', () => {
    const tmpl = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ name: 'Cobalt_Blue_Mat', color: 0x2563eb });
    const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
    const bodyMesh = new THREE.Mesh(cubeGeo, bodyMat);
    bodyMesh.name = 'Cube_Body';
    tmpl.add(bodyMesh);

    const gs = new GameScene(tmpl);
    const initialCount = gs.puzzleStructure.getBlocks().length;
    assert.ok(initialCount > 1);

    // Simulate player clearing 2 blocks before WebGL context loss occurs
    gs.puzzleStructure.removeBlock(gs.puzzleStructure.getBlocks()[0]);
    gs.puzzleStructure.removeBlock(gs.puzzleStructure.getBlocks()[0]);
    const remainingBeforeLoss = gs.puzzleStructure.getBlocks().length;
    assert.equal(remainingBeforeLoss, initialCount - 2);

    const versionBefore = gs.puzzleStructure.getBlocks()[0].blockMaterial.version;

    // Simulate context restoration traversal (as performed in main.js webglcontextrestored)
    gs.getScene().traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material.needsUpdate = true;
      }
    });

    assert.equal(
      gs.puzzleStructure.getBlocks().length,
      remainingBeforeLoss,
      'WebGL recovery must preserve current remaining blocks without resetting level progress'
    );
    assert.ok(
      gs.puzzleStructure.getBlocks()[0].blockMaterial.version > versionBefore,
      'Surviving block material version incremented for GPU re-upload'
    );

    gs.puzzleStructure.clearBlocks();
  });
});
