/* ============================================================
   QUEENS — 猫咪皇后（Queens / Star Battle 1★ 同类玩法）
   规则：N×N 棋盘分成 N 个颜色区域，放 N 只猫：
     每行 1 只、每列 1 只、每个颜色区域 1 只，且任意两只猫不能相邻（含斜对角）。
   生成（参考 daniel-jones-dev/queens-puzzle 的「种子 + 唯一性回溯」思路并改进为冲突修复）：
     1) 随机生成一个满足「每行每列一只、互不斜邻」的合法摆放，作为答案；
     2) 以每只猫所在格为种子，随机生长 4 连通区域铺满棋盘（每区恰好含一只答案猫）；
     3) 用记忆化计数求解器判断是否唯一解；若不唯一，找出一组「另一解」，
        把该解中的某格改色到相邻区域（保持原区域连通且不夺走种子），使这组解失效；
     4) 重复 3) 直到唯一解 —— 全程保证答案始终是合法解，最终题目有且仅有一解。
   ============================================================ */
(function () {
  'use strict';

  const H = window.Hub;

  /* ---------- 区域配色（深/浅主题下通过 color-mix 调色） ---------- */
  const PALETTE = [
    '#7c8cff', '#37d3c0', '#e3b341', '#f472b6', '#4ade80',
    '#a78bfa', '#fb923c', '#60a5fa', '#f87171', '#a3e635'
  ];

  const CAT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path class="cat-head" d="M5 9.6 4 3.4l5.6 3a9.2 9.2 0 0 1 4.8 0L20 3.4l-1 6.2a8 8 0 1 1-14 0Z"/>' +
    '<circle cx="9.2" cy="12.5" r="1.25" fill="currentColor" stroke="none"/>' +
    '<circle cx="14.8" cy="12.5" r="1.25" fill="currentColor" stroke="none"/>' +
    '<path d="M10.5 15.3c.5.7 2.5.7 3 0" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>' +
    '</svg>';
  const X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' +
    '</svg>';

  /* ============================================================
     算法（纯函数，便于自动化验证）
     ============================================================ */

  function popcount(x) { let c = 0; while (x) { x &= x - 1; c++; } return c; }

  /* 随机一个合法摆放：cols[r] = 第 r 行猫所在的列 */
  function randomSolution(N) {
    const cols = new Array(N).fill(-1);
    const used = new Array(N).fill(false);
    function dfs(r) {
      if (r === N) return true;
      for (const c of H.shuffle(Array.from({ length: N }, (_, i) => i))) {
        if (used[c]) continue;
        if (r > 0 && Math.abs(cols[r - 1] - c) === 1) continue;   // 相邻行不能放在相邻列（斜邻）
        cols[r] = c; used[c] = true;
        if (dfs(r + 1)) return true;
        used[c] = false; cols[r] = -1;
      }
      return false;
    }
    dfs(0);
    return cols;
  }

  /* 以每只猫为种子随机生长 4 连通区域，铺满整个棋盘 */
  function growRegions(N, solution) {
    const reg = new Array(N * N).fill(-1);
    for (let r = 0; r < N; r++) reg[r * N + solution[r]] = r;
    let assigned = N;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (assigned < N * N) {
      const cands = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const id = reg[r * N + c];
          if (id < 0) continue;
          for (const [dr, dc] of dirs) {
            const nr = r + dr, nc = c + dc;
            if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
            if (reg[nr * N + nc] < 0) cands.push([id, nr, nc]);
          }
        }
      }
      if (!cands.length) break;   // 理论上不会发生（棋盘连通）
      const [id, r, c] = cands[H.randInt(0, cands.length - 1)];
      reg[r * N + c] = id;
      assigned++;
    }
    return reg;
  }

  /* 记忆化解计数：按行依次放猫，用列掩码 / 区域掩码 / 上一行列号剪枝。
     状态 (colMask, regMask, prevC)（行号由 colMask 的位数确定），计数封顶 2。 */
  function makeCounter(regions, N) {
    const full = (1 << N) - 1;
    const memo = new Map();
    function count(colMask, regMask, prevC) {
      if (colMask === full) return 1;
      const r = popcount(colMask);
      let avail = full & ~colMask;
      if (r > 0) {
        // 排除与上一行猫相邻的两列（本行不能放斜邻位置）
        avail &= ~((prevC > 0 ? 1 << (prevC - 1) : 0) | (1 << prevC) | (prevC < N - 1 ? 1 << (prevC + 1) : 0));
      }
      if (!avail) return 0;
      const key = colMask | (regMask << N) | ((prevC + 2) << (2 * N));
      const cached = memo.get(key);
      if (cached !== undefined) return cached;
      let total = 0;
      while (avail) {
        const bit = avail & -avail; avail -= bit;
        const c = 31 - Math.clz32(bit);
        const rb = 1 << regions[r * N + c];
        if (regMask & rb) continue;
        total += count(colMask | bit, regMask | rb, c);
        if (total >= 2) { total = 2; break; }
      }
      memo.set(key, total);
      return total;
    }
    return { count, memo, full };
  }

  /* 找一组「不同于答案」的解；不存在（即唯一解）返回 null */
  function findAlternative(regions, N, solution) {
    const { count, full } = makeCounter(regions, N);
    if (count(0, 0, -2) < 2) return null;
    let colMask = 0, regMask = 0, prevC = -2, diverged = false;
    const alt = new Array(N);
    for (let r = 0; r < N; r++) {
      let avail = full & ~colMask;
      if (r > 0) {
        avail &= ~((prevC > 0 ? 1 << (prevC - 1) : 0) | (1 << prevC) | (prevC < N - 1 ? 1 << (prevC + 1) : 0));
      }
      const choices = [];
      while (avail) { const bit = avail & -avail; avail -= bit; choices.push(31 - Math.clz32(bit)); }
      let pick = -1;
      if (!diverged) {
        // 尚未与答案分叉：优先选与答案不同的列，且该分支存在完整解
        for (const c of H.shuffle(choices.filter(c => c !== solution[r]))) {
          const n = count(colMask | (1 << c), regMask | (1 << regions[r * N + c]), c);
          if (n > 0) { pick = c; break; }
        }
        if (pick < 0) {
          // 只能在答案同列的分支里找另一解：该分支解数需 > 1（含答案本身）
          const c = solution[r];
          if (choices.includes(c) && count(colMask | (1 << c), regMask | (1 << regions[r * N + c]), c) > 1) pick = c;
        }
      } else {
        for (const c of H.shuffle(choices)) {
          const n = count(colMask | (1 << c), regMask | (1 << regions[r * N + c]), c);
          if (n > 0) { pick = c; break; }
        }
      }
      if (pick < 0) pick = choices.includes(solution[r]) ? solution[r] : choices[0];
      if (pick !== solution[r]) diverged = true;
      alt[r] = pick;
      colMask |= 1 << pick;
      regMask |= 1 << regions[r * N + pick];
      prevC = pick;
    }
    return diverged ? alt : null;
  }

  /* 区域 id 去掉 cell 后是否仍 4 连通（且至少剩 1 格） */
  function connectedWithout(regions, N, id, cell) {
    let total = 0, start = -1;
    for (let i = 0; i < N * N; i++) {
      if (regions[i] === id) { total++; if (i !== cell) start = i; }
    }
    if (total <= 1) return false;
    if (total === 2) return true;
    const seen = new Uint8Array(N * N);
    const stack = [start];
    seen[start] = 1;
    let cnt = 0;
    while (stack.length) {
      const x = stack.pop(); cnt++;
      const r = x / N | 0, c = x % N;
      const nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
      for (const [nr, nc] of nb) {
        if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
        const y = nr * N + nc;
        if (y === cell || seen[y] || regions[y] !== id) continue;
        seen[y] = 1;
        stack.push(y);
      }
    }
    return cnt === total - 1;
  }

  /* 生成一个有唯一解的题目：{ N, regions, solution }
     单次尝试设有步数与时间预算：遇到「难修」的分区直接换一棵随机生长树重来，
     避免个别分区拖慢整体生成（N=9 时最坏耗时也能压在百毫秒级）。 */
  function generatePuzzle(N) {
    for (let attempt = 0; attempt < 500; attempt++) {
      const attemptStart = Date.now();
      const solution = randomSolution(N);
      const regions = growRegions(N, solution);
      const seeds = new Array(N);
      for (let r = 0; r < N; r++) seeds[r] = r * N + solution[r];
      let steps = 0;
      while (steps++ < 32) {
        if (steps > 1 && Date.now() - attemptStart > 40) break;
        const alt = findAlternative(regions, N, solution);
        if (!alt) return { N, regions, solution };
        // 修掉另一解 alt：挑 alt 里某只非种子猫，改色到相邻的另一区域
        const cands = [];
        for (let r = 0; r < N; r++) {
          const c = alt[r], x = r * N + c, A = regions[x];
          if (x === seeds[A]) continue;       // 不能夺走区域 A 的答案种子
          for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
            if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
            const B = regions[nr * N + nc];
            if (B === A) continue;
            cands.push([x, A, B]);
          }
        }
        if (!cands.length) break;             // 此分区修不动，换一棵生长树重来
        let applied = false;
        for (const [x, A, B] of H.shuffle(cands)) {
          if (connectedWithout(regions, N, A, x)) {
            regions[x] = B;
            applied = true;
            break;
          }
        }
        if (!applied) break;
      }
    }
    throw new Error('Queens: failed to generate puzzle for N=' + N);
  }

  /* 校验一组摆放 cols 是否为该分区的合法解 */
  function isValidSolution(regions, N, cols) {
    if (!Array.isArray(cols) || cols.length !== N) return false;
    const usedCol = new Set(), usedReg = new Set();
    for (let r = 0; r < N; r++) {
      const c = cols[r];
      if (!Number.isInteger(c) || c < 0 || c >= N) return false;
      if (usedCol.has(c)) return false;
      usedCol.add(c);
      const rg = regions[r * N + c];
      if (usedReg.has(rg)) return false;
      usedReg.add(rg);
      if (r > 0 && Math.abs(cols[r - 1] - c) <= 1) return false;
    }
    return true;
  }

  /* 各区域是否都非空且 4 连通 */
  function regionsConnected(regions, N) {
    const seen = new Uint8Array(N * N);
    for (let id = 0; id < N; id++) {
      let start = -1, total = 0;
      for (let i = 0; i < N * N; i++) if (regions[i] === id) { total++; if (start < 0) start = i; }
      if (total === 0) return false;
      const stack = [start];
      seen.fill(0);
      seen[start] = 1;
      let cnt = 0;
      while (stack.length) {
        const x = stack.pop(); cnt++;
        const r = x / N | 0, c = x % N;
        for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
          if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
          const y = nr * N + nc;
          if (seen[y] || regions[y] !== id) continue;
          seen[y] = 1;
          stack.push(y);
        }
      }
      if (cnt !== total) return false;
    }
    return true;
  }

  const LEVELS = [
    { id: 'easy',   label: '入门', size: 6, desc: '6×6 · 6 只猫' },
    { id: 'medium', label: '进阶', size: 7, desc: '7×7 · 7 只猫' },
    { id: 'hard',   label: '挑战', size: 8, desc: '8×8 · 8 只猫' },
    { id: 'expert', label: '大师', size: 9, desc: '9×9 · 9 只猫' }
  ];

  /* ============================================================
     游戏定义与交互
     ============================================================ */
  H.registerGame({
    id: 'queens',
    name: '猫咪皇后',
    en: 'QUEENS',
    color: 'var(--c-queens)',
    desc: '彩色棋盘分成若干区域，每行、每列、每个颜色区域各放一只猫，猫咪之间不能相邻（斜对角也不行）。',
    levels: LEVELS,
    rules: [
      '每行、每列各有且仅有一只猫咪。',
      '每种颜色区域内各有且仅有一只猫咪。',
      '猫咪之间不能相邻，斜对角也算相邻。',
      '点击格子依次切换「空 → 猫咪 → ✕ 排除」；桌面端右键可直接切换 ✕ 排除。',
      '冲突的猫咪会红色高亮。放满全部猫咪且无冲突即通关，用时越短越好。'
    ],
    icon: '<svg viewBox="0 0 24 24"><path d="M5 9.6 4 3.4l5.6 3a9.2 9.2 0 0 1 4.8 0L20 3.4l-1 6.2a8 8 0 1 1-14 0Z"/><path d="M9.2 12.4h.01M14.8 12.4h.01"/><path d="M10.4 15.4c.5.7 2.7.7 3.2 0"/></svg>',
    algo: {
      generatePuzzle,
      randomSolution,
      growRegions,
      findAlternative,
      isValidSolution,
      regionsConnected,
      countSolutions(regions, N) { return makeCounter(regions, N).count(0, 0, -2); }
    },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const N = level.size;
      let regions = null, solution = null;
      let states = new Uint8Array(N * N);   // 0 空 / 1 猫 / 2 ✕
      const history = [];
      let hints = 0, won = false, conflicts = new Set();

      /* ---- 棋盘骨架 ---- */
      const wrap = H.el('div', 'queens-wrap');
      const board = H.el('div', 'board board-queens');
      board.style.setProperty('--n', String(N));
      const cells = [];
      for (let i = 0; i < N * N; i++) {
        const cell = H.el('button', 'queens-cell');
        cell.type = 'button';
        cell.dataset.idx = String(i);
        cell.addEventListener('click', () => cycle(i));
        cell.addEventListener('contextmenu', e => { e.preventDefault(); toggleMark(i); });
        board.appendChild(cell);
        cells.push(cell);
      }
      wrap.appendChild(board);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      /* ---- 操作按钮 ---- */
      const actions = H.el('div', '');
      actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;';
      function mkAction(label, fn, cls) {
        const b = H.el('button', 'action-btn' + (cls ? ' ' + cls : ''), label);
        b.type = 'button';
        b.addEventListener('click', fn);
        actions.appendChild(b);
        return b;
      }
      mkAction('↶ 撤销', undo);
      mkAction('💡 提示', hint, 'primary');
      mkAction('🔄 重新开始', resetBoard);
      mkAction('✨ 换一题', newPuzzle);
      stage.actions.innerHTML = '';
      stage.actions.appendChild(actions);

      /* ---- 计时 ---- */
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      /* ---- 装填题目（新题或换题） ---- */
      function installPuzzle(p) {
        regions = p.regions;
        solution = p.solution;
        states = new Uint8Array(N * N);
        history.length = 0;
        hints = 0;
        won = false;
        conflicts = new Set();
        for (let i = 0; i < N * N; i++) {
          const cell = cells[i];
          cell.style.setProperty('--rc', PALETTE[regions[i] % PALETTE.length]);
          cell.dataset.region = String(regions[i]);
          cell.dataset.state = '0';
          cell.dataset.sig = '';
          cell.innerHTML = '';
          cell.classList.remove('cat', 'mark', 'conflict');
        }
        timer.reset();
        timer.start();
        afterChange(false);
      }

      /* ---- 变更记录 / 撤销 ---- */
      function applyChanges(changes) {
        const before = changes.map(ch => ({ i: ch.i, state: states[ch.i] }));
        for (const ch of changes) states[ch.i] = ch.state;
        history.push(before);
        afterChange(true);
      }
      function cycle(i) {
        if (won) return;
        const cur = states[i];
        const next = cur === 0 ? 1 : cur === 1 ? 2 : 0;
        applyChanges([{ i, state: next }]);
      }
      function toggleMark(i) {
        if (won) return;
        applyChanges([{ i, state: states[i] === 2 ? 0 : 2 }]);
      }
      function undo() {
        if (won || !history.length) { H.toast('没有可撤销的操作'); return; }
        const rec = history.pop();
        for (const x of rec) states[x.i] = x.state;
        afterChange(true);
      }

      /* ---- 提示：在尚未放对的答案格放猫，并清掉与它冲突的错误猫 ---- */
      function hint() {
        if (won) return;
        const candidates = [];
        for (let r = 0; r < N; r++) {
          const i = r * N + solution[r];
          if (states[i] !== 1) candidates.push(i);
        }
        if (!candidates.length) return;
        const rowsWithCat = new Set();
        for (let i = 0; i < N * N; i++) if (states[i] === 1) rowsWithCat.add(i / N | 0);
        const preferred = candidates.filter(i => !rowsWithCat.has(i / N | 0));
        const target = H.pick(preferred.length ? preferred : candidates);
        const tr = target / N | 0, tc = target % N, tReg = regions[target];
        const changes = [];
        const seen = new Set();
        const setState = (i, st) => {
          if (seen.has(i) || states[i] === st) return;
          seen.add(i);
          changes.push({ i, state: st });
        };
        for (let i = 0; i < N * N; i++) {
          if (i === target || states[i] !== 1) continue;
          const r = i / N | 0, c = i % N;
          if (r === tr || c === tc || regions[i] === tReg || (Math.abs(r - tr) <= 1 && Math.abs(c - tc) <= 1)) {
            setState(i, 0);
          }
        }
        setState(target, 1);
        hints++;
        applyChanges(changes);
        H.toast('已放置一只猫咪');
      }

      /* ---- 重新开始（同一题清空）/ 换一题 ---- */
      function resetBoard() {
        states = new Uint8Array(N * N);
        history.length = 0;
        hints = 0;
        won = false;
        conflicts = new Set();
        for (let i = 0; i < N * N; i++) {
          cells[i].dataset.state = '0';
          cells[i].dataset.sig = '';
          cells[i].innerHTML = '';
          cells[i].classList.remove('cat', 'mark', 'conflict');
        }
        timer.reset();
        timer.start();
        afterChange(false);
        H.toast('已重新开始本局');
      }
      function newPuzzle() {
        installPuzzle(generatePuzzle(N));
        H.toast('已生成新一题');
      }

      /* ---- 冲突判定 ---- */
      function computeConflicts() {
        const cats = [];
        for (let i = 0; i < N * N; i++) if (states[i] === 1) cats.push(i);
        const conf = new Set();
        for (let a = 0; a < cats.length; a++) {
          const ia = cats[a], ra = ia / N | 0, ca = ia % N, ga = regions[ia];
          for (let b = a + 1; b < cats.length; b++) {
            const ib = cats[b], rb = ib / N | 0, cb = ib % N;
            if (ra === rb || ca === cb || ga === regions[ib] || (Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1)) {
              conf.add(ia);
              conf.add(ib);
            }
          }
        }
        return conf;
      }

      function renderCells() {
        for (let i = 0; i < N * N; i++) {
          const cell = cells[i], st = states[i];
          const isConf = st === 1 && conflicts.has(i);
          const sig = st + (isConf ? 'c' : '');
          cell.classList.toggle('cat', st === 1);
          cell.classList.toggle('mark', st === 2);
          cell.classList.toggle('conflict', isConf);
          if (cell.dataset.sig !== sig) {
            cell.dataset.sig = sig;
            cell.innerHTML = st === 1 ? CAT_SVG : st === 2 ? X_SVG : '';
          }
          const label = st === 1 ? (isConf ? '猫咪（冲突）' : '猫咪') : st === 2 ? '已排除' : '空';
          cell.setAttribute('aria-label', `第 ${(i / N | 0) + 1} 行第 ${(i % N) + 1} 列，${label}`);
        }
      }

      function refreshStats() {
        let cats = 0;
        for (let i = 0; i < N * N; i++) if (states[i] === 1) cats++;
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('cats', cats + '/' + N);
        ctx.setStat('hints', String(hints));
        return cats;
      }

      function afterChange(checkWinFlag) {
        conflicts = computeConflicts();
        renderCells();
        const cats = refreshStats();
        if (checkWinFlag && !won && cats === N && conflicts.size === 0) {
          won = true;
          timer.stop();
          const stats = { time: timer.get(), hints };
          const best = H.store.recordWin('queens', level.id, stats);
          ctx.onWin({ stats, best, title: '全部就位！', desc: `${N} 只猫咪各占一行、一列与一种颜色，互不相邻。` });
        }
      }

      /* ---- 键盘：方向键在格子间移动，按钮自身支持 Enter/Space，Ctrl+Z 撤销 ---- */
      function onKey(e) {
        if (won || H.modalOpen()) return;
        if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'z') {
          e.preventDefault();
          undo();
          return;
        }
        const active = document.activeElement;
        if (!active || !active.classList || !active.classList.contains('queens-cell')) return;
        const dirs = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
        const d = dirs[e.key];
        if (!d) return;
        e.preventDefault();
        const idx = +active.dataset.idx;
        const r = Math.max(0, Math.min(N - 1, (idx / N | 0) + d[0]));
        const c = Math.max(0, Math.min(N - 1, (idx % N) + d[1]));
        const next = cells[r * N + c];
        if (next && next.focus) next.focus();
      }
      document.addEventListener('keydown', onKey);

      /* ---- 启动 ---- */
      installPuzzle(generatePuzzle(N));

      return {
        destroy() {
          timer.stop();
          document.removeEventListener('keydown', onKey);
        }
      };
    }
  });
})();
