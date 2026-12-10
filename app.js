(function () {
  'use strict';

  var TOTAL = 50;
  var STORAGE_KEY = 'fortune-cookies-v1';
  // Момент ролика cookie-open.webm (2,5 с), когда бумажка вылетела и легла горизонтально:
  // 0,8 с — бумажка показывается, 1,3 с — вылетает вверх, ~1,5 с — расправлена над печенькой.
  var REVEAL_AT = 1.45;
  var VIDEO_START_TIMEOUT = 1200; // мс: если ролик не пошёл — сразу показываем картинку и текст

  var CARDS = (window.FORTUNE_CARDS || []).slice();
  var CARD_BY_ID = {};
  CARDS.forEach(function (c) { CARD_BY_ID[c.id] = c; });

  var I18N = {
    ru: {
      title: 'Новогоднее печенье',
      counter: function (n) { return 'Открыто ' + n + ' из ' + TOTAL; },
      restart: 'Начать заново',
      settings: 'Оформление',
      close: 'К печенькам',
      font: 'Шрифт карточки',
      textSize: 'Размер текста',
      numSize: 'Размер номерков',
      styleReset: 'Сбросить оформление',
      done: 'Готово',
      confirm: 'Начать игру заново? Все печеньки закроются, а карточки перемешаются.',
      cancel: 'Отмена',
      confirmOk: 'Начать заново',
      congrats: 'Все 50 печенек открыты! С Новым годом! 🎉',
      hooray: 'Ура!',
      board: 'Печеньки с номерами от 1 до 50',
      cookie: function (n, open) { return 'Печенька номер ' + n + (open ? ', открыта' : ''); },
      lang: 'Язык',
      cats: {
        ded_moroz_gift: 'Подарок от Деда Мороза',
        komparz_gift: 'Подарок от массовки',
        prediction: 'Предсказание',
        task: 'Задание'
      }
    },
    cs: {
      title: 'Novoroční sušenky štěstí',
      counter: function (n) { return 'Otevřeno ' + n + ' z ' + TOTAL; },
      restart: 'Začít znovu',
      settings: 'Vzhled',
      close: 'Zpět k sušenkám',
      font: 'Písmo kartičky',
      textSize: 'Velikost textu',
      numSize: 'Velikost čísel',
      styleReset: 'Obnovit vzhled',
      done: 'Hotovo',
      confirm: 'Začít hru znovu? Všechny sušenky se zavřou a kartičky se zamíchají.',
      cancel: 'Zrušit',
      confirmOk: 'Začít znovu',
      congrats: 'Všech 50 sušenek je otevřených! Šťastný nový rok! 🎉',
      hooray: 'Hurá!',
      board: 'Sušenky s čísly od 1 do 50',
      cookie: function (n, open) { return 'Sušenka číslo ' + n + (open ? ', otevřená' : ''); },
      lang: 'Jazyk',
      cats: {
        ded_moroz_gift: 'Dárek od Dědy Mráze',
        komparz_gift: 'Dárek od Massovky',
        prediction: 'Předpověď',
        task: 'Úkol'
      }
    }
  };

  var FONTS = {
    georgia: 'Georgia, "Times New Roman", serif',
    verdana: 'Verdana, Geneva, sans-serif',
    arial: 'Arial, "Helvetica Neue", Helvetica, sans-serif'
  };
  var DEFAULT_STYLE = { font: 'georgia', textScale: 100, numScale: 100 };

  // ---------- Хранилище (с запасным вариантом в памяти) ----------
  var storage = (function () {
    try {
      var k = '__fc_test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return window.localStorage;
    } catch (e) { return null; }
  })();

  function load() {
    if (!storage) return null;
    try { return JSON.parse(storage.getItem(STORAGE_KEY) || 'null'); } catch (e) { return null; }
  }
  function save() {
    if (!storage) return;
    try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* игра продолжает работать в памяти */ }
  }

  function shuffledIds() {
    var ids = CARDS.map(function (c) { return c.id; });
    for (var i = ids.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var t = ids[i]; ids[i] = ids[j]; ids[j] = t;
    }
    return ids;
  }
  function randInt(n) {
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }

  function validLayout(order) {
    if (!Array.isArray(order) || order.length !== TOTAL || CARDS.length !== TOTAL) return false;
    var seen = {};
    for (var i = 0; i < order.length; i++) {
      if (!CARD_BY_ID[order[i]] || seen[order[i]]) return false;
      seen[order[i]] = true;
    }
    return true;
  }

  function newGameState(prev) {
    return {
      order: shuffledIds(),         // order[номер-1] = id карточки
      opened: [],                   // открытые номера (1–50)
      congratsShown: false,
      lang: prev && prev.lang === 'cs' ? 'cs' : 'ru',
      style: normalizeStyle(prev && prev.style)
    };
  }
  function normalizeStyle(s) {
    s = s || {};
    return {
      font: FONTS[s.font] ? s.font : DEFAULT_STYLE.font,
      textScale: clampNum(s.textScale, 70, 150, DEFAULT_STYLE.textScale),
      numScale: clampNum(s.numScale, 60, 140, DEFAULT_STYLE.numScale)
    };
  }
  function clampNum(v, min, max, def) {
    v = Number(v);
    if (!isFinite(v)) return def;
    return Math.min(max, Math.max(min, v));
  }

  var saved = load();
  var state;
  if (saved && validLayout(saved.order)) {
    state = {
      order: saved.order,
      opened: (Array.isArray(saved.opened) ? saved.opened : []).filter(function (n, i, a) {
        return Number.isInteger(n) && n >= 1 && n <= TOTAL && a.indexOf(n) === i;
      }),
      congratsShown: !!saved.congratsShown,
      lang: saved.lang === 'cs' ? 'cs' : 'ru',
      style: normalizeStyle(saved.style)
    };
  } else {
    state = newGameState(saved);
  }
  save();

  // ---------- DOM ----------
  var $ = function (id) { return document.getElementById(id); };
  var board = $('board');
  var boardWrap = $('boardWrap');
  var counter = $('counter');
  var reveal = $('reveal');
  var video = $('openVideo');
  var paperImg = $('paperImg');
  var cardNum = $('cardNum');
  var cardCat = $('cardCat');
  var cardText = $('cardText');
  var closeBtn = $('closeBtn');
  var settingsDlg = $('settingsDlg');
  var confirmDlg = $('confirmDlg');
  var congratsDlg = $('congratsDlg');
  var fontSelect = $('fontSelect');
  var textRange = $('textRange');
  var numRange = $('numRange');

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  var videoUsable = !!(video.canPlayType && video.canPlayType('video/webm; codecs="vp9"'));
  var videoFailed = false;
  video.addEventListener('error', function () { videoFailed = true; });

  // ---------- Прозрачный фон ролика ----------
  // Chrome и Firefox понимают прозрачность в WebM. Safari её игнорирует и показывает
  // зелёную подложку — тогда убираем зелёный цвет сами, рисуя кадры на canvas.
  var keyCanvas = document.getElementById('keyCanvas');
  var keyCtx = null;
  var isSafari = /^((?!chrome|chromium|crios|fxios|edg|android).)*safari/i.test(navigator.userAgent);
  var alphaMode = null; // 'native' | 'key' | 'none'
  var simulateGreen = false;
  function detectAlpha() {
    if (alphaMode) return alphaMode;
    if (video.readyState < 2) return isSafari ? 'key' : 'native'; // ещё не знаем точно
    try {
      var c = document.createElement('canvas');
      c.width = c.height = 4;
      var x = c.getContext('2d');
      x.drawImage(video, 0, 0, 4, 4);
      var d = x.getImageData(0, 0, 1, 1).data; // угол кадра — это фон
      alphaMode = (d[3] > 128 && d[1] > d[0] + 60 && d[1] > d[2] + 60) ? 'key' : 'native';
    } catch (e) {
      // Кадр нельзя прочитать (например, файл открыт с диска): в Safari показываем картинку
      alphaMode = isSafari ? 'none' : 'native';
    }
    return alphaMode;
  }
  video.addEventListener('loadeddata', detectAlpha);

  function drawKeyed() {
    var w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return true;
    if (!keyCtx) keyCtx = keyCanvas.getContext('2d', { willReadFrequently: true });
    if (keyCanvas.width !== w || keyCanvas.height !== h) { keyCanvas.width = w; keyCanvas.height = h; }
    keyCtx.clearRect(0, 0, w, h);
    if (simulateGreen) { keyCtx.fillStyle = '#16c82c'; keyCtx.fillRect(0, 0, w, h); } // только для проверки
    keyCtx.drawImage(video, 0, 0, w, h);
    var img;
    try { img = keyCtx.getImageData(0, 0, w, h); } catch (e) { return false; }
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      var m = r > b ? r : b;
      var diff = g - m;
      if (diff > -6) {
        var a = 1 - (diff + 6) / 60;
        a = a > 0 ? a * a : 0;
        var avg = (r + b) >> 1;
        d[i + 1] = avg < g ? avg : g; // убираем зелёный отсвет по краям и в тенях
        d[i + 3] = a * d[i + 3];
      }
    }
    keyCtx.putImageData(img, 0, 0);
    return true;
  }
  var keyLoopId = 0;
  function startKeyLoop() {
    var id = ++keyLoopId;
    function step() {
      if (id !== keyLoopId || reveal.hidden) return;
      if (!drawKeyed()) { alphaMode = 'none'; showStatic(); return; }
      if (video.ended) return;
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function stopKeyLoop() { keyLoopId++; }

  function numSrc(n) { return 'number-' + (n < 10 ? '0' : '') + n + '.png'; }
  function t() { return I18N[state.lang]; }
  function isOpened(n) { return state.opened.indexOf(n) !== -1; }

  // ---------- Поле ----------
  var cookieButtons = [];
  function buildBoard() {
    board.innerHTML = '';
    cookieButtons = [];
    for (var n = 1; n <= TOTAL; n++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cookie';
      b.dataset.n = String(n);
      var ci = document.createElement('img');
      ci.className = 'c-img';
      ci.alt = '';
      ci.draggable = false;
      var ni = document.createElement('img');
      ni.className = 'n-img';
      ni.alt = '';
      ni.draggable = false;
      ni.src = numSrc(n);
      b.appendChild(ci);
      b.appendChild(ni);
      board.appendChild(b);
      cookieButtons.push(b);
    }
    refreshBoard();
  }
  function refreshBoard() {
    cookieButtons.forEach(function (b, i) {
      var n = i + 1;
      var open = isOpened(n);
      b.classList.toggle('opened', open);
      var src = open ? 'cookie-broken.png' : 'cookie-whole.png';
      var img = b.firstChild;
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
      b.setAttribute('aria-label', t().cookie(n, open));
    });
    counter.textContent = t().counter(state.opened.length);
  }

  board.addEventListener('click', function (e) {
    var b = e.target.closest('.cookie');
    if (b) openCookie(Number(b.dataset.n), b);
  });

  // Стрелки на клавиатуре перемещают фокус по сетке
  board.addEventListener('keydown', function (e) {
    var b = e.target.closest('.cookie');
    if (!b) return;
    var i = Number(b.dataset.n) - 1;
    var cols = currentCols;
    var j = null;
    if (e.key === 'ArrowRight') j = i + 1;
    else if (e.key === 'ArrowLeft') j = i - 1;
    else if (e.key === 'ArrowDown') j = i + cols;
    else if (e.key === 'ArrowUp') j = i - cols;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = TOTAL - 1;
    if (j === null) return;
    e.preventDefault();
    if (j >= 0 && j < TOTAL) cookieButtons[j].focus();
  });

  // Размер сетки: 10 × 5 на широком экране, меньше столбцов на узком
  var currentCols = 5;
  function layoutBoard() {
    var cs = getComputedStyle(boardWrap);
    var W = boardWrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var MAX_CELL = 170, MIN_CELL = 84;
    // Просторная сетка: 5 печенек в ряд, на узком экране — сколько помещается
    var gap = Math.round(Math.max(16, Math.min(72, W * 0.045)));
    var cols = 5;
    while (cols > 2 && (W - gap * (cols - 1)) / cols < MIN_CELL) cols--;
    var cell = Math.floor(Math.min(MAX_CELL, (W - gap * (cols - 1)) / cols));
    currentCols = cols;
    var root = document.documentElement.style;
    root.setProperty('--cols', cols);
    root.setProperty('--cell', cell + 'px');
    root.setProperty('--gap', gap + 'px');
  }
  window.addEventListener('resize', layoutBoard);

  // ---------- Раскрытие карточки ----------
  var currentN = null;
  var returnFocus = null;
  var watchRaf = 0;
  var startTimer = 0;

  function fillCard() {
    if (currentN == null) return;
    var card = CARD_BY_ID[state.order[currentN - 1]];
    cardNum.src = numSrc(currentN);
    cardNum.alt = String(currentN);
    cardCat.textContent = t().cats[card.category] || card.category;
    cardText.textContent = card[state.lang] || card.ru;
    cardText.lang = state.lang;
  }

  function openCookie(n, btn) {
    if (currentN != null) return;
    var first = !isOpened(n);
    currentN = n;
    returnFocus = btn || null;
    if (first) {
      state.opened.push(n);
      save();
      refreshBoard();
    }
    fillCard();
    reveal.classList.remove('shown', 'static');
    reveal.hidden = false;
    document.body.style.overflow = 'hidden';

    var wantVideo = first && videoUsable && !videoFailed && detectAlpha() !== 'none' && !(reduceMotion && reduceMotion.matches);
    if (wantVideo) playVideo(); else showStatic();
  }

  function playVideo() {
    paperImg.hidden = true;
    video.hidden = false;
    var keyed = detectAlpha() === 'key';
    video.classList.toggle('keyed', keyed);
    keyCanvas.hidden = !keyed;
    if (keyed && keyCtx) keyCtx.clearRect(0, 0, keyCanvas.width, keyCanvas.height);
    try { video.currentTime = 0; } catch (e) {}
    reveal.focus();
    var p;
    try { p = video.play(); } catch (e) { showStatic(); return; }
    if (p && p.catch) p.catch(function () { if (!isShown()) showStatic(); });
    if (keyed) startKeyLoop();

    // Ждём, пока перемотка в начало действительно применится, и только потом следим за временем
    var sawStart = false;
    clearTimeout(startTimer);
    startTimer = setTimeout(function () {
      if (!isShown() && (!sawStart || video.currentTime < 0.05 || video.error)) showStatic();
    }, VIDEO_START_TIMEOUT);

    cancelAnimationFrame(watchRaf);
    (function watch() {
      if (reveal.hidden || isShown()) return;
      if (video.error) { videoFailed = true; showStatic(); return; }
      if (!sawStart) {
        if (!video.seeking && video.currentTime < REVEAL_AT - 0.5) sawStart = true;
        watchRaf = requestAnimationFrame(watch);
        return;
      }
      if (video.currentTime >= REVEAL_AT || video.ended) { showCard(); return; }
      watchRaf = requestAnimationFrame(watch);
    })();
  }

  function isShown() { return reveal.classList.contains('shown'); }

  function showCard() {
    clearTimeout(startTimer);
    reveal.classList.add('shown');
    closeBtn.focus({ preventScroll: true });
  }

  function showStatic() {
    clearTimeout(startTimer);
    cancelAnimationFrame(watchRaf);
    stopKeyLoop();
    try { video.pause(); } catch (e) {}
    video.hidden = true;
    keyCanvas.hidden = true;
    paperImg.hidden = false;
    reveal.classList.add('static');
    showCard();
  }

  function closeReveal() {
    if (currentN == null) return;
    clearTimeout(startTimer);
    cancelAnimationFrame(watchRaf);
    stopKeyLoop();
    try { video.pause(); video.currentTime = 0; } catch (e) {}
    reveal.hidden = true;
    reveal.classList.remove('shown', 'static');
    document.body.style.overflow = '';
    currentN = null;
    if (returnFocus) returnFocus.focus({ preventScroll: true });
    if (state.opened.length >= TOTAL && !state.congratsShown) {
      state.congratsShown = true;
      save();
      openDialog(congratsDlg);
    }
  }

  closeBtn.addEventListener('click', closeReveal);
  video.addEventListener('ended', function () { if (!reveal.hidden && !isShown()) showCard(); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !reveal.hidden) {
      e.preventDefault();
      closeReveal();
    }
  });

  // ---------- Язык ----------
  function applyLang() {
    var L = t();
    document.documentElement.lang = state.lang === 'cs' ? 'cs' : 'ru';
    document.title = L.title;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var v = L[el.getAttribute('data-i18n')];
      if (typeof v === 'string') el.textContent = v;
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      var v = L[el.getAttribute('data-i18n-aria')];
      if (typeof v === 'string') { el.setAttribute('aria-label', v); el.title = v; }
    });
    document.querySelectorAll('.lang').forEach(function (g) { g.setAttribute('aria-label', L.lang + ' / ' + (state.lang === 'cs' ? 'Язык' : 'Jazyk')); });
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang));
    });
    board.setAttribute('aria-label', L.board);
    refreshBoard();
    fillCard();
  }
  document.querySelectorAll('.lang-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      if (state.lang === b.dataset.lang) return;
      state.lang = b.dataset.lang;
      save();
      applyLang();
    });
  });

  // ---------- Оформление ----------
  function applyStyle() {
    var s = state.style;
    var root = document.documentElement.style;
    root.setProperty('--card-font', FONTS[s.font]);
    root.setProperty('--text-scale', String(s.textScale / 100));
    root.setProperty('--num-scale', String(s.numScale / 100));
    fontSelect.value = s.font;
    textRange.value = s.textScale;
    numRange.value = s.numScale;
    $('textOut').textContent = s.textScale + '%';
    $('numOut').textContent = s.numScale + '%';
  }
  fontSelect.addEventListener('change', function () { state.style.font = fontSelect.value; applyStyle(); save(); });
  textRange.addEventListener('input', function () { state.style.textScale = Number(textRange.value); applyStyle(); save(); });
  numRange.addEventListener('input', function () { state.style.numScale = Number(numRange.value); applyStyle(); save(); });
  $('styleResetBtn').addEventListener('click', function () {
    state.style = normalizeStyle(DEFAULT_STYLE);
    applyStyle();
    save();
  });

  function openDialog(d) {
    if (typeof d.showModal === 'function') d.showModal();
    else d.setAttribute('open', '');
  }
  $('settingsBtn').addEventListener('click', function () { openDialog(settingsDlg); });

  // ---------- Начать заново ----------
  $('restartBtn').addEventListener('click', function () {
    confirmDlg.returnValue = '';
    openDialog(confirmDlg);
  });
  confirmDlg.addEventListener('close', function () {
    if (confirmDlg.returnValue !== 'ok') return;
    var keep = { lang: state.lang, style: state.style };
    state = newGameState(keep);
    save();
    refreshBoard();
    if (cookieButtons[0]) cookieButtons[0].focus();
  });

  // ---------- Старт ----------
  if (CARDS.length !== TOTAL) {
    console.error('cards.js: ожидалось ' + TOTAL + ' карточек, найдено ' + CARDS.length);
  }
  buildBoard();
  applyStyle();
  applyLang();
  layoutBoard();
  // Пересчитать после загрузки шрифтов/картинок (высота шапки могла измениться)
  window.addEventListener('load', layoutBoard);

  // Для проверки из консоли
  window.__fortuneGame = {
    state: function () { return JSON.parse(JSON.stringify(state)); },
    alphaMode: function () { return alphaMode; },
    simulateSafari: function () { alphaMode = 'key'; simulateGreen = true; },
    storageAvailable: !!storage
  };
})();
