/**
 * js/ui.js — Модуль рендера пользовательского интерфейса «2048: Цитадель Тьмы».
 * Отвечает за отрисовку HUD, сетки 4×4 через пул DOM-плиток, экранов мета-игры
 * (Казармы, Кузница, Цитадель, Магазин) и 5 вкладок Летописи Лорда.
 */

import {
  RANKS_CONFIG,
  UNITS_CATALOG,
  LEADERS_CONFIG,
  BUILDINGS_CONFIG,
  CHAPTERS_CONFIG,
  SEALS_CONFIG,
  OATH_30_DAYS,
  LEAGUES_CONFIG,
  ACHIEVEMENTS_CONFIG,
  SHOP_CHESTS_CONFIG,
  ECONOMY_CONFIG
} from './config.js';
import { t, setLanguage, getCurrentLanguage, SUPPORTED_LANGUAGES } from './i18n.js';
import { GameState, GameEvents, StateMutators } from './state.js';

/** Кэш ссылок на ключевые DOM-узлы для исключения повторных поисков */
const DOM = {
  screens: {},
  hud: {},
  gridLayer: null,
  tilePool: new Map(),
  activeScreen: 'citadel',
  activeProfileTab: 'profile',
  barracksRankFilter: 'all',
  leaderboardMode: 'weekly',
  leaderboardScope: 'my',
  leaderboardSort: 'glory'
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
/** Инициализация UI-модуля и привязка событий */
export function initUI() {
  cacheDOM();
  bindNavigation();
  subscribeGameEvents();
  switchScreen('citadel');
  renderTopHUD();
}

/** Сохранение ссылок на основные контейнеры разметки */
function cacheDOM() {
  ['citadel', 'battle', 'barracks', 'forge', 'shop'].forEach((id) => {
    DOM.screens[id] = document.getElementById(`screen-${id}`);
  });
  DOM.hud = {
    gold: document.getElementById('hud-gold'),
    shards: document.getElementById('hud-shards'),
    ingots: document.getElementById('hud-ingots'),
    scrolls: document.getElementById('hud-scrolls'),
    lordName: document.getElementById('hud-lord-name'),
    lordLevel: document.getElementById('hud-lord-level'),
    lordCrest: document.getElementById('hud-lord-crest')
  };
  DOM.gridLayer = document.getElementById('grid-tiles-layer');
}

/** Подписка на события состояния, сетки и боя */
function subscribeGameEvents() {
  GameEvents.on('resources:updated', renderTopHUD);
  GameEvents.on('profile:updated', () => {
    renderTopHUD();
    if (isChronicleOpen()) renderChronicleTab(DOM.activeProfileTab);
  });
  GameEvents.on('grid:updated', renderGridTiles);
  GameEvents.on('battle:updated', renderBattleHUD);
  GameEvents.on('citadel:updated', () => {
    if (DOM.activeScreen === 'citadel') renderCitadelScreen();
  });
  GameEvents.on('barracks:updated', () => {
    if (DOM.activeScreen === 'barracks') renderBarracksScreen();
    if (DOM.activeScreen === 'forge') renderForgeScreen();
  });
  GameEvents.on('ui:toast', ({ textKey, params, rawText }) => {
    showToast(rawText || t(textKey, params));
  });
}

/** Переключение активного экрана и постановка игрового цикла на паузу в меню */
export function switchScreen(screenId) {
  DOM.activeScreen = screenId;
  Object.entries(DOM.screens).forEach(([id, el]) => {
    if (!el) return;
    el.classList.toggle('is-active', id === screenId);
  });
  document.querySelectorAll('[data-nav-screen]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.navScreen === screenId);
  });
  GameEvents.emit('render:loopMode', { active: screenId === 'battle' });

  if (screenId === 'citadel') renderCitadelScreen();
  if (screenId === 'barracks') renderBarracksScreen();
  if (screenId === 'forge') renderForgeScreen();
  if (screenId === 'shop') renderShopScreen();
  if (screenId === 'battle') {
    renderBattleHUD();
    renderGridTiles();
  }
}

/** Обновление шапки ресурсов и мини-карточки Лорда */
export function renderTopHUD() {
  const { resources, profile } = GameState;
  if (DOM.hud.gold) DOM.hud.gold.textContent = formatNumber(resources.gold);
  if (DOM.hud.shards) DOM.hud.shards.textContent = formatNumber(resources.shards);
  if (DOM.hud.ingots) DOM.hud.ingots.textContent = formatNumber(resources.ingots);
  if (DOM.hud.scrolls) DOM.hud.scrolls.textContent = formatNumber(resources.scrolls);
  if (DOM.hud.lordName) DOM.hud.lordName.textContent = profile.callsign || t('default_lord_name');
  if (DOM.hud.lordLevel) DOM.hud.lordLevel.textContent = `${t('lvl_short')} ${profile.level}`;
  if (DOM.hud.lordCrest) DOM.hud.lordCrest.dataset.crest = String(profile.crestId || 1);
}
/** Привязка обработчиков навигации, настроек и тактических кнопок */
function bindNavigation() {
  document.querySelectorAll('[data-nav-screen]').forEach((btn) => {
    btn.addEventListener('click', () => switchScreen(btn.dataset.navScreen));
  });
  const profileBtn = document.getElementById('btn-open-chronicle');
  if (profileBtn) profileBtn.addEventListener('click', () => openChronicle('profile'));

  const closeChronicleBtn = document.getElementById('btn-close-chronicle');
  if (closeChronicleBtn) closeChronicleBtn.addEventListener('click', closeChronicle);

  const attackBtn = document.getElementById('btn-battle-attack');
  if (attackBtn) attackBtn.addEventListener('click', () => GameEvents.emit('battle:triggerAttack'));

  const ultBtn = document.getElementById('btn-tactic-ultimate');
  if (ultBtn) ultBtn.addEventListener('click', () => GameEvents.emit('battle:triggerUltimate'));

  ['undo', 'swap', 'cleanse'].forEach((tactic) => {
    const btn = document.getElementById(`btn-tactic-${tactic}`);
    if (btn) btn.addEventListener('click', () => GameEvents.emit('grid:useTactic', { type: tactic }));
  });
}

/** Отрисовка боевого HUD: HP сторон, счётчик Босса, Ярость и кнопки тактик */
export function renderBattleHUD() {
  const { battle, resources } = GameState;
  const leader = LEADERS_CONFIG[battle.leaderId] || LEADERS_CONFIG.mordred;

  const hpPct = Math.max(0, Math.min(100, (battle.playerHp / Math.max(1, battle.playerMaxHp)) * 100));
  const playerBar = document.getElementById('battle-player-hp-fill');
  const playerText = document.getElementById('battle-player-hp-text');
  if (playerBar) playerBar.style.width = `${hpPct}%`;
  if (playerText) playerText.textContent = `${formatNumber(battle.playerHp)} / ${formatNumber(battle.playerMaxHp)}`;

  const enemyPct = Math.max(0, Math.min(100, (battle.enemyHp / Math.max(1, battle.enemyMaxHp)) * 100));
  const enemyBar = document.getElementById('battle-enemy-hp-fill');
  const enemyText = document.getElementById('battle-enemy-hp-text');
  const enemyName = document.getElementById('battle-enemy-name');
  if (enemyBar) enemyBar.style.width = `${enemyPct}%`;
  if (enemyText) enemyText.textContent = `${formatNumber(battle.enemyHp)} / ${formatNumber(battle.enemyMaxHp)}`;
  if (enemyName) enemyName.textContent = t(battle.enemyNameKey || 'wave_enemy_default');

  const waveBadge = document.getElementById('battle-wave-label');
  if (waveBadge) {
    waveBadge.textContent = `${t('chapter_short')} ${battle.chapterId} • ${t('wave_label')} ${battle.wave}/${battle.maxWaves}`;
  }

  const bossTimer = document.getElementById('battle-boss-timer');
  if (bossTimer) {
    bossTimer.hidden = !battle.isBossWave;
    if (battle.isBossWave) {
      bossTimer.textContent = `${t('boss_strike_in')}: ${battle.bossSwipesLeft}`;
    }
  }

  const ragePct = Math.max(0, Math.min(100, (battle.rage / Math.max(1, leader.maxRage || 100)) * 100));
  const ultBtn = document.getElementById('btn-tactic-ultimate');
  if (ultBtn) {
    ultBtn.style.setProperty('--rage-pct', `${ragePct}%`);
    ultBtn.classList.toggle('is-ready', ragePct >= 100);
    ultBtn.disabled = ragePct < 100;
  }

  const nextRankEl = document.getElementById('battle-next-rank');
  if (nextRankEl) nextRankEl.textContent = String(battle.nextSpawnRank || 2);

  const scrollsCountEl = document.getElementById('tactic-scrolls-count');
  if (scrollsCountEl) scrollsCountEl.textContent = String(resources.scrolls || 0);
}

/** Рендер рунической сетки 4×4 с переиспользованием DOM-плиток по tile.id */
export function renderGridTiles() {
  if (!DOM.gridLayer) return;
  const tiles = GameState.grid?.tiles || [];
  const activeIds = new Set();

  tiles.forEach((tile) => {
    activeIds.add(tile.id);
    let node = DOM.tilePool.get(tile.id);
    if (!node) {
      node = createTileElement(tile);
      DOM.tilePool.set(tile.id, node);
      DOM.gridLayer.appendChild(node);
    }
    updateTileElement(node, tile);
  });

  for (const [id, node] of DOM.tilePool.entries()) {
    if (!activeIds.has(id)) {
      node.remove();
      DOM.tilePool.delete(id);
    }
  }
}

/** Создание DOM-структуры одной 2.5D-плитки бойца */
function createTileElement(tile) {
  const card = createEl('div', 'grid-tile');
  card.dataset.tileId = String(tile.id);

  const spriteWrap = createEl('div', 'tile-sprite-wrap');
  const img = createEl('img', 'tile-sprite');
  img.alt = '';
  img.decoding = 'async';
  img.addEventListener('error', () => {
    img.hidden = true;
    spriteWrap.classList.add('is-fallback');
  });

  const fallbackBadge = createEl('span', 'tile-fallback-glyph', '⚔');
  spriteWrap.append(img, fallbackBadge);

  const medal = createEl('div', 'tile-rank-medal');
  const dmgLabel = createEl('div', 'tile-dmg-badge');

  card.append(spriteWrap, medal, dmgLabel);
  return card;
}

/** Обновление позиции, ранга и состояния плитки без пересоздания узла */
function updateTileElement(node, tile) {
  const xPct = tile.col * 100;
  const yPct = tile.row * 100;
  node.style.transform = `translate3d(${xPct}%, ${yPct}%, 0)`;
  node.dataset.rank = String(tile.rank);
  node.classList.toggle('is-merged', Boolean(tile.justMerged));
  node.classList.toggle('is-spawned', Boolean(tile.justSpawned));
  node.classList.toggle('is-selected', GameState.grid?.swapSourceId === tile.id);

  const activeUnitId = GameState.barracks?.equippedByRank?.[tile.rank];
  const unit = UNITS_CATALOG[activeUnitId] || Object.values(UNITS_CATALOG).find((u) => u.rank === tile.rank);

  const img = node.querySelector('.tile-sprite');
  const wrap = node.querySelector('.tile-sprite-wrap');
  if (img && unit && img.dataset.unitId !== unit.id) {
    img.dataset.unitId = unit.id;
    img.hidden = false;
    wrap?.classList.remove('is-fallback');
    img.src = `assets/units/${unit.id}.png`;
  }

  const medal = node.querySelector('.tile-rank-medal');
  if (medal) medal.textContent = String(tile.rank);

  const dmgLabel = node.querySelector('.tile-dmg-badge');
  if (dmgLabel) dmgLabel.textContent = formatNumber(tile.currentDamage || tile.rank);
}

/** Рендер главного экрана Цитадели (постройки, полководцы, главы и кнопка «В поход») */
export function renderCitadelScreen() {
  renderCitadelBuildings();
  renderCitadelLeaders();
  renderCampaignSelector();
}

/** Отрисовка 4 построек Цитадели с кнопками улучшения и сбора Алтаря */
function renderCitadelBuildings() {
  const container = document.getElementById('citadel-buildings-list');
  if (!container) return;
  clearEl(container);

  Object.values(BUILDINGS_CONFIG).forEach((bld) => {
    const level = GameState.citadel?.buildings?.[bld.id] || 1;
    const isMax = level >= bld.maxLevel;
    const cost = Math.floor(bld.baseCost * Math.pow(bld.costMult, level - 1));

    const card = createEl('article', 'citadel-building-card');
    const head = createEl('div', 'building-card-head');
    head.append(
      createEl('h3', 'building-title', t(bld.nameKey)),
      createEl('span', 'building-lvl', `${t('lvl_short')} ${level}/${bld.maxLevel}`)
    );

    const desc = createEl('p', 'building-desc', t(bld.descKey));
    const actions = createEl('div', 'building-actions');

    if (bld.id === 'altar') {
      const pending = Math.floor(GameState.citadel?.altarPendingShards || 0);
      const claimBtn = createEl('button', 'btn btn-accent', `${t('claim_shards')} (+${pending})`);
      claimBtn.disabled = pending <= 0;
      claimBtn.addEventListener('click', () => StateMutators.claimAltarShards());
      actions.appendChild(claimBtn);
    }

    const upgBtn = createEl(
      'button',
      'btn btn-primary',
      isMax ? t('max_level') : `${t('upgrade')} (${formatNumber(cost)})`
    );
    upgBtn.disabled = isMax || (GameState.resources.gold < cost);
    upgBtn.addEventListener('click', () => StateMutators.upgradeBuilding(bld.id));
    actions.appendChild(upgBtn);

    card.append(head, desc, actions);
    container.appendChild(card);
  });
}

/** Отрисовка выбора и разблокировки 4 Полководцев */
function renderCitadelLeaders() {
  const container = document.getElementById('citadel-leaders-list');
  if (!container) return;
  clearEl(container);

  const selectedId = GameState.citadel?.selectedLeaderId || 'mordred';
  Object.values(LEADERS_CONFIG).forEach((ldr) => {
    const unlocked = Boolean(GameState.citadel?.unlockedLeaders?.[ldr.id]);
    const isSelected = selectedId === ldr.id;

    const card = createEl('div', `leader-card ${isSelected ? 'is-selected' : ''} ${unlocked ? '' : 'is-locked'}`);
    card.append(
      createEl('div', 'leader-name', t(ldr.nameKey)),
      createEl('div', 'leader-passive', t(ldr.passiveKey))
    );

    const btn = createEl(
      'button',
      `btn ${isSelected ? 'btn-accent' : 'btn-secondary'}`,
      unlocked ? (isSelected ? t('selected') : t('select')) : `${t('unlock')} (${ldr.unlockCost})`
    );
    btn.addEventListener('click', () => {
      if (unlocked) StateMutators.selectLeader(ldr.id);
      else StateMutators.unlockLeader(ldr.id);
    });

    card.appendChild(btn);
    container.appendChild(card);
  });
}

/** Отрисовка выбора Главы Кампании, Печатей Тьмы и режимов боя */
function renderCampaignSelector() {
  const chapterSelect = document.getElementById('citadel-chapter-select');
  if (chapterSelect) {
    clearEl(chapterSelect);
    const maxUnlocked = GameState.citadel?.unlockedChapter || 1;
    CHAPTERS_CONFIG.forEach((ch) => {
      const opt = createEl('option', '', `${t('chapter_short')} ${ch.id}: ${t(ch.nameKey)}`);
      opt.value = String(ch.id);
      opt.disabled = ch.id > maxUnlocked;
      if (ch.id === (GameState.citadel?.selectedChapter || 1)) opt.selected = true;
      chapterSelect.appendChild(opt);
    });
  }

  const sealSelect = document.getElementById('citadel-seal-select');
  if (sealSelect) {
    clearEl(sealSelect);
    const maxSeal = GameState.citadel?.unlockedSeal || 0;
    SEALS_CONFIG.forEach((seal) => {
      const opt = createEl('option', '', t(seal.nameKey));
      opt.value = String(seal.id);
      opt.disabled = seal.id > maxSeal;
      if (seal.id === (GameState.citadel?.selectedSeal || 0)) opt.selected = true;
      sealSelect.appendChild(opt);
    });
  }
}
/** Рендер экрана Казарм: фильтр рангов, прокачка слота и 55 карточек бойцов */
export function renderBarracksScreen() {
  renderBarracksRankTabs();
  renderSlotUpgradePanel();
  renderUnitCardsGrid();
}

/** Вкладки фильтрации по 11 рангам сетки (2..2048) */
function renderBarracksRankTabs() {
  const tabs = document.getElementById('barracks-rank-tabs');
  if (!tabs) return;
  clearEl(tabs);

  const ranks = ['all', ...RANKS_CONFIG.map((r) => r.rank)];
  ranks.forEach((rank) => {
    const label = rank === 'all' ? t('filter_all') : String(rank);
    const btn = createEl('button', `rank-tab-btn ${DOM.barracksRankFilter === rank ? 'is-active' : ''}`, label);
    btn.addEventListener('click', () => {
      DOM.barracksRankFilter = rank;
      renderBarracksScreen();
    });
    tabs.appendChild(btn);
  });
}

/** Панель прокачки уровня выбранного слота (Ур. 1 → Ур. 30, +10% урона за ур.) */
function renderSlotUpgradePanel() {
  const panel = document.getElementById('barracks-slot-panel');
  if (!panel) return;
  clearEl(panel);

  const activeRank = DOM.barracksRankFilter === 'all' ? 2 : Number(DOM.barracksRankFilter);
  const slotLvl = GameState.barracks?.slotLevels?.[activeRank] || 1;
  const maxLvl = ECONOMY_CONFIG.maxSlotLevel || 30;
  const cost = Math.floor(50 * Math.pow(1.22, slotLvl - 1));

  const info = createEl(
    'div',
    'slot-upgrade-info',
    `${t('rank_slot')} ${activeRank} • ${t('lvl_short')} ${slotLvl}/${maxLvl} (+${(slotLvl - 1) * 10}% ${t('dmg_short')})`
  );
  const btn = createEl(
    'button',
    'btn btn-primary',
    slotLvl >= maxLvl ? t('max_level') : `${t('upgrade_slot')} (${formatNumber(cost)})`
  );
  btn.disabled = slotLvl >= maxLvl || GameState.resources.gold < cost;
  btn.addEventListener('click', () => StateMutators.upgradeSlotLevel(activeRank));

  panel.append(info, btn);
}

/** Отрисовка отфильтрованных карточек бойцов (до 55 уникальных юнитов) */
function renderUnitCardsGrid() {
  const grid = document.getElementById('barracks-cards-grid');
  if (!grid) return;
  clearEl(grid);

  const units = Object.values(UNITS_CATALOG).filter(
    (u) => DOM.barracksRankFilter === 'all' || u.rank === Number(DOM.barracksRankFilter)
  );

  units.forEach((unit) => {
    const state = GameState.barracks?.units?.[unit.id] || { unlocked: unit.isDefault, stars: 1, fragments: 0 };
    const isEquipped = GameState.barracks?.equippedByRank?.[unit.rank] === unit.id;
    const reqFrags = (state.stars || 1) * 15;

    const card = createEl('article', `unit-card rarity-${unit.rarity} ${isEquipped ? 'is-equipped' : ''}`);
    card.append(
      createEl('div', 'unit-card-top', `[${unit.rank}] ★${state.stars || 1}`),
      createEl('h4', 'unit-card-name', t(unit.nameKey)),
      createEl('p', 'unit-card-skill', t(unit.skillKey))
    );

    const actions = createEl('div', 'unit-card-actions');
    if (state.unlocked) {
      const eqBtn = createEl('button', `btn ${isEquipped ? 'btn-accent' : 'btn-secondary'}`, isEquipped ? t('equipped') : t('equip'));
      eqBtn.disabled = isEquipped;
      eqBtn.addEventListener('click', () => StateMutators.equipUnit(unit.rank, unit.id));
      actions.appendChild(eqBtn);

      if ((state.stars || 1) < 5) {
        const starBtn = createEl('button', 'btn btn-primary', `★+1 (${state.fragments || 0}/${reqFrags})`);
        starBtn.disabled = (state.fragments || 0) < reqFrags;
        starBtn.addEventListener('click', () => StateMutators.promoteUnitStar(unit.id));
        actions.appendChild(starBtn);
      }
    } else {
      const unlockBtn = createEl('button', 'btn btn-primary', `${t('unlock')} (${state.fragments || 0}/10)`);
      unlockBtn.disabled = (state.fragments || 0) < 10;
      unlockBtn.addEventListener('click', () => StateMutators.unlockUnitCard(unit.id));
      actions.appendChild(unlockBtn);
    }

    card.appendChild(actions);
    grid.appendChild(card);
  });
}

/** Рендер экрана Кузницы: переплавка избыточных фрагментов в Слитки Тьмы */
export function renderForgeScreen() {
  const container = document.getElementById('forge-smelt-list');
  if (!container) return;
  clearEl(container);

  const surplusUnits = Object.values(UNITS_CATALOG).filter((unit) => {
    const st = GameState.barracks?.units?.[unit.id];
    return st && st.unlocked && (st.stars || 1) >= 5 && (st.fragments || 0) >= 50;
  });

  if (surplusUnits.length === 0) {
    container.appendChild(createEl('p', 'empty-state-text', t('forge_no_surplus')));
    return;
  }

  surplusUnits.forEach((unit) => {
    const st = GameState.barracks.units[unit.id];
    const row = createEl('div', 'forge-row');
    row.append(
      createEl('span', 'forge-unit-name', `${t(unit.nameKey)} (${st.fragments} ${t('fragments_short')})`),
      (() => {
        const btn = createEl('button', 'btn btn-accent', `${t('smelt_action')} (+5 ${t('ingots_short')})`);
        btn.addEventListener('click', () => StateMutators.smeltFragments(unit.id));
        return btn;
      })()
    );
    container.appendChild(row);
  });
}

/** Рендер экрана Магазина (Сундуки с гарантом Pity и бесплатные дневные награды) */
export function renderShopScreen() {
  const container = document.getElementById('shop-chests-grid');
  if (!container) return;
  clearEl(container);

  Object.values(SHOP_CHESTS_CONFIG).forEach((chest) => {
    const pityCount = GameState.shop?.pityCounters?.[chest.id] || 0;
    const card = createEl('article', 'shop-chest-card');
    card.append(
      createEl('h3', 'chest-title', t(chest.nameKey)),
      createEl('p', 'chest-desc', t(chest.descKey)),
      createEl('div', 'chest-pity', `${t('pity_counter')}: ${pityCount}/${chest.pityLimit}`)
    );

    const currencyVal = GameState.resources[chest.currency] || 0;
    const buyBtn = createEl('button', 'btn btn-primary', `${t('open_chest')} (${formatNumber(chest.cost)})`);
    buyBtn.disabled = currencyVal < chest.cost;
    buyBtn.addEventListener('click', () => StateMutators.openShopChest(chest.id));

    card.appendChild(buyBtn);
    container.appendChild(card);
  });
}

/** Проверка, открыта ли модалка «Летопись Лорда» */
function isChronicleOpen() {
  const modal = document.getElementById('modal-chronicle');
  return Boolean(modal && !modal.hidden);
}

/** Открытие Летописи Лорда на указанной вкладке */
export function openChronicle(tabId = 'profile') {
  const modal = document.getElementById('modal-chronicle');
  if (!modal) return;
  modal.hidden = false;
  DOM.activeProfileTab = tabId;

  document.querySelectorAll('[data-chronicle-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.chronicleTab === tabId);
    btn.onclick = () => openChronicle(btn.dataset.chronicleTab);
  });
  renderChronicleTab(tabId);
}

/** Закрытие окна Летописи Лорда */
export function closeChronicle() {
  const modal = document.getElementById('modal-chronicle');
  if (modal) modal.hidden = true;
}

/** Диспетчер отрисовки активной вкладки Летописи Лорда */
function renderChronicleTab(tabId) {
  const body = document.getElementById('chronicle-tab-body');
  if (!body) return;
  clearEl(body);

  if (tabId === 'profile') renderProfileTab(body);
  else if (tabId === 'oath') renderOathTab(body);
  else if (tabId === 'leaders') renderLeadersTab(body);
  else if (tabId === 'stats') renderStatsTab(body);
  else if (tabId === 'achievements') renderAchievementsTab(body);
}

/** Вкладка 1: Профиль Лорда (Уровень, XP, позывной, девиз, гербы и выбор языка) */
function renderProfileTab(container) {
  const { profile } = GameState;
  const reqXp = profile.level * 100;

  const header = createEl('div', 'profile-summary-box');
  header.append(
    createEl('h3', 'profile-title', `${t('lord_level')} ${profile.level} (+${profile.level}% ${t('inspiration_bonus')})`),
    createEl('div', 'profile-xp-text', `XP: ${profile.xp} / ${reqXp}`)
  );

  const form = createEl('div', 'profile-edit-form');
  const nameInput = createEl('input', 'gothic-input');
  nameInput.type = 'text';
  nameInput.maxLength = 16;
  nameInput.value = profile.callsign || '';
  nameInput.placeholder = t('placeholder_callsign');

  const mottoInput = createEl('input', 'gothic-input');
  mottoInput.type = 'text';
  mottoInput.maxLength = 48;
  mottoInput.value = profile.motto || '';
  mottoInput.placeholder = t('placeholder_motto');

  const saveBtn = createEl('button', 'btn btn-primary', t('save_profile'));
  saveBtn.addEventListener('click', () => {
    StateMutators.updateProfileIdentity(nameInput.value, mottoInput.value);
  });

  const crestsGrid = createEl('div', 'crests-selector-grid');
  for (let id = 1; id <= 8; id += 1) {
    const unlocked = (profile.unlockedCrests || [1]).includes(id);
    const cBtn = createEl('button', `crest-btn ${profile.crestId === id ? 'is-selected' : ''}`, `#${id}`);
    cBtn.disabled = !unlocked;
    cBtn.addEventListener('click', () => StateMutators.selectCrest(id));
    crestsGrid.appendChild(cBtn);
  }

  const langSelect = createEl('select', 'gothic-select');
  SUPPORTED_LANGUAGES.forEach((code) => {
    const opt = createEl('option', '', code.toUpperCase());
    opt.value = code;
    if (code === getCurrentLanguage()) opt.selected = true;
    langSelect.appendChild(opt);
  });
  langSelect.addEventListener('change', () => {
    setLanguage(langSelect.value);
    renderTopHUD();
    openChronicle('profile');
  });

  form.append(nameInput, mottoInput, saveBtn, crestsGrid, langSelect);
  container.append(header, form);
}

/** Вкладка 2: Обет 30 дней с юбилейными вечными бонусами (7, 14, 21, 28, 30) */
function renderOathTab(container) {
  const grid = createEl('div', 'oath-30-grid');
  const currentDay = GameState.oath?.day || 1;
  const claimedToday = Boolean(GameState.oath?.claimedToday);

  OATH_30_DAYS.forEach((entry) => {
    const isJubilee = [7, 14, 21, 28, 30].includes(entry.day);
    const isClaimed = entry.day < currentDay || (entry.day === currentDay && claimedToday);
    const isCurrent = entry.day === currentDay && !claimedToday;

    const cell = createEl(
      'div',
      `oath-day-cell ${isJubilee ? 'is-jubilee' : ''} ${isClaimed ? 'is-claimed' : ''} ${isCurrent ? 'is-current' : ''}`
    );
    cell.append(
      createEl('div', 'oath-day-num', `${t('day_short')} ${entry.day}`),
      createEl('div', 'oath-day-reward', t(entry.rewardKey))
    );
    if (isCurrent) {
      const claimBtn = createEl('button', 'btn btn-accent', t('claim'));
      claimBtn.addEventListener('click', () => StateMutators.claimOathReward());
      cell.appendChild(claimBtn);
    }
    grid.appendChild(cell);
  });

  container.appendChild(grid);
}

/** Вкладка 3: Сезонные лиги «Седмица Тьмы» и Зал Славы */
function renderLeadersTab(container) {
  const leagueId = GameState.leaderboard?.leagueId || 'ash';
  const leagueCfg = LEAGUES_CONFIG[leagueId] || LEAGUES_CONFIG.ash;
  const header = createEl('div', 'league-banner', `${t(leagueCfg.nameKey)} • ${t('weekly_cycle_label')}`);

  const list = createEl('div', 'leaderboard-rows');
  const entries = GameState.leaderboard?.cachedEntries || [];
  if (entries.length === 0) {
    list.appendChild(createEl('p', 'empty-state-text', t('leaderboard_empty')));
  } else {
    entries.forEach((row, idx) => {
      const item = createEl('div', `lb-row ${row.isSelf ? 'is-self' : ''}`);
      item.append(
        createEl('span', 'lb-rank', `#${idx + 1}`),
        createEl('span', 'lb-name', row.callsign || t('default_lord_name')),
        createEl('span', 'lb-score', formatNumber(row.score))
      );
      list.appendChild(item);
    });
  }

  container.append(header, list);
}
/** Вкладка 4: Статистика Лорда за всё время (12 карточек показателей) */
function renderStatsTab(container) {
  const stats = GameState.stats || {};
  const metrics = [
    ['stat_waves_cleared', stats.wavesCleared || 0],
    ['stat_bosses_slain', stats.bossesSlain || 0],
    ['stat_max_siege_wave', stats.maxSiegeWave || 0],
    ['stat_max_rank', stats.maxTileRank || 2],
    ['stat_total_merges', stats.totalMerges || 0],
    ['stat_war_cries', stats.warCries || 0],
    ['stat_gold_earned', stats.goldEarned || 0],
    ['stat_shards_earned', stats.shardsEarned || 0],
    ['stat_flawless_wins', stats.flawlessWins || 0],
    ['stat_chests_opened', stats.chestsOpened || 0],
    ['stat_quests_done', stats.questsDone || 0],
    ['stat_ultimates_cast', stats.ultimatesCast || 0]
  ];

  const grid = createEl('div', 'stats-12-grid');
  metrics.forEach(([key, val]) => {
    const card = createEl('div', 'stat-card');
    card.append(
      createEl('div', 'stat-label', t(key)),
      createEl('div', 'stat-value', formatNumber(val))
    );
    grid.appendChild(card);
  });
  container.appendChild(grid);
}

/** Вкладка 5: Многоступенчатые достижения (Бронза → Серебро → Золото → Обсидиан) */
function renderAchievementsTab(container) {
  const list = createEl('div', 'achievements-list');
  const tierNames = ['tier_none', 'tier_bronze', 'tier_silver', 'tier_gold', 'tier_obsidian'];

  Object.values(ACHIEVEMENTS_CONFIG).forEach((ach) => {
    const progress = GameState.achievements?.[ach.id] || { tier: 0, value: 0 };
    const nextTarget = ach.targets[progress.tier] || ach.targets[ach.targets.length - 1];
    const pct = Math.min(100, Math.floor((progress.value / Math.max(1, nextTarget)) * 100));

    const row = createEl('div', `achievement-row tier-${progress.tier}`);
    row.append(
      createEl('div', 'ach-title', `${t(ach.nameKey)} (${t(tierNames[progress.tier] || 'tier_none')})`),
      createEl('div', 'ach-progress-text', `${formatNumber(progress.value)} / ${formatNumber(nextTarget)} (${pct}%)`)
    );
    list.appendChild(row);
  });

  container.appendChild(list);
}

/** Всплывающее игровое уведомление (безопасно через textContent) */
export function showToast(message) {
  const host = document.getElementById('toast-container');
  if (!host || !message) return;

  const toast = createEl('div', 'gothic-toast', message);
  host.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('is-fading');
    setTimeout(() => toast.remove(), 300);
  }, 2600);
}
