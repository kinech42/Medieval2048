/**
 * js/ui.js — Модуль рендера пользовательского интерфейса «2048: Цитадель Тьмы».
 * Отвечает за отрисовку HUD, сетки 4×4 через пул DOM-плиток, экранов мета-игры
 * (Казармы, Кузница, Цитадель, Магазин) и 5 вкладок Летописи Лорда.
 */

import {
  GAME_CONFIG,
  RANKS,
  UNIT_CARDS,
  LEADERS,
  CITADEL_BUILDINGS,
  CHAPTERS,
  DARK_SEALS,
  VOW_30_DAYS,
  SEASON_LEAGUES,
  ACHIEVEMENTS,
  SHOP_CHESTS,
  LORD_PROFILE_CONFIG,
  getSlotUpgradeCost,
  getLordXpRequired
} from './config.js';
import { t, setLanguage, getLanguage, SUPPORTED_LANGUAGES } from './i18n.js';
import {
  getState,
  mutateState,
  GameEvents,
  getAltarPendingShards,
  collectAltarShards,
  upgradeBuilding,
  upgradeSlot,
  smeltFragments,
  canClaimDailyVow,
  claimDailyVow,
  updateProfileInfo
} from './state.js';

/** Кэш ссылок на ключевые DOM-узлы для исключения повторных поисков */
const DOM = {
  screens: {},
  hud: {},
  gridLayer: null,
  tilePool: new Map(),
  activeScreen: 'citadel',
  activeChronicleTab: 'profile',
  barracksRankFilter: 'all'
};

/** Форматирование крупных чисел в компактный вид (12.4K, 1.2M) */
function formatNumber(num) {
  const n = Math.floor(Number(num) || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('ru-RU');
}

/** Безопасное создание DOM-элемента с классами и текстом (защита от XSS) */
function createEl(tag, className = '', text = null) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== null && text !== undefined) {
    el.textContent = String(text);
  }
  return el;
}

/** Очистка контейнера без использования innerHTML */
function clearEl(el) {
  if (!el) return;
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}
/** Перевод всех статических элементов разметки с атрибутом data-i18n */
export function applyStaticTranslations() {
  document.title = t('game.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });
}

/** Инициализация UI-модуля и привязка событий */
export function initUI() {
  cacheDOM();
  buildStaticGridCells();
  bindNavigation();
  subscribeGameEvents();
  applyStaticTranslations();
  const st = getState();
  switchScreen(st.ui?.activeScreen || 'citadel');
  renderTopHUD();
}


/** Сохранение ссылок на основные контейнеры разметки index.html */
function cacheDOM() {
  ['citadel', 'battle', 'barracks', 'forge', 'shop'].forEach((id) => {
    DOM.screens[id] = document.getElementById(`screen-${id}`);
  });
  DOM.hud = {
    gold: document.getElementById('res-gold'),
    shards: document.getElementById('res-shards'),
    ingots: document.getElementById('res-ingots'),
    lordName: document.getElementById('hud-lord-name'),
    lordLevel: document.getElementById('hud-lord-level'),
    lordCrest: document.getElementById('hud-crest-icon')
  };
  DOM.gridLayer = document.getElementById('grid-tiles-layer');
}

/** Создаёт 16 фоновых ячеек сетки 4×4 в #grid-cells-bg */
function buildStaticGridCells() {
  const bg = document.getElementById('grid-cells-bg');
  if (!bg || bg.children.length > 0) return;
  for (let i = 0; i < 16; i += 1) {
    bg.appendChild(createEl('div', 'rune-cell'));
  }
}

/** Подписка на события состояния, сетки и боя */
function subscribeGameEvents() {
  const refreshAll = () => {
    renderTopHUD();
    renderAll();
  };
  GameEvents.on('state:changed', refreshAll);
  GameEvents.on('resources:updated', renderTopHUD);
  GameEvents.on('profile:updated', () => {
    renderTopHUD();
    if (isChronicleOpen()) renderChronicleTab(DOM.activeChronicleTab);
  });
  GameEvents.on('grid:updated', renderGridTiles);
  GameEvents.on('battle:updated', renderBattleHUD);
  GameEvents.on('buildings:updated', renderCitadelScreen);
  GameEvents.on('army:updated', renderBarracksScreen);
  GameEvents.on('forge:smelted', () => {
    renderTopHUD();
    renderForgeScreen();
  });
  GameEvents.on('vow:claimed', () => {
    renderTopHUD();
    if (isChronicleOpen()) renderChronicleTab('vow');
  });
  GameEvents.on('grid:deadlock', () => toggleModal('modal-panic', true));
}

/** Единая перерисовка активного экрана (вызывается из js/main.js) */
export function renderAll() {
  renderTopHUD();
  if (DOM.activeScreen === 'citadel') renderCitadelScreen();
  else if (DOM.activeScreen === 'barracks') renderBarracksScreen();
  else if (DOM.activeScreen === 'forge') renderForgeScreen();
  else if (DOM.activeScreen === 'shop') renderShopScreen();
  else if (DOM.activeScreen === 'battle') {
    renderBattleHUD();
    renderGridTiles();
  }
}

/** Переключение активного экрана и управление циклом requestAnimationFrame */
export function switchScreen(screenId) {
  DOM.activeScreen = screenId;
  Object.entries(DOM.screens).forEach(([id, el]) => {
    if (el) el.classList.toggle('is-active', id === screenId);
  });
  document.querySelectorAll('#bottom-nav [data-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === screenId);
  });
  GameEvents.emit('render:loopMode', { active: screenId === 'battle' });
  renderAll();
}
/** Обновление верхней шапки ресурсов и карточки Лорда */
export function renderTopHUD() {
  const { resources, profile } = getState();
  if (DOM.hud.gold) DOM.hud.gold.textContent = formatNumber(resources.gold);
  if (DOM.hud.shards) DOM.hud.shards.textContent = formatNumber(resources.darkShards);
  if (DOM.hud.ingots) DOM.hud.ingots.textContent = formatNumber(resources.ingots);
  if (DOM.hud.lordName) DOM.hud.lordName.textContent = profile.callsign || t('default_lord_name');
  if (DOM.hud.lordLevel) DOM.hud.lordLevel.textContent = `${t('lvl_short')} ${profile.lordLevel}`;
  if (DOM.hud.lordCrest) DOM.hud.lordCrest.dataset.crest = String(profile.emblemId || 'crest_crow');
}

/** Управление открытием/закрытием модальных окон через класс is-hidden */
function toggleModal(modalId, isOpen) {
  const el = document.getElementById(modalId);
  if (el) el.classList.toggle('is-hidden', !isOpen);
}

/** Привязка навигации, кнопок боя и модальных окон под разметку index.html */
function bindNavigation() {
  document.querySelectorAll('#bottom-nav [data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchScreen(btn.dataset.tab));
  });

  document.getElementById('btn-open-profile')?.addEventListener('click', () => openChronicle('profile'));
  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    renderSettingsModal();
    toggleModal('modal-settings', true);
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => toggleModal(btn.dataset.closeModal, false));
  });

  document.getElementById('btn-retreat-citadel')?.addEventListener('click', () => switchScreen('citadel'));
  document.getElementById('btn-attack-now')?.addEventListener('click', () => GameEvents.emit('battle:triggerAttack'));
  document.getElementById('btn-leader-ult')?.addEventListener('click', () => GameEvents.emit('battle:triggerUltimate'));

  ['undo', 'swap', 'purge'].forEach((tactic) => {
    document.getElementById(`btn-tac-${tactic}`)?.addEventListener('click', () => {
      GameEvents.emit('grid:useTactic', { type: tactic });
    });
  });

  document.getElementById('btn-start-campaign')?.addEventListener('click', () => {
    GameEvents.emit('battle:start', { mode: 'campaign' });
    switchScreen('battle');
  });
  document.getElementById('btn-start-endless')?.addEventListener('click', () => {
    GameEvents.emit('battle:start', { mode: 'endless' });
    switchScreen('battle');
  });
  document.getElementById('btn-start-rift')?.addEventListener('click', () => {
    GameEvents.emit('battle:start', { mode: 'rift' });
    switchScreen('battle');
  });

  document.getElementById('btn-panic-rescue')?.addEventListener('click', () => {
    toggleModal('modal-panic', false);
    GameEvents.emit('grid:useTactic', { type: 'purge' });
  });
  document.getElementById('btn-panic-attack')?.addEventListener('click', () => {
    toggleModal('modal-panic', false);
    GameEvents.emit('battle:triggerAttack', { panicPenalty: true });
  });
}

/** Отрисовка боевого HUD: HP сторон, таймер Босса, Ярость и заряды тактик */
export function renderBattleHUD() {
  const st = getState();
  const battle = st.battle;
  if (!battle) return;

  const leader = LEADERS.find((l) => l.id === st.commanders.activeId) || LEADERS[0];
  const heroHp = battle.heroHp ?? leader.baseHp;
  const heroMaxHp = battle.heroMaxHp ?? leader.baseHp;
  const enemyHp = battle.enemyHp ?? 18;
  const enemyMaxHp = battle.enemyMaxHp ?? 18;

  const enemyFill = document.getElementById('enemy-hp-fill');
  const enemyText = document.getElementById('enemy-hp-text');
  if (enemyFill) enemyFill.style.width = `${Math.max(0, Math.min(100, (enemyHp / Math.max(1, enemyMaxHp)) * 100))}%`;
  if (enemyText) enemyText.textContent = `${formatNumber(enemyHp)} / ${formatNumber(enemyMaxHp)}`;

  const heroFill = document.getElementById('leader-hp-fill');
  const heroText = document.getElementById('leader-hp-text');
  if (heroFill) heroFill.style.width = `${Math.max(0, Math.min(100, (heroHp / Math.max(1, heroMaxHp)) * 100))}%`;
  if (heroText) heroText.textContent = `${formatNumber(heroHp)} / ${formatNumber(heroMaxHp)}`;

  const waveBadge = document.getElementById('enemy-chapter-wave');
  if (waveBadge) waveBadge.textContent = `${t('chapter_short')} ${battle.chapter || 1} • ${t('wave_label')} ${battle.wave || 1}`;

  const bossBadge = document.getElementById('boss-timer-badge');
  if (bossBadge) {
    bossBadge.classList.toggle('is-hidden', !battle.isBoss);
    if (battle.isBoss) bossBadge.textContent = `⏳ ${battle.bossCountdown ?? 5}`;
  }

  const ragePct = Math.max(0, Math.min(100, ((battle.rage || 0) / (leader.rageMax || 100)) * 100));
  const ultBtn = document.getElementById('btn-leader-ult');
  const ultFill = document.getElementById('ult-rage-fill');
  const ultText = document.getElementById('ult-rage-text');
  if (ultFill) ultFill.style.width = `${ragePct}%`;
  if (ultText) ultText.textContent = `${Math.floor(ragePct)}%`;
  if (ultBtn) ultBtn.disabled = ragePct < 100;

  const nextPreview = document.getElementById('next-unit-preview');
  if (nextPreview) nextPreview.textContent = String(st.grid?.nextSpawnRank || 2);

  const scrolls = st.resources.scrolls || 0;
  ['count-undo', 'count-swap', 'count-purge'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(scrolls);
  });
}

/** Рендер рунической сетки 4×4 через пул DOM-плиток по tile.id */
export function renderGridTiles() {
  if (!DOM.gridLayer) return;
  const st = getState();
  const tiles = st.grid?.tiles || [];
  const activeIds = new Set();

  tiles.forEach((tile) => {
    activeIds.add(tile.id);
    let node = DOM.tilePool.get(tile.id);
    if (!node) {
      node = createTileElement(tile);
      DOM.tilePool.set(tile.id, node);
      DOM.gridLayer.appendChild(node);
    }
    updateTileElement(node, tile, st);
  });

  for (const [id, node] of DOM.tilePool.entries()) {
    if (!activeIds.has(id)) {
      node.remove();
      DOM.tilePool.delete(id);
    }
  }
}

const ROLE_GLYPHS = { infantry: '⚔️', ranged: '🏹', tank: '🛡️', siege: '☄️' };
const MISSING_SPRITES = new Set();

function createTileElement(tile) {
  const card = createEl('div', 'unit-tile');
  card.dataset.tileId = String(tile.id);
  const fallback = createEl('span', 'unit-tile__glyph', '⚔️');
  const img = createEl('img', 'unit-tile__sprite');
  img.alt = '';
  img.decoding = 'async';
  img.hidden = true;
  img.addEventListener('error', () => {
    if (img.dataset.spriteFile) MISSING_SPRITES.add(img.dataset.spriteFile);
    img.hidden = true;
    fallback.hidden = false;
  });
  img.addEventListener('load', () => {
    img.hidden = false;
    fallback.hidden = true;
  });
  const badge = createEl('span', 'unit-tile__rank');
  card.append(fallback, img, badge);
  return card;
}

function updateTileElement(node, tile, st) {
  const tx = `calc(${tile.col * 100}% + ${tile.col} * var(--cell-gap))`;
  const ty = `calc(${tile.row * 100}% + ${tile.row} * var(--cell-gap))`;
  node.style.transform = `translate3d(${tx}, ${ty}, 0)`;
  node.dataset.rank = String(tile.rank);
  node.classList.toggle('is-merging', Boolean(tile.justMerged));
  node.classList.toggle('is-selected', st.grid?.swapSourceId === tile.id);

  const unitId = st.army?.equippedCards?.[tile.rank];
  const unit = UNIT_CARDS.find((u) => u.id === unitId) || UNIT_CARDS.find((u) => u.rank === tile.rank);
  const glyph = node.querySelector('.unit-tile__glyph');
  if (glyph && unit) glyph.textContent = ROLE_GLYPHS[unit.role] || '⚔️';

  const img = node.querySelector('.unit-tile__sprite');
  if (img && unit && img.dataset.unitId !== unit.id) {
    img.dataset.unitId = unit.id;
    img.dataset.spriteFile = unit.sprite;
    if (!MISSING_SPRITES.has(unit.sprite)) {
      img.src = `assets/units/${unit.sprite}`;
    } else {
      img.hidden = true;
      if (glyph) glyph.hidden = false;
    }
  }
  const badge = node.querySelector('.unit-tile__rank');
  if (badge) badge.textContent = String(tile.rank);
}




/** Рендер экрана Цитадели: 4 постройки, выбор Главы и Печатей Тьмы */
export function renderCitadelScreen() {
  const st = getState();
  const grid = document.getElementById('citadel-buildings-grid');
  if (grid) {
    clearEl(grid);
    CITADEL_BUILDINGS.forEach((bld) => {
      const lvl = st.buildings[bld.id] || 1;
      const isMax = lvl >= bld.maxLevel;
      const cost = Math.round(bld.baseGoldCost * Math.pow(bld.costGrowth, lvl - 1));
      const card = createEl('article', 'building-card');
      card.append(
        createEl('div', 'building-card__title', `${t(bld.nameKey)} (${t('lvl_short')} ${lvl}/${bld.maxLevel})`),
        createEl('p', 'building-card__lvl', t(bld.descKey))
      );
      if (bld.id === 'altar') {
        const pending = getAltarPendingShards();
        const collectBtn = createEl('button', 'btn-gothic', `${t('claim_shards')} (+${pending})`);
        collectBtn.disabled = pending <= 0;
        collectBtn.addEventListener('click', () => collectAltarShards());
        card.appendChild(collectBtn);
      }
      const upgBtn = createEl('button', 'btn-gothic', isMax ? t('max_level') : `${t('upgrade')} (${formatNumber(cost)})`);
      upgBtn.disabled = isMax || st.resources.gold < cost;
      upgBtn.addEventListener('click', () => upgradeBuilding(bld.id));
      card.appendChild(upgBtn);
      grid.appendChild(card);
    });
  }

  const chBox = document.getElementById('chapter-selector');
  if (chBox) {
    clearEl(chBox);
    CHAPTERS.forEach((ch) => {
      const unlocked = (st.buildings.keep || 1) >= ch.keepReq;
      const btn = createEl('button', `btn-gothic ${st.campaign.chapter === ch.id ? 'is-active' : ''}`, `${t('chapter_short')} ${ch.id}`);
      btn.disabled = !unlocked;
      btn.addEventListener('click', () => mutateState((d) => { d.campaign.chapter = ch.id; d.campaign.wave = 1; }));
      chBox.appendChild(btn);
    });
  }

  const sealBox = document.getElementById('seal-selector');
  if (sealBox) {
    clearEl(sealBox);
    DARK_SEALS.forEach((seal) => {
      const btn = createEl('button', `btn-gothic ${st.campaign.darkSeal === seal.id ? 'is-active' : ''}`, t(seal.nameKey));
      btn.addEventListener('click', () => mutateState((d) => { d.campaign.darkSeal = seal.id; }));
      sealBox.appendChild(btn);
    });
  }
}

/** Рендер Казарм: выбор Полководца, 55 карточек бойцов и прокачка слотов */
export function renderBarracksScreen() {
  const st = getState();
  const leadersBox = document.getElementById('leaders-strip');
  if (leadersBox) {
    clearEl(leadersBox);
    LEADERS.forEach((ldr) => {
      const unlocked = Boolean(st.commanders.unlocked[ldr.id]);
      const isSelected = st.commanders.activeId === ldr.id;
      const btn = createEl('button', `btn-gothic ${isSelected ? 'is-active' : ''}`, `${t(ldr.nameKey)}${unlocked ? '' : ' 🔒'}`);
      btn.addEventListener('click', () => {
        if (unlocked) mutateState((d) => { d.commanders.activeId = ldr.id; });
      });
      leadersBox.appendChild(btn);
    });
  }

  const grid = document.getElementById('barracks-ranks-grid');
  if (!grid) return;
  clearEl(grid);
  UNIT_CARDS.forEach((unit) => {
    const uState = st.army.unlockedCards[unit.id];
    const isEquipped = st.army.equippedCards[unit.rank] === unit.id;
    const slotLvl = st.army.slotLevels[unit.rank] || 1;
    const slotCost = getSlotUpgradeCost(slotLvl);

    const card = createEl('article', `unit-card ${isEquipped ? 'is-equipped' : ''}`);
    card.append(
      createEl('div', 'unit-card__stars', `[${unit.rank}] ★${uState?.stars || 1}`),
      createEl('h4', '', t(unit.nameKey)),
      createEl('p', '', t(unit.skillKey))
    );
    if (uState) {
      const eqBtn = createEl('button', 'btn-gothic', isEquipped ? t('equipped') : t('equip'));
      eqBtn.disabled = isEquipped;
      eqBtn.addEventListener('click', () => mutateState((d) => { d.army.equippedCards[unit.rank] = unit.id; }, 'army:updated'));
      const upgBtn = createEl('button', 'btn-gothic', `${t('lvl_short')} ${slotLvl}→${slotLvl + 1} (${formatNumber(slotCost)})`);
      upgBtn.disabled = slotLvl >= GAME_CONFIG.slotMaxLevel || st.resources.gold < slotCost;
      upgBtn.addEventListener('click', () => upgradeSlot(unit.rank));
      card.append(eqBtn, upgBtn);
    }
    grid.appendChild(card);
  });
}

/** Рендер Кузницы: переплавка 50 лишних фрагментов в 5 Слитков Тьмы */
export function renderForgeScreen() {
  const st = getState();
  const box = document.getElementById('forge-content');
  if (!box) return;
  clearEl(box);
  UNIT_CARDS.forEach((unit) => {
    const uState = st.army.unlockedCards[unit.id];
    if (!uState || (uState.shards || 0) < 50) return;
    const row = createEl('div', 'stat-card');
    const btn = createEl('button', 'btn-gothic', `${t(unit.nameKey)}: 50 → 5 🧱`);
    btn.addEventListener('click', () => smeltFragments(unit.id));
    row.appendChild(btn);
    box.appendChild(row);
  });
  if (!box.firstChild) box.appendChild(createEl('p', '', t('forge_no_surplus')));
}

/** Рендер Магазина: сундуки с гарантом Pity */
export function renderShopScreen() {
  const st = getState();
  const box = document.getElementById('shop-content');
  if (!box) return;
  clearEl(box);
  SHOP_CHESTS.forEach((chest) => {
    const card = createEl('article', 'shop-chest-card');
    card.append(createEl('h3', '', t(chest.nameKey)), createEl('p', '', t(chest.descKey)));
    const curVal = chest.currency === 'gold' ? st.resources.gold : st.resources.darkShards;
    const btn = createEl('button', 'btn-gothic', `${t('open_chest')} (${formatNumber(chest.cost)})`);
    btn.disabled = curVal < chest.cost;
    btn.addEventListener('click', () => GameEvents.emit('shop:openChest', { chestId: chest.id }));
    card.appendChild(btn);
    box.appendChild(card);
  });
}

function isChronicleOpen() {
  const modal = document.getElementById('modal-chronicle');
  return Boolean(modal && !modal.classList.contains('is-hidden'));
}

/** Открытие Летописи Лорда (5 вкладок: profile, vow, leaders, stats, achievements) */
export function openChronicle(tabId = 'profile') {
  toggleModal('modal-chronicle', true);
  DOM.activeChronicleTab = tabId;
  document.querySelectorAll('#chronicle-tabs [data-ctab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.ctab === tabId);
    btn.onclick = () => openChronicle(btn.dataset.ctab);
  });
  renderChronicleTab(tabId);
}

function renderChronicleTab(tabId) {
  const body = document.getElementById('chronicle-body');
  if (!body) return;
  clearEl(body);
  const st = getState();

  if (tabId === 'profile') {
    const reqXp = getLordXpRequired(st.profile.lordLevel);
    const nameInp = createEl('input', 'input-gothic');
    nameInp.maxLength = 16;
    nameInp.value = st.profile.callsign;
    const saveBtn = createEl('button', 'btn-gothic', t('save_profile'));
    saveBtn.addEventListener('click', () => updateProfileInfo({ callsign: nameInp.value }));
    body.append(createEl('h3', '', `${t('lord_level')} ${st.profile.lordLevel} (XP: ${st.profile.lordXp}/${reqXp})`), nameInp, saveBtn);
  } else if (tabId === 'vow') {
    const grid = createEl('div', 'vow-grid');
    VOW_30_DAYS.forEach((d) => {
      const cell = createEl('div', `vow-day ${d.isMilestone ? 'is-milestone' : ''} ${d.day <= st.vow.day ? 'is-claimed' : ''}`, `${t('day_short')} ${d.day}`);
      if (d.day === st.vow.day + 1 && canClaimDailyVow()) {
        const btn = createEl('button', 'btn-gothic', t('claim'));
        btn.addEventListener('click', () => claimDailyVow());
        cell.appendChild(btn);
      }
      grid.appendChild(cell);
    });
    body.appendChild(grid);
  } else if (tabId === 'leaders') {
    body.appendChild(createEl('p', '', `${t(SEASON_LEAGUES.tiers[0].nameKey)} • ${t('weekly_cycle_label')}`));
  } else if (tabId === 'stats') {
    const grid = createEl('div', 'stats-grid');
    Object.entries(st.stats).forEach(([k, v]) => {
      grid.appendChild(createEl('div', 'stat-card', `${k}: ${formatNumber(v)}`));
    });
    body.appendChild(grid);
  } else if (tabId === 'achievements') {
    ACHIEVEMENTS.forEach((ach) => {
      const val = st.stats[ach.statKey] || 0;
      const tier = st.achievements[ach.id] || 0;
      const target = ach.tiers[tier] || ach.tiers[ach.tiers.length - 1];
      body.appendChild(createEl('div', 'achievement-card', `${t(ach.nameKey)}: ${formatNumber(val)} / ${formatNumber(target)}`));
    });
  }
}

function renderSettingsModal() {
  const body = document.getElementById('settings-body');
  if (!body) return;
  clearEl(body);
  const label = createEl('label', '', t('settings.lang'));
  const sel = createEl('select', 'input-gothic');
  SUPPORTED_LANGUAGES.forEach((item) => {
    const opt = createEl('option', '', item.label);
    opt.value = item.code;
    if (item.code === getLanguage()) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener('change', () => {
    setLanguage(sel.value);
    applyStaticTranslations();
    renderAll();
  });
  body.append(label, sel);
}
