import { beforeEach, describe, expect, it } from 'vitest';
import {
  addArticleToLibrary,
  deleteArticleFromLibrary,
  isArticleInLibrary,
  loadInitialArticles,
  readArticles,
  updateArticleInLibrary,
} from '../../src/renderer/src/features/little-library/storage';
import { STORAGE_KEY } from '../../src/renderer/src/features/little-library/constants';

describe('little-library storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts empty without seeding fake demo data', () => {
    expect(loadInitialArticles()).toEqual([]);
    expect(readArticles()).toEqual([]);
  });

  it('adds a page to an empty shelf without injecting demo articles', () => {
    const result = addArticleToLibrary({
      url: 'https://example.com/article',
      title: 'Example article',
    });

    expect(result.status).toBe('added');
    const articles = readArticles();
    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      title: 'Example article',
      url: 'https://example.com/article',
      category: 'À classer',
      status: 'À lire',
      progress: 0,
      readingMinutes: 5,
    });
    expect(isArticleInLibrary('https://example.com/article')).toBe(true);
  });

  it('preserves existing articles when adding a new one', () => {
    addArticleToLibrary({ url: 'https://example.com/first', title: 'First' });
    const result = addArticleToLibrary({ url: 'https://example.com/second', title: 'Second' });

    expect(result.status).toBe('added');
    const articles = readArticles();
    expect(articles).toHaveLength(2);
    expect(articles.some((article) => article.url === 'https://example.com/first')).toBe(true);
  });

  it('does not add the same page twice', () => {
    const input = { url: 'https://example.com/article', title: 'Example article' };
    addArticleToLibrary(input);
    const again = addArticleToLibrary(input);

    expect(again.status).toBe('exists');
    expect(readArticles().filter((article) => article.url === input.url)).toHaveLength(1);
  });

  it('rejects non-web URLs without touching storage', () => {
    expect(addArticleToLibrary({ url: 'about:preferences' }).status).toBe('invalid');
    expect(addArticleToLibrary({ url: 'javascript:alert(1)' }).status).toBe('invalid');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(isArticleInLibrary('about:preferences')).toBe(false);
  });

  it('falls back to the hostname and assigns distinct ids', () => {
    const first = addArticleToLibrary({ url: 'https://example.com/one' });
    const second = addArticleToLibrary({ url: 'https://example.com/two' });

    expect(first.status).toBe('added');
    expect(second.status).toBe('added');
    if (first.status !== 'added' || second.status !== 'added') return;
    expect(first.article.title).toBe('example.com');
    expect(first.article.id).not.toBe(second.article.id);
  });

  it('updates and deletes articles cleanly', () => {
    const added = addArticleToLibrary({
      url: 'https://example.com/read',
      title: 'Initial',
    });
    if (added.status !== 'added') throw new Error('expected added');

    const updated = updateArticleInLibrary(added.article.id, {
      title: 'Updated',
      status: 'En cours',
      coverImage: 'https://example.com/cover.jpg',
    });
    expect(updated?.title).toBe('Updated');
    expect(updated?.status).toBe('En cours');
    expect(updated?.coverImage).toBe('https://example.com/cover.jpg');

    expect(deleteArticleFromLibrary(added.article.id)).toBe(true);
    expect(readArticles()).toHaveLength(0);
    expect(deleteArticleFromLibrary(added.article.id)).toBe(false);
  });
});
