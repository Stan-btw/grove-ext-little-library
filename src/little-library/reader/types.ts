/* ============================================================================
   Reader types — the neutral shape produced by HTML extraction and rendered
   by ReaderView. Nothing here carries raw HTML: every block is rendered with
   React text nodes, so extracted pages cannot inject markup or scripts.
   ============================================================================ */

export interface ReaderRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  /** Absolute http(s) URL. Other schemes are dropped during extraction. */
  href?: string;
}

export type ReaderBlock =
  | { type: 'heading'; level: 2 | 3 | 4; runs: ReaderRun[] }
  | { type: 'paragraph'; runs: ReaderRun[] }
  | {
      type: 'list';
      items: Array<{ depth: number; ordered: boolean; runs: ReaderRun[] }>;
    }
  | { type: 'quote'; runs: ReaderRun[] }
  | { type: 'code'; text: string; language?: string }
  | { type: 'image'; src: string; alt?: string; caption?: string }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'divider' };

export interface ReaderArticle {
  /** Final URL after redirects. */
  url: string;
  title: string;
  siteName: string;
  author?: string;
  /** Already localised for display (e.g. « 13 octobre 2026 »). */
  publishedAt?: string;
  excerpt?: string;
  /** Absolute URL of the hero image, or `undefined` when the page has none. */
  leadImage?: string;
  blocks: ReaderBlock[];
  readingMinutes: number;
  wordCount: number;
  /** Which strategy found the content; useful when debugging an extraction. */
  source: 'article' | 'main' | 'generic' | 'body';
}

export interface ReaderPageResponse {
  html: string;
  finalUrl: string;
  contentType?: string | null;
}

export interface ReaderImageResponse {
  dataUrl: string;
  contentType: string;
}
