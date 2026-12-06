/* ============================================================================
   AddArticleModal — Graphite & Zinc
   ============================================================================ */

import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
import { X } from 'lucide-react';
import { normalizeUrl, guessTitleFromUrl } from '../helpers';
import type { Status } from '../constants';
import { COLORS, EMOJIS, STATUSES } from '../constants';

interface AddArticleModalProps {
  isOpen: boolean;
  mode?: 'add' | 'edit';
  initialValues?: {
    title: string;
    url: string;
    category: string;
    status: Status;
    notes?: string;
    favorite?: boolean;
    progress?: number;
    readingMinutes?: number;
  };
  onClose: () => void;
  onSubmit: (article: {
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
  }) => void;
  articlesCount: number;
}

export function AddArticleModal({
  isOpen,
  mode = 'add',
  initialValues,
  onClose,
  onSubmit,
  articlesCount,
}: AddArticleModalProps) {
  const urlInputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialValues?.url ?? '');
  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [category, setCategory] = useState(initialValues?.category ?? 'À classer');
  const [status, setStatus] = useState<Status>(initialValues?.status ?? 'À lire');
  const [notes, setNotes] = useState(initialValues?.notes ?? '');
  const [favorite, setFavorite] = useState<boolean>(initialValues?.favorite ?? false);
  const [progress, setProgress] = useState<number>(initialValues?.progress ?? 0);
  const [readingMinutes, setReadingMinutes] = useState<number>(initialValues?.readingMinutes ?? 5);

  useEffect(() => {
    if (isOpen) {
      setUrl(initialValues?.url ?? '');
      setTitle(initialValues?.title ?? '');
      setCategory(initialValues?.category ?? 'À classer');
      setStatus(initialValues?.status ?? 'À lire');
      setNotes(initialValues?.notes ?? '');
      setFavorite(initialValues?.favorite ?? false);
      setProgress(initialValues?.progress ?? 0);
      setReadingMinutes(initialValues?.readingMinutes ?? 5);
      urlInputRef.current?.focus();
    }
  }, [isOpen, initialValues]);

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) return;
    const normalized = normalizeUrl(trimmedUrl);
    if (!normalized) return;

    onSubmit({
      title: title.trim() || guessTitleFromUrl(normalized),
      url: normalized,
      category: category.trim() || 'À classer',
      status,
      color: COLORS[articlesCount % COLORS.length],
      emoji: EMOJIS[articlesCount % EMOJIS.length],
      notes: notes.trim() || undefined,
      favorite,
      progress,
      readingMinutes,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title-heading"
    >
      <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-card p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <h2
          id="modal-title-heading"
          className="text-lg font-semibold tracking-tight text-foreground"
        >
          {mode === 'edit' ? 'Modifier cet article' : 'Ajouter un article'}
        </h2>
        <p className="mt-0.5 mb-5 text-xs text-muted-foreground">
          {mode === 'edit'
            ? 'Mets à jour les informations de ta lecture.'
            : "L'image et les métadonnées seront récupérées automatiquement."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label htmlFor="modal-url-input" className="block text-xs font-medium text-foreground">
              Lien de l&apos;article
            </label>
            <input
              ref={urlInputRef}
              id="modal-url-input"
              type="url"
              autoComplete="url"
              placeholder="https://exemple.com/article"
              value={url}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setUrl(e.target.value)}
              required
              className="h-9 w-full rounded-lg bg-muted px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground/30"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="modal-title-input" className="block text-xs font-medium text-foreground">
              Titre <span className="font-normal text-muted-foreground">(facultatif)</span>
            </label>
            <input
              id="modal-title-input"
              type="text"
              placeholder="Récupéré automatiquement depuis la page"
              value={title}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
              className="h-9 w-full rounded-lg bg-muted px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground/30"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="modal-category-input" className="block text-xs font-medium text-foreground">
                Thème
              </label>
              <input
                id="modal-category-input"
                type="text"
                placeholder="Ex. Design, Tech…"
                value={category}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setCategory(e.target.value)}
                required
                className="h-9 w-full rounded-lg bg-muted px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground/30"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="modal-status-input" className="block text-xs font-medium text-foreground">
                Statut
              </label>
              <select
                id="modal-status-input"
                value={status}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => setStatus(e.target.value as Status)}
                className="h-9 w-full rounded-lg bg-muted px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/30"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="modal-notes-input" className="block text-xs font-medium text-foreground">
              Notes <span className="font-normal text-muted-foreground">(facultatif)</span>
            </label>
            <textarea
              id="modal-notes-input"
              placeholder="Tes impressions, idées, citations…"
              value={notes}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setNotes(e.target.value)}
              rows={3}
              className="w-full resize-none rounded-lg bg-muted px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground/30"
            />
          </div>

          {mode === 'edit' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="modal-progress-input" className="block text-xs font-medium text-foreground">
                  Progression ({progress}%)
                </label>
                <input
                  id="modal-progress-input"
                  type="range"
                  min={0}
                  max={100}
                  value={progress}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setProgress(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="modal-reading-minutes" className="block text-xs font-medium text-foreground">
                  Durée (min)
                </label>
                <input
                  id="modal-reading-minutes"
                  type="number"
                  min={1}
                  value={readingMinutes}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setReadingMinutes(Number(e.target.value) || 1)
                  }
                  className="h-8 w-full rounded-lg bg-muted px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/30"
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={favorite}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setFavorite(e.target.checked)}
              className="accent-primary"
            />
            Ajouter aux favoris
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg bg-muted px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/80 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="h-9 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
            >
              {mode === 'edit' ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
