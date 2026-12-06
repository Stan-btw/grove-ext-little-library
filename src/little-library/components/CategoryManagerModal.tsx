/* ============================================================================
   CategoryManagerModal — Graphite & Zinc
   ============================================================================ */

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface CategoryManagerModalProps {
  isOpen: boolean;
  categories: string[];
  onClose: () => void;
  onRename: (oldName: string, newName: string) => void;
  onDelete: (name: string) => void;
}

export function CategoryManagerModal({
  isOpen,
  categories,
  onClose,
  onRename,
  onDelete,
}: CategoryManagerModalProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setEditing(null);
      setDraft('');
    }
  }, [isOpen]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const realCategories = categories.filter((c) => c && c !== 'Tout');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-sm rounded-2xl bg-card p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 className="mb-4 text-base font-semibold tracking-tight text-foreground">
          Gérer les thèmes
        </h2>
        {realCategories.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucun thème pour le moment.</p>
        ) : (
          <ul className="space-y-2">
            {realCategories.map((cat) => (
              <li key={cat} className="flex items-center gap-2 rounded-lg bg-muted/50 px-2.5 py-1.5">
                {editing === cat ? (
                  <>
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="h-7 flex-1 rounded-md bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/30"
                      autoFocus
                    />
                    <button
                      type="button"
                      className="text-xs font-medium text-foreground hover:opacity-80 cursor-pointer"
                      onClick={() => {
                        const trimmed = draft.trim();
                        if (trimmed && trimmed !== cat) onRename(cat, trimmed);
                        setEditing(null);
                        setDraft('');
                      }}
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      onClick={() => {
                        setEditing(null);
                        setDraft('');
                      }}
                    >
                      Annuler
                    </button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 truncate text-xs font-medium text-foreground">{cat}</span>
                    <button
                      type="button"
                      className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                      onClick={() => {
                        setEditing(cat);
                        setDraft(cat);
                      }}
                    >
                      Renommer
                    </button>
                    <button
                      type="button"
                      className="text-[11px] text-muted-foreground hover:text-destructive cursor-pointer"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Supprimer le thème « ${cat} » ? Les articles seront déplacés vers « À classer ».`
                          )
                        ) {
                          onDelete(cat);
                        }
                      }}
                    >
                      Supprimer
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
