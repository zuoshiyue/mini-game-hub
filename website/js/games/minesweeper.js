/* ============================================================
   MINESWEEPER — 三档难度 + 首击保护 + 长按插旗 + 递归展开
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'beginner', label: '初级', rows: 9,  cols: 9,  mines: 10 },
    { id: 'intermediate', label: '中级', rows: 16, cols: 16, mines: 40 },
    { id: 'expert', label: '高级', rows: 16, cols: 30, mines: 99 }
  ];

  Hub.registerGame({
    id: 'minesweeper',
    name: '扫雷',
    en: 'MINESWEEPER',
    color: 'var(--c-mine)',
    desc: '找出所有地雷，揭开其余方格。数字代表周围八格中的雷数。首击永远安全。',
    levels: LEVELS,
    rules: [
      '点击方格揭开它；数字表示周围 8 格中有几颗雷。',
      '右键（手机长按）在疑似雷的格子上插旗标记。',
      '双击已揭开的数字，若周围旗数等于该数字则展开其余格子。',
      '第一次点击保证安全，揭开所有非雷格子即通关。'
    ],
    icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4V2m0 20v-2M4 12H2m20 0h-2M6.3 6.3 4.9 4.9m14.2 14.2-1.4-1.4m0-11.4 1.4-1.4M6.3 17.7l-1.4 1.4"/><circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none"/></svg>',

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const R = level.rows, C = level.cols;
      let mines = [], revealed = [], flagged = [], counts = [];
      let started = false, won = false, lost = false, flags = 0, revealedCount = 0;
      let mineCount = level.mines;   // 实际布雷数（用于胜负判定与统计）
      const history = [];

      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));
      const board = H.el('div', 'board board-mine');
      board.style.gridTemplateColumns = `repeat(${C}, auto)`;
      const cells = [];

      function reset() {
        mines = Array.from({ length: R }, () => new Array(C).fill(false));
        revealed = Array.from({ length: R }, () => new Array(C).fill(false));
        flagged = Array.from({ length: R }, () => new Array(C).fill(false));
        counts = Array.from({ length: R }, () => new Array(C).fill(0));
        started = false; won = false; lost = false; flags = 0; revealedCount = 0;
        mineCount = level.mines;
        history.length = 0;
        clearLongPress(); longPressFired = false;
        timer.reset();
        renderBoard();
        refreshStats();
      }

      function neighbors(r, c) {
        const out = [];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < R && nc >= 0 && nc < C) out.push([nr, nc]);
        }
        return out;
      }

      function placeMines(safeR, safeC) {
        const safe = new Set([safeR + ',' + safeC, ...neighbors(safeR, safeC).map(([r, c]) => r + ',' + c)]);
        const pool = [];
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
          if (!safe.has(r + ',' + c)) pool.push([r, c]);
        }
        const chosen = H.shuffle(pool).slice(0, Math.min(level.mines, pool.length));
        mineCount = chosen.length;
        chosen.forEach(([r, c]) => { mines[r][c] = true; });
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
          if (mines[r][c]) continue;
          counts[r][c] = neighbors(r, c).filter(([nr, nc]) => mines[nr][nc]).length;
        }
      }

      function renderBoard() {
        board.innerHTML = '';
        for (let r = 0; r < R; r++) {
          cells[r] = [];
          for (let c = 0; c < C; c++) {
            const cell = H.el('div', 'mine-cell');
            cell.dataset.r = r; cell.dataset.c = c;
            bindCell(cell, r, c);
            board.appendChild(cell);
            cells[r][c] = cell;
          }
        }
      }

      function paint(r, c) {
        const cell = cells[r][c];
        cell.className = 'mine-cell';
        if (mines[r][c] && revealed[r][c]) {
          cell.classList.add('revealed', 'mine');
          if (lost && flagged[r][c]) cell.classList.add('boom');
          cell.innerHTML = flagged[r][c] ? '<div class="mine-mark"></div>' : '✹';
          return;
        }
        if (flagged[r][c] && !revealed[r][c]) {
          cell.classList.add('flag');
          cell.innerHTML = '<div class="mine-mark"></div>';
          return;
        }
        if (revealed[r][c]) {
          cell.classList.add('revealed');
          const n = counts[r][c];
          cell.textContent = n ? n : '';
          if (n) cell.classList.add('n' + n);
        } else {
          cell.textContent = '';
        }
      }
      function paintAll() { for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) paint(r, c); }

      function flood(r, c) {
        const stack = [[r, c]];
        while (stack.length) {
          const [x, y] = stack.pop();
          if (revealed[x][y] || flagged[x][y] || mines[x][y]) continue;
          revealed[x][y] = true; revealedCount++;
          if (counts[x][y] === 0) neighbors(x, y).forEach(([nx, ny]) => {
            if (!revealed[nx][ny] && !mines[nx][ny]) stack.push([nx, ny]);
          });
        }
      }

      function reveal(r, c, silent) {
        if (won || lost || flagged[r][c] || revealed[r][c]) return;
        if (!started) { placeMines(r, c); started = true; timer.start(); }
        if (mines[r][c]) {
          revealed[r][c] = true; lost = true; timer.stop();
          for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (mines[i][j]) revealed[i][j] = true;
          paintAll(); refreshStats();
          ctx.onWin({ lost: true, title: '踩到雷了', desc: '没关系，再来一局！', stats: { time: timer.get() }, best: false });
          return;
        }
        if (!silent) history.push({ type: 'reveal', r, c, before: revealed.map(x => x.slice()), rc: revealedCount });
        flood(r, c);
        paintAll(); refreshStats(); checkWin();
      }

      function toggleFlag(r, c) {
        if (won || lost || revealed[r][c]) return;
        flagged[r][c] = !flagged[r][c];
        flags += flagged[r][c] ? 1 : -1;
        paint(r, c); refreshStats();
      }

      function chord(r, c) {
        if (won || lost || !revealed[r][c] || !counts[r][c]) return;
        const nb = neighbors(r, c);
        const f = nb.filter(([nr, nc]) => flagged[nr][nc]).length;
        if (f !== counts[r][c]) return;
        const targets = nb.filter(([nr, nc]) => !flagged[nr][nc] && !revealed[nr][nc]);
        if (!targets.length) return;
        history.push({ type: 'reveal', r, c, before: revealed.map(x => x.slice()), rc: revealedCount });
        targets.forEach(([nr, nc]) => reveal(nr, nc, true));
      }

      function checkWin() {
        if (won) return;
        if (revealedCount === R * C - mineCount) {
          won = true; timer.stop();
          // 通关：所有雷自动插旗、错误旗标清除
          for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
            flagged[r][c] = !!mines[r][c];
            if (mines[r][c]) revealed[r][c] = false;
          }
          flags = mineCount;
          paintAll(); refreshStats();
          const stats = { time: timer.get() };
          const best = H.store.recordWin('minesweeper', level.id, stats);
          ctx.onWin({ stats, best, title: '扫雷成功', desc: '雷区被你清得干干净净。' });
        }
      }

      let longPressTimer = null, longPressFired = false;
      function clearLongPress() { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; } }
      function bindCell(cell, r, c) {
        cell.addEventListener('click', (e) => {
          if (longPressFired) { longPressFired = false; return; }
          reveal(r, c);
        });
        cell.addEventListener('dblclick', (e) => { e.preventDefault(); chord(r, c); });
        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          // 手机长按已由定时器插旗；Android 随后还会触发 contextmenu，
          // 若不拦掉会把旗子又翻回去（看起来"长按无效"）。
          if (longPressFired) return;
          toggleFlag(r, c);
        });
        cell.addEventListener('touchstart', (e) => {
          longPressFired = false;
          clearLongPress();
          longPressTimer = setTimeout(() => {
            longPressTimer = null;
            longPressFired = true;
            toggleFlag(r, c);
            if (navigator.vibrate) navigator.vibrate(30);
          }, 420);
        }, { passive: true });
        const cancel = () => clearLongPress();
        cell.addEventListener('touchend', cancel, { passive: true });
        cell.addEventListener('touchmove', cancel, { passive: true });
        cell.addEventListener('touchcancel', cancel, { passive: true });
      }

      function undo() {
        if (!history.length || won || lost) { H.toast(won || lost ? '本局已结束，无法撤销' : '还没有可撤销的展开'); return; }
        const h = history.pop();
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) revealed[r][c] = h.before[r][c];
        revealedCount = h.rc;
        paintAll(); refreshStats(); H.toast('已撤销上一步展开');
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('mines', String(Math.max(0, mineCount - flags)));
        ctx.setStat('opened', revealedCount + '/' + (R * C - mineCount));
      }

      /* ---- 操作区 ---- */
      stage.actions.innerHTML = '';
      const actions = H.el('div', '');
      actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';
      const mk = (t, fn, cls) => { const b = H.el('button', 'action-btn' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.addEventListener('click', fn); actions.appendChild(b); return b; };
      mk('↶ 撤销展开', undo);
      mk('🔄 重新开始', () => { reset(); H.toast('新的一局，首击安全'); }, 'primary');
      stage.actions.appendChild(actions);

      stage.board.innerHTML = '';
      stage.board.appendChild(board);
      reset();

      return { destroy() { timer.stop(); clearLongPress(); } };
    }
  });
})();
