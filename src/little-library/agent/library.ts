/* ============================================================================
   Little Library — AI Agent Tools & Context Serialization
   ============================================================================ */

import type { ToolDef } from '../../types';
import { STATUSES, type Status } from '../constants';
import {
  addArticleToLibrary,
  deleteArticleFromLibrary,
  readArticles,
  updateArticleInLibrary,
} from '../storage';
import { fetchArticlePreview, fetchReaderArticle } from '../reader/fetch';
import type { Article } from '../types';
import type { ReaderArticle, ReaderBlock } from '../reader/types';

function isValidStatus(value: unknown): value is Status {
  return typeof value === 'string' && (STATUSES as readonly string[]).includes(value);
}

function formatArticleLine(a: Article): string {
  const fav = a.favorite ? ' ★' : '';
  const mins = a.readingMinutes ? `, ${a.readingMinutes} min` : '';
  const prog = typeof a.progress === 'number' && a.progress > 0 ? `, ${a.progress}%` : '';
  const notes = a.notes ? `\n  Notes: ${a.notes}` : '';
  return `[${a.id}] ${a.title}${fav} — ${a.status} (${a.category}${mins}${prog})\n  ${a.url}${notes}`;
}

function blockToPlainText(block: ReaderBlock): string {
  switch (block.type) {
    case 'heading':
      return `${'#'.repeat(block.level)} ${block.runs.map((r) => r.text).join('')}`;
    case 'paragraph':
      return block.runs.map((r) => r.text).join('');
    case 'quote':
      return `> ${block.runs.map((r) => r.text).join('')}`;
    case 'list':
      return block.items
        .map((item) => `- ${item.runs.map((r) => r.text).join('')}`)
        .join('\n');
    case 'code':
      return `\`\`\`${block.language ?? ''}\n${block.text}\n\`\`\``;
    case 'table':
      return [block.head.join(' | '), ...block.rows.map((r) => r.join(' | '))].join('\n');
    case 'image':
      return block.caption ? `[Image: ${block.caption}]` : '';
    case 'divider':
      return '---';
  }
}

export function serializeReaderArticleForAi(
  article: ReaderArticle,
  maxChars = 6000
): string {
  const header = [
    `Titre : ${article.title}`,
    `Source : ${article.siteName} (${article.url})`,
    article.author ? `Auteur : ${article.author}` : null,
    article.publishedAt ? `Date : ${article.publishedAt}` : null,
    `Temps de lecture estimé : ${article.readingMinutes} min (${article.wordCount} mots)`,
  ]
    .filter(Boolean)
    .join('\n');

  const body = article.blocks
    .map(blockToPlainText)
    .filter((chunk) => chunk.trim().length > 0)
    .join('\n\n');

  const trimmed =
    body.length > maxChars ? `${body.slice(0, maxChars)}\n\n[… texte tronqué]` : body;

  return `${header}\n\n${trimmed}`;
}

export function describeActiveLibraryState(articles: Article[] = readArticles()): string {
  if (articles.length === 0) {
    return 'La bibliothèque de lecture est actuellement vide (0 article).';
  }
  const unread = articles.filter((a) => a.status === 'À lire').length;
  const reading = articles.filter((a) => a.status === 'En cours').length;
  const finished = articles.filter((a) => a.status === 'Terminé').length;
  const favorites = articles.filter((a) => a.favorite).length;
  const categories = [...new Set(articles.map((a) => a.category).filter(Boolean))];

  const summary = [
    `Bibliothèque personnelle : ${articles.length} article(s) (${unread} à lire, ${reading} en cours, ${finished} terminé(s), ${favorites} favori(s)).`,
    categories.length > 0 ? `Thèmes : ${categories.join(', ')}.` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const list = articles
    .slice(0, 30)
    .map(formatArticleLine)
    .join('\n');

  const suffix =
    articles.length > 30 ? `\n… et ${articles.length - 30} autre(s) article(s).` : '';

  return `${summary}\n\nArticles :\n${list}${suffix}`;
}

export const libraryTools: ToolDef[] = [
  {
    name: 'library_list',
    category: 'library',
    promptLine:
      'library_list {"status": "optional", "category": "optional", "favorite": false} — list articles saved in the personal reading library.',
    execute: async (args) => {
      let articles = readArticles();
      if (articles.length === 0) return 'La bibliothèque est vide.';

      if (isValidStatus(args.status)) {
        articles = articles.filter((a) => a.status === args.status);
      }
      if (args.category && String(args.category).trim()) {
        const cat = String(args.category).trim().toLowerCase();
        articles = articles.filter((a) => a.category.toLowerCase() === cat);
      }
      if (args.favorite === true || args.favorite === 'true') {
        articles = articles.filter((a) => Boolean(a.favorite));
      }

      if (articles.length === 0) return 'Aucun article ne correspond à ces filtres.';
      return articles.map(formatArticleLine).join('\n');
    },
  },
  {
    name: 'library_search',
    category: 'library',
    promptLine:
      'library_search {"query": "..."} — search articles in the reading library by title, category, url, notes or excerpt.',
    execute: async (args) => {
      const q = String(args.query ?? '').trim().toLowerCase();
      if (!q) return 'Error: query is required';
      const articles = readArticles();
      const matches = articles.filter((a) =>
        `${a.title} ${a.category} ${a.url} ${a.notes ?? ''} ${a.excerpt ?? ''}`
          .toLowerCase()
          .includes(q)
      );
      if (matches.length === 0) return 'Aucun article trouvé.';
      return matches.map(formatArticleLine).join('\n');
    },
  },
  {
    name: 'library_add',
    category: 'library',
    promptLine:
      'library_add {"url": "...", "title": "optional", "category": "optional", "status": "optional", "notes": "optional", "favorite": false} — save an article to the reading library.',
    execute: async (args) => {
      const rawUrl = String(args.url ?? '').trim();
      if (!rawUrl) return 'Error: url is required';
      const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;

      const explicitTitle = String(args.title ?? '').trim() || undefined;
      const category = String(args.category ?? '').trim() || 'À classer';
      const status: Status = isValidStatus(args.status) ? args.status : 'À lire';
      const notes = args.notes ? String(args.notes).trim() : undefined;
      const favorite = args.favorite === true || args.favorite === 'true';
      const progress =
        args.progress !== undefined
          ? Math.min(100, Math.max(0, Number(args.progress)))
          : undefined;
      const readingMinutes =
        args.readingMinutes !== undefined
          ? Math.max(1, Number(args.readingMinutes))
          : undefined;

      // Best-effort metadata & cover fetch when running in the app environment.
      let preview: Awaited<ReturnType<typeof fetchArticlePreview>> = {};
      try {
        preview = await fetchArticlePreview(normalized, explicitTitle);
      } catch {
        // Ignore network errors; card hook will retry if needed.
      }

      const result = addArticleToLibrary({
        url: normalized,
        title: explicitTitle || preview.title,
        category,
        status,
        notes,
        favorite,
        progress,
        readingMinutes: readingMinutes ?? preview.readingMinutes,
        coverImage: preview.coverImage,
        excerpt: preview.excerpt,
        siteName: preview.siteName,
      });

      if (result.status === 'invalid') return 'Error: invalid URL';
      if (result.status === 'exists') {
        return `Article déjà présent dans la bibliothèque : [${result.article.id}] ${result.article.title}`;
      }
      return `Article ajouté : [${result.article.id}] ${result.article.title}`;
    },
  },
  {
    name: 'library_update',
    category: 'library',
    promptLine:
      'library_update {"id": 1, "title": "optional", "category": "optional", "status": "À lire|En cours|Terminé", "notes": "optional", "favorite": true, "progress": 50} — update an article in the reading library.',
    execute: async (args) => {
      const id = Number(args.id);
      if (!id) return 'Error: id is required';

      const updates: Partial<Article> = {};
      if (args.title !== undefined && String(args.title).trim()) {
        updates.title = String(args.title).trim();
      }
      if (args.category !== undefined && String(args.category).trim()) {
        updates.category = String(args.category).trim();
      }
      if (args.status !== undefined) {
        if (!isValidStatus(args.status)) {
          return 'Error: status must be one of "À lire", "En cours", "Terminé"';
        }
        updates.status = args.status;
      }
      if (args.notes !== undefined) {
        updates.notes = String(args.notes).trim() || undefined;
      }
      if (args.favorite !== undefined) {
        updates.favorite = args.favorite === true || args.favorite === 'true';
      }
      if (args.progress !== undefined && Number.isFinite(Number(args.progress))) {
        updates.progress = Math.min(100, Math.max(0, Math.round(Number(args.progress))));
      }

      if (Object.keys(updates).length === 0) {
        return 'Error: provide at least one field to update (title, category, status, notes, favorite, progress).';
      }

      const updated = updateArticleInLibrary(id, updates);
      if (!updated) return `Article ${id} introuvable.`;
      return `Article mis à jour : ${formatArticleLine(updated)}`;
    },
  },
  {
    name: 'library_update_status',
    category: 'library',
    promptLine:
      'library_update_status {"id": 1, "status": "En cours"} — update the reading status of a library article.',
    execute: async (args) => {
      const id = Number(args.id);
      const status = args.status;
      if (!id || !isValidStatus(status)) {
        return 'Error: id and a valid status are required';
      }
      const updated = updateArticleInLibrary(id, {
        status,
        progress: status === 'Terminé' ? 100 : undefined,
      });
      if (!updated) return `Article ${id} introuvable.`;
      return `Statut mis à jour : [${id}] ${updated.title} → ${status}`;
    },
  },
  {
    name: 'library_read_article',
    category: 'library',
    promptLine:
      'library_read_article {"id": 1} — fetch and extract the readable text of a saved library article so you can summarize, analyze or answer questions about it.',
    execute: async (args) => {
      const id = args.id !== undefined ? Number(args.id) : NaN;
      const rawUrl = args.url ? String(args.url).trim() : '';

      const articles = readArticles();
      const target = Number.isFinite(id)
        ? articles.find((a) => a.id === id)
        : rawUrl
          ? articles.find((a) => a.url === rawUrl)
          : undefined;

      const url = target?.url || rawUrl;
      if (!url) return 'Error: provide a valid article id or url.';

      try {
        const extracted = await fetchReaderArticle(url, target?.title);
        if (target && (extracted.leadImage || extracted.excerpt || extracted.siteName)) {
          updateArticleInLibrary(target.id, {
            coverImage: target.coverImage ?? extracted.leadImage,
            excerpt: target.excerpt ?? extracted.excerpt,
            siteName: target.siteName ?? extracted.siteName,
            readingMinutes: extracted.readingMinutes,
          });
        }
        return serializeReaderArticleForAi(extracted);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        return `Impossible de lire cet article : ${msg}`;
      }
    },
  },
  {
    name: 'library_delete',
    category: 'library',
    promptLine: 'library_delete {"id": 1} — remove an article from the reading library.',
    execute: async (args) => {
      const id = Number(args.id);
      if (!id) return 'Error: id is required';
      const deleted = deleteArticleFromLibrary(id);
      if (!deleted) return `Article ${id} introuvable.`;
      return `Article ${id} supprimé.`;
    },
  },
];
