# Arquitetura do Sistema

## 1. Visão Geral

O sistema foi concebido como uma **aplicação web totalmente independente**, sem compartilhamento de banco de dados, autenticação, usuários, tokens ou infraestrutura com o SaaS legado que serviu apenas como referência inicial.

## 2. Decisões Principais

- **React + TypeScript + Vite:** aplicação tipada, modular, leve e de fácil manutenção.
- **Tailwind CSS v4 + Tokens em 2 Camadas (`src/styles/index.css`):** permite personalização dinâmica das cores pelo proprietário (`#173D32`, `#C9A45C`, `#FFFFFF`, `#F7F7F2` como padrão inicial).
- **Supabase como BaaS:** PostgreSQL com RLS restritiva e RPCs transacionais `SECURITY DEFINER` (`SET search_path = public`).
- **Isolamento de PII:** o portal público **nunca** consulta a tabela `reservations` diretamente; toda leitura pública usa RPCs agregadas que retornam apenas disponibilidade/vagas.
- **Preparado para expansão:** todas as tabelas principais carregam `restaurant_id`, permitindo evoluir para multi-unidade no futuro sem refatorar o schema.
- **Nomes de arquivo em lowercase:** evita quebras de importação entre Windows (case-insensitive) e Linux/Vercel (case-sensitive).

## 3. Organização de Diretórios

```text
src/
├── components/
│   ├── layout/      # PublicLayout, AdminLayout, ProtectedRoute
│   ├── shared/      # PageHeader, StatCard, StatusBadge, Loading/Empty/ErrorState
│   └── ui/          # Primitivos acessíveis (Button, Card, Input, Dialog, Table, Tabs, Switch...)
├── features/        # Módulos por domínio (criados progressivamente nas Etapas 2–14)
├── lib/             # Env, cliente Supabase, formatadores, WhatsApp, constantes
├── pages/
│   ├── public/      # BookingHomePage, PrivacyPolicyPage
│   └── admin/       # AdminLoginPage e rotas protegidas
├── styles/
│   └── index.css    # Tokens semânticos e tema padrão
├── App.tsx          # Rotas e Toaster global
└── main.tsx         # Bootstrap React + QueryClientProvider
```

## 4. Segurança e LGPD

- Credenciais carregadas exclusivamente por variáveis de ambiente (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- Nenhuma política RLS pública com `USING (true)` em tabelas contendo dados pessoais.
- Views administrativas criadas sempre com `WITH (security_invoker = true)`.
- Headers de segurança HTTP configurados em `vercel.json` (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- Proteção contra formula injection em exportação CSV (`escapeCsvCell`).
- Link de WhatsApp (`buildWhatsAppLink`) apenas abre a conversa preenchida — nunca afirma envio automático.

## 5. Estratégia de Concorrência (Etapa 6)

- `pg_advisory_xact_lock(hashtext(restaurant_id || ':' || reservation_date))` nas RPCs de criação, edição e aprovação para serializar operações concorrentes da mesma data.
- `EXCLUDE USING gist` parcial em `(table_id, tstzrange(start_at, end_at, '[)'))` para impedir sobreposição de mesas individuais no Modo B.
- `idempotency_key` única por restaurante para impedir duplicidade por duplo clique ou falha de rede.
