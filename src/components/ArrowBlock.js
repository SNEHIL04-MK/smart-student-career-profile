/**
 * BLOCKWAY — 3D Arrow Block Component
 * Reusable component powered by the finalized Blender 3D model (blockway_arrow_block.glb).
 * Features exact 6-face mapping: 4 arrows, 1 exit dot, 1 blank opposite face.
 */

import * as THREE from 'three';

export const BLOCK_LOCAL_SPANS = {
  '1x1x1': { x: 1, y: 1, z: 1 },
  '2x1x1': { x: 2, y: 1, z: 1 },
  '2x2x1': { x: 2, y: 1, z: 2 },
  '3x2x1': { x: 3, y: 1, z: 2 },
};

/**
 * Computes world-grid span (sx, sy, sz) for a block sizeType oriented along direction.
 * Base GLB exit axis is +X (right).
 */
export function getWorldSpanForDirection(sizeType = '1x1x1', direction = 'right') {
  const local = BLOCK_LOCAL_SPANS[sizeType] || BLOCK_LOCAL_SPANS['1x1x1'];
  const dir = (direction || 'forward').toLowerCase();
  switch (dir) {
    case 'forward':
    case 'backward':
    case 'back':
      return { sx: local.z, sy: local.y, sz: local.x };
    case 'up':
    case 'down':
      return { sx: local.y, sy: local.x, sz: local.z };
    case 'right':
    case 'left':
    default:
      return { sx: local.x, sy: local.y, sz: local.z };
  }
}

export class ArrowBlock extends THREE.Group {
  // Static cached templates loaded once from GLBs
  static defaultTemplate = null;
  static templateMap = {};

  // Phase 4: Shared immutable collider resources (prevents per-block BoxGeometry & Material churn)
  static sharedColliderGeometry = null;
  static sharedColliderMaterial = null;

  static getSharedColliderGeometry() {
    if (!ArrowBlock.sharedColliderGeometry) {
      ArrowBlock.sharedColliderGeometry = new THREE.BoxGeometry(1, 1, 1);
    }
    return ArrowBlock.sharedColliderGeometry;
  }

  static getSharedColliderMaterial() {
    if (!ArrowBlock.sharedColliderMaterial) {
      ArrowBlock.sharedColliderMaterial = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
    }
    return ArrowBlock.sharedColliderMaterial;
  }

  /**
   * Sets the global model template loaded from GLB
   * @param {THREE.Object3D} template
   */
  static setTemplate(template) {
    ArrowBlock.defaultTemplate = template;
    ArrowBlock.templateMap['1x1x1'] = template;
  }

  /**
   * Registers all size templates ('1x1x1', '2x1x1', '2x2x1', '3x2x1')
   * @param {Record<string, THREE.Object3D>} templates
   */
  static setTemplates(templates = {}) {
    ArrowBlock.templateMap = { ...ArrowBlock.templateMap, ...templates };
    if (templates['1x1x1']) {
      ArrowBlock.defaultTemplate = templates['1x1x1'];
    }
  }

  /**
   * @param {Object} options
   * @param {number} [options.size=1.2] - Cube dimension in world units
   * @param {number|string} [options.color=0x2563eb] - Level-wide unified block color (#2563EB)
   * @param {string} [options.direction='forward'] - Exit direction ('forward', 'backward', 'left', 'right')
   * @param {THREE.Object3D} [options.template] - Optional instance template override
   */
  constructor(options = {}) {
    super();

    this.size = options.size || 1.2;
    this.sizeType = BLOCK_LOCAL_SPANS[options.sizeType] ? options.sizeType : '1x1x1';
    this.baseColor = options.color || 0x2563eb;
    this.direction = (options.direction || 'forward').toLowerCase();

    // Grid coordinates for level positioning (min-corner anchor cell)
    this.gridPosition = { x: 0, y: 0, z: 0 };
    this._isHighlighting = false;
    this.isExiting = false;
    this.isAnimating = false;

    // Self-reference on Group for raycasting
    this.userData.block = this;

    // Material references for dynamic highlighting & coloring
    this.blockMaterial = null;
    this.markingMaterials = [];
    this.modelRoot = null;
    this.colliderMesh = null;

    const template =
      options.template ||
      ArrowBlock.templateMap[this.sizeType] ||
      ArrowBlock.defaultTemplate;
    if (!template) {
      throw new Error(
        '[ArrowBlock] Model template missing! Call ArrowBlock.setTemplate() or pass options.template before instantiation.'
      );
    }

    this.initFromModel(template);
    this.applyDirection(this.direction);
  }

  /**
   * Instantiates and configures the Blender GLB model clone and full-cube hit-box
   * @param {THREE.Object3D} template
   */
  initFromModel(template) {
    // 1. Full-cube invisible collision mesh sharing immutable geometry/material.
    // visible=false skips WebGL rendering/transparent draw calls while Mesh.raycast() remains active.
    this.colliderMesh = new THREE.Mesh(
      ArrowBlock.getSharedColliderGeometry(),
      ArrowBlock.getSharedColliderMaterial()
    );
    this.colliderMesh.scale.setScalar(this.size);
    this.colliderMesh.visible = false;
    this.colliderMesh.name = 'Block_Collider';
    this.colliderMesh.userData.block = this;
    this.add(this.colliderMesh);

    // 2. Deep clone the visual Blender GLB model hierarchy (BufferGeometries remain shared)
    this.modelRoot = template.clone(true);
    this.modelRoot.userData.block = this;

    // Normalize base size to world units
    this.modelRoot.scale.setScalar(this.size);

    // Traverse and configure all meshes and materials
    this.modelRoot.traverse((child) => {
      // Ensure all child meshes and groups link directly to this ArrowBlock instance
      child.userData.block = this;

      if (child.isMesh) {
        child.receiveShadow = true;

        if (child.material) {
          // Differentiate between mutable cube body and immutable white arrow/dot markings
          const matName = (child.material.name || '').toLowerCase();
          const meshName = (child.name || '').toLowerCase();

          if (matName.includes('blue') || meshName.includes('cube')) {
            // Clone ONLY the cube body material so highlights & tints stay independent per block
            child.material = child.material.clone();
            child.castShadow = true;
            this.blockMaterial = child.material;
            // Ensure base color matches the requested level color
            this.blockMaterial.color.set(this.baseColor);
          } else {
            // Reuse shared immutable White_Marking_Mat directly without cloning;
            // flat decal markings sit flush on Cube_Body and do not need extra shadow-pass draw calls.
            child.castShadow = false;
            this.markingMaterials.push(child.material);
          }
        }
      }
    });

    this.add(this.modelRoot);
  }

  /**
   * Orients the block so all 4 arrows, the exit dot, and the blank face follow the exit direction
   * The base Blender model has exit direction = RIGHT (+X):
   * - RIGHT (+X): rotY = 0
   * - LEFT (-X): rotY = PI
   * - FORWARD (-Z): rotY = PI/2
   * - BACKWARD (+Z): rotY = -PI/2
   * - UP (+Y): rotZ = PI/2 (dot on top face, side arrows point UP)
   * - DOWN (-Y): rotZ = -PI/2 (dot on bottom face, side arrows point DOWN)
   * @param {string} dir - 'forward', 'backward', 'left', 'right', 'up', 'down'
   */
  applyDirection(dir) {
    this.direction = (dir || 'forward').toLowerCase();

    if (!this.modelRoot) return;

    let rotX = 0;
    let rotY = 0;
    let rotZ = 0;

    switch (this.direction) {
      case 'right':
        rotY = 0;
        break;
      case 'left':
        rotY = Math.PI;
        break;
      case 'forward':
        rotY = Math.PI / 2;
        break;
      case 'backward':
      case 'back':
        rotY = -Math.PI / 2;
        break;
      case 'up':
        rotZ = Math.PI / 2;
        break;
      case 'down':
        rotZ = -Math.PI / 2;
        break;
      default:
        rotY = 0;
    }

    this.modelRoot.rotation.set(rotX, rotY, rotZ);

    if (this.colliderMesh) {
      const { sx, sy, sz } = this.getWorldSpan();
      const gapRatio = 0.04;
      this.colliderMesh.scale.set(
        (sx + (sx - 1) * gapRatio) * this.size,
        (sy + (sy - 1) * gapRatio) * this.size,
        (sz + (sz - 1) * gapRatio) * this.size
      );
    }
  }

  /**
   * Returns world-grid span (sx, sy, sz) for this block's current sizeType and direction.
   */
  getWorldSpan() {
    return getWorldSpanForDirection(this.sizeType, this.direction);
  }

  /**
   * Returns every grid cell { x, y, z } occupied by this block.
   * @returns {Array<{ x: number, y: number, z: number }>}
   */
  getOccupiedCells() {
    const { sx, sy, sz } = this.getWorldSpan();
    const cells = [];
    for (let dx = 0; dx < sx; dx++) {
      for (let dy = 0; dy < sy; dy++) {
        for (let dz = 0; dz < sz; dz++) {
          cells.push({
            x: this.gridPosition.x + dx,
            y: this.gridPosition.y + dy,
            z: this.gridPosition.z + dz,
          });
        }
      }
    }
    return cells;
  }

  /**
   * Updates the block body color (enforces monochromatic level palette)
   * @param {number|string} newColor - Hex color code
   */
  setColor(newColor) {
    this.baseColor = newColor;
    if (this.blockMaterial) {
      this.blockMaterial.color.set(newColor);
    }
  }

  /**
   * Applies a combined Cube + Arrow Store skin safely without mutating shared disposal ownership.
   * @param {Object|null} skinConfig
   * @param {number|string} levelDefaultColor
   */
  applySkin(skinConfig, levelDefaultColor) {
    const bodyColor = skinConfig && skinConfig.blockColor !== null && skinConfig.blockColor !== undefined
      ? skinConfig.blockColor
      : levelDefaultColor;

    if (bodyColor !== undefined && bodyColor !== null) {
      this.baseColor = bodyColor;
      if (this.blockMaterial) {
        this.blockMaterial.color.set(bodyColor);
      }
    }

    if (this.blockMaterial) {
      if (typeof skinConfig?.metalness === 'number') {
        this.blockMaterial.metalness = skinConfig.metalness;
      }
      if (typeof skinConfig?.roughness === 'number') {
        this.blockMaterial.roughness = skinConfig.roughness;
      }
      if (!this._isHighlighting && !this.isAnimating && !this._tutorialHighlight) {
        this.blockMaterial.emissive.setHex(skinConfig?.emissive || 0x000000);
        this.blockMaterial.emissiveIntensity = skinConfig?.emissiveIntensity || 0.0;
      }
    }

    if (Array.isArray(this.markingMaterials)) {
      this.markingMaterials.forEach((mat) => {
        if (!mat) return;
        if (mat.color && typeof mat.color.setHex === 'function') {
          mat.color.setHex(skinConfig?.arrowColor ?? 0xffffff);
        }
        if (mat.emissive && typeof mat.emissive.setHex === 'function') {
          mat.emissive.setHex(skinConfig?.arrowEmissive || 0x000000);
          mat.emissiveIntensity = skinConfig?.arrowEmissiveIntensity || 0.0;
        }
      });
    }
  }

  /**
   * Sets 3D grid coordinate index for level generation
   * @param {number} x
   * @param {number} y
   * @param {number} [z=0]
   */
  setGridPosition(x, y, z = 0) {
    this.gridPosition = { x, y, z };
  }

  /**
   * Toggles tutorial focus highlight on the block body
   * @param {boolean} enabled
   * @param {number} [colorHex=0x38bdf8] - Emissive glow color
   */
  setTutorialHighlight(enabled, colorHex = 0x38bdf8) {
    this._tutorialHighlight = enabled;
    this._tutorialHighlightColor = colorHex;
    if (this.blockMaterial && !this._isHighlighting && !this.isAnimating) {
      if (enabled) {
        this.blockMaterial.emissive.setHex(colorHex);
        this.blockMaterial.emissiveIntensity = 0.45;
      } else {
        this.blockMaterial.emissive.setHex(0x000000);
        this.blockMaterial.emissiveIntensity = 0.0;
      }
    }
  }

  /**
   * Triggers a subtle visual selection feedback without altering base material color
   * @param {number} [duration=220] - Duration in ms
   */
  highlight(duration = 220) {
    if (this._isHighlighting) return;
    this._isHighlighting = true;

    // Emissive pulse: soft light sky-blue / cyan glow (#60A5FA)
    if (this.blockMaterial) {
      this.blockMaterial.emissive.setHex(0x60a5fa);
      this.blockMaterial.emissiveIntensity = 0.55;
    }

    // Subtle tactile scale bump
    this.scale.set(1.04, 1.04, 1.04);

    this._highlightTimer = setTimeout(() => {
      this._highlightTimer = null;
      if (this.blockMaterial) {
        if (this._tutorialHighlight) {
          this.blockMaterial.emissive.setHex(this._tutorialHighlightColor || 0x38bdf8);
          this.blockMaterial.emissiveIntensity = 0.45;
        } else {
          this.blockMaterial.emissive.setHex(0x000000);
          this.blockMaterial.emissiveIntensity = 0.0;
        }
      }
      this.scale.set(1.0, 1.0, 1.0);
      this._isHighlighting = false;
    }, duration);
  }

  /**
   * Clean up per-block WebGL resources when destroying or recycling blocks.
   * Shared collider geometry/material and shared immutable marking materials are preserved.
   */
  dispose() {
    if (this._highlightTimer) {
      clearTimeout(this._highlightTimer);
      this._highlightTimer = null;
    }
    this._isHighlighting = false;
    if (this.colliderMesh) {
      this.remove(this.colliderMesh);
      this.colliderMesh = null;
    }

    if (this.blockMaterial) {
      this.blockMaterial.dispose();
      this.blockMaterial = null;
    }

    // Marking materials are shared across blocks; drop references without disposing
    this.markingMaterials = [];

    if (this.modelRoot) {
      this.remove(this.modelRoot);
      this.modelRoot = null;
    }
  }
}
