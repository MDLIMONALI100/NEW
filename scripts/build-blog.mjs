#!/usr/bin/env node
/* Builds one real, crawlable HTML page per published blog post (/blog/<slug>/index.html),
   pre-renders the article list into /blog/index.html, and rewrites the post + image entries in sitemap.xml.
   Posts live in Supabase (written from admin.html); run this after publishing:  node scripts/build-blog.mjs
   The GitHub Action in .github/workflows/blog.yml runs it automatically every hour. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MD = require('../assets/js/md.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mdlimonali.com';
const SB = 'https://ppxloknpydrodtfclowh.supabase.co';
const KEY = 'sb_publishable_ZV4M9EtX3_1BcqTncOl3NA_nLKcX_lJ';
const esc = MD.esc;

const res = await fetch(`${SB}/rest/v1/blog_posts?select=*&published=eq.true&order=published_at.desc`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
if (!res.ok) { console.error('Could not load posts:', res.status, await res.text()); process.exit(1); }
const posts = (await res.json()).filter((p) => p.slug && /^[a-z0-9][a-z0-9-]*$/i.test(p.slug));
if (!posts.length) { console.error('No published posts returned; leaving the site untouched.'); process.exit(0); }

const template = fs.readFileSync(path.join(ROOT, 'blog/index.html'), 'utf8');
const fmt = (d) => { try { return new Date(d).toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }); } catch { return ''; } };
const url = (p) => `${SITE}/blog/${p.slug}/`;
const desc = (p) => (p.excerpt || p.content.replace(/[#*`>\-\[\]()!]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 158);
const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

function card(p, i) {
  const th = p.cover_url ? `<img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || p.title)}" width="1280" height="720" loading="lazy" decoding="async">` : `<div class="thumb-letter" aria-hidden="true">${esc((p.title || '?').charAt(0))}</div>`;
  const tag = p.tags && p.tags[0] ? `<span class="platform-tag">${esc(p.tags[0])}</span>` : '';
  return `<a class="project-card" href="/blog/${esc(p.slug)}/" data-post="${esc(p.slug)}"><div class="project-thumb">${th}</div><div class="project-body"><div class="project-head"><span class="project-num">${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(p.title)}</h3><span class="project-sub">${esc(fmt(p.published_at || p.created_at))} · ${MD.readingTime(p.excerpt || '')} min</span></div>${tag}</div>${p.excerpt ? `<p>${esc(p.excerpt)}</p>` : ''}<span class="view-project">Read Article <i class="fas fa-arrow-right"></i></span></div></a>`;
}

/* ---------- 1. blog list: real links to every post, replaced by the live list in the browser ---------- */
const GRID_RE = /(<div class="projects-grid blog-grid" id="blogGrid" aria-live="polite">)[\s\S]*?(<\/div>\s*<\/section>)/;
const listHtml = template.replace(GRID_RE, `$1${posts.map(card).join('')}$2`);
fs.writeFileSync(path.join(ROOT, 'blog/index.html'), listHtml);

/* ---------- 2. one page per post ---------- */
const setTag = (html, re, value) => (re.test(html) ? html.replace(re, value) : html);
const metaRe = (attr, name) => new RegExp(`<meta ${attr}="${name}" content="[^"]*"\\s*/?>`);
const images = {}; // slug -> [{loc, title}]

for (const p of posts) {
  const u = url(p), d = desc(p), title = `${p.title} | Md Limon Ali`;
  const date = p.published_at || p.created_at, modified = p.updated_at || date;
  const out = MD.render(p.content);
  const inlineImgs = [...out.html.matchAll(/<img src="(https?:[^"]+)"(?: alt="([^"]*)")?/g)].map((m) => ({ loc: m[1].replace(/&amp;/g, '&'), title: m[2] || p.title }));
  images[p.slug] = [...(p.cover_url ? [{ loc: p.cover_url, title: p.cover_alt || p.title }] : []), ...inlineImgs];
  const img = p.cover_url || `${SITE}/profile.png`;

  let h = template.replace(GRID_RE, `$1${posts.map(card).join('')}$2`);
  h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  h = setTag(h, metaRe('name', 'description'), `<meta name="description" content="${esc(d)}"/>`);
  h = h.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${u}">`);
  h = setTag(h, metaRe('name', 'keywords'), `<meta name="keywords" content="${esc((p.tags || []).concat(['Md Limon Ali', 'web developer in Kushtia']).join(', '))}">`);
  h = setTag(h, metaRe('property', 'og:type'), '<meta property="og:type" content="article">');
  h = setTag(h, metaRe('property', 'og:title'), `<meta property="og:title" content="${esc(title)}">`);
  h = setTag(h, metaRe('property', 'og:description'), `<meta property="og:description" content="${esc(d)}">`);
  h = setTag(h, metaRe('property', 'og:url'), `<meta property="og:url" content="${u}">`);
  h = setTag(h, metaRe('property', 'og:image'), `<meta property="og:image" content="${esc(img)}"><meta property="og:image:alt" content="${esc(p.cover_alt || p.title)}"><meta property="article:published_time" content="${esc(date)}"><meta property="article:modified_time" content="${esc(modified)}">`);
  h = setTag(h, metaRe('name', 'twitter:title'), `<meta name="twitter:title" content="${esc(title)}">`);
  h = setTag(h, metaRe('name', 'twitter:description'), `<meta name="twitter:description" content="${esc(d)}">`);
  h = setTag(h, metaRe('name', 'twitter:image'), `<meta name="twitter:image" content="${esc(img)}">`);
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BlogPosting', '@id': `${u}#article`, headline: p.title, description: d, image: images[p.slug].map((i) => i.loc).concat(p.cover_url ? [] : [`${SITE}/profile.png`]), datePublished: date, dateModified: modified, mainEntityOfPage: u, url: u, keywords: (p.tags || []).join(', ') || undefined, inLanguage: 'en', author: { '@type': 'Person', name: 'Md Limon Ali', url: `${SITE}/` }, publisher: { '@type': 'Organization', name: 'Md Limon Ali', logo: { '@type': 'ImageObject', url: `${SITE}/profile.png` } } },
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
    `<div class="reader-by"><img src="/avatar.webp" alt="" width="44" height="44"><div><strong>Md Limon Ali</strong><span><time datetime="${esc(date)}">${esc(fmt(date))}</time> · ${MD.readingTime(p.content)} min read</span></div></div>` +
    (p.cover_url ? `<figure class="reader-cover"><img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || p.title)}" width="1280" height="720" decoding="async"></figure>` : '') +
    `<div class="prose">${out.html}</div>` +
    `<div class="reader-share"><span>Share</span>` +
    `<a aria-label="Share on X (opens in a new tab)" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${t}&amp;url=${enc}"><i class="fab fa-x-twitter"></i></a>` +
    `<a aria-label="Share on LinkedIn (opens in a new tab)" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${enc}"><i class="fab fa-linkedin-in"></i></a>` +
    `<a aria-label="Share on Facebook (opens in a new tab)" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${enc}"><i class="fab fa-facebook-f"></i></a>` +
    `<a aria-label="Share on WhatsApp (opens in a new tab)" target="_blank" rel="noopener" href="https://wa.me/?text=${t}%20${enc}"><i class="fab fa-whatsapp"></i></a>` +
    `<button type="button" id="copyLink" aria-label="Copy link"><i class="fas fa-link"></i></button></div>` +
    `<div class="reader-author"><img src="/avatar.webp" alt="Md Limon Ali" width="68" height="68" loading="lazy"><div><strong>Written by Md Limon Ali</strong><p>Web developer in Kushtia, Bangladesh. I build Shopify stores, WordPress sites and custom web apps. <a href="/contact/">Work with me</a>.</p></div></div>` +
    `<section class="comments" aria-labelledby="commentsH"><h3 id="commentsH">Comments <span id="commentCount"></span></h3><div id="commentList" aria-live="polite"><p class="comment-empty">Loading comments…</p></div>` +
    `<form id="commentForm" class="comment-form" novalidate><h4>Leave a comment</h4>` +
    `<label for="cmName">Your name</label><input id="cmName" name="author" maxlength="60" autocomplete="name" required>` +
    `<label for="cmBody">Your comment</label><textarea id="cmBody" name="body" maxlength="1000" rows="4" required></textarea>` +
    `<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">` +
    `<button class="btn btn-primary" type="submit"><i class="fas fa-paper-plane"></i>Post comment</button>` +
    `<p class="comment-msg" id="commentMsg" role="status"></p><p class="comment-note">Comments are reviewed before they appear. Please be kind and keep it on topic.</p></form></section>` +
    (more.length ? `<div class="reader-more"><h3>More articles</h3><div class="projects-grid">${more.map(card).join('')}</div></div>` : '');
  h = h.replace(/<div class="reader" id="reader"([^>]*?) inert>\s*<button([\s\S]*?)<article class="reader-inner" id="readerBody"><\/article>/, (_, a, b) => `<div class="reader open" id="reader"${a}>\n  <button${b}<article class="reader-inner" id="readerBody">${article}</article>`);
  if (!h.includes('reader open')) throw new Error('reader markup not found in blog/index.html template');
  fs.mkdirSync(path.join(ROOT, 'blog', p.slug), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'blog', p.slug, 'index.html'), h);
  console.log('built /blog/' + p.slug + '/');
}

/* remove pages of posts that were unpublished or deleted */
for (const dir of fs.readdirSync(path.join(ROOT, 'blog'), { withFileTypes: true })) {
  if (dir.isDirectory() && !posts.some((p) => p.slug === dir.name)) { fs.rmSync(path.join(ROOT, 'blog', dir.name), { recursive: true }); console.log('removed /blog/' + dir.name + '/'); }
}

/* ---------- 3. sitemap: posts with their images, plus the project screenshots on /work/ ---------- */
const imgXml = (list) => [...new Map(list.map((i) => [i.loc, i])).values()].map((i) => `<image:image><image:loc>${esc(i.loc)}</image:loc><image:title>${esc(i.title)}</image:title></image:image>`).join('');
const workImgs = [...fs.readFileSync(path.join(ROOT, 'work/index.html'), 'utf8').matchAll(/<img src="(https?:[^"]+)" alt="([^"]*)"/g)].map((m) => ({ loc: m[1], title: m[2] }));
const postXml = posts.map((p) => `  <url><loc>${url(p)}</loc><lastmod>${(p.updated_at || p.published_at || p.created_at).slice(0, 10)}</lastmod><priority>0.7</priority>${imgXml(images[p.slug])}</url>`).join('\n');
let sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
sm = sm.replace(/<!-- posts:start -->[\s\S]*<!-- posts:end -->/, `<!-- posts:start -->\n${postXml}\n  <!-- posts:end -->`);
sm = sm.replace(/(<url><loc>https:\/\/mdlimonali\.com\/work\/<\/loc>[^]*?)(<\/url>)/, (m, a, b) => a.replace(/<image:image>[\s\S]*<\/image:image>/, '') + imgXml(workImgs) + b);
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sm);
console.log(`done: ${posts.length} posts`);
