/* ============================================================
   记忆翻牌 MEMORY MATCH — 翻开两张相同的牌完成配对
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const ICONS = ['🍎', '🍋', '🍇', '🍉', '🍓', '🍒', '🍑', '🥝', '🍍', '🥑',
    '🌽', '🥕', '🍄', '🌸', '🌻', '🍀', '🎈', '🎁', '⭐', '⚽'];

  const LEVELS = [
    { id: 'easy',   label: '入门', cols: 4, rows: 3, desc: '4×3 · 6 对' },
    { id: 'normal', label: '经典', cols: 4, rows: 4, desc: '4×4 · 8 对' },
    { id: 'hard',   label: '挑战', cols: 5, rows: 4, desc: '5×4 · 10 对' }
  ];

  /* ---- 纯函数：按行列数生成一副成对且已洗好的牌 ---- */
  // icons 可选：不传时用内置 emoji；传数组时（如照片素材路径）从其中取对
  function buildDeck(cols, rows, icons) {
    if (cols * rows % 2 !== 0) throw new Error('Memory: card count must be even');
    const pairs = (cols * rows) / 2;
    const pool = (Array.isArray(icons) && icons.length) ? icons : ICONS;
    if (pairs > pool.length) throw new Error('Memory: not enough icons');
    const picked = H.shuffle(pool).slice(0, pairs);
    const deck = [];
    picked.forEach((icon, pair) => {
      deck.push({ icon, pair });
      deck.push({ icon, pair });
    });
    return H.shuffle(deck).map((c, i) => ({ idx: i, icon: c.icon, pair: c.pair }));
  }

  function countPairs(deck) {
    const map = new Map();
    for (const c of deck) map.set(c.icon, (map.get(c.icon) || 0) + 1);
    return { kinds: map.size, allPairs: [...map.values()].every(n => n === 2) };
  }

  Hub.registerGame({
    id: 'memory',
    name: '记忆翻牌',
    en: 'MEMORY MATCH',
    color: 'var(--c-memory)',
    desc: '每次翻开两张牌，图案相同就能配对成功。照片素材足够时牌面自动换成高清照片；记住每张牌的位置，用最少的步数把全部卡片配对。',
    levels: LEVELS,
    rules: [
      '点击卡片翻开它；每次翻两张，若图案相同则配对成功并保持翻开。',
      '若两张图案不同，它们会在短暂停留后翻回去，记住位置下次再试。',
      '同一时间只能翻开两张牌；已配对的牌不能再点击。',
      '把所有卡片全部配对即通关，步数（翻牌次数）与用时越少越好。',
      '图库里有足够照片时牌面使用免费高清照片（来自 Lorem Picsum / Unsplash），否则使用内置图案。',
      '「重新开始」会重新洗牌开一局新的。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="11" height="15" rx="2"/><rect x="9.5" y="3" width="11" height="15" rx="2"/><path d="M15 8.4l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z"/></svg>',
    algo: { buildDeck, countPairs },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const COLS = level.cols, ROWS = level.rows, PAIRS = (COLS * ROWS) / 2;
      const MISMATCH_MS = 850;
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));
      // 图库照片足够时使用照片牌面，否则回退到内置图案
      const photoLib = (H.photos && H.photos.all) ? H.photos.all() : [];
      const photoMode = photoLib.length >= PAIRS;
      const iconPool = photoMode ? photoLib.map(p => p.thumb || p.file) : null;

      function isPhotoIcon(icon) { return typeof icon === 'string' && icon.indexOf('assets/') === 0; }
      function faceHTML(icon) {
        if (isPhotoIcon(icon)) {
          return '<img class="mem-photo" src="' + icon + '" alt="" loading="lazy" draggable="false" />';
        }
        return icon;
      }
      function labelOf(icon) {
        if (!isPhotoIcon(icon)) return icon;
        const p = (H.photos && H.photos.byFile) ? H.photos.byFile(icon) : null;
        if (!p) return '照片';
        return (p.title || '照片') + '（' + (p.author || 'Unknown') + ' 摄）';
      }

      const wrap = H.el('div', 'memory-wrap');
      const board = H.el('div', 'board-memory');
      board.style.setProperty('--cols', String(COLS));
      board.style.setProperty('--rows', String(ROWS));
      wrap.appendChild(board);
      const note = H.el('div', 'memory-note',
        photoMode ? '翻开两张相同的照片即可配对 · 照片素材来自 Lorem Picsum / Unsplash' : '翻开两张相同的牌即可配对');
      wrap.appendChild(note);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let cards = [], cardEls = [];
      let first = -1, lock = false, moves = 0, matched = 0, won = false;
      let pendingTimer = null, roundId = 0;

      function clearPending() {
        if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
      }

      function buildBoard() {
        board.innerHTML = '';
        cardEls = cards.map((c, i) => {
          const b = H.el('button', 'mem-card');
          b.type = 'button';
          b.dataset.icon = c.icon;
          b.dataset.pair = String(c.pair);
          b.innerHTML = '<span class="mem-inner">' +
            '<span class="mem-face mem-back" aria-hidden="true"><i>?</i></span>' +
            '<span class="mem-face mem-front" aria-hidden="true">' + faceHTML(c.icon) + '</span>' +
            '</span>';
          b.addEventListener('click', () => flip(i));
          b.addEventListener('contextmenu', e => e.preventDefault());
          board.appendChild(b);
          return b;
        });
        for (let i = 0; i < cards.length; i++) renderCard(i);
      }

      function renderCard(i) {
        const c = cards[i], el = cardEls[i];
        if (!el) return;
        const open = c.flipped || c.matched;
        el.classList.toggle('flipped', open);
        el.classList.toggle('matched', c.matched);
        el.setAttribute('aria-pressed', open ? 'true' : 'false');
        const label = labelOf(c.icon);
        el.setAttribute('aria-label', c.matched
          ? `第 ${i + 1} 张牌，已配对 ${label}`
          : open ? `第 ${i + 1} 张牌，已翻开 ${label}` : `第 ${i + 1} 张牌，未翻开`);
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        ctx.setStat('pairs', matched + '/' + PAIRS);
      }

      function flip(i) {
        if (won || lock) return;
        const c = cards[i];
        if (!c || c.matched || c.flipped) return;
        c.flipped = true;
        renderCard(i);
        if (first < 0) { first = i; return; }

        const a = first;
        first = -1;
        moves++;
        if (cards[a].icon === c.icon) {
          cards[a].matched = true;
          c.matched = true;
          cards[a].flipped = true;
          c.flipped = true;
          matched++;
          renderCard(a);
          renderCard(i);
          refreshStats();
          if (matched === PAIRS) win();
        } else {
          lock = true;
          refreshStats();
          const id = roundId;
          pendingTimer = setTimeout(() => {
            pendingTimer = null;
            if (id !== roundId || won) return;       // 重开/通关后作废迟到的翻回
            cards[a].flipped = false;
            cards[i].flipped = false;
            lock = false;
            renderCard(a);
            renderCard(i);
          }, MISMATCH_MS);
        }
      }

      function win() {
        won = true;
        lock = false;
        clearPending();
        timer.stop();
        refreshStats();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('memory', level.id, stats);
        ctx.onWin({ stats, best, title: '全部配对！', desc: `${PAIRS} 对卡片全部翻开，共 ${moves} 步。` });
      }

      function resetBoard(tip) {
        clearPending();
        timer.stop();
        timer.reset();
        roundId++;
        cards = buildDeck(COLS, ROWS, iconPool).map(c => ({ icon: c.icon, pair: c.pair, flipped: false, matched: false }));
        first = -1; lock = false; moves = 0; matched = 0; won = false;
        buildBoard();
        refreshStats();
        timer.start();
        if (tip) H.toast('已重新洗牌，开始新的一局');
      }

      stage.actions.innerHTML = '';
      const actions = H.el('div', '');
      actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';
      const again = H.el('button', 'action-btn primary', '🔄 重新开始');
      again.type = 'button';
      again.addEventListener('click', () => resetBoard(true));
      actions.appendChild(again);
      stage.actions.appendChild(actions);

      resetBoard(false);
      return {
        destroy() {
          clearPending();
          timer.stop();
        }
      };
    }
  });
})();
