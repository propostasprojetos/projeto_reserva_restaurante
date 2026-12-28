import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { AdminUserRow, RestaurantRow } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { applyRestaurantTheme } from '@/lib/theme';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  adminProfile: AdminUserRow | null;
  restaurant: RestaurantRow | null;
  isLoading: boolean;
  isAuthorizedAdmin: boolean;
  profileError: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de acessar o painel.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha deve atender ao tamanho mínimo exigido (mínimo 6 caracteres).';
  }
  return 'Não foi possível concluir a autenticação. Verifique os dados e tente novamente.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUserRow | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantRow | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(supabase));
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadAdminProfile = useCallback(async (userId: string) => {
    if (!supabase) return;

    setProfileError(null);
    const { data: profile, error: adminErr } = await supabase
      .from('admin_users')
      .select('*')
      .eq('id', userId)
      .eq('active', true)
      .maybeSingle();

    if (adminErr) {
      setAdminProfile(null);
      setRestaurant(null);
      setProfileError(
        'Não foi possível validar suas permissões administrativas. Verifique se as migrations do banco foram aplicadas.'
      );
      return;
    }

    if (!profile) {
      setAdminProfile(null);
      setRestaurant(null);
      setProfileError(
        'Este usuário não está autorizado como administrador ativo de um restaurante.'
      );
      return;
    }

    setAdminProfile(profile);

    const { data: restData } = await supabase
      .from('restaurants')
      .select('*')
      .eq('id', profile.restaurant_id)
      .maybeSingle();

    setRestaurant(restData ?? null);
    if (restData) {
      applyRestaurantTheme(restData);
      document.title = `${restData.name} | Painel Admin`;
    }
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setIsLoading(false);
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        const {
          data: { session: initialSession },
        } = await client.auth.getSession();

        if (!mounted) return;
        setSession(initialSession);

        if (initialSession?.user) {
          await loadAdminProfile(initialSession.user.id);
        } else {
          setAdminProfile(null);
          setRestaurant(null);
          setProfileError(null);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    void init();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);

      if (nextSession?.user) {
        setIsLoading(true);
        void loadAdminProfile(nextSession.user.id).finally(() => {
          if (mounted) setIsLoading(false);
        });
      } else {
        setAdminProfile(null);
        setRestaurant(null);
        setProfileError(null);
        setIsLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadAdminProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return { error: 'Supabase não configurado neste ambiente.' };
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { error: translateAuthError(error.message) };
    }
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setAdminProfile(null);
    setRestaurant(null);
    setProfileError(null);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    if (!supabase) {
      return { error: 'Supabase não configurado neste ambiente.' };
    }
    const redirectTo = `${window.location.origin}/admin/redefinir-senha`;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });
    if (error) {
      return { error: translateAuthError(error.message) };
    }
    return { error: null };
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (!supabase) {
      return { error: 'Supabase não configurado neste ambiente.' };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return { error: translateAuthError(error.message) };
    }
    return { error: null };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadAdminProfile(session.user.id);
    }
  }, [session, loadAdminProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      adminProfile,
      restaurant,
      isLoading,
      isAuthorizedAdmin: Boolean(session?.user && adminProfile?.active),
      profileError,
      signIn,
      signOut,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
    }),
    [
      session,
      adminProfile,
      restaurant,
      isLoading,
      profileError,
      signIn,
      signOut,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de <AuthProvider>.');
  }
  return ctx;
}
