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
    this.style = { cssText: '', setProperty() {} };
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
  set innerHTML(v) { this._html = String(v); this.children = []; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  remove() {
    if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; }
  }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this._listeners[t] = (this._listeners[t] || []).filter(f => f !== fn); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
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
   Suite 6: 交互回归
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
   运行
   ============================================================ */
(async () => {
  try {
    testSudoku();
    testMinesweeper();
    testSokoban();
    test2048();
    testQueens();
    await testInteractions();
  } catch (e) {
    console.error('HARNESS ERROR:', e && e.stack || e);
    fail++;
  }

  console.log('\n========================================');
  console.log(`RESULT: ${pass} passed, ${fail} failed`);
  if (fail) { console.log('FAILED: ' + [...new Set(failures)].join(' | ')); process.exitCode = 1; }
})();
