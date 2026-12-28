import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Ban,
  CalendarDays,
  ClipboardList,
  Clock,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Timer,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/reservas', label: 'Reservas', icon: ClipboardList },
  { to: '/admin/calendario', label: 'Calendário', icon: CalendarDays },
  { to: '/admin/localizacoes', label: 'Localizações e Mesas', icon: MapPin },
  { to: '/admin/motivos', label: 'Motivos e Permanência', icon: Timer },
  { to: '/admin/horarios', label: 'Horários', icon: Clock },
  { to: '/admin/regras', label: 'Regras de Capacidade', icon: SlidersHorizontal },
  { to: '/admin/bloqueios', label: 'Bloqueios e Exceções', icon: Ban },
  { to: '/admin/auditoria', label: 'Auditoria e LGPD', icon: ShieldAlert },
  { to: '/admin/configuracoes', label: 'Configurações', icon: Settings },
] as const;

const ROLE_LABELS = {
  owner: 'Proprietário',
  manager: 'Gerente',
  staff: 'Equipe',
} as const;

export function AdminLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { adminProfile, restaurant, signOut } = useAuth();

  const handleLogout = async () => {
    await signOut();
    navigate('/admin/login', { replace: true });
  };

  const navContent = (onNavigate?: () => void) => (
    <nav className="flex flex-col gap-1 px-3 py-4" aria-label="Menu administrativo">
      {NAV_ITEMS.map(({ to, label, icon: Icon, ...rest }) => (
        <NavLink
          key={to}
          to={to}
          end={'end' in rest ? rest.end : false}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            )
          }
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </NavLink>
      ))}
    </nav>
  );

  const footerActions = (onClose?: () => void) => (
    <div className="border-t border-border p-4 space-y-2.5">
      {adminProfile && (
        <div className="rounded-xl bg-background px-3 py-2 text-xs">
          <p className="font-semibold text-foreground truncate">{adminProfile.full_name}</p>
          <p className="text-muted-foreground truncate">
            {ROLE_LABELS[adminProfile.role]} • {adminProfile.email}
          </p>
        </div>
      )}
      <Link
        to="/"
        onClick={onClose}
        className="flex h-9 w-full items-center justify-center rounded-xl border border-border bg-background text-xs font-medium text-foreground transition-colors hover:bg-secondary"
      >
        Ver portal público
      </Link>
      <button
        type="button"
        onClick={() => {
          onClose?.();
          void handleLogout();
        }}
        className="flex h-9 w-full items-center justify-center gap-2 rounded-xl text-xs font-medium text-muted-foreground transition-colors hover:bg-full-bg hover:text-full-text cursor-pointer"
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        Sair
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-accent shrink-0">
            <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="leading-tight min-w-0">
            <span className="block font-serif text-base font-semibold text-primary truncate">
              {restaurant?.name ?? 'Painel Admin'}
            </span>
            <span className="block text-[11px] text-muted-foreground truncate">
              Gestão de Reservas
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">{navContent()}</div>

        {footerActions()}
      </aside>

      {/* Drawer mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-card shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-accent shrink-0">
                  <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="font-serif text-base font-semibold text-primary truncate">
                  {restaurant?.name ?? 'Painel Admin'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {navContent(() => setMobileMenuOpen(false))}
            </div>
            {footerActions(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Conteúdo principal */}
      <div className="lg:pl-64 flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border text-foreground hover:bg-secondary"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-serif text-base font-semibold text-primary truncate px-2">
            {restaurant?.name ?? 'Painel Admin'}
          </span>
          <div className="w-10" aria-hidden="true" />
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
