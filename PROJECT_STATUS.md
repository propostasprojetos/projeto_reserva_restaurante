# Status do Projeto

> Última atualização: 2026-12-28

## Etapa Atual
**Etapa 1: Análise e Estrutura Inicial** — **concluída e validada** (`npm install`, `npm run typecheck` e `npm run build` passaram sem erros). Aguardando dados do novo projeto Supabase para iniciar a **Etapa 2**.

## Etapas Concluídas / Em Andamento

- [x] Análise do código legado de referência e relatório de reaproveitamento
- [x] Limpeza dos arquivos desnecessários do SaaS antigo (preservando `.git`, `.gitattributes`, `.vscode`)
- [x] Criação da estrutura React + TypeScript + Vite + Tailwind CSS v4
- [x] Criação de tokens de design em 2 camadas (`#173D32`, `#C9A45C`, `#FFFFFF`, `#F7F7F2`)
- [x] Criação dos primitivos de UI reutilizáveis em `src/components/ui/` (lowercase para Linux/Vercel)
- [x] Criação dos layouts (`PublicLayout`, `AdminLayout`, `ProtectedRoute`), rotas públicas e administrativas
- [x] Criação da documentação obrigatória (`README.md`, `ARCHITECTURE.md`, `DATABASE.md`, `BUSINESS_RULES.md`, `PROJECT_STATUS.md`, `CHANGELOG.md`)
- [x] Validação de `npm install`, `npm run typecheck` e `npm run build`

## Roteiro das 16 Etapas

1. **[Concluída]** Análise e estrutura inicial
2. **[Pendente]** Supabase e autenticação
3. **[Pendente]** Configurações do restaurante
4. **[Pendente]** Localizações e mesas
5. **[Pendente]** Horários de funcionamento
6. **[Pendente]** Motor de disponibilidade
7. **[Pendente]** Calendário público
8. **[Pendente]** Formulário de reserva
9. **[Pendente]** Gerenciamento de reservas
10. **[Pendente]** Aprovação manual e automática
11. **[Pendente]** Bloqueios e exceções
12. **[Pendente]** Dashboard e relatórios
13. **[Pendente]** WhatsApp
14. **[Pendente]** Segurança e LGPD
15. **[Pendente]** Testes completos
16. **[Pendente]** Publicação na Vercel

## Arquivos Criados na Etapa 1

- Configuração: `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`, `index.html`, `vercel.json`
- Estilos: `src/styles/index.css`
- Libs: `src/lib/utils.ts`, `env.ts`, `supabase.ts`, `constants.ts`, `formatters.ts`, `whatsapp.ts`
- UI: `src/components/ui/{button,card,input,textarea,label,badge,switch,dialog,table,tabs,skeleton,separator}.tsx`
- Shared: `src/components/shared/{page-header,stat-card,state-views,status-badge}.tsx`
- Layouts: `src/components/layout/{public-layout,admin-layout,protected-route}.tsx`
- Páginas: `src/pages/public/{booking-home-page,privacy-policy-page}.tsx`, `src/pages/admin/{admin-login-page,admin-module-placeholder-page}.tsx`, `src/pages/not-found-page.tsx`
- Entrada: `src/App.tsx`, `src/main.tsx`, `src/vite-env.d.ts`

## Decisões Importantes

- Aplicação 100% independente do SaaS antigo (nenhuma credencial ou arquivo sensível transportado).
- Nomes de arquivo em lowercase em `src/components/ui/` para evitar erros case-sensitive na Vercel.
- Nenhum login simulado ou dado fictício de disponibilidade foi criado.

## Pendências / Bloqueios Atuais

- **Etapa 2:** criação de um novo projeto Supabase independente pelo proprietário/usuário e preenchimento de `.env.local` (`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`).
- **Observação de dependências:** `npm audit` reportou 4 alertas (1 moderado, 1 alto, 2 críticos) e aviso de `recharts@2.x` depreciado; revisar quando formos conectar o dashboard/testes (sem rodar `--force` às cegas).

## Próximos Passos

1. Receber as configurações do novo projeto Supabase (ou criar as migrations primeiro para execução no SQL Editor).
2. Iniciar a **Etapa 2: Supabase e Autenticação**.
