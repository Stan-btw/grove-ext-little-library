import { afterEach, describe, expect, it } from 'vitest';
import {
  FALLBACK_TTS_VOICE,
  listTtsVoices,
  resolveTtsVoice,
} from '../../src/renderer/src/lib/ttsVoice';
import type { VoiceConfig } from '../../src/renderer/src/types';

const KEY = 'grove:voices';
const previous = localStorage.getItem(KEY);

function voice(id: string, name: string, isDefault = false): VoiceConfig {
  return {
    id,
    name,
    model: 'mlx-community/Kokoro-82M-bf16',
    speaker: 'bf_emma',
    temperature: 0.6,
    topP: 0.8,
    maxTokens: 1500,
    isDefault,
    createdAt: 0,
  };
}

afterEach(() => {
  if (previous === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, previous);
});

describe('TTS voice resolution', () => {
  it('falls back to Emma when nothing is configured', () => {
    localStorage.removeItem(KEY);
    expect(listTtsVoices()).toEqual([]);
    expect(resolveTtsVoice()).toBe(FALLBACK_TTS_VOICE);
    expect(resolveTtsVoice('missing')).toBe(FALLBACK_TTS_VOICE);
  });

  it('honours the requested voice, then the default, then the first', () => {
    const first = voice('first', 'Première');
    const second = voice('second', 'Deuxième', true);
    localStorage.setItem(KEY, JSON.stringify([first, second]));

    expect(resolveTtsVoice('first').id).toBe('first');
    expect(resolveTtsVoice().id).toBe('second');
    expect(resolveTtsVoice('deleted').id).toBe('second');
  });

  it('ignores malformed storage instead of throwing', () => {
    localStorage.setItem(KEY, '{not json');
    expect(listTtsVoices()).toEqual([]);
    expect(resolveTtsVoice().id).toBe(FALLBACK_TTS_VOICE.id);

    localStorage.setItem(KEY, JSON.stringify([{ nope: true }]));
    expect(listTtsVoices()).toEqual([]);
  });
});
