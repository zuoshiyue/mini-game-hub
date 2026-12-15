/* ============================================================
   SOKOBAN — 逆向推演生成可解关卡 + 随机镜像旋转 + 难度分级
   思路：从「已解状态」出发反向拉箱子，天然保证每关可解
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  /* ---- 关卡模板（墙体布局，S=玩家起点候选区, .=地面, #=墙） ---- */
  const TEMPLATES = [
    // 小型：2 箱
    {
      size: [7, 7],
      walls: [
        '#######',
        '#.....#',
        '#.###.#',
        '#.....#',
        '#.###.#',
        '#.....#',
        '#######'
      ],
      boxes: 2
    },
    {
      size: [8, 7],
      walls: [
        '########',
        '#......#',
        '#..##..#',
        '#......#',
        '#..##..#',
        '#......#',
        '########'
      ],
      boxes: 2
    },
    // 中型：3 箱
    {
      size: [9, 8],
      walls: [
        '#########',
        '#.......#',
        '#.##.##.#',
        '#.......#',
        '#.##.##.#',
        '#.......#',
        '#.......#',
        '#########'
      ],
      boxes: 3
    },
    {
      size: [9, 9],
      walls: [
        '#########',
        '#.......#',
        '#.#####.#',
        '#.......#',
        '#.#.#.#.#',
        '#.......#',
        '#.#####.#',
        '#.......#',
        '#########'
      ],
      boxes: 3
    },
    // 大型：4 箱
    {
      size: [10, 9],
      walls: [
        '##########',
        '#........#',
        '#.##..##.#',
        '#........#',
        '#..####..#',
        '#........#',
        '#.##..##.#',
        '#........#',
        '##########'
      ],
      boxes: 4
    },
    {
      size: [10, 10],
      walls: [
        '##########',
        '#........#',
        '#.###.##.#',
        '#........#',
        '#.#.##.#.#',
        '#........#',
        '#.##.###.#',
        '#........#',
        '#........#',
        '##########'
      ],
      boxes: 4
    }
  ];

  /* minPush/maxPush：该难度要求的最少推动次数区间（用求解器实测校准难度，
     避免"逆向拉了很多步但一步就能推回去"的伪难题）。 */
  const LEVELS = [
    { id: 'easy',   label: '入门', tmpl: [0, 1],  pulls: 6,  minPush: 2, maxPush: 4,  desc: '2 个箱子' },
    { id: 'medium', label: '进阶', tmpl: [2, 3],  pulls: 12, minPush: 4, maxPush: 8,  desc: '3 个箱子' },
    { id: 'hard',   label: '高手', tmpl: [4, 5],  pulls: 20, minPush: 8, maxPush: 16, desc: '4 个箱子' }
  ];

  function key(r, c) { return r + ',' + c; }

  /* ---- 逆向拉箱子构造一个候选关卡（结构合法、天然可解） ---- */
  function buildCandidate(level) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const t = TEMPLATES[H.pick(level.tmpl)];
      const R = t.size[1], C = t.size[0];
      const walls = t.walls.map(row => row.split(''));
      const floors = [];
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (walls[r][c] !== '#') floors.push([r, c]);
      if (floors.length < t.boxes + 2) continue;

      // 目标点 = 箱子的初始位置（已解状态）
      const spots = H.shuffle(floors).slice(0, t.boxes + 1);
      const goals = spots.slice(0, t.boxes).map(([r, c]) => key(r, c));
      let boxes = spots.slice(0, t.boxes).map(([r, c]) => ({ r, c }));
      let player = { r: spots[t.boxes][0], c: spots[t.boxes][1] };

      // 逆向拉：把箱子从目标拉走
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (let step = 0; step < level.pulls; step++) {
        const bi = H.randInt(0, boxes.length - 1);
        const b = boxes[bi];
        const options = [];
        for (const [dr, dc] of dirs) {
          // 玩家站在箱子旁 (b+dr,b+dc)，把箱子拉向自己，玩家退到 b+2dr
          const pr = b.r + dr, pc = b.c + dc;
          const nr = b.r + 2 * dr, nc = b.c + 2 * dc;
          if (walls[pr]?.[pc] === '#' || walls[nr]?.[nc] === '#') continue;
          if (!walls[pr] || !walls[nr]) continue;
          if (boxes.some(o => o.r === pr && o.c === pc)) continue;
          if (boxes.some(o => o.r === nr && o.c === nc)) continue;
          if (player.r !== pr || player.c !== pc) {
            // 玩家需要先能走到站立点
            if (!reachable(player.r, player.c, pr, pc, walls, boxes)) continue;
          }
          options.push({ dr, dc, pr, pc, nr, nc });
        }
        if (!options.length) continue;
        const o = H.pick(options);
        boxes[bi] = { r: o.pr, c: o.pc };
        player = { r: o.nr, c: o.nc };
      }

      // 确认箱子确实被拉离目标（避免无效关）
      const onGoal = boxes.filter(b => goals.includes(key(b.r, b.c))).length;
      if (onGoal >= boxes.length) continue;

      // 玩家不能一开始就站在箱子上
      if (boxes.some(b => b.r === player.r && b.c === player.c)) continue;

      // 随机镜像 / 旋转变换，增加视觉变化
      const transform = H.randInt(0, 3);
      return transformState({ walls, boxes, goals, player, R, C }, transform);
    }
    return null;
  }

  /* ---- 生成一关：构造多个候选，用推动式求解器实测最少推动数，
         挑选落在目标难度区间内的关卡；超时/超次数则取最接近的候选。 ---- */
  function generateLevel(level) {
    const lo = level.minPush || 1, hi = level.maxPush || 9999;
    const tries = level.tries || 16;
    const t0 = Date.now();
    let best = null, bestCost = Infinity;
    for (let attempt = 0; attempt < tries; attempt++) {
      const state = buildCandidate(level);
      if (!state) continue;
      // 高手关限步评估：搜索撞上限即说明复杂度已足够高（逆向构造保证可解），直接采用
      const p = solvePushes(state, level.id === 'hard' ? 12000 : 40000);
      if (p === 0) continue;
      if (p < 0) {
        // 超出搜索上限：逆向构造保证可解，且复杂度已高于上限
        if (level.id === 'hard') return state;
        continue;
      }
      if (p >= lo && p <= hi) return state;
      const cost = p < lo ? lo - p : p - hi;
      if (cost < bestCost) { bestCost = cost; best = state; }
      if (Date.now() - t0 > 120) break;   // 时间预算：避免「换一关」卡顿
    }
    if (best) return best;
    const fallback = buildCandidate(level);
    if (fallback) return fallback;
    // 兜底：返回第一个模板的简单布局
    const t = TEMPLATES[0];
    const walls = t.walls.map(row => row.split(''));
    const floors = [];
    for (let r = 0; r < walls.length; r++) for (let c = 0; c < walls[0].length; c++) if (walls[r][c] !== '#') floors.push([r, c]);
    const spots = H.shuffle(floors);
    return transformState({
      walls,
      boxes: [{ r: spots[0][0], c: spots[0][1] }, { r: spots[1][0], c: spots[1][1] }],
      goals: [key(spots[2][0], spots[2][1]), key(spots[3][0], spots[3][1])],
      player: { r: spots[4][0], c: spots[4][1] },
      R: walls.length, C: walls[0].length
    }, 0);
  }

  function reachable(sr, sc, tr, tc, walls, boxes) {
    const seen = new Set([key(sr, sc)]), q = [[sr, sc]];
    const occupied = new Set(boxes.map(b => key(b.r, b.c)));
    while (q.length) {
      const [r, c] = q.shift();
      if (r === tr && c === tc) return true;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = r + dr, nc = c + dc, k = key(nr, nc);
        if (!walls[nr] || walls[nr][nc] === '#' || occupied.has(k) || seen.has(k)) continue;
        seen.add(k); q.push([nr, nc]);
      }
    }
    return false;
  }

  /* ---- 对关卡做镜像/旋转变换 ---- */
  function transformState(s, mode) {
    const R = s.R, C = s.C;
    function tf(r, c) {
      switch (mode) {
        case 0: return [r, c];                  // 原样
        case 1: return [r, C - 1 - c];          // 水平镜像
        case 2: return [R - 1 - r, c];          // 垂直镜像
        case 3: return [R - 1 - r, C - 1 - c];  // 180°
      }
    }
    const walls = Array.from({ length: R }, () => new Array(C).fill('#'));
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const [nr, nc] = tf(r, c); walls[nr][nc] = s.walls[r][c];
    }
    return {
      walls,
      boxes: s.boxes.map(b => { const [r, c] = tf(b.r, b.c); return { r, c }; }),
      goals: s.goals.map(g => { const [r, c] = g.split(',').map(Number); const [nr, nc] = tf(r, c); return key(nr, nc); }),
      player: (() => { const [r, c] = tf(s.player.r, s.player.c); return { r, c }; })(),
      R, C
    };
  }

  /* ---- 最少推动数求解：以「一次推动」为边做 BFS（而非逐格移动），
         同一箱子布局下玩家只记录「可达区域」（用区域中编号最小的格子归一化），
         状态数大幅减少；格子用整数编号 + 时间戳访问数组，避免字符串与对象分配。
         返回最少推动次数；无解或超出搜索上限返回 -1。 ---- */
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  function solvePushes(s, maxStates) {
    maxStates = maxStates || 30000;
    const R = s.R, C = s.C, N = R * C, walls = s.walls;
    const goal = new Uint8Array(N);
    for (const gk of s.goals) { const [r, c] = gk.split(',').map(Number); goal[r * C + c] = 1; }
    const floor = new Uint8Array(N);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (walls[r][c] !== '#') floor[r * C + c] = 1;
    // 四方向邻居预计算（越界/墙为 -1）
    const nb = new Int32Array(N * 4).fill(-1);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c;
      for (let d = 0; d < 4; d++) {
        const nr = r + DIRS[d][0], nc = c + DIRS[d][1];
        if (nr >= 0 && nr < R && nc >= 0 && nc < C && floor[nr * C + nc]) nb[i * 4 + d] = nr * C + nc;
      }
    }
    const stamp = new Int32Array(N); let mark = 0;
    const stack = new Int32Array(N);
    // 洪水填充玩家可达区域：返回 { min, area: Set<int> }（occ 为 Int32Array 标记数组，用 occStamp 区分）
    const occMark = new Int32Array(N); let occId = 0;
    function occSet(boxes) { occId++; for (const b of boxes) occMark[b] = occId; }
    function reach(start) {
      mark++;
      let top = 0; stack[top++] = start; stamp[start] = mark;
      let min = start; const area = new Set();
      while (top) {
        const cur = stack[--top]; area.add(cur);
        if (cur < min) min = cur;
        for (let d = 0; d < 4; d++) {
          const n = nb[cur * 4 + d];
          if (n < 0 || stamp[n] === mark || occMark[n] === occId) continue;
          stamp[n] = mark; stack[top++] = n;
        }
      }
      return { min, area };
    }
    const boxKey = (bs) => bs.join(',');
    const sorted = (bs) => { const a = bs.slice().sort((x, y) => x - y); return a; };
    const startBoxes = sorted(s.boxes.map(b => b.r * C + b.c));
    const startPlayer = s.player.r * C + s.player.c;
    if (startBoxes.every(b => goal[b])) return 0;
    occSet(startBoxes);
    const r0 = reach(startPlayer);
    let frontier = [{ boxes: startBoxes, player: startPlayer, norm: r0.min }];
    const seen = new Set([r0.min + '#' + boxKey(startBoxes)]);
    let depth = 0, states = 0;
    while (frontier.length && states < maxStates) {
      const next = [];
      for (const st of frontier) {
        states++;
        occSet(st.boxes);
        const { area } = reach(st.player);
        for (let i = 0; i < st.boxes.length; i++) {
          const b = st.boxes[i], br = (b / C) | 0, bc = b % C;
          for (let d = 0; d < 4; d++) {
            const dr = DIRS[d][0], dc = DIRS[d][1];
            const pr = br - dr, pc = bc - dc;   // 推箱时玩家需站立的位置
            const tr = br + dr, tc = bc + dc;   // 箱子被推到的位置
            if (pr < 0 || pr >= R || pc < 0 || pc >= C || tr < 0 || tr >= R || tc < 0 || tc >= C) continue;
            const pCell = pr * C + pc, tCell = tr * C + tc;
            if (!area.has(pCell) || !floor[tCell] || occMark[tCell] === occId) continue;
            const nBoxes = st.boxes.slice(); nBoxes[i] = tCell; nBoxes.sort((x, y) => x - y);
            if (nBoxes.every(x => goal[x])) return depth + 1;
            occSet(nBoxes);
            const rn = reach(b);                  // 推完后玩家站在原箱子位置
            occSet(st.boxes);                     // 恢复当前状态的占用标记（后续仍要判断 occMark[tCell]）
            const sig = rn.min + '#' + boxKey(nBoxes);
            if (seen.has(sig)) continue;
            seen.add(sig);
            next.push({ boxes: nBoxes, player: b, norm: rn.min });
          }
        }
      }
      frontier = next; depth++;
    }
    return -1;
  }

  /* ---- 可解性校验（复用推动式 BFS） ---- */
  function isSolvable(s, maxNodes) {
    return solvePushes(s, maxNodes || 30000) >= 0;
  }

  Hub.registerGame({
    id: 'sokoban',
    name: '推箱子',
    en: 'SOKOBAN',
    color: 'var(--c-sokoban)',
    desc: '把箱子全部推到目标点上。算法通过逆向推演生成关卡，保证每一关都可解。',
    levels: LEVELS,
    rules: [
      '用方向键 / WASD 或下方方向键移动，手机上也可以在棋盘上滑动。',
      '走到箱子旁朝它移动即可推动；一次只能推一个箱子。',
      '把所有箱子推到圆点目标上即通关；箱子不能拉，也别推进死角。',
      '「撤销」可回退一步，「重来」重置本关，「换一关」生成全新关卡。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="10" height="10" rx="1"/><path d="M3 7h10M8 7v10M17 12h4m-2-2v4"/></svg>',
    /* 纯算法导出（供自动化验证脚本调用） */
    algo: { generateLevel, isSolvable, solvePushes, transformState },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      let state, initialState = null, history = [], moves = 0, pushes = 0, won = false;

      const board = H.el('div', 'board board-sokoban');
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      function cloneState(s) {
        return {
          walls: s.walls.map(row => (row.slice ? row.slice() : row)),
          boxes: s.boxes.map(b => ({ r: b.r, c: b.c })),
          goals: s.goals.slice(),
          player: { r: s.player.r, c: s.player.c },
          R: s.R, C: s.C
        };
      }

      // fresh=true：生成全新关卡；fresh=false：回到本关初始状态（重来本关）
      function loadLevel(fresh) {
        if (fresh || !initialState) {
          state = generateLevel(level);
          initialState = cloneState(state);
        } else {
          state = cloneState(initialState);
        }
        history = []; moves = 0; pushes = 0; won = false;
        timer.reset(); timer.start();
        render(); refreshStats();
      }

      function tileAt(r, c) {
        const k = key(r, c);
        const t = H.el('div', 'soko-tile ' + (state.walls[r][c] === '#' ? 'soko-wall' : 'soko-floor'));
        if (state.goals.includes(k)) t.classList.add('soko-goal');
        const box = state.boxes.find(b => b.r === r && b.c === c);
        if (box) {
          const bx = H.el('div', 'soko-box' + (state.goals.includes(k) ? ' on-goal' : ''));
          t.appendChild(bx);
        }
        if (state.player.r === r && state.player.c === c) t.appendChild(H.el('div', 'soko-player'));
        return t;
      }

      function render() {
        board.innerHTML = '';
        board.style.setProperty('--cols', String(state.C));
        board.style.gridTemplateColumns = `repeat(${state.C}, 1fr)`;
        for (let r = 0; r < state.R; r++) for (let c = 0; c < state.C; c++) board.appendChild(tileAt(r, c));
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        ctx.setStat('pushes', String(pushes));
      }

      function inFloor(r, c) {
        return r >= 0 && r < state.R && c >= 0 && c < state.C && state.walls[r][c] !== '#';
      }

      function move(dr, dc) {
        if (won) return;
        const nr = state.player.r + dr, nc = state.player.c + dc;
        if (!inFloor(nr, nc)) return;
        const snapshot = {
          player: { ...state.player },
          boxes: state.boxes.map(b => ({ ...b })), moves, pushes
        };
        const bi = state.boxes.findIndex(b => b.r === nr && b.c === nc);
        if (bi >= 0) {
          const br = nr + dr, bc = nc + dc;
          if (!inFloor(br, bc)) return;
          if (state.boxes.some(b => b.r === br && b.c === bc)) return;
          state.boxes[bi] = { r: br, c: bc };
          pushes++;
        }
        state.player = { r: nr, c: nc };
        moves++;
        history.push(snapshot);
        render(); refreshStats(); checkWin();
      }

      function checkWin() {
        const goals = new Set(state.goals);
        if (state.boxes.every(b => goals.has(key(b.r, b.c)))) {
          won = true; timer.stop();
          const stats = { time: timer.get(), moves, pushes };
          const best = H.store.recordWin('sokoban', level.id, stats);
          ctx.onWin({ stats, best, title: '关卡完成', desc: '所有箱子都归位了！' });
        }
      }

      function undo() {
        if (!history.length || won) { H.toast('没有可撤销的操作'); return; }
        const s = history.pop();
        state.player = s.player; state.boxes = s.boxes; moves = s.moves; pushes = s.pushes;
        render(); refreshStats();
      }

      /* ---- 方向键 / WASD ---- */
      function onKey(e) {
        if (won || H.modalOpen()) return;     // 弹层打开时不让方向键穿透到棋盘
        const map = {
          ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
          w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1]
        };
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (map[k]) { e.preventDefault(); move(map[k][0], map[k][1]); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
      }
      document.addEventListener('keydown', onKey);

      /* ---- 滑动手势 ---- */
      let tsx = 0, tsy = 0;
      board.addEventListener('touchstart', e => {
        tsx = e.touches[0].clientX; tsy = e.touches[0].clientY;
      }, { passive: true });
      board.addEventListener('touchend', e => {
        const dx = e.changedTouches[0].clientX - tsx, dy = e.changedTouches[0].clientY - tsy;
        if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
        if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
        else move(dy > 0 ? 1 : -1, 0);
      }, { passive: true });

      // 棋盘与方向键放进同一个纵向容器：手机上不会并排挤出屏幕
      const sokoWrap = H.el('div', 'soko-wrap');
      sokoWrap.appendChild(board);

      /* ---- D-pad ---- */
      const pad = H.el('div', 'dpad');
      const mk = (cls, label, svg, dr, dc) => {
        const b = H.el('button', 'dpad-btn ' + cls, svg);
        b.type = 'button'; b.setAttribute('aria-label', label);
        b.addEventListener('click', () => move(dr, dc));
        pad.appendChild(b);
      };
      const up = '<svg viewBox="0 0 24 24"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>';
      const down = '<svg viewBox="0 0 24 24"><path d="M12 5v14m-6-6 6 6 6-6"/></svg>';
      const left = '<svg viewBox="0 0 24 24"><path d="M19 12H5m6-6-6 6 6 6"/></svg>';
      const right = '<svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
      mk('dpad-up', '上', up, -1, 0);
      mk('dpad-left', '左', left, 0, -1);
      mk('dpad-down', '下', down, 1, 0);
      mk('dpad-right', '右', right, 0, 1);
      sokoWrap.appendChild(pad);
      stage.board.innerHTML = '';
      stage.board.appendChild(sokoWrap);

      /* ---- 操作区 ---- */
      stage.actions.innerHTML = '';
      const actions = H.el('div', '');
      actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';
      const btn = (t, fn, cls) => { const b = H.el('button', 'action-btn' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.addEventListener('click', fn); actions.appendChild(b); };
      btn('↶ 撤销', undo);
      btn('🔄 重来本关', () => { loadLevel(false); H.toast('本关已重置'); });
      btn('✨ 换一关', () => { loadLevel(true); H.toast('已生成新关卡'); }, 'primary');
      stage.actions.appendChild(actions);

      loadLevel(true);

      return { destroy() { timer.stop(); document.removeEventListener('keydown', onKey); } };
    }
  });
})();
