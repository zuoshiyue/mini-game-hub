/* ============================================================
   井字棋 TIC-TAC-TOE — 3×3 棋盘，三连即胜
   两种模式：人机对战（简单 AI） / 双人对战（同机轮流）
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'ai',  label: '人机对战', desc: '简单 AI · 你执 X 先手' },
    { id: 'pvp', label: '双人对战', desc: '同机轮流 · X 先手' }
  ];
  const LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  /* ---- 纯函数：1 = X，2 = O，0 = 空 ---- */
  function createBoard() {
    return new Array(9).fill(0);
  }

  function winner(board) {
    for (const line of LINES) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { player: board[a], line: line.slice(), draw: false };
      }
    }
    if (board.every(v => v !== 0)) return { player: 0, line: null, draw: true };
    return null;
  }

  function available(board) {
    const out = [];
    for (let i = 0; i < 9; i++) if (!board[i]) out.push(i);
    return out;
  }

  // 找 p 方下在哪个空格能立刻三连；没有返回 -1
  function findWinningMove(board, p) {
    for (const line of LINES) {
      let mine = 0, empty = -1, bad = false;
      for (const i of line) {
        if (board[i] === p) mine++;
        else if (board[i] === 0) empty = i;
        else { bad = true; break; }
      }
      if (!bad && mine === 2 && empty >= 0) return empty;
    }
    return -1;
  }

  // 简单 AI：能赢就赢 → 挡住对手 → 偏好中心/角 → 随机
  function aiMove(board, ai, human, rng) {
    const rnd = rng || Math.random;
    const empties = available(board);
    if (!empties.length) return -1;
    const win = findWinningMove(board, ai);
    if (win >= 0) return win;
    const block = findWinningMove(board, human);
    if (block >= 0) return block;
    if (board[4] === 0 && rnd() < 0.75) return 4;
    const corners = [0, 2, 6, 8].filter(i => board[i] === 0);
    if (corners.length && rnd() < 0.7) return corners[Math.floor(rnd() * corners.length)];
    return empties[Math.floor(rnd() * empties.length)];
  }

  Hub.registerGame({
    id: 'tictactoe',
    name: '井字棋',
    en: 'TIC-TAC-TOE',
    color: 'var(--c-tictactoe)',
    desc: '3×3 棋盘轮流落子，先把三颗棋子连成横、竖或斜线的一方获胜。支持简单 AI 人机对战与同机双人对战。',
    levels: LEVELS,
    rules: [
      '棋盘 3×3，X 先手，双方轮流在空格落子。',
      '任意一方先把三颗棋子连成一条横线、竖线或斜线就获胜。',
      '若 9 格全部下满仍没有人三连，则为平局。',
      '人机对战：你执 X 先手，AI 执 O；简单 AI 会抓机会连成三子、也会封堵你的两连，但并非不可战胜。',
      '双人对战：同一台设备上两人轮流点击落子，界面会提示当前轮到哪一方。'
    ],
    icon: '<svg viewBox="0 0 24 24"><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/><path d="M4.2 4.2l3 3m0-3-3 3" stroke-width="1.8"/><circle cx="18" cy="18" r="1.9" stroke-width="1.8"/></svg>',
    algo: { createBoard, winner, available, findWinningMove, aiMove, LINES },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const isAI = level.id === 'ai';
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'ttt-wrap');
      const status = H.el('div', 'ttt-status');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      const boardEl = H.el('div', 'board-ttt');
      boardEl.setAttribute('role', 'group');
      boardEl.setAttribute('aria-label', '井字棋棋盘');
      wrap.appendChild(status);
      wrap.appendChild(boardEl);
      const hint = H.el('div', 'ttt-hint', isAI ? '你执 X，点击任意空格落子' : 'X 与 O 轮流落子，同一方连成三子获胜');
      wrap.appendChild(hint);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let board = createBoard();
      // 人机：玩家 X(1) 先手；双人：X=1 与 O=2 轮流
      const HUMAN = 1, AI = 2;
      let turn = 1, moves = 0, won = false, busy = false, plusRound = 0, aiTimer = null;
      const cells = [];

      for (let i = 0; i < 9; i++) {
        const b = H.el('button', 'ttt-cell');
        b.type = 'button';
        b.dataset.i = String(i);
        b.addEventListener('click', () => onCell(i));
        boardEl.appendChild(b);
        cells.push(b);
      }

      function markOf(p) { return p === 1 ? 'X' : p === 2 ? 'O' : ''; }

      function render(winInfo) {
        for (let i = 0; i < 9; i++) {
          const el = cells[i], v = board[i];
          el.textContent = markOf(v);
          el.classList.toggle('x', v === 1);
          el.classList.toggle('o', v === 2);
          el.classList.toggle('win', !!winInfo && !!winInfo.line && winInfo.line.includes(i));
          el.disabled = won || v !== 0;
          el.setAttribute('aria-label', `第 ${Math.floor(i / 3) + 1} 行第 ${i % 3 + 1} 列，${v ? markOf(v) : '空'}`);
        }
        boardEl.classList.toggle('over', won);
      }

      function updateStatus() {
        if (won) return;
        if (isAI) {
          status.textContent = busy ? 'AI 思考中…' : '你的回合 · 你执 X';
          status.className = 'ttt-status' + (busy ? ' think' : '');
        } else {
          status.textContent = `轮到 ${markOf(turn)} 落子`;
          status.className = 'ttt-status';
        }
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
      }

      function place(i, p) {
        board[i] = p;
        moves++;
        refreshStats();
      }

      function finish(result) {
        won = true; busy = false;
        timer.stop();
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        render(result);
        let title, desc, best = false, stats = null;
        if (result && !result.draw) {
          const w = result.player;
          if (isAI) {
            title = w === HUMAN ? '你赢了！' : 'AI 获胜';
            desc = w === HUMAN ? `${moves} 步连成三子，战胜了简单 AI。` : '差一点！再来一局试试别的走法。';
          } else {
            title = `${markOf(w)} 获胜！`;
            desc = `${moves} 步连成三子。`;
          }
          stats = { time: timer.get(), moves };
          if (w === HUMAN || !isAI) best = H.store.recordWin('tictactoe', level.id, stats);
          status.textContent = title;
        } else {
          title = '平局！';
          desc = '棋盘下满了，势均力敌。';
          stats = { time: timer.get(), moves };
          status.textContent = title;
        }
        status.className = 'ttt-status over';
        ctx.onWin({ stats, best, title, desc });
      }

      function afterMove(p) {
        const res = winner(board);
        render(res);
        if (res) { finish(res); return true; }
        turn = p === 1 ? 2 : 1;
        return false;
      }

      function onCell(i) {
        if (won || busy || board[i] !== 0) return;
        if (isAI && turn !== HUMAN) return;
        place(i, turn);
        const ended = afterMove(turn);
        if (ended) return;
        updateStatus();
        if (isAI) scheduleAI();
      }

      function scheduleAI() {
        if (won || !isAI) return;
        busy = true;
        updateStatus();
        render();
        const id = ++plusRound;
        aiTimer = setTimeout(() => {
          aiTimer = null;
          if (id !== plusRound || won) return;
          const idx = aiMove(board, AI, HUMAN);
          busy = false;
          if (idx < 0) return;
          place(idx, AI);
          const ended = afterMove(AI);
          if (!ended) updateStatus();
        }, 420);
      }

      function resetGame(tipText) {
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        plusRound++;
        timer.stop();
        timer.reset();
        board = createBoard();
        turn = 1; moves = 0; won = false; busy = false;
        render(null);
        refreshStats();
        updateStatus();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      stage.actions.innerHTML = '';
      const actions = H.el('div', '');
      actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';
      const b = H.el('button', 'action-btn primary', '🔄 重新开始');
      b.type = 'button';
      b.addEventListener('click', () => resetGame('新的一局开始'));
      actions.appendChild(b);
      stage.actions.appendChild(actions);

      resetGame(null);
      return {
        destroy() {
          timer.stop();
          plusRound++;
          if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        }
      };
    }
  });
})();
