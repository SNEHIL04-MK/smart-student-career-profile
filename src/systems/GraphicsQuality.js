/**
 * BLOCKWAY — Adaptive Graphics Quality System (Phase 2)
 *
 * Safely classifies device hardware capabilities using multiple signals
 * (WebGL capabilities, GPU renderer hints, CPU concurrency, deviceMemory,
 * screen dimensions, and reduced-motion preferences) with safe fallbacks.
 *
 * Never relies exclusively on navigator.deviceMemory and never alters
 * puzzle geometry, level data, or gameplay behavior.
 */

import * as THREE from 'three';

export const GRAPHICS_TIERS = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
};

const LOW_END_GPU_PATTERNS = [
  /swiftshader/i,
  /llvmpipe/i,
  /software/i,
  /mali-400/i,
  /mali-450/i,
  /mali-t[678]/i,
  /mali-g31/i,
  /mali-g52/i,
  /powervr\s*(ge8|sgx)/i,
  /adreno\s*(\(tm\))?\s*[34]\d\d/i,
  /adreno\s*(\(tm\))?\s*50\d/i,
  /adreno\s*(\(tm\))?\s*51\d/i,
  /adreno\s*(\(tm\))?\s*610/i,
];

const SOFTWARE_GPU_PATTERNS = [
  /swiftshader/i,
  /llvmpipe/i,
  /microsoft basic render/i,
  /software adapter/i,
];

const HIGH_END_MOBILE_GPU_PATTERNS = [
  /adreno\s*(\(tm\))?\s*6[456789]\d/i,
  /adreno\s*(\(tm\))?\s*[78]\d\d/i,
  /mali-g7[789]/i,
  /mali-g71\d/i,
  /immortalis/i,
  /apple\s*(gpu|a1[4-9]|m[1-9])/i,
  /xclipse/i,
];

/**
 * Gathers available browser and WebGL capability signals safely.
 * Missing properties degrade gracefully to null/undefined.
 * @param {THREE.WebGLRenderer|null} [renderer=null]
 * @returns {Object}
 */
export function gatherHardwareSignals(renderer = null) {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const win = typeof window !== 'undefined' ? window : {};

  const ua = String(nav.userAgent || '');
  const isAndroid = /android/i.test(ua);
  const isIOS = /iphone|ipad|ipod/i.test(ua);
  const isMobileUA = isAndroid || isIOS || /mobile|tablet/i.test(ua);
  const isMobileHint = Boolean(nav.userAgentData && nav.userAgentData.mobile);
  const isMobile = isMobileUA || isMobileHint;

  const deviceMemory =
    typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;

  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency)
      ? nav.hardwareConcurrency
      : null;

  const devicePixelRatio =
    typeof win.devicePixelRatio === 'number' && Number.isFinite(win.devicePixelRatio)
      ? win.devicePixelRatio
      : 1;

  let prefersReducedMotion = false;
  try {
    if (typeof win.matchMedia === 'function') {
      prefersReducedMotion = Boolean(win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  } catch (e) {
    prefersReducedMotion = false;
  }

  let isWebGL2 = true;
  let maxTextureSize = 4096;
  let maxPrecision = 'highp';
  let gpuRenderer = '';

  if (renderer) {
    try {
      const caps = renderer.capabilities || {};
      if (typeof caps.isWebGL2 === 'boolean') {
        isWebGL2 = caps.isWebGL2;
      }
      if (typeof caps.maxTextureSize === 'number' && caps.maxTextureSize > 0) {
        maxTextureSize = caps.maxTextureSize;
      }
      if (typeof caps.precision === 'string') {
        maxPrecision = caps.precision;
      }

      if (typeof renderer.getContext === 'function') {
        const gl = renderer.getContext();
        if (gl) {
          const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
          if (debugInfo) {
            const unmasked = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
            if (typeof unmasked === 'string') {
              gpuRenderer = unmasked;
            }
          }
          if (!gpuRenderer) {
            const fallbackRenderer = gl.getParameter(gl.RENDERER);
            if (typeof fallbackRenderer === 'string') {
              gpuRenderer = fallbackRenderer;
            }
          }
        }
      }
    } catch (e) {
      // Restricted WebGL debug info is common in privacy-hardened browsers; continue safely
    }
  }

  return {
    isMobile,
    isAndroid,
    isIOS,
    deviceMemory,
    hardwareConcurrency,
    devicePixelRatio,
    prefersReducedMotion,
    isWebGL2,
    maxTextureSize,
    maxPrecision,
    gpuRenderer,
  };
}

/**
 * Classifies hardware signals into LOW, MEDIUM, or HIGH graphics tier.
 * Pure function so it can be unit tested deterministically across hardware profiles.
 * @param {Object} signals
 * @returns {'low'|'medium'|'high'}
 */
export function classifyGraphicsTier(signals = {}) {
  const gpu = String(signals.gpuRenderer || '');
  const isSoftwareRenderer = SOFTWARE_GPU_PATTERNS.some((rx) => rx.test(gpu));
  const isLowEndGpu = LOW_END_GPU_PATTERNS.some((rx) => rx.test(gpu));
  const isHighEndMobileGpu = HIGH_END_MOBILE_GPU_PATTERNS.some((rx) => rx.test(gpu));

  // Hard fallbacks for software rendering, WebGL1-only, low texture limits, or <=2GB RAM
  if (
    isSoftwareRenderer ||
    signals.isWebGL2 === false ||
    (typeof signals.maxTextureSize === 'number' && signals.maxTextureSize < 4096) ||
    signals.maxPrecision === 'lowp' ||
    (typeof signals.deviceMemory === 'number' && signals.deviceMemory <= 2)
  ) {
    return GRAPHICS_TIERS.LOW;
  }

  if (signals.isMobile) {
    // Low-end GPU or <=3GB RAM always falls back to LOW regardless of CPU/RAM claims
    if (isLowEndGpu || (typeof signals.deviceMemory === 'number' && signals.deviceMemory <= 3)) {
      return GRAPHICS_TIERS.LOW;
    }

    // Low core count (<=4 cores) on Android without confirmed high-end GPU -> LOW
    if (
      typeof signals.hardwareConcurrency === 'number' &&
      signals.hardwareConcurrency <= 4 &&
      !isHighEndMobileGpu
    ) {
      return GRAPHICS_TIERS.LOW;
    }

    if (signals.prefersReducedMotion) {
      return GRAPHICS_TIERS.LOW;
    }

    // Only promote mobile to HIGH when multiple non-RAM signals confirm capable hardware
    // Do NOT promote solely because deviceMemory is high (budget phones can report 6-8GB with weak GPUs)
    const hasCapableCores =
      typeof signals.hardwareConcurrency === 'number' && signals.hardwareConcurrency >= 6;
    const hasHighTextureCap =
      typeof signals.maxTextureSize === 'number' && signals.maxTextureSize >= 8192;
    const hasSufficientRam =
      signals.deviceMemory === null || signals.deviceMemory === undefined || signals.deviceMemory >= 6;

    if (isHighEndMobileGpu && hasHighTextureCap && hasSufficientRam && (hasCapableCores || signals.isIOS)) {
      return GRAPHICS_TIERS.HIGH;
    }

    // Safe default for typical mid-range Android devices or restricted mobile WebViews
    return GRAPHICS_TIERS.MEDIUM;
  }

  // Desktop / Laptop classification
  if (isLowEndGpu) {
    return GRAPHICS_TIERS.MEDIUM;
  }
  if (
    (typeof signals.deviceMemory === 'number' && signals.deviceMemory <= 4) ||
    (typeof signals.hardwareConcurrency === 'number' && signals.hardwareConcurrency <= 2)
  ) {
    return GRAPHICS_TIERS.MEDIUM;
  }

  return GRAPHICS_TIERS.HIGH;
}

/**
 * Builds concrete Three.js rendering configuration for a given tier,
 * safely clamping limits against actual WebGL maxTextureSize & DPR.
 * @param {'low'|'medium'|'high'} tier
 * @param {Object} [signals={}]
 * @returns {Object}
 */
export function getGraphicsProfile(tier, signals = {}) {
  const rawDpr =
    typeof signals.devicePixelRatio === 'number' && signals.devicePixelRatio > 0
      ? signals.devicePixelRatio
      : 1;
  const maxTex =
    typeof signals.maxTextureSize === 'number' && signals.maxTextureSize > 0
      ? signals.maxTextureSize
      : 4096;

  let profile;

  switch (tier) {
    case GRAPHICS_TIERS.LOW:
      profile = {
        tier: GRAPHICS_TIERS.LOW,
        pixelRatio: Math.min(rawDpr, 1.25),
        shadowMapSize: Math.min(1024, maxTex),
        shadowMapType: THREE.PCFShadowMap,
        shadowRadius: 1,
        shadowsEnabled: true,
        targetFps: 60,
        toneMappingExposure: 1.05,
      };
      break;

    case GRAPHICS_TIERS.MEDIUM:
      profile = {
        tier: GRAPHICS_TIERS.MEDIUM,
        pixelRatio: Math.min(rawDpr, 1.5),
        shadowMapSize: Math.min(1024, maxTex),
        shadowMapType: THREE.PCFSoftShadowMap,
        shadowRadius: 2,
        shadowsEnabled: true,
        targetFps: 60,
        toneMappingExposure: 1.05,
      };
      break;

    case GRAPHICS_TIERS.HIGH:
    default:
      profile = {
        tier: GRAPHICS_TIERS.HIGH,
        pixelRatio: Math.min(rawDpr, 2.0),
        shadowMapSize: maxTex >= 4096 ? 2048 : Math.min(1024, maxTex),
        shadowMapType: THREE.PCFSoftShadowMap,
        shadowRadius: 3,
        shadowsEnabled: true,
        targetFps: 60,
        toneMappingExposure: 1.05,
      };
      break;
  }

  return profile;
}

/**
 * One-call helper that inspects hardware/WebGL signals and returns the active graphics profile.
 * @param {THREE.WebGLRenderer|null} [renderer=null]
 * @returns {{ tier: string, profile: Object, signals: Object }}
 */
export function resolveGraphicsProfile(renderer = null) {
  const signals = gatherHardwareSignals(renderer);
  const tier = classifyGraphicsTier(signals);
  const profile = getGraphicsProfile(tier, signals);
  return { tier, profile, signals };
}
