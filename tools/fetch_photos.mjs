#!/usr/bin/env node
/* ============================================================
   MINIGAME HUB — 图片素材抓取/补充脚本
   ------------------------------------------------------------
   图源：Lorem Picsum（https://picsum.photos），图片来自 Unsplash 摄影师，
         遵循 Unsplash License（免费商用/非商用，无需授权）。
   选图：自动补充只从 tools/photo-pool.json「人工目检精选池」里取图
         （主体明确、方形裁剪后主体居中，适合切片做拼图）；池里的图都
         用过之后会在池内轮换取图，保证每日更新不枯竭。
   产物：
     website/assets/photos/photo-<id>.webp      1200×1200 高清方图（滑动拼图用）
     website/assets/photos/photo-<id>-t.webp    480×480 缩略图（记忆翻牌用）
     website/assets/photos/manifest.json        素材清单（含作者/来源/许可/已用 id）
     website/js/photo-manifest.js               运行时清单（window.MH_PHOTOS）
   用法：
     node tools/fetch_photos.mjs                          # 默认新增 3 张，库上限 48 张
     node tools/fetch_photos.mjs --prune --count 39       # 先清掉不在精选池的旧图，再补足
     node tools/fetch_photos.mjs --count 2 --max 48
     node tools/fetch_photos.mjs --ids 29,54,17 --count 3 # 指定 Picsum id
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
const POOL_PATH = path.join(__dirname, 'photo-pool.json');

const DEFAULTS = { count: 3, max: 48, size: 1200, thumb: 480, seed: null, ids: '', prune: false, listPages: 3 };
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
  out.prune = out.prune === true || out.prune === 'true' || out.prune === '1';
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

/* ---------------- 精选素材池（人工目检：主体明确、方图居中） ---------------- */
function loadPool() {
  try {
    const raw = JSON.parse(fs.readFileSync(POOL_PATH, 'utf8'));
    const arr = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.items) ? raw.items : []);
    const seenIds = new Set();
    const out = [];
    for (const x of arr) {
      const id = String(x && x.id != null ? x.id : '').trim();
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      out.push({ id, title: String(x.title || ''), cat: String(x.cat || '') });
    }
    return out;
  } catch (e) {
    return [];
  }
}

function unlinkPhoto(rel) {
  if (!rel) return;
  try {
    const abs = path.join(SITE, rel);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  } catch (e) { /* ignore */ }
}

/* ---------------- 主流程 ---------------- */
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = loadManifest();
  const pool = loadPool();
  const poolById = new Map(pool.map(x => [x.id, x]));
  const rnd = makeRng(args.seed == null ? null : Number(args.seed));
  const seen = new Set(manifest.seen);
  const have = new Set(manifest.photos.map(p => String(p.id)));

  const before = manifest.photos.length;
  let added = 0, removed = 0, synced = 0;

  // 清理：只保留精选池里的图片（淘汰主体不明显、不适合拼图的旧素材）
  if (args.prune) {
    if (!pool.length) throw new Error('精选池 tools/photo-pool.json 为空，拒绝执行 --prune');
    const kept = [];
    for (const p of manifest.photos) {
      if (poolById.has(String(p.id))) { kept.push(p); continue; }
      unlinkPhoto(p.file);
      unlinkPhoto(p.thumb);
      removed++;
      console.log(`[photos] - ${p.id}（不在精选素材池，移除）`);
    }
    manifest.photos = kept;
  }

  // 池内素材的标题/分类以精选池为准（旧素材也同步为人工校订后的元数据）
  for (const p of manifest.photos) {
    const item = poolById.get(String(p.id));
    if (item && (p.title !== item.title || p.cat !== item.cat)) {
      p.title = item.title;
      p.cat = item.cat;
      synced++;
    }
  }

  if (args.count > 0) {
    let candidates = [];
    if (args.ids) {
      // 指定 id：逐个去 Picsum 查元数据（标题优先取精选池）
      for (const raw of String(args.ids).split(',')) {
        const id = raw.trim();
        if (!id || have.has(id)) continue;
        const pooled = poolById.get(id);
        candidates.push({ id, title: pooled ? pooled.title : '', cat: pooled ? pooled.cat : '', author: '', url: '' });
      }
    } else if (pool.length) {
      // 自动补充：优先取「池内未用过的」，再取「池内用过但当前不在库里的」轮换
      const never = shuffle(pool.filter(x => !have.has(x.id) && !seen.has(x.id)), rnd);
      const reuse = shuffle(pool.filter(x => !have.has(x.id) && seen.has(x.id)), rnd);
      candidates = never.concat(reuse).map(x => ({ id: x.id, title: x.title, cat: x.cat, author: '', url: '' }));
      console.log(`[photos] 精选池 ${pool.length} 张：池内未用过 ${never.length} 张，可轮换 ${reuse.length} 张`);
    } else {
      // 兜底：精选池缺失时，退回从 Picsum 目录随机挑图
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
      candidates = metas
        .map(x => ({ id: String(x.id), title: '', cat: '', author: '', url: x.url || SOURCE_URL }))
        .filter(x => !have.has(x.id) && !seen.has(x.id));
      candidates = shuffle(candidates, rnd);
    }

    const today = new Date().toISOString().slice(0, 10);
    const queue = candidates.slice();
    const maxAttempts = Math.min(queue.length, Math.max(args.count * 3, args.count + 6));
    let attempts = 0;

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
        if (!meta.author || !meta.url) {
          const info = await fetchWithTimeout(`${SOURCE_URL}/id/${encodeURIComponent(id)}/info`, { as: 'json' });
          meta.author = info.author || 'Unknown';
          meta.url = info.url || SOURCE_URL;
          if (!meta.title && poolById.has(id)) meta.title = poolById.get(id).title;
        }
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
          title: meta.title || '',
          cat: meta.cat || '',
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
        console.log(`[photos] + ${id} ${meta.title || ''} ${meta.cat ? '[' + meta.cat + ']' : ''} — ${meta.author || 'Unknown'} (${(full.length / 1024).toFixed(0)}KB + ${(th.length / 1024).toFixed(0)}KB)`);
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
    unlinkPhoto(old.file);
    unlinkPhoto(old.thumb);
    removed++;
    console.log(`[photos] - ${old.id}（超出上限 ${args.max}，移除旧图）`);
  }
  // 清单兜底：清掉已不在清单里的孤儿图片文件
  if (manifest.photos.length) {
    const alive = new Set();
    for (const p of manifest.photos) { alive.add(path.basename(p.file)); alive.add(path.basename(p.thumb)); }
    try {
      for (const f of fs.readdirSync(PHOTO_DIR)) {
        if (f.endsWith('.webp') && !alive.has(f)) {
          fs.unlinkSync(path.join(PHOTO_DIR, f));
          console.log(`[photos] 清理孤儿文件 ${f}`);
        }
      }
    } catch (e) { /* ignore */ }
  }

  const changed = added > 0 || removed > 0 || synced > 0 || !fs.existsSync(MANIFEST_PATH) || !fs.existsSync(RUNTIME_PATH);
  if (changed) {
    manifest.source = SOURCE;
    manifest.sourceUrl = SOURCE_URL;
    manifest.license = LICENSE;
    manifest.licenseUrl = LICENSE_URL;
    manifest.licenseNote = LICENSE_NOTE;
    manifest.updated = new Date().toISOString();
    manifest.seen = [...seen].sort((a, b) => (Number(a) - Number(b)) || String(a).localeCompare(String(b)));
    writeManifest(manifest);
  }

  console.log(`[photos] 本次新增 ${added} 张，移除 ${removed} 张，同步元数据 ${synced} 张，图库 ${before} → ${manifest.photos.length} 张${changed ? '（已更新清单）' : '（无变化）'}`);
  if (added < args.count && args.count > 0) {
    console.log(`[photos] 提示：计划 ${args.count} 张，实际成功 ${added} 张（部分候选下载失败或不足）`);
  }
}

main().catch(e => {
  console.error('[photos] 失败：', e && e.stack || e);
  process.exit(1);
});
