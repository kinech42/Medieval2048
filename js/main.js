/**
 * Главная точка входа: PlatformSDK, LeaderboardService, игровой цикл и инициализация
 */
import { initState, getState, saveGame, mergeCloudSave, GameEvents } from './state.js';
import { initI18n, setLanguage } from './i18n.js';
import { initGrid } from './grid.js';
import { initBattle } from './battle.js';
import { initUI, renderAll } from './ui.js';
import { initVFX, updateAndRenderVFX, clearVFX } from './vfx.js';
import { initAudio } from './audio.js';

/**
 * Адаптер для интеграции с Яндекс Играми, VK Игры, RuStore и браузером
 */
export const PlatformSDK = {
    platform: 'standalone',
    sdk: null,
    player: null,
    lastInterstitialAt: 0,

    /**
     * Определяет платформу и инициализирует её SDK
     */
    async init() {
        try {
            if (window.YaGames) {
                this.sdk = await window.YaGames.init();
                this.platform = 'yandex';
                this.player = await this.sdk.getPlayer({ scopes: false }).catch(() => null);
                const lang = this.sdk.environment?.i18n?.lang;
                if (lang) setLanguage(lang);
            } else if (window.vkBridge) {
                this.sdk = window.vkBridge;
                await this.sdk.send('VKWebAppInit');
                this.platform = 'vk';
            } else if (window.RustoreWebSDK) {
                this.sdk = window.RustoreWebSDK;
                this.platform = 'rustore';
            }
        } catch (err) {
            console.warn('[PlatformSDK] Fallback to standalone:', err);
            this.platform = 'standalone';
        }
        return this.platform;
    },

    /**
     * Загружает облачное сохранение площадки (если доступно)
     */
    async loadCloudData() {
        try {
            if (this.platform === 'yandex' && this.player) {
                const data = await this.player.getData(['citadel_save']);
                return data?.citadel_save || null;
            }
            if (this.platform === 'vk' && this.sdk) {
                const res = await this.sdk.send('VKWebAppStorageGet', { keys: ['citadel_save'] });
                const raw = res?.keys?.[0]?.value;
                return raw ? JSON.parse(raw) : null;
            }
        } catch (err) {
            console.warn('[PlatformSDK] Cloud load error:', err);
        }
        return null;
    },

    /**
     * Отправляет актуальное состояние в облако площадки
     */
    async saveCloudData(payload) {
        try {
            if (this.platform === 'yandex' && this.player) {
                await this.player.setData({ citadel_save: payload }, true);
            } else if (this.platform === 'vk' && this.sdk) {
                await this.sdk.send('VKWebAppStorageSet', {
                    key: 'citadel_save',
                    value: JSON.stringify(payload)
                });
            }
        } catch (err) {
            console.warn('[PlatformSDK] Cloud save error:', err);
        }
    }
};
/**
 * Сервис лидербордов: нативные рейтинги площадок + кросс-платформенный кеш
 */
export const LeaderboardService = {
    cache: { weekly: [], hallOfFame: [], updatedAt: 0 },

    /**
     * Проверяет корректность результата забега перед отправкой (анти-чит)
     */
    validateScore(boardId, score) {
        if (!Number.isFinite(score) || score < 0) return false;
        if (boardId === 'siege_wave' && score > 999) return false;
        if (boardId === 'weekly_glory' && score > 5000000) return false;
        return true;
    },

    /**
     * Отправляет новый рекорд игрока в лидерборд площадки
     */
    async submitScore(boardId, score) {
        const cleanScore = Math.floor(score);
        if (!this.validateScore(boardId, cleanScore)) return false;

        try {
            if (PlatformSDK.platform === 'yandex' && PlatformSDK.sdk?.getLeaderboards) {
                const lb = await PlatformSDK.sdk.getLeaderboards();
                await lb.setLeaderboardScore(boardId, cleanScore);
                return true;
            }
            if (PlatformSDK.platform === 'vk' && PlatformSDK.sdk) {
                await PlatformSDK.sdk.send('VKWebAppShowLeaderBoardBox', { user_result: cleanScore });
                return true;
            }
        } catch (err) {
            console.warn('[LeaderboardService] Submit error:', err);
        }
        return false;
    },

    /**
     * Возвращает список лидеров (из SDK площадки или локального оффлайн-кеша)
     */
    async fetchTop(boardId = 'weekly_glory', limit = 20) {
        try {
            if (PlatformSDK.platform === 'yandex' && PlatformSDK.sdk?.getLeaderboards) {
                const lb = await PlatformSDK.sdk.getLeaderboards();
                const res = await lb.getLeaderboardEntries(boardId, {
                    quantityTop: limit,
                    includeUser: true,
                    quantityAround: 3
                });
                const entries = (res?.entries || []).map((item) => ({
                    rank: item.rank,
                    name: item.player?.publicName || 'Lord',
                    score: item.score,
                    isMe: item.player?.uniqueID === PlatformSDK.player?.getUniqueID?.()
                }));
                this.cache[boardId === 'siege_wave' ? 'hallOfFame' : 'weekly'] = entries;
                this.cache.updatedAt = Date.now();
                return entries;
            }
        } catch (err) {
            console.warn('[LeaderboardService] Fetch fallback to cache:', err);
        }
        return this.buildFallbackBoard(boardId);
    },

    /**
     * Формирует оффлайн-таблицу с текущим результатом игрока
     */
    buildFallbackBoard(boardId) {
        const state = getState();
        const myScore = boardId === 'siege_wave'
            ? (state?.stats?.maxSiegeWave || 0)
            : (state?.profile?.weeklyGlory || 0);
        const myName = state?.profile?.callsign || 'Лорд Цитадели';

        const rivals = [
            { name: 'Малакор_IX', score: 14200, isMe: false },
            { name: 'Астрид_Валькирия', score: 9850, isMe: false },
            { name: 'Кассиан_Огонь', score: 6400, isMe: false },
            { name: 'Страж_Пепла', score: 3100, isMe: false },
            { name: 'Тень_Цитадели', score: 1250, isMe: false },
            { name: myName, score: myScore, isMe: true }
        ];

        return rivals
            .sort((a, b) => b.score - a.score)
            .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
    }
};
/**
 * Показывает рекламу за вознаграждение (Rewarded Ad)
 * @param {Function} onRewarded - коллбэк начисления награды
 */
export function showRewardedAd(onRewarded) {
    if (PlatformSDK.platform === 'yandex' && PlatformSDK.sdk?.adv) {
        PlatformSDK.sdk.adv.showRewardedVideo({
            callbacks: {
                onRewarded: () => { if (typeof onRewarded === 'function') onRewarded(); },
                onError: (err) => console.warn('[RewardedAd] Error:', err)
            }
        });
        return;
    }
    if (PlatformSDK.platform === 'vk' && PlatformSDK.sdk) {
        PlatformSDK.sdk.send('VKWebAppShowNativeAds', { ad_format: 'reward' })
            .then((res) => {
                if (res?.result && typeof onRewarded === 'function') onRewarded();
            })
            .catch((err) => console.warn('[VK RewardedAd] Error:', err));
        return;
    }
    // В браузерном режиме (standalone) выдаём награду для тестирования
    if (typeof onRewarded === 'function') onRewarded();
}

/**
 * Показывает межстраничную рекламу с жёстким кулдауном >= 180 секунд
 */
export function showInterstitialAd() {
    const now = Date.now();
    if (now - PlatformSDK.lastInterstitialAt < 180000) return;

    if (PlatformSDK.platform === 'yandex' && PlatformSDK.sdk?.adv) {
        PlatformSDK.lastInterstitialAt = now;
        PlatformSDK.sdk.adv.showFullscreenAdv();
    } else if (PlatformSDK.platform === 'vk' && PlatformSDK.sdk) {
        PlatformSDK.lastInterstitialAt = now;
        PlatformSDK.sdk.send('VKWebAppShowNativeAds', { ad_format: 'interstitial' }).catch(() => {});
    }
}

// Состояние главного цикла requestAnimationFrame
let rafId = null;
let lastFrameTime = 0;
let isLoopRunning = false;

/**
 * Запускает цикл рендера (активен только на боевом экране)
 */
export function startRenderLoop() {
    if (isLoopRunning) return;
    isLoopRunning = true;
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(gameLoop);
}

/**
 * Ставит цикл requestAnimationFrame на паузу на статичных экранах мета-игры
 */
export function stopRenderLoop() {
    isLoopRunning = false;
    if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
    }
}

/**
 * Основной кадр анимации с ограничением шага dt <= 0.1 сек
 */
function gameLoop(now) {
    if (!isLoopRunning) return;
    const rawDt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const dt = Math.min(rawDt, 0.1);

    updateAndRenderVFX(dt);
    rafId = requestAnimationFrame(gameLoop);
}
let inputUnlockTimer = null;

/**
 * Подключает глобальные системные события к SDK, рендеру и сейвам
 */
function bindSystemEvents() {
    // Управление циклом requestAnimationFrame при смене экранов
    GameEvents.on('screen:changed', ({ screen }) => {
        if (screen === 'battle') {
            startRenderLoop();
        } else {
            stopRenderLoop();
            clearVFX();
        }
    });

    // Аварийный таймер разблокировки ввода (2.5 сек) на случай сбоя анимаций
    GameEvents.on('input:lock', ({ locked }) => {
        if (inputUnlockTimer) {
            clearTimeout(inputUnlockTimer);
            inputUnlockTimer = null;
        }
        if (locked) {
            inputUnlockTimer = setTimeout(() => {
                GameEvents.emit('input:forceUnlock');
            }, 2500);
        }
    });

    // Синхронизация облачного сохранения при значимых изменениях
    GameEvents.on('save:synced', (snapshot) => {
        if (snapshot) {
            PlatformSDK.saveCloudData(snapshot);
        }
    });

    // Отправка очков в лидерборд и показ межстраничной рекламы в паузе
    GameEvents.on('battle:finished', ({ weeklyGlory, siegeWave }) => {
        if (weeklyGlory > 0) LeaderboardService.submitScore('weekly_glory', weeklyGlory);
        if (siegeWave > 0) LeaderboardService.submitScore('siege_wave', siegeWave);
        showInterstitialAd();
    });

    // Обработчики рекламы от UI-кнопок
    GameEvents.on('ads:requestRewarded', ({ onRewarded }) => {
        showRewardedAd(onRewarded);
    });
}
/**
 * Инициализирует все модули игры в строгом порядке зависимостей
 */
async function bootstrapGame() {
    // 1. Загружаем локальное состояние и словарь локализации
    initState();
    initI18n();

    // 2. Подключаем SDK площадки и сверяем облачный сейв
    await PlatformSDK.init();
    const cloudSave = await PlatformSDK.loadCloudData();
    if (cloudSave && typeof mergeCloudSave === 'function') {
        mergeCloudSave(cloudSave);
    }

    // 3. Инициализируем подсистемы игры
    initAudio();
    initVFX('vfx-canvas');
    initGrid();
    initBattle();
    initUI();
    bindSystemEvents();

    // 4. Первичная отрисовка активного экрана и защита сохранения при закрытии
    renderAll();
    const activeScreen = getState()?.ui?.activeScreen || 'citadel';
    if (activeScreen === 'battle') {
        startRenderLoop();
    }

    window.addEventListener('beforeunload', () => {
        saveGame(true);
    });
}

// Запуск после полной загрузки DOM-дерева
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapGame);
} else {
    bootstrapGame();
}
