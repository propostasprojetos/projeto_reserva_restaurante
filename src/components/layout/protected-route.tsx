import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { env } from '@/lib/env';

/**
 * Guarda de rotas administrativas.
 * Na Etapa 2 será conectado à sessão real do Supabase Auth + verificação em `admin_users`.
 * Nunca libera acesso simulado quando o backend não está configurado.
 */
export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  if (!env.isSupabaseConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>Autenticação pendente (Etapa 2)</CardTitle>
            <CardDescription>
              O painel administrativo só será liberado após configurar o novo projeto Supabase
              e autenticar um administrador autorizado.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button asChild>
              <Link to="/admin/login">Ir para tela de login</Link>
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
