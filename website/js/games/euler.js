/* ============================================================
   一笔画 EULER PATH — 不重复地一笔走完所有线条
   本质是图论中的欧拉路径：连通图且奇度顶点个数为 0（回路）或 2（路径）
   每局由算法随机生成连通简单图，并保证奇点数为 0 或 2（一定有解）
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  // 经典预置图（作为生成失败时的兜底，也保留供校验参考）；gen 为该难度随机生成参数
  const LEVELS = [
    {
      id: 'easy', label: '入门', name: '三角回环',
      gen: { minV: 3, maxV: 4, minE: 3, maxE: 4, odd: 0, minDegree: 2 },
      points: [[180, 40], [70, 210], [290, 210]],
      edges: [[0, 1], [1, 2], [2, 0]]
    },
    {
      id: 'normal', label: '进阶', name: '小房子',
      gen: { minV: 5, maxV: 6, minE: 6, maxE: 9, odd: 2, minDegree: 2 },
      points: [[60, 230], [60, 110], [180, 110], [180, 230], [120, 30]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [1, 4], [4, 2]]
    },
    {
      id: 'hard', label: '困难', name: '双层窗',
      gen: { minV: 6, maxV: 8, minE: 8, maxE: 12, odd: 2, minDegree: 2 },
      points: [[60, 50], [200, 50], [200, 220], [60, 220], [330, 50], [330, 220]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [1, 4], [4, 5], [5, 2]]
    },
    {
      id: 'expert', label: '挑战', name: '五角星',
      gen: { minV: 8, maxV: 9, minE: 10, maxE: 15, odd: 0, minDegree: 2 },
      points: [[180, 28], [286, 198], [94, 88], [266, 88], [74, 198]],
      edges: [[0, 2], [2, 4], [4, 1], [1, 3], [3, 0]]
    },
    {
      id: 'master', label: '大师', name: '五角星窗',
      gen: { minV: 9, maxV: 10, minE: 12, maxE: 18, odd: 0, minDegree: 2 },
      // 五角星把交叉点也当作顶点后，是 10 个顶点、15 条边、全部偶度的平面图（欧拉回路）
      points: [[180, 35], [279.9, 107.6], [241.7, 224.9], [118.3, 224.9], [80.1, 107.6], [203.6, 107.6], [218.2, 152.4], [180, 180.1], [141.8, 152.4], [156.4, 107.6]],
      edges: [[0, 5], [5, 6], [6, 2], [2, 7], [7, 8], [8, 4], [4, 9], [9, 5], [5, 1], [1, 7], [7, 6], [6, 3], [3, 9], [9, 8], [8, 0]]
    }
  ];

  /* ---- 纯函数 ---- */
  function degreeOf(numVertices, edges) {
    const deg = new Array(numVertices).fill(0);
    for (const [a, b] of edges) { deg[a]++; deg[b]++; }
    return deg;
  }

  function oddVertices(numVertices, edges) {
    const deg = degreeOf(numVertices, edges);
    const out = [];
    for (let i = 0; i < numVertices; i++) if (deg[i] % 2 === 1) out.push(i);
    return out;
  }

  // 忽略孤立点后是否连通（所有有边的顶点互相可达）
  function isConnected(numVertices, edges) {
    const deg = degreeOf(numVertices, edges);
    const adj = new Array(numVertices).fill(0).map(() => []);
    for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
    let startV = -1;
    for (let i = 0; i < numVertices; i++) if (deg[i] > 0) { startV = i; break; }
    if (startV < 0) return true;
    const seen = new Array(numVertices).fill(false);
    const q = [startV]; seen[startV] = true;
    let count = 0;
    while (q.length) {
      const v = q.pop(); count++;
      for (const u of adj[v]) if (!seen[u]) { seen[u] = true; q.push(u); }
    }
    let active = 0;
    for (let i = 0; i < numVertices; i++) if (deg[i] > 0) active++;
    return count === active;
  }

  function hasEulerPath(numVertices, edges) {
    if (!edges.length) return false;
    if (!isConnected(numVertices, edges)) return false;
    const odd = oddVertices(numVertices, edges).length;
    return odd === 0 || odd === 2;
  }

  // 回溯搜索：从 start 出发，不重复走完所有边；返回边序号序列或 null
  function findTrail(numVertices, edges, start) {
    if (!edges.length) return [];
    if (!isConnected(numVertices, edges)) return null;
    const odd = oddVertices(numVertices, edges);
    if (odd.length !== 0 && odd.length !== 2) return null;
    if (start === undefined || start === null) start = odd.length === 2 ? odd[0] : firstActive(numVertices, edges);
    if (odd.length === 2 && start !== odd[0] && start !== odd[1]) return null;
    const used = new Array(edges.length).fill(false);
    const adj = new Array(numVertices).fill(0).map(() => []);
    edges.forEach(([a, b], i) => { adj[a].push(i); adj[b].push(i); });
    const path = [];
    function dfs(v, usedCount) {
      if (usedCount === edges.length) return true;
      for (const ei of adj[v]) {
        if (used[ei]) continue;
        const [a, b] = edges[ei];
        const to = a === v ? b : a;
        used[ei] = true;
        path.push(ei);
        if (dfs(to, usedCount + 1)) return true;
        used[ei] = false;
        path.pop();
      }
      return false;
    }
    return dfs(start, 0) ? path.slice() : null;
  }

  function firstActive(numVertices, edges) {
    const deg = degreeOf(numVertices, edges);
    for (let i = 0; i < numVertices; i++) if (deg[i] > 0) return i;
    return -1;
  }

  // 从某个顶点（或当前顶点）出发，用未使用的边继续走完剩下的部分；返回下一条边序号或 -1
  // 这里直接复用回溯，返回边序号数组；无解返回 null
  function remainingTrail(numVertices, edges, usedMask, current) {
    const rem = [];
    for (let i = 0; i < edges.length; i++) if (!(usedMask & (1 << i))) rem.push(i);
    if (!rem.length) return [];
    const remEdges = rem.map(i => edges[i]);
    const used = new Array(remEdges.length).fill(false);
    const adj = new Array(numVertices).fill(0).map(() => []);
    remEdges.forEach(([a, b], k) => { adj[a].push(k); adj[b].push(k); });
    const deg = degreeOf(numVertices, remEdges);
    const odd = [];
    for (let i = 0; i < numVertices; i++) if (deg[i] % 2 === 1) odd.push(i);
    if (odd.length !== 0 && odd.length !== 2) return null;
    let starts;
    if (current === null || current === undefined) {
      if (odd.length === 2) starts = [odd[0]];
      else starts = [remEdges[0][0]];
    } else {
      if (odd.length === 2 && current !== odd[0] && current !== odd[1]) return null;
      starts = [current];
    }
    const out = [];
    function dfs(v, n) {
      if (n === remEdges.length) return true;
      for (const k of adj[v]) {
        if (used[k]) continue;
        const [a, b] = remEdges[k];
        const to = a === v ? b : a;
        used[k] = true;
        out.push(rem[k]);
        if (dfs(to, n + 1)) return true;
        used[k] = false;
        out.pop();
      }
      return false;
    }
    return dfs(starts[0], 0) ? out.slice() : null;
  }

  /* ============================================================
     随机欧拉图生成器
     1) 在 5×3 点阵中随机挑 V 个互不重叠的顶点（带轻微抖动）
     2) 随机撒生成树保证连通，再补随机边到期望边数
     3) 成对消除奇点：在两个奇点间「若缺边则加边，若已有边且不是桥则删边」，
        每次只翻转这两个端点的度数奇偶性；直到奇点数等于目标（0 或 2）
     4) 校验：连通、边数/度数、奇点数符合，且没有顶点贴在无关线条上
     ============================================================ */
  function makeRng(rng) { return rng || Math.random; }

  function edgeKey(a, b) { return a < b ? a + '-' + b : b + '-' + a; }

  function connectedAll(V, edges) {
    const deg = degreeOf(V, edges);
    for (let i = 0; i < V; i++) if (deg[i] === 0) return false;
    return isConnected(V, edges);
  }

  function pointSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    if (!l2) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function graphGeometryOk(points, edges) {
    for (let ei = 0; ei < edges.length; ei++) {
      const [a, b] = edges[ei];
      const [ax, ay] = points[a], [bx, by] = points[b];
      for (let v = 0; v < points.length; v++) {
        if (v === a || v === b) continue;
        const [px, py] = points[v];
        if (pointSegDist(px, py, ax, ay, bx, by) < 17) return false;
      }
    }
    return true;
  }

  function pickPoints(V, rnd) {
    const cols = 5, rows = 3;
    const slots = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) slots.push([42 + c * 69, 42 + r * 88]);
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    const picked = [];
    for (const [bx, by] of slots) {
      if (picked.length >= V) break;
      const x = bx + (rnd() * 10 - 5), y = by + (rnd() * 10 - 5);
      let ok = true;
      for (const p of picked) if (Math.hypot(p[0] - x, p[1] - y) < 50) { ok = false; break; }
      if (ok) picked.push([Math.round(x), Math.round(y)]);
    }
    return picked.length === V ? picked : null;
  }

  function generateGraph(gen, rng) {
    const rnd = makeRng(rng);
    const cfg = gen || {};
    const minV = cfg.minV || 3, maxV = cfg.maxV || minV;
    const minE = cfg.minE || minV, maxE = cfg.maxE || minE;
    const targetOdd = cfg.odd === 2 ? 2 : 0;
    const minDeg = cfg.minDegree || 1;
    for (let attempt = 0; attempt < 800; attempt++) {
      const V = minV + Math.floor(rnd() * (maxV - minV + 1));
      const maxPossible = V * (V - 1) / 2;
      if (minE > maxPossible) continue;
      const points = pickPoints(V, rnd);
      if (!points) continue;
      const hiE = Math.min(maxE, maxPossible);
      const desired = minE + Math.floor(rnd() * (hiE - minE + 1));
      const edges = [];
      const has = new Set();
      const addEdge = (a, b) => {
        if (a === b) return false;
        const k = edgeKey(a, b);
        if (has.has(k)) return false;
        has.add(k); edges.push([a, b]);
        return true;
      };
      // 随机生成树
      const order = Array.from({ length: V }, (_, i) => i);
      for (let i = V - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      for (let i = 1; i < V; i++) addEdge(order[i], order[Math.floor(rnd() * i)]);
      let guardAdd = 0;
      while (edges.length < desired && guardAdd++ < V * 8) {
        const a = Math.floor(rnd() * V), b = Math.floor(rnd() * V);
        if (a !== b) addEdge(a, b);
      }
      // 调整奇点数量
      let ok = true, guard = 0;
      while (guard++ < V * 4) {
        const odd = oddVertices(V, edges);
        if (odd.length === targetOdd) break;
        if (odd.length < targetOdd) {
          // 全偶 → 制造 2 个奇点：优先加一条缺边，其次删一条非桥边
          let toggled = false;
          for (let t = 0; t < 24 && !toggled; t++) {
            if (rnd() < 0.55) {
              const a = Math.floor(rnd() * V), b = Math.floor(rnd() * V);
              if (a === b || has.has(edgeKey(a, b))) continue;
              if (addEdge(a, b)) toggled = true;
            } else if (edges.length) {
              const ei = Math.floor(rnd() * edges.length);
              const [a, b] = edges[ei];
              const rest = edges.filter((_, i) => i !== ei);
              if (connectedAll(V, rest)) {
                edges.length = 0; for (const e of rest) edges.push(e);
                has.delete(edgeKey(a, b)); toggled = true;
              }
            }
          }
          if (!toggled) { ok = false; break; }
        } else {
          // 奇点过多：任选两个奇点，缺边就加，有边且可删就删（翻转两端奇偶性）
          const shuffled = odd.slice();
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          let fixed = false;
          for (let i = 0; i < shuffled.length && !fixed; i++) {
            for (let j = i + 1; j < shuffled.length && !fixed; j++) {
              const a = shuffled[i], b = shuffled[j], k = edgeKey(a, b);
              if (!has.has(k)) {
                addEdge(a, b); fixed = true;
              } else {
                const rest = edges.filter(([x, y]) => !((x === a && y === b) || (x === b && y === a)));
                if (connectedAll(V, rest)) {
                  edges.length = 0; for (const e of rest) edges.push(e);
                  has.delete(k); fixed = true;
                }
              }
            }
          }
          if (!fixed) { ok = false; break; }
        }
      }
      if (!ok) continue;
      const odd = oddVertices(V, edges);
      if (odd.length !== targetOdd) continue;
      if (edges.length < minE || edges.length > maxE) continue;
      if (!connectedAll(V, edges)) continue;
      const deg = degreeOf(V, edges);
      if (deg.some(d => d < minDeg)) continue;
      if (!graphGeometryOk(points, edges)) continue;
      return { points, edges };
    }
    return null;
  }

  Hub.registerGame({
    id: 'euler',
    name: '一笔画',
    en: 'EULER PATH',
    color: 'var(--c-euler)',
    desc: '笔尖不离开纸面、每条线只走一次，把所有线条一笔画完。背后的原理是图论中的「欧拉路径」：奇度顶点只能有 0 个或 2 个。每局由算法随机生成满足欧拉条件的连通图，保证有解。',
    levels: LEVELS,
    rules: [
      '点击一个顶点开始，之后依次点击相邻的顶点；每两个顶点之间的一条线只能走一次。',
      '必须连续地一笔走完全部线条，线条不能重复，也不能跳过没走的线。',
      '也就是说：只有「连接奇数条线的顶点」（奇点）才适合当起点或终点——0 个奇点可以任意起点并回到起点，2 个奇点必须从一个奇点出发、在另一个奇点结束。',
      '每一局都由算法随机生成一张新的连通图，并保证奇点数恰好为 0 或 2，所以一定有解。',
      '操作：依次点击顶点（或直接点击与当前顶点相连的线）；点错了可以「撤销」上一步。',
      '「提示」会在当前进度下寻找一条能走完剩余线条的路线，并高亮下一步该点的顶点；「🔀 新题」换一张随机图。'
    ],
    icon: '<svg viewBox="0 0 24 24"><circle cx="5" cy="18" r="2.2"/><circle cx="12" cy="5" r="2.2"/><circle cx="19" cy="18" r="2.2"/><circle cx="12" cy="13" r="2.2"/><path d="M6.5 16.2 10.5 6.8m3 0 4 9.2M14 14.7l3.5 2M10 14.7l-3.5 2M7 18h10"/></svg>',
    algo: { degreeOf, oddVertices, isConnected, hasEulerPath, findTrail, remainingTrail, generateGraph, LEVELS },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));
      const SVG_NS = 'http://www.w3.org/2000/svg';

      function svgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
        return el;
      }

      function presetOf(lv) { return { points: lv.points.map(p => p.slice()), edges: lv.edges.map(e => e.slice()) }; }

      const wrap = H.el('div', 'euler-wrap');
      const svg = svgEl('svg', { viewBox: '0 0 360 260', class: 'board-euler', role: 'group', 'aria-label': '一笔画图形' });
      wrap.appendChild(svg);
      const tip = H.el('div', 'euler-tip');
      wrap.appendChild(tip);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      let points = [], E = [], V = 0;
      let edgeLayer = null, hitLayer = null, vertexLayer = null;
      let edgeEls = [], hitEls = [], vertexEls = [];

      let current = null;        // 当前笔尖所在顶点；null 表示还没起笔
      let startV = null;
      let usedMask = 0;
      let usedCount = 0;
      let history = [];          // [{edge, from, to}]
      let won = false;
      let hintEdge = -1, hintVertex = -1;
      let shakeTimer = null;

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('progress', `${usedCount}/${E.length}`);
        ctx.setStat('moves', String(history.length));
      }

      function degreeNow(i) {
        let d = 0;
        for (let k = 0; k < E.length; k++) if (!(usedMask & (1 << k)) && (E[k][0] === i || E[k][1] === i)) d++;
        return d;
      }

      function updateTip() {
        const odd = oddVertices(V, E);
        tip.textContent = odd.length === 2
          ? `奇点：${odd.map(i => String.fromCharCode(65 + i)).join('、')}（必须从一个奇点起笔，另一个收笔）`
          : '没有奇点：可以从任意顶点起笔，最后会回到起点';
      }

      function render() {
        for (let i = 0; i < E.length; i++) {
          const used = !!(usedMask & (1 << i));
          edgeEls[i].classList.toggle('used', used);
          edgeEls[i].classList.toggle('hint', i === hintEdge);
          hitEls[i].classList.toggle('used', used);
        }
        for (let i = 0; i < V; i++) {
          const el = vertexEls[i];
          el.classList.toggle('current', current === i);
          el.classList.toggle('start', startV === i && current !== i);
          el.classList.toggle('odd', degreeNow(i) % 2 === 1);
          el.classList.toggle('done', degreeNow(i) === 0);
          el.classList.toggle('hint', i === hintVertex);
        }
        svg.classList.toggle('completed', won);
      }

      function findEdgeBetween(a, b) {
        for (let i = 0; i < E.length; i++) {
          const [x, y] = E[i];
          if ((x === a && y === b) || (x === b && y === a)) return i;
        }
        return -1;
      }

      function nudgeVertex(v) {
        const el = vertexEls[v];
        if (!el) return;
        el.classList.remove('shake');
        void el.getBoundingClientRect();
        el.classList.add('shake');
        if (shakeTimer) clearTimeout(shakeTimer);
        shakeTimer = setTimeout(() => {
          shakeTimer = null;
          for (const ve of vertexEls) ve.classList.remove('shake');
        }, 340);
      }

      function onVertex(v) {
        if (won) return;
        if (current === null) {
          // 起笔：不强制，但若图有 2 个奇点且点到了偶点，提示可能走不通
          current = v; startV = v; hintEdge = -1; hintVertex = -1;
          render();
          refreshStats();
          return;
        }
        if (v === current) {
          H.toast('请点击另一个相邻的顶点继续画');
          return;
        }
        const ei = findEdgeBetween(current, v);
        if (ei < 0) {
          nudgeVertex(v);
          H.toast('这两个顶点之间没有线，只能沿着线走到相邻顶点');
          return;
        }
        if (usedMask & (1 << ei)) {
          nudgeVertex(v);
          H.toast('这条线已经走过了，每条线只能走一次');
          return;
        }
        walk(ei);
      }

      // 点击某条线：从当前顶点沿这条边走到另一端
      function onEdge(ei) {
        if (won) return;
        if (current === null) {
          // 还没起笔：从这条边任一端开始并走这条边
          const [a, b] = E[ei];
          current = a; startV = a;
          walk(ei);
          return;
        }
        if (usedMask & (1 << ei)) return;
        const [a, b] = E[ei];
        if (a === current) walk(ei);
        else if (b === current) walk(ei);
        else {
          const other = a === current || b === current ? -1 : a;
          nudgeVertex(other);
          H.toast('这条线不连着当前笔尖，先走到它的端点再继续');
        }
      }

      function walk(ei) {
        const [a, b] = E[ei];
        const to = a === current ? b : a;
        history.push({ edge: ei, from: current, to });
        usedMask |= (1 << ei);
        usedCount++;
        current = to;
        hintEdge = -1; hintVertex = -1;
        render();
        refreshStats();
        if (usedCount === E.length) win();
      }

      function undo() {
        if (won || !history.length) { H.toast('还没有走过任何线，或已经完成'); return; }
        const rec = history.pop();
        usedMask &= ~(1 << rec.edge);
        usedCount--;
        current = rec.from;
        if (!history.length) { current = null; startV = null; } // 退回到起笔之前
        hintEdge = -1; hintVertex = -1;
        render();
        refreshStats();
      }

      function showHint() {
        if (won) return;
        if (usedCount === E.length) { H.toast('已经走完所有线条啦'); return; }
        const rest = remainingTrail(V, E, usedMask, current);
        if (!rest || !rest.length) {
          H.toast(current === null ? '这个局面暂时无解' : '当前走到这里已经走不通了，撤销一步再试试');
          return;
        }
        const ei = rest[0];
        const [a, b] = E[ei];
        if (current === null) {
          const odd = oddVertices(V, E);
          const start = odd.length === 2 ? odd[0] : a;
          hintVertex = start;
          hintEdge = -1;
          for (const cand of rest) {
            const [x, y] = E[cand];
            if (x === start || y === start) { hintEdge = cand; break; }
          }
          H.toast(`提示：从 ${String.fromCharCode(65 + start)} 点起笔`);
        } else {
          const to = a === current ? b : a;
          hintEdge = ei; hintVertex = to;
          H.toast(`提示：从 ${String.fromCharCode(65 + current)} 连到 ${String.fromCharCode(65 + to)}`);
        }
        render();
      }

      function win() {
        won = true;
        timer.stop();
        hintEdge = -1; hintVertex = -1;
        render();
        refreshStats();
        const stats = { time: timer.get(), moves: history.length };
        const best = H.store.recordWin('euler', level.id, stats);
        ctx.onWin({ stats, best, title: '一笔画完成！', desc: `「${level.label}」随机图 ${V} 个顶点、${E.length} 条线一笔走完，没有重复。` });
      }

      function resetState() {
        if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = null; }
        current = null; startV = null; usedMask = 0; usedCount = 0; history = []; won = false;
        hintEdge = -1; hintVertex = -1;
      }

      function buildBoard() {
        // 重建 SVG 子层与顶点/边/热区元素
        while (svg.children.length) svg.children[0].remove();
        edgeLayer = svgEl('g', { class: 'eu-edges' });
        hitLayer = svgEl('g', { class: 'eu-hits' });
        vertexLayer = svgEl('g', { class: 'eu-vertices' });
        svg.appendChild(edgeLayer);
        svg.appendChild(hitLayer);
        svg.appendChild(vertexLayer);

        edgeEls = E.map(([a, b], i) => {
          const [x1, y1] = points[a], [x2, y2] = points[b];
          const line = svgEl('line', { x1, y1, x2, y2, class: 'eu-edge', 'data-edge': String(i) });
          edgeLayer.appendChild(line);
          return line;
        });
        hitEls = E.map(([a, b], i) => {
          const [x1, y1] = points[a], [x2, y2] = points[b];
          const line = svgEl('line', { x1, y1, x2, y2, class: 'eu-hit', 'data-edge': String(i) });
          line.addEventListener('click', () => onEdge(i));
          hitLayer.appendChild(line);
          return line;
        });
        vertexEls = points.map(([x, y], i) => {
          const g = svgEl('g', { class: 'eu-vertex', 'data-v': String(i), tabindex: '0', role: 'button' });
          const halo = svgEl('circle', { cx: x, cy: y, r: 22, class: 'eu-halo' });
          const dot = svgEl('circle', { cx: x, cy: y, r: 11, class: 'eu-dot' });
          const label = svgEl('text', { x: x, y: y + 4.5, class: 'eu-label', 'text-anchor': 'middle' });
          label.textContent = String.fromCharCode(65 + i);
          g.appendChild(halo); g.appendChild(dot); g.appendChild(label);
          g.addEventListener('click', () => onVertex(i));
          g.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onVertex(i); }
          });
          vertexLayer.appendChild(g);
          return g;
        });
      }

      function loadGraph(graph, tipText) {
        points = graph.points;
        E = graph.edges;
        V = points.length;
        buildBoard();
        resetState();
        updateTip();
        refreshStats();
        render();
        timer.stop();
        timer.reset();
        timer.start();
        if (tipText) H.toast(tipText);
      }

      function newGraph(tipText) {
        const g = generateGraph(level.gen) || presetOf(level);
        loadGraph(g, tipText);
      }

      function resetBoard(tipText) {
        resetState();
        timer.stop();
        timer.reset();
        render();
        refreshStats();
        timer.start();
        if (tipText) H.toast(tipText);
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
      mk('↶ 撤销', undo);
      mk('💡 提示', showHint, 'primary');
      mk('🔄 重来', () => resetBoard('已重新开始'));
      mk('🔀 新题', () => newGraph('已生成新的一笔画图'));
      stage.actions.appendChild(actions);

      loadGraph(generateGraph(level.gen) || presetOf(level), null);
      return {
        destroy() {
          timer.stop();
          if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = null; }
        }
      };
    }
  });
})();
