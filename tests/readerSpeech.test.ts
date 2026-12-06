import { describe, expect, it } from 'vitest';
import {
  buildSpeechChunks,
  computeTrimWindow,
  normalizeForSpeech,
  SPEECH_PACES,
  SPEECH_PACE_SETTINGS,
  splitSpeechText,
} from '../../src/renderer/src/features/little-library/reader/speech';
import type { ReaderArticle } from '../../src/renderer/src/features/little-library/reader/types';

function article(blocks: ReaderArticle['blocks']): ReaderArticle {
  return {
    url: 'https://example.com/article',
    title: 'A title worth hearing',
    siteName: 'Example',
    blocks,
    readingMinutes: 4,
    wordCount: 500,
    source: 'article',
  };
}

describe('reader speech chunking', () => {
  it('cleans spoken text without mangling prose', () => {
    expect(normalizeForSpeech('La croissance est de 35 % & 2 € — voir https://x.dev/a.')).toBe(
      'La croissance est de 35 pour cent et 2 euros — voir lien.'
    );
    expect(normalizeForSpeech('Écris à dev@grove.app')).toBe('Écris à dev arobase grove.app');
    expect(normalizeForSpeech('Une phrase avec [12] une note.')).toBe(
      'Une phrase avec une note.'
    );
  });

  it('keeps a short paragraph as one chunk and splits a long one', () => {
    expect(splitSpeechText('Court et clair.')).toEqual(['Court et clair.']);

    const long = `${'Le modèle lit cette phrase complète. '.repeat(20)}Fin.`;
    const parts = splitSpeechText(long, 120);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((part) => part.length <= 120)).toBe(true);
    expect(parts.join(' ')).toContain('Fin.');
  });

  it('does not cut a sentence at an abbreviation', () => {
    expect(splitSpeechText('M. Dupont arrive. Il repart.')).toEqual([
      'M. Dupont arrive.',
      'Il repart.',
    ]);
  });

  it('never emits a chunk above the hard limit, even without spaces', () => {
    const parts = splitSpeechText('x'.repeat(1000), 180);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((part) => part.length <= 180)).toBe(true);
  });

  it('builds one chunk per speakable block and skips code', () => {
    const chunks = buildSpeechChunks(
      article([
        { type: 'paragraph', runs: [{ text: 'Premier paragraphe.' }] },
        { type: 'heading', level: 2, runs: [{ text: 'Une section.' }] },
        { type: 'code', text: 'const x = 1;', language: 'ts' },
        {
          type: 'list',
          items: [
            { depth: 0, ordered: false, runs: [{ text: 'Premier point.' }] },
            { depth: 0, ordered: false, runs: [{ text: 'Second point.' }] },
          ],
        },
        { type: 'image', src: 'https://example.com/chart.png', caption: 'Légende du graphique.' },
        { type: 'table', head: ['Colonne A', 'Colonne B'], rows: [['1', '2']] },
        { type: 'divider' },
      ])
    );

    expect(chunks[0]).toEqual({ text: 'A title worth hearing', blockIndex: -1 });
    expect(chunks.map((chunk) => chunk.text)).toEqual([
      'A title worth hearing',
      'Premier paragraphe.',
      'Une section.',
      'Premier point.',
      'Second point.',
      'Légende du graphique.',
      'Colonne A, Colonne B.',
      '1, 2.',
    ]);
    expect(chunks.some((chunk) => chunk.text.includes('const x'))).toBe(false);
    expect(chunks.find((chunk) => chunk.text === 'Second point.')?.blockIndex).toBe(3);
  });

  it('finds the speech window so trailing silence is not played', () => {
    const sampleRate = 1000;
    const samples = new Float32Array(1000);
    for (let i = 200; i < 600; i += 1) samples[i] = 0.5;

    const trim = computeTrimWindow([samples], sampleRate, { paddingMs: 0 });
    expect(trim?.offset).toBeCloseTo(0.2, 2);
    expect(trim?.duration).toBeCloseTo(0.4, 2);

    expect(computeTrimWindow([new Float32Array(1000)], sampleRate)).toBeNull();
  });

  it('orders the pace presets from slowest to fastest', () => {
    expect(SPEECH_PACES).toEqual(['pose', 'normal', 'vif']);
    expect(SPEECH_PACE_SETTINGS.pose.pauseMs).toBeGreaterThan(
      SPEECH_PACE_SETTINGS.normal.pauseMs
    );
    expect(SPEECH_PACE_SETTINGS.normal.pauseMs).toBeGreaterThan(
      SPEECH_PACE_SETTINGS.vif.pauseMs
    );
    expect(SPEECH_PACE_SETTINGS.pose.nativeSpeed).toBeLessThan(1);
    expect(SPEECH_PACE_SETTINGS.vif.nativeSpeed).toBeGreaterThan(1);
  });
});
