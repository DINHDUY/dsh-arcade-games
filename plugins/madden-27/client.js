// Madden 27 — a client panel plugin: an arcade American-football game
// presented as a native Harness Web UI panel. Perspective "in the
// game" camera behind the offense; solo or two-player on one keyboard
// (P1 offense, P2 defense). Passing is button-driven: hold 1/2/3 to
// charge a pass to that receiver (the longer the hold, the deeper the
// route and throw). The defense plays man coverage — every defender
// guards one specific offensive player. Plays are called before the
// snap (routes, run, or a punt on fourth down that hands the rivals a
// scripted return drive); after a touchdown the offense chooses a
// timing-based extra point or a played two-point conversion. Running
// out of bounds ends the play, spotted where the runner crossed. The
// field is rendered realistically: mow-striped turf, hash marks, goal
// posts, a crowd-filled stadium bowl, uniformed players with numbers
// and shadows, and a broadcast-style score bar. Everything
// (game loop, rendering, input) runs in the browser; the host side is
// a stub. Left-nav entry (sidebar.panellist, order 111) plus a
// main-area panel.
window.__ModuleLoader__.load({
  id: '@local/madden-27',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'madden27.panel';
    const PANEL_ID = 'madden-27';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Madden 27',
        title: 'Madden 27',
        controls:
          'P1: WASD · Space juke · hold 1/2/3 pass — P2: arrows · / switch',
        home: 'HOME',
        away: 'RIVALS',
        quarter: 'Q',
        d1: '1ST',
        d2: '2ND',
        d3: '3RD',
        d4: '4TH',
        down: 'DOWN',
        juke: 'JUKE',
        modeSolo: 'PRESS 1 — SOLO',
        modeTwo: 'PRESS 2 — TWO PLAYER',
        touchdown: 'TOUCHDOWN!',
        extraPoint: 'EXTRA POINT GOOD',
        firstDown: 'FIRST DOWN!',
        turnover: 'TURNOVER ON DOWNS',
        rivalsScore: 'RIVALS SCORE!',
        intercept: 'INTERCEPTED',
        incomplete: 'INCOMPLETE',
        safety: 'SAFETY!',
        endQuarter: 'END OF QUARTER',
        half: 'HALF TIME',
        final: 'FINAL',
        victory: 'VICTORY!',
        defeat: 'DEFEAT',
        tie: 'GAME TIED',
        points: 'POINTS',
        best: 'BEST',
        pressStart: 'PRESS ENTER TO START',
        controlsTouch: 'Drag to move · hold 1/2/3 to pass · tap JUKE',
        pressStartTouch: 'TAP TO START',
        modeSoloTouch: 'TAP — SOLO',
        modeTwoTouch: 'TAP — TWO PLAYER',
        callRunTouch: 'RUN PLAY',
        callShortTouch: 'SHORT ROUTES',
        callDeepTouch: 'DEEP ROUTES',
        callBalancedTouch: 'BALANCED',
        puntTouch: 'PUNT',
        snapTouch: 'TAP TO SNAP',
        callXPTouch: 'TAP — EXTRA POINT (+1)',
        call2ptTouch: 'TAP — TWO-POINT (+2)',
        xpTimingTouch: 'TIME THE KICK — TAP',
        playAgainTouch: 'TAP TO PLAY AGAIN',
        playcall: 'PLAY CALL',
        callRun: 'R — RUN PLAY',
        callShort: 'Q — SHORT ROUTES',
        callDeep: 'D — DEEP ROUTES',
        callBalanced: 'B — BALANCED',
        snap: 'ENTER — SNAP THE BALL',
        callXP: 'K — EXTRA POINT (+1)',
        call2pt: '2 — TWO-POINT CONVERSION (+2)',
        xpBad: 'EXTRA POINT NO GOOD',
        convGood: 'CONVERSION GOOD! +2',
        convBad: 'CONVERSION FAILED',
        convTry: '2-PT TRY',
        pass: 'PASS',
        punt: 'P — PUNT',
        touchback: 'TOUCHBACK',
        rivalsBall: 'RIVALS BALL',
        homeBall: 'HOME BALL',
        xpTiming: 'TIME THE KICK — PRESS K',
        outOfBounds: 'OUT OF BOUNDS',
        gameOver: 'GAME OVER',
        playAgain: 'PRESS ENTER TO PLAY AGAIN',
      },

      zh: {
        'panel.label': '麦登橄榄球 27',
        title: '麦登橄榄球 27',
        controls:
          'P1：WASD 移动 · 空格闪避 · 按住 1/2/3 传球 — P2：方向键 · / 切换防守队员',
        home: '主队',
        away: '对手',
        quarter: '第',
        d1: '一档',
        d2: '二档',
        d3: '三档',
        d4: '四档',
        down: '档',
        juke: '闪避',
        modeSolo: '按 1 — 单人模式',
        modeTwo: '按 2 — 双人模式',
        touchdown: '触地得分！',
        extraPoint: '附加分命中',
        firstDown: '首攻成功！',
        turnover: '四档转换失败，球权转换',
        rivalsScore: '对手得分！',
        intercept: '被拦截！',
        incomplete: '传球未完成',
        safety: '安全分！',
        endQuarter: '本节结束',
        half: '中场休息',
        final: '比赛结束',
        victory: '胜利！',
        defeat: '失利',
        tie: '战平',
        points: '得分',
        best: '最高',
        pressStart: '按回车键开始',
        controlsTouch: '拖动移动 · 按住1/2/3传球 · 点击JUKE',
        pressStartTouch: '点击开始',
        modeSoloTouch: '点击 — 单人',
        modeTwoTouch: '点击 — 双人',
        callRunTouch: '跑动进攻',
        callShortTouch: '短传路线',
        callDeepTouch: '长传路线',
        callBalancedTouch: '均衡',
        puntTouch: '弃踢',
        snapTouch: '点击开球',
        callXPTouch: '点击 — 附加分 (+1)',
        call2ptTouch: '点击 — 两分转换 (+2)',
        xpTimingTouch: '把握踢球时机 — 点击',
        playAgainTouch: '点击再来一局',
        playcall: '选择战术',
        callRun: 'R — 冲球战术',
        callShort: 'Q — 短传路线',
        callDeep: 'D — 长传路线',
        callBalanced: 'B — 均衡战术',
        snap: '回车键 — 开球',
        callXP: 'K — 附加射门 (+1)',
        call2pt: '2 — 两分转换 (+2)',
        xpBad: '附加射门未中',
        convGood: '两分转换成功！+2',
        convBad: '两分转换失败',
        convTry: '两分尝试',
        pass: '传球',
        punt: 'P — 弃踢',
        touchback: '底区接球',
        rivalsBall: '对手球权',
        homeBall: '主队球权',
        xpTiming: '把握时机 — 按 K 踢球',
        outOfBounds: '出界',
        gameOver: '游戏结束',
        playAgain: '按回车键再来一局',
      },

      ja: {
        'panel.label': 'マッデン 27',
        title: 'マッデン 27',
        controls:
          'P1：WASD 移動・Space ジューク・1/2/3 長押しパス — P2：矢印キー・/ 守備交代',
        home: 'HOME',
        away: 'RIVALS',
        quarter: 'Q',
        d1: '1st',
        d2: '2nd',
        d3: '3rd',
        d4: '4th',
        down: 'DOWN',
        juke: 'ジューク',
        modeSolo: '1キー — ソロ',
        modeTwo: '2キー — 2人プレイ',
        touchdown: 'タッチダウン！',
        extraPoint: 'エクストラポイント成功',
        firstDown: 'ファーストダウン！',
        turnover: 'ダウン転換失敗・ターンオーバー',
        rivalsScore: '敵チーム得点！',
        intercept: 'インターセプト！',
        incomplete: 'インコンプリート',
        safety: 'セーフティ！',
        endQuarter: 'クォーター終了',
        half: 'ハーフタイム',
        final: '決勝',
        victory: '勝利！',
        defeat: '敗北',
        tie: '引き分け',
        points: '得点',
        best: 'ベスト',
        pressStart: 'Enterキーでスタート',
        controlsTouch: 'ドラッグで移動 · 1/2/3長押しでパス · JUKEタップ',
        pressStartTouch: 'タップでスタート',
        modeSoloTouch: 'タップ — ソロ',
        modeTwoTouch: 'タップ — 2プレイヤー',
        callRunTouch: 'ランプレイ',
        callShortTouch: 'ショートルート',
        callDeepTouch: 'ディープルート',
        callBalancedTouch: 'バランス',
        puntTouch: 'パント',
        snapTouch: 'タップでスナップ',
        callXPTouch: 'タップ — エクストラポイント (+1)',
        call2ptTouch: 'タップ — 2ポイント変換 (+2)',
        xpTimingTouch: 'キックのタイミング — タップ',
        playAgainTouch: 'タップでもう一度',
        playcall: 'プレイコール',
        callRun: 'R — ランプレイ',
        callShort: 'Q — ショートルート',
        callDeep: 'D — ディープルート',
        callBalanced: 'B — バランス',
        snap: 'Enter — スナップ',
        callXP: 'K — エクストラポイント (+1)',
        call2pt: '2 — 2ポイント変換 (+2)',
        xpBad: 'エクストラポイント失敗',
        convGood: '2ポイント達成！+2',
        convBad: '2ポイント失敗',
        convTry: '2ポイント試行',
        pass: 'パス',
        punt: 'P — パント',
        touchback: 'タッチバック',
        rivalsBall: '敵チームのボール',
        homeBall: '自チームのボール',
        xpTiming: 'タイミングを合わせて K キー',
        outOfBounds: 'アウトオブバウンズ',
        gameOver: 'ゲームオーバー',
        playAgain: 'Enterキーでもう一度プレイ',
      },

      es: {
        'panel.label': 'Madden 27',
        title: 'Madden 27',
        controls:
          'P1: WASD · Espacio finta · mantén 1/2/3 pase — P2: flechas · / cambiar',
        home: 'LOCAL',
        away: 'RIVALES',
        quarter: 'Q',
        d1: '1º',
        d2: '2º',
        d3: '3º',
        d4: '4º',
        down: 'DOWN',
        juke: 'FINTA',
        modeSolo: 'PULSA 1 — SOLO',
        modeTwo: 'PULSA 2 — DOS JUGADORES',
        touchdown: '¡TOUCHDOWN!',
        extraPoint: 'PUNTO EXTRA LOGRADO',
        firstDown: '¡PRIMER DOWN!',
        turnover: 'PERDA EN EL DOWN 4',
        rivalsScore: '¡ANOTAN LOS RIVALES!',
        intercept: '¡INTERCEPCIÓN',
        incomplete: 'PASE INCOMPLETO',
        safety: '¡SAFETY!',
        endQuarter: 'FIN DEL PERIODO',
        half: 'DESCANSO',
        final: 'FINAL',
        victory: '¡VICTORIA!',
        defeat: 'DERROTA',
        tie: 'EMPATE',
        points: 'PUNTOS',
        best: 'RÉCORD',
        pressStart: 'PULSA INTRO PARA EMPEZAR',
        controlsTouch: 'Arrastra para mover · mantén 1/2/3 para pasar · toca JUKE',
        pressStartTouch: 'TOCA PARA EMPEZAR',
        modeSoloTouch: 'TOCA — SOLO',
        modeTwoTouch: 'TOCA — DOS JUGADORES',
        callRunTouch: 'JUGADA DE CARRERA',
        callShortTouch: 'RUTAS CORTAS',
        callDeepTouch: 'RUTAS LARGAS',
        callBalancedTouch: 'EQUILIBRADO',
        puntTouch: 'PUNT',
        snapTouch: 'TOCA PARA SERVIR',
        callXPTouch: 'TOCA — PENALTY (+1)',
        call2ptTouch: 'TOCA — DOS PUNTOS (+2)',
        xpTimingTouch: 'MIDE EL TIEMPO — TOCA',
        playAgainTouch: 'TOCA PARA JUGAR OTRA VEZ',
        playcall: 'LLAMADA DE JUGADA',
        callRun: 'R — JUGADA DE CARRERA',
        callShort: 'Q — RUTAS CORTAS',
        callDeep: 'D — RUTAS PROFUNDAS',
        callBalanced: 'B — EQUILIBRADO',
        snap: 'INTRO — SNAP',
        callXP: 'K — PUNTO EXTRA (+1)',
        call2pt: '2 — CONVERSIÓN DE 2 (+2)',
        xpBad: 'PUNTO EXTRA FALLADO',
        convGood: '¡CONVERSIÓN LOGRADA! +2',
        convBad: 'CONVERSIÓN FALLIDA',
        convTry: 'INTENTO DE 2',
        pass: 'PASE',
        punt: 'P — PATADA',
        touchback: 'TOUCHBACK',
        rivalsBall: 'BALÓN DE RIVALES',
        homeBall: 'BALÓN DE CASA',
        xpTiming: 'MIDE EL TIEMPO — PULSA K',
        outOfBounds: 'FUERA DE BANDAS',
        gameOver: 'FIN DE LA PARTIDA',
        playAgain: 'PULSA INTRO PARA JUGAR DE NUEVO',
      },

      fr: {
        'panel.label': 'Madden 27',
        title: 'Madden 27',
        controls:
          'P1 : WASD · Espace démarque · maintenir 1/2/3 passe — P2 : flèches · / changer',
        home: 'DOMICILE',
        away: 'RIVAUX',
        quarter: 'Q',
        d1: '1er',
        d2: '2e',
        d3: '3e',
        d4: '4e',
        down: 'DOWN',
        juke: 'DÉMARCHE',
        modeSolo: 'APPUYEZ SUR 1 — SOLO',
        modeTwo: 'APPUYEZ SUR 2 — DEUX JOUEURS',
        touchdown: 'TOUCHDOWN !',
        extraPoint: 'POINT SUPPLÉMENTÉ RÉUSSI',
        firstDown: 'PREMIER DOWN !',
        turnover: 'TURN OVER SUR DOWN',
        rivalsScore: 'LES RIVAUX MARQUENT !',
        intercept: 'INTERCEPTION',
        incomplete: 'PASSE MANQUÉE',
        safety: 'SAFETY !',
        endQuarter: 'FIN DE QUART-TEMPS',
        half: 'MI-TEMPS',
        final: 'FINAL',
        victory: 'VICTOIRE !',
        defeat: 'DÉFAITE',
        tie: 'MATCH NUL',
        points: 'POINTS',
        best: 'RECORD',
        pressStart: 'APPUYEZ SUR ENTRÉE POUR COMMENCER',
        controlsTouch: 'Glissez pour bouger · maintenez 1/2/3 pour passer · touchez JUKE',
        pressStartTouch: 'TOUCHEZ POUR COMMENCER',
        modeSoloTouch: 'TOUCHEZ — SOLO',
        modeTwoTouch: 'TOUCHEZ — DEUX JOUEURS',
        callRunTouch: 'JEU DE COURSE',
        callShortTouch: 'ROUTES COURTES',
        callDeepTouch: 'ROUTES LONGUES',
        callBalancedTouch: 'ÉQUILIBRÉ',
        puntTouch: 'PUNT',
        snapTouch: 'TOUCHEZ POUR ENGAGER',
        callXPTouch: 'TOUCHEZ — POINT BONUS (+1)',
        call2ptTouch: 'TOUCHEZ — DEUX POINTS (+2)',
        xpTimingTouch: 'DONNEZ LE TIMING — TOUCHEZ',
        playAgainTouch: 'TOUCHEZ POUR REJOUER',
        playcall: 'APPEL DE JEU',
        callRun: 'R — JEU DE COURSE',
        callShort: 'Q — ROUTES COURTES',
        callDeep: 'D — ROUTES PROFONDES',
        callBalanced: 'B — ÉQUILIBRÉ',
        snap: 'ENTRÉE — ENGAGEMENT',
        callXP: 'K — POINT EXTRA (+1)',
        call2pt: '2 — CONVERSION DE 2 (+2)',
        xpBad: 'POINT EXTRA MANQUÉ',
        convGood: 'CONVERSION RÉUSSIE ! +2',
        convBad: 'CONVERSION ÉCHOUÉE',
        convTry: 'essai de 2',
        pass: 'PASSE',
        punt: 'P — PUNT',
        touchback: 'TOUCHBACK',
        rivalsBall: 'BALLON AUX RIVAUX',
        homeBall: 'BALLON À DOMICILE',
        xpTiming: 'VISEZ LE MOMENT — APPUYEZ SUR K',
        outOfBounds: 'OUT OF BOUNDS',
        gameOver: 'FIN DE PARTIE',
        playAgain: 'APPUYEZ SUR ENTRÉE POUR REJOUER',
      },

      de: {
        'panel.label': 'Madden 27',
        title: 'Madden 27',
        controls:
          'P1: WASD · Leertaste Ausweichen · 1/2/3 halten für Pass — P2: Pfeile · / wechseln',
        home: 'HEIM',
        away: 'GEGNER',
        quarter: 'Q',
        d1: '1.',
        d2: '2.',
        d3: '3.',
        d4: '4.',
        down: 'DOWN',
        juke: 'AUSWEICHEN',
        modeSolo: 'TASTE 1 — SOLO',
        modeTwo: 'TASTE 2 — ZWEI SPIELER',
        touchdown: 'TOUCHDOWN!',
        extraPoint: 'EXTRA PUNKT GETROFFEN',
        firstDown: 'ERSTE DIVERSE!',
        turnover: 'DIVERSE-VERLUST',
        rivalsScore: 'GEGNER MARKIEREN!',
        intercept: 'ABGEFANGEN',
        incomplete: 'UNVOLLSTÄNDIG',
        safety: 'SAFETY!',
        endQuarter: 'ENDE DES VIERTELS',
        half: 'HALBZEIT',
        final: 'ENDSTAND',
        victory: 'SIEG!',
        defeat: 'NIEDERLAGE',
        tie: 'UNENTSCHIEDEN',
        points: 'PUNKTE',
        best: 'REKORD',
        pressStart: 'DRÜCKE ENTER ZUM STARTEN',
        controlsTouch: 'Ziehen zum Bewegen · 1/2/3 halten zum Passen · JUKE tippen',
        pressStartTouch: 'ZUM STARTEN TIPPEN',
        modeSoloTouch: 'TIPPEN — SOLO',
        modeTwoTouch: 'TIPPEN — ZWEI SPIELER',
        callRunTouch: 'LAUFSPIEL',
        callShortTouch: 'KURZE ROUTEN',
        callDeepTouch: 'LANGE ROUTEN',
        callBalancedTouch: 'AUSGEWOGEN',
        puntTouch: 'PUNT',
        snapTouch: 'ZUM SNAPPEN TIPPEN',
        callXPTouch: 'TIPPEN — EXTRA-PUNKT (+1)',
        call2ptTouch: 'TIPPEN — ZWEIPUNKTER (+2)',
        xpTimingTouch: 'TIMING PASSEN — TIPPEN',
        playAgainTouch: 'ZUM NEU STARTEN TIPPEN',
        playcall: 'SPILZUG-AUSWAHL',
        callRun: 'R — LAUFSPIELZUG',
        callShort: 'Q — KURZE ROUTEN',
        callDeep: 'D — TIEFE ROUTEN',
        callBalanced: 'B — AUSGEWOGEN',
        snap: 'ENTER — SNAP',
        callXP: 'K — EXTRA PUNKT (+1)',
        call2pt: '2 — ZWEIPUNKT-WERFUNG (+2)',
        xpBad: 'EXTRA PUNKT VERPASST',
        convGood: 'ZWEIPUNKT GELUNGEN! +2',
        convBad: 'ZWEIPUNKT GESCHEITERT',
        convTry: '2-PUNKT-VERSUCH',
        pass: 'PASS',
        punt: 'P — PUNT',
        touchback: 'TOUCHBACK',
        rivalsBall: 'BALLEN DER GEGNER',
        homeBall: 'HEIMBALL',
        xpTiming: 'TIMING — K DRÜCKEN',
        outOfBounds: 'OUT OF BOUNDS',
        gameOver: 'GAME OVER',
        playAgain: 'DRÜCKE ENTER FÜR EINE NEUE RUNDE',
      },

      ru: {
        'panel.label': 'Madden 27',
        title: 'Madden 27',
        controls:
          'P1: WASD · пробел юк · удерживайте 1/2/3 пас — P2: стрелки · / смена защитника',
        home: 'ДОМА',
        away: 'СОПЕРНИКИ',
        quarter: 'Q',
        d1: '1-я',
        d2: '2-я',
        d3: '3-я',
        d4: '4-я',
        down: 'ДАУН',
        juke: 'ЮК',
        modeSolo: 'КЛАВИША 1 — ОДИН',
        modeTwo: 'КЛАВИША 2 — ДВА ИГРОКА',
        touchdown: 'ТАЧДАУН!',
        extraPoint: 'ДОПОЛНИТЕЛЬНОЕ ОЧКО ЗАБИТО',
        firstDown: 'ПЕРВЫЙ ДАУН!',
        turnover: 'ТЕРЯЯ НА 4-М ДАУНЕ',
        rivalsScore: 'СОПЕРНИКИ ЗАБИРАЮТ!',
        intercept: 'ПЕРЕХВАТ',
        incomplete: 'НЕТОЧНЫЙ ПАС',
        safety: 'СЕЙФТИ!',
        endQuarter: 'КОНЕЦ ЧЕТВЕРТИ',
        half: 'ПЕРЕРЫВ',
        final: 'ФИНАЛ',
        victory: 'ПОБЕДА!',
        defeat: 'ПОРАЖЕНИЕ',
        tie: 'НИЧЬЯ',
        points: 'ОЧКИ',
        best: 'РЕКОРД',
        pressStart: 'НАЖМИТЕ ENTER, ЧТОБЫ НАЧАТЬ',
        controlsTouch: 'Тяните для движения · держите 1/2/3 для паса · коснитесь JUKE',
        pressStartTouch: 'НАЖМИТЕ, ЧТОБЫ НАЧАТЬ',
        modeSoloTouch: 'НАЖМИТЕ — ОДИН ИГРОК',
        modeTwoTouch: 'НАЖМИТЕ — ДВА ИГРОКА',
        callRunTouch: 'ЗАБЕГ',
        callShortTouch: 'КОРОТКИЕ МАРШРУТЫ',
        callDeepTouch: 'ДИЛИННЫЕ МАРШРУТЫ',
        callBalancedTouch: 'СБАЛАНСИРОВАННО',
        puntTouch: 'ПАНТ',
        snapTouch: 'НАЖМИТЕ — СНАП',
        callXPTouch: 'НАЖМИТЕ — ДОП ОЧКО (+1)',
        call2ptTouch: 'НАЖМИТЕ — ДВА ОЧКА (+2)',
        xpTimingTouch: 'ПОЙМАЙТЕ МОМЕНТ — НАЖМИТЕ',
        playAgainTouch: 'НАЖМИТЕ — ИГРАТЬ СНОВА',
        playcall: 'ВЫБОР ПЛЕЙ',
        callRun: 'R — ЗАБЕГ',
        callShort: 'Q — КОРОТКИЕ МАРШРУТЫ',
        callDeep: 'D — ДЛИННЫЕ МАРШРУТЫ',
        callBalanced: 'B — БАЛАНС',
        snap: 'ENTER — СНАП',
        callXP: 'K — ДОП. УДАР (+1)',
        call2pt: '2 — ДВУХОЧКОВАЯ ПЕРЕДАЧА (+2)',
        xpBad: 'ДОПОЛНИТЕЛЬНЫЙ УДАР ПРОМАХ',
        convGood: 'ПЕРЕДАЧА СОСТОЯЛАСЬ! +2',
        convBad: 'ПЕРЕДАЧА ПРОВАЛЕНА',
        convTry: 'ПОПЫТКА НА 2',
        pass: 'ПАС',
        punt: 'P — ПАНТ',
        touchback: 'ТАЧБЭК',
        rivalsBall: 'МЯЧ У СОПЕРНИКОВ',
        homeBall: 'МЯЧ ДОМАШНИХ',
        xpTiming: 'ПОЙМАЙТЕ МОМЕНТ — НАЖМИТЕ K',
        outOfBounds: 'В АУТ',
        gameOver: 'ИГРА ОКОНЧЕНА',
        playAgain: 'НАЖМИТЕ ENTER, ЧТОБЫ ИГРАТЬ СНОВА',
      },

      pt: {
        'panel.label': 'Madden 27',
        title: 'Madden 27',
        controls:
          'P1: WASD · Espaço finta · segure 1/2/3 passe — P2: setas · / trocar',
        home: 'CASA',
        away: 'RIVAIS',
        quarter: 'Q',
        d1: '1º',
        d2: '2º',
        d3: '3º',
        d4: '4º',
        down: 'DOWN',
        juke: 'FINTA',
        modeSolo: 'PREMA 1 — SOLO',
        modeTwo: 'PREMA 2 — DOIS JOGADORES',
        touchdown: 'TOUCHDOWN!',
        extraPoint: 'PONTO EXTRA CONVERTIDO',
        firstDown: 'PRIMEIRO DOWN!',
        turnover: 'PERDA NO 4º DOWN',
        rivalsScore: 'RIVAIS MARCAM!',
        intercept: 'INTERCEPTADO',
        incomplete: 'PASSE INCOMPLETO',
        safety: 'SAFETY!',
        endQuarter: 'FIM DO PERÍODO',
        half: 'INTERVALO',
        final: 'FINAL',
        victory: 'VITÓRIA!',
        defeat: 'DERROTA',
        tie: 'EMPATE',
        points: 'PONTOS',
        best: 'RECORDE',
        pressStart: 'PREMA ENTER PARA COMEÇAR',
        controlsTouch: 'Arraste para mover · segure 1/2/3 para passar · toque JUKE',
        pressStartTouch: 'TOQUE PARA COMEÇAR',
        modeSoloTouch: 'TOQUE — SOLO',
        modeTwoTouch: 'TOQUE — DOIS JOGADORES',
        callRunTouch: 'JOGADA DE CORRIDA',
        callShortTouch: 'ROTA CURTA',
        callDeepTouch: 'ROTA LONGA',
        callBalancedTouch: 'EQUILIBRADO',
        puntTouch: 'PUNT',
        snapTouch: 'TOQUE PARA SERVIR',
        callXPTouch: 'TOQUE — PONTO EXTRA (+1)',
        call2ptTouch: 'TOQUE — DOIS PONTOS (+2)',
        xpTimingTouch: 'MARCUE O TEMPO — TOQUE',
        playAgainTouch: 'TOQUE PARA JOGAR DE NOVO',
        playcall: 'CHAMADA DE JOGADA',
        callRun: 'R — JOGADA DE CORRIDA',
        callShort: 'Q — ROTAS CURTAS',
        callDeep: 'D — ROTAS PROFUNDAS',
        callBalanced: 'B — EQUILIBRADO',
        snap: 'ENTER — SNAP',
        callXP: 'K — PONTO EXTRA (+1)',
        call2pt: '2 — CONVERSÃO DE 2 (+2)',
        xpBad: 'PONTO EXTRA FALHOU',
        convGood: 'CONVERSÃO BEM SUCEDIDA! +2',
        convBad: 'CONVERSÃO FALHOU',
        convTry: 'TENTATIVA DE 2',
        pass: 'PASSE',
        punt: 'P — PUNT',
        touchback: 'TOUCHBACK',
        rivalsBall: 'BOLA DOS RIVAIS',
        homeBall: 'BOLA DA CASA',
        xpTiming: 'ACERTE O TEMPO — PREMA K',
        outOfBounds: 'FORA',
        gameOver: 'FIM DE JOGO',
        playAgain: 'PREMA ENTER PARA JOGAR DE NOVO',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    let T = (key) => key;
    function tk(key) {
      try {
        return T(key);
      } catch {
        return key;
      }
    }

    // ------------------------------------------------------------------
    // Touch / device detection. The game is keyboard-driven; on touch
    // devices we add tap/drag controls and swap the key-hint wording.
    // ------------------------------------------------------------------
    function touchCapable() {
      if (typeof window === 'undefined') return false;
      if ('ontouchstart' in window) return true;
      return (
        typeof navigator !== 'undefined' &&
        (navigator.maxTouchPoints || 0) > 0
      );
    }

    function readDeviceInfo(el) {
      if (typeof window === 'undefined') {
        return {
          touch: false,
          coarse: false,
          phone: false,
          tablet: false,
          touchUI: false,
          panelW: 1280,
        };
      }
      const touch = touchCapable();
      const coarse = window.matchMedia
        ? window.matchMedia('(pointer: coarse)').matches
        : false;
      const panelW = (el && el.clientWidth) || window.innerWidth || 1280;
      const touchUI = touch || coarse;
      return {
        touch,
        coarse,
        panelW,
        touchUI,
        phone: touchUI && panelW < 600,
        tablet: touchUI && panelW >= 600,
      };
    }

    function useDeviceInfo(externalRef) {
      const ownRef = useRef(null);
      const rootRef = externalRef || ownRef;
      const [info, setInfo] = useState(() => readDeviceInfo(null));
      useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const update = () => setInfo(readDeviceInfo(rootRef.current));
        const mqs = [];
        if (window.matchMedia) {
          const mq = window.matchMedia('(pointer: coarse)');
          mqs.push(mq);
          if (mq.addEventListener) mq.addEventListener('change', update);
          else if (mq.addListener) mq.addListener(update);
        }
        window.addEventListener('resize', update);
        window.addEventListener('orientationchange', update);
        let ro = null;
        if (typeof ResizeObserver !== 'undefined' && rootRef.current) {
          ro = new ResizeObserver(update);
          ro.observe(rootRef.current);
        }
        return () => {
          for (const mq of mqs) {
            if (mq.removeEventListener) {
              mq.removeEventListener('change', update);
            } else if (mq.removeListener) {
              mq.removeListener(update);
            }
          }
          window.removeEventListener('resize', update);
          window.removeEventListener('orientationchange', update);
          if (ro) ro.disconnect();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return { ...info, rootRef };
    }

    // Set by the component render when touch UI is active.
    let touchUIFlag = false;

    // ------------------------------------------------------------------
    // Geometry. The field runs along +x: 10 yards of end zone, 100
    // yards of play, 10 more yards of end zone (120 total); laterally
    // y runs 0..40. The v2 camera sits CAM_BEHIND yards behind the ball
    // at CAM_H yards of height and projects the ground plane toward a
    // horizon, so the field recedes like a broadcast view from behind
    // the offense.
    // ------------------------------------------------------------------
    const W = 720;
    const HUD_H = 34;
    const STATUS_H = 26;
    const H = 300;
    const HORIZON = HUD_H + 40; // 74
    const FOCAL = 260; // px per (yard * focal / depth)
    const CAM_H = 6; // camera height in yards
    const CAM_BEHIND = 16; // camera distance behind the ball
    const GOAL_L = 10;
    const GOAL_R = 110;
    const FIELD_W = 40;
    const QUARTER_SECS = 60; // 1:00 per quarter, 4 quarters (arcade pace)

    const RUNNER_SPEED = 9.4; // yards / second
    const DEF_CTRL_SPEED = 9.4; // P2-controlled defender
    const JUKE_SPEED = 12.8;
    const JUKE_TIME = 0.5;
    const JUKE_COST = 35;
    const JUKE_REGEN = 16;
    const TACKLE_RADIUS = 1.05;
    const BLOCK_RADIUS = 1.3;
    const DEFENDER_COUNT = 8;
    const RECEIVER_COUNT = 3;
    const PASS_SPEED = 28; // yards / second
    const INTERCEPT_RADIUS = 1.2;
    const CATCH_RADIUS = 2.4;
    const CHARGE_MAX = 1.4; // seconds of hold for a full-depth pass
    const XP_SUCCESS = 0.9; // simulated extra point (rivals' drives)
    const XP_ZONE = 0.1; // half-width of the timing-kick sweet spot
    const XP_SPEED = 1.15; // marker sweeps per second
    const BREAK_RADIUS = 5.5; // defenders this close break on the ball

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    // ------------------------------------------------------------------
    // Touch control layout (game-space rectangles), shared by the touch
    // renderer and the pointer hit-tests.
    // ------------------------------------------------------------------
    const TOUCH_PAD = 5;
    const TOUCH_BTN_H = 26;
    const TOUCH_PASS_W = 54;
    const TOUCH_PASS_GAP = 8;
    const TOUCH_ROW_Y = H - TOUCH_BTN_H - TOUCH_PAD;
    function touchPassRect(i) {
      return {
        x: 10 + i * (TOUCH_PASS_W + TOUCH_PASS_GAP),
        y: TOUCH_ROW_Y,
        w: TOUCH_PASS_W,
        h: TOUCH_BTN_H,
      };
    }
    const TOUCH_JUKE_RECT = { x: W - 86, y: TOUCH_ROW_Y, w: 76, h: TOUCH_BTN_H };
    function inRect(x, y, r) {
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }
    // Menu mode-selection tap regions (match drawMenu text positions).
    const MODE_SOLO_RECT = { x: W / 2 - 130, y: HUD_H + 148 - 11, w: 260, h: 22 };
    const MODE_TWO_RECT = { x: W / 2 - 130, y: HUD_H + 172 - 11, w: 260, h: 22 };
    // Play-call option tap region for grid index i (two columns).
    function playcallOptionRect(i) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ox = W / 2 + (col === 0 ? -155 : 155);
      const oy = HUD_H + 96 + row * 32;
      return { x: ox - 95, y: oy - 13, w: 190, h: 26 };
    }
    const PLAYCALL_SNAP_RECT = { x: W / 2 - 140, y: 210, w: 280, h: 32 };
    // Convert-screen tap regions.
    const CONVERT_XP_RECT = { x: W / 2 - 150, y: HUD_H + 108 - 14, w: 300, h: 28 };
    const CONVERT_2PT_RECT = { x: W / 2 - 150, y: HUD_H + 138 - 14, w: 300, h: 28 };

    // High-score persistence (best point total). Guarded: private-mode
    // browsers throw on access, so failures degrade to session-only.
    const HIGH_KEY = 'dsh.madden27.highScore';
    function loadHigh() {
      try {
        const v = parseInt(window.localStorage.getItem(HIGH_KEY), 10);
        return Number.isFinite(v) && v > 0 ? v : 0;
      } catch {
        return 0;
      }
    }
    function saveHigh(value) {
      try {
        window.localStorage.setItem(HIGH_KEY, String(value));
      } catch {
        // Storage unavailable; keep the high score in memory only.
      }
    }

    // ------------------------------------------------------------------
    // Perspective projection. A world point (x along the field, y
    // lateral, z up) maps to screen space relative to the camera.
    // ------------------------------------------------------------------
    function project(g, x, y, z) {
      const d = x - g.camX;
      if (d < 1.3) return null;
      const s = FOCAL / d;
      return {
        x: W / 2 + (y - g.camY) * s,
        y: HORIZON + (CAM_H * FOCAL) / d - (z || 0) * s,
        s,
      };
    }

    function quad(ctx, g, x0, x1, y0, y1, fill) {
      const a = project(g, x0, y0, 0);
      const b = project(g, x1, y0, 0);
      const c = project(g, x1, y1, 0);
      const e = project(g, x0, y1, 0);
      if (!a || !b || !c || !e) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(e.x, e.y);
      ctx.closePath();
      ctx.fill();
    }

    function line3d(ctx, g, x0, y0, x1, y1, color, width) {
      const a = project(g, x0, y0, 0);
      const b = project(g, x1, y1, 0);
      if (!a || !b) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // ------------------------------------------------------------------
    // Game state. The ball carrier is whoever P1 controls: the QB at
    // the snap, or a receiver after a catch. In two-player mode P2
    // directly controls one defender (g.p2DefId).
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playcall | play | freeze | convert | over
        mode: 2, // 1 = solo, 2 = two player
        frame: 0,
        home: 0,
        away: 0,
        high: loadHigh(),
        quarter: 1,
        clock: QUARTER_SECS,
        down: 1,
        toGo: 10,
        spot: 25,
        startSpot: 25,
        camX: 9,
        camY: 20,
        shake: 0,
        carrier: null,
        qb: null,
        receivers: [],
        blockers: [],
        defenders: [],
        p2DefId: 5,
        ball: null,
        passLock: false,
        charge: null, // { idx, t } while a receiver pass button is held
        call: 'balanced', // last-called play, reused as the default
        conversion: null, // 'two' while a two-point try is being played
        xp: null, // { pos, dir } while the extra-point timing kick runs
        awaypos: null, // { beats, i, t } scripted rivals' possession
        lastDir: { x: 1, y: 0 },
        juke: 0,
        stamina: 100,
        msg: null,
        freezeT: 0,
        nextDrive: false,
        pressedStart: false,
        keys: {},
      };
      return g;
    }

    function fmtClock(secs) {
      const s = Math.max(0, Math.ceil(secs));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    function downLabel(g) {
      return tk('d' + Math.min(4, g.down));
    }

    // Receiver routes: 'go' runs straight deep, 'out' breaks to the
    // sideline, 'slant' cuts across the middle, 'post' angles to the
    // goal posts. breakX is where the route breaks downfield.
    function breakTarget(r) {
      switch (r.route) {
        case 'out':
          return { x: r.breakX, y: r.y < 20 ? 4 : 36 };
        case 'slant':
          return { x: r.breakX + 12, y: 20 };
        case 'post':
          return { x: GOAL_R, y: 20 };
        default:
          return { x: r.breakX, y: r.y };
      }
    }

    function startDrive(g) {
      g.spot = 25; // start each drive at own 25
      g.down = 1;
      g.toGo = 10;
      g.conversion = null;
      enterPlaycall(g);
    }

    // Between plays the player calls the next play: which routes the
    // receivers run, or a pure run block. Enter snaps the ball.
    function enterPlaycall(g) {
      g.state = 'playcall';
      g.ball = null;
      g.charge = null;
      g.carrier = null;
      g.qb = null;
      g.receivers = [];
      g.blockers = [];
      g.defenders = [];
      g.camX = clamp(g.spot - CAM_BEHIND, -4, 108);
      g.camY = 20;
    }

    // Play-call presets: the route set and blocker count chosen before
    // the snap. 'run' loads the line with extra blockers and sends the
    // receivers on shallow drags (play-action passing still possible).
    const PRESETS = {
      balanced: { routes: ['go', 'out', 'slant'], blockers: 4, depth: 1 },
      short: { routes: ['slant', 'out', 'slant'], blockers: 4, depth: 0.6 },
      deep: { routes: ['go', 'post', 'go'], blockers: 4, depth: 1 },
      run: { routes: ['out', 'out', 'slant'], blockers: 6, depth: 0.45 },
    };

    function startPlay(g) {
      g.startSpot = g.spot;
      g.juke = 0;
      g.ball = null;
      g.passLock = false;
      g.charge = null;
      g.shake = 0;

      // The QB sets up in the pocket; the carrier starts as the QB.
      // Gain is measured from the QB's actual position so the deep
      // pocket doesn't hand out free yards.
      g.qb = {
        role: 'qb',
        num: 1 + Math.floor(Math.random() * 19),
        x: g.spot - 3.5,
        y: 20,
        vx: 0,
        vy: 0,
      };
      g.carrier = g.qb;
      g.startSpot = g.qb.x;

      // Three receivers line up wide and run the called routes. Each
      // carries its "button" key (1/2/3) used for charge-passing.
      const preset = PRESETS[g.call] || PRESETS.balanced;
      g.receivers = [];
      for (let i = 0; i < RECEIVER_COUNT; i++) {
        const route = preset.routes[i];
        const y = i === 0 ? 8 : i === 1 ? 20 : 32;
        let breakX;
        if (route === 'go') {
          breakX = GOAL_R + 2; // vertical stretch all the way downfield
        } else if (route === 'slant') {
          breakX = g.spot + 2 + 7 * preset.depth;
        } else {
          breakX = g.spot + 3 + (6 + Math.random() * 8) * preset.depth;
        }
        g.receivers.push({
          role: 'receiver',
          key: String(i + 1),
          num: 10 + Math.floor(Math.random() * 80),
          route,
          x: g.spot,
          y,
          vx: 0,
          vy: 0,
          spd: 8.8,
          breakX,
          phase: 'run',
          bx: 0,
          by: 0,
        });
      }

      // Offensive blockers sit between the QB and the rushers.
      g.blockers = [];
      for (let i = 0; i < preset.blockers; i++) {
        g.blockers.push({
          role: 'blocker',
          num: 50 + Math.floor(Math.random() * 30),
          x: g.spot - 0.5,
          y: 20 - ((preset.blockers - 1) * 5.5) / 2 + i * 5.5,
          spd: 8.6,
        });
      }

      // Defenders: two pass rushers set up a few yards ahead of the
      // pocket, six in coverage deeper downfield.
      g.defenders = [];
      for (let i = 0; i < DEFENDER_COUNT; i++) {
        const rusher = i < 2;
        const burner = !rusher && i >= DEFENDER_COUNT - 2;
        g.defenders.push({
          role: 'defender',
          id: i,
          rusher,
          num: 20 + Math.floor(Math.random() * 80),
          x: rusher
            ? g.spot + 3.5 + Math.random() * 1.5
            : g.spot + 6 + (i % 3) * 3 + Math.random() * 2,
          y: rusher ? 14 + i * 12 : 5 + ((i * 13) % 30) + Math.random() * 2,
          spd: burner
            ? 9.4 + Math.random() * 0.3
            : 7.3 + Math.random() * 1.5,
          stun: 0,
        });
      }
      g.p2DefId = clamp(g.p2DefId, 0, g.defenders.length - 1);

      // Man coverage: every defender is assigned to guard one specific
      // offensive player. The first two crash the QB as pass rushers;
      // the next three mirror the receivers; the rest stick to blockers
      // at the line.
      for (let i = 0; i < g.defenders.length; i++) {
        g.defenders[i].guard =
          i < 2
            ? g.qb
            : i < 5
              ? g.receivers[i - 2]
              : g.blockers[i - 5] || null;
      }

      // Snap the camera to the new formation so plays start framed.
      g.camX = clamp(g.spot - CAM_BEHIND, -4, 108);
      g.camY = 20;

      g.state = 'play';
    }

    function setMsg(g, text, secs) {
      g.msg = { text, t: secs };
    }

    function endGame(g) {
      g.state = 'over';
      if (g.home > g.high) {
        g.high = g.home;
        saveHigh(g.home);
      }
    }

    // Whistle: stop the play, show a message, and queue what happens
    // when the freeze expires.
    function whistle(g, text, opts) {
      g.state = 'freeze';
      g.freezeT = opts && opts.secs ? opts.secs : 1.4;
      g.nextDrive = !!(opts && opts.nextDrive);
      g.charge = null;
      setMsg(g, text, g.freezeT);
    }

    // Scoring after reaching the goal line. During a two-point try it
    // is worth 2 and ends the drive; otherwise it is a touchdown (+7)
    // and the offense chooses the conversion (kick or go for 2).
    function scoreTD(g) {
      g.shake = 5;
      g.ball = null;
      g.charge = null;
      if (g.conversion === 'two') {
        g.home += 2;
        g.conversion = null;
        whistle(g, tk('convGood'), { secs: 2, nextDrive: true });
        return;
      }
      g.home += 7;
      g.state = 'convert'; // choose XP kick or two-point try
    }

    // The extra point is a timing mini-game: a marker sweeps across a
    // bar and the kick is good when released inside the sweet spot.
    function startXp(g) {
      g.state = 'xp';
      g.xp = { pos: Math.random() * 0.25, dir: 1 };
    }

    function kickXp(g) {
      if (!g.xp) return;
      const good = Math.abs(g.xp.pos - 0.5) <= XP_ZONE;
      if (good) g.home += 1;
      g.xp = null;
      whistle(g, good ? tk('extraPoint') : tk('xpBad'), {
        secs: 1.8,
        nextDrive: true,
      });
    }

    // Two-point conversion: a single play from the 2-yard line. Reach
    // the goal line for +2; anything else ends the drive.
    function startTwoPoint(g) {
      g.conversion = 'two';
      g.spot = GOAL_R - 2;
      g.down = 1;
      g.toGo = 99; // the try ends on the whistle, not on downs
      startPlay(g);
    }

    // Punt on fourth down: kick it deep, then the rivals' returned
    // possession plays out as a scripted drive (they attack the left
    // end zone). A short punt gives them better field position and a
    // better shot at scoring; a touchback pins them at their own 20.
    function startPunt(g) {
      const dist = 32 + Math.random() * 16; // 32-48 yard punt
      let land = g.spot - dist;
      let tb = false;
      if (land <= GOAL_L) {
        land = GOAL_L + 20; // touchback: rivals start at their own 20
        tb = true;
      }
      land = clamp(land, GOAL_L, GOAL_R);
      g.call = 'balanced'; // a punt is not a route call

      const beats = [{ text: tk('punt'), secs: 1.1 }];
      beats.push({
        text:
          (tb ? tk('touchback') + ' · ' : '') +
          tk('rivalsBall') +
          ' @ ' +
          Math.round(land - GOAL_L),
        secs: 1.4,
      });

      // Simulate the rivals' drive toward the left goal line.
      let spot = land;
      let down = 1;
      let toGo = 10;
      for (;;) {
        const big = Math.random() < 0.12;
        const gain = big ? 8 + Math.random() * 9 : 1 + Math.random() * 7;
        spot -= gain;
        if (spot <= GOAL_L) {
          g.away += 7;
          beats.push({ text: tk('rivalsScore') + ' +7', secs: 1.6 });
          const xpGood = Math.random() < XP_SUCCESS;
          if (xpGood) g.away += 1;
          beats.push({
            text: xpGood ? tk('extraPoint') + ' +1' : tk('xpBad'),
            secs: 1.3,
          });
          break;
        }
        if (gain >= toGo) {
          beats.push({
            text: tk('rivalsBall') + ' · ' + tk('firstDown'),
            secs: 1.1,
          });
          down = 1;
          toGo = 10;
        } else {
          beats.push({
            text: tk('rivalsBall') + ' +' + Math.round(gain),
            secs: 0.9,
          });
          down += 1;
          toGo = Math.max(1, Math.ceil(toGo - gain));
          if (down > 4) {
            beats.push({ text: tk('turnover'), secs: 1.6 });
            break;
          }
        }
      }
      beats.push({ text: tk('homeBall'), secs: 1.2 });

      g.awaypos = { beats, i: 0, t: beats[0].secs };
      setMsg(g, beats[0].text, beats[0].secs);
      g.state = 'awaypos';
    }

    function onIntercept(g) {
      g.shake = 6;
      if (g.conversion === 'two') {
        g.conversion = null;
        whistle(g, tk('convBad'), { secs: 2, nextDrive: true });
        return;
      }
      g.away += 7;
      whistle(g, tk('intercept') + '! ' + tk('rivalsScore') + ' +7', {
        secs: 2.2,
        nextDrive: true,
      });
    }

    // The play is dead: apply the gain and downs, or end the drive.
    // `oob` marks a runner who stepped out of bounds — no safety, and
    // the ball is spotted where they crossed.
    function endPlay(g, oob) {
      // A two-point try ends on the first whistle.
      if (g.conversion === 'two') {
        g.conversion = null;
        g.shake = 4;
        whistle(g, tk('convBad'), { secs: 2, nextDrive: true });
        return;
      }
      const gain = g.carrier.x - g.startSpot;
      // Tackled in one's own end zone: safety.
      if (!oob && g.carrier.x < GOAL_L) {
        g.away += 2;
        g.shake = 5;
        whistle(g, tk('safety') + ' −2', { secs: 2, nextDrive: true });
        return;
      }
      const spotX = clamp(g.carrier.x, GOAL_L, GOAL_R - 0.5);
      if (gain >= g.toGo) {
        g.spot = spotX;
        g.down = 1;
        g.toGo = 10;
        g.shake = 3;
        whistle(g, tk('firstDown'), { secs: 1.3 });
        return;
      }
      g.down += 1;
      if (g.down > 4) {
        g.away += 7;
        g.shake = 5;
        whistle(g, tk('turnover') + ' · ' + tk('rivalsScore') + ' +7', {
          secs: 2.2,
          nextDrive: true,
        });
        return;
      }
      g.toGo = Math.max(1, Math.ceil(g.toGo - gain));
      g.spot = spotX;
      g.shake = oob ? 1.5 : 3;
      const prefix = oob
        ? tk('outOfBounds') + (gain > 0 ? ' · +' + Math.round(gain) : '') + ' · '
        : gain > 0
          ? '+' + Math.round(gain) + ' '
          : '';
      whistle(g, prefix + downLabel(g) + ' & ' + g.toGo, { secs: 1.2 });
    }

    function onTackle(g) {
      endPlay(g, false);
    }

    function onOutOfBounds(g) {
      endPlay(g, true);
    }

    function onIncomplete(g) {
      if (g.conversion === 'two') {
        g.conversion = null;
        whistle(g, tk('convBad'), { secs: 2, nextDrive: true });
        return;
      }
      g.down += 1;
      if (g.down > 4) {
        g.away += 7;
        whistle(g, tk('turnover') + ' · ' + tk('rivalsScore') + ' +7', {
          secs: 2.2,
          nextDrive: true,
        });
        return;
      }
      whistle(
        g,
        tk('incomplete') + ' · ' + downLabel(g) + ' & ' + g.toGo,
        { secs: 1.2 },
      );
    }

    function onQuarterEnd(g) {
      if (g.quarter >= 4) {
        endGame(g);
        return;
      }
      g.quarter += 1;
      g.clock = QUARTER_SECS;
      const text = g.quarter === 3 ? tk('half') : tk('endQuarter');
      whistle(g, text, { secs: 1.8, nextDrive: true });
    }

    // ------------------------------------------------------------------
    // Passing. Each receiver is a "button": keys 1/2/3. Pressing and
    // holding one targets that receiver and stretches their route
    // deeper — the longer the hold, the farther downfield the throw
    // travels. Releasing fires the ball with lead on the receiver; a
    // live defender under the flight can intercept it.
    // ------------------------------------------------------------------
    function startCharge(g, idx) {
      if (g.state !== 'play' || g.passLock || g.ball) return;
      if (g.charge) return;
      if (!g.carrier || g.carrier.role !== 'qb') return;
      if (!g.receivers[idx]) return;
      g.charge = { idx, t: 0 };
    }

    function releaseCharge(g, idx) {
      if (!g.charge || g.charge.idx !== idx) return;
      const r = g.receivers[idx];
      g.charge = null;
      if (!r) return;
      if (g.state !== 'play' || g.passLock || g.ball) return;
      if (!g.carrier || g.carrier.role !== 'qb') return;
      const dx = r.x - g.carrier.x;
      const dy = r.y - g.carrier.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 3) return; // too close to throw meaningfully
      const total = Math.max(0.35, dist / PASS_SPEED);
      // Lead the receiver slightly so passes are catchable on the run.
      const lx = clamp(r.x + r.vx * total * 0.7, 0.5, 119.5);
      const ly = clamp(r.y + r.vy * total * 0.7, 0.5, FIELD_W - 0.5);
      g.ball = {
        sx: g.carrier.x,
        sy: g.carrier.y,
        x: g.carrier.x,
        y: g.carrier.y,
        z: 0,
        tx: lx,
        ty: ly,
        t: 0,
        total,
        receiver: r,
        peak: 2.5 + dist * 0.09,
      };
      g.passLock = true;
    }

    function updateBall(g, dt) {
      const b = g.ball;
      if (!b) return;
      b.t += dt / b.total;
      const t = Math.min(1, b.t);
      b.x = b.sx + (b.tx - b.sx) * t;
      b.y = b.sy + (b.ty - b.sy) * t;
      b.z = Math.sin(Math.PI * t) * b.peak;

      // Interception: a live defender under a reachable ball — but
      // only when they are genuinely closer to it than the intended
      // receiver. Tight man coverage behind the receiver is not an
      // automatic pick; a pass that outruns its target is.
      const rec = b.receiver;
      const recDist = Math.hypot(rec.x - b.x, rec.y - b.y);
      // The ball must first clear the line: nobody picks it off right
      // out of the QB's hands while linemen are draped everywhere.
      const traveled = Math.hypot(b.x - b.sx, b.y - b.sy);
      for (const d of g.defenders) {
        if (d.stun > 0) continue;
        const dDist = Math.hypot(d.x - b.x, d.y - b.y);
        if (
          traveled >= 4 &&
          b.z < 3.2 &&
          dDist < INTERCEPT_RADIUS &&
          dDist < recDist
        ) {
          g.ball = null;
          onIntercept(g);
          return;
        }
      }

      if (b.t >= 1) {
        const r = b.receiver;
        if (Math.hypot(r.x - b.x, r.y - b.y) < CATCH_RADIUS) {
          // Caught: the receiver becomes the ball carrier.
          g.carrier = r;
          g.ball = null;
        } else {
          g.ball = null;
          onIncomplete(g);
        }
      }
    }

    // ------------------------------------------------------------------
    // AI: receivers run routes, blockers seek defenders, defenders
    // play man coverage on their assignment (only breaking on the
    // ball when close to its flight). In two player mode the P2-
    // controlled defender is driven by the keys.
    // ------------------------------------------------------------------
    function updateReceivers(g, dt) {
      for (const r of g.receivers) {
        let tx = r.x;
        let ty = r.y;
        const charged = g.charge && g.receivers[g.charge.idx] === r;
        if (charged) {
          // While the receiver's button is held, the route stretches
          // deep: they keep running straight downfield.
          tx = GOAL_R + 2;
          ty = r.y;
        } else if (r.phase === 'run') {
          tx = r.breakX;
          ty = r.y;
          if (r.x >= r.breakX) {
            if (r.route === 'go') {
              r.phase = 'wait';
            } else {
              r.phase = 'break';
              const bt = breakTarget(r);
              r.bx = bt.x;
              r.by = bt.y;
            }
          }
        } else if (r.phase === 'break') {
          tx = r.bx;
          ty = r.by;
          if (Math.hypot(tx - r.x, ty - r.y) < 1) r.phase = 'wait';
        }
        const dx = tx - r.x;
        const dy = ty - r.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.05) {
          const inv = 1 / dist;
          r.vx = dx * inv * r.spd;
          r.vy = dy * inv * r.spd;
          r.x += r.vx * dt;
          r.y += r.vy * dt;
        } else {
          r.vx = 0;
          r.vy = 0;
        }
        r.x = clamp(r.x, 0.5, 119.5);
        r.y = clamp(r.y, 1, FIELD_W - 1);
      }
    }

    function updateBlockers(g, dt) {
      for (const b of g.blockers) {
        let best = null;
        let bestD = 12;
        for (const d of g.defenders) {
          if (d.stun > 0) continue;
          const dist = Math.hypot(d.x - b.x, d.y - b.y);
          if (dist < bestD) {
            bestD = dist;
            best = d;
          }
        }
        if (!best) continue;
        const inv = 1 / Math.max(0.001, bestD);
        b.x += (best.x - b.x) * inv * b.spd * dt;
        b.y += (best.y - b.y) * inv * b.spd * dt;
        if (bestD < BLOCK_RADIUS) {
          best.stun = 1.6;
          best.x += (best.x - b.x) * 0.3;
        }
      }
    }

    function updateDefenders(g, dt) {
      const ballUp = !!g.ball;
      for (const d of g.defenders) {
        if (g.mode === 2 && d.id === g.p2DefId) continue; // P2 drives this one
        if (d.stun > 0) {
          d.stun -= dt;
          continue;
        }
        let tx;
        let ty;
        let weave = 0;
        if (
          ballUp &&
          Math.hypot(g.ball.x - d.x, g.ball.y - d.y) < BREAK_RADIUS
        ) {
          // Close to the flight: make a play on the ball.
          tx = g.ball.x;
          ty = g.ball.y;
        } else if (!d.rusher && d.guard && d.guard !== g.carrier) {
          // Man coverage: shade the guarded player toward our own end
          // zone, staying attached until they carry the ball.
          tx = d.guard.x - 2.3;
          ty = d.guard.y;
        } else {
          // Rushers (and anyone whose assignment has the ball) hunt
          // the carrier.
          const c = g.carrier || { x: g.spot, y: 20 };
          tx = c.x;
          ty = c.y;
          weave = Math.sin(g.frame * 0.03 + d.id * 2.1) * 1.2;
        }
        ty += weave;
        const dist = Math.hypot(tx - d.x, ty - d.y);
        if (dist > 0.001) {
          const inv = 1 / dist;
          d.x += (tx - d.x) * inv * d.spd * dt;
          d.y += (ty - d.y) * inv * d.spd * dt;
        }
        d.y = clamp(d.y, 0.5, FIELD_W - 0.5);
      }
    }

    function readMove(g) {
      const k = g.keys;
      let dx = 0;
      let dy = 0;
      if (k.KeyA || (g.mode === 1 && k.ArrowLeft)) dx -= 1;
      if (k.KeyD || (g.mode === 1 && k.ArrowRight)) dx += 1;
      if (k.KeyW || (g.mode === 1 && k.ArrowUp)) dy -= 1;
      if (k.KeyS || (g.mode === 1 && k.ArrowDown)) dy += 1;
      return { dx, dy };
    }

    function updateP2(g, dt) {
      if (g.mode !== 2) return;
      const d = g.defenders[g.p2DefId];
      if (!d || d.stun > 0) return;
      const k = g.keys;
      let dx = 0;
      let dy = 0;
      if (k.ArrowLeft) dx -= 1;
      if (k.ArrowRight) dx += 1;
      if (k.ArrowUp) dy -= 1;
      if (k.ArrowDown) dy += 1;
      if (dx !== 0 || dy !== 0) {
        const inv = 1 / Math.hypot(dx, dy);
        d.x += dx * inv * DEF_CTRL_SPEED * dt;
        d.y += dy * inv * DEF_CTRL_SPEED * dt;
        d.x = clamp(d.x, 0.5, 119.5);
        d.y = clamp(d.y, 0.5, FIELD_W - 0.5);
      }
    }

    function cycleP2(g) {
      const n = g.defenders.length;
      for (let i = 1; i <= n; i++) {
        const idx = (g.p2DefId + i) % n;
        if (g.defenders[idx].stun <= 0) {
          g.p2DefId = idx;
          return;
        }
      }
    }

    function tryJuke(g) {
      if (g.state !== 'play' || g.juke > 0 || g.stamina < JUKE_COST) return;
      g.juke = JUKE_TIME;
      g.stamina -= JUKE_COST;
    }

    function updateCamera(g, dt) {
      const focusX = g.ball
        ? g.ball.x
        : g.carrier
          ? g.carrier.x
          : g.spot;
      const focusY = g.ball
        ? g.ball.y
        : g.carrier
          ? g.carrier.y
          : 20;
      const tx = clamp(focusX - CAM_BEHIND, -4, 108);
      const ty = clamp(focusY, 10, 30);
      const k = Math.min(1, dt * 5);
      g.camX += (tx - g.camX) * k;
      g.camY += (ty - g.camY) * k * 0.8;
    }

    function update(g, dt) {
      g.frame++;
      updateCamera(g, dt);
      if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 12);

      if (g.state === 'play') {
        // Game clock.
        g.clock -= dt;
        if (g.clock <= 0) {
          g.clock = 0;
          onQuarterEnd(g);
          return;
        }

        // P1 steers the carrier.
        const mv = readMove(g);
        if (g.carrier && (mv.dx !== 0 || mv.dy !== 0)) {
          g.lastDir = {
            x: mv.dx / Math.hypot(mv.dx, mv.dy),
            y: mv.dy / Math.hypot(mv.dx, mv.dy),
          };
        }
        if (g.carrier) {
          const juking = g.juke > 0;
          const speed = juking ? JUKE_SPEED : RUNNER_SPEED;
          if (mv.dx !== 0 || mv.dy !== 0) {
            const inv = 1 / Math.hypot(mv.dx, mv.dy);
            g.carrier.x += mv.dx * inv * speed * dt;
            g.carrier.y += mv.dy * inv * speed * dt;
          }
          // Running out of bounds ends the play, spotted where the
          // runner crossed the sideline.
          if (g.carrier.y < 0 || g.carrier.y > FIELD_W) {
            onOutOfBounds(g);
            return;
          }
          g.carrier.x = clamp(g.carrier.x, 0.6, 119.4);
        }

        // Charge pass: holding a receiver button deepens their route.
        if (g.charge) g.charge.t = Math.min(CHARGE_MAX, g.charge.t + dt);

        // Juke timers.
        if (g.juke > 0) g.juke -= dt;
        g.stamina = Math.min(100, g.stamina + JUKE_REGEN * dt);

        updateP2(g, dt);
        updateReceivers(g, dt);
        updateBlockers(g, dt);
        updateDefenders(g, dt);

        // Ball in flight?
        if (g.ball) {
          updateBall(g, dt);
          if (g.state !== 'play') return; // intercept/incomplete whistled
        }

        // Tackle check (juke grants brief immunity).
        if (g.carrier && !g.ball && g.juke <= 0) {
          for (const d of g.defenders) {
            if (d.stun > 0) continue;
            if (
              Math.hypot(d.x - g.carrier.x, d.y - g.carrier.y) <
              TACKLE_RADIUS
            ) {
              onTackle(g);
              return;
            }
          }
        }

        // Touchdown!
        if (g.carrier && g.carrier.x >= GOAL_R) scoreTD(g);
      } else if (g.state === 'freeze') {
        g.freezeT -= dt;
        if (g.msg) g.msg.t -= dt;
        if (g.freezeT <= 0) {
          g.msg = null;
          if (g.nextDrive) {
            g.nextDrive = false;
            startDrive(g);
          } else {
            enterPlaycall(g);
          }
        }
      } else if (g.state === 'xp') {
        // Timing-kick marker sweep.
        const xp = g.xp;
        xp.pos += xp.dir * XP_SPEED * dt;
        if (xp.pos >= 1) {
          xp.pos = 1;
          xp.dir = -1;
        } else if (xp.pos <= 0) {
          xp.pos = 0;
          xp.dir = 1;
        }
      } else if (g.state === 'awaypos') {
        // Scripted rivals' possession after a punt.
        const a = g.awaypos;
        if (g.msg) g.msg.t -= dt;
        a.t -= dt;
        if (a.t <= 0) {
          a.i += 1;
          if (a.i >= a.beats.length) {
            g.awaypos = null;
            startDrive(g);
          } else {
            const b = a.beats[a.i];
            setMsg(g, b.text, b.secs);
            a.t = b.secs;
          }
        }
      } else if (g.state === 'menu' || g.state === 'over') {
        if (g.pressedStart) {
          g.pressedStart = false;
          g.home = 0;
          g.away = 0;
          g.quarter = 1;
          g.clock = QUARTER_SECS;
          g.stamina = 100;
          g.msg = null;
          g.nextDrive = false;
          g.conversion = null;
          g.charge = null;
          startDrive(g);
        }
      }
    }

    // ------------------------------------------------------------------
    // Rendering: sky, stadium, perspective field, depth-sorted players,
    // ball, then HUD strips and overlays.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    // Pre-rendered crowd texture for the stands (built once).
    let crowdCanvas = null;
    function getCrowd() {
      if (crowdCanvas) return crowdCanvas;
      const c = document.createElement('canvas');
      c.width = 360;
      c.height = 24;
      const x = c.getContext('2d');
      x.fillStyle = '#242b34';
      x.fillRect(0, 0, 360, 24);
      const tones = [
        '#8a3030',
        '#30498a',
        '#c9c9c9',
        '#a8875a',
        '#5a6a7a',
        '#7a3a68',
        '#3a7a4a',
        '#d9d2c2',
      ];
      for (let i = 0; i < 2800; i++) {
        x.fillStyle = tones[(Math.random() * tones.length) | 0];
        x.globalAlpha = 0.45 + Math.random() * 0.55;
        x.fillRect(Math.random() * 360, Math.random() * 24, 1.4, 1.4);
      }
      x.globalAlpha = 1;
      crowdCanvas = c;
      return c;
    }

    function drawSky(ctx, g) {
      // Daylight sky fading into haze at the horizon.
      const sky = ctx.createLinearGradient(0, HUD_H, 0, HORIZON);
      sky.addColorStop(0, '#5f97cf');
      sky.addColorStop(0.65, '#9fc2e2');
      sky.addColorStop(1, '#d9e7f2');
      ctx.fillStyle = sky;
      ctx.fillRect(0, HUD_H, W, HORIZON - HUD_H);

      // Stadium bowl: tiered stands filled with a crowd, drifting
      // slowly against camera travel.
      const crowd = getCrowd();
      const standTop = HORIZON - 30;
      const shift = (((-g.camX * 2.2) % crowd.width) + crowd.width) % crowd.width;
      ctx.drawImage(crowd, -shift, standTop);
      ctx.drawImage(crowd, crowd.width - shift, standTop);
      // Roof fascia, tier seams, and the wall at field level.
      ctx.fillStyle = '#2b323a';
      ctx.fillRect(0, standTop - 4, W, 4);
      ctx.fillStyle = 'rgba(18, 24, 30, 0.5)';
      ctx.fillRect(0, standTop + 10, W, 1.5);
      ctx.fillRect(0, standTop + 20, W, 1.5);
      ctx.fillStyle = '#3a434d';
      ctx.fillRect(0, HORIZON - 6, W, 6);
      // Light towers above the roof line.
      for (const lx of [80, 260, 460, 640]) {
        ctx.strokeStyle = '#4a545e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(lx, standTop - 4);
        ctx.lineTo(lx, standTop - 24);
        ctx.stroke();
        ctx.fillStyle = '#59636d';
        ctx.fillRect(lx - 13, standTop - 31, 26, 8);
        ctx.fillStyle = 'rgba(255, 250, 222, 0.85)';
        for (let k = 0; k < 5; k++) {
          ctx.fillRect(lx - 11 + k * 5, standTop - 29.5, 3, 5);
        }
      }
      // Haze blending the stands into the sky.
      const hz = ctx.createLinearGradient(0, HORIZON - 10, 0, HORIZON);
      hz.addColorStop(0, 'rgba(217, 231, 242, 0)');
      hz.addColorStop(1, 'rgba(217, 231, 242, 0.45)');
      ctx.fillStyle = hz;
      ctx.fillRect(0, HORIZON - 10, W, 10);
    }

    function drawField(ctx, g) {
      // Ground beyond the sidelines: shaded turf apron.
      const apron = ctx.createLinearGradient(0, HORIZON, 0, H);
      apron.addColorStop(0, '#16391f');
      apron.addColorStop(1, '#1e5a31');
      ctx.fillStyle = apron;
      ctx.fillRect(0, HORIZON, W, H - STATUS_H - HORIZON);
      // Stand shadow falling on the turf near the horizon.
      const shd = ctx.createLinearGradient(0, HORIZON, 0, HORIZON + 14);
      shd.addColorStop(0, 'rgba(8, 16, 10, 0.5)');
      shd.addColorStop(1, 'rgba(8, 16, 10, 0)');
      ctx.fillStyle = shd;
      ctx.fillRect(0, HORIZON, W, 14);

      const near = Math.max(0, g.camX + 1.4);
      const far = Math.min(120, g.camX + 115);
      if (far <= near) return;

      // Turf with alternating mow stripes.
      quad(ctx, g, near, far, 0, FIELD_W, '#2c6e35');
      const s0 = Math.floor(Math.max(near, GOAL_L) / 5) * 5;
      for (let x = s0; x < Math.min(far, GOAL_R); x += 5) {
        const x0 = Math.max(near, x);
        const x1 = Math.min(far, x + 5, GOAL_R);
        if (x1 <= x0) continue;
        quad(
          ctx,
          g,
          x0,
          x1,
          0,
          FIELD_W,
          (x / 5) % 2 === 0 ? '#358040' : '#2c6e35',
        );
      }
      // End zones: painted team turf.
      if (GOAL_L - g.camX >= 1.4 && near < GOAL_L) {
        quad(ctx, g, near, GOAL_L, 0, FIELD_W, '#1d4272');
      }
      if (GOAL_R - g.camX >= 1.4 && far > GOAL_R) {
        quad(ctx, g, GOAL_R, Math.min(far, 120), 0, FIELD_W, '#722026');
      }

      // Yard lines every 5 yards, heavier every 10.
      for (let x = GOAL_L; x <= GOAL_R; x += 5) {
        if (x - g.camX < 1.4) continue;
        const major = (x - GOAL_L) % 10 === 0;
        const a = project(g, x, 0, 0);
        const b = project(g, x, FIELD_W, 0);
        if (!a || !b) continue;
        ctx.strokeStyle = major
          ? 'rgba(255, 255, 255, 0.88)'
          : 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = Math.max(0.6, (major ? 0.14 : 0.09) * a.s);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // Hash marks every yard between the two hash rows.
      const hNear = Math.max(near, GOAL_L);
      const hFar = Math.min(far, GOAL_R, near + 55);
      for (let x = Math.ceil(hNear); x <= Math.floor(hFar); x += 1) {
        const a = project(g, x, 0, 0);
        if (!a) continue;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = Math.max(0.5, 0.07 * a.s);
        for (const hy of [14, 26]) {
          const p0 = project(g, x, hy, 0);
          const p1 = project(g, x + 0.4, hy, 0);
          if (!p0 || !p1) continue;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }
      // Goal lines.
      for (const x of [GOAL_L, GOAL_R]) {
        if (x - g.camX < 1.4) continue;
        const a = project(g, x, 0, 0);
        if (!a) continue;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = Math.max(1.2, 0.2 * a.s);
        const b = project(g, x, FIELD_W, 0);
        if (!b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // Sidelines.
      for (const sy of [0, FIELD_W]) {
        const a = project(g, near, sy, 0);
        const b = project(g, far, sy, 0);
        if (!a || !b) continue;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = Math.max(0.8, 0.12 * a.s);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // Goal posts at the back of each end zone.
      drawGoalpost(ctx, g, 2.5);
      drawGoalpost(ctx, g, 117.5);

      // Yard numbers near both sidelines.
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let x = GOAL_L + 10; x < GOAL_R; x += 10) {
        if (x - g.camX < 2) continue;
        const dist = x <= 60 ? x - GOAL_L : GOAL_R - x;
        if (dist === 0) continue;
        const label = String(dist);
        for (const yy of [-2.2, FIELD_W + 2.2]) {
          const p = project(g, x, yy, 0);
          if (!p || p.x < -30 || p.x > W + 30) continue;
          ctx.font =
            'bold ' +
            Math.round(clamp(p.s * 1.4, 7, 16)) +
            'px Arial, Helvetica, sans-serif';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.fillText(label, p.x, p.y);
        }
      }

      // End zone team names.
      for (const [ex, name] of [
        [5, tk('home')],
        [115, tk('away')],
      ]) {
        if (ex - g.camX < 2) continue;
        const p = project(g, ex, FIELD_W / 2, 0);
        if (!p) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.font =
          'bold ' +
          Math.round(clamp(p.s * 2.4, 8, 24)) +
          'px Arial, Helvetica, sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillText(name.toUpperCase(), 0, 0);
        ctx.restore();
      }

      // First-down marker (yellow) and line to gain (blue).
      const fd = g.spot + g.toGo;
      if (fd <= GOAL_R && fd - g.camX >= 1.4) {
        line3d(ctx, g, fd, 0, fd, FIELD_W, 'rgba(255, 210, 62, 0.7)', 2);
      }
      if (g.spot - g.camX >= 1.4) {
        line3d(
          ctx,
          g,
          g.spot,
          0,
          g.spot,
          FIELD_W,
          'rgba(110, 175, 255, 0.55)',
          1.5,
        );
      }
    }

    // Yellow goal posts standing at the back of an end zone.
    function drawGoalpost(ctx, g, px) {
      const d = px - g.camX;
      if (d < 1.4 || d > 115) return;
      // Padded base first.
      quad(ctx, g, px - 0.6, px + 0.6, 18.2, 21.8, '#22303f');
      const s = FOCAL / d;
      ctx.strokeStyle = '#e3c25c';
      ctx.lineWidth = Math.max(1, 0.16 * s);
      const seg = (y0, z0, y1, z1) => {
        const a = project(g, px, y0, z0);
        const b = project(g, px, y1, z1);
        if (!a || !b) return;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      };
      seg(13, 3.3, 27, 3.3); // crossbar
      seg(13, 3.3, 13, 12); // left upright
      seg(27, 3.3, 27, 12); // right upright
      seg(20, 0, 20, 3.3); // center pole
    }

    function drawPlayer(ctx, g, e) {
      const p = project(g, e.x, e.y, 0);
      if (!p || p.x < -60 || p.x > W + 60) return;
      const s = p.s;
      const r = Math.max(2.2, 0.8 * s);
      const stunned = e.stun > 0;

      // Ground shadow.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.0, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle highlight ring under the ball carrier.
      if (e === g.carrier && !stunned) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r * 1.3, r * 0.44, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Uniforms: offense in white/blue, defense in crimson/silver.
      let jersey;
      let helmet;
      let stripe;
      let pants;
      let numCol;
      if (e.role === 'defender') {
        jersey = '#9e1b1b';
        helmet = '#b9bec6';
        stripe = '#7d1414';
        pants = '#e9e9e4';
        numCol = '#f4f4f2';
      } else {
        jersey = '#eaeae4';
        helmet = '#1c4f9c';
        stripe = '#eaeae4';
        pants = '#dde2ea';
        numCol = '#1c4f9c';
      }
      if (stunned) {
        jersey = '#79828c';
        helmet = '#5a626c';
        stripe = '#8b939d';
        pants = '#6b747e';
        numCol = '#9aa3ad';
      }

      // Legs.
      ctx.fillStyle = pants;
      ctx.fillRect(p.x - r * 0.52, p.y - r * 0.78, r * 0.42, r * 0.78);
      ctx.fillRect(p.x + r * 0.1, p.y - r * 0.78, r * 0.42, r * 0.78);

      // Torso with shoulder pads.
      ctx.fillStyle = jersey;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - r * 1.18, r * 1.06, r * 0.74, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Jersey number, once the figure is big enough to read it.
      if (s > 9 && e.num) {
        ctx.fillStyle = numCol;
        ctx.font =
          'bold ' + Math.max(5, Math.round(r * 0.6)) + 'px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(e.num), p.x, p.y - r * 1.14);
      }

      // Helmet with a center stripe and facemask facing downfield.
      const hy = p.y - r * 2.02;
      ctx.fillStyle = helmet;
      ctx.beginPath();
      ctx.arc(p.x, hy, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = stripe;
      ctx.lineWidth = Math.max(0.8, r * 0.14);
      ctx.beginPath();
      ctx.arc(p.x, hy, r * 0.52, -2.35, -0.8);
      ctx.stroke();
      ctx.strokeStyle = '#3a4149';
      ctx.lineWidth = Math.max(0.7, r * 0.09);
      ctx.beginPath();
      ctx.arc(p.x + r * 0.34, hy + r * 0.05, r * 0.3, -0.9, 0.9);
      ctx.stroke();

      // The ball the carrier carries.
      if (e === g.carrier && !g.ball) {
        ctx.fillStyle = '#7a4a21';
        ctx.beginPath();
        ctx.ellipse(
          p.x + r * 0.72,
          p.y - r * 1.2,
          r * 0.42,
          r * 0.26,
          -0.5,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = Math.max(0.5, r * 0.07);
        ctx.beginPath();
        ctx.moveTo(p.x + r * 0.55, p.y - r * 1.08);
        ctx.lineTo(p.x + r * 0.9, p.y - r * 1.32);
        ctx.stroke();
      }

      // Stun ring.
      if (stunned) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y - r, r * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Receiver target ring (subtle).
      if (e.role === 'receiver' && !g.ball) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r * 1.45, r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Receiver "button" badge: the key that throws to this receiver.
      if (e.role === 'receiver' && e.key) {
        const charging = g.charge && g.receivers[g.charge.idx] === e;
        const by = p.y - r * 3.15;
        ctx.fillStyle = charging ? '#3ddc68' : 'rgba(12, 17, 28, 0.85)';
        ctx.fillRect(p.x - 7, by - 7, 14, 14);
        ctx.strokeStyle = charging
          ? '#ffffff'
          : 'rgba(234, 234, 228, 0.65)';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x - 6.5, by - 6.5, 13, 13);
        ctx.fillStyle = charging ? '#0c111c' : '#eaeae4';
        ctx.font = 'bold 10px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.key, p.x, by + 0.5);
      }

      // Controlled-player chevrons.
      const isP1 = e === g.carrier;
      const isP2 = g.mode === 2 && e.role === 'defender' && e.id === g.p2DefId;
      if ((isP1 || isP2) && !stunned) {
        const col = isP1 ? '#3ddc68' : '#7ec8ff';
        const bob = Math.sin(g.frame * 0.15) * 2;
        const cy = p.y - r * 2.95 + bob;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(p.x, cy + 5);
        ctx.lineTo(p.x - 4.5, cy - 2);
        ctx.lineTo(p.x + 4.5, cy - 2);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawPlayers(ctx, g) {
      const list = [];
      for (const b of g.blockers) list.push(b);
      // The carrier may be a receiver; draw it once, with carrier looks.
      for (const r of g.receivers) if (r !== g.carrier) list.push(r);
      for (const d of g.defenders) list.push(d);
      if (g.qb && g.qb !== g.carrier) list.push(g.qb);
      if (g.carrier) list.push(g.carrier);
      // Painter's algorithm: farthest (largest x, camera looks +x) first.
      list.sort((a, b) => b.x - a.x);
      for (const e of list) drawPlayer(ctx, g, e);
    }

    function drawBall(ctx, g) {
      const b = g.ball;
      if (!b) return;
      const sh = project(g, b.x, b.y, 0);
      if (sh) {
        // Shadow shrinks as the ball rises.
        const k = clamp(1 - b.z * 0.08, 0.45, 1);
        ctx.fillStyle = 'rgba(0, 0, 0, ' + (0.28 * k).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(sh.x, sh.y, 0.5 * sh.s * k, 0.2 * sh.s * k, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const p = project(g, b.x, b.y, b.z);
      if (!p) return;
      const r = Math.max(1.6, 0.5 * p.s);
      // Spiral: the ball tumbles slowly around its long axis.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-0.35 + Math.sin(b.t * 7) * 0.35);
      ctx.fillStyle = '#7a4a21';
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // End stripes.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = Math.max(0.6, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, -r * 0.3);
      ctx.lineTo(-r * 0.62, r * 0.3);
      ctx.moveTo(r * 0.62, -r * 0.3);
      ctx.lineTo(r * 0.62, r * 0.3);
      ctx.stroke();
      // Laces.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.6, r * 0.13);
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, 0);
      ctx.lineTo(r * 0.34, 0);
      ctx.stroke();
      ctx.lineWidth = Math.max(0.4, r * 0.08);
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * r * 0.18, -r * 0.14);
        ctx.lineTo(k * r * 0.18, r * 0.14);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawHUD(ctx, g) {
      // Broadcast-style score bar.
      const grad = ctx.createLinearGradient(0, 0, 0, HUD_H);
      grad.addColorStop(0, '#131a24');
      grad.addColorStop(1, '#0a0e15');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, HUD_H);
      // Team accent strips.
      ctx.fillStyle = '#1c4f9c';
      ctx.fillRect(0, 0, 5, HUD_H);
      ctx.fillStyle = '#9e1b1b';
      ctx.fillRect(W - 5, 0, 5, HUD_H);
      ctx.strokeStyle = 'rgba(120, 150, 190, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      // Home score box.
      ctx.textAlign = 'left';
      ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
      ctx.fillStyle = '#cdd8e6';
      ctx.fillText(tk('home').toUpperCase(), 14, cy);
      const hw = ctx.measureText(tk('home').toUpperCase()).width;
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(g.home), 14 + hw + 10, cy);
      // Away score box.
      ctx.textAlign = 'right';
      ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
      ctx.fillStyle = '#cdd8e6';
      const aw = ctx.measureText(tk('away').toUpperCase()).width;
      ctx.fillText(tk('away').toUpperCase(), W - 14 - aw - 22, cy);
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(g.away), W - 14, cy);
      // Quarter and game clock, centered.
      ctx.textAlign = 'center';
      ctx.fillStyle = '#8b98a8';
      ctx.font = 'bold 11px Arial, Helvetica, sans-serif';
      ctx.fillText(tk('quarter') + g.quarter, W / 2 - 44, cy);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.fillText(fmtClock(g.clock), W / 2 + 16, cy);
    }

    function drawStatus(ctx, g) {
      const top = H - STATUS_H;
      ctx.fillStyle = '#0c1119';
      ctx.fillRect(0, top, W, STATUS_H);
      ctx.strokeStyle = 'rgba(120, 160, 220, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, top + 0.5);
      ctx.lineTo(W, top + 0.5);
      ctx.stroke();
      const cy = top + STATUS_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        g.conversion === 'two'
          ? tk('convTry')
          : downLabel(g) + ' & ' + g.toGo + ' · ' + tk('down'),
        10,
        cy,
      );
      // Charge-pass meter in the middle while a button is held.
      if (g.charge) {
        const cw = 150;
        const cx = W / 2 - cw / 2;
        ctx.fillStyle = '#ffd23e';
        ctx.textAlign = 'right';
        ctx.fillText(tk('pass'), cx - 8, cy);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.fillRect(cx, cy - 5, cw, 10);
        ctx.fillStyle = '#ffd23e';
        ctx.fillRect(cx, cy - 5, (cw * g.charge.t) / CHARGE_MAX, 10);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.strokeRect(cx + 0.5, cy - 4.5, cw - 1, 9);
      }
      // Juke stamina bar on the right.
      const bw = 120;
      const bx = W - bw - 60;
      ctx.fillStyle = '#e8eefc';
      ctx.textAlign = 'right';
      ctx.fillText(tk('juke'), bx - 8, cy);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(bx, cy - 5, bw, 10);
      ctx.fillStyle = g.stamina >= JUKE_COST ? '#3ddc68' : '#e0a23f';
      ctx.fillRect(bx, cy - 5, (bw * g.stamina) / 100, 10);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.strokeRect(bx + 0.5, cy - 4.5, bw - 1, 9);
    }

    function drawMsg(ctx, g) {
      if (!g.msg) return;
      const cy = HUD_H + (H - HUD_H - STATUS_H) / 2;
      ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
      ctx.fillRect(0, cy - 26, W, 52);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 22px Arial, Helvetica, sans-serif';
      ctx.fillText(g.msg.text, W / 2, cy);
    }

    // Pre-snap play call: choose the route set (or a pure run), then
    // Enter snaps the ball.
    function drawPlaycall(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 20px Arial, Helvetica, sans-serif';
      ctx.fillText(tk('playcall'), W / 2, HUD_H + 40);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px Arial, Helvetica, sans-serif';
      ctx.fillText(
        downLabel(g) + ' & ' + g.toGo + ' · ' + tk('down') + ' @ ' + Math.round(g.spot),
        W / 2,
        HUD_H + 62,
      );
      const options = [
        ['run', touchUIFlag ? tk('callRunTouch') : tk('callRun')],
        ['short', touchUIFlag ? tk('callShortTouch') : tk('callShort')],
        ['deep', touchUIFlag ? tk('callDeepTouch') : tk('callDeep')],
        ['balanced', touchUIFlag ? tk('callBalancedTouch') : tk('callBalanced')],
      ];
      // Fourth down adds the punt option.
      if (g.down === 4) options.push(['punt', touchUIFlag ? tk('puntTouch') : tk('punt')]);
      ctx.font = 'bold 13px Arial, Helvetica, sans-serif';
      options.forEach(([id, label], i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const ox = W / 2 + (col === 0 ? -155 : 155);
        const oy = HUD_H + 96 + row * 32;
        const sel = g.call === id;
        ctx.fillStyle = sel ? '#3ddc68' : '#9fb3d1';
        ctx.fillText((sel ? '▶ ' : '') + label, ox, oy);
      });
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px Arial, Helvetica, sans-serif';
        ctx.fillText(touchUIFlag ? tk('snapTouch') : tk('snap'), W / 2, HUD_H + 180);
      }
    }

    // After a touchdown: choose the extra-point kick or the two-point
    // conversion try.
    function drawConvert(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 24px Arial, Helvetica, sans-serif';
      ctx.fillText(tk('touchdown') + ' +7', W / 2, HUD_H + 56);
      ctx.fillStyle = '#3ddc68';
      ctx.font = 'bold 14px Arial, Helvetica, sans-serif';
      ctx.fillText(touchUIFlag ? tk('callXPTouch') : tk('callXP'), W / 2, HUD_H + 108);
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(touchUIFlag ? tk('call2ptTouch') : tk('call2pt'), W / 2, HUD_H + 138);
    }

    // Extra-point timing mini-game: stop the marker in the sweet spot.
    function drawXp(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 18px Arial, Helvetica, sans-serif';
      ctx.fillText(touchUIFlag ? tk('callXPTouch') : tk('callXP'), W / 2, HUD_H + 56);
      const bw = 400;
      const bx = W / 2 - bw / 2;
      const by = HUD_H + 100;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(bx, by, bw, 22);
      ctx.fillStyle = 'rgba(61, 220, 104, 0.4)';
      ctx.fillRect(bx + bw * (0.5 - XP_ZONE), by, bw * XP_ZONE * 2, 22);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 21);
      if (g.xp) {
        const mx = bx + bw * g.xp.pos;
        ctx.fillStyle = '#ffd23e';
        ctx.fillRect(mx - 2, by - 6, 4, 34);
      }
      if (blinkOn(g)) {
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
        ctx.fillText(touchUIFlag ? tk('xpTimingTouch') : tk('xpTiming'), W / 2, by + 52);
      }
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.85)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 32px Arial, Helvetica, sans-serif';
      ctx.fillText('MADDEN 27', W / 2, HUD_H + 52);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '11px Arial, Helvetica, sans-serif';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, HUD_H + 88);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '12px Arial, Helvetica, sans-serif';
      ctx.fillText(tk('home') + ' vs ' + tk('away') + ' · 4 × 1:00', W / 2, HUD_H + 112);
      ctx.fillStyle = '#3ddc68';
      ctx.font = 'bold 13px Arial, Helvetica, sans-serif';
      ctx.fillText(touchUIFlag ? tk('modeSoloTouch') : tk('modeSolo'), W / 2, HUD_H + 148);
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(touchUIFlag ? tk('modeTwoTouch') : tk('modeTwo'), W / 2, HUD_H + 172);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, HUD_H + 208);
      }
    }

    function drawOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.85)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const cy = HUD_H + (H - HUD_H) / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 16px Arial, Helvetica, sans-serif';
      ctx.fillText(tk('final'), W / 2, cy - 66);
      const verdict =
        g.home > g.away
          ? tk('victory')
          : g.home < g.away
            ? tk('defeat')
            : tk('tie');
      ctx.fillStyle = g.home >= g.away ? '#3ddc68' : '#ff5560';
      ctx.font = 'bold 26px Arial, Helvetica, sans-serif';
      ctx.fillText(verdict, W / 2, cy - 34);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 18px Arial, Helvetica, sans-serif';
      ctx.fillText(
        tk('home') + ' ' + g.home + ' — ' + g.away + ' ' + tk('away'),
        W / 2,
        cy + 2,
      );
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px Arial, Helvetica, sans-serif';
      ctx.fillText(
        tk('best') + ' ' + g.high + ' ' + tk('points'),
        W / 2,
        cy + 30,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#3ddc68';
        ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
        ctx.fillText(touchUIFlag ? tk('playAgainTouch') : tk('playAgain'), W / 2, cy + 62);
      }
    }

    // Touch on-screen controls for the play state: three receiver
    // pass buttons (1/2/3) and a JUKE button, overlaid at the bottom.
    function drawTouchControls(ctx, g) {
      if (!touchUIFlag || g.state !== 'play') return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px Arial, Helvetica, sans-serif';
      for (let i = 0; i < 3; i++) {
        const r = touchPassRect(i);
        const charging = g.charge && g.charge.idx === i;
        ctx.fillStyle = charging
          ? 'rgba(61, 220, 104, 0.85)'
          : 'rgba(16, 26, 44, 0.72)';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = charging ? '#3ddc68' : 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(String(i + 1), r.x + r.w / 2, r.y + r.h / 2 + 1);
      }
      const jr = TOUCH_JUKE_RECT;
      const juicing = g.juke > 0;
      ctx.fillStyle = juicing
        ? 'rgba(255, 210, 62, 0.85)'
        : 'rgba(16, 26, 44, 0.72)';
      ctx.fillRect(jr.x, jr.y, jr.w, jr.h);
      ctx.strokeStyle = juicing ? '#ffd23e' : 'rgba(255, 255, 255, 0.35)';
      ctx.strokeRect(jr.x + 0.5, jr.y + 0.5, jr.w - 1, jr.h - 1);
      ctx.fillStyle = juicing ? '#1a1206' : '#e8eefc';
      ctx.fillText('JUKE', jr.x + jr.w / 2, jr.y + jr.h / 2 + 1);
      ctx.restore();
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      if (g.shake > 0.2) {
        ctx.translate(
          (Math.random() - 0.5) * g.shake,
          (Math.random() - 0.5) * g.shake,
        );
      }
      drawSky(ctx, g);
      drawField(ctx, g);
      if (
        g.state === 'play' ||
        g.state === 'freeze' ||
        g.state === 'convert' ||
        g.state === 'xp'
      ) {
        drawPlayers(ctx, g);
        drawBall(ctx, g);
      }
      ctx.restore();
      drawHUD(ctx, g);
      drawStatus(ctx, g);
      if (g.state === 'freeze' || g.state === 'awaypos') drawMsg(ctx, g);
      else if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'playcall') drawPlaycall(ctx, g);
      else if (g.state === 'convert') drawConvert(ctx, g);
      else if (g.state === 'xp') drawXp(ctx, g);
      else if (g.state === 'over') drawOver(ctx, g);
      drawTouchControls(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a football and laces.
    // ------------------------------------------------------------------
    function MaddenIcon(props) {
      const size = props && props.size ? props.size : 24;
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(255, 210, 62, 0.45)',
          strokeWidth: 2,
        }),
        h('rect', { x: 10, y: 12, width: 44, height: 3, fill: 'rgba(255,255,255,0.35)' }),
        h('rect', { x: 10, y: 49, width: 44, height: 3, fill: 'rgba(255,255,255,0.35)' }),
        h('ellipse', {
          cx: 32,
          cy: 32,
          rx: 17,
          ry: 11,
          fill: '#8a5a2b',
          stroke: '#5d3a17',
          strokeWidth: 2,
          transform: 'rotate(-25 32 32)',
        }),
        h('rect', {
          x: 26,
          y: 29,
          width: 13,
          height: 2.6,
          rx: 1.3,
          fill: '#ffffff',
          transform: 'rotate(-25 32 30)',
        }),
        h('rect', { x: 28, y: 25.5, width: 2, height: 6, fill: '#ffffff', transform: 'rotate(-25 29 28)' }),
        h('rect', { x: 32, y: 23.5, width: 2, height: 6, fill: '#ffffff', transform: 'rotate(-25 33 26)' }),
        h('rect', { x: 36, y: 21.5, width: 2, height: 6, fill: '#ffffff', transform: 'rotate(-25 37 24)' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function MaddenGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        const g = createGame();

        let vw = 0;
        let vh = 0;
        let dpr = 1;
        let scale = 1;
        function applySize() {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          const aw = Math.max(10, vw - 16);
          const ah = Math.max(10, vh - 16);
          scale = Math.min(aw / W, ah / H);
          const cw = Math.max(1, Math.round(W * scale));
          const ch = Math.max(1, Math.round(H * scale));
          canvas.width = Math.round(cw * dpr);
          canvas.height = Math.round(ch * dpr);
          canvas.style.width = cw + 'px';
          canvas.style.height = ch + 'px';
        }
        function resize() {
          const r = wrap.getBoundingClientRect();
          vw = r.width;
          vh = r.height;
          applySize();
        }

        // Keyboard input. P1 (offense): WASD move, Space juke, hold
        // 1/2/3 to charge-pass to that receiver. P2 (defense,
        // two-player mode): arrows move, / switch defender. Between
        // plays: R/Q/D/B call the play, Enter snaps. After a
        // touchdown: K kicks the extra point, 2 goes for two. 1/2 pick
        // the mode on the menu; Enter/Space start or restart. All game
        // keys are preventDefault'ed.
        const REC_KEY_INDEX = {
          Digit1: 0,
          Numpad1: 0,
          Digit2: 1,
          Numpad2: 1,
          Digit3: 2,
          Numpad3: 2,
        };
        const GAME_KEYS = new Set([
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'KeyQ',
          'KeyR',
          'KeyB',
          'KeyK',
          'KeyP',
          'Slash',
          'Enter',
          'Space',
          'Digit1',
          'Digit2',
          'Digit3',
          'Numpad1',
          'Numpad2',
          'Numpad3',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;

          if (g.state === 'playcall') {
            if (e.code === 'KeyR') g.call = 'run';
            else if (e.code === 'KeyQ') g.call = 'short';
            else if (e.code === 'KeyD') g.call = 'deep';
            else if (e.code === 'KeyB') g.call = 'balanced';
            else if (e.code === 'KeyP' && g.down === 4) g.call = 'punt';
            else if (e.code === 'Enter') {
              if (g.call === 'punt' && g.down === 4) startPunt(g);
              else startPlay(g);
            }
            return;
          }
          if (g.state === 'convert') {
            if (e.code === 'KeyK') startXp(g);
            else if (e.code === 'Digit2' || e.code === 'Numpad2')
              startTwoPoint(g);
            return;
          }
          if (g.state === 'xp') {
            if (e.code === 'KeyK') kickXp(g);
            return;
          }

          const onScreen = g.state === 'menu' || g.state === 'over';
          if (onScreen) {
            if (e.code === 'Enter' || e.code === 'Space') {
              g.pressedStart = true;
            } else if (
              g.state === 'menu' &&
              (e.code === 'Digit1' || e.code === 'Numpad1')
            ) {
              g.mode = 1;
              g.pressedStart = true;
            } else if (
              g.state === 'menu' &&
              (e.code === 'Digit2' || e.code === 'Numpad2')
            ) {
              g.mode = 2;
              g.pressedStart = true;
            }
            return;
          }

          if (e.code === 'Space') {
            tryJuke(g);
            return;
          }
          if (e.code === 'Slash') {
            if (g.mode === 2 && g.state === 'play') cycleP2(g);
            return;
          }
          const recvIdx = REC_KEY_INDEX[e.code];
          if (recvIdx !== undefined) {
            startCharge(g, recvIdx);
            return;
          }
          g.keys[e.code] = true;
        };
        const onKeyUp = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          const recvIdx = REC_KEY_INDEX[e.code];
          if (recvIdx !== undefined) {
            releaseCharge(g, recvIdx);
            return;
          }
          delete g.keys[e.code];
        };

        // ---- Touch / pointer controls -------------------------------
        // Menu and game-over are tap-anywhere to start (every pointer
        // type, matching the keyboard Enter/Space path). The functional
        // touch controls below only engage when the touch UI is active,
        // so mouse + keyboard play is unchanged.
        const toGame = (e) => {
          const rect = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * W,
            y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * H,
          };
        };
        const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
        let dragId = null;
        let dragOX = 0;
        let dragOY = 0;
        const chargeIds = new Map();
        const clearMoveKeys = () => {
          for (const k of MOVE_KEYS) delete g.keys[k];
        };
        const applyDrag = (x, y) => {
          clearMoveKeys();
          const dx = x - dragOX;
          const dy = y - dragOY;
          const TH = 10;
          // Screen-relative: downfield (+x) is up-screen and lateral
          // (+y) is right-screen, so drag toward the direction to move.
          if (dy < -TH) g.keys.KeyD = true;
          if (dy > TH) g.keys.KeyA = true;
          if (dx > TH) g.keys.KeyS = true;
          if (dx < -TH) g.keys.KeyW = true;
        };
        const onPointerDown = (e) => {
          const pt = toGame(e);
          const x = pt.x;
          const y = pt.y;
          const st = g.state;
          if (st === 'menu' || st === 'over') {
            if (touchUIFlag && st === 'menu') {
              if (inRect(x, y, MODE_SOLO_RECT)) {
                g.mode = 1;
                g.pressedStart = true;
                return;
              }
              if (inRect(x, y, MODE_TWO_RECT)) {
                g.mode = 2;
                g.pressedStart = true;
                return;
              }
            }
            g.pressedStart = true;
            return;
          }
          if (!touchUIFlag) return;
          if (st === 'playcall') {
            const ids = ['run', 'short', 'deep', 'balanced'];
            if (g.down === 4) ids.push('punt');
            for (let i = 0; i < ids.length; i++) {
              if (inRect(x, y, playcallOptionRect(i))) {
                g.call = ids[i];
                return;
              }
            }
            if (inRect(x, y, PLAYCALL_SNAP_RECT)) {
              if (g.call === 'punt' && g.down === 4) startPunt(g);
              else startPlay(g);
            }
            return;
          }
          if (st === 'convert') {
            if (inRect(x, y, CONVERT_XP_RECT)) startXp(g);
            else if (inRect(x, y, CONVERT_2PT_RECT)) startTwoPoint(g);
            return;
          }
          if (st === 'xp') {
            kickXp(g);
            return;
          }
          if (st === 'play') {
            for (let i = 0; i < 3; i++) {
              if (inRect(x, y, touchPassRect(i))) {
                startCharge(g, i);
                chargeIds.set(e.pointerId, i);
                return;
              }
            }
            if (inRect(x, y, TOUCH_JUKE_RECT)) {
              tryJuke(g);
              return;
            }
            if (dragId === null) {
              dragId = e.pointerId;
              dragOX = x;
              dragOY = y;
            }
            return;
          }
        };
        const onPointerMove = (e) => {
          if (e.pointerId !== dragId || g.state !== 'play') return;
          const pt = toGame(e);
          applyDrag(pt.x, pt.y);
        };
        const endPointer = (e) => {
          if (chargeIds.has(e.pointerId)) {
            const idx = chargeIds.get(e.pointerId);
            chargeIds.delete(e.pointerId);
            releaseCharge(g, idx);
            return;
          }
          if (e.pointerId === dragId) {
            dragId = null;
            clearMoveKeys();
          }
        };
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', endPointer);
        window.addEventListener('pointercancel', endPointer);

        // Fixed 60 Hz simulation step with a frame accumulator; rendering
        // happens once per animation frame.
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;
        const loop = (now) => {
          raf = requestAnimationFrame(loop);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g, STEP / 1000);
            acc -= STEP;
            steps++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          vw = 760;
          vh = 340;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', endPointer);
          window.removeEventListener('pointercancel', endPointer);
        };
      }, []);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            minWidth: 0,
            minHeight: 0,
            overflow: 'hidden',
            background: 'var(--dsw-alias-bg-base)',
            color: 'var(--dsw-alias-label-primary)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 16px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flexShrink: 0,
            },
          },
          h(
            'div',
            { style: { fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap' } },
            t('panel.label'),
          ),
          h(
            'div',
            {
              style: {
                marginLeft: 'auto',
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary)',
                textAlign: 'right',
              },
            },
            touchUIFlag ? t('controlsTouch') : t('controls'),
          ),
        ),
        h(
          'div',
          {
            ref: wrapRef,
            style: {
              flex: 1,
              minHeight: 0,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              padding: 8,
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: {
              display: 'block',
              background: '#000',
              borderRadius: 4,
              touchAction: 'none',
            },
          }),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Plugin entry: locale dictionaries, sidebar entry, main panel.
    // ------------------------------------------------------------------
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'madden-27: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 111,
              locale: NS,
              label: () => t('panel.label'),
            },
            MaddenIcon,
          ),
        );
        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              locale: NS,
              inject: () => ({ t }),
            },
            MaddenGame,
          ),
        );
      },
    };
  },
});