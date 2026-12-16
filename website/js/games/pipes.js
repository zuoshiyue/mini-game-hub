/* ============================================================
   水管拼接 PIPES — 旋转管道碎片，把水从左侧进水口引到右侧出水口
   每块管道用 4 位掩码表示开口方向：上=1 右=2 下=4 左=8
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'easy',   label: '入门', size: 5, tee: false },
    { id: 'normal', label: '经典', size: 6, tee: false },
    { id: 'hard',   label: '挑战', size: 8, tee: true }
  ];
  const N_BIT = 1, E_BIT = 2, S_BIT = 4, W_BIT = 8;
  const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];
  const BIT = [N_BIT, E_BIT, S_BIT, W_BIT];
  const OP_BIT = [S_BIT, W_BIT, N_BIT, E_BIT];

  /* ---- 纯函数 ---- */
  function rotateCW(mask, times) {
    let m = mask & 15;
    const t = ((times === undefined ? 1 : times) % 4 + 4) % 4;
    for (let i = 0; i < t; i++) m = ((m << 1) | (m >> 3)) & 15;
    return m;
  }
  function rotateCCW(mask, times) {
    let m = mask & 15;
    const t = ((times === undefined ? 1 : times) % 4 + 4) % 4;
    for (let i = 0; i < t; i++) m = ((m >> 1) | (m << 3)) & 15;
    return m;
  }

  // 计算从进水口能到达的格子：返回布尔数组
  function flood(grid, cols, rows, srcRow, dstRow) {
    const reached = new Array(cols * rows).fill(false);
    const start = srcRow * cols + 0;
    const end = dstRow * cols + (cols - 1);
    if (!(grid[start] & W_BIT)) return reached;
    const q = [start];
    reached[start] = true;
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      const r = Math.floor(cur / cols), c = cur % cols;
      const mask = grid[cur];
      for (let d = 0; d < 4; d++) {
        if (!(mask & BIT[d])) continue;
        const nr = r + DR[d], nc = c + DC[d];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc;
        if (reached[ni]) continue;
        if (!(grid[ni] & OP_BIT[d])) continue;
        reached[ni] = true;
        q.push(ni);
      }
    }
    return reached;
  }

  function isSolved(grid, cols, rows, srcRow, dstRow) {
    const reached = flood(grid, cols, rows, srcRow, dstRow);
    const end = dstRow * cols + (cols - 1);
    return reached[end] && !!(grid[end] & E_BIT);
  }

  const STRAIGHTS = [N_BIT | S_BIT, E_BIT | W_BIT];
  const ELBOWS = [N_BIT | E_BIT, E_BIT | S_BIT, S_BIT | W_BIT, W_BIT | N_BIT];
  const TEES = [N_BIT | E_BIT | W_BIT, N_BIT | E_BIT | S_BIT, E_BIT | S_BIT | W_BIT, N_BIT | S_BIT | W_BIT];
  const ALL_BASE = STRAIGHTS.concat(ELBOWS);
  const ALL_WITH_TEE = ALL_BASE.concat(TEES);

  // 生成一道保证有解的水管谜题
  function generatePuzzle(cols, rows, useTee, rng) {
    const rnd = rng || Math.random;
    // 随机找一条从第 0 列某格到第 cols-1 列某格的简单路径（回溯 DFS）
    const srcRow = Math.floor(rnd() * rows);
    const dstRow = Math.floor(rnd() * rows);
    const visited = new Array(cols * rows).fill(false);
    const path = [];
    function dfs(r, c) {
      const idx = r * cols + c;
      visited[idx] = true;
      path.push(idx);
      if (c === cols - 1 && r === dstRow) return true;
      // 优先向右走，但随机；不提前走到最后一列以外
      const dirs = [1, 0, 2, 3]; // E, N, S, W 优先
      for (let i = dirs.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = dirs[i]; dirs[i] = dirs[j]; dirs[j] = t;
      }
      for (const d of dirs) {
        const nr = r + DR[d], nc = c + DC[d];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (d === 3 && c === 0) continue; // 不走回进水口外侧
        const ni = nr * cols + nc;
        if (visited[ni]) continue;
        // 一旦到达最后一列就只能在出口行结束：限制只有 dstRow 能到最后一列
        if (nc === cols - 1 && nr !== dstRow && !(nr === dstRow)) continue;
        if (dfs(nr, nc)) return true;
      }
      path.pop();
      visited[idx] = false;
      return false;
    }
    // 若随机目标行不可达，重试（网格上一般都可）
    let ok = dfs(srcRow, 0);
    let guard = 0;
    while (!ok && guard++ < 30) {
      visited.fill(false); path.length = 0;
      ok = dfs(srcRow, 0);
    }
    if (!ok) { path.length = 0; for (let c = 0; c < cols; c++) path.push(dstRow * cols + c); }

    const n = cols * rows;
    const solution = new Array(n).fill(0);
    const onPath = new Array(n).fill(false);
    const baseSet = useTee ? ALL_WITH_TEE : ALL_BASE;
    // 先给所有格子随机放一块随机朝向的普通管道，路径格随后覆盖为正确形状
    for (let i = 0; i < n; i++) {
      const base = baseSet[Math.floor(rnd() * baseSet.length)];
      solution[i] = rotateCW(base, Math.floor(rnd() * 4));
    }
    for (let k = 0; k < path.length; k++) {
      const idx = path[k];
      onPath[idx] = true;
      const r = Math.floor(idx / cols), c = idx % cols;
      let mask = 0;
      if (k === 0) mask |= W_BIT;
      else {
        const prev = path[k - 1];
        const pr = Math.floor(prev / cols), pc = prev % cols;
        const dr = pr - r, dc = pc - c;
        for (let d = 0; d < 4; d++) if (DR[d] === dr && DC[d] === dc) mask |= BIT[d];
      }
      if (k === path.length - 1) mask |= E_BIT;
      else {
        const next = path[k + 1];
        const nr = Math.floor(next / cols), nc = next % cols;
        const dr = nr - r, dc = nc - c;
        for (let d = 0; d < 4; d++) if (DR[d] === dr && DC[d] === dc) mask |= BIT[d];
      }
      solution[idx] = mask;
    }
    // 初始状态：每个格子随机旋转；非路径格用随机朝向；保证初始未通关
    const initial = solution.slice();
    for (let i = 0; i < n; i++) {
      if (onPath[i]) {
        const rot = 1 + Math.floor(rnd() * 3);
        initial[i] = rotateCW(solution[i], rot);
      } else {
        const base = baseSet[Math.floor(rnd() * baseSet.length)];
        initial[i] = rotateCW(base, Math.floor(rnd() * 4));
      }
    }
    if (isSolved(initial, cols, rows, srcRow, dstRow)) {
      const firstPath = path[0];
      initial[firstPath] = rotateCW(initial[firstPath], 1);
    }
    return { cols, rows, srcRow, dstRow, solution, initial, onPath, path };
  }

  function renderPipeSVG(mask) {
    const segs = [];
    if (mask & N_BIT) segs.push('<line x1="50" y1="50" x2="50" y2="-2"/>');
    if (mask & E_BIT) segs.push('<line x1="50" y1="50" x2="102" y2="50"/>');
    if (mask & S_BIT) segs.push('<line x1="50" y1="50" x2="50" y2="102"/>');
    if (mask & W_BIT) segs.push('<line x1="50" y1="50" x2="-2" y2="50"/>');
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <g class="pipe-body">${segs.join('')}</g>
      <g class="pipe-hl">${segs.join('')}</g>
      <circle class="pipe-hub" cx="50" cy="50" r="10"/>
    </svg>`;
  }

  Hub.registerGame({
    id: 'pipes',
    name: '水管拼接',
    en: 'PIPE PUZZLE',
    color: 'var(--c-pipes)',
    desc: '每一格是一截弯曲或分叉的水管。点击（或右键反向）旋转水管，把水从左侧进水口一路接通到右侧出水口，水会实时流满连通的水管。',
    levels: LEVELS,
    rules: [
      '棋盘左侧中间有进水口（💧），右侧有出水口（🚰）：进水口所在行与出水口所在行不一定是同一行。',
      '点击一块水管顺时针旋转 90°，右键（或长按）逆时针旋转 90°；旋转次数越少、用时越短越好。',
      '水从进水口流入：只有相邻两格的开口互相对上，水才会流过去；接通后水管会变成蓝色。',
      '只要水能流到右侧出水口所在格子、并且该格子的开口朝右，就通关。',
      '每一局都由一条随机路径生成，保证一定有解；「重来」恢复初始朝向，「新一局」重新生成。'
    ],
    icon: '<svg viewBox="0 0 24 24"><path d="M3 7h6v5h5v5h7"/><path d="M18.5 4.5v3h-3M5.5 19.5v-3h3" stroke-width="1.6"/><circle cx="3" cy="7" r="1.4" fill="currentColor" stroke="none"/><circle cx="21" cy="17" r="1.4" fill="currentColor" stroke="none"/></svg>',
    algo: { rotateCW, rotateCCW, flood, isSolved, generatePuzzle, N_BIT, E_BIT, S_BIT, W_BIT },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const N = level.size;
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'pipes-wrap');
      const frame = H.el('div', 'pipes-frame');
      const board = H.el('div', 'board-pipes');
      board.style.setProperty('--n', String(N));
      board.setAttribute('role', 'group');
      board.setAttribute('aria-label', '水管棋盘');
      frame.appendChild(board);
      wrap.appendChild(frame);
      const tip = H.el('div', 'pipes-tip');
      tip.textContent = '点击旋转 90° · 右键反向旋转 · 把 💧 接到 🚰';
      wrap.appendChild(tip);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let puzzle = null;
      let grid = [];
      let moves = 0, won = false, hintIdx = -1, roundId = 0;
      let cells = [];

      function buildCells() {
        board.innerHTML = '';
        cells = [];
        for (let i = 0; i < N * N; i++) {
          const b = H.el('button', 'pipe-tile');
          b.type = 'button';
          b.dataset.i = String(i);
          b.addEventListener('click', () => rotateAt(i, 1));
          b.addEventListener('contextmenu', e => { e.preventDefault(); rotateAt(i, -1); });
          board.appendChild(b);
          cells.push(b);
        }
      }

      function covered() {
        return flood(grid, N, N, puzzle.srcRow, puzzle.dstRow);
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
      }

      function render() {
        const wet = covered();
        const src = puzzle.srcRow * N, dst = puzzle.dstRow * N + (N - 1);
        for (let i = 0; i < N * N; i++) {
          const el = cells[i];
          const mask = grid[i];
          if (el.dataset.mask !== String(mask)) {
            el.innerHTML = renderPipeSVG(mask);
            el.dataset.mask = String(mask);
          }
          const r = Math.floor(i / N) + 1, c = i % N + 1;
          el.classList.toggle('wet', !!wet[i]);
          el.classList.toggle('is-src', i === src);
          el.classList.toggle('is-dst', i === dst);
          el.classList.toggle('hint', i === hintIdx);
          el.setAttribute('aria-label', `第 ${r} 行第 ${c} 列水管${wet[i] ? '，已通水' : ''}${i === src ? '，进水口' : ''}${i === dst ? '，出水口' : ''}`);
        }
        frame.classList.toggle('solved', won);
      }

      function rotateAt(i, dir) {
        if (won || !puzzle) return;
        grid[i] = dir > 0 ? rotateCW(grid[i], 1) : rotateCCW(grid[i], 1);
        moves++;
        hintIdx = -1;
        refreshStats();
        render();
        if (isSolved(grid, N, N, puzzle.srcRow, puzzle.dstRow)) win();
      }

      function win() {
        won = true;
        timer.stop();
        hintIdx = -1;
        refreshStats();
        render();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('pipes', level.id, stats);
        ctx.onWin({ stats, best, title: '水路接通！', desc: `${N}×${N} 水管，共旋转 ${moves} 次把水送到了出水口。` });
      }

      function resetBoard(newPuzzle, tipText) {
        roundId++;
        timer.stop();
        timer.reset();
        if (newPuzzle) {
          puzzle = generatePuzzle(N, N, level.tee);
          buildCells();
        }
        grid = puzzle.initial.slice();
        moves = 0; won = false; hintIdx = -1;
        refreshStats();
        render();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      function showHint() {
        if (won) return;
        // 路径上第一块朝向不对的水管就是提示目标（若路径全对则必然已通关）
        let target = -1;
        for (const idx of puzzle.path) {
          if (grid[idx] !== puzzle.solution[idx]) { target = idx; break; }
        }
        if (target < 0) {
          // 理论上不会到这里（可能通过非路径捷径已连通）；兜底给任意未对齐路径块
          for (let i = 0; i < grid.length; i++) if (puzzle.onPath[i] && grid[i] !== puzzle.solution[i]) { target = i; break; }
        }
        if (target < 0) { H.toast('试着旋转没有通水的管段'); return; }
        hintIdx = target;
        render();
        const r = Math.floor(target / N) + 1, c = target % N + 1;
        const need = (() => {
          let cur = grid[target], t = 0;
          for (let k = 0; k < 4; k++) { if (cur === puzzle.solution[target]) return t; cur = rotateCW(cur, 1); t++; }
          return 0;
        })();
        H.toast(`提示：第 ${r} 行第 ${c} 列的水管还需要顺时针旋转 ${need || 1} 次`);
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
      mk('🔄 重来', () => resetBoard(false, '已恢复初始朝向'));
      mk('🔀 新一局', () => resetBoard(true, '已生成新的水管谜题'));
      stage.actions.appendChild(actions);

      resetBoard(true, null);
      return {
        destroy() {
          timer.stop();
          roundId++;
        }
      };
    }
  });
})();
