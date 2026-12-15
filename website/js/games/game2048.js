/* ============================================================
   2048 — 棋盘尺寸/初始块分档 + 滑动手势 + 合并动画
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'easy',   label: '轻松', size: 4, target: 128,  initTiles: 2 },
    { id: 'normal', label: '经典', size: 4, target: 2048, initTiles: 2 },
    { id: 'hard',   label: '挑战', size: 5, target: 4096, initTiles: 4 }
  ];

  function colorFor(v) {
    const map = {
      2: '#2a3142', 4: '#3a4460', 8: '#7c8cff', 16: '#8b7bff',
      32: '#9d7cff', 64: '#b388ff', 128: '#37d3c0', 256: '#2cc0b0',
      512: '#3fb950', 1024: '#e3b341', 2048: '#f0883e', 4096: '#f85149', 8192: '#ff7b72'
    };
    return map[v] || '#f85149';
  }

  /* ---- 纯函数：向 (dr,dc) 方向滑动 + 合并，返回新网格与得分 ----
     规则：每个方块每次移动只合并一次（[2,2,2,2] → [4,4] 而非 [8]）。 */
  function slide(grid, dr, dc) {
    const N = grid.length;
    const next = grid.map(row => row.slice());
    const merged = Array.from({ length: N }, () => new Array(N).fill(false));
    const rows = Array.from({ length: N }, (_, i) => i);
    const cols = Array.from({ length: N }, (_, i) => i);
    if (dr > 0) rows.reverse();
    if (dc > 0) cols.reverse();
    let moved = false, gained = 0, best = 0;
    for (const r of rows) for (const c of cols) {
      const tile = next[r][c];
      if (!tile) continue;
      let nr = r, nc = c;
      while (true) {
        const pr = nr + dr, pc = nc + dc;
        if (pr < 0 || pr >= N || pc < 0 || pc >= N || next[pr][pc]) break;
        nr = pr; nc = pc;
      }
      const tr = nr + dr, tc = nc + dc;
      const target = (tr >= 0 && tr < N && tc >= 0 && tc < N) ? next[tr][tc] : null;
      if (target && target.v === tile.v && !merged[tr][tc]) {
        target.v *= 2;
        merged[tr][tc] = true;
        if (nr !== r || nc !== c) next[nr][nc] = null;
        next[r][c] = null;
        gained += target.v;
        if (target.v > best) best = target.v;
        moved = true;
      } else if (nr !== r || nc !== c) {
        next[nr][nc] = tile;
        next[r][c] = null;
        moved = true;
      }
    }
    return { grid: next, moved, gained, best };
  }

  function canMove(grid) {
    const N = grid.length;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (!grid[r][c]) return true;
      if (c + 1 < N && grid[r][c + 1] && grid[r][c + 1].v === grid[r][c].v) return true;
      if (r + 1 < N && grid[r + 1][c] && grid[r + 1][c].v === grid[r][c].v) return true;
    }
    return false;
  }

  Hub.registerGame({
    id: '2048',
    name: '2048',
    en: '2048',
    color: 'var(--c-2048)',
    desc: '滑动合并相同数字，达成目标即通关。经典、挑战、轻松三档，棋盘大小和目标值各不同。',
    levels: LEVELS,
    rules: [
      '用方向键 / WASD 或在棋盘上滑动，让所有数字朝一个方向移动。',
      '两个相同数字相撞会合并成它们的和；每次移动后会出现一个新数字。',
      '达成目标数字即通关；若棋盘填满且无法移动则失败。',
      '「撤销」回退一步，「重开」开始新的一局。分数自动记录最高值。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>',
    /* 纯算法导出（供自动化验证脚本调用） */
    algo: { slide, canMove, colorFor },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const N = level.size;
      let grid, score = 0, uid = 0, history = [], won = false, over = false;

      const wrap = H.el('div', 'board-2048-wrap');
      const gridEl = H.el('div', 'board-2048-grid');
      wrap.appendChild(gridEl);
      let overlay = null, overlayTimer = null;
      function clearOverlayTimer() { if (overlayTimer) { clearTimeout(overlayTimer); overlayTimer = null; } }

      // 百分比网格：PAD/GAP/Cell 均为相对棋盘容器的百分比，不依赖测量宽度
      const PAD = 2.5, GAP = 2.2;
      const CELL = (100 - PAD * 2 - GAP * (N - 1)) / N;
      // 背景格
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const bg = H.el('div', 'cell2048');
        const p = pos(r, c);
        bg.style.left = p.x + '%'; bg.style.top = p.y + '%';
        bg.style.width = bg.style.height = CELL + '%';
        gridEl.appendChild(bg);
      }
      function pos(r, c) {
        const x = PAD + c * (CELL + GAP);
        const y = PAD + r * (CELL + GAP);
        return { x, y };
      }

      function addRandom() {
        const empty = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) empty.push([r, c]);
        if (!empty.length) return;
        const [r, c] = H.pick(empty);
        const v = Math.random() < 0.9 ? 2 : 4;
        grid[r][c] = { v: v, id: ++uid, isNew: true };
      }

      function reset() {
        clearOverlayTimer();
        grid = Array.from({ length: N }, () => new Array(N).fill(null));
        score = 0; uid = 0; history = []; won = false; over = false;
        startTime = Date.now();
        for (let i = 0; i < level.initTiles; i++) addRandom();
        if (overlay) { overlay.remove(); overlay = null; }
        render(); refreshStats();
      }

      function render() {
        wrap.querySelectorAll('.tile2048').forEach(t => t.remove());
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const tile = grid[r][c];
          if (!tile) continue;
          const p = pos(r, c);
          const t = H.el('div', 'tile2048' + (tile.isNew ? ' pop' : ''));
          t.textContent = tile.v;
          t.style.background = colorFor(tile.v);
          t.style.width = t.style.height = CELL + '%';
          t.style.left = p.x + '%';
          t.style.top = p.y + '%';
          t.style.color = (tile.v <= 4) ? '#c9d2e3' : '#080b10';
          wrap.appendChild(t);
          tile.isNew = false;
        }
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(Math.floor((Date.now() - startTime) / 1000)));
        ctx.setStat('score', String(score));
        ctx.setStat('best', String(getBest()));
        ctx.setStat('target', String(level.target));
      }
      let startTime = Date.now();

      function getBest() {
        const d = H.store.read();
        return (d.best2048 && d.best2048[level.id]) || 0;
      }
      function saveBest() {
        if (score > getBest()) {
          const d = H.store.read();
          d.best2048 = d.best2048 || {}; d.best2048[level.id] = score;
          H.store.write(d);
        }
      }

      function snapshot() {
        return {
          grid: grid.map(row => row.map(t => t ? { ...t } : null)),
          score, historyLen: history.length
        };
      }

      function move(dr, dc) {
        if (won || over) return;
        const before = snapshot();
        const res = slide(grid, dr, dc);
        if (!res.moved) return;
        grid = res.grid;
        history.push(before);
        score += res.gained;
        if (res.best >= level.target) won = true;
        addRandom();
        saveBest();
        render(); refreshStats();

        if (won) {
          clearOverlayTimer();
          overlayTimer = setTimeout(() => { overlayTimer = null; showOverlay(true); }, 260);
        } else if (!canMove(grid)) {
          over = true;
          clearOverlayTimer();
          overlayTimer = setTimeout(() => { overlayTimer = null; showOverlay(false); }, 260);
        }
      }

      function showOverlay(success) {
        if (success ? !won : !over) return;        // 已重开/撤销：作废迟到的结算
        if (overlay) overlay.remove();
        overlay = H.el('div', 'board-2048-overlay');
        overlay.innerHTML = `<h3>${success ? '目标达成' : '无路可走'}</h3>
          <p>${success ? `你合成了 ${level.target}！` : '棋盘已满，再来一局？'}</p>`;
        const b1 = H.el('button', 'action-btn primary', '再来一局');
        b1.style.maxWidth = '160px';
        b1.addEventListener('click', () => { reset(); });
        overlay.appendChild(b1);
        wrap.appendChild(overlay);

        if (success) {
          const stats = { score, time: Math.floor((Date.now() - startTime) / 1000) };
          const best = H.store.recordWin('2048', level.id, stats);
          ctx.onWin({ stats, best, title: '目标达成', desc: `你合成了 ${level.target}！` });
        }
      }

      function undo() {
        if (!history.length || won) { H.toast('没有可撤销的操作'); return; }
        clearOverlayTimer();
        const s = history.pop();
        grid = s.grid; score = s.score; won = false; over = false;
        if (overlay) { overlay.remove(); overlay = null; }
        render(); refreshStats();
      }

      /* ---- 键盘 ---- */
      function onKey(e) {
        if (H.modalOpen()) return;     // 规则/战绩/结算弹层打开时，不让按键穿透到棋盘
        const map = {
          ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
          w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1]
        };
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (map[k]) { e.preventDefault(); move(map[k][0], map[k][1]); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
      }
      document.addEventListener('keydown', onKey);

      /* ---- 滑动 ---- */
      let sx = 0, sy = 0, touching = false;
      wrap.addEventListener('touchstart', e => {
        touching = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      }, { passive: true });
      wrap.addEventListener('touchend', e => {
        if (!touching) return; touching = false;
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
        if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
        else move(dy > 0 ? 1 : -1, 0);
      }, { passive: true });

      /* ---- 挂载 ---- */
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);
      stage.actions.innerHTML = '';
      const actions = H.el('div', '');
      actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';
      const mk = (t, fn, cls) => { const b = H.el('button', 'action-btn' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.addEventListener('click', fn); actions.appendChild(b); };
      mk('↶ 撤销', undo);
      mk('🔄 重新开始', () => { reset(); H.toast('新的一局'); }, 'primary');
      stage.actions.appendChild(actions);

      startTime = Date.now();
      // 计时器：2048 用轻量 interval 更新
      const statTimer = setInterval(() => {
        if (!won && !over) ctx.setStat('time', H.fmtTime(Math.floor((Date.now() - startTime) / 1000)));
      }, 1000);

      reset();

      return { destroy() { clearOverlayTimer(); document.removeEventListener('keydown', onKey); clearInterval(statTimer); } };
    }
  });
})();
