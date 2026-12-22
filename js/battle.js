// ============================================================================
// МОДУЛЬ БОЕВОГО ДВИЖКА: js/battle.js
// Расчёт урона, синергии, очередь атаки, оверкилл-кап и ИИ 27 боссов
// ============================================================================

import {
  GAME_CONFIG,
  RANKS,
  UNIT_CARDS,
  LEADERS,
  CHAPTERS,
  BOSSES,
  DARK_SEALS
} from './config.js';
import { GameEvents, getState } from './state.js';

const MAX_OVERKILL_RATIO = GAME_CONFIG.overkillTransferCap ?? 0.5;
const RANGED_CLASSES = new Set(['ranged', 'archer', 'siege', 'mage']);
const BOSS_WAVE_INTERVAL = 5;

const battleRuntime = {
  isAttacking: false,
  overkillCarry: 0,
  activeBuffs: [],
  bossCooldown: 0,
  turnCount: 0
};

/**
 * Инициализирует подписки боевого движка на события интерфейса и сетки
 */
export function initBattle() {
  GameEvents.on('battle:requestAttack', (opts) => {
    const st = getState();
    const tiles = st.grid?.tiles || [];
    executeArmyAttack(tiles, st, opts || {});
  });
}

/**
 * Сбрасывает временные боевые модификаторы при старте новой волны или главы.
 */
export function resetBattleRuntime(resetOverkill = false) {
  battleRuntime.isAttacking = false;
  battleRuntime.activeBuffs = [];
  battleRuntime.bossCooldown = 0;
  battleRuntime.turnCount = 0;
  if (resetOverkill) {
    battleRuntime.overkillCarry = 0;
  }
}

/**
 * Возвращает базовый урон плитки с учётом уровня слота и звёзд карточки.
 */
export function calculateUnitBaseDamage(tile, state) {
  const st = state || getState();
  const rankData = RANKS.find((r) => r.rank === tile.rank);
  if (!rankData) return 0;

  const slotLevel = st.army?.slotLevels?.[tile.rank] ?? 1;
  const cardData = UNIT_CARDS.find((c) => c.id === tile.cardId)
    || UNIT_CARDS.find((c) => c.rank === tile.rank && c.rarity === 'common');
  const stars = st.army?.unlockedCards?.[cardData?.id]?.stars ?? 1;

  const levelMult = 1 + (slotLevel - 1) * 0.1;
  const starMult = 1 + (stars - 1) * 0.08;
  const cardPowerMult = cardData?.effect?.type === 'flat_bonus' ? (1 + cardData.effect.val) : 1;

  return Math.round(rankData.baseDmg * levelMult * starMult * cardPowerMult);
}
/**
 * Собирает активные синергии на поле 4x4 (одинаковые классы и цепочки рангов).
 */
export function evaluateBoardSynergies(tiles) {
  const classCounts = {};
  const uniqueRanks = new Set();

  for (const tile of tiles) {
    if (!tile || tile.rank < 2) continue;
    const card = UNIT_CARDS.find((c) => c.id === tile.cardId)
      || UNIT_CARDS.find((c) => c.rank === tile.rank && c.rarity === 'common');
    const unitClass = card?.role || 'infantry';
    classCounts[unitClass] = (classCounts[unitClass] || 0) + 1;
    uniqueRanks.add(tile.rank);
  }

  const classMultipliers = {};
  for (const [cls, count] of Object.entries(classCounts)) {
    if (count >= 5) classMultipliers[cls] = 1.25;
    else if (count >= 3) classMultipliers[cls] = 1.12;
    else classMultipliers[cls] = 1.0;
  }

  const diversityMult = uniqueRanks.size >= 4 ? 1.1 : 1.0;
  return { classMultipliers, diversityMult };
}

/**
 * Вычисляет итоговый урон конкретной плитки в бою с учётом Полководца, синергий и баффов.
 */
export function computeTileAttack(tile, state, synergies, options = {}) {
  const st = state || getState();
  let damage = calculateUnitBaseDamage(tile, st);
  const card = UNIT_CARDS.find((c) => c.id === tile.cardId)
    || UNIT_CARDS.find((c) => c.rank === tile.rank && c.rarity === 'common');
  const unitClass = card?.role || 'infantry';
  const leaderId = st.commanders?.activeId || 'mordred';

  const lordBonus = 1 + ((st.profile?.lordLevel ?? 1) - 1) * 0.01;
  damage *= (synergies.classMultipliers[unitClass] || 1.0) * synergies.diversityMult * lordBonus;

  if (leaderId === 'mordred' && unitClass === 'infantry') {
    damage *= 1.1;
  } else if (leaderId === 'malakor' && (options.enemyDebuffs?.poison || options.enemyDebuffs?.curse)) {
    damage *= 1.25;
  }

  if (st.battle?.hasInspiration) damage *= 1.15;
  if (options.isPanicAttack) damage *= 0.8;

  const critChance = 0.1 + (card?.effect?.type === 'crit_chance' ? card.effect.val : 0);
  const isCrit = Math.random() < critChance;
  if (isCrit) {
    damage *= 1.65;
  }

  return {
    damage: Math.max(1, Math.round(damage)),
    isCrit,
    element: leaderId === 'cassian' && isCrit ? 'fire' : 'physical'
  };
}

/**
 * Сортирует активные плитки в очередь атаки: сначала дальнобойные, затем ближний бой.
 */
export function buildAttackQueue(tiles) {
  const validTiles = tiles.filter((t) => t && t.rank >= 2);
  return validTiles.sort((a, b) => {
    const cardA = UNIT_CARDS.find((c) => c.id === a.cardId) || UNIT_CARDS.find((c) => c.rank === a.rank);
    const cardB = UNIT_CARDS.find((c) => c.id === b.cardId) || UNIT_CARDS.find((c) => c.rank === b.rank);
    const isRangedA = RANGED_CLASSES.has(cardA?.role);
    const isRangedB = RANGED_CLASSES.has(cardB?.role);
    if (isRangedA !== isRangedB) return isRangedA ? -1 : 1;
    return a.rank - b.rank;
  });
}

/**
 * Рассчитывает характеристики текущей волны или Босса (каждая 5-я волна в главе).
 */
export function createWaveEnemy(chapterId, wave, sealLevel = 0) {
  const chapter = CHAPTERS.find((c) => c.id === chapterId) || CHAPTERS[0];
  const isBoss = wave % BOSS_WAVE_INTERVAL === 0;
  const seal = DARK_SEALS.find((s) => s.id === sealLevel) || DARK_SEALS[0];

  const t = chapter.waves > 1 ? (wave - 1) / (chapter.waves - 1) : 0;
  const baseHp = chapter.hpStart * Math.pow(chapter.hpEnd / chapter.hpStart, Math.max(0, Math.min(1, t)));
  const bossMult = isBoss ? 1.45 : 1.0;
  const maxHp = Math.round(baseHp * bossMult * (seal?.enemyHpMult ?? 1));

  const bossConfig = isBoss ? BOSSES.find((b) => b.chapter === chapterId && b.wave === wave) : null;

  return {
    chapterId,
    wave,
    maxWaves: chapter.waves,
    isBoss,
    bossId: bossConfig?.id || null,
    nameKey: bossConfig?.nameKey || chapter.nameKey,
    abilityId: bossConfig?.ability || null,
    maxHp,
    currentHp: maxHp,
    armor: Math.round((chapterId - 1) * 8 + (isBoss ? 15 : 0)),
    swipeTimer: isBoss ? (bossConfig?.countdown || 6) : null,
    maxTimer: isBoss ? (bossConfig?.countdown || 6) : null,
    debuffs: { poison: 0, burn: 0, curse: 0, stun: 0 }
  };
}
/**
 * Выполняет атаку всего строя по текущей волне или Боссу («В АТАКУ!»).
 */
export function executeArmyAttack(tiles, state, options = {}) {
  const st = state || getState();
  const enemy = st.battle?.enemy;
  if (!enemy || enemy.currentHp <= 0) {
    return { hits: [], totalDamage: 0, defeated: false, overkillNext: 0 };
  }

  const queue = buildAttackQueue(tiles);
  const synergies = evaluateBoardSynergies(tiles);
  const leaderId = st.commanders?.activeId || 'mordred';

  const hits = [];
  let totalDamage = 0;

  if (battleRuntime.overkillCarry > 0) {
    const cappedCarry = Math.min(battleRuntime.overkillCarry, Math.floor(enemy.maxHp * MAX_OVERKILL_RATIO));
    enemy.currentHp = Math.max(0, enemy.currentHp - cappedCarry);
    totalDamage += cappedCarry;
    battleRuntime.overkillCarry = 0;
    hits.push({ type: 'overkill', damage: cappedCarry, isCrit: false });
  }

  for (const tile of queue) {
    if (enemy.currentHp <= 0) break;
    const attack = computeTileAttack(tile, st, synergies, {
      isPanicAttack: options.isPanicAttack,
      enemyDebuffs: enemy.debuffs
    });

    let finalDmg = leaderId === 'mordred' ? Math.round(attack.damage * 1.15) : attack.damage;
    finalDmg = Math.max(1, finalDmg - Math.floor(enemy.armor * 0.25));

    enemy.currentHp -= finalDmg;
    totalDamage += finalDmg;

    if (leaderId === 'cassian' && attack.isCrit) {
      enemy.debuffs.burn = Math.min(5, (enemy.debuffs.burn || 0) + 1);
    }

    hits.push({ tileId: tile.id, rank: tile.rank, damage: finalDmg, isCrit: attack.isCrit });
    GameEvents.emit('battle:damage', { amount: finalDmg, isCrit: attack.isCrit, isOverkill: false });
  }

  const defeated = enemy.currentHp <= 0;
  if (defeated) {
    battleRuntime.overkillCarry = Math.abs(enemy.currentHp);
    enemy.currentHp = 0;
  }

  const rageGain = 18 + Math.min(12, queue.length * 2);
  GameEvents.emit('battle:attackExecuted', { hits, totalDamage, defeated, rageGain });
  return { hits, totalDamage, defeated, overkillNext: battleRuntime.overkillCarry };
}

/**
 * Мгновенная ударная волна «Боевой клич» при создании элитного бойца (128+, или 64+ у Кассиана).
 */
export function triggerBattleCry(createdTile, state) {
  const st = state || getState();
  const leaderId = st.commanders?.activeId || 'mordred';
  const minRank = leaderId === 'cassian' ? 64 : 128;
  const enemy = st.battle?.enemy;

  if (!createdTile || createdTile.rank < minRank || !enemy || enemy.currentHp <= 0) {
    return { triggered: false, damage: 0 };
  }

  const baseDmg = calculateUnitBaseDamage(createdTile, st);
  const cryDamage = Math.max(1, Math.round(baseDmg * 0.85));
  enemy.currentHp = Math.max(0, enemy.currentHp - cryDamage);

  if (enemy.currentHp === 0) {
    battleRuntime.overkillCarry = Math.round(cryDamage * 0.25);
  }

  GameEvents.emit('grid:warcry', { row: createdTile.row, col: createdTile.col, damage: cryDamage });
  return { triggered: true, damage: cryDamage };
}

/**
 * Активирует Ультимейт выбранного Полководца при 100% заполнении шкалы Ярости.
 */
export function activateLeaderUltimate(tiles, state) {
  const st = state || getState();
  const leaderId = st.commanders?.activeId || 'mordred';
  const enemy = st.battle?.enemy;
  const synergies = evaluateBoardSynergies(tiles);

  let armyPower = 0;
  for (const t of tiles) {
    if (t && t.rank >= 2) armyPower += calculateUnitBaseDamage(t, st);
  }
  armyPower = Math.max(25, Math.round(armyPower * synergies.diversityMult));

  const result = { leaderId, damage: 0, heal: 0, shield: 0, spawnRank: 0, spawnCount: 0 };

  if (leaderId === 'mordred' && enemy) {
    result.damage = Math.round(armyPower * 2.5);
    enemy.currentHp = Math.max(0, enemy.currentHp - result.damage);
  } else if (leaderId === 'malakor') {
    result.heal = Math.round((st.battle?.playerMaxHp ?? 100) * 0.2);
    result.spawnRank = 8;
    result.spawnCount = 2;
  } else if (leaderId === 'astrid') {
    result.shield = 35;
    result.heal = Math.round((st.battle?.playerMaxHp ?? 100) * 0.15);
  } else if (leaderId === 'cassian' && enemy) {
    result.damage = Math.round(armyPower * 2.2);
    enemy.currentHp = Math.max(0, enemy.currentHp - result.damage);
    enemy.debuffs.burn = (enemy.debuffs.burn || 0) + 3;
  }

  GameEvents.emit('commander:ultimate', result);
  return result;
}

/**
 * Обрабатывает тик таймера Босса после результативного свайпа и урон дебаффов.
 */
export function processEnemyTurn(state, skipBossTick = false) {
  const st = state || getState();
  const enemy = st.battle?.enemy;
  const maxLeaderHp = st.battle?.playerMaxHp ?? 100;
  const report = { bossAttacked: false, damageToLeader: 0, dotDamage: 0, ability: null };

  if (!enemy || enemy.currentHp <= 0) return report;

  const dotStacks = (enemy.debuffs?.burn || 0) + (enemy.debuffs?.poison || 0);
  if (dotStacks > 0) {
    report.dotDamage = Math.max(1, Math.round(enemy.maxHp * 0.03 * dotStacks));
    enemy.currentHp = Math.max(0, enemy.currentHp - report.dotDamage);
    if (enemy.debuffs.burn > 0) enemy.debuffs.burn -= 1;
    if (enemy.debuffs.poison > 0) enemy.debuffs.poison -= 1;
  }

  if (!enemy.isBoss || skipBossTick || enemy.currentHp <= 0) return report;

  enemy.swipeTimer = Math.max(0, (enemy.swipeTimer ?? enemy.maxTimer) - 1);
  if (enemy.swipeTimer === 0) {
    report.bossAttacked = true;
    report.ability = enemy.abilityId || 'heavy_strike';

    const ratio = 0.28 + Math.random() * 0.07;
    let incomingDmg = Math.round(maxLeaderHp * ratio);
    if (st.commanders?.activeId === 'astrid') {
      incomingDmg = Math.round(incomingDmg * 0.85);
    }

    report.damageToLeader = Math.max(1, incomingDmg);
    enemy.swipeTimer = enemy.maxTimer || 6;
    GameEvents.emit('battle:playerHit', { amount: report.damageToLeader });
  }

  return report;
}

/**
 * Рассчитывает награду за победу над волной или Боссом.
 */
export function calculateWaveRewards(enemy, state) {
  const st = state || getState();
  const chapterMult = 1 + (enemy.chapterId - 1) * 0.35;
  const seal = DARK_SEALS.find((s) => s.id === (st.campaign?.darkSeal ?? 0)) || DARK_SEALS[0];
  const sealRewardMult = seal?.rewardMult ?? 1;
  const donjonBonus = 1 + ((st.buildings?.keep ?? 1) - 1) * 0.05;
  const eternalBonus = 1 + ((st.vow?.permanentVowBonusPct ?? 0) / 100);

  const baseGold = enemy.isBoss ? 65 + enemy.wave * 8 : 14 + enemy.wave * 3;
  const gold = Math.round(baseGold * chapterMult * sealRewardMult * donjonBonus * eternalBonus);
  const shards = enemy.isBoss ? Math.ceil(enemy.chapterId * 1.5 * sealRewardMult) : 0;
  const lordXp = enemy.isBoss ? 40 + enemy.chapterId * 15 : 10 + enemy.chapterId * 2;

  return { gold, shards, lordXp };
}
