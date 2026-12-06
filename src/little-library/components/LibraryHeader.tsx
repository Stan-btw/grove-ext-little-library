/* ============================================================================
   LibraryHeader — Compact header for the active collection / theme
   ============================================================================ */

interface LibraryHeaderProps {
  title: string;
  subtitle: string;
}

export function LibraryHeader({ title, subtitle }: LibraryHeaderProps) {
  return (
    <header className="flex flex-col gap-0.5">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
      <p className="text-xs text-muted-foreground">{subtitle}</p>
    </header>
  );
}
