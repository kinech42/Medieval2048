/**
 * Модуль локализации (js/i18n.js)
 * Поддерживает 10 языков (ru, en, es, pt, de, fr, tr, zh, ja, ko),
 * автоопределение языка платформы/браузера, все ключи config.js и генератор имён 55 бойцов.
 */

// Список поддерживаемых языков с нативными названиями для меню настроек
export const SUPPORTED_LANGUAGES = Object.freeze([
  { code: 'ru', label: 'Русский' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Português' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'zh', label: '简体中文' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' }
]);

// Текущий активный код языка (по умолчанию русский)
let currentLang = 'ru';

// Главный словарь переводов для всех 10 языков
const TRANSLATIONS = {
  // =========================================================================
  // 1. РУССКИЙ ЯЗЫК (БАЗОВЫЙ)
  // =========================================================================
  ru: {
    'game.title': '2048: Цитадель Тьмы',
    'ui.back': 'Назад',
    'ui.close': 'Закрыть',
    'ui.confirm': 'Подтвердить',
    'ui.cancel': 'Отмена',
    'ui.claim': 'Забрать',
    'ui.claimed': 'Получено',
    'ui.locked': 'Закрыто',
    'ui.level_short': 'Ур. {0}',
    'ui.max': 'МАКС.',
    'ui.nextUnit': 'Следующий:',
    'ui.campaignTitle': 'Поход Тьмы',
    'lvl_short': 'Ур.',
    'day_short': 'День',
    'chapter_short': 'Глава',
    'wave_label': 'Волна',
    'upgrade': 'Улучшить',
    'max_level': 'МАКС. УРОВЕНЬ',
    'claim_shards': 'Собрать осколки',
    'claim': 'Забрать',
    'equipped': 'В строю',
    'equip': 'В строй',
    'open_chest': 'Открыть сундук',
    'forge_no_surplus': 'Нет лишних фрагментов (нужно 50+ фрагментов одного бойца).',
    'save_profile': 'Сохранить профиль',
    'lord_level': 'Уровень Лорда',
    'default_lord_name': 'Лорд Цитадели',
    'weekly_cycle_label': 'Седмица Тьмы — 7 дн.',
    'chronicle.title': 'Летопись Лорда Цитадели',
    'panic.title': 'Строй заблокирован!',
    'panic.desc': 'На поле не осталось ходов. Спасите строй тактическим приёмом или бросьте армию в паническую атаку (-20% урона).',
    'res.gold': 'Золото',
    'res.shards': 'Осколки Тьмы',
    'res.ingots': 'Слитки Тьмы',
    'res.scrolls': 'Свитки тактики',
    'nav.barracks': 'Казармы',
    'nav.forge': 'Кузница',
    'nav.citadel': 'Цитадель',
    'nav.shop': 'Магазин',
    'citadel.play': 'В ПОХОД',
    'citadel.endless': 'Бесконечная Осада',
    'citadel.rift': 'Проклятый Разлом',
    'seal_0': 'Без печати',
    'seal_1': 'Печать Тьмы I',
    'seal_2': 'Печать Тьмы II',
    'seal_3': 'Печать Тьмы III',
    'bld_keep_name': 'Донжон',
    'bld_keep_desc': 'Повышает HP полководца, бонус золота и открывает новые Главы.',
    'bld_altar_name': 'Алтарь Тьмы',
    'bld_altar_desc': 'Добывает Осколки Тьмы офлайн (до 8 ч.) и ускоряет набор Ярости.',
    'bld_parade_name': 'Тренировочный плац',
    'bld_parade_desc': 'Даёт стартовых бойцов в начале боя и шанс спавна ранга 4.',
    'bld_archivist_name': 'Башня Архивариуса',
    'bld_archivist_desc': 'Хранит Бестиарий и даёт награды за первое открытие рангов.'
  },
  // =========================================================================
  // 2. АНГЛИЙСКИЙ ЯЗЫК (ENGLISH)
  // =========================================================================
  en: {
    'game.title': '2048: Citadel of Darkness',
    'ui.back': 'Back',
    'ui.close': 'Close',
    'ui.confirm': 'Confirm',
    'ui.cancel': 'Cancel',
    'ui.claim': 'Claim',
    'ui.claimed': 'Claimed',
    'ui.locked': 'Locked',
    'ui.level_short': 'Lv. {0}',
    'ui.max': 'MAX',
    'ui.nextUnit': 'Next:',
    'ui.campaignTitle': 'Dark Campaign',
    'lvl_short': 'Lv.',
    'day_short': 'Day',
    'chapter_short': 'Chapter',
    'wave_label': 'Wave',
    'upgrade': 'Upgrade',
    'max_level': 'MAX LEVEL',
    'claim_shards': 'Collect Shards',
    'claim': 'Claim',
    'equipped': 'Equipped',
    'equip': 'Equip',
    'open_chest': 'Open Chest',
    'forge_no_surplus': 'No surplus fragments (50+ fragments of one unit required).',
    'save_profile': 'Save Profile',
    'lord_level': 'Lord Level',
    'default_lord_name': 'Lord of the Citadel',
    'weekly_cycle_label': 'Dark Week — 7d',
    'chronicle.title': 'Citadel Lord Chronicle',
    'panic.title': 'Formation Locked!',
    'panic.desc': 'No moves left on the board. Save your squad with a tactic or launch a Panic Rush (-20% DMG).',
    'res.gold': 'Gold',
    'res.shards': 'Dark Shards',
    'res.ingots': 'Dark Ingots',
    'res.scrolls': 'Tactic Scrolls',
    'nav.barracks': 'Barracks',
    'nav.forge': 'Forge',
    'nav.citadel': 'Citadel',
    'nav.shop': 'Shop',
    'citadel.play': 'MARCH',
    'citadel.endless': 'Endless Siege',
    'citadel.rift': 'Cursed Rift',
    'seal_0': 'No Seal',
    'seal_1': 'Dark Seal I',
    'seal_2': 'Dark Seal II',
    'seal_3': 'Dark Seal III',
    'bld_keep_name': 'Donjon',
    'bld_keep_desc': 'Increases leader HP, gold bonus, and unlocks new Chapters.',
    'bld_altar_name': 'Altar of Darkness',
    'bld_altar_desc': 'Gathers Dark Shards offline (up to 8h) and boosts Fury gain.',
    'bld_parade_name': 'Training Grounds',
    'bld_parade_desc': 'Grants starting units in battle and rank 4 spawn chance.',
    'bld_archivist_name': 'Archivist Tower',
    'bld_archivist_desc': 'Stores the Bestiary and rewards first-time rank unlocks.',
    'settings.title': 'Settings',
    'settings.lang': 'Language',
    'settings.sound': 'Sound'
  },

  // =========================================================================
  // 3. ИСПАНСКИЙ ЯЗЫК (ESPAÑOL)
  // =========================================================================
  es: {
    'game.title': '2048: Ciudadela Oscura',
    'ui.nextUnit': 'Siguiente:',
    'ui.campaignTitle': 'Campaña Oscura',
    'lvl_short': 'Nv.',
    'day_short': 'Día',
    'chapter_short': 'Capítulo',
    'wave_label': 'Oleada',
    'upgrade': 'Mejorar',
    'max_level': 'NIVEL MÁX.',
    'claim_shards': 'Recoger fragmentos',
    'claim': 'Reclamar',
    'equipped': 'En formación',
    'equip': 'Equipar',
    'open_chest': 'Abrir cofre',
    'forge_no_surplus': 'Sin fragmentos sobrantes (se requieren 50+).',
    'save_profile': 'Guardar perfil',
    'lord_level': 'Nivel de Señor',
    'default_lord_name': 'Señor de la Ciudadela',
    'weekly_cycle_label': 'Semana Oscura — 7d',
    'chronicle.title': 'Crónica del Señor de la Ciudadela',
    'panic.title': '¡Formación bloqueada!',
    'panic.desc': 'No quedan movimientos. Salva la formación o lanza un asalto de pánico (-20% daño).',
    'nav.barracks': 'Cuartel',
    'nav.forge': 'Forja',
    'nav.citadel': 'Ciudadela',
    'nav.shop': 'Tienda',
    'seal_0': 'Sin sello',
    'seal_1': 'Sello Oscuro I',
    'seal_2': 'Sello Oscuro II',
    'seal_3': 'Sello Oscuro III',
    'bld_keep_name': 'Torreón',
    'bld_keep_desc': 'Aumenta PV del líder, bono de oro y desbloquea capítulos.',
    'bld_altar_name': 'Altar Oscuro',
    'bld_altar_desc': 'Reúne Fragmentos sin conexión (hasta 8h) y acelera la Furia.',
    'bld_parade_name': 'Campo de Entrenamiento',
    'bld_parade_desc': 'Otorga unidades iniciales y probabilidad de rango 4.',
    'bld_archivist_name': 'Torre del Archivista',
    'bld_archivist_desc': 'Guarda el Bestiario y premia nuevos rangos descubiertos.',
    'settings.title': 'Ajustes',
    'settings.lang': 'Idioma',
    'settings.sound': 'Sonido'
  },

  // =========================================================================
  // 4. ПОРТУГАЛЬСКИЙ ЯЗЫК (PORTUGUÊS)
  // =========================================================================
  pt: {
    'game.title': '2048: Cidadela das Trevas',
    'ui.nextUnit': 'Próximo:',
    'ui.campaignTitle': 'Campanha Sombria',
    'lvl_short': 'Nv.',
    'day_short': 'Dia',
    'chapter_short': 'Capítulo',
    'wave_label': 'Onda',
    'upgrade': 'Melhorar',
    'max_level': 'NÍVEL MÁX.',
    'claim_shards': 'Coletar fragmentos',
    'claim': 'Resgatar',
    'equipped': 'Equipado',
    'equip': 'Equipar',
    'open_chest': 'Abrir baú',
    'forge_no_surplus': 'Sem fragmentos excedentes (requer 50+).',
    'save_profile': 'Salvar perfil',
    'lord_level': 'Nível de Senhor',
    'default_lord_name': 'Senhor da Cidadela',
    'weekly_cycle_label': 'Semana Sombria — 7d',
    'chronicle.title': 'Crônica do Senhor da Cidadela',
    'panic.title': 'Formação bloqueada!',
    'panic.desc': 'Sem movimentos restantes. Salve o esquadrão ou ataque em pânico (-20% dano).',
    'nav.barracks': 'Quartel',
    'nav.forge': 'Forja',
    'nav.citadel': 'Cidadela',
    'nav.shop': 'Loja',
    'seal_0': 'Sem selo',
    'seal_1': 'Selo Sombrio I',
    'seal_2': 'Selo Sombrio II',
    'seal_3': 'Selo Sombrio III',
    'bld_keep_name': 'Torre de Menagem',
    'bld_keep_desc': 'Aumenta PV do líder, bônus de ouro e libera Capítulos.',
    'bld_altar_name': 'Altar das Trevas',
    'bld_altar_desc': 'Coleta Fragmentos offline (até 8h) e acelera a Fúria.',
    'bld_parade_name': 'Campo de Treino',
    'bld_parade_desc': 'Concede unidades iniciais e chance de ranque 4.',
    'bld_archivist_name': 'Torre do Arquivista',
    'bld_archivist_desc': 'Guarda o Bestiário e premia novos ranques descobertos.',
    'settings.title': 'Configurações',
    'settings.lang': 'Idioma',
    'settings.sound': 'Som'
  },

  // =========================================================================
  // 5. НЕМЕЦКИЙ ЯЗЫК (DEUTSCH)
  // =========================================================================
  de: {
    'game.title': '2048: Zitadelle der Finsternis',
    'ui.nextUnit': 'Nächster:',
    'ui.campaignTitle': 'Dunkler Feldzug',
    'lvl_short': 'St.',
    'day_short': 'Tag',
    'chapter_short': 'Kapitel',
    'wave_label': 'Welle',
    'upgrade': 'Verbessern',
    'max_level': 'MAX. STUFE',
    'claim_shards': 'Splitter sammeln',
    'claim': 'Abholen',
    'equipped': 'Im Trupp',
    'equip': 'Einsetzen',
    'open_chest': 'Truhe öffnen',
    'forge_no_surplus': 'Keine überschüssigen Fragmente (50+ erforderlich).',
    'save_profile': 'Profil speichern',
    'lord_level': 'Fürstenstufe',
    'default_lord_name': 'Fürst der Zitadelle',
    'weekly_cycle_label': 'Dunkle Woche — 7T',
    'chronicle.title': 'Chronik des Zitadellenfürsten',
    'panic.title': 'Formation blockiert!',
    'panic.desc': 'Keine Züge mehr möglich. Rette den Trupp oder starte einen Panikangriff (-20% SCH).',
    'nav.barracks': 'Kaserne',
    'nav.forge': 'Schmiede',
    'nav.citadel': 'Zitadelle',
    'nav.shop': 'Laden',
    'seal_0': 'Ohne Siegel',
    'seal_1': 'Dunkles Siegel I',
    'seal_2': 'Dunkles Siegel II',
    'seal_3': 'Dunkles Siegel III',
    'bld_keep_name': 'Bergfried',
    'bld_keep_desc': 'Erhöht Anführer-LP, Goldbonus und schaltet Kapitel frei.',
    'bld_altar_name': 'Altar der Finsternis',
    'bld_altar_desc': 'Sammelt offline Splitter (bis 8 Std.) und erhöht Wut.',
    'bld_parade_name': 'Exerzierplatz',
    'bld_parade_desc': 'Gewährt Starteinheiten und Chance auf Rang 4.',
    'bld_archivist_name': 'Turm des Archivars',
    'bld_archivist_desc': 'Bewahrt das Bestiarium und belohnt neue Ränge.',
    'settings.title': 'Einstellungen',
    'settings.lang': 'Sprache',
    'settings.sound': 'Ton'
  },

  // =========================================================================
  // 6. ФРАНЦУЗСКИЙ ЯЗЫК (FRANÇAIS)
  // =========================================================================
  fr: {
    'game.title': '2048 : Citadelle des Ténèbres',
    'ui.nextUnit': 'Suivant :',
    'ui.campaignTitle': 'Campagne Sombre',
    'lvl_short': 'Niv.',
    'day_short': 'Jour',
    'chapter_short': 'Chapitre',
    'wave_label': 'Vague',
    'upgrade': 'Améliorer',
    'max_level': 'NIV. MAX',
    'claim_shards': 'Récolter éclats',
    'claim': 'Réclamer',
    'equipped': 'Équipé',
    'equip': 'Équiper',
    'open_chest': 'Ouvrir le coffre',
    'forge_no_surplus': 'Aucun fragment excédentaire (50+ requis).',
    'save_profile': 'Enregistrer',
    'lord_level': 'Niveau du Seigneur',
    'default_lord_name': 'Seigneur de la Citadelle',
    'weekly_cycle_label': 'Semaine Sombre — 7j',
    'chronicle.title': 'Chronique du Seigneur',
    'panic.title': 'Formation bloquée !',
    'panic.desc': 'Plus aucun mouvement. Sauvez l’escouade ou lancez un assaut de panique (-20% dégâts).',
    'nav.barracks': 'Caserne',
    'nav.forge': 'Forge',
    'nav.citadel': 'Citadelle',
    'nav.shop': 'Boutique',
    'seal_0': 'Sans sceau',
    'seal_1': 'Sceau Sombre I',
    'seal_2': 'Sceau Sombre II',
    'seal_3': 'Sceau Sombre III',
    'bld_keep_name': 'Donjon',
    'bld_keep_desc': 'Augmente les PV du chef, le bonus d’or et ouvre les Chapitres.',
    'bld_altar_name': 'Autel des Ténèbres',
    'bld_altar_desc': 'Récolte des Éclats hors ligne (8h max) et accélère la Fureur.',
    'bld_parade_name': 'Terrain d’Entraînement',
    'bld_parade_desc': 'Donne des unités au départ et une chance de rang 4.',
    'bld_archivist_name': 'Tour de l’Archiviste',
    'bld_archivist_desc': 'Garde le Bestiaire et récompense les nouveaux rangs.',
    'settings.title': 'Paramètres',
    'settings.lang': 'Langue',
    'settings.sound': 'Son'
  },


  // =========================================================================
  // 7. ТУРЕЦКИЙ ЯЗЫК (TÜRKÇE)
  // =========================================================================
  tr: {
    'game.title': '2048: Karanlık Kale',
    'ui.nextUnit': 'Sonraki:',
    'ui.campaignTitle': 'Karanlık Sefer',
    'lvl_short': 'Sv.',
    'day_short': 'Gün',
    'chapter_short': 'Bölüm',
    'wave_label': 'Dalga',
    'upgrade': 'Geliştir',
    'max_level': 'MAKS. SEVİYE',
    'claim_shards': 'Parça topla',
    'claim': 'Al',
    'equipped': 'Dizilimde',
    'equip': 'Kuşan',
    'open_chest': 'Sandığı aç',
    'forge_no_surplus': 'Fazla parça yok (50+ gerekli).',
    'save_profile': 'Profili kaydet',
    'lord_level': 'Lord Seviyesi',
    'default_lord_name': 'Kale Lordu',
    'weekly_cycle_label': 'Karanlık Hafta — 7g',
    'chronicle.title': 'Kale Lordu Kroniği',
    'panic.title': 'Dizilim kilitlendi!',
    'panic.desc': 'Hamle kalmadı. Birliği kurtar veya panik saldırısı başlat (-%20 hasar).',
    'nav.barracks': 'Kışla',
    'nav.forge': 'Demirhane',
    'nav.citadel': 'Kale',
    'nav.shop': 'Dükkan',
    'seal_0': 'Mühürsüz',
    'seal_1': 'Karanlık Mühür I',
    'seal_2': 'Karanlık Mühür II',
    'seal_3': 'Karanlık Mühür III',
    'bld_keep_name': 'Başkule',
    'bld_keep_desc': 'Lider CAN’ını, altın bonusunu artırır ve Bölümleri açar.',
    'bld_altar_name': 'Karanlık Sunak',
    'bld_altar_desc': 'Çevrimdışı Parça toplar (en fazla 8s) ve Öfkeyi hızlandırır.',
    'bld_parade_name': 'Eğitim Alanı',
    'bld_parade_desc': 'Savaş başında asker ve rütbe 4 şansı verir.',
    'bld_archivist_name': 'Arşivci Kulesi',
    'bld_archivist_desc': 'Canavar Kitabını tutar ve yeni rütbeleri ödüllendirir.',
    'settings.title': 'Ayarlar',
    'settings.lang': 'Dil',
    'settings.sound': 'Ses'
  },

  // =========================================================================
  // 8. КИТАЙСКИЙ УПРОЩЁННЫЙ (简体中文)
  // =========================================================================
  zh: {
    'game.title': '2048：黑暗堡垒',
    'ui.nextUnit': '下一个：',
    'ui.campaignTitle': '黑暗远征',
    'lvl_short': '等级',
    'day_short': '第',
    'chapter_short': '第',
    'wave_label': '波次',
    'upgrade': '升级',
    'max_level': '已满级',
    'claim_shards': '收集碎片',
    'claim': '领取',
    'equipped': '已上阵',
    'equip': '上阵',
    'open_chest': '开启宝箱',
    'forge_no_surplus': '没有多余碎片（需要50个以上）。',
    'save_profile': '保存资料',
    'lord_level': '领主等级',
    'default_lord_name': '堡垒领主',
    'weekly_cycle_label': '黑暗周赛 — 7天',
    'chronicle.title': '堡垒领主编年史',
    'panic.title': '阵型已锁定！',
    'panic.desc': '已无可用步数。使用战术拯救阵型或发动恐慌强攻（伤害-20%）。',
    'nav.barracks': '兵营',
    'nav.forge': '铁匠铺',
    'nav.citadel': '堡垒',
    'nav.shop': '商店',
    'seal_0': '无封印',
    'seal_1': '黑暗封印 I',
    'seal_2': '黑暗封印 II',
    'seal_3': '黑暗封印 III',
    'bld_keep_name': '主堡',
    'bld_keep_desc': '提升统帅生命、金币加成并解锁新章节。',
    'bld_altar_name': '黑暗祭坛',
    'bld_altar_desc': '离线收集碎片（最多8小时）并加快怒气获取。',
    'bld_parade_name': '练兵场',
    'bld_parade_desc': '开局提供初始士兵并提高4级兵生成概率。',
    'bld_archivist_name': '档案高塔',
    'bld_archivist_desc': '记录怪物图鉴并发放首次解锁军衔奖励。',
    'settings.title': '设置',
    'settings.lang': '语言',
    'settings.sound': '音效'
  },


  // =========================================================================
  // 9. ЯПОНСКИЙ ЯЗЫК (日本語)
  // =========================================================================
  ja: {
    'game.title': '2048：暗黒の城塞',
    'ui.nextUnit': '次の兵：',
    'ui.campaignTitle': '暗黒遠征',
    'lvl_short': 'Lv.',
    'day_short': '日目',
    'chapter_short': '第',
    'wave_label': 'ウェーブ',
    'upgrade': '強化',
    'max_level': '最大レベル',
    'claim_shards': '欠片を回収',
    'claim': '受取',
    'equipped': '編成中',
    'equip': '編成',
    'open_chest': '宝箱を開ける',
    'forge_no_surplus': '余剰の欠片がありません（50個以上必要）。',
    'save_profile': '保存する',
    'lord_level': '領主レベル',
    'default_lord_name': '城塞の領主',
    'weekly_cycle_label': '闇の週間リーグ — 7日',
    'chronicle.title': '城塞領主年代記',
    'panic.title': '陣形が膠着！',
    'panic.desc': '移動できる手がありませ ん。戦術で陣形を救うかパニック突撃（攻撃-20%）を行います。',
    'nav.barracks': '兵舎',
    'nav.forge': '鍛冶屋',
    'nav.citadel': '城塞',
    'nav.shop': '商店',
    'seal_0': '封印なし',
    'seal_1': '闇の封印 I',
    'seal_2': '闇の封印 II',
    'seal_3': '闇の封印 III',
    'bld_keep_name': '主塔',
    'bld_keep_desc': '指揮官HPとゴールド獲得量を増やし新章を解放。',
    'bld_altar_name': '闇の祭壇',
    'bld_altar_desc': 'オフラインで欠片を収集(最大8時間)し怒り獲得加速。',
    'bld_parade_name': '訓練場',
    'bld_parade_desc': '戦闘開始時の兵士とランク4出現率を付与。',
    'bld_archivist_name': '記録官の塔',
    'bld_archivist_desc': '魔物図鑑を保管し初ランク解放報酬を授与。',
    'settings.title': '設定',
    'settings.lang': '言語',
    'settings.sound': 'サウンド'
  },

  // =========================================================================
  // 10. КОРЕЙСКИЙ ЯЗЫК (한국어)
  // =========================================================================
  ko: {
    'game.title': '2048: 어둠의 성채',
    'ui.nextUnit': '다음 병력:',
    'ui.campaignTitle': '어둠의 원정',
    'lvl_short': 'Lv.',
    'day_short': '일차',
    'chapter_short': '제',
    'wave_label': '웨이브',
    'upgrade': '강화',
    'max_level': '최대 레벨',
    'claim_shards': '파편 수집',
    'claim': '받기',
    'equipped': '배치됨',
    'equip': '배치',
    'open_chest': '상자 열기',
    'forge_no_surplus': '남는 조각이 없습니다 (50개 이상 필요).',
    'save_profile': '프로필 저장',
    'lord_level': '영주 레벨',
    'default_lord_name': '성채의 영주',
    'weekly_cycle_label': '어둠의 주간 — 7일',
    'chronicle.title': '성채 영주 연대기',
    'panic.title': '진형이 막혔습니다!',
    'panic.desc': '이동할 수 있는 수가 없습니다. 전술로 구출하거나 공황 돌격(-20% 피해)을 감행하세요.',
    'nav.barracks': '병영',
    'nav.forge': '대장간',
    'nav.citadel': '성채',
    'nav.shop': '상점',
    'seal_0': '봉인 없음',
    'seal_1': '어둠의 인장 I',
    'seal_2': '어둠의 인장 II',
    'seal_3': '어둠의 인장 III',
    'bld_keep_name': '아성',
    'bld_keep_desc': '지휘관 HP와 골드 보너스를 높이고 새 챕터를 엽니다.',
    'bld_altar_name': '어둠의 제단',
    'bld_altar_desc': '오프라인 파편 수집(최대 8시간) 및 분노 획득 가속.',
    'bld_grounds_name': '훈련장',
    'bld_parade_name': '훈련장',
    'bld_parade_desc': '전투 시작 시 병력과 4등급 등장 확률을 부여합니다.',
    'bld_archivist_name': '기록관의 탑',
    'bld_archivist_desc': '괴물 도감을 보관하고 첫 등급 달성 보상을 줍니다.',
    'settings.title': '설정',
    'settings.lang': '언어',
    'settings.sound': '사운드'
  }
};

// Общие ключи справочников config.js (Полководцы, Сундуки, Лиги, Достижения, Ранги)
const CONFIG_KEYS_EXTRA = {
  ru: {
    leader_mordred_name: 'Сэр Мордред', leader_malakor_name: 'Некромант Малакор',
    leader_astrid_name: 'Валькирия Астрид', leader_cassian_name: 'Инквизитор Кассиан',
    chest_recruit_n: 'Сундук Рекрута', chest_recruit_d: 'Содержит 5–12 фрагментов бойцов и шанс осколка полководца.',
    chest_veteran_n: 'Сундук Ветерана', chest_veteran_d: 'Содержит 15–30 фрагментов. Гарант эпического бойца каждые 5 открытий.',
    chest_reliquary_n: 'Реликварий Тьмы', chest_reliquary_d: 'Содержит 40–75 фрагментов и Слитки. Гарант легенды каждые 10 открытий.',
    league_ash: 'Лига Пепла', league_iron: 'Железный Бастион',
    league_obsidian: 'Обсидиановый Орден', league_immortal: 'Трон Бессмертных',
    ach_waves_n: 'Покоритель волн', ach_bosses_n: 'Убийца боссов',
    ach_siege_n: 'Защитник осады', ach_merges_n: 'Мастер слияний',
    ach_rank_n: 'Высший ранг строя', ach_gold_n: 'Казначей Цитадели',
    ach_warcry_n: 'Глас войны', ach_quests_n: 'Верный вассал',
    rank_2: 'Ополченец', rank_4: 'Пращник', rank_8: 'Копейщик', rank_16: 'Арбалетчик',
    rank_32: 'Латник', rank_64: 'Боевой маг', rank_128: 'Паладин', rank_256: 'Баллиста',
    rank_512: 'Архимаг Бездны', rank_1024: 'Тёмный Колосс', rank_2048: 'Аватар Цитадели'
  },
  en: {
    leader_mordred_name: 'Sir Mordred', leader_malakor_name: 'Necromancer Malakor',
    leader_astrid_name: 'Valkyrie Astrid', leader_cassian_name: 'Inquisitor Cassian',
    chest_recruit_n: 'Recruit Chest', chest_recruit_d: 'Contains 5–12 unit fragments and a chance for a leader shard.',
    chest_veteran_n: 'Veteran Chest', chest_veteran_d: 'Contains 15–30 fragments. Epic unit guaranteed every 5 opens.',
    chest_reliquary_n: 'Dark Reliquary', chest_reliquary_d: 'Contains 40–75 fragments and Ingots. Legendary guaranteed every 10 opens.',
    league_ash: 'Ash League', league_iron: 'Iron Bastion',
    league_obsidian: 'Obsidian Order', league_immortal: 'Immortal Throne',
    ach_waves_n: 'Wave Conqueror', ach_bosses_n: 'Boss Slayer',
    ach_siege_n: 'Siege Defender', ach_merges_n: 'Merge Master',
    ach_rank_n: 'Supreme Rank', ach_gold_n: 'Citadel Treasurer',
    ach_warcry_n: 'Voice of War', ach_quests_n: 'Loyal Vassal',
    rank_2: 'Militia', rank_4: 'Slinger', rank_8: 'Spearman', rank_16: 'Crossbowman',
    rank_32: 'Footman', rank_64: 'Battle Mage', rank_128: 'Paladin', rank_256: 'Ballista',
    rank_512: 'Abyss Archmage', rank_1024: 'Dark Colossus', rank_2048: 'Citadel Avatar'
  }
};

// Генератор локализованных названий и навыков для 55 карточек бойцов (u{rank}_{variant}_{n|s})
function resolveUnitCardKey(key, lang) {
  const match = /^u(\d+)_(base|alt[1-4])_(n|s|l)$/.exec(key);
  if (!match) return null;
  const [, rank, variant, kind] = match;
  const rankName = t(`rank_${rank}`);
  const isRu = lang === 'ru';
  const tagsRu = { base: 'Строя', alt1: 'Тени', alt2: 'Крови', alt3: 'Рун', alt4: 'Бездны' };
  const tagsEn = { base: 'Vanguard', alt1: 'Shadow', alt2: 'Blood', alt3: 'Rune', alt4: 'Abyss' };
  if (kind === 'n') {
    return isRu ? `${rankName} ${tagsRu[variant]}` : `${tagsEn[variant]} ${rankName}`;
  }
  return isRu ? `Боевой навык ранга ${rank}` : `Rank ${rank} combat skill`;
}


// Проверка, поддерживается ли переданный код языка
function normalizeLangCode(rawCode) {
  if (!rawCode || typeof rawCode !== 'string') return 'ru';
  const shortCode = rawCode.toLowerCase().trim().slice(0, 2);
  const exists = SUPPORTED_LANGUAGES.some((item) => item.code === shortCode);
  return exists ? shortCode : 'ru';
}

// Автоопределение языка из сохранения, SDK площадки или браузера
export function initI18n(savedLang = null, sdkLang = null) {
  const detected = savedLang || sdkLang || navigator.language || 'ru';
  currentLang = normalizeLangCode(detected);
  return currentLang;
}

// Ручное переключение языка интерфейса
export function setLanguage(langCode) {
  currentLang = normalizeLangCode(langCode);
  return currentLang;
}

// Получение текущего кода языка
export function getLanguage() {
  return currentLang;
}

// Получение перевода по ключу с подстановкой параметров {0}, {1}...
export function t(key, ...params) {
  const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.ru;
  const extra = CONFIG_KEYS_EXTRA[currentLang] || CONFIG_KEYS_EXTRA.en;
  let text =
    dict[key] ??
    extra[key] ??
    TRANSLATIONS.ru[key] ??
    CONFIG_KEYS_EXTRA.ru[key] ??
    resolveUnitCardKey(key, currentLang);

  if (!text) return key;

  if (params.length > 0) {
    params.forEach((val, idx) => {
      text = text.replace(`{${idx}}`, String(val));
    });
  }
  return text;
}
