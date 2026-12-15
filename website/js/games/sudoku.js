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
        const mask = ~(row[r] | col[c] | box[b]) & 0x1ff;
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

  /* ---- 挖空：保证唯一解 ---- */
  function makePuzzle(targetBlanks) {
    const sol = generateSolution();
    const puzzle = sol.map(r => r.slice());
    const cells = H.shuffle(Array.from({ length: 81 }, (_, i) => i));
    let blanks = 0;
    for (const idx of cells) {
      if (blanks >= targetBlanks) break;
      const r = idx / 9 | 0, c = idx % 9;
      const backup = puzzle[r][c];
      puzzle[r][c] = 0;
      const test = puzzle.map(x => x.slice());
      if (countSolutions(test, 2) === 1) blanks++;
      else puzzle[r][c] = backup;
    }
    return { puzzle, solution: sol };
  }

  const LEVELS = [
    { id: 'easy',   label: '入门', blanks: 40 },
    { id: 'medium', label: '进阶', blanks: 48 },
    { id: 'hard',   label: '挑战', blanks: 54 },
    { id: 'expert', label: '大师', blanks: 58 }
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

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const { puzzle, solution } = makePuzzle(level.blanks);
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
        history.push({ r, c, v: grid[r][c], notes: new Set(notes[r][c]) });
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
        renderAll(); select(h.r, h.c); refreshStats();
      }
      function hint() {
        if (won) return;
        const empties = [];
        for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (grid[r][c] !== solution[r][c]) empties.push([r, c]);
        if (!empties.length) return;
        const [r, c] = H.pick(empties);
        history.push({ r, c, v: grid[r][c], notes: new Set(notes[r][c]) });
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
        if (won) return;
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
