/* ============================================================================
   Constants
   ============================================================================ */

export const STATUSES = ['À lire', 'En cours', 'Terminé'] as const;
export const COLORS = ['lavender', 'sage', 'peach', 'blue', 'rose'] as const;
export const EMOJIS = ['✳', '⌘', '☼', '✎', '⚙', '✦', '◆', '▲', '●', '■'] as const;
export const STORAGE_KEY = 'grove:little-library:articles';

export type Status = (typeof STATUSES)[number];
export type Color = (typeof COLORS)[number];