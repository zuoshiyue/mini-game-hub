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

  /* ============================================================
     随机数织生成器
     - 随机像素画（对称噪声 / 形状组合）
     - 用「逐行/逐列候选排列传播」求解：若能把每一格都唯一确定，
       说明题目有且仅有一解，可作为合法关卡；否则重新生成
     ============================================================ */
  function makeRng(rng) { return rng || Math.random; }

  const maskCache = new Map();
  function maskRuns(mask, n) {
    const out = [];
    let cur = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) cur++;
      else if (cur) { out.push(cur); cur = 0; }
    }
    if (cur) out.push(cur);
    return out;
  }

  // 某条线索在长度 n 下的所有合法涂黑位掩码（按线索字符串缓存）
  function patternsFor(clue, n) {
    const key = n + '|' + clue.join(',');
    if (maskCache.has(key)) return maskCache.get(key);
    const want = clue.join(',');
    const out = [];
    const total = 1 << n;
    for (let m = 0; m < total; m++) if (maskRuns(m, n).join(',') === want) out.push(m);
    maskCache.set(key, out);
    return out;
  }

  // 纯逻辑求解（不猜测）：把每行/列符合条件的排列不断剔除，直到每格被唯一确定或卡住
  // 成功返回 n×n 的 0/1 答案矩阵（唯一解），卡住/矛盾返回 null
  function solveLines(clues, n) {
    if (!clues || !Array.isArray(clues.rows) || !Array.isArray(clues.cols)) return null;
    if (clues.rows.length !== n || clues.cols.length !== n) return null;
    const rows = clues.rows.map(c => patternsFor(c, n).slice());
    const cols = clues.cols.map(c => patternsFor(c, n).slice());
    if (rows.some(a => !a.length) || cols.some(a => !a.length)) return null;
    const cell = new Int8Array(n * n).fill(-1);
    let assigned = 0;

    function constrain(cands, idxs) {
      const next = [];
      for (const m of cands) {
        let ok = true;
        for (let k = 0; k < n; k++) {
          const f = cell[idxs[k]];
          if (f !== -1 && ((m >> k) & 1) !== f) { ok = false; break; }
        }
        if (ok) next.push(m);
      }
      if (!next.length) return { ok: false, cands: next, changed: false };
      let andMask = (1 << n) - 1, orMask = 0;
      for (const m of next) { andMask &= m; orMask |= m; }
      let changed = next.length !== cands.length;
      for (let k = 0; k < n; k++) {
        const idx = idxs[k];
        if (cell[idx] !== -1) continue;
        if (andMask & (1 << k)) { cell[idx] = 1; assigned++; changed = true; }
        else if (!(orMask & (1 << k))) { cell[idx] = 0; assigned++; changed = true; }
      }
      return { ok: true, cands: next, changed };
    }

    let progress = true, guard = 0;
    while (progress && assigned < n * n && guard++ < n * n * 6 + 30) {
      progress = false;
      for (let r = 0; r < n; r++) {
        const idxs = [];
        for (let c = 0; c < n; c++) idxs.push(r * n + c);
        const res = constrain(rows[r], idxs);
        if (!res.ok) return null;
        rows[r] = res.cands;
        if (res.changed) progress = true;
      }
      for (let c = 0; c < n; c++) {
        const idxs = [];
        for (let r = 0; r < n; r++) idxs.push(r * n + c);
        const res = constrain(cols[c], idxs);
        if (!res.ok) return null;
        cols[c] = res.cands;
        if (res.changed) progress = true;
      }
    }
    if (assigned !== n * n) return null;
    const grid = [];
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) row.push(cell[r * n + c]);
      grid.push(row);
    }
    return grid;
  }

  function bitsToPic(bits, n) {
    const pic = [];
    for (let r = 0; r < n; r++) {
      let s = '';
      for (let c = 0; c < n; c++) s += (bits[r] & (1 << c)) ? '#' : '.';
      pic.push(s);
    }
    return pic;
  }

  function bitsInk(bits) {
    let n = 0;
    for (const row of bits) { let x = row; while (x) { x &= x - 1; n++; } }
    return n;
  }

  // 随机像素画：对称噪声或若干形状叠加，并尽量横竖镜像
  function randomBitmap(n, rnd) {
    const shapesMode = rnd() < 0.4;
    const symH = rnd() < 0.78;
    const symV = rnd() < 0.25;
    const bits = new Array(n).fill(0);
    const setCell = (r, c) => {
      if (r < 0 || r >= n || c < 0 || c >= n) return;
      bits[r] |= 1 << c;
      if (symH) bits[r] |= 1 << (n - 1 - c);
      if (symV) {
        bits[n - 1 - r] |= 1 << c;
        if (symH) bits[n - 1 - r] |= 1 << (n - 1 - c);
      }
    };
    if (!shapesMode) {
      const p = 0.38 + rnd() * 0.16;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (symH && c > (n - 1 - c)) continue;
        if (symV && r > (n - 1 - r)) continue;
        if (rnd() < p) setCell(r, c);
      }
    } else {
      const parts = 1 + Math.floor(rnd() * 3);
      for (let t = 0; t < parts; t++) {
        const kind = Math.floor(rnd() * 4);
        const r0 = Math.floor(rnd() * n), c0 = Math.floor(rnd() * n);
        const h = 1 + Math.floor(rnd() * Math.max(2, Math.ceil(n * 0.55)));
        const w = 1 + Math.floor(rnd() * Math.max(2, Math.ceil(n * 0.55)));
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
          const dr = r - r0, dc = c - c0;
          let on = false;
          if (kind === 0) on = dr >= 0 && dr < h && dc >= 0 && dc < w;
          else if (kind === 1) on = dr >= 0 && dc >= 0 && dr < h && dc < w && dr + dc < h;
          else if (kind === 2) on = dr >= 0 && dc >= 0 && dr < h && dc < w && Math.abs(dr - (h - 1) / 2) + Math.abs(dc - (w - 1) / 2) <= Math.max(h, w) / 2;
          else on = dr >= 0 && dr < h && dc >= 0 && dc < w && (dr === 0 || dr === h - 1 || dc === 0 || dc === w - 1);
          if (on) setCell(r, c);
        }
      }
    }
    const ink = bitsInk(bits);
    const lo = Math.max(4, Math.ceil(n * n * 0.2));
    const hi = Math.floor(n * n * 0.68);
    if (ink < lo || ink > hi) return null;
    return bits;
  }

  // 生成一幅随机且唯一解（可由逐行/逐列逻辑推出）的数织题
  function generatePuzzle(n, rng) {
    const rnd = makeRng(rng);
    for (let attempt = 0; attempt < 360; attempt++) {
      const bits = randomBitmap(n, rnd);
      if (!bits) continue;
      const solution = [];
      for (let r = 0; r < n; r++) {
        const row = [];
        for (let c = 0; c < n; c++) row.push((bits[r] & (1 << c)) ? 1 : 0);
        solution.push(row);
      }
      const clues = computeClues(solution);
      const forced = solveLines(clues, n);
      if (!forced) continue;
      // 强制解必须与生成像素一致（说明该题有且仅有一解）
      let same = true;
      for (let r = 0; r < n && same; r++) for (let c = 0; c < n; c++) if (forced[r][c] !== solution[r][c]) { same = false; break; }
      if (!same) continue;
      return { name: '随机图案', n, solution, clues, pic: bitsToPic(bits, n), generated: true };
    }
    // 极端兜底：从内置经典题库随机取一幅
    const bank = PUZZLES[n] || [];
    const entry = bank[Math.floor(rnd() * bank.length)];
    const p = buildPuzzle(entry, n);
    p.generated = false;
    return p;
  }

  Hub.registerGame({
    id: 'nonogram',
    name: '数织',
    en: 'NONOGRAM',
    color: 'var(--c-nonogram)',
    desc: '每一行、每一列外侧的数字，是这一行/列里连续涂黑格子的长度（按顺序）。按线索推理出所有该涂黑的格子，最后会浮现出一幅像素图案。每局由算法随机出题并保证唯一解。',
    levels: LEVELS,
    rules: [
      '格子外侧的数字是线索：例如「3 1」表示这一行/列里有一段连续 3 格涂黑，隔开至少一格空白后，还有一段连续 1 格涂黑。',
      '点击格子循环切换：空白 → 涂黑 → 打叉（标记确定不涂）→ 空白；右键可以直接在空白与打叉之间切换。',
      '某一行/列的线索已经满足时数字会变绿；如果涂出的段数超过线索或已封口的段比线索短，数字会变红提醒。',
      '把每一行、每一列都涂成符合线索的样子即通关，所有格子都正确时就会显现隐藏图案。',
      '每一幅图案由算法随机生成，并通过逐行/逐列逻辑校验保证有唯一解（另保留 22 幅经典图案作兜底）；「提示」会帮你填出一个符合答案的格子。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-width="1.2"/><path d="M5 6.5h2.5M5 11.5h2M5 17h3.5M10.5 5.5h3M11 12l2.5 2.5m0-2.5L11 14.5M17 5.5h2M17 11h2M17 17h2"/></svg>',
    algo: { PUZZLES, LEVELS, bitmapToGrid, lineClues, computeClues, lineStatus, isBoardSolved, buildPuzzle, getPuzzles, generatePuzzle, solveLines, randomBitmap },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const N = level.size;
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

      function loadPuzzle(p, tipText) {
        round++;
        if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
        hintCell = -1;
        timer.stop();
        timer.reset();
        puzzle = p;
        cells = new Array(N * N).fill(0);
        moves = 0; won = false;
        buildBoard();
        titleEl.innerHTML = `<span class="ng-name">${puzzle.name}</span><span class="ng-sub">${N}×${N} · ${puzzle.generated ? '算法随机生成' : '经典图案'}</span>`;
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
        loadPuzzle(generatePuzzle(N), '已生成新的随机图案');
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
      mk('🔀 新图案', nextPuzzle);
      stage.actions.appendChild(actions);

      // 每次进入都由算法现场生成一幅唯一解的随机图案
      loadPuzzle(generatePuzzle(N), null);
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
