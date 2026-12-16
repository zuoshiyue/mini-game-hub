/* ============================================================
   MINESWEEPER — 三档难度 + 首击保护 + 长按插旗 + 递归展开
   桌面端整盘可见：按可用宽高反推格子边长（fitCellSize）
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'beginner', label: '初级', rows: 9,  cols: 9,  mines: 10 },
    { id: 'intermediate', label: '中级', rows: 16, cols: 16, mines: 40 },
    { id: 'expert', label: '高级', rows: 16, cols: 30, mines: 99 }
  ];

  const CELL_GAP = 2;            // 与 .board-mine 的 gap 保持一致
  const CELL_MAX = 34;           // 桌面舒适上限（与原固定尺寸一致）
  const CELL_MIN = 12;           // 极矮窗口的下限，避免数字挤没
  const DESKTOP_Q = '(min-width: 900px) and (hover: hover)';

  /* 由「棋盘可用宽度 / 可用高度」反推格子边长，向下取整到 0.01px，
     保证 cols*cell + gap*(cols-1) <= maxW 且 rows*cell + gap*(rows-1) <= maxH。
     测不到尺寸时返回上限（退化为原来的固定尺寸）。纯函数，供校验器直接测试。 */
  function fitCellSize(rows, cols, maxW, maxH, maxCell, minCell) {
    const hi = maxCell == null ? CELL_MAX : maxCell;
    const lo = minCell == null ? CELL_MIN : minCell;
    if (!(maxW > 0) || !(maxH > 0) || !(rows > 0) || !(cols > 0)) return hi;
    const byW = (maxW - CELL_GAP * (cols - 1)) / cols;
    const byH = (maxH - CELL_GAP * (rows - 1)) / rows;
    const size = Math.min(hi, byW, byH);
    return Math.max(lo, Math.floor(size * 100) / 100);
  }

  Hub.registerGame({
    id: 'minesweeper',
    name: '扫雷',
    en: 'MINESWEEPER',
    color: 'var(--c-mine)',
    desc: '找出所有地雷，揭开其余方格。数字代表周围八格中的雷数。首击永远安全；电脑端会自动缩放，让整块雷区一眼看全。',
    levels: LEVELS,
    algo: { fitCellSize },
    rules: [
      '点击方格揭开它；数字表示周围 8 格中有几颗雷。',
      '右键（手机长按）在疑似雷的格子上插旗标记。',
      '双击已揭开的数字（手机连续双击即可）：当周围旗子数量正好等于该数字时，立刻展开周围未插旗的格子；空白格会继续连锁展开。',
      '数字周围的旗数已与数字一致时，该数字格会高亮并可双击；旗数不对时双击会抖动提醒。',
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
      let chordWarnTimer = null, chordWarnCell = null;
      let lastTapKey = '', lastTapAt = 0, numPickTimer = null, numPickCell = null;
      const DBL_TAP_MS = 420;        // 双击 / 双击间隔阈值（兼顾手机连点与桌面双击）

      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));
      const board = H.el('div', 'board board-mine');
      board.style.gridTemplateColumns = `repeat(${C}, auto)`;
      const cells = [];

      /* ---- 桌面端整盘可见 ----
         大棋盘（高级 30×16）在电脑上不再横向滚动：加宽游戏区，
         并按棋盘宿主实际宽度与视口剩余高度反推格子边长，写入 --mine-cell。
         手机 / 无测量能力的环境保持原来的固定尺寸 + 滚动查看。 */
      const wideShell = C >= 24;
      if (wideShell) document.body.classList.add('mine-wide');

      function isDesktop() {
        return typeof window.matchMedia === 'function' && !!window.matchMedia(DESKTOP_Q).matches;
      }
      function fitBoard() {
        if (!isDesktop()) { board.classList.remove('fit'); return; }
        const host = board.parentNode;
        const availW = host && host.clientWidth;
        if (!availW) { board.classList.remove('fit'); return; }   // 测不到宽度时退回默认尺寸
        const vh = window.innerHeight || 900;
        const rect = board.getBoundingClientRect ? board.getBoundingClientRect() : null;
        const top = rect ? Math.max(0, rect.top || 0) : 0;
        const availH = Math.max(160, vh - top - 96);              // 预留操作区与面板内边距
        const cell = fitCellSize(R, C, availW, availH);
        board.style.setProperty('--mine-cell', cell + 'px');
        board.classList.add('fit');
      }

      function reset() {
        mines = Array.from({ length: R }, () => new Array(C).fill(false));
        revealed = Array.from({ length: R }, () => new Array(C).fill(false));
        flagged = Array.from({ length: R }, () => new Array(C).fill(false));
        counts = Array.from({ length: R }, () => new Array(C).fill(0));
        started = false; won = false; lost = false; flags = 0; revealedCount = 0;
        mineCount = level.mines;
        history.length = 0;
        clearLongPress(); longPressFired = false;
        clearChordWarn();
        clearNumPick();
        lastTapKey = ''; lastTapAt = 0;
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
          if (counts[x][y] === 0) {
            for (const [nx, ny] of neighbors(x, y)) {
              if (!revealed[nx][ny] && !flagged[nx][ny] && !mines[nx][ny]) stack.push([nx, ny]);
            }
          }
        }
      }

      function snapshot() {
        history.push({ type: 'reveal', before: revealed.map(x => x.slice()), rc: revealedCount });
      }
      function explode(r, c) {
        revealed[r][c] = true; lost = true; timer.stop();
        for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (mines[i][j]) revealed[i][j] = true;
        paintAll(); refreshStats();
        ctx.onWin({ lost: true, title: '踩到雷了', desc: '没关系，再来一局！', stats: { time: timer.get() }, best: false });
      }

      function reveal(r, c) {
        if (won || lost || flagged[r][c] || revealed[r][c]) return;
        if (!started) { placeMines(r, c); started = true; timer.start(); }
        if (mines[r][c]) { explode(r, c); return; }
        snapshot();
        flood(r, c);
        paintAll(); refreshStats(); checkWin();
      }

      function toggleFlag(r, c) {
        if (won || lost || revealed[r][c]) return;
        flagged[r][c] = !flagged[r][c];
        flags += flagged[r][c] ? 1 : -1;
        lastTapKey = ''; lastTapAt = 0;   // 插旗后重置双击计时，避免误触和弦
        paint(r, c); refreshStats();
      }

      function clearChordWarn() {
        if (chordWarnTimer) { clearTimeout(chordWarnTimer); chordWarnTimer = null; }
        if (chordWarnCell) { chordWarnCell.classList.remove('chord-warn'); chordWarnCell = null; }
      }
      function flashChordWarn(r, c) {
        clearChordWarn();
        const cell = cells[r][c];
        chordWarnCell = cell;
        void cell.offsetWidth;   // 重启 CSS 动画
        cell.classList.add('chord-warn');
        chordWarnTimer = setTimeout(() => {
          chordWarnTimer = null;
          if (chordWarnCell) chordWarnCell.classList.remove('chord-warn');
          chordWarnCell = null;
        }, 420);
      }
      function clearNumPick() {
        if (numPickTimer) { clearTimeout(numPickTimer); numPickTimer = null; }
        if (numPickCell) { numPickCell.classList.remove('num-pick'); numPickCell = null; }
      }

      /* 和弦（chording）：双击已揭开的数字，若周围旗数 == 数字，
         一次性展开其余 8 格；空白格由 flood 继续连锁展开。
         整次和弦只生成一条撤销记录，全部展开后统一重绘与判定胜负。 */
      function chord(r, c) {
        if (won || lost || !revealed[r][c] || !counts[r][c]) return 'none';
        const nb = neighbors(r, c);
        const f = nb.filter(([nr, nc]) => flagged[nr][nc]).length;
        if (f !== counts[r][c]) {
          flashChordWarn(r, c);
          H.toast(`数字 ${counts[r][c]} 需要周围有 ${counts[r][c]} 面旗，现在有 ${f} 面`);
          return 'mismatch';
        }
        const targets = nb.filter(([nr, nc]) => !flagged[nr][nc] && !revealed[nr][nc]);
        if (!targets.length) return 'empty';
        const hit = targets.find(([nr, nc]) => mines[nr][nc]);
        if (hit) { explode(hit[0], hit[1]); return 'boom'; }
        snapshot();
        for (const [nr, nc] of targets) flood(nr, nc);
        paintAll(); refreshStats(); checkWin();
        return 'ok';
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

      /* 单击：揭开格子；对已揭开的数字，第一次点击记录时间并轻微脉冲提示，
         420ms 内再次点击同一数字 → 触发和弦（鼠标双击与手机双点都走这条路径）。 */
      function onCellClick(r, c) {
        if (longPressFired) { longPressFired = false; return; }
        if (won || lost) return;
        if (revealed[r][c] && counts[r][c] > 0) {
          const now = Date.now(), key = r + ',' + c;
          if (key === lastTapKey && now - lastTapAt <= DBL_TAP_MS) {
            lastTapKey = ''; lastTapAt = 0;
            clearNumPick();
            chord(r, c);
          } else {
            lastTapKey = key; lastTapAt = now;
            clearNumPick();
            const cell = cells[r][c];
            numPickCell = cell;
            void cell.offsetWidth;
            cell.classList.add('num-pick');
            numPickTimer = setTimeout(() => {
              numPickTimer = null;
              if (numPickCell) numPickCell.classList.remove('num-pick');
              numPickCell = null;
            }, 240);
          }
          return;
        }
        lastTapKey = ''; lastTapAt = 0;
        reveal(r, c);
      }

      function bindCell(cell, r, c) {
        cell.addEventListener('click', () => onCellClick(r, c));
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

      /* 数字周围旗数已匹配且还有未揭开格子时，给数字格加高亮与 title 提示 */
      function updateChordReady() {
        const active = !won && !lost;
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
          const cell = cells[r][c];
          let ready = false;
          if (active && revealed[r][c] && counts[r][c] > 0) {
            let f = 0, hidden = 0;
            for (const [nr, nc] of neighbors(r, c)) {
              if (flagged[nr][nc]) f++;
              else if (!revealed[nr][nc]) hidden++;
            }
            ready = f === counts[r][c] && hidden > 0;
          }
          cell.classList.toggle('chord-ready', ready);
          if (ready) cell.title = '双击快速展开周围格子';
          else if (cell.title) cell.title = '';
        }
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('mines', String(Math.max(0, mineCount - flags)));
        ctx.setStat('opened', revealedCount + '/' + (R * C - mineCount));
        updateChordReady();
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
      fitBoard();
      window.addEventListener('resize', fitBoard);

      return {
        destroy() {
          timer.stop(); clearLongPress(); clearChordWarn(); clearNumPick();
          window.removeEventListener('resize', fitBoard);
          if (wideShell) document.body.classList.remove('mine-wide');
        }
      };
    }
  });
})();
