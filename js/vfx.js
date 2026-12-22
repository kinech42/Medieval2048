/**
 * Модуль визуальных эффектов (VFX) и частиц на базе Canvas 2D
 * Использует объектные пулы без аллокаций в кадре (до 250 частиц)
 */
import { GameEvents } from './state.js';

// Максимальная вместимость пулов для стабильных 60 FPS
const MAX_PARTICLES = 250;
const MAX_TEXTS = 40;
const MAX_SHOCKWAVES = 16;

// Палитры цветов в готическом стиле Цитадели Тьмы
const VFX_PALETTE = Object.freeze({
    merge: ['#f59e0b', '#fbbf24', '#fef08a'],
    inspire: ['#a855f7', '#d946ef', '#f3e8ff'],
    warcry: ['#ef4444', '#f97316', '#fde047'],
    hit: ['#e2e8f0', '#94a3b8', '#f8fafc'],
    crit: ['#dc2626', '#f59e0b', '#fef08a'],
    heal: ['#10b981', '#34d399', '#a7f3d0'],
    shield: ['#3b82f6', '#60a5fa', '#dbeafe'],
    void: ['#7e22ce', '#9333ea', '#c084fc'],
    gold: ['#eab308', '#facc15', '#fef9c3']
});

// Предварительно выделенные пулы объектов
const particlePool = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0,
    size: 3, alpha: 1, life: 0, maxLife: 1,
    color: '#ffffff', gravity: 0, drag: 0.96, shape: 'circle'
}));

const textPool = Array.from({ length: MAX_TEXTS }, () => ({
    active: false, x: 0, y: 0, vy: -45,
    text: '', color: '#ffffff', scale: 1,
    alpha: 1, life: 0, maxLife: 0.9, isCrit: false
}));

const wavePool = Array.from({ length: MAX_SHOCKWAVES }, () => ({
    active: false, x: 0, y: 0, radius: 10, maxRadius: 120,
    alpha: 1, life: 0, maxLife: 0.45, color: '#f59e0b', lineWidth: 4
}));

// Состояние рендера VFX
let canvas = null;
let ctx = null;
let viewWidth = 0;
let viewHeight = 0;
let hasActiveVfx = false;
let shakeTime = 0;
let shakeIntensity = 0;
/**
 * Инициализирует Canvas-слой для визуальных эффектов
 * @param {string} canvasId - ID элемента canvas в DOM
 */
export function initVFX(canvasId = 'vfx-canvas') {
    canvas = document.getElementById(canvasId);
    if (!canvas) return;
    ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    resizeVFX();
    window.addEventListener('resize', resizeVFX, { passive: true });
    bindGameEvents();
}

/**
 * Подстраивает разрешение холста под экран с ограничением DPR <= 2
 */
export function resizeVFX() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.parentElement
        ? canvas.parentElement.getBoundingClientRect()
        : { width: window.innerWidth, height: window.innerHeight };

    viewWidth = Math.max(1, Math.floor(rect.width));
    viewHeight = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(viewWidth * dpr);
    canvas.height = Math.floor(viewHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/**
 * Запускает лёгкую тряску экрана при мощных ударах и ультимейтах
 * @param {number} intensity - амплитуда в пикселях
 * @param {number} duration - длительность в секундах
 */
export function triggerScreenShake(intensity = 6, duration = 0.25) {
    shakeIntensity = Math.max(shakeIntensity, intensity);
    shakeTime = Math.max(shakeTime, duration);
    hasActiveVfx = true;
}

/**
 * Выделяет одну частицу из пула без создания новых объектов
 */
function acquireParticle(x, y, vx, vy, color, size, maxLife, gravity = 0, shape = 'circle') {
    for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particlePool[i];
        if (!p.active) {
            p.active = true;
            p.x = x;
            p.y = y;
            p.vx = vx;
            p.vy = vy;
            p.color = color;
            p.size = size;
            p.alpha = 1;
            p.life = 0;
            p.maxLife = maxLife;
            p.gravity = gravity;
            p.drag = 0.95;
            p.shape = shape;
            hasActiveVfx = true;
            return;
        }
    }
}

/**
 * Запускает расходящуюся руническую ударную волну из пула
 */
export function spawnShockwave(x, y, color = '#f59e0b', maxRadius = 110, lineWidth = 4) {
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
        const w = wavePool[i];
        if (!w.active) {
            w.active = true;
            w.x = x;
            w.y = y;
            w.radius = 8;
            w.maxRadius = maxRadius;
            w.alpha = 0.95;
            w.life = 0;
            w.maxLife = 0.42;
            w.color = color;
            w.lineWidth = lineWidth;
            hasActiveVfx = true;
            return;
        }
    }
}
/**
 * Создаёт всплеск искр или осколков в заданной точке
 * @param {number} x - координата X на холсте
 * @param {number} y - координата Y на холсте
 * @param {string} theme - ключ палитры из VFX_PALETTE
 * @param {number} count - количество частиц
 * @param {number} speed - базовая скорость разлёта
 */
export function spawnBurst(x, y, theme = 'merge', count = 18, speed = 150) {
    const colors = VFX_PALETTE[theme] || VFX_PALETTE.merge;
    const safeCount = Math.min(count, 48);

    for (let i = 0; i < safeCount; i++) {
        const angle = (Math.PI * 2 * i) / safeCount + (Math.random() - 0.5) * 0.4;
        const vel = speed * (0.45 + Math.random() * 0.75);
        const vx = Math.cos(angle) * vel;
        const vy = Math.sin(angle) * vel - 20;
        const color = colors[i % colors.length];
        const size = 2.2 + Math.random() * 3.2;
        const life = 0.35 + Math.random() * 0.4;
        const shape = i % 3 === 0 ? 'diamond' : 'circle';
        acquireParticle(x, y, vx, vy, color, size, life, 140, shape);
    }
}

/**
 * Показывает всплывающий текст (урон, крит, лечение, бонус)
 */
export function spawnFloatingText(x, y, text, color = '#ffffff', isCrit = false) {
    for (let i = 0; i < MAX_TEXTS; i++) {
        const t = textPool[i];
        if (!t.active) {
            t.active = true;
            t.x = x + (Math.random() - 0.5) * 16;
            t.y = y;
            t.vy = isCrit ? -68 : -48;
            t.text = String(text);
            t.color = color;
            t.scale = isCrit ? 1.35 : 1.0;
            t.alpha = 1;
            t.life = 0;
            t.maxLife = isCrit ? 1.05 : 0.85;
            t.isCrit = isCrit;
            hasActiveVfx = true;
            return;
        }
    }
}

/**
 * Возвращает центр клетки сетки 4x4 в координатах VFX-холста
 */
function getCellScreenPos(row, col) {
    if (!canvas) return { x: viewWidth * 0.35, y: viewHeight * 0.55 };
    const board = document.getElementById('grid-board') || document.querySelector('.grid-cells');
    if (!board) return { x: viewWidth * 0.35, y: viewHeight * 0.55 };

    const cRect = canvas.getBoundingClientRect();
    const bRect = board.getBoundingClientRect();
    const cellW = bRect.width / 4;
    const cellH = bRect.height / 4;

    return {
        x: (bRect.left - cRect.left) + cellW * (col + 0.5),
        y: (bRect.top - cRect.top) + cellH * (row + 0.5)
    };
}

/**
 * Возвращает центр вражеского отряда/босса или полководца для эффектов боя
 */
function getTargetScreenPos(targetSelector) {
    if (!canvas) return { x: viewWidth * 0.72, y: viewHeight * 0.38 };
    const el = document.querySelector(targetSelector);
    if (!el) return { x: viewWidth * 0.72, y: viewHeight * 0.38 };

    const cRect = canvas.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    return {
        x: (eRect.left - cRect.left) + eRect.width * 0.5,
        y: (eRect.top - cRect.top) + eRect.height * 0.5
    };
}

/**
 * Подписывается на игровые события для запуска визуальных эффектов
 */
function bindGameEvents() {
    // Слияние двух бойцов на сетке 4x4
    GameEvents.on('tile:merged', ({ row, col, rank }) => {
        const pos = getCellScreenPos(row, col);
        const isHigh = rank >= 64;
        spawnBurst(pos.x, pos.y, isHigh ? 'warcry' : 'merge', isHigh ? 24 : 14, isHigh ? 175 : 130);
        if (rank >= 32) {
            spawnShockwave(pos.x, pos.y, isHigh ? '#f97316' : '#fbbf24', isHigh ? 115 : 85, 3);
        }
    });

    // Мульти-слияние: бафф Вдохновения
    GameEvents.on('grid:inspire', ({ row, col }) => {
        const pos = getCellScreenPos(row ?? 1.5, col ?? 1.5);
        spawnBurst(pos.x, pos.y, 'inspire', 22, 160);
        spawnFloatingText(pos.x, pos.y - 14, '+15% ATK', '#d946ef', false);
    });

    // Боевой клич при создании элитного бойца (128+)
    GameEvents.on('grid:warcry', ({ row, col, damage }) => {
        const from = getCellScreenPos(row, col);
        const to = getTargetScreenPos('#enemy-unit-card, .enemy-arena');
        spawnShockwave(from.x, from.y, '#ef4444', 140, 4);
        spawnBurst(to.x, to.y, 'warcry', 28, 200);
        triggerScreenShake(7, 0.25);
        if (damage > 0) {
            spawnFloatingText(to.x, to.y - 20, `-${Math.round(damage)}`, '#f97316', true);
        }
    });

    // Нанесение урона врагу во время фазы атаки
    GameEvents.on('battle:damage', ({ amount, isCrit, isOverkill }) => {
        const pos = getTargetScreenPos('#enemy-unit-card, .enemy-arena');
        const theme = isCrit ? 'crit' : 'hit';
        const color = isOverkill ? '#c084fc' : (isCrit ? '#f59e0b' : '#f8fafc');
        spawnBurst(pos.x, pos.y, theme, isCrit ? 22 : 12, isCrit ? 190 : 125);
        spawnFloatingText(pos.x, pos.y - 16, `-${Math.round(amount)}`, color, isCrit);
        if (isCrit) triggerScreenShake(5, 0.18);
    });

    // Урон по Полководцу игрока
    GameEvents.on('battle:playerHit', ({ amount }) => {
        const pos = getTargetScreenPos('#commander-panel, .commander-card');
        spawnBurst(pos.x, pos.y, 'crit', 20, 160);
        spawnFloatingText(pos.x, pos.y - 12, `-${Math.round(amount)} HP`, '#ef4444', true);
        triggerScreenShake(8, 0.3);
    });

    // Лечение или щит Полководца
    GameEvents.on('battle:heal', ({ amount, isShield }) => {
        const pos = getTargetScreenPos('#commander-panel, .commander-card');
        spawnBurst(pos.x, pos.y, isShield ? 'shield' : 'heal', 16, 130);
        const prefix = isShield ? '+' : '+';
        const suffix = isShield ? ' SHIELD' : ' HP';
        spawnFloatingText(pos.x, pos.y - 14, `${prefix}${Math.round(amount)}${suffix}`, isShield ? '#60a5fa' : '#34d399', false);
    });

    // Активация Ультимейта Полководца
    GameEvents.on('commander:ultimate', () => {
        const pos = getTargetScreenPos('#enemy-unit-card, .enemy-arena');
        spawnShockwave(pos.x, pos.y, '#a855f7', 175, 5);
        spawnBurst(pos.x, pos.y, 'void', 36, 230);
        triggerScreenShake(10, 0.35);
    });
}

/**
 * Обновляет и отрисовывает все активные эффекты за один проход
 * Вызывается из главного цикла requestAnimationFrame
 * @param {number} rawDt - дельта времени в секундах
 */
export function updateAndRenderVFX(rawDt) {
    if (!ctx || !canvas) return;
    const dt = Math.min(rawDt || 0.016, 0.1);

    if (!hasActiveVfx && shakeTime <= 0) return;

    ctx.clearRect(0, 0, viewWidth, viewHeight);
    ctx.save();

    // Применяем тряску холста, если активна
    if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        const mag = shakeIntensity * (shakeTime / 0.3);
        const ox = (Math.random() - 0.5) * 2 * mag;
        const oy = (Math.random() - 0.5) * 2 * mag;
        ctx.translate(ox, oy);
        if (shakeTime === 0) shakeIntensity = 0;
    }

    let stillActive = shakeTime > 0;

    // 1. Отрисовка ударных волн
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
        const w = wavePool[i];
        if (!w.active) continue;
        w.life += dt;
        if (w.life >= w.maxLife) {
            w.active = false;
            continue;
        }
        stillActive = true;
        const t = w.life / w.maxLife;
        const curRadius = w.radius + (w.maxRadius - w.radius) * (1 - Math.pow(1 - t, 3));
        ctx.globalAlpha = (1 - t) * w.alpha;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = Math.max(1, w.lineWidth * (1 - t));
        ctx.beginPath();
        ctx.arc(w.x, w.y, curRadius, 0, Math.PI * 2);
        ctx.stroke();
    }

    // 2. Отрисовка частиц из пула
    for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particlePool[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
            p.active = false;
            continue;
        }
        stillActive = true;
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha = 1 - (p.life / p.maxLife);

        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        if (p.shape === 'diamond') {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - p.size);
            ctx.lineTo(p.x + p.size, p.y);
            ctx.lineTo(p.x, p.y + p.size);
            ctx.lineTo(p.x - p.size, p.y);
            ctx.closePath();
            ctx.fill();
        } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // 3. Отрисовка всплывающих цифр урона и баффов
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < MAX_TEXTS; i++) {
        const t = textPool[i];
        if (!t.active) continue;
        t.life += dt;
        if (t.life >= t.maxLife) {
            t.active = false;
            continue;
        }
        stillActive = true;
        t.y += t.vy * dt;
        t.vy *= 0.94;
        const progress = t.life / t.maxLife;
        t.alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;

        const fontSize = Math.round((t.isCrit ? 22 : 16) * t.scale);
        ctx.globalAlpha = Math.max(0, t.alpha);
        ctx.font = `800 ${fontSize}px Cinzel, Georgia, serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(10, 10, 14, 0.9)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
    }

    ctx.restore();
    hasActiveVfx = stillActive;
}

/**
 * Мгновенно очищает все активные частицы и холст (при выходе из боя)
 */
export function clearVFX() {
    for (let i = 0; i < MAX_PARTICLES; i++) particlePool[i].active = false;
    for (let i = 0; i < MAX_TEXTS; i++) textPool[i].active = false;
    for (let i = 0; i < MAX_SHOCKWAVES; i++) wavePool[i].active = false;
    shakeTime = 0;
    shakeIntensity = 0;
    hasActiveVfx = false;
    if (ctx) ctx.clearRect(0, 0, viewWidth, viewHeight);
}
