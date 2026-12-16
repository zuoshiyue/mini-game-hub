/* ============================================================
   七巧板 TANGRAM — 拖动 7 块板拼出目标轮廓
   小三角形直角边为 1 个单位：大三角 ×2（面积 2）、中三角（1）、
   小三角 ×2（0.5）、正方形（1）、平行四边形（1），总面积 8。
   内置 14 个经典造型，并支持算法随机拼装：把 7 块板沿边拼成连通且互不重叠的新剪影，
   天然保证存在解；每局换造型都会生成新的随机目标。
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;

  /* ---- 板块定义（局部坐标，1 = 小三角形直角边） ---- */
  const PIECES = {
    L: { pts: [[0, 0], [2, 0], [0, 2]], name: '大三角形' },
    M: { pts: [[0, 0], [1, 1], [0, 2]], name: '中三角形' },
    S: { pts: [[0, 0], [1, 0], [0, 1]], name: '小三角形' },
    Q: { pts: [[0, 0], [1, 0], [1, 1], [0, 1]], name: '正方形' },
    P: { pts: [[0, 0], [1, 0], [2, 1], [1, 1]], name: '平行四边形' }
  };
  const PIECE_ORDER = ['L', 'L', 'M', 'S', 'S', 'Q', 'P'];

  /* ---- 14 个造型题库：outline 为目标轮廓，pieces 为一组解 ---- */
  const SHAPES = [
    {"name":"正方形","outline":[[2,0],[4,2],[2,4],[0,2]],"pieces":[{"type":"Q","pts":[[1,1],[2,1],[2,2],[1,2]]},{"type":"L","pts":[[2,2],[4,2],[2,4]]},{"type":"L","pts":[[2,2],[2,4],[0,2]]},{"type":"P","pts":[[2,1],[3,1],[4,2],[3,2]]},{"type":"M","pts":[[1,1],[2,0],[3,1]]},{"type":"S","pts":[[1,2],[0,2],[1,1]]},{"type":"S","pts":[[2,2],[2,1],[3,2]]}]},
    {"name":"大三角形","outline":[[0,0],[4,0],[0,4]],"pieces":[{"type":"Q","pts":[[0,0],[1,0],[1,1],[0,1]]},{"type":"L","pts":[[2,0],[4,0],[2,2]]},{"type":"L","pts":[[0,2],[2,2],[0,4]]},{"type":"M","pts":[[2,2],[1,1],[2,0]]},{"type":"P","pts":[[0,1],[1,1],[2,2],[1,2]]},{"type":"S","pts":[[1,0],[2,0],[1,1]]},{"type":"S","pts":[[0,2],[0,1],[1,2]]}]},
    {"name":"长方形","outline":[[0,0],[4,0],[4,2],[0,2]],"pieces":[{"type":"Q","pts":[[0,0],[1,0],[1,1],[0,1]]},{"type":"L","pts":[[2,0],[4,0],[2,2]]},{"type":"L","pts":[[4,2],[2,2],[4,0]]},{"type":"M","pts":[[2,2],[1,1],[2,0]]},{"type":"P","pts":[[0,1],[1,1],[2,2],[1,2]]},{"type":"S","pts":[[1,0],[2,0],[1,1]]},{"type":"S","pts":[[0,2],[0,1],[1,2]]}]},
    {"name":"平行四边形","outline":[[0,0],[4,0],[6,2],[2,2]],"pieces":[{"type":"Q","pts":[[1,0],[2,0],[2,1],[1,1]]},{"type":"L","pts":[[4,2],[2,2],[4,0]]},{"type":"L","pts":[[4,2],[4,0],[6,2]]},{"type":"P","pts":[[4,0],[3,0],[2,1],[3,1]]},{"type":"M","pts":[[3,1],[2,2],[1,1]]},{"type":"S","pts":[[2,0],[3,0],[2,1]]},{"type":"S","pts":[[1,0],[1,1],[0,0]]}]},
    {"name":"梯形","outline":[[0,0],[6,0],[4,2],[2,2]],"pieces":[{"type":"Q","pts":[[1,0],[2,0],[2,1],[1,1]]},{"type":"L","pts":[[4,0],[6,0],[4,2]]},{"type":"L","pts":[[4,2],[2,2],[4,0]]},{"type":"P","pts":[[4,0],[3,0],[2,1],[3,1]]},{"type":"M","pts":[[3,1],[2,2],[1,1]]},{"type":"S","pts":[[2,0],[3,0],[2,1]]},{"type":"S","pts":[[1,0],[1,1],[0,0]]}]},
    {"name":"T 字","outline":[[0,0],[4,0],[4,1],[3,1],[3,3],[1,3],[1,1],[0,1]],"pieces":[{"type":"Q","pts":[[0,0],[1,0],[1,1],[0,1]]},{"type":"L","pts":[[1,0],[3,0],[1,2]]},{"type":"L","pts":[[3,3],[1,3],[3,1]]},{"type":"M","pts":[[2,1],[3,0],[4,1]]},{"type":"P","pts":[[2,1],[2,2],[1,3],[1,2]]},{"type":"S","pts":[[2,1],[3,1],[2,2]]},{"type":"S","pts":[[4,0],[4,1],[3,0]]}]},
    {"name":"小房子","outline":[[2,0],[4,2],[4,3],[0,3],[0,2]],"pieces":[{"type":"Q","pts":[[0,2],[1,2],[1,3],[0,3]]},{"type":"L","pts":[[1,1],[3,1],[1,3]]},{"type":"L","pts":[[3,3],[1,3],[3,1]]},{"type":"P","pts":[[4,3],[4,2],[3,1],[3,2]]},{"type":"M","pts":[[1,1],[2,0],[3,1]]},{"type":"S","pts":[[1,2],[0,2],[1,1]]},{"type":"S","pts":[[3,3],[3,2],[4,3]]}]},
    {"name":"箭头","outline":[[2,0],[4,2],[3,2],[3,4],[1,4],[1,2],[0,2]],"pieces":[{"type":"Q","pts":[[1,1],[2,1],[2,2],[1,2]]},{"type":"L","pts":[[1,2],[3,2],[1,4]]},{"type":"L","pts":[[3,4],[1,4],[3,2]]},{"type":"P","pts":[[2,1],[3,1],[4,2],[3,2]]},{"type":"M","pts":[[1,1],[2,0],[3,1]]},{"type":"S","pts":[[1,2],[0,2],[1,1]]},{"type":"S","pts":[[2,2],[2,1],[3,2]]}]},
    {"name":"火箭","outline":[[2,0],[3,1],[3,3],[4,4],[3,4],[1,4],[0,4],[1,3],[1,1]],"pieces":[{"type":"Q","pts":[[1,1],[2,1],[2,2],[1,2]]},{"type":"L","pts":[[2,4],[0,4],[2,2]]},{"type":"L","pts":[[2,4],[2,2],[4,4]]},{"type":"P","pts":[[3,3],[3,2],[2,1],[2,2]]},{"type":"M","pts":[[1,1],[2,0],[3,1]]},{"type":"S","pts":[[1,2],[2,2],[1,3]]},{"type":"S","pts":[[3,1],[3,2],[2,1]]}]},
    {"name":"松树","outline":[[2,0],[4,2],[3,2],[3,4],[1,4],[1,2],[0,2]],"pieces":[{"type":"Q","pts":[[1,1],[2,1],[2,2],[1,2]]},{"type":"L","pts":[[1,2],[3,2],[1,4]]},{"type":"L","pts":[[3,4],[1,4],[3,2]]},{"type":"P","pts":[[2,1],[3,1],[4,2],[3,2]]},{"type":"M","pts":[[1,1],[2,0],[3,1]]},{"type":"S","pts":[[1,2],[0,2],[1,1]]},{"type":"S","pts":[[2,2],[2,1],[3,2]]}]},
    {"name":"帆船","outline":[[2,2],[4,4],[4,5],[0,5],[0,4]],"pieces":[{"type":"Q","pts":[[0,4],[1,4],[1,5],[0,5]]},{"type":"L","pts":[[1,3],[3,3],[1,5]]},{"type":"L","pts":[[3,5],[1,5],[3,3]]},{"type":"P","pts":[[4,5],[4,4],[3,3],[3,4]]},{"type":"M","pts":[[1,3],[2,2],[3,3]]},{"type":"S","pts":[[1,4],[0,4],[1,3]]},{"type":"S","pts":[[3,5],[3,4],[4,5]]}]},
    {"name":"台阶","outline":[[0,0],[3,0],[3,2],[2,2],[2,3],[0,3]],"pieces":[{"type":"Q","pts":[[0,0],[1,0],[1,1],[0,1]]},{"type":"L","pts":[[1,0],[3,0],[1,2]]},{"type":"L","pts":[[3,2],[1,2],[3,0]]},{"type":"M","pts":[[0,1],[1,2],[0,3]]},{"type":"P","pts":[[2,2],[1,2],[0,3],[1,3]]},{"type":"S","pts":[[1,1],[1,2],[0,1]]},{"type":"S","pts":[[2,3],[1,3],[2,2]]}]},
    {"name":"旗帜","outline":[[0,0],[3,0],[3,2],[1,2],[1,4],[0,4]],"pieces":[{"type":"Q","pts":[[0,0],[1,0],[1,1],[0,1]]},{"type":"L","pts":[[1,0],[3,0],[1,2]]},{"type":"L","pts":[[3,2],[1,2],[3,0]]},{"type":"M","pts":[[0,1],[1,2],[0,3]]},{"type":"P","pts":[[1,2],[1,3],[0,4],[0,3]]},{"type":"S","pts":[[1,1],[1,2],[0,1]]},{"type":"S","pts":[[1,4],[0,4],[1,3]]}]},
    {"name":"小船","outline":[[0,2],[2,0],[2,4],[4,2],[4,4],[0,4]],"pieces":[{"type":"Q","pts":[[1,1],[2,1],[2,2],[1,2]]},{"type":"L","pts":[[4,4],[2,4],[4,2]]},{"type":"L","pts":[[0,4],[0,2],[2,4]]},{"type":"P","pts":[[2,4],[2,3],[1,2],[1,3]]},{"type":"M","pts":[[1,3],[0,2],[1,1]]},{"type":"S","pts":[[2,2],[2,3],[1,2]]},{"type":"S","pts":[[2,1],[1,1],[2,0]]}]}
  ];

  /* ---- 关卡：按随机拼装时的尺寸上限区分难度 ---- */
  const LEVELS = [
    { id: 'easy',   label: '入门', maxW: 4, maxH: 4 },
    { id: 'normal', label: '进阶', maxW: 5, maxH: 5 },
    { id: 'hard',   label: '挑战', maxW: 6, maxH: 6 }
  ];

  /* ---- 几何纯函数 ---- */
  function centroid(pts) {
    let x = 0, y = 0;
    for (const p of pts) { x += p[0]; y += p[1]; }
    return [x / pts.length, y / pts.length];
  }

  // 板块 type 旋转 k×90°（顺时针，y 向下坐标系）并可选左右翻转后的顶点（相对质心）
  function transformedRel(type, k, f) {
    const c = centroid(PIECES[type].pts);
    let rel = PIECES[type].pts.map(([x, y]) => [x - c[0], y - c[1]]);
    if (f) rel = rel.map(([x, y]) => [-x, y]);
    for (let i = 0; i < k; i++) rel = rel.map(([x, y]) => [-y, x]);
    return rel;
  }

  // 多边形相对质心顶点的规范化指纹（坐标都是 1/3 的倍数，×6 后为整数）
  function relKey(rel) {
    return rel.map(([x, y]) => Math.round(x * 6) + ',' + Math.round(y * 6)).sort().join(';');
  }

  function slotsOf(shape) {
    return shape.pieces.map(pc => {
      const c = centroid(pc.pts);
      const rel = pc.pts.map(([x, y]) => [x - c[0], y - c[1]]);
      return { type: pc.type, pts: pc.pts, cx: c[0], cy: c[1], relKey: relKey(rel) };
    });
  }

  function bbox(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
  }

  // 给定形状，返回拼块相对某个槽位的朝向指纹表：{ type: [relKey...] }
  function orientationKeys(type) {
    const out = [];
    for (let f = 0; f < 2; f++) for (let k = 0; k < 4; k++) out.push(relKey(transformedRel(type, k, f)));
    return Array.from(new Set(out));
  }

  /* ============================================================
     随机剪影生成器
     从一块板出发，逐块沿「等长边」贴合到已有拼块簇上：
     - 只会产生边与边完全贴合的拼法，保证连通、无内部重叠
     - 每块使用合法的旋转/翻转（k×90°、f 镜像），坐标保持整数
     - 生成后得到 7 块板的精确摆法，因此目标剪影天然存在解
     ============================================================ */
  function makeRng(rng) { return rng || Math.random; }

  function transformedPts(type, k, f) {
    let pts = PIECES[type].pts.map(([x, y]) => [x, y]);
    if (f) pts = pts.map(([x, y]) => [-x, y]);
    for (let i = 0; i < k; i++) pts = pts.map(([x, y]) => [-y, x]);
    return pts;
  }

  function ptsBBox(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
  }

  // 两个凸多边形是否有正面积的内部重叠（贴边不算重叠）
  function interiorOverlap(p1, p2) {
    for (const poly of [p1, p2]) {
      for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
        const nx = y2 - y1, ny = x1 - x2;
        if (!nx && !ny) continue;
        let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
        for (const [x, y] of p1) { const v = x * nx + y * ny; if (v < aMin) aMin = v; if (v > aMax) aMax = v; }
        for (const [x, y] of p2) { const v = x * nx + y * ny; if (v < bMin) bMin = v; if (v > bMax) bMax = v; }
        if (aMax <= bMin + 1e-9 || bMax <= aMin + 1e-9) return false;
      }
    }
    return true;
  }

  function ptsKey(pts) { return pts.map(([x, y]) => x + ',' + y).sort().join(';'); }

  function shapeBounds(shape) {
    if (shape && shape.outline && shape.outline.length) return bbox(shape.outline);
    const all = [];
    if (shape && shape.pieces) for (const pc of shape.pieces) for (const pt of pc.pts) all.push(pt);
    return bbox(all);
  }

  // 生成目标剪影的 SVG path：经典造型用精确外轮廓，随机拼装造型用 7 块板拼成的并集路径
  function shapePathD(shape) {
    const loops = shape && shape.outline && shape.outline.length
      ? [shape.outline]
      : (shape && shape.pieces ? shape.pieces.map(pc => pc.pts) : []);
    return loops.map(loop => 'M' + loop.map(([x, y]) => `${x},${y}`).join(' L') + ' Z').join(' ');
  }

  function generateShape(level, rng) {
    const rnd = makeRng(rng);
    const maxW = (level && level.maxW) || 6, maxH = (level && level.maxH) || 6;
    for (let attempt = 0; attempt < 40; attempt++) {
      const placed = [];
      // 第一块随机朝向
      const firstType = PIECE_ORDER[0];
      const f0 = rnd() < 0.5 ? 1 : 0, k0 = Math.floor(rnd() * 4);
      placed.push({ type: firstType, k: k0, f: f0, pts: transformedPts(firstType, k0, f0) });
      let ok = true;
      for (let i = 1; i < PIECE_ORDER.length; i++) {
        const type = PIECE_ORDER[i];
        const candidates = [];
        const seen = new Set();
        for (let f = 0; f < 2; f++) for (let k = 0; k < 4; k++) {
          const base = transformedPts(type, k, f);
          for (let e = 0; e < base.length; e++) {
            const c = base[e], d = base[(e + 1) % base.length];
            const vx = d[0] - c[0], vy = d[1] - c[1];
            const l2 = vx * vx + vy * vy;
            for (const pl of placed) {
              const pp = pl.pts;
              for (let pe = 0; pe < pp.length; pe++) {
                const a = pp[pe], b = pp[(pe + 1) % pp.length];
                const ux = b[0] - a[0], uy = b[1] - a[1];
                if (ux * ux + uy * uy !== l2) continue;
                let tx, ty;
                if (vx === ux && vy === uy) { tx = a[0] - c[0]; ty = a[1] - c[1]; }
                else if (vx === -ux && vy === -uy) { tx = b[0] - c[0]; ty = b[1] - c[1]; }
                else continue;
                const pts = base.map(([x, y]) => [x + tx, y + ty]);
                const key = ptsKey(pts);
                if (seen.has(key)) continue;
                seen.add(key);
                // 尺寸上限预筛
                const allPts = placed.map(p => p.pts).concat([pts]).flat();
                const bb = ptsBBox(allPts);
                if (bb.w > maxW || bb.h > maxH) continue;
                let bad = false;
                for (const p of placed) if (interiorOverlap(pts, p.pts)) { bad = true; break; }
                if (bad) continue;
                candidates.push({ type, k, f, pts, area: bb.w * bb.h });
              }
            }
          }
        }
        if (!candidates.length) { ok = false; break; }
        // 优先选择更紧凑的摆法，同时保留随机性让剪影多样
        candidates.sort((a, b) => a.area - b.area);
        const top = Math.max(1, Math.ceil(candidates.length * 0.45));
        placed.push(candidates[Math.floor(rnd() * top)]);
      }
      if (!ok) continue;
      const allPts = placed.flatMap(p => p.pts);
      const bb = ptsBBox(allPts);
      const pieces = placed.map(p => ({
        type: p.type,
        pts: p.pts.map(([x, y]) => [x - bb.minX, y - bb.minY])
      }));
      // 校验 7 块齐全、互不重叠（内部校验，保证生成结果有效）
      const totalArea = pieces.reduce((sum, pc) => {
        let a = 0;
        const pts = pc.pts;
        for (let j = 0; j < pts.length; j++) {
          const [x1, y1] = pts[j], [x2, y2] = pts[(j + 1) % pts.length];
          a += x1 * y2 - x2 * y1;
        }
        return sum + Math.abs(a) / 2;
      }, 0);
      if (pieces.length !== 7 || Math.abs(totalArea - 8) > 1e-9) continue;
      let overlap = false;
      for (let i = 0; i < pieces.length && !overlap; i++) for (let j = i + 1; j < pieces.length; j++) {
        if (interiorOverlap(pieces[i].pts, pieces[j].pts)) { overlap = true; break; }
      }
      if (overlap) continue;
      return { name: '随机造型', pieces, generated: true };
    }
    return null;
  }

  const SHAPE_MAP = {};
  SHAPES.forEach(s => { SHAPE_MAP[s.name] = s; });

  /* ---- 画布常量 ---- */
  const VB_W = 720, VB_H = 680, S = 60;
  const TARGET_CX = 360, TARGET_CY = 230;
  const SNAP_DIST = 0.6;           // 吸附判定：质心距离不超过 0.6 个单位
  // 七块板在下方托盘里的初始位置（对应 PIECE_ORDER 顺序）
  const HOME_POS = [[54, 560], [186, 560], [298, 560], [574, 560], [646, 560], [512, 560], [410, 560]];
  const SVG_NS = 'http://www.w3.org/2000/svg';

  Hub.registerGame({
    id: 'tangram',
    name: '七巧板',
    en: 'TANGRAM',
    color: 'var(--c-tangram)',
    desc: '拖动 7 块板（2 大三角、1 中三角、2 小三角、1 正方形、1 平行四边形）拼进上方轮廓。每局由算法随机拼装出新的目标剪影，保证存在解；可旋转、翻转，靠近正确位置会自动吸附。',
    levels: LEVELS,
    rules: [
      '从下方托盘里按住一块板拖到上方的目标轮廓里；松手时如果方向与位置正确，板块会自动吸附归位。',
      '点一下板块选中它，再点「↻ 旋转」按 90° 顺时针旋转；平行四边形两侧不等长，可能需要「⇋ 翻转」。',
      '也可以直接再点一下已选中的板块快速旋转 90°；键盘选中后可用方向键微调、R 旋转、F 翻转。',
      '7 块板全部严丝合缝地放进轮廓里就通关；已经归位的板块会变暗锁定，不再移动。',
      '「💡 提示」会高亮下一块该归位的槽位和对应板块；「🔀 换造型」会用算法现场拼出一个全新的随机剪影（天然保证有解）。'
    ],
    icon: '<svg viewBox="0 0 24 24"><path d="M3 20h8L3 12v8Zm0-1 9-9 3 4-5 6H3Zm9-9 4-7 5 11h-6l-3-4Z"/></svg>',
    algo: { PIECES, PIECE_ORDER, SHAPES, LEVELS, centroid, transformedRel, relKey, slotsOf, bbox, orientationKeys, generateShape, shapeBounds, shapePathD, transformedPts, interiorOverlap },

    init: function (stage, levelId, ctx) {
      const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      const timer = H.Timer(sec => ctx.setStat('time', H.fmtTime(sec)));

      function svgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
        return el;
      }

      const wrap = H.el('div', 'tg-wrap');
      const tip = H.el('div', 'tg-tip');
      const svg = svgEl('svg', {
        viewBox: `0 0 ${VB_W} ${VB_H}`, class: 'board-tangram',
        role: 'application', 'aria-label': '七巧板棋盘'
      });
      const tray = svgEl('rect', { x: 8, y: 452, width: 704, height: 220, rx: 22, class: 'tg-tray' });
      const target = svgEl('path', { class: 'tg-target', d: '' });
      const ghost = svgEl('polygon', { class: 'tg-ghost', points: '' });
      const pieceLayer = svgEl('g', { class: 'tg-pieces' });
      svg.appendChild(tray);
      svg.appendChild(target);
      svg.appendChild(ghost);
      svg.appendChild(pieceLayer);
      wrap.appendChild(svg);
      wrap.appendChild(tip);
      stage.board.innerHTML = '';
      stage.board.appendChild(wrap);

      /* ---- 状态 ---- */
      let shapeNo = 0;
      let shape = null;
      let slots = [], X0 = 0, Y0 = 0;
      let pieces = [];
      let slotOwner = [];
      let selected = -1, hintSlot = -1, hintPiece = -1;
      let moves = 0, won = false;
      let drag = null;

      const pieceEls = PIECE_ORDER.map((type, idx) => {
        const g = svgEl('g', { class: 'tg-piece', 'data-idx': String(idx), 'data-type': type });
        const poly = svgEl('polygon', {
          class: 'tg-shape', points: '', tabindex: '0', role: 'button',
          'aria-label': PIECES[type].name
        });
        g.appendChild(poly);
        poly.addEventListener('pointerdown', e => onDown(e, idx));
        poly.addEventListener('pointermove', e => { if (drag && drag.idx === idx && drag.captured) onMove(e); });
        poly.addEventListener('pointerup', e => { if (drag && drag.idx === idx) onUp(e); });
        poly.addEventListener('pointercancel', e => { if (drag && drag.idx === idx) onUp(e); });
        poly.addEventListener('contextmenu', e => e.preventDefault());
        poly.addEventListener('keydown', e => onPieceKey(e, idx));
        pieceLayer.appendChild(g);
        return g;
      });

      function refreshStats() {
        ctx.setStat('time', H.fmtTime(timer.get()));
        ctx.setStat('moves', String(moves));
        ctx.setStat('progress', `${slotOwner.filter(x => x >= 0).length}/${slots.length}`);
      }

      function boardPoint(e) {
        const rect = svg.getBoundingClientRect ? svg.getBoundingClientRect() : { left: 0, top: 0, width: VB_W, height: VB_H };
        const w = rect.width || VB_W, h = rect.height || VB_H;
        return { x: (e.clientX - rect.left) / w * VB_W, y: (e.clientY - rect.top) / h * VB_H };
      }

      function piecePoints(p) {
        const rel = transformedRel(p.type, p.k, p.f);
        return rel.map(([x, y]) => `${(p.cx + x * S).toFixed(2)},${(p.cy + y * S).toFixed(2)}`).join(' ');
      }

      function shapePoints(pts) {
        return pts.map(([x, y]) => `${(X0 + x * S).toFixed(2)},${(Y0 + y * S).toFixed(2)}`).join(' ');
      }

      // 目标剪影画在棋盘上的 path：单位坐标 → 版面坐标（X0 + x*S, Y0 + y*S）
      function targetPathD() {
        const loops = shape && shape.outline && shape.outline.length
          ? [shape.outline]
          : (shape && shape.pieces ? shape.pieces.map(pc => pc.pts) : []);
        return loops.map(loop => 'M' + loop.map(([x, y]) => `${(X0 + x * S).toFixed(2)},${(Y0 + y * S).toFixed(2)}`).join(' L') + ' Z').join(' ');
      }

      function render() {
        target.setAttribute('d', targetPathD());
        target.classList.toggle('gen', !shape.outline);
        target.classList.toggle('done', won);
        if (hintSlot >= 0 && slots[hintSlot]) {
          ghost.setAttribute('points', shapePoints(slots[hintSlot].pts));
          ghost.classList.add('show');
        } else {
          ghost.classList.remove('show');
          ghost.setAttribute('points', '');
        }
        for (let i = 0; i < pieces.length; i++) {
          const p = pieces[i], g = pieceEls[i], poly = g.children[0];
          poly.setAttribute('points', piecePoints(p));
          g.classList.toggle('locked', !!p.locked);
          g.classList.toggle('selected', selected === i);
          g.classList.toggle('hint', hintPiece === i);
          poly.setAttribute('aria-pressed', selected === i ? 'true' : 'false');
          poly.setAttribute('aria-label', `${PIECES[p.type].name}${p.locked ? '，已归位' : '，未归位'}`);
        }
      }

      function clearHint() { hintSlot = -1; hintPiece = -1; }

      // 尝试把板块吸附到某个空槽位；成功返回 true
      function trySnap(idx) {
        const p = pieces[idx];
        const key = relKey(transformedRel(p.type, p.k, p.f));
        for (let si = 0; si < slots.length; si++) {
          const s = slots[si];
          if (slotOwner[si] !== -1 && slotOwner[si] !== idx) continue;
          if (s.type !== p.type || s.relKey !== key) continue;
          const tx = X0 + s.cx * S, ty = Y0 + s.cy * S;
          if (Math.hypot(p.cx - tx, p.cy - ty) > SNAP_DIST * S) continue;
          if (p.slot >= 0 && slotOwner[p.slot] === idx) slotOwner[p.slot] = -1;
          p.cx = tx; p.cy = ty; p.locked = true; p.slot = si; slotOwner[si] = idx;
          return true;
        }
        return false;
      }

      function checkWin() {
        if (won) return;
        if (slotOwner.some(x => x < 0)) return;
        won = true;
        timer.stop();
        selected = -1;
        clearHint();
        refreshStats();
        render();
        const stats = { time: timer.get(), moves };
        const best = H.store.recordWin('tangram', level.id, stats);
        ctx.onWin({ stats, best, title: '拼好啦！', desc: `拼成了「${shape.name}」，拖动与旋转共 ${moves} 次。` });
      }

      function rotatePiece(idx) {
        if (won) return;
        if (idx < 0) { H.toast('先点一下要旋转的板块'); return; }
        const p = pieces[idx];
        if (p.locked) { H.toast('这块已经归位了，点「重来」可以重新拼'); return; }
        p.k = (p.k + 1) % 4;
        moves++;
        clearHint();
        const snapped = trySnap(idx);
        refreshStats();
        render();
        if (snapped) { H.toast(`「${PIECES[p.type].name}」归位！`); checkWin(); }
      }

      function flipPiece() {
        if (won) return;
        if (selected < 0) { H.toast('先点一下要翻转的板块'); return; }
        const p = pieces[selected];
        if (p.locked) { H.toast('这块已经归位了，点「重来」可以重新拼'); return; }
        p.f = p.f ? 0 : 1;
        moves++;
        clearHint();
        const snapped = trySnap(selected);
        refreshStats();
        render();
        if (snapped) { H.toast(`「${PIECES[p.type].name}」归位！`); checkWin(); }
        else if (p.type !== 'P') H.toast('已翻转（主要对平行四边形有用，其它板块旋转就够了）');
      }

      function onDown(e, idx) {
        if (won) return;
        if (e.preventDefault) e.preventDefault();
        const wasSelected = selected === idx;
        selected = idx;
        const p = pieces[idx];
        if (p.locked) {
          drag = null;
          render();
          if (wasSelected) H.toast('这块已经归位了，点「重来」可以重新拼');
          return;
        }
        const pt = boardPoint(e);
        drag = { idx, dx: p.cx - pt.x, dy: p.cy - pt.y, sx: pt.x, sy: pt.y, moved: false, wasSelected, pid: e.pointerId, captured: true };
        // 真实浏览器里捕获指针，手指/鼠标移出板块后仍能继续拖动
        if (e.pointerId != null && e.currentTarget && e.currentTarget.setPointerCapture) {
          try { e.currentTarget.setPointerCapture(e.pointerId); drag.captured = false; } catch (err) { /* ignore */ }
        }
        render();
      }

      function onMove(e) {
        if (!drag) return;
        if (drag.pid != null && e.pointerId != null && e.pointerId !== drag.pid) return;
        if (e.cancelable && e.preventDefault) e.preventDefault();
        const p = pieces[drag.idx];
        const pt = boardPoint(e);
        if (!drag.moved && Math.hypot(pt.x - drag.sx, pt.y - drag.sy) >= 5) drag.moved = true;
        if (!drag.moved) return;
        p.cx = Math.max(20, Math.min(VB_W - 20, pt.x + drag.dx));
        p.cy = Math.max(20, Math.min(VB_H - 20, pt.y + drag.dy));
        clearHint();
        render();
      }

      function onUp(e) {
        if (!drag) return;
        if (e && drag.pid != null && e.pointerId != null && e.pointerId !== drag.pid) return;
        const d = drag;
        drag = null;
        const p = pieces[d.idx];
        if (d.moved) {
          moves++;
          const snapped = trySnap(d.idx);
          refreshStats();
          render();
          if (snapped) { H.toast(`「${PIECES[p.type].name}」归位！`); checkWin(); }
        } else if (d.wasSelected) {
          rotatePiece(d.idx);
        }
      }

      function onPieceKey(e, idx) {
        if (H.modalOpen()) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (selected === idx) rotatePiece(idx);
          else { selected = idx; clearHint(); render(); }
        } else if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          selected = idx; rotatePiece(idx);
        } else if (e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          selected = idx; flipPiece();
        }
      }

      function onKey(e) {
        if (H.modalOpen() || won) return;
        const key = e.key;
        if (key === 'r' || key === 'R') { e.preventDefault(); rotatePiece(selected); return; }
        if (key === 'f' || key === 'F') { e.preventDefault(); flipPiece(); return; }
        const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (!dirs[key]) return;
        if (selected < 0) return;
        const p = pieces[selected];
        if (p.locked) return;
        e.preventDefault();
        p.cx = Math.max(20, Math.min(VB_W - 20, p.cx + dirs[key][0] * 6));
        p.cy = Math.max(20, Math.min(VB_H - 20, p.cy + dirs[key][1] * 6));
        clearHint();
        if (trySnap(selected)) {
          H.toast(`「${PIECES[p.type].name}」归位！`);
          refreshStats();
          render();
          checkWin();
        } else {
          render();
        }
      }
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
      document.addEventListener('keydown', onKey);

      function freshShape() {
        let s = null;
        try { s = generateShape(level); } catch (e) { s = null; }
        if (!s) {
          // 极端兜底：退回内置经典造型
          const pick = SHAPES[Math.floor(Math.random() * SHAPES.length)];
          s = { name: pick.name, pieces: pick.pieces, outline: pick.outline, generated: false };
        }
        if (s.generated) { shapeNo++; s.name = `随机造型 #${shapeNo}`; }
        return s;
      }

      function loadShape(sh, tipText) {
        shape = sh;
        slots = slotsOf(shape);
        const bb = shapeBounds(shape);
        X0 = TARGET_CX - (bb.w * S) / 2 - bb.minX * S;
        Y0 = TARGET_CY - (bb.h * S) / 2 - bb.minY * S;
        pieces = PIECE_ORDER.map((type, idx) => ({
          type, cx: HOME_POS[idx][0], cy: HOME_POS[idx][1], k: 0, f: 0, locked: false, slot: -1
        }));
        slotOwner = slots.map(() => -1);
        selected = -1; hintSlot = -1; hintPiece = -1;
        moves = 0; won = false; drag = null;
        tip.textContent = `目标造型：${shape.name}${shape.generated ? '（算法随机拼装）' : ''} · 把下方 7 块板拖进轮廓，靠近正确位置会自动吸附`;
        timer.stop();
        timer.reset();
        timer.start();
        refreshStats();
        render();
        if (tipText) H.toast(tipText);
      }

      function showHint() {
        if (won) return;
        const si = slotOwner.findIndex(x => x === -1);
        if (si < 0) { H.toast('所有板块都已经归位啦'); return; }
        const slot = slots[si];
        const cand = pieces.findIndex(p => p.type === slot.type && !p.locked);
        if (cand < 0) { H.toast('没有可用的板块了，试试「重来」'); return; }
        hintSlot = si;
        hintPiece = cand;
        selected = cand;
        render();
        const msg = slot.type === 'P'
          ? '提示：选中「平行四边形」移到高亮位置，再旋转或翻转摆正方向'
          : `提示：把「${PIECES[slot.type].name}」拖到高亮位置，旋转到与轮廓吻合`;
        H.toast(msg);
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
      mk('↻ 旋转', () => rotatePiece(selected));
      mk('⇋ 翻转', flipPiece);
      mk('💡 提示', showHint, 'primary');
      mk('🔄 重来', () => loadShape(shape, '已重新开始，板块都回到托盘里'));
      mk('🔀 换造型', () => {
        const ns = freshShape();
        loadShape(ns, null);
        H.toast(`已生成新造型「${ns.name}」`);
      });
      stage.actions.appendChild(actions);

      loadShape(freshShape(), null);
      return {
        destroy() {
          timer.stop();
          document.removeEventListener('pointermove', onMove);
          document.removeEventListener('pointerup', onUp);
          document.removeEventListener('pointercancel', onUp);
          document.removeEventListener('keydown', onKey);
        }
      };
    }
  });
})();
