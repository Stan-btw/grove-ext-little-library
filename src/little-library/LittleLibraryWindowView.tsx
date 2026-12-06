/* ============================================================================
   LittleLibraryWindowView — Window container with storage & live AI sync
   ============================================================================ */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { WindowFrame } from '@grove/ui';
import { LittleLibraryView } from './LittleLibraryView';
import {
  LIBRARY_UPDATED_EVENT,
  loadInitialArticles,
  nextArticleId,
  readArticles,
  writeArticles,
} from './storage';
import { STORAGE_KEY } from './constants';
import { cycleStatus } from './status-logic';
import type { Article } from './types';

export function LittleLibraryWindowView() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [agentOpen, setAgentOpen] = useState(false);
  const skipNextWriteRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Initial load + cross-window & same-window (AI tools) live sync
  useEffect(() => {
    let mounted = true;

    const savedArticles = loadInitialArticles();
    if (mounted) {
      skipNextWriteRef.current = true;
      setArticles(savedArticles);
      setLoading(false);
    }

    const syncFromStorage = () => {
      const latest = readArticles();
      setArticles((current) => {
        if (JSON.stringify(current) === JSON.stringify(latest)) return current;
        skipNextWriteRef.current = true;
        return latest;
      });
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) syncFromStorage();
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', syncFromStorage);
    window.addEventListener(LIBRARY_UPDATED_EVENT, syncFromStorage);

    return () => {
      mounted = false;
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', syncFromStorage);
      window.removeEventListener(LIBRARY_UPDATED_EVENT, syncFromStorage);
    };
  }, []);

  // Persist changes made from the UI
  useEffect(() => {
    if (loading) return;
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      writeArticles(articles);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [articles, loading]);

  const handleAddArticle = useCallback(
    (article: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = Date.now();
      setArticles((current) => {
        const newArticle: Article = {
          ...article,
          id: nextArticleId(current),
          createdAt: now,
          updatedAt: now,
        };
        return [newArticle, ...current];
      });
    },
    []
  );

  const handleUpdateArticle = useCallback((id: number, updates: Partial<Article>) => {
    setArticles((current) =>
      current.map((a) => (a.id === id ? { ...a, ...updates, updatedAt: Date.now() } : a))
    );
  }, []);

  const handleDeleteArticle = useCallback((id: number) => {
    setArticles((current) => current.filter((a) => a.id !== id));
  }, []);

  const handleReplaceArticles = useCallback((next: Article[]) => {
    setArticles(next);
  }, []);

  const handleCycleStatus = useCallback((id: number) => {
    setArticles((current) => cycleStatus(current, id));
  }, []);

  const headerActions = (
    <button
      type="button"
      onClick={() => setAgentOpen((v) => !v)}
      title={agentOpen ? "Masquer l'assistant IA" : "Ouvrir l'assistant IA"}
      aria-label={agentOpen ? "Masquer l'assistant IA" : "Ouvrir l'assistant IA"}
      data-active={agentOpen ? 'true' : undefined}
      className={`grove-chrome-btn inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2 text-xs font-medium transition-colors cursor-pointer ${
        agentOpen ? 'bg-foreground/10 text-foreground' : 'text-foreground/65 hover:text-foreground'
      }`}
    >
      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">Assistant</span>
    </button>
  );

  return (
    <WindowFrame
      title="Bibliothèque"
      animated
      insetContent={false}
      sidebarOpen={sidebarOpen}
      onToggleSidebar={() => setSidebarOpen((v) => !v)}
      headerActions={headerActions}
    >
      {loading ? (
        <main className="flex min-h-[60vh] flex-1 items-center justify-center text-xs text-muted-foreground">
          Chargement de la bibliothèque…
        </main>
      ) : (
        <LittleLibraryView
          articles={articles}
          onAddArticle={handleAddArticle}
          onUpdateArticle={handleUpdateArticle}
          onDeleteArticle={handleDeleteArticle}
          onCycleStatus={handleCycleStatus}
          onReplaceArticles={handleReplaceArticles}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          agentOpen={agentOpen}
          onToggleAgent={() => setAgentOpen((v) => !v)}
        />
      )}
    </WindowFrame>
  );
}
