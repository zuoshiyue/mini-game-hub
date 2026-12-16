/* ============================================================
   华容道 KLOTSKI — 4×5 棋盘，把 2×2 的曹操移到最下方正中
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  const W = 4, HGT = 5;
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const NAMES_V = ['张飞', '赵云', '马超', '黄忠'];
  const DIR_TEXT = { '-1,0': '上', '1,0': '下', '0,-1': '左', '0,1': '右' };
  const DIR_CLASS = { '-1,0': 'hd-up', '1,0': 'hd-down', '0,-1': 'hd-left', '0,1': 'hd-right' };

  const LEVELS = [
    { id: 'easy',   label: '入门', name: '初露锋芒', rows: ['VSVV', 'VSVV', 'VCC.', 'VCC.', 'HHSS'], optimal: 24,  minOptimal: 10, maxOptimal: 34 },
    { id: 'normal', label: '进阶', name: '齐头并进', rows: ['VVVV', 'VVVV', 'CCSS', 'CCSS', '..HH'], optimal: 46,  minOptimal: 35, maxOptimal: 58 },
    { id: 'hard',   label: '困难', name: '层层设防', rows: ['S.S.', 'VVCC', 'VVCC', 'VVSS', 'VVHH'], optimal: 70,  minOptimal: 59, maxOptimal: 90 },
    { id: 'expert', label: '高手', name: '横刀立马', rows: ['VCCV', 'VCCV', 'VHHV', 'VSSV', 'S..S'], optimal: 116, minOptimal: 91, maxOptimal: 132 }
  ];

  /* ---- 布局解析：C=曹操 2×2，V=竖将 1×2，H=横将 2×1，S=卒 1×1，.=空 ---- */
  function parseLayout(rows) {
    if (!Array.isArray(rows) || rows.length !== HGT) throw new Error('Klotski: bad layout');
    const seen = new Uint8Array(W * HGT);
    const pieces = [];
    let vCount = 0;
    for (let r = 0; r < HGT; r++) {
      if (String(rows[r]).length !== W) throw new Error('Klotski: bad layout row');
      for (let c = 0; c < W; c++) {
        const i = r * W + c;
        const ch = rows[r][c];
        if (ch === '.' || seen[i]) continue;
        let w = 1, h = 1;
        if (ch === 'C') { w = 2; h = 2; }
        else if (ch === 'H') { w = 2; h = 1; }
        else if (ch === 'V') { h = 2; }
        else if (ch !== 'S') throw new Error('Klotski: unknown piece ' + ch);
        for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr >= HGT || cc >= W || rows[rr][cc] !== ch) throw new Error('Klotski: bad piece ' + ch);
          if (seen[rr * W + cc]) throw new Error('Klotski: overlap');
          seen[rr * W + cc] = 1;
        }
        let name, kind, vIndex = -1;
        if (ch === 'C') { name = '曹操'; kind = 'cao'; }
        else if (ch === 'H') { name = '关羽'; kind = 'h'; }
        else if (ch === 'V') { vIndex = vCount; name = NAMES_V[vCount % NAMES_V.length]; vCount++; kind = 'v'; }
        else { name = '卒'; kind = 's'; }
        pieces.push({ id: pieces.length, ch, kind, name, r, c, w, h, vIndex });
      }
    }
    return pieces;
  }

  /* ---- 纯函数：局面编码 / 合法移动 / 目标判定 ---- */
  function encode(pieces) {
    const g = new Array(W * HGT).fill('.');
    for (const p of pieces) for (let dr = 0; dr < p.h; dr++) for (let dc = 0; dc < p.w; dc++) {
      g[(p.r + dr) * W + p.c + dc] = p.ch;
    }
    return g.join('');
  }

  function canMove(pieces, piece, dr, dc) {
    if (!piece) return false;
    const occ = new Uint8Array(W * HGT);
    for (const p of pieces) {
      if (p === piece || p.id === piece.id) continue;
      for (let a = 0; a < p.h; a++) for (let b = 0; b < p.w; b++) occ[(p.r + a) * W + p.c + b] = 1;
    }
    const nr = piece.r + dr, nc = piece.c + dc;
    if (nr < 0 || nc < 0 || nr + piece.h > HGT || nc + piece.w > W) return false;
    for (let a = 0; a < piece.h; a++) for (let b = 0; b < piece.w; b++) {
      if (occ[(nr + a) * W + nc + b]) return false;
    }
    return true;
  }

  function isGoal(pieces) {
    const c = pieces.find(p => p.ch === 'C');
    return !!c && c.r === 3 && c.c === 1;
  }

  function piecesFromState(s) {
    const seen = new Uint8Array(W * HGT);
    const out = [];
    for (let i = 0; i < W * HGT; i++) {
      if (s[i] === '.' || seen[i]) continue;
      const ch = s[i], r = (i / W) | 0, c = i % W;
      let w = 1, h = 1;
      if (ch === 'C') { w = 2; h = 2; }
      else if (ch === 'H') { w = 2; }
      else if (ch === 'V') { h = 2; }
      for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) seen[(r + dr) * W + c + dc] = 1;
      out.push({ ch, r, c, w, h });
    }
    return out;
  }

  /* ---- 求解器：BFS 求从当前局面到「曹操到达出口」的最少单格移动序列 ----
     返回 [{ r, c, dr, dc }, ...]（r,c 为移动前方块左上角），无解返回 null。 */
  function solveRows(rows) {
    const start = Array.isArray(rows) ? rows.join('') : String(rows);
    if (start.length !== W * HGT) return null;
    const goal = (s) => s[13] === 'C' && s[14] === 'C' && s[17] === 'C' && s[18] === 'C';
    if (goal(start)) return [];
    const prev = new Map();
    prev.set(start, null);
    let frontier = [start];
    while (frontier.length) {
      const next = [];
      for (const cur of frontier) {
        const ps = piecesFromState(cur);
        for (const p of ps) {
          for (const [dr, dc] of DIRS) {
            const nr = p.r + dr, nc = p.c + dc;
            if (nr < 0 || nc < 0 || nr + p.h > HGT || nc + p.w > W) continue;
            let ok = true;
            for (let a = 0; a < p.h && ok; a++) for (let b = 0; b < p.w; b++) {
              const rr = nr + a, cc = nc + b;
              const ch = cur[rr * W + cc];
              if (ch !== '.' && !(rr >= p.r && rr < p.r + p.h && cc >= p.c && cc < p.c + p.w)) { ok = false; break; }
            }
            if (!ok) continue;
            const arr = cur.split('');
            for (let a = 0; a < p.h; a++) for (let b = 0; b < p.w; b++) arr[(p.r + a) * W + p.c + b] = '.';
            for (let a = 0; a < p.h; a++) for (let b = 0; b < p.w; b++) arr[(nr + a) * W + nc + b] = p.ch;
            const ns = arr.join('');
            if (prev.has(ns)) continue;
            prev.set(ns, { from: cur, r: p.r, c: p.c, dr, dc });
            if (goal(ns)) {
              const path = [];
              let k = ns, step = prev.get(k);
              while (step) { path.unshift({ r: step.r, c: step.c, dr: step.dr, dc: step.dc }); k = step.from; step = prev.get(k); }
              return path;
            }
            next.push(ns);
          }
        }
      }
      frontier = next;
    }
    return null;
  }

  /* ============================================================
     随机可解布局生成器
     华容道所有方块都只能滑入空格，移动可逆 —— 因此从「已解目标局面」
     做一次全状态 BFS，记录每个可达布局的最少单格步数；按难度步数区间
     随机抽取一个布局，天然保证可解，且给出真实最优步数。
     ============================================================ */
  /* 枚举全部「胜利态」：曹操占第 4、5 行的中间两列（索引 13,14,17,18），
     其余 4 竖将、1 横将、4 卒、2 空格的任意合法摆法都算通关。 */
  function goalStates() {
    const WID = W, HEI = HGT;
    const occ = new Uint8Array(WID * HEI);
    for (const i of [13, 14, 17, 18]) occ[i] = 1;
    const free = [];
    for (let i = 0; i < WID * HEI; i++) if (!occ[i]) free.push(i);
    const vPairs = [];
    for (let r = 0; r < HEI - 1; r++) for (let c = 0; c < WID; c++) {
      if (!occ[r * WID + c] && !occ[(r + 1) * WID + c]) vPairs.push([r * WID + c, (r + 1) * WID + c]);
    }
    const hPairs = [];
    for (let r = 0; r < HEI; r++) for (let c = 0; c < WID - 1; c++) {
      if (!occ[r * WID + c] && !occ[r * WID + c + 1]) hPairs.push([r * WID + c, r * WID + c + 1]);
    }
    const base = new Array(WID * HEI).fill('.');
    for (const i of [13, 14, 17, 18]) base[i] = 'C';
    const out = new Set();
    // 选 4 组互不重叠的竖将（占 8 格），再选 1 组不重叠的横将（2 格），剩下 6 格里选 2 个为空、其余为卒
    function recV(start, chosen, used) {
      if (chosen.length === 4) {
        for (const h of hPairs) {
          if (used.has(h[0]) || used.has(h[1])) continue;
          const b2 = new Set(used); b2.add(h[0]); b2.add(h[1]);
          const rem = [];
          for (const i of free) if (!b2.has(i)) rem.push(i);
          if (rem.length !== 6) continue;
          for (let a = 0; a < rem.length; a++) for (let b = a + 1; b < rem.length; b++) {
            const arr = base.slice();
            for (const v of chosen) { arr[v[0]] = 'V'; arr[v[1]] = 'V'; }
            arr[h[0]] = 'H'; arr[h[1]] = 'H';
            for (const i of rem) arr[i] = (i === rem[a] || i === rem[b]) ? '.' : 'S';
            out.add(arr.join(''));
          }
        }
        return;
      }
      for (let i = start; i < vPairs.length; i++) {
        const v = vPairs[i];
        if (used.has(v[0]) || used.has(v[1])) continue;
        used.add(v[0]); used.add(v[1]); chosen.push(v);
        recV(i + 1, chosen, used);
        chosen.pop(); used.delete(v[0]); used.delete(v[1]);
      }
    }
    recV(0, [], new Set());
    return Array.from(out);
  }

  function neighborsOf(s) {
    const out = [];
    const ps = piecesFromState(s);
    for (const p of ps) {
      for (const [dr, dc] of DIRS) {
        const nr = p.r + dr, nc = p.c + dc;
        if (nr < 0 || nc < 0 || nr + p.h > HGT || nc + p.w > W) continue;
        let ok = true;
        for (let a = 0; a < p.h && ok; a++) for (let b = 0; b < p.w; b++) {
          const rr = nr + a, cc = nc + b;
          const ch = s[rr * W + cc];
          if (ch !== '.' && !(rr >= p.r && rr < p.r + p.h && cc >= p.c && cc < p.c + p.w)) { ok = false; break; }
        }
        if (!ok) continue;
        const arr = s.split('');
        for (let a = 0; a < p.h; a++) for (let b = 0; b < p.w; b++) arr[(p.r + a) * W + p.c + b] = '.';
        for (let a = 0; a < p.h; a++) for (let b = 0; b < p.w; b++) arr[(nr + a) * W + nc + b] = p.ch;
        out.push(arr.join(''));
      }
    }
    return out;
  }

  let bucketCache = null;

  function buildBuckets() {
    if (bucketCache) return bucketCache;
    // 多源 BFS：从全部胜利态同时出发，距离 = 到达任意胜利态的最少单格步数
    const seen = new Set();
    let frontier = [];
    for (const g of goalStates()) { seen.add(g); frontier.push(g); }
    const buckets = [frontier.slice()];
    let d = 0;
    while (frontier.length) {
      const next = [];
      for (const s of frontier) {
        for (const ns of neighborsOf(s)) {
          if (seen.has(ns)) continue;
          seen.add(ns);
          next.push(ns);
        }
      }
      if (!next.length) break;
      d++;
      buckets[d] = next;
      frontier = next;
    }
    bucketCache = { buckets, maxDist: d };
    return bucketCache;
  }

  // 在难度的最少步数区间内随机抽一个布局：rows 为 5 行 4 列字符串，optimal 为最少单格移动步数
  function generateLayout(level, rng) {
    const rnd = rng || Math.random;
    const { buckets, maxDist } = buildBuckets();
    const lv = level || {};
    let lo = Math.max(1, lv.minOptimal || 1);
    let hi = Math.min(maxDist, lv.maxOptimal || maxDist);
    if (lo > hi) lo = hi;
    let d = lo + Math.floor(rnd() * (hi - lo + 1));
    if (!buckets[d]) {
      let found = -1;
      for (let k = d + 1; k <= hi; k++) if (buckets[k]) { found = k; break; }
      if (found < 0) for (let k = d - 1; k >= lo; k--) if (buckets[k]) { found = k; break; }
      if (found < 0) for (let k = hi; k >= 1; k--) if (buckets[k]) { found = k; break; }
      d = found;
    }
    const bucket = buckets[d];
    const s = bucket[Math.floor(rnd() * bucket.length)];
    return {
      rows: [s.slice(0, 4), s.slice(4, 8), s.slice(8, 12), s.slice(12, 16), s.slice(16, 20)],
      optimal: d,
      name: '随机布局'
    };
  }

  Hub.registerGame({
    id: 'klotski',
    name: '华容道',
    en: 'KLOTSKI',
    color: 'var(--c-klotski)',
    desc: '移动方块给曹操让路，把 2×2 的曹操挪到棋盘最下方正中。每局由算法从全状态 BFS 中按难度步数区间随机抽取一个保证可解的布局，并给出真实最少步数；也可以随时点「新布局」换一局。',
    levels: LEVELS,
    rules: [
      '棋盘 4 列 5 行，红色 2×2 方块是曹操；目标是把曹操移到最下方正中（第 4、5 行的中间两列）。',
      '点击一个方块选中它；再点空格、按方向键 / WASD，或在棋盘上朝该方向滑动，方块就会移动一格。',
      '方块只能移到空位，不能跨越或重叠：竖将占 1×2 格，横将占 2×1 格，卒只占一格。',
      '每一局都由算法从「已解局面」的 BFS 距离表中按难度区间抽取，保证可解；「🎲 新布局」换一个同难度的随机布局。',
      '「提示」会用 BFS 求出当前局面的最优走法并高亮方块与方向；「撤销」回退一步；「重来」恢复当前布局。',
      '用越少的步数、越短的时间把曹操送到出口，成绩越好。'
    ],
    icon: '<svg viewBox="0 0 24 24"><rect x="8.5" y="2" width="7" height="7" rx="1.4"/><rect x="2" y="2" width="4.5" height="8.5" rx="1.2"/><rect x="17.5" y="2" width="4.5" height="8.5" rx="1.2"/><rect x="8.5" y="10.5" width="7" height="3.6" rx="1.2"/><rect x="2" y="12.5" width="4.5" height="8" rx="1.2"/><rect x="8.5" y="15.5" width="3.4" height="6.5" rx="1.2"/><rect x="13.6" y="15.5" width="3.4" height="6.5" rx="1.2"/><rect x="17.5" y="12.5" width="4.5" height="8" rx="1.2"/></svg>',
    algo: { parseLayout, encode, canMove, isGoal, solve: solveRows, generateLayout, buildBuckets },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      const wrap = H.el('div', 'klotski-wrap');
      const board = H.el('div', 'board-klotski');
      const caption = H.el('div', 'klotski-caption');
      let current = generateLayout(level);
      caption.textContent = '布局 · ' + current.name + ' · 最少 ' + current.optimal + ' 步';
      wrap.appendChild(board);
      wrap.appendChild(caption);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      // 百分比布局：4 列 5 行（宽高比 4:5），不依赖测量宽度
      const PAD = 2.4, GAP = 1.4;
      const CELL_W = (100 - PAD * 2 - GAP * (W - 1)) / W;
      const CELL_H = CELL_W * (W / HGT);
      const GAP_H = GAP * (W / HGT);
      const PAD_H = PAD * (W / HGT);
      function rect(r, c, w, h) {
        return {
          left: PAD + c * (CELL_W + GAP),
          top: PAD_H + r * (CELL_H + GAP_H),
          width: w * CELL_W + (w - 1) * GAP,
          height: h * CELL_H + (h - 1) * GAP_H
        };
      }

      // 背景格子
      const slots = [];
      for (let r = 0; r < HGT; r++) for (let c = 0; c < W; c++) {
        const slot = H.el('div', 'klotski-slot');
        const rc = rect(r, c, 1, 1);
        slot.style.left = rc.left + '%'; slot.style.top = rc.top + '%';
        slot.style.width = rc.width + '%'; slot.style.height = rc.height + '%';
        slot.addEventListener('click', () => onSlotClick(r, c));
        board.appendChild(slot);
        slots.push(slot);
      }

      let blocks = [], els = [];
      let selected = -1, history = [], moves = 0, won = false, hint = null;
      let shakeTimer = null;

      function buildBlocks() {
        els.forEach(el => el.remove());
        els = blocks.map(p => {
          let cls = 'klotski-block k-' + p.kind;
          if (p.kind === 'v') cls += ' kv-' + (p.vIndex % 4);
          const b = H.el('button', cls);
          b.type = 'button';
          b.textContent = p.name;
          b.addEventListener('click', () => select(p.id));
          b.addEventListener('contextmenu', e => e.preventDefault());
          board.appendChild(b);
          return b;
        });
      }

      function render() {
        for (let i = 0; i < blocks.length; i++) {
          const p = blocks[i], el = els[i];
          if (!el) continue;
          const rc = rect(p.r, p.c, p.w, p.h);
          el.style.left = rc.left + '%'; el.style.top = rc.top + '%';
          el.style.width = rc.width + '%'; el.style.height = rc.height + '%';
          el.dataset.r = String(p.r); el.dataset.c = String(p.c);
          el.classList.toggle('selected', selected === p.id);
          el.setAttribute('aria-pressed', selected === p.id ? 'true' : 'false');
          el.classList.toggle('hint-from', !!hint && hint.id === p.id);
          el.classList.remove('hd-up', 'hd-down', 'hd-left', 'hd-right');
          if (hint && hint.id === p.id) el.classList.add(DIR_CLASS[hint.dr + ',' + hint.dc]);
          const selTxt = selected === p.id ? '，已选中' : '';
          el.setAttribute('aria-label', `${p.name}，第 ${p.r + 1} 行第 ${p.c + 1} 列，占 ${p.w}×${p.h} 格${selTxt}`);
        }
        // 高亮提示目标格（只标即将新进入的格子）
        const target = new Set();
        if (hint) {
          const p = blocks.find(b => b.id === hint.id);
          if (p) {
            for (let a = 0; a < p.h; a++) for (let b = 0; b < p.w; b++) {
              const rr = p.r + hint.dr + a, cc = p.c + hint.dc + b;
              const inSelf = rr >= p.r && rr < p.r + p.h && cc >= p.c && cc < p.c + p.w;
              if (!inSelf && rr >= 0 && rr < HGT && cc >= 0 && cc < W) target.add(rr * W + cc);
            }
          }
        }
        for (let i = 0; i < slots.length; i++) slots[i].classList.toggle('hint-target', target.has(i));
      }

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        ctx.setStat('optimal', String(current.optimal));
      }

      function clearHint() { hint = null; }

      function select(id) {
        if (won || selected === id) return;
        selected = id;
        clearHint();
        render();
      }

      function nudge(p) {
        const el = els[p.id];
        if (!el) return;
        el.classList.remove('shake');
        void el.offsetWidth;
        el.classList.add('shake');
        if (shakeTimer) clearTimeout(shakeTimer);
        shakeTimer = setTimeout(() => {
          shakeTimer = null;
          if (els[p.id]) els[p.id].classList.remove('shake');
        }, 320);
      }

      function tryMove(id, dr, dc) {
        if (won) return false;
        const p = blocks.find(b => b.id === id);
        if (!p || !canMove(blocks, p, dr, dc)) { if (p) nudge(p); return false; }
        history.push({ id: p.id, r: p.r, c: p.c });
        p.r += dr; p.c += dc;
        moves = history.length;
        clearHint();
        refreshStats();
        render();
        if (isGoal(blocks)) { win(); return true; }
        return true;
      }

      function onSlotClick(r, c) {
        if (won) return;
        if (selected < 0) { H.toast('先点选一个方块，再点空格或按方向键移动'); return; }
        const p = blocks[selected];
        const pcr = p.r + (p.h - 1) / 2, pcc = p.c + (p.w - 1) / 2;
        const drRaw = r - pcr, dcRaw = c - pcc;
        let dr = 0, dc = 0;
        if (Math.abs(drRaw) > Math.abs(dcRaw)) dr = drRaw > 0 ? 1 : -1;
        else if (Math.abs(dcRaw) > 0) dc = dcRaw > 0 ? 1 : -1;
        else return;
        tryMove(p.id, dr, dc);
      }

      function undo() {
        if (won || !history.length) { H.toast('没有可撤销的操作'); return; }
        const rec = history.pop();
        const p = blocks.find(b => b.id === rec.id);
        if (p) { p.r = rec.r; p.c = rec.c; }
        moves = history.length;
        clearHint();
        refreshStats();
        render();
      }

      function hintText() {
        if (!hint) return '';
        const p = blocks.find(b => b.id === hint.id);
        if (!p) return '';
        return '提示：把「' + p.name + '」向' + DIR_TEXT[hint.dr + ',' + hint.dc] + '移动';
      }

      function showHint() {
        if (won) return;
        if (hint) { H.toast(hintText()); return; }
        const path = solveRows(encode(blocks));
        if (!path) { H.toast('这个局面暂时无解，试试撤销或重来'); return; }
        if (!path.length) { H.toast('曹操已经到达出口啦'); return; }
        const mv = path[0];
        const p = blocks.find(b => b.r === mv.r && b.c === mv.c);
        if (!p) return;
        hint = { id: p.id, dr: mv.dr, dc: mv.dc };
        selected = p.id;
        render();
        H.toast(hintText());
      }

      function win() {
        won = true;
        timer.stop();
        clearHint();
        selected = -1;
        refreshStats();
        render();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('klotski', level.id, stats);
        ctx.onWin({ stats, best, title: '曹操脱险！', desc: `${current.name}（${level.label}）布局完成，共 ${moves} 步，最少 ${current.optimal} 步。` });
      }

      function resetBoard(tip) {
        if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = null; }
        timer.stop();
        timer.reset();
        blocks = parseLayout(current.rows);
        els.forEach(el => el.remove());
        selected = -1; history = []; moves = 0; won = false; hint = null;
        caption.textContent = '布局 · ' + current.name + ' · 最少 ' + current.optimal + ' 步';
        board.dataset.layout = current.rows.join('/');
        board.dataset.optimal = String(current.optimal);
        buildBlocks();
        refreshStats();
        render();
        timer.start();
        if (tip) H.toast(tip);
      }

      /* ---- 键盘：方向键 / WASD 移动选中的方块 ---- */
      function onKey(e) {
        if (H.modalOpen()) return;
        const map = {
          ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
          w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1]
        };
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        const dir = map[k];
        if (!dir) return;
        e.preventDefault();
        if (won) return;
        if (selected < 0) { H.toast('先点选一个方块，再按方向键移动'); return; }
        tryMove(selected, dir[0], dir[1]);
      }
      document.addEventListener('keydown', onKey);

      /* ---- 触摸滑动 ---- */
      let tsx = 0, tsy = 0, touching = false;
      board.addEventListener('touchstart', e => {
        touching = true; tsx = e.touches[0].clientX; tsy = e.touches[0].clientY;
      }, { passive: true });
      board.addEventListener('touchend', e => {
        if (!touching) return;
        touching = false;
        if (won) return;
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - tsx, dy = t.clientY - tsy;
        if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
        if (selected < 0) { H.toast('先点选一个方块，再滑动移动'); return; }
        if (Math.abs(dx) > Math.abs(dy)) tryMove(selected, 0, dx > 0 ? 1 : -1);
        else tryMove(selected, dy > 0 ? 1 : -1, 0);
      }, { passive: true });

      /* ---- 操作按钮 ---- */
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
      mk('🔄 重来', () => resetBoard('已恢复当前布局'));
      mk('🎲 新布局', () => {
        current = generateLayout(level);
        resetBoard('已生成新的随机布局');
      });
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
