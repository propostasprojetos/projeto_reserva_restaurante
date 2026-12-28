import { ArrowLeft, Info, Lock, UtensilsCrossed } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { env } from '@/lib/env';

export function AdminLoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <Button asChild variant="ghost" size="sm" className="mb-4">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar ao portal público
          </Link>
        </Button>

        <Card>
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-accent">
              <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle className="font-serif text-2xl">Acesso Administrativo</CardTitle>
            <CardDescription>
              Área exclusiva para gestão de reservas, horários e capacidades do restaurante.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {!env.isSupabaseConfigured && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-xl border border-low-border bg-low-bg p-3.5 text-xs leading-relaxed text-low-text"
              >
                <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  A autenticação real será ativada na <strong>Etapa 2</strong>, após conectar o
                  novo projeto Supabase via variáveis de ambiente.
                </p>
              </div>
            )}

            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="admin-email">E-mail</Label>
                <Input
                  id="admin-email"
                  type="email"
                  placeholder="seuemail@restaurante.com.br"
                  autoComplete="email"
                  disabled={!env.isSupabaseConfigured}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password">Senha</Label>
                <Input
                  id="admin-password"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="current-password"
                  disabled={!env.isSupabaseConfigured}
                />
              </div>

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={!env.isSupabaseConfigured}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                Entrar no painel
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
