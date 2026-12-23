/**
 * js/ui.js — Рендер готического 2.5D-интерфейса «2048: Цитадель Тьмы» по референсам
 */

import {
  BG_ASSETS, GAME_CONFIG, RANKS, UNIT_CARDS, LEADERS, CITADEL_BUILDINGS, CHAPTERS,
  DARK_SEALS, VOW_30_DAYS, SEASON_LEAGUES, ACHIEVEMENTS, SHOP_CHESTS,
  DAILY_QUESTS, getSlotUpgradeCost, getLordXpRequired
} from './config.js';
import { t, setLanguage, getLanguage, SUPPORTED_LANGUAGES } from './i18n.js';
import {
  getState, mutateState, GameEvents, getAltarPendingShards, collectAltarShards,
  upgradeBuilding, upgradeSlot, smeltFragments, canClaimDailyVow, claimDailyVow,
  updateProfileInfo, finishBattleRun
} from './state.js';

const DOM = {
  screens: {},
  tilePool: new Map(),
  activeScreen: 'citadel',
  activeChronicleTab: 'profile',
  currentAmbient: ''
};

const SCREEN_TITLES = {
  citadel: 'ЦИТАДЕЛЬ',
  barracks: 'КАЗАРМЫ — СОСТАВ АРМИИ',
  forge: 'КУЗНИЦА — ЗАКАЛКА И РУНЫ',
  shop: 'МАГАЗИН — ЛАВКА ТЬМЫ'
};

function fmt(num) {
  return Math.floor(Number(num) || 0).toLocaleString('ru-RU');
}

function el(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function clear(node) {
  if (!node) return;
  while (node.firstChild) node.removeChild(node.firstChild);
}

function toggleModal(id, open) {
  const m = document.getElementById(id);
  if (m) m.classList.toggle('is-hidden', !open);
}

// Синхронизация фона арены по текущей главе и уведомление VFX об атмосфере
export function updateSceneBackdrop() {
  const st = getState();
  const chapterId = st.campaign?.chapter || 1;
  const arenaCfg = BG_ASSETS.arenas[chapterId] || BG_ASSETS.arenas[1];
  if (arenaCfg?.src) {
    document.documentElement.style.setProperty('--bg-arena-img', `url('${arenaCfg.src}')`);
  }
  const ambientType = DOM.activeScreen === 'battle'
    ? (arenaCfg?.ambient || 'ash')
    : (BG_ASSETS.citadel?.ambient || 'embers');
  if (DOM.currentAmbient !== ambientType) {
    DOM.currentAmbient = ambientType;
    GameEvents.emit('vfx:ambientChanged', { type: ambientType, screen: DOM.activeScreen, chapter: chapterId });
  }
}
export function applyStaticTranslations() {
  document.title = t('game.title');
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.dataset.i18n;
    if (key) node.textContent = t(key);
  });
}

export function initUI() {
  ['citadel', 'battle', 'barracks', 'forge', 'shop'].forEach((id) => {
    DOM.screens[id] = document.getElementById(`screen-${id}`);
  });
  const bg = document.getElementById('grid-cells-bg');
  if (bg && bg.children.length === 0) {
    for (let i = 0; i < 16; i += 1) bg.appendChild(el('div', 'rune-cell'));
  }
  bindEvents();
  subscribeEvents();
  applyStaticTranslations();
  switchScreen(getState().ui?.activeScreen || 'citadel');
}

export function switchScreen(screenId) {
  if (!DOM.screens[screenId]) screenId = 'citadel';
  DOM.activeScreen = screenId;
  const isBattle = screenId === 'battle';
  document.getElementById('top-hud')?.classList.toggle('is-hidden', isBattle);
  document.getElementById('bottom-nav')?.classList.toggle('is-hidden', isBattle);

  Object.entries(DOM.screens).forEach(([id, node]) => {
    if (node) node.classList.toggle('is-active', id === screenId);
  });
  document.querySelectorAll('#bottom-nav [data-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === screenId);
  });
  const titleEl = document.getElementById('hud-screen-title');
  if (titleEl && SCREEN_TITLES[screenId]) titleEl.textContent = SCREEN_TITLES[screenId];

  updateSceneBackdrop();
  GameEvents.emit('screen:changed', { screen: screenId });
  const st = getState();
  if (st.ui) {
    st.ui.activeScreen = screenId;
    GameEvents.emit('state:saveNow');
  }

  renderAll();
}

function subscribeEvents() {
  const refresh = () => { updateSceneBackdrop(); renderTopHUD(); renderAll(); };
  GameEvents.on('state:changed', refresh);
  GameEvents.on('resources:updated', renderTopHUD);
  GameEvents.on('buildings:updated', renderCitadelScreen);
  GameEvents.on('army:updated', renderBarracksScreen);
  GameEvents.on('grid:updated', () => { renderGridTiles(); renderBattleHUD(); });
  GameEvents.on('battle:updated', renderBattleHUD);
  GameEvents.on('grid:deadlock', () => toggleModal('modal-panic', true));
  GameEvents.on('battle:waveCleared', (data) => showWaveResultModal(true, data));
  GameEvents.on('battle:defeated', (data) => showWaveResultModal(false, data));
}
function bindEvents() {
  document.querySelectorAll('#bottom-nav [data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchScreen(btn.dataset.tab));
  });
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => toggleModal(btn.dataset.closeModal, false));
  });

  document.getElementById('btn-open-profile')?.addEventListener('click', () => openChronicle('profile'));
  document.getElementById('btn-open-settings')?.addEventListener('click', () => { renderSettingsModal(); toggleModal('modal-settings', true); });
  document.getElementById('btn-open-chapters')?.addEventListener('click', () => openChapterSelectModal());
  document.getElementById('btn-open-quests')?.addEventListener('click', () => openQuestsModal());
  document.getElementById('btn-open-siege')?.addEventListener('click', () => openModeModal('endless'));
  document.getElementById('btn-open-rift')?.addEventListener('click', () => openModeModal('rift'));

  document.getElementById('btn-start-campaign')?.addEventListener('click', () => {
    GameEvents.emit('battle:start', { mode: 'campaign' });
    switchScreen('battle');
  });
  document.getElementById('btn-retreat-citadel')?.addEventListener('click', () => switchScreen('citadel'));
  document.getElementById('btn-attack-now')?.addEventListener('click', () => runClashSequence(false));
  document.getElementById('btn-leader-ult')?.addEventListener('click', () => GameEvents.emit('battle:triggerUltimate'));

  ['undo', 'swap', 'purge'].forEach((type) => {
    document.getElementById(`btn-tac-${type}`)?.addEventListener('click', () => GameEvents.emit('grid:useTactic', { type }));
  });
  document.getElementById('btn-item-heal')?.addEventListener('click', () => GameEvents.emit('battle:usePotion'));
  document.getElementById('btn-item-scroll')?.addEventListener('click', () => GameEvents.emit('battle:useSurgeScroll'));

  document.getElementById('btn-panic-rescue')?.addEventListener('click', () => { toggleModal('modal-panic', false); GameEvents.emit('grid:useTactic', { type: 'purge' }); });
  document.getElementById('btn-panic-attack')?.addEventListener('click', () => { toggleModal('modal-panic', false); runClashSequence(true); });
}

export function renderAll() {
  renderTopHUD();
  if (DOM.activeScreen === 'citadel') renderCitadelScreen();
  else if (DOM.activeScreen === 'barracks') renderBarracksScreen();
  else if (DOM.activeScreen === 'forge') renderForgeScreen();
  else if (DOM.activeScreen === 'shop') renderShopScreen();
  else if (DOM.activeScreen === 'battle') { renderBattleHUD(); renderGridTiles(); }
}

export function renderTopHUD() {
  const { resources, profile } = getState();
  const reqXp = getLordXpRequired(profile.lordLevel);
  const nameEl = document.getElementById('hud-lord-name');
  if (nameEl) nameEl.textContent = `${(profile.callsign || 'ЛОРД ЦИТАДЕЛИ').toUpperCase()} Ур. ${profile.lordLevel}`;
  const xpFill = document.getElementById('hud-lord-xp-fill');
  if (xpFill) xpFill.style.width = `${Math.min(100, Math.round((profile.lordXp / Math.max(1, reqXp)) * 100))}%`;

  ['res-gold', 'battle-res-gold'].forEach((id) => { const n = document.getElementById(id); if (n) n.textContent = fmt(resources.gold); });
  ['res-shards', 'battle-res-shards'].forEach((id) => { const n = document.getElementById(id); if (n) n.textContent = fmt(resources.darkShards); });
  const ing = document.getElementById('res-ingots');
  if (ing) ing.textContent = fmt(resources.ingots);
}

export function renderCitadelScreen() {
  const st = getState();
  const pinsRoot = document.getElementById('citadel-buildings-pins');
  if (pinsRoot) {
    clear(pinsRoot);
    CITADEL_BUILDINGS.forEach((bld) => {
      const lvl = st.buildings[bld.id] || 1;
      const pin = el('div', `citadel-pin citadel-pin--${bld.id}`);
      pin.append(el('span', 'citadel-pin__name', `${t(bld.nameKey).toUpperCase()} • Ур. ${lvl}`));
      if (bld.id === 'altar') {
        const pending = getAltarPendingShards();
        const cBtn = el('button', 'btn btn--gold', `ЗАБРАТЬ +${pending}`);
        cBtn.style.padding = '2px 8px';
        cBtn.disabled = pending <= 0;
        cBtn.addEventListener('click', (e) => { e.stopPropagation(); collectAltarShards(); });
        pin.appendChild(cBtn);
      }
      pin.addEventListener('click', () => openBuildingModal(bld));
      pinsRoot.appendChild(pin);
    });
  }
  const ch = CHAPTERS.find((c) => c.id === st.campaign.chapter) || CHAPTERS[0];
  const seal = DARK_SEALS.find((s) => s.id === st.campaign.darkSeal) || DARK_SEALS[0];
  const chSum = document.getElementById('citadel-chapter-summary');
  if (chSum) chSum.textContent = `ГЛАВА ${ch.id}: ${t(ch.nameKey).toUpperCase()}`;
  const sealSum = document.getElementById('citadel-seal-summary');
  if (sealSum) sealSum.textContent = `Печать Тьмы: ${t(seal.nameKey)}`;
  const siegeRec = document.getElementById('citadel-siege-record');
  if (siegeRec) siegeRec.textContent = `Рекорд: ${st.stats?.maxSiegeWave || 0} волн`;
}

const ROLE_GLYPHS = { infantry: '⚔️', ranged: '🏹', tank: '🛡️', siege: '☄️' };

export function renderBattleHUD() {
  const st = getState();
  const b = st.battle;
  const tiles = st.grid?.tiles || [];
  const ldr = LEADERS.find((l) => l.id === st.commanders.activeId) || LEADERS[0];

  const armyEl = document.getElementById('army-counter-text');
  if (armyEl) armyEl.textContent = `👥 АРМИЯ: ${tiles.length}/16`;

  const heroHp = b?.playerHp ?? ldr.baseHp;
  const heroMax = b?.playerMaxHp ?? ldr.baseHp;
  const hpPct = `${Math.max(0, Math.min(100, (heroHp / Math.max(1, heroMax)) * 100))}%`;

  ['leader-hp-fill', 'leader-hp-fill-bottom'].forEach((id) => { const n = document.getElementById(id); if (n) n.style.width = hpPct; });
  const topHpTxt = document.getElementById('leader-hp-text');
  if (topHpTxt) topHpTxt.textContent = `${fmt(heroHp)} HP`;
  const botHpTxt = document.getElementById('leader-hp-text-bottom');
  if (botHpTxt) botHpTxt.textContent = `${fmt(heroHp)} / ${fmt(heroMax)}`;

  const ldrTitle = t(ldr.nameKey).toUpperCase();
  const miniName = document.getElementById('battle-mini-name');
  if (miniName) miniName.textContent = ldrTitle;
  const botName = document.getElementById('battle-leader-name');
  if (botName) botName.textContent = `ПОЛКОВОДЕЦ: ${ldrTitle}`;

  const enemy = b?.enemy;
  const waveEl = document.getElementById('enemy-chapter-wave');
  if (waveEl) waveEl.textContent = `ВОЛНА ${enemy?.wave || 1}/${enemy?.maxWaves || 15}`;
  const enemyBadge = document.getElementById('enemy-name-badge');
  if (enemyBadge && enemy) enemyBadge.textContent = `${t(enemy.nameKey)} (${fmt(enemy.currentHp)}/${fmt(enemy.maxHp)} HP)`;

  const bossText = document.getElementById('boss-countdown-text');
  if (bossText) {
    if (enemy?.isBoss) bossText.textContent = `БОСС: УДАР ЧЕРЕЗ ${enemy.swipeTimer} ХОД.`;
    else {
      const toBoss = 5 - (((enemy?.wave || 1) - 1) % 5);
      bossText.textContent = `БОСС: ЧЕРЕЗ ${toBoss} ВОЛН.`;
    }
  }

  const rage = Math.max(0, Math.min(100, b?.rage || 0));
  const arc = document.getElementById('rage-arc-progress');
  if (arc) arc.setAttribute('stroke-dashoffset', String(110 - (110 * rage) / 100));
  const ultTxt = document.getElementById('ult-rage-text');
  if (ultTxt) ultTxt.textContent = `${Math.floor(rage)}%`;
  const ultBtn = document.getElementById('btn-leader-ult');
  if (ultBtn) ultBtn.disabled = rage < 100;

  const scrolls = st.resources.scrolls || 0;
  ['count-undo', 'count-swap', 'count-purge'].forEach((id) => { const n = document.getElementById(id); if (n) n.textContent = String(scrolls); });
  const healEl = document.getElementById('count-heal');
  if (healEl) healEl.textContent = `x${b?.potions ?? 3}`;
  const scrEl = document.getElementById('count-scroll');
  if (scrEl) scrEl.textContent = `x${b?.surgeScrolls ?? 2}`;
}

export function renderGridTiles() {
  const layer = document.getElementById('grid-tiles-layer');
  if (!layer) return;
  const st = getState();
  const tiles = st.grid?.tiles || [];
  const activeIds = new Set();

  tiles.forEach((tile) => {
    activeIds.add(tile.id);
    let node = DOM.tilePool.get(tile.id);
    if (!node) {
      node = el('div', 'unit-tile');
      node.dataset.tileId = String(tile.id);
      const ped = el('div', 'unit-tile__pedestal');
      ped.append(el('span', 'unit-tile__glyph', '⚔️'));
      node.append(ped, el('span', 'unit-tile__rank', String(tile.rank)));
      DOM.tilePool.set(tile.id, node);
      layer.appendChild(node);
    }
    const tx = `calc(${tile.col * 100}% + ${tile.col} * var(--cell-gap))`;
    const ty = `calc(${tile.row * 100}% + ${tile.row} * var(--cell-gap))`;
    node.style.transform = `translate3d(${tx}, ${ty}, 0)`;
    node.dataset.rank = String(tile.rank);
    node.classList.toggle('is-selected', st.grid?.swapSourceId === tile.id);

    const unit = UNIT_CARDS.find((u) => u.id === st.army?.equippedCards?.[tile.rank]) || UNIT_CARDS.find((u) => u.rank === tile.rank);
    const glyph = node.querySelector('.unit-tile__glyph');
    if (glyph && unit) glyph.textContent = ROLE_GLYPHS[unit.role] || '⚔️';
    const badge = node.querySelector('.unit-tile__rank');
    if (badge) badge.textContent = String(tile.rank);
  });

  for (const [id, node] of DOM.tilePool.entries()) {
    if (!activeIds.has(id)) { node.remove(); DOM.tilePool.delete(id); }
  }
}

function runClashSequence(isPanicAttack) {
  const st = getState();
  const tiles = st.grid?.tiles || [];
  const enemy = st.battle?.enemy;
  if (!enemy || tiles.length === 0) return;

  // Если враг уже повержен (0 HP), сразу открываем окно победы над волной
  if (enemy.currentHp <= 0) {
    showWaveResultModal(true, { wave: enemy.wave, gold: 50, shards: 0 });
    return;
  }

  const overlay = document.getElementById('clash-stage-overlay');
  const alliesBox = document.getElementById('clash-allies-squad');
  const enemiesBox = document.getElementById('clash-enemies-squad');
  const logEl = document.getElementById('clash-log-banner');
  if (!overlay || !alliesBox || !enemiesBox) {
    GameEvents.emit('battle:triggerAttack', { isPanicAttack });
    return;
  }

  clear(alliesBox);
  clear(enemiesBox);
  tiles.forEach((tile) => {
    const unit = UNIT_CARDS.find((u) => u.rank === tile.rank);
    alliesBox.appendChild(el('div', 'clash-unit-token', `${ROLE_GLYPHS[unit?.role] || '⚔️'} Ранг ${tile.rank}`));
  });
  enemiesBox.appendChild(el('div', 'clash-unit-token', `${enemy.isBoss ? '👹 БОСС' : '💀 ВРАГ'}: ${t(enemy.nameKey)} (${fmt(enemy.currentHp)} HP)`));

  if (logEl) logEl.textContent = 'Отряд переходит в наступление!';
  overlay.classList.remove('is-hidden');

   setTimeout(() => {
    GameEvents.emit('battle:triggerAttack', { isPanicAttack });
    overlay.classList.add('is-hidden');
  }, 650);
}


export function renderBarracksScreen() {
  const st = getState();
  const leadersRow = document.getElementById('leaders-strip');
  if (leadersRow) {
    clear(leadersRow);
    leadersRow.appendChild(el('div', 'rank-diamond-badge', '👑'));
    LEADERS.forEach((ldr) => {
      const unlocked = Boolean(st.commanders.unlocked[ldr.id]);
      const active = st.commanders.activeId === ldr.id;
      const card = el('div', `roster-card ${active ? 'is-equipped' : ''}`);
      card.append(
        el('div', 'roster-card__stars', active ? 'ВЫБРАН' : (unlocked ? 'ДОСТУПЕН' : '🔒 ЗАБЛОКИРОВАН')),
        el('div', 'roster-card__name', t(ldr.nameKey)),
        el('div', 'roster-card__meta', `${ldr.baseHp} HP`)
      );
      card.addEventListener('click', () => openLeaderDetailModal(ldr));
      leadersRow.appendChild(card);
    });
  }

  const ranksGrid = document.getElementById('barracks-ranks-grid');
  if (!ranksGrid) return;
  clear(ranksGrid);

  RANKS.forEach((rMeta) => {
    const row = el('div', 'rank-row-panel');
    row.appendChild(el('div', 'rank-diamond-badge', String(rMeta.rank)));
    const cardsOfRank = UNIT_CARDS.filter((u) => u.rank === rMeta.rank);
    cardsOfRank.forEach((unit) => {
      const uState = st.army.unlockedCards[unit.id];
      const equipped = st.army.equippedCards[unit.rank] === unit.id;
      const card = el('div', `roster-card ${equipped ? 'is-equipped' : ''}`);
      card.append(
        el('div', 'roster-card__stars', equipped ? 'В СТРОЮ' : `★${uState?.stars || 1}`),
        el('div', 'roster-card__name', t(unit.nameKey)),
        el('div', 'roster-card__meta', `⚔️ Урон: ${rMeta.baseDmg}`)
      );
      card.addEventListener('click', () => openUnitDetailModal(unit, rMeta));
      row.appendChild(card);
    });
    ranksGrid.appendChild(row);
  });
}

export function renderForgeScreen() {
  const st = getState();
  const root = document.getElementById('forge-content');
  if (!root) return;
  clear(root);

  const col1 = el('div', 'forge-panel-box');
  col1.appendChild(el('h3', '', 'ЗАКАЛКА ТИПОВ ВОЙСК'));
  [
    { id: 'infantry', label: '⚔️ Лёгкая пехота', desc: 'Ранги 2, 8, 64, 512' },
    { id: 'ranged', label: '🏹 Стрелки и маги', desc: 'Ранги 4, 32, 256' },
    { id: 'tank', label: '🛡️ Тяжёлая броня', desc: 'Ранги 16, 128' },
    { id: 'siege', label: '☄️ Осадные орудия', desc: 'Ранги 1024, 2048' }
  ].forEach((tRow) => {
    const lvl = st.forge?.temper?.[tRow.id] || 1;
    const cost = 400 + lvl * 200;
    const item = el('div', 'stat-card');
    const btn = el('button', 'btn-gothic', `Ур. ${lvl} • Улучшить (${fmt(cost)})`);
    btn.style.width = '100%';
    btn.style.marginTop = '4px';
    btn.disabled = st.resources.gold < cost;
    btn.addEventListener('click', () => {
      mutateState((d) => {
        d.resources.gold -= cost;
        d.forge = d.forge || { temper: {} };
        d.forge.temper[tRow.id] = lvl + 1;
      });
    });
    item.append(el('div', '', `${tRow.label} (+${(lvl - 1) * 5}%)`), el('small', '', tRow.desc), btn);
    col1.appendChild(item);
  });

  const col2 = el('div', 'forge-panel-box');
  col2.appendChild(el('h3', '', 'РУНЫ СЕТКИ 4×4'));
  col2.appendChild(el('p', 'stat-card', 'Угловая наковальня: +15% урона при слиянии в углах поля.'));
  col2.appendChild(el('p', 'stat-card', 'Рекруты ранга 4: повышенный шанс призыва бойца 4-го ранга.'));
  const reforgeBtn = el('button', 'btn btn--gold', '🔥 ПЕРЕКОВАТЬ РУНЫ (10 Слитков)');
  reforgeBtn.disabled = (st.resources.ingots || 0) < 10;
  reforgeBtn.addEventListener('click', () => {
    mutateState((d) => { d.resources.ingots -= 10; d.resources.scrolls += 1; });
  });
  col2.appendChild(reforgeBtn);

  const col3 = el('div', 'forge-panel-box');
  col3.appendChild(el('h3', '', 'ПЕРЕПЛАВКА И ПЕЧАТИ'));
  const surplusUnit = UNIT_CARDS.find((u) => (st.army.unlockedCards[u.id]?.shards || 0) >= 50);
  const meltBtn = el('button', 'btn-gothic', surplusUnit ? `Переплавить 50 → 5 🧱` : 'Нужно 50 лишних фрагментов');
  meltBtn.disabled = !surplusUnit;
  meltBtn.addEventListener('click', () => { if (surplusUnit) smeltFragments(surplusUnit.id); });
  col3.append(
    el('div', 'stat-card', 'Обмен лишних фрагментов: 50 → +5 Слитков Тьмы'),
    meltBtn,
    el('div', 'stat-card', 'Печать Жадности: +20% золота за Оверкилл'),
    el('div', 'stat-card', 'Печать Быстрого Строя: +1 к стартовой Ярости')
  );

  root.append(col1, col2, col3);
}

export function renderShopScreen() {
  const st = getState();
  const root = document.getElementById('shop-content');
  if (!root) return;
  clear(root);

  const chestsRow = el('div', 'shop-chests-row');
  SHOP_CHESTS.forEach((chest, idx) => {
    const card = el('div', `shop-card ${idx === 1 ? 'shop-card--featured' : ''}`);
    const cur = chest.currency === 'gold' ? st.resources.gold : st.resources.darkShards;
    const btn = el('button', 'btn btn--gold', `${fmt(chest.cost)} ${chest.currency === 'gold' ? '🪙' : '🔮'}`);
    btn.disabled = cur < chest.cost;
    btn.addEventListener('click', () => GameEvents.emit('shop:openChest', { chestId: chest.id }));
    card.append(el('h3', '', t(chest.nameKey)), el('div', '', '🧰'), el('p', '', t(chest.descKey)), btn);
    chestsRow.appendChild(card);
  });

  const dailyRow = el('div', 'shop-daily-row');
  [
    { title: 'БЕСПЛАТНЫЙ ДАР', desc: '100 Золота', costText: 'БЕСПЛАТНО', canBuy: true, buy: () => mutateState((d) => { d.resources.gold += 100; }) },
    { title: 'СВИТКИ ТАКТИКИ ×2', desc: '2 Свитка натиска', costText: '200 🪙', canBuy: st.resources.gold >= 200, buy: () => mutateState((d) => { d.resources.gold -= 200; d.resources.scrolls += 2; }) },
    { title: 'ОСКОЛКИ ТЬМЫ ×15', desc: '15 Осколков', costText: '350 🪙', canBuy: st.resources.gold >= 350, buy: () => mutateState((d) => { d.resources.gold -= 350; d.resources.darkShards += 15; }) },
    { title: 'СЛИТКИ ТЬМЫ ×5', desc: '5 Слитков Тьмы', costText: '500 🪙', canBuy: st.resources.gold >= 500, buy: () => mutateState((d) => { d.resources.gold -= 500; d.resources.ingots += 5; }) }
  ].forEach((slot) => {
    const card = el('div', 'shop-card');
    const btn = el('button', 'btn-gothic', slot.costText);
    btn.disabled = !slot.canBuy;
    btn.addEventListener('click', slot.buy);
    card.append(el('h4', '', slot.title), el('p', '', slot.desc), btn);
    dailyRow.appendChild(card);
  });

  root.append(el('h3', '', 'СУНДУКИ ПРИЗЫВА'), chestsRow, el('h3', '', 'ЕЖЕДНЕВНАЯ ЛАВКА'), dailyRow);
}
function openUniversalModal(title, renderFn) {
  const titleEl = document.getElementById('universal-modal-title');
  const bodyEl = document.getElementById('universal-modal-body');
  if (!titleEl || !bodyEl) return;
  titleEl.textContent = title;
  clear(bodyEl);
  renderFn(bodyEl);
  toggleModal('modal-universal', true);
}

function openBuildingModal(bld) {
  openUniversalModal(`${t(bld.nameKey).toUpperCase()}`, (body) => {
    const st = getState();
    const lvl = st.buildings[bld.id] || 1;
    const isMax = lvl >= bld.maxLevel;
    const cost = Math.round(bld.baseGoldCost * Math.pow(bld.costGrowth, lvl - 1));
    const grid = el('div', 'modal-split-2col');
    const left = el('div', 'stat-card');
    left.append(el('h3', '', `Уровень ${lvl} / ${bld.maxLevel}`), el('p', '', t(bld.descKey)));
    const right = el('div', 'stat-card');
    const upgBtn = el('button', 'btn btn--gold', isMax ? 'МАКС. УРОВЕНЬ' : `УЛУЧШИТЬ ДО УР. ${lvl + 1} (${fmt(cost)} 🪙)`);
    upgBtn.disabled = isMax || st.resources.gold < cost;
    upgBtn.addEventListener('click', () => { upgradeBuilding(bld.id); openBuildingModal(bld); });
    right.append(el('p', '', 'Следующее улучшение усиливает бонусы постройки.'), upgBtn);
    if (bld.id === 'altar') {
      const pending = getAltarPendingShards();
      const cBtn = el('button', 'btn-gothic', `ЗАБРАТЬ (+${pending} 🔮)`);
      cBtn.disabled = pending <= 0;
      cBtn.addEventListener('click', () => { collectAltarShards(); openBuildingModal(bld); });
      right.appendChild(cBtn);
    }
    grid.append(left, right);
    body.appendChild(grid);
  });
}

function openChapterSelectModal() {
  openUniversalModal('ВЫБОР ГЛАВЫ И СЛОЖНОСТИ', (body) => {
    const st = getState();
    const row = el('div', 'shop-chests-row');
    row.style.gridTemplateColumns = 'repeat(3, 1fr)';
    CHAPTERS.forEach((ch) => {
      const unlocked = (st.buildings.keep || 1) >= ch.keepReq;
      const selected = st.campaign.chapter === ch.id;
      const card = el('div', `shop-card ${selected ? 'shop-card--featured' : ''}`);
      const btn = el('button', 'btn-gothic', unlocked ? (selected ? 'ВЫБРАНО' : 'ВЫБРАТЬ') : `🔒 Донжон Ур. ${ch.keepReq}`);
      btn.disabled = !unlocked;
      btn.addEventListener('click', () => {
        mutateState((d) => { d.campaign.chapter = ch.id; d.campaign.wave = 1; });
        updateSceneBackdrop();
        openChapterSelectModal();
      });
      card.append(el('h4', '', `ГЛАВА ${ch.id}: ${t(ch.nameKey)}`), el('p', '', `${ch.waves} волн`), btn);
      row.appendChild(card);
    });
    const sealsRow = el('div', 'shop-daily-row');
    DARK_SEALS.forEach((seal) => {
      const btn = el('button', `btn-gothic ${st.campaign.darkSeal === seal.id ? 'is-active' : ''}`, t(seal.nameKey));
      btn.addEventListener('click', () => { mutateState((d) => { d.campaign.darkSeal = seal.id; }); openChapterSelectModal(); });
      sealsRow.appendChild(btn);
    });
    const okBtn = el('button', 'btn btn--gold', 'ПОДТВЕРДИТЬ ВЫБОР');
    okBtn.addEventListener('click', () => toggleModal('modal-universal', false));
    body.append(row, sealsRow, okBtn);
  });
}

function openQuestsModal() {
  openUniversalModal('ЗАДАНИЯ ЛОРДА', (body) => {
    DAILY_QUESTS.forEach((q) => {
      const row = el('div', 'stat-card');
      const btn = el('button', 'btn btn--gold', 'ЗАБРАТЬ');
      btn.addEventListener('click', () => mutateState((d) => { d.resources.gold += q.reward.gold || 100; }));
      row.append(el('strong', '', `${t(q.nameKey)} (Цель: ${q.target}) `), btn);
      body.appendChild(row);
    });
  });
}

function openModeModal(mode) {
  const isSiege = mode === 'endless';
  openUniversalModal(isSiege ? 'БЕСКОНЕЧНАЯ ОСАДА' : 'ПРОКЛЯТЫЙ РАЗЛОМ', (body) => {
    const startBtn = el('button', 'btn btn--crimson', isSiege ? '⚔️ НАЧАТЬ ОСАДУ' : '🌀 ВОЙТИ В РАЗЛОМ');
    startBtn.addEventListener('click', () => {
      toggleModal('modal-universal', false);
      GameEvents.emit('battle:start', { mode });
      switchScreen('battle');
    });
    body.append(el('p', 'stat-card', isSiege ? 'Бесконечные волны врагов. Боссы каждые 10 волн.' : 'Ежедневное испытание с особыми модификаторами забега.'), startBtn);
  });
}

function openLeaderDetailModal(ldr) {
  openUniversalModal(t(ldr.nameKey).toUpperCase(), (body) => {
    const st = getState();
    const unlocked = Boolean(st.commanders.unlocked[ldr.id]);
    const selBtn = el('button', 'btn btn--gold', unlocked ? 'ВЫБРАТЬ ЛИДЕРОМ' : `РАЗБЛОКИРОВАТЬ (${ldr.unlockCost})`);
    selBtn.addEventListener('click', () => {
      mutateState((d) => { d.commanders.unlocked[ldr.id] = true; d.commanders.activeId = ldr.id; });
      toggleModal('modal-universal', false);
    });
    body.append(el('p', 'stat-card', `Здоровье: ${ldr.baseHp} HP • ${t(ldr.passiveKey)}`), el('p', 'stat-card', `Ульта: ${t(ldr.ultDescKey)}`), selBtn);
  });
}

function openUnitDetailModal(unit, rMeta) {
  openUniversalModal(`${t(unit.nameKey).toUpperCase()} (РАНГ ${unit.rank})`, (body) => {
    const st = getState();
    const slotLvl = st.army.slotLevels[unit.rank] || 1;
    const cost = getSlotUpgradeCost(slotLvl);
    const upgBtn = el('button', 'btn btn--gold', `УЛУЧШИТЬ СЛОТ Ур.${slotLvl}→${slotLvl + 1} (${fmt(cost)} 🪙)`);
    upgBtn.disabled = st.resources.gold < cost;
    upgBtn.addEventListener('click', () => { upgradeSlot(unit.rank); openUnitDetailModal(unit, rMeta); });

    const eqBtn = el('button', 'btn-gothic', 'ВЗЯТЬ В СТРОЙ');
    eqBtn.addEventListener('click', () => {
      mutateState((d) => { d.army.equippedCards[unit.rank] = unit.id; }, 'army:updated');
      toggleModal('modal-universal', false);
    });
    body.append(el('p', 'stat-card', `Базовый урон: ${rMeta.baseDmg} • ${t(unit.skillKey)}`), el('p', 'stat-card', t(unit.loreKey)), upgBtn, eqBtn);
  });
}

function showWaveResultModal(victory, data = {}) {
  const titleEl = document.getElementById('wave-result-title');
  const bodyEl = document.getElementById('wave-result-body');
  if (!titleEl || !bodyEl) return;

  const st = getState();
  const mode = st.battle?.mode || 'campaign';
  const curWave = data.wave || st.battle?.enemy?.wave || 1;
  const maxWaves = st.battle?.enemy?.maxWaves || 15;
  const isFinalClear = Boolean(data.isChapterClear) || (mode !== 'endless' && curWave >= maxWaves);

  titleEl.textContent = victory
    ? (isFinalClear ? 'ПОБЕДА В ПОХОДЕ!' : `ВОЛНА ${curWave} ПОВЕРЖЕНА!`)
    : 'ПОРАЖЕНИЕ';
  clear(bodyEl);

  if (victory) {
    const lootText = el('p', 'stat-card', `Трофеи: +${fmt(data.gold || 50)} 🪙  +${fmt(data.shards || 0)} 🔮`);
    const nextBtn = el('button', 'btn btn--gold', isFinalClear ? 'ВЕРНУТЬСЯ В ЦИТАДЕЛЬ' : 'ПРОДОЛЖИТЬ');
    nextBtn.style.cssText = 'display:block;width:100%;margin-top:12px;';
    nextBtn.addEventListener('click', () => {
      toggleModal('modal-wave-result', false);
      if (isFinalClear) {
        finishBattleRun({ victory: true, goldLoot: data.gold || 0, shardsLoot: data.shards || 0 });
        switchScreen('citadel');
      } else {
        GameEvents.emit('battle:nextWave');
      }
    });
    bodyEl.append(lootText, nextBtn);
  } else {
    finishBattleRun({ victory: false, goldLoot: data.gold || 0, shardsLoot: data.shards || 0 });
    const descText = el('p', 'stat-card', 'Ваш отряд пал в бою. Сохранено 70% добытого золота.');
    const citBtn = el('button', 'btn-gothic', 'В ЦИТАДЕЛЬ');
    citBtn.style.cssText = 'display:block;width:100%;margin-top:10px;';
    citBtn.addEventListener('click', () => { toggleModal('modal-wave-result', false); switchScreen('citadel'); });

    const retryBtn = el('button', 'btn btn--crimson', 'НАЧАТЬ ЗАНОВО');
    retryBtn.style.cssText = 'display:block;width:100%;margin-top:8px;';
    retryBtn.addEventListener('click', () => {
      toggleModal('modal-wave-result', false);
      GameEvents.emit('battle:start', { mode });
    });
    bodyEl.append(descText, citBtn, retryBtn);
  }
  toggleModal('modal-wave-result', true);
}


export function openChronicle(tabId = 'profile') {
  toggleModal('modal-chronicle', true);
  DOM.activeChronicleTab = tabId;
  document.querySelectorAll('#chronicle-tabs [data-ctab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.ctab === tabId);
    btn.onclick = () => openChronicle(btn.dataset.ctab);
  });
  const body = document.getElementById('chronicle-body');
  if (!body) return;
  clear(body);
  const st = getState();

  if (tabId === 'profile') {
    const inp = el('input', 'btn-gothic');
    inp.value = st.profile.callsign;
    const save = el('button', 'btn btn--gold', 'СОХРАНИТЬ ПОЗЫВНОЙ');
    save.addEventListener('click', () => updateProfileInfo({ callsign: inp.value }));
    body.append(el('h3', '', `Уровень Лорда: ${st.profile.lordLevel}`), inp, save);
  } else if (tabId === 'vow') {
    const grid = el('div', 'vow-grid');
    VOW_30_DAYS.forEach((d) => {
      const cell = el('div', `vow-day ${d.isMilestone ? 'is-milestone' : ''} ${d.day <= st.vow.day ? 'is-claimed' : ''}`, `День ${d.day}`);
      if (d.day === st.vow.day + 1 && canClaimDailyVow()) {
        const b = el('button', 'btn btn--gold', 'Забрать');
        b.addEventListener('click', () => { claimDailyVow(); openChronicle('vow'); });
        cell.appendChild(b);
      }
      grid.appendChild(cell);
    });
    body.appendChild(grid);
  } else if (tabId === 'leaders') {
    body.appendChild(el('p', 'stat-card', `${t(SEASON_LEAGUES.tiers[0].nameKey)} • Седмица Тьмы — 7 дн.`));
  } else if (tabId === 'stats') {
    const grid = el('div', 'stats-grid');
    Object.entries(st.stats).forEach(([k, v]) => grid.appendChild(el('div', 'stat-card', `${k}: ${fmt(v)}`)));
    body.appendChild(grid);
  } else if (tabId === 'achievements') {
    ACHIEVEMENTS.forEach((ach) => {
      const val = st.stats[ach.statKey] || 0;
      const tier = st.achievements[ach.id] || 0;
      const target = ach.tiers[tier] || ach.tiers[ach.tiers.length - 1];
      body.appendChild(el('div', 'achievement-card', `${t(ach.nameKey)}: ${fmt(val)} / ${fmt(target)}`));
    });
  }
}

function renderSettingsModal() {
  const body = document.getElementById('settings-body');
  if (!body) return;
  clear(body);
  const sel = el('select', 'btn-gothic');
  SUPPORTED_LANGUAGES.forEach((item) => {
    const opt = el('option', '', item.label);
    opt.value = item.code;
    if (item.code === getLanguage()) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener('change', () => { setLanguage(sel.value); applyStaticTranslations(); renderAll(); });
  body.append(el('label', '', t('settings.lang')), sel);
}
