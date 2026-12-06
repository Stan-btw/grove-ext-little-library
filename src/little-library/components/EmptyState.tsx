/* ============================================================================
   EmptyState Component — Graphite & Zinc
   ============================================================================ */

import { BookOpen, Plus, Search } from 'lucide-react';

interface EmptyStateProps {
  hasFilters?: boolean;
  onAddClick?: () => void;
}

export function EmptyState({ hasFilters = false, onAddClick }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-20 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        {hasFilters ? (
          <Search className="h-5 w-5" aria-hidden="true" />
        ) : (
          <BookOpen className="h-5 w-5" aria-hidden="true" />
        )}
      </div>
      <h2 className="mt-4 text-base font-semibold text-foreground">
        {hasFilters ? 'Aucun article trouvé' : 'Ta bibliothèque est vide'}
      </h2>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
        {hasFilters
          ? 'Essaie un autre mot-clé, un autre statut ou un autre thème.'
          : 'Enregistre une page depuis le navigateur Grove ou ajoute ton premier lien ici.'}
      </p>
      {!hasFilters && onAddClick && (
        <button
          type="button"
          onClick={onAddClick}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Ajouter un article
        </button>
      )}
    </div>
  );
}
