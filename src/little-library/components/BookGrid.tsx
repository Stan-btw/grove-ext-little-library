/* ============================================================================
   BookGrid Component
   ============================================================================ */

import { BookCard } from './BookCard';
import { EmptyState } from './EmptyState';
import type { Article } from '../types';

interface BookGridProps {
  articles: Article[];
  onRead: (article: Article) => void;
  onCycleStatus: (id: number) => void;
  onEdit: (article: Article) => void;
  onDelete: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onAddClick?: () => void;
  hasFilters: boolean;
}

export function BookGrid({
  articles,
  onRead,
  onCycleStatus,
  onEdit,
  onDelete,
  onToggleFavorite,
  onAddClick,
  hasFilters,
}: BookGridProps) {
  if (articles.length === 0) {
    return <EmptyState hasFilters={hasFilters} onAddClick={onAddClick} />;
  }

  return (
    <div className="grid grid-cols-1 gap-4 pb-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {articles.map((article) => (
        <BookCard
          key={article.id}
          article={article}
          onRead={onRead}
          onCycleStatus={onCycleStatus}
          onEdit={onEdit}
          onDelete={onDelete}
          onToggleFavorite={onToggleFavorite}
        />
      ))}
    </div>
  );
}
