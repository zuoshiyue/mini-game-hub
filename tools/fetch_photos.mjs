#!/usr/bin/env node
/* ============================================================
   MINIGAME HUB — 图片素材抓取/补充脚本
   ------------------------------------------------------------
   图源：Lorem Picsum（https://picsum.photos），图片来自 Unsplash 摄影师，
         遵循 Unsplash License（免费商用/非商用，无需授权）。
   产物：
     website/assets/photos/photo-<id>.webp      1200×1200 高清方图（滑动拼图用）
     website/assets/photos/photo-<id>-t.webp    480×480 缩略图（记忆翻牌用）
     website/assets/photos/manifest.json        素材清单（含作者/来源/许可/已用 id）
     website/js/photo-manifest.js               运行时清单（window.MH_PHOTOS）
   用法：
     node tools/fetch_photos.mjs                       # 默认新增 3 张，库上限 48 张
     node tools/fetch_photos.mjs --count 24 --ids 29,54,...
     node tools/fetch_photos.mjs --count 2 --max 48
   仅使用 Node 内置模块，无第三方依赖（Node >= 18 自带 fetch）。
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SITE = path.join(ROOT, 'website');
const PHOTO_DIR = path.join(SITE, 'assets', 'photos');
const MANIFEST_PATH = path.join(PHOTO_DIR, 'manifest.json');
const RUNTIME_PATH = path.join(SITE, 'js', 'photo-manifest.js');
const TITLES_PATH = path.join(__dirname, 'photo-titles.json');

const DEFAULTS = { count: 3, max: 48, size: 1200, thumb: 480, listPages: 3, seed: null, ids: '' };
const SOURCE = 'Lorem Picsum';
const SOURCE_URL = 'https://picsum.photos';
const LICENSE = 'Unsplash License';
const LICENSE_URL = 'https://unsplash.com/license';
const LICENSE_NOTE = '图片来自 Unsplash 摄影师并经 Lorem Picsum 分发，遵循 Unsplash License：可免费用于商业与非商业用途，无需事先许可；建议保留摄影师署名。';

/* ---------------- 参数 ---------------- */
function parseArgs(argv) {
  const out = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    const key = (eq > 0 ? a.slice(2, eq) : a.slice(2)).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const val = eq > 0 ? a.slice(eq + 1) : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true');
    if (key in out) out[key] = val;
  }
  out.count = Math.max(0, parseInt(out.count, 10) || 0);
  out.max = Math.max(1, parseInt(out.max, 10) || DEFAULTS.max);
  out.size = Math.max(240, parseInt(out.size, 10) || DEFAULTS.size);
  out.thumb = Math.max(120, parseInt(out.thumb, 10) || DEFAULTS.thumb);
  out.listPages = Math.max(1, Math.min(8, parseInt(out.listPages, 10) || DEFAULTS.listPages));
  return out;
}

/* ---------------- 可复现随机数 ---------------- */
function makeRng(seed) {
  let s = (seed >>> 0) || ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffle(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchWithTimeout(url, { as = 'json', timeout = 45000, tries = 3 } = {}) {
  let lastErr = null;
  for (let t = 1; t <= tries; t++) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        headers: { 'User-Agent': 'mini-game-hub-photo-bot/1.0 (+https://github.com/zuoshiyue/mini-game-hub)', 'Accept': '*/*' },
        signal: AbortSignal.timeout(timeout)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (as === 'json') return await res.json();
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      lastErr = e;
      if (t < tries) await sleep(600 * t);
    }
  }
  throw lastErr || new Error('fetch failed');
}

/* ---------------- 校验下载到的图片 ---------------- */
function isValidWebp(buf, minBytes) {
  return Buffer.isBuffer(buf) && buf.length >= minBytes &&
    buf.length > 16 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
}

/* ---------------- 读写清单 ---------------- */
function loadManifest() {
  try {
    const m = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    if (m && Array.isArray(m.photos)) {
      m.seen = Array.isArray(m.seen) ? m.seen.map(String) : [];
      return m;
    }
  } catch (e) { /* 首次运行或文件损坏：重建 */ }
  return {
    source: SOURCE, sourceUrl: SOURCE_URL,
    license: LICENSE, licenseUrl: LICENSE_URL, licenseNote: LICENSE_NOTE,
    updated: null, seen: [], photos: []
  };
}

function writeManifest(manifest) {
  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  const meta = {
    source: manifest.source, sourceUrl: manifest.sourceUrl,
    license: manifest.license, licenseUrl: manifest.licenseUrl,
    licenseNote: manifest.licenseNote, updated: manifest.updated
  };
  const esc = s => JSON.stringify(s).replace(/<\//g, '<\\/');
  const js = '/* 自动生成，请勿手工编辑：由 tools/fetch_photos.mjs 维护 */\n' +
    'window.MH_PHOTOS = ' + JSON.stringify(manifest.photos, null, 2).replace(/<\//g, '<\\/') + ';\n' +
    'window.MH_PHOTO_META = ' + esc(meta) + ';\n';
  fs.mkdirSync(path.dirname(RUNTIME_PATH), { recursive: true });
  fs.writeFileSync(RUNTIME_PATH, js, 'utf8');
}

function loadTitles() {
  try { return JSON.parse(fs.readFileSync(TITLES_PATH, 'utf8')) || {}; } catch (e) { return {}; }
}

/* ---------------- 主流程 ---------------- */
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = loadManifest();
  const titles = loadTitles();
  const rnd = makeRng(args.seed == null ? null : Number(args.seed));
  const seen = new Set(manifest.seen);
  const have = new Set(manifest.photos.map(p => String(p.id)));

  const before = manifest.photos.length;
  let added = 0, removed = 0;

  if (args.count > 0) {
    let candidates = [];
    if (args.ids) {
      // 指定 id（初始化/补图用）：逐个去 Picsum 查元数据
      const ids = String(args.ids).split(',').map(s => s.trim()).filter(Boolean);
      for (const id of ids) {
        if (have.has(id)) continue;
        try {
          const meta = await fetchWithTimeout(`https://picsum.photos/id/${encodeURIComponent(id)}/info`, { as: 'json' });
          candidates.push({ id: String(meta.id ?? id), author: meta.author || 'Unknown', url: meta.url || SOURCE_URL, width: Number(meta.width) || 0, height: Number(meta.height) || 0 });
        } catch (e) {
          console.warn(`[photos] 跳过 id=${id}：无法读取元数据（${e.message}）`);
        }
      }
    } else {
      // 自动补充：随机挑几页列表，过滤已用过的 id 与过小的图
      const maxPage = 7;
      const start = 1 + Math.floor(rnd() * Math.max(1, maxPage - args.listPages + 1));
      const metas = [];
      for (let p = start; p < start + args.listPages; p++) {
        try {
          const list = await fetchWithTimeout(`${SOURCE_URL}/v2/list?page=${p}&limit=100`, { as: 'json' });
          if (Array.isArray(list)) metas.push(...list);
        } catch (e) {
          console.warn(`[photos] 列表第 ${p} 页读取失败：${e.message}`);
        }
        await sleep(150);
      }
      if (!metas.length) {
        for (let p = 1; p <= 2; p++) {
          try {
            const list = await fetchWithTimeout(`${SOURCE_URL}/v2/list?page=${p}&limit=100`, { as: 'json' });
            if (Array.isArray(list)) metas.push(...list);
          } catch (e) { /* ignore */ }
        }
      }
      candidates = metas
        .map(x => ({ id: String(x.id), author: x.author || 'Unknown', url: x.url || SOURCE_URL, width: Number(x.width) || 0, height: Number(x.height) || 0 }))
        .filter(x => !have.has(x.id) && !seen.has(x.id) && x.width >= 1200 && x.height >= 1200);
      candidates = shuffle(candidates, rnd);
    }

    const today = new Date().toISOString().slice(0, 10);
    let queue = candidates.slice();
    let attempts = 0, maxAttempts = args.ids ? candidates.length : candidates.length;

    while (added < args.count && queue.length && attempts < maxAttempts) {
      const meta = queue.shift();
      attempts++;
      const id = meta.id;
      if (!/^[A-Za-z0-9_-]+$/.test(id)) continue;
      const file = `assets/photos/photo-${id}.webp`;
      const thumb = `assets/photos/photo-${id}-t.webp`;
      const absFull = path.join(SITE, file);
      const absThumb = path.join(SITE, thumb);

      try {
        const fullUrl = `${SOURCE_URL}/id/${id}/${args.size}/${args.size}.webp`;
        const full = await fetchWithTimeout(fullUrl, { as: 'buffer', tries: 2 });
        if (!isValidWebp(full, 12 * 1024)) throw new Error('主图不是有效 WebP 或体积过小');
        const thumbUrl = `${SOURCE_URL}/id/${id}/${args.thumb}/${args.thumb}.webp`;
        const th = await fetchWithTimeout(thumbUrl, { as: 'buffer', tries: 2 });
        if (!isValidWebp(th, 3 * 1024)) throw new Error('缩略图不是有效 WebP 或体积过小');

        fs.mkdirSync(PHOTO_DIR, { recursive: true });
        fs.writeFileSync(absFull, full);
        fs.writeFileSync(absThumb, th);

        manifest.photos.push({
          id,
          title: titles[id] || '',
          file, thumb,
          author: meta.author || 'Unknown',
          page: meta.url || SOURCE_URL,
          source: `${SOURCE_URL}/id/${id}`,
          w: args.size, h: args.size,
          tw: args.thumb, th: args.thumb,
          added: today
        });
        seen.add(id);
        have.add(id);
        added++;
        console.log(`[photos] + ${id} ${titles[id] || ''} — ${meta.author || 'Unknown'} (${(full.length / 1024).toFixed(0)}KB + ${(th.length / 1024).toFixed(0)}KB)`);
      } catch (e) {
        console.warn(`[photos] 跳过 id=${id}：${e.message}`);
        try { if (fs.existsSync(absFull)) fs.unlinkSync(absFull); } catch (err) { /* ignore */ }
        try { if (fs.existsSync(absThumb)) fs.unlinkSync(absThumb); } catch (err) { /* ignore */ }
      }
      await sleep(250);
    }
  }

  // 超出上限时淘汰最旧的图片（连同文件一起清理，避免仓库无限膨胀）
  while (manifest.photos.length > args.max) {
    const old = manifest.photos.shift();
    for (const rel of [old.file, old.thumb]) {
      if (!rel) continue;
      try {
        const abs = path.join(SITE, rel);
        if (fs.existsSync(abs)) fs.unlinkSync(abs);
      } catch (e) { /* ignore */ }
    }
    removed++;
    console.log(`[photos] - ${old.id}（超出上限 ${args.max}，移除旧图）`);
  }

  const changed = added > 0 || removed > 0 || !fs.existsSync(MANIFEST_PATH) || !fs.existsSync(RUNTIME_PATH);
  if (changed) {
    manifest.source = SOURCE;
    manifest.sourceUrl = SOURCE_URL;
    manifest.license = LICENSE;
    manifest.licenseUrl = LICENSE_URL;
    manifest.licenseNote = LICENSE_NOTE;
    manifest.updated = new Date().toISOString();
    manifest.seen = [...seen].sort((a, b) => Number(a) - Number(b));
    writeManifest(manifest);
  }

  console.log(`[photos] 本次新增 ${added} 张，移除 ${removed} 张，图库 ${before} → ${manifest.photos.length} 张${changed ? '（已更新清单）' : '（无变化）'}`);
  if (added < args.count && args.count > 0) {
    console.log(`[photos] 提示：计划 ${args.count} 张，实际成功 ${added} 张（部分候选下载失败或不足）`);
  }
}

main().catch(e => {
  console.error('[photos] 失败：', e && e.stack || e);
  process.exit(1);
});
