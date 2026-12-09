/**
 * BLOCKWAY — 3D Asset Loader System
 * Handles asynchronous loading and caching of Blender-exported .glb models.
 */

import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Singleton instance of GLTFLoader
export const gltfLoader = new GLTFLoader();

let cachedArrowBlockTemplate = null;
let cachedAllBlockTemplates = null;

export const BLOCK_MODEL_URLS = {
  '1x1x1': '/models/blockway_arrow_block.glb',
  '2x1x1': '/models/block_2x1x1.glb',
  '2x2x1': '/models/block_2x2x1.glb',
  '3x2x1': '/models/block_3x2x1.glb',
};

/**
 * Loads a GLTF / GLB model asynchronously.
 * @param {string} url - Path to the .glb model asset (e.g., '/models/blockway_arrow_block.glb')
 * @param {function} [onProgress] - Optional progress callback function
 * @returns {Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTF>}
 */
export function loadGLB(url, onProgress) {
  return new Promise((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => {
        console.log(`[AssetLoader] Successfully loaded 3D model: ${url}`);
        resolve(gltf);
      },
      (xhr) => {
        if (onProgress && xhr.total > 0) {
          const percent = (xhr.loaded / xhr.total) * 100;
          onProgress(percent);
        }
      },
      (error) => {
        console.error(`[AssetLoader] Failed to load model at: ${url}`, error);
        reject(error);
      }
    );
  });
}

/**
 * Loads the finalized Blender ArrowBlock model template once and caches it.
 * @returns {Promise<import('three').Group>}
 */
export async function loadArrowBlockTemplate() {
  if (!cachedArrowBlockTemplate) {
    const gltf = await loadGLB(BLOCK_MODEL_URLS['1x1x1']);
    cachedArrowBlockTemplate = gltf.scene;
  }
  return cachedArrowBlockTemplate;
}

/**
 * Loads all 4 BLOCKWAY block templates (1x1x1, 2x1x1, 2x2x1, 3x2x1) once and caches them.
 * @returns {Promise<Record<string, import('three').Group>>}
 */
export async function loadAllBlockTemplates() {
  if (!cachedAllBlockTemplates) {
    const entries = await Promise.all(
      Object.entries(BLOCK_MODEL_URLS).map(async ([sizeType, url]) => {
        const gltf = await loadGLB(url);
        return [sizeType, gltf.scene];
      })
    );
    cachedAllBlockTemplates = Object.fromEntries(entries);
    if (!cachedArrowBlockTemplate && cachedAllBlockTemplates['1x1x1']) {
      cachedArrowBlockTemplate = cachedAllBlockTemplates['1x1x1'];
    }
  }
  return cachedAllBlockTemplates;
}
