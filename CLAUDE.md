# mdlimonali.com: notes for Claude

Portfolio site of **Md Limon Ali**, web & game developer in Kushtia, Bangladesh.
Static site on **GitHub Pages** (repo `MDLIMONALI100/NEW`, branch `main`, custom domain in `CNAME`).
Content is edited in `admin.html` and stored in **Supabase** project `ppxloknpydrodtfclowh`
(tables: `projects`, `blog_posts`, `blog_comments`, `site_content`, `profile_photos`, `favicons`, `admin_face`;
storage bucket `images`). The domain is NOT on Cloudflare, so there is no proxy/Worker in front of it.

## How the site is built
- `scripts/build-site.mjs` runs every hour from `.github/workflows/blog.yml` (and on pushes to `main` that touch
  `scripts/**` or the workflow). It reads Supabase and commits the results. It:
  1. copies every image the site shows from Supabase Storage into `/images/` as `md-limon-ali-<slug>.<ext>`
     (names for older uploads are in `SEO_NAMES`; `images/image-map.json` remembers what was copied;
     `assets/js/img-map.js` is generated so `site.js` shows the mdlimonali.com copy instead of the Supabase URL)
  2. pre-renders the project list on `/work/` and the article list on `/blog/`
  3. writes one page per published post at `/blog/<slug>/` (article and its `<h1>` first, then the list; BlogPosting JSON-LD)
  4. adds Person + ImageObject JSON-LD (`<script ... id="ld-images">`) to `/`, `/work/`, `/blog/`
  5. writes social links into the HTML and JSON-LD `sameAs`
  6. regenerates `sitemap.xml` with `<image:image>` entries (title + caption) for every image on every page
- Run locally: `node scripts/build-site.mjs` (behind a proxy add `NODE_USE_ENV_PROXY=1`). A second run should change nothing.
- Generated files, do not hand-edit: `blog/<slug>/`, `sitemap.xml`, `assets/js/img-map.js`, `images/image-map.json`,
  the project rows in `work/index.html`, the blog grid in `blog/index.html`.

## Image SEO rules (keep these)
- Every image file name starts with `md-limon-ali-`. Admin uploads are named `md-limon-ali-<title>-<id>.<ext>` (`seoPath()` in admin.html).
- Every `<img>` has `width`, `height` and alt text containing "Md Limon Ali" (`MD.altFor()` in `assets/js/md.js`
  adds "Md Limon Ali - " when missing). Projects have an `image_alt` column; posts have `cover_alt`.
- Images are served from `https://mdlimonali.com/images/...`, never linked from supabase.co in the HTML.
- Old files in Supabase Storage were deliberately left in place (not renamed or deleted).

## Social links
- Edited in admin → "Social links"; stored in `site_content` keys `social_links` (array of {icon,name,handle,url})
  and `social_eyebrow`, `social_top`, `social_big`, `social_lede`.
- Shared helpers: `assets/js/social.js` (platform list, defaults, URL cleaning, renderers).
- Shown in: the side icon rail (`[data-social-icons]`) on every page, the icons under the name on the home page,
  and the "Find me online" cards (`[data-social-grid]`) on the home and Contact pages. `site.js` refreshes them live.
- The resume page's "Online" list is still hand-written (not connected yet).

## History (Dec 2026)
- PR MDLIMONALI100/NEW#1 (merged): image SEO (renamed images, alt text, image sitemap, JSON-LD) and editable social links.
- Verified live after merge: 18 unique sitemap images all return 200 from mdlimonali.com; no supabase.co images in pages.

## Still to do
- Submit `https://mdlimonali.com/sitemap.xml` in Google Search Console (Sitemaps) and request indexing for `/`, `/work/`, `/blog/`.
  This needs the owner's Google login, so do it in the owner's Chrome (Claude in Chrome).
- Optional: connect the resume page's "Online" list to the social links.
