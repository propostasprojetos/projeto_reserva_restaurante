# Changelog

Todas as mudanças relevantes deste projeto serão registradas neste arquivo.

## [0.1.0] - 2026-12-28

### Adicionado
- Estrutura inicial independente em React 18, TypeScript, Vite 6 e Tailwind CSS v4.
- Tokens de design em 2 camadas com paleta inicial `#173D32`, `#C9A45C`, `#FFFFFF` e `#F7F7F2`.
- Primitivos de UI acessíveis e responsivos em `src/components/ui/` (lowercase).
- Componentes compartilhados (`PageHeader`, `StatCard`, `StatusBadge`, `LoadingState`, `EmptyState`, `ErrorState`).
- Layouts `PublicLayout`, `AdminLayout` (sidebar desktop + drawer mobile) e `ProtectedRoute`.
- Páginas iniciais: portal público (`/`), política de privacidade (`/privacidade`), login administrativo (`/admin/login`) e estrutura navegável de `/admin/*`.
- Utilitários base (`supabase.ts`, `env.ts`, `formatters.ts`, `whatsapp.ts`, `constants.ts`).
- Configuração `vercel.json` para SPA e headers de segurança HTTP.
- Documentação inicial: `README.md`, `ARCHITECTURE.md`, `DATABASE.md`, `BUSINESS_RULES.md`, `PROJECT_STATUS.md`, `CHANGELOG.md`.

### Corrigido
- Adicionado `"react-dom": "^18.3.1"` explicitamente em `package.json` para evitar conflito de peer dependency com `react-dom@19`.

### Validado
- `npm install`, `npm run typecheck` e `npm run build` executados com sucesso (Node v26.15.1, npm 11.21.3, Vite v6.4.6).

### Removido
- Arquivos legados do SaaS de referência (com autorização do usuário e backup externo), garantindo independência total do novo projeto e ausência de credenciais antigas.
