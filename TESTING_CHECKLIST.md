# Checklist de Testes — 20 Cenários Obrigatórios

> **Transparência:** os testes unitários automatizados (`npm test`) validam a lógica pura (horários, regras A/B/C, sweep-line, bloqueios, exceções, edição, formatadores, CSV e WhatsApp). Os testes **de ponta a ponta** com Supabase real, concorrência em duas abas e dispositivos móveis devem ser executados no ambiente de homologação (`donaivonereserva` + `db_reserva_mesas`).

## Resumo dos 20 Cenários

| # | Cenário | Cobertura automatizada (`vitest`) | Como validar na homologação (manual) |
| --- | --- | --- | --- |
| 1 | **Reserva válida** | `availability-evaluator.test.ts` | No portal `/`, escolher data verde, horário, pessoas, ambiente, preencher dados, aceitar LGPD e confirmar recebimento do protocolo `RSV-...`. |
| 2 | **Data bloqueada** | `availability-evaluator.test.ts` | Criar bloqueio de dia inteiro em `/admin/bloqueios` e confirmar que o dia fica **cinza** e bloqueado no calendário público. |
| 3 | **Horário indisponível** | `schedule-utils.test.ts` + `availability-evaluator.test.ts` | Configurar turno `11:00–15:00` (duração 120 min) e validar que horários após `13:00` não aparecem disponíveis. |
| 4 | **Localização desativada** | SQL `check_slot_availability` (`status = 'active'`) | Desativar um ambiente em `/admin/localizacoes` e confirmar que ele some imediatamente do formulário público (e reservas futuras não são canceladas). |
| 5 | **Limite de reservas (Exemplo A)** | ✅ `availability-evaluator.test.ts` | Ativar máx. 4 reservas/dia, criar 4 reservas (20+10+5+5) e tentar a 5ª — deve ser rejeitada. |
| 6 | **Limite de pessoas (Exemplo B)** | ✅ `availability-evaluator.test.ts` | Com 40 pessoas/dia e 30 reservadas (20+10), tentar +15 (rejeitada) e +10 (aceita). |
| 7 | **Capacidade simultânea (Exemplo C)** | ✅ `availability-evaluator.test.ts` | Com limite 40 e duas reservas `12:00–14:00` (20+20), tentar `12:30` (rejeitada) e `14:00` (aceita). |
| 8 | **Limite individual por reserva** | ✅ `availability-evaluator.test.ts` | Com máx. 20 pessoas/reserva, tentar reservar para 21 pessoas — deve ser rejeitada. |
| 9 | **Reservas concorrentes (race condition)** | SQL `pg_advisory_xact_lock` + `EXCLUDE USING gist` | Abrir duas abas anônimas no último horário/vaga e clicar em *Solicitar reserva* ao mesmo tempo: apenas 1 deve ter sucesso; a outra recebe erro e recarrega os horários. |
| 10 | **Edição de reserva** | ✅ `availability-evaluator.test.ts` (`excludeReservationId`) | Editar data/horário/pessoas em `/admin/reservas` — deve revalidar sob lock e registrar no histórico. |
| 11 | **Cancelamento** | ✅ `availability-evaluator.test.ts` (ignora `cancelled`) | Cancelar uma reserva com motivo e confirmar que a vaga volta imediatamente ao calendário público. |
| 12 | **Aprovação manual** | SQL `admin_approve_reservation` | No modo *manual*, criar reserva (nasce `pending`), clicar em *Aprovar (revalidar)* em `/admin/reservas` e confirmar mudança para `confirmed`. |
| 13 | **Expiração de pendente** | ✅ `availability-evaluator.test.ts` (ignora `expiresAtMs <= nowMs`) | Reduzir `pending_expiration_minutes` (ou ajustar `expires_at` no SQL Editor para o passado) e consultar o calendário — status vira `expired` e vaga é liberada. |
| 14 | **Acesso não autorizado** | RLS + `ProtectedRoute` | Em aba anônima, acessar `/admin` (deve redirecionar para `/admin/login`). Testar `SELECT * FROM reservations` via chave pública/anon — deve retornar vazio/negado. |
| 15 | **Persistência** | Supabase PostgreSQL | Recarregar página (`F5`) e sair/entrar novamente — todas as configurações, localizações, horários, bloqueios e reservas permanecem salvos. |
| 16 | **Responsividade (mobile)** | Layout mobile-first | Testar em Android e iPhone (ou DevTools 375px): calendário, seletores, formulário, drawer do menu admin e tabelas sem rolagem horizontal quebrada. |
| 17 | **Configurações dinâmicas** | `theme.ts` | Alterar nome, logo, cores e WhatsApp em `/admin/configuracoes` e conferir reflexo imediato no portal público. |
| 18 | **Bloqueios com reservas existentes** | UI `BlockDialog` + SQL | Tentar bloquear data/horário que já possui reserva ativa — deve exibir alerta amarelo sem cancelar automaticamente. |
| 19 | **Falhas de conexão** | Tratamento `try/catch` + `ErrorState` | Desabilitar internet (Offline no DevTools) e tentar enviar ou recarregar — deve exibir mensagem amigável em PT-BR e botão de tentar novamente. |
| 20 | **Envios duplicados (idempotência)** | SQL `idempotency_key` UNIQUE | Clicar rapidamente duas vezes no botão de enviar reserva — apenas 1 registro é criado no banco. |

## Comandos Locais de Verificação

```bash
npm test
npm run typecheck
npm run build
```

## Migrations que Devem Estar Aplicadas no Supabase (`db_reserva_mesas`)

1. `20261228000001_initial_schema.sql`
2. `20261228000002_bootstrap_restaurant.sql`
3. `20261228000003_storage_and_settings.sql`
4. `20261228000004_availability_engine.sql` (versão corrigida com `gen_random_uuid()`)
5. `20261228000005_lgpd_and_security.sql`
