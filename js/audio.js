/**
 * Процедурный звуковой движок на Web Audio API
 * Генерирует звуки боя, слияний и интерфейса без внешних аудиофайлов
 */
import { GameEvents, getState } from './state.js';

let audioCtx = null;
let masterGain = null;
let noiseBuffer = null;
let isInitialized = false;

/**
 * Создаёт и разблокирует AudioContext по первому действию пользователя
 */
export function initAudio() {
    if (isInitialized) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const unlock = () => {
        if (!audioCtx) {
            audioCtx = new AudioContextClass();
            masterGain = audioCtx.createGain();
            masterGain.gain.value = isSoundEnabled() ? 0.45 : 0;
            masterGain.connect(audioCtx.destination);
            noiseBuffer = createWhiteNoiseBuffer(audioCtx);
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    bindAudioEvents();
    isInitialized = true;
}

/**
 * Проверяет, включён ли звук в настройках профиля
 */
function isSoundEnabled() {
    const state = getState();
    return state?.settings?.sfx !== false;
}

/**
 * Обновляет общую громкость при переключении тумблера в настройках
 */
export function setAudioEnabled(enabled) {
    if (!masterGain || !audioCtx) return;
    const now = audioCtx.currentTime;
    masterGain.gain.setTargetAtTime(enabled ? 0.45 : 0, now, 0.02);
}

/**
 * Ставит звук на паузу при сворачивании вкладки или приложения
 */
function handleVisibilityChange() {
    if (!audioCtx) return;
    if (document.hidden && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
    } else if (!document.hidden && audioCtx.state === 'suspended' && isSoundEnabled()) {
        audioCtx.resume().catch(() => {});
    }
}

/**
 * Предварительно генерирует буфер белого шума для ударов и взрывов
 */
function createWhiteNoiseBuffer(ctx) {
    const bufferSize = ctx.sampleRate * 0.5;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    return buffer;
}
/**
 * Воспроизводит одиночный синтезированный тон с огибающей громкости
 */
function playTone(freq, endFreq, duration, type = 'triangle', volume = 0.3, delay = 0) {
    if (!audioCtx || !masterGain || !isSoundEnabled()) return;
    const startTime = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
}

/**
 * Воспроизводит всплеск фильтрованного шума (лязг стали, взрыв, ветер)
 */
function playNoise(duration, filterFreq = 1200, filterType = 'bandpass', volume = 0.25) {
    if (!audioCtx || !masterGain || !noiseBuffer || !isSoundEnabled()) return;
    const now = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
}

/**
 * Набор процедурных звуковых эффектов игры
 */
export const SFX = {
    click() {
        playTone(520, 380, 0.06, 'sine', 0.18);
    },
    swipe() {
        playNoise(0.08, 650, 'lowpass', 0.14);
    },
    merge(rank = 4) {
        const step = Math.min(10, Math.log2(Math.max(2, rank)));
        const base = 220 + step * 38;
        playTone(base, base * 1.35, 0.16, 'triangle', 0.28);
        playTone(base * 1.5, base * 2, 0.18, 'sine', 0.16, 0.04);
    },
    inspire() {
        playTone(440, 660, 0.22, 'sine', 0.24);
        playTone(660, 880, 0.26, 'triangle', 0.2, 0.08);
    },
    warcry() {
        playTone(130, 85, 0.45, 'sawtooth', 0.34);
        playTone(260, 390, 0.35, 'triangle', 0.26, 0.05);
        playNoise(0.28, 900, 'lowpass', 0.3);
    },
    attack(isCrit = false) {
        playNoise(isCrit ? 0.18 : 0.11, isCrit ? 2200 : 1400, 'bandpass', isCrit ? 0.35 : 0.22);
        playTone(isCrit ? 320 : 210, 75, isCrit ? 0.18 : 0.12, 'sawtooth', isCrit ? 0.28 : 0.18);
    },
    playerHit() {
        playTone(140, 48, 0.28, 'sawtooth', 0.35);
        playNoise(0.22, 500, 'lowpass', 0.32);
    },
    heal() {
        playTone(392, 587, 0.24, 'sine', 0.22);
        playTone(523, 784, 0.28, 'sine', 0.18, 0.06);
    },
    ultimate() {
        playTone(110, 220, 0.45, 'sawtooth', 0.3);
        playTone(330, 660, 0.5, 'triangle', 0.28, 0.1);
        playNoise(0.4, 1600, 'bandpass', 0.32);
    },
    victory() {
        [392, 494, 587, 784].forEach((freq, idx) => {
            playTone(freq, freq * 1.02, 0.32, 'triangle', 0.25, idx * 0.09);
        });
    },
    defeat() {
        [293, 261, 220, 164].forEach((freq, idx) => {
            playTone(freq, freq * 0.95, 0.38, 'sawtooth', 0.22, idx * 0.14);
        });
    }
};
/**
 * Подписывает звуковой движок на события шины GameEvents
 */
function bindAudioEvents() {
    GameEvents.on('ui:click', () => SFX.click());
    GameEvents.on('grid:swiped', () => SFX.swipe());
    GameEvents.on('tile:merged', ({ rank }) => SFX.merge(rank));
    GameEvents.on('grid:inspire', () => SFX.inspire());
    GameEvents.on('grid:warcry', () => SFX.warcry());
    GameEvents.on('battle:damage', ({ isCrit }) => SFX.attack(Boolean(isCrit)));
    GameEvents.on('battle:playerHit', () => SFX.playerHit());
    GameEvents.on('battle:heal', () => SFX.heal());
    GameEvents.on('commander:ultimate', () => SFX.ultimate());
    GameEvents.on('battle:victory', () => SFX.victory());
    GameEvents.on('battle:defeat', () => SFX.defeat());
    GameEvents.on('settings:sfxChanged', ({ enabled }) => setAudioEnabled(Boolean(enabled)));
}
