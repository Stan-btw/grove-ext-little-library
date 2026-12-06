/* ============================================================================
   ReaderView — in-window article reader for the Little Library.

   Fetches the page through the Rust bridge, extracts a neutral block tree and
   renders it with React elements only (no dangerouslySetInnerHTML). The TTS
   transport below the article reads the same extracted blocks aloud.
   ============================================================================ */

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Star,
  User,
  Volume2,
} from 'lucide-react';
import type { Article } from '../types';
import type { VoiceConfig } from '../../types';
import { listTtsVoices } from '../../ui/ttsVoice';
import { extractDomain } from '../helpers';
import { fetchReaderArticle, loadReaderImage } from './fetch';
import { buildSpeechChunks, SPEECH_PACES, type SpeechPace } from './speech';
import { useReaderSpeech } from './useReaderSpeech';
import { ReaderSpeechBar } from './ReaderSpeechBar';
import type { ReaderArticle, ReaderBlock, ReaderRun } from './types';

const READER_VOICE_KEY = 'grove:little-library:readerVoice';
const READER_PACE_KEY = 'grove:little-library:readerPace';

interface ReaderViewProps {
  article: Article;
  isFavorite: boolean;
  isFinished: boolean;
  onBack: () => void;
  onOpenExternal: (url: string) => void;
  /** Called once when the reader unmounts, with the deepest scroll reached. */
  onProgress?: (progress: number) => void;
  onMeta?: (meta: {
    title?: string;
    readingMinutes?: number;
    coverImage?: string;
    excerpt?: string;
    siteName?: string;
  }) => void;
  /** Called when the extracted article is ready (or cleared on unmount) for AI context. */
  onArticleLoaded?: (article: ReaderArticle | null) => void;
  onToggleFavorite?: () => void;
  onMarkRead?: () => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; article: ReaderArticle }
  | { status: 'error'; message: string };

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Une erreur inconnue a interrompu la lecture.';
}

function useReaderImage(src: string | undefined): { dataUrl: string | null; failed: boolean } {
  const [dataUrl, setDataUrl] = useState<string | null>(
    src?.startsWith('data:') ? src : null
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src) {
      setDataUrl(null);
      setFailed(false);
      return;
    }
    if (src.startsWith('data:')) {
      setDataUrl(src);
      setFailed(false);
      return;
    }

    let alive = true;
    setDataUrl(null);
    setFailed(false);
    loadReaderImage(src)
      .then((url) => {
        if (alive) setDataUrl(url);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [src]);

  return { dataUrl, failed };
}

function Figure({
  src,
  alt,
  caption,
  hero = false,
  active = false,
}: {
  src: string;
  alt?: string;
  caption?: string;
  hero?: boolean;
  active?: boolean;
}) {
  const { dataUrl, failed } = useReaderImage(src);
  if (failed) return null;

  return (
    <figure
      className={`ll-reader-figure${hero ? ' mt-8' : ''}${active ? ' ll-reader-block-active' : ''}`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={alt ?? ''}
          loading={hero ? 'eager' : 'lazy'}
          className={
            hero
              ? 'w-full rounded-2xl bg-muted object-cover shadow-sm'
              : 'mx-auto w-full rounded-xl bg-muted'
          }
        />
      ) : (
        <div
          className={`w-full animate-pulse rounded-xl bg-muted ${hero ? 'aspect-[16/9]' : 'aspect-[4/3]'}`}
          aria-hidden="true"
        />
      )}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

function Runs({
  runs,
  onOpenExternal,
}: {
  runs: ReaderRun[];
  onOpenExternal: (url: string) => void;
}) {
  return (
    <>
      {runs.map((run, index) => {
        if (run.text === '\n') return <br key={index} />;

        let node: ReactNode = run.text;
        if (run.code) node = <code>{node}</code>;
        if (run.italic) node = <em>{node}</em>;
        if (run.bold) node = <strong>{node}</strong>;
        if (run.href) {
          const href = run.href;
          node = (
            <a
              href={href}
              rel="noreferrer noopener"
              onClick={(event) => {
                event.preventDefault();
                onOpenExternal(href);
              }}
            >
              {node}
            </a>
          );
        }

        return <Fragment key={index}>{node}</Fragment>;
      })}
    </>
  );
}

function ReaderList({
  items,
  onOpenExternal,
  active = false,
}: {
  items: Extract<ReaderBlock, { type: 'list' }>['items'];
  onOpenExternal: (url: string) => void;
  active?: boolean;
}) {
  const counters: number[] = [];

  return (
    <ul className={`ll-reader-list${active ? ' ll-reader-block-active' : ''}`}>
      {items.map((item, index) => {
        counters[item.depth] = (counters[item.depth] ?? 0) + 1;
        counters.length = item.depth + 1;
        const marker = item.ordered ? `${counters[item.depth]}.` : '•';

        return (
          <li key={index} style={{ marginLeft: `${item.depth * 1.25}rem` }}>
            <span className="ll-reader-marker" aria-hidden="true">
              {marker}
            </span>
            <Runs runs={item.runs} onOpenExternal={onOpenExternal} />
          </li>
        );
      })}
    </ul>
  );
}

function ReaderBlocks({
  article,
  onOpenExternal,
  activeBlockIndex = -1,
}: {
  article: ReaderArticle;
  onOpenExternal: (url: string) => void;
  activeBlockIndex?: number;
}) {
  const activeClass = (index: number) =>
    index === activeBlockIndex ? 'll-reader-block-active' : undefined;

  return (
    <div className="ll-reader-prose">
      {article.blocks.map((block, index) => {
        switch (block.type) {
          case 'heading': {
            const Tag = block.level === 2 ? 'h2' : block.level === 3 ? 'h3' : 'h4';
            return (
              <Tag key={index} className={activeClass(index)}>
                <Runs runs={block.runs} onOpenExternal={onOpenExternal} />
              </Tag>
            );
          }
          case 'paragraph':
            return (
              <p key={index} className={activeClass(index)}>
                <Runs runs={block.runs} onOpenExternal={onOpenExternal} />
              </p>
            );
          case 'list':
            return (
              <ReaderList
                key={index}
                items={block.items}
                onOpenExternal={onOpenExternal}
                active={index === activeBlockIndex}
              />
            );
          case 'quote':
            return (
              <blockquote key={index} className={activeClass(index)}>
                <Runs runs={block.runs} onOpenExternal={onOpenExternal} />
              </blockquote>
            );
          case 'code':
            return (
              <div key={index} className="ll-reader-code">
                {block.language && <span className="ll-reader-code-language">{block.language}</span>}
                <pre>
                  <code>{block.text}</code>
                </pre>
              </div>
            );
          case 'image':
            return (
              <Figure
                key={index}
                src={block.src}
                alt={block.alt}
                caption={block.caption}
                active={index === activeBlockIndex}
              />
            );
          case 'table':
            return (
              <div
                key={index}
                className={`ll-reader-table-wrap${index === activeBlockIndex ? ' ll-reader-block-active' : ''}`}
              >
                <table className="ll-reader-table">
                  {block.head.length > 0 && (
                    <thead>
                      <tr>
                        {block.head.map((cell, cellIndex) => (
                          <th key={cellIndex}>{cell}</th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'divider':
            return <hr key={index} />;
          default:
            return null;
        }
      })}
    </div>
  );
}

function ReaderSkeleton({ title, domain }: { title: string; domain: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 pt-12" aria-busy="true" aria-live="polite">
      <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        <span>Lecture de {domain}…</span>
      </div>
      <h1 className="mt-4 text-[2rem] font-semibold leading-[1.15] tracking-[-0.02em] text-foreground sm:text-[2.5rem]">
        {title}
      </h1>
      <div className="mt-6 flex gap-3">
        <div className="h-3 w-24 animate-pulse rounded-full bg-muted" />
        <div className="h-3 w-20 animate-pulse rounded-full bg-muted" />
        <div className="h-3 w-28 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="mt-8 aspect-[16/9] w-full animate-pulse rounded-2xl bg-muted" />
      <div className="mt-10 space-y-3">
        {[100, 96, 92, 98, 88, 94, 70].map((width, index) => (
          <div
            key={index}
            className="h-3.5 animate-pulse rounded-full bg-muted"
            style={{ width: `${width}%` }}
          />
        ))}
      </div>
      <p className="mt-8 text-xs text-muted-foreground">
        Récupération de l'article et mise en page…
      </p>
    </div>
  );
}

function ReaderError({
  message,
  domain,
  onRetry,
  onOpenExternal,
  url,
}: {
  message: string;
  domain: string;
  onRetry: () => void;
  onOpenExternal: (url: string) => void;
  url: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center px-6 py-24 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
        <AlertTriangle className="h-7 w-7" aria-hidden="true" />
      </div>
      <h2 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">
        Impossible de lire cet article ici
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{message}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        {domain} bloque peut-être les lecteurs automatiques, ou son contenu est réservé aux
        abonnés.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Réessayer
        </button>
        <button
          type="button"
          onClick={() => onOpenExternal(url)}
          className="inline-flex items-center gap-1.5 rounded-full bg-green-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-green-800"
        >
          Ouvrir dans le navigateur
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ReaderView({
  article,
  isFavorite,
  isFinished,
  onBack,
  onOpenExternal,
  onProgress,
  onMeta,
  onArticleLoaded,
  onToggleFavorite,
  onMarkRead,
}: ReaderViewProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState(0);
  const scrollRef = useRef<HTMLElement | null>(null);
  const progressRef = useRef(0);
  const onProgressRef = useRef(onProgress);
  const onMetaRef = useRef(onMeta);
  const onArticleLoadedRef = useRef(onArticleLoaded);
  const backRef = useRef<HTMLButtonElement | null>(null);
  const fallbackTitleRef = useRef(article.title);
  const domain = extractDomain(article.url);

  const [voices] = useState<VoiceConfig[]>(() => listTtsVoices());
  const [voiceId, setVoiceId] = useState<string | null>(() => {
    try {
      const stored = localStorage.getItem(READER_VOICE_KEY);
      const available = listTtsVoices();
      if (stored && available.some((voice) => voice.id === stored)) return stored;
      return available.find((voice) => voice.isDefault)?.id ?? available[0]?.id ?? null;
    } catch {
      return null;
    }
  });
  const [pace, setPace] = useState<SpeechPace>(() => {
    try {
      const stored = localStorage.getItem(READER_PACE_KEY);
      return SPEECH_PACES.includes(stored as SpeechPace) ? (stored as SpeechPace) : 'pose';
    } catch {
      return 'pose';
    }
  });

  const chunks = useMemo(
    () => (state.status === 'ready' ? buildSpeechChunks(state.article) : []),
    [state]
  );
  const speech = useReaderSpeech({ chunks, voiceId, pace });
  const voiceName = voices.find((voice) => voice.id === voiceId)?.name ?? 'voix par défaut';
  const activeBlockIndex =
    speech.activeIndex >= 0 ? (chunks[speech.activeIndex]?.blockIndex ?? -1) : -1;
  const spokenText =
    speech.activeIndex >= 0 ? chunks[speech.activeIndex]?.text : undefined;

  useEffect(() => {
    onProgressRef.current = onProgress;
    onMetaRef.current = onMeta;
    onArticleLoadedRef.current = onArticleLoaded;
  }, [onProgress, onMeta, onArticleLoaded]);

  useEffect(() => {
    backRef.current?.focus();
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onBack();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onBack]);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    setProgress(0);
    progressRef.current = 0;
    scrollRef.current?.scrollTo({ top: 0 });

    fetchReaderArticle(article.url, fallbackTitleRef.current)
      .then((result) => {
        if (!alive) return;
        setState({ status: 'ready', article: result });
        onArticleLoadedRef.current?.(result);
        onMetaRef.current?.({
          title: result.title,
          readingMinutes: result.readingMinutes,
          coverImage: result.leadImage,
          excerpt: result.excerpt,
          siteName: result.siteName,
        });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        onArticleLoadedRef.current?.(null);
        setState({ status: 'error', message: errorMessage(error) });
      });

    return () => {
      alive = false;
      onArticleLoadedRef.current?.(null);
      onProgressRef.current?.(progressRef.current);
    };
  }, [article.id, article.url, attempt]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    const next =
      max <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((el.scrollTop / max) * 100)));
    if (next !== progressRef.current) {
      progressRef.current = next;
      setProgress(next);
    }
  }, []);

  const handleSpeechToggle = useCallback(() => {
    if (speech.phase === 'speaking' || speech.phase === 'starting') {
      speech.pause();
    } else if (speech.phase === 'paused') {
      speech.resume();
    } else {
      void speech.play({ voiceId, pace });
    }
  }, [speech, voiceId, pace]);

  const handleVoiceChange = useCallback(
    (nextVoiceId: string) => {
      setVoiceId(nextVoiceId);
      try {
        localStorage.setItem(READER_VOICE_KEY, nextVoiceId);
      } catch {
        /* stockage indisponible */
      }
      if (speech.active) {
        void speech.play({
          voiceId: nextVoiceId,
          fromIndex: Math.max(0, speech.activeIndex),
          pace,
        });
      }
    },
    [speech, pace]
  );

  const handlePaceChange = useCallback(
    (nextPace: SpeechPace) => {
      setPace(nextPace);
      try {
        localStorage.setItem(READER_PACE_KEY, nextPace);
      } catch {
        /* stockage indisponible */
      }
      if (speech.active) {
        void speech.play({
          voiceId,
          fromIndex: Math.max(0, speech.activeIndex),
          pace: nextPace,
        });
      }
    },
    [speech, voiceId]
  );

  const handleBack = useCallback(() => {
    speech.stop();
    onBack();
  }, [onBack, speech]);

  const reloadArticle = useCallback(() => {
    speech.stop();
    setAttempt((value) => value + 1);
    onProgressRef.current?.(progressRef.current);
  }, [speech]);

  // Follow along without fighting the user: only scroll when the paragraph
  // being spoken has left the comfortable reading zone.
  useEffect(() => {
    if (!speech.active) return;
    const container = scrollRef.current;
    const current = container?.querySelector<HTMLElement>('.ll-reader-block-active');
    if (!container || !current) return;
    const view = container.getBoundingClientRect();
    const rect = current.getBoundingClientRect();
    if (rect.top < view.top + 72 || rect.bottom > view.bottom - 96) {
      current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeBlockIndex, speech.active]);

  const ready = state.status === 'ready' ? state.article : undefined;
  const title = ready?.title || article.title;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <main
        ref={scrollRef}
        onScroll={handleScroll}
        className="relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-background"
        aria-label="Lecture de l'article"
      >
      <div className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-12 w-full max-w-5xl items-center gap-2 px-3 sm:px-6">
          <button
            ref={backRef}
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Bibliothèque
          </button>
          <span className="hidden min-w-0 truncate text-[11px] text-muted-foreground sm:inline">
            {domain}
          </span>
          <div className="ml-auto flex items-center gap-1">
            {state.status === 'ready' && chunks.length > 0 && (
              <button
                type="button"
                onClick={handleSpeechToggle}
                aria-label={
                  speech.phase === 'speaking' || speech.phase === 'starting'
                    ? 'Mettre la lecture vocale en pause'
                    : speech.phase === 'paused'
                      ? 'Reprendre la lecture vocale'
                      : "Écouter l'article"
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-green-700/30 bg-green-700/10 px-2.5 py-1.5 text-xs font-medium text-green-700 transition-colors hover:bg-green-700/15 dark:text-green-400"
              >
                {speech.phase === 'starting' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : speech.phase === 'speaking' ? (
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                ) : speech.phase === 'paused' ? (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {speech.phase === 'starting'
                    ? 'Préparation…'
                    : speech.phase === 'speaking'
                      ? 'Pause'
                      : speech.phase === 'paused'
                        ? 'Reprendre'
                        : 'Écouter'}
                </span>
              </button>
            )}
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                aria-pressed={isFavorite}
                className={`rounded-full p-2 transition-colors ${
                  isFavorite
                    ? 'text-amber-500 hover:bg-amber-500/10'
                    : 'text-muted-foreground hover:bg-muted hover:text-amber-500'
                }`}
              >
                <Star className="h-4 w-4" fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
            )}
            <button
              type="button"
              onClick={reloadArticle}
              aria-label="Recharger l'article"
              className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenExternal(article.url)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <span className="hidden sm:inline">Ouvrir sur le web</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="h-0.5 w-full bg-border/40" aria-hidden="true">
          <div
            className="h-full bg-green-700 transition-[width] duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {state.status === 'loading' && <ReaderSkeleton title={title} domain={domain} />}

      {state.status === 'error' && (
        <ReaderError
          message={state.message}
          domain={domain}
          onRetry={reloadArticle}
          onOpenExternal={onOpenExternal}
          url={article.url}
        />
      )}

      {state.status === 'ready' && (
        <>
          <header className="mx-auto w-full max-w-3xl px-6 pt-10 sm:pt-14">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              <span>{article.category}</span>
              <span aria-hidden="true">·</span>
              <span>{state.article.siteName || domain}</span>
            </div>

            <h1 className="ll-reader-title mt-3 text-[2.1rem] font-semibold leading-[1.12] tracking-[-0.025em] text-foreground sm:text-[2.75rem]">
              {state.article.title}
            </h1>

            {state.article.excerpt && (
              <p className="ll-reader-lede mt-5 text-lg leading-[1.6] text-muted-foreground">
                {state.article.excerpt}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
              {state.article.author && (
                <span className="inline-flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  {state.article.author}
                </span>
              )}
              {state.article.publishedAt && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  {state.article.publishedAt}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {state.article.readingMinutes} min de lecture
              </span>
              {state.article.wordCount > 0 && (
                <span>{state.article.wordCount.toLocaleString('fr-FR')} mots</span>
              )}
            </div>
          </header>

          {state.article.leadImage && (
            <div className="mx-auto mt-8 w-full max-w-5xl px-4 sm:px-6">
              <Figure
                src={state.article.leadImage}
                alt={state.article.title}
                hero
              />
            </div>
          )}

          <div className="mx-auto w-full max-w-3xl px-6 pb-20 pt-10">
            <ReaderBlocks
              article={state.article}
              onOpenExternal={onOpenExternal}
              activeBlockIndex={activeBlockIndex}
            />

            {isFinished && (
              <p className="mt-10 inline-flex items-center gap-1.5 rounded-full bg-green-700/10 px-3 py-1.5 text-xs font-semibold text-green-700">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Article terminé
              </p>
            )}

            <footer className="mt-14 border-t border-border pt-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="min-w-0 text-xs text-muted-foreground">
                  Source :{' '}
                  <span className="font-medium text-foreground">
                    {state.article.siteName || domain}
                  </span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="break-all">{state.article.url}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {onMarkRead && !isFinished && (
                    <button
                      type="button"
                      onClick={onMarkRead}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Marquer comme terminé
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenExternal(state.article.url || article.url)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-green-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-green-800"
                  >
                    Voir la page originale
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </footer>
          </div>
        </>
      )}
      </main>

      {speech.active && (
        <ReaderSpeechBar
          phase={speech.phase}
          activeIndex={speech.activeIndex}
          total={chunks.length}
          currentText={spokenText}
          error={speech.error}
          voiceName={voiceName}
          voices={voices}
          voiceId={voiceId}
          pace={pace}
          onVoiceChange={handleVoiceChange}
          onPaceChange={handlePaceChange}
          onToggle={handleSpeechToggle}
          onStop={speech.stop}
          onPrevious={speech.previous}
          onNext={speech.next}
        />
      )}
    </div>
  );
}
