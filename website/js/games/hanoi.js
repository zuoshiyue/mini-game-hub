/* ============================================================
   汉诺塔 TOWER OF HANOI — 三根柱子，把所有圆盘从 A 移到 C
   每次只能移动一个圆盘，且大盘不能压在小盘上
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const LEVELS = [
    { id: 'easy',   label: '入门', discs: 3 },
    { id: 'normal', label: '进阶', discs: 4 },
    { id: 'hard',   label: '挑战', discs: 5 },
    { id: 'expert', label: '大师', discs: 6 }
  ];
  const PEG_NAMES = ['A', 'B', 'C'];
  const TARGET = 2;

  /* ---- 纯函数 ---- */
  function optimalMoves(n) {
    return Math.pow(2, n) - 1;
  }

  // pegs: [[底..顶], [..], [..]]，数组末尾为顶部；盘用 1..n 表示，数字越大盘越大
  function initState(n) {
    const a = [];
    for (let d = n; d >= 1; d--) a.push(d);
    return [a, [], []];
  }

  function isSolved(state, n) {
    return state[TARGET].length === n;
  }

  function legalMove(state, from, to) {
    if (from === to) return false;
    if (from < 0 || from > 2 || to < 0 || to > 2) return false;
    const src = state[from], dst = state[to];
    if (!src.length) return false;
    const disk = src[src.length - 1];
    if (dst.length && dst[dst.length - 1] < disk) return false;
    return true;
  }

  // 返回新状态数组（不修改原状态），非法返回 null
  function applyMove(state, from, to) {
    if (!legalMove(state, from, to)) return null;
    const next = state.map(p => p.slice());
    next[to].push(next[from].pop());
    return next;
  }

  function diskPositions(state, n) {
    const pos = new Array(n + 1).fill(0);
    for (let p = 0; p < 3; p++) for (const d of state[p]) pos[d] = p;
    return pos;
  }

  // 从任意合法局面出发，求到「全部移到 C」的最少步数走法；返回 [[from,to],...]
  // 递归思路：要让第 k 大的盘从 cur 去 target，先把 1..k-1 全挪到辅助柱 aux，再把 k 挪过去，再把 1..k-1 挪到 target。
  function plan(state, n, target) {
    const tgt = target === undefined ? TARGET : target;
    const pos = diskPositions(state, n);
    function rec(k, to) {
      if (k <= 0) return [];
      if (pos[k] === to) return rec(k - 1, to);
      const cur = pos[k];
      const aux = 3 - cur - to;
      const first = rec(k - 1, aux);
      // 执行 first 之后，1..k-1 都会在 aux 上
      for (let d = 1; d < k; d++) pos[d] = aux;
      pos[k] = to;
      const rest = rec(k - 1, to);
      return first.concat([[cur, to]], rest);
    }
    return rec(n, tgt);
  }

  Hub.registerGame({
    id: 'hanoi',
    name: '汉诺塔',
    en: 'TOWER OF HANOI',
    color: 'var(--c-hanoi)',
    desc: '三根柱子，把所有圆盘从 A 柱搬到 C 柱。每次只能移动最上面的一个圆盘，且大盘不能压在小盘上。试试用最少步数完成！',
    levels: LEVELS,
    rules: [
      '三根柱子从左到右是 A、B、C，所有圆盘开始时按「大的在下、小的在上」叠在 A 柱。',
      '每次只能移动一根柱子最上面的一个圆盘，把它放到另一根柱子的顶部。',
      '任何时刻大盘都不能压在小盘上面；目标是把全部圆盘按原顺序搬到 C 柱。',
      '操作：点击一根柱子拿起它顶部的圆盘，再点击另一根柱子放下；桌面端也可按 1/2/3 或 A/B/C 键。',
      'n 个圆盘的最少步数是 2ⁿ − 1（3 盘 7 步、4 盘 15 步、5 盘 31 步、6 盘 63 步）。「提示」会给出一条最短走法的下一步。'
    ],
    icon: '<svg viewBox="0 0 24 24"><path d="M4 20h16M7 20V7m5 13V7m5 13V7"/><rect x="5" y="17" width="4" height="2" rx="1"/><rect x="4.5" y="14" width="5" height="2" rx="1"/><rect x="14" y="17" width="4" height="2" rx="1"/><rect x="13.5" y="14" width="5" height="2" rx="1"/><rect x="13" y="17" width="6" height="2" rx="1" opacity=".4"/></svg>',
    algo: { optimalMoves, initState, isSolved, legalMove, applyMove, plan, diskPositions },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const n = level.discs;
      const OPT = optimalMoves(n);
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'hanoi-wrap');
      const board = H.el('div', 'board-hanoi');
      const bars = H.el('div', 'hanoi-bars');
      const pegs = [];
      for (let p = 0; p < 3; p++) {
        const peg = H.el('button', 'hanoi-peg');
        peg.type = 'button';
        peg.dataset.peg = String(p);
        peg.setAttribute('aria-label', `柱子 ${PEG_NAMES[p]}`);
        const stack = H.el('div', 'hanoi-stack');
        peg.appendChild(stack);
        const label = H.el('span', 'hanoi-label', PEG_NAMES[p]);
        label.setAttribute('aria-hidden', 'true');
        peg.appendChild(label);
        peg.addEventListener('click', () => onPeg(p));
        board.appendChild(peg);
        pegs.push({ root: peg, stack });
      }
      board.appendChild(bars);
      wrap.appendChild(board);
      const tip = H.el('div', 'hanoi-tip');
      tip.textContent = `把 ${n} 个圆盘全部移到 C 柱 · 最少 ${OPT} 步`;
      wrap.appendChild(tip);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let state = initState(n);
      let history = [], moves = 0, selected = -1, hint = null, won = false, round = 0;
      let shakeTimer = null;

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        ctx.setStat('optimal', String(OPT));
      }

      function render() {
        for (let p = 0; p < 3; p++) {
          const { root, stack } = pegs[p];
          stack.innerHTML = '';
          const disks = state[p];
          for (let i = 0; i < disks.length; i++) {
            const d = disks[i];
            const el = H.el('div', 'hanoi-disk d-' + d);
            el.style.setProperty('--w', String(34 + (d / n) * 58) + '%');
            el.textContent = String(d);
            const isTop = i === disks.length - 1;
            el.classList.toggle('top', isTop);
            el.classList.toggle('picked', selected === p && isTop);
            if (hint && ((hint[0] === p && isTop) || hint[1] === p && !hint[0] === undefined)) { /* noop */ }
            stack.appendChild(el);
          }
          root.classList.toggle('selected', selected === p);
          root.classList.toggle('hint-from', !!hint && hint[0] === p);
          root.classList.toggle('hint-to', !!hint && hint[1] === p);
          root.setAttribute('aria-label', `柱子 ${PEG_NAMES[p]}，有 ${disks.length} 个圆盘` + (selected === p ? '，已拿起顶部圆盘' : ''));
        }
      }

      function nudgePeg(p) {
        const el = pegs[p].root;
        el.classList.remove('shake');
        void el.offsetWidth;
        el.classList.add('shake');
        if (shakeTimer) clearTimeout(shakeTimer);
        shakeTimer = setTimeout(() => { shakeTimer = null; el.classList.remove('shake'); }, 320);
      }

      function onPeg(p) {
        if (won) return;
        if (selected < 0) {
          if (!state[p].length) { nudgePeg(p); H.toast('这根柱子上没有圆盘'); return; }
          selected = p;
          hint = null;
          render();
          return;
        }
        if (selected === p) { selected = -1; render(); return; }
        const from = selected;
        if (!legalMove(state, from, p)) {
          nudgePeg(p);
          const disk = state[from][state[from].length - 1];
          const topTo = state[p][state[p].length - 1];
          selected = -1;
          hint = null;
          render();
          H.toast(topTo && topTo < disk ? '大盘不能压在小盘上面' : '不能这样移动');
          return;
        }
        const next = applyMove(state, from, p);
        history.push({ state: state.map(x => x.slice()), from, to: p });
        state = next;
        moves++;
        selected = -1;
        hint = null;
        refreshStats();
        render();
        if (isSolved(state, n)) win();
      }

      function undo() {
        if (won || !history.length) { H.toast('没有可撤销的操作'); return; }
        const rec = history.pop();
        state = rec.state;
        moves = history.length;
        selected = -1; hint = null;
        refreshStats();
        render();
      }

      function showHint() {
        if (won) return;
        const p = plan(state, n);
        if (!p.length) { H.toast('已经全部搬到 C 柱啦'); return; }
        hint = p[0];
        selected = -1;
        render();
        const disk = state[hint[0]][state[hint[0]].length - 1];
        H.toast(`提示：把 ${disk} 号圆盘从 ${PEG_NAMES[hint[0]]} 移到 ${PEG_NAMES[hint[1]]}（还需 ${p.length} 步）`);
      }

      function win() {
        won = true;
        timer.stop();
        selected = -1; hint = null;
        render();
        refreshStats();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('hanoi', level.id, stats);
        const perfect = moves === OPT ? '正好是最少步数，完美！' : `最少需要 ${OPT} 步，再试试能不能更少？`;
        ctx.onWin({ stats, best, title: '汉诺塔完成！', desc: `${n} 个圆盘共 ${moves} 步完成。${perfect}` });
      }

      function resetBoard(tipText) {
        round++;
        if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = null; }
        timer.stop();
        timer.reset();
        state = initState(n);
        history = []; moves = 0; selected = -1; hint = null; won = false;
        refreshStats();
        render();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      function onKey(e) {
        if (H.modalOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = String(e.key).toLowerCase();
        let p = -1;
        if (k === '1' || k === 'a') p = 0;
        else if (k === '2' || k === 'b') p = 1;
        else if (k === '3' || k === 'c') p = 2;
        if (p < 0) return;
        e.preventDefault();
        onPeg(p);
      }
      document.addEventListener('keydown', onKey);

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
      mk('💡 提示', showHint, 'primary');
      mk('🔄 重来', () => resetBoard('已重新开始'));
      stage.actions.appendChild(actions);

      resetBoard(null);
      return {
        destroy() {
          timer.stop();
          if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = null; }
          document.removeEventListener('keydown', onKey);
        }
      };
    }
  });
})();
