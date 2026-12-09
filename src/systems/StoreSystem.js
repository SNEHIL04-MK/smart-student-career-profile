/**
 * BLOCKWAY — In-Game Store & Inventory System
 *
 * Manages three distinct store categories with persistent localStorage state:
 * 1. Cube + Arrow Sets (combined 3D cube body & arrow marking themes)
 * 2. Background Themes (Light/Dark compatible ambient gradients)
 * 3. Smart Boosters (Rocket Clear & Gift Shield) + Free Ad Coin rewards
 */

export const STORE_CATEGORIES = [
  { id: 'skins', label: 'CUBE SETS', icon: '🧱' },
  { id: 'backgrounds', label: 'BACKGROUNDS', icon: '🎨' },
  { id: 'boosters', label: 'BOOSTERS', icon: '⚡' },
];

export const STORE_SKINS = [
  {
    id: 'classic',
    name: 'Cobalt Blue',
    desc: 'Default Cobalt Blue + crisp white arrows',
    price: 0,
    blockColor: 0x2563eb,
    previewBg: '#2563eb',
    arrowColor: 0xffffff,
    arrowPreview: '#ffffff',
    emissive: 0x000000,
    emissiveIntensity: 0.0,
    arrowEmissive: 0x000000,
    arrowEmissiveIntensity: 0.0,
    metalness: 0.08,
    roughness: 0.35,
  },
  {
    id: 'frost',
    name: 'Arctic Frost',
    desc: 'Frosted sky-ice cubes + crystal cyan arrows',
    price: 5000,
    adDiscountEligible: true,
    blockColor: 0x38bdf8,
    previewBg: '#38bdf8',
    arrowColor: 0xf0f9ff,
    arrowPreview: '#e0f2fe',
    emissive: 0x0284c7,
    emissiveIntensity: 0.14,
    arrowEmissive: 0xbae6fd,
    arrowEmissiveIntensity: 0.2,
    metalness: 0.18,
    roughness: 0.22,
  },
  {
    id: 'jade',
    name: 'Emerald Jade',
    desc: 'Polished emerald cubes + warm gold-mint arrows',
    price: 9500,
    adDiscountEligible: true,
    badge: 'POPULAR',
    badgeTone: 'blue',
    blockColor: 0x10b981,
    previewBg: '#10b981',
    arrowColor: 0xfef3c7,
    arrowPreview: '#fef08a',
    emissive: 0x064e3b,
    emissiveIntensity: 0.1,
    arrowEmissive: 0xfde68a,
    arrowEmissiveIntensity: 0.15,
    metalness: 0.16,
    roughness: 0.26,
  },
  {
    id: 'obsidian',
    name: 'Midnight Obsidian',
    desc: 'Stealth matte slate cubes + electric blue arrows',
    price: 15000,
    blockColor: 0x1e293b,
    previewBg: '#1e293b',
    arrowColor: 0x38bdf8,
    arrowPreview: '#38bdf8',
    emissive: 0x0f172a,
    emissiveIntensity: 0.15,
    arrowEmissive: 0x0ea5e9,
    arrowEmissiveIntensity: 0.35,
    metalness: 0.36,
    roughness: 0.3,
  },
  {
    id: 'cyber',
    name: 'Cyber Neon',
    desc: 'Deep violet cubes + glowing neon cyan arrows',
    price: 22000,
    badge: 'BEST VALUE',
    badgeTone: 'green',
    blockColor: 0x4c1d95,
    previewBg: '#5b21b6',
    arrowColor: 0x22d3ee,
    arrowPreview: '#22d3ee',
    emissive: 0x2e1065,
    emissiveIntensity: 0.22,
    arrowEmissive: 0x06b6d4,
    arrowEmissiveIntensity: 0.6,
    metalness: 0.28,
    roughness: 0.24,
  },
  {
    id: 'ruby',
    name: 'Crimson Ruby',
    desc: 'Royal ruby crimson cubes + pearl white arrows',
    price: 32000,
    blockColor: 0xe11d48,
    previewBg: '#e11d48',
    arrowColor: 0xfff1f2,
    arrowPreview: '#ffffff',
    emissive: 0x881337,
    emissiveIntensity: 0.14,
    arrowEmissive: 0xffe4e6,
    arrowEmissiveIntensity: 0.15,
    metalness: 0.26,
    roughness: 0.22,
  },
  {
    id: 'classic_studio',
    name: 'CLASSIC STUDIO',
    desc: 'Cycles Cobalt Blue + your purchased Cube Sets every level',
    price: 8000,
    adDiscountEligible: true,
    requiredAds: 2,
    badge: 'BEST VALUE',
    badgeTone: 'green',
    isFeatured: true,
    blockColor: null,
    previewBg: 'linear-gradient(135deg, #2563eb 0%, #10b981 50%, #f59e0b 100%)',
    arrowColor: 0xffffff,
    arrowPreview: '#ffffff',
    emissive: 0x000000,
    emissiveIntensity: 0.0,
    arrowEmissive: 0x000000,
    arrowEmissiveIntensity: 0.0,
    metalness: 0.08,
    roughness: 0.35,
  },
  {
    id: 'gold',
    name: 'Royal Gold VIP',
    desc: 'Luxury metallic gold cubes + diamond arrows',
    price: 50000,
    badge: 'MEGA',
    badgeTone: 'red',
    blockColor: 0xf59e0b,
    previewBg: '#f59e0b',
    arrowColor: 0xffffff,
    arrowPreview: '#fef9c3',
    emissive: 0xb45309,
    emissiveIntensity: 0.18,
    arrowEmissive: 0xfef08a,
    arrowEmissiveIntensity: 0.38,
    metalness: 0.68,
    roughness: 0.18,
  },
];

export const STORE_BACKGROUNDS = [
  {
    id: 'default',
    name: 'Sky & Midnight',
    desc: 'Default Light Sky & Midnight Dark theme',
    price: 0,
    className: '',
    swatch: 'linear-gradient(135deg, #d7e7fd 0%, #3b82f6 52%, #0f172a 100%)',
    lightFogHex: 0xe2ecfa,
    darkFogHex: 0x1a2942,
  },
  {
    id: 'sage',
    name: 'Arcade Sage Mint',
    desc: 'Calming mint & emerald studio backdrop',
    price: 7500,
    adDiscountEligible: true,
    badge: 'POPULAR',
    badgeTone: 'blue',
    className: 'bg-theme-sage',
    swatch: 'linear-gradient(135deg, #d1fae5 0%, #34d399 50%, #064e3b 100%)',
    lightFogHex: 0xdcfce7,
    darkFogHex: 0x122b23,
  },
  {
    id: 'coral',
    name: 'Sunset Coral',
    desc: 'Warm cream-peach & sunset coral glow',
    price: 12000,
    badge: 'BEST VALUE',
    badgeTone: 'green',
    className: 'bg-theme-coral',
    swatch: 'linear-gradient(135deg, #ffedd5 0%, #fb923c 55%, #431407 100%)',
    lightFogHex: 0xffe8d6,
    darkFogHex: 0x2b181d,
  },
  {
    id: 'plum',
    name: 'Plum Nebula',
    desc: 'Luxury violet-plum twilight gradient',
    price: 18000,
    badge: 'MEGA',
    badgeTone: 'red',
    className: 'bg-theme-plum',
    swatch: 'linear-gradient(135deg, #f3e8ff 0%, #a855f7 55%, #1e1633 100%)',
    lightFogHex: 0xf0e7fe,
    darkFogHex: 0x1f1635,
  },
  {
    id: 'zen_bamboo',
    name: 'Zen Bamboo River',
    desc: 'Parchment ink bamboo (Light) & moonlit charcoal (Dark)',
    price: 7500,
    adDiscountEligible: true,
    badge: 'POPULAR',
    badgeTone: 'blue',
    className: '',
    lightImageUrl: '/images/backgrounds/bamboo-parchment.jpeg',
    darkImageUrl: '/images/backgrounds/bamboo-night.jpeg',
    swatch: 'linear-gradient(135deg, #f4ebd9 0%, #1e293b 100%)',
    lightFogHex: 0xf1e8d6,
    darkFogHex: 0x171f2c,
  },
  {
    id: 'dreamy_meadow',
    name: 'Sky & Meadow',
    desc: 'Pastel daydream sky (Light) & starry twilight path (Dark)',
    price: 10000,
    adDiscountEligible: true,
    className: '',
    lightImageUrl: '/images/backgrounds/meadow-daydream.jpeg',
    darkImageUrl: '/images/backgrounds/twilight-meadow.jpeg',
    swatch: 'linear-gradient(135deg, #bae6fd 0%, #fed7aa 48%, #172554 100%)',
    lightFogHex: 0xdfeaf5,
    darkFogHex: 0x1b233d,
  },
  {
    id: 'sakura_zen',
    name: 'Sakura Moon Zen',
    desc: 'Morning cherry blossoms (Light) & midnight zen ripples (Dark)',
    price: 13500,
    badge: 'POPULAR',
    badgeTone: 'blue',
    className: '',
    lightImageUrl: '/images/backgrounds/sakura-zen-day.jpeg',
    darkImageUrl: '/images/backgrounds/sakura-zen-night.jpeg',
    swatch: 'linear-gradient(135deg, #fce7f3 0%, #e2e8f0 48%, #09090b 100%)',
    lightFogHex: 0xe6ebee,
    darkFogHex: 0x191b1f,
  },
  {
    id: 'cosmic_nebula',
    name: 'Cosmic Nebula',
    desc: 'Pastel watercolor galaxies (Light) & deep space (Dark)',
    price: 16500,
    badge: 'BEST VALUE',
    badgeTone: 'green',
    className: '',
    lightImageUrl: '/images/backgrounds/pastel-cosmos.jpeg',
    darkImageUrl: '/images/backgrounds/deep-galaxy.jpeg',
    swatch: 'linear-gradient(135deg, #fbcfe8 0%, #ddd6fe 45%, #1e1b4b 100%)',
    lightFogHex: 0xe9e4f5,
    darkFogHex: 0x171233,
  },
  {
    id: 'mystic_forest',
    name: 'Emerald Forest',
    desc: 'Golden sunlit woods (Light) & firefly night forest (Dark)',
    price: 19000,
    className: '',
    lightImageUrl: '/images/backgrounds/sunlit-forest.jpeg',
    darkImageUrl: '/images/backgrounds/moonlit-forest.jpeg',
    swatch: 'linear-gradient(135deg, #bef264 0%, #15803d 50%, #0f172a 100%)',
    lightFogHex: 0xd9ebd0,
    darkFogHex: 0x132233,
  },
  {
    id: 'koi_garden',
    name: 'Japanese Koi Garden',
    desc: 'Sunlit Zen garden (Light) & lantern moonlit koi pond (Dark)',
    price: 22500,
    badge: 'BEST VALUE',
    badgeTone: 'green',
    className: '',
    lightImageUrl: '/images/backgrounds/zen-garden-day.jpeg',
    darkImageUrl: '/images/backgrounds/zen-garden-night.jpeg',
    swatch: 'linear-gradient(135deg, #d9f99d 0%, #65a30d 48%, #0f172a 100%)',
    lightFogHex: 0xe3ebd8,
    darkFogHex: 0x141f2b,
  },
  {
    id: 'tropical_cove',
    name: 'Tropical Ocean Cove',
    desc: 'Sunny turquoise beach (Light) & moonlit ocean tide (Dark)',
    price: 26000,
    badge: 'MEGA',
    badgeTone: 'red',
    className: '',
    lightImageUrl: '/images/backgrounds/sunny-cove.jpeg',
    darkImageUrl: '/images/backgrounds/moonlit-cove.jpeg',
    swatch: 'linear-gradient(135deg, #38bdf8 0%, #fde68a 48%, #0f172a 100%)',
    lightFogHex: 0xdbeafe,
    darkFogHex: 0x162235,
  },
];

export const STORE_BOOSTERS = [
  {
    id: 'power_pack',
    type: 'bundle',
    bundle: { rocket: 3, shield: 3 },
    qty: 6,
    name: 'POWER PACK',
    shortLabel: '3×3 PACK',
    desc: '3 Rocket Clears + 3 Gift Shields',
    price: 5800,
    adDiscountEligible: true,
    requiredAds: 2,
    badge: 'BEST VALUE',
    badgeTone: 'green',
    isFeatured: true,
    icon: '🚀',
    accent: '#2563eb',
  },
  {
    id: 'rocket_1',
    type: 'rocket',
    qty: 1,
    name: 'Rocket Clear ×1',
    shortLabel: '×1 ROCKET',
    desc: 'Instantly removes 1 clearable/outermost block',
    price: 1500,
    adDiscountEligible: true,
    icon: '⚡',
    accent: '#f59e0b',
  },
  {
    id: 'shield_1',
    type: 'shield',
    qty: 1,
    name: 'Gift Shield ×1',
    shortLabel: '×1 SHIELD',
    desc: 'Protects Gift Progress from mistakes for 1 level',
    price: 1200,
    adDiscountEligible: true,
    icon: '🛡️',
    accent: '#2563eb',
  },
  {
    id: 'rocket_3',
    type: 'rocket',
    qty: 3,
    name: 'Rocket Pack ×3',
    shortLabel: '×3 ROCKET',
    desc: 'Save 700 • 3 Rocket Clears',
    price: 3800,
    badge: 'POPULAR',
    badgeTone: 'blue',
    icon: '🚀',
    accent: '#ea580c',
  },
  {
    id: 'shield_3',
    type: 'shield',
    qty: 3,
    name: 'Shield Pack ×3',
    shortLabel: '×3 SHIELD',
    desc: 'Save 600 • 3 Gift Shields',
    price: 3000,
    badge: 'BEST VALUE',
    badgeTone: 'green',
    icon: '💎',
    accent: '#0284c7',
  },
  {
    id: 'rocket_6',
    type: 'rocket',
    qty: 6,
    name: 'Rocket Mega ×6',
    shortLabel: '×6 ROCKET',
    desc: 'Save 2,500 • 6 Rocket Clears',
    price: 6500,
    badge: 'MEGA',
    badgeTone: 'red',
    icon: '🔥',
    accent: '#dc2626',
  },
  {
    id: 'shield_6',
    type: 'shield',
    qty: 6,
    name: 'Shield Mega ×6',
    shortLabel: '×6 SHIELD',
    desc: 'Save 2,000 • 6 Gift Shields',
    price: 5200,
    badge: 'MEGA',
    badgeTone: 'red',
    icon: '👑',
    accent: '#7c3aed',
  },
];

export const STORE_FREE_AD_COINS = 250;
export const STORE_HYBRID_DISCOUNT_RATE = 0.5;

/**
 * Computes the 50%-off Coin price when paired with a verified Rewarded Ad.
 * @param {number} fullPrice
 * @returns {number}
 */
export function calculateHybridAdCoinCost(fullPrice) {
  const price = Math.max(0, Math.floor(Number(fullPrice) || 0));
  return Math.max(0, Math.round(price * (1 - STORE_HYBRID_DISCOUNT_RATE)));
}

class StoreSystemManager {
  constructor() {
    this.storageKey = 'blockway_store_data';
    this.ownedSkins = ['classic'];
    this.equippedSkin = 'classic';
    this.ownedBackgrounds = ['default'];
    this.equippedBackground = 'default';
    this.boosters = { rocket: 0, shield: 0 };
    this.adUnlockProgress = {};
    this.classicStudioSyncedSkins = [];
    this.classicStudioUpgradeAds = 0;
    this.classicStudioSyncedSkins = [];
    this.classicStudioUpgradeAds = 0;

    this.load();
  }

  load() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const data = JSON.parse(raw);

      if (Array.isArray(data.ownedSkins) && data.ownedSkins.length > 0) {
        this.ownedSkins = Array.from(new Set(['classic', ...data.ownedSkins]));
      }
      if (typeof data.equippedSkin === 'string' && this.ownedSkins.includes(data.equippedSkin)) {
        this.equippedSkin = data.equippedSkin;
      }
      if (Array.isArray(data.ownedBackgrounds) && data.ownedBackgrounds.length > 0) {
        this.ownedBackgrounds = Array.from(new Set(['default', ...data.ownedBackgrounds]));
      }
      if (
        typeof data.equippedBackground === 'string' &&
        this.ownedBackgrounds.includes(data.equippedBackground)
      ) {
        this.equippedBackground = data.equippedBackground;
      }
      if (data.boosters && typeof data.boosters === 'object') {
        this.boosters = {
          rocket: Math.max(0, Math.floor(Number(data.boosters.rocket) || 0)),
          shield: Math.max(0, Math.floor(Number(data.boosters.shield) || 0)),
        };
      }
      if (data.adUnlockProgress && typeof data.adUnlockProgress === 'object') {
        this.adUnlockProgress = { ...data.adUnlockProgress };
      }
      if (Array.isArray(data.classicStudioSyncedSkins)) {
        this.classicStudioSyncedSkins = data.classicStudioSyncedSkins.filter((id) =>
          this.ownedSkins.includes(id)
        );
      } else if (this.ownedSkins.includes('classic_studio')) {
        this.classicStudioSyncedSkins = STORE_SKINS.filter(
          (s) => s.id !== 'classic' && s.id !== 'classic_studio' && this.ownedSkins.includes(s.id)
        ).map((s) => s.id);
      }
      this.classicStudioUpgradeAds = Math.max(
        0,
        Math.floor(Number(data.classicStudioUpgradeAds) || 0)
      );
    } catch (e) {}
  }

  save() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({
          ownedSkins: this.ownedSkins,
          equippedSkin: this.equippedSkin,
          ownedBackgrounds: this.ownedBackgrounds,
          equippedBackground: this.equippedBackground,
          boosters: this.boosters,
          adUnlockProgress: this.adUnlockProgress,
          classicStudioSyncedSkins: this.classicStudioSyncedSkins,
          classicStudioUpgradeAds: this.classicStudioUpgradeAds,
        })
      );
    } catch (e) {}
  }

  getEquippedSkinConfig() {
    return STORE_SKINS.find((s) => s.id === this.equippedSkin) || STORE_SKINS[0];
  }

  /**
   * Resolves the active skin for a given level.
   * When 'classic_studio' is equipped, deterministically cycles through
   * Cobalt Blue + synced purchased Cube Sets level-by-level.
   * @param {number} [levelNumber=1]
   * @returns {Object}
   */
  getEffectiveSkinForLevel(levelNumber = 1) {
    const equipped = this.getEquippedSkinConfig();
    if (!equipped || equipped.id !== 'classic_studio') {
      return equipped;
    }

    const baseBlue = {
      ...(STORE_SKINS[0] || equipped),
      blockColor: 0x2563eb,
    };
    const synced = STORE_SKINS.filter(
      (s) =>
        s.id !== 'classic' &&
        s.id !== 'classic_studio' &&
        this.isSkinOwned(s.id) &&
        this.classicStudioSyncedSkins.includes(s.id)
    );
    const cycle = [baseBlue, ...synced];
    const idx = (Math.max(1, Number(levelNumber) || 1) - 1) % cycle.length;
    return cycle[idx];
  }

  _syncInitialClassicStudioSkins() {
    this.classicStudioSyncedSkins = STORE_SKINS.filter(
      (s) => s.id !== 'classic' && s.id !== 'classic_studio' && this.isSkinOwned(s.id)
    ).map((s) => s.id);
    this.classicStudioUpgradeAds = 0;
  }

  getPendingClassicStudioSkins() {
    if (!this.isSkinOwned('classic_studio')) return [];
    return STORE_SKINS.filter(
      (s) =>
        s.id !== 'classic' &&
        s.id !== 'classic_studio' &&
        this.isSkinOwned(s.id) &&
        !this.classicStudioSyncedSkins.includes(s.id)
    );
  }

  needsClassicStudioSync() {
    return this.getPendingClassicStudioSkins().length > 0;
  }

  watchAdForClassicStudioSync() {
    if (!this.isSkinOwned('classic_studio')) {
      return { ok: false, reason: 'not_owned' };
    }
    const pending = this.getPendingClassicStudioSkins();
    if (pending.length === 0) {
      return { ok: false, reason: 'nothing_pending' };
    }

    const requiredAds = 2;
    this.classicStudioUpgradeAds += 1;
    if (this.classicStudioUpgradeAds >= requiredAds) {
      for (const skin of pending) {
        if (!this.classicStudioSyncedSkins.includes(skin.id)) {
          this.classicStudioSyncedSkins.push(skin.id);
        }
      }
      this.classicStudioUpgradeAds = 0;
      this.save();
      return {
        ok: true,
        synced: true,
        watched: requiredAds,
        requiredAds,
        addedSkins: pending,
      };
    }

    this.save();
    return {
      ok: true,
      synced: false,
      watched: this.classicStudioUpgradeAds,
      requiredAds,
    };
  }

  getEquippedBackgroundConfig() {
    return STORE_BACKGROUNDS.find((b) => b.id === this.equippedBackground) || STORE_BACKGROUNDS[0];
  }

  isSkinOwned(id) {
    return this.ownedSkins.includes(id);
  }

  isBackgroundOwned(id) {
    return this.ownedBackgrounds.includes(id);
  }

  buyOrEquipSkin(id, currentCoins, spendFn) {
    const skin = STORE_SKINS.find((s) => s.id === id);
    if (!skin) return { ok: false, reason: 'not_found' };

    if (this.isSkinOwned(id)) {
      this.equippedSkin = id;
      this.save();
      return { ok: true, action: 'equipped', skin };
    }

    if (currentCoins < skin.price) {
      return { ok: false, reason: 'insufficient_coins', needed: skin.price - currentCoins };
    }

    if (typeof spendFn === 'function' && !spendFn(skin.price)) {
      return { ok: false, reason: 'spend_failed' };
    }

    this.ownedSkins.push(id);
    this.equippedSkin = id;
    if (id === 'classic_studio') {
      this._syncInitialClassicStudioSkins();
    }
    this.save();
    return { ok: true, action: 'purchased', skin };
  }

  buyOrEquipBackground(id, currentCoins, spendFn) {
    const bg = STORE_BACKGROUNDS.find((b) => b.id === id);
    if (!bg) return { ok: false, reason: 'not_found' };

    if (this.isBackgroundOwned(id)) {
      this.equippedBackground = id;
      this.save();
      return { ok: true, action: 'equipped', background: bg };
    }

    if (currentCoins < bg.price) {
      return { ok: false, reason: 'insufficient_coins', needed: bg.price - currentCoins };
    }

    if (typeof spendFn === 'function' && !spendFn(bg.price)) {
      return { ok: false, reason: 'spend_failed' };
    }

    this.ownedBackgrounds.push(id);
    this.equippedBackground = id;
    this.save();
    return { ok: true, action: 'purchased', background: bg };
  }

  buyBooster(id, currentCoins, spendFn) {
    const item = STORE_BOOSTERS.find((b) => b.id === id);
    if (!item) return { ok: false, reason: 'not_found' };

    if (currentCoins < item.price) {
      return { ok: false, reason: 'insufficient_coins', needed: item.price - currentCoins };
    }

    if (typeof spendFn === 'function' && !spendFn(item.price)) {
      return { ok: false, reason: 'spend_failed' };
    }

    return this._grantBoosterItem(item);
  }

  _grantBoosterItem(item) {
    if (item.bundle && typeof item.bundle === 'object') {
      for (const [bType, bQty] of Object.entries(item.bundle)) {
        this.boosters[bType] = (this.boosters[bType] || 0) + bQty;
      }
      this.save();
      return { ok: true, action: 'purchased', item, count: this.boosters.rocket + this.boosters.shield };
    }

    this.boosters[item.type] = (this.boosters[item.type] || 0) + item.qty;
    this.save();
    return { ok: true, action: 'purchased', item, count: this.boosters[item.type] };
  }

  /**
   * Finds a Store item by category ('skins' | 'backgrounds' | 'boosters') and id.
   */
  getItemByCategory(category, id) {
    if (category === 'skins') return STORE_SKINS.find((s) => s.id === id) || null;
    if (category === 'backgrounds') return STORE_BACKGROUNDS.find((b) => b.id === id) || null;
    if (category === 'boosters') return STORE_BOOSTERS.find((b) => b.id === id) || null;
    return null;
  }

  getRequiredAds(item) {
    return item && item.requiredAds ? Math.max(1, Math.floor(item.requiredAds)) : 1;
  }

  getAdProgress(id) {
    return Math.max(0, Math.floor(Number(this.adUnlockProgress[id]) || 0));
  }

  /**
   * Advances verified Rewarded Ad progress (1 Ad or 2 Ads for Power Pack) and
   * completes the 50%-off Coin purchase once requiredAds is reached.
   */
  recordVerifiedHybridAdWatch(category, id, currentCoins, spendFn) {
    const item = this.getItemByCategory(category, id);
    if (!item || item.price <= 0) return { ok: false, reason: 'not_found' };
    if (!item.adDiscountEligible) return { ok: false, reason: 'not_eligible' };

    const discountedPrice = calculateHybridAdCoinCost(item.price);
    if (currentCoins < discountedPrice) {
      return {
        ok: false,
        reason: 'insufficient_coins',
        needed: discountedPrice - currentCoins,
        discountedPrice,
      };
    }

    const requiredAds = this.getRequiredAds(item);
    const watched = this.getAdProgress(id) + 1;

    if (watched < requiredAds) {
      this.adUnlockProgress[id] = watched;
      this.save();
      return {
        ok: true,
        action: 'ad_progress',
        item,
        watched,
        requiredAds,
        discountedPrice,
      };
    }

    delete this.adUnlockProgress[id];
    const purchaseRes = this.buyWithAdDiscount(category, id, currentCoins, spendFn);
    return {
      ...purchaseRes,
      watched: requiredAds,
      requiredAds,
    };
  }

  /**
   * Purchases an item at 50% Coin discount ONLY after a Rewarded Video is verified.
   * @param {'skins'|'backgrounds'|'boosters'} category
   * @param {string} id
   * @param {number} currentCoins
   * @param {function} spendFn
   */
  buyWithAdDiscount(category, id, currentCoins, spendFn) {
    const item = this.getItemByCategory(category, id);
    if (!item || item.price <= 0) return { ok: false, reason: 'not_found' };
    if (!item.adDiscountEligible) return { ok: false, reason: 'not_eligible' };

    if (category === 'skins' && this.isSkinOwned(id)) {
      this.equippedSkin = id;
      this.save();
      return { ok: true, action: 'equipped', skin: item, discountedPrice: 0 };
    }
    if (category === 'backgrounds' && this.isBackgroundOwned(id)) {
      this.equippedBackground = id;
      this.save();
      return { ok: true, action: 'equipped', background: item, discountedPrice: 0 };
    }

    const discountedPrice = calculateHybridAdCoinCost(item.price);
    if (currentCoins < discountedPrice) {
      return {
        ok: false,
        reason: 'insufficient_coins',
        needed: discountedPrice - currentCoins,
        discountedPrice,
      };
    }

    if (typeof spendFn === 'function' && !spendFn(discountedPrice)) {
      return { ok: false, reason: 'spend_failed', discountedPrice };
    }

    if (category === 'skins') {
      this.ownedSkins.push(id);
      this.equippedSkin = id;
      if (id === 'classic_studio') {
        this._syncInitialClassicStudioSkins();
      }
      this.save();
      return { ok: true, action: 'purchased', skin: item, discountedPrice };
    }

    if (category === 'backgrounds') {
      this.ownedBackgrounds.push(id);
      this.equippedBackground = id;
      this.save();
      return { ok: true, action: 'purchased', background: item, discountedPrice };
    }

    const res = this._grantBoosterItem(item);
    return { ...res, discountedPrice };
  }

  consumeBooster(type) {
    if ((this.boosters[type] || 0) <= 0) return false;
    this.boosters[type] -= 1;
    this.save();
    return true;
  }

  getBoosterCounts() {
    return { ...this.boosters };
  }

  reset() {
    this.ownedSkins = ['classic'];
    this.equippedSkin = 'classic';
    this.ownedBackgrounds = ['default'];
    this.equippedBackground = 'default';
    this.boosters = { rocket: 0, shield: 0 };
    this.adUnlockProgress = {};
    this.classicStudioSyncedSkins = [];
    this.classicStudioUpgradeAds = 0;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(this.storageKey);
      }
    } catch (e) {}
  }
}

export const storeSystem = new StoreSystemManager();
