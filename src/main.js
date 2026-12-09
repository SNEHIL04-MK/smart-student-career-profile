/**
 * BLOCKWAY — Main Entry Point
 * Initializes Three.js WebGLRenderer, PerspectiveCamera, OrbitControls, GameScene,
 * GameState HUD binding, SelectionSystem, ActiveTimeTracker, and Block-Based Gift System.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GameScene } from './scenes/GameScene.js';
import { loadArrowBlockTemplate, loadAllBlockTemplates, gltfLoader } from './systems/assetLoader.js';
import { ArrowBlock } from './components/ArrowBlock.js';
import { SelectionSystem } from './systems/SelectionSystem.js';
import { PuzzleEngine } from './systems/PuzzleEngine.js';
import { gameState } from './systems/GameState.js';
import { getLevelData } from './levels/levelData.js';
import { audioSystem } from './systems/AudioSystem.js';
import { haptics } from './systems/Haptics.js';
import { tutorialSystem } from './systems/TutorialSystem.js';
import { activeTimeTracker } from './systems/ActiveTimeTracker.js';
import { giftSystem, getGiftTier, calculateLevelGiftProgress } from './systems/GiftSystem.js';
import { upgradeLayoutWithMultiCellBlocks } from './levels/MultiCellUnlockManager.js';
import { adRewardSystem, shouldOffer2xCoinAd } from './systems/AdRewardSystem.js';
import { touchChallengeSystem } from './systems/TouchChallengeSystem.js';
import {
  storeSystem,
  STORE_SKINS,
  STORE_BACKGROUNDS,
  STORE_BOOSTERS,
  STORE_FREE_AD_COINS,
  calculateHybridAdCoinCost,
} from './systems/StoreSystem.js';
import {
  GRAPHICS_TIERS,
  gatherHardwareSignals,
  classifyGraphicsTier,
  getGraphicsProfile,
  resolveGraphicsProfile,
} from './systems/GraphicsQuality.js';
import {
  buildLevelCompleteViewModel,
  computeCompletionAnimationFrame,
} from './systems/LevelCompletePresenter.js';

class BlockwayApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.frame = document.getElementById('game-frame');

    if (!this.canvas || !this.frame) {
      throw new Error('Canvas or frame element not found in DOM');
    }

    // Optional preview mode via URL query (?device=mobile or ?device=tablet)
    try {
      const deviceParam = new URLSearchParams(window.location.search).get('device');
      if (deviceParam === 'mobile') {
        this.frame.classList.add('preview-mobile');
      } else if (deviceParam === 'tablet') {
        this.frame.classList.add('preview-tablet');
      }
    } catch (e) {}

    this.clock = new THREE.Clock();
    this.isGamePaused = false;
    this._activeCompletionSession = null;
    this._completionAnimRafId = null;

    // Phase 1: On-demand rendering state
    this._dirtyFrames = 30; // Initial frames to ensure first level renders completely

    this.initRenderer();
    this.initCamera();
    this.initControls();
    this.start();
  }

  /**
   * Requests one or more render passes.
   * Keeps a safety buffer of settling frames so animations finish cleanly.
   * @param {number} [frames=3]
   */
  requestRender(frames = 3) {
    this._dirtyFrames = Math.max(this._dirtyFrames, frames);
  }

  /**
   * Flags the shadow map to update on the next render pass.
   */
  requestShadowUpdate() {
    if (this.renderer && this.renderer.shadowMap) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /**
   * Checks whether any modal overlay is actively visible.
   * @returns {boolean}
   */
  isAnyModalOpen() {
    const isVisible = (el) => Boolean(el && !el.classList.contains('hidden'));
    return (
      isVisible(this.modalOverlay) ||
      isVisible(this.settingsOverlay) ||
      isVisible(this.giftOverlay) ||
      isVisible(this.storeOverlay) ||
      isVisible(this.touchLimitOverlay) ||
      isVisible(this.webglRecoveryOverlay)
    );
  }

  /**
   * Asynchronously preloads the Blender GLB model once, then boots the game & level
   */
  async start() {
    try {
      console.log('⏳ [BLOCKWAY] Loading Blender 3D models (1x1x1, 2x1x1, 2x2x1, 3x2x1)...');
      const templates = await loadAllBlockTemplates();
      ArrowBlock.setTemplates(templates);
      const modelTemplate = templates['1x1x1'];
      console.log('✅ [BLOCKWAY] All Blender 3D block models loaded and cached successfully.');

      this.initScene(modelTemplate);
      this.initPuzzleEngine();
      this.initSelection();
      this.initUI();
      this.initInteractionListeners();
      this.initResizeHandler();

      // Load initial level from GameState
      const initialState = gameState.getState();
      this.loadLevel(initialState.levelData);

      // Start render loop
      this.animate = this.animate.bind(this);
      requestAnimationFrame(this.animate);
      console.log('🚀 [BLOCKWAY] Initialized 3D puzzle with Block-Based Gift System.');
    } catch (error) {
      console.error('❌ [BLOCKWAY] Failed to initialize 3D model:', error);
    }
  }

  /**
   * Initializes WebGLRenderer with adaptive graphics quality, shadows, and tone mapping
   */
  initRenderer() {
    const preSignals = gatherHardwareSignals(null);
    const preTier = classifyGraphicsTier(preSignals);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: preTier === 'low' ? 'default' : 'high-performance',
    });

    const { tier: autoTier, profile: autoProfile, signals } = resolveGraphicsProfile(this.renderer);
    this.hardwareSignals = signals;

    let selectedTier = autoTier;
    try {
      const savedTier = localStorage.getItem('blockway_graphics_tier');
      if (savedTier && Object.values(GRAPHICS_TIERS).includes(savedTier)) {
        selectedTier = savedTier;
      }
    } catch (e) {}

    const profile = selectedTier === autoTier ? autoProfile : getGraphicsProfile(selectedTier, signals);
    this.graphicsTier = selectedTier;
    this.graphicsProfile = profile;
    this._lastRenderTime = 0;

    this.renderer.shadowMap.enabled = profile.shadowsEnabled;
    this.renderer.shadowMap.type = profile.shadowMapType;
    // Phase 3: Only update shadow map when puzzle layout or blocks move (not during idle camera orbiting)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = profile.toneMappingExposure;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(profile.pixelRatio);

    const width = this.frame.clientWidth || 360;
    const height = this.frame.clientHeight || 780;
    this.renderer.setSize(width, height, false);

    console.log(
      `🎨 [BLOCKWAY] Graphics Tier: ${this.graphicsTier.toUpperCase()} | DPR: ${profile.pixelRatio} | ShadowMap: ${profile.shadowMapSize}px`
    );

    this.initContextRecoveryHandlers();
  }

  /**
   * Switches Graphics Quality tier live from Settings (Low / Med / High) and persists choice.
   * @param {'low'|'medium'|'high'} tier
   */
  setGraphicsQuality(tier) {
    if (!Object.values(GRAPHICS_TIERS).includes(tier)) return;

    const profile = getGraphicsProfile(tier, this.hardwareSignals || {});
    this.graphicsTier = tier;
    this.graphicsProfile = profile;

    try {
      localStorage.setItem('blockway_graphics_tier', tier);
    } catch (e) {}

    if (this.renderer && !this._isContextLost) {
      this.renderer.setPixelRatio(profile.pixelRatio);
      this.renderer.shadowMap.type = profile.shadowMapType;
      const width = this.frame.clientWidth || 360;
      const height = this.frame.clientHeight || 780;
      this.renderer.setSize(width, height, false);
    }

    if (this.gameScene && this.gameScene.keyLight && this.gameScene.keyLight.shadow) {
      const shadow = this.gameScene.keyLight.shadow;
      shadow.mapSize.width = profile.shadowMapSize;
      shadow.mapSize.height = profile.shadowMapSize;
      shadow.radius = profile.shadowRadius;
      if (shadow.map) {
        shadow.map.dispose();
        shadow.map = null;
      }
      this.gameScene.graphicsProfile = profile;
    }

    this.syncGraphicsQualityButtons();
    this.requestShadowUpdate();
    this.requestRender(15);
  }

  /**
   * Registers WebGL context-lost and context-restored handlers once on the canvas
   * so low-RAM Android OS interruptions recover safely without losing puzzle progress.
   */
  initContextRecoveryHandlers() {
    if (this._contextHandlersAttached || !this.canvas) return;
    this._contextHandlersAttached = true;
    this._isContextLost = false;
    this._contextRecoveryTimer = null;

    this.webglRecoveryOverlay = document.getElementById('webgl-recovery-overlay');
    const recoveryMsg = document.getElementById('webgl-recovery-message');
    const reloadBtn = document.getElementById('btn-webgl-reload');

    if (reloadBtn) {
      reloadBtn.addEventListener('click', () => {
        window.location.reload();
      });
    }

    this.canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        if (event && typeof event.preventDefault === 'function') {
          event.preventDefault();
        }
        this._isContextLost = true;
        activeTimeTracker.pause();
        console.warn('⚠️ [BLOCKWAY] WebGL context lost. Waiting for GPU restoration...');

        if (recoveryMsg) {
          recoveryMsg.textContent = 'Restoring 3D graphics context... Your puzzle progress is saved.';
        }
        if (reloadBtn) {
          reloadBtn.classList.add('hidden');
        }
        if (this.webglRecoveryOverlay) {
          this.webglRecoveryOverlay.classList.remove('hidden');
          this.webglRecoveryOverlay.setAttribute('aria-hidden', 'false');
        }

        if (this._contextRecoveryTimer) {
          clearTimeout(this._contextRecoveryTimer);
        }
        // Fallback manual reload button if browser fails to restore context within 4.5s
        this._contextRecoveryTimer = setTimeout(() => {
          if (this._isContextLost) {
            if (recoveryMsg) {
              recoveryMsg.textContent =
                'Graphics interrupted by device memory limits. Tap below to reload — your progress is saved.';
            }
            if (reloadBtn) {
              reloadBtn.classList.remove('hidden');
            }
          }
        }, 4500);
      },
      false
    );

    this.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        if (this._contextRecoveryTimer) {
          clearTimeout(this._contextRecoveryTimer);
          this._contextRecoveryTimer = null;
        }
        this._isContextLost = false;
        console.log('✅ [BLOCKWAY] WebGL context restored. Re-uploading scene resources...');

        if (this.webglRecoveryOverlay) {
          this.webglRecoveryOverlay.classList.add('hidden');
          this.webglRecoveryOverlay.setAttribute('aria-hidden', 'true');
        }

        try {
          if (this.renderer && this.graphicsProfile) {
            this.renderer.setPixelRatio(this.graphicsProfile.pixelRatio);
            const width = this.frame.clientWidth || 360;
            const height = this.frame.clientHeight || 780;
            this.renderer.setSize(width, height, false);
          }

          // Mark scene materials & shadow map for re-upload while keeping current block layout intact
          if (this.gameScene && this.gameScene.getScene()) {
            this.gameScene.getScene().traverse((obj) => {
              if (obj.isMesh && obj.material) {
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                mats.forEach((m) => {
                  if (m) m.needsUpdate = true;
                });
              }
            });
          }

          this.clock.getDelta();
          if (!this.isGamePaused && !this.isAnyModalOpen()) {
            activeTimeTracker.resume();
          }
          this.requestShadowUpdate();
          this.requestRender(30);
        } catch (err) {
          console.error('❌ [BLOCKWAY] Failed to reinitialize WebGL state after restoration:', err);
          if (recoveryMsg) {
            recoveryMsg.textContent =
              'Could not restore 3D graphics automatically. Tap below to reload — your progress is saved.';
          }
          if (reloadBtn) reloadBtn.classList.remove('hidden');
          if (this.webglRecoveryOverlay) {
            this.webglRecoveryOverlay.classList.remove('hidden');
            this.webglRecoveryOverlay.setAttribute('aria-hidden', 'false');
          }
        }
      },
      false
    );
  }

  /**
   * Initializes the Perspective Camera at an elevated 3/4 angle
   */
  initCamera() {
    const width = this.frame.clientWidth || 360;
    const height = this.frame.clientHeight || 780;
    const aspect = width / height;

    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
    this.camera.position.set(0, 3.4, 5.4);
  }

  /**
   * Initializes OrbitControls for smooth inspection and camera interaction
   */
  initControls() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.target.set(0, 0, 0);

    // Control constraints (lock puzzle at screen center — no panning off-screen)
    this.controls.enablePan = false;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 15.0;
    this.controls.maxPolarAngle = Math.PI * 0.82;

    // Wake up render loop on active camera movement
    this.controls.addEventListener('change', () => {
      this.requestRender(3);
    });
  }

  /**
   * Hooks genuine user input events on canvas and UI for ActiveTimeTracker & On-demand Rendering.
   * Damping and render loops do NOT trigger these events, so inertial drift is excluded.
   */
  initInteractionListeners() {
    const recordUserAction = () => {
      activeTimeTracker.recordInteraction();
      this.requestRender(15);
    };

    // Canvas user pointer / gesture events (rotation, zoom, pan)
    this.canvas.addEventListener('pointerdown', recordUserAction, { passive: true });
    this.canvas.addEventListener('pointermove', (e) => {
      // Only count pointermove if dragging / interacting (primary button or touches down)
      if (e.buttons > 0) {
        recordUserAction();
      }
    }, { passive: true });
    this.canvas.addEventListener('pointerup', recordUserAction, { passive: true });
    this.canvas.addEventListener('wheel', recordUserAction, { passive: true });
    this.canvas.addEventListener('touchstart', recordUserAction, { passive: true });
    this.canvas.addEventListener('touchmove', recordUserAction, { passive: true });

    // Action buttons
    const btnUndo = document.getElementById('btn-undo');
    if (btnUndo) btnUndo.addEventListener('click', recordUserAction);

    const btnHint = document.getElementById('btn-hint');
    if (btnHint) btnHint.addEventListener('click', recordUserAction);

    // Handle mobile background / tab visibility changes safely
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        activeTimeTracker.pause();
      } else {
        // Reset Clock delta to avoid large jump on tab resume
        this.clock.getDelta();
        if (!this.isGamePaused && !this.isAnyModalOpen()) {
          activeTimeTracker.resume();
        }
        this.requestRender(15);
      }
    });
  }

  /**
   * Initializes the core 3D Game Scene
   */
  initScene(modelTemplate) {
    this.gameScene = new GameScene(modelTemplate, this.graphicsProfile);
  }

  /**
   * Initializes the core PuzzleEngine handling block exit rules, animations, & level completion
   */
  initPuzzleEngine() {
    this.puzzleEngine = new PuzzleEngine({
      puzzleStructure: this.gameScene.puzzleStructure,
      canAttemptTouch: () => touchChallengeSystem.canAttemptTouch(),
      onTouchAttempt: (block, isValid) => {
        const result = isValid
          ? touchChallengeSystem.recordAcceptedValidExitStart(block.gridPosition)
          : touchChallengeSystem.recordBlockedTouch();
        this.renderTouchCounter();
        if (result.depleted) {
          this.selectionSystem?.setEnabled(false);
          this._pendingTouchLimitCheck = true;
        }
      },
      onValidSelection: (block) => {
        gameState.recordBlockSelection(true, { block });
        this.updateUndoButtonState();
      },
      onInvalidSelection: (block) => {
        gameState.recordBlockSelection(false, { block });
      },
      onBlockRemoved: (block, remainingCount) => {
        touchChallengeSystem.promotePendingExitToCleared(block.gridPosition);
        tutorialSystem.onBlockRemoved(block, remainingCount);
        this.updateUndoButtonState();
        this.requestShadowUpdate();
      },
      onUndoRestoredBlock: (gridPos) => {
        touchChallengeSystem.unmarkClearedBlock(gridPos);
      },
      onLevelComplete: () => {
        tutorialSystem.onLevelComplete();
        this.showLevelCompleteModal();
      },
    });
  }

  /**
   * Initializes the Raycaster selection system
   */
  initSelection() {
    this.selectionSystem = new SelectionSystem({
      camera: this.camera,
      domElement: this.canvas,
      targetStructure: this.gameScene.puzzleStructure,
      dragThreshold: 14,
      maxTapDuration: 550,
      onSelect: (block) => {
        this.requestRender(45);
        tutorialSystem.onBlockTapped(block);
        activeTimeTracker.recordInteraction();
        this.puzzleEngine.onBlockSelected(block);
      },
    });
  }

  /**
   * Initializes HUD elements, modal overlay, and GameState subscriptions
   */
  initUI() {
    // HUD element references
    this.levelDisplay = document.getElementById('level-display');
    this.levelNumberEl = document.getElementById('level-number');
    this.levelSubtitleEl = document.getElementById('level-subtitle');
    this.coinCounter = document.getElementById('coin-counter');
    this.coinPill = document.querySelector('.coin-pill');
    this.giftStatusText = document.getElementById('gift-status-text');
    this.giftPill = document.querySelector('.gift-pill');
    this.giftFillEl = document.getElementById('hud-gift-fill');
    this.btnUndo = document.getElementById('btn-undo');
    this.btnStore = document.getElementById('btn-store');
    this.btnHint = document.getElementById('btn-hint');
    this.boosterQuickBar = document.getElementById('booster-quick-bar');
    this.btnUseRocket = document.getElementById('btn-use-rocket');
    this.rocketCountLabel = document.getElementById('rocket-count-label');
    this.btnUseShield = document.getElementById('btn-use-shield');
    this.shieldCountLabel = document.getElementById('shield-count-label');
    this.btnThemeToggle = document.getElementById('btn-theme-toggle');
    this.themeToggleGlyph = document.getElementById('theme-toggle-glyph');

    // Victory Modal element references
    this.modalOverlay = document.getElementById('level-complete-overlay');
    this.modalLevelTitle = document.getElementById('modal-level-title');
    this.victorySubtitle = document.getElementById('victory-subtitle');
    this.victoryAdOffer = document.getElementById('victory-ad-offer');
    this.btnWatchAd2x = document.getElementById('btn-watch-ad-2x');
    this.btnWatchAdText = document.getElementById('btn-watch-ad-text');
    this.victoryAdBannerSlot = document.getElementById('victory-ad-banner-slot');
    this.rewardCoinCard = document.getElementById('reward-card-coins');
    this.rewardGiftCard = document.getElementById('reward-card-gift');
    this.rewardCoinText = document.getElementById('reward-coin-text');
    this.rewardCoinTotal = document.getElementById('reward-coin-total');
    this.rewardGiftText = document.getElementById('reward-gift-text');
    this.rewardGiftTotal = document.getElementById('reward-gift-total');
    this.rewardGiftBar = document.getElementById('reward-gift-bar');
    this.btnNextLevel = document.getElementById('btn-next-level');

    // Settings Modal element references
    this.settingsOverlay = document.getElementById('settings-overlay');
    this.btnSettings = document.getElementById('btn-settings');
    this.btnSettingsX = document.getElementById('btn-settings-x');
    this.btnCloseSettings = document.getElementById('btn-close-settings');
    this.toggleSound = document.getElementById('toggle-sound');
    this.sliderSound = document.getElementById('slider-sound');
    this.labelSoundVol = document.getElementById('label-sound-vol');
    this.toggleMusic = document.getElementById('toggle-music');
    this.sliderMusic = document.getElementById('slider-music');
    this.labelMusicVol = document.getElementById('label-music-vol');
    this.toggleHaptics = document.getElementById('toggle-haptics');

    // Gift Modal element references
    this.giftOverlay = document.getElementById('gift-overlay');
    this.giftBoxIcon = document.getElementById('gift-box-icon');
    this.btnGiftX = document.getElementById('btn-gift-x');
    this.giftModalProgressPct = document.getElementById('gift-modal-progress-pct');
    this.giftModalProgressBar = document.getElementById('gift-modal-progress-bar');
    this.giftBlockInfo = document.getElementById('gift-block-info');
    this.giftRewardBox = document.getElementById('gift-reward-box');
    this.btnOpenGift = document.getElementById('btn-open-gift');
    this.btnClaimGift = document.getElementById('btn-claim-gift');
    this._advanceAfterGiftClaim = false;

    // Store Modal element references
    this.storeOverlay = document.getElementById('store-overlay');
    this.storeCoinBalance = document.getElementById('store-coin-balance');
    this.btnStoreX = document.getElementById('btn-store-x');
    this.btnStoreBack = document.getElementById('btn-store-back');
    this.storeAdBannerSlot = document.getElementById('store-ad-banner-slot');
    this.storeTabs = document.getElementById('store-tabs');
    this.storeFeedback = document.getElementById('store-feedback');
    this.storeItemsContainer = document.getElementById('store-items-container');
    this.activeStoreTab = 'skins';

    // Touch Challenge HUD & Limit Modal element references
    this.hudTouchPill = document.getElementById('hud-touch-pill');
    this.touchCounterValue = document.getElementById('touch-counter-value');
    this.touchLimitOverlay = document.getElementById('touch-limit-overlay');
    this.touchLimitRewardInfo = document.getElementById('touch-limit-reward-info');
    this.touchLimitVideoStatus = document.getElementById('touch-limit-video-status');
    this.btnTouchWatchVideo = document.getElementById('btn-touch-watch-video');
    this.touchWatchBonusTag = document.getElementById('touch-watch-bonus-tag');
    this.btnTouchRestartLevel = document.getElementById('btn-touch-restart-level');
    this.touchRestartCountTag = document.getElementById('touch-restart-count-tag');
    this._pendingTouchLimitCheck = false;

    // Subscribe HUD updates to GameState
    this.unsubscribeGameState = gameState.subscribe((state) => {
      this.renderHUD(state);
    });

    // Next Level / Open Gift at 100% button handler
    if (this.btnNextLevel) {
      this.btnNextLevel.addEventListener('click', () => {
        const liveGiftStatus = giftSystem.getStatus(gameState.currentLevel);
        if (liveGiftStatus && liveGiftStatus.isGiftReady) {
          audioSystem.playTap();
          if (this.modalOverlay) {
            this.modalOverlay.classList.add('hidden');
            this.modalOverlay.setAttribute('aria-hidden', 'true');
          }
          this.openGiftModal({ fromVictory: true });
          return;
        }
        audioSystem.playNextLevel();
        const nextState = gameState.advanceToNextLevel();
        this.loadLevel(nextState.levelData);
      });
    }

    if (this.rewardGiftCard) {
      this.rewardGiftCard.addEventListener('click', () => {
        const liveGiftStatus = giftSystem.getStatus(gameState.currentLevel);
        if (liveGiftStatus && liveGiftStatus.isGiftReady) {
          audioSystem.playTap();
          if (this.modalOverlay) {
            this.modalOverlay.classList.add('hidden');
            this.modalOverlay.setAttribute('aria-hidden', 'true');
          }
          this.openGiftModal({ fromVictory: true });
        }
      });
    }

    // Periodic 2X Coins Watch-Ad handler (shown strictly on bonus levels like 4, 7, 10, 14...)
    if (this.btnWatchAd2x) {
      this.btnWatchAd2x.addEventListener('click', async () => {
        const session = this._activeCompletionSession;
        if (!session || session.adBonusClaimed || !session.adOfferEligible) return;

        audioSystem.playTap();
        const bonusCoins = session.summary?.coinsAwarded || 0;
        if (bonusCoins <= 0) return;

        this.btnWatchAd2x.disabled = true;
        if (this.btnWatchAdText) {
          this.btnWatchAdText.textContent = 'LOADING AD...';
        }

        const result = await adRewardSystem.watchRewardedAd({
          level: session.level,
          bonusCoins,
        });

        if (result && result.rewarded && this._activeCompletionSession === session && !session.adBonusClaimed) {
          session.adBonusClaimed = true;
          const newBalance = gameState.claim2xAdBonus(bonusCoins);
          audioSystem.playCoinReward();

          if (this.rewardCoinText) {
            this.rewardCoinText.textContent = `+${(bonusCoins * 2).toLocaleString()} Coins (2X!)`;
            this.rewardCoinText.classList.remove('is-coins-positive', 'is-zero');
            void this.rewardCoinText.offsetWidth;
            this.rewardCoinText.classList.add('is-coins-positive');
          }
          if (this.rewardCoinTotal) {
            this.rewardCoinTotal.textContent = Number(newBalance).toLocaleString();
            this.rewardCoinTotal.classList.remove('is-settled');
            void this.rewardCoinTotal.offsetWidth;
            this.rewardCoinTotal.classList.add('is-settled');
          }
          this.btnWatchAd2x.classList.add('is-claimed');
          if (this.btnWatchAdText) {
            this.btnWatchAdText.textContent = `✓ 2X COINS CLAIMED (+${(bonusCoins * 2).toLocaleString()})`;
          }
        } else {
          this.btnWatchAd2x.disabled = false;
          if (this.btnWatchAdText) {
            this.btnWatchAdText.textContent = `WATCH AD — CLAIM 2X COINS (+${(bonusCoins * 2).toLocaleString()})`;
          }
        }
      });
    }

    // Settings Modal handlers
    this.initSettingsModal();

    // Gift Modal handlers
    this.initGiftModal();

    // Store Page & Gameplay Boosters handlers
    const urlParams = new URLSearchParams(window.location.search);
    this.previewBgId = urlParams.get('bg');
    this.initStoreModal();
    this.applyStoreBackground();
    this.renderBoosterBar();

    // Touch Challenge HUD & Limit Modal handlers
    this.initTouchLimitModal();
    this.renderTouchCounter();

    // Theme Toggle (Light / Dark Mode)
    this.initThemeToggle();

    // Bottom Undo & Hint controls
    if (this.btnUndo) {
      this.btnUndo.addEventListener('click', () => {
        activeTimeTracker.recordInteraction();
        if (this.puzzleEngine && this.puzzleEngine.undoLastMove()) {
          audioSystem.playTap();
          this.updateUndoButtonState();
          this.requestShadowUpdate();
          this.requestRender(25);
        }
      });
    }

    if (this.btnHint) {
      this.btnHint.addEventListener('click', () => {
        activeTimeTracker.recordInteraction();
        if (this.puzzleEngine) {
          const hintBlock = this.puzzleEngine.findHintBlock();
          if (hintBlock && typeof hintBlock.highlight === 'function') {
            audioSystem.playTap();
            hintBlock.highlight(1000);
            this.requestRender(65);
          }
        }
      });
    }

    this.updateUndoButtonState();

    // Android Back-button & browser history navigation handler
    this.initBackNavigationHandler();
  }

  /**
   * Updates enabled/disabled visual state of the bottom Undo action button.
   */
  updateUndoButtonState() {
    if (!this.btnUndo) return;
    const enabled = Boolean(this.puzzleEngine && this.puzzleEngine.canUndo());
    this.btnUndo.disabled = !enabled;
  }

  /**
   * Pushes a lightweight history guard state so hardware/gesture Back on Android
   * dismisses active modals safely before exiting.
   */
  pushBackGuard(tag = 'modal') {
    if (this._hasBackGuard) return;
    try {
      if (typeof window !== 'undefined' && window.history && typeof window.history.pushState === 'function') {
        window.history.pushState({ blockwayGuard: tag }, '');
        this._hasBackGuard = true;
      }
    } catch (e) {
      // Ignore in sandboxed iframe/WebView contexts where pushState is restricted
    }
  }

  /**
   * Dismisses Settings modal cleanly and resumes gameplay rendering.
   */
  closeSettingsModal() {
    if (!this.isGamePaused) {
      activeTimeTracker.resume();
    }
    if (this.settingsOverlay) {
      this.settingsOverlay.classList.add('hidden');
      this.settingsOverlay.setAttribute('aria-hidden', 'true');
    }
    this.requestRender(15);
  }

  /**
   * Dismisses Gift modal cleanly without altering unclaimed gift progress.
   * Advances to the next level if opened from the Level Complete Celebration flow.
   */
  closeGiftModal() {
    const shouldAdvance = this._advanceAfterGiftClaim;
    this._advanceAfterGiftClaim = false;

    if (this.giftOverlay) {
      this.giftOverlay.classList.add('hidden');
      this.giftOverlay.setAttribute('aria-hidden', 'true');
    }
    if (shouldAdvance) {
      const nextState = gameState.advanceToNextLevel();
      this.loadLevel(nextState.levelData);
      return;
    }
    this.requestRender(15);
  }

  /**
   * Initializes Store page tabs, open/close buttons, item purchase/equip actions, and gameplay booster triggers.
   */
  initStoreModal() {
    if (this.btnStore) {
      this.btnStore.addEventListener('click', () => {
        audioSystem.playTap();
        this.openStoreModal('boosters');
      });
    }

    if (this.coinPill) {
      this.coinPill.style.cursor = 'pointer';
      this.coinPill.setAttribute('title', 'Open Blockway Store');
      this.coinPill.addEventListener('click', () => {
        audioSystem.playTap();
        this.openStoreModal('boosters');
      });
    }

    const closeStore = () => {
      audioSystem.playTap();
      this.closeStoreModal();
    };
    if (this.btnStoreX) this.btnStoreX.addEventListener('click', closeStore);
    if (this.btnStoreBack) this.btnStoreBack.addEventListener('click', closeStore);

    if (this.storeOverlay) {
      this.storeOverlay.addEventListener('click', (e) => {
        if (e.target === this.storeOverlay) {
          audioSystem.playTap();
          this.closeStoreModal();
        }
      });
    }

    if (this.storeTabs) {
      this.storeTabs.addEventListener('click', (e) => {
        const tabBtn = e.target.closest('.store-tab');
        if (!tabBtn) return;
        const tab = tabBtn.dataset.tab;
        if (!tab || tab === this.activeStoreTab) return;

        audioSystem.playTap();
        this.activeStoreTab = tab;
        this.storeTabs.querySelectorAll('.store-tab').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.tab === tab);
        });
        this.showStoreFeedback('');
        this.renderStoreItems();
      });
    }

    if (this.storeItemsContainer) {
      this.storeItemsContainer.addEventListener('click', async (e) => {
        const adBtn = e.target.closest('#btn-store-watch-ad');
        if (adBtn) {
          audioSystem.playTap();
          adBtn.disabled = true;
          adBtn.textContent = 'Checking Video...';
          try {
            const res = await adRewardSystem.watchStrictRewardedVideo({
              level: gameState.currentLevel,
              placement: 'store_free_coins',
            });
            if (res && res.rewarded === true) {
              gameState.addCoins(STORE_FREE_AD_COINS);
              audioSystem.playCoinReward();
              this.showStoreFeedback(`+${STORE_FREE_AD_COINS} Free Coins added!`, 'success');
            } else {
              audioSystem.playInvalidMove();
              const msg =
                res && res.reason === 'offline'
                  ? 'You are offline — rewarded video unavailable.'
                  : res && res.reason === 'sdk_unavailable'
                    ? 'Rewarded video is unavailable right now.'
                    : 'Video not completed — no coins granted.';
              this.showStoreFeedback(msg, 'error');
            }
          } finally {
            this.renderStoreItems();
          }
          return;
        }

        const infoBtn = e.target.closest('#btn-store-info');
        if (infoBtn) {
          audioSystem.playTap();
          const panel = this.storeItemsContainer.querySelector('#store-info-panel');
          if (panel) panel.classList.toggle('hidden');
          return;
        }

        const hybridBtn = e.target.closest('.store-hybrid-inline-btn');
        if (hybridBtn) {
          const category = hybridBtn.dataset.category;
          const id = hybridBtn.dataset.id;
          if (!category || !id) return;
          this.handleInlineHybridAdPurchase(category, id, hybridBtn);
          return;
        }

        const syncBtn = e.target.closest('.store-classic-sync-btn');
        if (syncBtn) {
          this.handleClassicStudioSyncAd(syncBtn);
          return;
        }

        const actionBtn = e.target.closest('.store-action-btn');
        if (!actionBtn) return;
        const category = actionBtn.dataset.category;
        const id = actionBtn.dataset.id;
        if (!category || !id) return;

        this.handleStoreAction(category, id);
      });
    }

    if (this.btnUseRocket) {
      this.btnUseRocket.addEventListener('click', () => this.useRocketBooster());
    }
    if (this.btnUseShield) {
      this.btnUseShield.addEventListener('click', () => this.useShieldBooster());
    }
  }

  /**
   * Opens the Store modal and switches to the optional initial category tab.
   * @param {string} [initialTab]
   */
  openStoreModal(initialTab) {
    activeTimeTracker.pause();
    if (initialTab) {
      this.activeStoreTab = initialTab;
    }
    if (this.storeTabs) {
      this.storeTabs.querySelectorAll('.store-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === this.activeStoreTab);
      });
    }
    this.showStoreFeedback('');
    this.renderStoreItems();
    if (this.storeAdBannerSlot) {
      adRewardSystem.renderVictoryBanner(this.storeAdBannerSlot, gameState.currentLevel);
    }
    if (this.storeOverlay) {
      this.storeOverlay.classList.remove('hidden');
      this.storeOverlay.setAttribute('aria-hidden', 'false');
    }
    this.pushBackGuard('store');
    this.requestRender(5);
  }

  /**
   * Dismisses Store modal cleanly and resumes active time tracking.
   */
  closeStoreModal() {
    if (!this.isGamePaused) {
      activeTimeTracker.resume();
    }
    if (this.storeOverlay) {
      this.storeOverlay.classList.add('hidden');
      this.storeOverlay.setAttribute('aria-hidden', 'true');
    }
    this.requestRender(15);
  }

  /**
   * Displays or clears status feedback inside the Store page.
   * @param {string} message
   * @param {'info'|'success'|'error'} [tone='info']
   */
  showStoreFeedback(message, tone = 'info') {
    if (!this.storeFeedback) return;
    if (!message) {
      this.storeFeedback.textContent = '';
      this.storeFeedback.className = 'store-feedback hidden';
      return;
    }
    this.storeFeedback.textContent = message;
    this.storeFeedback.className = `store-feedback${tone === 'error' ? ' is-error' : tone === 'success' ? ' is-success' : ''}`;
  }

  async handleClassicStudioSyncAd(btnEl) {
    if (!storeSystem.isSkinOwned('classic_studio') || !storeSystem.needsClassicStudioSync()) return;

    audioSystem.playTap();
    btnEl.disabled = true;
    btnEl.textContent = 'Checking Ad...';

    try {
      const adRes = await adRewardSystem.watchStrictRewardedVideo({
        level: gameState.currentLevel,
        placement: 'store_classic_studio_sync',
        itemId: 'classic_studio',
      });

      if (!adRes || adRes.rewarded !== true) {
        audioSystem.playInvalidMove();
        const msg =
          adRes && adRes.reason === 'offline'
            ? 'You are offline — watch Ads online to add new color.'
            : adRes && adRes.reason === 'sdk_unavailable'
              ? 'Rewarded video unavailable right now.'
              : 'Video not completed.';
        this.showStoreFeedback(msg, 'error');
        return;
      }

      const res = storeSystem.watchAdForClassicStudioSync();
      if (!res.ok) {
        audioSystem.playInvalidMove();
        return;
      }

      if (!res.synced) {
        audioSystem.playTap();
        this.showStoreFeedback(
          `${res.watched}/${res.requiredAds} Ads watched! Watch 1 more Ad to add new color to CLASSIC STUDIO.`,
          'info'
        );
        return;
      }

      audioSystem.playCoinReward();
      this.applyStoreSkinToCurrentLevel();
      this.showStoreFeedback('New color added to CLASSIC STUDIO cycle!', 'success');
    } finally {
      this.renderStoreItems();
    }
  }

  /**
   * Handles inline 50%-off Ad + Player Coins purchase directly from a Store item card.
   * Power Pack requires 2 verified Rewarded Ads; other eligible items require 1 Ad.
   */
  async handleInlineHybridAdPurchase(category, id, btnEl) {
    const item = storeSystem.getItemByCategory(category, id);
    if (!item || !item.adDiscountEligible) return;

    const discountedPrice = calculateHybridAdCoinCost(item.price);
    if (gameState.coins < discountedPrice) {
      audioSystem.playInvalidMove();
      this.showStoreFeedback(
        `Need ${(discountedPrice - gameState.coins).toLocaleString()} more Coins for 50% Ad deal!`,
        'error'
      );
      return;
    }

    audioSystem.playTap();
    btnEl.disabled = true;
    btnEl.textContent = 'Checking Ad...';

    try {
      const adRes = await adRewardSystem.watchStrictRewardedVideo({
        level: gameState.currentLevel,
        placement: 'store_hybrid_50_discount',
        itemId: item.id,
      });

      if (!adRes || adRes.rewarded !== true) {
        audioSystem.playInvalidMove();
        const msg =
          adRes && adRes.reason === 'offline'
            ? 'You are offline — nothing charged.'
            : adRes && adRes.reason === 'sdk_unavailable'
              ? 'Rewarded video unavailable right now — nothing charged.'
              : 'Video not completed — nothing charged.';
        this.showStoreFeedback(msg, 'error');
        return;
      }

      const res = storeSystem.recordVerifiedHybridAdWatch(
        category,
        id,
        gameState.coins,
        (cost) => gameState.spendCoins(cost)
      );

      if (!res.ok) {
        audioSystem.playInvalidMove();
        this.showStoreFeedback('Purchase failed — check your Coin balance.', 'error');
        return;
      }

      if (res.action === 'ad_progress') {
        audioSystem.playTap();
        this.showStoreFeedback(
          `${res.watched}/${res.requiredAds} Ads watched for ${item.name}! Watch 1 more Ad + ${res.discountedPrice.toLocaleString()} 🪙.`,
          'info'
        );
        return;
      }

      audioSystem.playCoinReward();
      if (category === 'skins') this.applyStoreSkinToCurrentLevel();
      else if (category === 'backgrounds') this.applyStoreBackground();
      else if (category === 'boosters') this.renderBoosterBar();

      this.showStoreFeedback(
        `Unlocked ${item.name} (${res.requiredAds} Ad${res.requiredAds > 1 ? 's' : ''} + ${res.discountedPrice.toLocaleString()} Coins)!`,
        'success'
      );
    } finally {
      this.renderStoreItems();
    }
  }

  /**
   * Processes buy / equip / booster pack purchase actions in the Store.
   * @param {string} category
   * @param {string} id
   */
  handleStoreAction(category, id) {
    const spendFn = (cost) => gameState.spendCoins(cost);

    if (category === 'skins') {
      const res = storeSystem.buyOrEquipSkin(id, gameState.coins, spendFn);
      if (!res.ok) {
        audioSystem.playInvalidMove();
        this.showStoreFeedback(
          res.reason === 'insufficient_coins'
            ? `Need ${res.needed.toLocaleString()} more Coins for this Cube Set!`
            : 'Unable to unlock item right now.',
          'error'
        );
        return;
      }
      if (res.action === 'purchased') {
        audioSystem.playCoinReward();
        this.showStoreFeedback(`Unlocked & equipped ${res.skin.name}!`, 'success');
      } else {
        audioSystem.playTap();
        this.showStoreFeedback(`Equipped ${res.skin.name}!`, 'success');
      }
      this.applyStoreSkinToCurrentLevel();
      this.renderStoreItems();
      return;
    }

    if (category === 'backgrounds') {
      const res = storeSystem.buyOrEquipBackground(id, gameState.coins, spendFn);
      if (!res.ok) {
        audioSystem.playInvalidMove();
        this.showStoreFeedback(
          res.reason === 'insufficient_coins'
            ? `Need ${res.needed.toLocaleString()} more Coins for this Theme!`
            : 'Unable to unlock theme right now.',
          'error'
        );
        return;
      }
      if (res.action === 'purchased') {
        audioSystem.playCoinReward();
        this.showStoreFeedback(`Unlocked & applied ${res.background.name}!`, 'success');
      } else {
        audioSystem.playTap();
        this.showStoreFeedback(`Applied ${res.background.name}!`, 'success');
      }
      this.applyStoreBackground();
      this.renderStoreItems();
      return;
    }

    if (category === 'boosters') {
      const res = storeSystem.buyBooster(id, gameState.coins, spendFn);
      if (!res.ok) {
        audioSystem.playInvalidMove();
        this.showStoreFeedback(
          res.reason === 'insufficient_coins'
            ? `Need ${res.needed.toLocaleString()} more Coins!`
            : 'Purchase failed.',
          'error'
        );
        return;
      }
      audioSystem.playCoinReward();
      this.renderBoosterBar();
      this.renderStoreItems();
      this.showStoreFeedback(`Added ${res.item.name}! Owned: ×${res.count}`, 'success');
    }
  }

  /**
   * Renders the active Store tab items (Cube+Arrow Sets, Backgrounds, or Boosters + Watch Ad).
   */
  renderStoreItems() {
    if (!this.storeItemsContainer) return;

    const coins = gameState.coins;
    if (this.storeCoinBalance) {
      this.storeCoinBalance.textContent = Number(coins).toLocaleString();
    }

    const renderRibbon = (item) =>
      item.badge
        ? `<span class="store-ribbon tone-${item.badgeTone || 'blue'}">${item.badge}</span>`
        : '';

    const renderHybridInlineBtn = (category, item, extraClass = '') => {
      if (!item.adDiscountEligible) return '';
      if (category === 'skins' && storeSystem.isSkinOwned(item.id)) return '';
      if (category === 'backgrounds' && storeSystem.isBackgroundOwned(item.id)) return '';

      const discounted = calculateHybridAdCoinCost(item.price);
      const reqAds = storeSystem.getRequiredAds(item);
      const watched = storeSystem.getAdProgress(item.id);
      const canAffordHalf = coins >= discounted;
      const adLabel =
        reqAds > 1
          ? watched > 0
            ? `🎬 ${watched}/${reqAds} + ${discounted.toLocaleString()}`
            : `🎬 ${reqAds} Ads + ${discounted.toLocaleString()}`
          : `🎬 1 Ad + ${discounted.toLocaleString()}`;

      return `<button type="button" class="store-hybrid-inline-btn${extraClass ? ` ${extraClass}` : ''}${canAffordHalf ? '' : ' is-locked'}" data-category="${category}" data-id="${item.id}" title="50% Off with Ad + your Coins">${adLabel}</button>`;
    };

    if (this.activeStoreTab === 'skins') {
      const equippedId = storeSystem.equippedSkin;
      const featuredSkin = STORE_SKINS.find((s) => s.isFeatured);
      const gridSkins = STORE_SKINS.filter((s) => !s.isFeatured);

      let featuredSkinHtml = '';
      if (featuredSkin) {
        const fOwned = storeSystem.isSkinOwned(featuredSkin.id);
        const fEquipped = featuredSkin.id === equippedId;
        const fCanAfford = coins >= featuredSkin.price;
        const fBtnClass = fEquipped
          ? 'is-equipped'
          : fOwned
            ? 'is-equip'
            : fCanAfford
              ? ''
              : 'is-locked';
        const fBtnLabel = fEquipped
          ? 'ACTIVE ✓'
          : fOwned
            ? 'EQUIP'
            : `🪙 ${featuredSkin.price.toLocaleString()}`;
        const syncedIds = storeSystem.classicStudioSyncedSkins || [];
        const activeCycleColors = [
          STORE_SKINS[0],
          ...gridSkins.filter((s) => s.id !== 'classic' && syncedIds.includes(s.id)),
        ];
        const previewDots = activeCycleColors
          .slice(0, 5)
          .map(
            (s) =>
              `<span style="display:inline-flex;width:18px;height:18px;border-radius:5px;background:${s.previewBg};color:${s.arrowPreview};font-size:10px;font-weight:800;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,0.22);">➜</span>`
          )
          .join('');
        const needsSync = fOwned && storeSystem.needsClassicStudioSync();
        const syncAdsWatched = storeSystem.classicStudioUpgradeAds || 0;
        const syncAdBtnHtml = needsSync
          ? `<button type="button" class="store-hybrid-inline-btn store-classic-sync-btn is-compact">${
              syncAdsWatched > 0
                ? `🎬 ${syncAdsWatched}/2 Ads — Add New Color`
                : '🎬 2 Ads — Add New Color'
            }</button>`
          : renderHybridInlineBtn('skins', featuredSkin, 'is-compact');
        const subHint = needsSync
          ? 'New color ready! Watch 2 Ads to add'
          : 'Blue + Owned Colors Cycle';

        featuredSkinHtml = `
          <div class="store-banner-card${fEquipped ? ' is-equipped' : ''}">
            ${renderRibbon(featuredSkin)}
            <div class="store-banner-row" style="justify-content:center;">
              <div class="store-banner-title" style="text-align:center;">${featuredSkin.name}</div>
            </div>
            <div class="store-banner-row">
              <div class="store-banner-left" style="flex-direction:column;align-items:flex-start;gap:4px;">
                <div class="store-banner-bundle-pill" style="gap:4px;">${previewDots}</div>
                <div style="font-size:11px;font-weight:700;opacity:0.78;">${subHint}</div>
              </div>
              <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
                <button type="button" class="store-action-btn store-pill-btn is-compact ${fBtnClass}" data-category="skins" data-id="${featuredSkin.id}" ${fEquipped ? 'disabled' : ''}>${fBtnLabel}</button>
                ${syncAdBtnHtml}
              </div>
            </div>
          </div>
        `;
      }

      const cardsHtml = gridSkins.map((skin) => {
        const owned = storeSystem.isSkinOwned(skin.id);
        const equipped = skin.id === equippedId;
        const canAfford = coins >= skin.price;
        const btnClass = equipped
          ? 'is-equipped'
          : owned
            ? 'is-equip'
            : canAfford
              ? ''
              : 'is-locked';
        const btnLabel = equipped
          ? 'ACTIVE ✓'
          : owned
            ? 'EQUIP'
            : `🪙 ${skin.price.toLocaleString()}`;

        return `
          <div class="store-grid-card${equipped ? ' is-equipped' : ''}">
            ${renderRibbon(skin)}
            <div class="store-grid-visual" style="background:${skin.previewBg};color:${skin.arrowPreview};">➜</div>
            <div class="store-grid-name">${skin.name}</div>
            <button type="button" class="store-action-btn store-pill-btn ${btnClass}" data-category="skins" data-id="${skin.id}" ${equipped ? 'disabled' : ''}>${btnLabel}</button>
            ${renderHybridInlineBtn('skins', skin)}
          </div>
        `;
      }).join('');

      this.storeItemsContainer.innerHTML = `${featuredSkinHtml}<div class="store-grid-3">${cardsHtml}</div>`;
      return;
    }

    if (this.activeStoreTab === 'backgrounds') {
      const equippedBgId = storeSystem.equippedBackground;
      const cardsHtml = STORE_BACKGROUNDS.map((bg) => {
        const owned = storeSystem.isBackgroundOwned(bg.id);
        const equipped = bg.id === equippedBgId;
        const canAfford = coins >= bg.price;
        const btnClass = equipped
          ? 'is-equipped'
          : owned
            ? 'is-equip'
            : canAfford
              ? ''
              : 'is-locked';
        const btnLabel = equipped
          ? 'ACTIVE ✓'
          : owned
            ? 'USE'
            : `🪙 ${bg.price.toLocaleString()}`;

        const visualHtml =
          bg.lightImageUrl && bg.darkImageUrl
            ? `<div class="store-grid-visual store-bg-split"><span class="store-bg-half" style="background-image:url('${bg.lightImageUrl}');"></span><span class="store-bg-half" style="background-image:url('${bg.darkImageUrl}');"></span></div>`
            : `<div class="store-grid-visual" style="background:${bg.swatch};"></div>`;

        return `
          <div class="store-grid-card${equipped ? ' is-equipped' : ''}">
            ${renderRibbon(bg)}
            ${visualHtml}
            <div class="store-grid-name">${bg.name}</div>
            <button type="button" class="store-action-btn store-pill-btn ${btnClass}" data-category="backgrounds" data-id="${bg.id}" ${equipped ? 'disabled' : ''}>${btnLabel}</button>
            ${renderHybridInlineBtn('backgrounds', bg)}
          </div>
        `;
      }).join('');

      this.storeItemsContainer.innerHTML = `<div class="store-grid-2">${cardsHtml}</div>`;
      return;
    }

    // Shop / Boosters Tab (Featured Power Pack + Free Coin Boost + 3-Col Ribbon Grid)
    const counts = storeSystem.getBoosterCounts();
    const featured = STORE_BOOSTERS.find((b) => b.isFeatured);
    const gridBoosters = STORE_BOOSTERS.filter((b) => !b.isFeatured);

    const rocketSvg = (size = 24) => `
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" fill="#fde047" stroke="none"/>
        <path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" fill="#ffffff"/>
        <circle cx="15.5" cy="8.5" r="1.6" fill="#2563eb" stroke="none"/>
      </svg>`;

    const shieldSvg = (size = 24) => `
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none">
        <path d="M12 2.5 4.5 5.8v5.7c0 5.05 3.2 9.65 7.5 10.95 4.3-1.3 7.5-5.9 7.5-10.95V5.8L12 2.5Z" fill="#ffffff"/>
        <path d="M12 4.6v15.4c3.1-1.15 5.3-4.65 5.3-8.5V7.1L12 4.6Z" fill="#fed7aa"/>
      </svg>`;

    const featuredHtml = featured
      ? `
        <div class="store-banner-card">
          ${renderRibbon(featured)}
          <div class="store-banner-row" style="justify-content:space-between;">
            <div class="store-banner-title" style="flex:1;text-align:center;">${featured.name}</div>
            <button id="btn-store-info" type="button" class="store-info-trigger" title="What do these icons do?" aria-label="Booster details">i</button>
          </div>
          <div class="store-banner-row">
            <div class="store-banner-left">
              <div class="store-banner-bundle-pill">
                <span style="display:inline-flex;align-items:center;gap:4px;"><span style="display:inline-flex;width:20px;height:20px;border-radius:6px;background:linear-gradient(135deg,#3b82f6,#1d4ed8);align-items:center;justify-content:center;">${rocketSvg(13)}</span> 03</span>
                <span style="display:inline-flex;align-items:center;gap:4px;"><span style="display:inline-flex;width:20px;height:20px;border-radius:6px;background:linear-gradient(135deg,#fb923c,#ea580c);align-items:center;justify-content:center;">${shieldSvg(13)}</span> 03</span>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
              <button type="button" class="store-action-btn store-pill-btn is-compact${coins >= featured.price ? '' : ' is-locked'}" data-category="boosters" data-id="${featured.id}">🪙 ${featured.price.toLocaleString()}</button>
              ${renderHybridInlineBtn('boosters', featured, 'is-compact')}
            </div>
          </div>
        </div>
        <div id="store-info-panel" class="store-info-panel hidden">
          <div><strong>🚀 Rocket Clear:</strong> Removes 1 block instantly without using Touch Challenge touches.</div>
          <div><strong>🛡️ Gift Shield:</strong> Protects Gift Progress % from wrong-tap penalties for 1 full level.</div>
          <div><strong>🎁 Power Pack:</strong> Bundle of 3 Rocket Clears + 3 Gift Shields at a discount.</div>
        </div>
      `
      : '';

    const freeAdHtml = `
      <div class="store-banner-card">
        <div class="store-banner-row">
          <div class="store-banner-left">
            <span class="store-banner-icon" aria-hidden="true">🎬</span>
            <div class="store-banner-text">FREE +${STORE_FREE_AD_COINS} COINS</div>
          </div>
          <button id="btn-store-watch-ad" type="button" class="store-pill-btn is-compact">WATCH AD</button>
        </div>
      </div>
    `;

    const orderedBoosters = [
      ...gridBoosters.filter((b) => b.type === 'rocket'),
      ...gridBoosters.filter((b) => b.type === 'shield'),
    ];

    const gridHtml = orderedBoosters
      .map((b) => {
        const ownedCount = counts[b.type] || 0;
        const canAfford = coins >= b.price;
        const isRocket = b.type === 'rocket';
        const roleHint = isRocket ? 'Clears 1 Block' : b.type === 'shield' ? 'No Gift Penalty' : b.desc;
        const tileBg = isRocket
          ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)'
          : 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)';
        const iconMarkup = isRocket ? rocketSvg(25) : shieldSvg(25);
        return `
          <div class="store-grid-card">
            ${renderRibbon(b)}
            <div class="store-grid-visual" style="background:${tileBg};">
              ${iconMarkup}
              <span class="store-qty-chip">×${b.qty}</span>
            </div>
            <div class="store-grid-name">${b.shortLabel || b.name}</div>
            <div class="store-grid-role">${roleHint}</div>
            ${ownedCount > 0 ? `<div class="store-grid-sub">Owned ×${ownedCount}</div>` : ''}
            <button type="button" class="store-action-btn store-pill-btn${canAfford ? '' : ' is-locked'}" data-category="boosters" data-id="${b.id}">🪙 ${b.price.toLocaleString()}</button>
            ${renderHybridInlineBtn('boosters', b)}
          </div>
        `;
      })
      .join('');

    this.storeItemsContainer.innerHTML = `${featuredHtml}${freeAdHtml}<div class="store-grid-3">${gridHtml}</div>`;
  }

  /**
   * Applies the equipped Cube+Arrow skin preset onto the active 3D puzzle structure.
   */
  applyStoreSkinToCurrentLevel() {
    if (!this.gameScene || !this.gameScene.puzzleStructure) return;
    const levelData = gameState.getCurrentLevelData();
    const defaultColor = levelData ? levelData.color : 0x2563eb;
    const skin = storeSystem.getEffectiveSkinForLevel(levelData ? levelData.level : 1);
    this.gameScene.puzzleStructure.applySkin(skin, defaultColor);
    this.requestRender(15);
  }

  /**
   * Applies the equipped Background theme class and Three.js fog color (Light & Dark aware).
   */
  applyStoreBackground() {
    const bg =
      (this.previewBgId && STORE_BACKGROUNDS.find((b) => b.id === this.previewBgId)) ||
      storeSystem.getEquippedBackgroundConfig();
    if (this.frame) {
      for (const theme of STORE_BACKGROUNDS) {
        if (theme.className) {
          this.frame.classList.remove(theme.className);
        }
      }
      if (bg && bg.className) {
        this.frame.classList.add(bg.className);
      }
      const isDark = this.currentThemeMode === 'dark';
      const activeImageUrl = bg
        ? (isDark ? bg.darkImageUrl : bg.lightImageUrl) || bg.imageUrl
        : null;
      if (activeImageUrl) {
        this.frame.classList.add('has-bg-image');
        this.frame.style.setProperty('--bg-image', `url("${activeImageUrl}")`);
      } else {
        this.frame.classList.remove('has-bg-image');
        this.frame.style.removeProperty('--bg-image');
      }
    }

    if (this.gameScene && typeof this.gameScene.getScene === 'function') {
      const scene = this.gameScene.getScene();
      if (scene && scene.fog && scene.fog.color && typeof scene.fog.color.setHex === 'function') {
        const isDark = this.currentThemeMode === 'dark';
        const fogHex = bg ? (isDark ? bg.darkFogHex : bg.lightFogHex) : isDark ? 0x1a2942 : 0xe2ecfa;
        scene.fog.color.setHex(fogHex);
      }
    }
    this.requestRender(10);
  }

  /**
   * Updates visibility and counts of the compact booster bar above Undo/Store/Hint.
   */
  renderBoosterBar() {
    if (!this.boosterQuickBar) return;
    const counts = storeSystem.getBoosterCounts();
    const rocketCount = counts.rocket || 0;
    const shieldCount = counts.shield || 0;
    const shieldActive = Boolean(gameState.activeLevelGiftShield);

    if (this.btnUseRocket && this.rocketCountLabel) {
      this.btnUseRocket.classList.toggle('hidden', rocketCount <= 0);
      this.rocketCountLabel.textContent = `×${rocketCount}`;
    }

    if (this.btnUseShield && this.shieldCountLabel) {
      const showShield = shieldCount > 0 || shieldActive;
      this.btnUseShield.classList.toggle('hidden', !showShield);
      this.btnUseShield.classList.toggle('is-active', shieldActive);
      this.shieldCountLabel.textContent = shieldActive ? 'ACTIVE' : `×${shieldCount}`;
    }

    const anyVisible = rocketCount > 0 || shieldCount > 0 || shieldActive;
    this.boosterQuickBar.classList.toggle('hidden', !anyVisible);
  }

  /**
   * Consumes one Rocket Clear booster to launch one unobstructed/outer block out of the puzzle.
   */
  useRocketBooster() {
    if (!this.puzzleEngine || this.isGamePaused || this.isAnyModalOpen()) return;
    if (this.puzzleEngine.isLevelCompleted) return;

    const blocks = this.gameScene?.puzzleStructure?.getBlocks?.() || [];
    const available = blocks.filter((b) => !b.isExiting && !b.isAnimating);
    if (available.length === 0) return;

    let targetBlock = this.puzzleEngine.findHintBlock();
    if (!targetBlock) {
      targetBlock = available.reduce((best, b) => {
        const dist =
          Math.abs(b.gridPosition.x) + Math.abs(b.gridPosition.y) + Math.abs(b.gridPosition.z);
        const bestDist =
          Math.abs(best.gridPosition.x) +
          Math.abs(best.gridPosition.y) +
          Math.abs(best.gridPosition.z);
        return dist >= bestDist ? b : best;
      }, available[0]);
    }

    if (
      !targetBlock ||
      targetBlock.isExiting ||
      targetBlock.isAnimating ||
      !blocks.includes(targetBlock)
    ) {
      return;
    }

    if (!storeSystem.consumeBooster('rocket')) return;

    const pendingRes = touchChallengeSystem.recordPendingBoosterExitStart(targetBlock.gridPosition);
    targetBlock.isExiting = true;

    try {
      activeTimeTracker.recordInteraction();
      this.puzzleEngine.handleValidExit(targetBlock);
      if (!targetBlock.isAnimating) {
        throw new Error('Rocket exit animation failed to start');
      }
      this.updateUndoButtonState();
      this.renderBoosterBar();
      this.requestRender(50);
    } catch (err) {
      targetBlock.isExiting = false;
      if (pendingRes && pendingRes.recorded) {
        touchChallengeSystem.unmarkClearedBlock(targetBlock.gridPosition);
      }
      storeSystem.boosters.rocket = (storeSystem.boosters.rocket || 0) + 1;
      storeSystem.save();
      this.renderBoosterBar();
    }
  }

  /**
   * Consumes one Gift Shield booster to prevent wrong-tap gift penalties for the current level.
   */
  useShieldBooster() {
    if (this.isGamePaused || this.isAnyModalOpen()) return;
    if (gameState.activeLevelGiftShield) return;
    if (!storeSystem.consumeBooster('shield')) return;

    audioSystem.playTap();
    gameState.activateGiftShield();
    this.renderBoosterBar();
  }

  /**
   * Wires Touch Limit modal buttons (Watch Video & Restart Level).
   */
  initTouchLimitModal() {
    if (this.btnTouchWatchVideo) {
      this.btnTouchWatchVideo.addEventListener('click', async () => {
        audioSystem.playTap();
        const status = touchChallengeSystem.getStatus();
        const defaultHtml = `<span>WATCH VIDEO</span><span id="touch-watch-bonus-tag" class="touch-bonus-tag">+${status.extraRewardAmount}</span>`;

        this.btnTouchWatchVideo.disabled = true;
        if (this.btnTouchRestartLevel) this.btnTouchRestartLevel.disabled = true;
        this.btnTouchWatchVideo.textContent = 'Checking Video...';

        try {
          const res = await adRewardSystem.watchStrictRewardedVideo({
            level: status.level,
            extraTouches: status.extraRewardAmount,
            placement: 'touch_limit',
          });

          if (res.rewarded === true) {
            touchChallengeSystem.grantRewardedVideoTouches();
            audioSystem.playCoinReward();
            this.renderTouchCounter();
            this.hideTouchLimitModal();
            this.selectionSystem?.setEnabled(true);
            if (!this.isGamePaused) {
              activeTimeTracker.resume();
            }
            this.requestRender(15);
            return;
          }

          audioSystem.playInvalidMove();
          if (this.touchLimitVideoStatus) {
            this.touchLimitVideoStatus.textContent =
              res.reason === 'offline'
                ? 'You are offline. Connect or Restart Level to continue.'
                : res.reason === 'sdk_unavailable'
                  ? 'Rewarded video is unavailable right now. Restart Level to continue.'
                  : 'Video not completed — no extra touches granted.';
            this.touchLimitVideoStatus.classList.remove('hidden');
          }
        } finally {
          this.btnTouchWatchVideo.disabled = false;
          this.btnTouchWatchVideo.innerHTML = defaultHtml;
          this.touchWatchBonusTag = document.getElementById('touch-watch-bonus-tag');
          if (this.btnTouchRestartLevel) this.btnTouchRestartLevel.disabled = false;
        }
      });
    }

    if (this.btnTouchRestartLevel) {
      this.btnTouchRestartLevel.addEventListener('click', () => {
        audioSystem.playTap();
        this.restartCurrentLevelFromTouchLimit();
      });
    }
  }

  /**
   * Updates the visible HUD Touch Counter pill immediately.
   */
  renderTouchCounter() {
    const status = touchChallengeSystem.getStatus();
    const count = Math.max(0, Number(status.remainingTouches) || 0);
    if (this.touchCounterValue) {
      this.touchCounterValue.textContent = String(count);
    }
    if (this.hudTouchPill) {
      this.hudTouchPill.classList.toggle('is-empty', count === 0);
      this.hudTouchPill.classList.toggle('is-low', count > 0 && status.isLow);
      this.hudTouchPill.setAttribute('aria-label', `Touches left: ${count}`);
    }
  }

  /**
   * Displays the Touch Limit modal once all animations have settled (never over Victory).
   */
  showTouchLimitModal() {
    if (
      this.puzzleEngine?.isLevelCompleted ||
      (this.modalOverlay && !this.modalOverlay.classList.contains('hidden'))
    ) {
      return;
    }

    activeTimeTracker.pause();
    this.selectionSystem?.setEnabled(false);

    const status = touchChallengeSystem.getStatus();
    if (this.touchLimitRewardInfo) {
      this.touchLimitRewardInfo.innerHTML = `Watch Video for <strong>+${status.extraRewardAmount} Touches</strong> or Restart Level.`;
    }
    if (this.touchWatchBonusTag) {
      this.touchWatchBonusTag.textContent = `+${status.extraRewardAmount}`;
    }
    if (this.touchRestartCountTag) {
      this.touchRestartCountTag.textContent = `${status.initialTouches}`;
    }
    if (this.touchLimitVideoStatus) {
      this.touchLimitVideoStatus.textContent = '';
      this.touchLimitVideoStatus.classList.add('hidden');
    }
    if (this.touchLimitOverlay) {
      this.touchLimitOverlay.classList.remove('hidden');
      this.touchLimitOverlay.setAttribute('aria-hidden', 'false');
    }
    this.pushBackGuard('touch-limit');
    this.requestRender(10);
  }

  /**
   * Hides the Touch Limit modal cleanly.
   */
  hideTouchLimitModal() {
    if (this.touchLimitOverlay) {
      this.touchLimitOverlay.classList.add('hidden');
      this.touchLimitOverlay.setAttribute('aria-hidden', 'true');
    }
  }

  /**
   * Restarts the current level from original block layout and resets touches to totalBlocks * 3,
   * without touching coins, Gift Progress, or completed levels.
   */
  restartCurrentLevelFromTouchLimit() {
    this._pendingTouchLimitCheck = false;
    this.hideTouchLimitModal();
    const levelData = gameState.getCurrentLevelData();
    const activeLayout = upgradeLayoutWithMultiCellBlocks(levelData.level, levelData.layout);
    touchChallengeSystem.restartLevel(levelData.level, activeLayout);
    gameState.clearCurrentLevelAttemptState();
    this.loadLevel(levelData);
  }

  /**
   * Handles Android hardware/gesture Back button (popstate & WebView backbutton) safely:
   * 1. Dismisses open modals first (Settings, then Gift).
   * 2. If Level Complete modal is open, preserves completion without corrupting progress.
   * 3. During active gameplay, safely pauses instead of resetting progress or exiting abruptly.
   */
  initBackNavigationHandler() {
    this._hasBackGuard = false;

    const handleBackAction = (e) => {
      this._hasBackGuard = false;

      const isVisible = (el) => Boolean(el && !el.classList.contains('hidden'));

      if (isVisible(this.settingsOverlay)) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        audioSystem.playTap();
        this.closeSettingsModal();
        return;
      }

      if (isVisible(this.storeOverlay)) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        audioSystem.playTap();
        this.closeStoreModal();
        return;
      }

      if (isVisible(this.giftOverlay)) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        audioSystem.playTap();
        this.closeGiftModal();
        return;
      }

      if (isVisible(this.modalOverlay)) {
        // Level complete modal is open; do not reset level or lose rewards
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        this.pushBackGuard('complete');
        return;
      }

      if (isVisible(this.touchLimitOverlay)) {
        // Touch limit modal requires explicit Watch Video or Restart Level choice
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        this.pushBackGuard('touch-limit');
        return;
      }

      // Active gameplay: first back press safely pauses instead of sudden exit
      if (!this.isGamePaused) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        this.togglePause();
        this.pushBackGuard('paused');
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('popstate', handleBackAction);
    }
    if (typeof document !== 'undefined') {
      // Cordova / Capacitor Android WebView backbutton compatibility
      document.addEventListener('backbutton', handleBackAction, false);
    }
  }

  initThemeToggle() {
    const themeParam = new URLSearchParams(window.location.search).get('theme');
    const savedTheme =
      themeParam === 'dark' || themeParam === 'light'
        ? themeParam
        : localStorage.getItem('blockway_color_mode') || 'light';
    this.applyThemeMode(savedTheme);

    if (this.btnThemeToggle) {
      this.btnThemeToggle.addEventListener('click', () => {
        audioSystem.playTap();
        const nextMode = this.currentThemeMode === 'dark' ? 'light' : 'dark';
        this.applyThemeMode(nextMode);
      });
    }
  }

  applyThemeMode(mode) {
    this.currentThemeMode = mode;
    try {
      localStorage.setItem('blockway_color_mode', mode);
    } catch (e) {}

    const isDark = mode === 'dark';
    if (this.frame) {
      this.frame.classList.toggle('theme-dark', isDark);
    }

    if (this.themeToggleGlyph) {
      this.themeToggleGlyph.innerHTML = isDark ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><line x1="12" y1="1.5" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22.5"/><line x1="1.5" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22.5" y2="12"/><line x1="4.5" y1="4.5" x2="6.3" y2="6.3"/><line x1="17.7" y1="17.7" x2="19.5" y2="19.5"/><line x1="4.5" y1="19.5" x2="6.3" y2="17.7"/><line x1="17.7" y1="6.3" x2="19.5" y2="4.5"/></svg>' : '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>';
    }

    if (this.btnThemeToggle) {
      this.btnThemeToggle.setAttribute(
        'title',
        isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'
      );
      this.btnThemeToggle.setAttribute(
        'aria-label',
        isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'
      );
    }

    // Keep 3D canvas transparent and sync equipped Store background (Light/Dark image + fog)
    this.applyStoreBackground();
    if (this.gameScene && typeof this.gameScene.getScene === 'function') {
      const scene = this.gameScene.getScene();
      if (scene) {
        scene.background = null;
        if (scene.fog && scene.fog.color && typeof scene.fog.color.setHex === 'function') {
          const bg = storeSystem.getEquippedBackgroundConfig();
          const fogHex = bg
            ? isDark
              ? bg.darkFogHex
              : bg.lightFogHex
            : isDark
              ? 0x1a2942
              : 0xe2ecfa;
          scene.fog.color.setHex(fogHex);
        }
      }
    }

    this.requestRender(10);
  }

  /**
   * Toggles game pause state and coordinates ActiveTimeTracker
   */
  togglePause() {
    this.isGamePaused = !this.isGamePaused;

    if (this.btnPause) {
      this.btnPause.classList.toggle('is-paused', this.isGamePaused);
      this.btnPause.setAttribute('aria-label', this.isGamePaused ? 'Resume' : 'Pause');
    }
    if (this.btnPauseGlyph) {
      this.btnPauseGlyph.innerHTML = this.isGamePaused
        ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg>'
        : '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.4"/><rect x="13.5" y="5" width="4" height="14" rx="1.4"/></svg>';
    }

    if (this.isGamePaused) {
      activeTimeTracker.pause();
      console.log('⏸ [BLOCKWAY] Game Paused (Active time tracking paused).');
    } else {
      activeTimeTracker.resume();
      console.log('▶ [BLOCKWAY] Game Resumed (Active time tracking resumed).');
    }
    this.requestRender(10);
  }

  /**
   * Syncs active button state on the Graphics Quality segmented selector.
   */
  syncGraphicsQualityButtons() {
    const group = document.getElementById('graphics-quality-group');
    if (!group) return;
    const buttons = group.querySelectorAll('.seg-btn');
    buttons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tier === this.graphicsTier);
    });
  }

  /**
   * Configures the interactive audio & haptic controls inside Settings menu
   */
  initSettingsModal() {
    const updateSliderFill = (sliderEl) => {
      if (!sliderEl) return;
      const min = Number(sliderEl.min || 0);
      const max = Number(sliderEl.max || 100);
      const val = Number(sliderEl.value || 0);
      const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
      sliderEl.style.setProperty('--slider-pct', `${pct}%`);
    };

    if (this.toggleSound) {
      this.toggleSound.checked = audioSystem.soundEnabled;
      if (this.sliderSound) this.sliderSound.disabled = !audioSystem.soundEnabled;
      if (this.labelSoundVol) {
        this.labelSoundVol.textContent = audioSystem.soundEnabled ? `${Math.round(audioSystem.soundVolume * 100)}%` : 'OFF';
      }
      this.toggleSound.addEventListener('change', (e) => {
        audioSystem.setSoundEnabled(e.target.checked);
        if (this.sliderSound) this.sliderSound.disabled = !e.target.checked;
        if (this.labelSoundVol) {
          this.labelSoundVol.textContent = e.target.checked ? `${this.sliderSound.value}%` : 'OFF';
        }
        if (e.target.checked) audioSystem.playTap();
      });
    }

    if (this.sliderSound) {
      this.sliderSound.value = Math.round(audioSystem.soundVolume * 100);
      updateSliderFill(this.sliderSound);
      if (this.labelSoundVol && audioSystem.soundEnabled) {
        this.labelSoundVol.textContent = `${this.sliderSound.value}%`;
      }

      this.sliderSound.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        updateSliderFill(this.sliderSound);
        if (this.labelSoundVol) this.labelSoundVol.textContent = `${val}%`;
        audioSystem.setSoundVolume(val / 100);
      });
      this.sliderSound.addEventListener('change', () => {
        audioSystem.playTap();
      });
    }

    if (this.toggleMusic) {
      this.toggleMusic.checked = false;
      this.toggleMusic.addEventListener('change', (e) => {
        audioSystem.setMusicEnabled(e.target.checked);
        if (this.sliderMusic) this.sliderMusic.disabled = !e.target.checked;
        if (this.labelMusicVol) this.labelMusicVol.textContent = e.target.checked ? `${this.sliderMusic.value}%` : 'OFF';
      });
    }

    if (this.sliderMusic) {
      this.sliderMusic.value = Math.round(audioSystem.musicVolume * 100);
      updateSliderFill(this.sliderMusic);
      if (this.labelMusicVol) this.labelMusicVol.textContent = `${this.sliderMusic.value}%`;

      this.sliderMusic.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        updateSliderFill(this.sliderMusic);
        if (this.labelMusicVol) this.labelMusicVol.textContent = `${val}%`;
        audioSystem.setMusicVolume(val / 100);
      });
    }

    if (this.toggleHaptics) {
      this.toggleHaptics.checked = haptics.enabled;
      this.toggleHaptics.addEventListener('change', (e) => {
        audioSystem.setHapticsEnabled(e.target.checked);
        if (e.target.checked) haptics.validMove();
      });
    }

    // Graphics Quality tier selector (Low / Med / High)
    const graphicsGroup = document.getElementById('graphics-quality-group');
    if (graphicsGroup) {
      this.syncGraphicsQualityButtons();
      graphicsGroup.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          audioSystem.playTap();
          if (btn.dataset.tier) {
            this.setGraphicsQuality(btn.dataset.tier);
          }
        });
      });
    }

    // Open Settings Modal
    if (this.btnSettings) {
      this.btnSettings.addEventListener('click', () => {
        audioSystem.playTap();
        activeTimeTracker.pause();
        if (this.settingsOverlay) {
          this.settingsOverlay.classList.remove('hidden');
          this.settingsOverlay.setAttribute('aria-hidden', 'false');
        }
        this.pushBackGuard('settings');
        this.requestRender(5);
      });
    }

    // Close Settings Modal
    const closeSettings = () => {
      audioSystem.playTap();
      this.closeSettingsModal();
    };

    if (this.btnSettingsX) this.btnSettingsX.addEventListener('click', closeSettings);
    if (this.btnCloseSettings) this.btnCloseSettings.addEventListener('click', closeSettings);

    // Replay Tutorial Option inside Settings
    const btnReplayTutorial = document.getElementById('btn-replay-tutorial');
    if (btnReplayTutorial) {
      btnReplayTutorial.addEventListener('click', () => {
        audioSystem.playTap();
        tutorialSystem.resetTutorial();
        closeSettings();
        const state = gameState.setLevel(1);
        this.loadLevel(state.levelData);
        this.requestRender(30);
      });
    }

    // Reset Game Progress Option inside Settings (double-tap confirmation)
    const btnResetProgress = document.getElementById('btn-reset-progress');
    if (btnResetProgress) {
      let confirmResetTimer = null;
      btnResetProgress.addEventListener('click', () => {
        audioSystem.playTap();
        if (!btnResetProgress.classList.contains('is-confirm')) {
          btnResetProgress.classList.add('is-confirm');
          btnResetProgress.textContent = 'CONFIRM?';
          confirmResetTimer = setTimeout(() => {
            btnResetProgress.classList.remove('is-confirm');
            btnResetProgress.textContent = 'RESET';
          }, 2600);
          return;
        }
        if (confirmResetTimer) clearTimeout(confirmResetTimer);
        btnResetProgress.classList.remove('is-confirm');
        btnResetProgress.textContent = 'RESET';
        tutorialSystem.resetTutorial();
        storeSystem.reset();
        this.applyStoreBackground();
        this.renderBoosterBar();
        this.closeSettingsModal();
        const freshState = gameState.resetProgress();
        this.loadLevel(freshState.levelData);
        this.requestRender(30);
      });
    }
  }

  /**
   * Opens the Block-Based Gift Progress & 100% Gift Open Page
   * @param {{ fromVictory?: boolean }} [options]
   */
  openGiftModal({ fromVictory = false } = {}) {
    const giftTitle = document.getElementById('gift-modal-title');
    const giftSubtitle = document.getElementById('gift-modal-subtitle');
    this._advanceAfterGiftClaim = Boolean(fromVictory);

    const state = gameState.getState();
    const giftStatus = state.giftStatus;
    const pct = Math.min(100, Math.max(0, Math.round((giftStatus && giftStatus.progress) || 0)));
    const levelData = state.levelData;
    const blockCount = levelData && levelData.layout ? levelData.layout.length : 10;
    const tier = getGiftTier(blockCount);
    const uniqueWrongs = gameState.getUniqueWrongBlocksCount();
    const projected = calculateLevelGiftProgress(blockCount, uniqueWrongs);
    const isCurrentLevelAlreadyCompleted = Array.isArray(state.completedLevels)
      ? state.completedLevels.includes(state.currentLevel)
      : false;

    if (this.giftBoxIcon) {
      this.giftBoxIcon.classList.remove('is-opened');
    }
    if (this.giftRewardBox) {
      this.giftRewardBox.classList.add('hidden');
    }
    if (this.giftModalProgressPct) {
      this.giftModalProgressPct.textContent = `${pct}% / 100%`;
    }
    if (this.giftModalProgressBar) {
      this.giftModalProgressBar.style.width = `${giftStatus && giftStatus.isGiftReady ? 100 : pct}%`;
    }

    if (this.giftBlockInfo) {
      if (giftStatus && giftStatus.isGiftReady) {
        this.giftBlockInfo.innerHTML =
          `<strong>100% Milestone Reached!</strong><br>` +
          `Tap <b>OPEN GIFT</b> below to unwrap your Coins &amp; reset the meter for the next Gift.`;
      } else if (isCurrentLevelAlreadyCompleted) {
        this.giftBlockInfo.innerHTML =
          `<strong>Level ${state.currentLevel} (${blockCount} Blocks)</strong> • Already Cleared (+0% replay).<br>` +
          `Play the next new level (or tap <b>Reset</b> in Settings) to earn <b>+${tier.normalProgress}%</b>!`;
      } else {
        this.giftBlockInfo.innerHTML =
          `<strong>Level ${state.currentLevel} (${blockCount} Blocks • Tier ${tier.minBlocks}–${tier.maxBlocks})</strong><br>` +
          `Clear reward: <b>+${projected.netProgress}%</b> (${tier.normalProgress}% base − ${tier.penaltyPerWrongBlock}% × ${uniqueWrongs} mistakes)`;
      }
    }

    if (giftStatus && giftStatus.isGiftReady) {
      if (giftTitle) giftTitle.textContent = 'GIFT READY!';
      if (giftSubtitle) giftSubtitle.textContent = '100% Progress Reached! Tap to open!';
      if (this.btnOpenGift) {
        this.btnOpenGift.classList.remove('hidden');
        this.btnOpenGift.classList.add('is-gift-unlock');
        this.btnOpenGift.innerHTML = '<span>OPEN GIFT</span> <span class="btn-arrow">🎁</span>';
      }
      if (this.btnClaimGift) this.btnClaimGift.classList.add('hidden');
    } else {
      if (giftTitle) giftTitle.textContent = 'GIFT PROGRESS';
      if (giftSubtitle) {
        giftSubtitle.textContent = `${pct}% Complete — Solve new levels to reach 100%!`;
      }
      if (this.btnOpenGift) {
        this.btnOpenGift.classList.remove('hidden', 'is-gift-unlock');
        this.btnOpenGift.innerHTML = '<span>KEEP PLAYING</span> <span class="btn-arrow">➔</span>';
      }
      if (this.btnClaimGift) this.btnClaimGift.classList.add('hidden');
    }

    if (this.giftOverlay) {
      this.giftOverlay.classList.remove('hidden');
      this.giftOverlay.setAttribute('aria-hidden', 'false');
      this.pushBackGuard('gift');
      this.requestRender(5);
    }
  }

  /**
   * Configures the Gift opening and reward reveal
   */
  initGiftModal() {
    const giftSubtitle = document.getElementById('gift-modal-subtitle');
    const giftRewardAmount = document.querySelector('.gift-reward-amount');

    // Open Gift Modal on tapping the top HUD gift pill
    if (this.giftPill) {
      this.giftPill.addEventListener('click', () => {
        audioSystem.playTap();
        activeTimeTracker.recordInteraction();
        this.openGiftModal({ fromVictory: false });
      });
    }

    // Close Gift modal via top-right X
    if (this.btnGiftX) {
      this.btnGiftX.addEventListener('click', () => {
        audioSystem.playTap();
        this.closeGiftModal();
      });
    }

    // Open Gift Action (or Keep Playing if not yet unlocked)
    if (this.btnOpenGift) {
      this.btnOpenGift.addEventListener('click', () => {
        const state = gameState.getState();
        const giftStatus = state.giftStatus;

        if (giftStatus && giftStatus.isGiftReady) {
          audioSystem.playGiftOpen();
          haptics.giftOpen();

          const expectedCoins = 250 + ((giftStatus.claimedGiftsCount + 1) * 25);
          if (giftRewardAmount) {
            giftRewardAmount.textContent = `+${expectedCoins.toLocaleString()} COINS & GIFT BONUS 🎁`;
          }
          if (giftSubtitle) {
            giftSubtitle.textContent = '🎉 Milestone Reward Unlocked!';
          }
          if (this.giftBoxIcon) {
            this.giftBoxIcon.classList.remove('is-opened');
            void this.giftBoxIcon.offsetWidth;
            this.giftBoxIcon.classList.add('is-opened');
          }
          if (this.giftRewardBox) this.giftRewardBox.classList.remove('hidden');
          if (this.btnOpenGift) this.btnOpenGift.classList.add('hidden');
          if (this.btnClaimGift) {
            this.btnClaimGift.classList.remove('hidden');
            this.btnClaimGift.innerHTML = this._advanceAfterGiftClaim
              ? '<span>CLAIM &amp; NEXT LEVEL</span> <span class="btn-arrow">➔</span>'
              : '<span>CLAIM REWARD</span> <span class="btn-arrow">➔</span>';
          }
          this.requestRender(10);
        } else {
          audioSystem.playTap();
          this._advanceAfterGiftClaim = false;
          this.closeGiftModal();
        }
      });
    }

    // Claim Reward Action
    if (this.btnClaimGift) {
      this.btnClaimGift.addEventListener('click', () => {
        gameState.claimMysteryGift();
        audioSystem.playCoinReward();
        this.closeGiftModal();
      });
    }
  }

  /**
   * Updates top HUD values from GameState
   * @param {Object} state
   */
  renderHUD(state) {
    if (state.levelData) {
      const lvlNum = state.levelData.level || state.currentLevel || 1;
      let rawTitle = state.levelData.name ? String(state.levelData.name) : '';
      // Remove redundant "Level N:" prefix and trailing level index, replace underscores
      rawTitle = rawTitle
        .replace(/^Level\s+\d+\s*:\s*/i, '')
        .replace(new RegExp(`\\s+${lvlNum}$`), '')
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const levelLabel = `LEVEL ${lvlNum}`;
      const titleLabel = (rawTitle || `STAGE ${lvlNum}`).toUpperCase();

      if (this.levelNumberEl && this.levelSubtitleEl) {
        this.levelNumberEl.textContent = levelLabel;
        this.levelSubtitleEl.textContent = titleLabel;
        if (this.levelDisplay) {
          const fullDesc = rawTitle ? `${levelLabel}: ${titleLabel}` : levelLabel;
          this.levelDisplay.setAttribute('title', fullDesc);
          this.levelDisplay.setAttribute('aria-label', fullDesc);
        }
      } else if (this.levelDisplay) {
        this.levelDisplay.textContent = state.levelData.name.toUpperCase();
      }
    }
    if (this.coinCounter) {
      this.coinCounter.textContent = Number(state.coins).toLocaleString();
    }
    if (this.storeCoinBalance) {
      this.storeCoinBalance.textContent = Number(state.coins).toLocaleString();
    }
    this.renderBoosterBar();

    // Update Gift Progress in HUD & live amber bar fill
    const giftStatus = state.giftStatus;
    const giftPct = Math.min(100, Math.max(0, Math.round((giftStatus && giftStatus.progress) || 0)));

    if (this.giftFillEl) {
      this.giftFillEl.style.width = `${giftStatus && giftStatus.isGiftReady ? 100 : giftPct}%`;
    }

    if (this.giftStatusText && giftStatus) {
      if (giftStatus.isGiftReady) {
        this.giftStatusText.textContent = 'READY!';
      } else {
        this.giftStatusText.textContent = `${giftPct}%`;
      }
    }

    if (this.giftPill) {
      if (giftStatus && giftStatus.isGiftReady) {
        this.giftPill.classList.add('gift-ready');
        this.giftPill.setAttribute('aria-label', 'Gift Ready! Tap to open');
      } else {
        this.giftPill.classList.remove('gift-ready');
        this.giftPill.setAttribute('aria-label', `Gift Progress: ${giftPct}%`);
      }
    }
  }

  /**
   * Cancels any active completion reward count-up animation cleanly.
   */
  cancelCompletionAnimation() {
    if (this._completionAnimRafId !== null) {
      cancelAnimationFrame(this._completionAnimRafId);
      this._completionAnimRafId = null;
    }
  }

  /**
   * Animates the earned coins and gift progress rolling into updated totals.
   * @param {ReturnType<typeof buildLevelCompleteViewModel>} viewModel
   */
  animateLevelCompleteRewards(viewModel) {
    this.cancelCompletionAnimation();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyFrame = (frame) => {
      if (this.rewardCoinTotal) {
        this.rewardCoinTotal.textContent = frame.coinDisplayText;
        if (frame.coinSettled && !viewModel.coins.isZero && !viewModel.isReopened) {
          this.rewardCoinTotal.classList.add('is-settled');
        }
      }
      if (this.rewardGiftTotal) {
        this.rewardGiftTotal.textContent = frame.giftDisplayText;
        if (frame.giftSettled && !viewModel.gift.isZero && !viewModel.isReopened) {
          this.rewardGiftTotal.classList.add('is-settled');
        }
      }
      if (this.rewardGiftBar) {
        this.rewardGiftBar.style.width = `${frame.giftDisplayTotal}%`;
      }
      if (this.rewardGiftCard) {
        this.rewardGiftCard.classList.toggle(
          'is-gift-ready',
          frame.giftSettled && (viewModel.gift.isGiftReady || viewModel.gift.justUnlocked || viewModel.gift.totalAfter >= 100)
        );
      }
    };

    if (prefersReducedMotion || viewModel.isReopened || (viewModel.coins.isZero && viewModel.gift.isZero)) {
      applyFrame(computeCompletionAnimationFrame(viewModel, Infinity, true));
      return;
    }

    // Apply initial pre-rollup state cleanly at t = 0
    applyFrame(computeCompletionAnimationFrame(viewModel, 0, false));

    const startTime = performance.now();
    const step = (now) => {
      const elapsed = now - startTime;
      const frame = computeCompletionAnimationFrame(viewModel, elapsed, false);
      applyFrame(frame);

      if (!frame.done) {
        this._completionAnimRafId = requestAnimationFrame(step);
      } else {
        this._completionAnimRafId = null;
      }
    };

    this._completionAnimRafId = requestAnimationFrame(step);
  }

  /**
   * Shows the Level Completed celebration modal and processes rewards & gift progress.
   * Guards against duplicate reward calculation if reopened on the same completed run.
   */
  showLevelCompleteModal() {
    this._pendingTouchLimitCheck = false;
    this.hideTouchLimitModal();

    const initialState = gameState.getState();
    const initialLevelData = initialState.levelData;
    const currentLevel = initialLevelData ? initialLevelData.level : initialState.currentLevel;

    // Prevent duplicate completion processing if the modal is reopened for the same level run
    const isReopened = Boolean(
      this._activeCompletionSession &&
      this._activeCompletionSession.level === currentLevel
    );

    let summary;
    let levelData;
    if (isReopened) {
      summary = this._activeCompletionSession.summary;
      levelData = this._activeCompletionSession.levelData;
    } else {
      levelData = initialLevelData;
      summary = gameState.completeCurrentLevel();
      const adOfferEligible = shouldOffer2xCoinAd(
        currentLevel,
        summary.coinsAwarded,
        summary.isFirstClear
      );
      this._activeCompletionSession = {
        level: currentLevel,
        summary,
        levelData,
        adOfferEligible,
        adBonusClaimed: false,
      };

      console.log(
        `🏆 [BLOCKWAY] Level ${levelData.level} Complete! (Blocks: ${levelData.layout.length}, Mistakes: ${summary.mistakes}, First Clear: ${summary.isFirstClear})`
      );

      // Play celebration audio and haptic feedback only on initial completion display
      audioSystem.playLevelComplete();
      if (summary.coinsAwarded > 0) {
        setTimeout(() => audioSystem.playCoinReward(), 220);
      }
    }

    // Read authoritative updated saved balances from GameState / GiftSystem
    const updatedState = gameState.getState();
    const liveGiftStatus = giftSystem.getStatus(currentLevel);

    const viewModel = buildLevelCompleteViewModel({
      levelData,
      summary,
      liveCoins: updatedState.coins,
      liveGiftStatus,
      isReopened,
    });

    // Update modal title & replay/clear subtitle
    if (this.modalLevelTitle) {
      this.modalLevelTitle.textContent = viewModel.levelTitle;
    }
    if (this.victorySubtitle) {
      this.victorySubtitle.textContent = viewModel.gift.isReplay
        ? 'Puzzle Cleared • Already Completed (Replay)'
        : 'Puzzle Cleared';
    }

    // Configure periodic 2X Coins Watch-Ad button strictly on eligible Bonus Levels (e.g. 4, 7, 10...)
    const session = this._activeCompletionSession;
    if (this.victoryAdOffer && this.btnWatchAd2x && this.btnWatchAdText) {
      if (session && session.adOfferEligible && (summary.coinsAwarded || 0) > 0) {
        const baseCoins = summary.coinsAwarded;
        const doubledCoins = baseCoins * 2;
        this.victoryAdOffer.classList.remove('hidden');
        if (session.adBonusClaimed) {
          this.btnWatchAd2x.disabled = true;
          this.btnWatchAd2x.classList.add('is-claimed');
          this.btnWatchAdText.textContent = `✓ 2X COINS CLAIMED (+${doubledCoins.toLocaleString()})`;
        } else {
          this.btnWatchAd2x.disabled = false;
          this.btnWatchAd2x.classList.remove('is-claimed');
          this.btnWatchAdText.textContent = `WATCH AD — CLAIM 2X COINS (+${doubledCoins.toLocaleString()})`;
        }
      } else {
        this.victoryAdOffer.classList.add('hidden');
      }
    }

    // Mount / refresh bottom Banner Ad slot
    adRewardSystem.renderVictoryBanner(this.victoryAdBannerSlot, currentLevel);

    // Update Coins Card ("This Level")
    if (this.rewardCoinText) {
      const displayCoinsText =
        session && session.adBonusClaimed && (summary.coinsAwarded || 0) > 0
          ? `+${(summary.coinsAwarded * 2).toLocaleString()} Coins (2X!)`
          : viewModel.coins.earnedText;
      this.rewardCoinText.textContent = displayCoinsText;
      this.rewardCoinText.classList.remove('is-coins-positive', 'is-zero');
      // Force CSS animation restart on fresh completion
      void this.rewardCoinText.offsetWidth;
      this.rewardCoinText.classList.add(viewModel.coins.isZero ? 'is-zero' : 'is-coins-positive');
    }
    if (this.rewardCoinTotal) {
      this.rewardCoinTotal.classList.remove('is-settled');
    }

    // Update Gift Progress Card ("This Level")
    if (this.rewardGiftText) {
      this.rewardGiftText.textContent = viewModel.gift.earnedText;
      this.rewardGiftText.classList.remove('is-gift-positive', 'is-zero');
      void this.rewardGiftText.offsetWidth;
      this.rewardGiftText.classList.add(viewModel.gift.isZero ? 'is-zero' : 'is-gift-positive');
    }
    if (this.rewardGiftTotal) {
      this.rewardGiftTotal.classList.remove('is-settled');
    }

    // Highlight primary CTA as OPEN GIFT when 100% Gift Progress is reached
    if (this.btnNextLevel) {
      if (viewModel.gift.isGiftReady) {
        this.btnNextLevel.classList.add('is-gift-unlock');
        this.btnNextLevel.innerHTML = '<span>OPEN GIFT (100%)</span> <span class="btn-arrow">🎁</span>';
      } else {
        this.btnNextLevel.classList.remove('is-gift-unlock');
        this.btnNextLevel.innerHTML = '<span>NEXT LEVEL</span> <span class="btn-arrow">➔</span>';
      }
    }

    // Display modal overlay with smooth CSS animation
    if (this.modalOverlay) {
      this.modalOverlay.classList.remove('hidden');
      this.modalOverlay.setAttribute('aria-hidden', 'false');
    }

    // Run synchronized coin & gift progress rollup animations
    this.animateLevelCompleteRewards(viewModel);
  }

  /**
   * Loads a specific puzzle level, builds the 3D grid, and resets gameplay systems
   * @param {Object} levelData
   */
  loadLevel(levelData) {
    this.cancelCompletionAnimation();
    this._activeCompletionSession = null;
    this._pendingTouchLimitCheck = false;
    this.hideTouchLimitModal();

    // Hide victory modal
    if (this.modalOverlay) {
      this.modalOverlay.classList.add('hidden');
      this.modalOverlay.setAttribute('aria-hidden', 'true');
    }

    // Start fresh active gameplay time tracking for this level
    activeTimeTracker.startLevel(levelData.level);

    // 1. Apply unlocked rectangular block progression & build 3D blocks
    const activeLayout = upgradeLayoutWithMultiCellBlocks(levelData.level, levelData.layout);
    this.gameScene.puzzleStructure.setColor(levelData.color);
    this.gameScene.puzzleStructure.buildStructure(activeLayout);
    this.gameScene.puzzleStructure.applySkin(
      storeSystem.getEffectiveSkinForLevel(levelData.level),
      levelData.color
    );
    this.renderBoosterBar();

    // 2. Reset puzzle engine with newly generated blocks
    this.puzzleEngine.reset(this.gameScene.puzzleStructure);

    // 3. Update selection system target structure
    this.selectionSystem.setTargetStructure(this.gameScene.puzzleStructure);

    // 4. Smoothly calculate framing camera position, ground shadow, & dynamic shadow camera frustum
    const bounds = this.gameScene.puzzleStructure.getBounds();
    this._currentPuzzleBounds = bounds;
    this.gameScene.updateGroundShadow(bounds.minY - 0.2);
    this.gameScene.updateShadowCamera(bounds);
    this.requestShadowUpdate();

    this.applyResponsiveCameraFraming(true);

    // 4b. Restore or initialize Touch Challenge state & remove previously cleared/exiting blocks
    const tcInit = touchChallengeSystem.initOrRestoreLevel(levelData.level, activeLayout);
    this.gameScene.puzzleStructure.applySavedClearedBlocks(tcInit.removedKeys);
    this.renderTouchCounter();

    if (this.gameScene.puzzleStructure.getRemainingCount() === 0) {
      this.puzzleEngine.isLevelCompleted = true;
      this.selectionSystem?.setEnabled(false);
      this.requestRender(30);
      this.showLevelCompleteModal();
      return;
    }

    if (tcInit.status.isDepleted) {
      this.selectionSystem?.setEnabled(false);
      this.showTouchLimitModal();
    } else {
      this.selectionSystem?.setEnabled(true);
    }

    // 5. Check and activate interactive first-time tutorial on Level 1
    tutorialSystem.checkStart(this.gameScene.puzzleStructure, levelData.level);

    this.updateUndoButtonState();

    // Request render frames for the newly loaded puzzle layout
    this.requestRender(30);

    console.log(
      `🎮 [BLOCKWAY] Loaded ${levelData.name} (${levelData.colorHex}) with ${levelData.layout.length} blocks.`
    );
  }

  /**
   * Computes and applies responsive camera distance across Mobile, Tablet, and Laptop screens.
   * Preserves the user's current orbit viewing angle when resizing mid-game.
   * @param {boolean} [resetAngle=false]
   */
  applyResponsiveCameraFraming(resetAngle = false) {
    if (!this.camera || !this.controls || !this._currentPuzzleBounds) return;

    const span = Math.max(this._currentPuzzleBounds.maxSpan, 2.2);
    const aspect = this.camera.aspect || 0.46;
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov || 45);
    const tanHalfV = Math.tan(fovRad / 2);
    const minTanHalf = Math.min(tanHalfV, tanHalfV * aspect);
    const factor = aspect < 0.7 ? 0.78 : 0.72;
    const fitDistance = (span * factor) / Math.max(minTanHalf, 0.12);
    const distance = Math.max(5.8, span * 2.15, fitDistance);

    this.controls.target.set(0, 0, 0);

    if (resetAngle) {
      this.camera.position.set(0, distance * 0.52, distance * 0.85);
    } else {
      const dir = this.camera.position.clone().sub(this.controls.target);
      if (dir.lengthSq() > 0.0001) {
        dir.normalize().multiplyScalar(distance);
        this.camera.position.copy(this.controls.target).add(dir);
      } else {
        this.camera.position.set(0, distance * 0.52, distance * 0.85);
      }
    }

    this.camera.far = Math.max(100.0, distance * 4.0);
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = Math.max(2.5, span * 0.7);
    this.controls.maxDistance = Math.max(12.0, distance * 1.65);

    const scene = this.gameScene?.getScene?.();
    if (scene && scene.fog) {
      scene.fog.near = Math.max(20, this.controls.maxDistance * 1.4);
      scene.fog.far = Math.max(45, this.controls.maxDistance * 2.6);
    }

    this.controls.update();
  }

  /**
   * Handles responsive resizing across Mobile, Tablet, and Laptop viewports
   */
  initResizeHandler() {
    const onResize = () => {
      const width = this.frame.clientWidth;
      const height = this.frame.clientHeight;

      if (width === 0 || height === 0) return;

      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.applyResponsiveCameraFraming(false);

      if (!this._isContextLost && this.renderer) {
        if (this.graphicsProfile) {
          this.renderer.setPixelRatio(this.graphicsProfile.pixelRatio);
        }
        this.renderer.setSize(width, height, false);
        this.requestRender(5);
      }
    };

    if (window.ResizeObserver) {
      const resizeObserver = new ResizeObserver(() => onResize());
      resizeObserver.observe(this.frame);
    } else {
      window.addEventListener('resize', onResize);
    }

    onResize();
  }

  /**
   * Main animation and render loop with Phase 1 On-Demand Rendering
   */
  animate() {
    requestAnimationFrame(this.animate);

    // Skip processing and rendering if tab/window is hidden or WebGL context is currently lost
    if ((typeof document !== 'undefined' && document.hidden) || this._isContextLost) {
      return;
    }

    const delta = this.clock.getDelta();

    // 1. Update active gameplay time tracker
    if (activeTimeTracker) {
      activeTimeTracker.update();
    }

    // 2. Update camera controls damping (OrbitControls.update() returns true while moving, false at rest)
    let controlsActive = false;
    if (this.controls) {
      controlsActive = this.controls.update();
      if (controlsActive) {
        this.requestRender(3);
      }
    }

    // 3. Update scene animations
    if (this.gameScene) {
      this.gameScene.update(delta);
    }

    // 4. Update active block movements and wiggle animations
    let animationsActive = false;
    if (this.puzzleEngine) {
      const hadAnimations = this.puzzleEngine.hasActiveAnimations();
      if (hadAnimations) {
        this.puzzleEngine.update(delta);
        // Re-check after update in case an animation just completed or spawned
        animationsActive = this.puzzleEngine.hasActiveAnimations();
        this.requestRender(3);
        this.requestShadowUpdate();
      }

      if (
        this._pendingTouchLimitCheck &&
        !this.puzzleEngine.isLevelCompleted &&
        !this.puzzleEngine.hasActiveAnimations()
      ) {
        this._pendingTouchLimitCheck = false;
        this.showTouchLimitModal();
      }
    }

    // 5. Update interactive tutorial subtle pulsing
    let tutorialActive = false;
    if (tutorialSystem && tutorialSystem.hasActivePulse()) {
      tutorialSystem.update(delta);
      tutorialActive = true;
      this.requestRender(3);
    }

    // 6. Check modal overlay and pause state
    const isModalOpen = this.isAnyModalOpen();

    // If a modal is open, suspend 3D rendering unless blocks are still actively animating out
    if (isModalOpen && !animationsActive) {
      return;
    }

    // If game is paused via Pause button, suspend 3D rendering unless camera is damping or blocks are animating
    if (this.isGamePaused && !animationsActive && !controlsActive) {
      return;
    }

    // 7. Render frame only if dirty frames remain, pacing max FPS to <= 60Hz on 90Hz/120Hz/144Hz panels
    if (this._dirtyFrames > 0) {
      const now = performance.now();
      if (now - this._lastRenderTime >= 15.0) {
        this._lastRenderTime = now;
        this._dirtyFrames--;
        this.renderer.render(this.gameScene.getScene(), this.camera);
      }
    }
  }
}

// Bootstrap application on DOM ready
window.addEventListener('DOMContentLoaded', () => {
  new BlockwayApp();
  console.log('🚀 [BLOCKWAY] Initialized Vite + Three.js foundation.');
});
