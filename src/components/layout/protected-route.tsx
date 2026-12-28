import { Link, Navigate, useLocation } from 'react-router-dom';
import { Lock, LogOut, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingState } from '@/components/shared/state-views';
import { useAuth } from '@/features/auth/auth-context';
import { env } from '@/lib/env';

/**
 * Protege todas as rotas `/admin/*`.
 * Exige sessão válida no Supabase Auth E vínculo ativo em `public.admin_users`.
 */
export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { session, isAuthorizedAdmin, isLoading, profileError, signOut } = useAuth();

  if (!env.isSupabaseConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>Supabase não configurado</CardTitle>
            <CardDescription>
              Defina <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> no
              ambiente para habilitar o painel administrativo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to="/">Voltar ao portal público</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <LoadingState label="Validando acesso..." />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-full-bg text-full-text">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>Acesso não autorizado</CardTitle>
            <CardDescription>
              {profileError ??
                'Sua conta está autenticada, mas não possui permissão ativa para gerenciar este restaurante.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button onClick={() => void signOut()} variant="default">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sair da conta
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Voltar ao portal público</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
