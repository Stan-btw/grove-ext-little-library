/* ============================================================================
   LibraryToolbar — Search, sort & primary add action (Graphite & Zinc)
   ============================================================================ */

import type { ChangeEvent } from 'react';
import { Plus, Search, X } from 'lucide-react';

interface LibraryToolbarProps {
  query: string;
  onQueryChange: (query: string) => void;
  sortBy: 'recent' | 'title' | 'status' | 'length';
  onSortChange: (sort: 'recent' | 'title' | 'status' | 'length') => void;
  onAddClick: () => void;
}

export function LibraryToolbar({
  query,
  onQueryChange,
  sortBy,
  onSortChange,
  onAddClick,
}: LibraryToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative flex flex-1 items-center sm:w-56 sm:flex-initial">
        <Search
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onQueryChange(e.target.value)}
          placeholder="Rechercher… (/)"
          aria-label="Rechercher dans la bibliothèque"
          className="h-8 w-full rounded-lg bg-muted pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground/25"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Effacer la recherche"
            className="absolute right-1.5 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </label>

      <select
        value={sortBy}
        onChange={(e) =>
          onSortChange(e.target.value as 'recent' | 'title' | 'status' | 'length')
        }
        aria-label="Trier les articles"
        className="h-8 rounded-lg bg-muted px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/25 cursor-pointer"
      >
        <option value="recent">Récents</option>
        <option value="title">Titre</option>
        <option value="status">Statut</option>
        <option value="length">Durée</option>
      </select>

      <button
        type="button"
        onClick={onAddClick}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Ajouter</span>
      </button>
    </div>
  );
}
