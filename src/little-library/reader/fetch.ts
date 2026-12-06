/* ============================================================================
   Reader fetching — bridges the Rust fetcher, extraction and image inlining.

   The Rust side exists because a webview cannot read cross-origin HTML and its
   CSP rejects remote images. In a plain browser dev session we fall back to
   `fetch`, which only works for CORS-friendly sites; the error state explains
   that instead of failing silently.
   ============================================================================ */

import { extractReaderArticle } from './extract';
import type { ReaderArticle, ReaderImageResponse, ReaderPageResponse } from './types';

interface ReaderBridge {
  fetchPage?: (url: string) => Promise<ReaderPageResponse>;
  fetchImage?: (url: string) => Promise<ReaderImageResponse>;
}

function bridge(): ReaderBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as Window & { grove?: { littleLibrary?: ReaderBridge } }).grove?.littleLibrary;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Erreur inconnue pendant la lecture.';
}

async function requestPage(url: string): Promise<ReaderPageResponse> {
  const api = bridge();
  if (api?.fetchPage) return api.fetchPage(url);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Le site a répondu « ${response.status} ».`);
  }
  return {
    html: await response.text(),
    finalUrl: response.url || url,
    contentType: response.headers.get('content-type'),
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error("Impossible de convertir l'image."));
    reader.readAsDataURL(blob);
  });
}

/**
 * In-flight image requests, keyed by URL. Two cards/blocks showing the same
 * picture (and React StrictMode's double effect in dev) share one download.
 */
const pendingImages = new Map<string, Promise<string>>();

/**
 * Bounded in-memory cache of resolved data URLs so switching filters or
 * scrolling cards does not re-download covers over and over.
 */
const IMAGE_CACHE_LIMIT = 80;
const imageCache = new Map<string, string>();

function rememberImage(url: string, dataUrl: string): void {
  if (imageCache.has(url)) {
    imageCache.delete(url);
  } else if (imageCache.size >= IMAGE_CACHE_LIMIT) {
    const oldest = imageCache.keys().next().value;
    if (oldest !== undefined) imageCache.delete(oldest);
  }
  imageCache.set(url, dataUrl);
}

async function requestImage(url: string): Promise<string> {
  const api = bridge();
  if (api?.fetchImage) {
    const image = await api.fetchImage(url);
    return image.dataUrl;
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Image indisponible (${response.status}).`);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new Error("Ce fichier n'est pas une image.");
  return blobToDataUrl(blob);
}

export function getCachedReaderImage(url: string | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  return imageCache.get(url) ?? null;
}

export function loadReaderImage(url: string): Promise<string> {
  if (url.startsWith('data:')) return Promise.resolve(url);
  const cached = imageCache.get(url);
  if (cached) return Promise.resolve(cached);

  const existing = pendingImages.get(url);
  if (existing) return existing;

  const task = requestImage(url)
    .then((dataUrl) => {
      rememberImage(url, dataUrl);
      return dataUrl;
    })
    .finally(() => {
      pendingImages.delete(url);
    });
  pendingImages.set(url, task);
  return task;
}

export interface ArticlePreviewMeta {
  title?: string;
  coverImage?: string;
  excerpt?: string;
  siteName?: string;
  readingMinutes?: number;
}

/**
 * Lightweight page metadata & cover image extractor for library cards.
 * Unlike `fetchReaderArticle`, this still succeeds even if a JS-heavy page
 * yields no prose blocks, as long as OpenGraph / meta tags or a lead image exist.
 */
export async function fetchArticlePreview(
  url: string,
  fallbackTitle?: string
): Promise<ArticlePreviewMeta> {
  const page = await requestPage(url);
  if (!page.html || page.html.trim().length < 40) {
    return {};
  }

  const extracted = extractReaderArticle(page.html, {
    finalUrl: page.finalUrl || url,
    fallbackTitle,
  });

  return {
    title: extracted.title || undefined,
    coverImage: extracted.leadImage || undefined,
    excerpt: extracted.excerpt || undefined,
    siteName: extracted.siteName || undefined,
    readingMinutes: extracted.wordCount > 40 ? extracted.readingMinutes : undefined,
  };
}

/**
 * Downloads and extracts an article. Throws a French, user-facing message when
 * the page cannot be read (network, bot protection, no recognisable content).
 */
export async function fetchReaderArticle(
  url: string,
  fallbackTitle?: string
): Promise<ReaderArticle> {
  let page: ReaderPageResponse;
  try {
    page = await requestPage(url);
  } catch (error) {
    throw new Error(errorMessage(error));
  }

  if (!page.html || page.html.trim().length < 80) {
    throw new Error("La page reçue ne contient pas assez de texte pour être lue ici.");
  }

  const extracted = extractReaderArticle(page.html, {
    finalUrl: page.finalUrl || url,
    fallbackTitle,
  });

  if (extracted.blocks.length === 0) {
    throw new Error(
      "Aucun contenu lisible n'a été trouvé. Certains sites construisent leur page en JavaScript ou réservent le texte aux abonnés."
    );
  }

  return extracted;
}
