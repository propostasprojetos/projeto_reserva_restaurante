import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Info, Loader2, Lock, Mail, UtensilsCrossed } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { env } from '@/lib/env';

const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres.'),
});

const resetSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type ResetFormValues = z.infer<typeof resetSchema>;

export function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, isAuthorizedAdmin, signIn, requestPasswordReset } = useAuth();
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [serverError, setServerError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const fromPath =
    (location.state as { from?: string } | null)?.from?.startsWith('/admin')
      ? (location.state as { from: string }).from
      : '/admin';

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const resetForm = useForm<ResetFormValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '' },
  });

  if (session && isAuthorizedAdmin) {
    return <Navigate to={fromPath} replace />;
  }

  const handleLogin = async (values: LoginFormValues) => {
    setServerError(null);
    const { error } = await signIn(values.email, values.password);
    if (error) {
      setServerError(error);
      return;
    }
    toast.success('Acesso realizado com sucesso.');
    navigate(fromPath, { replace: true });
  };

  const handleReset = async (values: ResetFormValues) => {
    setServerError(null);
    const { error } = await requestPasswordReset(values.email);
    if (error) {
      setServerError(error);
      return;
    }
    setResetSent(true);
    toast.success('Se o e-mail existir, enviamos as instruções de redefinição.');
  };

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
            <CardTitle className="font-serif text-2xl">
              {mode === 'login' ? 'Acesso Administrativo' : 'Recuperar Senha'}
            </CardTitle>
            <CardDescription>
              {mode === 'login'
                ? 'Área exclusiva para gestão de reservas, horários e capacidades do restaurante.'
                : 'Informe seu e-mail cadastrado para receber o link de redefinição.'}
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
                  Configure <code>VITE_SUPABASE_URL</code> e{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code> no ambiente para habilitar o login.
                </p>
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                className="rounded-xl border border-full-border bg-full-bg p-3 text-xs font-medium text-full-text"
              >
                {serverError}
              </div>
            )}

            {mode === 'login' ? (
              <form
                className="space-y-4"
                onSubmit={(e) => void loginForm.handleSubmit(handleLogin)(e)}
                noValidate
              >
                <div className="space-y-1.5">
                  <Label htmlFor="admin-email">E-mail</Label>
                  <Input
                    id="admin-email"
                    type="email"
                    placeholder="seuemail@restaurante.com.br"
                    autoComplete="email"
                    disabled={!env.isSupabaseConfigured || loginForm.formState.isSubmitting}
                    {...loginForm.register('email')}
                  />
                  {loginForm.formState.errors.email && (
                    <p className="text-xs text-full-text">
                      {loginForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="admin-password">Senha</Label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setServerError(null);
                        setResetSent(false);
                      }}
                      className="text-xs text-primary underline-offset-4 hover:underline cursor-pointer"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                  <Input
                    id="admin-password"
                    type="password"
                    placeholder="••••••••"
                    autoComplete="current-password"
                    disabled={!env.isSupabaseConfigured || loginForm.formState.isSubmitting}
                    {...loginForm.register('password')}
                  />
                  {loginForm.formState.errors.password && (
                    <p className="text-xs text-full-text">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={!env.isSupabaseConfigured || loginForm.formState.isSubmitting}
                >
                  {loginForm.formState.isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Entrando...
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      Entrar no painel
                    </>
                  )}
                </Button>
              </form>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => void resetForm.handleSubmit(handleReset)(e)}
                noValidate
              >
                {resetSent ? (
                  <div className="rounded-xl border border-available-border bg-available-bg p-3.5 text-xs leading-relaxed text-available-text">
                    Caso este e-mail esteja cadastrado, você receberá um link para criar uma nova
                    senha. Verifique também sua caixa de spam.
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="reset-email">E-mail cadastrado</Label>
                      <Input
                        id="reset-email"
                        type="email"
                        placeholder="seuemail@restaurante.com.br"
                        autoComplete="email"
                        disabled={!env.isSupabaseConfigured || resetForm.formState.isSubmitting}
                        {...resetForm.register('email')}
                      />
                      {resetForm.formState.errors.email && (
                        <p className="text-xs text-full-text">
                          {resetForm.formState.errors.email.message}
                        </p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      className="w-full"
                      size="lg"
                      disabled={!env.isSupabaseConfigured || resetForm.formState.isSubmitting}
                    >
                      {resetForm.formState.isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          Enviando...
                        </>
                      ) : (
                        <>
                          <Mail className="h-4 w-4" aria-hidden="true" />
                          Enviar link de recuperação
                        </>
                      )}
                    </Button>
                  </>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => {
                    setMode('login');
                    setServerError(null);
                  }}
                >
                  Voltar para o login
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
