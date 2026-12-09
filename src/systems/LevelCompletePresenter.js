/**
 * BLOCKWAY — Level Completion View Model & Animation Presenter
 *
 * Pure presentation helpers for the Level Completion modal.
 * Strictly reads authoritative values from GameState / RewardSystem / GiftSystem
 * without calculating, modifying, or re-awarding any rewards.
 */

export const COIN_ANIM_START_MS = 220;
export const COIN_ANIM_END_MS = 820;
export const GIFT_ANIM_START_MS = 360;
export const GIFT_ANIM_END_MS = 1020;

/**
 * Formats a numeric percentage cleanly (e.g. 5 -> "5%", 19.5 -> "19.5%", 100 -> "100%").
 * @param {number} value
 * @returns {string}
 */
export function formatPercentValue(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '0%';
  const rounded = Math.round(numeric * 100) / 100;
  return `${rounded}%`;
}

/**
 * Formats an earned coin delta label (e.g. "+50 Coins", "+0 Coins").
 * @param {number} coinsEarned
 * @returns {string}
 */
export function formatEarnedCoinsText(coinsEarned) {
  const safe = Math.max(0, Math.round(Number(coinsEarned) || 0));
  return `+${safe.toLocaleString()} Coins`;
}

/**
 * Quadratic/cubic ease-out curve for smooth, readable counter rollups.
 * @param {number} t - Progress clamped to [0, 1]
 * @returns {number}
 */
export function easeOutCubic(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Builds the authoritative display model for the Level Completion overlay.
 * Does NOT calculate or credit rewards; reads directly from completion summary and live balances.
 *
 * @param {Object} params
 * @param {Object} params.levelData
 * @param {Object} params.summary - Return value of gameState.completeCurrentLevel()
 * @param {number} params.liveCoins - Authoritative total coins from GameState
 * @param {Object} [params.liveGiftStatus] - Authoritative gift status from GiftSystem
 * @param {boolean} [params.isReopened=false] - True when modal is reopened without a fresh level run
 */
export function buildLevelCompleteViewModel({
  levelData,
  summary,
  liveCoins,
  liveGiftStatus = null,
  isReopened = false,
}) {
  const rawName = (levelData && levelData.name) ? String(levelData.name) : `Level ${(summary && summary.level) || 1}`;
  const cleanUpperName = rawName.replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();

  const coinsEarned = Math.max(0, Math.round(Number(summary && summary.coinsAwarded) || 0));
  const totalCoinsAfter = Math.max(0, Math.round(Number(liveCoins) || 0));
  const totalCoinsBefore = isReopened
    ? totalCoinsAfter
    : Math.max(0, totalCoinsAfter - coinsEarned);

  const gRes = (summary && summary.giftResult) || {};
  const gStatus = liveGiftStatus || (summary && summary.giftStatus) || {};

  const giftEarned = Math.max(0, Math.round((Number(gRes.netProgress) || 0) * 100) / 100);
  const rawTotalGift = gStatus.progress !== undefined ? gStatus.progress : gRes.progress;
  const totalGiftAfter = Math.max(0, Math.min(100, Math.round((Number(rawTotalGift) || 0) * 100) / 100));

  const rawBeforeGift = gRes.prevProgress !== undefined
    ? gRes.prevProgress
    : Math.max(0, totalGiftAfter - giftEarned);
  const totalGiftBefore = isReopened
    ? totalGiftAfter
    : Math.max(0, Math.min(100, Math.round((Number(rawBeforeGift) || 0) * 100) / 100));

  const isGiftReady = Boolean(gStatus.isGiftReady || gRes.isGiftReady || totalGiftAfter >= 100);
  const justUnlocked = Boolean(gRes.justUnlocked);

  return {
    levelTitle: `${cleanUpperName} COMPLETE!`,
    isFirstClear: Boolean(summary && summary.isFirstClear),
    isReopened: Boolean(isReopened),
    coins: {
      earned: coinsEarned,
      totalBefore: totalCoinsBefore,
      totalAfter: totalCoinsAfter,
      earnedText: formatEarnedCoinsText(coinsEarned),
      totalText: totalCoinsAfter.toLocaleString(),
      isZero: coinsEarned === 0,
    },
    gift: {
      earned: giftEarned,
      totalBefore: totalGiftBefore,
      totalAfter: totalGiftAfter,
      earnedText: `+${formatPercentValue(giftEarned)}`,
      totalText: formatPercentValue(totalGiftAfter),
      isZero: giftEarned === 0,
      isReplay: Boolean(gRes.isReplay),
      justUnlocked,
      isGiftReady,
    },
  };
}

/**
 * Computes interpolated counter and progress-bar values at elapsedMs.
 *
 * @param {ReturnType<typeof buildLevelCompleteViewModel>} viewModel
 * @param {number} elapsedMs
 * @param {boolean} [reducedMotion=false]
 */
export function computeCompletionAnimationFrame(viewModel, elapsedMs, reducedMotion = false) {
  if (reducedMotion || viewModel.isReopened || elapsedMs >= GIFT_ANIM_END_MS) {
    return {
      coinDisplayTotal: viewModel.coins.totalAfter,
      coinDisplayText: viewModel.coins.totalText,
      coinProgress: 1,
      coinSettled: true,
      giftDisplayTotal: viewModel.gift.totalAfter,
      giftDisplayText: viewModel.gift.totalText,
      giftProgress: 1,
      giftSettled: true,
      done: true,
    };
  }

  // Coins rollup [COIN_ANIM_START_MS .. COIN_ANIM_END_MS]
  const coinSpan = COIN_ANIM_END_MS - COIN_ANIM_START_MS;
  const coinRawT = elapsedMs <= COIN_ANIM_START_MS ? 0 : (elapsedMs - COIN_ANIM_START_MS) / coinSpan;
  const coinEased = viewModel.coins.isZero ? 1 : easeOutCubic(coinRawT);
  const coinDisplayTotal = Math.round(
    viewModel.coins.totalBefore + (viewModel.coins.totalAfter - viewModel.coins.totalBefore) * coinEased
  );
  const coinSettled = viewModel.coins.isZero || elapsedMs >= COIN_ANIM_END_MS;

  // Gift progress bar & counter [GIFT_ANIM_START_MS .. GIFT_ANIM_END_MS]
  const giftSpan = GIFT_ANIM_END_MS - GIFT_ANIM_START_MS;
  const giftRawT = elapsedMs <= GIFT_ANIM_START_MS ? 0 : (elapsedMs - GIFT_ANIM_START_MS) / giftSpan;
  const giftEased = viewModel.gift.isZero ? 1 : easeOutCubic(giftRawT);
  const rawGiftDisplay =
    viewModel.gift.totalBefore + (viewModel.gift.totalAfter - viewModel.gift.totalBefore) * giftEased;
  const giftDisplayTotal = Math.min(100, Math.round(rawGiftDisplay * 100) / 100);
  const giftSettled = viewModel.gift.isZero || elapsedMs >= GIFT_ANIM_END_MS;

  return {
    coinDisplayTotal,
    coinDisplayText: coinDisplayTotal.toLocaleString(),
    coinProgress: coinEased,
    coinSettled,
    giftDisplayTotal,
    giftDisplayText: formatPercentValue(giftSettled ? viewModel.gift.totalAfter : Math.round(rawGiftDisplay)),
    giftProgress: giftEased,
    giftSettled,
    done: coinSettled && giftSettled,
  };
}
