/* ============================================================
   SUDOKU — 回溯生成完整解 + 唯一解挖空 + 难度分级
   ============================================================ */
(function () {
  'use strict';

  const H = window.Hub;

  /* ---- 求解：最多数出 limit 个解 ---- */
  function countSolutions(grid, limit) {
    const row = new Array(9).fill(0), col = new Array(9).fill(0), box = new Array(9).fill(0);
    const empty = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const v = grid[r][c];
        if (v) {
          const b = (r / 3 | 0) * 3 + (c / 3 | 0), bit = 1 << v;
          row[r] |= bit; col[c] |= bit; box[b] |= bit;
        } else empty.push([r, c]);
      }
    }
    let count = 0;
    function dfs(k) {
      if (count >= limit) return;
      if (k === empty.length) { count++; return; }
      // MRV：选候选最少的空格
      let best = -1, bestMask = 0, bestCnt = 10;
      for (let i = k; i < empty.length; i++) {
        const [r, c] = empty[i], b = (r / 3 | 0) * 3 + (c / 3 | 0);
        // 候选位掩码：只保留 1..9（bit1..bit9 → 0x3FE），避免把 bit0 当作"数字 0"或漏掉数字 9
        const mask = ~(row[r] | col[c] | box[b]) & 0x3fe;
        const cnt = bitCount(mask);
        if (cnt < bestCnt) { bestCnt = cnt; best = i; bestMask = mask; if (cnt <= 1) break; }
      }
      if (bestCnt === 0) return;
      [empty[k], empty[best]] = [empty[best], empty[k]];
      const [r, c] = empty[k], b = (r / 3 | 0) * 3 + (c / 3 | 0);
      let mask = bestMask;
      while (mask && count < limit) {
        const bit = mask & -mask; mask -= bit;
        const v = Math.log2(bit) | 0;
        grid[r][c] = v;
        row[r] |= bit; col[c] |= bit; box[b] |= bit;
        dfs(k + 1);
        row[r] &= ~bit; col[c] &= ~bit; box[b] &= ~bit;
        grid[r][c] = 0;
      }
      [empty[k], empty[best]] = [empty[best], empty[k]];
    }
    dfs(0);
    return count;
  }
  function bitCount(n) { let c = 0; while (n) { n &= n - 1; c++; } return c; }

  /* ---- 生成完整解 ---- */
  function generateSolution() {
    const g = Array.from({ length: 9 }, () => new Array(9).fill(0));
    const row = new Array(9).fill(0), col = new Array(9).fill(0), box = new Array(9).fill(0);
    function fill(pos) {
      if (pos === 81) return true;
      const r = pos / 9 | 0, c = pos % 9;
      const b = (r / 3 | 0) * 3 + (c / 3 | 0);
      for (const v of H.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
        const bit = 1 << v;
        if ((row[r] | col[c] | box[b]) & bit) continue;
        g[r][c] = v; row[r] |= bit; col[c] |= bit; box[b] |= bit;
        if (fill(pos + 1)) return true;
        row[r] &= ~bit; col[c] &= ~bit; box[b] &= ~bit; g[r][c] = 0;
      }
      return false;
    }
    fill(0);
    return g;
  }

  /* ---- 逻辑难度评级：只用「唯一余数 (naked single)」「隐性唯一 (hidden single)」
         两种人类基础技巧能否解完。能解完 = 偏易；必须借助更高级技巧/试数 = 偏难。 ---- */
  function singlesSolve(grid) {
    const a = grid.map(r => r.slice());
    const row = new Array(9).fill(0), col = new Array(9).fill(0), box = new Array(9).fill(0);
    let empty = 0;
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
      const v = a[r][c];
      if (v) { const b = (r / 3 | 0) * 3 + (c / 3 | 0), bit = 1 << v; row[r] |= bit; col[c] |= bit; box[b] |= bit; }
      else empty++;
    }
    const cand = (r, c) => ~(row[r] | col[c] | box[(r / 3 | 0) * 3 + (c / 3 | 0)]) & 0x3fe;
    const put = (r, c, v) => { const b = (r / 3 | 0) * 3 + (c / 3 | 0), bit = 1 << v; a[r][c] = v; row[r] |= bit; col[c] |= bit; box[b] |= bit; empty--; };
    while (empty > 0) {
      let progressed = false;
      // 1) 唯一余数
      for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (!a[r][c]) {
        const m = cand(r, c), n = bitCount(m);
        if (n === 0) return false;
        if (n === 1) { put(r, c, Math.log2(m) | 0); progressed = true; }
      }
      if (progressed) continue;
      // 2) 隐性唯一：某个数字在一行/一列/一宫里只剩一个可放的位置
      for (let u = 0; u < 27 && !progressed; u++) {
        for (let v = 1; v <= 9 && !progressed; v++) {
          const bit = 1 << v;
          let pos = -1, cnt = 0;
          for (let i = 0; i < 9; i++) {
            const r = u < 9 ? u : u < 18 ? i : ((u - 18) / 3 | 0) * 3 + (i / 3 | 0);
            const c = u < 9 ? i : u < 18 ? u - 9 : ((u - 18) % 3) * 3 + (i % 3);
            if (a[r][c] === v) { cnt = -1; break; }
            if (!a[r][c] && (cand(r, c) & bit)) { cnt++; pos = r * 9 + c; }
          }
          if (cnt === 1) { put((pos / 9 | 0), pos % 9, v); progressed = true; }
        }
      }
      if (!progressed) return false;
    }
    return true;
  }

  /* ---- 挖空：保证唯一解 ----
     单轮贪心挖空经常达不到目标空格数（后面想挖的格子被前面已挖的格子"锁死"），
     这里采用「多轮重排再挖 + 多次重试取最优」，在几毫秒内稳定逼近目标难度。
     grade：
       'singles'  → 题目必须能只用唯一余数/隐性唯一解完（入门、进阶，不靠猜）
       'advanced' → 题目必须无法只用基础技巧解完（挑战、大师，需要更高级推理或试数）
       'any'      → 只要求唯一解（默认） */
  function makePuzzle(targetBlanks, grade) {
    grade = grade || 'any';
    const MAX_ATTEMPTS = grade === 'any' ? 30 : 60;
    let bestAny = null, bestGraded = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const sol = generateSolution();
      const puzzle = sol.map(r => r.slice());
      let blanks = 0;
      while (blanks < targetBlanks) {
        let removedThisRound = 0;
        for (const idx of H.shuffle(Array.from({ length: 81 }, (_, i) => i))) {
          if (blanks >= targetBlanks) break;
          const r = idx / 9 | 0, c = idx % 9;
          if (!puzzle[r][c]) continue;
          const backup = puzzle[r][c];
          puzzle[r][c] = 0;
          if (countSolutions(puzzle, 2) === 1) { blanks++; removedThisRound++; }
          else puzzle[r][c] = backup;
        }
        if (removedThisRound === 0) break;   // 本轮一格都挖不动 → 此解已挖到局部极限
      }
      const cand = { puzzle: puzzle.map(r => r.slice()), solution: sol, blanks };
      if (!bestAny || blanks > bestAny.blanks) bestAny = cand;
      const ok = grade === 'singles' ? singlesSolve(cand.puzzle)
        : grade === 'advanced' ? !singlesSolve(cand.puzzle)
        : true;
      if (ok) {
        if (!bestGraded || blanks > bestGraded.blanks) bestGraded = cand;
        if (blanks >= targetBlanks) break;   // 达到目标空格数且满足难度评级
      }
    }
    return bestGraded || bestAny;
  }

  const LEVELS = [
    { id: 'easy',   label: '入门', blanks: 40, grade: 'singles' },
    { id: 'medium', label: '进阶', blanks: 48, grade: 'singles' },
    { id: 'hard',   label: '挑战', blanks: 54, grade: 'advanced' },
    { id: 'expert', label: '大师', blanks: 58, grade: 'advanced' }
  ];

  Hub.registerGame({
    id: 'sudoku',
    name: '数独',
    en: 'SUDOKU',
    color: 'var(--c-sudoku)',
    desc: '在 9×9 棋盘填入 1–9，让每行、每列、每个宫格都不重复。算法保证每局都有唯一解。',
    levels: LEVELS,
    rules: [
      '点击空格选中，再用下方数字盘填入 1–9。',
      '每一行、每一列、每个 3×3 宫内，数字 1–9 各出现一次。',
      '开启「笔记」可标记候选数字；「提示」会填入一个正确数字。',
      '填错的数字会标红。全部填对即通关，用时越短越好。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/></svg>',
    /* 纯算法导出（供自动化验证脚本调用） */
    algo: { countSolutions, generateSolution, makePuzzle, singlesSolve },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const { puzzle, solution } = makePuzzle(level.blanks, level.grade);
      const grid = puzzle.map(r => r.slice());
      const notes = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => new Set()));
      let selected = null, noteMode = false, mistakes = 0;
      const history = [];
      let won = false;

      /* ---- 渲染棋盘 ---- */
      const board = H.el('div', 'board board-sudoku');
      const cells = [];
      for (let r = 0; r < 9; r++) {
        cells[r] = [];
        for (let c = 0; c < 9; c++) {
          const cell = H.el('div', 'sudoku-cell');
          if ((c === 2 || c === 5)) cell.classList.add('br');
          if ((r === 2 || r === 5)) cell.classList.add('bb');
          cell.dataset.r = r; cell.dataset.c = c;
          if (grid[r][c]) { cell.textContent = grid[r][c]; cell.classList.add('given'); }
          cell.addEventListener('click', () => select(r, c));
          board.appendChild(cell);
          cells[r][c] = cell;
        }
      }
      const sudokuWrap = H.el('div', 'sudoku-wrap');
      sudokuWrap.appendChild(board);

      /* ---- 数字盘 ---- */
      const numpad = H.el('div', 'numpad');
      const numBtns = [];
      for (let n = 1; n <= 9; n++) {
        const b = H.el('button', 'num-btn', String(n));
        b.type = 'button';
        b.addEventListener('click', () => input(n));
        numpad.appendChild(b);
        numBtns.push(b);
      }
      sudokuWrap.appendChild(numpad);
      stage.board.innerHTML = '';
      stage.board.appendChild(sudokuWrap);

      /* ---- 操作区 ---- */
      const actions = H.el('div', '');
      actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;';
      function mkAction(label, fn, cls) {
        const b = H.el('button', 'action-btn' + (cls ? ' ' + cls : ''), label);
        b.type = 'button'; b.addEventListener('click', fn); actions.appendChild(b); return b;
      }
      const noteBtn = mkAction('✎ 笔记', () => { noteMode = !noteMode; noteBtn.classList.toggle('primary', noteMode); H.toast(noteMode ? '笔记模式已开' : '笔记模式已关'); });
      mkAction('↶ 撤销', undo);
      mkAction('⌫ 擦除', () => input(0));
      mkAction('💡 提示', hint, 'primary');
      stage.actions.innerHTML = '';
      stage.actions.appendChild(actions);

      /* ---- 计时 ---- */
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));
      timer.start();

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('mistakes', String(mistakes));
        ctx.setStat('progress', doneCount() + '/81');
      }
      function doneCount() {
        let n = 0; for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (grid[r][c]) n++; return n;
      }
      refreshStats();

      function renderCell(r, c) {
        const cell = cells[r][c], v = grid[r][c];
        cell.classList.remove('error', 'selected', 'related', 'same-num');
        if (v) {
          cell.textContent = v;
          const given = puzzle[r][c] !== 0;
          cell.classList.toggle('given', given);
          if (!given && v !== solution[r][c]) cell.classList.add('error');
          else cell.classList.remove('error');
          cell.querySelector('.sudoku-notes')?.remove();
        } else {
          cell.textContent = '';
          const set = notes[r][c];
          if (set.size) {
            const nd = H.el('div', 'sudoku-notes');
            for (let n = 1; n <= 9; n++) {
              const s = H.el('span', '', set.has(n) ? String(n) : '');
              nd.appendChild(s);
            }
            cell.appendChild(nd);
          }
        }
      }
      function renderAll() {
        for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) renderCell(r, c);
        const used = new Set();
        for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (grid[r][c]) used.add(grid[r][c]);
        numBtns.forEach((b, i) => b.classList.toggle('used', used.has(i + 1)));
      }
      function select(r, c) {
        selected = [r, c];
        for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
          cells[i][j].classList.toggle('selected', i === r && j === c);
          cells[i][j].classList.toggle('related', i === r || j === c || ((i / 3 | 0) === (r / 3 | 0) && (j / 3 | 0) === (c / 3 | 0)));
          cells[i][j].classList.toggle('same-num', grid[i][j] !== 0 && grid[i][j] === grid[r][c]);
        }
      }
      function input(n) {
        if (won || !selected) { if (!selected) H.toast('请先选中一个格子'); return; }
        const [r, c] = selected;
        if (puzzle[r][c]) { H.toast('这是题目给定的数字'); return; }
        history.push({ r, c, v: grid[r][c], notes: new Set(notes[r][c]), mistakes });
        if (noteMode && n !== 0) {
          if (notes[r][c].has(n)) notes[r][c].delete(n); else notes[r][c].add(n);
          grid[r][c] = 0;
        } else {
          grid[r][c] = n;
          notes[r][c].clear();
          if (n && n !== solution[r][c]) mistakes++;
        }
        renderAll();
        select(r, c);
        refreshStats();
        checkWin();
      }
      function undo() {
        if (!history.length || won) { H.toast('没有可撤销的操作'); return; }
        const h = history.pop();
        grid[h.r][h.c] = h.v;
        notes[h.r][h.c] = h.notes;
        mistakes = h.mistakes;   // 撤销同时回滚错误计数，保持状态一致
        renderAll(); select(h.r, h.c); refreshStats();
      }
      function hint() {
        if (won) return;
        // 优先给当前选中的格子提示；未选中（或已填对）时随机挑一个空格/错格
        let target = null;
        if (selected && grid[selected[0]][selected[1]] !== solution[selected[0]][selected[1]]) target = selected;
        if (!target) {
          const empties = [];
          for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (grid[r][c] !== solution[r][c]) empties.push([r, c]);
          if (!empties.length) return;
          target = H.pick(empties);
        }
        const [r, c] = target;
        history.push({ r, c, v: grid[r][c], notes: new Set(notes[r][c]), mistakes });
        grid[r][c] = solution[r][c]; notes[r][c].clear();
        renderAll(); select(r, c); refreshStats(); checkWin();
        H.toast('已填入一个正确数字');
      }
      function checkWin() {
        for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (grid[r][c] !== solution[r][c]) return;
        won = true; timer.stop();
        const stats = { time: timer.get(), mistakes, moves: history.length };
        const best = H.store.recordWin('sudoku', level.id, stats);
        ctx.onWin({ stats, best, title: '数独完成', desc: '漂亮！这局都被你解开了。' });
      }

      function onKey(e) {
        if (won || H.modalOpen()) return;     // 弹层打开时不让数字键穿透到棋盘
        if (selected) {
          if (/^[1-9]$/.test(e.key)) { e.preventDefault(); input(+e.key); return; }
          if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { e.preventDefault(); input(0); return; }
          const dirs = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
          if (dirs[e.key]) {
            e.preventDefault();
            const [dr, dc] = dirs[e.key];
            select(Math.max(0, Math.min(8, selected[0] + dr)), Math.max(0, Math.min(8, selected[1] + dc)));
          }
        }
        if (e.key.toLowerCase() === 'n') { noteMode = !noteMode; noteBtn.classList.toggle('primary', noteMode); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
      }
      document.addEventListener('keydown', onKey);
      renderAll();

      return {
        destroy() { timer.stop(); document.removeEventListener('keydown', onKey); }
      };
    }
  });
})();
