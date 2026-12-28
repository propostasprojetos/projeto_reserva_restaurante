import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { usePublicRestaurant } from '@/features/settings/use-public-restaurant';

export function PrivacyPolicyPage() {
  const { data: restaurant } = usePublicRestaurant();
  const displayName = restaurant?.name ?? 'Dona Ivone Butiquim';

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Button asChild variant="ghost" size="sm" className="mb-6">
        <Link to="/">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para o início
        </Link>
      </Button>

      <Card>
        <CardHeader className="border-b border-border pb-6">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle className="font-serif text-2xl sm:text-3xl">
            Aviso e Política de Privacidade (LGPD)
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Transparência sobre coleta, uso e proteção dos dados pessoais nas reservas.
          </p>
        </CardHeader>
        <CardContent className="space-y-6 pt-6 text-sm leading-relaxed text-foreground/90">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-primary">1. Quais dados coletamos</h2>
            <p>
              Para registrar e gerenciar uma reserva, o sistema solicita: nome completo, telefone
              com WhatsApp, e-mail (opcional), data, horário, quantidade de pessoas, localização
              preferida e observações adicionais enviadas voluntariamente por você.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-primary">2. Finalidade do uso</h2>
            <p>
              Os dados são utilizados exclusivamente para confirmar a disponibilidade, registrar o
              protocolo da reserva, comunicar alterações ou cancelamentos e apoiar o atendimento
              presencial no restaurante. Não vendemos nem compartilhamos seus dados com terceiros
              para fins publicitários.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-primary">
              3. Segurança e consultas públicas
            </h2>
            <p>
              A consulta pública de datas e horários disponíveis retorna apenas informações
              agregadas de ocupação. Nenhum nome, telefone, e-mail ou observação de cliente é
              exposto publicamente. O acesso aos detalhes completos é restrito aos administradores
              autenticados do restaurante.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-primary">
              4. Retenção e direitos do titular
            </h2>
            <p>
              Em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você pode
              solicitar confirmação de tratamento, correção, exportação ou exclusão/anonimização
              dos seus dados pessoais entrando em contato diretamente com o restaurante.
            </p>
          </section>

          {restaurant?.privacy_policy_text?.trim() ? (
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-primary">
                5. Informações do controlador ({displayName})
              </h2>
              <p className="whitespace-pre-wrap">{restaurant.privacy_policy_text}</p>
            </section>
          ) : (
            <p className="rounded-xl border border-border bg-background p-4 text-xs text-muted-foreground">
              {displayName} poderá complementar esta política com razão social, CNPJ, endereço e
              canal oficial de contato do encarregado de dados nas configurações do painel.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
