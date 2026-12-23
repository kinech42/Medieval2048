/**
 * Модуль визуальных эффектов (VFX) и живой атмосферы на базе Canvas 2D
 * Использует единый пул до 250 частиц без аллокаций в кадре
 */
import { GameEvents } from './state.js';

// Вместимость пулов: 185 боевых частиц + 65 атмосферных = 250 всего
const MAX_COMBAT_PARTICLES = 185;
const MAX_AMBIENT_PARTICLES = 65;
const MAX_PARTICLES = MAX_COMBAT_PARTICLES + MAX_AMBIENT_PARTICLES;
const MAX_TEXTS = 40;
const MAX_SHOCKWAVES = 16;

// Палитры цветов для боевых вспышек и слияний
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

// Пресеты живой атмосферы для Цитадели и 6 Глав Кампании
const AMBIENT_PRESETS = Object.freeze({
    embers: { count: 42, colors: ['#f97316', '#fbbf24', '#ef4444'], vx: [-14, 18], vy: [-48, -18], size: [1.5, 3.2], sway: 22, shape: 'circle', alpha: 0.78 },
   ash: { count: 48, colors: ['#9ca3af', '#d1d5db', '#f97316'], vx: [-24, 12], vy: new Array(14, 36), size: new Array(1.8, 3.6), sway: 28, shape: 'diamond', alpha: 0.65 },
    souls: { count: 34, colors: ['#2dd4bf', '#38bdf8', '#a855f7'], vx: [-12, 12], vy: [-32, -10], size: [2.2, 4.4], sway: 32, shape: 'circle', alpha: 0.68 },
     frost: { count: 55, colors: ['#e0f2fe', '#7dd3fc', '#bae6fd'], vx: [-34, -8], vy: new Array(22, 52), size: new Array(1.6, 3.8), sway: 30, shape: 'diamond', alpha: 0.8 },
    spores: { count: 44, colors: ['#84cc16', '#4ade80', '#eab308'], vx: [-15, 15], vy: [-16, 14], size: [1.8, 3.5], sway: 26, shape: 'circle', alpha: 0.65 },
    void: { count: 46, colors: ['#a855f7', '#ec4899', '#6366f1'], vx: [-22, 22], vy: [-38, 28], size: [1.6, 3.8], sway: 35, shape: 'diamond', alpha: 0.78 },
    usurper: { count: 52, colors: ['#dc2626', '#f59e0b', '#9333ea'], vx: [-26, 26], vy: [-52, -16], size: [1.8, 4.0], sway: 30, shape: 'diamond', alpha: 0.82 },
    dust: { count: 30, colors: ['#d6d3d1', '#a8a29e', '#fde68a'], vx: [-10, 10], vy: [-8, 12], size: [1.4, 2.8], sway: 16, shape: 'circle', alpha: 0.45 }
});

// Предварительно выделенные пулы объектов (0 аллокаций в кадре)
const particlePool = Array.from({ length: MAX_PARTICLES }, (_, idx) => ({
    active: false, isAmbient: idx >= MAX_COMBAT_PARTICLES,
    x: 0, y: 0, vx: 0, vy: 0, phase: 0, sway: 0,
    size: 3, alpha: 1, baseAlpha: 1, life: 0, maxLife: 1,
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

// Состояние рендера VFX и текущей атмосферы
let canvas = null;
let ctx = null;
let viewWidth = 0;
let viewHeight = 0;
let hasActiveVfx = false;
let shakeTime = 0;
let shakeIntensity = 0;
let activeAmbientType = 'embers';
let ambientEnabled = true;

/**
 * Инициализирует Canvas-слой для визуальных эффектов и атмосферы
 */
export function initVFX(canvasId = 'vfx-canvas') {
    canvas = document.getElementById(canvasId);
    if (!canvas) return;
    ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    resizeVFX();
    window.addEventListener('resize', resizeVFX, { passive: true });
    bindGameEvents();
    setAmbientEffect(activeAmbientType);
}
/**
 * Подстраивает разрешение холста под контейнер с ограничением DPR <= 2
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
 * Перезапускает одну атмосферную частицу по границам экрана без аллокаций
 */
function respawnAmbientParticle(p, preset, randomY = false) {
    const w = viewWidth || window.innerWidth || 1280;
    const h = viewHeight || window.innerHeight || 720;
    const avgVy = (preset.vy[0] + preset.vy[1]) * 0.5;

    p.active = true;
    p.x = Math.random() * w;
    p.y = randomY ? Math.random() * h : (avgVy < 0 ? h + 10 : -10);
    p.vx = preset.vx[0] + Math.random() * (preset.vx[1] - preset.vx[0]);
    p.vy = preset.vy[0] + Math.random() * (preset.vy[1] - preset.vy[0]);
    p.phase = Math.random() * Math.PI * 2;
    p.sway = preset.sway;
    p.size = preset.size[0] + Math.random() * (preset.size[1] - preset.size[0]);
    p.baseAlpha = preset.alpha * (0.55 + Math.random() * 0.45);
    p.alpha = p.baseAlpha;
    p.life = 0;
    p.maxLife = 4 + Math.random() * 5;
    p.color = preset.colors[Math.floor(Math.random() * preset.colors.length)];
    p.shape = preset.shape;
}

/**
 * Переключает тип живой атмосферы для текущей локации или главы
 */
export function setAmbientEffect(type = 'embers', enabled = true) {
    activeAmbientType = AMBIENT_PRESETS[type] ? type : 'embers';
    ambientEnabled = Boolean(enabled);
    const preset = AMBIENT_PRESETS[activeAmbientType];
    const targetCount = ambientEnabled ? Math.min(preset.count, MAX_AMBIENT_PARTICLES) : 0;

    for (let i = 0; i < MAX_AMBIENT_PARTICLES; i++) {
        const p = particlePool[MAX_COMBAT_PARTICLES + i];
        if (i < targetCount) {
            respawnAmbientParticle(p, preset, true);
            hasActiveVfx = true;
        } else {
            p.active = false;
        }
    }
}

/**
 * Запускает лёгкую тряску экрана при мощных ударах и ультимейтах
 */
export function triggerScreenShake(intensity = 6, duration = 0.25) {
    shakeIntensity = Math.max(shakeIntensity, intensity);
    shakeTime = Math.max(shakeTime, duration);
    hasActiveVfx = true;
}

/**
 * Выделяет одну боевую частицу из первых 185 слотов пула
 */
function acquireParticle(x, y, vx, vy, color, size, maxLife, gravity = 0, shape = 'circle') {
    for (let i = 0; i < MAX_COMBAT_PARTICLES; i++) {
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
 * Запускает расходящуюся руническую ударную волну и всплеск искр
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

export function spawnBurst(x, y, theme = 'merge', count = 18, speed = 150) {
    const colors = VFX_PALETTE[theme] || VFX_PALETTE.merge;
    const safeCount = Math.min(count, 48);
    for (let i = 0; i < safeCount; i++) {
        const angle = (Math.PI * 2 * i) / safeCount + (Math.random() - 0.5) * 0.4;
        const vel = speed * (0.45 + Math.random() * 0.75);
        acquireParticle(x, y, Math.cos(angle) * vel, Math.sin(angle) * vel - 20, colors[i % colors.length], 2.2 + Math.random() * 3.2, 0.35 + Math.random() * 0.4, 140, i % 3 === 0 ? 'diamond' : 'circle');
    }
}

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
 * Возвращает центр клетки сетки 4x4 или целевого блока в координатах VFX-холста
 */
function getCellScreenPos(row, col) {
    if (!canvas) return { x: viewWidth * 0.5, y: viewHeight * 0.5 };
    const board = document.getElementById('grid-cells-bg') || document.getElementById('grid-wrapper');
    if (!board) return { x: viewWidth * 0.5, y: viewHeight * 0.5 };
    const cRect = canvas.getBoundingClientRect();
    const bRect = board.getBoundingClientRect();
    return {
        x: (bRect.left - cRect.left) + (bRect.width / 4) * (col + 0.5),
        y: (bRect.top - cRect.top) + (bRect.height / 4) * (row + 0.5)
    };
}

function getTargetScreenPos(selector) {
    if (!canvas) return { x: viewWidth * 0.5, y: viewHeight * 0.4 };
    const el = document.querySelector(selector);
    if (!el) return { x: viewWidth * 0.5, y: viewHeight * 0.4 };
    const cRect = canvas.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    return { x: (eRect.left - cRect.left) + eRect.width * 0.5, y: (eRect.top - cRect.top) + eRect.height * 0.5 };
}

/**
 * Подписывается на игровые события и смену атмосферы арен
 */
function bindGameEvents() {
    GameEvents.on('vfx:ambientChanged', ({ type }) => setAmbientEffect(type, true));

    GameEvents.on('tile:merged', ({ row, col, rank }) => {
        const pos = getCellScreenPos(row, col);
        const isHigh = rank >= 64;
        spawnBurst(pos.x, pos.y, isHigh ? 'warcry' : 'merge', isHigh ? 24 : 14, isHigh ? 175 : 130);
        if (rank >= 32) spawnShockwave(pos.x, pos.y, isHigh ? '#f97316' : '#fbbf24', isHigh ? 115 : 85, 3);
    });

    GameEvents.on('grid:inspire', ({ row, col }) => {
        const pos = getCellScreenPos(row ?? 1.5, col ?? 1.5);
        spawnBurst(pos.x, pos.y, 'inspire', 22, 160);
        spawnFloatingText(pos.x, pos.y - 14, '+15% ATK', '#d946ef', false);
    });

    GameEvents.on('grid:warcry', ({ row, col, damage }) => {
        const from = getCellScreenPos(row, col);
        const to = getTargetScreenPos('#clash-enemies-squad, #enemy-name-badge');
        spawnShockwave(from.x, from.y, '#ef4444', 140, 4);
        spawnBurst(to.x, to.y, 'warcry', 28, 200);
        triggerScreenShake(7, 0.25);
        if (damage > 0) spawnFloatingText(to.x, to.y - 20, `-${Math.round(damage)}`, '#f97316', true);
    });

    GameEvents.on('battle:damage', ({ amount, isCrit, isOverkill }) => {
        const pos = getTargetScreenPos('#clash-enemies-squad, #enemy-name-badge');
        const color = isOverkill ? '#c084fc' : (isCrit ? '#f59e0b' : '#f8fafc');
        spawnBurst(pos.x, pos.y, isCrit ? 'crit' : 'hit', isCrit ? 22 : 12, isCrit ? 190 : 125);
        spawnFloatingText(pos.x, pos.y - 16, `-${Math.round(amount)}`, color, isCrit);
        if (isCrit) triggerScreenShake(5, 0.18);
    });

    GameEvents.on('battle:playerHit', ({ amount }) => {
        const pos = getTargetScreenPos('.commander-portrait-box');
        spawnBurst(pos.x, pos.y, 'crit', 20, 160);
        spawnFloatingText(pos.x, pos.y - 12, `-${Math.round(amount)} HP`, '#ef4444', true);
        triggerScreenShake(8, 0.3);
    });

    GameEvents.on('battle:heal', ({ amount, isShield }) => {
        const pos = getTargetScreenPos('.commander-portrait-box');
        spawnBurst(pos.x, pos.y, isShield ? 'shield' : 'heal', 16, 130);
        spawnFloatingText(pos.x, pos.y - 14, `+${Math.round(amount)}${isShield ? ' SHIELD' : ' HP'}`, isShield ? '#60a5fa' : '#34d399', false);
    });

    GameEvents.on('commander:ultimate', () => {
        const pos = getTargetScreenPos('#clash-enemies-squad, #enemy-name-badge');
        spawnShockwave(pos.x, pos.y, '#a855f7', 175, 5);
        spawnBurst(pos.x, pos.y, 'void', 36, 230);
        triggerScreenShake(10, 0.35);
    });
}

/**
 * Обновляет и отрисовывает атмосферу, ударные волны, частицы и урон за 1 проход
 */
export function updateAndRenderVFX(rawDt) {
    if (!ctx || !canvas) return;
    const dt = Math.min(rawDt || 0.016, 0.1);
    if (!hasActiveVfx && !ambientEnabled && shakeTime <= 0) return;

    ctx.clearRect(0, 0, viewWidth, viewHeight);
    ctx.save();

    if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        const mag = shakeIntensity * (shakeTime / 0.3);
        ctx.translate((Math.random() - 0.5) * 2 * mag, (Math.random() - 0.5) * 2 * mag);
        if (shakeTime === 0) shakeIntensity = 0;
    }

    let stillActive = ambientEnabled || shakeTime > 0;
    const preset = AMBIENT_PRESETS[activeAmbientType] || AMBIENT_PRESETS.embers;

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
        const w = wavePool[i];
        if (!w.active) continue;
        w.life += dt;
        if (w.life >= w.maxLife) { w.active = false; continue; }
        stillActive = true;
        const t = w.life / w.maxLife;
        ctx.globalAlpha = (1 - t) * w.alpha;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = Math.max(1, w.lineWidth * (1 - t));
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius + (w.maxRadius - w.radius) * (1 - Math.pow(1 - t, 3)), 0, Math.PI * 2);
        ctx.stroke();
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particlePool[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.isAmbient) {
            p.phase += dt * 1.8;
            p.x += (p.vx + Math.sin(p.phase) * p.sway) * dt;
            p.y += p.vy * dt;
            p.alpha = p.baseAlpha * (0.65 + 0.35 * Math.sin(p.phase * 1.5));
            if (p.y < -20 || p.y > viewHeight + 20 || p.x < -30 || p.x > viewWidth + 30 || p.life >= p.maxLife) {
                if (ambientEnabled) respawnAmbientParticle(p, preset, false);
                else p.active = false;
                continue;
            }
        } else {
            if (p.life >= p.maxLife) { p.active = false; continue; }
            p.vx *= p.drag;
            p.vy = p.vy * p.drag + p.gravity * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.alpha = 1 - (p.life / p.maxLife);
        }
        stillActive = true;
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        if (p.shape === 'diamond') {
            ctx.moveTo(p.x, p.y - p.size);
            ctx.lineTo(p.x + p.size, p.y);
            ctx.lineTo(p.x, p.y + p.size);
            ctx.lineTo(p.x - p.size, p.y);
            ctx.closePath();
        } else {
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        }
        ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < MAX_TEXTS; i++) {
        const t = textPool[i];
        if (!t.active) continue;
        t.life += dt;
        if (t.life >= t.maxLife) { t.active = false; continue; }
        stillActive = true;
        t.y += t.vy * dt;
        t.vy *= 0.94;
        const prog = t.life / t.maxLife;
        t.alpha = prog < 0.7 ? 1 : 1 - (prog - 0.7) / 0.3;
        ctx.globalAlpha = Math.max(0, t.alpha);
        ctx.font = `800 ${Math.round((t.isCrit ? 22 : 16) * t.scale)}px Cinzel, Georgia, serif`;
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
 * Очищает боевые вспышки при смене экрана, сохраняя фоновую атмосферу сцен
 */
export function clearVFX(keepAmbient = false) {
    for (let i = 0; i < MAX_COMBAT_PARTICLES; i++) particlePool[i].active = false;
    if (!keepAmbient) {
        ambientEnabled = false;
        for (let i = MAX_COMBAT_PARTICLES; i < MAX_PARTICLES; i++) particlePool[i].active = false;
    }
    for (let i = 0; i < MAX_TEXTS; i++) textPool[i].active = false;
    for (let i = 0; i < MAX_SHOCKWAVES; i++) wavePool[i].active = false;
    shakeTime = 0;
    shakeIntensity = 0;
    hasActiveVfx = keepAmbient;
    if (ctx) ctx.clearRect(0, 0, viewWidth, viewHeight);
}
