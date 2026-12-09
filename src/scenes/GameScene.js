/**
 * BLOCKWAY — GameScene
 * Encapsulates the 3D scene, studio lighting, Day Mode environment,
 * and the floating 3D PuzzleStructure.
 * (Platform/base plate removed to allow unobstructed 360-degree freedom in all directions).
 */

import * as THREE from 'three';
import { PuzzleStructure } from '../components/PuzzleStructure.js';

export class GameScene {
  constructor(modelTemplate = null, graphicsProfile = null) {
    this.scene = new THREE.Scene();
    this.modelTemplate = modelTemplate;
    this.graphicsProfile = graphicsProfile;
    this.puzzleStructure = null;
    this.groundShadow = null;
    this.keyLight = null;

    this.initBackground();
    this.initLighting();
    this.initGroundShadow();
    this.initPuzzleStructure();
  }

  /**
   * Initializes clean Day Mode background matching DESIGN_GUIDE.md
   */
  initBackground() {
    // Transparent scene background so #game-frame CSS linear gradient shines behind 3D blocks
    this.scene.background = null;

    // Subtle atmospheric distance fog matched to studio sky mid-tone
    this.scene.fog = new THREE.Fog(0xe2ecfa, 20, 48);
  }

  /**
   * Sets up studio lighting with soft shadows
   */
  initLighting() {
    // 1. Soft Ambient Light (diffuse illumination)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
    this.scene.add(ambientLight);

    // 2. Primary Directional Key Light (elevated studio sun casting soft shadows)
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(5, 10, 6);
    keyLight.castShadow = this.graphicsProfile ? this.graphicsProfile.shadowsEnabled : true;

    // Configure adaptive shadow map parameters
    const shadowSize = this.graphicsProfile?.shadowMapSize || 1024;
    const shadowRadius = this.graphicsProfile?.shadowRadius ?? 2;
    keyLight.shadow.mapSize.width = shadowSize;
    keyLight.shadow.mapSize.height = shadowSize;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 25;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = shadowRadius;
    this.keyLight = keyLight;
    this.scene.add(keyLight);

    // 3. Subtle Cool Fill Light (balances shadows and enhances 3D bevels)
    const fillLight = new THREE.DirectionalLight(0xe0e7ff, 0.4);
    fillLight.position.set(-5, 4, -4);
    this.scene.add(fillLight);
  }

  /**
   * Transparent ground shadow receiver plane
   * Catches soft contact shadows beneath floating blocks without any visible mesh/plate
   */
  initGroundShadow() {
    const groundGeo = new THREE.PlaneGeometry(30, 30);
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.11 });
    this.groundShadow = new THREE.Mesh(groundGeo, groundMat);
    this.groundShadow.rotation.x = -Math.PI / 2;
    this.groundShadow.position.y = -0.55; // Floats slightly beneath the bottom of the blocks
    this.groundShadow.receiveShadow = true;

    this.scene.add(this.groundShadow);
  }

  /**
   * Adjusts the height of the contact shadow plane beneath the lowest block
   * @param {number} y
   */
  updateGroundShadow(y) {
    if (this.groundShadow) {
      this.groundShadow.position.y = y;
    }
  }

  /**
   * Dynamically adjusts the directional key light shadow frustum and distance
   * based on actual puzzle dimensions so shadows neither clip on 200-block levels
   * nor lose sharpness on compact early levels.
   * @param {{ sizeX?: number, sizeY?: number, sizeZ?: number, maxSpan?: number }} bounds
   */
  updateShadowCamera(bounds = {}) {
    if (!this.keyLight || !this.keyLight.shadow) return;

    const sx = bounds.sizeX || 2.5;
    const sy = bounds.sizeY || 2.5;
    const sz = bounds.sizeZ || 2.5;
    const diag = Math.hypot(sx, sy, sz);

    // Extra margin accounts for angled light projection onto ground shadow plane
    const halfRadius = Math.max(3.2, diag * 0.58 + 1.5);
    const lightScale = Math.max(1.0, halfRadius / 6.0);

    this.keyLight.position.set(5 * lightScale, 10 * lightScale, 6 * lightScale);

    const shadowCam = this.keyLight.shadow.camera;
    shadowCam.left = -halfRadius;
    shadowCam.right = halfRadius;
    shadowCam.top = halfRadius;
    shadowCam.bottom = -halfRadius;
    shadowCam.near = 0.5;
    shadowCam.far = Math.max(25, 13 * lightScale + halfRadius * 2.2);
    shadowCam.updateProjectionMatrix();

    this.keyLight.shadow.needsUpdate = true;
  }

  /**
   * Initializes the 3x3x1 PuzzleStructure centered at world origin (0, 0, 0)
   */
  initPuzzleStructure() {
    this.puzzleStructure = new PuzzleStructure({
      blockSize: 0.75,
      gap: 0.03,
      color: 0x2563eb, // Level 1 Cobalt Blue
      template: this.modelTemplate,
    });

    // Centered directly at world origin with complete 360-degree exit clearance
    this.puzzleStructure.position.set(0, 0, 0);

    this.scene.add(this.puzzleStructure);
  }

  /**
   * Frame update hook
   * @param {number} delta - Frame delta time in seconds
   */
  update(delta) {
    // Puzzle structure remains stable in world space; player inspects via OrbitControls
  }

  /**
   * Returns the underlying Three.js scene instance
   */
  getScene() {
    return this.scene;
  }
}
