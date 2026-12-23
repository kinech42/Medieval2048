// ============================================================================
// МОДУЛЬ БОЕВОГО ДВИЖКА: js/battle.js
// Старт похода, расчёт урона, очередь атаки, оверкилл-кап и ИИ 27 боссов
// ============================================================================

import {
  GAME_CONFIG, RANKS, UNIT_CARDS, LEADERS, CHAPTERS, BOSSES, DARK_SEALS
} from './config.js';
import { GameEvents, getState, mutateState, incrementStat, finishBattleRun, flushSave } from './state.js';
const MAX_OVERKILL_RATIO = GAME_CONFIG.overkillTransferCap ?? 0.5;
const RANGED_CLASSES = new Set(['ranged', 'archer', 'siege', 'mage']);
const BOSS_WAVE_INTERVAL = 5;

const battleRuntime = { overkillCarry: 0 };

export function initBattle() {
  GameEvents.on('battle:start', ({ mode } = {}) => startNewBattleRun(mode || 'campaign'));
  GameEvents.on('battle:triggerAttack', (opts) => {
    const st = getState();
    executeArmyAttack(st.grid?.tiles || [], st, opts || {});
  });
  GameEvents.on('battle:nextWave', () => advanceToNextWave());
  GameEvents.on('battle:triggerUltimate', () => {
    const st = getState();
    activateLeaderUltimate(st.grid?.tiles || [], st);
  });
  GameEvents.on('battle:usePotion', () => useBattlePotion());
  GameEvents.on('battle:useSurgeScroll', () => useSurgeScroll());

  if (!getState().battle?.enemy) {
    startNewBattleRun('campaign');
  }
}

export function startNewBattleRun(mode = 'campaign') {
  const st = getState();
  const ldr = LEADERS.find((l) => l.id === st.commanders?.activeId) || LEADERS[0];
  const keepBonus = ((st.buildings?.keep || 1) - 1) * 15;
  const maxHp = ldr.baseHp + keepBonus;
  const chapterId = st.campaign?.chapter || 1;
  const sealId = st.campaign?.darkSeal || 0;

  battleRuntime.overkillCarry = 0;
  mutateState((d) => {
    d.battle = {
      mode,
      chapter: chapterId,
      wave: 1,
      playerHp: maxHp,
      playerMaxHp: maxHp,
      shield: 0,
      rage: ((d.buildings?.altar || 1) - 1) * 5,
      hasInspiration: false,
      flawless: true,
      potions: 3,
      surgeScrolls: 2,
      lootGold: 0,
      lootShards: 0,
      enemy: createWaveEnemy(chapterId, 1, sealId, mode)
    };
  }, 'battle:updated');
}

export function calculateUnitBaseDamage(tile, state) {
  const st = state || getState();
  const rankData = RANKS.find((r) => r.rank === tile.rank);
  if (!rankData) return 0;

  const slotLevel = st.army?.slotLevels?.[tile.rank] ?? 1;
  const cardData = UNIT_CARDS.find((c) => c.id === tile.cardId)
    || UNIT_CARDS.find((c) => c.rank === tile.rank && c.rarity === 'common');
  const stars = st.army?.unlockedCards?.[cardData?.id]?.stars ?? 1;
  const temperLvl = st.forge?.temper?.[cardData?.role || 'infantry'] || 1;

  const levelMult = 1 + (slotLevel - 1) * 0.1;
  const starMult = 1 + (stars - 1) * 0.08;
  const temperMult = 1 + (temperLvl - 1) * 0.05;
  return Math.round(rankData.baseDmg * levelMult * starMult * temperMult);
}

export function createWaveEnemy(chapterId, wave, sealLevel = 0, mode = 'campaign') {
  const chapter = CHAPTERS.find((c) => c.id === chapterId) || CHAPTERS[0];
  const maxWaves = mode === 'endless' ? 999 : chapter.waves;
  const isBoss = wave % BOSS_WAVE_INTERVAL === 0;
  const seal = DARK_SEALS.find((s) => s.id === sealLevel) || DARK_SEALS[0];

  const t = chapter.waves > 1 ? Math.min(1, (wave - 1) / (chapter.waves - 1)) : 0;
  const scale = mode === 'endless' ? Math.pow(1.16, wave - 1) : 1;
  const baseHp = chapter.hpStart * Math.pow(chapter.hpEnd / chapter.hpStart, t) * scale;
  const maxHp = Math.round(baseHp * (isBoss ? 1.45 : 1.0) * (seal?.enemyHpMult ?? 1));
  const bossConfig = isBoss ? BOSSES.find((b) => b.chapter === chapterId && b.wave === wave) : null;

  return {
    chapterId, wave, maxWaves, isBoss,
    nameKey: bossConfig?.nameKey || chapter.nameKey,
    abilityId: bossConfig?.ability || null,
    maxHp, currentHp: maxHp,
    armor: Math.round((chapterId - 1) * 8 + (isBoss ? 15 : 0)),
    swipeTimer: isBoss ? (bossConfig?.countdown || 6) : null,
    maxTimer: isBoss ? (bossConfig?.countdown || 6) : null,
    debuffs: { poison: 0, burn: 0, curse: 0 }
  };
}
export function executeArmyAttack(tiles, state, options = {}) {
  const st = state || getState();
  const b = st.battle;
  const enemy = b?.enemy;
  if (!enemy || b.waveRewardShown) return;

  if (enemy.currentHp > 0) {
    const valid = [...tiles.filter((t) => t && t.rank >= 2)].sort((a, c) => {
      const ca = UNIT_CARDS.find((u) => u.rank === a.rank);
      const cc = UNIT_CARDS.find((u) => u.rank === c.rank);
      const ra = RANGED_CLASSES.has(ca?.role);
      const rc = RANGED_CLASSES.has(cc?.role);
      return ra !== rc ? (ra ? -1 : 1) : a.rank - c.rank;
    });

    if (battleRuntime.overkillCarry > 0) {
      const carry = Math.min(battleRuntime.overkillCarry, Math.floor(enemy.maxHp * MAX_OVERKILL_RATIO));
      enemy.currentHp = Math.max(0, enemy.currentHp - carry);
      battleRuntime.overkillCarry = 0;
    }

    const ldrId = st.commanders?.activeId || 'mordred';
    for (const tile of valid) {
      if (enemy.currentHp <= 0) break;
      let dmg = calculateUnitBaseDamage(tile, st);
      if (ldrId === 'mordred') dmg *= 1.15;
      if (b.hasInspiration) dmg *= 1.15;
      if (options.isPanicAttack) dmg *= 0.8;
      const isCrit = Math.random() < 0.12;
      if (isCrit) dmg *= 1.65;
      const finalDmg = Math.max(1, Math.round(dmg) - Math.floor(enemy.armor * 0.2));
      enemy.currentHp -= finalDmg;
      GameEvents.emit('battle:damage', { amount: finalDmg, isCrit });
    }

    if (enemy.currentHp <= 0) {
      battleRuntime.overkillCarry = Math.abs(enemy.currentHp);
      enemy.currentHp = 0;
    }

    const rageGain = 18 + Math.min(14, valid.length * 2);
    mutateState((d) => {
      d.battle.hasInspiration = false;
      d.battle.rage = Math.min(100, (d.battle.rage || 0) + rageGain);
    }, 'battle:updated');
  }

  if (enemy.currentHp <= 0) {
    const reward = calculateWaveRewards(enemy, getState());
    incrementStat('totalWaves', 1, 'add');
    if (enemy.isBoss) incrementStat('totalBosses', 1, 'add');
    if (b.mode === 'endless') incrementStat('maxSiegeWave', enemy.wave, 'max');

    mutateState((d) => {
      d.battle.waveRewardShown = true;
      d.battle.lootGold += reward.gold;
      d.battle.lootShards += reward.shards;
      d.resources.gold += reward.gold;
      d.resources.darkShards += reward.shards;
      d.profile.weeklyGlory = (d.profile.weeklyGlory || 0) + reward.lordXp * 10;
    }, 'resources:updated');

    GameEvents.emit('battle:waveCleared', { wave: enemy.wave, gold: reward.gold, shards: reward.shards });
  } else {
    processEnemyTurn(getState(), false);
    GameEvents.emit('battle:updated');
  }
}


function advanceToNextWave() {
  const st = getState();
  const b = st.battle;
  if (!b?.enemy) return;
  const nextWave = b.enemy.wave + 1;
  if (b.mode !== 'endless' && nextWave > b.enemy.maxWaves) {
    finishBattleRun({ victory: true, goldLoot: 0, shardsLoot: 0, xpLoot: 80 });
    GameEvents.emit('battle:waveCleared', { wave: b.enemy.maxWaves, gold: 250, shards: 15 });
    return;
  }
  mutateState((d) => {
    d.battle.wave = nextWave;
    d.battle.waveRewardShown = false;
    d.battle.enemy = createWaveEnemy(d.battle.chapter, nextWave, d.campaign?.darkSeal || 0, d.battle.mode);
  }, 'battle:updated');
  GameEvents.emit('battle:waveResetBoard');
  flushSave();
}


export function triggerBattleCry(createdTile, state) {
  const st = state || getState();
  const minRank = st.commanders?.activeId === 'cassian' ? 64 : 128;
  const enemy = st.battle?.enemy;
  if (!createdTile || createdTile.rank < minRank || !enemy || enemy.currentHp <= 0) return;
  const dmg = Math.max(1, Math.round(calculateUnitBaseDamage(createdTile, st) * 0.85));
  enemy.currentHp = Math.max(0, enemy.currentHp - dmg);
  GameEvents.emit('grid:warcry', { row: createdTile.row, col: createdTile.col, damage: dmg });
  GameEvents.emit('battle:updated');
}

export function activateLeaderUltimate(tiles, state) {
  const st = state || getState();
  const b = st.battle;
  if (!b || (b.rage || 0) < 100) return;
  const ldrId = st.commanders?.activeId || 'mordred';
  let power = 40;
  tiles.forEach((t) => { if (t?.rank >= 2) power += calculateUnitBaseDamage(t, st); });

  mutateState((d) => {
    d.battle.rage = 0;
    if ((ldrId === 'mordred' || ldrId === 'cassian') && d.battle.enemy) {
      d.battle.enemy.currentHp = Math.max(0, d.battle.enemy.currentHp - Math.round(power * 2.4));
    } else {
      d.battle.playerHp = Math.min(d.battle.playerMaxHp, d.battle.playerHp + Math.round(d.battle.playerMaxHp * 0.25));
    }
  }, 'battle:updated');

  if (b.enemy && b.enemy.currentHp <= 0) {
    executeArmyAttack([], getState());
  }
}

export function processEnemyTurn(state, skipBossTick = false) {
  const st = state || getState();
  const b = st.battle;
  const enemy = b?.enemy;
  if (!enemy || enemy.currentHp <= 0) return;
  if (!enemy.isBoss || skipBossTick) return;

  enemy.swipeTimer = Math.max(0, (enemy.swipeTimer ?? enemy.maxTimer) - 1);
  if (enemy.swipeTimer === 0) {
    const incoming = Math.max(5, Math.round(b.playerMaxHp * 0.28));
    enemy.swipeTimer = enemy.maxTimer || 5;
    mutateState((d) => {
      d.battle.flawless = false;
      d.battle.playerHp = Math.max(0, d.battle.playerHp - incoming);
    }, 'battle:updated');

    if (getState().battle.playerHp <= 0) {
      GameEvents.emit('battle:defeated', { wave: enemy.wave, gold: b.lootGold, shards: b.lootShards });
    }
  }
}

function useBattlePotion() {
  mutateState((d) => {
    if (!d.battle || (d.battle.potions || 0) <= 0) return;
    d.battle.potions -= 1;
    d.battle.playerHp = Math.min(d.battle.playerMaxHp, d.battle.playerHp + Math.round(d.battle.playerMaxHp * 0.3));
  }, 'battle:updated');
}

function useSurgeScroll() {
  mutateState((d) => {
    if (!d.battle || (d.battle.surgeScrolls || 0) <= 0) return;
    d.battle.surgeScrolls -= 1;
    d.battle.rage = Math.min(100, (d.battle.rage || 0) + 40);
  }, 'battle:updated');
}

export function calculateWaveRewards(enemy, state) {
  const st = state || getState();
  const seal = DARK_SEALS.find((s) => s.id === (st.campaign?.darkSeal ?? 0)) || DARK_SEALS[0];
  const baseGold = enemy.isBoss ? 70 + enemy.wave * 10 : 18 + enemy.wave * 4;
  return {
    gold: Math.round(baseGold * (1 + (enemy.chapterId - 1) * 0.35) * (seal?.rewardMult ?? 1)),
    shards: enemy.isBoss ? Math.ceil(enemy.chapterId * 2) : 0,
    lordXp: enemy.isBoss ? 45 : 12
  };
}
