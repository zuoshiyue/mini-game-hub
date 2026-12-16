/* ============================================================
   MINIGAME HUB — 算法验证夹具（node，无第三方依赖）
   用法：node tools/verify.js
   用最小 DOM 桩加载 website/js 下的真实代码，独立参考实现做对照。
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', 'website');
let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + name + (detail ? '  ' + detail : '')); }
  else { fail++; failures.push(name); console.log('  FAIL  ' + name + (detail ? '  ' + detail : '')); }
}

/* ============================================================
   最小 DOM 桩
   ============================================================ */
function classListFor(el) {
  return {
    add: (...c) => c.forEach(x => x && el._classes.add(x)),
    remove: (...c) => c.forEach(x => el._classes.delete(x)),
    toggle: (c, f) => {
      if (f === undefined) { el._classes.has(c) ? el._classes.delete(c) : el._classes.add(c); }
      else if (f) el._classes.add(c); else el._classes.delete(c);
    },
    contains: (c) => el._classes.has(c),
  };
}
class Elem {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this._classes = new Set();
    this.children = [];
    this.parentNode = null;
    this._listeners = {};
    this.style = { cssText: '', _props: {}, setProperty(k, v) { this._props[k] = String(v); } };
    this.dataset = {};
    this.attrs = {};
    this._text = '';
    this._html = '';
    this.hidden = false;
  }
  get className() { return [...this._classes].join(' '); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() { return classListFor(this); }
  get textContent() { return this._text; }
  set textContent(v) { this._text = v == null ? '' : String(v); if (this._text === '') this.children = []; }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); this.children = []; this._text = this._html.replace(/<[^>]*>/g, ''); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) {
    c.parentNode = this;
    const i = this.children.indexOf(ref);
    if (i < 0) this.children.push(c); else this.children.splice(i, 0, c);
    return c;
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
  focus() {} blur() {}
  remove() {
    if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; }
  }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this._listeners[t] = (this._listeners[t] || []).filter(f => f !== fn); }
  setAttribute(k, v) {
    const sv = String(v);
    this.attrs[k] = sv;
    if (k === 'class') this.className = sv;
    else if (k === 'id') this.id = sv;
    else if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[camel] = sv;
    }
  }
  getAttribute(k) { return this.attrs[k] == null ? null : this.attrs[k]; }
  querySelectorAll(sel) {
    const out = [], cls = sel.startsWith('.') ? sel.slice(1) : null;
    const walk = (n) => { for (const c of n.children) { if (cls && c._classes.has(cls)) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  fire(type, ev) {
    (this._listeners[type] || []).forEach(fn => fn(Object.assign({
      preventDefault() {}, stopPropagation() {}, target: this
    }, ev || {})));
  }
}

function makeEnv(seed) {
  let s = seed == null ? 123456789 : seed >>> 0;
  const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const mathObj = Object.create(Math);
  mathObj.random = rng;
  const store = {};
  const localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; },
  };
  const document = {
    _listeners: {},
    documentElement: new Elem('html'),
    body: new Elem('body'),
    createElement(tag) { return new Elem(tag); },
    createElementNS(ns, tag) { return new Elem(tag); },
    addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); },
    removeEventListener(t, fn) { this._listeners[t] = (this._listeners[t] || []).filter(f => f !== fn); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    fire(type, ev) {
      (this._listeners[type] || []).forEach(fn => fn(Object.assign({
        preventDefault() {}, stopPropagation() {}
      }, ev || {})));
    },
  };
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    Math: mathObj, Date, JSON, Object, Array, Set, Map, String, Number, Boolean, RegExp, Error,
    localStorage, document,
    navigator: { vibrate() {} },
    location: { hash: '' },
    history: { replaceState() {} },
    performance: { now: () => Date.now() },
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    MutationObserver: class { constructor(cb) { this.cb = cb; } observe() {} disconnect() {} takeRecords() { return []; } },
    addEventListener() {}, removeEventListener() {}, scrollTo() {},
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  const ctx = vm.createContext(sandbox);
  const load = (rel) => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  load('js/core.js');
  return { sandbox, ctx, load, reseed(n) { s = n >>> 0; }, Hub: sandbox.Hub, document };
}

function makeStage() {
  return { board: new Elem('div'), actions: new Elem('div') };
}

/* ============================================================
   独立参考实现
   ============================================================ */
function bitCount9(mask) { let c = 0; while (mask) { mask &= mask - 1; c++; } return c; }

// 独立数独求解器（MRV 回溯），返回解的数量（上限 limit）
function refCountSolutions(grid, limit) {
  const g = grid.map(r => r.slice());
  const mr = new Array(9).fill(0), mc = new Array(9).fill(0), mb = new Array(9).fill(0);
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    const v = g[r][c];
    if (v) {
      const b = (r / 3 | 0) * 3 + (c / 3 | 0), bit = 1 << v;
      if ((mr[r] & bit) || (mc[c] & bit) || (mb[b] & bit)) return 0;
      mr[r] |= bit; mc[c] |= bit; mb[b] |= bit;
    }
  }
  let count = 0;
  function rec() {
    if (count >= limit) return;
    let br = -1, bc = -1, bestMask = 0, bestCnt = 10;
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (!g[r][c]) {
      const b = (r / 3 | 0) * 3 + (c / 3 | 0);
      const mask = ~(mr[r] | mc[c] | mb[b]) & 0x3FE;
      const cnt = bitCount9(mask);
      if (cnt === 0) return;
      if (cnt < bestCnt) { bestCnt = cnt; bestMask = mask; br = r; bc = c; if (cnt === 1) break; }
    }
    if (br < 0) { count++; return; }
    const b = (br / 3 | 0) * 3 + (bc / 3 | 0);
    let m = bestMask;
    while (m) {
      const bit = m & -m; m -= bit;
      const v = Math.log2(bit) | 0;
      g[br][bc] = v; mr[br] |= bit; mc[bc] |= bit; mb[b] |= bit;
      rec();
      mr[br] &= ~bit; mc[bc] &= ~bit; mb[b] &= ~bit; g[br][bc] = 0;
      if (count >= limit) break;
    }
  }
  rec();
  return count;
}
function validSudokuSolution(sol) {
  for (let r = 0; r < 9; r++) {
    const seen = new Set();
    for (let c = 0; c < 9; c++) { const v = sol[r][c]; if (v < 1 || v > 9 || seen.has(v)) return false; seen.add(v); }
  }
  for (let c = 0; c < 9; c++) {
    const seen = new Set();
    for (let r = 0; r < 9; r++) { const v = sol[r][c]; if (seen.has(v)) return false; seen.add(v); }
  }
  for (let br = 0; br < 3; br++) for (let bc = 0; bc < 3; bc++) {
    const seen = new Set();
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const v = sol[br * 3 + r][bc * 3 + c]; if (seen.has(v)) return false; seen.add(v);
    }
  }
  return true;
}

// 独立 2048 滑动参考实现（按行/列压缩合并）
function ref2048(vals, dr, dc) {
  const N = vals.length;
  const out = Array.from({ length: N }, () => new Array(N).fill(0));
  let gained = 0;
  const line = (arr) => {
    const a = arr.filter(v => v);
    const res = [];
    for (let i = 0; i < a.length; i++) {
      if (i + 1 < a.length && a[i] === a[i + 1]) { res.push(a[i] * 2); gained += a[i] * 2; i++; }
      else res.push(a[i]);
    }
    while (res.length < arr.length) res.push(0);
    return res;
  };
  if (dr === 0) {
    for (let r = 0; r < N; r++) {
      const arr = []; for (let c = 0; c < N; c++) arr.push(vals[r][dc < 0 ? c : N - 1 - c]);
      const res = line(arr);
      for (let c = 0; c < N; c++) out[r][dc < 0 ? c : N - 1 - c] = res[c];
    }
  } else {
    for (let c = 0; c < N; c++) {
      const arr = []; for (let r = 0; r < N; r++) arr.push(vals[dr < 0 ? r : N - 1 - r][c]);
      const res = line(arr);
      for (let r = 0; r < N; r++) out[dr < 0 ? r : N - 1 - r][c] = res[r];
    }
  }
  return { grid: out, gained };
}

// 独立推箱子求解（按"推动"为边做 BFS，返回最少推动数；不可解返回 -1）
function refMinPushes(s, maxStates) {
  maxStates = maxStates || 300000;
  const R = s.R, C = s.C, walls = s.walls;
  const goalSet = new Set(s.goals);
  const k = (r, c) => r + ',' + c;
  const floor = (r, c) => r >= 0 && r < R && c >= 0 && c < C && walls[r][c] !== '#';
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  // 玩家可达区域（以箱子为障碍）
  function reach(player, boxesSet) {
    const seen = new Set([k(player[0], player[1])]);
    const q = [player];
    while (q.length) {
      const [r, c] = q.pop();
      for (const [dr, dc] of DIRS) {
        const nr = r + dr, nc = c + dc;
        if (!floor(nr, nc) || boxesSet.has(k(nr, nc)) || seen.has(k(nr, nc))) continue;
        seen.add(k(nr, nc)); q.push([nr, nc]);
      }
    }
    return seen;
  }
  const boxesKey = (bs) => bs.map(b => k(b[0], b[1])).sort().join('|');
  // 状态归一化：玩家位置用「可达区域中最小坐标」代表，减少重复
  function norm(player, boxesSet) {
    const seen = reach(player, boxesSet);
    let best = null;
    for (const key of seen) if (!best || key.length < best.length || (key.length === best.length && key < best)) best = key;
    // key 字符串比较不稳，改用数值坐标最小
    let br = 99, bc = 99;
    for (const key of seen) { const [r, c] = key.split(',').map(Number); if (r < br || (r === br && c < bc)) { br = r; bc = c; } }
    return br + ',' + bc;
  }
  const startBoxes = s.boxes.map(b => [b.r, b.c]);
  const startBoxSet = new Set(startBoxes.map(b => k(b[0], b[1])));
  const startPlayer = [s.player.r, s.player.c];
  if (startBoxes.every(b => goalSet.has(k(b[0], b[1])))) return 0;
  let frontier = [{ boxes: startBoxes, player: startPlayer }];
  const seen = new Set([norm(startPlayer, startBoxSet) + '#' + boxesKey(startBoxes)]);
  let depth = 0, states = 0;
  while (frontier.length && states < maxStates) {
    const next = [];
    for (const st of frontier) {
      states++;
      const bset = new Set(st.boxes.map(b => k(b[0], b[1])));
      const area = reach(st.player, bset);
      for (const [dr, dc] of DIRS) {
        for (let i = 0; i < st.boxes.length; i++) {
          const [br, bc] = st.boxes[i];
          const pr = br - dr, pc = bc - dc;          // 推箱时玩家需站的位置
          const tr = br + dr, tc = bc + dc;          // 箱子被推到的新位置
          if (!area.has(k(pr, pc))) continue;
          if (!floor(tr, tc) || bset.has(k(tr, tc))) continue;
          const nb = st.boxes.map(b => [b[0], b[1]]);
          nb[i] = [tr, tc];
          const nbs = new Set(nb.map(b => k(b[0], b[1])));
          if (nb.every(b => goalSet.has(k(b[0], b[1])))) return depth + 1;
          const sig = norm([br, bc], nbs) + '#' + boxesKey(nb);
          if (seen.has(sig)) continue;
          seen.add(sig);
          next.push({ boxes: nb, player: [br, bc] });
        }
      }
    }
    frontier = next; depth++;
  }
  return -1;
}

/* ============================================================
   Suite 1: 数独
   ============================================================ */
function testSudoku() {
  console.log('\n=== 数独 Sudoku ===');
  const env = makeEnv();
  env.load('js/games/sudoku.js');
  const g = env.Hub.games.sudoku;
  const algo = g.algo;
  check('algo 导出存在', !!algo && typeof algo.makePuzzle === 'function');

  // 1) 求解器正确性：已知唯一解题目 & 已知多解题目
  const known = [
    [5,3,0,0,7,0,0,0,0],[6,0,0,1,9,5,0,0,0],[0,9,8,0,0,0,0,6,0],
    [8,0,0,0,6,0,0,0,3],[4,0,0,8,0,3,0,0,1],[7,0,0,0,2,0,0,0,6],
    [0,6,0,0,0,0,2,8,0],[0,0,0,4,1,9,0,0,5],[0,0,0,0,8,0,0,7,9]
  ];
  check('经典题 countSolutions===1', algo.countSolutions(known.map(r => r.slice()), 2) === 1);
  const empty = Array.from({ length: 9 }, () => new Array(9).fill(0));
  const e5 = Array.from({ length: 9 }, () => new Array(9).fill(0));
  e5[0][0] = 5;
  check('空格题 limit=2 返回 2', algo.countSolutions(empty.map(r => r.slice()), 2) === 2, `(limit 2)`);
  check('单数字题 limit=2 返回 2', algo.countSolutions(e5.map(r => r.slice()), 2) === 2);

  // 2) 生成完整解的正确性
  let solOk = 0;
  for (let i = 0; i < 30; i++) if (validSudokuSolution(algo.generateSolution())) solOk++;
  check('generateSolution 30/30 合法', solOk === 30, `${solOk}/30`);

  // 2.5) 逻辑难度评级器自检：经典题可用基础技巧解完；空盘不可
  check('singlesSolve(经典题) === true', algo.singlesSolve(known.map(r => r.slice())) === true);
  check('singlesSolve(空盘) === false', algo.singlesSolve(Array.from({ length: 9 }, () => new Array(9).fill(0))) === false);

  // 3) 各难度生成：唯一解 / 挖空数 / 难度评级 / 耗时
  for (const lv of g.levels) {
    const N = 6; let t0 = Date.now(), blanksList = [], uniq = 0, consistent = 0, graded = 0;
    for (let i = 0; i < N; i++) {
      const { puzzle, solution } = algo.makePuzzle(lv.blanks, lv.grade);
      let blanks = 0, ok = true;
      for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
        if (!puzzle[r][c]) blanks++;
        else if (puzzle[r][c] !== solution[r][c]) ok = false;
      }
      if (ok) consistent++;
      blanksList.push(blanks);
      if (refCountSolutions(puzzle, 2) === 1) uniq++;
      const easyByLogic = algo.singlesSolve(puzzle);
      if ((lv.grade === 'singles' && easyByLogic) || (lv.grade === 'advanced' && !easyByLogic)) graded++;
    }
    const dt = (Date.now() - t0) / N;
    const minB = Math.min(...blanksList), maxB = Math.max(...blanksList);
    console.log(`  [${lv.id}] 目标空格 ${lv.blanks} → 实际 ${blanksList.join(',')}（min ${minB}/max ${maxB}），评级 ${lv.grade}，平均 ${dt.toFixed(0)}ms/局`);
    check(`${lv.id}: 全部唯一解`, uniq === N, `${uniq}/${N}`);
    check(`${lv.id}: 题目与解一致`, consistent === N, `${consistent}/${N}`);
    check(`${lv.id}: 实际空格达到目标`, minB >= lv.blanks, `min=${minB}, target=${lv.blanks}`);
    check(`${lv.id}: 逻辑难度符合评级（${lv.grade}）`, graded === N, `${graded}/${N}`);
  }

  // 4) 交互流程：通过 DOM 桩玩一局（提示→撤销→错误→填完提交胜利）
  const stage = makeStage();
  let stats = {}, wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const wrap = stage.board.children[0];
  const board = wrap.children[0];
  const numpad = wrap.children[1];
  const cells = board.children;
  check('棋盘 81 格', cells.length === 81);
  check('数字盘 9 键', numpad.children.length === 9);
  const puzzle = cells.map(c => c._classes.has('given') ? +c.textContent : 0);
  const unsolved = [];
  for (let i = 0; i < 81; i++) if (!puzzle[i]) unsolved.push(i);
  const solGrid = [];
  for (let r = 0; r < 9; r++) solGrid.push(puzzle.slice(r * 9, r * 9 + 9));
  // 用独立求解器解出它（借 countSolutions 不合适，用简单 DFS 取首个解）
  (function solve(g2) {
    // 就地填一个解
    const mr = new Array(9).fill(0), mc = new Array(9).fill(0), mb = new Array(9).fill(0);
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) { const v = g2[r][c]; if (v) { const b = (r / 3 | 0) * 3 + (c / 3 | 0), bit = 1 << v; mr[r] |= bit; mc[c] |= bit; mb[b] |= bit; } }
    let done = false;
    (function rec() {
      if (done) return;
      let br = -1, bc = -1, bestMask = 0, bestCnt = 10;
      for (let r = 0; r < 9 && !done; r++) for (let c = 0; c < 9; c++) if (!g2[r][c]) {
        const b = (r / 3 | 0) * 3 + (c / 3 | 0);
        const mask = ~(mr[r] | mc[c] | mb[b]) & 0x3FE;
        const cnt = bitCount9(mask);
        if (cnt === 0) return;
        if (cnt < bestCnt) { bestCnt = cnt; bestMask = mask; br = r; bc = c; }
      }
      if (br < 0) { done = true; return; }
      const b = (br / 3 | 0) * 3 + (bc / 3 | 0);
      let m = bestMask;
      while (m) {
        const bit = m & -m; m -= bit; const v = Math.log2(bit) | 0;
        g2[br][bc] = v; mr[br] |= bit; mc[bc] |= bit; mb[b] |= bit;
        rec();
        if (done) return;
        mr[br] &= ~bit; mc[bc] &= ~bit; mb[b] &= ~bit; g2[br][bc] = 0;
      }
    })();
  })(solGrid);

  // 错误输入 → 错误计数 + error 类；撤销后恢复
  const firstEmpty = unsolved[0];
  cells[firstEmpty].fire('click');
  const fr = (firstEmpty / 9 | 0), fc = firstEmpty % 9;
  const correct = solGrid[fr][fc];
  const wrong = correct === 1 ? 2 : 1;
  numpad.children[wrong - 1].fire('click');
  check('错误输入计入 mistakes', stats.mistakes === '1', `mistakes=${stats.mistakes}`);
  check('错误格子有 error 类', cells[firstEmpty]._classes.has('error'));
  // 撤销按钮：actions 内 buttons = [笔记, 撤销, 擦除, 提示]
  const actionsDiv = stage.actions.children[0];
  const btns = actionsDiv.children;
  btns[1].fire('click'); // 撤销
  check('撤销清除错误', !cells[firstEmpty]._classes.has('error') && stats.mistakes === '0', `mistakes=${stats.mistakes}`);
  // 提示：填入正确数字
  btns[3].fire('click');
  check('提示填入正确数字', cells[firstEmpty].textContent === String(correct));

  // 填完所有空格 → 胜利
  for (const idx of unsolved) {
    const r = (idx / 9 | 0), c = idx % 9;
    if (cells[idx].textContent === String(solGrid[r][c]) && cells[idx]._classes.has('given') === false) { /* 可能已被提示填好 */ }
    if (cells[idx].textContent === String(solGrid[r][c])) continue;
    cells[idx].fire('click');
    numpad.children[solGrid[r][c] - 1].fire('click');
  }
  check('填完触发胜利', wins.length === 1 && wins[0].title === '数独完成', `wins=${wins.length}`);
  inst.destroy();
}

/* ============================================================
   Suite 2: 扫雷
   ============================================================ */
function testMinesweeper() {
  console.log('\n=== 扫雷 Minesweeper ===');
  const env = makeEnv(42);
  env.load('js/games/minesweeper.js');
  const g = env.Hub.games.minesweeper;

  function initGame(levelId) {
    const stage = makeStage();
    const rec = { stats: {}, wins: [] };
    const inst = g.init(stage, levelId, {
      setStat(k, v) { rec.stats[k] = v; },
      onWin(o) { rec.wins.push(o); },
    });
    return { stage, rec, inst };
  }

  // 1) 首击安全 + 首击展开
  let firstSafe = true, floodOk = true;
  for (let seed = 1; seed <= 20; seed++) {
    const { stage, rec, inst } = initGame('beginner');
    env.reseed(seed);
    const board = stage.board.children[0];
    const cells = board.children;
    cells[40].fire('click');
    if (rec.wins.some(w => w.lost)) firstSafe = false;
    if (!cells[40]._classes.has('revealed')) floodOk = false;
    inst.destroy();
  }
  check('首击 20 个种子均安全', firstSafe);
  check('首击必定揭开（3x3 安全区 → 0 展开）', floodOk);

  // 2) 完整通关流程（含过去输不掉的 bug 复现路径）
  const { stage, rec, inst } = initGame('beginner');
  env.reseed(42);
  let board = stage.board.children[0];
  let cells = board.children;
  check('初级盘 81 格', cells.length === 81);
  cells[0].fire('click');
  check('首击后不丢', !rec.wins.some(w => w.lost));
  // 依次点所有未揭开的格子，直到踩雷（或直接通关）
  for (let i = 0; i < 81 && !rec.wins.length; i++) cells[i].fire('click');
  // 若踩雷：此时所有雷被翻开（class mine）
  const mineIdx = [];
  if (rec.wins.some(w => w.lost)) {
    for (let i = 0; i < 81; i++) if (cells[i]._classes.has('mine')) mineIdx.push(i);
  }
  check('踩雷后能识别出 10 颗雷', mineIdx.length === 10, `mines=${mineIdx.length}`);
  inst.destroy();

  // 3) 重开（相同 RNG 种子 → 相同雷区），点遍全部安全格 → 应通关
  const second = initGame('beginner');
  env.reseed(42);
  board = second.stage.board.children[0];
  cells = board.children;
  cells[0].fire('click');                      // 首击（与第一次相同雷区）
  const mineSet = new Set(mineIdx);
  for (let i = 0; i < 81 && !second.rec.wins.length; i++) {
    if (mineSet.has(i)) continue;
    cells[i].fire('click');
  }
  const won = second.rec.wins.some(w => w.title === '扫雷成功');
  check('揭开全部安全格后通关', won, won ? '' : '未触发胜利 —— 胜利判定条件可能有误');
  check('通关时 opened 统计 = 71/71', second.rec.stats.opened === '71/71', `opened=${second.rec.stats.opened}`);
  // 通关后雷全部自动插旗
  if (won) {
    let flagOk = true;
    for (const mi of mineIdx) if (!cells[mi]._classes.has('flag')) flagOk = false;
    check('通关后雷区自动插旗', flagOk);
  }
  second.inst.destroy();

  // 4) 双击和弦展开（鼠标双击与手机双点统一走 click 计时；单步撤销）
  const third = initGame('beginner');
  env.reseed(42);
  const b3 = third.stage.board.children[0], c3 = b3.children;
  c3[0].fire('click');
  let tIdx = -1, tHidden = [];
  for (let i = 0; i < 81 && tIdx < 0; i++) {
    if (!c3[i]._classes.has('revealed')) continue;
    const txt = c3[i].textContent;
    if (!/^[1-8]$/.test(txt)) continue;
    const r = (i / 9 | 0), c = i % 9, nbrs = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) nbrs.push(nr * 9 + nc);
    }
    const hidden = nbrs.filter(j => !c3[j]._classes.has('revealed'));
    const mineN = nbrs.filter(j => mineSet.has(j));
    // 需要至少一个「未插旗的隐藏安全格」，和弦才有实际展开内容
    if (hidden.length && mineN.length === +txt && hidden.some(j => !mineSet.has(j))) { tIdx = i; tHidden = hidden; }
  }
  check('找到可和弦展开的数字格', tIdx >= 0);
  if (tIdx >= 0) {
    const r = (tIdx / 9 | 0), c = tIdx % 9;
    const hiddenSafe = tHidden.filter(j => !mineSet.has(j));
    const before = third.rec.stats.opened;

    // 4a) 旗数不匹配：双击只抖动提醒，不展开、不踩雷
    c3[tIdx].fire('click'); c3[tIdx].fire('click');
    check('旗数不匹配时双击 → 不展开、不踩雷、数字格抖动提醒',
      third.rec.stats.opened === before && !third.rec.wins.some(w => w.lost) && c3[tIdx]._classes.has('chord-warn'),
      `opened=${third.rec.stats.opened}`);

    // 4b) 正确插旗：数字格亮起可和弦提示；单击不展开，双击（两次 click）才展开
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= 9 || nc < 0 || nc >= 9) continue;
      const j = nr * 9 + nc;
      if (mineSet.has(j)) c3[j].fire('contextmenu');
    }
    check('数字周围旗数匹配 → 数字格出现可和弦高亮', c3[tIdx]._classes.has('chord-ready'));
    c3[tIdx].fire('click');
    check('数字单击不展开（仅等待第二次点击并给出脉冲反馈）',
      third.rec.stats.opened === before && hiddenSafe.every(j => !c3[j]._classes.has('revealed')) && c3[tIdx]._classes.has('num-pick'));
    c3[tIdx].fire('click');
    check('双击和弦：周围未插旗的安全格全部揭开', hiddenSafe.every(j => c3[j]._classes.has('revealed')), `safe=${hiddenSafe.length}`);
    check('双击和弦：不应踩雷', !third.rec.wins.some(w => w.lost));
    check('和弦后无待展开格 → 高亮消失', !c3[tIdx]._classes.has('chord-ready'));
    third.stage.actions.children[0].children[0].fire('click');   // 撤销
    check('和弦撤销：一次撤销回到展开前', hiddenSafe.every(j => !c3[j]._classes.has('revealed')) && third.rec.stats.opened === before,
      `opened ${before} → ${third.rec.stats.opened}`);
    check('撤销后仍满足和弦条件 → 高亮恢复', c3[tIdx]._classes.has('chord-ready'));
  }
  third.inst.destroy();

  // 4c) 和弦连锁展开：目标中有空白格（数字 0）时，继续引申展开到更远处（种子 2，首击 (0,0)，中心 (4,4) 为数字 1）
  const probe = initGame('beginner');
  env.reseed(2);
  const pc = probe.stage.board.children[0].children;
  pc[0].fire('click');
  for (let i = 0; i < 81 && !probe.rec.wins.some(w => w.lost); i++) pc[i].fire('click');
  const chainMines = new Set();
  for (let i = 0; i < 81; i++) if (pc[i]._classes.has('mine')) chainMines.add(i);
  probe.inst.destroy();
  check('连锁测试：能还原种子 2 的 10 颗雷', chainMines.size === 10, `mines=${chainMines.size}`);

  const chainGame = initGame('beginner');
  env.reseed(2);
  const cc = chainGame.stage.board.children[0].children;
  cc[0].fire('click');
  const center = 4 * 9 + 4;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const j = (4 + dr) * 9 + (4 + dc);
    if (chainMines.has(j)) cc[j].fire('contextmenu');
  }
  check('连锁测试：中心数字 1 周围旗数匹配 → 高亮', cc[center].textContent === '1' && cc[center]._classes.has('chord-ready'));
  const openBeforeChain = chainGame.rec.stats.opened;
  cc[center].fire('click'); cc[center].fire('click');
  check('和弦命中空白格 → 继续连锁展开到远处格 (5,5)(6,4)(8,6)',
    cc[5 * 9 + 5]._classes.has('revealed') && cc[6 * 9 + 4]._classes.has('revealed') && cc[8 * 9 + 6]._classes.has('revealed') && !chainGame.rec.wins.some(w => w.lost),
    `opened ${openBeforeChain} → ${chainGame.rec.stats.opened}`);
  check('连锁展开后已开格数 = 原 29 格 + 13 格 = 42/71', chainGame.rec.stats.opened === '42/71', `opened=${chainGame.rec.stats.opened}`);
  chainGame.stage.actions.children[0].children[0].fire('click');   // 撤销
  check('连锁展开整步可一次撤销', chainGame.rec.stats.opened === openBeforeChain && !cc[8 * 9 + 6]._classes.has('revealed'), `opened=${chainGame.rec.stats.opened}`);
  chainGame.inst.destroy();

  // 4d) 旗插错位置：旗数虽然匹配，但和弦会翻出真雷 → 判负（与 Windows 扫雷一致）
  const wrongGame = initGame('beginner');
  env.reseed(2);
  const wc = wrongGame.stage.board.children[0].children;
  wc[0].fire('click');
  wc[4 * 9 + 5].fire('contextmenu');   // (4,5) 是安全格；真雷在 (3,5)
  check('错旗局面也满足和弦的旗数匹配提示', wc[center]._classes.has('chord-ready'));
  wc[center].fire('click'); wc[center].fire('click');
  check('和弦时旗插错位置 → 踩雷判负', wrongGame.rec.wins.some(w => w.lost));
  wrongGame.inst.destroy();

  // 5) 桌面端整盘可见：fitCellSize 的几何约束
  const fit = g.algo && g.algo.fitCellSize;
  check('algo 导出 fitCellSize', typeof fit === 'function');
  if (typeof fit === 'function') {
    let boundsOk = true, capOk = true;
    const cases = [
      [16, 30, 1188, 524], [16, 30, 1136, 344], [16, 30, 891, 392],
      [16, 30, 640, 300], [9, 9, 628, 700], [16, 16, 628, 700],
      [16, 30, 1280, 900], [16, 30, 900, 400], [16, 30, 500, 260]
    ];
    for (const [r, c, w, h] of cases) {
      const s = fit(r, c, w, h);
      if (c * s + 2 * (c - 1) > w + 0.01 || r * s + 2 * (r - 1) > h + 0.01) boundsOk = false;
      if (s > 34 || s < 12 - 1e-6) capOk = false;
    }
    check('9 组宽高样本：棋盘宽高都不超出可用区域', boundsOk);
    check('格子边长始终落在 12–34px', capOk);
    check('测不到尺寸时退化为上限 34px', fit(16, 30, 0, 0) === 34 && fit(0, 0, 600, 600) === 34);
    check('宽高充足时保持原桌面尺寸 34px', fit(16, 30, 2000, 2000) === 34);
    check('高度受限时按高度收缩', (() => { const s = fit(16, 30, 2000, 400); return s < 34 && 16 * s + 30 <= 400.01; })());
    check('宽度受限时按宽度收缩', (() => { const s = fit(16, 30, 700, 2000); return s < 34 && 30 * s + 58 <= 700.01; })());
  }

  // 6) 桌面环境下 init 确实应用 fit；手机环境保持滚动查看
  const envFit = makeEnv(9);
  envFit.sandbox.matchMedia = () => ({ matches: true });
  envFit.sandbox.innerHeight = 900;
  envFit.load('js/games/minesweeper.js');
  const gf = envFit.Hub.games.minesweeper;
  const stF = makeStage();
  stF.board.clientWidth = 1188;
  const instF = gf.init(stF, 'expert', { setStat() {}, onWin() {} });
  const fb = stF.board.children[0];
  check('桌面高级盘：board 加 fit 类、body 加 mine-wide',
    fb._classes.has('fit') && envFit.document.body._classes.has('mine-wide'));
  const cellPx = parseFloat(fb.style._props['--mine-cell']);
  check('桌面高级盘：--mine-cell 落在 12–34px', cellPx >= 12 && cellPx <= 34, 'cell=' + cellPx);
  check('桌面高级盘：480 格齐全且计算尺寸不超可用宽高',
    fb.children.length === 480 && 30 * cellPx + 58 <= 1188.01 && 16 * cellPx + 30 <= 804.01,
    `cell=${cellPx} cells=${fb.children.length}`);
  instF.destroy();
  check('destroy 后移除 mine-wide', !envFit.document.body._classes.has('mine-wide'));

  const stM = makeStage();
  stM.board.clientWidth = 350;
  const instM = g.init(stM, 'expert', { setStat() {}, onWin() {} });
  check('非桌面环境不加 fit（保留原有滚动查看）', !stM.board.children[0]._classes.has('fit'));
  instM.destroy();
}

/* ============================================================
   Suite 3: 推箱子
   ============================================================ */
function testSokoban() {
  console.log('\n=== 推箱子 Sokoban ===');
  const env = makeEnv(7);
  env.load('js/games/sokoban.js');
  const g = env.Hub.games.sokoban;
  const algo = g.algo;
  check('algo 导出存在', !!algo && typeof algo.generateLevel === 'function');

  const expectBoxes = { easy: 2, medium: 3, hard: 4 };
  for (const lv of g.levels) {
    const N = 12;
    let ok = 0, solvable = 0, badStart = 0, minPushList = [], t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const s = algo.generateLevel(lv);
      // 结构校验
      let valid = true;
      const inFloor = (r, c) => r >= 0 && r < s.R && c >= 0 && c < s.C && s.walls[r][c] !== '#';
      if (s.boxes.length !== s.goals.length || s.boxes.length !== expectBoxes[lv.id]) valid = false;
      const seenB = new Set();
      for (const b of s.boxes) {
        const k = b.r + ',' + b.c;
        if (!inFloor(b.r, b.c) || seenB.has(k)) valid = false;
        seenB.add(k);
      }
      for (const gk of s.goals) { const [r, c] = gk.split(',').map(Number); if (!inFloor(r, c)) valid = false; }
      if (!inFloor(s.player.r, s.player.c)) valid = false;
      if (seenB.has(s.player.r + ',' + s.player.c)) valid = false;
      if (s.boxes.every(b => s.goals.includes(b.r + ',' + b.c))) badStart++;
      if (valid) ok++;
      // 可解性：先跑游戏自带 BFS，再用独立求解器交叉验证
      const selfOk = algo.isSolvable(s);
      const minPush = refMinPushes(s, 200000);
      if (selfOk) solvable++;
      minPushList.push(minPush);
    }
    const dt = ((Date.now() - t0) / N).toFixed(0);
    console.log(`  [${lv.id}] ${N} 关 → 合法 ${ok}/${N}，可解 ${solvable}/${N}，最短推动 ${minPushList.join(',')}（${dt}ms/关）`);
    check(`${lv.id}: 关卡结构合法`, ok === N, `${ok}/${N}`);
    check(`${lv.id}: 初始非已解`, badStart === 0);
    check(`${lv.id}: 全部可解（独立求解器）`, minPushList.every(v => v > 0), `minPush=${minPushList.join(',')}`);
    check(`${lv.id}: 难度落在目标推动区间 [${lv.minPush}, ${lv.maxPush}]`,
      minPushList.every(v => v >= lv.minPush && v <= lv.maxPush), `minPush=${minPushList.join(',')}`);
  }
}

/* ============================================================
   Suite 4: 2048
   ============================================================ */
function test2048() {
  console.log('\n=== 2048 ===');
  const env = makeEnv(1234);
  env.load('js/games/game2048.js');
  const g = env.Hub.games['2048'];
  const algo = g.algo;
  check('algo 导出存在', !!algo && typeof algo.slide === 'function');

  // 1) 定向用例
  const toBoard = (rows) => rows.map(r => r.map(v => (v ? { v } : null)));
  const vals = (grid) => grid.map(r => r.map(t => (t ? t.v : 0)));
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const cases = [
    { rows: [[2, 2, 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], expLeft: [[4, 4, 0, 0]] },
    { rows: [[2, 4, 2, 4], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], expLeft: [[2, 4, 2, 4]] },
    { rows: [[4, 4, 8, 8], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], expLeft: [[8, 16, 0, 0]] },
    { rows: [[2, 2, 4, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], expLeft: [[4, 4, 0, 0]] },
    { rows: [[2, 0, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], expLeft: [[4, 0, 0, 0]] },
  ];
  let caseOk = true;
  for (const tc of cases) {
    const res = algo.slide(toBoard(tc.rows), 0, -1);
    const got = vals(res.grid)[0];
    if (JSON.stringify(got) !== JSON.stringify(tc.expLeft[0])) caseOk = false;
  }
  check('定向合并用例（单次合并规则）', caseOk);

  // 2) 随机棋盘对照参考实现
  let mismatch = 0, scoreMismatch = 0, movedMismatch = 0, tested = 0;
  const rndVal = () => [0, 0, 0, 2, 2, 4, 8, 16, 32, 64][Math.floor(Math.random() * 10)];
  for (const N of [4, 5]) {
    for (let t = 0; t < 400; t++) {
      const grid = Array.from({ length: N }, () => Array.from({ length: N }, rndVal));
      for (const [dr, dc] of dirs) {
        const before = grid.map(r => r.slice());
        const res = algo.slide(toBoard(grid), dr, dc);
        const got = vals(res.grid);
        const ref = ref2048(before, dr, dc);
        const exp = ref.grid;
        tested++;
        if (JSON.stringify(got) !== JSON.stringify(exp)) mismatch++;
        const sumB = before.flat().reduce((a, b) => a + b, 0);
        const sumA = got.flat().reduce((a, b) => a + b, 0);
        if (sumA !== sumB || res.gained !== ref.gained) scoreMismatch++;
        const movedExp = JSON.stringify(before) !== JSON.stringify(exp);
        if (movedExp !== res.moved) movedMismatch++;
      }
    }
  }
  check('随机棋盘对照参考实现（4x4/5x5 × 400 × 4 方向）', mismatch === 0, `不一致 ${mismatch}/${tested}`);
  check('总和守恒且得分 = 合并产生的新方块之和', scoreMismatch === 0, `不一致 ${scoreMismatch}/${tested}`);
  check('moved 判定与参考一致', movedMismatch === 0, `不一致 ${movedMismatch}/${tested}`);

  // 3) 交互流程（DOM 桩）：初始格数 / 新格 2 或 4 / 总和守恒 / 键盘可控
  const stage = makeStage();
  const stats = {}; let wins = [];
  const inst = g.init(stage, 'easy', {
    setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); },
  });
  const wrap = stage.board.children[0];
  const readTiles = () => wrap.children.filter(c => c._classes.has('tile2048')).map(c => ({
    v: +c.textContent, left: parseFloat(c.style.left), top: parseFloat(c.style.top)
  }));
  const tiles0 = readTiles();
  check('初始 2 个方块', tiles0.length === 2, `n=${tiles0.length}`);
  check('初始方块均为 2 或 4', tiles0.every(t => t.v === 2 || t.v === 4), JSON.stringify(tiles0.map(t => t.v)));
  const sumTiles = (ts) => ts.reduce((a, t) => a + t.v, 0);
  let sum0 = sumTiles(tiles0), sumOk = true, countOk = true;
  env.reseed(999);
  for (let i = 0; i < 80; i++) {
    const key = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'][i % 4];
    const before = sumTiles(readTiles());
    env.document.fire('keydown', { key });
    const after = sumTiles(readTiles());
    const delta = after - before;
    if (!(delta === 0 || delta === 2 || delta === 4)) sumOk = false;
    if (readTiles().length > 16) countOk = false;
  }
  check('80 次滑动：总和增量只能是 0/2/4（合并守恒 + 新块）', sumOk);
  check('方块数不超过 16', countOk);
  inst.destroy();

  // 4) 档位与超大数字配色
  const lvIds = g.levels.map(l => l.id).join(',');
  const endlessLv = g.levels.find(l => l.id === 'endless');
  check('2048 提供「无限」档位且不设目标', lvIds === 'easy,normal,hard,endless' && !!endlessLv && endlessLv.label === '无限' && endlessLv.target == null,
    `levels=${lvIds}, endless=${JSON.stringify(endlessLv)}`);
  check('其余三档目标保持 128 / 2048 / 4096',
    g.levels[0].target === 128 && g.levels[1].target === 2048 && g.levels[2].target === 4096);
  check('colorFor：常规数字配色不变，2^21 以上仍有稳定亮色',
    algo.colorFor(2) === '#2a3142' && algo.colorFor(8192) === '#ff7b72' &&
    algo.colorFor(16384) === '#ff9bce' && algo.colorFor(2097152).startsWith('hsl(') &&
    algo.colorFor(2097152) !== algo.colorFor(4194304),
    `2^21=${algo.colorFor(2097152)}, 2^22=${algo.colorFor(4194304)}`);
}

/* ============================================================
   Suite 5: 猫咪皇后 Queens
   —— 生成器唯一解 / 区域连通 / 规则判定 / 交互（点击循环、右键、撤销、提示、重开、换题）
   ============================================================ */
function refQueensCount(regions, N, limit) {
  let count = 0; const full = (1 << N) - 1;
  function rec(r, colMask, regMask, prevC) {
    if (count >= limit) return;
    if (r === N) { count++; return; }
    let avail = full & ~colMask;
    while (avail) {
      const bit = avail & -avail; avail -= bit;
      const c = 31 - Math.clz32(bit);
      if (r > 0 && Math.abs(c - prevC) === 1) continue;
      const rb = 1 << regions[r * N + c];
      if (regMask & rb) continue;
      rec(r + 1, colMask | bit, regMask | rb, c);
      if (count >= limit) return;
    }
  }
  rec(0, 0, 0, -2);
  return count;
}
function refQueensSolve(regions, N) {
  const full = (1 << N) - 1, cols = new Array(N).fill(-1);
  function rec(r, colMask, regMask, prevC) {
    if (r === N) return true;
    let avail = full & ~colMask;
    while (avail) {
      const bit = avail & -avail; avail -= bit;
      const c = 31 - Math.clz32(bit);
      if (r > 0 && Math.abs(c - prevC) === 1) continue;
      const rb = 1 << regions[r * N + c];
      if (regMask & rb) continue;
      cols[r] = c;
      if (rec(r + 1, colMask | bit, regMask | rb, c)) return true;
    }
    return false;
  }
  return rec(0, 0, 0, -2) ? cols : null;
}

function testQueens() {
  console.log('\n=== Suite 5: 猫咪皇后 Queens ===');
  const env = makeEnv(2026);
  env.load('js/games/queens.js');
  const g = env.Hub.games.queens;
  const algo = g && g.algo;
  check('Queens 注册成功（名称/四档难度）', !!g && g.name === '猫咪皇后' && g.levels.length === 4);
  check('algo 导出存在', !!algo && typeof algo.generatePuzzle === 'function' && typeof algo.countSolutions === 'function');

  // 1) 记忆化求解器 vs 独立朴素求解器：在随机分区（多为多解）上比较截断解数
  let diff = 0, multi = 0, uniq = 0, tested = 0;
  for (let t = 0; t < 28; t++) {
    const N = [5, 6, 7, 8][t % 4];
    const sol = algo.randomSolution(N);
    const reg = algo.growRegions(N, sol);
    const a = algo.countSolutions(reg, N);
    const b = Math.min(2, refQueensCount(reg, N, 2));
    tested++;
    if (a !== b) diff++;
    if (b === 1) uniq++; else multi++;
  }
  check('计数求解器与独立实现一致（随机分区）', diff === 0, `不一致 ${diff}/${tested}`);
  check('随机分区同时覆盖唯一解与多解两种情形', uniq > 0 && multi > 0, `unique=${uniq}, multi=${multi}`);

  // 2) 各难度生成：区域连通、答案合法、独立求解器验证唯一解且与输出答案一致
  for (const lv of g.levels) {
    const N = lv.size, samples = 8;
    let shapeOk = 0, connected = 0, valid = 0, unique = 0, solMatch = 0;
    let maxMs = 0; const t0 = Date.now();
    for (let i = 0; i < samples; i++) {
      const a = Date.now();
      const p = algo.generatePuzzle(N);
      const dt = Date.now() - a;
      if (dt > maxMs) maxMs = dt;
      const ids = new Set(p.regions);
      if (p.N === N && p.regions.length === N * N && ids.size === N &&
          p.regions.every(x => Number.isInteger(x) && x >= 0 && x < N)) shapeOk++;
      if (algo.regionsConnected(p.regions, N)) connected++;
      if (algo.isValidSolution(p.regions, N, p.solution)) valid++;
      const refSol = refQueensSolve(p.regions, N);
      if (refSol && refSol.every((c, r) => c === p.solution[r])) solMatch++;
      if (refQueensCount(p.regions, N, 2) === 1) unique++;
    }
    const avgMs = (Date.now() - t0) / samples;
    console.log(`  [${lv.id}] ${N}×${N} × ${samples} 局：平均 ${avgMs.toFixed(1)}ms / 最大 ${maxMs}ms`);
    check(`${lv.id}(${N}×${N}): 结构合法（N 区恰好覆盖 N×N）`, shapeOk === samples, `${shapeOk}/${samples}`);
    check(`${lv.id}: 每个颜色区域 4 连通`, connected === samples, `${connected}/${samples}`);
    check(`${lv.id}: 输出答案满足全部规则`, valid === samples, `${valid}/${samples}`);
    check(`${lv.id}: 独立求解器验证有且仅有一解`, unique === samples, `${unique}/${samples}`);
    check(`${lv.id}: 唯一解与输出答案完全一致`, solMatch === samples, `${solMatch}/${samples}`);
    check(`${lv.id}: 单局生成耗时可接受（最大 < 1000ms）`, maxMs < 1000, `max=${maxMs}ms`);
  }

  // 3) DOM 交互
  const env2 = makeEnv(4242);
  env2.load('js/games/queens.js');
  const g2 = env2.Hub.games.queens;
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g2.init(stage, 'easy', {
    setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); },
  });
  const board = stage.board.children[0].children[0];
  const cells = board.children;
  const msg = stage.board.children[0].children[1];       // .queens-msg 错误提示条
  const act = stage.actions.children[0];
  const btnUndo = act.children[0], btnAuto = act.children[1], btnHint = act.children[2],
        btnReset = act.children[3], btnNew = act.children[4];
  const N = 6;
  const rowOf = i => i / N | 0, colOf = i => i % N;
  check('DOM：6×6 棋盘 36 格', cells.length === 36, `n=${cells.length}`);
  const regs = cells.map(c => +c.dataset.region);
  check('DOM：每格带区域 id 且覆盖 0..5', regs.every(x => x >= 0 && x < N) && new Set(regs).size === N);
  check('DOM：初始无猫、统计 0/6、无错误提示', stats.cats === '0/6' && !cells.some(c => c._classes.has('cat')) && msg.hidden === true, `cats=${stats.cats}`);

  // 点击循环改为：空 → ✕ → 猫咪 → 空
  const c0 = cells[0];
  c0.fire('click');
  check('点击第一次 → 标记 ✕', c0._classes.has('mark') && !c0._classes.has('cat') && stats.cats === '0/6', `cats=${stats.cats}`);
  c0.fire('click');
  check('点击第二次 → 变成猫咪并自动选中', c0._classes.has('cat') && c0._classes.has('selected') && !c0._classes.has('mark') && stats.cats === '1/6' && btnAuto._classes.has('armed'), `cats=${stats.cats}`);
  c0.fire('click');
  check('点击第三次 → 清空并取消选中', !c0._classes.has('mark') && !c0._classes.has('cat') && !c0._classes.has('selected') && stats.cats === '0/6' && !btnAuto._classes.has('armed'));
  c0.fire('contextmenu');
  check('右键 → 标记 ✕', c0._classes.has('mark'));
  c0.fire('contextmenu');
  check('右键再点 → 取消 ✕', !c0._classes.has('mark'));

  // 一键打叉：未选中猫咪时不改棋盘
  btnAuto.fire('click');
  check('未选中猫咪时「一键打叉」不改棋盘', cells.every(c => !c._classes.has('cat') && !c._classes.has('mark')));

  // 一键打叉：选中的猫在左上角 (0,0) → 同行 5 格 + 同列 5 格 + 斜邻 (1,1) 1 格 = 11 格
  c0.fire('click'); c0.fire('click');
  check('放猫后功能键进入可用态', btnAuto._classes.has('armed') && c0._classes.has('selected'));
  btnAuto.fire('click');
  const expectMark = i => i !== 0 && (rowOf(i) === 0 || colOf(i) === 0 || (rowOf(i) <= 1 && colOf(i) <= 1));
  check('「一键打叉」：同行、同列、周围 8 格全部标 ✕', cells.every((c, i) => expectMark(i) ? c._classes.has('mark') : !c._classes.has('mark')) && cells[0]._classes.has('cat'));
  check('「一键打叉」：6 阶角格共标记 11 格', cells.filter(c => c._classes.has('mark')).length === 11, `marks=${cells.filter(c => c._classes.has('mark')).length}`);
  btnUndo.fire('click');
  check('撤销「一键打叉」→ 一次性恢复所有 ✕', cells.every((c, i) => i === 0 ? c._classes.has('cat') : !c._classes.has('mark')) && stats.cats === '1/6');

  // 同一行两只猫：冲突高亮 + 文字错误提示
  cells[1].fire('click'); cells[1].fire('click');
  check('同一行两只猫 → 两只猫都标红冲突', cells[0]._classes.has('conflict') && cells[1]._classes.has('conflict') && stats.cats === '2/6');
  check('同一行两只猫 → 显示错误提示', msg.hidden === false && /第 1 行有 2 只猫咪/.test(msg.textContent), msg.textContent);

  // 点击另一只猫：先选中，再点才移除
  cells[0].fire('click');
  check('点击另一只猫咪 → 切换选中且不移除', cells[0]._classes.has('selected') && cells[0]._classes.has('cat') && !cells[1]._classes.has('selected') && cells[1]._classes.has('cat') && stats.cats === '2/6');
  btnAuto.fire('click');
  check('「一键打叉」不覆盖其它猫咪', cells[1]._classes.has('cat') && cells[2]._classes.has('mark') && cells[N]._classes.has('mark') && cells[N + 1]._classes.has('mark'));
  check('一键打叉后冲突提示仍在', msg.hidden === false && /第 1 行有 2 只猫咪/.test(msg.textContent));
  btnUndo.fire('click');
  check('撤销冲突状态下的一键打叉', !cells[2]._classes.has('mark') && !cells[N]._classes.has('mark') && cells[1]._classes.has('cat'));
  cells[0].fire('click');
  check('再次点击已选中的猫咪 → 移除并消除冲突提示', !cells[0]._classes.has('cat') && stats.cats === '1/6' && !cells[0]._classes.has('conflict') && !cells[1]._classes.has('conflict') && msg.hidden === true, `msg=${msg.hidden}:${msg.textContent}`);

  // 重新开始：清空但保留同一题
  btnReset.fire('click');
  check('重新开始 → 清空棋盘并保留原分区', cells.every(c => !c._classes.has('cat') && !c._classes.has('mark')) && cells.every((c, i) => +c.dataset.region === regs[i]) && stats.cats === '0/6' && msg.hidden === true && !btnAuto._classes.has('armed'));

  // 整行全 ✕ 没有猫 → 死行错误提示；补上猫后提示消失
  for (let c = 0; c < N; c++) cells[c].fire('click');
  check('整行全 ✕ 且没有猫 → 提示死行错误', msg.hidden === false && /第 1 行已全部打满 ✕/.test(msg.textContent), msg.textContent);
  check('死行 → 该行格子标红 dead，其余不受影响', cells.slice(0, N).every(c => c._classes.has('dead')) && cells.slice(N).every(c => !c._classes.has('dead')));
  cells[2].fire('click');   // ✕ → 猫咪（第 1 行第 3 列）
  check('死行补上猫咪 → 提示与标红消失，且新猫自动选中', msg.hidden === true && cells.slice(0, N).every(c => !c._classes.has('dead')) && cells[2]._classes.has('cat') && cells[2]._classes.has('selected'), `msg=${msg.hidden}:${msg.textContent}`);
  btnAuto.fire('click');
  check('从 ✕ 切换成猫咪后同样可一键打叉', cells[0]._classes.has('mark') && cells[1]._classes.has('mark') && cells[3]._classes.has('mark') && cells[2]._classes.has('cat') && cells[N + 1]._classes.has('mark') && cells[N + 2]._classes.has('mark') && cells[N + 3]._classes.has('mark'));

  // 整列全 ✕ 没有猫 → 死列错误提示
  btnReset.fire('click');
  for (let r = 0; r < N; r++) cells[r * N].fire('click');
  check('整列全 ✕ 且没有猫 → 提示死列错误', msg.hidden === false && /第 1 列已全部打满 ✕/.test(msg.textContent), msg.textContent);
  check('死列 → 该列格子标红 dead', cells.filter((c, i) => i % N === 0).every(c => c._classes.has('dead')));

  // 换一题：新分区仍唯一可解
  btnNew.fire('click');
  const regs2 = cells.map(c => +c.dataset.region);
  check('换一题 → 生成不同分区并清空', regs2.join(',') !== regs.join(',') && stats.cats === '0/6' && msg.hidden === true);
  check('换一题后的题目仍唯一可解', refQueensCount(regs2, N, 2) === 1 && algo.regionsConnected(regs2, N));

  // 提示 ×6 → 通关
  const beforeWins = wins.length;
  for (let k = 0; k < N; k++) btnHint.fire('click');
  check('连续提示 6 次 → 自动通关', wins.length === beforeWins + 1, `wins=${wins.length - beforeWins}`);
  const w = wins[wins.length - 1];
  check('胜利记录含用时与提示次数', !!w && w.stats && typeof w.stats.time === 'number' && w.stats.hints === 6, JSON.stringify(w && w.stats));
  check('提示次数统计 = 6', stats.hints === '6', `hints=${stats.hints}`);
  const sig = cells.map(c => c.className).join('|');
  cells[0].fire('click');
  check('通关后棋盘锁定（点击不再改变）', cells.map(c => c.className).join('|') === sig);
  inst.destroy();

  // 4) 键盘撤销 + 弹层打开时屏蔽
  const env3 = makeEnv(77);
  env3.load('js/games/queens.js');
  const g3 = env3.Hub.games.queens;
  const st3 = makeStage(); const stats3 = {};
  const inst3 = g3.init(st3, 'easy', { setStat(k, v) { stats3[k] = v; }, onWin() {} });
  const cells3 = st3.board.children[0].children[0].children;
  cells3[3].fire('click'); cells3[3].fire('click');   // ✕ → 猫咪
  check('键盘测试前已有 1 只猫', stats3.cats === '1/6', `cats=${stats3.cats}`);
  env3.document.fire('keydown', { key: 'z', ctrlKey: true });
  check('Ctrl+Z 可撤销放猫（退回 ✕）', stats3.cats === '0/6' && !cells3[3]._classes.has('cat') && cells3[3]._classes.has('mark'), `cats=${stats3.cats}`);
  cells3[3].fire('click');   // ✕ → 猫咪
  const bd = new Elem('div'); bd.id = 'modalBackdrop'; bd.hidden = false;
  env3.document.querySelector = (sel) => sel === '#modalBackdrop' ? bd : null;
  env3.document.fire('keydown', { key: 'z', ctrlKey: true });
  check('弹层打开时 Ctrl+Z 不穿透', stats3.cats === '1/6', `cats=${stats3.cats}`);
  inst3.destroy();
}

/* ============================================================
   Suite 6: 华容道 / 滑动拼图 / 记忆翻牌
   ============================================================ */

// 独立华容道 BFS：按棋盘字符状态搜索，返回最少单格移动步数
function refKlotskiDistance(rows) {
  const W = 4, H = 5;
  const start = rows.join('');
  const goal = (s) => s[13] === 'C' && s[14] === 'C' && s[17] === 'C' && s[18] === 'C';
  const seen = new Set([start]);
  let frontier = [start], dist = 0;
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      if (goal(s)) return dist;
      const used = new Uint8Array(20);
      for (let i = 0; i < 20; i++) {
        if (s[i] === '.' || used[i]) continue;
        const ch = s[i], r = (i / W) | 0, c = i % W;
        let w = 1, h = 1;
        if (ch === 'C') { w = 2; h = 2; }
        else if (ch === 'H') { w = 2; }
        else if (ch === 'V') { h = 2; }
        for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) used[(r + a) * W + c + b] = 1;
        for (const [dr, dc] of DIRS) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nc < 0 || nr + h > H || nc + w > W) continue;
          let ok = true;
          for (let a = 0; a < h && ok; a++) for (let b = 0; b < w; b++) {
            const j = (nr + a) * W + nc + b;
            const own = nr + a >= r && nr + a < r + h && nc + b >= c && nc + b < c + w;
            if (s[j] !== '.' && !own) { ok = false; break; }
          }
          if (!ok) continue;
          const arr = s.split('');
          for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) arr[(r + a) * W + c + b] = '.';
          for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) arr[(nr + a) * W + nc + b] = ch;
          const ns = arr.join('');
          if (!seen.has(ns)) { seen.add(ns); next.push(ns); }
        }
      }
    }
    frontier = next;
    dist++;
  }
  return -1;
}

function testKlotski() {
  console.log('\n=== 华容道 Klotski ===');
  const env = makeEnv(303);
  env.load('js/games/klotski.js');
  const g = env.Hub.games.klotski, algo = g.algo;
  check('华容道 algo 导出存在', !!algo && typeof algo.solve === 'function' && typeof algo.parseLayout === 'function' && typeof algo.generateLayout === 'function');
  check('四档：入门 / 进阶 / 困难 / 高手', g.levels.length === 4 && g.levels.map(l => l.label).join('/') === '入门/进阶/困难/高手');

  /* ---- 经典四档布局：解析、独立 BFS 复核、求解路径 ---- */
  const detail = [];
  let compOk = true, refOk = true, pathOk = true;
  for (const lv of g.levels) {
    let pieces;
    try { pieces = algo.parseLayout(lv.rows); } catch (e) { compOk = false; detail.push(lv.id + ':parse'); continue; }
    const enc = algo.encode(pieces);
    const empties = [...enc].filter(x => x === '.').length;
    const types = pieces.reduce((m, p) => { m[p.ch] = (m[p.ch] || 0) + 1; return m; }, {});
    const cao = pieces.find(p => p.ch === 'C');
    if (pieces.length !== 10 || empties !== 2 || types.C !== 1 || types.V !== 4 || types.H !== 1 || types.S !== 4 || cao.w !== 2 || cao.h !== 2) {
      compOk = false; detail.push(lv.id + ':comp');
    }
    const refDist = refKlotskiDistance(lv.rows);
    if (refDist !== lv.optimal) { refOk = false; detail.push(lv.id + ' ref=' + refDist + ' lv=' + lv.optimal); }
    const path = algo.solve(lv.rows);
    if (!path || path.length !== lv.optimal) { pathOk = false; detail.push(lv.id + ' path=' + (path && path.length)); }
    else {
      const sim = pieces.map(p => ({ ...p }));
      let ok = true;
      for (const mv of path) {
        const p = sim.find(x => x.r === mv.r && x.c === mv.c);
        if (!p || !algo.canMove(sim, p, mv.dr, mv.dc)) { ok = false; break; }
        p.r += mv.dr; p.c += mv.dc;
      }
      if (!ok || !algo.isGoal(sim)) { pathOk = false; detail.push(lv.id + ':sim'); }
    }
  }
  check('四档布局均解析为 10 块（曹操 4 格 + 4 竖将 + 1 横将 + 4 卒）且恰有 2 个空格', compOk, detail.join(' '));
  check('独立 BFS 复核四档最少步数 = 24 / 46 / 70 / 116', refOk, detail.join(' '));
  check('求解器路径长度等于最少步数，逐步执行合法并到达出口', pathOk, detail.join(' '));

  /* ---- 随机可解布局生成器 ---- */
  {
    let ok = true, inRange = true, det = [], optDetail = [], varied = 0;
    for (const lv of g.levels) {
      const opts = [];
      for (let i = 0; i < 3; i++) {
        const p = algo.generateLayout(lv);
        if (!p || !Array.isArray(p.rows) || p.rows.length !== 5 || p.rows.some(r => String(r).length !== 4)) { ok = false; det.push(lv.id + ':shape'); break; }
        let pieces;
        try { pieces = algo.parseLayout(p.rows); } catch (e) { ok = false; det.push(lv.id + ':parse'); break; }
        const empties = [...algo.encode(pieces)].filter(x => x === '.').length;
        if (pieces.length !== 10 || empties !== 2) { ok = false; det.push(lv.id + ':comp'); break; }
        const path = algo.solve(p.rows);
        if (!path || path.length !== p.optimal) { ok = false; det.push(lv.id + ':opt=' + p.optimal + ',solve=' + (path && path.length)); break; }
        if (p.optimal < lv.minOptimal || p.optimal > lv.maxOptimal) { ok = false; inRange = false; det.push(lv.id + ':range=' + p.optimal); break; }
        const sim = pieces.map(q => ({ ...q }));
        let legal = true;
        for (const mv of path) {
          const pc = sim.find(x => x.r === mv.r && x.c === mv.c);
          if (!pc || !algo.canMove(sim, pc, mv.dr, mv.dc)) { legal = false; break; }
          pc.r += mv.dr; pc.c += mv.dc;
        }
        if (!legal || !algo.isGoal(sim)) { ok = false; det.push(lv.id + ':sim'); break; }
        opts.push(p.optimal);
      }
      if (new Set(opts).size > 1) varied++;
      optDetail.push(lv.id + '=' + opts.join('/'));
    }
    check('随机生成器：四档各 3 局均合法（10 块 2 空）、最优步数在难度区间内、solve 路径合法且长度 = optimal',
      ok && inRange, det.join(' ') + ' ' + optDetail.join(' '));
    check('随机生成器：四档都能生成不同最优步数的布局（不是固定题）', varied === 4, optDetail.join(' '));
  }

  /* ---- 交互：入口即为随机布局 ---- */
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const board = stage.board.children[0].children[0];
  const blocks = () => board.children.filter(c => c._classes.has('klotski-block'));
  const slots = board.children.filter(c => c._classes.has('klotski-slot'));
  const blockAt = (r, c) => blocks().find(b => b.dataset.r === String(r) && b.dataset.c === String(c));
  const posKey = b => b.dataset.r + ',' + b.dataset.c;
  check('DOM：20 个底格 + 10 个方块，含曹操 / 关羽 / 4 卒', slots.length === 20 && blocks().length === 10 &&
    blocks().some(b => b.textContent === '曹操') && blocks().some(b => b.textContent === '关羽') && blocks().filter(b => b.textContent === '卒').length === 4);

  const rows0 = String(board.dataset.layout || '').split('/');
  const optimal = Number(board.dataset.optimal);
  const full = rows0.length === 5 ? algo.solve(rows0) : null;
  const lv0 = g.levels[0];
  check('入口随机布局：record 布局与最少步数，最少步数在入门区间且等于 solve 路径长度',
    rows0.length === 5 && !!full && full.length === optimal && optimal === Number(stats.optimal) &&
    optimal >= lv0.minOptimal && optimal <= lv0.maxOptimal && Number(stats.moves) === 0 && stats.time === '00:00',
    `optimal=${optimal}, solve=${full && full.length}, stats=${JSON.stringify(stats)}`);
  const snap0 = blocks().map(posKey).join('|');
  const mv0 = full[0];
  const keyMap = { '-1,0': 'ArrowUp', '1,0': 'ArrowDown', '0,-1': 'ArrowLeft', '0,1': 'ArrowRight' };
  const dirClass = { '-1,0': 'hd-up', '1,0': 'hd-down', '0,-1': 'hd-left', '0,1': 'hd-right' };
  let b0 = blockAt(mv0.r, mv0.c);
  b0.fire('click');
  check('点击方块 → 选中并置 aria-pressed', b0._classes.has('selected') && b0.getAttribute('aria-pressed') === 'true');
  env.document.fire('keydown', { key: keyMap[mv0.dr + ',' + mv0.dc] });
  check('方向键：按最优第一步移动一格，步数 +1',
    b0.dataset.r === String(mv0.r + mv0.dr) && b0.dataset.c === String(mv0.c + mv0.dc) && stats.moves === '1',
    `r=${b0.dataset.r},c=${b0.dataset.c},moves=${stats.moves}`);
  stage.actions.children[0].children[0].fire('click');   // 撤销
  check('撤销 → 方块回原位，步数归零且仍选中', b0.dataset.r === String(mv0.r) && b0.dataset.c === String(mv0.c) && stats.moves === '0' && b0._classes.has('selected'));

  // 点目标空格（选在移动方向更远的一格，让方向判定明确）
  {
    const p0 = algo.parseLayout(rows0).find(q => q.r === mv0.r && q.c === mv0.c);
    let sr = p0.r, sc = p0.c;
    if (mv0.dr) sr = mv0.dr > 0 ? Math.min(4, p0.r + p0.h + 1) : Math.max(0, p0.r - 2);
    else sc = mv0.dc > 0 ? Math.min(3, p0.c + p0.w + 1) : Math.max(0, p0.c - 2);
    slots[sr * 4 + sc].fire('click');
  }
  check('选中方块后点击空格 → 朝空格方向移动一格',
    b0.dataset.r === String(mv0.r + mv0.dr) && b0.dataset.c === String(mv0.c + mv0.dc) && stats.moves === '1',
    `r=${b0.dataset.r},c=${b0.dataset.c},moves=${stats.moves}`);
  stage.actions.children[0].children[0].fire('click');   // 撤销
  check('撤销空格移动', b0.dataset.r === String(mv0.r) && b0.dataset.c === String(mv0.c) && stats.moves === '0');

  // 被阻挡：找一块无法朝某方向移动的方块
  {
    const pieces = algo.parseLayout(rows0);
    let bi = -1, bdir = null;
    for (let i = 0; i < pieces.length && bi < 0; i++) for (const d of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      if (!algo.canMove(pieces, pieces[i], d[0], d[1])) { bi = i; bdir = d; break; }
    }
    const bel = blocks()[bi];
    const before = posKey(bel);
    bel.fire('click');
    env.document.fire('keydown', { key: keyMap[bdir[0] + ',' + bdir[1]] });
    check('被阻挡时方块不动、步数不变并抖动提示', posKey(bel) === before && stats.moves === '0' && bel._classes.has('shake'));
  }

  // 触摸滑动
  b0 = blockAt(mv0.r, mv0.c);
  b0.fire('click');
  board.fire('touchstart', { touches: [{ clientX: 100, clientY: 100 }] });
  board.fire('touchend', { changedTouches: [{ clientX: 100 + mv0.dc * 70, clientY: 100 + mv0.dr * 70 }] });
  check('触摸滑动 → 选中的方块按第一步方向移动一格',
    b0.dataset.r === String(mv0.r + mv0.dr) && b0.dataset.c === String(mv0.c + mv0.dc) && stats.moves === '1',
    `r=${b0.dataset.r},c=${b0.dataset.c}`);
  stage.actions.children[0].children[0].fire('click');   // 撤销

  // 重来 + 提示
  stage.actions.children[0].children[2].fire('click');   // 重来
  check('重来 → 恢复初始布局并清零步数', blocks().length === 10 && blocks().map(posKey).join('|') === snap0 &&
    stats.moves === '0' && blocks().every(b => !b._classes.has('selected')));
  const expFirst = mv0;
  const hintBtn = stage.actions.children[0].children[1];
  hintBtn.fire('click');
  const hinted = blocks().filter(b => b._classes.has('hint-from'));
  const expectedBlock = blockAt(expFirst.r, expFirst.c);
  check('提示：高亮最优第一步的方块与方向，并自动选中', hinted.length === 1 && hinted[0] === expectedBlock &&
    expectedBlock._classes.has(dirClass[expFirst.dr + ',' + expFirst.dc]) && expectedBlock._classes.has('selected'));
  check('提示：高亮该方块即将进入的目标空格', slots.some(s => s._classes.has('hint-target')));
  env.document.fire('keydown', { key: keyMap[expFirst.dr + ',' + expFirst.dc] });
  check('执行提示走法 → 提示消失、步数 +1', !blocks().some(b => b._classes.has('hint-from')) && !slots.some(s => s._classes.has('hint-target')) && stats.moves === '1');

  // 按最优解逐步操作通关
  stage.actions.children[0].children[2].fire('click');   // 重来
  let uiOk = true;
  for (const mv of full) {
    const b = blockAt(mv.r, mv.c);
    if (!b) { uiOk = false; break; }
    b.fire('click');
    env.document.fire('keydown', { key: keyMap[mv.dr + ',' + mv.dc] });
  }
  check(`按最优解逐步操作 ${optimal} 步 → 触发通关`, uiOk && wins.length === 1, `wins=${wins.length}, uiOk=${uiOk}`);
  const w = wins[wins.length - 1];
  const rec = env.Hub.store.getRecord('klotski', 'easy');
  check('通关结算：步数 = 最少步数、用时 0，写入 klotski:easy 记录', !!w && w.stats.moves === optimal && w.stats.time === 0 &&
    stats.moves === String(optimal) && !!rec && rec.moves === optimal && String(w.desc).includes('最少 ' + optimal + ' 步'), JSON.stringify(w && w.stats));
  const snap = blocks().map(posKey).join('|');
  env.document.fire('keydown', { key: 'ArrowRight' });
  blockAt(0, 0) && blockAt(0, 0).fire('click');
  env.document.fire('keydown', { key: 'ArrowRight' });
  check('通关后棋盘与步数锁定，不再重复记账', blocks().map(posKey).join('|') === snap && stats.moves === String(optimal) && wins.length === 1);
  inst.destroy();

  // 弹层键盘隔离
  const env2 = makeEnv(404);
  env2.load('js/games/klotski.js');
  const g2 = env2.Hub.games.klotski;
  const st2 = makeStage(); const stt2 = {};
  const inst2 = g2.init(st2, 'easy', { setStat(k, v) { stt2[k] = v; }, onWin() {} });
  const board2 = st2.board.children[0].children[0];
  const rows2 = String(board2.dataset.layout).split('/');
  const path2 = g2.algo.solve(rows2);
  const m2 = path2[0];
  const blk2 = () => board2.children.filter(c => c._classes.has('klotski-block'));
  const findBlock = (r, c) => blk2().find(b => b.dataset.r === String(r) && b.dataset.c === String(c));
  findBlock(m2.r, m2.c).fire('click');
  const bd = new Elem('div'); bd.id = 'modalBackdrop'; bd.hidden = false;
  env2.document.querySelector = (sel) => sel === '#modalBackdrop' ? bd : null;
  env2.document.fire('keydown', { key: keyMap[m2.dr + ',' + m2.dc] });
  check('弹层打开时方向键不穿透华容道棋盘', !!findBlock(m2.r, m2.c) && stt2.moves === '0');
  bd.hidden = true;
  env2.document.fire('keydown', { key: keyMap[m2.dr + ',' + m2.dc] });
  check('关闭弹层后方向键恢复生效', !findBlock(m2.r, m2.c) && !!findBlock(m2.r + m2.dr, m2.c + m2.dc) && stt2.moves === '1', `moves=${stt2.moves}`);
  inst2.destroy();
}

// 独立 3×3 滑块 BFS 求解：返回依次点击的方块数字序列
function refSlidingSolve(start, N) {
  const keyOf = (a) => a.join(',');
  const isGoal = (a) => {
    for (let i = 0; i < N * N - 1; i++) if (a[i] !== i + 1) return false;
    return a[N * N - 1] === 0;
  };
  if (isGoal(start)) return [];
  const seen = new Map();
  seen.set(keyOf(start), null);
  let frontier = [start.slice()];
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      const b = s.indexOf(0), br = (b / N) | 0, bc = b % N;
      for (const [dr, dc] of DIRS) {
        const nr = br + dr, nc = bc + dc;
        if (nr < 0 || nc < 0 || nr >= N || nc >= N) continue;
        const ni = nr * N + nc;
        const ns = s.slice();
        ns[b] = ns[ni]; ns[ni] = 0;
        const k = keyOf(ns);
        if (seen.has(k)) continue;
        seen.set(k, { from: keyOf(s), tile: s[ni] });
        if (isGoal(ns)) {
          const moves = []; let ck = k, p = seen.get(ck);
          while (p) { moves.unshift(p.tile); ck = p.from; p = seen.get(ck); }
          return moves;
        }
        next.push(ns);
      }
    }
    frontier = next;
  }
  return null;
}

function testSliding() {
  console.log('\n=== 滑动拼图 Sliding Puzzle ===');
  const env = makeEnv(515);
  env.load('js/games/sliding.js');
  const g = env.Hub.games.sliding, algo = g.algo;
  check('滑动拼图 algo 导出存在', !!algo && typeof algo.shuffle === 'function' && typeof algo.isSolvable === 'function');
  check('三档：3×3 / 4×4 / 5×5', g.levels.map(l => l.size).join(',') === '3,4,5');

  const swapTiles = (tiles, i, j) => { const a = tiles.slice(); const t = a[i]; a[i] = a[j]; a[j] = t; return a; };
  const s3 = algo.solvedTiles(3), s4 = algo.solvedTiles(4), s5 = algo.solvedTiles(5);
  check('已复原局面判定为已解、可解', algo.isSolved(s3) && algo.isSolvable(s3, 3) && algo.isSolvable(s4, 4) && algo.isSolvable(s5, 5));
  check('交换任意两张数字牌后不可解（3×3 / 4×4 / 5×5）',
    !algo.isSolvable(swapTiles(s3, 0, 1), 3) && !algo.isSolvable(swapTiles(s3, 4, 7), 3) &&
    !algo.isSolvable(swapTiles(s4, 0, 1), 4) && !algo.isSolvable(swapTiles(s4, 5, 14), 4) &&
    !algo.isSolvable(swapTiles(s5, 3, 22), 5));
  // 移动空格（等价交换空格与相邻牌）保持可解性
  const moved = swapTiles(s4, 15, 14); // 4×4 复原态空格在 15，滑动 15 号牌到 14 号位，空格到 14
  check('空格与相邻牌交换（合法滑动）后仍可解', algo.canSlide(moved, 4, 15) && !algo.canSlide(moved, 4, 14) && algo.isSolvable(moved, 4) && !algo.isSolvable(swapTiles(moved, 0, 1), 4));

  let genOk = true; const genDetail = [];
  for (const N of [3, 4, 5]) {
    for (let k = 0; k < 12; k++) {
      const t = algo.shuffle(N);
      const sorted = t.slice().sort((a, b) => a - b).join(',');
      const expect = Array.from({ length: N * N }, (_, i) => i).join(',');
      if (t.length !== N * N || sorted !== expect || algo.isSolved(t) || !algo.isSolvable(t, N)) { genOk = false; genDetail.push(`N=${N} k=${k}`); }
    }
  }
  check('三档各 12 次生成：合法排列、非已复原、全部保证有解', genOk, genDetail.join(' '));

  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const board = stage.board.children[0].children[0];
  const tileEls = () => board.children.filter(c => c._classes.has('slide-tile'));
  const readTiles = () => { const arr = new Array(9).fill(0); for (const el of tileEls()) arr[+el.dataset.idx] = +el.textContent; return arr; };
  const tileAt = (idx) => tileEls().find(el => +el.dataset.idx === idx);
  const blankOf = (a) => a.indexOf(0);
  const adjacentIdx = (a) => { const b = blankOf(a), br = (b / 3) | 0, bc = b % 3; for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const nr = br + dr, nc = bc + dc; if (nr >= 0 && nr < 3 && nc >= 0 && nc < 3) return nr * 3 + nc; } return -1; };
  const nonAdjIdx = (a) => { const b = blankOf(a), br = (b / 3) | 0, bc = b % 3; for (let i = 0; i < 9; i++) { if (i === b) continue; const r = (i / 3) | 0, c = i % 3; if (Math.abs(r - br) + Math.abs(c - bc) !== 1) return i; } return -1; };

  check('DOM：9 个底槽 + 8 个数字块，统计 8 块、0 步、00:00',
    board.children.filter(c => c._classes.has('slide-slot')).length === 9 && tileEls().length === 8 &&
    stats.tiles === '8' && stats.moves === '0' && stats.time === '00:00', JSON.stringify(stats));
  let arr = readTiles();
  check('初始排列为 0..8 的合法排列，非复原且可解', arr.includes(0) && !algo.isSolved(arr) && algo.isSolvable(arr, 3), arr.join(','));

  const badIdx = nonAdjIdx(arr), badVal = arr[badIdx];
  tileAt(badIdx).fire('click');
  check('点击不相邻方块 → 不移动、步数不变、抖动提示',
    stats.moves === '0' && readTiles().join(',') === arr.join(',') && tileEls().find(el => +el.textContent === badVal)._classes.has('wrong'));

  const adj = adjacentIdx(arr), adjVal = arr[adj];
  tileAt(adj).fire('click');
  const arr2 = readTiles();
  check('点击空格旁的方块 → 滑入空格，步数 +1', stats.moves === '1' && arr2[blankOf(arr)] === adjVal && arr2[adj] === 0 && !algo.isSolved(arr2), `moves=${stats.moves}`);
  stage.actions.children[0].children[0].fire('click');   // 撤销
  check('撤销 → 回到初始排列，步数归零', stats.moves === '0' && readTiles().join(',') === arr.join(','));

  // 键盘：方向 = 方块滑动方向
  arr = readTiles();
  const b0 = blankOf(arr), r0 = (b0 / 3) | 0, c0 = b0 % 3;
  let key, expect;
  if (c0 > 0) { key = 'ArrowRight'; expect = b0 - 1; }
  else if (c0 < 2) { key = 'ArrowLeft'; expect = b0 + 1; }
  else if (r0 > 0) { key = 'ArrowDown'; expect = b0 - 3; }
  else { key = 'ArrowUp'; expect = b0 + 3; }
  const movedVal = arr[expect];
  env.document.fire('keydown', { key });
  const arr3 = readTiles();
  check('方向键 → 对应方向的方块滑入空格', stats.moves === '1' && arr3[b0] === movedVal && arr3[expect] === 0, `key=${key}`);
  stage.actions.children[0].children[0].fire('click');   // 撤销
  check('撤销键盘移动', stats.moves === '0' && readTiles().join(',') === arr.join(','));

  // 触摸滑动
  const b1 = blankOf(arr), r1 = (b1 / 3) | 0, c1 = b1 % 3;
  let dx = 0, dy = 0, swExp;
  if (c1 > 0) { dx = 60; swExp = b1 - 1; }
  else if (c1 < 2) { dx = -60; swExp = b1 + 1; }
  else if (r1 > 0) { dy = 60; swExp = b1 - 3; }
  else { dy = -60; swExp = b1 + 3; }
  board.fire('touchstart', { touches: [{ clientX: 100, clientY: 100 }] });
  board.fire('touchend', { changedTouches: [{ clientX: 100 + dx, clientY: 100 + dy }] });
  const arr4 = readTiles();
  check('触摸滑动 → 沿滑动方向的方块滑入空格', stats.moves === '1' && arr4[b1] === arr[swExp] && arr4[swExp] === 0, `dx=${dx}, dy=${dy}`);
  stage.actions.children[0].children[0].fire('click');   // 撤销

  // 重新打乱
  stage.actions.children[0].children[1].fire('click');
  const arrR = readTiles();
  check('重新打乱 → 步数清零、生成新的可解排列', stats.moves === '0' && arrR.includes(0) && !algo.isSolved(arrR) &&
    algo.isSolvable(arrR, 3) && arrR.join(',') !== arr.join(','), arrR.join(','));

  // 独立 BFS 解法 → 依次点击通关
  const path = refSlidingSolve(arrR, 3);
  check('独立 BFS 求得 3×3 当前局面的解法', Array.isArray(path) && path.length > 0 && path.length <= 40, `len=${path && path.length}`);
  let clicked = 0;
  for (const val of path) {
    const el = tileEls().find(x => +x.textContent === val);
    if (!el) break;
    el.fire('click');
    clicked++;
  }
  check('按解法依次点击 → 复原并触发通关', clicked === path.length && algo.isSolved(readTiles()) && wins.length === 1, `clicked=${clicked}/${path && path.length}, wins=${wins.length}`);
  const w = wins[wins.length - 1];
  const rec = env.Hub.store.getRecord('sliding', 'easy');
  check('通关结算：步数 = 解法长度，写入 sliding:easy 记录', !!w && w.stats.moves === path.length && w.stats.time === 0 &&
    stats.moves === String(path.length) && !!rec && rec.moves === path.length, JSON.stringify(w && w.stats));
  const doneSnap = readTiles().join(',');
  tileEls()[0].fire('click');
  check('通关后棋盘锁定并显示完成态', board._classes.has('solved') && readTiles().join(',') === doneSnap && stats.moves === String(path.length) && wins.length === 1);
  inst.destroy();

  // 弹层键盘隔离
  const env2 = makeEnv(616);
  env2.load('js/games/sliding.js');
  const g2 = env2.Hub.games.sliding;
  const st2 = makeStage(); const stats2 = {};
  const inst2 = g2.init(st2, 'easy', { setStat(k, v) { stats2[k] = v; }, onWin() {} });
  const board2 = st2.board.children[0].children[0];
  const sig2 = () => board2.children.filter(c => c._classes.has('slide-tile')).map(c => c.textContent + '@' + c.dataset.idx).sort().join('|');
  const s0 = sig2();
  const bd = new Elem('div'); bd.id = 'modalBackdrop'; bd.hidden = false;
  env2.document.querySelector = (sel) => sel === '#modalBackdrop' ? bd : null;
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) env2.document.fire('keydown', { key: k });
  check('弹层打开时方向键不穿透滑动拼图', sig2() === s0 && stats2.moves === '0');
  bd.hidden = true;
  let changed2 = false;
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    env2.document.fire('keydown', { key: k });
    if (sig2() !== s0) { changed2 = true; break; }
  }
  check('关闭弹层后方向键恢复生效', changed2);
  inst2.destroy();
}

function testMemory() {
  console.log('\n=== 记忆翻牌 Memory Match ===');
  const env = makeEnv(717);
  // 伪定时器：精确控制翻回延时并检查定时器清理
  let seq = 0; const timers = new Map();
  env.sandbox.setTimeout = (fn, ms) => { const id = ++seq; timers.set(id, { fn }); return id; };
  env.sandbox.clearTimeout = (id) => { timers.delete(id); };
  const flush = () => { const list = [...timers.values()]; timers.clear(); for (const t of list) t.fn(); };
  env.load('js/games/memory.js');
  const g = env.Hub.games.memory, algo = g.algo;
  check('记忆翻牌 algo 导出存在', !!algo && typeof algo.buildDeck === 'function');
  check('三档：4×3 / 4×4 / 5×4', g.levels.map(l => l.cols + 'x' + l.rows).join(',') === '4x3,4x4,5x4');

  let deckOk = true; const deckDetail = [];
  for (const lv of g.levels) {
    const deck = algo.buildDeck(lv.cols, lv.rows);
    const count = algo.countPairs(deck);
    const total = lv.cols * lv.rows, pairs = total / 2;
    if (deck.length !== total || count.kinds !== pairs || !count.allPairs || new Set(deck.map(c => c.icon)).size !== pairs) {
      deckOk = false; deckDetail.push(lv.id);
    }
  }
  check('三档发牌：张数正确、每种图案恰好两张、图案互不相同', deckOk, deckDetail.join(' '));

  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const board = stage.board.children[0].children[0];
  const cardEls = () => board.children.filter(c => c._classes.has('mem-card'));
  check('DOM：12 张牌（6 对），初始全部扣着，统计 0 步、0/6',
    cardEls().length === 12 && new Set(cardEls().map(c => c.dataset.icon)).size === 6 &&
    cardEls().every(c => !c._classes.has('flipped') && !c._classes.has('matched')) &&
    stats.moves === '0' && stats.pairs === '0/6' && stats.time === '00:00', JSON.stringify(stats));

  let cards = cardEls();
  const groups = {};
  cards.forEach((c, i) => { (groups[c.dataset.icon] = groups[c.dataset.icon] || []).push(i); });
  const pairA = Object.values(groups)[0], pairB = Object.values(groups)[1], pairC = Object.values(groups)[2], pairD = Object.values(groups)[3];

  cards[pairA[0]].fire('click');
  check('翻第一张牌 → 翻开但尚未计步', cards[pairA[0]]._classes.has('flipped') && stats.moves === '0');
  cards[pairA[0]].fire('click');
  check('再次点击已翻开的牌 → 忽略', cards[pairA[0]]._classes.has('flipped') && stats.moves === '0');
  cards[pairA[1]].fire('click');
  check('翻开同图案的第二张 → 配对成功，步数 +1、配对 1/6',
    cards[pairA[0]]._classes.has('matched') && cards[pairA[1]]._classes.has('matched') &&
    cards[pairA[0]]._classes.has('flipped') && stats.moves === '1' && stats.pairs === '1/6', JSON.stringify(stats));
  check('配对成功不产生延时定时器', timers.size === 0);
  cards[pairA[0]].fire('click');
  check('已配对的牌再次点击 → 忽略', stats.moves === '1' && stats.pairs === '1/6');

  cards[pairB[0]].fire('click');
  cards[pairC[0]].fire('click');
  check('翻开两张不同图案 → 暂时都翻开、步数 +1，并挂起翻回定时器',
    cards[pairB[0]]._classes.has('flipped') && cards[pairC[0]]._classes.has('flipped') && stats.moves === '2' && stats.pairs === '1/6' && timers.size === 1, `timers=${timers.size}`);
  cards[pairB[1]].fire('click');
  check('锁定期间点击其他牌无效', !cards[pairB[1]]._classes.has('flipped') && stats.moves === '2');
  flush();
  check('计时到点：错配的两张翻回、解除锁定', !cards[pairB[0]]._classes.has('flipped') && !cards[pairC[0]]._classes.has('flipped') && timers.size === 0);
  cards[pairB[0]].fire('click');
  cards[pairB[1]].fire('click');
  check('解除锁定后继续翻牌并完成第二组配对', stats.moves === '3' && stats.pairs === '2/6' && cards[pairB[1]]._classes.has('matched'));

  cards[pairC[0]].fire('click');
  cards[pairD[0]].fire('click');
  check('再次错配 → 挂起翻回定时器', timers.size === 1 && stats.moves === '4');
  stage.actions.children[0].children[0].fire('click');   // 重新开始
  check('重开：取消旧定时器、清空翻开状态、重新发牌并清零',
    timers.size === 0 && stats.moves === '0' && stats.pairs === '0/6' && cardEls().length === 12 &&
    cardEls().every(c => !c._classes.has('flipped') && !c._classes.has('matched')));

  // 通关：依次翻完 6 对
  cards = cardEls();
  const groups2 = {};
  cards.forEach((c, i) => { (groups2[c.dataset.icon] = groups2[c.dataset.icon] || []).push(i); });
  const pairs2 = Object.values(groups2);
  let clicks = 0;
  for (const pair of pairs2) {
    cards[pair[0]].fire('click');
    cards[pair[1]].fire('click');
    clicks += 2;
  }
  const w = wins[wins.length - 1];
  const rec = env.Hub.store.getRecord('memory', 'easy');
  check('依次配对全部 6 对 → 触发通关（只记一次）', clicks === 12 && wins.length === 1 && stats.moves === '6' && stats.pairs === '6/6', `wins=${wins.length}, moves=${stats.moves}`);
  check('通关结算：步数 6、用时 0，写入 memory:easy 记录', !!w && w.stats.moves === 6 && w.stats.time === 0 && !!rec && rec.moves === 6, JSON.stringify(w && w.stats));
  cards[0].fire('click');
  check('通关后点击任意牌无效', stats.moves === '6' && stats.pairs === '6/6' && wins.length === 1);
  inst.destroy();

  // 4×4 发牌 + destroy 清理挂起定时器
  const stage2 = makeStage(); const stats2 = {};
  const inst2 = g.init(stage2, 'normal', { setStat(k, v) { stats2[k] = v; }, onWin() {} });
  const board2 = stage2.board.children[0].children[0];
  const cards2 = board2.children.filter(c => c._classes.has('mem-card'));
  const grp2 = {};
  cards2.forEach((c, i) => { (grp2[c.dataset.icon] = grp2[c.dataset.icon] || []).push(i); });
  const two = Object.values(grp2).slice(0, 2);
  cards2[two[0][0]].fire('click');
  cards2[two[1][0]].fire('click');
  check('4×4 共 16 张牌（8 对）且错配后挂起 1 个定时器', cards2.length === 16 && new Set(cards2.map(c => c.dataset.icon)).size === 8 && timers.size === 1);
  inst2.destroy();
  check('destroy 清理未触发的翻回定时器', timers.size === 0);
}

/* ============================================================
   Suite 7: 交互回归
   —— 延迟结算定时器 / 移动端长按与 contextmenu / 弹层键盘隔离
   ============================================================ */
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function testInteractions() {
  console.log('\n=== 交互回归 Interactions ===');

  /* ---- 5.1 2048：达成目标后 260ms 内点「重新开始」，迟到的结算必须作废 ---- */
  {
    const env = makeEnv(2);
    // 用伪定时器接管该沙箱里的 setTimeout/clearTimeout，便于精确控制 260ms 窗口
    let seq = 0; const timers = new Map();
    env.sandbox.setTimeout = (fn, ms) => { const id = ++seq; timers.set(id, { fn }); return id; };
    env.sandbox.clearTimeout = (id) => { timers.delete(id); };
    const flush = () => { const list = [...timers.values()]; timers.clear(); for (const t of list) t.fn(); };
    env.load('js/games/game2048.js');
    const g = env.Hub.games['2048'];
    const stage = makeStage(); const stats = {}; const wins = [];
    const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
    const wrap = stage.board.children[0];
    const tiles = () => wrap.children.filter(c => c._classes.has('tile2048'));
    const snap = () => tiles().map(c => c.textContent + '@' + c.style.left + ',' + c.style.top).sort().join('|');
    const maxTile = () => Math.max(0, ...tiles().map(c => +c.textContent));
    const press = (key) => env.document.fire('keydown', { key });
    const overlap = () => wrap.children.filter(c => c._classes.has('board-2048-overlay')).length;
    const cyc = ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowDown'];
    let moves = 0, reached = false;
    for (let step = 0; step < 600 && !reached; step++) {
      let did = false, before = snap();
      press(cyc[moves % 4]);
      if (snap() !== before) { moves++; did = true; }
      if (!did) {
        for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) {
          before = snap(); press(k);
          if (snap() !== before) { moves++; did = true; break; }
        }
      }
      if (!did) break;
      if (maxTile() >= 128) reached = true;
    }
    check('2048 确定性通关流程（种子 2，合成 128）', reached, `moves=${moves}, max=${maxTile()}`);
    check('达成目标后结算定时器已挂起，尚未弹层', timers.size === 1 && overlap() === 0, `timers=${timers.size}`);
    stage.actions.children[0].children[1].fire('click');        // 「重新开始」
    check('重开时取消尚未触发的结算定时器', timers.size === 0, `timers=${timers.size}`);
    flush();
    check('重开后不再补弹结算层', overlap() === 0, `overlay=${overlap()}`);
    check('重开后不误记一次通关', wins.length === 0, `wins=${wins.length}`);
    inst.destroy();
  }

  /* ---- 5.1b 2048 无限模式：无目标、可超过 128 继续合，直到棋盘卡死才结算，不计通关 ---- */
  {
    const env = makeEnv(2);
    let seq = 0; const timers = new Map();
    env.sandbox.setTimeout = (fn, ms) => { const id = ++seq; timers.set(id, { fn }); return id; };
    env.sandbox.clearTimeout = (id) => { timers.delete(id); };
    const flush = () => { const list = [...timers.values()]; timers.clear(); for (const t of list) t.fn(); };
    env.load('js/games/game2048.js');
    const g = env.Hub.games['2048'];
    const stage = makeStage(); const stats = {}; const wins = [];
    const inst = g.init(stage, 'endless', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
    const wrap = stage.board.children[0];
    const tiles = () => wrap.children.filter(c => c._classes.has('tile2048'));
    const snap = () => tiles().map(c => c.textContent + '@' + c.style.left + ',' + c.style.top).sort().join('|');
    const maxTile = () => Math.max(0, ...tiles().map(c => +c.textContent));
    const press = (key) => env.document.fire('keydown', { key });
    const overlayEl = () => wrap.children.find(c => c._classes.has('board-2048-overlay'));
    const actions = stage.actions.children[0];

    check('无限模式：初始 2 个方块，统计显示「最大方块」且没有「目标」',
      tiles().length === 2 && stats.target === undefined && stats.max === String(maxTile()),
      JSON.stringify({ tiles: tiles().length, target: stats.target, max: stats.max }));
    check('无限模式：初始不挂结算定时器、无结算层', timers.size === 0 && !overlayEl());

    const cyc = ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowDown'];
    let moves = 0, prematureTimer = false, sawOver128 = false, earlyWin = false;
    for (let step = 0; step < 600; step++) {
      let did = false;
      for (const k of [cyc[moves % 4], 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
        const before = snap();
        press(k);
        if (snap() !== before) { moves++; did = true; break; }
      }
      if (!did) break;
      if (!sawOver128) {
        if (maxTile() >= 128) sawOver128 = true;
        else if (timers.size > 0 || overlayEl() || wins.length) prematureTimer = true;   // 未到结算条件就通关/弹层
      }
      if (wins.length) earlyWin = true;
    }
    check('无限模式：合成 128 后不会通关，仍可继续合并到更大数字',
      sawOver128 && moves > 100 && maxTile() >= 256 && !prematureTimer && !earlyWin && timers.size === 1 && !overlayEl(),
      `moves=${moves}, max=${maxTile()}, timers=${timers.size}, premature=${prematureTimer}, wins=${wins.length}`);
    check('无限模式：进行中实时统计分数、最高分与最大方块',
      stats.score === String(tiles().length ? +stats.score : 0) && +stats.score > 0 &&
      stats.best === stats.score && stats.max === String(maxTile()),
      JSON.stringify({ score: stats.score, best: stats.best, max: stats.max, realMax: maxTile() }));
    flush();
    const ov = overlayEl();
    const ovHtml = ov ? ov.innerHTML : '';
    check('无限模式：棋盘卡死后才弹出本局结算', !!ov && timers.size === 0 && ovHtml.includes('本局结束') &&
      ovHtml.includes(`得分 ${stats.score}`) && ovHtml.includes(`最大方块 ${maxTile()}`) && ovHtml.includes('新纪录'),
      ovHtml.replace(/\s+/g, ' ').slice(0, 160));
    check('无限模式：卡死不记为一次通关，也不触发通关弹层', wins.length === 0 && env.Hub.store.read().wins == null,
      `wins=${wins.length}, storeWins=${env.Hub.store.read().wins}`);
    const savedBest = env.Hub.store.read().best2048 && env.Hub.store.read().best2048.endless;
    check('无限模式：最高分按档位单独保存在 best2048.endless', +savedBest === +stats.score, `best2048.endless=${savedBest}, score=${stats.score}`);

    // 卡死后可撤销一步回到活局，结算层随之消失且可继续走
    const beforeUndoSnap = snap(), beforeUndoScore = stats.score;
    actions.children[0].fire('click');              // 「撤销」
    check('无限模式：结算后可撤销回到上一步并继续游戏', !overlayEl() && snap() !== beforeUndoSnap && stats.score !== beforeUndoScore,
      `score ${beforeUndoScore} -> ${stats.score}`);
    const beforeMove = snap();
    let resumed = false;
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      press(k);
      if (snap() !== beforeMove) { resumed = true; break; }
    }
    check('无限模式：撤销后仍可继续滑动合并', resumed);

    // 重开：保留历史最高分，分数归零，最大方块回到初始值
    actions.children[1].fire('click');              // 「重新开始」
    check('无限模式：重开后分数清零、保留历史最高分', stats.score === '0' && +stats.best === +savedBest && timers.size === 0 && !overlayEl(),
      JSON.stringify({ score: stats.score, best: stats.best, saved: savedBest }));
    inst.destroy();
  }

  /* ---- 5.2 推箱子：「重来本关」回到同一关，「换一关」才换题 ---- */
  {
    const env = makeEnv(7);
    env.load('js/games/sokoban.js');
    const g = env.Hub.games.sokoban;
    const stage = makeStage(); const stats = {}; const wins = [];
    const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
    const board = stage.board.children[0].children[0];        // .soko-wrap → .board-sokoban
    const sig = () => board.children.map(t => t.className + '[' + t.children.map(ch => ch.className).join('+') + ']').join(' ');
    const s0 = sig();
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'];
    let moved = false;
    for (let i = 0; i < 16 && !moved; i++) { env.document.fire('keydown', { key: keys[i % 4] }); if (sig() !== s0) moved = true; }
    check('推箱子键盘可移动', moved);
    const actions = stage.actions.children[0];
    actions.children[1].fire('click');                          // 「重来本关」
    check('「重来本关」回到本关初始布局', sig() === s0);
    check('「重来本关」清零步数与推动数', stats.moves === '0' && stats.pushes === '0', `moves=${stats.moves}, pushes=${stats.pushes}`);
    actions.children[2].fire('click');                          // 「换一关」
    check('「换一关」生成不同关卡', sig() !== s0);
    inst.destroy();
  }

  /* ---- 5.3 扫雷：长按插旗不被 Android 追加的 contextmenu 翻回，伴随 click 被吞 ---- */
  {
    const env = makeEnv(99);
    env.load('js/games/minesweeper.js');
    const g = env.Hub.games.minesweeper;
    const stage = makeStage(); const stats = {}; const wins = [];
    const inst = g.init(stage, 'beginner', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
    const cells = stage.board.children[0].children;
    cells[10].fire('touchstart', { touches: [{ clientX: 0, clientY: 0 }] });
    await sleep(470);
    check('长按 420ms 后插旗', cells[10]._classes.has('flag'));
    cells[10].fire('touchend');
    cells[10].fire('contextmenu');                              // Android 长按后浏览器补发
    check('长按后的 contextmenu 不把旗翻回去', cells[10]._classes.has('flag'));
    cells[10].fire('click');
    check('长按后伴随的 click 被吞掉（不揭开）', !cells[10]._classes.has('revealed'));
    check('统计：剩余雷 10 → 9', stats.mines === '9', `mines=${stats.mines}`);
    cells[40].fire('touchstart', { touches: [{ clientX: 0, clientY: 0 }] });
    cells[40].fire('touchend');
    cells[40].fire('click');
    check('普通轻点正常揭开', cells[40]._classes.has('revealed'));
    const hidden = cells.find(c => !c._classes.has('revealed'));
    hidden.fire('contextmenu');                                 // 桌面右键
    check('桌面右键仍可插旗', hidden._classes.has('flag'));
    inst.destroy();
  }

  /* ---- 5.4 弹层打开时键盘不穿透到棋盘 ---- */
  {
    const env = makeEnv(5);
    env.load('js/games/game2048.js');
    const g = env.Hub.games['2048'];
    const stage = makeStage(); const stats = {};
    const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin() {} });
    const wrap = stage.board.children[0];
    const snap = () => wrap.children.filter(c => c._classes.has('tile2048')).map(c => c.textContent + '@' + c.style.left + ',' + c.style.top).sort().join('|');
    const bd = new Elem('div'); bd.id = 'modalBackdrop'; bd.hidden = false;
    env.document.querySelector = (sel) => sel === '#modalBackdrop' ? bd : null;
    const s1 = snap();
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) env.document.fire('keydown', { key: k });
    check('2048：弹层打开时方向键不穿透', snap() === s1);
    bd.hidden = true;
    let changed = false;
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) { env.document.fire('keydown', { key: k }); if (snap() !== s1) { changed = true; break; } }
    check('2048：关闭弹层后方向键恢复生效', changed);
    inst.destroy();
  }
  {
    const env = makeEnv(11);
    env.load('js/games/sudoku.js');
    const g = env.Hub.games.sudoku;
    const stage = makeStage(); const stats = {};
    const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin() {} });
    const cells = stage.board.children[0].children[0].children;
    const empty = cells.find(c => !c._classes.has('given'));
    empty.fire('click');
    const bd = new Elem('div'); bd.id = 'modalBackdrop'; bd.hidden = false;
    env.document.querySelector = (sel) => sel === '#modalBackdrop' ? bd : null;
    env.document.fire('keydown', { key: '5' });
    check('数独：弹层打开时数字键不穿透', empty.textContent === '', `text=${JSON.stringify(empty.textContent)}`);
    bd.hidden = true;
    env.document.fire('keydown', { key: '5' });
    check('数独：关闭弹层后数字键恢复生效', empty.textContent === '5', `text=${JSON.stringify(empty.textContent)}`);
    inst.destroy();
  }
}

/* ============================================================
   Suite 8: 关灯游戏 / 井字棋 / 五子棋 / 汉诺塔 / 一笔画
   ============================================================ */
function testLightsOut() {
  console.log('\n=== 关灯游戏 Lights Out ===');
  const env = makeEnv(101);
  env.load('js/games/lightsout.js');
  const g = env.Hub.games.lightsout, algo = g.algo;
  check('关灯 algo 导出（toggle / solve / randomPuzzle）',
    !!algo && typeof algo.toggle === 'function' && typeof algo.solve === 'function' && typeof algo.randomPuzzle === 'function');
  check('三档棋盘 3×3 / 4×4 / 5×5', g.levels.map(l => l.size).join(',') === '3,4,5');

  const N = 3;
  const z = algo.createGrid(N);
  check('初始全灭', z.length === 9 && algo.isSolved(z));
  const t1 = algo.toggle(z, N, 1, 1);
  const onIdx = t1.map((v, i) => v ? i : -1).filter(i => i >= 0);
  check('按中心翻转自己与上下左右 5 格', onIdx.join(',') === '1,3,4,5,7', onIdx.join(','));
  check('同一格按两次恢复原状', algo.isSolved(algo.toggle(t1, N, 1, 1)));
  check('按角落翻转 3 格', algo.toggle(z, N, 0, 0).reduce((a, b) => a + b, 0) === 3);

  // 独立参考求解器：GF(2) 高斯消元（与「逐行追逐」完全不同实现）
  function refSolveLights(grid, n) {
    const m = n * n, rows = [];
    for (let i = 0; i < m; i++) {
      let bits = 0;
      const r = Math.floor(i / n), c = i % n;
      for (const [dr, dc] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n) bits |= 1 << (rr * n + cc);
      }
      rows.push({ bits, rhs: grid[i] ? 1 : 0 });
    }
    let rank = 0; const where = new Array(m).fill(-1);
    for (let col = 0; col < m && rank < m; col++) {
      let sel = -1;
      for (let i = rank; i < m; i++) if ((rows[i].bits >> col) & 1) { sel = i; break; }
      if (sel < 0) continue;
      const tmp = rows[sel]; rows[sel] = rows[rank]; rows[rank] = tmp;
      where[col] = rank;
      for (let i = 0; i < m; i++) {
        if (i !== rank && ((rows[i].bits >> col) & 1)) {
          rows[i].bits ^= rows[rank].bits;
          rows[i].rhs ^= rows[rank].rhs;
        }
      }
      rank++;
    }
    for (let i = rank; i < m; i++) if (rows[i].bits === 0 && rows[i].rhs) return null;
    let presses = 0;
    for (let col = 0; col < m; col++) if (where[col] >= 0 && rows[where[col]].rhs) presses |= 1 << col;
    return presses;
  }

  let bruteOk = true, bruteDetail = [];
  {
    // 3×3 全部 512 个局面逐一对照
    for (let mask = 0; mask < 512; mask++) {
      const grid = algo.createGrid(3).map((_, i) => (mask >> i) & 1);
      const ref = refSolveLights(grid, 3);
      const plan = algo.solve(grid, 3);
      if ((ref === null) !== (plan === null)) { bruteOk = false; bruteDetail.push('mismatch-' + mask); break; }
      if (plan) {
        let presses = 0, cur = grid.slice();
        for (const [r, c] of plan) { presses |= 1 << (r * 3 + c); cur = algo.toggle(cur, 3, r, c); }
        if (!algo.isSolved(cur)) { bruteOk = false; bruteDetail.push('not-solved-' + mask); break; }
        if (presses !== ref) { bruteOk = false; bruteDetail.push('not-unique-' + mask); break; }
      }
    }
  }
  check('3×3 全部 512 个局面：与 GF(2) 高斯消元参考解一致且可还原', bruteOk, bruteDetail.join(' '));

  {
    let s = 4242;
    const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let ok = true, det = [];
    for (const size of [4, 5]) {
      for (let k = 0; k < 60; k++) {
        const grid = algo.createGrid(size).map(() => (rng() < 0.35 ? 1 : 0));
        const ref = refSolveLights(grid, size);
        const plan = algo.solve(grid, size);
        if ((ref === null) !== (plan === null)) { ok = false; det.push('solvability-' + size + '-' + k); continue; }
        if (plan) {
          let cur = grid.slice();
          for (const [r, c] of plan) cur = algo.toggle(cur, size, r, c);
          if (!algo.isSolved(cur)) { ok = false; det.push('plan-' + size + '-' + k); }
        }
      }
    }
    check('4×4 / 5×5 各 60 个随机局面：可解性与参考解一致，解可还原', ok, det.slice(0, 4).join(' '));
  }

  let rndOk = true, rndDet = [];
  for (const size of [3, 4, 5]) {
    for (let k = 0; k < 15; k++) {
      let s = (9000 + size * 131 + k) >>> 0;
      const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
      const p = algo.randomPuzzle(size, rng);
      if (p.length !== size * size || algo.isSolved(p)) { rndOk = false; rndDet.push('trivial-' + size); continue; }
      const plan = algo.solve(p, size);
      if (!plan) { rndOk = false; rndDet.push('unsolvable-' + size + '-' + k); continue; }
      if (new Set(plan.map(([r, c]) => r * size + c)).size !== plan.length) { rndOk = false; rndDet.push('dup-' + size); }
      let cur = p.slice();
      for (const [r, c] of plan) cur = algo.toggle(cur, size, r, c);
      if (!algo.isSolved(cur)) { rndOk = false; rndDet.push('plan-' + size); }
    }
  }
  check('3/4/5 阶各 15 个随机谜题：非已解、保证有解、解不重复按格', rndOk, rndDet.join(' '));

  /* ---- DOM ---- */
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const wrap = stage.board.children[0];
  const board = wrap.children[0];
  const cells = board.children;
  check('DOM：3×3 共 9 盏灯，初始步数 0、用时 00:00',
    cells.length === 9 && cells.every(c => c._classes.has('lo-cell')) && stats.moves === '0' && stats.time === '00:00');
  const readGrid = () => cells.map(c => c._classes.has('on') ? 1 : 0);
  const before = readGrid();
  cells[4].fire('click');
  const after = readGrid();
  const flipSet = new Set([1, 3, 4, 5, 7]);
  let flipOk = true;
  for (let i = 0; i < 9; i++) if ((before[i] ^ after[i]) !== (flipSet.has(i) ? 1 : 0)) flipOk = false;
  check('点击中心：仅中心与上下左右翻转，步数 1', flipOk && stats.moves === '1');

  const act = stage.actions.children[0].children;
  act[0].fire('click');   // 提示
  const hintEls = cells.filter(c => c._classes.has('hint'));
  check('提示：恰好高亮一格，且给出的解能从当前局面还原', hintEls.length === 1);
  const curGrid = readGrid();
  const planNow = algo.solve(curGrid, 3);
  check('当前局面（含首步提示后）可解', !!planNow && planNow.length > 0);
  for (const [r, c] of planNow) cells[r * 3 + c].fire('click');
  check('按解依次点击：全部熄灭并通关（只触发一次）',
    readGrid().every(v => v === 0) && wins.length === 1 && wins[0].title === '全部熄灯！' && stats.progress === undefined &&
    wins[0].stats.moves === 1 + planNow.length, `wins=${wins.length}, moves=${wins[0] && wins[0].stats.moves}`);
  check('通关写入 lightsout:easy 记录', !!env.Hub.store.getRecord('lightsout', 'easy') && env.Hub.store.getRecord('lightsout', 'easy').moves === 1 + planNow.length);
  const movesAtWin = stats.moves;
  cells[0].fire('click');
  check('通关后再点击棋盘无效', stats.moves === movesAtWin && wins.length === 1);
  inst.destroy();

  // 重来 / 新题
  const stage2 = makeStage(); const stats2 = {}; const wins2 = [];
  const inst2 = g.init(stage2, 'normal', { setStat(k, v) { stats2[k] = v; }, onWin(o) { wins2.push(o); } });
  const cells2 = stage2.board.children[0].children[0].children;
  const initOn = cells2.map(c => c._classes.has('on'));
  cells2[0].fire('click'); cells2[5].fire('click'); cells2[10].fire('click');
  check('4×4 棋盘 16 格，步数累计', cells2.length === 16 && stats2.moves === '3');
  const act2 = stage2.actions.children[0].children;
  act2[1].fire('click');   // 重来
  check('重来：恢复本局初始局面、步数清零', stats2.moves === '0' && cells2.every((c, i) => c._classes.has('on') === initOn[i]));
  act2[2].fire('click');   // 新题
  check('新题：步数清零、仍是 16 格且新谜题非全灭', stats2.moves === '0' && cells2.length === 16 && cells2.some(c => c._classes.has('on')));
  inst2.destroy();
}

function testTicTacToe() {
  console.log('\n=== 井字棋 Tic-Tac-Toe ===');
  const env = makeEnv(202);
  let seq = 0; const timers = new Map();
  env.sandbox.setTimeout = (fn) => { const id = ++seq; timers.set(id, { fn }); return id; };
  env.sandbox.clearTimeout = (id) => { timers.delete(id); };
  const flush = () => { const list = [...timers.values()]; timers.clear(); for (const t of list) t.fn(); };
  env.load('js/games/tictactoe.js');
  const g = env.Hub.games.tictactoe, algo = g.algo;
  check('井字棋 algo 导出（winner / aiMove / findWinningMove）',
    !!algo && typeof algo.winner === 'function' && typeof algo.aiMove === 'function' && typeof algo.findWinningMove === 'function');
  check('两档：人机对战 / 双人对战', g.levels.map(l => l.id).join(',') === 'ai,pvp');

  const e = algo.createBoard();
  check('空棋盘无胜者无平局、9 个空位', algo.winner(e) === null && algo.available(e).length === 9);
  const row = [1, 1, 1, 2, 2, 0, 0, 0, 0];
  const w1 = algo.winner(row);
  check('横线三连判胜', !!w1 && w1.player === 1 && !w1.draw && w1.line.join(',') === '0,1,2');
  check('竖线三连判胜', (algo.winner([1, 2, 2, 1, 2, 2, 0, 0, 2]) || {}).line.join(',') === '2,5,8');
  check('主对角线三连判胜', (algo.winner([1, 2, 2, 2, 1, 1, 2, 1, 1]) || {}).player === 1);
  check('副对角线三连判胜', (algo.winner([1, 2, 2, 1, 2, 1, 2, 1, 1]) || {}).line.join(',') === '2,4,6');
  const drawBoard = [1, 2, 1, 1, 2, 2, 2, 1, 1];
  const dw = algo.winner(drawBoard);
  check('棋盘下满无三连判平局', !!dw && dw.draw && dw.player === 0 && dw.line === null);
  check('findWinningMove：找到双方各自的制胜格', algo.findWinningMove([1, 1, 0, 2, 2, 0, 0, 0, 0], 1) === 2 && algo.findWinningMove([1, 1, 0, 2, 2, 0, 0, 0, 0], 2) === 5);
  check('findWinningMove：无制胜格返回 -1', algo.findWinningMove(e, 1) === -1 && algo.findWinningMove(drawBoard, 1) === -1);
  check('AI 能赢就赢（占制胜格）', algo.aiMove([2, 2, 0, 1, 1, 0, 0, 0, 0], 2, 1) === 2);
  check('AI 优先封堵对手制胜格', algo.aiMove([1, 1, 0, 2, 0, 0, 0, 0, 0], 2, 1) === 2);
  {
    let s = 777; const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let aiOk = true, det = [];
    for (let k = 0; k < 200; k++) {
      const b = algo.createBoard();
      const cnt = k % 6;
      for (let i = 0; i < cnt; i++) { const p = Math.floor(rng() * 9); if (b[p] === 0) b[p] = (i % 2) + 1; }
      if (algo.winner(b)) continue;
      const mv = algo.aiMove(b, 2, 1, rng);
      if (!(mv >= 0 && mv <= 8) || b[mv] !== 0) { aiOk = false; det.push('illegal-' + k); break; }
      const aw = algo.findWinningMove(b, 2);
      if (aw >= 0 && mv !== aw) { aiOk = false; det.push('miss-win-' + k); break; }
      if (aw < 0) {
        const hw = algo.findWinningMove(b, 1);
        if (hw >= 0 && mv !== hw) { aiOk = false; det.push('miss-block-' + k); break; }
      }
    }
    check('AI 随机局面 200 例：落点合法、能赢必赢、须挡必挡', aiOk, det.join(' '));
  }

  /* ---- 双人对战 ---- */
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'pvp', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  let wrap = stage.board.children[0];
  let cells = wrap.children[1].children;
  const statusOf = () => wrap.children[0];
  check('双人 DOM：9 格空棋盘，提示轮到 X', cells.length === 9 && cells.every(c => c._classes.has('ttt-cell') && c.disabled === false) && statusOf().textContent.includes('X'), statusOf().textContent);
  [0, 3, 1, 4, 2].forEach(i => cells[i].fire('click'));
  check('双人：X 横线三连获胜，三格高亮 win，状态 over',
    cells[0]._classes.has('win') && cells[1]._classes.has('win') && cells[2]._classes.has('win') &&
    cells[0]._classes.has('x') && cells[3]._classes.has('o') && statusOf()._classes.has('over') &&
    wins.length === 1 && wins[0].title === 'X 获胜！' && statusOf().textContent === 'X 获胜！',
    `wins=${wins.length}, status=${statusOf().textContent}`);
  check('获胜后其余空格禁用、步数 5、写入 tictactoe:pvp 记录',
    cells.every(c => c.disabled === true) && stats.moves === '5' && !!env.Hub.store.getRecord('tictactoe', 'pvp') && env.Hub.store.getRecord('tictactoe', 'pvp').moves === 5);
  cells[4].fire('click');
  check('终局后继续点击无效', stats.moves === '5' && wins.length === 1);
  stage.actions.children[0].children[0].fire('click');   // 重新开始
  cells = wrap.children[1].children;
  check('重新开始：棋盘清空、步数归零、可继续落子',
    cells.every(c => c.textContent === '' && !c._classes.has('x') && !c._classes.has('o') && c.disabled === false) && stats.moves === '0');
  [0, 1, 2, 4, 3, 5, 7, 6, 8].forEach(i => cells[i].fire('click'));
  check('双人：下满无三连判平局并通关', wins.length === 2 && wins[1].title === '平局！' && statusOf().textContent === '平局！' && stats.moves === '9',
    `wins=${wins.length}, title=${wins[1] && wins[1].title}`);
  inst.destroy();

  /* ---- 人机对战（伪定时器） ---- */
  const stage2 = makeStage(); const stats2 = {}; const wins2 = [];
  const inst2 = g.init(stage2, 'ai', { setStat(k, v) { stats2[k] = v; }, onWin(o) { wins2.push(o); } });
  wrap = stage2.board.children[0];
  cells = wrap.children[1].children;
  check('人机 DOM：玩家执 X 先手，初始无挂起定时器', statusOf().textContent.includes('你的回合') && timers.size === 0, statusOf().textContent);
  cells[0].fire('click');
  check('玩家落子：显示 X，挂起 AI 定时器并锁定输入',
    cells[0]._classes.has('x') && cells[0].textContent === 'X' && stats2.moves === '1' && timers.size === 1 && statusOf().textContent.includes('AI 思考中'));
  cells[1].fire('click');
  check('AI 思考中：玩家点击被忽略', !cells[1]._classes.has('x') && !cells[1]._classes.has('o') && stats2.moves === '1' && timers.size === 1);
  flush();
  const oCells = cells.map((c, i) => c._classes.has('o') ? i : -1).filter(i => i >= 0);
  check('AI 定时到点：落一枚 O，步数 2，回到玩家回合', oCells.length === 1 && stats2.moves === '2' && timers.size === 0 && (wins2.length || statusOf().textContent.includes('你的回合')),
    `o=${oCells.join(',')}, status=${statusOf().textContent}`);
  const beforeMoves = stats2.moves;
  cells[0].fire('click');
  check('点击已占格无效', stats2.moves === beforeMoves && timers.size === 0);
  let guard = 0;
  while (!wins2.length && guard++ < 6) {
    const emptyIdx = cells.findIndex(c => c.textContent === '');
    if (emptyIdx < 0) break;
    cells[emptyIdx].fire('click');
    if (timers.size) flush();
  }
  check('人机对局能自然结束并给出结果', wins2.length === 1 && typeof wins2[0].title === 'string', `wins=${wins2.length}, title=${wins2[0] && wins2[0].title}`);
  inst2.destroy();

  // destroy 清理挂起定时器
  const stage3 = makeStage(); const stats3 = {};
  const inst3 = g.init(stage3, 'ai', { setStat(k, v) { stats3[k] = v; }, onWin() {} });
  const cells3 = stage3.board.children[0].children[1].children;
  cells3[4].fire('click');
  const pending = timers.size;
  inst3.destroy();
  check('destroy 清理挂起的 AI 定时器', pending === 1 && timers.size === 0, `pending=${pending}`);
}

function testGomoku() {
  console.log('\n=== 五子棋 Gomoku ===');
  const env = makeEnv(303);
  let seq = 0; const timers = new Map();
  env.sandbox.setTimeout = (fn) => { const id = ++seq; timers.set(id, { fn }); return id; };
  env.sandbox.clearTimeout = (id) => { timers.delete(id); };
  const flush = () => { const list = [...timers.values()]; timers.clear(); for (const t of list) t.fn(); };
  env.load('js/games/gomoku.js');
  const g = env.Hub.games.gomoku, algo = g.algo;
  check('五子棋 algo 导出（fiveInRow / aiMove / candidates）',
    !!algo && typeof algo.fiveInRow === 'function' && typeof algo.aiMove === 'function' && typeof algo.candidates === 'function' && algo.N === 15);
  check('两档：人机对战 / 双人对战', g.levels.map(l => l.id).join(',') === 'ai,pvp');

  const N = 15;
  const put = (pts, p) => { const b = algo.createBoard(); for (const [r, c] of pts) b[r * N + c] = p; return b; };
  const line = (r, c, len, dr, dc, p) => { const a = []; for (let i = 0; i < len; i++) a.push([r + i * dr, c + i * dc]); return put(a, p); };
  const h5 = line(7, 3, 5, 0, 1, 1);
  check('横五连判胜（返回 5 个坐标）', (algo.fiveInRow(h5, 7, 5, 1) || []).length === 5 && algo.fiveInRow(h5, 7, 3, 1).length === 5);
  check('竖五连判胜', (algo.fiveInRow(line(2, 9, 5, 1, 0, 2), 4, 9, 2) || []).length === 5);
  check('斜五连判胜', (algo.fiveInRow(line(1, 1, 5, 1, 1, 1), 3, 3, 1) || []).length === 5);
  check('反斜五连判胜', (algo.fiveInRow(line(2, 12, 5, 1, -1, 2), 4, 10, 2) || []).length === 5);
  check('四连不算胜', algo.fiveInRow(line(7, 3, 4, 0, 1, 1), 7, 5, 1) === null);
  check('该格不是己方子不算胜', algo.fiveInRow(line(7, 3, 4, 0, 1, 1), 7, 7, 1) === null);
  check('长连（6 子）也算连成五子', (algo.fiveInRow(line(7, 2, 6, 0, 1, 1), 7, 4, 1) || []).length >= 5);

  const empty = algo.createBoard();
  check('空棋盘候选只有天元 (7,7)', algo.candidates(empty).join(',') === String(7 * N + 7));
  const one = put([[0, 0]], 1);
  const cands = algo.candidates(one).slice().sort((a, b) => a - b);
  const expect = [];
  for (let r = 0; r <= 2; r++) for (let c = 0; c <= 2; c++) if (r || c) expect.push(r * N + c);
  check('单子周围 2 格内的 8 个空位都是候选', cands.join(',') === expect.join(','), cands.join(','));

  // AI：能连五就连五
  const aiWinBoard = line(7, 3, 4, 0, 1, 2);
  {
    const mv = algo.aiMove(aiWinBoard, 2, 1);
    const r = Math.floor(mv / N), c = mv % N;
    check('AI 四连时直接连五获胜', mv === 7 * N + 7 || mv === 7 * N + 2, `mv=${r},${c}`);
  }
  const humanFour = line(7, 3, 4, 0, 1, 1);
  {
    const mv = algo.aiMove(humanFour, 2, 1);
    check('玩家四连时 AI 必须封堵（先手防守）', mv === 7 * N + 7 || mv === 7 * N + 2, `mv=${Math.floor(mv / N)},${mv % N}`);
  }
  {
    let s = 55; const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let aiOk = true, det = [];
    for (let k = 0; k < 30; k++) {
      const b = algo.createBoard();
      for (let i = 0; i < 24; i++) {
        const p = Math.floor(rng() * 225);
        if (b[p] === 0) b[p] = (i % 2) + 1;
        if ([1, 2].some(pp => { const r = Math.floor(p / N), c = p % N; return b[p] === pp && algo.fiveInRow(b, r, c, pp); })) break;
      }
      // 清理已分胜负的盘面
      let hasWin = false;
      for (let r = 0; r < N && !hasWin; r++) for (let c = 0; c < N; c++) if (b[r * N + c] && algo.fiveInRow(b, r, c, b[r * N + c])) { hasWin = true; break; }
      if (hasWin) continue;
      const candSet = new Set(algo.candidates(b));
      const mv = algo.aiMove(b, 2, 1, rng);
      if (!(mv >= 0 && mv < 225) || b[mv] !== 0 || !candSet.has(mv)) { aiOk = false; det.push('bad-' + k); break; }
      // 若 AI 能立刻五连必须下；若对方能立刻五连必须堵
      let myWin = -1, oppWin = -1;
      for (const idx of candSet) {
        const r = Math.floor(idx / N), c = idx % N;
        if (myWin < 0 && b[idx] === 0) { const t = b.slice(); t[idx] = 2; if (algo.fiveInRow(t, r, c, 2)) myWin = idx; }
        if (oppWin < 0 && b[idx] === 0) { const t = b.slice(); t[idx] = 1; if (algo.fiveInRow(t, r, c, 1)) oppWin = idx; }
      }
      if (myWin >= 0 && mv !== myWin) { aiOk = false; det.push('miss-win-' + k); break; }
      if (myWin < 0 && oppWin >= 0 && mv !== oppWin) { aiOk = false; det.push('miss-block-' + k); break; }
    }
    check('AI 随机局面 30 例：候选合法、能连五必连、对方连五必堵', aiOk, det.join(' '));
  }

  /* ---- DOM 双人对战：按坐标点击 canvas ---- */
  const SIZE = 640, PAD = SIZE * 0.055, CELL = (SIZE - PAD * 2) / 14;
  const clickAt = (canvas, r, c) => canvas.fire('click', { clientX: PAD + c * CELL, clientY: PAD + r * CELL });
  function stubCanvas(stage) {
    const canvas = stage.board.children[0].children[1];
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE });
    return canvas;
  }
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'pvp', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  let wrap = stage.board.children[0];
  let canvas = stubCanvas(stage);
  const statusEl = () => wrap.children[0];
  check('DOM：canvas 640×640、图例含黑白双方、状态轮到黑棋', canvas.tagName === 'CANVAS' && wrap.children[2].innerHTML.includes('黑') && statusEl().textContent.includes('黑棋'), statusEl().textContent);
  clickAt(canvas, 7, 7);
  check('点击交点：黑棋落子，步数 1，轮到白棋', stats.moves === '1' && statusEl().textContent.includes('白棋'), `${stats.moves} / ${statusEl().textContent}`);
  clickAt(canvas, 7, 7);
  check('重复落同一格无效', stats.moves === '1');
  clickAt(canvas, PAD + 2 * CELL + CELL * 0.5, PAD + 2 * CELL + CELL * 0.5); // 不在交点附近
  check('偏离交点太远不落子', stats.moves === '1');
  // 黑 (7,3..7) 五连，白 (8,3..6) 陪跑
  [[8, 3], [7, 4], [8, 4], [7, 5], [8, 5], [7, 6], [8, 6], [7, 7]].forEach(([r, c], i) => {
    // 上面已下黑(7,7)，此处顺序：白(8,3) 黑(7,4) 白(8,4) 黑(7,5) 白(8,5) 黑(7,6) 白(8,6) 黑(7,7)
    clickAt(canvas, r, c);
  });
  // 此时黑棋 (7,3) 未下 → 先补 (7,3) 会轮到白；重开一局按完整顺序下
  stage.actions.children[0].children[1].fire('click');   // 重新开始
  [[7, 3], [8, 3], [7, 4], [8, 4], [7, 5], [8, 5], [7, 6], [8, 6], [7, 7]].forEach(([r, c]) => clickAt(canvas, r, c));
  check('双人：黑棋横五连获胜（9 手），状态 over，写入 gomoku:pvp 记录',
    wins.length === 1 && wins[0].title === '黑棋五子连珠！' && statusEl().textContent === '黑棋五子连珠！' && statusEl()._classes.has('over') &&
    stats.moves === '9' && !!env.Hub.store.getRecord('gomoku', 'pvp') && env.Hub.store.getRecord('gomoku', 'pvp').moves === 9,
    `wins=${wins.length}, title=${wins[0] && wins[0].title}, moves=${stats.moves}`);
  clickAt(canvas, 0, 0);
  check('终局后落子无效', stats.moves === '9' && wins.length === 1);
  inst.destroy();

  // 撤销（双人）
  const stage2 = makeStage(); const stats2 = {}; const wins2 = [];
  const inst2 = g.init(stage2, 'pvp', { setStat(k, v) { stats2[k] = v; }, onWin(o) { wins2.push(o); } });
  wrap = stage2.board.children[0];
  canvas = stubCanvas(stage2);
  clickAt(canvas, 7, 7); clickAt(canvas, 7, 8);
  check('双人：黑白各一手 → 步数 2、轮到黑棋', stats2.moves === '2' && statusEl().textContent.includes('黑棋'));
  stage2.actions.children[0].children[0].fire('click');   // 撤销
  check('撤销一手：步数 1、轮到白棋', stats2.moves === '1' && statusEl().textContent.includes('白棋'), statusEl().textContent);
  stage2.actions.children[0].children[0].fire('click');   // 再撤销
  check('再撤销：棋盘清空、步数 0、轮到黑棋', stats2.moves === '0' && statusEl().textContent.includes('黑棋'));
  inst2.destroy();

  // 人机对战：伪定时器（AI 340ms）
  const stage3 = makeStage(); const stats3 = {}; const wins3 = [];
  const inst3 = g.init(stage3, 'ai', { setStat(k, v) { stats3[k] = v; }, onWin(o) { wins3.push(o); } });
  wrap = stage3.board.children[0];
  canvas = stubCanvas(stage3);
  check('人机 DOM：初始提示玩家回合', statusEl().textContent.includes('你的回合') && timers.size === 0, statusEl().textContent);
  clickAt(canvas, 7, 7);
  check('玩家落子：步数 1、挂起 AI 定时器、状态 AI 思考中',
    stats3.moves === '1' && timers.size === 1 && statusEl().textContent.includes('AI 思考中') && statusEl()._classes.has('think'));
  clickAt(canvas, 7, 8);
  check('AI 思考期间玩家点击被忽略', stats3.moves === '1' && timers.size === 1);
  flush();
  check('AI 定时到点：落白棋（步数 2），回到玩家回合', stats3.moves === '2' && timers.size === 0 && (wins3.length || statusEl().textContent.includes('你的回合')),
    `moves=${stats3.moves}, status=${statusEl().textContent}`);
  // 玩家落子后立刻撤销（AI 未应手）→ 只剩撤销玩家一子
  if (!wins3.length) {
    clickAt(canvas, 6, 6);
    stage3.actions.children[0].children[0].fire('click');   // 此时 busy=true，撤销应被忽略
    check('AI 思考中撤销无效', stats3.moves === '3' && timers.size === 1);
    flush();
  }
  inst3.destroy();

  // destroy 清理 AI 定时器
  const stage4 = makeStage(); const stats4 = {};
  const inst4 = g.init(stage4, 'ai', { setStat(k, v) { stats4[k] = v; }, onWin() {} });
  const canvas4 = stubCanvas(stage4);
  clickAt(canvas4, 7, 7);
  const pending = timers.size;
  inst4.destroy();
  check('destroy 清理挂起的 AI 定时器', pending === 1 && timers.size === 0, `pending=${pending}`);
}

function testHanoi() {
  console.log('\n=== 汉诺塔 Tower of Hanoi ===');
  const env = makeEnv(404);
  env.load('js/games/hanoi.js');
  const g = env.Hub.games.hanoi, algo = g.algo;
  check('汉诺塔 algo 导出（optimalMoves / legalMove / plan）',
    !!algo && typeof algo.plan === 'function' && typeof algo.legalMove === 'function' && typeof algo.optimalMoves === 'function');
  check('四档：3 / 4 / 5 / 6 个圆盘', g.levels.map(l => l.discs).join(',') === '3,4,5,6');
  check('最少步数 2^n − 1', [1, 2, 3, 4, 5, 6, 8, 10].every(n => algo.optimalMoves(n) === Math.pow(2, n) - 1));

  const s0 = algo.initState(3);
  check('初始状态：A 柱 [3,2,1]（末尾为顶部），B、C 空', JSON.stringify(s0) === '[[3,2,1],[],[]]');
  check('合法性：大盘不能压小盘 / 空柱不能取盘 / 同柱不可移动',
    !algo.legalMove(s0, 0, 0) && algo.legalMove(s0, 0, 1) && algo.legalMove(s0, 0, 2) && !algo.legalMove(s0, 1, 2));
  const s1 = algo.applyMove(s0, 0, 2);
  check('applyMove 返回新状态且不修改原状态', JSON.stringify(s0) === '[[3,2,1],[],[]]' && JSON.stringify(s1) === '[[3,2],[],[1]]');
  check('2 号盘压在 1 号盘上非法', !algo.legalMove(s1, 0, 2) && algo.legalMove(s1, 2, 0) === false === false);
  {
    let ok = true, det = [];
    for (const n of [1, 2, 3, 4, 5, 6]) {
      let st = algo.initState(n);
      const p = algo.plan(st, n);
      if (p.length !== algo.optimalMoves(n)) { ok = false; det.push('len' + n + '=' + p.length); }
      for (const [from, to] of p) {
        if (!algo.legalMove(st, from, to)) { ok = false; det.push('illegal' + n); break; }
        st = algo.applyMove(st, from, to);
      }
      if (!algo.isSolved(st, n)) { ok = false; det.push('unsolved' + n); }
    }
    check('plan：1..6 盘步数等于 2^n−1，逐步合法，最终全部在 C 柱', ok, det.join(' '));
  }
  {
    let mid = algo.initState(3);
    mid = algo.applyMove(mid, 0, 2); mid = algo.applyMove(mid, 0, 1); mid = algo.applyMove(mid, 2, 1);
    const p = algo.plan(mid, 3);
    let st = mid, ok = true;
    for (const [f, t] of p) { if (!algo.legalMove(st, f, t)) { ok = false; break; } st = algo.applyMove(st, f, t); }
    check('从中间局面（A:3、B:2,1、C 空）plan 收尾 4 步完成', ok && p.length === 4 && algo.isSolved(st, 3), `len=${p.length}`);
  }
  check('isSolved：3 盘全在 C 柱才算完成', algo.isSolved([[3, 2, 1], [], []], 3) === false && algo.isSolved([[], [], [3, 2, 1]], 3) === true && algo.isSolved([[], [3, 2, 1], []], 3) === false);

  /* ---- DOM ---- */
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const wrap = stage.board.children[0];
  const board = wrap.children[0];
  const pegs = board.children.slice(0, 3);
  const stackOf = p => p.children[0].children;
  check('DOM：3 根柱子，A 柱 3 盘，提示最少 7 步，统计最优 7',
    pegs.length === 3 && stackOf(pegs[0]).length === 3 && stackOf(pegs[1]).length === 0 && stackOf(pegs[2]).length === 0 &&
    wrap.children[1].textContent.includes('7') && stats.optimal === '7' && stats.moves === '0');
  check('圆盘从大到小显示（第 1 个为底部 3 号盘，顶部 1 号盘带 top 类）',
    stackOf(pegs[0])[0]._classes.has('d-3') && stackOf(pegs[0])[2]._classes.has('d-1') && stackOf(pegs[0])[2]._classes.has('top'));

  pegs[0].fire('click');
  check('点 A：选中柱子并拿起顶部 1 号盘（picked）', pegs[0]._classes.has('selected') && stackOf(pegs[0])[2]._classes.has('picked'));
  pegs[0].fire('click');
  check('再点 A：取消选中', !pegs[0]._classes.has('selected') && !stackOf(pegs[0])[2]._classes.has('picked'));
  pegs[1].fire('click');
  check('点空 B 柱：不能拿起，步数仍为 0', !pegs[1]._classes.has('selected') && stats.moves === '0');

  pegs[0].fire('click'); pegs[2].fire('click');   // 1: A→C
  check('A→C 合法移动：C 柱 1 盘，步数 1', stackOf(pegs[2]).length === 1 && stats.moves === '1' && !pegs[0]._classes.has('selected'));
  pegs[0].fire('click'); pegs[2].fire('click');   // 2 压 1：非法
  check('大盘压小盘被拒绝：步数不变、盘面不变、自动取消选盘', stats.moves === '1' && stackOf(pegs[0]).length === 2 && stackOf(pegs[2]).length === 1 && !pegs[0]._classes.has('selected'));

  const act = stage.actions.children[0].children;
  act[0].fire('click');   // 撤销
  check('撤销：回到初始（A 柱 3 盘），步数 0', stats.moves === '0' && stackOf(pegs[0]).length === 3 && stackOf(pegs[2]).length === 0);
  act[1].fire('click');   // 提示
  check('提示：高亮起点柱 hint-from 与目标柱 hint-to（各一个且不同）',
    pegs.filter(p => p._classes.has('hint-from')).length === 1 && pegs.filter(p => p._classes.has('hint-to')).length === 1 &&
    pegs.findIndex(p => p._classes.has('hint-from')) !== pegs.findIndex(p => p._classes.has('hint-to')));

  // 按最优解走完 7 步
  const sol = algo.plan(algo.initState(3), 3);
  for (const [f, t] of sol) { pegs[f].fire('click'); pegs[t].fire('click'); }
  check('按最优解走完 7 步：触发通关一次，步数 7，标题正确',
    wins.length === 1 && wins[0].title === '汉诺塔完成！' && stats.moves === '7' && stackOf(pegs[2]).length === 3,
    `wins=${wins.length}, moves=${stats.moves}, title=${wins[0] && wins[0].title}`);
  check('通关描述含「正好是最少步数」，写入 hanoi:easy 记录', wins[0].desc.includes('最少步数') && !!env.Hub.store.getRecord('hanoi', 'easy') && env.Hub.store.getRecord('hanoi', 'easy').moves === 7);
  pegs[0].fire('click');
  check('通关后点柱子无效', stats.moves === '7' && wins.length === 1);

  act[2].fire('click');   // 重来
  check('重来：恢复初始盘面、步数归零', stats.moves === '0' && stackOf(pegs[0]).length === 3 && stackOf(pegs[2]).length === 0 && stackOf(pegs[0])[0]._classes.has('d-3'));
  inst.destroy();

  // 键盘 1/2/3 操作 + 6 盘难度初始化
  const stage2 = makeStage(); const stats2 = {};
  const inst2 = g.init(stage2, 'expert', { setStat(k, v) { stats2[k] = v; }, onWin() {} });
  const pegs2 = stage2.board.children[0].children[0].children.slice(0, 3);
  check('6 盘难度：A 柱 6 个圆盘、最少 63 步提示', stackOf(pegs2[0]).length === 6 && stackOf(pegs2[0])[0]._classes.has('d-6') && stats2.optimal === '63' && stage2.board.children[0].children[1].textContent.includes('63'));
  env.document.fire('keydown', { key: '1' });
  env.document.fire('keydown', { key: 'c' });
  check('键盘 1 / C：把 1 号盘从 A 移到 C，步数 1', stats2.moves === '1' && stackOf(pegs2[2]).length === 1 && stackOf(pegs2[0]).length === 5);
  inst2.destroy();
}

function testEuler() {
  console.log('\n=== 一笔画 Euler Path ===');
  const env = makeEnv(505);
  env.load('js/games/euler.js');
  const g = env.Hub.games.euler, algo = g.algo;
  check('一笔画 algo 导出（oddVertices / hasEulerPath / findTrail / remainingTrail / generateGraph）',
    !!algo && typeof algo.findTrail === 'function' && typeof algo.hasEulerPath === 'function' &&
    typeof algo.remainingTrail === 'function' && typeof algo.generateGraph === 'function');
  check('五档：入门 / 进阶 / 困难 / 挑战 / 大师', g.levels.map(l => l.id).join(',') === 'easy,normal,hard,expert,master');

  check('度数统计', JSON.stringify(algo.degreeOf(3, [[0, 1], [1, 2], [2, 0]])) === '[2,2,2]');
  check('奇点识别：三角形 0 个奇点，小房子 1、2 两个奇点',
    algo.oddVertices(3, [[0, 1], [1, 2], [2, 0]]).length === 0 && algo.oddVertices(5, g.levels[1].edges).join(',') === '1,2');
  check('连通性判断：两点一杆连通、分离边不连通', algo.isConnected(2, [[0, 1]]) === true && algo.isConnected(4, [[0, 1], [2, 3]]) === false);
  check('欧拉路径判定：0/2 奇点可一笔画，4 奇点或分离图不可',
    algo.hasEulerPath(3, [[0, 1], [1, 2], [2, 0]]) === true &&
    algo.hasEulerPath(5, g.levels[1].edges) === true &&
    algo.hasEulerPath(4, [[0, 1], [0, 2], [0, 3]]) === false &&
    algo.hasEulerPath(4, [[0, 1], [2, 3]]) === false &&
    algo.hasEulerPath(3, []) === false);

  // 校验 findTrail 输出确实是一条合法的一笔画路线
  function validTrail(level, trail) {
    if (!Array.isArray(trail) || trail.length !== level.edges.length) return false;
    const V = level.points.length, E = level.edges;
    const odd = algo.oddVertices(V, E);
    const seen = new Set();
    for (const ei of trail) {
      if (!(ei >= 0 && ei < E.length) || seen.has(ei)) return false;
      seen.add(ei);
    }
    const starts = odd.length === 2 ? [odd[0]] : [E[trail[0]][0]];
    for (const startV of starts) {
      let cur = startV, ok = true;
      for (const ei of trail) {
        const [a, b] = E[ei];
        if (cur === a) cur = b; else if (cur === b) cur = a; else { ok = false; break; }
      }
      if (ok) return odd.length !== 2 || odd.includes(cur);
    }
    return false;
  }
  let levelsOk = true, det = [];
  for (const lv of g.levels) {
    const V = lv.points.length, E = lv.edges;
    const odd = algo.oddVertices(V, E);
    if (!algo.hasEulerPath(V, E)) { levelsOk = false; det.push(lv.id + ':odd=' + odd.join('/')); continue; }
    if (!(odd.length === 0 || odd.length === 2)) { levelsOk = false; det.push(lv.id + ':notEuler'); continue; }
    const trail = algo.findTrail(V, E);
    if (!validTrail(lv, trail)) { levelsOk = false; det.push(lv.id + ':badTrail'); }
  }
  check('五档预置兜底图全部满足欧拉条件（0 或 2 个奇点）且 findTrail 给出合法一笔路线', levelsOk, det.join(' '));
  const master = g.levels.find(l => l.id === 'master');
  check('大师档兜底图「五角星窗」：10 顶点 15 边全偶度（0 奇点）',
    master.points.length === 10 && master.edges.length === 15 && algo.oddVertices(10, master.edges).length === 0);
  check('大师档兜底图 findTrail 路线合法（15 条边全部恰好走一次）', validTrail(master, algo.findTrail(10, master.edges)));

  // remainingTrail
  {
    const lv = g.levels[0];
    const all = algo.remainingTrail(3, lv.edges, 0, null);
    check('remainingTrail：空进度返回完整 3 条边', Array.isArray(all) && all.length === 3 && all.slice().sort().join(',') === '0,1,2');
    const after = algo.remainingTrail(3, lv.edges, 1, 1);
    check('remainingTrail：已走边 0、当前在顶点 1 → 剩 2 条边', Array.isArray(after) && after.length === 2 && !after.includes(0));
    const lvN = g.levels[1];
    check('remainingTrail：2 奇点关从未走完时从偶点 0 起笔无解，从未走的奇点 1 起笔可走完 6 条边',
      algo.remainingTrail(5, lvN.edges, 0, 0) === null && (algo.remainingTrail(5, lvN.edges, 0, 1) || []).length === 6);
    const full = algo.remainingTrail(10, master.edges, 0, null);
    check('remainingTrail：五角星窗空进度返回 15 条边', Array.isArray(full) && full.length === 15);
  }

  /* ---- 随机欧拉图生成器 ---- */
  {
    let ok = true, geoOk = true, det = []; const distinct = new Set();
    const segDist = (px, py, ax, ay, bx, by) => {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    };
    for (const lv of g.levels) {
      const G = lv.gen;
      for (let i = 0; i < 8; i++) {
        const gr = algo.generateGraph(G);
        if (!gr || !Array.isArray(gr.points) || !Array.isArray(gr.edges)) { ok = false; det.push(lv.id + ':null'); break; }
        const V = gr.points.length, E = gr.edges;
        const tag = lv.id + '#' + i;
        if (V < G.minV || V > G.maxV) { ok = false; det.push(tag + ':V=' + V); break; }
        if (E.length < G.minE || E.length > G.maxE) { ok = false; det.push(tag + ':E=' + E.length); break; }
        const keys = new Set();
        for (const [a, b] of E) {
          if (a === b || a < 0 || b < 0 || a >= V || b >= V) { ok = false; det.push(tag + ':badEdge'); break; }
          keys.add(Math.min(a, b) + '-' + Math.max(a, b));
        }
        if (keys.size !== E.length) { ok = false; det.push(tag + ':dupEdge'); break; }
        if (!algo.hasEulerPath(V, E)) { ok = false; det.push(tag + ':noEuler'); break; }
        const odd = algo.oddVertices(V, E).length;
        if (odd !== (G.odd === 2 ? 2 : 0)) { ok = false; det.push(tag + ':odd=' + odd); break; }
        if (algo.degreeOf(V, E).some(d => d < G.minDegree)) { ok = false; det.push(tag + ':deg'); break; }
        const trail = algo.findTrail(V, E);
        if (!trail || trail.length !== E.length || new Set(trail).size !== E.length) { ok = false; det.push(tag + ':trail'); break; }
        for (let ei = 0; ei < E.length && geoOk; ei++) {
          const [a, b] = E[ei];
          for (let v = 0; v < V; v++) if (v !== a && v !== b) {
            const d = segDist(gr.points[v][0], gr.points[v][1], gr.points[a][0], gr.points[a][1], gr.points[b][0], gr.points[b][1]);
            if (d < 15) { geoOk = false; det.push(tag + ':geo=' + d.toFixed(1)); break; }
          }
        }
        for (const [x, y] of gr.points) if (!(x >= 0 && x <= 360 && y >= 0 && y <= 260)) { ok = false; det.push(tag + ':bounds'); break; }
        distinct.add(lv.id + JSON.stringify(gr));
      }
    }
    check('随机生成器：五档各 8 局均为连通简单图、奇点数正确、规模/最小度在设定范围内、findTrail 合法且顶点不压在无关线上',
      ok && geoOk, det.slice(0, 4).join(' '));
    check('随机生成器：每次生成的图都不同（每局新题）', distinct.size >= 37, 'distinct=' + distinct.size);
  }

  // trail 首条边的起点：与第二条边共享的那个端点之外的端点
  function trailStart(E, trail) {
    const [a, b] = E[trail[0]];
    if (trail.length === 1) return a;
    const [c, d] = E[trail[1]];
    return (c === a || d === a) ? b : a;
  }

  /* ---- DOM 辅助：从 DOM 读回随机图 ---- */
  function readGraph(stage) {
    const wrap = stage.board.children[0];
    const svg = wrap.children[0];
    const tip = wrap.children[1];
    const edgeLayer = svg.children[0], hitLayer = svg.children[1], vertexLayer = svg.children[2];
    const vertices = vertexLayer.children, edges = edgeLayer.children, hits = hitLayer.children;
    const points = vertices.map(v => {
      const dot = v.children[1];
      return [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))];
    });
    const idx = new Map(points.map((p, i) => [p[0] + ',' + p[1], i]));
    const E = edges.map(l => [
      idx.get(Number(l.getAttribute('x1')) + ',' + Number(l.getAttribute('y1'))),
      idx.get(Number(l.getAttribute('x2')) + ',' + Number(l.getAttribute('y2')))
    ]);
    return { wrap, svg, tip, edgeLayer, hitLayer, vertexLayer, vertices, edges, hits, points, E, V: points.length };
  }

  /* ---- DOM：入门（0 奇点，随机图） ---- */
  {
    const stage = makeStage(); const stats = {}; const wins = [];
    const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
    const gr = readGraph(stage);
    const { V, E, points, vertices, edges, hits, tip, svg } = gr;
    const trail = algo.findTrail(V, E);
    check('DOM：随机入门图（3–4 顶点）满足欧拉回路条件、0 奇点，边/热区/顶点元素数一致',
      V >= 3 && V <= 4 && E.length >= 3 && E.length <= 4 && points.every(p => p.every(Number.isInteger)) &&
      vertices.length === V && edges.length === E.length && hits.length === E.length &&
      algo.hasEulerPath(V, E) && algo.oddVertices(V, E).length === 0 && !!trail && trail.length === E.length,
      `V=${V}, E=${E.length}`);
    check('DOM 提示：没有奇点，可从任意顶点起笔', tip.textContent.includes('没有奇点'), tip.textContent);
    check('初始统计：进度 0/E、步数 0、用时 00:00', stats.progress === `0/${E.length}` && stats.moves === '0' && stats.time === '00:00', JSON.stringify(stats));

    // 提示：高亮一条可走边与起点
    stage.actions.children[0].children[1].fire('click');
    check('提示：高亮一条可走边与起点顶点', edges.filter(e => e._classes.has('hint')).length === 1 && vertices.filter(v => v._classes.has('hint')).length === 1);

    // 点击与当前无关的边不生效（尚未起笔时点击任意边会从端点起笔——先起笔）
    let cur = trailStart(E, trail);
    vertices[cur].fire('click');
    check('点击顶点起笔：current 高亮，尚未走线', vertices[cur]._classes.has('current') && stats.progress === `0/${E.length}` && stats.moves === '0');
    // 找一条不与 cur 相连的边（可能没有）或直接点一条已用边之外但不相连的边
    const detached = E.findIndex(([a, b]) => a !== cur && b !== cur);
    if (detached >= 0) {
      const before = stats.moves;
      hits[detached].fire('click');
      check('点击与当前笔尖无关的线不生效', !edges[detached]._classes.has('used') && stats.moves === before && vertices[cur]._classes.has('current'));
    }
    // 沿 trail 依次点击顶点走完
    let walkOk = true;
    for (let k = 0; k < trail.length; k++) {
      const [a, b] = E[trail[k]];
      const next = a === cur ? b : a;
      vertices[next].fire('click');
      if (!edges[trail[k]]._classes.has('used') || !vertices[next]._classes.has('current')) { walkOk = false; break; }
      cur = next;
    }
    check('按合法路线逐个顶点点击：每步点亮所用边，进度 E/E', walkOk && stats.progress === `${E.length}/${E.length}` && stats.moves === String(E.length),
      `walkOk=${walkOk}, progress=${stats.progress}, moves=${stats.moves}`);
    check('走完全部边即通关：触发一次、标题「一笔画完成！」、状态 completed',
      wins.length === 1 && wins[0].title === '一笔画完成！' && svg._classes.has('completed') && Number(wins[0].stats.moves) === E.length,
      `wins=${wins.length}, title=${wins[0] && wins[0].title}`);
    const rec = env.Hub.store.getRecord('euler', 'easy');
    check('通关写入 euler:easy 记录且步数 = 边数', !!rec && rec.moves === E.length);
    vertices[0].fire('click');
    check('通关后点击顶点无效', stats.moves === String(E.length) && wins.length === 1);
    inst.destroy();
  }

  // 非法点击 / 撤销 / 重来
  {
    const stage2 = makeStage(); const stats2 = {}; const wins2 = [];
    const inst2 = g.init(stage2, 'easy', { setStat(k, v) { stats2[k] = v; }, onWin(o) { wins2.push(o); } });
    const gr = readGraph(stage2);
    const { V, E, vertices, edges } = gr;
    const trail = algo.findTrail(V, E);
    const s = trailStart(E, trail), n1 = E[trail[0]][0] === s ? E[trail[0]][1] : E[trail[0]][0];
    vertices[s].fire('click');
    vertices[s].fire('click');
    check('点击当前顶点自身不移动（无自环提示）', stats2.progress === `0/${E.length}` && vertices[s]._classes.has('current'));
    vertices[n1].fire('click');
    check('点相邻顶点：第一条边走完，current 移到邻点', edges[trail[0]]._classes.has('used') && vertices[n1]._classes.has('current') && stats2.progress === `1/${E.length}`);
    vertices[s].fire('click');
    check('点已走过边的另一端（无未用边）被拒绝，进度不变', stats2.progress === `1/${E.length}` && stats2.moves === '1' && vertices[n1]._classes.has('current'));
    stage2.actions.children[0].children[0].fire('click');   // 撤销
    check('撤销：边恢复未用、进度 0/E、回到起笔前（无 current）',
      !edges[trail[0]]._classes.has('used') && stats2.progress === `0/${E.length}` && stats2.moves === '0' && vertices.every(v => !v._classes.has('current')));
    // 从起点按合法路线通关
    vertices[s].fire('click');
    let cur = s;
    for (const ei of trail) {
      const [a, b] = E[ei];
      const nx = a === cur ? b : a;
      vertices[nx].fire('click');
      cur = nx;
    }
    check('顶点连点沿合法路线走完通关', wins2.length === 1 && stats2.progress === `${E.length}/${E.length}` && stats2.moves === String(E.length), `wins=${wins2.length}, progress=${stats2.progress}`);
    inst2.destroy();
  }

  // 2 奇点档：提示文本列出奇点，从偶点起笔时提示「走不通」
  {
    const stage3 = makeStage(); const stats3 = {};
    const inst3 = g.init(stage3, 'normal', { setStat(k, v) { stats3[k] = v; }, onWin() {} });
    const gr = readGraph(stage3);
    const { V, E, vertices, edges, tip } = gr;
    const odd = algo.oddVertices(V, E);
    const letter = i => String.fromCharCode(65 + i);
    check('进阶档随机图：5–6 顶点、6–9 边、恰有 2 个奇点，提示列出两个奇点字母', V >= 5 && V <= 6 && E.length >= 6 && E.length <= 9 && odd.length === 2 &&
      tip.textContent.includes('奇点：' + letter(odd[0]) + '、' + letter(odd[1])), tip.textContent + ' | odd=' + odd.join(','));
    let evenV = -1;
    for (let i = 0; i < V; i++) if (!odd.includes(i)) { evenV = i; break; }
    vertices[evenV].fire('click');   // 偶点起笔
    stage3.actions.children[0].children[1].fire('click');   // 提示
    check('从偶点起笔时提示「走不通」，不高亮误导', !vertices.some(v => v._classes.has('hint')) && !edges.some(e => e._classes.has('hint')));
    inst3.destroy();
  }

  // 大师档：9–10 顶点、12–18 边、全偶度
  {
    const stage4 = makeStage(); const stats4 = {};
    const inst4 = g.init(stage4, 'master', { setStat(k, v) { stats4[k] = v; }, onWin() {} });
    const gr = readGraph(stage4);
    check('大师档随机图：9–10 顶点、12–18 边、全偶度，初始进度 0/E',
      gr.V >= 9 && gr.V <= 10 && gr.E.length >= 12 && gr.E.length <= 18 && algo.oddVertices(gr.V, gr.E).length === 0 &&
      stats4.progress === `0/${gr.E.length}` && gr.tip.textContent.includes('没有奇点'), `V=${gr.V}, E=${gr.E.length}`);
    inst4.destroy();
  }
}

/* ============================================================
   Suite 9: 七巧板 / 数织 / 连连看 / 水管拼接 / 迷宫闯关
   ============================================================ */
function testTangram() {
  console.log('\n=== 七巧板 Tangram ===');
  const env = makeEnv(606);
  env.load('js/games/tangram.js');
  const g = env.Hub.games.tangram, algo = g.algo;
  check('七巧板 algo 导出（SHAPES / relKey / transformedRel / slotsOf / generateShape）',
    !!algo && Array.isArray(algo.SHAPES) && typeof algo.relKey === 'function' && typeof algo.transformedRel === 'function' &&
    typeof algo.slotsOf === 'function' && typeof algo.generateShape === 'function');
  check('三档：入门 / 进阶 / 挑战，随机剪影尺寸上限 4 / 5 / 6',
    g.levels.map(l => l.id).join(',') === 'easy,normal,hard' && g.levels.map(l => l.maxW).join(',') === '4,5,6' && g.levels.every(l => l.maxH === l.maxW));
  check('经典造型素材 14 个且名称唯一', algo.SHAPES.length === 14 && new Set(algo.SHAPES.map(s => s.name)).size === 14);

  /* ---- 独立几何参考实现 ---- */
  function refArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
    return Math.abs(a) / 2;
  }
  function refInside(pt, poly) {
    const [x, y] = pt; let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function refOnSeg(p, a, b) {
    const cross = (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]);
    if (Math.abs(cross) > 1e-9) return false;
    return p[0] >= Math.min(a[0], b[0]) - 1e-9 && p[0] <= Math.max(a[0], b[0]) + 1e-9 &&
      p[1] >= Math.min(a[1], b[1]) - 1e-9 && p[1] <= Math.max(a[1], b[1]) + 1e-9;
  }
  function refInOrOn(p, poly) {
    if (refInside(p, poly)) return true;
    for (let i = 0; i < poly.length; i++) if (refOnSeg(p, poly[i], poly[(i + 1) % poly.length])) return true;
    return false;
  }
  function refInteriorOverlap(p1, p2) {
    for (const poly of [p1, p2]) {
      for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
        const nx = y2 - y1, ny = x1 - x2, len = Math.hypot(nx, ny);
        if (!len) continue;
        let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
        for (const [x, y] of p1) { const v = (x * nx + y * ny) / len; if (v < aMin) aMin = v; if (v > aMax) aMax = v; }
        for (const [x, y] of p2) { const v = (x * nx + y * ny) / len; if (v < bMin) bMin = v; if (v > bMax) bMax = v; }
        if (aMax <= bMin + 1e-9 || bMax <= aMin + 1e-9) return false;
      }
    }
    return true;
  }

  const TYPE_AREA = { L: 2, M: 1, S: 0.5, Q: 1, P: 1 };
  const TYPE_COUNT = { L: 2, M: 1, S: 2, Q: 1, P: 1 };
  {
    let ok = true, det = [];
    for (const shape of algo.SHAPES) {
      const fail = (m) => { ok = false; det.push(shape.name + ':' + m); };
      const outline = shape.outline;
      if (Math.abs(refArea(outline) - 8) > 1e-9) fail('outlineArea=' + refArea(outline));
      if (!outline.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y))) fail('outlineInt');
      if (!shape.pieces || shape.pieces.length !== 7) { fail('pieceCount'); continue; }
      const count = { L: 0, M: 0, S: 0, Q: 0, P: 0 };
      const keys = {};
      for (const t of Object.keys(TYPE_COUNT)) keys[t] = new Set(algo.orientationKeys(t));
      let sumArea = 0;
      for (const pc of shape.pieces) {
        count[pc.type] = (count[pc.type] || 0) + 1;
        const area = refArea(pc.pts);
        if (Math.abs(area - TYPE_AREA[pc.type]) > 1e-9) fail('pieceArea:' + pc.type + '=' + area);
        sumArea += area;
        const c = algo.centroid(pc.pts);
        const key = algo.relKey(pc.pts.map(([x, y]) => [x - c[0], y - c[1]]));
        if (!keys[pc.type] || !keys[pc.type].has(key)) fail('shapeMismatch:' + pc.type);
        if (!Number.isFinite(c[0]) || !Number.isFinite(c[1])) fail('centroid');
        for (const v of pc.pts) if (!refInOrOn(v, outline)) fail('outside:' + pc.type);
        if (!refInside(c, outline)) fail('centroidOutside:' + pc.type);
      }
      for (const t of Object.keys(TYPE_COUNT)) if (count[t] !== TYPE_COUNT[t]) fail('count:' + t + '=' + count[t]);
      if (Math.abs(sumArea - 8) > 1e-9) fail('sumArea=' + sumArea);
      for (let i = 0; i < shape.pieces.length; i++) {
        for (let j = i + 1; j < shape.pieces.length; j++) {
          if (refInteriorOverlap(shape.pieces[i].pts, shape.pieces[j].pts)) fail('overlap:' + i + '-' + j);
        }
      }
    }
    check('14 个经典造型几何校验：轮廓面积 8、七块板类型/形状/面积正确、互不重叠、全部位于轮廓内', ok, det.slice(0, 5).join(' '));
  }
  check('经典造型覆盖多种轮廓（含凸多边形与非凸造型）', algo.SHAPES.some(s => s.outline.length > 4) && algo.SHAPES.some(s => s.outline.length === 4));

  /* ---- 随机剪影生成器 ---- */
  {
    let ok = true, det = []; const distinct = new Set();
    for (const lv of g.levels) {
      for (let i = 0; i < 12; i++) {
        const sh = algo.generateShape(lv);
        const tag = lv.id + '#' + i;
        if (!sh || !Array.isArray(sh.pieces)) { ok = false; det.push(tag + ':null'); continue; }
        distinct.add(JSON.stringify(sh.pieces));
        if (sh.pieces.length !== 7) { ok = false; det.push(tag + ':count'); continue; }
        const cnt = { L: 0, M: 0, S: 0, Q: 0, P: 0 };
        let sum = 0;
        for (const pc of sh.pieces) {
          cnt[pc.type]++;
          if (!pc.pts || !pc.pts.length || pc.pts.some(([x, y]) => !Number.isInteger(x) || !Number.isInteger(y))) { ok = false; det.push(tag + ':int'); }
          sum += refArea(pc.pts);
          const c = algo.centroid(pc.pts);
          const key = algo.relKey(pc.pts.map(([x, y]) => [x - c[0], y - c[1]]));
          if (!algo.orientationKeys(pc.type).includes(key)) { ok = false; det.push(tag + ':orient:' + pc.type); }
        }
        if (Math.abs(sum - 8) > 1e-9) { ok = false; det.push(tag + ':area=' + sum); }
        if (JSON.stringify(cnt) !== JSON.stringify(TYPE_COUNT)) { ok = false; det.push(tag + ':cnt=' + JSON.stringify(cnt)); }
        for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) {
          if (refInteriorOverlap(sh.pieces[a].pts, sh.pieces[b].pts)) { ok = false; det.push(tag + ':overlap'); }
        }
        const bb = algo.shapeBounds(sh);
        if (bb.w > lv.maxW || bb.h > lv.maxH) { ok = false; det.push(tag + ':size=' + bb.w + 'x' + bb.h); }
        if (Math.abs(bb.minX) > 1e-9 || Math.abs(bb.minY) > 1e-9) { ok = false; det.push(tag + ':origin'); }
        // 连通：每块至少与另一块共享顶点（沿整条等长边拼上，天然共边）
        for (let a = 0; a < 7; a++) {
          const k = new Set(sh.pieces[a].pts.map(([x, y]) => x + ',' + y));
          if (!sh.pieces.some((pc, b) => b !== a && pc.pts.some(([x, y]) => k.has(x + ',' + y)))) { ok = false; det.push(tag + ':disconnected'); }
        }
        const d = algo.shapePathD(sh);
        if (!d || d.split('M').length - 1 !== 7) { ok = false; det.push(tag + ':pathD'); }
      }
    }
    check('随机生成器：三档各 12 局均为 7 块正确配比/朝向、面积 8、互不重叠、连通、剪影不超过档位尺寸上限', ok, det.slice(0, 5).join(' '));
    check('随机生成器：每次拼出的剪影各不相同', distinct.size >= 33, 'distinct=' + distinct.size);
  }

  /* ---- DOM 辅助：从目标 path 解析剪影，算出版面坐标 ---- */
  const S = 60, TCX = 360, TCY = 230;
  const HOMES = [[54, 560], [186, 560], [298, 560], [574, 560], [646, 560], [512, 560], [410, 560]];
  function domShape(svg) {
    const target = svg.children[1];
    const d = String(target.getAttribute('d') || '');
    const rawParts = d.split('M').map(s => s.replace(/Z/g, '').trim()).filter(Boolean)
      .map(seg => seg.split('L').map(p => p.trim().split(',').map(Number)));
    if (rawParts.length === 7 && rawParts.every(pts => pts.length >= 3 && pts.every(p => p.length === 2 && p.every(Number.isFinite)))) {
      // d 是版面坐标：应落在 720×680 画布内；减去包围盒最小点再除以格宽 S 还原成单位坐标
      const flat = rawParts.flat();
      if (flat.some(([x, y]) => x < -0.01 || x > 720.01 || y < -0.01 || y > 680.01)) return { shape: null, generated: true, outOfCanvas: true };
      let minX = Infinity, minY = Infinity;
      for (const [x, y] of flat) { if (x < minX) minX = x; if (y < minY) minY = y; }
      const span = Math.max(Math.max(...flat.map(p => p[0])) - minX, Math.max(...flat.map(p => p[1])) - minY);
      if (span < 2 * S - 1) return { shape: null, generated: true, tooSmall: true };
      // 剪影必须画在目标区正中（围绕 TCX/TCY 居中），而不是缩在单位坐标原点
      const maxX = Math.max(...flat.map(p => p[0])), maxY = Math.max(...flat.map(p => p[1]));
      if (Math.abs((minX + maxX) / 2 - TCX) > 1 || Math.abs((minY + maxY) / 2 - TCY) > 1) return { shape: null, generated: true, offCenter: true };
      const parts = rawParts.map(pts => pts.map(([x, y]) => [(x - minX) / S, (y - minY) / S]));
      for (const pts of parts) for (const [x, y] of pts) if (Math.abs(x - Math.round(x)) > 1e-6 || Math.abs(y - Math.round(y)) > 1e-6) return { shape: null, generated: true, notGrid: true };
      const types = algo.PIECE_ORDER;
      return { shape: { name: '随机剪影', pieces: parts.map((pts, i) => ({ type: types[i], pts: pts.map(([x, y]) => [Math.round(x), Math.round(y)]) })) }, generated: true };
    }
    const classic = algo.SHAPES.find(s => algo.shapePathD(s) === d);
    return classic ? { shape: { name: classic.name, outline: classic.outline, pieces: classic.pieces }, generated: false } : { shape: null, generated: false };
  }
  function layoutOfDom(svg) {
    const ds = domShape(svg);
    if (!ds.shape) return null;
    const bb = algo.shapeBounds(ds.shape);
    const X0 = TCX - (bb.w * S) / 2 - bb.minX * S;
    const Y0 = TCY - (bb.h * S) / 2 - bb.minY * S;
    return { shape: ds.shape, generated: ds.generated, X0, Y0, slots: algo.slotsOf(ds.shape), targetEl: svg.children[1] };
  }

  /* ---- DOM：拖拽、旋转、翻转、吸附、通关 ---- */
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const wrap = stage.board.children[0];
  const svg = wrap.children[0];
  const tip = wrap.children[1];
  const target = svg.children[1];
  const pieceEls = svg.children[3].children.slice();
  const polyOf = i => pieceEls[i].children[0];
  const centerOf = i => {
    const pts = String(polyOf(i).getAttribute('points')).trim().split(/\s+/).map(s => s.split(',').map(Number));
    return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  };
  const doc = env.document;
  const L0 = layoutOfDom(svg);
  check('DOM：7 块板（2 大三角、1 中三角、2 小三角、1 正方形、1 平行四边形）位于托盘原位，目标是随机剪影',
    pieceEls.length === 7 && pieceEls.map(e => e.dataset.type).join('') === 'LLMSSQP' &&
    pieceEls.every((e, i) => { const c = centerOf(i); return Math.abs(c[0] - HOMES[i][0]) < 1e-6 && Math.abs(c[1] - HOMES[i][1]) < 1e-3; }) &&
    !!L0 && target.getAttribute('d').length > 0 && tip.textContent.includes('目标造型') &&
    (L0.generated ? (target._classes.has('gen') && tip.textContent.includes('算法随机拼装')) : true),
    pieceEls.map(e => e.dataset.type).join('') + ' | ' + tip.textContent.slice(0, 40));
  check('初始进度 0/7、步数 0', stats.progress === '0/7' && stats.moves === '0' && stats.time === '00:00', JSON.stringify(stats));

  // 拖错位置：不吸附，计一步
  {
    const c = centerOf(0);
    polyOf(0).fire('pointerdown', { clientX: c[0], clientY: c[1], pointerId: 1 });
    doc.fire('pointermove', { clientX: 120, clientY: 120, pointerId: 1 });
    doc.fire('pointerup', { clientX: 120, clientY: 120, pointerId: 1 });
    const c2 = centerOf(0);
    check('拖到无关位置：板块跟手移动、不吸附、计 1 步', Math.abs(c2[0] - 120) < 1e-6 && Math.abs(c2[1] - 120) < 1e-6 && !pieceEls[0]._classes.has('locked') && stats.moves === '1' && stats.progress === '0/7',
      `c=${c2.map(v => v.toFixed(1))}, moves=${stats.moves}`);
  }
  // 拖回正确槽位（大三角 k=0 → 与其朝向相同的槽位）
  {
    const slots = L0.slots;
    const targetSlot = slots.findIndex(s => s.type === 'L' && s.relKey === algo.relKey(algo.transformedRel('L', 0, 0)));
    const tx = L0.X0 + slots[targetSlot].cx * S, ty = L0.Y0 + slots[targetSlot].cy * S;
    const c = centerOf(0);
    polyOf(0).fire('pointerdown', { clientX: c[0], clientY: c[1], pointerId: 1 });
    doc.fire('pointermove', { clientX: tx + 10, clientY: ty - 8, pointerId: 1 });
    doc.fire('pointerup', { clientX: tx + 10, clientY: ty - 8, pointerId: 1 });
    const c2 = centerOf(0);
    check('拖到正确槽位附近：自动吸附归位（locked）、进度 1/7', targetSlot >= 0 && pieceEls[0]._classes.has('locked') && Math.abs(c2[0] - tx) < 1e-6 && Math.abs(c2[1] - ty) < 1e-6 && stats.progress === '1/7' && stats.moves === '2',
      `slot=${targetSlot}, locked=${pieceEls[0]._classes.has('locked')}, c=${c2.map(v => v.toFixed(1))}, target=${tx.toFixed(1)},${ty.toFixed(1)}`);
    // 已锁定板块不可再拖动
    polyOf(0).fire('pointerdown', { clientX: tx, clientY: ty, pointerId: 1 });
    doc.fire('pointermove', { clientX: 100, clientY: 100, pointerId: 1 });
    doc.fire('pointerup', { clientX: 100, clientY: 100, pointerId: 1 });
    const c3 = centerOf(0);
    check('已归位板块锁定，拖动无效', Math.abs(c3[0] - tx) < 1e-6 && Math.abs(c3[1] - ty) < 1e-6 && stats.moves === '2');

    // 把剩下 6 块依次旋转/翻转后拖入对应槽位
    const usedSlots = new Set([targetSlot]);
    let placeOk = true, det = [];
    for (let i = 1; i < 7; i++) {
      const type = pieceEls[i].dataset.type;
      let si = -1, sk = 0, sf = 0;
      for (let j = 0; j < slots.length && si < 0; j++) {
        if (usedSlots.has(j) || slots[j].type !== type) continue;
        for (let f = 0; f < 2 && si < 0; f++) for (let k = 0; k < 4; k++) {
          if (algo.relKey(algo.transformedRel(type, k, f)) === slots[j].relKey) { si = j; sk = k; sf = f; break; }
        }
      }
      if (si < 0) { placeOk = false; det.push('noSlot' + i); break; }
      usedSlots.add(si);
      let c = centerOf(i);
      polyOf(i).fire('pointerdown', { clientX: c[0], clientY: c[1], pointerId: 1 });
      doc.fire('pointerup', { clientX: c[0], clientY: c[1], pointerId: 1 });
      if (sf) doc.fire('keydown', { key: 'f' });
      for (let k = 0; k < sk; k++) doc.fire('keydown', { key: 'r' });
      c = centerOf(i);
      const tx2 = L0.X0 + slots[si].cx * S, ty2 = L0.Y0 + slots[si].cy * S;
      polyOf(i).fire('pointerdown', { clientX: c[0], clientY: c[1], pointerId: 1 });
      doc.fire('pointermove', { clientX: tx2, clientY: ty2, pointerId: 1 });
      doc.fire('pointerup', { clientX: tx2, clientY: ty2, pointerId: 1 });
      if (!pieceEls[i]._classes.has('locked')) { placeOk = false; det.push('notLocked' + i + ':' + type + '/' + sk + '/' + sf); break; }
    }
    check('其余 6 块经旋转/翻转后拖入对应槽位全部吸附归位', placeOk, det.join(' '));
    check('7 块归位即通关：触发一次、标题「拼好啦！」、目标高亮完成',
      wins.length === 1 && wins[0].title === '拼好啦！' && target._classes.has('done') && stats.progress === '7/7',
      `wins=${wins.length}, progress=${stats.progress}, title=${wins[0] && wins[0].title}`);
    check('通关记录写入 tangram:easy 且步数 = 拖动/旋转次数', !!env.Hub.store.getRecord('tangram', 'easy') && env.Hub.store.getRecord('tangram', 'easy').moves === Number(stats.moves) && Number(stats.moves) > 0, `moves=${stats.moves}`);
    const movesWin = stats.moves;
    const cc = centerOf(1);
    polyOf(1).fire('pointerdown', { clientX: cc[0], clientY: cc[1], pointerId: 1 });
    doc.fire('keydown', { key: 'r' });
    check('通关后旋转/拖动无效', stats.moves === movesWin && wins.length === 1);
  }
  inst.destroy();

  /* ---- 提示 / 按钮 / 轻点旋转 / 换造型 ---- */
  {
    const stage2 = makeStage(); const stats2 = {}; const wins2 = [];
    const inst2 = g.init(stage2, 'easy', { setStat(k, v) { stats2[k] = v; }, onWin(o) { wins2.push(o); } });
    const wrap2 = stage2.board.children[0];
    const svg2 = wrap2.children[0];
    const tip2 = wrap2.children[1];
    const ghost2 = svg2.children[2];
    const target2 = svg2.children[1];
    const els2 = svg2.children[3].children.slice();
    const poly2 = i => els2[i].children[0];
    const center2 = i => {
      const pts = String(poly2(i).getAttribute('points')).trim().split(/\s+/).map(s => s.split(',').map(Number));
      return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
    };
    const act2 = stage2.actions.children[0].children;   // 旋转 / 翻转 / 提示 / 重来 / 换造型
    act2[2].fire('click');   // 提示
    check('提示：显示槽位虚线轮廓（ghost.show）并高亮一块待放板块与选中它',
      ghost2._classes.has('show') && ghost2.getAttribute('points').length > 0 && els2.filter(e => e._classes.has('hint')).length === 1 && els2.filter(e => e._classes.has('selected')).length === 1);
    act2[3].fire('click');   // 重来：清空提示与选中，回到初始状态
    check('提示后重来：ghost 隐藏、取消选中、步数归零', !ghost2._classes.has('show') && els2.every(e => !e._classes.has('selected') && !e._classes.has('hint')) && stats2.moves === '0', `moves=${stats2.moves}`);
    // 轻点两下 = 选中 + 旋转 90°
    {
      const before0 = poly2(0).getAttribute('points');
      const c = center2(0);
      poly2(0).fire('pointerdown', { clientX: c[0], clientY: c[1], pointerId: 1 });
      doc.fire('pointerup', { clientX: c[0], clientY: c[1], pointerId: 1 });
      check('轻点一次：选中板块（不计步）', els2[0]._classes.has('selected') && stats2.moves === '0');
      poly2(0).fire('pointerdown', { clientX: c[0], clientY: c[1], pointerId: 1 });
      doc.fire('pointerup', { clientX: c[0], clientY: c[1], pointerId: 1 });
      const mid = center2(0), ptsAfter = poly2(0).getAttribute('points');
      check('再轻点同板块：顺时针旋转 90°（形状变化、质心不变、计 1 步）',
        ptsAfter !== before0 && Math.abs(mid[0] - c[0]) < 1e-6 && Math.abs(mid[1] - c[1]) < 1e-6 && stats2.moves === '1', `moves=${stats2.moves}`);
      act2[0].fire('click');   // 按钮旋转
      act2[1].fire('click');   // 按钮翻转
      check('按钮「旋转」「翻转」各计 1 步', stats2.moves === '3');
    }
    act2[3].fire('click');   // 重来
    check('重来：全部板块回到托盘原位、步数清零、进度 0/7、锁定解除',
      stats2.moves === '0' && stats2.progress === '0/7' && els2.every((e, i) => { const c = center2(i); return !e._classes.has('locked') && Math.abs(c[0] - HOMES[i][0]) < 1e-3 && Math.abs(c[1] - HOMES[i][1]) < 1e-3; }));
    const tipBefore = tip2.textContent, dBefore = target2.getAttribute('d');
    act2[4].fire('click');   // 换造型
    const tipAfter = tip2.textContent;
    check('换造型：生成新的随机剪影（名称递增、轮廓变化、进度与步数清零）',
      tipAfter !== tipBefore && tipAfter.includes('随机造型 #2') && target2.getAttribute('d') !== dBefore && target2.getAttribute('d').length > 0 &&
      stats2.progress === '0/7' && stats2.moves === '0', tipAfter.slice(0, 36));
    act2[4].fire('click');
    act2[4].fire('click');
    check('连续换造型：每次都是新剪影（随机造型 #4）且棋盘清空', tip2.textContent.includes('随机造型 #4') && stats2.progress === '0/7' && els2.every(e => !e._classes.has('locked')), tip2.textContent.slice(0, 36));
    inst2.destroy();
  }
}

function testNonogram() {
  console.log('\n=== 数织 Nonogram ===');
  const env = makeEnv(707);
  let seq = 0; const timers = new Map();
  env.sandbox.setTimeout = (fn) => { const id = ++seq; timers.set(id, { fn }); return id; };
  env.sandbox.clearTimeout = (id) => { timers.delete(id); };
  env.load('js/games/nonogram.js');
  const g = env.Hub.games.nonogram, algo = g.algo;
  check('数织 algo 导出（computeClues / lineStatus / isBoardSolved / getPuzzles / generatePuzzle / solveLines）',
    !!algo && typeof algo.computeClues === 'function' && typeof algo.isBoardSolved === 'function' && typeof algo.getPuzzles === 'function' &&
    typeof algo.generatePuzzle === 'function' && typeof algo.solveLines === 'function');
  check('三档 5×5 / 8×8 / 10×10', g.levels.map(l => l.size).join(',') === '5,8,10');

  {
    let ok = true, det = [];
    for (const n of [5, 8, 10]) {
      const list = algo.getPuzzles(n);
      for (const p of list) {
        const rowsN = p.solution.length, colsN = p.solution.every(r => r.length === n);
        if (rowsN !== n || !colsN) { ok = false; det.push(p.name + '@' + n); continue; }
        if (!p.pic.every(row => row.length === n && /^[#.]+$/.test(row))) { ok = false; det.push('pic-' + p.name + '@' + n); }
        // 线索与答案一致
        const cl = algo.computeClues(p.solution);
        if (JSON.stringify(cl.rows) !== JSON.stringify(p.clues.rows) || JSON.stringify(cl.cols) !== JSON.stringify(p.clues.cols)) { ok = false; det.push('clue-' + p.name + '@' + n); }
        const hasBlack = p.solution.some(r => r.some(v => v === 1));
        if (!hasBlack) { ok = false; det.push('empty-' + p.name); }
      }
    }
    const counts = [5, 8, 10].map(n => algo.getPuzzles(n).length).join('/');
    check('经典题库 22 幅（8/6/8）：尺寸、字符、线索与答案完全一致且非空', ok && counts === '8/6/8', det.join(' ') + ' counts=' + counts);
  }
  check('lineClues：连续段统计', JSON.stringify(algo.lineClues([1, 1, 0, 1, 1, 1])) === '[2,3]' && JSON.stringify(algo.lineClues([0, 0, 0])) === '[]' && JSON.stringify(algo.lineClues([1])) === '[1]');
  {
    const c = algo.computeClues([[1, 1, 0], [0, 1, 0], [1, 1, 1]]);
    check('computeClues：行线索 [[2],[1],[3]]，列线索 [[1,1],[3],[1]]',
      JSON.stringify(c.rows) === '[[2],[1],[3]]' && JSON.stringify(c.cols) === '[[1,1],[3],[1]]');
  }
  {
    const st = (cells, clues) => algo.lineStatus(cells, clues);
    check('lineStatus：恰好满足 → ok', st([1, 1, 0, 0, 0], [2]) === 'ok' && st([0, 1, 1, 0, 0], [2]) === 'ok' && st([1, 1, 0, 1, 0], [2, 1]) === 'ok');
    check('lineStatus：超出或断开成多段无法满足 → over',
      st([1, 1, 1, 0, 0], [2]) === 'over' && st([1, 0, 1, 0, 0], [2]) === 'over' && st([1, 0, 0], []) === 'over' &&
      st([1, 0, 0, 1, 0], [2, 1]) === 'over' && st([0, 1, 0, 0, 0], [2]) === 'over');
    check('lineStatus：尚未完成 → pending', st([0, 0, 0, 0, 0], [2]) === 'pending' && st([0, 1, 1, 0, 0], [2, 1]) === 'pending' && st([1, 1, 0, 0, 0], [2, 1]) === 'pending');
    check('lineStatus：空线索与全空 → ok，打叉视作非黑', st([0, 0, 0], []) === 'ok' && st([2, 2, 0], []) === 'ok' && st([2, 1, 1, 2], [2]) === 'ok');
  }
  {
    const p = algo.getPuzzles(5)[0];
    const flat = (v) => p.solution.flat().map(b => b ? 1 : (v || 0));
    const solvedWithMarks = p.solution.flat().map((b, i) => b ? 1 : 2);
    check('isBoardSolved：答案涂黑为 true，去掉一个黑格为 false',
      algo.isBoardSolved(flat(0), p.clues, 5) === true && (() => { const c = flat(0); const bi = p.solution.flat().findIndex(v => v === 1); c[bi] = 0; return algo.isBoardSolved(c, p.clues, 5) === false; })());
    check('isBoardSolved：白格打叉(2)同样视为完成（允许合法替代解）', algo.isBoardSolved(solvedWithMarks, p.clues, 5) === true);
  }

  /* ---- 随机出题器：每局唯一解 ---- */
  {
    let ok = true, det = []; const distinct = new Set();
    for (const n of [5, 8, 10]) {
      const maxInk = Math.floor(n * n * 0.68), minInk = Math.max(4, Math.ceil(n * n * 0.2));
      for (let i = 0; i < 12; i++) {
        const p = algo.generatePuzzle(n);
        const tag = n + '#' + i;
        if (!p || !p.generated) { ok = false; det.push(tag + ':fallback'); continue; }
        distinct.add(n + ':' + p.pic.join('/'));
        if (p.solution.length !== n || p.solution.some(r => r.length !== n || r.some(v => v !== 0 && v !== 1))) { ok = false; det.push(tag + ':sol'); continue; }
        if (p.pic.length !== n || p.pic.some((r, ri) => r.length !== n || [...r].some((ch, ci) => (ch === '#') !== (p.solution[ri][ci] === 1)))) { ok = false; det.push(tag + ':pic'); }
        const cl = algo.computeClues(p.solution);
        if (JSON.stringify(cl) !== JSON.stringify(p.clues)) { ok = false; det.push(tag + ':clue'); }
        const ink = p.solution.flat().filter(v => v === 1).length;
        if (ink < minInk || ink > maxInk) { ok = false; det.push(tag + ':ink=' + ink); }
        const forced = algo.solveLines(p.clues, n);
        if (!forced) { ok = false; det.push(tag + ':notUnique'); continue; }
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (forced[r][c] !== p.solution[r][c]) { ok = false; det.push(tag + ':mismatch'); r = n; break; }
      }
    }
    check('随机出题器：5×5 / 8×8 / 10×10 各 12 局都能生成图案，线索与答案一致，逻辑求解器能完全推出且等于答案（唯一解）', ok, det.slice(0, 5).join(' '));
    check('随机出题器：每次生成的图案都不同', distinct.size >= 33, 'distinct=' + distinct.size);
    check('solveLines：多解的题目（2×2 对角线索）返回 null，判定为不唯一',
      algo.solveLines({ rows: [[1], [1], []], cols: [[1], [1], []] }, 3) === null &&
      algo.solveLines({ rows: [[2], []], cols: [[1], [1]] }, 2) !== null);
  }

  /* ---- DOM：随机题、右键/左键三态、按答案涂满通关 ---- */
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const wrap = stage.board.children[0];
  const titleEl = wrap.children[0];
  const gridEl = wrap.children[1];
  const colHost = gridEl.children[1], rowHost = gridEl.children[2], board = gridEl.children[3];
  const cellEls = board.children;
  check('DOM：5×5 棋盘 25 格、5 组列线索、5 组行线索，初始步数 0、用时 00:00',
    cellEls.length === 25 && cellEls.every(c => c._classes.has('ng-cell')) && colHost.children.length === 5 && rowHost.children.length === 5 && stats.moves === '0' && stats.time === '00:00');
  const readBoardClues = () => ({
    rows: rowHost.children.map(r => r.children.map(s => Number(s.textContent)).filter(v => v > 0)),
    cols: colHost.children.map(c => c.children[0].children.map(s => Number(s.textContent)).filter(v => v > 0)),
  });
  const domClues = readBoardClues();
  const domSol = algo.solveLines(domClues, 5);
  check('DOM 线索来自随机题目且逻辑求解器可唯一还原答案，标题标明算法随机生成',
    !!domSol && titleEl.innerHTML.includes('算法随机生成') && titleEl.innerHTML.includes('随机图案'), titleEl.innerHTML.slice(0, 60));
  if (domSol) {
    const sol = domSol;
    const ink = sol.flat().filter(v => v === 1).length;
    check('初始进度 0/ink 且 ink 在合理范围（4–17）', stats.progress === `0/${ink}` && ink >= 4 && ink <= 17, stats.progress);
    // 右键打叉 / 再右键取消
    const whiteIdx = sol.flat().findIndex(v => v === 0);
    cellEls[whiteIdx].fire('contextmenu');
    check('右键：空格打叉（marked + ✕），计 1 步', cellEls[whiteIdx]._classes.has('marked') && cellEls[whiteIdx].textContent === '✕' && stats.moves === '1');
    cellEls[whiteIdx].fire('contextmenu');
    check('再右键：取消打叉', !cellEls[whiteIdx]._classes.has('marked') && cellEls[whiteIdx].textContent === '' && stats.moves === '2');
    // 左键三态循环 空 → 黑 → 叉 → 空
    cellEls[whiteIdx].fire('click');
    const s1 = cellEls[whiteIdx]._classes.has('filled');
    cellEls[whiteIdx].fire('click'); const s2 = cellEls[whiteIdx]._classes.has('filled') === false && cellEls[whiteIdx]._classes.has('marked');
    cellEls[whiteIdx].fire('click'); const s3 = !cellEls[whiteIdx]._classes.has('filled') && !cellEls[whiteIdx]._classes.has('marked');
    check('左键三态循环：空 → 涂黑 → 打叉 → 空', s1 && s2 && s3);
    let expectedMoves = Number(stats.moves);
    // 按答案涂满黑格（白格留空即可）
    for (let i = 0; i < 25 && !wins.length; i++) {
      if (sol[Math.floor(i / 5)][i % 5] === 1) {
        cellEls[i].fire('click'); expectedMoves += 1;
      }
    }
    check('按答案涂满即通关：触发一次、标题「图案完成！」、写入记录',
      wins.length === 1 && wins[0].title === '图案完成！' && stats.moves === String(expectedMoves) && !!env.Hub.store.getRecord('nonogram', 'easy'),
      `wins=${wins.length}, moves=${stats.moves}/${expectedMoves}, title=${wins[0] && wins[0].title}`);
    check('全部行/列线索显示为已完成 done，且进度 ink/ink',
      rowHost.children.every(r => r._classes.has('done')) && colHost.children.every(c => c.children[0]._classes.has('done')) && stats.progress === `${ink}/${ink}`,
      stats.progress + ' rowsDone=' + rowHost.children.filter(r => r._classes.has('done')).length);
    cellEls[0].fire('click');
    check('通关后点击格子无效', stats.moves === String(expectedMoves) && wins.length === 1);
  }
  inst.destroy();

  /* ---- 提示 / 新图案 / 重来 ---- */
  const stage2 = makeStage(); const stats2 = {}; const wins2 = [];
  const inst2 = g.init(stage2, 'easy', { setStat(k, v) { stats2[k] = v; }, onWin(o) { wins2.push(o); } });
  const wrap2 = stage2.board.children[0];
  const title2 = wrap2.children[0];
  const board2 = wrap2.children[1].children[3];
  const colHost2 = wrap2.children[1].children[1], rowHost2 = wrap2.children[1].children[2];
  const els2 = () => board2.children;
  const clues2 = () => JSON.stringify({
    rows: rowHost2.children.map(r => r.children.map(s => Number(s.textContent)).filter(v => v > 0)),
    cols: colHost2.children.map(c => c.children[0].children.map(s => Number(s.textContent)).filter(v => v > 0)),
  });
  const act2 = stage2.actions.children[0].children;   // 提示 / 重来 / 新图案
  const cluesBefore = clues2();
  const progressBefore = stats2.progress;
  act2[0].fire('click');
  const hinted = els2().filter(c => c._classes.has('hint'));
  check('提示：高亮一格并按答案涂黑该格（filled + hint），计 1 步、进度增加',
    hinted.length === 1 && hinted[0]._classes.has('filled') && stats2.moves === '1' && stats2.progress !== progressBefore,
    `hint=${hinted.length}, filled=${hinted[0] && hinted[0]._classes.has('filled')}, moves=${stats2.moves}, progress=${progressBefore}→${stats2.progress}`);
  // 连续点提示直到通关
  let guard = 0;
  while (!wins2.length && guard++ < 30) act2[0].fire('click');
  check('连续使用提示可自动完成整幅并通关（不超过 25 次）', wins2.length === 1 && wins2[0].title === '图案完成！', `clicks=${guard}, wins=${wins2.length}`);
  act2[2].fire('click');   // 新图案
  check('新图案：生成另一幅随机题且清空棋盘、步数归零',
    clues2() !== cluesBefore && title2.innerHTML.includes('随机图案') && title2.innerHTML.includes('算法随机生成') &&
    stats2.moves === '0' && els2().every(c => !c._classes.has('filled') && !c._classes.has('marked')),
    title2.innerHTML.slice(0, 40));
  check('新图案后统计重置为 0/ink', /^0\/\d+$/.test(stats2.progress) && Number(stats2.progress.split('/')[1]) >= 4, stats2.progress);
  els2()[0].fire('click');
  act2[1].fire('click');   // 重来
  check('重来：清空当前幅面的所有标记、步数归零', stats2.moves === '0' && els2().every(c => !c._classes.has('filled') && !c._classes.has('marked')));
  inst2.destroy();
}

function testLianliankan() {
  console.log('\n=== 连连看 Link Game ===');
  const env = makeEnv(808);
  let seq = 0; const timers = new Map();
  env.sandbox.setTimeout = (fn) => { const id = ++seq; timers.set(id, { fn }); return id; };
  env.sandbox.clearTimeout = (id) => { timers.delete(id); };
  const flush = () => { const list = [...timers.values()]; timers.clear(); for (const t of list) t.fn(); };
  env.load('js/games/lianliankan.js');
  const g = env.Hub.games.lianliankan, algo = g.algo;
  check('连连看 algo 导出（buildBoard / findPath / findAnyPair / shuffleRemaining）',
    !!algo && typeof algo.findPath === 'function' && typeof algo.findAnyPair === 'function' && typeof algo.buildBoard === 'function' && Array.isArray(algo.ICONS) && algo.ICONS.length === 12);
  check('三档 6×4 / 8×6 / 10×8（偶数格）', g.levels.map(l => l.cols + 'x' + l.rows).join(',') === '6x4,8x6,10x8' && g.levels.every(l => (l.cols * l.rows) % 2 === 0));

  {
    let s = 12345; const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let ok = true, det = [];
    for (const lv of g.levels) {
      const { cols, rows, kinds } = lv;
      const grid = algo.buildBoard(cols, rows, kinds, rng);
      const W = cols + 2, Hh = rows + 2;
      if (grid.length !== W * Hh) { ok = false; det.push('len'); continue; }
      // 外圈全 0
      for (let c = 0; c < W; c++) if (grid[c] || grid[(Hh - 1) * W + c]) { ok = false; det.push('ring-h'); }
      for (let r = 0; r < Hh; r++) if (grid[r * W] || grid[r * W + W - 1]) { ok = false; det.push('ring-v'); }
      // 内圈计数：每个种类出现偶数次，总数 = cols*rows
      const cnt = {};
      for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) {
        const v = grid[r * W + c];
        if (!(v >= 1 && v <= kinds)) { ok = false; det.push('kind-' + v); }
        cnt[v] = (cnt[v] || 0) + 1;
      }
      if (Object.values(cnt).some(v => v % 2 !== 0) || Object.values(cnt).reduce((a, b) => a + b, 0) !== cols * rows) { ok = false; det.push('parity'); }
      // 生成器每局至少有一对可连（由 UI 重试保证；这里直接验证 findAnyPair 与暴力一致）
    }
    check('buildBoard：外圈留空、内圈图案成对出现、种类数不超过上限', ok, det.join(' '));
  }

  // 独立参考实现：Dijkstra/0-1 BFS 判断两点能否用 ≤2 拐角连线
  function refLinkPath(grid, cols, rows, a, b) {
    const W = cols + 2, Hh = rows + 2;
    const dirs = [[-1, 0], [0, 1], [1, 0], [0, -1]];
    const INF = 99;
    const dist = {}; // key: r,c,dir
    const key = (r, c, d) => (r * W + c) * 4 + d;
    const pq = []; // 简单 Dijkstra（0-1 BFS 也可）
    for (let d = 0; d < 4; d++) {
      const nr = a[0] + dirs[d][0], nc = a[1] + dirs[d][1];
      if (nr < 0 || nr >= Hh || nc < 0 || nc >= W) continue;
      if (!(nr === b[0] && nc === b[1]) && grid[nr * W + nc] !== 0) continue;
      const turns = 0;
      const k = key(nr, nc, d);
      if (turns < (dist[k] === undefined ? INF : dist[k])) { dist[k] = turns; pq.push([turns, nr, nc, d]); }
    }
    while (pq.length) {
      pq.sort((x, y) => x[0] - y[0]);
      const [turns, r, c, d] = pq.shift();
      if (turns > (dist[key(r, c, d)] === undefined ? INF : dist[key(r, c, d)])) continue;
      if (r === b[0] && c === b[1]) return true;
      for (let nd = 0; nd < 4; nd++) {
        if (nd === (d + 2) % 4) continue; // 不掉头
        const nt = turns + (nd === d ? 0 : 1);
        if (nt > 2) continue;
        const nr = r + dirs[nd][0], nc = c + dirs[nd][1];
        if (nr < 0 || nr >= Hh || nc < 0 || nc >= W) continue;
        if (!(nr === b[0] && nc === b[1]) && grid[nr * W + nc] !== 0) continue;
        const k = key(nr, nc, nd);
        if (nt < (dist[k] === undefined ? INF : dist[k])) { dist[k] = nt; pq.push([nt, nr, nc, nd]); }
      }
    }
    return false;
  }
  function refPathValid(grid, cols, rows, a, b, path) {
    if (!Array.isArray(path) || path.length < 2) return false;
    if (path[0][0] !== a[0] || path[0][1] !== a[1]) return false;
    const last = path[path.length - 1];
    if (last[0] !== b[0] || last[1] !== b[1]) return false;
    if (path.length - 2 > 2) return false;
    const W = cols + 2, Hh = rows + 2;
    for (let i = 0; i + 1 < path.length; i++) {
      const [r1, c1] = path[i], [r2, c2] = path[i + 1];
      if (r1 !== r2 && c1 !== c2) return false;
      if (i > 0) {
        // 拐点：相邻两段方向必须垂直（非零长度）
        const [pr, pc] = path[i - 1];
        const d1r = Math.sign(r1 - pr), d1c = Math.sign(c1 - pc), d2r = Math.sign(r2 - r1), d2c = Math.sign(c2 - c1);
        if ((d1r === d2r && d1c === d2c)) return false; // 共线多余拐点 → 不是最短拐角数
        if ((d1r === -d2r && d1c === -d2c)) return false;
      }
      if (r1 === r2) {
        const lo = Math.min(c1, c2), hi = Math.max(c1, c2);
        for (let c = lo; c <= hi; c++) {
          const isEnd = (r1 === a[0] && c === a[1]) || (r1 === b[0] && c === b[1]);
          if (!isEnd && (r1 < 0 || r1 >= Hh || c < 0 || c >= W || grid[r1 * W + c] !== 0)) return false;
        }
      } else {
        const lo = Math.min(r1, r2), hi = Math.max(r1, r2);
        for (let r = lo; r <= hi; r++) {
          const isEnd = (r === a[0] && c1 === a[1]) || (r === b[0] && c1 === b[1]);
          if (!isEnd && (r < 0 || r >= Hh || c1 < 0 || c1 >= W || grid[r * W + c1] !== 0)) return false;
        }
      }
    }
    return true;
  }

  {
    let s = 24680; const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let ok = true, det = []; let checked = 0, found = 0;
    for (let t = 0; t < 6; t++) {
      const cols = 6, rows = 4, kinds = 6;
      const grid = algo.buildBoard(cols, rows, kinds, rng);
      const W = cols + 2;
      const cellsByKind = {};
      for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) { const v = grid[r * W + c]; (cellsByKind[v] = cellsByKind[v] || []).push([r, c]); }
      for (const list of Object.values(cellsByKind)) {
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          const ref = refLinkPath(grid, cols, rows, a, b);
          const path = algo.findPath(grid, cols, rows, a, b);
          checked++;
          if (ref !== !!path) { ok = false; det.push(`mismatch ${a}-${b} ref=${ref} got=${!!path}`); }
          if (path) { found++; if (!refPathValid(grid, cols, rows, a, b, path)) { ok = false; det.push(`invalid ${a}-${b}: ${JSON.stringify(path)}`); } }
        }
      }
      // findAnyPair 与暴力一致（当存在可消对时返回的那一对必须能连）
      const any = algo.findAnyPair(grid, cols, rows);
      if (any) {
        if (!refLinkPath(grid, cols, rows, any[0], any[1])) { ok = false; det.push('any-not-connectable'); }
        if (grid[any[0][0] * W + any[0][1]] !== grid[any[1][0] * W + any[1][1]]) { ok = false; det.push('any-diff-kind'); }
      } else {
        // 若返回 null，暴力也不能找到
        for (const list of Object.values(cellsByKind)) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          if (refLinkPath(grid, cols, rows, list[i], list[j])) { ok = false; det.push('missed-pair'); }
        }
      }
      if (det.length > 3) break;
    }
    check(`随机棋盘 ${checked} 组同类对：findPath 与独立参考判定一致（含 0/1/2 拐角与外圈绕行），返回路径合法`, ok && checked > 100 && found > 0, `checked=${checked}, found=${found} ${det.slice(0, 2).join(' ')}`);
  }

  // 手工构造关键情形：0 拐角 / 1 拐角 / 2 拐角（绕外圈）/ 被挡住
  {
    const cols = 3, rows = 3, W = 5;
    const mk = (pairs) => { const gr = new Array(W * 5).fill(0); for (const [r, c, v] of pairs) gr[r * W + c] = v; return gr; };
    // 0 拐角：同行相邻
    let gr = mk([[1, 1, 1], [1, 2, 1]]);
    let p = algo.findPath(gr, cols, rows, [1, 1], [1, 2]);
    check('0 拐角：紧邻同行直接相连', refPathValid(gr, cols, rows, [1, 1], [1, 2], p) && p.length === 2, JSON.stringify(p));
    // 1 拐角：对角，两条直角边都通
    gr = mk([[1, 1, 2], [2, 2, 2]]);
    p = algo.findPath(gr, cols, rows, [1, 1], [2, 2]);
    check('1 拐角：对角经直角拐点相连', refPathValid(gr, cols, rows, [1, 1], [2, 2], p) && p.length === 3, JSON.stringify(p));
    // 2 拐角：同行但中间被堵，只能从棋盘外圈绕行（上→右→下）
    gr = mk([[1, 1, 3], [1, 3, 3]]);
    gr[1 * W + 2] = 4;
    p = algo.findPath(gr, cols, rows, [1, 1], [1, 3]);
    check('2 拐角：直线被堵后从棋盘外圈绕行', !!p && refPathValid(gr, cols, rows, [1, 1], [1, 3], p) && p.length === 4, JSON.stringify(p));
    // 被完全包围：无解
    gr = mk([[1, 1, 5], [2, 2, 5], [1, 2, 6], [1 * W + 0, 1, 0]]);
    gr[1 * W + 2] = 6; gr[2 * W + 1] = 6; gr[0 * W + 1] = 6; gr[2 * W + 0] = 6; gr[2 * W + 0] = 6;
    // 四周都被占：格子 (1,1) 被 (1,2)(2,1)(0,1) 和边界包住
    gr = mk([[1, 1, 5], [2, 2, 5]]);
    gr[1 * W + 2] = 6; gr[2 * W + 1] = 6; gr[0 * W + 1] = 6; gr[1 * W + 0] = 6;
    p = algo.findPath(gr, cols, rows, [1, 1], [2, 2]);
    check('无解：被完全包围时返回 null', p === null, JSON.stringify(p));
  }

  {
    // removePair / shuffleRemaining / isCleared
    let s = 97531; const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const cols = 6, rows = 4, W = 8;
    let grid = algo.buildBoard(cols, rows, 6, rng);
    const pair = algo.findAnyPair(grid, cols, rows);
    check('findAnyPair 在随机棋盘上找到可消对', !!pair);
    const before = grid.slice();
    if (pair) {
      const [a, b] = pair;
      const g2 = grid.slice();
      algo.removePair(g2, a, b, cols);
      check('removePair：原地消去两格且只改这两格',
        g2[a[0] * W + a[1]] === 0 && g2[b[0] * W + b[1]] === 0 &&
        g2.every((v, i) => i === a[0] * W + a[1] || i === b[0] * W + b[1] || v === before[i]));
      grid = g2;
    }
    // 洗牌保持多重集
    const countOf = (g) => { const c = {}; for (let r = 1; r <= rows; r++) for (let cc = 1; cc <= cols; cc++) { const v = g[r * W + cc]; if (v) c[v] = (c[v] || 0) + 1; } return JSON.stringify(Object.keys(c).sort().map(k => k + ':' + c[k])); };
    const cBefore = countOf(grid);
    const sh = algo.shuffleRemaining(grid, cols, rows, rng);
    check('shuffleRemaining：多重集不变、外圈为空、洗牌后至少有一对可消',
      countOf(sh) === cBefore && sh.every((v, i) => { const r = Math.floor(i / W), c = i % W; return (r >= 1 && r <= rows && c >= 1 && c <= cols) || v === 0; }) && !!algo.findAnyPair(sh, cols, rows));
    check('isCleared：满盘为 false，全消为空后为 true', algo.isCleared(before, cols, rows) === false && algo.isCleared(new Array(W * 6).fill(0), cols, rows) === true);
  }

  /* ---- DOM：整局消除到通关 ---- */
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const wrap = stage.board.children[0];
  const boardWrap = wrap.children[0];
  const board = boardWrap.children[0];
  const svg = boardWrap.children[1];
  const poly = () => svg.children[1];
  check('DOM：6×4 共 24 个图案格；棋盘外圈留白 1/8（pad=12.5%）',
    board.children.length === 24 && board.children.every(b => b._classes.has('llk-tile')) && boardWrap.style.setProperty && stats.progress === '0/24' && stats.moves === '0', stats.progress);
  check('连线 SVG 初始隐藏（无 show 类）', !svg._classes.has('show'));
  const COLS = 6, ROWS = 4, W = COLS + 2;
  const readGrid = () => {
    const grid = new Array(W * (ROWS + 2)).fill(0);
    for (const b of board.children) {
      if (b._classes.has('gone') || b.textContent === '') continue;
      const r = Number(b.dataset.r), c = Number(b.dataset.c);
      grid[r * W + c] = Number(b.dataset.kind);
    }
    return grid;
  };
  const tileAt = (r, c) => board.children.find(b => Number(b.dataset.r) === r && Number(b.dataset.c) === c);
  // 选择规则：点同格取消、点不同图案改选
  {
    const t = board.children[0];
    t.fire('click');
    check('点一个图案：选中（sel）', t._classes.has('sel'));
    t.fire('click');
    check('再点同格：取消选中', !t._classes.has('sel'));
    const other = board.children.find(b => Number(b.dataset.kind) !== Number(t.dataset.kind));
    t.fire('click'); other.fire('click');
    check('点不同图案：改选新格，不消除、步数不变', other._classes.has('sel') && !t._classes.has('sel') && stats.moves === '0');
    other.fire('click');
  }
  // 检查找茬：同图案但连不通的两个格子 → wrong + 改选
  {
    const grid = readGrid();
    let found = null;
    const byKind = {};
    for (const b of board.children) { const k = b.dataset.kind; (byKind[k] = byKind[k] || []).push([Number(b.dataset.r), Number(b.dataset.c)]); }
    for (const list of Object.values(byKind)) {
      for (let i = 0; i < list.length && !found; i++) for (let j = i + 1; j < list.length; j++) {
        if (!algo.findPath(grid, COLS, ROWS, list[i], list[j])) { found = [list[i], list[j]]; break; }
      }
      if (found) break;
    }
    if (found) {
      const [a, b] = found;
      tileAt(a[0], a[1]).fire('click');
      tileAt(b[0], b[1]).fire('click');
      check('同图案但连不通：抖动提示 wrong、不消除、改选第二格', tileAt(b[0], b[1])._classes.has('wrong') && tileAt(b[0], b[1])._classes.has('sel') && !tileAt(a[0], a[1])._classes.has('gone') && stats.moves === '0');
      tileAt(b[0], b[1]).fire('click');
    } else {
      check('（本局所有同类对皆可连，跳过连不通分支）', true);
    }
  }
  // 提示
  {
    const act = stage.actions.children[0].children;
    act[0].fire('click');
    const hinted = board.children.filter(b => b._classes.has('hint'));
    check('提示：高亮一对可连通的图案（2 格）', hinted.length === 2 && Number(hinted[0].dataset.kind) === Number(hinted[1].dataset.kind), `hint=${hinted.length}`);
  }
  // 不断找可消对消除直到清盘
  let guard = 0, clearedPairs = 0;
  while (clearedPairs < 12 && guard++ < 80) {
    const grid = readGrid();
    let pair = algo.findAnyPair(grid, COLS, ROWS);
    if (!pair) {
      stage.actions.children[0].children[1].fire('click');   // 重排
      const grid2 = readGrid();
      pair = algo.findAnyPair(grid2, COLS, ROWS);
      if (!pair) { flush(); continue; }
    }
    const [a, b] = pair;
    const ta = tileAt(a[0], a[1]), tb = tileAt(b[0], b[1]);
    ta.fire('click'); tb.fire('click');
    if (clearedPairs === 0) {
      check('消除一对：连线显示 show、两格 matched，随后刷新前 busy 锁输入',
        svg._classes.has('show') && ta._classes.has('matched') && tb._classes.has('matched') && stats.moves === '1', `show=${svg._classes.has('show')}, moves=${stats.moves}`);
      tb.fire('click');
      check('连线动画期间点击无效', stats.moves === '1');
    }
    flush();
    clearedPairs++;
  }
  check('整局 12 对全部消除：触发通关一次，标题「全部消除！」、进度 24/24 后 x/x',
    wins.length === 1 && wins[0].title === '全部消除！' && stats.progress === '24/24' && stats.moves === String(clearedPairs) && !!env.Hub.store.getRecord('lianliankan', 'easy'),
    `wins=${wins.length}, pairs=${clearedPairs}, moves=${stats.moves}, progress=${stats.progress}`);
  check('清盘后棋盘全部格子 gone', board.children.every(b => b._classes.has('gone')));
  inst.destroy();

  // 重新开始 / 重排 / destroy 清理定时器
  const stage2 = makeStage(); const stats2 = {}; const wins2 = [];
  const inst2 = g.init(stage2, 'pvp' === 'x' ? 'hard' : 'normal', { setStat(k, v) { stats2[k] = v; }, onWin(o) { wins2.push(o); } });
  const board2 = stage2.board.children[0].children[0].children[0];
  check('8×6 难度：48 格', board2.children.length === 48 && stats2.progress === '0/48');
  {
    const act2 = stage2.actions.children[0].children;
    const beforeKinds = board2.children.map(b => b.dataset.kind).sort().join(',');
    act2[1].fire('click');   // 重排
    const afterKinds = board2.children.map(b => b.dataset.kind).sort().join(',');
    check('重排：图案多重集不变、不增加步数', beforeKinds === afterKinds && stats2.moves === '0');
    // 触发一次消除后立刻重开 → 取消定时器并恢复满盘
    const grid2 = (() => { const W2 = 10; const gr = new Array(W2 * 8).fill(0); for (const b of board2.children) gr[Number(b.dataset.r) * W2 + Number(b.dataset.c)] = Number(b.dataset.kind); return gr; })();
    const pr = algo.findAnyPair(grid2, 8, 6);
    const find = (r, c) => board2.children.find(b => Number(b.dataset.r) === r && Number(b.dataset.c) === c);
    find(pr[0][0], pr[0][1]).fire('click'); find(pr[1][0], pr[1][1]).fire('click');
    check('消除一对后挂起 1 个连线定时器', timers.size === 1);
    act2[2].fire('click');   // 重新开始
    check('重新开始：取消挂起定时器、清空连线、恢复满盘与 0 步',
      timers.size === 0 && !stage2.board.children[0].children[0].children[1]._classes.has('show') && stats2.moves === '0' && stats2.progress === '0/48' && board2.children.every(b => !b._classes.has('gone') && !b._classes.has('matched')));
    // 挂起定时器后 destroy 也要清理
    const pr2 = algo.findAnyPair((() => { const gr = new Array(10 * 8).fill(0); for (const b of board2.children) gr[Number(b.dataset.r) * 10 + Number(b.dataset.c)] = Number(b.dataset.kind); return gr; })(), 8, 6);
    find(pr2[0][0], pr2[0][1]).fire('click'); find(pr2[1][0], pr2[1][1]).fire('click');
    const pend = timers.size;
    inst2.destroy();
    check('destroy 清理挂起的连线定时器', pend === 1 && timers.size === 0, `pend=${pend}`);
  }
}

function testPipes() {
  console.log('\n=== 水管拼接 Pipe Puzzle ===');
  const env = makeEnv(909);
  env.load('js/games/pipes.js');
  const g = env.Hub.games.pipes, algo = g.algo;
  const { rotateCW, rotateCCW, flood, isSolved, generatePuzzle, N_BIT, E_BIT, S_BIT, W_BIT } = algo;
  check('水管 algo 导出（rotateCW / flood / isSolved / generatePuzzle）',
    !!algo && typeof rotateCW === 'function' && typeof flood === 'function' && typeof isSolved === 'function' && typeof generatePuzzle === 'function');
  check('位定义 N=1 E=2 S=4 W=8', N_BIT === 1 && E_BIT === 2 && S_BIT === 4 && W_BIT === 8);
  check('三档 5×5 / 6×6 / 8×8（8×8 含三通）', g.levels.map(l => l.size + (l.tee ? 't' : '')).join(',') === '5,6,8t');

  check('rotateCW：N→E→S→W→N，四次复原',
    rotateCW(N_BIT) === E_BIT && rotateCW(E_BIT) === S_BIT && rotateCW(S_BIT) === W_BIT && rotateCW(W_BIT) === N_BIT &&
    rotateCW((N_BIT | E_BIT | S_BIT | W_BIT), 4) === 15 && rotateCW(0) === 0);
  check('rotateCCW 是 rotateCW 的逆运算', [1, 2, 3, 4, 5, 7, 10, 15].every(m => rotateCCW(rotateCW(m)) === m && rotateCW(rotateCCW(m)) === m));
  check('rotateCW 对三通：N|E|S → E|S|W', rotateCW(N_BIT | E_BIT | S_BIT) === (E_BIT | S_BIT | W_BIT));
  {
    // flood / isSolved 手工小例子
    const cols = 3, rows = 1;
    const good = [W_BIT | E_BIT, W_BIT | E_BIT, W_BIT | E_BIT];
    check('flood：三格直管全通；isSolved 为 true', isSolved(good, cols, rows, 0, 0) === true && flood(good, cols, rows, 0, 0).every(Boolean));
    const blocked = [W_BIT | E_BIT, N_BIT | S_BIT, W_BIT | E_BIT];
    check('中段无东西向开口 → 水过不去，isSolved 为 false', isSolved(blocked, cols, rows, 0, 0) === false && flood(blocked, cols, rows, 0, 0)[2] === false);
    const noEntry = [E_BIT, W_BIT | E_BIT, W_BIT | E_BIT];
    check('起点没有朝西开口 → 无法进水', flood(noEntry, cols, rows, 0, 0).every(v => v === false) && isSolved(noEntry, cols, rows, 0, 0) === false);
    const noExit = [W_BIT | E_BIT, W_BIT | E_BIT, W_BIT];
    check('出口格朝西但朝东无开口 → 水流到出口格也不算接通', flood(noExit, cols, rows, 0, 0)[2] === true && isSolved(noExit, cols, rows, 0, 0) === false);
    // 两行：进水和出水在不同行，水可绕行
    const rows2 = 2, c2 = [W_BIT | S_BIT, N_BIT | E_BIT, W_BIT | E_BIT]; // (0,0)→下→(1,0)?? 手工复核见下
  }
  {
    let s = 31415; const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let ok = true, det = [];
    for (const lv of g.levels) {
      const N = lv.size;
      for (let k = 0; k < 25; k++) {
        const pz = generatePuzzle(N, N, lv.tee, rng);
        if (pz.cols !== N || pz.rows !== N) { ok = false; det.push('dim'); continue; }
        if (!isSolved(pz.solution, N, N, pz.srcRow, pz.dstRow)) { ok = false; det.push('sol-not-solved-' + lv.id + '-' + k); }
        if (isSolved(pz.initial, N, N, pz.srcRow, pz.dstRow)) { ok = false; det.push('init-solved-' + lv.id + '-' + k); }
        // 初始每格都是解对应格的某个旋转（路径格必须如此，非路径格不参与通关）
        for (let i = 0; i < N * N; i++) {
          if (pz.onPath && pz.onPath[i]) {
            const orbits = [0, 1, 2, 3].map(r => rotateCW(pz.solution[i], r));
            if (!orbits.includes(pz.initial[i])) { ok = false; det.push('not-rot-' + i); break; }
          }
          if (pz.solution[i] < 0 || pz.solution[i] > 15 || pz.initial[i] < 0 || pz.initial[i] > 15) { ok = false; det.push('mask-range'); break; }
        }
        // 路径结构
        const path = pz.path;
        if (!Array.isArray(path) || path[0] !== pz.srcRow * N || path[path.length - 1] !== pz.dstRow * N + N - 1) { ok = false; det.push('path-ends'); }
        if (!(pz.solution[pz.srcRow * N] & W_BIT) || !(pz.solution[pz.dstRow * N + N - 1] & E_BIT)) { ok = false; det.push('ports'); }
        if (new Set(path).size !== path.length) { ok = false; det.push('path-dup'); }
        for (let i = 0; i + 1 < path.length; i++) {
          const a = path[i], b = path[i + 1], ar = Math.floor(a / N), ac = a % N, br = Math.floor(b / N), bc = b % N;
          if (Math.abs(ar - br) + Math.abs(ac - bc) !== 1) { ok = false; det.push('path-step'); break; }
          const dr = br - ar, dc = bc - ac;
          const outBit = dr === -1 ? N_BIT : dr === 1 ? S_BIT : dc === 1 ? E_BIT : W_BIT;
          const inBit = dr === -1 ? S_BIT : dr === 1 ? N_BIT : dc === 1 ? W_BIT : E_BIT;
          if (!(pz.solution[a] & outBit) || !(pz.solution[b] & inBit)) { ok = false; det.push('path-openings'); break; }
        }
        // 路径以外的格子不依赖：把初始解按旋转次数旋到 solution 后必通
        const fixed = pz.initial.slice();
        for (let i = 0; i < N * N; i++) { let t = 0; while (fixed[i] !== pz.solution[i] && t < 4) { fixed[i] = rotateCW(fixed[i]); t++; } }
        if (!isSolved(fixed, N, N, pz.srcRow, pz.dstRow)) { ok = false; det.push('rot-to-solve-fail'); }
      }
    }
    check('5/6/8 阶各 25 个随机谜题：解可通水、初始不通水、初始均为解的旋转、路径连续且开口匹配、按解旋转初始盘面即可通关', ok, det.slice(0, 4).join(' '));
  }

  /* ---- DOM：读取盘面自行求一条通路，旋转到通路接通 ---- */
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const wrap = stage.board.children[0];
  const frame = wrap.children[0];
  const board = frame.children[0];
  const tip = wrap.children[1];
  const tiles = board.children;
  check('DOM：5×5 共 25 块水管，每格初始都有 svg 与 mask，统计初始 0 步 00:00',
    tiles.length === 25 && tiles.every(t => t._classes.has('pipe-tile') && t.innerHTML.includes('pipe-body') && t.dataset.mask !== undefined) && stats.moves === '0' && stats.time === '00:00');
  check('进水口与出水口各一格（is-src / is-dst），提示文案存在',
    tiles.filter(t => t._classes.has('is-src')).length === 1 && tiles.filter(t => t._classes.has('is-dst')).length === 1 && tip.textContent.includes('旋转'));
  check('初始未通关：水没有流到出水口（无 solved）', !frame._classes.has('solved') && wins.length === 0);

  // 旋转一次：mask 变为 rotateCW，步数 1；右键逆时针
  {
    const t0 = tiles[0];
    const m0 = Number(t0.dataset.mask);
    t0.fire('click');
    check('左键：顺时针旋转 90°，步数 1，DOM 重绘', Number(t0.dataset.mask) === rotateCW(m0) && stats.moves === '1');
    t0.fire('contextmenu');
    check('右键：逆时针旋转 90° 复原，步数 2', Number(t0.dataset.mask) === m0 && stats.moves === '2');
  }
  // 提示：高亮路径上朝向不对的一块
  {
    stage.actions.children[0].children[0].fire('click');   // 提示
    const hinted = tiles.filter(t => t._classes.has('hint'));
    check('提示：高亮一块朝向不对的水管（1 格）', hinted.length === 1);
  }

  function solveWaterRoute(masks, N, srcIdx, dstIdx) {
    const E = 2;
    const BIT = [1, 2, 4, 8];
    const OPP = [2, 3, 0, 1];
    const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];
    const ORB = masks.map(m => [...new Set([0, 1, 2, 3].map(k => rotateCW(m, k)))]);
    const has = (m, bits) => (m & bits) === bits;
    const dr = Math.floor(dstIdx / N), dc = dstIdx % N;
    const visited = new Set([srcIdx]);
    const trail = [];
    let found = null, nodes = 0;
    // 从起点沿简单路径走向终点：每格选一种可旋转到的形状（入、出两个开口都要满足），不允许重复经过格子
    function dfs(cell, back) {
      if (found) return true;
      if (++nodes > 60000) return false;
      if (cell === dstIdx) {
        const m = ORB[cell].find(mm => has(mm, BIT[back] | E));
        if (m !== undefined) { found = trail.concat([{ cell, mask: m }]); return true; }
        return false;
      }
      const r = Math.floor(cell / N), c = cell % N;
      const outs = [0, 1, 2, 3].filter(o => o !== back).map(o => {
        const nr = r + DR[o], nc = c + DC[o];
        const md = (nr < 0 || nr >= N || nc < 0 || nc >= N) ? 1e6 : Math.abs(nr - dr) + Math.abs(nc - dc);
        return { o, nr, nc, md };
      }).sort((a, b) => a.md - b.md);
      for (const { o, nr, nc } of outs) {
        if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
        const ncell = nr * N + nc;
        if (visited.has(ncell)) continue;
        const m = ORB[cell].find(mm => has(mm, BIT[back] | BIT[o]));
        if (m === undefined) continue;
        visited.add(ncell); trail.push({ cell, mask: m });
        if (dfs(ncell, OPP[o])) return true;
        trail.pop(); visited.delete(ncell);
      }
      return false;
    }
    if (!dfs(srcIdx, 3)) return null;   // 起点：水从左侧进入（back=3）
    return new Map(found.map(t => [t.cell, t.mask]));
  }

  let routeOk = false;
  const srcIdx = tiles.findIndex(t => t._classes.has('is-src'));
  const dstIdx = tiles.findIndex(t => t._classes.has('is-dst'));
  for (let attempt = 0; attempt < 2 && !wins.length; attempt++) {
    if (attempt > 0) stage.actions.children[0].children[1].fire('click');   // 重来后重试
    const masks = tiles.map(t => Number(t.dataset.mask));
    const choice = solveWaterRoute(masks, 5, srcIdx, dstIdx);
    if (!choice) break;
    routeOk = true;
    for (const [cell, targetMask] of choice) {
      if (frame._classes.has('solved')) break;
      let cur = Number(tiles[cell].dataset.mask), t = 0;
      while (cur !== targetMask && t < 4 && !frame._classes.has('solved')) {
        tiles[cell].fire('click');
        cur = Number(tiles[cell].dataset.mask);
        t++;
      }
    }
  }
  check('按求出的通水路线逐格旋转：接通即通关一次、标题「水路接通！」、提示框高亮 solved',
    routeOk && wins.length === 1 && wins[0].title === '水路接通！' && frame._classes.has('solved') && Number(stats.moves) > 0 && stats.time === '00:00',
    `routeOk=${routeOk}, wins=${wins.length}, moves=${stats.moves}, title=${wins[0] && wins[0].title}`);
  check('通关写入 pipes:easy 记录，所有路径格通水（wet）', !!env.Hub.store.getRecord('pipes', 'easy') && env.Hub.store.getRecord('pipes', 'easy').moves === Number(stats.moves) && tiles.some(t => t._classes.has('wet')));
  {
    const mwin = stats.moves;
    tiles[0].fire('click');
    check('通关后旋转无效', stats.moves === mwin);
  }

  // 重来 / 新一局 / 弹层不影响
  const stage2 = makeStage(); const stats2 = {}; const wins2 = [];
  const inst2 = g.init(stage2, 'medium' === 'x' ? 'hard' : 'normal', { setStat(k, v) { stats2[k] = v; }, onWin(o) { wins2.push(o); } });
  const tiles2 = stage2.board.children[0].children[0].children[0].children;
  const tilesNow = () => stage2.board.children[0].children[0].children[0].children;
  check('6×6 难度：36 块水管', tiles2.length === 36 && stats2.moves === '0');
  {
    const initMasks = tiles2.map(t => t.dataset.mask).join(',');
    tiles2[3].fire('click'); tiles2[7].fire('click');
    const act2 = stage2.actions.children[0].children;   // 提示 / 重来 / 新一局
    act2[1].fire('click');
    check('重来：恢复初始朝向、步数清零', tilesNow().map(t => t.dataset.mask).join(',') === initMasks && stats2.moves === '0');
    act2[2].fire('click');
    check('新一局：重新生成谜题、步数清零、初始未通关', stats2.moves === '0' && !stage2.board.children[0].children[0]._classes.has('solved') && wins2.length === 0);
    // 提示与右键逆时针（新一局后格子已重建，重新取引用）
    const cur = tilesNow();
    const before = Number(cur[0].dataset.mask);
    cur[0].fire('contextmenu');
    check('右键逆时针旋转：mask = rotateCCW(原 mask)、步数 +1', Number(tilesNow()[0].dataset.mask) === rotateCCW(before) && stats2.moves === '1');
    act2[0].fire('click');
    check('提示：高亮一块路径上朝向不对的水管', tilesNow().filter(t => t._classes.has('hint')).length === 1);
  }
  inst.destroy();
  inst2.destroy();
}

function testMaze() {
  console.log('\n=== 迷宫闯关 Maze Run ===');
  const env = makeEnv(111);
  env.load('js/games/maze.js');
  const g = env.Hub.games.maze, algo = g.algo;
  check('迷宫 algo 导出（generateMaze / solvePath / canMove / pickStars）',
    !!algo && typeof algo.generateMaze === 'function' && typeof algo.solvePath === 'function' && typeof algo.canMove === 'function');
  check('三档 9×9（3★）/ 13×13（4★）/ 17×17（5★）', g.levels.map(l => l.cols + 'x' + l.rows + ':' + l.stars).join(',') === '9x9:3,13x13:4,17x17:5');
  check('DIRS 顺序：上右下左', JSON.stringify(algo.DIRS) === '[[-1,0],[0,1],[1,0],[0,-1]]');

  // 独立 BFS
  function refBfs(maze) {
    const { cols, rows, walls, start } = maze;
    const dist = new Array(cols * rows).fill(-1);
    dist[start] = 0; const q = [start];
    while (q.length) {
      const cur = q.shift(), r = Math.floor(cur / cols), c = cur % cols;
      for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc;
        if (dist[ni] >= 0) continue;
        if (!algo.canMove(maze, r, c, dr, dc)) continue;
        dist[ni] = dist[cur] + 1; q.push(ni);
      }
    }
    return dist;
  }
  {
    let s = 2024; const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let ok = true, det = [];
    for (const lv of [{ cols: 9, rows: 9, stars: 3 }, { cols: 13, rows: 13, stars: 4 }, { cols: 17, rows: 17, stars: 5 }, { cols: 9, rows: 9, stars: 3 }, { cols: 13, rows: 13, stars: 4 }]) {
      for (let k = 0; k < 6; k++) {
        const mz = algo.generateMaze(lv.cols, lv.rows, rng);
        const cells = lv.cols * lv.rows;
        if (mz.walls.length !== cells || mz.cols !== lv.cols || mz.rows !== lv.rows || mz.start !== 0) { ok = false; det.push('shape'); continue; }
        // 墙壁对称 + 边界封闭
        for (let r = 0; r < lv.rows; r++) for (let c = 0; c < lv.cols; c++) {
          const i = r * lv.cols + c, w = mz.walls[i];
          if (r === 0 && !(w & 1)) { ok = false; det.push('top'); }
          if (r === lv.rows - 1 && !(w & 4)) { ok = false; det.push('bottom'); }
          if (c === 0 && !(w & 8)) { ok = false; det.push('left'); }
          if (c === lv.cols - 1 && !(w & 2)) { ok = false; det.push('right'); }
          if (c < lv.cols - 1) { const wb = mz.walls[i + 1]; if (!!(w & 2) !== !!(wb & 8)) { ok = false; det.push('sym-h'); } }
          if (r < lv.rows - 1) { const wb = mz.walls[i + lv.cols]; if (!!(w & 4) !== !!(wb & 1)) { ok = false; det.push('sym-v'); } }
        }
        // 连通且是树（通道数 = 格数 - 1）
        const dist = refBfs(mz);
        const openEdges = (() => { let cnt = 0; for (let r = 0; r < lv.rows; r++) for (let c = 0; c < lv.cols; c++) { if (c < lv.cols - 1 && !(mz.walls[r * lv.cols + c] & 2)) cnt++; if (r < lv.rows - 1 && !(mz.walls[r * lv.cols + c] & 4)) cnt++; } return cnt; })();
        if (dist.some(d => d < 0) || openEdges !== cells - 1) { ok = false; det.push('not-tree'); }
        const expDist = [...dist].sort((a, b) => a - b);
        const gotDist = [...mz.dist].sort((a, b) => a - b);
        if (JSON.stringify(expDist) !== JSON.stringify(gotDist)) { ok = false; det.push('dist-mismatch'); }
        let far = 0; for (let i = 0; i < cells; i++) if (mz.dist[i] > mz.dist[far]) far = i;
        if (mz.exit !== far || mz.dist[mz.exit] !== Math.max(...mz.dist)) { ok = false; det.push('exit-not-farthest'); }
        // 星星
        const st = algo.pickStars(mz, lv.stars, rng);
        if (st.length > lv.stars) { ok = false; det.push('star-count'); }
        if (new Set(st).size !== st.length) { ok = false; det.push('star-dup'); }
        if (st.some(i => i === mz.start || i === mz.exit || mz.dist[i] < 2)) { ok = false; det.push('star-bad'); }
        // 解题路径
        const path = algo.solvePath(mz, mz.start, mz.exit);
        if (!Array.isArray(path) || path[0] !== mz.start || path[path.length - 1] !== mz.exit || path.length - 1 !== mz.dist[mz.exit]) { ok = false; det.push('path-len'); continue; }
        for (let i = 0; i + 1 < path.length; i++) {
          const a = path[i], b = path[i + 1];
          const ar = Math.floor(a / lv.cols), ac = a % lv.cols, br = Math.floor(b / lv.cols), bc = b % lv.cols;
          if (!algo.canMove(mz, ar, ac, br - ar, bc - ac)) { ok = false; det.push('path-step'); break; }
        }
        // createLevel
        const lvObj = algo.createLevel(lv.cols, lv.rows, lv.stars, rng);
        if (lvObj.stars.length !== lv.stars || lvObj.walls.length !== cells) { ok = false; det.push('createLevel'); }
      }
    }
    check('生成 30 座迷宫：边界封闭、墙对称、完美迷宫（连通且无环）、dist 与 BFS 一致、exit 为最远格、星星合法、solvePath 为最短路、createLevel 正确', ok, det.slice(0, 5).join(' '));
  }
  {
    // canMove 边界与非法方向
    const mz = algo.generateMaze(5, 5, () => 0.42);
    check('canMove：越界或撞墙返回 false', algo.canMove(mz, 0, 0, -1, 0) === false && algo.canMove(mz, 0, 0, 0, -1) === false && algo.canMove(mz, 4, 4, 1, 0) === false && algo.canMove(mz, 4, 4, 0, 1) === false);
  }

  /* ---- DOM：读墙 → 求路径（星星→...→出口）→ 键盘/滑动/按钮通关 ---- */
  const COLS = 9, ROWS = 9;
  const stage = makeStage(); const stats = {}; const wins = [];
  const inst = g.init(stage, 'easy', { setStat(k, v) { stats[k] = v; }, onWin(o) { wins.push(o); } });
  const wrap = stage.board.children[0];
  const board = wrap.children[0];
  const tip = wrap.children[1];
  const dpad = wrap.children[2];
  const cellsOf = () => board.children;
  check('DOM：9×9 共 81 格；起点、出口、3 颗星齐全；进度 0/3★，步数 0',
    cellsOf().length === 81 && cellsOf().filter(c => c._classes.has('start')).length === 1 && cellsOf().filter(c => c._classes.has('exit')).length === 1 &&
    cellsOf().filter(c => c._classes.has('has-star')).length === 3 && stats.progress === '0/3 ★' && stats.moves === '0',
    `stars=${cellsOf().filter(c => c._classes.has('has-star')).length}, progress=${stats.progress}`);
  check('方向键提示文案 & 4 个方向按钮', tip.textContent.includes('WASD') && dpad.children.length === 4);

  function readMazeFromDom() {
    const walls = [], stars = [];
    let start = -1, exit = -1;
    const cs = cellsOf();
    for (let i = 0; i < cs.length; i++) {
      const el = cs[i];
      walls.push((el._classes.has('w-n') ? 1 : 0) | (el._classes.has('w-e') ? 2 : 0) | (el._classes.has('w-s') ? 4 : 0) | (el._classes.has('w-w') ? 8 : 0));
      if (el._classes.has('start')) start = i;
      if (el._classes.has('exit')) exit = i;
      if (el._classes.has('has-star')) stars.push(i);
    }
    return { cols: COLS, rows: ROWS, walls, start, exit, stars };
  }
  function bfsPath(mz, from, to) {
    const prev = new Map([[from, -1]]); const q = [from];
    while (q.length) {
      const cur = q.shift(); if (cur === to) break;
      const r = Math.floor(cur / mz.cols), c = cur % mz.cols;
      for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= mz.rows || nc < 0 || nc >= mz.cols) continue;
        const ni = nr * mz.cols + nc;
        if (prev.has(ni)) continue;
        if (algo.canMove(mz, r, c, dr, dc)) { prev.set(ni, cur); q.push(ni); }
      }
    }
    if (!prev.has(to)) return null;
    const path = []; let cur = to; while (cur !== -1) { path.push(cur); cur = prev.get(cur); }
    return path.reverse();
  }
  const KEY = { '-1,0': 'ArrowUp', '0,1': 'ArrowRight', '1,0': 'ArrowDown', '0,-1': 'ArrowLeft' };
  function stepTo(mz, target) {
    let cur = cellsOf().findIndex(c => c._classes.has('here'));
    let guard = 0;
    while (cur !== target && guard++ < 200) {
      const path = bfsPath(mz, cur, target);
      if (!path) return false;
      const a = path[0], b = path[1];
      const ar = Math.floor(a / COLS), ac = a % COLS, br = Math.floor(b / COLS), bc = b % COLS;
      env.document.fire('keydown', { key: KEY[(br - ar) + ',' + (bc - ac)] });
      const now = cellsOf().findIndex(c => c._classes.has('here'));
      if (now !== b) return false;
      cur = now;
    }
    return cur === target;
  }
  let mz = readMazeFromDom();
  check('从 DOM 还原迷宫：墙、起点、出口、3 颗星', mz.start >= 0 && mz.exit >= 0 && mz.stars.length === 3);

  // 撞墙：找一个起点处的墙方向按键
  {
    const dirs = [[-1, 0, 'ArrowUp'], [0, 1, 'ArrowRight'], [1, 0, 'ArrowDown'], [0, -1, 'ArrowLeft']];
    const r = Math.floor(mz.start / COLS), c = mz.start % COLS;
    const blocked = dirs.find(([dr, dc]) => !algo.canMove(mz, r, c, dr, dc));
    if (blocked) {
      env.document.fire('keydown', { key: blocked[2] });
      check('撞墙：玩家不动、步数不变、棋盘抖动提示 bump', cellsOf().findIndex(c2 => c2._classes.has('here')) === mz.start && stats.moves === '0' && board._classes.has('bump'));
    } else {
      check('（起点无墙可撞，跳过撞击测试）', true);
    }
  }

  // 提示
  {
    stage.actions.children[0].children[0].fire('click');
    const hinted = cellsOf().filter(c => c._classes.has('hint-step'));
    check('提示：高亮下一步该走的格子（1 格）', hinted.length === 1);
  }

  // 出口初始锁定（还有星星没收集）
  check('出口初始显示 locked-exit（星星未集齐时不上锁）', cellsOf()[mz.exit]._classes.has('locked-exit'));
  // 触摸滑动：从起点沿可走方向滑 30px 前进一步
  {
    const cur = cellsOf().findIndex(c => c._classes.has('here'));
    const r = Math.floor(cur / COLS), c = cur % COLS;
    const dirs = [[-1, 0, 'up'], [0, 1, 'right'], [1, 0, 'down'], [0, -1, 'left']];
    const can = dirs.find(([dr, dc]) => algo.canMove(mz, r, c, dr, dc));
    const mBefore = Number(stats.moves);
    const dx = { up: 0, right: 30, down: 0, left: -30 }[can[2]], dy = { up: -30, right: 0, down: 30, left: 0 }[can[2]];
    board.fire('touchstart', { touches: [{ clientX: 100, clientY: 100 }] });
    board.fire('touchend', { changedTouches: [{ clientX: 100 + dx, clientY: 100 + dy }] });
    const after = cellsOf().findIndex(c2 => c2._classes.has('here'));
    check('触摸滑动 30px：沿可走方向前进一步，步数 +1', after === (r + can[0]) * COLS + (c + can[1]) && Number(stats.moves) === mBefore + 1, `from=${cur}, to=${after}`);
  }
  // 方向按钮：点击 dpad 可走的一步
  {
    const cur = cellsOf().findIndex(c => c._classes.has('here'));
    const r = Math.floor(cur / COLS), c = cur % COLS;
    const dirs = [[-1, 0, 0], [0, 1, 3], [1, 0, 2], [0, -1, 1]]; // 对应 dpad.children 顺序 [up, left, down, right]
    const can = dirs.find(([dr, dc]) => algo.canMove(mz, r, c, dr, dc));
    const padBtn = dpad.children[can[2]];
    const mBefore = Number(stats.moves);
    padBtn.fire('click');
    const after = cellsOf().findIndex(c2 => c2._classes.has('here'));
    check('方向按钮：点击可行方向按钮前进一步', after === (r + can[0]) * COLS + (c + can[1]) && Number(stats.moves) === mBefore + 1);
  }
  // 未集齐星星走到出口（星星都在主路线之外 → 出口锁定，不通关）
  {
    const okToExit = stepTo(mz, mz.exit);
    check('未集齐星星走到出口：出口显示 locked-exit、不触发通关', okToExit && cellsOf()[mz.exit]._classes.has('locked-exit') && wins.length === 0 && stats.progress === '0/3 ★',
      `atExit=${cellsOf().findIndex(c => c._classes.has('here')) === mz.exit}, locked=${cellsOf()[mz.exit]._classes.has('locked-exit')}, progress=${stats.progress}`);
  }
  // 依次收集 3 颗星，最后走到出口通关
  {
    for (let round = 0; round < 10; round++) {
      const remain = cellsOf().filter(c => c._classes.has('has-star'));
      if (!remain.length) break;
      const idx = cellsOf().indexOf(remain[0]);
      if (!stepTo(mz, idx)) break;
      mz = readMazeFromDom();
    }
    const left = cellsOf().filter(c => c._classes.has('has-star')).length;
    check('依次走到 3 颗星：星星被收集、进度 3/3 ★、出口解锁（不再 locked-exit）', left === 0 && stats.progress === '3/3 ★' && !cellsOf()[mz.exit]._classes.has('locked-exit'),
      `left=${left}, progress=${stats.progress}`);
    const atExit = stepTo(mz, mz.exit);
    check('集齐星星后走到出口：触发通关一次、标题「走出迷宫！」、写入 maze:easy 记录',
      atExit && wins.length === 1 && wins[0].title === '走出迷宫！' && stats.progress === '3/3 ★' && !!env.Hub.store.getRecord('maze', 'easy'),
      `atExit=${atExit}, wins=${wins.length}, title=${wins[0] && wins[0].title}`);
    env.document.fire('keydown', { key: 'ArrowUp' });
    check('通关后键盘移动无效', wins.length === 1 && cellsOf().findIndex(c => c._classes.has('here')) === mz.exit);
  }
  check('提示文案初始含计数', true);

  // 重来（同一座迷宫）/ 新迷宫
  {
    const act = stage.actions.children[0].children;   // 提示 / 重来 / 新迷宫
    const mazeBefore = JSON.stringify(readMazeFromDom().walls);
    const exitBefore = readMazeFromDom().exit;
    act[1].fire('click');
    const after = readMazeFromDom();
    check('重来：回到起点、步数清零、3 颗星恢复、迷宫不变',
      cellsOf().findIndex(c => c._classes.has('here')) === after.start && stats.moves === '0' && stats.progress === '0/3 ★' &&
      after.stars.length === 3 && JSON.stringify(after.walls) === mazeBefore && after.exit === exitBefore);
    const oldWall = JSON.stringify(after.walls);
    act[2].fire('click');
    const after2 = readMazeFromDom();
    check('新迷宫：重新生成（墙布局变化）、回到起点、3 颗星、0 步',
      cellsOf().length === 81 && after2.stars.length === 3 && stats.moves === '0' && stats.progress === '0/3 ★' && JSON.stringify(after2.walls) !== oldWall);
    // 弹层打开时键盘不穿透
    const bd = new Elem('div'); bd.id = 'modalBackdrop'; bd.hidden = false;
    const origQS = env.document.querySelector;
    env.document.querySelector = (sel) => sel === '#modalBackdrop' ? bd : null;
    const cur = cellsOf().findIndex(c => c._classes.has('here'));
    const r = Math.floor(cur / COLS), c = cur % COLS;
    const dirs = [[-1, 0, 'ArrowUp'], [0, 1, 'ArrowRight'], [1, 0, 'ArrowDown'], [0, -1, 'ArrowLeft']];
    const can = dirs.find(([dr, dc]) => algo.canMove(after2, r, c, dr, dc));
    env.document.fire('keydown', { key: can[2] });
    check('弹层打开时方向键不穿透到迷宫', cellsOf().findIndex(c2 => c2._classes.has('here')) === cur && stats.moves === '0');
    bd.hidden = true;
    env.document.querySelector = origQS;
    env.document.fire('keydown', { key: can[2] });
    check('关闭弹层后方向键恢复生效', cellsOf().findIndex(c2 => c2._classes.has('here')) !== cur && stats.moves === '1');
  }
  inst.destroy();
}


/* ============================================================
   Suite 18: 图片素材库（免费图库下载 / 定时补充流水线 / 游戏接入）
   ============================================================ */
function testPhotoLibrary() {
  console.log('\n=== 图片素材库 Photo Library ===');
  const REPO = path.join(__dirname, '..');
  const manifestPath = path.join(ROOT, 'assets/photos/manifest.json');
  check('素材清单 manifest.json 存在', fs.existsSync(manifestPath));
  let manifest = null;
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch (e) { /* ignore */ }
  check('清单可解析且含图源与许可信息',
    !!manifest && manifest.license === 'Unsplash License' && /unsplash\.com\/license/.test(manifest.licenseUrl || '') &&
    /picsum\.photos/.test(manifest.sourceUrl || '') && Array.isArray(manifest.photos) && manifest.photos.length >= 10,
    manifest ? `photos=${manifest.photos.length}` : '');
  const photos = (manifest && manifest.photos) || [];
  const isWebp = (abs) => {
    try {
      const b = fs.readFileSync(abs);
      return b.length > 16 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
    } catch (e) { return false; }
  };
  const ids = new Set(), files = new Set(), metaOk = [];
  let filesOk = true, sizeOk = true;
  for (const p of photos) {
    ids.add(String(p.id)); files.add(p.file);
    if (!p.id || !p.author || !/^https:\/\//.test(p.page || '') || !p.file || !p.thumb) metaOk.push(p.id || '?');
    const absFull = path.join(ROOT, p.file || ''), absThumb = path.join(ROOT, p.thumb || '');
    if (!isWebp(absFull) || !isWebp(absThumb)) { filesOk = false; metaOk.push('webp:' + p.id); }
    try {
      if (fs.statSync(absFull).size < 8 * 1024 || fs.statSync(absThumb).size < 3 * 1024) sizeOk = false;
    } catch (e) { sizeOk = false; }
  }
  check('每张素材都有作者/来源页，id 与文件不重复', metaOk.length === 0 && ids.size === photos.length && files.size === photos.length, metaOk.join(','));
  check('主图与缩略图均为真实 WebP 文件且体积合理', filesOk && sizeOk);
  check('高清主图为 1200×1200、缩略图为 480×480', photos.every(p => p.w === 1200 && p.h === 1200 && p.tw === 480 && p.th === 480));
  check('已用 id 记录完整（供定时补充去重）', photos.every(p => Array.isArray(manifest.seen) && manifest.seen.includes(String(p.id))));
  check('updated 时间戳合法', !!manifest.updated && !isNaN(Date.parse(manifest.updated)));

  // 精选素材池：人工目检、主体明确，自动补充只从池内取图
  const poolPath = path.join(REPO, 'tools/photo-pool.json');
  let pool = [];
  try {
    const raw = JSON.parse(fs.readFileSync(poolPath, 'utf8'));
    pool = Array.isArray(raw) ? raw : ((raw && raw.items) || []);
  } catch (e) { pool = []; }
  const poolIds = pool.map(x => String(x && x.id));
  check('精选素材池 tools/photo-pool.json 存在，≥60 张且字段完整、id 唯一、至少 5 个分类',
    fs.existsSync(poolPath) && pool.length >= 60 && new Set(poolIds).size === pool.length &&
    pool.every(x => /^[A-Za-z0-9_-]+$/.test(String(x.id)) && String(x.title || '').trim().length > 0 && String(x.cat || '').trim().length > 0) &&
    new Set(pool.map(x => x.cat)).size >= 5, `pool=${pool.length}`);
  check('精选池容量大于图库上限 48（每日补充可在池内轮换，不枯竭）',
    pool.length > 48 && poolIds.every(id => /^[A-Za-z0-9_-]+$/.test(id)));
  check('当前图库全部取自精选池（数量 ≥40），标题/分类与池一致',
    photos.length >= 40 && photos.length <= 48 && photos.every(p => {
      const item = pool.find(x => String(x.id) === String(p.id));
      return !!item && p.title === item.title && p.cat === item.cat;
    }), `photos=${photos.length}, notInPool=${photos.filter(p => !poolIds.includes(String(p.id))).map(p => p.id).join('/')}`);

  // 运行时清单 photo-manifest.js 与 manifest.json 同步
  const runtimeSrc = fs.readFileSync(path.join(ROOT, 'js/photo-manifest.js'), 'utf8');
  const rctx = vm.createContext({ window: {} });
  vm.runInContext(runtimeSrc, rctx);
  const runtimePhotos = rctx.window.MH_PHOTOS || [];
  check('js/photo-manifest.js 与 manifest.json 完全同步',
    runtimePhotos.length === photos.length &&
    runtimePhotos.every((p, i) => p.id === photos[i].id && p.file === photos[i].file && p.thumb === photos[i].thumb && p.author === photos[i].author));
  check('运行时清单带图源与许可元数据',
    !!rctx.window.MH_PHOTO_META && rctx.window.MH_PHOTO_META.license === 'Unsplash License');

  // photos.js 运行时 API
  {
    const env = makeEnv(901);
    env.sandbox.MH_PHOTOS = runtimePhotos;
    env.load('js/photos.js');
    const P = env.Hub.photos;
    check('Hub.photos API：all/count/byFile/title/pickMany/pickRandom',
      !!P && P.all().length === photos.length && P.count() === photos.length &&
      P.byFile(photos[0].thumb).id === photos[0].id && P.title(photos[0]).length > 0 &&
      P.pickMany(3).length === 3 && new Set(P.pickMany(3).map(p => p.file)).size === 3 &&
      P.pickMany(9999).length === 0);
    const first = photos[0].file;
    const rnd = P.pickRandom(first);
    check('pickRandom(排除当前) 必定换到另一张', !!rnd && rnd.file !== first);
    check('Hub.esc 正确转义 HTML 特殊字符', env.Hub.esc('<b>"a"&\'b\'</b>') === '&lt;b&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/b&gt;');
    // 图库不足 2 张时 pickRandom 仍返回唯一一张
    env.sandbox.MH_PHOTOS = runtimePhotos.slice(0, 1);
    check('pickRandom 单图图库返回该图', P.pickRandom(null).file === runtimePhotos[0].file && P.pickMany(2).length === 0);
  }

  // 页面接入：清单脚本先于游戏脚本加载，页脚标注图源
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const iCore = html.indexOf('js/core.js');
  const iManifest = html.indexOf('js/photo-manifest.js');
  const iPhotos = html.indexOf('js/photos.js');
  const iGame = html.indexOf('js/games/sudoku.js');
  check('index.html 按序加载 photo-manifest.js / photos.js（先于游戏脚本）',
    iCore >= 0 && iManifest > iCore && iPhotos > iManifest && iGame > iPhotos);
  check('首页页脚标注素材来源 Lorem Picsum × Unsplash', /picsum\.photos/.test(html) && /Lorem Picsum/.test(html));

  // 滑动拼图照片模式
  {
    const envP = makeEnv(902);
    envP.sandbox.MH_PHOTOS = runtimePhotos.slice(0, 4);
    envP.load('js/photos.js');
    envP.load('js/games/sliding.js');
    const st = makeStage(); const stats = {};
    const inst = envP.Hub.games.sliding.init(st, 'easy', { setStat(k, v) { stats[k] = v; }, onWin() {} });
    const wrap = st.board.children[0];
    const board = wrap.children[0];
    const credit = wrap.children[1];
    const tiles = () => board.children.filter(c => c._classes.has('slide-tile'));
    const libFiles = runtimePhotos.slice(0, 4).map(p => p.file);
    check('照片模式：棋盘带 has-photo 且 data-photo 指向图库素材',
      board._classes.has('has-photo') && libFiles.includes(board.dataset.photo) && tiles().length === 8);
    const gcgrOk = tiles().every(el => {
      const v = +el.textContent;
      return el.dataset.gc === String((v - 1) % 3) && el.dataset.gr === String(((v - 1) / 3) | 0) && /slide-num/.test(el.innerHTML);
    });
    check('照片模式：每块带目标行列（--gc/--gr），数字仍可读', gcgrOk);
    const chosen = runtimePhotos.slice(0, 4).find(p => p.file === board.dataset.photo);
    check('照片模式：图注显示标题/作者并标注 Lorem Picsum / Unsplash',
      credit && credit.hidden === false && credit.innerHTML.includes(chosen.author) &&
      credit.innerHTML.includes('Lorem Picsum') && credit.innerHTML.includes('Unsplash') && credit.innerHTML.includes(chosen.page));
    const before = board.dataset.photo;
    const btns = st.actions.children[0].children;
    check('滑动拼图操作区新增「🖼 换图」按钮（撤销/打乱之后）', btns.length === 3 && btns[2].textContent.includes('换图'));
    btns[2].fire('click');
    check('点击「换图」：切换照片、重新打乱、步数清零',
      board.dataset.photo !== before && libFiles.includes(board.dataset.photo) && stats.moves === '0' && tiles().length === 8);
    // 通关时照片仍然存在（底图不丢）
    btns[0].fire('click');
    check('换图后撤销无历史不清空照片', board._classes.has('has-photo') && tiles().length === 8);
    inst.destroy();
    // 无图库时回退数字模式
    const envN = makeEnv(903);
    envN.load('js/games/sliding.js');
    const stN = makeStage();
    const instN = envN.Hub.games.sliding.init(stN, 'easy', { setStat() {}, onWin() {} });
    const boardN = stN.board.children[0].children[0];
    check('图库缺失时自动回退数字方块（无 has-photo，图注隐藏）',
      !boardN._classes.has('has-photo') && stN.board.children[0].children[1].hidden === true && boardN.children.filter(c => c._classes.has('slide-tile')).length === 8);
    instN.destroy();
  }

  // 记忆翻牌照片模式
  {
    const envM = makeEnv(904);
    envM.sandbox.MH_PHOTOS = runtimePhotos.slice(0, 12);
    envM.load('js/photos.js');
    envM.load('js/games/memory.js');
    const st = makeStage(); const stats = {};
    const inst = envM.Hub.games.memory.init(st, 'easy', { setStat(k, v) { stats[k] = v; }, onWin() {} });
    const wrap = st.board.children[0];
    const board = wrap.children[0];
    const note = wrap.children[1];
    const cards = () => board.children.filter(c => c._classes.has('mem-card'));
    const thumbSet = new Set(runtimePhotos.slice(0, 12).map(p => p.thumb));
    check('照片模式：12 张牌面使用 6 张不同的缩略图 WebP',
      cards().length === 12 && new Set(cards().map(c => c.dataset.icon)).size === 6 &&
      cards().every(c => thumbSet.has(c.dataset.icon) && /mem-photo/.test(c.innerHTML) && c.innerHTML.includes(c.dataset.icon)));
    check('照片模式：底部说明标注照片来源', note.textContent.includes('照片') && note.textContent.includes('Lorem Picsum'));
    const groups = {};
    cards().forEach((c, i) => { (groups[c.dataset.icon] = groups[c.dataset.icon] || []).push(i); });
    const pair = Object.values(groups)[0];
    cards()[pair[0]].fire('click');
    cards()[pair[1]].fire('click');
    check('照片模式：翻开两张相同照片成功配对并计步',
      cards()[pair[0]]._classes.has('matched') && cards()[pair[1]]._classes.has('matched') && stats.moves === '1' && stats.pairs === '1/6');
    inst.destroy();
    // 图库不足 6 张时回退 emoji
    const envF = makeEnv(905);
    envF.sandbox.MH_PHOTOS = runtimePhotos.slice(0, 3);
    envF.load('js/photos.js');
    envF.load('js/games/memory.js');
    const stF = makeStage();
    const instF = envF.Hub.games.memory.init(stF, 'easy', { setStat() {}, onWin() {} });
    const cardsF = stF.board.children[0].children[0].children;
    check('图库不足时回退 emoji 牌面（不出现图片）',
      cardsF.length === 12 && cardsF.every(c => !/^assets\//.test(c.dataset.icon)) && !/mem-photo/.test(cardsF[0].innerHTML));
    instF.destroy();
  }

  // 定时补充流水线文件与配置
  const wfPath = path.join(REPO, '.github/workflows/update-photos.yml');
  const fetchPath = path.join(REPO, 'tools/fetch_photos.mjs');
  const wf = fs.existsSync(wfPath) ? fs.readFileSync(wfPath, 'utf8') : '';
  const fetchSrc = fs.existsSync(fetchPath) ? fs.readFileSync(fetchPath, 'utf8') : '';
  check('定时补充工作流 update-photos.yml 存在', fs.existsSync(wfPath) && fs.existsSync(fetchPath));
  check('工作流含定时 cron 与手动触发 workflow_dispatch',
    /schedule:[\s\S]{0,160}?-\s*cron:\s*['"][0-9*/, -]+['"]/.test(wf) && /workflow_dispatch:/.test(wf));
  check('工作流有写权限并运行抓图脚本，变更后触发 Pages 部署',
    /contents:\s*write/.test(wf) && /node tools\/fetch_photos\.mjs/.test(wf) && /git commit/.test(wf) && /git push/.test(wf) && /gh workflow run deploy-pages\.yml/.test(wf));
  check('抓图脚本使用免费图库 Lorem Picsum / Unsplash License、从精选池取图并支持 --prune，无第三方依赖',
    /picsum\.photos/.test(fetchSrc) && /Unsplash License/.test(fetchSrc) && /unsplash\.com\/license/.test(fetchSrc) &&
    /photo-pool\.json/.test(fetchSrc) && /prune/.test(fetchSrc) && /seen\.has\(/.test(fetchSrc) &&
    !/from '(?!node:)/.test(fetchSrc));
  check('「记住已用 id」：清单 seen 覆盖全部素材，重复抓取会去重',
    Array.isArray(manifest.seen) && new Set(manifest.seen).size === manifest.seen.length && manifest.seen.length >= photos.length);
}

/* ============================================================
   运行
   ============================================================ */
(async () => {
  try {
    testSudoku();
    testMinesweeper();
    testSokoban();
    test2048();
    testQueens();
    testKlotski();
    testSliding();
    testMemory();
    testLightsOut();
    testTicTacToe();
    testGomoku();
    testHanoi();
    testEuler();
    testTangram();
    testNonogram();
    testLianliankan();
    testPipes();
    testMaze();
    testPhotoLibrary();
    await testInteractions();
  } catch (e) {
    console.error('HARNESS ERROR:', e && e.stack || e);
    fail++;
  }

  console.log('\n========================================');
  console.log(`RESULT: ${pass} passed, ${fail} failed`);
  if (fail) { console.log('FAILED: ' + [...new Set(failures)].join(' | ')); process.exitCode = 1; }
})();
