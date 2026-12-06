/* ============================================================================
   LittleLibraryView — Pure UI layout (Sidebar + Shelf / Reader + AI Agent)
   ============================================================================ */

import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Folder,
  Library,
  PanelLeft,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react';
import { WindowQuickSearch } from '../ui/WindowQuickSearch';
import type { QuickSearchItem } from '../ui/quickSearchModel';
import {
  AddArticleModal,
  BookGrid,
  CategoryManagerModal,
  LibraryAgentPanel,
  LibraryHeader,
  LibrarySidebar,
  LibraryToolbar,
  Toast,
} from './components';
import { guessTitleFromUrl, normalizeUrl, openInBrowser } from './helpers';
import { useArticleMetadata } from './hooks/useArticleMetadata';
import { ReaderView } from './reader/ReaderView';
import type { ReaderArticle } from './reader/types';
import type { Status } from './constants';
import type { Article, LibraryFilter, LittleLibraryViewProps } from './types';
import './styles.css';

const FILTER_TITLES: Record<LibraryFilter, string> = {
  all: 'Tous les articles',
  unread: 'À lire',
  reading: 'En cours',
  finished: 'Terminés',
  favorites: 'Favoris',
};

export function LittleLibraryView({
  articles,
  onAddArticle,
  onUpdateArticle,
  onDeleteArticle,
  onCycleStatus,
  onReplaceArticles,
  sidebarOpen = true,
  onToggleSidebar,
  agentOpen = false,
  onToggleAgent,
}: LittleLibraryViewProps) {
  const [activeFilter, setActiveFilter] = useState<LibraryFilter>('all');
  const [activeCategory, setActiveCategory] = useState('Tout');
  const [query, setQuery] = useState('');
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'status' | 'length'>('recent');
  const [showForm, setShowForm] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [draftInitial, setDraftInitial] = useState<
    { title: string; url: string; category: string; status: Status; notes?: string } | undefined
  >(undefined);
  const [message, setMessage] = useState('');
  const [readingArticle, setReadingArticle] = useState<Article | null>(null);
  const [loadedReaderArticle, setLoadedReaderArticle] = useState<ReaderArticle | null>(null);
  const [localAgentOpen, setLocalAgentOpen] = useState(agentOpen);

  const isAgentOpen = onToggleAgent ? agentOpen : localAgentOpen;
  const toggleAgent = useCallback(() => {
    if (onToggleAgent) onToggleAgent();
    else setLocalAgentOpen((v) => !v);
  }, [onToggleAgent]);

  // Automatically fetch real cover images & metadata from saved pages.
  useArticleMetadata(articles, onUpdateArticle);

  const flashMessage = useCallback((text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(''), 2500);
  }, []);

  const counts = useMemo(
    () => ({
      all: articles.length,
      unread: articles.filter((a) => a.status === 'À lire').length,
      reading: articles.filter((a) => a.status === 'En cours').length,
      finished: articles.filter((a) => a.status === 'Terminé').length,
      favorites: articles.filter((a) => Boolean(a.favorite)).length,
    }),
    [articles]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of articles) {
      if (!a.category) continue;
      map.set(a.category, (map.get(a.category) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [articles]);

  const categories = useMemo(
    () => ['Tout', ...categoryCounts.map((c) => c.name)],
    [categoryCounts]
  );

  const visibleArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = articles.filter((article) => {
      if (activeCategory !== 'Tout' && article.category !== activeCategory) return false;
      if (activeCategory === 'Tout') {
        if (activeFilter === 'unread' && article.status !== 'À lire') return false;
        if (activeFilter === 'reading' && article.status !== 'En cours') return false;
        if (activeFilter === 'finished' && article.status !== 'Terminé') return false;
        if (activeFilter === 'favorites' && !article.favorite) return false;
      }
      if (!q) return true;
      return `${article.title} ${article.category} ${article.url} ${article.notes ?? ''} ${article.siteName ?? ''}`
        .toLowerCase()
        .includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'fr');
      if (sortBy === 'status') return a.status.localeCompare(b.status, 'fr');
      if (sortBy === 'length') return (b.readingMinutes ?? 0) - (a.readingMinutes ?? 0);
      return b.createdAt - a.createdAt;
    });
  }, [articles, activeCategory, activeFilter, query, sortBy]);

  const hasFilters = activeCategory !== 'Tout' || activeFilter !== 'all' || query.trim() !== '';

  const handleAddClick = useCallback(() => {
    setEditingArticle(null);
    setDraftInitial(undefined);
    setShowForm(true);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (readingArticle) return;
      const target = e.target as HTMLElement | null;
      const inField =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (inField) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleAddClick();
      } else if (e.key === '/') {
        e.preventDefault();
        document
          .querySelector<HTMLInputElement>('input[aria-label="Rechercher dans la bibliothèque"]')
          ?.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [handleAddClick, readingArticle]);

  const handlePasteLink = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      const normalized = normalizeUrl(text.trim());
      if (!normalized) {
        flashMessage('Aucun lien valide dans le presse-papiers.');
        return;
      }
      setEditingArticle(null);
      setDraftInitial({
        title: '',
        url: normalized,
        category: activeCategory !== 'Tout' ? activeCategory : 'À classer',
        status: 'À lire',
      });
      setShowForm(true);
    } catch {
      flashMessage('Impossible de lire le presse-papiers.');
    }
  }, [activeCategory, flashMessage]);

  const handleExport = useCallback(() => {
    const blob = new Blob([JSON.stringify(articles, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bibliotheque.json';
    a.click();
    URL.revokeObjectURL(url);
    flashMessage('Bibliothèque exportée.');
  }, [articles, flashMessage]);

  const handleImport = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as Article[];
          if (Array.isArray(parsed)) {
            onReplaceArticles(parsed);
            flashMessage(`${parsed.length} article(s) importé(s).`);
          }
        } catch {
          flashMessage('Fichier invalide.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    },
    [onReplaceArticles, flashMessage]
  );

  const handleEditArticle = useCallback((article: Article) => {
    setEditingArticle(article);
    setShowForm(true);
  }, []);

  const handleToggleFavorite = useCallback(
    (id: number) => {
      const article = articles.find((a) => a.id === id);
      if (article) onUpdateArticle(id, { favorite: !article.favorite });
    },
    [articles, onUpdateArticle]
  );

  const handleRenameCategory = useCallback(
    (oldName: string, newName: string) => {
      articles
        .filter((a) => a.category === oldName)
        .forEach((a) => onUpdateArticle(a.id, { category: newName }));
      if (activeCategory === oldName) setActiveCategory(newName);
      flashMessage('Thème renommé.');
    },
    [articles, onUpdateArticle, activeCategory, flashMessage]
  );

  const handleDeleteCategory = useCallback(
    (name: string) => {
      articles
        .filter((a) => a.category === name)
        .forEach((a) => onUpdateArticle(a.id, { category: 'À classer' }));
      if (activeCategory === name) setActiveCategory('Tout');
      flashMessage('Thème supprimé.');
    },
    [articles, onUpdateArticle, activeCategory, flashMessage]
  );

  const handleModalSubmit = useCallback(
    (articleData: {
      title: string;
      url: string;
      category: string;
      status: Status;
      color: string;
      emoji: string;
      notes?: string;
      favorite?: boolean;
      progress?: number;
      readingMinutes?: number;
    }) => {
      if (editingArticle) {
        onUpdateArticle(editingArticle.id, {
          title: articleData.title,
          url: articleData.url,
          category: articleData.category.trim() || 'À classer',
          status: articleData.status,
          notes: articleData.notes,
          favorite: articleData.favorite,
          progress: articleData.progress,
          readingMinutes: articleData.readingMinutes,
        });
        flashMessage('Article mis à jour.');
      } else {
        onAddArticle(articleData);
        flashMessage('Article ajouté à la bibliothèque.');
      }
      setEditingArticle(null);
      setShowForm(false);
    },
    [editingArticle, onAddArticle, onUpdateArticle, flashMessage]
  );

  const handleReaderProgress = useCallback(
    (id: number, progress: number) => {
      const article = articles.find((a) => a.id === id);
      if (!article) return;
      const nextProgress = Math.max(article.progress ?? 0, Math.round(progress));
      const updates: Partial<Article> = {};
      if (nextProgress !== (article.progress ?? 0)) updates.progress = nextProgress;
      if (nextProgress >= 90 && article.status !== 'Terminé') updates.status = 'Terminé';
      else if (nextProgress > 3 && article.status === 'À lire') updates.status = 'En cours';
      if (Object.keys(updates).length > 0) onUpdateArticle(id, updates);
    },
    [articles, onUpdateArticle]
  );

  const handleReaderMeta = useCallback(
    (
      id: number,
      meta: {
        title?: string;
        readingMinutes?: number;
        coverImage?: string;
        excerpt?: string;
        siteName?: string;
      }
    ) => {
      const article = articles.find((a) => a.id === id);
      if (!article) return;
      const updates: Partial<Article> = {};
      if (meta.readingMinutes && meta.readingMinutes !== article.readingMinutes) {
        updates.readingMinutes = meta.readingMinutes;
      }
      if (meta.coverImage && meta.coverImage !== article.coverImage) {
        updates.coverImage = meta.coverImage;
        updates.coverFetchedAt = Date.now();
      }
      if (meta.excerpt && !article.excerpt) updates.excerpt = meta.excerpt;
      if (meta.siteName && !article.siteName) updates.siteName = meta.siteName;
      if (
        meta.title &&
        meta.title !== article.title &&
        guessTitleFromUrl(article.url) === article.title
      ) {
        updates.title = meta.title;
      }
      if (article.status === 'À lire') updates.status = 'En cours';
      if (Object.keys(updates).length > 0) onUpdateArticle(id, updates);
    },
    [articles, onUpdateArticle]
  );

  const liveReadingArticle = readingArticle
    ? (articles.find((a) => a.id === readingArticle.id) ?? readingArticle)
    : null;

  const headingTitle = activeCategory !== 'Tout' ? activeCategory : FILTER_TITLES[activeFilter];
  const headingSubtitle = `${visibleArticles.length} article${visibleArticles.length > 1 ? 's' : ''}`;

  const quickSearchItems = useMemo<QuickSearchItem[]>(() => {
    const collectionItems: QuickSearchItem[] = [
      {
        id: 'lib-col-all',
        label: 'Tous les articles',
        badge: counts.all,
        group: 'Collections',
        icon: <Library className="h-3.5 w-3.5" />,
        onSelect: () => {
          setReadingArticle(null);
          setActiveCategory('Tout');
          setActiveFilter('all');
        },
      },
      {
        id: 'lib-col-unread',
        label: 'À lire',
        badge: counts.unread,
        group: 'Collections',
        icon: <BookMarked className="h-3.5 w-3.5" />,
        onSelect: () => {
          setReadingArticle(null);
          setActiveCategory('Tout');
          setActiveFilter('unread');
        },
      },
      {
        id: 'lib-col-reading',
        label: 'En cours',
        badge: counts.reading,
        group: 'Collections',
        icon: <BookOpen className="h-3.5 w-3.5" />,
        onSelect: () => {
          setReadingArticle(null);
          setActiveCategory('Tout');
          setActiveFilter('reading');
        },
      },
      {
        id: 'lib-col-finished',
        label: 'Terminés',
        badge: counts.finished,
        group: 'Collections',
        icon: <CheckCircle2 className="h-3.5 w-3.5" />,
        onSelect: () => {
          setReadingArticle(null);
          setActiveCategory('Tout');
          setActiveFilter('finished');
        },
      },
      {
        id: 'lib-col-favorites',
        label: 'Favoris',
        badge: counts.favorites,
        group: 'Collections',
        icon: <Star className="h-3.5 w-3.5" />,
        onSelect: () => {
          setReadingArticle(null);
          setActiveCategory('Tout');
          setActiveFilter('favorites');
        },
      },
    ];

    const categoryItems: QuickSearchItem[] = categoryCounts.map((cat) => ({
      id: `lib-cat-${cat.name}`,
      label: cat.name,
      badge: cat.count,
      group: 'Thèmes',
      icon: <Folder className="h-3.5 w-3.5" />,
      onSelect: () => {
        setReadingArticle(null);
        setActiveFilter('all');
        setActiveCategory(cat.name);
      },
    }));

    const actionItems: QuickSearchItem[] = [
      {
        id: 'lib-act-add',
        label: 'Ajouter un article',
        shortcut: 'N',
        group: 'Actions',
        icon: <Plus className="h-3.5 w-3.5" />,
        onSelect: handleAddClick,
      },
      {
        id: 'lib-act-paste',
        label: 'Coller un lien depuis le presse-papiers',
        group: 'Actions',
        icon: <ClipboardPaste className="h-3.5 w-3.5" />,
        onSelect: () => void handlePasteLink(),
      },
      {
        id: 'lib-act-agent',
        label: isAgentOpen ? "Masquer l'assistant IA" : "Ouvrir l'assistant IA",
        group: 'Actions',
        icon: <Sparkles className="h-3.5 w-3.5" />,
        onSelect: toggleAgent,
      },
    ];

    if (onToggleSidebar) {
      actionItems.push({
        id: 'lib-act-sidebar',
        label: sidebarOpen ? 'Masquer la barre latérale' : 'Afficher la barre latérale',
        shortcut: '⌘B',
        group: 'Actions',
        icon: <PanelLeft className="h-3.5 w-3.5" />,
        onSelect: onToggleSidebar,
      });
    }

    const articleItems: QuickSearchItem[] = articles.map((article) => ({
      id: `lib-art-${article.id}`,
      label: article.title,
      subtitle: article.siteName || article.category,
      keywords: [article.url, article.category, article.notes ?? ''],
      badge: article.readingMinutes ? `${article.readingMinutes}m` : article.status,
      group: 'Articles',
      icon: <FileText className="h-3.5 w-3.5" />,
      onSelect: () => setReadingArticle(article),
    }));

    return [...actionItems, ...collectionItems, ...categoryItems, ...articleItems];
  }, [
    articles,
    categoryCounts,
    counts,
    handleAddClick,
    handlePasteLink,
    isAgentOpen,
    onToggleSidebar,
    sidebarOpen,
    toggleAgent,
  ]);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {sidebarOpen && (
        <LibrarySidebar
          activeFilter={activeFilter}
          activeCategory={activeCategory}
          onSelectFilter={(f) => {
            setReadingArticle(null);
            setActiveFilter(f);
          }}
          onSelectCategory={(c) => {
            setReadingArticle(null);
            setActiveCategory(c);
          }}
          counts={counts}
          categories={categoryCounts}
          articles={articles}
          onSelectArticle={setReadingArticle}
          query={query}
          onQueryChange={setQuery}
          onOpenQuickSearch={() => setQuickSearchOpen(true)}
          agentOpen={isAgentOpen}
          onToggleAgent={toggleAgent}
          onManageCategories={() => setShowCategoryManager(true)}
          onPasteLink={handlePasteLink}
          onExport={handleExport}
          onImport={handleImport}
        />
      )}

      {/* Main inset sheet */}
      <div
        className={`grove-window-sheet mb-2 mr-2 flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[12px] bg-background ${
          sidebarOpen ? 'ml-0' : 'ml-2'
        }`}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {liveReadingArticle ? (
            <ReaderView
              article={liveReadingArticle}
              isFavorite={!!liveReadingArticle.favorite}
              isFinished={liveReadingArticle.status === 'Terminé'}
              onBack={() => {
                setReadingArticle(null);
                setLoadedReaderArticle(null);
              }}
              onOpenExternal={openInBrowser}
              onProgress={(progress) => handleReaderProgress(liveReadingArticle.id, progress)}
              onMeta={(meta) => handleReaderMeta(liveReadingArticle.id, meta)}
              onArticleLoaded={setLoadedReaderArticle}
              onToggleFavorite={() => handleToggleFavorite(liveReadingArticle.id)}
              onMarkRead={() =>
                onUpdateArticle(liveReadingArticle.id, { status: 'Terminé', progress: 100 })
              }
            />
          ) : (
            <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-5 sm:px-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <LibraryHeader title={headingTitle} subtitle={headingSubtitle} />
                <LibraryToolbar
                  query={query}
                  onQueryChange={setQuery}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  onAddClick={handleAddClick}
                />
              </div>

              <BookGrid
                articles={visibleArticles}
                onRead={setReadingArticle}
                onCycleStatus={onCycleStatus}
                onEdit={handleEditArticle}
                onDelete={onDeleteArticle}
                onToggleFavorite={handleToggleFavorite}
                onAddClick={handleAddClick}
                hasFilters={hasFilters}
              />
            </main>
          )}
        </div>

        {isAgentOpen && (
          <LibraryAgentPanel
            articles={articles}
            readingArticle={liveReadingArticle}
            loadedReaderArticle={loadedReaderArticle}
            onClose={toggleAgent}
          />
        )}
      </div>

      <Toast message={message} />

      <CategoryManagerModal
        isOpen={showCategoryManager}
        categories={categories}
        onClose={() => setShowCategoryManager(false)}
        onRename={handleRenameCategory}
        onDelete={handleDeleteCategory}
      />

      <AddArticleModal
        isOpen={showForm}
        mode={editingArticle ? 'edit' : 'add'}
        initialValues={
          editingArticle
            ? {
                title: editingArticle.title,
                url: editingArticle.url,
                category: editingArticle.category,
                status: editingArticle.status,
                notes: editingArticle.notes,
                favorite: editingArticle.favorite,
                progress: editingArticle.progress,
                readingMinutes: editingArticle.readingMinutes,
              }
            : draftInitial
        }
        onClose={() => {
          setShowForm(false);
          setEditingArticle(null);
        }}
        onSubmit={handleModalSubmit}
        articlesCount={articles.length}
      />

      <WindowQuickSearch
        items={quickSearchItems}
        open={quickSearchOpen}
        onOpenChange={setQuickSearchOpen}
        placeholder="Rechercher un article, thème ou collection…"
        footerLabel="Bibliothèque · ⌘K"
      />
    </div>
  );
}
