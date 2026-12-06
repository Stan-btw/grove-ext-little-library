/// <reference types="vite/client" />

declare module '@grove/ui' {
  import type { ComponentType } from 'react';
  export const WindowFrame: ComponentType<Record<string, unknown>>;
  export function useI18n(): { locale: string; t: (key: string) => string };
  export function cn(...inputs: unknown[]): string;
}

interface Window {
  grove?: any;
}
