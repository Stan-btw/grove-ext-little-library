/* ============================================================================
   Storage helpers (localStorage + same-window live sync)
   ============================================================================ */

import type { Article } from './types';
import { COLORS, EMOJIS, STORAGE_KEY } from './constants';
import type { Status } from './constants';
import { guessTitleFromUrl, normalizeUrl } from './helpers';

export const LIBRARY_UPDATED_EVENT = 'grove:little-library:updated';

function notifyLibraryUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LIBRARY_UPDATED_EVENT));
  }
}

function readArticles(): Article[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? (parsed as Article[]) : [];
  } catch {
    return [];
  }
}

function writeArticles(articles: Article[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(articles));
    notifyLibraryUpdated();
  } catch (e) {
    console.warn('[little-library] Failed to save articles:', e);
  }
}

/**
 * Loads saved articles from localStorage. Returns an empty list on first run
 * (no demo/fake data is seeded).
 */
function loadInitialArticles(): Article[] {
  return readArticles();
}

function nextArticleId(articles: Article[]): number {
  return articles.reduce((max, article) => (article.id > max ? article.id : max), 0) + 1;
}

/** Whether `url` is already saved, so the browser can show an active button. */
function isArticleInLibrary(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  return readArticles().some((article) => article.url === url);
}

export type AddArticleToLibraryResult =
  | { status: 'added'; article: Article }
  | { status: 'exists'; article: Article }
  | { status: 'invalid' };

/**
 * Saves a web page to the library, shared by the browser toolbar/context menus
 * and the AI agent tools.
 */
function addArticleToLibrary(input: {
  url: string;
  title?: string;
  category?: string;
  status?: Status;
  notes?: string;
  favorite?: boolean;
  progress?: number;
  readingMinutes?: number;
  coverImage?: string;
  excerpt?: string;
  siteName?: string;
}): AddArticleToLibraryResult {
  const raw = input.url.trim();
  if (!/^https?:\/\//i.test(raw)) return { status: 'invalid' };
  const url = normalizeUrl(raw);
  if (!url) return { status: 'invalid' };

  const articles = readArticles();
  const existing = articles.find((article) => article.url === url);
  if (existing) return { status: 'exists', article: existing };

  const now = Date.now();
  const article: Article = {
    id: nextArticleId(articles),
    title: input.title?.trim() || guessTitleFromUrl(url),
    url,
    category: input.category?.trim() || 'À classer',
    status: input.status ?? 'À lire',
    color: COLORS[articles.length % COLORS.length],
    emoji: EMOJIS[articles.length % EMOJIS.length],
    notes: input.notes?.trim() || undefined,
    favorite: input.favorite ?? false,
    progress: input.progress ?? 0,
    readingMinutes: input.readingMinutes ?? 5,
    coverImage: input.coverImage,
    excerpt: input.excerpt,
    siteName: input.siteName,
    createdAt: now,
    updatedAt: now,
  };

  writeArticles([article, ...articles]);
  return { status: 'added', article };
}

function updateArticleInLibrary(
  id: number,
  updates: Partial<Article>
): Article | null {
  const articles = readArticles();
  const idx = articles.findIndex((article) => article.id === id);
  if (idx === -1) return null;
  const updated: Article = {
    ...articles[idx],
    ...updates,
    id: articles[idx].id,
    updatedAt: Date.now(),
  };
  articles[idx] = updated;
  writeArticles(articles);
  return updated;
}

function deleteArticleFromLibrary(id: number): boolean {
  const articles = readArticles();
  const filtered = articles.filter((article) => article.id !== id);
  if (filtered.length === articles.length) return false;
  writeArticles(filtered);
  return true;
}

export {
  addArticleToLibrary,
  deleteArticleFromLibrary,
  isArticleInLibrary,
  loadInitialArticles,
  nextArticleId,
  readArticles,
  updateArticleInLibrary,
  writeArticles,
};
