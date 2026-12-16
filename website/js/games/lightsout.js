/* ============================================================
   关灯游戏 LIGHTS OUT — 点击一盏灯会同时翻转它和上下左右相邻的灯
   目标：把所有灯都熄灭
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'easy',   label: '入门', size: 3, desc: '3×3' },
    { id: 'normal', label: '进阶', size: 4, desc: '4×4' },
    { id: 'hard',   label: '挑战', size: 5, desc: '5×5' }
  ];
  const DIRS = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];

  /* ---- 纯函数 ---- */
  function createGrid(N) {
    return new Array(N * N).fill(0);
  }

  // 按下 (r,c)：翻转它自己与上下左右相邻的灯，返回新数组
  function toggle(grid, N, r, c) {
    const g = grid.slice();
    for (const [dr, dc] of DIRS) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < N && cc >= 0 && cc < N) g[rr * N + cc] ^= 1;
    }
    return g;
  }

  function isSolved(grid) {
    for (let i = 0; i < grid.length; i++) if (grid[i]) return false;
    return true;
  }

  // 从当前局面求一组解（只按一次每个格子，顺序无关）；无解返回 null。
  // 做法：枚举第一行按法（最多 2^N 种），之后逐行「追逐」——某格亮着就按它正下方的格子。
  function solve(grid, N) {
    if (!grid || grid.length !== N * N) return null;
    if (isSolved(grid)) return [];
    for (let mask = 0; mask < (1 << N); mask++) {
      let g = grid.slice();
      const presses = [];
      for (let c = 0; c < N; c++) {
        if (mask & (1 << c)) { g = toggle(g, N, 0, c); presses.push([0, c]); }
      }
      for (let r = 1; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (g[(r - 1) * N + c]) { g = toggle(g, N, r, c); presses.push([r, c]); }
        }
      }
      if (isSolved(g)) return presses;
    }
    return null;
  }

  // 从全灭状态随机按若干不重复的格子，生成一定有解且未解的谜题
  function randomPuzzle(N, rng) {
    const rnd = rng || Math.random;
    const cells = [];
    for (let i = 0; i < N * N; i++) cells.push(i);
    for (let tries = 0; tries < 40; tries++) {
      for (let i = cells.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = cells[i]; cells[i] = cells[j]; cells[j] = t;
      }
      const k = Math.max(3, Math.floor(N * N * 0.55));
      let g = createGrid(N);
      for (let i = 0; i < k; i++) {
        const idx = cells[i];
        g = toggle(g, N, Math.floor(idx / N), idx % N);
      }
      if (!isSolved(g)) return g;
    }
    return toggle(createGrid(N), N, 0, 0);
  }

  Hub.registerGame({
    id: 'lightsout',
    name: '关灯游戏',
    en: 'LIGHTS OUT',
    color: 'var(--c-lightsout)',
    desc: '点击一盏灯，它和上下左右相邻的灯会一起翻转。把所有灯都熄灭就通关——每按一次都牵一发动全身。',
    levels: LEVELS,
    rules: [
      '点击任意一盏亮着的灯（或暗着的灯），它自己以及上下左右相邻的灯会同时翻转：亮的变暗、暗的变亮。',
      '目标是把棋盘上所有灯都熄灭。斜对角的灯不受影响。',
      '同一个格子按两次等于没按，所以每格最多只需要考虑按或不按。',
      '每关的初始局面都从「全灭」状态随机按出来，保证一定有解。',
      '「提示」会用逐行追逐法算出一组解，并高亮下一步该按的格子；用时与步数越少越好。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2" opacity=".35"/><rect x="3" y="13" width="8" height="8" rx="2" opacity=".35"/><path d="M17 13v2.2m0 3.6V19m-2.8-3h1.2m4.4 0h1.2m-4.8 3.2 1 1m3.2-3.2-1 1m0 1.8 1 1m-3.2-3.2-1 1"/><circle cx="17" cy="17" r="1.1"/></svg>',
    algo: { createGrid, toggle, isSolved, solve, randomPuzzle },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const N = level.size;
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'lo-wrap');
      const board = H.el('div', 'board-lights');
      board.style.setProperty('--n', String(N));
      board.setAttribute('role', 'group');
      board.setAttribute('aria-label', '关灯棋盘');
      wrap.appendChild(board);
      const tip = H.el('div', 'lights-tip', '点击翻转自己与上下左右，把所有灯熄灭');
      wrap.appendChild(tip);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let grid = [], initial = [], moves = 0, won = false, hintIdx = -1;
      const cells = [];

      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const idx = r * N + c;
          const b = H.el('button', 'lo-cell');
          b.type = 'button';
          b.dataset.idx = String(idx);
          b.addEventListener('click', () => press(idx));
          b.addEventListener('contextmenu', e => e.preventDefault());
          board.appendChild(b);
          cells.push(b);
        }
      }

      function render() {
        for (let i = 0; i < cells.length; i++) {
          const el = cells[i];
          el.classList.toggle('on', !!grid[i]);
          el.classList.toggle('hint', i === hintIdx);
          el.setAttribute('aria-pressed', grid[i] ? 'true' : 'false');
          const r = Math.floor(i / N) + 1, c = i % N + 1;
          el.setAttribute('aria-label', `第 ${r} 行第 ${c} 列，${grid[i] ? '亮' : '灭'}`);
        }
        board.classList.toggle('solved', won);
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
      }

      function press(idx) {
        if (won) return;
        const r = Math.floor(idx / N), c = idx % N;
        grid = toggle(grid, N, r, c);
        moves++;
        hintIdx = -1;
        refreshStats();
        render();
        if (isSolved(grid)) win();
      }

      function win() {
        won = true;
        timer.stop();
        hintIdx = -1;
        refreshStats();
        render();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('lightsout', level.id, stats);
        ctx.onWin({ stats, best, title: '全部熄灯！', desc: `${N}×${N} 棋盘全部熄灭，共 ${moves} 步。` });
      }

      function resetBoard(g, tipText) {
        timer.stop();
        timer.reset();
        initial = g.slice();
        grid = g.slice();
        moves = 0; won = false; hintIdx = -1;
        refreshStats();
        render();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      function showHint() {
        if (won) return;
        const plan = solve(grid, N);
        if (!plan) { H.toast('这个局面无解，试试重来或换一题'); return; }
        if (!plan.length) { H.toast('已经全部熄灯啦'); return; }
        const [r, c] = plan[0];
        hintIdx = r * N + c;
        render();
        H.toast(`提示：试试点亮第 ${r + 1} 行第 ${c + 1} 列（共 ${plan.length} 步可解）`);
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
      mk('🔄 重来', () => resetBoard(initial, '已恢复本局初始局面'));
      mk('🔀 新题', () => resetBoard(randomPuzzle(N), '已换一题'));
      stage.actions.appendChild(actions);

      resetBoard(randomPuzzle(N), null);
      return {
        destroy() {
          timer.stop();
        }
      };
    }
  });
})();
