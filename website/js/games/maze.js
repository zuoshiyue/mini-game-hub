/* ============================================================
   迷宫闯关 MAZE — 随机生成迷宫，收集全部星星后走到出口
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'easy',   label: '入门', cols: 9,  rows: 9,  stars: 3 },
    { id: 'normal', label: '进阶', cols: 13, rows: 13, stars: 4 },
    { id: 'hard',   label: '挑战', cols: 17, rows: 17, stars: 5 }
  ];
  // 方向：0=上 1=右 2=下 3=左
  const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  const BIT = [1, 2, 4, 8];
  const DIR_NAME = ['上', '右', '下', '左'];

  /* ---- 纯函数 ---- */
  function makeRng(rng) { return rng || Math.random; }

  // 递归回溯法生成完美迷宫：walls 每格用 4 位表示 上右下左 是否有墙（1 有墙）
  function generateMaze(cols, rows, rng) {
    const rnd = makeRng(rng);
    const n = cols * rows;
    const walls = new Uint8Array(n).fill(15);
    const visited = new Uint8Array(n);
    const startIdx = 0;
    const stack = [startIdx];
    visited[startIdx] = 1;
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const r = Math.floor(cur / cols), c = cur % cols;
      const opts = [];
      for (let d = 0; d < 4; d++) {
        const rr = r + DIRS[d][0], cc = c + DIRS[d][1];
        if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
        const ni = rr * cols + cc;
        if (!visited[ni]) opts.push([d, ni]);
      }
      if (!opts.length) { stack.pop(); continue; }
      const [d, ni] = opts[Math.floor(rnd() * opts.length)];
      walls[cur] &= ~BIT[d];
      walls[ni] &= ~BIT[(d + 2) % 4];
      visited[ni] = 1;
      stack.push(ni);
    }
    // 用 BFS 距离挑最远的格子作为出口
    const dist = new Int16Array(n).fill(-1);
    dist[0] = 0;
    const q = [0];
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      const r = Math.floor(cur / cols), c = cur % cols;
      for (let d = 0; d < 4; d++) {
        if (walls[cur] & BIT[d]) continue;
        const ni = (r + DIRS[d][0]) * cols + (c + DIRS[d][1]);
        if (dist[ni] < 0) { dist[ni] = dist[cur] + 1; q.push(ni); }
      }
    }
    // 所有格子都连通；出口取距离起点最远的格子（同距离取先遇到的）
    let exitIdx = 0;
    for (let i = 1; i < n; i++) if (dist[i] > dist[exitIdx]) exitIdx = i;
    return { cols, rows, walls, start: 0, exit: exitIdx, dist };
  }

  function canMove(maze, r, c, dr, dc) {
    if (r < 0 || r >= maze.rows || c < 0 || c >= maze.cols) return false;
    let d = -1;
    for (let k = 0; k < 4; k++) if (DIRS[k][0] === dr && DIRS[k][1] === dc) d = k;
    if (d < 0) return false;
    const w = maze.walls[r * maze.cols + c];
    if (w & BIT[d]) return false;
    const nr = r + dr, nc = c + dc;
    return nr >= 0 && nr < maze.rows && nc >= 0 && nc < maze.cols;
  }

  // 从 from 格到 to 格的最短路径（BFS），返回格子下标数组（含起终点）；不可达返回 null
  function solvePath(maze, from, to) {
    const { cols, rows, walls } = maze;
    if (from === to) return [from];
    const prev = new Int32Array(cols * rows).fill(-1);
    prev[from] = from;
    const q = [from];
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      if (cur === to) break;
      const r = Math.floor(cur / cols), c = cur % cols;
      for (let d = 0; d < 4; d++) {
        if (walls[cur] & BIT[d]) continue;
        const nr = r + DIRS[d][0], nc = c + DIRS[d][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc;
        if (prev[ni] >= 0) continue;
        prev[ni] = cur;
        q.push(ni);
      }
    }
    if (prev[to] < 0) return null;
    const path = [];
    let cur = to;
    while (cur !== from) { path.push(cur); cur = prev[cur]; }
    path.push(from);
    path.reverse();
    return path;
  }

  // 随机挑 count 个星星位置（不含起点/出口，彼此不同，离起点至少 2 步；优先放在主路线之外的岔路上，鼓励探索）
  function pickStars(maze, count, rng) {
    const rnd = makeRng(rng);
    const { cols, rows, dist } = maze;
    let mainSet = new Set();
    try {
      const main = solvePath(maze, maze.start, maze.exit);
      if (main) mainSet = new Set(main);
    } catch (e) { mainSet = new Set(); }
    const off = [], on = [];
    for (let i = 0; i < cols * rows; i++) {
      if (i === maze.start || i === maze.exit) continue;
      if (dist && dist[i] < 2) continue;
      if (mainSet.has(i)) on.push(i); else off.push(i);
    }
    const pool = off.length >= count ? off : off.concat(on);
    const out = [];
    const k = Math.min(count, pool.length);
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(rnd() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
      out.push(pool[i]);
    }
    return out;
  }

  function createLevel(cols, rows, starCount, rng) {
    const maze = generateMaze(cols, rows, rng);
    maze.stars = pickStars(maze, starCount, rng);
    return maze;
  }

  Hub.registerGame({
    id: 'maze',
    name: '迷宫闯关',
    en: 'MAZE RUN',
    color: 'var(--c-maze)',
    desc: '每一局都用递归回溯法生成全新的随机迷宫。在迷宫里收集全部星星，再找到出口，用时越短、步数越少越好。',
    levels: LEVELS,
    rules: [
      '每一局都是随机生成的全新迷宫，从左上角出发，出口在离起点最远的位置（有旗帜标记）。',
      '棋盘上有若干颗星星 ★，必须先把所有星星收集完，出口才会开放；否则走到出口会被拦下。',
      '操作：方向键 / WASD 移动，手机上可以在棋盘上滑动，或点击下方的方向键。',
      '撞到墙不会移动；每走一步计一步，计时从开局开始。',
      '「提示」会用 BFS 算出前往最近目标（星星或出口）的最短路线，并高亮下一步要走到的格子。'
    ],
    icon: '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zM4 9h5V4m0 5v5h5V9h5m0 5v6h-5v-4m-5 4v-4h5"/><path d="M7.5 13.5h1.5v1.5H7.5z" fill="currentColor" stroke="none"/></svg>',
    algo: { generateMaze, createLevel, canMove, solvePath, pickStars, DIRS, BIT },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const COLS = level.cols, ROWS = level.rows, STAR_COUNT = level.stars;
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'maze-wrap');
      const board = H.el('div', 'board-maze');
      board.style.setProperty('--n', String(COLS));
      board.tabIndex = 0;
      board.setAttribute('role', 'application');
      board.setAttribute('aria-label', '迷宫棋盘');
      wrap.appendChild(board);
      const tip = H.el('div', 'maze-tip');
      wrap.appendChild(tip);

      // 方向键（复用 .dpad 样式）
      const dpad = H.el('div', 'dpad maze-dpad');
      const mkPad = (dir, cls, label) => {
        const b = H.el('button', 'dpad-btn ' + cls, label);
        b.type = 'button';
        b.setAttribute('aria-label', '向' + DIR_NAME[dir] + '移动');
        b.addEventListener('click', () => move(DIRS[dir][0], DIRS[dir][1]));
        dpad.appendChild(b);
      };
      mkPad(0, 'dpad-up', '▲');
      mkPad(3, 'dpad-left', '◀');
      mkPad(2, 'dpad-down', '▼');
      mkPad(1, 'dpad-right', '▶');
      wrap.appendChild(dpad);

      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let maze = null;
      let cells = [];
      let player = 0, collected = 0, totalStars = 0, moves = 0, won = false;
      let hintStep = -1;
      let bumpTimer = null;

      function buildCells() {
        board.innerHTML = '';
        cells = [];
        for (let i = 0; i < COLS * ROWS; i++) {
          const el = H.el('div', 'maze-cell');
          const r = Math.floor(i / COLS), c = i % COLS;
          const w = maze.walls[i];
          if (w & 1) el.classList.add('w-n');
          if (w & 2) el.classList.add('w-e');
          if (w & 4) el.classList.add('w-s');
          if (w & 8) el.classList.add('w-w');
          if (i === maze.exit) el.classList.add('exit');
          if (i === maze.start) el.classList.add('start');
          el.dataset.i = String(i);
          board.appendChild(el);
          cells.push(el);
        }
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        ctx.setStat('progress', `${collected}/${totalStars} ★`);
      }

      function cellContent(el, i) {
        let inner = '';
        if (i === maze.exit) inner += '<span class="maze-exit" aria-hidden="true">⚑</span>';
        if (stateStars.has(i)) inner += '<span class="maze-star" aria-hidden="true">★</span>';
        if (i === player) inner += '<span class="maze-player" aria-hidden="true"></span>';
        el.innerHTML = inner;
        el.classList.toggle('here', i === player);
        el.classList.toggle('has-star', stateStars.has(i));
        el.classList.toggle('locked-exit', i === maze.exit && stateStars.size > 0);
        el.classList.toggle('hint-step', i === hintStep);
      }

      let stateStars = new Set();

      function render() {
        for (let i = 0; i < cells.length; i++) cellContent(cells[i], i);
        board.setAttribute('aria-label', `迷宫棋盘，已完成 ${moves} 步，剩余星星 ${stateStars.size} 颗`);
      }

      function nudge() {
        if (bumpTimer) clearTimeout(bumpTimer);
        board.classList.remove('bump');
        void board.offsetWidth;
        board.classList.add('bump');
        bumpTimer = setTimeout(() => { bumpTimer = null; board.classList.remove('bump'); }, 220);
      }

      function move(dr, dc) {
        if (!maze || won) return false;
        const r = Math.floor(player / COLS), c = player % COLS;
        if (!canMove(maze, r, c, dr, dc)) { nudge(); return false; }
        player = (r + dr) * COLS + (c + dc);
        moves++;
        hintStep = -1;
        if (stateStars.has(player)) {
          stateStars.delete(player);
          collected++;
          H.toast(`收集到星星！还剩 ${stateStars.size} 颗`);
        }
        refreshStats();
        render();
        if (player === maze.exit) {
          if (stateStars.size > 0) {
            H.toast(`出口还没开放：还差 ${stateStars.size} 颗星星没收集`);
          } else {
            win();
          }
        }
        return true;
      }

      function win() {
        won = true;
        timer.stop();
        hintStep = -1;
        refreshStats();
        render();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('maze', level.id, stats);
        ctx.onWin({ stats, best, title: '走出迷宫！', desc: `${COLS}×${ROWS} 迷宫，收集了全部 ${totalStars} 颗星星，共 ${moves} 步。` });
      }

      function resetBoard(mazeArg, tipText) {
        if (bumpTimer) { clearTimeout(bumpTimer); bumpTimer = null; }
        timer.stop();
        timer.reset();
        if (mazeArg) {
          maze = mazeArg;
          totalStars = maze.stars.length;
          buildCells();
        }
        player = maze.start;
        stateStars = new Set(maze.stars);
        collected = 0;
        moves = 0; won = false; hintStep = -1;
        refreshStats();
        render();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      function showHint() {
        if (won) return;
        const targets = [];
        for (const s of stateStars) targets.push(s);
        if (!targets.length) targets.push(maze.exit);
        // 找最近目标的路径
        let bestPath = null;
        for (const t of targets) {
          const p = solvePath(maze, player, t);
          if (p && (!bestPath || p.length < bestPath.length)) bestPath = p;
        }
        if (!bestPath || bestPath.length < 2) {
          H.toast(stateStars.size ? '已经到出口了，但还差星星，先去找星星' : '就在出口这里啦');
          return;
        }
        hintStep = bestPath[1];
        const nr = Math.floor(hintStep / COLS), nc = hintStep % COLS;
        const pr = Math.floor(player / COLS), pc = player % COLS;
        const dr = nr - pr, dc = nc - pc;
        let d = 0;
        for (let k = 0; k < 4; k++) if (DIRS[k][0] === dr && DIRS[k][1] === dc) d = k;
        const goalTxt = stateStars.has(bestPath[bestPath.length - 1]) ? '最近的星星' : '出口';
        render();
        H.toast(`提示：向${DIR_NAME[d]}走一步（去${goalTxt}还有 ${bestPath.length - 1} 步）`);
      }

      function onKey(e) {
        if (H.modalOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        const map = {
          ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
          w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1]
        };
        const d = map[k];
        if (!d) return;
        e.preventDefault();
        move(d[0], d[1]);
      }
      document.addEventListener('keydown', onKey);

      // 触摸滑动
      let tsx = 0, tsy = 0, touching = false;
      board.addEventListener('touchstart', e => {
        touching = true; tsx = e.touches[0].clientX; tsy = e.touches[0].clientY;
      }, { passive: true });
      board.addEventListener('touchend', e => {
        if (!touching) return;
        touching = false;
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - tsx, dy = t.clientY - tsy;
        if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
        if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
        else move(dy > 0 ? 1 : -1, 0);
      }, { passive: true });

      tip.innerHTML = '方向键 / WASD / 滑动移动 · 收集全部星星 ★ 后走到出口 ⚑';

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
      mk('🔄 重来', () => resetBoard(null, '已回到起点，同一座迷宫重新挑战'));
      mk('🔀 新迷宫', () => resetBoard(createLevel(COLS, ROWS, STAR_COUNT), '已生成新迷宫'));
      stage.actions.appendChild(actions);

      resetBoard(createLevel(COLS, ROWS, STAR_COUNT), null);
      return {
        destroy() {
          timer.stop();
          if (bumpTimer) { clearTimeout(bumpTimer); bumpTimer = null; }
          document.removeEventListener('keydown', onKey);
        }
      };
    }
  });
})();
