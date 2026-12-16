/* ============================================================
   五子棋 GOMOKU — 15×15 棋盘，先连成五子（横/竖/斜）的一方获胜
   两种模式：人机对战（简单 AI） / 双人对战
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const N = 15;
  const LEVELS = [
    { id: 'ai',  label: '人机对战', desc: '简单 AI · 你执黑先手' },
    { id: 'pvp', label: '双人对战', desc: '同机轮流 · 黑棋先手' }
  ];
  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
  const BLACK = 1, WHITE = 2;

  /* ---- 纯函数 ---- */
  function createBoard() {
    return new Array(N * N).fill(0);
  }

  function inBoard(r, c) {
    return r >= 0 && r < N && c >= 0 && c < N;
  }

  // 以 (r,c) 为其中一子，检查 p 方是否形成五连；返回连成的格子数组或 null
  function fiveInRow(board, r, c, p) {
    if (board[r * N + c] !== p) return null;
    for (const [dr, dc] of DIRS) {
      const cells = [[r, c]];
      let rr = r + dr, cc = c + dc;
      while (inBoard(rr, cc) && board[rr * N + cc] === p) { cells.push([rr, cc]); rr += dr; cc += dc; }
      rr = r - dr; cc = c - dc;
      while (inBoard(rr, cc) && board[rr * N + cc] === p) { cells.unshift([rr, cc]); rr -= dr; cc -= dc; }
      if (cells.length >= 5) return cells;
    }
    return null;
  }

  function isFull(board) {
    for (let i = 0; i < board.length; i++) if (!board[i]) return false;
    return true;
  }

  // 候选手：已有棋子周围 2 格内的空位；空棋盘返回天元
  function candidates(board) {
    const seen = new Uint8Array(N * N);
    const out = [];
    let any = false;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (!board[r * N + c]) continue;
        any = true;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const rr = r + dr, cc = c + dc;
            if (!inBoard(rr, cc)) continue;
            const idx = rr * N + cc;
            if (!board[idx] && !seen[idx]) { seen[idx] = 1; out.push(idx); }
          }
        }
      }
    }
    if (!any) return [Math.floor(N / 2) * N + Math.floor(N / 2)];
    return out;
  }

  function patternScore(cnt, open) {
    if (cnt >= 5) return 1000000;
    if (cnt === 4) return open >= 1 ? 60000 : 6000;
    if (cnt === 3) return open === 2 ? 9000 : open === 1 ? 900 : 0;
    if (cnt === 2) return open === 2 ? 600 : open === 1 ? 90 : 0;
    if (cnt === 1) return open === 2 ? 30 : open === 1 ? 6 : 0;
    return 0;
  }

  // 假设 p 落在 (r,c)，评估该点的进攻价值
  function pointScore(board, r, c, p) {
    let total = 0;
    for (const [dr, dc] of DIRS) {
      let cnt = 1, open = 0;
      let rr = r + dr, cc = c + dc;
      while (inBoard(rr, cc) && board[rr * N + cc] === p) { cnt++; rr += dr; cc += dc; }
      if (inBoard(rr, cc) && board[rr * N + cc] === 0) open++;
      rr = r - dr; cc = c - dc;
      while (inBoard(rr, cc) && board[rr * N + cc] === p) { cnt++; rr -= dr; cc -= dc; }
      if (inBoard(rr, cc) && board[rr * N + cc] === 0) open++;
      total += patternScore(cnt, open);
    }
    return total;
  }

  // 简单 AI：进攻价值 + 防守价值，取最高分；同分随机
  function aiMove(board, ai, human, rng) {
    const rnd = rng || Math.random;
    const cands = candidates(board);
    if (!cands.length) return -1;
    let best = -1, bestScore = -Infinity;
    for (const idx of cands) {
      const r = Math.floor(idx / N), c = idx % N;
      const off = pointScore(board, r, c, ai);
      const def = pointScore(board, r, c, human);
      const centerBonus = 10 - (Math.abs(r - 7) + Math.abs(c - 7));
      const score = off * 1.12 + def * 1.0 + centerBonus + rnd() * 0.5;
      if (score > bestScore) { bestScore = score; best = idx; }
    }
    return best;
  }

  Hub.registerGame({
    id: 'gomoku',
    name: '五子棋',
    en: 'GOMOKU',
    color: 'var(--c-gomoku)',
    desc: '15×15 棋盘上轮流落子，先在横、竖或斜方向连成五颗同色棋子的一方获胜。支持简单 AI 人机对战与同机双人对战。',
    levels: LEVELS,
    rules: [
      '棋盘 15×15，黑棋先手，双方轮流在交叉点落子。',
      '任意一方在横、竖或斜方向（含两条对角线）上先连成 5 颗或以上的同色棋子即获胜。',
      '人机对战：你执黑先手，简单 AI 执白。AI 会优先连成自己的五子，也会封堵你的四连和三连。',
      '双人对战：同一台设备上两人轮流点击落子。',
      '「撤销」可回退上一步（人机模式会同时撤回 AI 的应手），「重新开始」开新一局。'
    ],
    icon: '<svg viewBox="0 0 24 24"><path d="M4 4v16m5-16v16m5-16v16m5-16v16M4 4h16M4 9.3h16M4 14.7h16M4 20h16" stroke-width="1.2"/><circle cx="9" cy="9.3" r="2.6" fill="currentColor" stroke="none"/><circle cx="14" cy="14.7" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    algo: { createBoard, fiveInRow, isFull, candidates, pointScore, aiMove, N },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const isAI = level.id === 'ai';
      const HUMAN = BLACK, AI = WHITE;
      const SIZE = 640;
      const PAD = SIZE * 0.055;
      const CELL = (SIZE - PAD * 2) / (N - 1);
      const R = CELL * 0.43;
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'gomoku-wrap');
      const status = H.el('div', 'gomoku-status');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      const canvas = H.el('canvas', 'board-gomoku');
      canvas.width = SIZE; canvas.height = SIZE;
      canvas.setAttribute('aria-label', '五子棋棋盘');
      wrap.appendChild(status);
      wrap.appendChild(canvas);
      const legend = H.el('div', 'gomoku-legend');
      legend.innerHTML = `<span class="stone-dot black"></span> 黑${isAI ? '（你）' : '（先手）'}<span class="stone-dot white"></span> 白${isAI ? '（AI）' : '（后手）'}`;
      wrap.appendChild(legend);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      // 无 canvas 2D 环境（如纯逻辑测试桩）下降级为空绘制实现，落子逻辑照常运行
      const rawCtx = canvas.getContext ? canvas.getContext('2d') : null;
      const noop = () => {};
      const g = rawCtx || new Proxy({}, {
        get(_, key) {
          if (key === 'createRadialGradient') return () => ({ addColorStop: noop });
          return noop;
        }
      });
      let board = createBoard();
      let turn = BLACK;
      let moves = 0, won = false, busy = false, roundId = 0, aiTimer = null;
      let history = [], winLine = null, lastMove = -1;

      function cssVar(name, fallback) {
        const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        return v || fallback;
      }

      function drawStone(x, y, p, isLast, isWin) {
        g.save();
        if (isWin) {
          g.beginPath();
          g.arc(x, y, R + 3.6, 0, Math.PI * 2);
          g.strokeStyle = cssVar('--c-gomoku', '#b197fc');
          g.lineWidth = 3;
          g.stroke();
        }
        const grad = g.createRadialGradient(x - R * 0.35, y - R * 0.35, R * 0.15, x, y, R);
        if (p === BLACK) {
          grad.addColorStop(0, '#5b6373'); grad.addColorStop(0.55, '#242a35'); grad.addColorStop(1, '#090b10');
        } else {
          grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.65, '#f1f4f9'); grad.addColorStop(1, '#c3cad8');
        }
        g.beginPath();
        g.arc(x, y, R, 0, Math.PI * 2);
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = p === BLACK ? 'rgba(0,0,0,.55)' : 'rgba(120,130,150,.55)';
        g.lineWidth = 1;
        g.stroke();
        if (isLast) {
          g.beginPath();
          g.arc(x, y, R * 0.3, 0, Math.PI * 2);
          g.fillStyle = cssVar('--c-gomoku', '#b197fc');
          g.fill();
        }
        g.restore();
      }

      function draw() {
        g.clearRect(0, 0, SIZE, SIZE);
        const lineColor = cssVar('--line-strong', 'rgba(255,255,255,.18)');
        const gridColor = cssVar('--line', 'rgba(255,255,255,.085)');
        g.save();
        // 格线
        g.lineWidth = 1.1;
        g.strokeStyle = gridColor;
        for (let i = 0; i < N; i++) {
          const p = PAD + i * CELL;
          g.beginPath(); g.moveTo(PAD, p); g.lineTo(SIZE - PAD, p); g.stroke();
          g.beginPath(); g.moveTo(p, PAD); g.lineTo(p, SIZE - PAD); g.stroke();
        }
        // 外框加重
        g.strokeStyle = lineColor;
        g.lineWidth = 2.2;
        g.strokeRect(PAD, PAD, SIZE - PAD * 2, SIZE - PAD * 2);
        // 星位
        g.fillStyle = lineColor;
        for (const [r, c] of [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]]) {
          g.beginPath();
          g.arc(PAD + c * CELL, PAD + r * CELL, 3.2, 0, Math.PI * 2);
          g.fill();
        }
        // 棋子和最后一手
        for (let r = 0; r < N; r++) {
          for (let c = 0; c < N; c++) {
            const v = board[r * N + c];
            if (!v) continue;
            const isWin = !!winLine && winLine.some(([wr, wc]) => wr === r && wc === c);
            drawStone(PAD + c * CELL, PAD + r * CELL, v, r * N + c === lastMove, isWin);
          }
        }
        // 获胜连线
        if (winLine && winLine.length >= 2) {
          const [ar, ac] = winLine[0], [br, bc] = winLine[winLine.length - 1];
          g.beginPath();
          g.moveTo(PAD + ac * CELL, PAD + ar * CELL);
          g.lineTo(PAD + bc * CELL, PAD + br * CELL);
          g.strokeStyle = cssVar('--c-gomoku', '#b197fc');
          g.globalAlpha = 0.55;
          g.lineWidth = 4;
          g.stroke();
        }
        g.restore();
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
      }

      function updateStatus() {
        if (won) return;
        if (isAI) {
          status.textContent = busy ? 'AI 思考中…' : '你的回合 · 黑棋';
          status.className = 'gomoku-status' + (busy ? ' think' : '');
        } else {
          status.textContent = `轮到${turn === BLACK ? '黑棋' : '白棋'}落子`;
          status.className = 'gomoku-status';
        }
      }

      function pointFromEvent(e) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width) return null;
        const x = (e.clientX - rect.left) / rect.width * SIZE;
        const y = (e.clientY - rect.top) / rect.height * SIZE;
        const c = Math.round((x - PAD) / CELL);
        const r = Math.round((y - PAD) / CELL);
        if (r < 0 || r >= N || c < 0 || c >= N) return null;
        if (Math.hypot(x - (PAD + c * CELL), y - (PAD + r * CELL)) > CELL * 0.62) return null;
        return { r, c };
      }

      function finish(winner) {
        won = true; busy = false;
        timer.stop();
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        const stats = { time: timer.get(), moves };
        let title, desc, best = false;
        if (winner) {
          const line = winner === BLACK ? '黑棋' : '白棋';
          if (isAI) {
            title = winner === HUMAN ? '你赢了！' : 'AI 获胜';
            desc = winner === HUMAN ? `${moves} 手五子连珠，战胜了 AI。` : 'AI 连成五子，换个思路再来一局！';
          } else {
            title = `${line}五子连珠！`;
            desc = `${moves} 手落定，${line}获胜。`;
          }
          if (winner === HUMAN || !isAI) best = H.store.recordWin('gomoku', level.id, stats);
        } else {
          title = '平局';
          desc = '棋盘下满了，势均力敌。';
        }
        status.textContent = title;
        status.className = 'gomoku-status over';
        draw();
        ctx.onWin({ stats, best, title, desc });
      }

      function place(idx, p) {
        const r = Math.floor(idx / N), c = idx % N;
        board[idx] = p;
        moves++;
        lastMove = idx;
        history.push({ idx, p });
        refreshStats();
        const line = fiveInRow(board, r, c, p);
        if (line) { winLine = line; draw(); finish(p); return true; }
        if (isFull(board)) { draw(); finish(0); return true; }
        return false;
      }

      function onPoint(pt) {
        if (won || busy) return;
        if (isAI && turn !== HUMAN) return;
        const idx = pt.r * N + pt.c;
        if (board[idx]) { H.toast('这个位置已经有棋子了'); return; }
        const ended = place(idx, turn);
        draw();
        if (ended) return;
        turn = turn === BLACK ? WHITE : BLACK;
        updateStatus();
        if (isAI) scheduleAI();
      }

      function scheduleAI() {
        busy = true;
        updateStatus();
        const id = ++roundId;
        aiTimer = setTimeout(() => {
          aiTimer = null;
          if (id !== roundId || won) return;
          const idx = aiMove(board, AI, HUMAN);
          busy = false;
          if (idx < 0) { turn = HUMAN; updateStatus(); return; }
          const ended = place(idx, AI);
          if (!ended) { turn = HUMAN; updateStatus(); draw(); }
        }, 340);
      }

      canvas.addEventListener('click', e => { const pt = pointFromEvent(e); if (pt) onPoint(pt); });
      canvas.addEventListener('contextmenu', e => e.preventDefault());

      function undo() {
        if (won) { H.toast('本局已结束，开始新的一局吧'); return; }
        if (busy) return;
        if (!history.length) { H.toast('还没有落子可以撤销'); return; }
        const rec = history.pop();
        board[rec.idx] = 0;
        moves--;
        if (isAI) {
          if (rec.p === HUMAN) {
            // 刚撤掉的是黑棋：若白棋还没走则只撤黑棋
          } else {
            // 撤掉的是白棋(AI)：再撤掉紧邻的黑棋
            if (history.length) {
              const h = history.pop();
              board[h.idx] = 0;
              moves--;
            }
          }
          turn = HUMAN;
        } else {
          turn = rec.p;
        }
        lastMove = history.length ? history[history.length - 1].idx : -1;
        winLine = null;
        refreshStats();
        updateStatus();
        draw();
      }

      function restart(tipText) {
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        roundId++;
        timer.stop();
        timer.reset();
        board = createBoard();
        turn = BLACK; moves = 0; won = false; busy = false;
        history = []; winLine = null; lastMove = -1;
        refreshStats();
        updateStatus();
        draw();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      const obs = new MutationObserver(() => draw());
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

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
      mk('↶ 撤销', undo);
      mk('🔄 重新开始', () => restart('新的一局开始'), 'primary');
      stage.actions.appendChild(actions);

      restart(null);
      return {
        destroy() {
          timer.stop();
          roundId++;
          if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
          obs.disconnect();
        }
      };
    }
  });
})();
