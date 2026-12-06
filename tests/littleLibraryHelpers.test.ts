import { describe, it, expect } from 'vitest';
import {
  guessTitleFromUrl,
  pickColor,
  pickEmoji,
  normalizeUrl,
  extractDomain,
} from '../../src/renderer/src/features/little-library/helpers';
import { cycleStatus } from '../../src/renderer/src/features/little-library/status-logic';
import { STATUSES } from '../../src/renderer/src/features/little-library/constants';

describe('little-library helpers', () => {
  it('guessTitleFromUrl returns hostname', () => {
    expect(guessTitleFromUrl('https://www.example.com/article')).toBe('example.com');
  });

  it('normalizeUrl adds https when missing', () => {
    expect(normalizeUrl('example.com/x')).toBe('https://example.com/x');
  });

  it('normalizeUrl keeps http(s)', () => {
    expect(normalizeUrl('http://example.com')).toBe('http://example.com');
  });

  it('normalizeUrl rejects dangerous schemes', () => {
    expect(normalizeUrl('javascript:alert(1)')).toBe('');
    expect(normalizeUrl('data:text/html,hi')).toBe('');
  });

  it('extractDomain strips www', () => {
    expect(extractDomain('https://www.example.com/x')).toBe('example.com');
  });

  it('pickColor/pickEmoji wrap around', () => {
    expect(pickColor(0)).toBe('lavender');
    expect(pickColor(5)).toBe('lavender');
    expect(pickEmoji(0)).toBe('✳');
  });
});

describe('little-library status logic', () => {
  const base = [
    {
      id: 1,
      title: 't',
      url: 'https://e.com',
      category: 'c',
      status: 'À lire' as const,
      color: 'lavender',
      emoji: '✳',
      createdAt: 0,
      updatedAt: 0,
    },
  ];

  it('cycles status forward', () => {
    const next = cycleStatus(base as any, 1);
    expect(next[0].status).toBe('En cours');
    const next2 = cycleStatus(next as any, 1);
    expect(next2[0].status).toBe('Terminé');
    const next3 = cycleStatus(next2 as any, 1);
    expect(next3[0].status).toBe('À lire');
  });

  it('does not touch other articles', () => {
    const two = [
      ...base,
      { ...base[0], id: 2, status: 'Terminé' as const },
    ];
    const res = cycleStatus(two as any, 1);
    expect(res[1].status).toBe('Terminé');
  });
});