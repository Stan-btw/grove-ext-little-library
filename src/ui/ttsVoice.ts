import type { VoiceConfig } from '../types';

/**
 * Last-resort voice when no voices are seeded yet (e.g. a component asks for
 * speech before the Voice Manager has run its first-run seeding). Mirrors the
 * seeded default (Emma / Kokoro) so speech never falls back to the TTS server's
 * arbitrary default timbre.
 */
export const FALLBACK_TTS_VOICE = {
  id: 'grove-fallback-emma',
  name: 'Emma',
  model: 'mlx-community/Kokoro-82M-bf16',
  speaker: 'bf_emma',
  temperature: 0.6,
  topP: 0.8,
  maxTokens: 1500,
  isDefault: true,
  createdAt: 0,
} as VoiceConfig;

/** Voices persisted by the Voice Manager (clone audio lives in IndexedDB). */
export function listTtsVoices(): VoiceConfig[] {
  try {
    const raw = localStorage.getItem('grove:voices');
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (voice): voice is VoiceConfig =>
        !!voice &&
        typeof voice === 'object' &&
        typeof (voice as VoiceConfig).id === 'string' &&
        typeof (voice as VoiceConfig).name === 'string'
    );
  } catch {
    return [];
  }
}

/**
 * Picks the requested voice, else the configured default, else the first voice,
 * else Emma. Never returns `undefined`: a missing voice would silently use the
 * server's fallback speaker.
 */
export function resolveTtsVoice(voiceId?: string | null): VoiceConfig {
  const voices = listTtsVoices();
  const requested = voiceId ? voices.find((voice) => voice.id === voiceId) : undefined;
  return requested ?? voices.find((voice) => voice.isDefault) ?? voices[0] ?? FALLBACK_TTS_VOICE;
}
