/* ============================================================
   滑动拼图 SLIDING PUZZLE — 3×3 / 4×4 / 5×5 数字华容道
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'easy',   label: '入门', size: 3, desc: '3×3 · 8 格' },
    { id: 'normal', label: '经典', size: 4, desc: '4×4 · 15 格' },
    { id: 'hard',   label: '挑战', size: 5, desc: '5×5 · 24 格' }
  ];

  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  /* ---- 纯函数 ---- */
  function solvedTiles(N) {
    const t = [];
    for (let i = 1; i < N * N; i++) t.push(i);
    t.push(0);
    return t;
  }

  function isSolved(tiles) {
    for (let i = 0; i < tiles.length - 1; i++) if (tiles[i] !== i + 1) return false;
    return tiles[tiles.length - 1] === 0;
  }

  // 经典奇偶性判定：奇数阶看逆序数；偶数阶看「逆序数 + 空格距底行数」
  function isSolvable(tiles, N) {
    const arr = [];
    let blank = -1;
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] === 0) blank = i;
      else arr.push(tiles[i]);
    }
    if (blank < 0 || arr.length !== N * N - 1) return false;
    let inv = 0;
    for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) if (arr[i] > arr[j]) inv++;
    if (N % 2 === 1) return inv % 2 === 0;
    const rowFromBottom = N - Math.floor(blank / N);
    return (inv + rowFromBottom) % 2 === 1;
  }

  function canSlide(tiles, N, idx) {
    const b = tiles.indexOf(0);
    if (idx < 0 || idx >= N * N || idx === b) return false;
    const r = (idx / N) | 0, c = idx % N, br = (b / N) | 0, bc = b % N;
    return (r === br && Math.abs(c - bc) === 1) || (c === bc && Math.abs(r - br) === 1);
  }

  // 让「空格 - (dr,dc)」处的方块滑入空格，返回 { tiles, from, to } 或 null
  function moveInDirection(tiles, N, dr, dc) {
    const b = tiles.indexOf(0);
    const br = (b / N) | 0, bc = b % N;
    const tr = br - dr, tc = bc - dc;
    if (tr < 0 || tc < 0 || tr >= N || tc >= N) return null;
    const idx = tr * N + tc;
    const next = tiles.slice();
    next[b] = next[idx];
    next[idx] = 0;
    return { tiles: next, from: idx, to: b };
  }

  function manhattan(tiles, N) {
    let sum = 0;
    for (let i = 0; i < tiles.length; i++) {
      const v = tiles[i];
      if (!v) continue;
      const r = (i / N) | 0, c = i % N, gr = ((v - 1) / N) | 0, gc = (v - 1) % N;
      sum += Math.abs(r - gr) + Math.abs(c - gc);
    }
    return sum;
  }

  // 从复原状态出发随机合法走步打乱：天然保证有解
  function shuffle(N) {
    const steps = N === 3 ? 48 : N === 4 ? 140 : 240;
    const minMan = N === 3 ? 6 : N === 4 ? 14 : 28;
    let tiles = solvedTiles(N);
    for (let attempt = 0; attempt < 14; attempt++) {
      tiles = solvedTiles(N);
      let blank = N * N - 1, last = -1;
      for (let s = 0; s < steps; s++) {
        const br = (blank / N) | 0, bc = blank % N;
        const opts = [];
        for (const [dr, dc] of DIRS) {
          const nr = br + dr, nc = bc + dc;
          if (nr < 0 || nc < 0 || nr >= N || nc >= N) continue;
          const ni = nr * N + nc;
          if (ni === last) continue;
          opts.push(ni);
        }
        const ni = opts[Math.floor(Math.random() * opts.length)];
        tiles[blank] = tiles[ni];
        tiles[ni] = 0;
        last = blank;
        blank = ni;
      }
      if (!isSolved(tiles) && manhattan(tiles, N) >= minMan) break;
    }
    if (isSolved(tiles)) {
      // 极端兜底：把空格与相邻方块换位，仍是合法且可解的局面
      const b = tiles.indexOf(0);
      const nb = b > 0 ? b - 1 : b + 1;
      tiles[b] = tiles[nb];
      tiles[nb] = 0;
    }
    return tiles;
  }

  Hub.registerGame({
    id: 'sliding',
    name: '滑动拼图',
    en: 'SLIDE PUZZLE',
    color: 'var(--c-sliding)',
    desc: '点击或滑动空格旁的方块，把 1 到 15 按顺序排好，空格留在右下角。3×3、4×4、5×5 三档，每块都是一张高清照片的一部分。',
    levels: LEVELS,
    rules: [
      '点击与空格相邻的方块，它会滑入空格；不相邻的方块无法移动。',
      '桌面端可用方向键 / WASD：方向表示方块滑动的方向；手机上在棋盘上朝该方向滑动即可。',
      '把数字 1 排到左上角，按从左到右、从上到下递增排列，空格留在右下角即通关。',
      '每个方块是一张高清照片的一部分：方块归位后照片会完整拼合。「🖼 换图」从免费图库换一张照片重新开始。',
      '每一局都由「从复原状态随机走步」打乱，保证一定有解。',
      '「撤销」回退一步；「重新打乱」换一局新排列。用时与步数越少越好。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><path d="M19 11.5v8m0 0-2.5-2.5M19 19.5l2.5-2.5"/></svg>',
    algo: { solvedTiles, isSolved, isSolvable, canSlide, moveInDirection, shuffle, manhattan },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const N = level.size;
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));
      const photos = (H.photos && H.photos.all) ? H.photos.all() : [];
      let photo = photos.length ? H.photos.pickRandom() : null;

      const wrap = H.el('div', 'sliding-wrap');
      const board = H.el('div', 'board-sliding');
      board.style.setProperty('--n', String(N));
      board.style.setProperty('--fs', N === 3 ? '14cqw' : N === 4 ? '8.8cqw' : '6.2cqw');
      wrap.appendChild(board);
      const credit = H.el('div', 'slide-credit');
      credit.hidden = true;
      wrap.appendChild(credit);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      const PAD = 2.4, GAP = 1.6;
      const CELL = (100 - PAD * 2 - GAP * (N - 1)) / N;
      function pos(idx) {
        const r = (idx / N) | 0, c = idx % N;
        return { x: PAD + c * (CELL + GAP), y: PAD + r * (CELL + GAP) };
      }

      // 背景槽
      for (let i = 0; i < N * N; i++) {
        const slot = H.el('div', 'slide-slot');
        const p = pos(i);
        slot.style.left = p.x + '%'; slot.style.top = p.y + '%';
        slot.style.width = slot.style.height = CELL + '%';
        board.appendChild(slot);
      }

      let tiles = [], tileEls = new Map(), history = [], moves = 0, won = false;
      let shakeTimer = null;

      function photoLabel() {
        if (!photo) return '';
        return (H.photos && H.photos.title ? H.photos.title(photo) : '') || photo.author || ('#' + photo.id);
      }

      function applyPhoto() {
        const on = !!photo && photos.length > 0;
        board.classList.toggle('has-photo', on);
        if (on) {
          board.dataset.photo = photo.file;
          const esc = H.esc || (s => String(s));
          const title = esc(photoLabel());
          const author = esc(photo.author || 'Unknown');
          const page = esc(photo.page || 'https://picsum.photos');
          credit.innerHTML = '照片：<a href="' + page + '" target="_blank" rel="noopener">' + title + '</a>' +
            ' · 摄影 ' + author +
            ' · 素材 <a href="https://picsum.photos" target="_blank" rel="noopener">Lorem Picsum</a> / Unsplash';
          credit.hidden = false;
        } else {
          delete board.dataset.photo;
          credit.innerHTML = '';
          credit.hidden = true;
        }
      }

      function buildTiles() {
        tileEls.forEach(el => el.remove());
        tileEls = new Map();
        for (let v = 1; v < N * N; v++) {
          const el = H.el('button', 'slide-tile tone-' + ((v - 1) % 6));
          el.type = 'button';
          // 目标格坐标：照片模式下每块显示原图对应的一块切片（--gx/--gy 为背景定位百分比）
          const gr = ((v - 1) / N) | 0, gc = (v - 1) % N;
          el.dataset.gc = String(gc);
          el.dataset.gr = String(gr);
          // 背景百分比定位：容器比图小，P% 表示「图对齐到容器 P% 处」，
          // 因此第 gc 列应取 gc/(N-1)*100%，而不是按 -100% 平移
          const gx = N > 1 ? (gc / (N - 1)) * 100 : 0;
          const gy = N > 1 ? (gr / (N - 1)) * 100 : 0;
          el.style.setProperty('--gx', gx.toFixed(4) + '%');
          el.style.setProperty('--gy', gy.toFixed(4) + '%');
          // 背景图用相对页面路径（内联样式），避免 CSS 自定义属性里的 url() 相对样式表解析
          if (photo && photos.length) el.style.backgroundImage = 'url("' + photo.file + '")';
          el.innerHTML = '<span class="slide-num">' + v + '</span>';
          el.addEventListener('click', () => {
            const idx = tiles.indexOf(v);
            if (idx >= 0) tryMove(idx);
          });
          el.addEventListener('contextmenu', e => e.preventDefault());
          board.appendChild(el);
          tileEls.set(v, el);
        }
      }

      function render() {
        for (const [v, el] of tileEls) {
          const idx = tiles.indexOf(v);
          if (idx < 0) continue;
          const p = pos(idx);
          el.style.left = p.x + '%'; el.style.top = p.y + '%';
          el.style.width = el.style.height = CELL + '%';
          el.dataset.idx = String(idx);
          const r = (idx / N) | 0, c = idx % N;
          const gr = ((v - 1) / N) | 0, gc = (v - 1) % N;
          el.setAttribute('aria-label', `数字 ${v}，第 ${r + 1} 行第 ${c + 1} 列`);
          el.classList.toggle('tile-ok', r === gr && c === gc);
        }
        board.classList.toggle('solved', won);
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        ctx.setStat('tiles', String(N * N - 1));
      }

      function nudge(idx) {
        const el = tileEls.get(tiles[idx]);
        if (!el) return;
        el.classList.remove('wrong');
        void el.offsetWidth;
        el.classList.add('wrong');
        if (shakeTimer) clearTimeout(shakeTimer);
        shakeTimer = setTimeout(() => {
          shakeTimer = null;
          if (el.classList) el.classList.remove('wrong');
        }, 320);
      }

      function tryMove(idx) {
        if (won) return false;
        if (!canSlide(tiles, N, idx)) { nudge(idx); return false; }
        history.push({ from: idx, to: tiles.indexOf(0) });
        const next = tiles.slice();
        const b = next.indexOf(0);
        next[b] = next[idx];
        next[idx] = 0;
        tiles = next;
        moves = history.length;
        refreshStats();
        render();
        if (isSolved(tiles)) { win(); return true; }
        return true;
      }

      function moveByDirection(dr, dc) {
        if (won) return false;
        const b = tiles.indexOf(0);
        const br = (b / N) | 0, bc = b % N;
        const tr = br - dr, tc = bc - dc;
        if (tr < 0 || tc < 0 || tr >= N || tc >= N) return false;
        return tryMove(tr * N + tc);
      }

      function undo() {
        if (won || !history.length) { H.toast('没有可撤销的操作'); return; }
        const h = history.pop();
        const tmp = tiles[h.from];
        tiles[h.from] = tiles[h.to];
        tiles[h.to] = tmp;
        moves = history.length;
        refreshStats();
        render();
      }

      function win() {
        won = true;
        timer.stop();
        refreshStats();
        render();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('sliding', level.id, stats);
        ctx.onWin({ stats, best, title: '拼图复原！', desc: `${N}×${N} 方块全部归位，共 ${moves} 步。` });
      }

      function switchPhoto() {
        if (photos.length < 2) { H.toast('图库里暂时只有一张照片，稍后会自动补充更多'); return; }
        photo = H.photos.pickRandom(photo ? photo.file : null);
        resetBoard(false);
        H.toast('换了一张新图：' + photoLabel());
      }

      function resetBoard(tip) {
        if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = null; }
        timer.stop();
        timer.reset();
        won = false;
        history = [];
        moves = 0;
        tiles = shuffle(N);
        applyPhoto();
        buildTiles();
        refreshStats();
        render();
        timer.start();
        if (tip) H.toast('已重新打乱');
      }

      /* ---- 键盘：方向 = 方块滑动方向 ---- */
      function onKey(e) {
        if (H.modalOpen()) return;
        const map = {
          ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
          w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1]
        };
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        const d = map[k];
        if (!d) return;
        e.preventDefault();
        moveByDirection(d[0], d[1]);
      }
      document.addEventListener('keydown', onKey);

      /* ---- 触摸滑动 ---- */
      let tsx = 0, tsy = 0, touching = false;
      board.addEventListener('touchstart', e => {
        touching = true; tsx = e.touches[0].clientX; tsy = e.touches[0].clientY;
      }, { passive: true });
      board.addEventListener('touchend', e => {
        if (!touching) return;
        touching = false;
        if (won) return;
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - tsx, dy = t.clientY - tsy;
        if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
        if (Math.abs(dx) > Math.abs(dy)) moveByDirection(0, dx > 0 ? 1 : -1);
        else moveByDirection(dy > 0 ? 1 : -1, 0);
      }, { passive: true });

      stage.actions.innerHTML = '';
      const actions = H.el('div', '');
      actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';
      const mk = (t, fn, cls) => {
        const b = H.el('button', 'action-btn' + (cls ? ' ' + cls : ''), t);
        b.type = 'button';
        b.addEventListener('click', fn);
        actions.appendChild(b);
        return b;
      };
      mk('↶ 撤销', undo);
      mk('🔀 重新打乱', () => resetBoard(true), 'primary');
      mk('🖼 换图', switchPhoto);
      stage.actions.appendChild(actions);

      resetBoard(false);
      return {
        destroy() {
          timer.stop();
          if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = null; }
          document.removeEventListener('keydown', onKey);
        }
      };
    }
  });
})();
