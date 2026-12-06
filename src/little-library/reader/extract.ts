/* ============================================================================
   Reader extraction — a small, dependency-free "reader mode".

   Input: the HTML of a page (plus the URL it was served from).
   Output: a neutral block tree that ReaderView renders with React elements.

   Design rules:
   - Never return raw HTML. Only text, http(s) links and image URLs survive, so
     an article cannot inject markup, scripts or styles into the app.
   - Extraction is heuristic by nature (sites disagree about what "content" is).
     The goal is to work well on editorial pages, not to be a full Readability
     port; when no candidate is convincing, fall back to <body>.
   ============================================================================ */

import type { ReaderArticle, ReaderBlock, ReaderRun } from './types';

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

const JUNK_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'SVG',
  'CANVAS',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'FORM',
  'BUTTON',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'DIALOG',
  'NAV',
  'FOOTER',
  'ASIDE',
]);

/** Tokens in a class/id that almost always mean "site chrome, not article". */
const JUNK_WORDS = new Set([
  'nav',
  'navbar',
  'navigation',
  'menu',
  'sidebar',
  'footer',
  'share',
  'sharing',
  'social',
  'newsletter',
  'subscribe',
  'subscription',
  'cookie',
  'cookies',
  'consent',
  'advert',
  'advertisement',
  'ad',
  'ads',
  'promo',
  'promotion',
  'related',
  'comment',
  'comments',
  'breadcrumb',
  'breadcrumbs',
  'pagination',
  'pager',
  'toolbar',
  'modal',
  'popup',
  'paywall',
  'banner',
  'masthead',
  'skip',
  'sponsor',
  'sponsored',
  'widget',
  'author-bio',
  'bio',
  'author',
  'authors',
  'avatar',
  'byline',
  'meta',
]);

const CONTAINER_TAGS = new Set([
  'ARTICLE',
  'SECTION',
  'MAIN',
  'DIV',
  'BODY',
  'HEADER',
  'HGROUP',
  'FIGURE',
  'FIGCAPTION',
  'ADDRESS',
  'DETAILS',
  'SUMMARY',
]);

const BLOCK_TAGS = new Set([
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'FIGURE',
  'IMG',
  'HR',
  'TABLE',
  'DL',
  'DT',
  'DD',
  'ARTICLE',
  'SECTION',
  'MAIN',
  'DIV',
  'BODY',
  'HEADER',
  'HGROUP',
  'ADDRESS',
]);

const PRIORITY_SELECTORS = [
  'article',
  '[role="main"]',
  'main',
  '.post-content',
  '.article-content',
  '.article-body',
  '.entry-content',
  '.post-body',
  '.story-body',
  '.blog-post-content',
  '.content-section',
  '.markdown-body',
  '.prose',
  '#article',
  '#content',
  '.content',
];

const MAX_BLOCKS = 500;
const MAX_IMAGES = 12;
const MAX_TABLE_ROWS = 40;

interface ExtractOptions {
  /** URL after redirects. Relative URLs resolve against it. */
  finalUrl: string;
  /** Library title, used only if the page exposes nothing better. */
  fallbackTitle?: string;
}

interface Ctx {
  baseUrl: string;
  imageCount: number;
}

function tagName(el: Element): string {
  return (el.tagName || '').toUpperCase();
}

function textOf(el: Element | Node): string {
  return (el.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function linkTextLength(el: Element): number {
  let length = 0;
  el.querySelectorAll('a').forEach((anchor) => {
    length += textOf(anchor).length;
  });
  return length;
}

function linkDensity(el: Element): number {
  const total = textOf(el).length;
  if (total === 0) return 1;
  return Math.min(1, linkTextLength(el) / total);
}

function classAndId(el: Element): string {
  return `${el.getAttribute('class') ?? ''} ${el.getAttribute('id') ?? ''}`.toLowerCase();
}

/** A class/id token match, guarded so a big content wrapper is never dropped. */
function isJunkElement(el: Element): boolean {
  const marker = classAndId(el);
  if (!marker.trim()) return false;
  if (el.closest('pre, code')) return false;
  const tag = tagName(el);
  if (tag === 'ARTICLE' || tag === 'MAIN' || tag === 'BODY') return false;

  const tokens = marker.split(/[^a-z0-9]+/);
  if (!tokens.some((token) => JUNK_WORDS.has(token))) return false;

  // `class="content share-row"` on a 4000-word wrapper must survive.
  if (textOf(el).length > 1500 && el.querySelector('p')) return false;
  return true;
}

function isHidden(el: Element): boolean {
  if (el.hasAttribute('hidden')) return true;
  if (el.getAttribute('aria-hidden') === 'true') return true;
  const style = el.getAttribute('style')?.toLowerCase() ?? '';
  return style.includes('display:none') || style.includes('visibility:hidden');
}

function removeJunk(root: Element): void {
  const doomed: Element[] = [];
  root.querySelectorAll('*').forEach((el) => {
    const tag = tagName(el);
    if (JUNK_TAGS.has(tag)) {
      doomed.push(el);
      return;
    }
    // Site chrome headers are junk; an <article>'s own header is content.
    if (tag === 'HEADER' && !el.closest('article')) {
      doomed.push(el);
      return;
    }
    if (isHidden(el) || isJunkElement(el)) doomed.push(el);
  });
  doomed.forEach((el) => {
    // A parent may already have been removed with its subtree.
    if (el.parentElement) el.remove();
  });
}

function scoreCandidate(el: Element): number {
  const textLength = textOf(el).length;
  if (textLength < 200) return 0;
  const density = linkDensity(el);
  if (density > 0.55) return 0;

  const paragraphs = el.querySelectorAll('p').length;
  const headings = el.querySelectorAll('h1, h2, h3').length;
  const images = el.querySelectorAll('img').length;
  const tag = tagName(el);
  const bonus = tag === 'ARTICLE' ? 1.2 : CONTAINER_TAGS.has(tag) ? 1.02 : 1;

  return (textLength * (1 - density) + paragraphs * 120 + headings * 40 + Math.min(images, 8) * 30) * bonus;
}

function findContentRoot(doc: Document): { root: Element; source: ReaderArticle['source'] } {
  const body = doc.body;
  if (!body) {
    return { root: doc.documentElement, source: 'body' };
  }

  let best: { el: Element; score: number } | null = null;

  for (const selector of PRIORITY_SELECTORS) {
    const matches = Array.from(doc.querySelectorAll(selector)).slice(0, 8);
    const weight = selector === 'article' ? 1.2 : selector.startsWith('.') || selector.startsWith('#') ? 1.35 : selector === 'main' ? 0.95 : 1;
    for (const el of matches) {
      if (el.closest('nav, footer, aside')) continue;
      const score = scoreCandidate(el) * weight;
      if (score > 0 && (!best || score > best.score)) best = { el, score };
    }
  }

  if (best) {
    return {
      root: best.el,
      source: tagName(best.el) === 'ARTICLE' ? 'article' : 'main',
    };
  }

  // No semantic container: let paragraphs vote for their parent. Iterating
  // parents instead of every <div> keeps this linear on big pages.
  const parents = new Set<Element>();
  body.querySelectorAll('p').forEach((paragraph) => {
    const parent = paragraph.parentElement;
    if (parent && !parent.closest('nav, footer, aside')) parents.add(parent);
  });
  for (const el of Array.from(parents).slice(0, 400)) {
    const score = scoreCandidate(el);
    if (score > 0 && (!best || score > best.score)) best = { el, score };
  }

  if (best && textOf(best.el).length >= 350) {
    return { root: best.el, source: 'generic' };
  }
  return { root: body, source: 'body' };
}

function resolveUrl(value: string | null | undefined, baseUrl: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^data:image\//i.test(trimmed)) {
    // SVG can carry script; the Rust fetcher refuses it, and so does extraction.
    return /^data:image\/svg/i.test(trimmed) ? undefined : trimmed;
  }
  if (/^(javascript|vbscript|file|mailto|tel|blob):/i.test(trimmed)) return undefined;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return undefined;
    return resolved.toString();
  } catch {
    return undefined;
  }
}

function resolveLink(value: string | null | undefined, baseUrl: string): string | undefined {
  const resolved = resolveUrl(value, baseUrl);
  return resolved && !resolved.startsWith('data:') ? resolved : undefined;
}

function firstSrcsetUrl(srcset: string): string | undefined {
  const first = srcset.split(',')[0]?.trim();
  if (!first) return undefined;
  return first.split(/\s+/)[0];
}

function imageSource(el: Element, baseUrl: string): string | undefined {
  const raw =
    el.getAttribute('src') ||
    el.getAttribute('data-src') ||
    el.getAttribute('data-lazy-src') ||
    el.getAttribute('data-original') ||
    el.getAttribute('data-url') ||
    firstSrcsetUrl(el.getAttribute('srcset') ?? '');
  return resolveUrl(raw, baseUrl);
}

function isTrackingPixel(el: Element, src: string): boolean {
  const hinted = `${src} ${el.getAttribute('alt') ?? ''}`.toLowerCase();
  if (/(pixel|spacer|tracker|tracking|1x1|transparent\.gif|blank\.gif)/.test(hinted)) return true;
  const width = Number(el.getAttribute('width') ?? '');
  const height = Number(el.getAttribute('height') ?? '');
  return (width > 0 && width < 80) || (height > 0 && height < 80);
}

function imageBlock(el: Element, ctx: Ctx, caption?: string): ReaderBlock | null {
  if (ctx.imageCount >= MAX_IMAGES) return null;
  const src = imageSource(el, ctx.baseUrl);
  if (!src) return null;
  if (!src.startsWith('data:') && isTrackingPixel(el, src)) return null;
  ctx.imageCount += 1;

  return {
    type: 'image',
    src,
    alt: (el.getAttribute('alt') ?? '').replace(/\s+/g, ' ').trim() || undefined,
    caption: caption?.replace(/\s+/g, ' ').trim() || undefined,
  };
}

type RunStyle = Omit<ReaderRun, 'text'>;

function pushRun(runs: ReaderRun[], run: ReaderRun): void {
  if (!run.text) return;
  const previous = runs[runs.length - 1];
  if (
    previous &&
    run.text !== '\n' &&
    previous.text !== '\n' &&
    previous.bold === run.bold &&
    previous.italic === run.italic &&
    previous.code === run.code &&
    previous.href === run.href
  ) {
    previous.text += run.text;
    return;
  }
  runs.push(run);
}

function inlineRuns(el: Element, baseUrl: string, options: { skip?: (child: Element) => boolean } = {}): ReaderRun[] {
  const runs: ReaderRun[] = [];

  const walk = (node: Node, style: RunStyle) => {
    if (node.nodeType === TEXT_NODE) {
      const text = (node.textContent ?? '')
        .replace(/\u00a0/g, ' ')
        .replace(/[ \t\r\n\f]+/g, ' ');
      if (text) pushRun(runs, { ...style, text });
      return;
    }
    if (node.nodeType !== ELEMENT_NODE) return;

    const child = node as Element;
    const tag = tagName(child);
    if (JUNK_TAGS.has(tag) || isHidden(child) || isJunkElement(child)) return;
    if (options.skip?.(child)) return;

    if (tag === 'BR') {
      pushRun(runs, { text: '\n' });
      return;
    }
    if (tag === 'IMG') return;

    const next: RunStyle = { ...style };
    if (tag === 'STRONG' || tag === 'B') next.bold = true;
    if (tag === 'EM' || tag === 'I' || tag === 'CITE') next.italic = true;
    if (tag === 'CODE' || tag === 'KBD' || tag === 'SAMP') next.code = true;
    if (tag === 'A') next.href = resolveLink(child.getAttribute('href'), baseUrl);

    Array.from(child.childNodes).forEach((grandChild) => walk(grandChild, next));
  };

  Array.from(el.childNodes).forEach((child) => walk(child, {}));

  // Trim only the outer edges; internal spaces are meaningful.
  while (runs.length > 0 && /^\s*$/.test(runs[0].text)) runs.shift();
  while (runs.length > 0 && /^\s*$/.test(runs[runs.length - 1].text)) runs.pop();
  if (runs.length > 0) {
    runs[0].text = runs[0].text.replace(/^\s+/, '');
    runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, '');
  }
  return runs.filter((run) => run.text.length > 0);
}

function headingLevel(tag: string): 2 | 3 | 4 {
  if (tag === 'H3') return 3;
  if (tag === 'H4' || tag === 'H5' || tag === 'H6') return 4;
  return 2;
}

function convertList(el: Element, ctx: Ctx): ReaderBlock | null {
  const items: Array<{ depth: number; ordered: boolean; runs: ReaderRun[] }> = [];

  const walk = (list: Element, depth: number) => {
    const ordered = tagName(list) === 'OL';
    Array.from(list.children)
      .filter((child) => tagName(child) === 'LI')
      .forEach((li) => {
        const runs = inlineRuns(li, ctx.baseUrl, {
          skip: (child) => tagName(child) === 'UL' || tagName(child) === 'OL',
        });
        if (runs.length > 0) items.push({ depth, ordered, runs });
        Array.from(li.children)
          .filter((child) => tagName(child) === 'UL' || tagName(child) === 'OL')
          .forEach((nested) => walk(nested, depth + 1));
      });
  };

  walk(el, 0);
  return items.length > 0 ? { type: 'list', items } : null;
}

function convertTable(el: Element): ReaderBlock | null {
  const rows: string[][] = [];
  let head: string[] = [];

  Array.from(el.querySelectorAll('tr'))
    .slice(0, MAX_TABLE_ROWS)
    .forEach((tr) => {
      const cells = Array.from(tr.children)
        .filter((cell) => tagName(cell) === 'TH' || tagName(cell) === 'TD')
        .map((cell) => textOf(cell));
      if (cells.length === 0) return;
      const isHeader = Array.from(tr.children).every((cell) => tagName(cell) === 'TH');
      if (rows.length === 0 && isHeader) {
        head = cells;
      } else {
        rows.push(cells);
      }
    });

  if (head.length === 0 && rows.length > 0) {
    head = rows.shift() ?? [];
  }
  if (head.length === 0 && rows.length === 0) return null;
  return { type: 'table', head, rows };
}

function convertCode(el: Element): ReaderBlock | null {
  const raw = (el.textContent ?? '').replace(/\u00a0/g, ' ').replace(/^\n+|\n+$/g, '');
  if (!raw.trim()) return null;
  const code = el.querySelector('code') ?? el;
  const className = code.getAttribute('class') ?? '';
  const language =
    /(?:language|lang)-([\w+#-]+)/i.exec(className)?.[1] ??
    code.getAttribute('data-lang') ??
    code.getAttribute('data-language') ??
    el.getAttribute('data-lang') ??
    undefined;
  return { type: 'code', text: raw, language: language?.toLowerCase() };
}

function convertChildren(root: Element, ctx: Ctx): ReaderBlock[] {
  const blocks: ReaderBlock[] = [];

  Array.from(root.childNodes).forEach((node) => {
    if (node.nodeType === TEXT_NODE) {
      const text = textOf(node);
      if (text.length >= 40) blocks.push({ type: 'paragraph', runs: [{ text }] });
      return;
    }
    if (node.nodeType !== ELEMENT_NODE) return;

    const el = node as Element;
    const tag = tagName(el);
    if (JUNK_TAGS.has(tag) || isHidden(el) || isJunkElement(el)) return;

    if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') {
      const runs = inlineRuns(el, ctx.baseUrl);
      if (runs.length > 0) blocks.push({ type: 'heading', level: headingLevel(tag), runs });
      return;
    }

    if (tag === 'P') {
      const images = Array.from(el.querySelectorAll('img'))
        .map((img) => imageBlock(img, ctx))
        .filter((block): block is ReaderBlock => block !== null);
      const runs = inlineRuns(el, ctx.baseUrl);
      if (runs.length > 0) blocks.push({ type: 'paragraph', runs });
      blocks.push(...images);
      return;
    }

    if (tag === 'UL' || tag === 'OL') {
      const list = convertList(el, ctx);
      if (list) blocks.push(list);
      return;
    }

    if (tag === 'BLOCKQUOTE') {
      const paragraphs = Array.from(el.children).filter((child) => tagName(child) === 'P');
      if (paragraphs.length > 0) {
        paragraphs.forEach((p) => {
          const runs = inlineRuns(p, ctx.baseUrl);
          if (runs.length > 0) blocks.push({ type: 'quote', runs });
        });
      } else {
        const runs = inlineRuns(el, ctx.baseUrl);
        if (runs.length > 0) blocks.push({ type: 'quote', runs });
      }
      return;
    }

    if (tag === 'PRE') {
      const code = convertCode(el);
      if (code) blocks.push(code);
      return;
    }

    if (tag === 'FIGURE') {
      const caption = el.querySelector('figcaption');
      const captionText = caption ? textOf(caption) : undefined;
      const images = Array.from(el.querySelectorAll('img'))
        .map((img) => imageBlock(img, ctx, captionText))
        .filter((block): block is ReaderBlock => block !== null);
      if (images.length > 0) {
        blocks.push(...images);
        return;
      }
      const runs = inlineRuns(el, ctx.baseUrl);
      if (runs.length > 0) blocks.push({ type: 'paragraph', runs });
      return;
    }

    if (tag === 'IMG') {
      const image = imageBlock(el, ctx);
      if (image) blocks.push(image);
      return;
    }

    if (tag === 'HR') {
      blocks.push({ type: 'divider' });
      return;
    }

    if (tag === 'TABLE') {
      const table = convertTable(el);
      if (table) blocks.push(table);
      return;
    }

    if (tag === 'FIGCAPTION') return;

    if (CONTAINER_TAGS.has(tag)) {
      blocks.push(...convertChildren(el, ctx));
      return;
    }

    // Unknown element at block level: keep its text if it is substantial.
    if (Array.from(el.children).some((child) => BLOCK_TAGS.has(tagName(child)))) {
      blocks.push(...convertChildren(el, ctx));
    } else {
      const runs = inlineRuns(el, ctx.baseUrl);
      if (runs.length > 0) blocks.push({ type: 'paragraph', runs });
    }
  });

  return blocks;
}

function metaContent(doc: Document, selectors: string[]): string | undefined {
  for (const selector of selectors) {
    const value = doc.querySelector(selector)?.getAttribute('content')?.trim();
    if (value) return value;
  }
  return undefined;
}

/** First element in selector priority order (querySelector stops at document order). */
function firstElement(doc: Document, selectors: string[]): Element | undefined {
  for (const selector of selectors) {
    const el = doc.querySelector(selector);
    if (el) return el;
  }
  return undefined;
}

function cleanAuthor(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .replace(/^(?:par|by|written by|auteur\s*:)\s+/i, '')
    .trim();
  // A site's Twitter handle is not the article's byline.
  if (!cleaned || cleaned.startsWith('@')) return undefined;
  return cleaned;
}

function formatDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    // Keep a readable date-ish string rather than throwing it away.
    return raw.length <= 40 ? raw : undefined;
  }
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return raw.slice(0, 10);
  }
}

function siteNameFor(doc: Document, baseUrl: string): string {
  const explicit = metaContent(doc, ['meta[property="og:site_name"]', 'meta[name="application-name"]']);
  if (explicit) return explicit;
  try {
    return new URL(baseUrl).hostname.replace(/^www\./, '');
  } catch {
    return baseUrl;
  }
}

function cleanDocumentTitle(raw: string, siteName: string): string {
  const title = raw.replace(/\s+/g, ' ').trim();
  if (!title) return '';
  let parts = title.split(/\s+[|–—·•-]\s+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return title;

  const site = siteName.toLowerCase();
  const first = parts[0].toLowerCase();
  const last = parts[parts.length - 1].toLowerCase();
  if (site && last.includes(site)) return parts.slice(0, -1).join(' — ');
  if (site && first.includes(site)) return parts.slice(1).join(' — ');

  const separator = /\s+([|–—·•-])\s+/.exec(title)?.[1];
  // Only pipe-style separators are reliably "title | brand". An em dash is
  // often a real subtitle, so it is only stripped when it matches the site.
  if (separator && /[|·•]/.test(separator)) {
    while (
      parts.length > 1 &&
      parts[parts.length - 1].length <= 30 &&
      parts[parts.length - 1].split(/\s+/).length <= 5
    ) {
      parts = parts.slice(0, -1);
    }
  }

  return parts.join(' — ') || title;
}

function countWords(blocks: ReaderBlock[]): number {
  let text = '';
  const collect = (runs: ReaderRun[]) => {
    runs.forEach((run) => {
      text += ` ${run.text}`;
    });
  };

  blocks.forEach((block) => {
    switch (block.type) {
      case 'paragraph':
      case 'heading':
      case 'quote':
        collect(block.runs);
        break;
      case 'list':
        block.items.forEach((item) => collect(item.runs));
        break;
      case 'code':
        text += ` ${block.text}`;
        break;
      case 'image':
        text += ` ${block.alt ?? ''} ${block.caption ?? ''}`;
        break;
      case 'table':
        [block.head, ...block.rows].forEach((row) => {
          text += ` ${row.join(' ')}`;
        });
        break;
      default:
        break;
    }
  });

  return text
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean).length;
}

function normalizeForCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s\u00a0]+/g, ' ')
    .replace(/[«»"'’“”.,:;!?…·|–—-]/g, '')
    .trim();
}

/**
 * Turns a page's HTML into a renderable article. Always returns a value: when
 * extraction finds nothing usable, `blocks` is empty and the UI shows a clear
 * fallback instead of pretending the page was read.
 */
export function extractReaderArticle(html: string, options: ExtractOptions): ReaderArticle {
  const baseUrl = options.finalUrl;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const siteName = siteNameFor(doc, baseUrl);

  const rawOgTitle = metaContent(doc, [
    'meta[property="og:title"]',
    'meta[name="twitter:title"]',
  ]);
  const ogTitle = rawOgTitle ? cleanDocumentTitle(rawOgTitle, siteName) : undefined;
  const rawDocumentTitle = doc.querySelector('title')?.textContent ?? '';
  const documentTitle = cleanDocumentTitle(rawDocumentTitle, siteName);

  const excerpt = metaContent(doc, [
    'meta[property="og:description"]',
    'meta[name="twitter:description"]',
    'meta[name="description"]',
  ]);

  const authorNode = firstElement(doc, [
    '[rel="author"]',
    '.author-name',
    '[itemprop="author"] [itemprop="name"]',
    '.byline',
    '.author',
  ]);
  const author = cleanAuthor(
    metaContent(doc, ['meta[name="author"]', 'meta[property="article:author"]']) ??
      (authorNode ? textOf(authorNode) : undefined) ??
      metaContent(doc, ['meta[name="twitter:creator"]'])
  );

  const dateNode = firstElement(doc, [
    'time[datetime]',
    '[itemprop="datePublished"]',
    '.post-date',
    '.date',
  ]);
  const publishedAt = formatDate(
    metaContent(doc, [
      'meta[property="article:published_time"]',
      'meta[name="article:published_time"]',
      'meta[name="date"]',
      'meta[itemprop="datePublished"]',
      'meta[name="publish-date"]',
    ]) ??
      dateNode?.getAttribute('datetime') ??
      (dateNode ? textOf(dateNode) : undefined) ??
      undefined
  );

  const declaredImage = resolveUrl(
    metaContent(doc, [
      'meta[property="og:image:secure_url"]',
      'meta[property="og:image"]',
      'meta[name="twitter:image"]',
      'meta[name="twitter:image:src"]',
    ]),
    baseUrl
  );

  removeJunk(doc.body ?? doc.documentElement);

  const { root, source } = findContentRoot(doc);
  const ctx: Ctx = { baseUrl, imageCount: 0 };
  let blocks = convertChildren(root, ctx).slice(0, MAX_BLOCKS);

  // Drop a heading that only repeats the article title.
  const pageHeadingEl = root.querySelector('h1');
  const pageHeading = pageHeadingEl ? textOf(pageHeadingEl) : '';
  const title =
    ogTitle?.trim() ||
    (pageHeading && pageHeading !== siteName ? pageHeading : '') ||
    documentTitle ||
    options.fallbackTitle?.trim() ||
    siteName;

  const normalizedTitle = normalizeForCompare(title);
  blocks = blocks.filter((block, index) => {
    if (index > 2) return true;
    if (block.type !== 'heading') return true;
    return normalizeForCompare(block.runs.map((run) => run.text).join(' ')) !== normalizedTitle;
  });

  // "Download the app", "Share on X" and similar calls to action survive class
  // based cleanup on some sites; a short paragraph made only of a link is not
  // article prose.
  blocks = blocks.filter((block) => {
    if (block.type !== 'paragraph') return true;
    const text = block.runs.map((run) => run.text).join('').trim();
    if (!text || text.length > 80) return true;
    const linked = block.runs
      .filter((run) => run.href)
      .map((run) => run.text)
      .join('')
      .trim();
    return linked.length < text.length * 0.9;
  });

  // Pick the hero: the declared social image first, otherwise the first
  // worthwhile image from the body (removed from the flow to avoid repeating it).
  let leadImage = declaredImage;
  const leadIndex = declaredImage
    ? blocks.findIndex((block) => block.type === 'image' && block.src === declaredImage)
    : blocks.findIndex((block) => block.type === 'image' && !block.src.startsWith('data:'));
  if (leadIndex >= 0 && blocks[leadIndex].type === 'image') {
    const candidate = blocks[leadIndex];
    if (candidate.type === 'image') {
      if (!leadImage) leadImage = candidate.src;
      blocks.splice(leadIndex, 1);
    }
  }

  // Collapse an empty/repeated divider soup left by some CMSes.
  blocks = blocks.filter((block, index) => {
    if (block.type !== 'divider') return true;
    return blocks[index - 1]?.type !== 'divider';
  });

  const wordCount = countWords(blocks);
  const readingMinutes = Math.max(1, Math.round(wordCount / 220));

  const fallbackExcerpt =
    excerpt ??
    (() => {
      const firstParagraph = blocks.find(
        (block): block is Extract<ReaderBlock, { type: 'paragraph' }> => block.type === 'paragraph'
      );
      const text = firstParagraph?.runs.map((run) => run.text).join(' ').trim();
      return text ? `${text.slice(0, 180)}${text.length > 180 ? '…' : ''}` : undefined;
    })();

  return {
    url: baseUrl,
    title,
    siteName,
    author,
    publishedAt,
    excerpt: fallbackExcerpt,
    leadImage,
    blocks,
    readingMinutes,
    wordCount,
    source,
  };
}
