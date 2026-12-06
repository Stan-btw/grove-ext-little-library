/* ============================================================================
   useArticleMetadata — Background cover image & metadata enrichment for cards
   ============================================================================ */

import { useEffect, useRef } from 'react';
import type { Article } from '../types';
import { guessTitleFromUrl } from '../helpers';
import { fetchArticlePreview } from '../reader/fetch';

const MAX_CONCURRENT = 2;

/**
 * Automatically fetches the real page cover image (`og:image`, `twitter:image`,
 * or first article image), site name, excerpt, and title for saved articles
 * that haven't been enriched yet.
 */
export function useArticleMetadata(
  articles: Article[],
  onUpdateArticle: (id: number, updates: Partial<Article>) => void
): void {
  const attemptedRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef<number>(0);
  const updateRef = useRef(onUpdateArticle);
  updateRef.current = onUpdateArticle;

  useEffect(() => {
    let cancelled = false;

    const pending = articles.filter(
      (a) =>
        !a.coverImage &&
        !a.coverFetchedAt &&
        /^https?:\/\//i.test(a.url) &&
        !attemptedRef.current.has(a.url)
    );

    if (pending.length === 0) return;

    const queue = [...pending];

    const runNext = () => {
      if (cancelled) return;
      while (inFlightRef.current < MAX_CONCURRENT && queue.length > 0) {
        const article = queue.shift();
        if (!article) break;
        if (attemptedRef.current.has(article.url)) continue;

        attemptedRef.current.add(article.url);
        inFlightRef.current += 1;

        fetchArticlePreview(article.url, article.title)
          .then((meta) => {
            if (cancelled) return;
            const updates: Partial<Article> = {
              coverFetchedAt: Date.now(),
            };
            if (meta.coverImage) updates.coverImage = meta.coverImage;
            if (meta.excerpt && !article.excerpt) updates.excerpt = meta.excerpt;
            if (meta.siteName && !article.siteName) updates.siteName = meta.siteName;
            if (meta.readingMinutes && (!article.readingMinutes || article.readingMinutes === 5)) {
              updates.readingMinutes = meta.readingMinutes;
            }
            if (
              meta.title &&
              meta.title !== article.title &&
              guessTitleFromUrl(article.url) === article.title
            ) {
              updates.title = meta.title;
            }
            updateRef.current(article.id, updates);
          })
          .catch(() => {
            if (cancelled) return;
            updateRef.current(article.id, { coverFetchedAt: Date.now() });
          })
          .finally(() => {
            inFlightRef.current = Math.max(0, inFlightRef.current - 1);
            runNext();
          });
      }
    };

    runNext();

    return () => {
      cancelled = true;
    };
  }, [articles]);
}
