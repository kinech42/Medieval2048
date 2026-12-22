/**
 * js/grid.js — Движок каменной рунической сетки 4×4 для «2048: Цитадель Тьмы».
 * Отвечает за свайпы, мышь, стрелки/WASD, слияния, Боевой клич, проверку тупика
 * и тактические приёмы (Отмена, Рокировка, Очищение и Казнь).
 */

import { RANKS_CONFIG, BUILDINGS_CONFIG } from './config.js';
import { GameState, GameEvents, StateMutators } from './state.js';
import { calculateUnitBaseDamage, triggerBattleCry, processEnemyTurn } from './battle.js';

/** Размеры рунического поля и порог распознавания свайпа */
const GRID_SIZE = 4;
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
 * @param {boolean} locked - Заблокировать или разблокировать управление сеткой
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
    }, 2500);
  }
}

/**
 * Создаёт объект новой плитки бойца с актуальным уроном и экипированной карточкой.
 * @param {number} rank - Ранг плитки (2..2048)
 * @param {number} row - Индекс строки (0..3)
 * @param {number} col - Индекс столбца (0..3)
 * @param {boolean} isSpawned - Флаг анимации появления
 * @returns {Object} Объект плитки для GameState.grid.tiles
 */
function createTileObject(rank, row, col, isSpawned = false) {
  const cardId = GameState.barracks?.equippedByRank?.[rank] || `default_${rank}`;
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
  tile.currentDamage = calculateUnitBaseDamage(tile, GameState) || rank;
  return tile;
}
/**
 * Инициализирует модуль сетки: вешает обработчики свайпов, клавиатуры и тактик.
 */
export function initGrid() {
  bindPointerAndKeyboard();
  bindTileSelection();
  GameEvents.on('grid:useTactic', ({ type }) => handleTacticAction(type));
}

/**
 * Запускает чистую сетку 4×4 для нового забега (2–3 стартовых бойца по уровню Плаца).
 */
export function resetBoardForNewRun() {
  const groundLvl = GameState.citadel?.buildings?.training_ground || 1;
  const startCount = groundLvl >= 5 ? 3 : 2;

  GameState.grid = {
    tiles: [],
    swapSourceId: null,
    history: null
  };
  gridRuntime.isSwapMode = false;
  setGridInputLocked(false);

  if (GameState.battle) {
    GameState.battle.nextSpawnRank = rollNextSpawnRank();
  }

  for (let i = 0; i < startCount; i += 1) {
    spawnRandomTile(true);
  }
  if (GameState.battle) {
    GameState.battle.nextSpawnRank = rollNextSpawnRank();
  }
  GameEvents.emit('grid:updated');
}

/**
 * Определяет ранг следующего бойца (2 или 4 с бонусом от уровня Тренировочного плаца).
 * @returns {number} 2 или 4
 */
function rollNextSpawnRank() {
  const groundLvl = GameState.citadel?.buildings?.training_ground || 1;
  const rank4Chance = Math.min(0.45, 0.1 + (groundLvl - 1) * 0.035);
  return Math.random() < rank4Chance ? 4 : 2;
}

/**
 * Спавнит одну плитку в случайную свободную клетку поля 4×4.
 * @param {boolean} isInitial - Стартовый спавн без расхода превью
 * @returns {Object|null} Созданная плитка или null, если поле заполнено
 */
export function spawnRandomTile(isInitial = false) {
  const occupied = new Set(GameState.grid.tiles.map((t) => `${t.row}:${t.col}`));
  const freeCells = [];

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (!occupied.has(`${r}:${c}`)) freeCells.push({ r, c });
    }
  }
  if (freeCells.length === 0) return null;

  const cell = freeCells[Math.floor(Math.random() * freeCells.length)];
  const rank = isInitial ? 2 : (GameState.battle?.nextSpawnRank || 2);
  const newTile = createTileObject(rank, cell.r, cell.c, true);

  GameState.grid.tiles.push(newTile);
  if (!isInitial && GameState.battle) {
    GameState.battle.nextSpawnRank = rollNextSpawnRank();
  }
  return newTile;
}
/**
 * Привязывает управление свайпами/мышью на руническом поле и клавишами стрелок/WASD.
 */
function bindPointerAndKeyboard() {
  const boardEl = document.getElementById('grid-tiles-layer') || document.getElementById('battle-board');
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
    const tileNode = e.target.closest('.grid-tile');
    if (!tileNode) return;

    const clickedId = tileNode.dataset.tileId;
    const firstId = GameState.grid.swapSourceId;

    if (!firstId) {
      GameState.grid.swapSourceId = clickedId;
      GameEvents.emit('grid:updated');
      return;
    }
    if (firstId === clickedId) {
      GameState.grid.swapSourceId = null;
      gridRuntime.isSwapMode = false;
      GameEvents.emit('grid:updated');
      return;
    }
    executeTileSwap(firstId, clickedId);
  });
}

/**
 * Выполняет сдвиг и слияние плиток на поле 4×4 в указанном направлении.
 * @param {'up'|'down'|'left'|'right'} direction - Направление свайпа
 */
export function performSwipe(direction) {
  if (gridRuntime.isInputLocked || gridRuntime.isSwapMode) return;
  const tiles = GameState.grid?.tiles || [];
  const prevSnapshot = saveUndoSnapshot();

  // Сбрасываем флаги анимаций прошлого хода
  tiles.forEach((t) => {
    t.justMerged = false;
    t.justSpawned = false;
  });

   const vector = {
    up: Array.of(-1, 0),
    down: Array.of(1, 0),
    left: Array.of(0, -1),
    right: Array.of(0, 1)
  }[direction];
  if (!vector) return;

  const rows = vector[0] === 1 ? Array.of(3, 2, 1, 0) : Array.of(0, 1, 2, 3);
  const cols = vector[1] === 1 ? Array.of(3, 2, 1, 0) : Array.of(0, 1, 2, 3);

  const board = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  tiles.forEach((t) => { board[t.row][t.col] = t; });

  let moved = false;
  let mergeCount = 0;
  const createdElites = [];

  for (const r of rows) {
    for (const c of cols) {
      const tile = board[r][c];
      if (!tile) continue;

      let nr = r;
      let nc = c;
      while (true) {
        const tr = nr + vector[0];
        const tc = nc + vector[1];
        if (tr < 0 || tr >= GRID_SIZE || tc < 0 || tc >= GRID_SIZE) break;
        const target = board[tr][tc];
        if (!target) {
          nr = tr;
          nc = tc;
        } else if (target.rank === tile.rank && !target.justMerged && tile.rank < MAX_RANK) {
          // Слияние двух одинаковых бойцов в следующий ранг
          board[r][c] = null;
          const nextRank = tile.rank * 2;
          const upgraded = createTileObject(nextRank, tr, tc, false);
          upgraded.justMerged = true;
          board[tr][tc] = upgraded;
          createdElites.push(upgraded);
          mergeCount += 1;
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

  // Собираем обновлённый список плиток и сохраняем снимок для «Отмены»
  const nextTiles = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c]) nextTiles.push(board[r][c]);
    }
  }
  GameState.grid.tiles = nextTiles;
  GameState.grid.history = prevSnapshot;

  // Эффекты слияний: Вдохновение (2+ пары), Ярость и Боевой клич
  if (mergeCount >= 2 && GameState.run) {
    GameState.run.hasInspiration = true;
    GameEvents.emit('ui:toast', { textKey: 'toast_inspiration_active' });
  }
  if (mergeCount > 0) {
    StateMutators?.addBattleRage?.(mergeCount * (GameState.battle?.leaderId === 'malakor' ? 12 : 6));
    StateMutators?.recordMerges?.(mergeCount);
  }
  createdElites.forEach((elite) => triggerBattleCry(elite, GameState));

  // Спавн нового бойца, тик таймера Босса (пропуск при 3+ слияниях) и проверка тупика
  spawnRandomTile(false);
  processEnemyTurn(GameState, mergeCount >= 3);

  GameEvents.emit('grid:updated');
  GameEvents.emit('battle:updated');

  if (!hasAvailableMoves()) {
    GameEvents.emit('grid:deadlock');
  }
}

/**
 * Проверяет, остались ли на поле 4×4 свободные клетки или возможные слияния.
 * @returns {boolean} true, если игрок может сделать хотя бы один ход
 */
export function hasAvailableMoves() {
  const tiles = GameState.grid?.tiles || [];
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
function saveUndoSnapshot() {
  return {
    tiles: (GameState.grid?.tiles || []).map((t) => ({ ...t })),
    bossSwipesLeft: GameState.battle?.bossSwipesLeft ?? null
  };
}

/** Диспетчер тактических приёмов под полем 4×4 */
function handleTacticAction(type) {
  if (gridRuntime.isInputLocked) return;
  const scrolls = GameState.resources?.scrolls || 0;
  if (scrolls <= 0) {
    GameEvents.emit('ui:toast', { textKey: 'toast_no_scrolls' });
    return;
  }

  if (type === 'undo') applyUndoTactic();
  else if (type === 'swap') toggleSwapTactic();
  else if (type === 'cleanse') applyCleanseTactic();
}

/** Тактика «Отмена»: откат свайпа + возврат 1 хода таймера Босса */
function applyUndoTactic() {
  const snap = GameState.grid?.history;
  if (!snap) {
    GameEvents.emit('ui:toast', { textKey: 'toast_nothing_to_undo' });
    return;
  }
  if (!StateMutators?.spendScroll?.(1)) return;

  GameState.grid.tiles = snap.tiles.map((t) => ({ ...t, justMerged: false, justSpawned: false }));
  GameState.grid.history = null;
  if (GameState.battle && snap.bossSwipesLeft !== null) {
    GameState.battle.bossSwipesLeft = snap.bossSwipesLeft;
  }
  GameEvents.emit('grid:updated');
  GameEvents.emit('battle:updated');
}

/** Тактика «Рокировка»: включает выбор 2 плиток для обмена местами */
function toggleSwapTactic() {
  if ((GameState.grid?.tiles?.length || 0) < 2) return;
  gridRuntime.isSwapMode = !gridRuntime.isSwapMode;
  GameState.grid.swapSourceId = null;
  GameEvents.emit('grid:updated');
  if (gridRuntime.isSwapMode) {
    GameEvents.emit('ui:toast', { textKey: 'toast_select_two_tiles' });
  }
}

/** Завершает обмен двух выбранных плиток и списывает 1 свиток */
function executeTileSwap(firstId, secondId) {
  const tiles = GameState.grid?.tiles || [];
  const a = tiles.find((t) => t.id === firstId);
  const b = tiles.find((t) => t.id === secondId);
  gridRuntime.isSwapMode = false;
  GameState.grid.swapSourceId = null;

  if (!a || !b || !StateMutators?.spendScroll?.(1)) {
    GameEvents.emit('grid:updated');
    return;
  }
  [a.row, b.row] = [b.row, a.row];
  [a.col, b.col] = [b.col, a.col];
  GameEvents.emit('grid:updated');
}

/** Тактика «Очищение и Казнь»: удаляет самую слабую плитку и снимает дебаффы */
function applyCleanseTactic() {
  const tiles = GameState.grid?.tiles || [];
  if (tiles.length === 0 || !StateMutators?.spendScroll?.(1)) return;

  const weakest = [...tiles].sort((a, b) => a.rank - b.rank)[0];
  GameState.grid.tiles = tiles.filter((t) => t.id !== weakest.id);
  StateMutators?.cleanseAndHeal?.(0.1);
  GameEvents.emit('grid:updated');
  GameEvents.emit('battle:updated');
}
