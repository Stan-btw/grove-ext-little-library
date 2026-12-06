/* ============================================================================
   ReaderSpeechBar — bottom transport for article read-aloud.
   ============================================================================ */

import { ChevronLeft, ChevronRight, Loader2, Pause, Play, Square, Volume2 } from 'lucide-react';
import type { VoiceConfig } from '../../types';
import type { ReaderSpeechPhase } from './useReaderSpeech';
import { SPEECH_PACES, SPEECH_PACE_SETTINGS, type SpeechPace } from './speech';

interface ReaderSpeechBarProps {
  phase: ReaderSpeechPhase;
  activeIndex: number;
  total: number;
  currentText?: string;
  error: string | null;
  voiceName: string;
  voices: VoiceConfig[];
  voiceId: string | null;
  pace: SpeechPace;
  onVoiceChange: (voiceId: string) => void;
  onPaceChange: (pace: SpeechPace) => void;
  onToggle: () => void;
  onStop: () => void;
  onPrevious: () => void;
  onNext: () => void;
}

export function ReaderSpeechBar({
  phase,
  activeIndex,
  total,
  currentText,
  error,
  voiceName,
  voices,
  voiceId,
  pace,
  onVoiceChange,
  onPaceChange,
  onToggle,
  onStop,
  onPrevious,
  onNext,
}: ReaderSpeechBarProps) {
  const playing = phase === 'speaking' || phase === 'starting';
  const progress = total > 0 && activeIndex >= 0 ? ((activeIndex + 1) / total) * 100 : 0;
  const statusText =
    error ??
    (phase === 'starting'
      ? 'Préparation de la voix de Grove…'
      : phase === 'paused'
        ? 'Lecture en pause'
        : currentText ?? 'Lecture vocale');

  return (
    <div className="shrink-0 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <div className="h-0.5 w-full bg-border/40" aria-hidden="true">
        <div
          className="h-full bg-green-700 transition-[width] duration-200"
          style={{ width: `${Math.min(100, progress)}%` }}
        />
      </div>

      <div className="mx-auto flex w-full max-w-5xl items-center gap-1.5 px-3 py-2 sm:gap-2 sm:px-6">
        <button
          type="button"
          onClick={onToggle}
          aria-label={playing ? 'Mettre la lecture en pause' : 'Reprendre la lecture'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-700 text-white transition-colors hover:bg-green-800"
        >
          {phase === 'starting' ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : playing ? (
            <Pause className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onStop}
          aria-label="Arrêter la lecture"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Square className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div className="hidden items-center gap-0.5 sm:flex">
          <button
            type="button"
            onClick={onPrevious}
            aria-label="Paragraphe précédent"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Paragraphe suivant"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
            <Volume2
              className={`h-3.5 w-3.5 shrink-0 ${playing ? 'text-green-700' : 'text-muted-foreground'}`}
              aria-hidden="true"
            />
            <span className="truncate">Lecture vocale · {voiceName}</span>
            <span className="shrink-0 font-normal text-muted-foreground">
              {activeIndex >= 0 ? `${activeIndex + 1}/${total}` : `0/${total}`}
            </span>
          </div>
          <p
            className={`truncate text-[11px] ${error ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}
            title={statusText}
          >
            {statusText}
          </p>
        </div>

        <label className="sr-only" htmlFor="reader-pace-select">
          Débit de lecture
        </label>
        <select
          id="reader-pace-select"
          value={pace}
          onChange={(event) => onPaceChange(event.target.value as SpeechPace)}
          className="h-8 max-w-[5.5rem] shrink-0 rounded-full border border-border bg-muted px-2 text-[11px] text-foreground focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20"
          title="Débit de lecture — rythme et pauses, sans étirement temporel"
        >
          {SPEECH_PACES.map((option) => (
            <option key={option} value={option}>
              {SPEECH_PACE_SETTINGS[option].label}
            </option>
          ))}
        </select>

        {voices.length > 1 && (
          <>
            <label className="sr-only" htmlFor="reader-voice-select">
              Voix de lecture
            </label>
            <select
              id="reader-voice-select"
              value={voiceId ?? ''}
              onChange={(event) => onVoiceChange(event.target.value)}
              className="h-8 max-w-[8.5rem] shrink-0 rounded-full border border-border bg-muted px-2 text-[11px] text-foreground focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20"
              title="Changer de voix"
            >
              {voices.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
    </div>
  );
}
