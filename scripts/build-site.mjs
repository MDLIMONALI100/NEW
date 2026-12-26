#!/usr/bin/env node
/* Builds the crawlable, image-SEO parts of mdlimonali.com from Supabase (the admin panel's database):
   1. copies every image the site shows into /images/ with an SEO file name (md-limon-ali-<slug>.<ext>),
      so Google indexes the pictures on mdlimonali.com rather than on supabase.co
   2. pre-renders the project list on /work/ and the article list on /blog/
   3. writes one real page per published post (/blog/<slug>/), article first, with BlogPosting JSON-LD
   4. adds Person + ImageObject JSON-LD to /, /work/ and /blog/
   4b. writes the /photos/ page from the page_photos table (admin → Photos page)
   5. rewrites sitemap.xml with an <image:image> entry for every image on every page
   Run:  node scripts/build-site.mjs   (the GitHub Action in .github/workflows/blog.yml runs it every hour) */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MD = require('../assets/js/md.js');
const SOCIAL = require('../assets/js/social.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mdlimonali.com';
const SB = 'https://ppxloknpydrodtfclowh.supabase.co';
const KEY = 'sb_publishable_ZV4M9EtX3_1BcqTncOl3NA_nLKcX_lJ';
const STORE = `${SB}/storage/v1/object/public/images/`;
const IMG_DIR = path.join(ROOT, 'images');
const MAP_FILE = path.join(IMG_DIR, 'image-map.json');
const CAPTION = 'By Md Limon Ali, Web & Game Developer in Kushtia, Bangladesh.';
const NAME_CAPTION = 'Md Limon Ali (Limon Dev, mdlimonali), web and game developer.'; // /photos/ targets name searches, not local ones
const GBP = 'https://maps.google.com/?cid=1676630919932994251'; // Google Business Profile "Md Limon Ali"
const esc = MD.esc;
const altFor = MD.altFor;
const TODAY = new Date().toISOString().slice(0, 10);

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const before = {}; // file -> content before this build (to know which pages changed)
function write(f, s) {
  const p = path.join(ROOT, f);
  const old = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  if (!(f in before)) before[f] = old;
  if (old !== s) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); }
}
const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

async function rest(q) {
  const r = await fetch(`${SB}/rest/v1/${q}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  if (!r.ok) throw new Error(`Supabase ${q.split('?')[0]}: ${r.status} ${await r.text()}`);
  return r.json();
}
let posts, projects, photos, socialRows;
try {
  [posts, projects, photos, socialRows] = await Promise.all([
    rest('blog_posts?select=*&published=eq.true&order=published_at.desc'),
    rest('projects?select=*&published=eq.true&order=sort_order.asc,created_at.desc'),
    rest('profile_photos?select=image_url&is_active=eq.true&order=created_at.desc&limit=1'),
    rest('site_content?select=key,value&key=like.social_*'),
  ]);
} catch (e) { console.error('Could not load content:', e.message); process.exit(1); }
posts = posts.filter((p) => p.slug && /^[a-z0-9][a-z0-9-]*$/i.test(p.slug));
if (!posts.length || !projects.length) { console.error('No published posts or projects returned; leaving the site untouched.'); process.exit(0); }

/* =============================== 0. social links (admin → Social links) =============================== */
const SOC = { ...SOCIAL.DEFAULTS };
for (const r of socialRows) if (r.value !== null && r.value !== undefined) SOC[r.key] = r.value;
const socialLinks = SOCIAL.clean(SOC.social_links);
function applySocial(html) {
  if (!socialLinks.length) return html;
  html = html.replace(/(<div [^>]*data-social-icons(?:="([^"]*)")?[^>]*>)[\s\S]*?(<\/div>)/g, (m, open, cls, close) => open + SOCIAL.icons(socialLinks, cls || '') + close);
  html = html.replace(/(<div [^>]*data-social-grid[^>]*>)[\s\S]*?(<\/div>)/g, (m, open, close) => open + SOCIAL.cards(socialLinks) + close);
  html = html.replace(/(<[a-z0-9]+ [^>]*data-social="([a-z_]+)"[^>]*>)[^<]*(<)/g, (m, open, key, lt) => open + (typeof SOC[key] === 'string' && SOC[key].trim() ? esc(SOC[key]) : m.slice(open.length, -1)) + lt);
  const same = SOCIAL.sameAs(socialLinks);
  html = html.replace(/"sameAs":(\s*)\[[^\]]*\]/g, (m, sp) => `"sameAs":${sp}${JSON.stringify(same)}`);
  return html;
}
for (const f of ['index.html', 'work/index.html', 'blog/index.html', 'contact/index.html', 'work/money-tracker/index.html', 'work/mail-tracker/index.html', 'resume/index.html']) {
  if (fs.existsSync(path.join(ROOT, f))) write(f, applySocial(read(f)));
}

/* =============================== 1. images on mdlimonali.com =============================== */
/* SEO names for images uploaded before the admin panel named files itself.
   Keys: a path in the Supabase "images" bucket, or "site:<path>" for a file in this repo. */
const SEO_NAMES = {
  'projects/1791785909571.jpg': 'md-limon-ali-streetwear-ecommerce-store',
  'projects/1791353805498.jpg': 'md-limon-ali-footseason-football-jersey-store-wordpress',
  'library/1794372256878-screenshot-4.webp': 'md-limon-ali-extraction-2d-shooter-game',
  'projects/1792234760196.jpg': 'md-limon-ali-money-tracker-budget-app',
  'projects/1795373064151.jpg': 'md-limon-ali-arventa-strike-3d-battle-royale',
  'projects/1797141386349.jpg': 'md-limon-ali-cartpulse-cart-tracking-dashboard',
  'projects/1794134243986.jpg': 'md-limon-ali-isportsrep-shopify-store',
  'projects/1794760625751.jpg': 'md-limon-ali-mail-merge-tracker-email-tool',
  'projects/1797071408345.jpg': 'md-limon-ali-saq-clothes-vintage-clothing-store',
  'projects/1795515831570.jpg': 'md-limon-ali-school-management-website',
  'projects/1791801274057.jpg': 'md-limon-ali-3d-portfolio-360-viewer',
  'blog/1793270370249.jpg': 'md-limon-ali-shopify-wordpress-custom-code',
  'blog/1793418576450.jpg': 'md-limon-ali-website-speed-optimization',
  'blog/1793418588834.jpg': 'md-limon-ali-google-business-profile-seo',
  'blog/1795490938332.jpg': 'md-limon-ali-arventa-strike-gameplay',
  'blog/1797143033643.jpg': 'md-limon-ali-web-game-developer-kushtia-bangladesh',
  'site:images/parfume.jpg': 'md-limon-ali-parfume-store-woocommerce',
  'site:profile-photo.webp': 'md-limon-ali-web-developer-kushtia',
  'site:avatar.webp': 'md-limon-ali-avatar',
  'site:profile.png': 'md-limon-ali-portrait',
};

/* width/height/type straight from the file header (jpg, png, webp, gif) */
function probe(b) {
  try {
    if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return { type: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: 'jpg', h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
        i += 2 + b.readUInt16BE(i + 2);
      }
      return { type: 'jpg' };
    }
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      const f = b.toString('ascii', 12, 16);
      if (f === 'VP8X') return { type: 'webp', w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
      if (f === 'VP8 ') return { type: 'webp', w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
      if (f === 'VP8L') { const n = b.readUInt32LE(21); return { type: 'webp', w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
      return { type: 'webp' };
    }
    if (b.toString('ascii', 0, 3) === 'GIF') return { type: 'gif', w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  } catch { /* unreadable header */ }
  return null;
}

/* where an image URL points: a Supabase storage path, a file of this site, or somewhere else (left alone) */
function keyOf(u) {
  u = String(u || '').trim().split(/[?#]/)[0];
  if (!u) return null;
  if (u.startsWith(STORE)) return decodeURIComponent(u.slice(STORE.length));
  if (/^https?:\/\/(www\.)?mdlimonali\.com\//i.test(u)) return 'site:' + u.replace(/^https?:\/\/(www\.)?mdlimonali\.com\//i, '');
  if (!/^[a-z]+:/i.test(u) && !u.startsWith('//')) return 'site:' + u.replace(/^\/+/, '');
  return null;
}

const imap = fs.existsSync(MAP_FILE) ? JSON.parse(fs.readFileSync(MAP_FILE, 'utf8')) : {};
const usedFiles = new Map(Object.entries(imap).map(([k, v]) => [v.file, k]));
const nameBase = (key, title) => {
  if (SEO_NAMES[key]) return SEO_NAMES[key];
  const file = path.basename(key).replace(/\.[a-z0-9]+$/i, '').toLowerCase();
  if (file.startsWith('md-limon-ali-')) return file; // already named by the admin panel
  const words = MD.slugify(title || file).replace(/^md-limon-ali-?/, '').split('-').filter(Boolean).slice(0, 8).join('-');
  return 'md-limon-ali-' + (words || 'image');
};
const fromRepo = (key) => {
  const rel = key.slice(5);
  for (const p of [rel, `images/${path.basename(rel)}`]) if (fs.existsSync(path.join(ROOT, p))) return path.join(ROOT, p);
  return null;
};

/* make sure the image is in /images/ under an SEO name; returns { src:'/images/x.jpg', loc:'https://mdlimonali.com/images/x.jpg', w, h } */
async function mirror(url, title) {
  const key = keyOf(url);
  if (!key) return null;
  const known = imap[key];
  if (known && fs.existsSync(path.join(IMG_DIR, known.file))) return rec(known.file, known);
  if (key.startsWith('site:images/md-limon-ali-') && fs.existsSync(path.join(ROOT, key.slice(5)))) {
    const file = path.basename(key);
    return rec(file, (imap[key] = { file, ...size(fs.readFileSync(path.join(IMG_DIR, file))) }));
  }
  let buf = null;
  const base = nameBase(key, title);
  if (key.startsWith('site:')) {
    const done = ['jpg', 'png', 'webp', 'gif'].map((e) => `${base}.${e}`).find((f) => fs.existsSync(path.join(IMG_DIR, f)) && (!usedFiles.has(f) || usedFiles.get(f) === key));
    if (done) { imap[key] = { file: done, ...size(fs.readFileSync(path.join(IMG_DIR, done))) }; usedFiles.set(done, key); return rec(done, imap[key]); }
    const p = fromRepo(key);
    if (!p) { console.warn('  ! image not found in repo:', url); return null; }
    buf = fs.readFileSync(p);
  } else {
    try {
      const r = await fetch(STORE + key.split('/').map(encodeURIComponent).join('/'));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      buf = Buffer.from(await r.arrayBuffer());
    } catch (e) { console.warn('  ! could not download', url, e.message); return null; }
  }
  const info = probe(buf);
  if (!info) { console.warn('  ! not an image:', url); return null; }
  let file = `${base}.${info.type}`;
  for (let n = 2; usedFiles.has(file) && usedFiles.get(file) !== key; n++) file = `${base}-${n}.${info.type}`;
  fs.mkdirSync(IMG_DIR, { recursive: true });
  fs.writeFileSync(path.join(IMG_DIR, file), buf);
  usedFiles.set(file, key);
  imap[key] = { file, w: info.w, h: info.h };
  console.log('  image', key, '->', '/images/' + file);
  return rec(file, imap[key]);
}
function size(buf) { const i = probe(buf) || {}; return { w: i.w, h: i.h }; }
function rec(file, m) { return { src: `/images/${file}`, loc: `${SITE}/images/${file}`, w: m.w || 1280, h: m.h || 720 }; }

const img = {}; // original url -> mirrored record (or null)
async function local(url, title) {
  if (!url) return null;
  if (!(url in img)) img[url] = await mirror(url, title);
  return img[url];
}

console.log('images:');
for (const p of projects) await local(p.image_url, p.title);
for (const p of posts) {
  await local(p.cover_url, p.title);
  for (const m of MD.render(p.content).html.matchAll(/<img src="(https?:[^"]+)"/g)) await local(m[1].replace(/&amp;/g, '&'), p.title);
}
const HERO = (photos[0] && (await local(photos[0].image_url, 'web developer kushtia'))) || (await local('/images/md-limon-ali-web-developer-kushtia.webp'));
const AVATAR = await local('/images/md-limon-ali-avatar.webp');
const PORTRAIT = await local('/images/md-limon-ali-portrait.png');
await local('/images/md-limon-ali-parfume-store-woocommerce.jpg');
await local('/images/md-limon-ali-mail-merge-tracker.jpg');
/* photos for /photos/ (admin → Photos page); null = could not load, so /photos/ is left as it is */
let pagePhotos = null;
try { pagePhotos = await rest('page_photos?select=image_url,alt,caption&order=sort_order.asc,created_at.desc'); }
catch (e) { console.warn('  ! photos: could not load page_photos:', e.message); }
for (const p of pagePhotos || []) await local(p.image_url, p.alt);

/* the map: kept for the next build, and loaded by the site so images added in the admin show from mdlimonali.com */
const sorted = Object.fromEntries(Object.entries(imap).sort(([a], [b]) => a.localeCompare(b)));
write('images/image-map.json', JSON.stringify(sorted, null, 1) + '\n');
const jsMap = {};
for (const [k, v] of Object.entries(sorted)) {
  const to = `/images/${v.file}`;
  if (k.startsWith('site:images/md-limon-ali-')) continue; // already at its final address
  if (k.startsWith('site:')) { const p = k.slice(5); for (const f of [p, '/' + p, `${SITE}/${p}`]) if (f !== to) jsMap[f] = to; }
  else jsMap[STORE + k] = to;
}
write('assets/js/img-map.js', `/* Generated by scripts/build-site.mjs: admin-panel images -> their copies on mdlimonali.com (SEO file names). Do not edit. */\nwindow.IMG_MAP=${JSON.stringify(jsMap)};\n`);

const pic = (url) => img[url] || null;
const srcOf = (url) => (pic(url) ? pic(url).src : url);
const locOf = (url) => (pic(url) ? pic(url).loc : url);
const abs = (u) => (u && u.startsWith('/') ? SITE + u : u);
/* swap every Supabase/old URL that has a copy on mdlimonali.com */
function rewriteUrls(html) {
  for (const [from, to] of Object.entries(jsMap)) {
    if (!/^https?:/.test(from)) continue;
    html = html.split(`src="${from}"`).join(`src="${to}"`); // <img src> -> /images/...
    html = html.split(from).join(SITE + to); // anywhere else (og:image, JSON-LD) -> absolute
  }
  return html;
}

/* =============================== 2. /work/: the live project list =============================== */
const calm = (t) => { t = String(t || '').trim(); return t && t === t.toUpperCase() && /[A-Z]/.test(t) ? t.charAt(0) + t.slice(1).toLowerCase() : t; };
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '#');
function projImg(p) {
  const m = pic(p.image_url);
  return `<img src="${esc(srcOf(p.image_url))}" alt="${esc(altFor(p.image_alt, p.title))}" width="${m ? m.w : 1280}" height="${m ? m.h : 720}" loading="lazy" decoding="async" onerror="this.closest('.proj-shot').classList.add('img-missing')">`;
}
function projRow(p, i) {
  const LIMIT = 150, d = String(p.description || '').trim(), long = d.length > LIMIT + 20;
  let short = d;
  if (long) { const c = d.slice(0, LIMIT), j = c.lastIndexOf(' '); short = c.slice(0, j > 80 ? j : LIMIT).replace(/[\s,.;:-]+$/, '') + '\u2026'; }
  return `<article class="proj-row" data-id="${esc(p.id)}">
              <div class="proj-media" data-sr="up"><a class="proj-shot" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener" aria-label="${esc(p.title)} (opens in a new tab)">${projImg(p)}<span class="proj-num">${String(i + 1).padStart(2, '0')}</span></a></div>
              <div class="proj-info" data-sr="up"><div class="proj-top"><span class="platform-tag">${esc(p.platform)}</span></div><h3>${esc(p.title)}</h3><p class="proj-sub">${esc(calm(p.subtitle))}</p><p class="proj-desc${long ? ' proj-short' : ''}">${esc(short)}</p>${long ? `<div class="proj-more" id="pm-${esc(p.id)}"><div class="proj-more-in"><p class="proj-desc proj-full">${esc(d)}</p></div></div>` : ''}<div class="proj-actions"><a class="btn btn-primary" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i>Visit live project<span class="sr-only"> (opens in a new tab)</span></a>${long ? `<button class="proj-more-btn" type="button" aria-expanded="false" aria-controls="pm-${esc(p.id)}"><span>Show details</span><i class="fas fa-chevron-down" aria-hidden="true"></i></button>` : ''}</div></div>
            </article>`;
}
{
  let w = read('work/index.html');
  const ROW_RE = /<article class="proj-row" data-id="(\d+)">[\s\S]*?<\/article>/g;
  const rows = [...w.matchAll(ROW_RE)];
  if (rows.length) {
    const start = rows[0].index, end = rows[rows.length - 1].index + rows[rows.length - 1][0].length;
    const hand = new Map(rows.map((m) => [m[1], m[0]])); // hand-written rows keep their extra details
    const html = projects.map((p, i) => {
      const row = hand.get(String(p.id));
      if (!row) return projRow(p, i);
      return row.replace(/<img [^>]*>/, projImg(p)).replace(/<span class="proj-num">\d+<\/span>/, `<span class="proj-num">${String(i + 1).padStart(2, '0')}</span>`);
    }).join('\n            ');
    w = w.slice(0, start) + html + w.slice(end);
    w = w.replace(/(<strong id="liveCount">)\d+(<\/strong>)/, `$1${projects.length}$2`);
  }
  write('work/index.html', w);
}

/* =============================== 3. /blog/ list and one page per post =============================== */
const template = read('blog/index.html').replace(/<script type="application\/ld\+json" id="ld-images">[\s\S]*?<\/script>\n?/, '');
const fmt = (d) => { try { return new Date(d).toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }); } catch { return ''; } };
const url = (p) => `${SITE}/blog/${p.slug}/`;
const desc = (p) => (p.excerpt || p.content.replace(/[#*`>\-\[\]()!]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 158);
const coverAlt = (p) => altFor(p.cover_alt, p.title);

function card(p, i) {
  const m = pic(p.cover_url);
  const th = p.cover_url ? `<img src="${esc(srcOf(p.cover_url))}" alt="${esc(coverAlt(p))}" width="${m ? m.w : 1280}" height="${m ? m.h : 720}" loading="lazy" decoding="async">` : `<div class="thumb-letter" aria-hidden="true">${esc((p.title || '?').charAt(0))}</div>`;
  const tag = p.tags && p.tags[0] ? `<span class="platform-tag">${esc(p.tags[0])}</span>` : '';
  return `<a class="project-card" href="/blog/${esc(p.slug)}/" data-post="${esc(p.slug)}"><div class="project-thumb">${th}</div><div class="project-body"><div class="project-head"><span class="project-num">${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(p.title)}</h3><span class="project-sub">${esc(fmt(p.published_at || p.created_at))} · ${MD.readingTime(p.excerpt || '')} min</span></div>${tag}</div>${p.excerpt ? `<p>${esc(p.excerpt)}</p>` : ''}<span class="view-project">Read Article <i class="fas fa-arrow-right"></i></span></div></a>`;
}

const GRID_RE = /(<div class="projects-grid blog-grid" id="blogGrid" aria-live="polite">)[\s\S]*?(<\/div>\s*<\/section>)/;
write('blog/index.html', template.replace(GRID_RE, `$1${posts.map(card).join('')}$2`));

const setTag = (html, re, value) => (re.test(html) ? html.replace(re, value) : html);
const metaRe = (attr, name) => new RegExp(`<meta ${attr}="${name}" content="[^"]*"\\s*/?>`);
const READER_RE = /<!-- article reader[^>]*-->\s*<div class="reader" id="reader"([^>]*?) inert>\s*(<button[\s\S]*?<\/button>)\s*<article class="reader-inner" id="readerBody"><\/article>\s*<\/div>\n?/;
if (!READER_RE.test(template)) throw new Error('reader markup not found in blog/index.html');

for (const p of posts) {
  const u = url(p), d = desc(p), title = `${p.title} | Md Limon Ali`;
  const date = p.published_at || p.created_at, modified = p.updated_at || date;
  let body = MD.render(p.content).html.replace(/<img src="(https?:[^"]+)"/g, (m, s) => `<img src="${esc(srcOf(s.replace(/&amp;/g, '&')))}"`);
  const cover = pic(p.cover_url);
  const ogImg = p.cover_url ? locOf(p.cover_url) : PORTRAIT.loc;
  const postImgs = [...(p.cover_url ? [{ loc: locOf(p.cover_url), alt: coverAlt(p) }] : []), ...[...body.matchAll(/<img src="([^"]+)" alt="([^"]*)"/g)].map((m) => ({ loc: abs(m[1].replace(/&amp;/g, '&')), alt: m[2].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'") }))];

  let h = template.replace(GRID_RE, '$1$2'); // no article list above the article: it loads after, below it
  h = h.replace(/<h1 class="page-h1 h-stack d2" id="blog-h" data-anim>([\s\S]*?)<\/h1>/, '<h2 class="page-h1 h-stack d2" id="blog-h" data-anim>$1</h2>');
  h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  h = setTag(h, metaRe('name', 'description'), `<meta name="description" content="${esc(d)}"/>`);
  h = h.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${u}">`);
  h = setTag(h, metaRe('name', 'keywords'), `<meta name="keywords" content="${esc((p.tags || []).concat(['Md Limon Ali', 'web developer in Kushtia']).join(', '))}">`);
  h = setTag(h, metaRe('property', 'og:type'), '<meta property="og:type" content="article">');
  h = setTag(h, metaRe('property', 'og:title'), `<meta property="og:title" content="${esc(title)}">`);
  h = setTag(h, metaRe('property', 'og:description'), `<meta property="og:description" content="${esc(d)}">`);
  h = setTag(h, metaRe('property', 'og:url'), `<meta property="og:url" content="${u}">`);
  h = setTag(h, metaRe('property', 'og:image'), `<meta property="og:image" content="${esc(ogImg)}"><meta property="og:image:alt" content="${esc(p.cover_url ? coverAlt(p) : 'Md Limon Ali')}"><meta property="article:published_time" content="${esc(date)}"><meta property="article:modified_time" content="${esc(modified)}">`);
  h = setTag(h, metaRe('name', 'twitter:title'), `<meta name="twitter:title" content="${esc(title)}">`);
  h = setTag(h, metaRe('name', 'twitter:description'), `<meta name="twitter:description" content="${esc(d)}">`);
  h = setTag(h, metaRe('name', 'twitter:image'), `<meta name="twitter:image" content="${esc(ogImg)}">`);
  const imageObjs = (postImgs.length ? postImgs : [{ loc: PORTRAIT.loc, alt: 'Md Limon Ali' }]).map((i) => imageObject(i.loc, i.alt));
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BlogPosting', '@id': `${u}#article`, headline: p.title, description: d, image: imageObjs, datePublished: date, dateModified: modified, mainEntityOfPage: u, url: u, keywords: (p.tags || []).join(', ') || undefined, inLanguage: 'en', author: { '@type': 'Person', '@id': `${SITE}/#person`, name: 'Md Limon Ali', url: `${SITE}/`, jobTitle: 'Web & Game Developer', image: HERO.loc }, publisher: { '@type': 'Person', '@id': `${SITE}/#person`, name: 'Md Limon Ali', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: PORTRAIT.loc } } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE}/blog/` }, { '@type': 'ListItem', position: 3, name: p.title, item: u }] },
  ];
  h = h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${jsonLd(ld)}</script>`);
  h = h.replace('<body data-page="blog">', `<body data-page="blog" data-static-post="${esc(p.slug)}" data-post-id="${esc(p.id)}" class="reader-open">`);

  const enc = encodeURIComponent(u), t = encodeURIComponent(p.title);
  const more = posts.filter((x) => x.id !== p.id).slice(0, 2);
  const article =
    `<button class="reader-back" type="button" data-close><i class="fas fa-arrow-left"></i>All articles</button>` +
    `<div class="reader-tags">${(p.tags || []).map((x) => `<span class="platform-tag" style="margin-left:0">${esc(x)}</span>`).join('')}</div>` +
    `<h1 class="reader-title" id="readerTitle">${esc(p.title)}</h1>${p.excerpt ? `<p class="reader-lede">${esc(p.excerpt)}</p>` : ''}` +
    `<div class="reader-by"><img src="${AVATAR.src}" alt="" width="44" height="44"><div><strong>Md Limon Ali</strong><span><time datetime="${esc(date)}">${esc(fmt(date))}</time> · ${MD.readingTime(p.content)} min read</span></div></div>` +
    (p.cover_url ? `<figure class="reader-cover"><img src="${esc(srcOf(p.cover_url))}" alt="${esc(coverAlt(p))}" width="${cover ? cover.w : 1280}" height="${cover ? cover.h : 720}" fetchpriority="high" decoding="async"></figure>` : '') +
    `<div class="prose">${body}</div>` +
    `<div class="reader-share"><span>Share</span>` +
    `<a aria-label="Share on X (opens in a new tab)" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${t}&amp;url=${enc}"><i class="fab fa-x-twitter"></i></a>` +
    `<a aria-label="Share on LinkedIn (opens in a new tab)" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${enc}"><i class="fab fa-linkedin-in"></i></a>` +
    `<a aria-label="Share on Facebook (opens in a new tab)" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${enc}"><i class="fab fa-facebook-f"></i></a>` +
    `<a aria-label="Share on WhatsApp (opens in a new tab)" target="_blank" rel="noopener" href="https://wa.me/?text=${t}%20${enc}"><i class="fab fa-whatsapp"></i></a>` +
    `<button type="button" id="copyLink" aria-label="Copy link"><i class="fas fa-link"></i></button></div>` +
    `<div class="reader-author"><img src="${AVATAR.src}" alt="Md Limon Ali, web and game developer in Kushtia, Bangladesh" width="68" height="68" loading="lazy"><div><strong>Written by Md Limon Ali</strong><p>Web &amp; game developer in Kushtia, Bangladesh. I build Shopify stores, WordPress sites, custom web apps and browser games. <a href="/contact/">Work with me</a>.</p></div></div>` +
    `<section class="comments" aria-labelledby="commentsH"><h3 id="commentsH">Comments <span id="commentCount"></span></h3><div id="commentList" aria-live="polite"><p class="comment-empty">Loading comments…</p></div>` +
    `<form id="commentForm" class="comment-form" novalidate><h4>Leave a comment</h4>` +
    `<label for="cmName">Your name</label><input id="cmName" name="author" maxlength="60" autocomplete="name" required>` +
    `<label for="cmBody">Your comment</label><textarea id="cmBody" name="body" maxlength="1000" rows="4" required></textarea>` +
    `<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">` +
    `<button class="btn btn-primary" type="submit"><i class="fas fa-paper-plane"></i>Post comment</button>` +
    `<p class="comment-msg" id="commentMsg" role="status"></p><p class="comment-note">Comments are reviewed before they appear. Please be kind and keep it on topic.</p></form></section>` +
    (more.length ? `<div class="reader-more"><h3>More articles</h3><div class="projects-grid">${more.map(card).join('')}</div></div>` : '');
  /* the article goes first in the page, before the (empty) blog list, so its h1 and hero image belong to this URL */
  const m = h.match(READER_RE);
  h = h.replace(READER_RE, '');
  h = h.replace('<main id="scroller">', `<!-- the article (Google reads this first) -->\n<div class="reader open" id="reader"${m[1]}>\n  ${m[2]}\n  <article class="reader-inner" id="readerBody">${article}</article>\n</div>\n<main id="scroller">`);
  write(`blog/${p.slug}/index.html`, rewriteUrls(h));
  console.log('built /blog/' + p.slug + '/');
}

/* remove pages of posts that were unpublished or deleted */
for (const dir of fs.readdirSync(path.join(ROOT, 'blog'), { withFileTypes: true })) {
  if (dir.isDirectory() && !posts.some((p) => p.slug === dir.name)) { fs.rmSync(path.join(ROOT, 'blog', dir.name), { recursive: true }); console.log('removed /blog/' + dir.name + '/'); }
}

/* =============================== 4. Person + ImageObject JSON-LD =============================== */
function imageObject(loc, alt) {
  return { '@type': 'ImageObject', contentUrl: loc, url: loc, name: alt, caption: `${alt}. ${CAPTION}`, creator: { '@type': 'Person', name: 'Md Limon Ali', url: `${SITE}/` }, creditText: 'Md Limon Ali', copyrightNotice: '© Md Limon Ali' };
}
const allImages = [];
const addImg = (loc, alt) => { if (loc && loc.startsWith(SITE) && !allImages.some((i) => i.loc === loc)) allImages.push({ loc, alt }); };
addImg(HERO.loc, 'Md Limon Ali, web and game developer in Kushtia, Bangladesh');
addImg(PORTRAIT.loc, 'Md Limon Ali portrait');
for (const p of projects) addImg(locOf(p.image_url), altFor(p.image_alt, p.title));
for (const p of posts) if (p.cover_url) addImg(locOf(p.cover_url), coverAlt(p));
addImg(AVATAR.loc, 'Md Limon Ali');
const personLd = jsonLd({
  '@context': 'https://schema.org',
  '@graph': [{
    '@type': 'Person', '@id': `${SITE}/#person`, name: 'Md Limon Ali', jobTitle: 'Web & Game Developer', url: `${SITE}/`,
    address: { '@type': 'PostalAddress', addressLocality: 'Kushtia', addressRegion: 'Khulna Division', addressCountry: 'BD' },
    /* only pictures of the person: listing blog covers and screenshots here made Google Images open the home page instead of the article */
    image: allImages.filter((i) => [HERO.loc, PORTRAIT.loc, AVATAR.loc].includes(i.loc)).map((i) => imageObject(i.loc, i.alt)),
  }],
});
for (const f of ['index.html', 'work/index.html', 'blog/index.html']) {
  let h = read(f).replace(/<script type="application\/ld\+json" id="ld-images">[\s\S]*?<\/script>\n?/, '');
  h = h.replace('</head>', `<script type="application/ld+json" id="ld-images">${personLd}</script>\n</head>`);
  write(f, h);
}

/* every other hand-written page: point old Supabase image URLs at the copies */
for (const f of ['index.html', 'work/index.html', 'blog/index.html', 'contact/index.html', 'resume/index.html', ...fs.readdirSync(path.join(ROOT, 'work'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `work/${d.name}/index.html`)]) {
  if (fs.existsSync(path.join(ROOT, f))) write(f, rewriteUrls(read(f)));
}

/* =============================== 4b. /photos/: a small stand-alone page of photos of Md Limon Ali =============================== */
/* Made from the page_photos table (admin → Photos page: upload, hide, delete, main photo). Hidden photos are not
   returned by the public API, so they are left out of the page, JSON-LD and sitemap. Every photo is copied to /images/
   under its SEO name like the rest of the site. The page reuses the Contact page's shell (nav, rails, fonts, colours)
   so it matches the site; it is not in the main menu. Google finds it through sitemap.xml and the Photos link on Contact. */
function buildPhotos() {
  if (!pagePhotos) return;
  const shots = [];
  for (const p of pagePhotos) {
    const alt = altFor(String(p.alt || '').trim(), 'Md Limon Ali');
    const r = pic(p.image_url);
    if (!r) continue;
    shots.push({ src: r.src, loc: r.loc, w: r.w, h: r.h, alt, caption: String(p.caption || alt).trim() });
  }
  if (!shots.length) return;
  const u = `${SITE}/photos/`;
  const title = 'Md Limon Ali Photos & Images (mdlimonali) | Limon Dev';
  const desc = `${shots.length} photos and images of Md Limon Ali (mdlimonali, Limon Dev), web and game developer from Kushtia, Bangladesh: portraits, profile photos and everyday pictures.`;
  const NAMES = ['Limon Dev', 'mdlimonali', 'Limon', 'Limon Kushtia', 'MD LIMON ALI'];
  const same = [...new Set([GBP, ...SOCIAL.sameAs(socialLinks)])];
  const ld = jsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'ProfilePage', '@id': `${u}#webpage`, url: u, name: title, description: desc, inLanguage: 'en',
        isPartOf: { '@id': `${SITE}/#website` }, mainEntity: { '@id': `${SITE}/#person` }, primaryImageOfPage: { '@id': `${shots[0].loc}#image` } },
      { '@type': 'Person', '@id': `${SITE}/#person`, name: 'Md Limon Ali', alternateName: NAMES, url: `${SITE}/`, jobTitle: 'Web & Game Developer', sameAs: same,
        image: shots.map((s, i) => ({ ...imageObject(s.loc, s.alt), '@id': `${s.loc}#image`, caption: s.caption, width: s.w, height: s.h, representativeOfPage: i === 0 })) },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'Photos', item: u }] },
    ],
  });
  const figs = shots.map((s, i) => `<figure class="photo-card"><img src="${esc(s.src)}" alt="${esc(s.alt)}" width="${s.w}" height="${s.h}"${i < 2 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"><figcaption>${esc(s.caption)}</figcaption></figure>`).join('');
  const meta = `<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"/>
<link rel="canonical" href="${u}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<meta name="author" content="Md Limon Ali">
<meta name="theme-color" content="#ffffff">
<meta property="og:type" content="profile"><meta property="og:site_name" content="Md Limon Ali"><meta property="og:locale" content="en_US">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${u}"><meta property="og:image" content="${esc(shots[0].loc)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(shots[0].loc)}">
`;
  /* text about the person in the photos, so Google has more than captions to go on; facts match the front page and /resume/ */
  const about = `<div class="blk photo-about">
          <h2>About Md Limon Ali</h2>
          <p class="seo-note">Md Limon Ali is a web and game developer from Amla, Mirpur, in Kushtia, Bangladesh. Online he also goes by Limon Dev, mdlimonali and Limon Kushtia. He builds Shopify stores, WordPress and WooCommerce websites, custom-coded sites and web apps, and makes games such as <a href="/blog/arventa-strike-battle-royale/">Arventa Strike</a>, a 3D battle royale that runs in the browser.</p>
          <p class="seo-note">He has worked as a web developer at E Code Craft and is studying for a Bachelor of Arts at Kushtia Government College. The photos on this page are of him: portraits, the profile photos he uses online, and everyday pictures with friends and at work.</p>
          <p class="seo-note">Read <a href="/blog/md-limon-ali-web-developer/">more about Md Limon Ali</a>, see <a href="/work/">his projects</a>, view <a href="/resume/">his resume</a> or <a href="/contact/">get in touch</a>.</p>
        </div>`;
  const style = ''; // photo page styles live in assets/css/main.css
  const main = `<main id="scroller">

  <!-- PHOTOS (generated by scripts/build-site.mjs from photos/photos.json; do not edit by hand) -->
  <section class="page page-current" id="sec-photos" data-label="PHOTOS" aria-label="Photos">
    <div class="page-grid">
      <div class="side-panel">
        <div class="wavy"></div><span class="side-label">Photos</span>
        <div class="side-panel-inner"><div class="side-index"><span class="side-index-current">${String(shots.length).padStart(2, '0')}</span><span class="side-index-total">photos</span></div><div class="side-divider"></div><p class="side-caption">Md Limon Ali, also known as Limon Dev.</p></div>
      </div>
      <div class="content-panel"><div class="content-inner">
        <p class="eyebrow d1" data-anim>Photos</p>
        <h1 class="page-h1 h-stack d2" data-anim><span class="h-top">Md Limon Ali</span><span class="h-big">Limon Dev</span></h1>
        <p class="lede d3" data-anim>Photos and images of Md Limon Ali, also known as Limon Dev (mdlimonali), web &amp; game developer.</p>
        <div class="photo-links d3" data-anim><a class="btn btn-primary" href="/"><i class="fas fa-arrow-right" aria-hidden="true"></i>Portfolio</a><a class="btn btn-outline" href="/work/"><i class="fas fa-briefcase" aria-hidden="true"></i>Projects</a><a class="btn btn-outline" href="${esc(GBP)}" target="_blank" rel="noopener"><i class="fab fa-google" aria-hidden="true"></i>Google Business Profile</a></div>
        <div class="photo-grid d4" data-anim>${figs}</div>
        ${about}
        <p class="footer-line d5" data-anim>&copy; ${new Date().getFullYear()} Md Limon Ali &middot; Limon Dev &middot; mdlimonali.com</p>
      </div></div>
    </div>
  </section>

</main>`;
  /* the Contact page is the template: same <head> assets and the same page chrome; only head meta, JSON-LD and <main> change */
  let h = read('contact/index.html');
  h = h.replace(/<title>[\s\S]*?<meta name="twitter:card"[^\n]*\n/, meta)
    .replace(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\n?/g, '')
    .replace('</head>', `${style}<script type="application/ld+json">${ld}</script>\n</head>`)
    .replace('<body data-page="contact">', '<body data-page="photos">')
    .replace(/(<a href="\/contact\/") class="active" aria-current="page">/, '$1>')
    .replace(/class="rail-num active" aria-current="page" (href="\/contact\/")/, 'class="rail-num" $1')
    .replace(/<main id="scroller">[\s\S]*?<\/main>/, main);
  if (!h.includes('id="sec-photos"') || h.includes('id="sec-contact"')) { console.warn('  ! photos: Contact page layout changed, /photos/ not rebuilt'); return; }
  write('photos/index.html', h);
}
buildPhotos();

/* =============================== 5. sitemap.xml with every image =============================== */
const pageFile = (loc) => { const p = loc.replace(SITE, '').replace(/^\//, ''); return (p ? p : '') + 'index.html'; };
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function imagesOn(file) {
  const out = [];
  for (const tag of read(file).match(/<img\b[^>]*>/g) || []) {
    const src = (tag.match(/\ssrc="([^"]+)"/) || [])[1], alt = unesc((tag.match(/\salt="([^"]*)"/) || [])[1] || '');
    if (!src || !alt) continue; // decorative images (alt="") are left out
    const loc = abs(unesc(src));
    if (loc.startsWith(SITE) && !out.some((i) => i.loc === loc)) out.push({ loc, alt });
  }
  return out;
}
const oldSm = fs.existsSync(path.join(ROOT, 'sitemap.xml')) ? read('sitemap.xml') : '';
const oldMod = Object.fromEntries([...oldSm.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)].map((m) => [m[1], m[2]]));
const changed = (f) => f in before && before[f] !== read(f);
const pages = [
  [`${SITE}/`, '1.0'], [`${SITE}/work/`, '0.9'], [`${SITE}/work/money-tracker/`, '0.7'], [`${SITE}/work/mail-tracker/`, '0.7'], [`${SITE}/blog/`, '0.8'],
  ...posts.map((p) => [url(p), '0.7', (p.updated_at || p.published_at || p.created_at).slice(0, 10)]),
  [`${SITE}/contact/`, '0.8'], [`${SITE}/resume/`, '0.6'], [`${SITE}/photos/`, '0.6'],
].filter(([loc]) => fs.existsSync(path.join(ROOT, pageFile(loc))));
const imgXml = (i, cap = CAPTION) => `\n    <image:image><image:loc>${esc(i.loc)}</image:loc><image:title>${esc(i.alt)}</image:title><image:caption>${esc(`${i.alt}. ${cap}`)}</image:caption></image:image>`;
const sm = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages.map(([loc, pr, mod]) => {
  const f = pageFile(loc);
  const lastmod = mod || (changed(f) ? TODAY : oldMod[loc] || TODAY);
  return `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod><priority>${pr}</priority>${imagesOn(f).map((i) => imgXml(i, f === 'photos/index.html' ? NAME_CAPTION : CAPTION)).join('')}</url>`;
}).join('\n')}
</urlset>
`;
write('sitemap.xml', sm);
const nImg = (sm.match(/<image:image>/g) || []).length;
console.log(`done: ${posts.length} posts, ${projects.length} projects, ${allImages.length} unique images, ${nImg} sitemap image entries`);
