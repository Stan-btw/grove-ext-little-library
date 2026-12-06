import type { BrowserAction } from '../types';
import { addArticleToLibrary, isArticleInLibrary } from './storage';

function targetUrl(url: string, linkUrl?: string | null): string {
  return linkUrl && /^https?:\/\//i.test(linkUrl) ? linkUrl : url;
}

export const LITTLE_LIBRARY_BROWSER_ACTIONS: BrowserAction[] = [
  {
    id: 'little-library.bookmark',
    extensionId: 'little-library',
    label: 'Ajouter à la bibliothèque',
    activeLabel: 'Déjà dans la bibliothèque',
    description: 'Enregistrer cette page pour la lire plus tard dans Bibliothèque',
    icon: 'book-plus',
    activeIcon: 'book-marked',
    surfaces: ['toolbar', 'page-menu', 'tab-menu'],
    priority: 10,
    match: { targets: ['page', 'link'] },
    isActive: (ctx) => isArticleInLibrary(targetUrl(ctx.url, ctx.linkUrl)),
    disableWhenActive: true,
    run: (ctx) => {
      const url = targetUrl(ctx.url, ctx.linkUrl);
      const result = addArticleToLibrary({ url, title: ctx.title || url });
      if (result.status === 'added') ctx.notify('Ajouté à la bibliothèque 📚');
      else if (result.status === 'exists') ctx.notify('Déjà dans la bibliothèque');
      else ctx.notify("Impossible d'ajouter cette page");
    },
  },
];
