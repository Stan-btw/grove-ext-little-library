/* ============================================================================
   Toast Component — Graphite & Zinc
   ============================================================================ */

interface ToastProps {
  message: string;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;

  return (
    <div
      className="fixed right-5 bottom-5 z-50 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-lg"
      role="status"
      aria-live="polite"
    >
      {message}
    </div>
  );
}
