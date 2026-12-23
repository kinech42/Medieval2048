/**
 * 2048: Цитадель Тьмы — Конфигурация игры, справочники и баланс (v2.0)
 * Все объекты заморожены через deepFreeze, тексты вынесены в ключи локализации.
 */

export function deepFreeze(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  Object.keys(obj).forEach((key) => {
    const prop = obj[key];
    if (typeof prop === 'object' && prop !== null && !Object.isFrozen(prop)) {
      deepFreeze(prop);
    }
  });
  return Object.freeze(obj);
}

// Карта фоновых изображений и атмосферных эффектов для каждой сцены
export const BG_ASSETS = deepFreeze({
  citadel: { src: 'assets/bg/citadel.jpg', ambient: 'embers' },
  battleHall: { src: 'assets/bg/battle_hall.jpg', ambient: 'dust' },
  arenas: {
    1: { src: 'assets/bg/arena_ch1.jpg', ambient: 'ash' },
    2: { src: 'assets/bg/arena_ch2.jpg', ambient: 'souls' },
    3: { src: 'assets/bg/arena_ch3.jpg', ambient: 'frost' },
    4: { src: 'assets/bg/arena_ch4.jpg', ambient: 'spores' },
    5: { src: 'assets/bg/arena_ch5.jpg', ambient: 'void' },
    6: { src: 'assets/bg/arena_ch6.jpg', ambient: 'usurper' }
  }
});

export const GAME_CONFIG = deepFreeze({
  saveKey: 'citadel_darkness_save_v2',
  backupSaveKey: 'citadel_save_backup',
  saveVersion: 2,
  saveThrottleMs: 1500,
  inputLockTimeoutMs: 2500,
  maxDpr: 2,
  maxParticles: 250,
  gridSize: 4,
  altarOfflineCapSec: 28800,
  overkillTransferCap: 0.5,
  defeatGoldKeepRatio: 0.7,
  panicAttackPenalty: 0.2,
  inspireBonus: 0.15,
  battleCryMinRank: 128,
  slotMaxLevel: 30,
  slotLevelDamageStep: 0.1,
  slotBaseUpgradeCost: 50,
  slotUpgradeCostGrowth: 1.22,
  forgeMeltFragmentsIn: 50,
  forgeMeltIngotsOut: 5,
  adLimits: {
    revivePerRun: 1,
    bossRelicRerollPerRun: 1,
    doubleLootPerRun: 1,
    dailyTacticalRefills: 3,
    interstitialCooldownSec: 180
  }
});

export const RANKS = deepFreeze([
  { rank: 2, tier: 1, baseDmg: 2, role: 'infantry', i18n: 'rank_2' },
  { rank: 4, tier: 2, baseDmg: 5, role: 'ranged', i18n: 'rank_4' },
  { rank: 8, tier: 3, baseDmg: 12, role: 'infantry', i18n: 'rank_8' },
  { rank: 16, tier: 4, baseDmg: 28, role: 'tank', i18n: 'rank_16' },
  { rank: 32, tier: 5, baseDmg: 65, role: 'ranged', i18n: 'rank_32' },
  { rank: 64, tier: 6, baseDmg: 150, role: 'infantry', i18n: 'rank_64' },
  { rank: 128, tier: 7, baseDmg: 340, role: 'tank', i18n: 'rank_128' },
  { rank: 256, tier: 8, baseDmg: 750, role: 'ranged', i18n: 'rank_256' },
  { rank: 512, tier: 9, baseDmg: 1700, role: 'infantry', i18n: 'rank_512' },
  { rank: 1024, tier: 10, baseDmg: 3800, role: 'siege', i18n: 'rank_1024' },
  { rank: 2048, tier: 11, baseDmg: 8500, role: 'siege', i18n: 'rank_2048' }
]);
export const LEADERS = deepFreeze([
  {
    id: 'mordred',
    nameKey: 'leader_mordred_name',
    titleKey: 'leader_mordred_title',
    passiveKey: 'leader_mordred_passive',
    ultNameKey: 'leader_mordred_ult_name',
    ultDescKey: 'leader_mordred_ult_desc',
    unlockType: 'free',
    unlockCost: 0,
    baseHp: 120,
    rageMax: 100,
    passive: { infantryDmgBonus: 0.1, manualAttackBonus: 0.15 },
    ultimate: { type: 'aoe_strike', mult: 2.5, applyInspire: true }
  },
  {
    id: 'malakor',
    nameKey: 'leader_malakor_name',
    titleKey: 'leader_malakor_title',
    passiveKey: 'leader_malakor_passive',
    ultNameKey: 'leader_malakor_ult_name',
    ultDescKey: 'leader_malakor_ult_desc',
    unlockType: 'leader_shards',
    unlockCost: 30,
    baseHp: 105,
    rageMax: 100,
    passive: { mergeRageBonus: 12, bonusVsCursed: 0.25 },
    ultimate: { type: 'summon_and_heal', summonRank: 8, summonCount: 2, healPct: 0.2 }
  },
  {
    id: 'astrid',
    nameKey: 'leader_astrid_name',
    titleKey: 'leader_astrid_title',
    passiveKey: 'leader_astrid_passive',
    ultNameKey: 'leader_astrid_ult_name',
    ultDescKey: 'leader_astrid_ult_desc',
    unlockType: 'gold',
    unlockCost: 2500,
    baseHp: 145,
    rageMax: 100,
    passive: { damageReduction: 0.15, tankArmorBonus: 0.2 },
    ultimate: { type: 'cleanse_shield_heal', cleanse: true, shieldHp: 35, healPct: 0.15 }
  },
  {
    id: 'cassian',
    nameKey: 'leader_cassian_name',
    titleKey: 'leader_cassian_title',
    passiveKey: 'leader_cassian_passive',
    ultNameKey: 'leader_cassian_ult_name',
    ultDescKey: 'leader_cassian_ult_desc',
    unlockType: 'gold',
    unlockCost: 5000,
    baseHp: 115,
    rageMax: 100,
    passive: { critIgnite: true, battleCryMinRank: 64 },
    ultimate: { type: 'pierce_fire_aoe', mult: 2.2, ignoreArmor: true }
  }
]);

export const UNIT_CARDS = deepFreeze([
  // Ранг 2 (Tier 1) — Пехота
  { id: 'u2_base', rank: 2, role: 'infantry', rarity: 'common', sprite: 'u2_base.png', nameKey: 'u2_base_n', loreKey: 'u2_base_l', skillKey: 'u2_base_s', effect: { type: 'flat_bonus', val: 0.05 } },
  { id: 'u2_alt1', rank: 2, role: 'infantry', rarity: 'rare', sprite: 'u2_alt1.png', nameKey: 'u2_alt1_n', loreKey: 'u2_alt1_l', skillKey: 'u2_alt1_s', effect: { type: 'merge_rage', val: 3 } },
  { id: 'u2_alt2', rank: 2, role: 'infantry', rarity: 'rare', sprite: 'u2_alt2.png', nameKey: 'u2_alt2_n', loreKey: 'u2_alt2_l', skillKey: 'u2_alt2_s', effect: { type: 'gold_drop', val: 0.08 } },
  { id: 'u2_alt3', rank: 2, role: 'infantry', rarity: 'epic', sprite: 'u2_alt3.png', nameKey: 'u2_alt3_n', loreKey: 'u2_alt3_l', skillKey: 'u2_alt3_s', effect: { type: 'bleed', val: 2 } },
  { id: 'u2_alt4', rank: 2, role: 'infantry', rarity: 'legendary', sprite: 'u2_alt4.png', nameKey: 'u2_alt4_n', loreKey: 'u2_alt4_l', skillKey: 'u2_alt4_s', effect: { type: 'spawn_4_chance', val: 0.06 } },

  // Ранг 4 (Tier 2) — Стрелки
  { id: 'u4_base', rank: 4, role: 'ranged', rarity: 'common', sprite: 'u4_base.png', nameKey: 'u4_base_n', loreKey: 'u4_base_l', skillKey: 'u4_base_s', effect: { type: 'first_strike', val: 0.1 } },
  { id: 'u4_alt1', rank: 4, role: 'ranged', rarity: 'rare', sprite: 'u4_alt1.png', nameKey: 'u4_alt1_n', loreKey: 'u4_alt1_l', skillKey: 'u4_alt1_s', effect: { type: 'poison', val: 3 } },
  { id: 'u4_alt2', rank: 4, role: 'ranged', rarity: 'rare', sprite: 'u4_alt2.png', nameKey: 'u4_alt2_n', loreKey: 'u4_alt2_l', skillKey: 'u4_alt2_s', effect: { type: 'crit_chance', val: 0.08 } },
  { id: 'u4_alt3', rank: 4, role: 'ranged', rarity: 'epic', sprite: 'u4_alt3.png', nameKey: 'u4_alt3_n', loreKey: 'u4_alt3_l', skillKey: 'u4_alt3_s', effect: { type: 'armor_shred', val: 0.1 } },
  { id: 'u4_alt4', rank: 4, role: 'ranged', rarity: 'legendary', sprite: 'u4_alt4.png', nameKey: 'u4_alt4_n', loreKey: 'u4_alt4_l', skillKey: 'u4_alt4_s', effect: { type: 'double_shot', val: 0.15 } },

  // Ранг 8 (Tier 3) — Пехота
  { id: 'u8_base', rank: 8, role: 'infantry', rarity: 'common', sprite: 'u8_base.png', nameKey: 'u8_base_n', loreKey: 'u8_base_l', skillKey: 'u8_base_s', effect: { type: 'flat_bonus', val: 0.08 } },
  { id: 'u8_alt1', rank: 8, role: 'infantry', rarity: 'rare', sprite: 'u8_alt1.png', nameKey: 'u8_alt1_n', loreKey: 'u8_alt1_l', skillKey: 'u8_alt1_s', effect: { type: 'lifesteal', val: 1 } },
  { id: 'u8_alt2', rank: 8, role: 'infantry', rarity: 'rare', sprite: 'u8_alt2.png', nameKey: 'u8_alt2_n', loreKey: 'u8_alt2_l', skillKey: 'u8_alt2_s', effect: { type: 'vs_boss', val: 0.12 } },
  { id: 'u8_alt3', rank: 8, role: 'infantry', rarity: 'epic', sprite: 'u8_alt3.png', nameKey: 'u8_alt3_n', loreKey: 'u8_alt3_l', skillKey: 'u8_alt3_s', effect: { type: 'inspire_boost', val: 0.05 } },
  { id: 'u8_alt4', rank: 8, role: 'infantry', rarity: 'legendary', sprite: 'u8_alt4.png', nameKey: 'u8_alt4_n', loreKey: 'u8_alt4_l', skillKey: 'u8_alt4_s', effect: { type: 'cleave', val: 0.2 } },

  // Ранг 16 (Tier 4) — Танки
  { id: 'u16_base', rank: 16, role: 'tank', rarity: 'common', sprite: 'u16_base.png', nameKey: 'u16_base_n', loreKey: 'u16_base_l', skillKey: 'u16_base_s', effect: { type: 'shield_on_merge', val: 3 } },
  { id: 'u16_alt1', rank: 16, role: 'tank', rarity: 'rare', sprite: 'u16_alt1.png', nameKey: 'u16_alt1_n', loreKey: 'u16_alt1_l', skillKey: 'u16_alt1_s', effect: { type: 'dmg_reduce', val: 0.04 } },
  { id: 'u16_alt2', rank: 16, role: 'tank', rarity: 'rare', sprite: 'u16_alt2.png', nameKey: 'u16_alt2_n', loreKey: 'u16_alt2_l', skillKey: 'u16_alt2_s', effect: { type: 'thorns', val: 5 } },
  { id: 'u16_alt3', rank: 16, role: 'tank', rarity: 'epic', sprite: 'u16_alt3.png', nameKey: 'u16_alt3_n', loreKey: 'u16_alt3_l', skillKey: 'u16_alt3_s', effect: { type: 'heal_wave', val: 3 } },
  { id: 'u16_alt4', rank: 16, role: 'tank', rarity: 'legendary', sprite: 'u16_alt4.png', nameKey: 'u16_alt4_n', loreKey: 'u16_alt4_l', skillKey: 'u16_alt4_s', effect: { type: 'boss_delay_chance', val: 0.1 } },

  // Ранг 32 (Tier 5) — Стрелки
  { id: 'u32_base', rank: 32, role: 'ranged', rarity: 'common', sprite: 'u32_base.png', nameKey: 'u32_base_n', loreKey: 'u32_base_l', skillKey: 'u32_base_s', effect: { type: 'first_strike', val: 0.14 } },
  { id: 'u32_alt1', rank: 32, role: 'ranged', rarity: 'rare', sprite: 'u32_alt1.png', nameKey: 'u32_alt1_n', loreKey: 'u32_alt1_l', skillKey: 'u32_alt1_s', effect: { type: 'ignite', val: 8 } },
  { id: 'u32_alt2', rank: 32, role: 'ranged', rarity: 'rare', sprite: 'u32_alt2.png', nameKey: 'u32_alt2_n', loreKey: 'u32_alt2_l', skillKey: 'u32_alt2_s', effect: { type: 'crit_dmg', val: 0.25 } },
  { id: 'u32_alt3', rank: 32, role: 'ranged', rarity: 'epic', sprite: 'u32_alt3.png', nameKey: 'u32_alt3_n', loreKey: 'u32_alt3_l', skillKey: 'u32_alt3_s', effect: { type: 'poison', val: 10 } },
  { id: 'u32_alt4', rank: 32, role: 'ranged', rarity: 'legendary', sprite: 'u32_alt4.png', nameKey: 'u32_alt4_n', loreKey: 'u32_alt4_l', skillKey: 'u32_alt4_s', effect: { type: 'execute_low', val: 0.25 } },
  // Ранг 64 (Tier 6) — Пехота
  { id: 'u64_base', rank: 64, role: 'infantry', rarity: 'common', sprite: 'u64_base.png', nameKey: 'u64_base_n', loreKey: 'u64_base_l', skillKey: 'u64_base_s', effect: { type: 'flat_bonus', val: 0.1 } },
  { id: 'u64_alt1', rank: 64, role: 'infantry', rarity: 'rare', sprite: 'u64_alt1.png', nameKey: 'u64_alt1_n', loreKey: 'u64_alt1_l', skillKey: 'u64_alt1_s', effect: { type: 'vs_boss', val: 0.18 } },
  { id: 'u64_alt2', rank: 64, role: 'infantry', rarity: 'rare', sprite: 'u64_alt2.png', nameKey: 'u64_alt2_n', loreKey: 'u64_alt2_l', skillKey: 'u64_alt2_s', effect: { type: 'lifesteal', val: 4 } },
  { id: 'u64_alt3', rank: 64, role: 'infantry', rarity: 'epic', sprite: 'u64_alt3.png', nameKey: 'u64_alt3_n', loreKey: 'u64_alt3_l', skillKey: 'u64_alt3_s', effect: { type: 'bleed', val: 18 } },
  { id: 'u64_alt4', rank: 64, role: 'infantry', rarity: 'legendary', sprite: 'u64_alt4.png', nameKey: 'u64_alt4_n', loreKey: 'u64_alt4_l', skillKey: 'u64_alt4_s', effect: { type: 'rage_on_hit', val: 6 } },

  // Ранг 128 (Tier 7) — Танки
  { id: 'u128_base', rank: 128, role: 'tank', rarity: 'common', sprite: 'u128_base.png', nameKey: 'u128_base_n', loreKey: 'u128_base_l', skillKey: 'u128_base_s', effect: { type: 'shield_on_merge', val: 8 } },
  { id: 'u128_alt1', rank: 128, role: 'tank', rarity: 'rare', sprite: 'u128_alt1.png', nameKey: 'u128_alt1_n', loreKey: 'u128_alt1_l', skillKey: 'u128_alt1_s', effect: { type: 'dmg_reduce', val: 0.07 } },
  { id: 'u128_alt2', rank: 128, role: 'tank', rarity: 'rare', sprite: 'u128_alt2.png', nameKey: 'u128_alt2_n', loreKey: 'u128_alt2_l', skillKey: 'u128_alt2_s', effect: { type: 'battle_cry_boost', val: 0.2 } },
  { id: 'u128_alt3', rank: 128, role: 'tank', rarity: 'epic', sprite: 'u128_alt3.png', nameKey: 'u128_alt3_n', loreKey: 'u128_alt3_l', skillKey: 'u128_alt3_s', effect: { type: 'cleanse_on_merge', val: 1 } },
  { id: 'u128_alt4', rank: 128, role: 'tank', rarity: 'legendary', sprite: 'u128_alt4.png', nameKey: 'u128_alt4_n', loreKey: 'u128_alt4_l', skillKey: 'u128_alt4_s', effect: { type: 'aura_all_dmg', val: 0.08 } },

  // Ранг 256 (Tier 8) — Стрелки
  { id: 'u256_base', rank: 256, role: 'ranged', rarity: 'common', sprite: 'u256_base.png', nameKey: 'u256_base_n', loreKey: 'u256_base_l', skillKey: 'u256_base_s', effect: { type: 'first_strike', val: 0.18 } },
  { id: 'u256_alt1', rank: 256, role: 'ranged', rarity: 'rare', sprite: 'u256_alt1.png', nameKey: 'u256_alt1_n', loreKey: 'u256_alt1_l', skillKey: 'u256_alt1_s', effect: { type: 'armor_shred', val: 0.2 } },
  { id: 'u256_alt2', rank: 256, role: 'ranged', rarity: 'rare', sprite: 'u256_alt2.png', nameKey: 'u256_alt2_n', loreKey: 'u256_alt2_l', skillKey: 'u256_alt2_s', effect: { type: 'ignite', val: 45 } },
  { id: 'u256_alt3', rank: 256, role: 'ranged', rarity: 'epic', sprite: 'u256_alt3.png', nameKey: 'u256_alt3_n', loreKey: 'u256_alt3_l', skillKey: 'u256_alt3_s', effect: { type: 'crit_chance', val: 0.15 } },
  { id: 'u256_alt4', rank: 256, role: 'ranged', rarity: 'legendary', sprite: 'u256_alt4.png', nameKey: 'u256_alt4_n', loreKey: 'u256_alt4_l', skillKey: 'u256_alt4_s', effect: { type: 'chain_lightning', val: 0.3 } },

  // Ранг 512 (Tier 9) — Пехота
  { id: 'u512_base', rank: 512, role: 'infantry', rarity: 'common', sprite: 'u512_base.png', nameKey: 'u512_base_n', loreKey: 'u512_base_l', skillKey: 'u512_base_s', effect: { type: 'flat_bonus', val: 0.12 } },
  { id: 'u512_alt1', rank: 512, role: 'infantry', rarity: 'rare', sprite: 'u512_alt1.png', nameKey: 'u512_alt1_n', loreKey: 'u512_alt1_l', skillKey: 'u512_alt1_s', effect: { type: 'vs_boss', val: 0.22 } },
  { id: 'u512_alt2', rank: 512, role: 'infantry', rarity: 'rare', sprite: 'u512_alt2.png', nameKey: 'u512_alt2_n', loreKey: 'u512_alt2_l', skillKey: 'u512_alt2_s', effect: { type: 'heal_wave', val: 10 } },
  { id: 'u512_alt3', rank: 512, role: 'infantry', rarity: 'epic', sprite: 'u512_alt3.png', nameKey: 'u512_alt3_n', loreKey: 'u512_alt3_l', skillKey: 'u512_alt3_s', effect: { type: 'battle_cry_boost', val: 0.3 } },
  { id: 'u512_alt4', rank: 512, role: 'infantry', rarity: 'legendary', sprite: 'u512_alt4.png', nameKey: 'u512_alt4_n', loreKey: 'u512_alt4_l', skillKey: 'u512_alt4_s', effect: { type: 'execute_low', val: 0.35 } },

  // Ранг 1024 (Tier 10) — Осадные орудия
  { id: 'u1024_base', rank: 1024, role: 'siege', rarity: 'common', sprite: 'u1024_base.png', nameKey: 'u1024_base_n', loreKey: 'u1024_base_l', skillKey: 'u1024_base_s', effect: { type: 'siege_splash', val: 0.2 } },
  { id: 'u1024_alt1', rank: 1024, role: 'siege', rarity: 'rare', sprite: 'u1024_alt1.png', nameKey: 'u1024_alt1_n', loreKey: 'u1024_alt1_l', skillKey: 'u1024_alt1_s', effect: { type: 'ignite', val: 140 } },
  { id: 'u1024_alt2', rank: 1024, role: 'siege', rarity: 'rare', sprite: 'u1024_alt2.png', nameKey: 'u1024_alt2_n', loreKey: 'u1024_alt2_l', skillKey: 'u1024_alt2_s', effect: { type: 'armor_shred', val: 0.3 } },
  { id: 'u1024_alt3', rank: 1024, role: 'siege', rarity: 'epic', sprite: 'u1024_alt3.png', nameKey: 'u1024_alt3_n', loreKey: 'u1024_alt3_l', skillKey: 'u1024_alt3_s', effect: { type: 'vs_boss', val: 0.25 } },
  { id: 'u1024_alt4', rank: 1024, role: 'siege', rarity: 'legendary', sprite: 'u1024_alt4.png', nameKey: 'u1024_alt4_n', loreKey: 'u1024_alt4_l', skillKey: 'u1024_alt4_s', effect: { type: 'overkill_boost', val: 0.1 } },

  // Ранг 2048 (Tier 11) — Осадные орудия / Легенды Цитадели
  { id: 'u2048_base', rank: 2048, role: 'siege', rarity: 'common', sprite: 'u2048_base.png', nameKey: 'u2048_base_n', loreKey: 'u2048_base_l', skillKey: 'u2048_base_s', effect: { type: 'flat_bonus', val: 0.15 } },
  { id: 'u2048_alt1', rank: 2048, role: 'siege', rarity: 'rare', sprite: 'u2048_alt1.png', nameKey: 'u2048_alt1_n', loreKey: 'u2048_alt1_l', skillKey: 'u2048_alt1_s', effect: { type: 'vs_boss', val: 0.3 } },
  { id: 'u2048_alt2', rank: 2048, role: 'siege', rarity: 'epic', sprite: 'u2048_alt2.png', nameKey: 'u2048_alt2_n', loreKey: 'u2048_alt2_l', skillKey: 'u2048_alt2_s', effect: { type: 'battle_cry_boost', val: 0.4 } },
  { id: 'u2048_alt3', rank: 2048, role: 'siege', rarity: 'epic', sprite: 'u2048_alt3.png', nameKey: 'u2048_alt3_n', loreKey: 'u2048_alt3_l', skillKey: 'u2048_alt3_s', effect: { type: 'aura_all_dmg', val: 0.15 } },
  { id: 'u2048_alt4', rank: 2048, role: 'siege', rarity: 'legendary', sprite: 'u2048_alt4.png', nameKey: 'u2048_alt4_n', loreKey: 'u2048_alt4_l', skillKey: 'u2048_alt4_s', effect: { type: 'apocalypse_strike', val: 0.25 } }
]);

export const STAR_LEVELS = deepFreeze([
  { star: 1, fragmentsReq: 0, statMult: 1.0, skillMult: 1.0 },
  { star: 2, fragmentsReq: 15, statMult: 1.15, skillMult: 1.2 },
  { star: 3, fragmentsReq: 35, statMult: 1.32, skillMult: 1.45 },
  { star: 4, fragmentsReq: 70, statMult: 1.5, skillMult: 1.75 },
  { star: 5, fragmentsReq: 120, statMult: 1.7, skillMult: 2.1 }
]);

export const FORGE_RUNES = deepFreeze([
  { id: 'rune_fury', nameKey: 'rune_fury_name', descKey: 'rune_fury_desc', maxLevel: 15, baseIngotCost: 5, costStep: 3, statType: 'all_damage_pct', valPerLevel: 0.025 },
  { id: 'rune_bastion', nameKey: 'rune_bastion_name', descKey: 'rune_bastion_desc', maxLevel: 15, baseIngotCost: 5, costStep: 3, statType: 'leader_hp_pct', valPerLevel: 0.03 },
  { id: 'rune_greed', nameKey: 'rune_greed_name', descKey: 'rune_greed_desc', maxLevel: 15, baseIngotCost: 6, costStep: 4, statType: 'gold_gain_pct', valPerLevel: 0.03 },
  { id: 'rune_wrath', nameKey: 'rune_wrath_name', descKey: 'rune_wrath_desc', maxLevel: 10, baseIngotCost: 8, costStep: 5, statType: 'crit_damage_pct', valPerLevel: 0.05 }
]);

export const CITADEL_BUILDINGS = deepFreeze([
  { id: 'keep', nameKey: 'bld_keep_name', descKey: 'bld_keep_desc', maxLevel: 10, baseGoldCost: 200, costGrowth: 1.45, effectsPerLevel: { hpBonus: 15, goldMult: 0.05, unlocksChapterAtLevels: [1, 2, 3, 5, 7, 9] } },
  { id: 'altar', nameKey: 'bld_altar_name', descKey: 'bld_altar_desc', maxLevel: 10, baseGoldCost: 180, costGrowth: 1.4, effectsPerLevel: { shardsPerHour: 3, startRage: 5 } },
  { id: 'parade', nameKey: 'bld_parade_name', descKey: 'bld_parade_desc', maxLevel: 10, baseGoldCost: 220, costGrowth: 1.42, effectsPerLevel: { startUnits: 0.3, rank4SpawnChance: 0.03 } },
  { id: 'archivist', nameKey: 'bld_archivist_name', descKey: 'bld_archivist_desc', maxLevel: 10, baseGoldCost: 160, costGrowth: 1.38, effectsPerLevel: { xpMult: 0.04, discoveryRewardMult: 0.1 } }
]);
export const CHAPTERS = deepFreeze([
  { id: 1, nameKey: 'ch1_name', waves: 15, hpStart: 18, hpEnd: 420, baseGold: 15, keepReq: 1, bossWaves: [5, 10, 15] },
  { id: 2, nameKey: 'ch2_name', waves: 20, hpStart: 380, hpEnd: 1850, baseGold: 28, keepReq: 2, bossWaves: [5, 10, 15, 20] },
  { id: 3, nameKey: 'ch3_name', waves: 20, hpStart: 1600, hpEnd: 6400, baseGold: 45, keepReq: 3, bossWaves: [5, 10, 15, 20] },
  { id: 4, nameKey: 'ch4_name', waves: 25, hpStart: 5800, hpEnd: 19500, baseGold: 70, keepReq: 5, bossWaves: [5, 10, 15, 20, 25] },
  { id: 5, nameKey: 'ch5_name', waves: 25, hpStart: 18000, hpEnd: 46000, baseGold: 105, keepReq: 7, bossWaves: [5, 10, 15, 20, 25] },
  { id: 6, nameKey: 'ch6_name', waves: 30, hpStart: 42000, hpEnd: 85000, baseGold: 150, keepReq: 9, bossWaves: [5, 10, 15, 20, 25, 30] }
]);

export const DARK_SEALS = deepFreeze([
  { id: 0, nameKey: 'seal_0', enemyHpMult: 1.0, enemyDmgMult: 1.0, rewardMult: 1.0 },
  { id: 1, nameKey: 'seal_1', enemyHpMult: 1.35, enemyDmgMult: 1.15, rewardMult: 1.3 },
  { id: 2, nameKey: 'seal_2', enemyHpMult: 1.8, enemyDmgMult: 1.3, rewardMult: 1.65 },
  { id: 3, nameKey: 'seal_3', enemyHpMult: 2.4, enemyDmgMult: 1.5, rewardMult: 2.1 }
]);

export const BOSSES = deepFreeze([
  // Глава I (3 босса)
  { id: 'b_1_5', chapter: 1, wave: 5, isFinal: false, nameKey: 'b_1_5_n', mechanicKey: 'b_mech_burn_tile', countdown: 5, dmgPct: 0.28, ability: 'burn_tile' },
  { id: 'b_1_10', chapter: 1, wave: 10, isFinal: false, nameKey: 'b_1_10_n', mechanicKey: 'b_mech_armor', countdown: 5, dmgPct: 0.30, ability: 'armor_shield' },
  { id: 'b_1_15', chapter: 1, wave: 15, isFinal: true, nameKey: 'b_1_15_n', mechanicKey: 'b_mech_ash_storm', countdown: 4, dmgPct: 0.32, ability: 'ash_storm' },
  // Глава II (4 босса)
  { id: 'b_2_5', chapter: 2, wave: 5, isFinal: false, nameKey: 'b_2_5_n', mechanicKey: 'b_mech_poison', countdown: 5, dmgPct: 0.28, ability: 'poison_mist' },
  { id: 'b_2_10', chapter: 2, wave: 10, isFinal: false, nameKey: 'b_2_10_n', mechanicKey: 'b_mech_lock_tile', countdown: 5, dmgPct: 0.30, ability: 'lock_tile' },
  { id: 'b_2_15', chapter: 2, wave: 15, isFinal: false, nameKey: 'b_2_15_n', mechanicKey: 'b_mech_drain_rage', countdown: 4, dmgPct: 0.31, ability: 'drain_rage' },
  { id: 'b_2_20', chapter: 2, wave: 20, isFinal: true, nameKey: 'b_2_20_n', mechanicKey: 'b_mech_soul_reap', countdown: 4, dmgPct: 0.33, ability: 'soul_reap' },
  // Глава III (4 босса)
  { id: 'b_3_5', chapter: 3, wave: 5, isFinal: false, nameKey: 'b_3_5_n', mechanicKey: 'b_mech_freeze_tile', countdown: 5, dmgPct: 0.29, ability: 'freeze_tile' },
  { id: 'b_3_10', chapter: 3, wave: 10, isFinal: false, nameKey: 'b_3_10_n', mechanicKey: 'b_mech_armor', countdown: 5, dmgPct: 0.30, ability: 'frost_armor' },
  { id: 'b_3_15', chapter: 3, wave: 15, isFinal: false, nameKey: 'b_3_15_n', mechanicKey: 'b_mech_slow_ranged', countdown: 4, dmgPct: 0.32, ability: 'blizzard' },
  { id: 'b_3_20', chapter: 3, wave: 20, isFinal: true, nameKey: 'b_3_20_n', mechanicKey: 'b_mech_frost_nova', countdown: 4, dmgPct: 0.34, ability: 'frost_nova' },
  // Глава IV (5 боссов)
  { id: 'b_4_5', chapter: 4, wave: 5, isFinal: false, nameKey: 'b_4_5_n', mechanicKey: 'b_mech_poison', countdown: 5, dmgPct: 0.29, ability: 'plague_spores' },
  { id: 'b_4_10', chapter: 4, wave: 10, isFinal: false, nameKey: 'b_4_10_n', mechanicKey: 'b_mech_regen', countdown: 5, dmgPct: 0.31, ability: 'bog_regen' },
  { id: 'b_4_15', chapter: 4, wave: 15, isFinal: false, nameKey: 'b_4_15_n', mechanicKey: 'b_mech_weaken', countdown: 4, dmgPct: 0.32, ability: 'miasma' },
  { id: 'b_4_20', chapter: 4, wave: 20, isFinal: false, nameKey: 'b_4_20_n', mechanicKey: 'b_mech_lock_tile', countdown: 4, dmgPct: 0.33, ability: 'mire_trap' },
  { id: 'b_4_25', chapter: 4, wave: 25, isFinal: true, nameKey: 'b_4_25_n', mechanicKey: 'b_mech_pandemic', countdown: 4, dmgPct: 0.34, ability: 'pandemic' },
  // Глава V (5 боссов)
  { id: 'b_5_5', chapter: 5, wave: 5, isFinal: false, nameKey: 'b_5_5_n', mechanicKey: 'b_mech_drain_rage', countdown: 5, dmgPct: 0.30, ability: 'void_siphon' },
  { id: 'b_5_10', chapter: 5, wave: 10, isFinal: false, nameKey: 'b_5_10_n', mechanicKey: 'b_mech_burn_tile', countdown: 4, dmgPct: 0.31, ability: 'rift_burn' },
  { id: 'b_5_15', chapter: 5, wave: 15, isFinal: false, nameKey: 'b_5_15_n', mechanicKey: 'b_mech_shuffle', countdown: 4, dmgPct: 0.32, ability: 'chaos_warp' },
  { id: 'b_5_20', chapter: 5, wave: 20, isFinal: false, nameKey: 'b_5_20_n', mechanicKey: 'b_mech_armor', countdown: 4, dmgPct: 0.34, ability: 'abyss_shell' },
  { id: 'b_5_25', chapter: 5, wave: 25, isFinal: true, nameKey: 'b_5_25_n', mechanicKey: 'b_mech_spark_eater', countdown: 4, dmgPct: 0.35, ability: 'spark_devour' },
  // Глава VI (6 боссов)
  { id: 'b_6_5', chapter: 6, wave: 5, isFinal: false, nameKey: 'b_6_5_n', mechanicKey: 'b_mech_lock_tile', countdown: 4, dmgPct: 0.30, ability: 'obsidian_seal' },
  { id: 'b_6_10', chapter: 6, wave: 10, isFinal: false, nameKey: 'b_6_10_n', mechanicKey: 'b_mech_regen', countdown: 4, dmgPct: 0.31, ability: 'blood_rite' },
  { id: 'b_6_15', chapter: 6, wave: 15, isFinal: false, nameKey: 'b_6_15_n', mechanicKey: 'b_mech_weaken', countdown: 4, dmgPct: 0.33, ability: 'royal_curse' },
  { id: 'b_6_20', chapter: 6, wave: 20, isFinal: false, nameKey: 'b_6_20_n', mechanicKey: 'b_mech_shuffle', countdown: 4, dmgPct: 0.34, ability: 'throne_quake' },
  { id: 'b_6_25', chapter: 6, wave: 25, isFinal: false, nameKey: 'b_6_25_n', mechanicKey: 'b_mech_drain_rage', countdown: 3, dmgPct: 0.35, ability: 'soul_eclipse' },
  { id: 'b_6_30', chapter: 6, wave: 30, isFinal: true, nameKey: 'b_6_30_n', mechanicKey: 'b_mech_usurper', countdown: 3, dmgPct: 0.35, ability: 'usurper_wrath' }
]);

export const BOSS_RELICS = deepFreeze([
  { id: 'rel_whetstone', nameKey: 'rel_whetstone_n', descKey: 'rel_whetstone_d', rarity: 'common', effect: { allDmg: 0.15 } },
  { id: 'rel_vamp_fang', nameKey: 'rel_vamp_fang_n', descKey: 'rel_vamp_fang_d', rarity: 'rare', effect: { healOnKill: 6 } },
  { id: 'rel_war_horn', nameKey: 'rel_war_horn_n', descKey: 'rel_war_horn_d', rarity: 'rare', effect: { ragePerMerge: 4 } },
  { id: 'rel_sniper_eye', nameKey: 'rel_sniper_eye_n', descKey: 'rel_sniper_eye_d', rarity: 'rare', effect: { rangedDmg: 0.25 } },
  { id: 'rel_iron_aegis', nameKey: 'rel_iron_aegis_n', descKey: 'rel_iron_aegis_d', rarity: 'epic', effect: { dmgReduce: 0.15 } },
  { id: 'rel_midas_coin', nameKey: 'rel_midas_coin_n', descKey: 'rel_midas_coin_d', rarity: 'epic', effect: { goldBonus: 0.3 } },
  { id: 'rel_ember_heart', nameKey: 'rel_ember_heart_n', descKey: 'rel_ember_heart_d', rarity: 'epic', effect: { critChance: 0.12, critDmg: 0.35 } },
  { id: 'rel_overlord_crown', nameKey: 'rel_overlord_crown_n', descKey: 'rel_overlord_crown_d', rarity: 'legendary', effect: { overkillCapBonus: 0.2, allDmg: 0.2 } },
  { id: 'rel_chronos_sand', nameKey: 'rel_chronos_sand_n', descKey: 'rel_chronos_sand_d', rarity: 'legendary', effect: { bossCountdownBonus: 1 } }
]);

export const SHOP_CHESTS = deepFreeze([
  { id: 'chest_recruit', nameKey: 'chest_recruit_n', descKey: 'chest_recruit_d', currency: 'gold', cost: 150, pityMax: 0, rewards: { fragmentsMin: 5, fragmentsMax: 12, leaderShardChance: 0.15 } },
  { id: 'chest_veteran', nameKey: 'chest_veteran_n', descKey: 'chest_veteran_d', currency: 'shards', cost: 40, pityMax: 5, pityRarity: 'epic', rewards: { fragmentsMin: 15, fragmentsMax: 30, leaderShardChance: 0.45 } },
  { id: 'chest_reliquary', nameKey: 'chest_reliquary_n', descKey: 'chest_reliquary_d', currency: 'shards', cost: 110, pityMax: 10, pityRarity: 'legendary', rewards: { fragmentsMin: 40, fragmentsMax: 75, leaderShardChance: 0.85, ingotsBonus: 5 } }
]);

export const LORD_PROFILE_CONFIG = deepFreeze({
  nameMinLen: 3,
  nameMaxLen: 16,
  mottoMaxLen: 48,
  baseXpPerLevel: 120,
  xpStepPerLevel: 45,
  inspireBonusPerLevel: 0.01,
  titles: [
    { minLevel: 1, key: 'title_1' }, { minLevel: 5, key: 'title_5' }, { minLevel: 10, key: 'title_10' },
    { minLevel: 20, key: 'title_20' }, { minLevel: 35, key: 'title_35' }, { minLevel: 50, key: 'title_50' }
  ],
  crests: [
    { id: 'crest_crow', nameKey: 'crest_crow', unlockType: 'free', reqVal: 0 },
    { id: 'crest_wolf', nameKey: 'crest_wolf', unlockType: 'lord_level', reqVal: 3 },
    { id: 'crest_skull', nameKey: 'crest_skull', unlockType: 'chapter', reqVal: 2 },
    { id: 'crest_flame', nameKey: 'crest_flame', unlockType: 'chapter', reqVal: 4 },
    { id: 'crest_frost', nameKey: 'crest_frost', unlockType: 'bosses', reqVal: 10 },
    { id: 'crest_obsidian', nameKey: 'crest_obsidian', unlockType: 'siege_wave', reqVal: 25 },
    { id: 'crest_dragon', nameKey: 'crest_dragon', unlockType: 'chapter', reqVal: 6 },
    { id: 'crest_crown', nameKey: 'crest_crown', unlockType: 'lord_level', reqVal: 25 }
  ]
});

export const VOW_30_DAYS = deepFreeze(
  Array.from({ length: 30 }, (_, idx) => {
    const day = idx + 1;
    const isMilestone = day % 7 === 0 || day === 30;
    if (day === 30) return { day, isMilestone: true, reward: { shards: 120, ingots: 15, chest: 'chest_reliquary' }, eternalBonus: { allPowerPct: 0.02, lootPct: 0.02 } };
    if (isMilestone) return { day, isMilestone: true, reward: { shards: 50, ingots: 8, chest: 'chest_veteran' }, eternalBonus: { lootPct: 0.02 } };
    const cycle = day % 3;
    if (cycle === 1) return { day, isMilestone: false, reward: { gold: 150 + day * 15 } };
    if (cycle === 2) return { day, isMilestone: false, reward: { shards: 15 + Math.floor(day / 2) } };
    return { day, isMilestone: false, reward: { fragments: 10 + Math.floor(day / 2) } };
  })
);

export const SEASON_LEAGUES = deepFreeze({
  cycleDays: 7, promoteTopRatio: 0.2, demoteBottomRatio: 0.15,
  tiers: [
    { id: 'ash', nameKey: 'league_ash', minScore: 0, weeklyReward: { gold: 400, shards: 25 } },
    { id: 'iron', nameKey: 'league_iron', minScore: 1500, weeklyReward: { gold: 900, shards: 55, ingots: 3 } },
    { id: 'obsidian', nameKey: 'league_obsidian', minScore: 4500, weeklyReward: { gold: 1800, shards: 110, ingots: 7 } },
    { id: 'immortal', nameKey: 'league_immortal', minScore: 10000, weeklyReward: { gold: 3500, shards: 220, ingots: 15 } }
  ]
});

export const DAILY_QUESTS = deepFreeze([
  { id: 'dq_merges', nameKey: 'dq_merges_n', target: 40, reward: { gold: 180, xp: 35 } },
  { id: 'dq_waves', nameKey: 'dq_waves_n', target: 8, reward: { shards: 15, xp: 40 } },
  { id: 'dq_boss', nameKey: 'dq_boss_n', target: 1, reward: { shards: 25, xp: 50 } },
  { id: 'dq_ult', nameKey: 'dq_ult_n', target: 3, reward: { gold: 220, xp: 35 } },
  { id: 'dq_chest', nameKey: 'dq_chest_n', target: 1, reward: { ingots: 2, xp: 45 } }
]);

export const ACHIEVEMENTS = deepFreeze([
  { id: 'ach_waves', statKey: 'totalWaves', nameKey: 'ach_waves_n', tiers: new Array(25, 100, 300, 1000), rewards: new Array(15, 35, 75, 150) },
  { id: 'ach_bosses', statKey: 'totalBosses', nameKey: 'ach_bosses_n', tiers: new Array(3, 15, 45, 120), rewards: new Array(20, 45, 90, 180) },
  { id: 'ach_siege', statKey: 'maxSiegeWave', nameKey: 'ach_siege_n', tiers: new Array(10, 25, 50, 100), rewards: new Array(25, 50, 100, 200) },
  { id: 'ach_merges', statKey: 'totalMerges', nameKey: 'ach_merges_n', tiers: new Array(150, 1000, 5000, 20000), rewards: new Array(15, 35, 75, 150) },
  { id: 'ach_rank', statKey: 'maxRank', nameKey: 'ach_rank_n', tiers: new Array(64, 256, 1024, 2048), rewards: new Array(20, 50, 120, 250) },
  { id: 'ach_gold', statKey: 'totalGold', nameKey: 'ach_gold_n', tiers: new Array(2000, 15000, 75000, 300000), rewards: new Array(15, 40, 85, 170) },
  { id: 'ach_warcry', statKey: 'totalWarCries', nameKey: 'ach_warcry_n', tiers: new Array(5, 30, 120, 400), rewards: new Array(20, 45, 95, 190) },
  { id: 'ach_quests', statKey: 'totalQuests', nameKey: 'ach_quests_n', tiers: new Array(5, 25, 80, 250), rewards: new Array(20, 45, 95, 190) }
]);



export function getSlotUpgradeCost(currentLevel) {
  const lvl = Math.max(1, Math.min(GAME_CONFIG.slotMaxLevel, currentLevel));
  return Math.round(GAME_CONFIG.slotBaseUpgradeCost * Math.pow(GAME_CONFIG.slotUpgradeCostGrowth, lvl - 1));
}

export function getWaveEnemyHp(chapterId, waveNum, sealId = 0) {
  const ch = CHAPTERS.find((c) => c.id === chapterId) || CHAPTERS[0];
  const seal = DARK_SEALS.find((s) => s.id === sealId) || DARK_SEALS[0];
  const t = ch.waves > 1 ? (waveNum - 1) / (ch.waves - 1) : 0;
  const baseHp = ch.hpStart * Math.pow(ch.hpEnd / ch.hpStart, Math.max(0, Math.min(1, t)));
  const isBoss = ch.bossWaves.includes(waveNum);
  return Math.round(baseHp * (isBoss ? 1.45 : 1.0) * seal.enemyHpMult);
}

export function getLordXpRequired(level) {
  return LORD_PROFILE_CONFIG.baseXpPerLevel + (Math.max(1, level) - 1) * LORD_PROFILE_CONFIG.xpStepPerLevel;
}

export const CONFIG = deepFreeze({
  BG_ASSETS, GAME_CONFIG, RANKS, LEADERS, UNIT_CARDS, STAR_LEVELS, FORGE_RUNES,
  CITADEL_BUILDINGS, CHAPTERS, DARK_SEALS, BOSSES, BOSS_RELICS, SHOP_CHESTS,
  LORD_PROFILE_CONFIG, VOW_30_DAYS, SEASON_LEAGUES, DAILY_QUESTS, ACHIEVEMENTS
});
