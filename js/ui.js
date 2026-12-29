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

// Запасные названия глав и врагов, если ключ локализации не найден
const CHAPTER_FALLBACKS = {
  1: 'ПЕПЕЛЬНЫЙ ВАЛ',
  2: 'ПРОКЛЯТЫЕ КАТАКОМБЫ',
  3: 'ЛЕДЯНОЙ БАСТИОН',
  4: 'БАГРОВЫЕ ТОПИ',
  5: 'РАЗЛОМ БЕЗДНЫ',
  6: 'ТРОН УЗУРПАТОРА'
};

const ENEMY_FALLBACKS = {
  1: ['Пепельный страж', 'Гончая углей', 'Жрец пепла', 'Каратель вала', 'Командор Пепла'],
  2: ['Скелет-стражник', 'Упырь катакомб', 'Тёмный аколит', 'Костяной голем', 'Жнец Душ'],
  3: ['Ледяной воин', 'Морозный волк', 'Маг стужи', 'Ледяной великан', 'Владыка Инея'],
  4: ['Болотный тварь', 'Чумной сектант', 'Ядовитый паук', 'Гниющий рыцарь', 'Чумной Патриарх'],
  5: ['Порождение бездны', 'Тень разлома', 'Пожиратель маны', 'Демон хаоса', 'Пожиратель Искр'],
  6: ['Гвардеец узурпатора', 'Тёмный паладин', 'Чернокнижник', 'Дракон тени', 'Узурпатор Тьмы']
};

function getChapterTitle(ch) {
  const translated = t(ch.nameKey);
  if (!translated || translated === ch.nameKey) {
    return CHAPTER_FALLBACKS[ch.id] || `ГЛАВА ${ch.id}`;
  }
  return translated.toUpperCase();
}

function getEnemyDisplayName(enemy) {
  if (!enemy) return '';
  const translated = t(enemy.nameKey);
  if (translated && translated !== enemy.nameKey && !translated.endsWith('_name')) {
    return translated;
  }
  const chId = enemy.chapter || getState().campaign?.chapter || 1;
  const list = ENEMY_FALLBACKS[chId] || ENEMY_FALLBACKS[1];
  if (enemy.isBoss) return list[4];
  const idx = ((enemy.wave || 1) - 1) % 4;
  return list[idx];
}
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

// Точные координаты 4 углов внутренней сетки на исходном арте battle_hall.jpg (16:9)
const TABLE_CORNERS = [
  { x: 0.303, y: 0.281 }, // Верхний левый угол
  { x: 0.697, y: 0.281 }, // Верхний правый угол
  { x: 0.795, y: 0.822 }, // Нижний правый угол
  { x: 0.205, y: 0.822 }  // Нижний левый угол
];

// Расчёт проективной матрицы matrix3d с учётом масштабирования background-size: cover
export function alignBattleGridToTable() {
  const screen = document.getElementById('screen-battle');
  const stage = document.querySelector('.battle-arena-stage');
  const grid = document.getElementById('grid-wrapper');
  if (!screen || !stage || !grid) return;

  const sRect = screen.getBoundingClientRect();
  const aRect = stage.getBoundingClientRect();
  if (sRect.width <= 0 || sRect.height <= 0) return;

  // Вычисляем реальную область отрисовки фонового изображения 16:9 при cover
  const imgRatio = 16 / 9;
  const boxRatio = sRect.width / sRect.height;
  let drawW = sRect.width;
  let drawH = sRect.height;
  let offsetX = 0;
  let offsetY = 0;

  if (boxRatio > imgRatio) {
    drawH = sRect.width / imgRatio;
    offsetY = (sRect.height - drawH) / 2;
  } else {
    drawW = sRect.height * imgRatio;
    offsetX = (sRect.width - drawW) / 2;
  }

  const W = grid.offsetWidth || 640;
  const H = grid.offsetHeight || 480;
  const stageShiftX = aRect.left - sRect.left;
  const stageShiftY = aRect.top - sRect.top;

  const pts = TABLE_CORNERS.map((c) => ({
    x: offsetX + drawW * c.x - stageShiftX,
    y: offsetY + drawH * c.y - stageShiftY
  }));

  const src = [[0, 0], [W, 0], [W, H], [0, H]];
  const M = [];
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = src[i];
    const { x: X, y: Y } = pts[i];
    M.push([x, y, 1, 0, 0, 0, -X * x, -X * y, X]);
    M.push([0, 0, 0, x, y, 1, -Y * x, -Y * y, Y]);
  }

  for (let i = 0; i < 8; i += 1) {
    let maxRow = i;
    for (let k = i + 1; k < 8; k += 1) {
      if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
    }
    [M[i], M[maxRow]] = [M[maxRow], M[i]];
    for (let k = i + 1; k < 8; k += 1) {
      const f = M[k][i] / M[i][i];
      for (let j = i; j <= 8; j += 1) M[k][j] -= f * M[i][j];
    }
  }

  const h = new Array(8);
  for (let i = 7; i >= 0; i -= 1) {
    h[i] = M[i][8] / M[i][i];
    for (let k = i - 1; k >= 0; k -= 1) M[k][8] -= M[k][i] * h[i];
  }

  const m = [
    h[0], h[3], 0, h[6],
    h[1], h[4], 0, h[7],
    0, 0, 1, 0,
    h[2], h[5], 0, 1
  ].map((v) => Number(v.toFixed(6)));
  grid.style.transform = `matrix3d(${m.join(', ')})`;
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
  window.addEventListener('resize', alignBattleGridToTable);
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
  if (isBattle) requestAnimationFrame(alignBattleGridToTable);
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
      const label = el('span', 'citadel-pin__name', `${t(bld.nameKey).toUpperCase()} • `);
      label.appendChild(el('span', 'citadel-pin__lvl', `Ур. ${lvl}`));
      pin.appendChild(label);

      if (bld.id === 'altar') {
        pin.appendChild(el('span', 'altar-floating-gem'));
        const pending = getAltarPendingShards();
        const cBtn = el('button', 'btn btn--arcane altar-collect-btn', `ЗАБРАТЬ +${pending}`);
        cBtn.disabled = pending <= 0;
        cBtn.addEventListener('click', (e) => { e.stopPropagation(); collectAltarShards(); });
        pin.appendChild(cBtn);
      }
      pin.addEventListener('click', () => openBuildingModal(bld));
      pinsRoot.appendChild(pin);
    });
  }

  const questBadge = document.getElementById('quests-ready-badge');
  if (questBadge) questBadge.textContent = '[ 2 ]';

  const ch = CHAPTERS.find((c) => c.id === st.campaign.chapter) || CHAPTERS[0];
  const seal = DARK_SEALS.find((s) => s.id === st.campaign.darkSeal) || DARK_SEALS[0];
  const curWave = Math.min(ch.waves, st.campaign.wave || 1);
  const pct = Math.round(((curWave - 1) / Math.max(1, ch.waves)) * 100);

  const chSum = document.getElementById('citadel-chapter-summary');
  if (chSum) {
    clear(chSum);
    chSum.className = 'chapter-summary-inner';
    const title = el('div', 'chapter-summary__title', `ГЛАВА ${ch.id}: ${getChapterTitle(ch)}`);
    const sub = el('div', 'chapter-summary__sub', `Финальный босс • Волна ${ch.waves}`);
    const barWrap = el('div', 'chapter-progress-bar');
    const barFill = el('div', 'chapter-progress-fill');
    barFill.style.width = `${pct}%`;
    const barTxt = el('span', 'chapter-progress-text', `${pct}%`);
    barWrap.append(barFill, barTxt);
    chSum.append(title, sub, barWrap);
  }

  const sealSum = document.getElementById('citadel-seal-summary');
  if (sealSum) {
    clear(sealSum);
    const rewPct = Math.round(((seal.rewardMult || 1) - 1) * 100);
    const hpPct = Math.round(((seal.hpMult || 1) - 1) * 100);
    const skullIco = el('span', 'seal-skull-badge');
    const info = el('div', 'seal-info-col');
    const sTitle = el('div', 'seal-info__title', t(seal.nameKey).toUpperCase());
    const sDesc = el('div', 'seal-info__desc', rewPct > 0 ? `+${rewPct}% наград • Враги: +${hpPct}% HP` : 'Стандартная сложность похода');
    info.append(sTitle, sDesc);
    sealSum.append(skullIco, info);
  }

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
  if (enemyBadge && enemy) {
    enemyBadge.textContent = `${getEnemyDisplayName(enemy)} (${fmt(enemy.currentHp)}/${fmt(enemy.maxHp)} HP)`;
  }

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
  enemiesBox.appendChild(el('div', 'clash-unit-token', `${enemy.isBoss ? '👹 БОСС' : '💀 ВРАГ'}: ${getEnemyDisplayName(enemy)} (${fmt(enemy.currentHp)} HP)`));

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
  const h1 = el('div', 'forge-panel-box__header');
  h1.append(el('h3', '', 'ЗАКАЛКА ТИПОВ ВОЙСК'), el('small', '', 'Глобальные бонусы к урону и защите'));
  col1.appendChild(h1);

  [
    { id: 'infantry', label: '⚔️ ЛЁГКАЯ ПЕХОТА', bonus: 'Урон', desc: 'Урон пехоты рангов 2–8' },
    { id: 'ranged', label: '🏹 СТРЕЛКИ И МАГИ', bonus: 'Крит', desc: 'Крит рангов 16–64' },
    { id: 'tank', label: '🛡️ ТЯЖЁЛАЯ БРОНЯ', bonus: 'Щит', desc: 'Защита рангов 32–128' },
    { id: 'siege', label: '☄️ ОСАДНЫЕ ОРУДИЯ', bonus: 'Пробитие', desc: 'Пробитие брони рангов 256+' }
  ].forEach((tRow) => {
    const lvl = st.forge?.temper?.[tRow.id] || 1;
    const cost = 400 + lvl * 200;
    const item = el('div', 'forge-temper-item');
    const info = el('div', '');
    info.append(
      el('div', 'roster-card__name', tRow.label),
      el('div', 'stat-diff-green', `Ур. ${lvl} • +${lvl * 5}% ${tRow.bonus}`),
      el('small', '', tRow.desc)
    );
    info.style.textAlign = 'left';
    const btn = el('button', 'btn btn--gold', `УЛУЧШИТЬ (${fmt(cost)})`);
    btn.style.fontSize = '10.5px';
    btn.disabled = st.resources.gold < cost;
    btn.addEventListener('click', () => {
      mutateState((d) => {
        d.resources.gold -= cost;
        d.forge = d.forge || { temper: {} };
        d.forge.temper[tRow.id] = lvl + 1;
      });
    });
    item.append(info, btn);
    col1.appendChild(item);
  });

  const col2 = el('div', 'forge-panel-box');
  const h2 = el('div', 'forge-panel-box__header');
  h2.append(el('h3', '', 'РУНЫ СЕТКИ 4×4'), el('small', '', 'Модификаторы тактического поля'));
  const miniBoard = el('div', 'forge-rune-board-preview');
  const runeGlyphs = ['ᛟ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᚺ', 'ᚾ', 'ᛁ', 'ᛃ', 'ᛈ', 'ᛇ', 'ᛉ', 'ᛊ', 'ᛏ'];
  runeGlyphs.forEach((g) => miniBoard.appendChild(el('div', 'forge-rune-mini-cell', g)));
  const runeCards = el('div', 'stats-grid');
  runeCards.append(
    el('div', 'stat-card', '🔨 УГЛОВАЯ НАКОВАЛЬНЯ: +15% урон при слиянии в углах'),
    el('div', 'stat-card', '🎖️ РЕКРУТЫ РАНГА 4: 25% шанс призыва бойца 4-го ранга'),
    el('div', 'stat-card', '🔄 СВИТОК РОКИРОВКИ: +1 свиток рокировки на старте')
  );
  const reforgeBtn = el('button', 'btn btn--gold', '🔥 ПЕРЕКОВАТЬ РУНЫ • 10 🧱');
  reforgeBtn.disabled = (st.resources.ingots || 0) < 10;
  reforgeBtn.addEventListener('click', () => {
    mutateState((d) => { d.resources.ingots -= 10; d.resources.scrolls += 1; });
  });
  col2.append(h2, miniBoard, runeCards, reforgeBtn);

  const col3 = el('div', 'forge-panel-box');
  const h3 = el('div', 'forge-panel-box__header');
  h3.append(el('h3', '', 'ПЕРЕПЛАВКА ОСКОЛКОВ'), el('small', '', 'Обмен лишних фрагментов и Печати'));
  const surplusUnit = UNIT_CARDS.find((u) => (st.army.unlockedCards[u.id]?.shards || 0) >= 50);
  const meltBox = el('div', 'forge-temper-item');
  meltBox.append(el('span', '', '50 фрагментов → +5 🧱'));
  const meltBtn = el('button', 'btn btn--gold', 'ПЕРЕПЛАВИТЬ');
  meltBtn.disabled = !surplusUnit;
  meltBtn.addEventListener('click', () => { if (surplusUnit) smeltFragments(surplusUnit.id); });
  meltBox.appendChild(meltBtn);

  const sealsGrid = el('div', 'modal-split-2col');
  sealsGrid.style.gridTemplateColumns = '1fr 1fr';
  sealsGrid.append(
    el('div', 'stat-card', '💰 ПЕЧАТЬ ЖАДНОСТИ: +20% золота за Оверкилл'),
    el('div', 'stat-card', '⚡ ПЕЧАТЬ БЫСТРОГО СТРОЯ: Первое слияние не тратит ход')
  );
  col3.append(h3, meltBox, el('h3', '', 'ПЕЧАТИ ПОЛКОВОДЦА'), sealsGrid);

  root.append(col1, col2, col3);
}

export function renderShopScreen() {
  const st = getState();
  const root = document.getElementById('shop-content');
  if (!root) return;
  clear(root);

  const chestsRow = el('div', 'shop-chests-row');
  const chestIcons = ['📦', '🧰', '🔮'];
  SHOP_CHESTS.forEach((chest, idx) => {
    const cls = idx === 1 ? 'shop-card shop-card--featured' : (idx === 2 ? 'shop-card shop-card--arcane' : 'shop-card');
    const card = el('div', cls);
    const cur = chest.currency === 'gold' ? st.resources.gold : st.resources.darkShards;
    const btn = el('button', idx === 2 ? 'btn btn--arcane' : 'btn btn--gold', `${fmt(chest.cost)} ${chest.currency === 'gold' ? '🪙 Золота' : '🔮 Осколков'}`);
    btn.disabled = cur < chest.cost;
    btn.addEventListener('click', () => GameEvents.emit('shop:openChest', { chestId: chest.id }));

    const icon = el('div', '', chestIcons[idx] || '🧰');
    icon.style.fontSize = '42px';
    card.append(el('h3', '', t(chest.nameKey).toUpperCase()), icon, el('p', '', t(chest.descKey)));
    if (idx === 1) card.appendChild(el('div', 'shop-popular-ribbon', 'ПОПУЛЯРНО'));
    card.appendChild(btn);
    chestsRow.appendChild(card);
  });

  const dailyRow = el('div', 'shop-daily-row');
  [
    { title: 'БЕСПЛАТНЫЙ ДАР', icon: '💰', desc: '100 Золота', costText: 'БЕСПЛАТНО', canBuy: true, buy: () => mutateState((d) => { d.resources.gold += 100; }) },
    { title: 'СВИТКИ ТАКТИКИ ×2', icon: '📜', desc: '2 Свитка натиска', costText: '200 🪙 Золота', canBuy: st.resources.gold >= 200, buy: () => mutateState((d) => { d.resources.gold -= 200; d.resources.scrolls += 2; }) },
    { title: 'ОСКОЛКИ ТЬМЫ ×15', icon: '🔮', desc: '15 Осколков', costText: '350 🪙 Золота', canBuy: st.resources.gold >= 350, buy: () => mutateState((d) => { d.resources.gold -= 350; d.resources.darkShards += 15; }) },
    { title: 'СЛИТКИ ТЬМЫ ×10', icon: '🧱', desc: '10 Слитков Тьмы', costText: '800 🪙 Золота', canBuy: st.resources.gold >= 800, buy: () => mutateState((d) => { d.resources.gold -= 800; d.resources.ingots += 10; }) }
  ].forEach((slot) => {
    const card = el('div', 'shop-card');
    const ic = el('div', '', slot.icon);
    ic.style.fontSize = '30px';
    const btn = el('button', slot.costText === 'БЕСПЛАТНО' ? 'btn btn--gold' : 'btn-gothic', slot.costText);
    btn.disabled = !slot.canBuy;
    btn.addEventListener('click', slot.buy);
    card.append(el('h4', '', slot.title), ic, el('p', '', slot.desc), btn);
    dailyRow.appendChild(card);
  });

  root.append(
    el('div', 'shop-section-divider', '❖ СУНДУКИ ПРИЗЫВА ❖'),
    chestsRow,
    el('div', 'shop-section-divider', '❖ ЕЖЕДНЕВНАЯ ЛАВКА ❖'),
    dailyRow
  );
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

const BLD_META = {
  keep: { icon: '🏰', sub: 'Главная цитадель • Тронный зал', bonus: (l) => `Стартовое HP Полководца: +${l * 150} → +${(l + 1) * 150} HP` },
  altar: { icon: '🔮', sub: 'Постройка Цитадели • Святилище душ', bonus: (l) => `Накопление Осколков: ${l * 4}/6ч → ${(l + 1) * 4}/6ч` },
  parade: { icon: '⚔️', sub: 'Постройка Цитадели • Воинский двор', bonus: (l) => `Шанс призыва Ранга 4: ${8 + l * 4}% → ${8 + (l + 1) * 4}%` },
  archivist: { icon: '📜', sub: 'Постройка Цитадели • Зал знаний', bonus: (l) => `Бонус опыта Лорда: +${l * 5}% → +${(l + 1) * 5}%` }
};

function openBuildingModal(bld) {
  openUniversalModal(`${t(bld.nameKey).toUpperCase()}`, (body) => {
    const st = getState();
    const lvl = st.buildings[bld.id] || 1;
    const isMax = lvl >= bld.maxLevel;
    const cost = Math.round(bld.baseGoldCost * Math.pow(bld.costGrowth, lvl - 1));
    const meta = BLD_META[bld.id] || BLD_META.keep;

    const grid = el('div', 'modal-split-2col');
    const left = el('div', `building-art-card ${bld.id === 'altar' ? 'building-art-card--altar' : ''}`);
    const bigIcon = el('div', '', meta.icon);
    bigIcon.style.cssText = 'font-size:74px;margin:18px 0;filter:drop-shadow(0 8px 16px #000);';
    left.append(
      el('div', 'building-lvl-shield', `Ур. ${lvl}`),
      bigIcon,
      el('div', '', `${t(bld.nameKey).toUpperCase()}\n${meta.sub}`)
    );

    const right = el('div', '');
    right.style.cssText = 'display:flex;flex-direction:column;justify-content:space-between;gap:8px;';
    const statsBox = el('div', 'stat-card');
    const bonusLine = el('div', 'stat-diff-green', meta.bonus(lvl));
    statsBox.append(el('div', '', `Уровень постройки: ${lvl} / ${bld.maxLevel}`), bonusLine);

    const scrollDesc = el('div', 'parchment-scroll-box', t(bld.descKey));
    const costBox = el('div', 'stat-card', isMax ? 'Достигнут максимальный уровень' : `Стоимость улучшения: ${fmt(cost)} 🪙 Золота`);
    costBox.style.textAlign = 'center';

    const btnRow = el('div', '');
    btnRow.style.cssText = 'display:flex;gap:8px;justify-content:center;';
    if (bld.id === 'altar') {
      const pending = getAltarPendingShards();
      const cBtn = el('button', 'btn btn--arcane', `ЗАБРАТЬ (+${pending} 🔮)`);
      cBtn.disabled = pending <= 0;
      cBtn.addEventListener('click', () => { collectAltarShards(); openBuildingModal(bld); });
      btnRow.appendChild(cBtn);
    }
    const upgBtn = el('button', 'btn btn--gold', isMax ? 'МАКС. УРОВЕНЬ' : `⬆ УЛУЧШИТЬ ДО УР. ${lvl + 1} ⬆`);
    upgBtn.disabled = isMax || st.resources.gold < cost;
    upgBtn.addEventListener('click', () => { upgradeBuilding(bld.id); openBuildingModal(bld); });
    btnRow.appendChild(upgBtn);

    right.append(statsBox, scrollDesc, costBox, btnRow);
    grid.append(left, right);
    body.appendChild(grid);
  });
}

function openChapterSelectModal() {
  openUniversalModal('ВЫБОР ГЛАВЫ И СЛОЖНОСТИ', (body) => {
    const st = getState();
    const row = el('div', 'shop-chests-row');
    CHAPTERS.forEach((ch) => {
      const unlocked = (st.buildings.keep || 1) >= ch.keepReq;
      const selected = st.campaign.chapter === ch.id;
      const card = el('div', `shop-card ${selected ? 'shop-card--featured' : ''}`);
      const status = unlocked ? (selected ? '✔ ВЫБРАНО' : 'ДОСТУПНО') : '🔒 ЗАБЛОКИРОВАНО';
      const emblem = el('div', '', unlocked ? '🏰' : '🔒');
      emblem.style.cssText = 'font-size:42px;margin:4px 0;filter:drop-shadow(0 4px 8px #000);';
      const btn = el('button', selected ? 'btn btn--gold' : 'btn-gothic', unlocked ? (selected ? 'ВЫБРАНО' : 'ВЫБРАТЬ') : `🔒 Требуется Донжон Ур. ${ch.keepReq}`);
      btn.disabled = !unlocked;
      btn.addEventListener('click', () => {
        mutateState((d) => { d.campaign.chapter = ch.id; d.campaign.wave = 1; });
        updateSceneBackdrop();
        openChapterSelectModal();
      });
      card.append(
        el('div', 'roster-card__stars', status),
        el('h4', '', `ГЛАВА ${ch.id}: ${getChapterTitle(ch)}`),
        emblem,
        el('p', '', `Волн: ${ch.waves} • Боссы каждые 5 волн`),
        btn
      );
      row.appendChild(card);
    });

    const sealsRow = el('div', 'shop-daily-row');
    DARK_SEALS.forEach((seal) => {
      const active = st.campaign.darkSeal === seal.id;
      const btn = el('button', `btn-gothic ${active ? 'btn--crimson' : ''}`, t(seal.nameKey));
      btn.addEventListener('click', () => { mutateState((d) => { d.campaign.darkSeal = seal.id; }); openChapterSelectModal(); });
      sealsRow.appendChild(btn);
    });

    const okBtn = el('button', 'btn btn--gold', 'ПОДТВЕРДИТЬ ВЫБОР');
    okBtn.addEventListener('click', () => toggleModal('modal-universal', false));
    body.append(row, el('div', 'shop-section-divider', 'ПЕЧАТИ ТЬМЫ (МОДИФИКАТОР СЛОЖНОСТИ)'), sealsRow, okBtn);
  });
}

function openQuestsModal() {
  openUniversalModal('ЗАДАНИЯ ЛОРДА', (body) => {
    const progressPanel = el('div', 'quest-progress-panel');
    const topLine = el('div', '');
    topLine.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
    topLine.append(
      el('strong', '', 'Прогресс дня: 2 / 3 выполнено'),
      el('span', 'roster-card__stars', '📦 1 задание  •  🧰 2 задания  •  👑 Сундук Лорда')
    );
    const track = el('div', 'quest-track-bar');
    track.appendChild(el('div', 'quest-track-fill'));
    progressPanel.append(topLine, track);
    body.appendChild(progressPanel);

    DAILY_QUESTS.forEach((q) => {
      const row = el('div', 'forge-temper-item');
      const info = el('div', '');
      info.append(el('div', 'roster-card__name', t(q.nameKey)), el('small', '', `Цель: ${q.target} • Награда: +${q.reward.gold || 100} 🪙`));
      info.style.textAlign = 'left';
      const btn = el('button', 'btn btn--gold', 'ЗАБРАТЬ');
      btn.addEventListener('click', () => {
        mutateState((d) => { d.resources.gold += q.reward.gold || 100; });
        openQuestsModal();
      });
      row.append(info, btn);
      body.appendChild(row);
    });
  });
}



function openModeModal(mode) {
  const isSiege = mode === 'endless';
  const st = getState();
  openUniversalModal(isSiege ? 'БЕСКОНЕЧНАЯ ОСАДА' : 'ПРОКЛЯТЫЙ РАЗЛОМ', (body) => {
    const split = el('div', 'modal-split-2col');
    split.style.gridTemplateColumns = '1fr 1fr';

    const left = el('div', 'forge-panel-box');
    const right = el('div', 'forge-panel-box');

    if (isSiege) {
      left.append(
        el('h3', '', 'ПРАВИЛА И РЕКОРД ВЫЖИВАНИЯ'),
        el('div', 'stat-card', `🏆 Ваш лучший рекорд: ${st.stats?.maxSiegeWave || 0} волн`),
        el('div', 'stat-card', '🔥 БЕСКОНЕЧНЫЕ ВОЛНЫ: Враги усиливаются с каждой волной без ограничений'),
        el('div', 'stat-card', '👹 БОСС КАЖДЫЕ 10 ВОЛН: Элитные владыки с разрушительными аурами')
      );
      right.append(
        el('h3', '', 'РУБЕЖИ И ЗАЛ СЛАВЫ'),
        el('div', 'stat-card', '✔ Волна 10: 500 Золота'),
        el('div', 'stat-card', '✔ Волна 25: 15 Осколков'),
        el('div', 'stat-card', '🎯 Волна 50: Сундук Ветерана (Цель)')
      );
    } else {
      left.append(
        el('h3', '', 'УСЛОВИЯ СЕГОДНЯШНЕГО ЗАБЕГА'),
        el('div', 'stat-card', '🛡️ Полководец дня: Сэр Мордред'),
        el('div', 'stat-card', '🩸 КРОВАВАЯ ЖАТВА: Враги наносят +25% урона, но удвоен набор Ярости'),
        el('div', 'stat-card', '🪙 ЗОЛОТАЯ ЛИХОРАДКА: +50% золота за Оверкилл')
      );
      right.append(
        el('h3', '', 'ТАБЛИЦА ЛИДЕРОВ И НАГРАДЫ'),
        el('div', 'stat-card', '🥇 1. ТёмныйЛорд — 142,800 очков'),
        el('div', 'stat-card', '🥈 2. Ворон_77 — 138,450 очков'),
        el('div', 'stat-card', '🎁 Награда за участие: 1,000 🪙 + 30 🔮')
      );
    }

    split.append(left, right);
    const startBtn = el('button', isSiege ? 'btn btn--crimson' : 'btn btn--arcane', isSiege ? '⚔️ НАЧАТЬ ОСАДУ' : '🌀 ВОЙТИ В РАЗЛОМ');
    startBtn.addEventListener('click', () => {
      toggleModal('modal-universal', false);
      GameEvents.emit('battle:start', { mode });
      switchScreen('battle');
    });
    body.append(split, startBtn);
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
    body.append(el('p', 'stat-card', `Базовый урон: ${rMeta.baseDmg} • ${t(unit.skillKey)}`), el('div', 'parchment-scroll-box', t(unit.loreKey)), upgBtn, eqBtn);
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



