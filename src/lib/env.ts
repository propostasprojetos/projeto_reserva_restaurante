const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

export const env = {
  supabaseUrl,
  supabaseAnonKey,
  isSupabaseConfigured: Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      !supabaseUrl.includes('SEU-PROJETO-SUPABASE') &&
      !supabaseAnonKey.includes('SUA_CHAVE_ANON_PUBLICA')
  ),
} as const;
