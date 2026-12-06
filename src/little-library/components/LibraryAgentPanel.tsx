import React, { useMemo, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { describeActiveLibraryState, serializeReaderArticleForAi } from '../agent/library';
import type { Article } from '../types';
import type { ReaderArticle } from '../reader/types';

interface LibraryAgentPanelProps {
  articles: Article[];
  readingArticle: Article | null;
  loadedReaderArticle: ReaderArticle | null;
  onClose: () => void;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

export function LibraryAgentPanel({
  articles,
  readingArticle,
  loadedReaderArticle,
  onClose,
}: LibraryAgentPanelProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const contextPrefix = useMemo(() => {
    const parts = [
      "Tu es l'assistant IA intégré dans la Bibliothèque personnelle de Grove.",
      describeActiveLibraryState(articles),
    ];
    if (readingArticle) {
      if (loadedReaderArticle) {
        parts.push(
          `Article actif [${readingArticle.id}] :\n\n${serializeReaderArticleForAi(loadedReaderArticle)}`
        );
      } else {
        parts.push(`Article ouvert [${readingArticle.id}] « ${readingArticle.title} » (${readingArticle.url}).`);
      }
    }
    return parts.join('\n\n');
  }, [articles, readingArticle, loadedReaderArticle]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    const next: ChatMsg[] = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setBusy(true);
    try {
      const prompt = `${contextPrefix}\n\n${next.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n')}\nAssistant:`;
      const res = await window.grove?.ai?.generate?.(prompt);
      const reply = typeof res === 'string' ? res : res?.text ?? res?.content ?? 'Aucune réponse.';
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `Erreur : ${String(err)}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-label="Assistant IA de la bibliothèque"
      className="flex h-full w-[340px] shrink-0 flex-col overflow-hidden border-l border-border bg-background"
    >
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border/70 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate text-xs font-semibold text-foreground">Assistant IA</span>
          {readingArticle && (
            <span className="truncate rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              Lecture active
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Fermer l'assistant"
          aria-label="Fermer l'assistant"
          className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2 text-xs">
        {messages.length === 0 && (
          <p className="text-muted-foreground">
            Pose une question sur tes articles ou l&apos;article en cours de lecture.
          </p>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={
              m.role === 'user'
                ? 'ml-6 rounded-lg bg-primary px-2.5 py-1.5 text-primary-foreground'
                : 'mr-4 rounded-lg bg-muted px-2.5 py-1.5 text-foreground whitespace-pre-wrap'
            }
          >
            {m.content}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1.5 border-t border-border/70 p-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder="Demander à l'assistant..."
          className="flex-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs outline-none focus:ring-1 focus:ring-ring"
        />
        <button
          type="button"
          disabled={busy || !input.trim()}
          onClick={() => void handleSend()}
          className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}
