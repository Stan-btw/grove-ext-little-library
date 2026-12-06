/* ============================================================================
   useReaderSpeech — sequential, pausable text-to-speech for an article.

   Each chunk is synthesized as a complete WAV (the `/synthesize` endpoint) and
   played through one shared AudioContext. That makes pause/resume instantaneous
   (suspend/resume instead of restarting a chunk) and lets us prefetch the next
   chunk while the current one is playing. A token guards every await so
   stopping or changing voice cannot leave a stale chunk playing.
   ============================================================================ */

import { useCallback, useEffect, useRef, useState } from 'react';
import { loadAudio } from '../../ui/audioStorage';
import { resolveTtsVoice } from '../../ui/ttsVoice';
import type { VoiceConfig } from '../../types';
import type { SpeechChunk, SpeechPace } from './speech';
import { computeTrimWindow, SPEECH_PACE_SETTINGS } from './speech';

export type ReaderSpeechPhase = 'idle' | 'starting' | 'speaking' | 'paused' | 'error';

export interface ReaderSpeech {
  phase: ReaderSpeechPhase;
  active: boolean;
  activeIndex: number;
  error: string | null;
  play: (opts?: { voiceId?: string | null; fromIndex?: number; pace?: SpeechPace }) => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  next: () => void;
  previous: () => void;
}

interface Options {
  chunks: SpeechChunk[];
  voiceId?: string | null;
  pace?: SpeechPace;
}

async function ensureTtsServer(voice: VoiceConfig): Promise<void> {
  if (!window.grove?.tts) {
    throw new Error("Le moteur de voix de Grove n'est pas disponible dans cette fenêtre.");
  }
  const status = await window.grove.tts
    .getStatus()
    .catch(() => ({ running: false, port: 8765 }));

  if (!status.running) {
    const deps = await window.grove.tts.ensureDeps();
    if (!deps.ok) {
      throw new Error(deps.error ?? 'Impossible de préparer le moteur de voix de Grove.');
    }
  }

  // Always ask Rust to start/reuse the server: this is also what detects a
  // stale script (hash mismatch) and restarts it with the current code. When
  // the running server is current, the command returns `reused: true`.
  const started = await window.grove.tts.startServer({ model: voice.model });
  if (!started.ok) {
    throw new Error(started.error ?? 'Impossible de démarrer le moteur de voix de Grove.');
  }
}

async function voiceWithAudio(voiceId?: string | null): Promise<VoiceConfig> {
  const voice = resolveTtsVoice(voiceId);
  if (voice.cloneAudioName && !voice.cloneAudioData) {
    // Cloned voices keep their reference audio in IndexedDB, not localStorage.
    const audio = await loadAudio(voice.id).catch(() => undefined);
    return { ...voice, cloneAudioData: audio };
  }
  return voice;
}

export function useReaderSpeech({ chunks, voiceId, pace = 'normal' }: Options): ReaderSpeech {
  const [phase, setPhase] = useState<ReaderSpeechPhase>('idle');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [error, setError] = useState<string | null>(null);

  const phaseRef = useRef<ReaderSpeechPhase>('idle');
  const pausedRef = useRef(false);
  const tokenRef = useRef(0);
  const indexRef = useRef(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const endPlaybackRef = useRef<(() => void) | null>(null);
  const chunksRef = useRef(chunks);
  const voiceIdRef = useRef(voiceId);
  const paceRef = useRef<SpeechPace>(pace);

  useEffect(() => {
    chunksRef.current = chunks;
  }, [chunks]);

  useEffect(() => {
    voiceIdRef.current = voiceId;
  }, [voiceId]);

  useEffect(() => {
    paceRef.current = pace;
  }, [pace]);

  const setPhaseBoth = useCallback((next: ReaderSpeechPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const stopAudio = useCallback(() => {
    const source = sourceRef.current;
    sourceRef.current = null;
    if (source) {
      try {
        source.onended = null;
        source.stop();
      } catch {
        /* already stopped */
      }
    }
    // Resolve the loop's `await` immediately, even on a suspended context.
    endPlaybackRef.current?.();
    endPlaybackRef.current = null;
  }, []);

  const closeContext = useCallback(() => {
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx) void ctx.close().catch(() => {});
  }, []);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    pausedRef.current = false;
    indexRef.current = 0;
    stopAudio();
    void ctxRef.current?.suspend().catch(() => {});
    setActiveIndex(-1);
    setError(null);
    setPhaseBoth('idle');
  }, [setPhaseBoth, stopAudio]);

  // Leaving the reader (or closing the window) must not leave audio running.
  useEffect(
    () => () => {
      tokenRef.current += 1;
      stopAudio();
      closeContext();
    },
    [closeContext, stopAudio]
  );

  const synthesize = useCallback(async (text: string, voice: VoiceConfig) => {
    const maxTokens = Math.max(
      voice.maxTokens ?? 1200,
      Math.min(2200, Math.ceil(text.length * 2.2) + 100)
    );
    const setting = SPEECH_PACE_SETTINGS[paceRef.current];
    // Kokoro exposes a native duration predictor: asking it to speak slower
    // keeps the timbre intact. Qwen3-TTS (including cloned voices) has no
    // native rate control, so it always stays at 1.0 here — pacing comes from
    // shorter segments and controlled pauses instead of time-stretching.
    const isKokoro = /kokoro/i.test(voice.model);
    const isClone = !!voice.cloneAudioName || !!voice.cloneAudioData;
    const isCustomVoice = /customvoice/i.test(voice.model) && !isClone;
    const instruct =
      isCustomVoice && setting.instructHint
        ? [voice.instruct, setting.instructHint].filter(Boolean).join(' ')
        : voice.instruct;
    const maxPauseMs = Math.min(voice.maxPauseMs ?? setting.maxPauseMs, setting.maxPauseMs);

    return window.grove.tts.synthesize({
      text,
      model: voice.model,
      speaker: voice.speaker,
      temperature: voice.temperature ?? 0.6,
      topP: voice.topP ?? 0.8,
      maxTokens,
      seed: voice.seed,
      refAudio: voice.cloneAudioData,
      refText: voice.cloneRefText,
      instruct,
      speed: isKokoro ? setting.nativeSpeed : 1.0,
      language: voice.language,
      maxPauseMs,
    });
  }, []);

  const playBuffer = useCallback(
    async (wav: ArrayBuffer, index: number, token: number): Promise<boolean> => {
      if (token !== tokenRef.current) return false;

      let ctx = ctxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioContext();
        ctxRef.current = ctx;
      }
      if (ctx.state === 'suspended' && !pausedRef.current) {
        await ctx.resume().catch(() => {});
      }

      const buffer = await ctx.decodeAudioData(wav.slice(0)).catch(() => null);
      if (!buffer) throw new Error("L'audio reçu est illisible.");
      if (token !== tokenRef.current) return false;

      const channels = Array.from(
        { length: buffer.numberOfChannels },
        (_, channel) => buffer.getChannelData(channel)
      );
      const trim = computeTrimWindow(channels, buffer.sampleRate);
      if (!trim) throw new Error("La synthèse n'a produit aucun son audible.");

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      sourceRef.current = source;
      indexRef.current = index;
      setActiveIndex(index);

      if (pausedRef.current) {
        setPhaseBoth('paused');
        await ctx.suspend().catch(() => {});
      } else {
        setPhaseBoth('speaking');
      }

      await new Promise<void>((resolve) => {
        endPlaybackRef.current = resolve;
        source.onended = () => {
          source.onended = null;
          endPlaybackRef.current = null;
          resolve();
        };
        source.start(0, trim.offset, trim.duration);
      });

      if (sourceRef.current === source) sourceRef.current = null;
      return token === tokenRef.current;
    },
    [setPhaseBoth]
  );

  // A silent AudioBufferSourceNode is used instead of setTimeout: the audio
  // clock keeps running when the window is in the background, whereas JS timers
  // are throttled to ~1 s and would turn every sentence pause into a long gap.
  const waitForPause = useCallback(async (ms: number, token: number): Promise<boolean> => {
    if (token !== tokenRef.current) return false;

    const ctx = ctxRef.current;
    if (!ctx || ctx.state === 'closed') {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return token === tokenRef.current;
    }

    const frames = Math.max(1, Math.round((ctx.sampleRate * ms) / 1000));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    sourceRef.current = source;

    await new Promise<void>((resolve) => {
      endPlaybackRef.current = resolve;
      source.onended = () => {
        source.onended = null;
        endPlaybackRef.current = null;
        resolve();
      };
      source.start();
    });

    if (sourceRef.current === source) sourceRef.current = null;
    return token === tokenRef.current;
  }, []);

  const play = useCallback(
    async (opts?: { voiceId?: string | null; fromIndex?: number; pace?: SpeechPace }) => {
      const list = chunksRef.current;
      if (list.length === 0) return;

      if (opts?.pace) paceRef.current = opts.pace;
      tokenRef.current += 1;
      const token = tokenRef.current;
      pausedRef.current = false;
      stopAudio();

      // Create/resume the context synchronously in the click handler: WebKit
      // ties autoplay permission to the user gesture, and synthesis can take a
      // few seconds before the first buffer is ready.
      let ctx = ctxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioContext();
        ctxRef.current = ctx;
      }
      void ctx.resume().catch(() => {});

      const startIndex = Math.max(0, Math.min(list.length - 1, opts?.fromIndex ?? 0));
      indexRef.current = startIndex;
      setActiveIndex(-1);
      setError(null);
      setPhaseBoth('starting');

      try {
        const voice = await voiceWithAudio(opts?.voiceId ?? voiceIdRef.current);
        if (token !== tokenRef.current) return;
        await ensureTtsServer(voice);
        if (token !== tokenRef.current) return;

        let prefetched: Promise<ArrayBuffer> | null = null;
        let prefetchedIndex = -1;

        for (let index = startIndex; index < list.length; index += 1) {
          if (token !== tokenRef.current) return;
          const chunk = list[index];

          const wavPromise =
            prefetched && prefetchedIndex === index
              ? prefetched
              : synthesize(chunk.text, voice);
          prefetched = null;
          prefetchedIndex = -1;

          const nextChunk = list[index + 1];
          if (nextChunk) {
            prefetchedIndex = index + 1;
            prefetched = synthesize(nextChunk.text, voice);
            // Stopping before this prefetch is consumed must not surface as an
            // unhandled rejection.
            prefetched.catch(() => {});
          }

          const wav = await wavPromise;
          if (token !== tokenRef.current) return;

          const keepGoing = await playBuffer(wav, index, token);
          if (!keepGoing) return;

          if (nextChunk) {
            const setting = SPEECH_PACE_SETTINGS[paceRef.current];
            const boundary = nextChunk.blockIndex !== chunk.blockIndex;
            const pauseMs = boundary ? Math.round(setting.pauseMs * 1.6) : setting.pauseMs;
            const stillGoing = await waitForPause(pauseMs, token);
            if (!stillGoing) return;
          }
        }

        if (token === tokenRef.current) {
          indexRef.current = 0;
          setActiveIndex(-1);
          setPhaseBoth('idle');
        }
      } catch (cause) {
        if (token !== tokenRef.current) return;
        stopAudio();
        setError(cause instanceof Error ? cause.message : String(cause));
        setPhaseBoth('error');
      }
    },
    [playBuffer, setPhaseBoth, stopAudio, synthesize, waitForPause]
  );

  const pause = useCallback(() => {
    if (phaseRef.current !== 'speaking' && phaseRef.current !== 'starting') return;
    pausedRef.current = true;
    void ctxRef.current?.suspend().catch(() => {});
    setPhaseBoth('paused');
  }, [setPhaseBoth]);

  const resume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    pausedRef.current = false;
    void ctxRef.current?.resume().catch(() => {});
    setPhaseBoth('speaking');
  }, [setPhaseBoth]);

  const jump = useCallback(
    (delta: number) => {
      const list = chunksRef.current;
      if (list.length === 0) return;
      const current = indexRef.current;
      const target = Math.max(0, Math.min(list.length - 1, current + delta));
      void play({ voiceId: voiceIdRef.current, fromIndex: target });
    },
    [play]
  );

  const next = useCallback(() => jump(1), [jump]);
  const previous = useCallback(() => jump(-1), [jump]);

  return {
    phase,
    active: phase !== 'idle',
    activeIndex,
    error,
    play,
    pause,
    resume,
    stop,
    next,
    previous,
  };
}
