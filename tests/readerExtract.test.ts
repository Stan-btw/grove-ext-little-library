import { beforeAll, describe, expect, it } from 'vitest';
import { DOMParser as LinkeDOM } from 'linkedom';
import { extractReaderArticle } from '../../src/renderer/src/features/little-library/reader/extract';

beforeAll(() => {
  // Production uses the webview's DOMParser; node needs an implementation.
  (globalThis as unknown as { DOMParser: typeof LinkeDOM }).DOMParser = LinkeDOM;
});

const BLOG_HTML = `<!doctype html>
<html>
  <head>
    <title>Gemini 4 Argon in Google Antigravity | Blog</title>
    <meta property="og:title" content="Gemini 4 Argon in Google Antigravity">
    <meta property="og:site_name" content="Google Antigravity">
    <meta property="og:description" content="Gemini 4 Argon arrives in Antigravity.">
    <meta property="og:image" content="/assets/wide.png">
    <meta name="author" content="The Antigravity Team">
    <meta property="article:published_time" content="2026-10-13T00:00:00Z">
  </head>
  <body>
    <header class="site-header"><nav><a href="/">Products</a><a href="/pricing">Pricing</a></nav></header>
    <main>
      <article>
        <h1>Gemini 4 Argon in Google Antigravity</h1>
        <p>Since the beginning, we built Google Antigravity for an agent-first future.</p>
        <h2>Accelerating development across Google</h2>
        <p>Today, over 100K users across Alphabet rely on Argon inside our internal version.</p>
        <ul>
          <li><strong>YouTube comment optimization:</strong> helped the team cut CPU usage.</li>
          <li>Debugging the Wing drone physics simulator.</li>
        </ul>
        <blockquote>Our most honest proving ground is our engineering teams.</blockquote>
        <figure>
          <img data-src="/img/chart.png" alt="Adoption chart">
          <figcaption>Argon adoption across Alphabet.</figcaption>
        </figure>
        <p>Read <a href="/blog/next">the next post</a> and <a href="javascript:alert(1)">bad link</a>.</p>
        <script>steal(document.cookie)</script>
      </article>
    </main>
    <div class="share-buttons">Share on X</div>
    <footer>© 2026 Antigravity</footer>
  </body>
</html>`;

describe('reader extraction', () => {
  it('keeps the article and drops site chrome', () => {
    const article = extractReaderArticle(BLOG_HTML, {
      finalUrl: 'https://antigravity.google/blog/gemini-4-argon',
    });

    expect(article.title).toBe('Gemini 4 Argon in Google Antigravity');
    expect(article.siteName).toBe('Google Antigravity');
    expect(article.author).toBe('The Antigravity Team');
    expect(article.publishedAt).toContain('13 octobre 2026');
    expect(article.excerpt).toBe('Gemini 4 Argon arrives in Antigravity.');
    expect(article.leadImage).toBe('https://antigravity.google/assets/wide.png');
    expect(article.readingMinutes).toBeGreaterThanOrEqual(1);

    const text = JSON.stringify(article.blocks);
    expect(text).not.toContain('Products');
    expect(text).not.toContain('Share on X');
    expect(text).not.toContain('steal(document.cookie)');
    expect(text).not.toContain('2026 Antigravity');

    const headings = article.blocks.filter((block) => block.type === 'heading');
    expect(headings.some((block) => block.type === 'heading' && block.level === 2)).toBe(true);

    const list = article.blocks.find((block) => block.type === 'list');
    expect(list && list.type === 'list' ? list.items.length : 0).toBe(2);

    const image = article.blocks.find((block) => block.type === 'image');
    expect(image && image.type === 'image' ? image.src : '').toBe(
      'https://antigravity.google/img/chart.png'
    );
    expect(image && image.type === 'image' ? image.caption : '').toBe(
      'Argon adoption across Alphabet.'
    );

    const links = article.blocks.flatMap((block) =>
      block.type === 'paragraph' ? block.runs.filter((run) => run.href) : []
    );
    expect(links.map((run) => run.href)).toEqual(['https://antigravity.google/blog/next']);
  });

  it('falls back to <main> when the page has no article container', () => {
    const html = `<!doctype html><html><head><title>Notes — Studio</title></head>
      <body><nav>Home</nav><main><h1>A small essay</h1>
      <p>${'Un paragraphe assez long pour être retenu par la détection de contenu. '.repeat(5)}</p>
      <p>${'Un second paragraphe confirme que le parent est le bon conteneur. '.repeat(5)}</p>
      </main><footer>footer junk</footer></body></html>`;

    const article = extractReaderArticle(html, { finalUrl: 'https://studio.example/notes' });
    expect(article.source).toBe('main');
    expect(article.title).toBe('A small essay');
    expect(article.blocks.length).toBeGreaterThan(0);
    expect(JSON.stringify(article.blocks)).not.toContain('footer junk');
  });

  it('resolves relative links and refuses dangerous ones', () => {
    const html = `<html><body><article><h1>Title</h1>
      <p>${'Long enough body text for the article detector. '.repeat(10)}
      <a href="../more">more</a><a href="javascript:alert(1)">bad</a>
      <img src="photo.jpg" alt="A photo">
      </p></article></body></html>`;

    const article = extractReaderArticle(html, { finalUrl: 'https://example.com/blog/post/' });
    const paragraph = article.blocks.find((block) => block.type === 'paragraph');
    const hrefs =
      paragraph && paragraph.type === 'paragraph'
        ? paragraph.runs.map((run) => run.href).filter(Boolean)
        : [];
    expect(hrefs).toContain('https://example.com/blog/more');
    expect(hrefs.join(' ')).not.toContain('javascript:');
  });

  it('returns an empty block list when there is nothing readable', () => {
    const article = extractReaderArticle('<html><body><nav>Menu</nav></body></html>', {
      finalUrl: 'https://example.com',
      fallbackTitle: 'Fallback',
    });
    expect(article.title).toBe('Fallback');
    expect(article.blocks).toEqual([]);
  });

  it('strips a brand suffix and keeps a code block language', () => {
    const html = `<!doctype html><html><head>
      <title>Announcing Rust 1.99.1 | Rust Blog</title>
      <meta property="og:title" content="Announcing Rust 1.99.1 | Rust Blog">
      </head><body><div class="post-content">
      <h1>Announcing Rust 1.99.1</h1>
      <p>${'The Rust team has published a new point release. '.repeat(8)}</p>
      <pre><code data-lang="sh">rustup update stable</code></pre>
      <p><a href="https://example.com/download">Download the app</a></p>
      </div></body></html>`;

    const article = extractReaderArticle(html, {
      finalUrl: 'https://blog.rust-lang.org/2026/10/15/Rust-1.99.1/',
    });

    expect(article.title).toBe('Announcing Rust 1.99.1');
    const code = article.blocks.find((block) => block.type === 'code');
    expect(code && code.type === 'code' ? code.language : undefined).toBe('sh');
    expect(
      article.blocks.some(
        (block) =>
          block.type === 'paragraph' &&
          block.runs.map((run) => run.text).join('').includes('Download the app')
      )
    ).toBe(false);
  });
});
