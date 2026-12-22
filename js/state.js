/**
 * js/state.js — Единый центр состояния, шина событий GameEvents и отказоустойчивые сохранения
 * Отвечает за хранение прогресса, расчёт Алтаря Тьмы, Обет 30 дней, достижения и защиту сейвов.
 */

import {
  GAME_CONFIG,
  LEADERS,
  RANKS,
  UNIT_CARDS,
  CITADEL_BUILDINGS,
  CHAPTERS,
  ACHIEVEMENTS,
  VOW_30_DAYS
} from './config.js';

const SAVE_KEY = GAME_CONFIG.saveKey || 'citadel_darkness_save_v2';
const BACKUP_KEY = GAME_CONFIG.backupSaveKey || 'citadel_save_backup';
const SAVE_VERSION = GAME_CONFIG.saveVersion || 2;
const SAVE_THROTTLE_MS = GAME_CONFIG.saveThrottleMs || 1500;
const MAX_OFFLINE_SEC = GAME_CONFIG.altarOfflineCapSec || 28800;

let currentState = null;
let saveTimerId = null;
let pendingSave = false;

/**
 * Лёгкая шина событий (pub/sub) для развязки модулей без циклических импортов
 */
const eventListeners = new Map();

export const GameEvents = {
  on(eventName, handler) {
    if (!eventListeners.has(eventName)) {
      eventListeners.set(eventName, new Set());
    }
    eventListeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  },

  off(eventName, handler) {
    const handlers = eventListeners.get(eventName);
    if (handlers) handlers.delete(handler);
  },

  emit(eventName, payload) {
    const handlers = eventListeners.get(eventName);
    if (!handlers) return;
    handlers.forEach((handler) => {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[GameEvents] Ошибка в обработчике "${eventName}":`, err);
      }
    });
  }
};

/**
 * Быстрый 32-битный хеш FNV-1a для проверки целостности сохранений
 */
function computeChecksum(dataObject) {
  const str = JSON.stringify(dataObject);
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

/**
 * Очистка пользовательского текста от опасных символов (защита от XSS)
 */
export function sanitizeUserText(raw, maxLen = 16, fallback = 'Lord') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[<>&"'`]/g, '').trim().slice(0, maxLen);
  return cleaned.length >= 2 ? cleaned : fallback;
}

/**
 * Создаёт чистое стартовое состояние нового игрока
 */
export function createDefaultState() {
  const now = Date.now();
  const slotLevels = {};
  const equippedCards = {};
  const unlockedCards = {};

  (RANKS || []).forEach((rObj) => {
    const rankNum = rObj.rank;
    slotLevels[rankNum] = 1;
    const baseCard = (UNIT_CARDS || []).find((c) => c.rank === rankNum && c.rarity === 'common');
    const defaultCardId = baseCard ? baseCard.id : `u${rankNum}_base`;
    equippedCards[rankNum] = defaultCardId;
    unlockedCards[defaultCardId] = { stars: 1, shards: 0 };
  });

  return {
    saveVersion: SAVE_VERSION,
    updatedAt: now,
    settings: { lang: 'ru', sfx: true, music: true, vibration: true },
    profile: {
      callsign: 'Владыка Пепла',
      motto: 'Тьма ведёт нас к победе',
      emblemId: 'crest_crow',
      lordLevel: 1,
      lordXp: 0,
      permanentBonusPct: 0,
      weeklyGlory: 0
    },
    resources: { gold: 250, darkShards: 15, ingots: 0, scrolls: 2 },
    commanders: {
      activeId: LEADERS[0]?.id || 'mordred',
      unlocked: { mordred: true },
      shards: { malakor: 0, astrid: 0, cassian: 0 }
    },
    army: { slotLevels, equippedCards, unlockedCards },
    buildings: { keep: 1, altar: 1, parade: 1, archivist: 1 },
    altar: { lastCollectAt: now, storedShards: 0 },
    campaign: { chapter: 1, wave: 1, darkSeal: 0, endlessBestWave: 0 },
    vow: { day: 0, lastClaimDate: '', permanentVowBonusPct: 0 },
    ads: { dateKey: '', dailyChargesUsed: 0 },
    pity: { veteranChest: 0, darkReliquary: 0 },
    stats: {
      totalWaves: 0, totalBosses: 0, maxSiegeWave: 0, maxRank: 2,
      totalMerges: 0, totalWarCries: 0, totalGold: 250, shardsEarned: 15,
      flawlessWins: 0, chestsOpened: 0, totalQuests: 0, arenaWins: 0
    },
    achievements: {},
    ui: { activeScreen: 'citadel' },
    battle: null
  };
}
/**
 * Проверяет контрольную сумму и безопасно обновляет структуру сохранения
 */
export function migrateSave(rawWrapper) {
  if (!rawWrapper || typeof rawWrapper !== 'object' || !rawWrapper.data) return null;
  const { data, checksum } = rawWrapper;
  if (checksum && computeChecksum(data) !== checksum) {
    console.warn('[State] Контрольная сумма сохранения не совпала.');
    return null;
  }
  const base = createDefaultState();
  return {
    ...base,
    ...data,
    saveVersion: SAVE_VERSION,
    settings: { ...base.settings, ...(data.settings || {}) },
    profile: { ...base.profile, ...(data.profile || {}) },
    resources: { ...base.resources, ...(data.resources || {}) },
    commanders: { ...base.commanders, ...(data.commanders || {}) },
    army: {
      slotLevels: { ...base.army.slotLevels, ...(data.army?.slotLevels || {}) },
      equippedCards: { ...base.army.equippedCards, ...(data.army?.equippedCards || {}) },
      unlockedCards: { ...base.army.unlockedCards, ...(data.army?.unlockedCards || {}) }
    },
    buildings: { ...base.buildings, ...(data.buildings || {}) },
    altar: { ...base.altar, ...(data.altar || {}) },
    campaign: { ...base.campaign, ...(data.campaign || {}) },
    vow: { ...base.vow, ...(data.vow || {}) },
    stats: { ...base.stats, ...(data.stats || {}) },
    achievements: { ...(data.achievements || {}) },
    ui: { ...base.ui, ...(data.ui || {}) }
  };
}

/**
 * Загружает состояние из основного или резервного ключа localStorage
 */
export function loadState() {
  const keys = [SAVE_KEY, BACKUP_KEY];
  for (const key of keys) {
    try {
      const rawText = localStorage.getItem(key);
      if (!rawText) continue;
      const parsed = JSON.parse(rawText);
      const migrated = migrateSave(parsed);
      if (migrated) {
        currentState = migrated;
        return currentState;
      }
    } catch (err) {
      console.warn(`[State] Ошибка чтения ключа ${key}:`, err);
    }
  }
  currentState = createDefaultState();
  flushSave();
  return currentState;
}

export const initState = loadState;

/**
 * Немедленно записывает состояние в основной и резервный ключи с хешем
 */
export function flushSave() {
  if (!currentState) return;
  pendingSave = false;
  if (saveTimerId) {
    clearTimeout(saveTimerId);
    saveTimerId = null;
  }
  currentState.updatedAt = Date.now();
  const wrapper = {
    data: currentState,
    checksum: computeChecksum(currentState)
  };
  try {
    const payload = JSON.stringify(wrapper);
    localStorage.setItem(SAVE_KEY, payload);
    localStorage.setItem(BACKUP_KEY, payload);
    GameEvents.emit('save:synced', wrapper);
  } catch (err) {
    console.error('[State] Ошибка записи сохранения в localStorage:', err);
  }
}

/**
 * Отложенное сохранение с троттлингом 1.5 сек (или немедленное при immediate = true)
 */
export function saveGame(immediate = false) {
  if (immediate) {
    flushSave();
    return;
  }
  pendingSave = true;
  if (saveTimerId) return;
  saveTimerId = setTimeout(() => {
    saveTimerId = null;
    if (pendingSave) flushSave();
  }, SAVE_THROTTLE_MS);
}

export const scheduleSave = () => saveGame(false);

/**
 * Разрешение конфликта между локальным и облачным сейвом по updatedAt
 */
export function mergeCloudSave(cloudRaw) {
  const cloudState = migrateSave(cloudRaw);
  if (!cloudState) return currentState || loadState();
  const local = currentState || loadState();
  if ((cloudState.updatedAt || 0) > (local.updatedAt || 0)) {
    currentState = cloudState;
    flushSave();
    GameEvents.emit('state:changed', currentState);
  }
  return currentState;
}

export function getState() {
  if (!currentState) loadState();
  return currentState;
}

export function mutateState(mutatorFn, emitEvent = 'state:changed') {
  const st = getState();
  mutatorFn(st);
  saveGame(false);
  GameEvents.emit(emitEvent, st);
  return st;
}

/**
 * Рассчитывает накопленные в Алтаре Тьмы Осколки (лимит 8 часов)
 */
export function getAltarPendingShards() {
  const st = getState();
  const altarLvl = st.buildings.altar || 1;
  const elapsedSec = Math.min(MAX_OFFLINE_SEC, Math.max(0, Math.floor((Date.now() - st.altar.lastCollectAt) / 1000)));
  const shardsPerHour = 6 + altarLvl * 3;
  const generated = Math.floor((elapsedSec / 3600) * shardsPerHour);
  return Math.min(shardsPerHour * 8, (st.altar.storedShards || 0) + generated);
}

export function collectAltarShards() {
  const amount = getAltarPendingShards();
  if (amount <= 0) return 0;
  mutateState((st) => {
    st.resources.darkShards += amount;
    st.stats.shardsEarned = (st.stats.shardsEarned || 0) + amount;
    st.altar.storedShards = 0;
    st.altar.lastCollectAt = Date.now();
  }, 'resources:updated');
  return amount;
}
/**
 * Начисляет опыт Лорда и повышает уровень (+1% постоянного Вдохновения за уровень)
 */
export function addLordXp(xpAmount) {
  if (xpAmount <= 0) return;
  mutateState((st) => {
    st.profile.lordXp += Math.floor(xpAmount);
    let nextReq = 120 + (st.profile.lordLevel - 1) * 45;
    while (st.profile.lordXp >= nextReq) {
      st.profile.lordXp -= nextReq;
      st.profile.lordLevel += 1;
      st.profile.permanentBonusPct = st.profile.lordLevel - 1;
      nextReq = 120 + (st.profile.lordLevel - 1) * 45;
    }
  }, 'profile:updated');
}

/**
 * Обновляет позывной, боевой девиз и выбранный герб игрока с защитой от XSS
 */
export function updateProfileInfo({ callsign, motto, emblemId }) {
  mutateState((st) => {
    if (callsign !== undefined) st.profile.callsign = sanitizeUserText(callsign, 16, st.profile.callsign);
    if (motto !== undefined) st.profile.motto = sanitizeUserText(motto, 48, st.profile.motto);
    if (emblemId !== undefined) st.profile.emblemId = sanitizeUserText(emblemId, 24, st.profile.emblemId);
  }, 'profile:updated');
}

/**
 * Проверяет доступность сегодняшней награды по календарю «Обет 30 дней»
 */
export function canClaimDailyVow() {
  const st = getState();
  const todayKey = new Date().toISOString().slice(0, 10);
  return st.vow.lastClaimDate !== todayKey && st.vow.day < 30;
}

/**
 * Забирает награду за текущий день Обета 30 дней (юбилейные дни дают +2% вечного бонуса)
 */
export function claimDailyVow() {
  if (!canClaimDailyVow()) return null;
  const todayKey = new Date().toISOString().slice(0, 10);
  let rewardSummary = null;

  mutateState((st) => {
    const nextDay = Math.min(30, (st.vow.day || 0) + 1);
    const dayCfg = (VOW_30_DAYS || []).find((d) => d.day === nextDay) || null;
    const isJubilee = dayCfg ? Boolean(dayCfg.isMilestone) : [7, 14, 21, 28, 30].includes(nextDay);

    const goldGain = dayCfg?.reward?.gold ?? (isJubilee ? 0 : nextDay * 75);
    const shardsGain = dayCfg?.reward?.shards ?? (isJubilee ? 50 : 15);
    const ingotsGain = dayCfg?.reward?.ingots ?? (isJubilee ? 8 : 0);

    st.resources.gold += goldGain;
    st.resources.darkShards += shardsGain;
    st.resources.ingots += ingotsGain;
    st.stats.totalGold = (st.stats.totalGold || 0) + goldGain;
    st.stats.shardsEarned = (st.stats.shardsEarned || 0) + shardsGain;

    st.vow.day = nextDay;
    st.vow.lastClaimDate = todayKey;
    if (isJubilee) {
      st.vow.permanentVowBonusPct = (st.vow.permanentVowBonusPct || 0) + 2;
    }

    rewardSummary = { day: nextDay, isJubilee, gold: goldGain, shards: shardsGain, ingots: ingotsGain };
  }, 'vow:claimed');

  addLordXp(40);
  return rewardSummary;
}

/**
 * Увеличивает счётчик игровой статистики (или обновляет рекорд через mode = 'max')
 */
export function incrementStat(statKey, value = 1, mode = 'add') {
  mutateState((st) => {
    if (mode === 'max') {
      st.stats[statKey] = Math.max(st.stats[statKey] || 0, value);
    } else {
      st.stats[statKey] = (st.stats[statKey] || 0) + value;
    }
  }, 'stats:updated');
}

/**
 * Выдаёт награду за достижение следующей ступени (Бронза -> Серебро -> Золото -> Обсидиан)
 */
export function claimAchievement(achievementId) {
  const cfg = (ACHIEVEMENTS || []).find((a) => a.id === achievementId);
  if (!cfg || !Array.isArray(cfg.tiers)) return null;

  let claimedData = null;
  mutateState((st) => {
    const currentTier = st.achievements[achievementId] || 0;
    const targetVal = cfg.tiers[currentTier];
    const rewardShards = cfg.rewards?.[currentTier] || 0;
    if (targetVal === undefined) return;

    const currentVal = st.stats[cfg.statKey] || 0;
    if (currentVal < targetVal) return;

    st.achievements[achievementId] = currentTier + 1;
    st.resources.darkShards += rewardShards;
    st.stats.shardsEarned = (st.stats.shardsEarned || 0) + rewardShards;
    claimedData = { achievementId, tier: currentTier + 1, shards: rewardShards };
  }, 'achievement:claimed');

  if (claimedData) addLordXp(60);
  return claimedData;
}

/**
 * Прокачивает уровень слота Казарм (Ур. 1 -> 30)
 */
export function upgradeSlot(rankKey) {
  const st = getState();
  const currentLvl = st.army.slotLevels[rankKey] || 1;
  if (currentLvl >= (GAME_CONFIG.slotMaxLevel || 30)) return false;

  const cost = Math.round(50 * Math.pow(1.22, currentLvl - 1));
  if (st.resources.gold < cost) return false;

  mutateState((draft) => {
    draft.resources.gold -= cost;
    draft.army.slotLevels[rankKey] = currentLvl + 1;
  }, 'army:updated');
  return true;
}

/**
 * Улучшает одну из 4 построек Цитадели (Донжон, Алтарь, Плац, Башня Архивариуса)
 */
export function upgradeBuilding(buildingId) {
  const st = getState();
  const currentLvl = st.buildings[buildingId] || 1;
  const bldCfg = (CITADEL_BUILDINGS || []).find((b) => b.id === buildingId);
  const maxLvl = bldCfg?.maxLevel || 10;
  if (currentLvl >= maxLvl) return false;

  const baseCost = bldCfg?.baseGoldCost || 180;
  const growth = bldCfg?.costGrowth || 1.42;
  const cost = Math.round(baseCost * Math.pow(growth, currentLvl - 1));
  if (st.resources.gold < cost) return false;

  mutateState((draft) => {
    draft.resources.gold -= cost;
    draft.buildings[buildingId] = currentLvl + 1;
  }, 'buildings:updated');
  return true;
}

/**
 * Переплавляет 50 лишних фрагментов бойца в 5 Слитков Тьмы в Кузнице
 */
export function smeltFragments(cardId) {
  const st = getState();
  const cardState = st.army.unlockedCards[cardId];
  if (!cardState || (cardState.shards || 0) < 50) return false;

  mutateState((draft) => {
    draft.army.unlockedCards[cardId].shards -= 50;
    draft.resources.ingots += 5;
  }, 'forge:smelted');
  return true;
}

/**
 * Завершает боевой забег: при поражении сохраняет 70% заработанного золота
 */
export function finishBattleRun({ victory, goldLoot = 0, shardsLoot = 0, xpLoot = 0 }) {
  const goldMultiplier = victory ? 1.0 : (GAME_CONFIG.defeatGoldKeepRatio || 0.7);
  const finalGold = Math.floor(goldLoot * goldMultiplier);
  const finalShards = Math.floor(shardsLoot);

  mutateState((st) => {
    st.resources.gold += finalGold;
    st.resources.darkShards += finalShards;
    st.stats.totalGold = (st.stats.totalGold || 0) + finalGold;
    st.stats.shardsEarned = (st.stats.shardsEarned || 0) + finalShards;
    if (victory && st.battle?.flawless) {
      st.stats.flawlessWins = (st.stats.flawlessWins || 0) + 1;
    }
    st.battle = null;
  }, 'battle:finished');

  if (xpLoot > 0) addLordXp(xpLoot);
  flushSave();
  return { victory, finalGold, finalShards };
}
