/* ============================================================
   数织 NONOGRAM — 根据每行每列的数字线索涂黑格子，最后显现隐藏图案
   题库：5×5 / 8×8 / 10×10 共 22 幅像素画（HEART、STAR…），可继续往 PUZZLES 里添加
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  // 题库：'#' 涂黑，'.' 留白；每个图案必须是 N 行 × N 列
  const PUZZLES = {
    5: [
      { name: '爱心',  pic: ['.#.#.', '#####', '#####', '.###.', '..#..'] },
      { name: '星星',  pic: ['..#..', '.###.', '#####', '.###.', '..#..'] },
      { name: '十字',  pic: ['..#..', '..#..', '#####', '..#..', '..#..'] },
      { name: '小房子', pic: ['..#..', '.###.', '#####', '#...#', '#...#'] },
      { name: '蘑菇',  pic: ['.###.', '#####', '.###.', '..#..', '.###.'] },
      { name: '字母 X', pic: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'] },
      { name: '字母 T', pic: ['#####', '..#..', '..#..', '..#..', '..#..'] },
      { name: '帆船',  pic: ['..#..', '..##.', '..###', '..##.', '#####'] }
    ],
    8: [
      { name: '爱心', pic: ['........', '.##..##.', '########', '########', '########', '.######.', '..####..', '...##...'] },
      { name: '猫脸', pic: ['#......#', '##....##', '#.#..#.#', '########', '#.#..#.#', '##.##.##', '.######.', '........'] },
      { name: '笑脸', pic: ['..####..', '.#....#.', '#.#..#.#', '#......#', '#.#..#.#', '#..##..#', '.#....#.', '..####..'] },
      { name: '小外星人', pic: ['..#..#..', '...##...', '.######.', '##.##.##', '########', '#.####.#', '#.#..#.#', '...##...'] },
      { name: '蘑菇', pic: ['..####..', '.######.', '########', '...##...', '...##...', '..####..', '..####..', '........'] },
      { name: '小房子', pic: ['...##...', '..####..', '.######.', '########', '#......#', '#..##..#', '#..##..#', '########'] }
    ],
    10: [
      { name: '爱心', pic: ['..........', '..##..##..', '.########.', '##########', '##########', '.########.', '..######..', '...####...', '....##....', '..........'] },
      { name: '星星', pic: ['....##....', '...####...', '...####...', '##########', '.########.', '..######..', '..######..', '.###..###.', '.##....##.', '..........'] },
      { name: '笑脸', pic: ['..######..', '.########.', '##########', '###.##.###', '###.##.###', '##########', '###....###', '####..####', '.########.', '..######..'] },
      { name: '小外星人', pic: ['..........', '..#....#..', '...#..#...', '..######..', '.##.##.##.', '##########', '#.######.#', '#.#....#.#', '...####...', '..#....#..'] },
      { name: '蘑菇', pic: ['...####...', '.########.', '##########', '##########', '.########.', '..#.##.#..', '...####...', '...####...', '..######..', '..........'] },
      { name: '帆船', pic: ['....#.....', '...##.....', '..###.....', '.####.....', '#####.....', '....#.....', '....#.....', '##########', '.########.', '..........'] },
      { name: '小房子', pic: ['....##....', '...####...', '..######..', '.########.', '##########', '##..##..##', '##..##..##', '####..####', '####..####', '##########'] },
      { name: '圣诞树', pic: ['....##....', '...####...', '..######..', '...####...', '..######..', '.########.', '..######..', '.########.', '##########', '....##....'] }
    ]
  };

  const LEVELS = [
    { id: 'easy',   label: '入门', size: 5 },
    { id: 'normal', label: '经典', size: 8 },
    { id: 'hard',   label: '挑战', size: 10 }
  ];

  /* ---- 纯函数 ---- */
  function bitmapToGrid(rows) {
    return rows.map(row => Array.from(row, ch => (ch === '#' ? 1 : 0)));
  }

  // 一行里的连续涂黑段长度；全空返回 []
  function lineClues(line) {
    const out = [];
    let cur = 0;
    for (const v of line) {
      if (v === 1) cur++;
      else if (cur) { out.push(cur); cur = 0; }
    }
    if (cur) out.push(cur);
    return out;
  }

  function computeClues(grid) {
    const n = grid.length;
    const rows = grid.map(lineClues);
    const cols = [];
    for (let c = 0; c < n; c++) {
      const col = [];
      for (let r = 0; r < n; r++) col.push(grid[r][c]);
      cols.push(lineClues(col));
    }
    return { rows, cols };
  }

  // 一行当前状态：'ok'（已满足线索） / 'over'（已经超出线索不可能满足） / 'pending'
  // cells 值：1 已涂黑，0/2 未涂黑
  function lineStatus(cells, clues) {
    const runs = [];
    let cur = 0;
    for (const v of cells) {
      if (v === 1) cur++;
      else if (cur) { runs.push(cur); cur = 0; }
    }
    if (cur) runs.push(cur);
    if (!clues.length) return runs.length === 0 ? 'ok' : 'over';
    if (runs.length > clues.length) return 'over';
    for (let i = 0; i < runs.length; i++) {
      if (runs[i] > clues[i]) return 'over';
      // 不是最后一段且长度已经等于线索，却还没断开 —— 实际已断开才会进入 runs，这里只检查大小
    }
    // 已完成的段必须完全相等；最后一段若已相等也算完成
    let allEqual = runs.length === clues.length;
    if (allEqual) for (let i = 0; i < runs.length; i++) if (runs[i] !== clues[i]) { allEqual = false; break; }
    // 中间段如果已经封口（出现 0）且比对应线索短，则永远无法补齐 → over
    for (let i = 0; i < runs.length; i++) {
      const closed = i < runs.length - 1 || cells[cells.length - 1] !== 1;
      if (closed && runs[i] < clues[i]) return 'over';
    }
    if (allEqual) return 'ok';
    return 'pending';
  }

  // 整个棋盘每行每列都满足线索即完成（允许与内置答案不同的合法解）
  function isBoardSolved(cells, clues, n) {
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) row.push(cells[r * n + c]);
      if (lineStatus(row, clues.rows[r]) !== 'ok') return false;
    }
    for (let c = 0; c < n; c++) {
      const col = [];
      for (let r = 0; r < n; r++) col.push(cells[r * n + c]);
      if (lineStatus(col, clues.cols[c]) !== 'ok') return false;
    }
    return true;
  }

  // 解析题库为统一数据：{name, n, solution: 二维数组, clues}
  function buildPuzzle(entry, n) {
    if (!entry || !Array.isArray(entry.pic) || entry.pic.length !== n) throw new Error('Nonogram: bad puzzle');
    for (const row of entry.pic) if (row.length !== n) throw new Error('Nonogram: bad puzzle width');
    const solution = bitmapToGrid(entry.pic);
    return { name: entry.name, n, solution, clues: computeClues(solution), pic: entry.pic.slice() };
  }

  function getPuzzles(n) {
    return (PUZZLES[n] || []).map(e => buildPuzzle(e, n));
  }

  Hub.registerGame({
    id: 'nonogram',
    name: '数织',
    en: 'NONOGRAM',
    color: 'var(--c-nonogram)',
    desc: '每一行、每一列外侧的数字，是这一行/列里连续涂黑格子的长度（按顺序）。按线索推理出所有该涂黑的格子，最后会浮现出一幅像素图案。',
    levels: LEVELS,
    rules: [
      '格子外侧的数字是线索：例如「3 1」表示这一行/列里有一段连续 3 格涂黑，隔开至少一格空白后，还有一段连续 1 格涂黑。',
      '点击格子循环切换：空白 → 涂黑 → 打叉（标记确定不涂）→ 空白；右键可以直接在空白与打叉之间切换。',
      '某一行/列的线索已经满足时数字会变绿；如果涂出的段数超过线索或已封口的段比线索短，数字会变红提醒。',
      '把每一行、每一列都涂成符合线索的样子即通关，所有格子都正确时就会显现隐藏图案。',
      '题库内置 22 幅 5×5、8×8、10×10 的像素画图案；「提示」会帮你填出一个符合答案的格子。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-width="1.2"/><path d="M5 6.5h2.5M5 11.5h2M5 17h3.5M10.5 5.5h3M11 12l2.5 2.5m0-2.5L11 14.5M17 5.5h2M17 11h2M17 17h2"/></svg>',
    algo: { PUZZLES, LEVELS, bitmapToGrid, lineClues, computeClues, lineStatus, isBoardSolved, buildPuzzle, getPuzzles },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const N = level.size;
      const puzzles = getPuzzles(N);
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'ng-wrap');
      const titleEl = H.el('div', 'ng-title');
      const gridEl = H.el('div', 'ng-grid');
      gridEl.style.setProperty('--n', String(N));
      const cornerEl = H.el('div', 'ng-corner');
      cornerEl.setAttribute('aria-hidden', 'true');
      const colHost = H.el('div', 'ng-col-clues');
      colHost.setAttribute('aria-hidden', 'true');
      const rowHost = H.el('div', 'ng-row-clues');
      const board = H.el('div', 'board-ng');
      board.setAttribute('role', 'group');
      board.setAttribute('aria-label', '数织棋盘');
      gridEl.appendChild(cornerEl);
      gridEl.appendChild(colHost);
      gridEl.appendChild(rowHost);
      gridEl.appendChild(board);
      wrap.appendChild(titleEl);
      wrap.appendChild(gridEl);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let idx = 0;              // 当前题库序号
      let puzzle = null;
      let cells = [];           // 0 空 / 1 黑 / 2 叉
      let moves = 0, won = false, round = 0;
      let hintCell = -1, hintTimer = null;
      let cellEls = [], rowClueEls = [], colClueEls = [];

      function makeClue(text) {
        if (text === '0') { const s = H.el('span', 'ng-num zero', '0'); return s; }
        return H.el('span', 'ng-num', text);
      }

      function buildBoard() {
        colHost.innerHTML = '';
        rowHost.innerHTML = '';
        board.innerHTML = '';
        rowClueEls = []; colClueEls = []; cellEls = [];
        // 列线索（从上到下显示）
        for (let c = 0; c < N; c++) {
          const col = H.el('div', 'ng-col-clue');
          const clues = puzzle.clues.cols[c];
          const group = H.el('div', 'ng-nums');
          if (!clues.length) group.appendChild(makeClue('0'));
          else for (const n of clues) group.appendChild(makeClue(String(n)));
          col.appendChild(group);
          colHost.appendChild(col);
          colClueEls.push(group);
        }
        // 行线索
        for (let r = 0; r < N; r++) {
          const row = H.el('div', 'ng-row-clue');
          const clues = puzzle.clues.rows[r];
          if (!clues.length) row.appendChild(makeClue('0'));
          else for (const n of clues) row.appendChild(makeClue(String(n)));
          rowHost.appendChild(row);
          rowClueEls.push(row);
        }
        // 格子
        for (let r = 0; r < N; r++) {
          for (let c = 0; c < N; c++) {
            const i = r * N + c;
            const b = H.el('button', 'ng-cell');
            b.type = 'button';
            b.dataset.i = String(i);
            b.addEventListener('click', () => cycleCell(i));
            b.addEventListener('contextmenu', e => { e.preventDefault(); toggleMark(i); });
            board.appendChild(b);
            cellEls.push(b);
          }
        }
      }

      function totalInk() {
        let t = 0;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (puzzle.solution[r][c]) t++;
        return t;
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        let filled = 0;
        for (const v of cells) if (v === 1) filled++;
        ctx.setStat('progress', `${filled}/${totalInk()}`);
      }

      function updateClueStatus() {
        for (let r = 0; r < N; r++) {
          const row = [];
          for (let c = 0; c < N; c++) row.push(cells[r * N + c]);
          const st = lineStatus(row, puzzle.clues.rows[r]);
          rowClueEls[r].classList.toggle('done', st === 'ok');
          rowClueEls[r].classList.toggle('over', st === 'over');
        }
        for (let c = 0; c < N; c++) {
          const col = [];
          for (let r = 0; r < N; r++) col.push(cells[r * N + c]);
          const st = lineStatus(col, puzzle.clues.cols[c]);
          colClueEls[c].classList.toggle('done', st === 'ok');
          colClueEls[c].classList.toggle('over', st === 'over');
        }
      }

      function render() {
        for (let i = 0; i < cells.length; i++) {
          const el = cellEls[i];
          const v = cells[i];
          const r = Math.floor(i / N) + 1, c = i % N + 1;
          el.classList.toggle('filled', v === 1);
          el.classList.toggle('marked', v === 2);
          el.classList.toggle('hint', i === hintCell);
          el.textContent = v === 2 ? '✕' : '';
          el.setAttribute('aria-pressed', v === 1 ? 'true' : 'false');
          el.setAttribute('aria-label', `第 ${r} 行第 ${c} 列，${v === 1 ? '已涂黑' : v === 2 ? '已打叉' : '空白'}`);
        }
        updateClueStatus();
      }

      function markHint(i) {
        hintCell = i;
        if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
        hintTimer = setTimeout(() => {
          hintTimer = null; hintCell = -1;
          if (cellEls[i]) cellEls[i].classList.remove('hint');
        }, 2400);
      }

      function afterChange() {
        moves++;
        refreshStats();
        render();
        if (isBoardSolved(cells, puzzle.clues, N)) win();
      }

      function cycleCell(i) {
        if (won) return;
        cells[i] = cells[i] === 0 ? 1 : cells[i] === 1 ? 2 : 0;
        markHint(-1);
        afterChange();
      }

      function toggleMark(i) {
        if (won) return;
        cells[i] = cells[i] === 2 ? 0 : 2;
        markHint(-1);
        afterChange();
      }

      function win() {
        won = true;
        timer.stop();
        render();
        refreshStats();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('nonogram', level.id, stats);
        ctx.onWin({ stats, best, title: '图案完成！', desc: `「${puzzle.name}」· ${N}×${N} 数织完成，共 ${moves} 步。` });
      }

      function loadPuzzle(nextIndex, keepIndex, tipText) {
        round++;
        if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
        hintCell = -1;
        timer.stop();
        timer.reset();
        if (nextIndex !== null && nextIndex !== undefined) idx = nextIndex;
        else if (!keepIndex) idx = 0;
        puzzle = puzzles[idx % puzzles.length];
        cells = new Array(N * N).fill(0);
        moves = 0; won = false;
        buildBoard();
        titleEl.innerHTML = `<span class="ng-name">${puzzle.name}</span><span class="ng-sub">${N}×${N} · 第 ${(idx % puzzles.length) + 1}/${puzzles.length} 幅</span>`;
        refreshStats();
        render();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      function resetSame(tipText) {
        round++;
        if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
        hintCell = -1;
        timer.stop();
        timer.reset();
        cells = new Array(N * N).fill(0);
        moves = 0; won = false;
        render();
        refreshStats();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      function nextPuzzle() {
        loadPuzzle((idx + 1) % puzzles.length, false, `已换到「${puzzles[(idx + 1) % puzzles.length].name}」`);
      }

      function showHint() {
        if (won) return;
        // 找第一处与内置答案不一致的格子：答案黑则提示涂黑，答案白则提示打叉
        const cands = [];
        for (let i = 0; i < cells.length; i++) {
          const wantBlack = puzzle.solution[Math.floor(i / N)][i % N] === 1;
          if (wantBlack && cells[i] !== 1) cands.push({ i, black: true });
          else if (!wantBlack && cells[i] !== 2 && cells[i] !== 0) cands.push({ i, black: false });
        }
        // 优先提示该涂黑但还空着/打叉的格子，其次提示误涂需要改回或打叉
        let pick = cands.find(x => x.black);
        if (!pick) {
          for (let i = 0; i < cells.length; i++) {
            const wantBlack = puzzle.solution[Math.floor(i / N)][i % N] === 1;
            if (wantBlack && cells[i] !== 1) { pick = { i, black: true }; break; }
          }
        }
        if (!pick) { H.toast('所有涂黑格子都已正确，检查一下多余的标记吧'); return; }
        // 强烈优先：任何该黑未黑的格子；没有的话说明只是多了黑格 → 随便挑一个不该黑的已涂格子提醒打叉
        const blackTargets = [];
        for (let i = 0; i < cells.length; i++) {
          const wantBlack = puzzle.solution[Math.floor(i / N)][i % N] === 1;
          if (wantBlack && cells[i] !== 1) blackTargets.push(i);
        }
        let targetIdx, msg;
        if (blackTargets.length) {
          targetIdx = blackTargets[0];
          if (cells[targetIdx] === 2) {
            cells[targetIdx] = 1;
            msg = `提示：第 ${Math.floor(targetIdx / N) + 1} 行第 ${targetIdx % N + 1} 列之前打叉了，其实它应该涂黑，已帮你改正`;
          } else {
            cells[targetIdx] = 1;
            msg = `提示：第 ${Math.floor(targetIdx / N) + 1} 行第 ${targetIdx % N + 1} 列应该涂黑`;
          }
        } else {
          // 没有该黑未黑 → 有误涂的黑格
          let wrong = -1;
          for (let i = 0; i < cells.length; i++) {
            const wantBlack = puzzle.solution[Math.floor(i / N)][i % N] === 1;
            if (!wantBlack && cells[i] === 1) { wrong = i; break; }
          }
          if (wrong < 0) { H.toast('看起来已经完全正确啦'); return; }
          cells[wrong] = 0;
          targetIdx = wrong;
          msg = `提示：第 ${Math.floor(wrong / N) + 1} 行第 ${wrong % N + 1} 列不该涂黑，已帮你擦掉`;
        }
        moves++;
        refreshStats();
        markHint(targetIdx);
        render();
        H.toast(msg);
        if (isBoardSolved(cells, puzzle.clues, N)) win();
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
      mk('🔄 重来', () => resetSame('已清空重来'));
      mk('🔀 换一幅', nextPuzzle);
      stage.actions.appendChild(actions);

      // 随机挑第一幅，避免每次都从同一幅开始
      loadPuzzle(Math.floor(Math.random() * puzzles.length), false, null);
      return {
        destroy() {
          timer.stop();
          round++;
          if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
        }
      };
    }
  });
})();
