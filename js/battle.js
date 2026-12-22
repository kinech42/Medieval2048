// ============================================================================
// МОДУЛЬ БОЕВОГО ДВИЖКА: js/battle.js
// Расчёт урона, синергии, очередь атаки, оверкилл-кап и ИИ 27 боссов
// ============================================================================

import {
  RANKS,
  UNIT_CARDS,
  LEADERS,
  CAMPAIGN_CHAPTERS,
  BOSS_ABILITIES,
  DARK_SEALS,
  BATTLE_CONSTANTS
} from './config.js';
import { GameEvents } from './state.js';

// Константы боевого баланса и ограничений
const MAX_OVERKILL_RATIO = BATTLE_CONSTANTS?.maxOverkillRatio ?? 0.5;
const RANGED_CLASSES = new Set(['archer', 'siege', 'mage']);
const BOSS_WAVE_INTERVAL = 5;

// Внутреннее состояние текущего раунда боя
const battleRuntime = {
  isAttacking: false,
  overkillCarry: 0,
  activeBuffs: [],
  bossCooldown: 0,
  turnCount: 0
};

/**
 * Сбрасывает временные боевые модификаторы при старте новой волны или главы.
 * @param {boolean} resetOverkill - Нужно ли обнулить перенесённый оверкилл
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
 * Возвращает базовый урон плитки с учётом уровня слота, звёзд карточки и бонусов.
 * @param {Object} tile - Объект плитки с полями rank и cardId
 * @param {Object} state - Актуальное состояние игрока из state.js
 * @returns {number} Итоговый базовый урон одного бойца
 */
export function calculateUnitBaseDamage(tile, state) {
  const rankData = RANKS[tile.rank];
  if (!rankData) return 0;

  const slotLevel = state.slots?.[tile.rank]?.level ?? 1;
  const cardData = UNIT_CARDS[tile.cardId] || UNIT_CARDS[`default_${tile.rank}`];
  const stars = state.cards?.[tile.cardId]?.stars ?? 1;

  // Прирост +10% за уровень слота и +8% за каждую звезду выше первой
  const levelMult = 1 + (slotLevel - 1) * 0.1;
  const starMult = 1 + (stars - 1) * 0.08;
  const cardPowerMult = cardData?.damageMult ?? 1;

  const rawDamage = rankData.baseDamage * levelMult * starMult * cardPowerMult;
  return Math.round(rawDamage);
}
/**
 * Собирает активные синергии на поле 4x4 (одинаковые классы и цепочки рангов).
 * @param {Array<Object>} tiles - Массив всех активных плиток на доске
 * @returns {Object} Карта множителей по классам и общий бонус строя
 */
export function evaluateBoardSynergies(tiles) {
  const classCounts = {};
  let uniqueRanks = new Set();

  for (const tile of tiles) {
    if (!tile || tile.rank < 2) continue;
    const card = UNIT_CARDS[tile.cardId] || UNIT_CARDS[`default_${tile.rank}`];
    const unitClass = card?.unitClass || 'infantry';
    classCounts[unitClass] = (classCounts[unitClass] || 0) + 1;
    uniqueRanks.add(tile.rank);
  }

  // Бонус за плотность класса (от 3 бойцов одного типа +12%, от 5 — +25%)
  const classMultipliers = {};
  for (const [cls, count] of Object.entries(classCounts)) {
    if (count >= 5) classMultipliers[cls] = 1.25;
    else if (count >= 3) classMultipliers[cls] = 1.12;
    else classMultipliers[cls] = 1.0;
  }

  // Бонус «Разнообразие строя» за 4+ разных ранга на доске (+10%)
  const diversityMult = uniqueRanks.size >= 4 ? 1.1 : 1.0;

  return { classMultipliers, diversityMult };
}

/**
 * Вычисляет итоговый урон конкретной плитки в бою с учётом Полководца, синергий и баффов.
 * @param {Object} tile - Плитка бойца
 * @param {Object} state - Состояние игры
 * @param {Object} synergies - Результат evaluateBoardSynergies
 * @param {Object} options - Доп. флаги (isPanicAttack, isBattleCry, enemyDebuffs)
 * @returns {{ damage: number, isCrit: boolean, element: string }}
 */
export function computeTileAttack(tile, state, synergies, options = {}) {
  let damage = calculateUnitBaseDamage(tile, state);
  const card = UNIT_CARDS[tile.cardId] || UNIT_CARDS[`default_${tile.rank}`];
  const unitClass = card?.unitClass || 'infantry';
  const leaderId = state.activeLeader || 'mordred';

  // Применение синергий поля и постоянного бонуса Уровня Лорда (+1% за уровень)
  const lordBonus = 1 + ((state.lord?.level ?? 1) - 1) * 0.01;
  damage *= (synergies.classMultipliers[unitClass] || 1.0) * synergies.diversityMult * lordBonus;

  // Пассивные ауры Полководцев
  if (leaderId === 'mordred' && unitClass === 'infantry') {
    damage *= 1.1;
  } else if (leaderId === 'malakor' && (options.enemyDebuffs?.poison || options.enemyDebuffs?.curse)) {
    damage *= 1.25;
  }

  // Бафф «Вдохновение» (+15%) и штраф «Панической атаки» (-20%)
  if (state.run?.hasInspiration) damage *= 1.15;
  if (options.isPanicAttack) damage *= 0.8;

  // Расчёт критического удара (база 10% + бонус карточки)
  const critChance = 0.1 + (card?.critBonus || 0);
  const isCrit = Math.random() < critChance;
  if (isCrit) {
    damage *= 1.65;
  }

  return {
    damage: Math.max(1, Math.round(damage)),
    isCrit,
    element: leaderId === 'cassian' && isCrit ? 'fire' : (card?.element || 'physical')
  };
}
/**
 * Сортирует активные плитки в очередь атаки:
 * сначала дальнобойные (от слабых к сильным), затем ближний бой (от слабых к сильным).
 * @param {Array<Object>} tiles - Плитки на поле 4x4
 * @returns {Array<Object>} Отсортированная очередь бойцов для атаки
 */
export function buildAttackQueue(tiles) {
  const validTiles = tiles.filter((t) => t && t.rank >= 2);

  return validTiles.sort((a, b) => {
    const cardA = UNIT_CARDS[a.cardId] || UNIT_CARDS[`default_${a.rank}`];
    const cardB = UNIT_CARDS[b.cardId] || UNIT_CARDS[`default_${b.rank}`];

    const isRangedA = RANGED_CLASSES.has(cardA?.unitClass);
    const isRangedB = RANGED_CLASSES.has(cardB?.unitClass);

    if (isRangedA !== isRangedB) {
      return isRangedA ? -1 : 1;
    }
    return a.rank - b.rank;
  });
}

/**
 * Рассчитывает характеристики текущей волны или Босса (каждая 5-я волна в главе).
 * @param {number} chapterId - Номер главы (1..6)
 * @param {number} wave - Номер волны в главе
 * @param {number} sealLevel - Уровень Печати Тьмы (0..3)
 * @returns {Object} Данные противника (maxHp, currentHp, isBoss, bossId, armor, timer)
 */
export function createWaveEnemy(chapterId, wave, sealLevel = 0) {
  const chapter = CAMPAIGN_CHAPTERS[chapterId] || CAMPAIGN_CHAPTERS[1];
  const isBoss = wave % BOSS_WAVE_INTERVAL === 0;
  const sealMult = DARK_SEALS?.[sealLevel]?.enemyHpMult ?? 1;

  // Плавная кривая HP: от 18 на старте Главы I до ~85 000 на финале Главы VI
  const chapterScale = Math.pow(3.15, chapterId - 1);
  const waveScale = 1 + (wave - 1) * 0.14;
  const bossMult = isBoss ? (wave === chapter.totalWaves ? 3.2 : 2.1) : 1.0;

  const maxHp = Math.round(18 * chapterScale * waveScale * bossMult * sealMult);
  const bossIndex = isBoss ? Math.floor(wave / BOSS_WAVE_INTERVAL) - 1 : -1;
  const bossConfig = isBoss ? chapter.bosses?.[bossIndex] || null : null;

  return {
    chapterId,
    wave,
    isBoss,
    bossId: bossConfig?.id || null,
    nameKey: bossConfig?.nameKey || chapter.enemyNameKey || 'enemy.wave.default',
    abilityId: bossConfig?.abilityId || null,
    maxHp,
    currentHp: maxHp,
    armor: Math.round((chapterId - 1) * 8 + (isBoss ? 15 : 0)),
    swipeTimer: isBoss ? (bossConfig?.timer || 6) : null,
    maxTimer: isBoss ? (bossConfig?.timer || 6) : null,
    debuffs: { poison: 0, burn: 0, curse: 0, stun: 0 }
  };
}

/**
 * Выполняет атаку всего строя по текущей волне или Боссу («В АТАКУ!»).
 * @param {Array<Object>} tiles - Активные плитки на доске
 * @param {Object} state - Состояние игры (mutates enemy HP, rage, stats)
 * @param {Object} options - Параметры атаки (isPanicAttack: boolean)
 * @returns {Object} Отчёт об атаке (hits, totalDamage, defeated, overkillNext)
 */
export function executeArmyAttack(tiles, state, options = {}) {
  const enemy = state.run?.enemy;
  if (!enemy || enemy.currentHp <= 0) {
    return { hits: [], totalDamage: 0, defeated: false, overkillNext: 0 };
  }

  const queue = buildAttackQueue(tiles);
  const synergies = evaluateBoardSynergies(tiles);
  const leaderId = state.activeLeader || 'mordred';

  const hits = [];
  let totalDamage = 0;

  // Применяем накопленный оверкилл с прошлой волны (не более 50% макс. HP текущей)
  if (battleRuntime.overkillCarry > 0) {
    const cappedCarry = Math.min(battleRuntime.overkillCarry, Math.floor(enemy.maxHp * MAX_OVERKILL_RATIO));
    enemy.currentHp = Math.max(0, enemy.currentHp - cappedCarry);
    totalDamage += cappedCarry;
    battleRuntime.overkillCarry = 0;
    hits.push({ type: 'overkill', damage: cappedCarry, isCrit: false });
  }

  // Пошаговые удары каждого бойца в очереди
  for (const tile of queue) {
    if (enemy.currentHp <= 0) break;

    const attack = computeTileAttack(tile, state, synergies, {
      isPanicAttack: options.isPanicAttack,
      enemyDebuffs: enemy.debuffs
    });

    // Аура Мордреда (+15% к урону ручной атаки) и снижение об броню врага
    let finalDmg = leaderId === 'mordred' ? Math.round(attack.damage * 1.15) : attack.damage;
    finalDmg = Math.max(1, finalDmg - Math.floor(enemy.armor * 0.25));

    enemy.currentHp -= finalDmg;
    totalDamage += finalDmg;

    // Инквизитор Кассиан поджигает врага при критическом ударе
    if (leaderId === 'cassian' && attack.isCrit) {
      enemy.debuffs.burn = Math.min(5, (enemy.debuffs.burn || 0) + 1);
    }

    hits.push({
      tileId: tile.id,
      rank: tile.rank,
      damage: finalDmg,
      isCrit: attack.isCrit,
      element: attack.element
    });
  }

  // Расчёт остаточного оверкилла при добивании врага
  const defeated = enemy.currentHp <= 0;
  if (defeated) {
    battleRuntime.overkillCarry = Math.abs(enemy.currentHp);
    enemy.currentHp = 0;
  }

  // Начисление Ярости Полководца за проведённую атаку (+18 базово + бонусы)
  const rageGain = 18 + Math.min(12, queue.length * 2);
  GameEvents.emit('battle:attackExecuted', { hits, totalDamage, defeated, rageGain });

  return { hits, totalDamage, defeated, overkillNext: battleRuntime.overkillCarry };
}

/**
 * Мгновенная ударная волна «Боевой клич» при создании элитного бойца (128+, или 64+ у Кассиана).
 * @param {Object} createdTile - Созданная слиянием плитка
 * @param {Object} state - Состояние игры
 * @returns {{ triggered: boolean, damage: number }}
 */
export function triggerBattleCry(createdTile, state) {
  const leaderId = state.activeLeader || 'mordred';
  const minRank = leaderId === 'cassian' ? 64 : 128;
  const enemy = state.run?.enemy;

  if (!createdTile || createdTile.rank < minRank || !enemy || enemy.currentHp <= 0) {
    return { triggered: false, damage: 0 };
  }

  const baseDmg = calculateUnitBaseDamage(createdTile, state);
  const cryDamage = Math.max(1, Math.round(baseDmg * 0.85));
  enemy.currentHp = Math.max(0, enemy.currentHp - cryDamage);

  if (enemy.currentHp === 0) {
    battleRuntime.overkillCarry = Math.round(cryDamage * 0.25);
  }

  GameEvents.emit('battle:battleCry', {
    tileId: createdTile.id,
    rank: createdTile.rank,
    damage: cryDamage,
    defeated: enemy.currentHp === 0
  });

  return { triggered: true, damage: cryDamage };
}

/**
 * Активирует Ультимейт выбранного Полководца при 100% заполнении шкалы Ярости.
 * @param {Array<Object>} tiles - Активные плитки на доске
 * @param {Object} state - Состояние игры
 * @returns {Object} Результат применения Ультимейта
 */
export function activateLeaderUltimate(tiles, state) {
  const leaderId = state.activeLeader || 'mordred';
  const enemy = state.run?.enemy;
  const synergies = evaluateBoardSynergies(tiles);

  // Суммарная базовая сила текущего строя на доске
  let armyPower = 0;
  for (const t of tiles) {
    if (t && t.rank >= 2) armyPower += calculateUnitBaseDamage(t, state);
  }
  armyPower = Math.max(25, Math.round(armyPower * synergies.diversityMult));

  const result = { leaderId, damage: 0, heal: 0, shield: 0, spawnRank: 0, spawnCount: 0 };

  if (leaderId === 'mordred' && enemy) {
    // Сэр Мордред: 250% урона строя + Вдохновение
    result.damage = Math.round(armyPower * 2.5);
    enemy.currentHp = Math.max(0, enemy.currentHp - result.damage);
  } else if (leaderId === 'malakor') {
    // Некромант Малакор: призыв 2 скелетов ранга 8 и отхил 20% HP
    result.heal = Math.round((state.run?.maxHp ?? 100) * 0.2);
    result.spawnRank = 8;
    result.spawnCount = 2;
  } else if (leaderId === 'astrid') {
    // Валькирия Астрид: снятие дебаффов, щит 35 HP и отхил 15% HP
    result.shield = 35;
    result.heal = Math.round((state.run?.maxHp ?? 100) * 0.15);
  } else if (leaderId === 'cassian' && enemy) {
    // Инквизитор Кассиан: 220% огненного урона сквозь броню
    result.damage = Math.round(armyPower * 2.2);
    enemy.currentHp = Math.max(0, enemy.currentHp - result.damage);
    enemy.debuffs.burn = (enemy.debuffs.burn || 0) + 3;
  }

  GameEvents.emit('battle:ultimateUsed', result);
  return result;
}


/**
 * Обрабатывает тик таймера Босса после результативного свайпа и урон дебаффов.
 * @param {Object} state - Состояние игры
 * @param {boolean} skipBossTick - Пропуск хода врага при тройном слиянии (3+ пары)
 * @returns {Object} Результат хода противника (bossAttacked, damageToLeader, dotDamage, ability)
 */
export function processEnemyTurn(state, skipBossTick = false) {
  const enemy = state.run?.enemy;
  const maxLeaderHp = state.run?.maxHp ?? 100;
  const report = { bossAttacked: false, damageToLeader: 0, dotDamage: 0, ability: null };

  if (!enemy || enemy.currentHp <= 0) return report;

  // Периодический урон от горения и яда на враге
  const dotStacks = (enemy.debuffs?.burn || 0) + (enemy.debuffs?.poison || 0);
  if (dotStacks > 0) {
    report.dotDamage = Math.max(1, Math.round(enemy.maxHp * 0.03 * dotStacks));
    enemy.currentHp = Math.max(0, enemy.currentHp - report.dotDamage);
    if (enemy.debuffs.burn > 0) enemy.debuffs.burn -= 1;
    if (enemy.debuffs.poison > 0) enemy.debuffs.poison -= 1;
  }

  // Если не босс или сработало тройное слияние — таймер босса не уменьшается
  if (!enemy.isBoss || skipBossTick || enemy.currentHp <= 0) return report;

  enemy.swipeTimer = Math.max(0, (enemy.swipeTimer ?? enemy.maxTimer) - 1);
  if (enemy.swipeTimer === 0) {
    report.bossAttacked = true;
    report.ability = BOSS_ABILITIES?.[enemy.abilityId]?.id || 'heavy_strike';

    // Защита от ваншотов: удар босса строго 28%–35% от макс. HP Полководца
    const ratio = 0.28 + Math.random() * 0.07;
    let incomingDmg = Math.round(maxLeaderHp * ratio);

    // Пассивная защита Валькирии Астрид (-15% входящего урона)
    if (state.activeLeader === 'astrid') {
      incomingDmg = Math.round(incomingDmg * 0.85);
    }

    report.damageToLeader = Math.max(1, incomingDmg);
    enemy.swipeTimer = enemy.maxTimer || 6;
    GameEvents.emit('battle:bossStrike', report);
  }

  return report;
}

/**
 * Рассчитывает награду за победу над волной или Боссом с учётом Печатей и бонусов Лорда.
 * @param {Object} enemy - Побеждённый противник
 * @param {Object} state - Состояние игры
 * @returns {{ gold: number, shards: number, lordXp: number }}
 */
export function calculateWaveRewards(enemy, state) {
  const chapterMult = 1 + (enemy.chapterId - 1) * 0.35;
  const sealRewardMult = DARK_SEALS?.[state.activeSeal ?? 0]?.rewardMult ?? 1;
  const donjonBonus = 1 + ((state.buildings?.donjon?.level ?? 1) - 1) * 0.05;
  const eternalBonus = 1 + (state.vow?.eternalBonusCount ?? 0) * 0.02;

  const baseGold = enemy.isBoss ? 65 + enemy.wave * 8 : 14 + enemy.wave * 3;
  const gold = Math.round(baseGold * chapterMult * sealRewardMult * donjonBonus * eternalBonus);
  const shards = enemy.isBoss ? Math.ceil(enemy.chapterId * 1.5 * sealRewardMult) : 0;
  const lordXp = enemy.isBoss ? 40 + enemy.chapterId * 15 : 10 + enemy.chapterId * 2;

  return { gold, shards, lordXp };
}
