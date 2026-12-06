/* ============================================================================
   LibrarySidebar — Collapsible translucent sidebar for Little Library
   ============================================================================ */

import { useState, type ChangeEvent } from 'react';
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileText,
  Folder,
  Library,
  Settings2,
  Sparkles,
  Star,
  Upload,
} from 'lucide-react';
import { SidebarSearchInput } from '../../ui/SidebarSearchInput';
import type { Article, LibraryFilter } from '../types';

interface CategoryCount {
  name: string;
  count: number;
}

interface LibrarySidebarProps {
  activeFilter: LibraryFilter;
  activeCategory: string;
  onSelectFilter: (filter: LibraryFilter) => void;
  onSelectCategory: (category: string) => void;
  counts: {
    all: number;
    unread: number;
    reading: number;
    finished: number;
    favorites: number;
  };
  categories: CategoryCount[];
  articles?: Article[];
  onSelectArticle?: (article: Article) => void;
  query?: string;
  onQueryChange?: (value: string) => void;
  onOpenQuickSearch?: () => void;
  agentOpen: boolean;
  onToggleAgent: () => void;
  onManageCategories: () => void;
  onPasteLink: () => void;
  onExport: () => void;
  onImport: (e: ChangeEvent<HTMLInputElement>) => void;
}

export function LibrarySidebar({
  activeFilter,
  activeCategory,
  onSelectFilter,
  onSelectCategory,
  counts,
  categories,
  articles = [],
  onSelectArticle,
  query: controlledQuery,
  onQueryChange,
  onOpenQuickSearch,
  agentOpen,
  onToggleAgent,
  onManageCategories,
  onPasteLink,
  onExport,
  onImport,
}: LibrarySidebarProps) {
  const [localQuery, setLocalQuery] = useState('');
  const searchValue = controlledQuery ?? localQuery;
  const setSearchValue = onQueryChange ?? setLocalQuery;
  const normalizedQuery = searchValue.trim().toLowerCase();

  const navItems: Array<{
    id: LibraryFilter;
    label: string;
    count: number;
    icon: typeof Library;
  }> = [
    { id: 'all', label: 'Tous les articles', count: counts.all, icon: Library },
    { id: 'unread', label: 'À lire', count: counts.unread, icon: BookMarked },
    { id: 'reading', label: 'En cours', count: counts.reading, icon: BookOpen },
    { id: 'finished', label: 'Terminés', count: counts.finished, icon: CheckCircle2 },
    { id: 'favorites', label: 'Favoris', count: counts.favorites, icon: Star },
  ];

  const visibleNavItems = normalizedQuery
    ? navItems.filter((item) => item.label.toLowerCase().includes(normalizedQuery))
    : navItems;

  const visibleCategories = normalizedQuery
    ? categories.filter((cat) => cat.name.toLowerCase().includes(normalizedQuery))
    : categories;

  const matchingArticles = normalizedQuery
    ? articles
        .filter((article) =>
          `${article.title} ${article.category} ${article.siteName ?? ''} ${article.url}`
            .toLowerCase()
            .includes(normalizedQuery)
        )
        .slice(0, 8)
    : [];

  const isCollectionActive = (id: LibraryFilter) =>
    activeCategory === 'Tout' && activeFilter === id;

  return (
    <aside
      aria-label="Navigation de la bibliothèque"
      className="flex h-full w-[224px] shrink-0 flex-col justify-between overflow-y-auto px-2.5 pb-3 pt-1 select-none"
    >
      <div className="flex flex-col gap-4">
        <SidebarSearchInput
          value={searchValue}
          onChange={setSearchValue}
          placeholder="Rechercher…"
          ariaLabel="Rechercher dans la bibliothèque"
          onOpenQuickSearch={onOpenQuickSearch}
        />

        {normalizedQuery && matchingArticles.length > 0 && onSelectArticle && (
          <section>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground/80">
              Articles ({matchingArticles.length})
            </div>
            <div className="flex flex-col gap-0.5">
              {matchingArticles.map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => onSelectArticle(article)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="truncate">{article.title}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Collections */}
        {visibleNavItems.length > 0 && (
          <section>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground/80">
              Bibliothèque
            </div>
            <nav className="flex flex-col gap-0.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = isCollectionActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectCategory('Tout');
                      onSelectFilter(item.id);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-foreground/10 font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="ml-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </section>
        )}

        {/* Themes / Categories */}
        {(!normalizedQuery || visibleCategories.length > 0) && (
          <section>
            <div className="mb-1.5 flex items-center justify-between px-2.5">
              <span className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground/80">
                Thèmes
              </span>
              {categories.length > 0 && (
                <button
                  type="button"
                  onClick={onManageCategories}
                  title="Gérer les thèmes"
                  aria-label="Gérer les thèmes"
                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground cursor-pointer"
                >
                  <Settings2 className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {visibleCategories.length === 0 ? (
              <p className="px-2.5 py-1 text-xs text-muted-foreground/70">
                Aucun thème pour le moment
              </p>
            ) : (
              <nav className="flex flex-col gap-0.5">
                {visibleCategories.map((cat) => {
                  const active = activeCategory === cat.name;
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => {
                        onSelectFilter('all');
                        onSelectCategory(active ? 'Tout' : cat.name);
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-foreground/10 font-medium text-foreground'
                          : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Folder className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <span className="ml-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </nav>
            )}
          </section>
        )}
      </div>

      {/* Bottom utilities & AI Agent toggle */}
      <div className="mt-6 flex flex-col gap-1 border-t border-border/60 pt-3">
        <button
          type="button"
          onClick={onToggleAgent}
          aria-pressed={agentOpen}
          className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
            agentOpen
              ? 'bg-primary text-primary-foreground'
              : 'bg-foreground/5 text-foreground hover:bg-foreground/10'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Assistant IA</span>
        </button>

        <button
          type="button"
          onClick={onPasteLink}
          className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground cursor-pointer"
        >
          <ClipboardPaste className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Coller un lien</span>
        </button>

        <div className="flex items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={onExport}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground cursor-pointer"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>Exporter</span>
          </button>
          <label className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground cursor-pointer">
            <Upload className="h-3 w-3" aria-hidden="true" />
            <span>Importer</span>
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={onImport}
            />
          </label>
        </div>
      </div>
    </aside>
  );
}
