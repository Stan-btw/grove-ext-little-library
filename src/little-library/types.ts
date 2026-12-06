/* ============================================================================
   Types — Little Library
   ============================================================================ */

import type { Status } from './constants';

export type LibraryFilter = 'all' | 'unread' | 'reading' | 'finished' | 'favorites';

export interface Article {
  id: number;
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
  /** Remote image URL extracted from the saved page (og:image / twitter:image / lead image). */
  coverImage?: string;
  /** Short description extracted from the saved page. */
  excerpt?: string;
  /** Human-readable site name extracted from the saved page. */
  siteName?: string;
  /** Timestamp of the last metadata/cover fetch attempt, to avoid endless retries. */
  coverFetchedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface LittleLibraryViewProps {
  articles: Article[];
  onAddArticle: (article: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateArticle: (id: number, updates: Partial<Article>) => void;
  onDeleteArticle: (id: number) => void;
  onCycleStatus: (id: number) => void;
  onReplaceArticles: (articles: Article[]) => void;
  onSaveCurrentPage?: (pageInfo: { title: string; url: string }) => void;
  /** Controlled sidebar visibility when rendered inside WindowFrame. */
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  /** Controlled AI agent panel visibility when rendered inside WindowFrame. */
  agentOpen?: boolean;
  onToggleAgent?: () => void;
}
