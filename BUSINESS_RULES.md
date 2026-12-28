# Regras de Negócio — Motor de Reservas

Todas as regras abaixo serão validadas no **backend (PostgreSQL)** em todas as criações, edições e aprovações. O frontend apenas exibe a disponibilidade retornada pelo servidor.

## 1. Status de Reservas

| Código | Rótulo (PT-BR) | Consome capacidade? |
| --- | --- | --- |
| `pending` | Pendente | **Sim**, enquanto não expirada (`expires_at > now()`). |
| `confirmed` | Confirmada | **Sim**. |
| `completed` | Concluída | Sim (registro histórico do período ocupado). |
| `cancelled` | Cancelada | **Não**. |
| `no_show` | Não compareceu | Não libera retroativamente, mas não ocupa futuro. |
| `expired` | Expirada | **Não**. |

## 2. Regras Flexíveis de Capacidade (Ativáveis Individualmente)

Todas as regras ativas são verificadas **simultaneamente**:

1. **Máximo de reservas por dia** (`max_reservations_per_day`)
2. **Máximo de pessoas por dia** (`max_guests_per_day`)
3. **Máximo de pessoas por reserva** (`max_guests_per_reservation`)
4. **Máximo de reservas por horário** (`max_reservations_per_slot`)
5. **Capacidade simultânea** (`max_concurrent_guests`) — considera interseção real dos intervalos `[start_at, end_at)`
6. **Capacidade por localização** (Modo A: soma de pessoas na localização durante o intervalo)
7. **Mesas individuais** (Modo B: impede sobreposição na mesma mesa via `EXCLUDE USING gist` e respeita lugares físicos)
8. **Exceções por data** — sobrescrevem **apenas** a regra especificada naquela data, mantendo os demais limites ativos

## 3. Horários e Bloqueios

- Suporte a múltiplos turnos por dia da semana (ex.: almoço e jantar).
- Nenhuma reserva fora dos horários configurados ou fora da janela de antecedência mínima/máxima (avaliada no fuso horário do restaurante).
- Bloqueios (dia inteiro, horário, período ou localização) refletem imediatamente no calendário e impedem novas reservas.
- Bloqueios **não** cancelam reservas já confirmadas automaticamente; o admin recebe alerta dos registros impactados.

## 4. Aprovação e Expiração

- **Modo automático:** reservas válidas nascem com status `confirmed`.
- **Modo manual:** reservas válidas nascem com status `pending` e `expires_at = now() + pending_expiration_minutes`.
- Antes de consultar disponibilidade ou aprovar, reservas pendentes vencidas são marcadas como `expired`.
- A aprovação manual revalida todas as regras sob advisory lock antes de confirmar.

## 5. Indicadores do Calendário Público

- **Verde (`available`):** há disponibilidade dentro das regras.
- **Amarelo (`low`):** poucas vagas restantes (limiar configurável na Etapa 6).
- **Vermelho (`full`):** capacidade esgotada para os filtros escolhidos.
- **Cinza (`closed`):** dia fechado, bloqueado ou fora da janela de antecedência.

## 6. WhatsApp

- Inicialmente integração via link `https://wa.me/{numero_internacional}?text=...` com protocolo, nome, data, horário, pessoas, localização e status.
- A interface nunca informa envio automático quando apenas abriu o link.
