/* ============================================================
   MINIGAME HUB — 图片素材库运行时
   数据来源：js/photo-manifest.js（由 tools/fetch_photos.mjs 自动生成，
   素材来自 Lorem Picsum / Unsplash，遵循 Unsplash License）。
   ============================================================ */
(function () {
  'use strict';
  const Hub = window.Hub;

  function list() {
    const raw = (typeof window.MH_PHOTOS !== 'undefined' && Array.isArray(window.MH_PHOTOS)) ? window.MH_PHOTOS : [];
    return raw.filter(p => p && p.file);
  }
  function meta() {
    return (typeof window.MH_PHOTO_META !== 'undefined' && window.MH_PHOTO_META) || {};
  }

  Hub.photos = {
    source() { return meta().source || 'Lorem Picsum'; },
    license() { return meta().license || 'Unsplash License'; },
    licenseUrl() { return meta().licenseUrl || 'https://unsplash.com/license'; },
    all() { return list(); },
    count() { return list().length; },
    byFile(file) {
      return list().find(p => p.file === file || p.thumb === file) || null;
    },
    title(p) { return p ? (p.title || ('图 ' + p.id)) : ''; },
    // 随机取一张；传入 excludeFile 时尽量避开它（换图不重复）
    pickRandom(excludeFile) {
      const all = list();
      if (!all.length) return null;
      if (all.length === 1) return all[0];
      let p = Hub.pick(all);
      let guard = 0;
      while (excludeFile && p.file === excludeFile && guard++ < 12) p = Hub.pick(all);
      if (excludeFile && p.file === excludeFile) p = all.find(x => x.file !== excludeFile) || p;
      return p;
    },
    // 随机取 n 张互不相同的照片；图库不足 n 张时返回空数组（调用方回退到默认素材）
    pickMany(n) {
      const all = list();
      if (!(n > 0) || all.length < n) return [];
      return Hub.shuffle(all).slice(0, n);
    }
  };

  // HTML 转义小工具（作者名/标题拼进 innerHTML 前使用）
  Hub.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  };
})();
