/**
 * js/grid.js — Движок каменной рунической сетки 4×4 для «2048: Цитадель Тьмы».
 * Отвечает за свайпы, мышь, стрелки/WASD, слияния, Боевой клич, проверку тупика
 * и тактические приёмы (Отмена, Рокировка, Очищение и Казнь).
 */

import { GAME_CONFIG, RANKS } from './config.js';
import { getState, mutateState, GameEvents, incrementStat } from './state.js';
import { calculateUnitBaseDamage, triggerBattleCry, processEnemyTurn } from './battle.js';

/** Размеры рунического поля и порог распознавания свайпа */
const GRID_SIZE = GAME_CONFIG.gridSize || 4;
const SWIPE_THRESHOLD_PX = 28;
const MAX_RANK = 2048;

/** Внутреннее состояние ввода и блокировки на время анимаций */
const gridRuntime = {
  isInputLocked: false,
  unlockTimerId: null,
  pointerStart: null,
  isSwapMode: false,
  nextTileUid: 1
};

/**
 * Безопасная блокировка ввода на время анимаций с аварийным таймером (2.5 сек).
 */
export function setGridInputLocked(locked) {
  gridRuntime.isInputLocked = Boolean(locked);
  if (gridRuntime.unlockTimerId) {
    clearTimeout(gridRuntime.unlockTimerId);
    gridRuntime.unlockTimerId = null;
  }
  if (gridRuntime.isInputLocked) {
    gridRuntime.unlockTimerId = setTimeout(() => {
      gridRuntime.isInputLocked = false;
      gridRuntime.unlockTimerId = null;
    }, GAME_CONFIG.inputLockTimeoutMs || 2500);
  }
}

/**
 * Создаёт объект новой плитки бойца с актуальным уроном и экипированной карточкой.
 */
function createTileObject(rank, row, col, isSpawned = false) {
  const st = getState();
  const cardId = st.army?.equippedCards?.[rank] || `u${rank}_base`;
  const tile = {
    id: `tile_${Date.now()}_${gridRuntime.nextTileUid++}`,
    rank,
    row,
    col,
    cardId,
    currentDamage: rank,
    justMerged: false,
    justSpawned: isSpawned
  };
  const rankMeta = RANKS.find((r) => r.rank === rank);
  tile.currentDamage = calculateUnitBaseDamage(tile, st) || rankMeta?.baseDmg || rank;
  return tile;
}
/**
 * Инициализирует модуль сетки: вешает обработчики свайпов, клавиатуры, тактик и старта боя.
 */
export function initGrid() {
  const st = getState();
  if (!st.grid || !Array.isArray(st.grid.tiles) || st.grid.tiles.length === 0) {
    resetBoardForNewRun();
  }
  bindPointerAndKeyboard();
  bindTileSelection();
  GameEvents.on('grid:useTactic', ({ type }) => handleTacticAction(type));
  GameEvents.on('battle:start', () => resetBoardForNewRun());
  GameEvents.on('battle:waveResetBoard', () => resetBoardForNewRun());
}


/**
 * Запускает чистую сетку 4×4 для нового забега (2–3 стартовых бойца по уровню Плаца).
 */
export function resetBoardForNewRun() {
  const st = getState();
  const paradeLvl = st.buildings?.parade || 1;
  const startCount = paradeLvl >= 5 ? 3 : 2;

  mutateState((d) => {
    d.grid = {
      tiles: [],
      swapSourceId: null,
      history: null,
      nextSpawnRank: rollNextSpawnRank(d)
    };
  }, 'grid:updated');

  gridRuntime.isSwapMode = false;
  setGridInputLocked(false);

  for (let i = 0; i < startCount; i += 1) {
    spawnRandomTile(true);
  }
  mutateState((d) => {
    d.grid.nextSpawnRank = rollNextSpawnRank(d);
  }, 'grid:updated');
}

/**
 * Определяет ранг следующего бойца (2 или 4 с бонусом от уровня Тренировочного плаца).
 */
function rollNextSpawnRank(st) {
  const paradeLvl = st.buildings?.parade || 1;
  const rank4Chance = Math.min(0.45, 0.08 + (paradeLvl - 1) * 0.03);
  return Math.random() < rank4Chance ? 4 : 2;
}

/**
 * Спавнит одну плитку в случайную свободную клетку поля 4×4.
 */
export function spawnRandomTile(isInitial = false) {
  const st = getState();
  if (!st.grid) st.grid = { tiles: [], swapSourceId: null, history: null, nextSpawnRank: 2 };

  const occupied = new Set(st.grid.tiles.map((t) => `${t.row}:${t.col}`));
  const freeCells = [];

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (!occupied.has(`${r}:${c}`)) freeCells.push({ r, c });
    }
  }
  if (freeCells.length === 0) return null;

  const cell = freeCells[Math.floor(Math.random() * freeCells.length)];
  const rank = isInitial ? 2 : (st.grid.nextSpawnRank || 2);
  const newTile = createTileObject(rank, cell.r, cell.c, true);

  mutateState((d) => {
    d.grid.tiles.push(newTile);
    if (!isInitial) {
      d.grid.nextSpawnRank = rollNextSpawnRank(d);
    }
  }, 'grid:updated');

  return newTile;
}
/**
 * Привязывает управление свайпами/мышью на руническом поле и клавишами стрелок/WASD.
 */
function bindPointerAndKeyboard() {
  const boardEl = document.getElementById('grid-wrapper') || document.getElementById('grid-tiles-layer');
  if (boardEl) {
    boardEl.addEventListener('pointerdown', (e) => {
      if (gridRuntime.isInputLocked) return;
      gridRuntime.pointerStart = { x: e.clientX, y: e.clientY };
    });

    boardEl.addEventListener('pointerup', (e) => {
      if (!gridRuntime.pointerStart || gridRuntime.isInputLocked) return;
      const dx = e.clientX - gridRuntime.pointerStart.x;
      const dy = e.clientY - gridRuntime.pointerStart.y;
      gridRuntime.pointerStart = null;

      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD_PX) return;
      const dir = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'right' : 'left')
        : (dy > 0 ? 'down' : 'up');
      performSwipe(dir);
    });
  }

  window.addEventListener('keydown', (e) => {
    const battleScreen = document.getElementById('screen-battle');
    if (!battleScreen || !battleScreen.classList.contains('is-active')) return;
    if (gridRuntime.isInputLocked) return;

    const keyMap = {
      ArrowUp: 'up', KeyW: 'up',
      ArrowDown: 'down', KeyS: 'down',
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right'
    };
    const dir = keyMap[e.code];
    if (dir) {
      e.preventDefault();
      performSwipe(dir);
    }
  });
}

/**
 * Обрабатывает клик по плитке на доске (для тактического приёма «Рокировка»).
 */
function bindTileSelection() {
  const layer = document.getElementById('grid-tiles-layer');
  if (!layer) return;

  layer.addEventListener('click', (e) => {
    if (!gridRuntime.isSwapMode || gridRuntime.isInputLocked) return;
    const tileNode = e.target.closest('.unit-tile');
    if (!tileNode) return;

    const st = getState();
    const clickedId = tileNode.dataset.tileId;
    const firstId = st.grid?.swapSourceId;

    if (!firstId) {
      mutateState((d) => { d.grid.swapSourceId = clickedId; }, 'grid:updated');
      return;
    }
    if (firstId === clickedId) {
      gridRuntime.isSwapMode = false;
      mutateState((d) => { d.grid.swapSourceId = null; }, 'grid:updated');
      return;
    }
    executeTileSwap(firstId, clickedId);
  });
}

/**
 * Выполняет сдвиг и слияние плиток на поле 4×4 в указанном направлении.
 */
export function performSwipe(direction) {
  if (gridRuntime.isInputLocked || gridRuntime.isSwapMode) return;
  const st = getState();
  const tiles = st.grid?.tiles || [];
  const prevSnapshot = saveUndoSnapshot(st);

  tiles.forEach((t) => {
    t.justMerged = false;
    t.justSpawned = false;
  });

  let dr = 0;
  let dc = 0;
  if (direction === 'up') dr = -1;
  else if (direction === 'down') dr = 1;
  else if (direction === 'left') dc = -1;
  else if (direction === 'right') dc = 1;
  else return;

  const board = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  tiles.forEach((t) => { board[t.row][t.col] = t; });

  let moved = false;
  let mergeCount = 0;
  let highestCreated = 0;
  const createdElites = [];

  for (let i = 0; i < GRID_SIZE; i += 1) {
    const r = dr === 1 ? GRID_SIZE - 1 - i : i;
    for (let j = 0; j < GRID_SIZE; j += 1) {
      const c = dc === 1 ? GRID_SIZE - 1 - j : j;
      const tile = board[r][c];
      if (!tile) continue;

      let nr = r;
      let nc = c;
      while (true) {
        const tr = nr + dr;
        const tc = nc + dc;
        if (tr < 0 || tr >= GRID_SIZE || tc < 0 || tc >= GRID_SIZE) break;
        const target = board[tr][tc];
        if (!target) {
          nr = tr;
          nc = tc;
        } else if (target.rank === tile.rank && !target.justMerged && tile.rank < MAX_RANK) {
          board[r][c] = null;
          const nextRank = tile.rank * 2;
          const upgraded = createTileObject(nextRank, tr, tc, false);
          upgraded.justMerged = true;
          board[tr][tc] = upgraded;
          createdElites.push(upgraded);
          mergeCount += 1;
          highestCreated = Math.max(highestCreated, nextRank);
          moved = true;
          break;
        } else {
          break;
        }
      }

      if (board[r][c] === tile && (nr !== r || nc !== c)) {
        board[r][c] = null;
        tile.row = nr;
        tile.col = nc;
        board[nr][nc] = tile;
        moved = true;
      }
    }
  }

  if (!moved) return;

  const nextTiles = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c]) nextTiles.push(board[r][c]);
    }
  }

  mutateState((d) => {
    d.grid.tiles = nextTiles;
    d.grid.history = prevSnapshot;
    if (mergeCount >= 2 && d.battle) {
      d.battle.hasInspiration = true;
    }
    if (mergeCount > 0 && d.battle) {
      const ragePerMerge = d.commanders?.activeId === 'malakor' ? 12 : 6;
      d.battle.rage = Math.min(100, (d.battle.rage || 0) + mergeCount * ragePerMerge);
    }
  }, 'grid:updated');

  if (mergeCount > 0) {
    incrementStat('totalMerges', mergeCount, 'add');
    if (highestCreated > 0) incrementStat('maxRank', highestCreated, 'max');
  }
  createdElites.forEach((elite) => triggerBattleCry(elite, getState()));

  spawnRandomTile(false);
  processEnemyTurn(getState(), mergeCount >= 3);

  GameEvents.emit('grid:updated');
  GameEvents.emit('battle:updated');

  if (!hasAvailableMoves()) {
    GameEvents.emit('grid:deadlock');
  }
}
/**
 * Проверяет, остались ли на поле 4×4 свободные клетки или возможные слияния.
 */
export function hasAvailableMoves() {
  const tiles = getState().grid?.tiles || [];
  if (tiles.length < GRID_SIZE * GRID_SIZE) return true;

  const map = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0));
  tiles.forEach((t) => { map[t.row][t.col] = t.rank; });

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const rank = map[r][c];
      if (rank >= MAX_RANK) continue;
      if (r + 1 < GRID_SIZE && map[r + 1][c] === rank) return true;
      if (c + 1 < GRID_SIZE && map[r][c + 1] === rank) return true;
    }
  }
  return false;
}

/** Сохраняет копию состояния сетки и таймера босса перед ходом */
function saveUndoSnapshot(st) {
  return {
    tiles: (st.grid?.tiles || []).map((t) => ({ ...t })),
    bossCountdown: st.battle?.bossCountdown ?? null
  };
}

/** Диспетчер тактических приёмов под полем 4×4 */
function handleTacticAction(type) {
  if (gridRuntime.isInputLocked) return;
  const st = getState();
  if ((st.resources?.scrolls || 0) <= 0) return;

  if (type === 'undo') applyUndoTactic();
  else if (type === 'swap') toggleSwapTactic();
  else if (type === 'purge') applyPurgeTactic();
}

/** Тактика «Отмена»: откат свайпа + возврат 1 хода таймера Босса */
function applyUndoTactic() {
  const st = getState();
  const snap = st.grid?.history;
  if (!snap || (st.resources?.scrolls || 0) <= 0) return;

  mutateState((d) => {
    d.resources.scrolls -= 1;
    d.grid.tiles = snap.tiles.map((t) => ({ ...t, justMerged: false, justSpawned: false }));
    d.grid.history = null;
    if (d.battle && snap.bossCountdown !== null) {
      d.battle.bossCountdown = snap.bossCountdown;
    }
  }, 'grid:updated');

  GameEvents.emit('resources:updated');
  GameEvents.emit('battle:updated');
}

/** Тактика «Рокировка»: включает выбор 2 плиток для обмена местами */
function toggleSwapTactic() {
  const tiles = getState().grid?.tiles || [];
  if (tiles.length < 2) return;
  gridRuntime.isSwapMode = !gridRuntime.isSwapMode;
  mutateState((d) => { d.grid.swapSourceId = null; }, 'grid:updated');
}

/** Завершает обмен двух выбранных плиток и списывает 1 свиток */
function executeTileSwap(firstId, secondId) {
  const st = getState();
  const tiles = st.grid?.tiles || [];
  const a = tiles.find((t) => t.id === firstId);
  const b = tiles.find((t) => t.id === secondId);
  gridRuntime.isSwapMode = false;

  if (!a || !b || (st.resources?.scrolls || 0) <= 0) {
    mutateState((d) => { d.grid.swapSourceId = null; }, 'grid:updated');
    return;
  }

  mutateState((d) => {
    d.resources.scrolls -= 1;
    d.grid.swapSourceId = null;
    const tileA = d.grid.tiles.find((t) => t.id === firstId);
    const tileB = d.grid.tiles.find((t) => t.id === secondId);
    if (tileA && tileB) {
      [tileA.row, tileB.row] = [tileB.row, tileA.row];
      [tileA.col, tileB.col] = [tileB.col, tileA.col];
    }
  }, 'grid:updated');

  GameEvents.emit('resources:updated');
}

/** Тактика «Очищение и Казнь»: удаляет самую слабую плитку и снимает дебаффы */
function applyPurgeTactic() {
  const st = getState();
  const tiles = st.grid?.tiles || [];
  if (tiles.length === 0 || (st.resources?.scrolls || 0) <= 0) return;

  const weakest = [...tiles].sort((a, b) => a.rank - b.rank)[0];
  mutateState((d) => {
    d.resources.scrolls -= 1;
    d.grid.tiles = d.grid.tiles.filter((t) => t.id !== weakest.id);
    if (d.battle) {
      d.battle.debuffs = [];
      const maxHp = d.battle.heroMaxHp || 120;
      d.battle.heroHp = Math.min(maxHp, (d.battle.heroHp || maxHp) + Math.round(maxHp * 0.1));
    }
  }, 'grid:updated');

  GameEvents.emit('resources:updated');
  GameEvents.emit('battle:updated');
}
