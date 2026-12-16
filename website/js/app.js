/* ============================================================
   MINIGAME HUB — App orchestrator
   ============================================================ */
(function () {
  'use strict';
  const H = window.Hub;
  const $ = H.$, el = H.el;

  let currentGame = null;      // 当前游戏定义
  let currentLevel = null;     // 当前难度 id
  let instance = null;         // 当前游戏实例
  let winTimer = null;         // 延迟弹出结算弹层的定时器（切局/回首页时必须取消）

  const homeView = $('#homeView');
  const gameView = $('#gameView');
  const grid = $('#gameGrid');
  const diffBar = $('#difficultyBar');
  const statRow = $('#statRow');
  const boardHost = $('#boardHost');
  const actionRow = $('#actionRow');

  /* ---------- 首页游戏卡片 ---------- */
  const order = ['sudoku', 'queens', 'klotski', 'sliding', 'memory', 'minesweeper', 'sokoban', '2048',
    'lightsout', 'tictactoe', 'gomoku', 'hanoi', 'euler', 'tangram', 'nonogram', 'lianliankan', 'pipes', 'maze'];
  order.forEach((id, i) => {
    const g = H.games[id];
    if (!g) return;
    const card = el('button', 'game-card');
    card.type = 'button';
    card.style.setProperty('--gc', g.color);
    card.style.animationDelay = (i * 60) + 'ms';
    card.innerHTML = `
      <div class="card-top">
        <div class="card-icon">${g.icon}</div>
        <div class="card-badge">${g.levels.length} 档难度</div>
      </div>
      <div class="card-body">
        <div class="card-title">${g.name}</div>
        <div class="card-en">${g.en}</div>
        <div class="card-desc">${g.desc}</div>
        <div class="card-foot">
          <div class="card-levels">${g.levels.map(() => '<span class="level-dot on"></span>').join('')}</div>
          <div class="card-play">开始游戏 <svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></div>
        </div>
      </div>`;
    card.addEventListener('click', () => openGame(id));
    grid.appendChild(card);
  });

  function updateHeroTotal() {
    const wins = H.store.read().wins || 0;
    $('#heroTotal').textContent = wins;
  }
  updateHeroTotal();

  /* ---------- 路由 ---------- */
  function showHome() {
    clearWinTimer();
    closeModal();
    if (instance && instance.destroy) { instance.destroy(); instance = null; }
    currentGame = null;
    gameView.classList.remove('active');
    homeView.classList.add('active');
    $('#siteHeader').style.display = '';
    updateHeroTotal();
    window.scrollTo({ top: 0, behavior: 'instant' });
    history.replaceState(null, '', location.pathname);
  }

  function openGame(id, levelId) {
    const g = H.games[id];
    if (!g) return;
    if (instance && instance.destroy) { instance.destroy(); instance = null; }
    currentGame = g;
    currentLevel = levelId || g.levels[0].id;

    homeView.classList.remove('active');
    gameView.classList.add('active');
    document.documentElement.style.setProperty('--game-color', g.color);
    $('#gameHeadingEn').textContent = g.en;
    $('#gameHeadingZh').textContent = g.name;
    $('#headerTag').textContent = g.name + ' · ' + g.en;

    // 难度按钮
    diffBar.innerHTML = '';
    g.levels.forEach(l => {
      const b = el('button', 'diff-btn' + (l.id === currentLevel ? ' active' : ''), l.label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => {
        if (l.id === currentLevel) return;
        currentLevel = l.id;
        H.$$('.diff-btn', diffBar).forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        startGame();
      });
      diffBar.appendChild(b);
    });

    startGame();
    window.scrollTo({ top: 0, behavior: 'instant' });
    history.replaceState({ game: id }, '', '#' + id);
  }

  function startGame() {
    clearWinTimer();
    if (instance && instance.destroy) { instance.destroy(); instance = null; }
    statRow.innerHTML = '';
    boardHost.innerHTML = '';
    actionRow.innerHTML = '';
    instance = currentGame.init({ board: boardHost, actions: actionRow, stats: statRow }, currentLevel, {
      setStat: setStat,
      onWin: showWin
    });
  }

  /* ---------- 统计栏 ---------- */
  function setStat(key, value) {
    let item = statRow.querySelector(`[data-stat="${key}"]`);
    const labels = {
      time: '用时', mistakes: '错误', progress: '进度', mines: '剩余雷',
      opened: '已揭开', moves: '步数', pushes: '推动', score: '分数', best: '最高', target: '目标',
      max: '最大方块', cats: '已放猫咪', hints: '提示', optimal: '最少步数', tiles: '方块', pairs: '配对'
    };
    if (!item) {
      item = el('div', 'stat');
      item.dataset.stat = key;
      const accent = (key === 'score' || key === 'target' || key === 'best' || key === 'max' || key === 'mines' || key === 'cats' || key === 'pairs') ? ' accent' : '';
      item.innerHTML = `<div class="stat-label">${labels[key] || key}</div><div class="stat-value${accent}">${value}</div>`;
      statRow.appendChild(item);
    } else {
      item.querySelector('.stat-value').textContent = value;
    }
  }

  /* ---------- 弹层 ---------- */
  const backdrop = $('#modalBackdrop');
  const modalBody = $('#modalBody');
  const modalDialog = backdrop.querySelector('.modal');
  const modalClose = $('#modalClose');
  let lastFocused = null;
  function clearWinTimer() {
    if (winTimer) { clearTimeout(winTimer); winTimer = null; }
  }
  function focusablesInModal() {
    return Array.from(backdrop.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter(n => !n.disabled && (n.offsetParent !== null || n === document.activeElement));
  }
  function openModal(html) {
    clearWinTimer();                 // 已有新弹层要开，作废尚未触发的结算弹层
    if (backdrop.hidden) lastFocused = document.activeElement;
    modalBody.innerHTML = html;
    const title = modalBody.querySelector('h3');
    if (title) {
      title.id = 'modalTitle';
      modalDialog.setAttribute('aria-label', title.textContent);
    } else {
      modalDialog.setAttribute('aria-label', '提示');
    }
    backdrop.hidden = false;
    if (modalClose) modalClose.focus({ preventScroll: true });
  }
  function closeModal() {
    clearWinTimer();
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    if (lastFocused && lastFocused.isConnected && lastFocused !== document.body) {
      try { lastFocused.focus({ preventScroll: true }); } catch (e) {}
    } else if (backdrop.contains(document.activeElement)) {
      // 鼠标打开时触发元素本就没有焦点：主动失焦，别把焦点留在隐藏的弹层里
      try { document.activeElement.blur(); } catch (e) {}
    }
    lastFocused = null;
  }
  modalClose.addEventListener('click', closeModal);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(); });
  document.addEventListener('keydown', e => {
    if (backdrop.hidden) return;
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.key !== 'Tab') return;
    // 焦点圈定在弹层内，避免 Tab 移到背后的棋盘上
    const list = focusablesInModal();
    if (!list.length) { e.preventDefault(); return; }
    const first = list[0], last = list[list.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !backdrop.contains(active)) { e.preventDefault(); last.focus(); }
    } else if (active === last || !backdrop.contains(active)) {
      e.preventDefault(); first.focus();
    }
  });

  function showWin(info) {
    clearWinTimer();
    if (info.lost) {
      winTimer = setTimeout(() => {
        winTimer = null;
        openModal(`
          <div class="win-badge" style="color:var(--danger);border-color:var(--danger);background:color-mix(in srgb,var(--danger) 12%,transparent)">
            <svg viewBox="0 0 24 24"><path d="M12 8v5m0 3h.01"/><circle cx="12" cy="12" r="9"/></svg>
          </div>
          <h3 style="text-align:center">${info.title}</h3>
          <p style="text-align:center;color:var(--text-2);font-size:13px">${info.desc}</p>
          <div class="win-stats"><div class="win-stat"><b>${info.stats.time}s</b><span>用时</span></div></div>
          <button class="action-btn primary" id="winAgain" style="width:100%">再来一局</button>`);
        $('#winAgain').addEventListener('click', () => { closeModal(); startGame(); });
      }, 200);
      return;
    }
    H.confetti();
    winTimer = setTimeout(() => {
      winTimer = null;
      const statsHtml = Object.entries(info.stats || {}).map(([k, v]) => {
        const names = { time: '用时', moves: '步数', pushes: '推动', mistakes: '错误', score: '分数', hints: '提示', cats: '猫咪', optimal: '最少步数', progress: '进度' };
        const val = k === 'time' ? v + 's' : v;
        return `<div class="win-stat"><b>${val}</b><span>${names[k] || k}</span></div>`;
      }).join('');
      openModal(`
        <div class="win-badge"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></div>
        <h3 style="text-align:center">${info.title}</h3>
        <p style="text-align:center;color:var(--text-2);font-size:13px">${info.desc}${info.best ? ' · 新纪录！' : ''}</p>
        <div class="win-stats">${statsHtml}</div>
        <div style="display:flex;gap:10px">
          <button class="action-btn" id="winHome" style="flex:1">返回首页</button>
          <button class="action-btn primary" id="winAgain" style="flex:1">再来一局</button>
        </div>`);
      $('#winAgain').addEventListener('click', () => { closeModal(); startGame(); });
      $('#winHome').addEventListener('click', () => { closeModal(); showHome(); });
    }, 300);
  }

  /* ---------- 规则弹层 ---------- */
  $('#gameInfoBtn').addEventListener('click', () => {
    if (!currentGame) return;
    openModal(`
      <h3>${currentGame.name} · 玩法</h3>
      <div class="modal-sub">HOW TO PLAY</div>
      <ul class="rule-list">
        ${currentGame.rules.map((r, i) => `<li><span class="rule-num">${i + 1}</span><span>${r}</span></li>`).join('')}
      </ul>`);
  });

  /* ---------- 战绩弹层 ---------- */
  $('#statsBtn').addEventListener('click', () => {
    const d = H.store.read();
    const recs = d.records || {};
    const rows = Object.entries(recs).map(([k, v]) => {
      const [gid, lid] = k.split(':');
      const g = H.games[gid];
      const lvl = g?.levels.find(l => l.id === lid);
      const names = { time: '用时', moves: '步数', pushes: '推动', mistakes: '错误', score: '分数', hints: '提示', cats: '猫咪' };
      const detail = Object.entries(v).filter(([kk]) => kk !== 'at').map(([kk, vv]) => `${names[kk] || kk} ${kk === 'time' ? vv + 's' : vv}`).join(' · ');
      const date = v.at ? new Date(v.at).toLocaleDateString('zh-CN') : '—';
      return `<tr><td>${g?.name || gid} · ${lvl?.label || lid}</td><td class="mono">${detail}</td><td>${date}</td></tr>`;
    }).join('');
    openModal(`
      <h3>我的战绩</h3>
      <div class="modal-sub">YOUR RECORDS · 本机保存</div>
      <div style="display:flex;gap:12px;margin-bottom:20px">
        <div class="metric"><div style="font-size:11px;color:var(--text-3)">累计通关</div><div style="font-family:var(--font-mono);font-size:26px;font-weight:700">${d.wins || 0}</div></div>
        <div class="metric"><div style="font-size:11px;color:var(--text-3)">达成纪录</div><div style="font-family:var(--font-mono);font-size:26px;font-weight:700">${Object.keys(recs).length}</div></div>
      </div>
      ${rows ? `<table class="stat-table"><thead><tr><th>游戏</th><th>最佳成绩</th><th>日期</th></tr></thead><tbody>${rows}</tbody></table>`
             : '<div class="empty-stats">还没有战绩，去玩一局吧 🎮</div>'}`);
  });

  /* ---------- 主题切换 ---------- */
  const themeBtn = $('#themeBtn');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    themeBtn.setAttribute('aria-label', t === 'light' ? '切换到深色主题' : '切换到浅色主题');
  }
  // 隐私模式/禁用存储时 localStorage 可能抛异常，不能让它中断后续初始化
  let savedTheme = null;
  try { savedTheme = localStorage.getItem('mh_theme'); } catch (e) {}
  if (savedTheme) applyTheme(savedTheme);
  else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) applyTheme('light');
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next);
    try { localStorage.setItem('mh_theme', next); } catch (e) {}
  });

  /* ---------- 导航绑定 ---------- */
  $('#backBtn').addEventListener('click', showHome);
  document.querySelectorAll('[data-nav="home"]').forEach(a => {
    a.addEventListener('click', e => { e.preventDefault(); showHome(); });
  });
  // 地址栏 hash 变化 / 前进后退：按 hash 路由（#游戏id 进游戏，其余回首页）
  function routeFromLocation() {
    const h = location.hash.replace('#', '');
    if (H.games[h]) {
      if (!currentGame || currentGame.id !== h) openGame(h);
    } else if (currentGame || !homeView.classList.contains('active')) {
      showHome();
    }
  }
  window.addEventListener('popstate', routeFromLocation);
  window.addEventListener('hashchange', routeFromLocation);

  /* ---------- 深链启动 ---------- */
  const hash = location.hash.replace('#', '');
  if (H.games[hash]) openGame(hash);
})();
