/* ============================================================
   连连看 LIANLIANKAN — 点击两个相同图案，连线拐角不超过 2 个即可消除
   棋盘外圈留有一圈空白通路；地图尺寸与图标素材都集中在 LEVELS / ICONS 中，便于替换
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  // 图标素材：想换主题只需改这里（emoji 或单个字符），图案数量由 kinds 控制
  const ICONS = ['🍎', '🍋', '🍇', '🍉', '🍓', '🥝', '🍑', '🍒', '🥑', '🌽', '🍄', '🌻'];

  // 地图库：cols × rows 必须为偶数；kinds 为使用的图案种类数（≤ ICONS.length）
  const LEVELS = [
    { id: 'easy',   label: '入门', cols: 6,  rows: 4, kinds: 6 },
    { id: 'normal', label: '经典', cols: 8,  rows: 6, kinds: 8 },
    { id: 'hard',   label: '挑战', cols: 10, rows: 8, kinds: 10 }
  ];
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const OPP = [1, 0, 3, 2];   // DIRS 中每个方向的反方向索引

  /* ---- 纯函数 ---- */
  function makeRng(rng) { return rng || Math.random; }

  // 生成带外圈的棋盘：尺寸 (rows+2) × (cols+2)，外圈全 0；内圈 1..rows / 1..cols 为图案编号
  function buildBoard(cols, rows, kinds, rng) {
    const rnd = makeRng(rng);
    const total = cols * rows;
    const pairs = total / 2;
    const list = [];
    for (let i = 0; i < pairs; i++) {
      const k = (i % kinds) + 1;
      list.push(k, k);
    }
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = list[i]; list[i] = list[j]; list[j] = t;
    }
    const W = cols + 2, Hh = rows + 2;
    const grid = new Array(W * Hh).fill(0);
    let p = 0;
    for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) grid[r * W + c] = list[p++];
    return grid;
  }

  function isCleared(grid, cols, rows) {
    const W = cols + 2;
    for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) if (grid[r * W + c] !== 0) return false;
    return true;
  }

  // 找从 a=[r1,c1] 到 b=[r2,c2] 的连线（拐角 ≤ 2，可走外圈）；返回拐点数组 [[r,c],...] 或 null
  function findPath(grid, cols, rows, a, b) {
    const W = cols + 2, Hh = rows + 2;
    const ar = a[0], ac = a[1], br = b[0], bc = b[1];
    if (ar === br && ac === bc) return null;
    if (grid[ar * W + ac] === 0 || grid[ar * W + ac] !== grid[br * W + bc]) return null;
    const inB = (r, c) => r >= 0 && r < Hh && c >= 0 && c < W;
    const isTarget = (r, c) => r === br && c === bc;
    const isFree = (r, c) => inB(r, c) && grid[r * W + c] === 0;
    const hit = (cells) => cells.length && isTarget(cells[cells.length - 1][0], cells[cells.length - 1][1]);
    function ray(r, c, d) {
      const out = [];
      let rr = r + DIRS[d][0], cc = c + DIRS[d][1];
      while (inB(rr, cc)) {
        if (isTarget(rr, cc)) { out.push([rr, cc]); break; }
        if (grid[rr * W + cc] !== 0) break;
        out.push([rr, cc]);
        rr += DIRS[d][0]; cc += DIRS[d][1];
      }
      return out;
    }
    // 0 拐角
    for (let d = 0; d < 4; d++) {
      const c1 = ray(ar, ac, d);
      if (hit(c1)) return [[ar, ac], c1[c1.length - 1]];
    }
    // 1 拐角
    for (let d = 0; d < 4; d++) {
      const r1 = ray(ar, ac, d);
      for (const P of r1) {
        for (let d2 = 0; d2 < 4; d2++) {
          if (d2 === d || d2 === OPP[d]) continue;
          const r2 = ray(P[0], P[1], d2);
          if (hit(r2)) return [[ar, ac], P.slice(), r2[r2.length - 1]];
        }
      }
    }
    // 2 拐角
    for (let d = 0; d < 4; d++) {
      const r1 = ray(ar, ac, d);
      for (const P of r1) {
        for (let d2 = 0; d2 < 4; d2++) {
          if (d2 === d || d2 === OPP[d]) continue;
          const r2 = ray(P[0], P[1], d2);
          for (const Q of r2) {
            if (isTarget(Q[0], Q[1])) continue;
            for (let d3 = 0; d3 < 4; d3++) {
              if (d3 === d2 || d3 === OPP[d2]) continue;
              const r3 = ray(Q[0], Q[1], d3);
              if (hit(r3)) return [[ar, ac], P.slice(), Q.slice(), r3[r3.length - 1]];
            }
          }
        }
      }
    }
    return null;
  }

  // 找棋盘上任意一对可连通的相同图案；返回 [[r1,c1],[r2,c2]] 或 null
  function findAnyPair(grid, cols, rows) {
    const W = cols + 2;
    const byKind = new Map();
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        const k = grid[r * W + c];
        if (!k) continue;
        if (!byKind.has(k)) byKind.set(k, []);
        byKind.get(k).push([r, c]);
      }
    }
    for (const cells of byKind.values()) {
      for (let i = 0; i < cells.length; i++) {
        for (let j = i + 1; j < cells.length; j++) {
          if (findPath(grid, cols, rows, cells[i], cells[j])) return [cells[i], cells[j]];
        }
      }
    }
    return null;
  }

  function removePair(grid, a, b, cols) {
    const W = cols + 2;
    grid[a[0] * W + a[1]] = 0;
    grid[b[0] * W + b[1]] = 0;
    return grid;
  }

  // 把剩余图案重新洗牌，尽量保证洗后存在可连通的配对；返回新棋盘
  function shuffleRemaining(grid, cols, rows, rng) {
    const rnd = makeRng(rng);
    const W = cols + 2, Hh = rows + 2;
    const vals = [];
    for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) {
      const v = grid[r * W + c];
      if (v) vals.push(v);
    }
    let out = grid.slice();
    for (let tries = 0; tries < 30; tries++) {
      for (let i = vals.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = vals[i]; vals[i] = vals[j]; vals[j] = t;
      }
      out = new Array(W * Hh).fill(0);
      let p = 0;
      for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) {
        const v = grid[r * W + c];
        if (v) out[r * W + c] = vals[p++];
      }
      if (!findAnyPair(out, cols, rows)) out = null; else return out;
      if (tries === 29) {
        // 极端情况：退化为原有布局
        const copy = grid.slice();
        if (findAnyPair(copy, cols, rows)) return copy;
        return out || copy;
      }
      // 重新收集 vals（保持多重集不变）
      vals.length = 0;
      for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) {
        const v = grid[r * W + c];
        if (v) vals.push(v);
      }
    }
    return out || grid.slice();
  }

  Hub.registerGame({
    id: 'lianliankan',
    name: '连连看',
    en: 'LINK GAME',
    color: 'var(--c-lianliankan)',
    desc: '点击两个相同的图案，只要能用不超过 2 个拐角的线连起来就能消除（路线可以绕到棋盘外圈）。把棋盘上的图案全部清空即通关。',
    levels: LEVELS,
    rules: [
      '点击一个图案选中它，再点击另一个相同的图案尝试消除。',
      '两个图案之间必须能用一条不穿过其它图案的折线相连，且折线的拐角最多 2 个（路线可以走到棋盘外圈再绕回来）。',
      '连线成功则两个图案一起消失，并画出这次连接的路线；连不上会让图案抖动提示。',
      '图案全部消除即通关；如果剩余的图案怎么都连不上，可以点「重排」把它们重新打乱。',
      '「提示」会高亮一对当前可消除的图案；用时与步数越少越好。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="2.5" y="3.5" width="6" height="6" rx="1.6"/><rect x="15.5" y="14.5" width="6" height="6" rx="1.6"/><rect x="15.5" y="3.5" width="6" height="6" rx="1.6" opacity=".4"/><path d="M5.5 9.5v6.5h13V9.5" stroke-dasharray="2 2"/></svg>',
    algo: { buildBoard, isCleared, findPath, findAnyPair, removePair, shuffleRemaining, LEVELS, ICONS },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const COLS = level.cols, ROWS = level.rows, KINDS = level.kinds;
      const W = COLS + 2;
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'llk-wrap');
      const boardWrap = H.el('div', 'llk-board-wrap');
      const board = H.el('div', 'board-llk');
      board.style.setProperty('--cols', String(COLS));
      board.style.setProperty('--rows', String(ROWS));
      boardWrap.style.setProperty('--cols', String(COLS));
      boardWrap.style.setProperty('--rows', String(ROWS));
      // 外圈留出一格宽，连线可以绕棋盘外侧走
      boardWrap.style.setProperty('--pad', (100 / (COLS + 2)).toFixed(4) + '%');
      board.setAttribute('role', 'group');
      board.setAttribute('aria-label', '连连看棋盘');
      const SVG_NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'llk-lines');
      svg.setAttribute('viewBox', `-1 -1 ${COLS + 2} ${ROWS + 2}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('aria-hidden', 'true');
      const lineBack = document.createElementNS(SVG_NS, 'polyline');
      lineBack.setAttribute('class', 'llk-line-back');
      const lineFront = document.createElementNS(SVG_NS, 'polyline');
      lineFront.setAttribute('class', 'llk-line');
      svg.appendChild(lineBack); svg.appendChild(lineFront);
      boardWrap.appendChild(board);
      boardWrap.appendChild(svg);
      wrap.appendChild(boardWrap);
      const tip = H.el('div', 'llk-tip');
      tip.textContent = '相同图案 · 拐角不超过 2 个即可连线消除（可绕棋盘外圈）';
      wrap.appendChild(tip);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let grid = [];
      let tiles = [];       // 内圈按钮，按 r,c 索引：tiles[(r-1)*COLS + (c-1)]
      let selected = null;  // {r,c}
      let hint = null;      // [[r,c],[r,c]]
      let moves = 0, won = false, busy = false;
      let lineTimer = null, wrongTimer = null;
      let roundId = 0;

      function iconFor(kind) { return ICONS[(kind - 1) % ICONS.length]; }
      function toneFor(kind) { return (kind - 1) % 8; }

      function buildTiles() {
        board.innerHTML = '';
        tiles = [];
        for (let r = 1; r <= ROWS; r++) {
          for (let c = 1; c <= COLS; c++) {
            const b = H.el('button', 'llk-tile');
            b.type = 'button';
            b.dataset.r = String(r);
            b.dataset.c = String(c);
            b.addEventListener('click', () => onTile(r, c));
            b.addEventListener('contextmenu', e => e.preventDefault());
            board.appendChild(b);
            tiles.push(b);
          }
        }
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        ctx.setStat('progress', `${COLS * ROWS - remaining()}/${COLS * ROWS}`);
      }

      function remaining() {
        let cnt = 0;
        for (let r = 1; r <= ROWS; r++) for (let c = 1; c <= COLS; c++) if (grid[r * W + c]) cnt++;
        return cnt;
      }

      function tileEl(r, c) { return tiles[(r - 1) * COLS + (c - 1)]; }

      function render() {
        for (let r = 1; r <= ROWS; r++) {
          for (let c = 1; c <= COLS; c++) {
            const el = tileEl(r, c);
            const kind = grid[r * W + c];
            const sel = !!selected && selected.r === r && selected.c === c;
            const h = !!hint && hint.some(([hr, hc]) => hr === r && hc === c);
            el.classList.toggle('gone', !kind);
            el.classList.toggle('sel', sel);
            el.classList.toggle('hint', h);
            el.disabled = !kind || won;
            if (kind) {
              const icon = iconFor(kind);
              if (el.textContent !== icon) el.textContent = icon;
              el.dataset.kind = String(kind);
              el.dataset.tone = String(toneFor(kind));
              el.setAttribute('aria-label', `${icon} 第 ${r} 行第 ${c} 列${sel ? '，已选中' : ''}`);
              el.setAttribute('aria-pressed', sel ? 'true' : 'false');
            } else {
              el.textContent = '';
              delete el.dataset.kind;
              el.setAttribute('aria-label', '空位');
              el.setAttribute('aria-pressed', 'false');
            }
          }
        }
      }

      function clearLine() {
        if (lineTimer) { clearTimeout(lineTimer); lineTimer = null; }
        lineBack.setAttribute('points', '');
        lineFront.setAttribute('points', '');
        svg.classList.remove('show');
      }

      function drawLine(points) {
        const pts = points.map(([r, c]) => `${(c - 0.5).toFixed(2)},${(r - 0.5).toFixed(2)}`).join(' ');
        lineBack.setAttribute('points', pts);
        lineFront.setAttribute('points', pts);
        svg.classList.add('show');
      }

      function shakeTile(r, c) {
        const el = tileEl(r, c);
        if (!el) return;
        el.classList.remove('wrong');
        void el.offsetWidth;
        el.classList.add('wrong');
        if (wrongTimer) clearTimeout(wrongTimer);
        wrongTimer = setTimeout(() => {
          wrongTimer = null;
          for (const t of tiles) t.classList.remove('wrong');
        }, 340);
      }

      function onTile(r, c) {
        if (won || busy) return;
        if (!grid[r * W + c]) return;
        hint = null;
        if (!selected) {
          selected = { r, c };
          render();
          return;
        }
        if (selected.r === r && selected.c === c) {
          selected = null;
          render();
          return;
        }
        const a = [selected.r, selected.c], b = [r, c];
        const ka = grid[a[0] * W + a[1]], kb = grid[b[0] * W + b[1]];
        if (ka !== kb) {
          selected = { r, c };
          render();
          return;
        }
        const path = findPath(grid, COLS, ROWS, a, b);
        if (!path) {
          shakeTile(r, c);
          selected = { r, c };
          render();
          H.toast('这两个图案暂时连不通：需要拐角不超过 2 个且路线不被挡住');
          return;
        }
        // 消除
        busy = true;
        selected = null;
        drawLine(path);
        const elA = tileEl(a[0], a[1]), elB = tileEl(b[0], b[1]);
        elA.classList.add('matched'); elB.classList.add('matched');
        removePair(grid, a, b, COLS);
        moves++;
        refreshStats();
        const rid = roundId;
        lineTimer = setTimeout(() => {
          lineTimer = null;
          if (rid !== roundId) return;
          clearLine();
          elA.classList.remove('matched'); elB.classList.remove('matched');
          busy = false;
          render();
          if (isCleared(grid, COLS, ROWS)) { win(); return; }
          if (!findAnyPair(grid, COLS, ROWS)) {
            grid = shuffleRemaining(grid, COLS, ROWS);
            H.toast('没有可消除的配对了，已自动重排剩余图案');
            render();
          }
        }, 240);
        render();
      }

      function win() {
        won = true;
        busy = false;
        timer.stop();
        clearLine();
        refreshStats();
        render();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('lianliankan', level.id, stats);
        ctx.onWin({ stats, best, title: '全部消除！', desc: `${COLS}×${ROWS} 棋盘 ${COLS * ROWS} 个图案全部消除，共 ${moves} 步。` });
      }

      function shuffleBoard(tipText) {
        if (won) return;
        grid = shuffleRemaining(grid, COLS, ROWS);
        selected = null; hint = null;
        render();
        if (tipText) H.toast(tipText);
      }

      function showHint() {
        if (won) return;
        const pair = findAnyPair(grid, COLS, ROWS);
        if (!pair) {
          H.toast('没有可以连通的配对，点「重排」打乱一下');
          return;
        }
        hint = pair;
        selected = null;
        render();
        H.toast(`提示：第 ${pair[0][0]} 行第 ${pair[0][1]} 列 与 第 ${pair[1][0]} 行第 ${pair[1][1]} 列 可以连线`);
      }

      function resetBoard(tipText) {
        roundId++;
        if (lineTimer) { clearTimeout(lineTimer); lineTimer = null; }
        if (wrongTimer) { clearTimeout(wrongTimer); wrongTimer = null; }
        busy = false;
        timer.stop();
        timer.reset();
        grid = buildBoard(COLS, ROWS, KINDS);
        // 保证开局存在可消除的配对
        let guard = 0;
        while (!findAnyPair(grid, COLS, ROWS) && guard++ < 40) grid = buildBoard(COLS, ROWS, KINDS);
        selected = null; hint = null; moves = 0; won = false;
        clearLine();
        buildTiles();
        refreshStats();
        render();
        timer.start();
        if (tipText) H.toast(tipText);
      }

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
      mk('💡 提示', showHint, 'primary');
      mk('🔀 重排', () => shuffleBoard('已重排剩余图案'));
      mk('🔄 重新开始', () => resetBoard('已重新开局'));
      stage.actions.appendChild(actions);

      resetBoard(null);
      return {
        destroy() {
          timer.stop();
          roundId++;
          if (lineTimer) { clearTimeout(lineTimer); lineTimer = null; }
          if (wrongTimer) { clearTimeout(wrongTimer); wrongTimer = null; }
        }
      };
    }
  });
})();
