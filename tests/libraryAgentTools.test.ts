import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  describeActiveLibraryState,
  libraryTools,
} from '../../src/renderer/src/features/little-library/agent/library';
import { readArticles } from '../../src/renderer/src/features/little-library/storage';

vi.mock('../../src/renderer/src/features/little-library/reader/fetch', () => ({
  fetchArticlePreview: vi.fn(async () => ({
    title: 'Fetched Page Title',
    coverImage: 'https://example.com/og.png',
    excerpt: 'Short summary from meta tag.',
    siteName: 'Example',
    readingMinutes: 6,
  })),
  fetchReaderArticle: vi.fn(async (url: string) => ({
    url,
    title: 'Fetched Page Title',
    siteName: 'Example',
    author: 'Ada Lovelace',
    readingMinutes: 6,
    wordCount: 1200,
    leadImage: 'https://example.com/og.png',
    excerpt: 'Short summary from meta tag.',
    source: 'article',
    blocks: [
      { type: 'paragraph', runs: [{ text: 'Premier paragraphe de test.' }] },
      { type: 'heading', level: 2, runs: [{ text: 'Section' }] },
      { type: 'paragraph', runs: [{ text: 'Deuxième paragraphe.' }] },
    ],
  })),
}));

function getTool(name: string) {
  const tool = libraryTools.find((t) => t.name === name);
  if (!tool) throw new Error(`Tool ${name} not found`);
  return tool;
}

describe('little-library AI agent tools', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('adds, lists, searches, updates, reads and deletes articles', async () => {
    expect(await getTool('library_list').execute({})).toBe('La bibliothèque est vide.');

    const addRes = await getTool('library_add').execute({
      url: 'https://example.com/post',
      category: 'Tech',
    });
    expect(addRes).toContain('Fetched Page Title');

    const stored = readArticles();
    expect(stored).toHaveLength(1);
    expect(stored[0].coverImage).toBe('https://example.com/og.png');
    expect(stored[0].readingMinutes).toBe(6);

    const listRes = await getTool('library_list').execute({ category: 'Tech' });
    expect(listRes).toContain('Fetched Page Title');

    const searchRes = await getTool('library_search').execute({ query: 'meta tag' });
    expect(searchRes).toContain('Fetched Page Title');

    const updateRes = await getTool('library_update').execute({
      id: stored[0].id,
      status: 'En cours',
      favorite: true,
      notes: 'À relire',
    });
    expect(updateRes).toContain('En cours');
    expect(updateRes).toContain('À relire');

    const readRes = await getTool('library_read_article').execute({ id: stored[0].id });
    expect(readRes).toContain('Premier paragraphe de test.');
    expect(readRes).toContain('Ada Lovelace');

    const stateDesc = describeActiveLibraryState();
    expect(stateDesc).toContain('1 article(s)');
    expect(stateDesc).toContain('Tech');

    const deleteRes = await getTool('library_delete').execute({ id: stored[0].id });
    expect(deleteRes).toContain('supprimé');
    expect(readArticles()).toHaveLength(0);
  });
});
