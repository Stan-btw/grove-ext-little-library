/* ============================================================================
   BookCard — Article card with real page cover image (Graphite & Zinc)
   ============================================================================ */

import { useEffect, useState } from 'react';
import { BookOpen, Clock, ExternalLink, Globe, Pencil, Star, Trash2 } from 'lucide-react';
import type { Article } from '../types';
import { extractDomain, openInBrowser } from '../helpers';
import { getCachedReaderImage, loadReaderImage } from '../reader/fetch';

const statusDotClass: Record<string, string> = {
  'À lire': 'bg-muted-foreground/50',
  'En cours': 'bg-foreground',
  'Terminé': 'bg-foreground/70',
};

interface BookCardProps {
  article: Article;
  onRead: (article: Article) => void;
  onCycleStatus: (id: number) => void;
  onEdit: (article: Article) => void;
  onDelete: (id: number) => void;
  onToggleFavorite: (id: number) => void;
}

function useCardCover(coverUrl: string | undefined): {
  dataUrl: string | null;
  loading: boolean;
} {
  const [dataUrl, setDataUrl] = useState<string | null>(() => getCachedReaderImage(coverUrl));
  const [loading, setLoading] = useState<boolean>(
    Boolean(coverUrl && !getCachedReaderImage(coverUrl))
  );

  useEffect(() => {
    if (!coverUrl) {
      setDataUrl(null);
      setLoading(false);
      return;
    }

    const cached = getCachedReaderImage(coverUrl);
    if (cached) {
      setDataUrl(cached);
      setLoading(false);
      return;
    }

    let alive = true;
    setLoading(true);
    loadReaderImage(coverUrl)
      .then((resolved) => {
        if (alive) {
          setDataUrl(resolved);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) {
          setDataUrl(null);
          setLoading(false);
        }
      });

    return () => {
      alive = false;
    };
  }, [coverUrl]);

  return { dataUrl, loading };
}

export function BookCard({
  article,
  onRead,
  onCycleStatus,
  onEdit,
  onDelete,
  onToggleFavorite,
}: BookCardProps) {
  const domain = extractDomain(article.url);
  const { dataUrl, loading } = useCardCover(article.coverImage);
  const isWaitingForMeta = !article.coverImage && !article.coverFetchedAt;
  const monogram = (article.siteName || domain || article.title).charAt(0).toUpperCase();

  const handleOpenReader = () => onRead(article);

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl bg-card shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Real cover image from the saved page */}
      <div
        className="relative aspect-[16/10] w-full overflow-hidden bg-muted cursor-pointer"
        onClick={handleOpenReader}
        title={`Lire ${article.title}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpenReader();
          }
        }}
      >
        {dataUrl ? (
          <>
            <img
              src={dataUrl}
              alt={article.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/25"
              aria-hidden="true"
            />
          </>
        ) : loading || isWaitingForMeta ? (
          <div className="h-full w-full animate-pulse bg-muted" aria-hidden="true" />
        ) : (
          /* Minimal Graphite & Zinc editorial fallback when a page has no image */
          <div className="relative flex h-full w-full flex-col justify-between bg-muted/80 p-3.5">
            <span
              className="pointer-events-none absolute -right-2 -bottom-4 select-none font-display text-[84px] font-semibold leading-none text-foreground/[0.06]"
              aria-hidden="true"
            >
              {monogram}
            </span>
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
              <Globe className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
              <span className="truncate">{article.siteName || domain}</span>
            </div>
            <p className="relative z-10 line-clamp-2 text-xs font-medium leading-snug text-foreground/80">
              {article.title}
            </p>
          </div>
        )}

        {/* Top overlay controls: category / domain + favorite */}
        <div className="absolute inset-x-2.5 top-2.5 z-10 flex items-center justify-between gap-2">
          <span
            className={`max-w-[70%] truncate rounded-md px-2 py-0.5 text-[10px] font-medium backdrop-blur-md ${
              dataUrl
                ? 'bg-black/50 text-white/95'
                : 'bg-background/80 text-muted-foreground'
            }`}
          >
            {article.category}
          </span>
          <button
            type="button"
            aria-label={article.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(article.id);
            }}
            className={`flex h-6 w-6 items-center justify-center rounded-full backdrop-blur-md transition-colors cursor-pointer ${
              article.favorite
                ? 'bg-primary text-primary-foreground'
                : dataUrl
                  ? 'bg-black/45 text-white/85 hover:bg-black/65'
                  : 'bg-background/80 text-muted-foreground hover:text-foreground'
            }`}
          >
            <Star className="h-3 w-3" fill={article.favorite ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* Bottom domain badge when photo is present */}
        {dataUrl && (
          <div className="absolute inset-x-2.5 bottom-2 z-10 flex items-center justify-between gap-2 text-[10px] text-white/85">
            <span className="truncate font-medium drop-shadow-sm">
              {article.siteName || domain}
            </span>
            {article.readingMinutes && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-black/45 px-1.5 py-0.5 font-mono text-[9.5px] backdrop-blur-sm">
                <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                {article.readingMinutes} min
              </span>
            )}
          </div>
        )}
      </div>

      {/* Card body */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCycleStatus(article.id);
            }}
            title="Cliquer pour changer le statut"
            className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground/80 transition-colors hover:bg-muted/80 cursor-pointer"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${statusDotClass[article.status] ?? 'bg-muted-foreground'}`}
              aria-hidden="true"
            />
            {article.status}
          </button>

          {!dataUrl && article.readingMinutes && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
              <Clock className="h-2.5 w-2.5" aria-hidden="true" />
              {article.readingMinutes} min
            </span>
          )}
        </div>

        <h2
          onClick={handleOpenReader}
          className="mt-2 line-clamp-2 cursor-pointer text-[14px] font-semibold leading-snug text-foreground transition-colors hover:text-foreground/75"
        >
          {article.title}
        </h2>

        {(article.notes || article.excerpt) && (
          <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
            {article.notes || article.excerpt}
          </p>
        )}

        {typeof article.progress === 'number' && article.progress > 0 && (
          <div className="mt-2.5 flex items-center gap-2">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-foreground transition-all"
                style={{ width: `${Math.min(100, Math.max(0, article.progress))}%` }}
              />
            </div>
            <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
              {article.progress}%
            </span>
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-auto flex items-center justify-between gap-1.5 pt-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenReader();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
            >
              <BookOpen className="h-3 w-3" aria-hidden="true" />
              Lire
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openInBrowser(article.url);
              }}
              title="Ouvrir dans le navigateur Grove"
              className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
            >
              Web
              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              aria-label="Modifier l'article"
              title="Modifier"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(article);
              }}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label="Supprimer l'article"
              title="Supprimer"
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm('Supprimer cet article de la bibliothèque ?')) {
                  onDelete(article.id);
                }
              }}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
