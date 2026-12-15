/* ============================================================
   MINIGAME HUB — Core utilities
   ============================================================ */
(function () {
  'use strict';

  const Hub = {};

  /* ---------- DOM 简写 ---------- */
  Hub.$ = (sel, root) => (root || document).querySelector(sel);
  Hub.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  Hub.el = function (tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  };

  /* 弹层是否打开（打开时游戏键盘输入应暂停，避免误操作底层棋盘） */
  Hub.modalOpen = function () {
    const bd = Hub.$('#modalBackdrop');
    return !!(bd && bd.hidden === false);
  };

  /* ---------- 随机数 ---------- */
  Hub.randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  Hub.shuffle = function (arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Hub.randInt(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  Hub.pick = (arr) => arr[Hub.randInt(0, arr.length - 1)];

  /* ---------- 计时格式化 ---------- */
  Hub.fmtTime = function (sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  };

  /* ---------- 本地存档 ---------- */
  const STORE_KEY = 'minigame_hub_v1';
  Hub.store = {
    read() {
      try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
      catch (e) { return {}; }
    },
    write(data) {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
    },
    // 记录通关：game+difficulty 维度，保存最佳成绩
    recordWin(game, difficulty, stats) {
      const d = this.read();
      d.wins = (d.wins || 0) + 1;
      d.records = d.records || {};
      const key = game + ':' + difficulty;
      const prev = d.records[key];
      const better = !prev || this._isBetter(game, stats, prev);
      if (better) {
        d.records[key] = Object.assign({}, stats, { at: Date.now() });
      }
      this.write(d);
      return better;
    },
    _isBetter(game, cur, prev) {
      // 时间优先，其次步数
      if (cur.time != null && prev.time != null) return cur.time < prev.time;
      if (cur.moves != null && prev.moves != null) return cur.moves < prev.moves;
      if (cur.score != null && prev.score != null) return cur.score > prev.score;
      return true;
    },
    getRecord(game, difficulty) {
      return this.read().records?.[game + ':' + difficulty] || null;
    }
  };

  /* ---------- Toast ---------- */
  let toastTimer = null;
  Hub.toast = function (msg) {
    const t = Hub.$('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  };

  /* ---------- 彩带庆祝 ---------- */
  Hub.confetti = function () {
    const c = Hub.$('#confetti');
    if (!c) return;
    const colors = ['#7c8cff', '#b388ff', '#37d3c0', '#e3b341', '#f85149', '#3fb950'];
    for (let i = 0; i < 70; i++) {
      const p = document.createElement('i');
      p.style.left = Hub.randInt(0, 100) + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
      p.style.animationDelay = (Math.random() * .4) + 's';
      if (i % 3 === 0) p.style.borderRadius = '50%';
      c.appendChild(p);
      setTimeout(() => p.remove(), 3400);
    }
  };

  /* ---------- 计时器类 ---------- */
  Hub.Timer = function (onTick) {
    let sec = 0, id = null, running = false;
    const api = {
      start() {
        if (running) return;
        running = true;
        id = setInterval(() => { sec++; onTick && onTick(sec); }, 1000);
      },
      stop() { running = false; clearInterval(id); id = null; },
      reset() { api.stop(); sec = 0; onTick && onTick(0); },
      get() { return sec; },
      isRunning() { return running; }
    };
    return api;
  };

  /* ---------- 游戏注册表 ---------- */
  Hub.games = {};
  Hub.registerGame = function (def) { Hub.games[def.id] = def; };

  window.Hub = Hub;
})();
