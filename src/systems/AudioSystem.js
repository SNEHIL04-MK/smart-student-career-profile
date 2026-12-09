/**
 * BLOCKWAY — Studio Audio System
 * High-performance Web Audio API engine with preloaded sound effects,
 * polyphony rate limiting, background music looping, and persistent volume controls.
 */

import { haptics } from './Haptics.js';

class AudioSystemManager {
  constructor() {
    this.soundEnabled = true;
    this.soundVolume = 0.85;
    this.musicEnabled = false; // Background music and ambient sounds temporarily disabled
    this.musicVolume = 0.50;

    // Web Audio API context and gain nodes
    this.audioContext = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;

    // Preloaded audio buffer cache
    this.soundBuffers = new Map();
    this.isPreloaded = false;

    // Music voice tracking
    this.currentMusicSource = null;

    // Rate limiting to prevent audio clipping during rapid clicks
    this.lastPlayTime = new Map();

    // Musical combo pitch escalation for consecutive valid block clears
    this._validMoveStreak = 0;
    this._lastValidMoveTime = 0;

    this.loadSettings();
    this.setupUnlockListeners();
  }

  /**
   * Loads saved settings from localStorage
   */
  loadSettings() {
    try {
      const saved = localStorage.getItem('blockway_audio_settings');
      if (saved) {
        const data = JSON.parse(saved);
        if (typeof data.soundEnabled === 'boolean') this.soundEnabled = data.soundEnabled;
        if (typeof data.soundVolume === 'number') this.soundVolume = Math.max(0, Math.min(1, data.soundVolume));
        // Ambient background music is disabled
        this.musicEnabled = false;
        if (typeof data.musicVolume === 'number') this.musicVolume = Math.max(0, Math.min(1, data.musicVolume));
      }
    } catch (e) {
      // Fallback
    }
  }

  /**
   * Persists settings to localStorage
   */
  saveSettings() {
    try {
      const data = {
        soundEnabled: this.soundEnabled,
        soundVolume: this.soundVolume,
        musicEnabled: this.musicEnabled,
        musicVolume: this.musicVolume,
        hapticsEnabled: haptics.enabled,
      };
      localStorage.setItem('blockway_audio_settings', JSON.stringify(data));
    } catch (e) {}
  }

  /**
   * Initializes the AudioContext on first user gesture
   */
  initContext() {
    if (this.audioContext) return;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.audioContext = new AudioCtx();

      // Master Gain + Gentle Mastering Limiter for mobile speaker clarity
      this.masterGain = this.audioContext.createGain();
      if (typeof this.audioContext.createDynamicsCompressor === 'function') {
        this.compressor = this.audioContext.createDynamicsCompressor();
        this.compressor.threshold.value = -10;
        this.compressor.knee.value = 12;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.003;
        this.compressor.release.value = 0.15;
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.audioContext.destination);
      } else {
        this.masterGain.connect(this.audioContext.destination);
      }

      // SFX Gain Node
      this.sfxGain = this.audioContext.createGain();
      this.sfxGain.gain.value = this.soundEnabled ? this.soundVolume : 0.0;
      this.sfxGain.connect(this.masterGain);

      // Music Gain Node
      this.musicGain = this.audioContext.createGain();
      this.musicGain.gain.value = this.musicEnabled ? this.musicVolume : 0.0;
      this.musicGain.connect(this.masterGain);

      this.preloadSounds();
    } catch (e) {
      console.warn('[AudioSystem] Web Audio API initialization failed:', e);
    }
  }

  /**
   * Registers user interaction listeners to unlock AudioContext on browsers requiring user gestures
   */
  setupUnlockListeners() {
    if (typeof window === 'undefined') return;

    const unlock = () => {
      this.initContext();
      if (this.audioContext && this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }
      // Remove listeners once unlocked
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  /**
   * Preloads and decodes all sound effects into memory buffers
   */
  async preloadSounds() {
    if (!this.audioContext || this.isPreloaded) return;
    if (this._preloadPromise) return this._preloadPromise;

    const soundFiles = [
      { id: 'tap', url: '/audio/tap.wav?v=hifi4' },
      { id: 'valid_move', url: '/audio/valid_move.wav?v=hifi4' },
      { id: 'invalid_move', url: '/audio/invalid_move.wav?v=hifi4' },
      { id: 'collision', url: '/audio/collision.wav?v=hifi4' },
      { id: 'level_complete', url: '/audio/level_complete.wav?v=hifi4' },
      { id: 'next_level', url: '/audio/next_level.wav?v=hifi4' },
      { id: 'gift_open', url: '/audio/gift_open.wav?v=hifi4' },
      { id: 'coin_reward', url: '/audio/coin_reward.wav?v=hifi4' },
      { id: 'ambient_music', url: '/audio/ambient_music.wav' },
    ];

    this._preloadPromise = Promise.all(
      soundFiles.map(async (item) => {
        try {
          const resp = await fetch(item.url);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const arrayBuf = await resp.arrayBuffer();
          const audioBuf = await this.audioContext.decodeAudioData(arrayBuf);
          this.soundBuffers.set(item.id, audioBuf);
        } catch (err) {
          console.warn(`[AudioSystem] Failed to preload sound: ${item.id}`, err);
        }
      })
    ).then(() => {
      this.isPreloaded = true;
      console.log(`✅ [AudioSystem] Preloaded ${this.soundBuffers.size} hi-fi stereo audio buffers.`);
    });

    return this._preloadPromise;
  }

  /**
   * Plays a preloaded sound effect buffer with volume scaling and cooldown protection
   * @param {string} id
   * @param {Object} [options]
   * @param {number} [options.volume=1.0]
   * @param {number} [options.pitch=1.0]
   * @param {number} [options.cooldown=30] - Minimum ms between identical sounds
   */
  playSound(id, options = {}) {
    if (!this.soundEnabled) return;

    this.initContext();
    if (!this.audioContext) return;
    if (this.audioContext.state === 'suspended' && typeof this.audioContext.resume === 'function') {
      this.audioContext.resume().catch(() => {});
    }

    // Rate-limit identical sounds
    const now = performance.now();
    const cooldown = options.cooldown || 25;
    const last = this.lastPlayTime.get(id) || 0;
    if (now - last < cooldown) return;
    this.lastPlayTime.set(id, now);

    const playBuffer = (buffer) => {
      try {
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;

        if (options.pitch) {
          source.playbackRate.value = options.pitch;
        }

        const voiceGain = this.audioContext.createGain();
        const vol = options.volume !== undefined ? options.volume : 1.0;
        voiceGain.gain.value = vol;

        source.connect(voiceGain);
        voiceGain.connect(this.sfxGain);

        source.start(0);
      } catch (e) {
        console.warn('[AudioSystem] Error playing sound:', e);
      }
    };

    const buffer = this.soundBuffers.get(id);
    if (buffer) {
      playBuffer(buffer);
    } else if (this._preloadPromise) {
      const requestedAt = now;
      this._preloadPromise.then(() => {
        if (performance.now() - requestedAt < 350) {
          const loadedBuf = this.soundBuffers.get(id);
          if (loadedBuf) playBuffer(loadedBuf);
        }
      });
    }
  }

  // --- Specific Gameplay Sound Triggers ---

  /**
   * Short, soft selection sound + light haptic
   */
  playTap() {
    this.playSound('tap', { volume: 0.9, pitch: 0.98 + Math.random() * 0.04 });
    haptics.selection();
  }

  /**
   * Satisfying 3D movement and exit slide sound + musical combo escalation + valid haptic
   */
  playValidMove() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this._lastValidMoveTime < 1600) {
      this._validMoveStreak = Math.min(7, this._validMoveStreak + 1);
    } else {
      this._validMoveStreak = 0;
    }
    this._lastValidMoveTime = now;

    // Gentle ascending musical scale (+0 to +7 semitones) for consecutive clears
    const scaleRatios = [1.0, 1.0595, 1.1225, 1.1892, 1.2599, 1.3348, 1.4142, 1.4983];
    const pitch = scaleRatios[this._validMoveStreak] || 1.0;

    this.playSound('valid_move', { volume: 0.95, pitch });
    haptics.validMove();
  }

  /**
   * Short error sound + tactile buzz pattern
   */
  playInvalidMove() {
    this._validMoveStreak = 0;
    this.playSound('invalid_move', { volume: 0.9, cooldown: 100 });
    haptics.invalidMove();
  }

  /**
   * Subtle impact sound when blocked
   */
  playCollision() {
    this.playSound('collision', { volume: 0.75, cooldown: 100 });
  }

  /**
   * Premium achievement fanfare sound + celebration haptic pattern
   */
  playLevelComplete() {
    this.playSound('level_complete', { volume: 1.0 });
    haptics.levelComplete();
  }

  /**
   * Smooth transition sound on loading next level
   */
  playNextLevel() {
    this.playSound('next_level', { volume: 0.85 });
  }

  /**
   * Exciting magical opening sound + special haptic pattern
   */
  playGiftOpen() {
    this.playSound('gift_open', { volume: 1.0 });
    haptics.giftOpen();
  }

  /**
   * Pleasant coin collection chime sound
   */
  playCoinReward() {
    this.playSound('coin_reward', { volume: 0.9 });
  }

  // --- Ambient Background Music ---

  /**
   * Background music & ambient sound disabled
   */
  startMusic() {
    // Disabled per user request
    return;
  }

  /**
   * Stops background music smoothly
   */
  stopMusic() {
    if (!this.currentMusicSource) return;
    try {
      if (this.musicGain && this.audioContext) {
        this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, this.audioContext.currentTime);
        this.musicGain.gain.linearRampToValueAtTime(0, this.audioContext.currentTime + 0.5);
      }
      setTimeout(() => {
        if (this.currentMusicSource) {
          try {
            this.currentMusicSource.stop();
          } catch (e) {}
          this.currentMusicSource = null;
        }
      }, 550);
    } catch (e) {
      this.currentMusicSource = null;
    }
  }

  // --- Settings Control Methods ---

  setSoundEnabled(enabled) {
    this.soundEnabled = !!enabled;
    if (this.sfxGain && this.audioContext) {
      this.sfxGain.gain.setValueAtTime(
        this.soundEnabled ? this.soundVolume : 0.0,
        this.audioContext.currentTime
      );
    }
    this.saveSettings();
  }

  setSoundVolume(volume) {
    this.soundVolume = Math.max(0, Math.min(1, volume));
    if (this.sfxGain && this.audioContext && this.soundEnabled) {
      this.sfxGain.gain.setValueAtTime(this.soundVolume, this.audioContext.currentTime);
    }
    this.saveSettings();
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = false; // Ambient music disabled
    this.stopMusic();
    this.saveSettings();
  }

  setMusicVolume(volume) {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.musicGain && this.audioContext && this.musicEnabled) {
      this.musicGain.gain.setValueAtTime(this.musicVolume, this.audioContext.currentTime);
    }
    this.saveSettings();
  }

  setHapticsEnabled(enabled) {
    haptics.setEnabled(enabled);
    this.saveSettings();
  }
}

export const audioSystem = new AudioSystemManager();
