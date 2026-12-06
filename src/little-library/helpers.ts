/* ============================================================================
   Helpers
   ============================================================================ */

import { COLORS, EMOJIS } from './constants';

export function guessTitleFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function pickColor(index: number): string {
  return COLORS[index % COLORS.length];
}

export function pickEmoji(index: number): string {
  return EMOJIS[index % EMOJIS.length];
}

const DANGEROUS_SCHEMES = /^(javascript|data|vbscript|file):/i;

export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (DANGEROUS_SCHEMES.test(trimmed)) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * Opens a URL in Grove's own browser window, with sensible fallbacks for
 * development outside Tauri. Used by both the book cards and reader mode.
 */
export function openInBrowser(url: string): void {
  if (typeof window === 'undefined' || !url) return;
  if (window.grove?.browser?.openWindow) {
    void window.grove.browser.openWindow(url);
    return;
  }
  if (window.grove?.openUrl) {
    void window.grove.openUrl(url).catch(() => {});
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
