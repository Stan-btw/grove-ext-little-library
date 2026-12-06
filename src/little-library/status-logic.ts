/* ============================================================================
   Status cycle logic
   ============================================================================ */

import type { Article } from './types';
import { STATUSES } from './constants';

export function cycleStatus(articles: Article[], id: number): Article[] {
  return articles.map((article) => {
    if (article.id !== id) return article;
    const nextIndex = (STATUSES.indexOf(article.status) + 1) % STATUSES.length;
    return { ...article, status: STATUSES[nextIndex], updatedAt: Date.now() };
  });
}