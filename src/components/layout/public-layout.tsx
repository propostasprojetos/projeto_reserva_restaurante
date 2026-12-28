import { Link, Outlet } from 'react-router-dom';
import { ShieldCheck, UtensilsCrossed } from 'lucide-react';

export function PublicLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-accent shadow-xs transition-transform group-hover:scale-[1.03]">
              <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="leading-tight">
              <span className="block font-serif text-lg font-semibold text-primary">
                Reservas
              </span>
              <span className="block text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
                Mesa &amp; Experiência
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-3" aria-label="Navegação principal">
            <Link
              to="/privacidade"
              className="hidden sm:inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Privacidade
            </Link>
            <Link
              to="/admin/login"
              className="inline-flex h-9 items-center rounded-xl border border-border bg-card px-3.5 text-xs font-medium text-primary transition-colors hover:bg-secondary"
            >
              Área do restaurante
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-card/60">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 py-6 text-center text-xs text-muted-foreground sm:flex-row sm:px-6 sm:text-left">
          <p>Sistema independente de reservas para restaurantes.</p>
          <div className="flex items-center gap-4">
            <Link to="/privacidade" className="underline-offset-4 hover:text-primary hover:underline">
              Política de Privacidade (LGPD)
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
