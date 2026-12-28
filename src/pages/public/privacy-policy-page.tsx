import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { usePublicRestaurant } from '@/features/settings/use-public-restaurant';
import { supabase } from '@/lib/supabase';

export function PrivacyPolicyPage() {
  const { data: restaurant } = usePublicRestaurant();
  const displayName = restaurant?.name ?? 'Dona Ivone Butiquim';

  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [requestType, setRequestType] = useState<
    'access' | 'correction' | 'anonymization' | 'deletion' | 'other'
  >('access');
  const [notes, setNotes] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (honeypot) return;
    if (!restaurant?.id || !supabase) {
      toast.error('Serviço temporariamente indisponível.');
      return;
    }
    if (name.trim().length < 3 || contact.trim().length < 6) {
      toast.error('Informe seu nome completo e um e-mail ou telefone válido.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc('submit_privacy_request', {
        p_restaurant_id: restaurant.id,
        p_requester_name: name.trim(),
        p_contact: contact.trim(),
        p_request_type: requestType,
        p_notes: notes.trim() || null,
      });
      if (error) throw error;
      if (!data?.ok) {
        toast.error(data?.message ?? 'Não foi possível registrar sua solicitação.');
        return;
      }
      setSent(true);
      setName('');
      setContact('');
      setNotes('');
      toast.success('Solicitação registrada com sucesso.');
    } catch {
      toast.error('Erro ao enviar solicitação. Tente novamente em alguns instantes.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14 space-y-6">
      <Button asChild variant="ghost" size="sm">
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
              dos seus dados pessoais pelo formulário abaixo ou diretamente com o restaurante.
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

      {/* Formulário público para solicitação do titular */}
      {restaurant && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Canal de solicitação do titular (LGPD)</CardTitle>
            <CardDescription>
              Envie um pedido referente aos seus dados pessoais cadastrados no {displayName}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sent ? (
              <div className="flex items-start gap-3 rounded-xl border border-available-border bg-available-bg p-4 text-sm text-available-text">
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Solicitação registrada com sucesso!</p>
                  <p className="mt-1 text-xs">
                    A equipe do restaurante retornará pelo contato informado.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 bg-card"
                    onClick={() => setSent(false)}
                  >
                    Enviar nova solicitação
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleRequestSubmit(e)} className="space-y-4">
                <div className="hidden" aria-hidden="true">
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="lgpd-name">Seu nome completo *</Label>
                    <Input
                      id="lgpd-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lgpd-contact">E-mail ou WhatsApp para retorno *</Label>
                    <Input
                      id="lgpd-contact"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lgpd-type">Tipo de solicitação</Label>
                  <select
                    id="lgpd-type"
                    value={requestType}
                    onChange={(e) =>
                      setRequestType(
                        e.target.value as
                          | 'access'
                          | 'correction'
                          | 'anonymization'
                          | 'deletion'
                          | 'other'
                      )
                    }
                    className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                  >
                    <option value="access">Confirmação e acesso aos meus dados</option>
                    <option value="correction">Correção de dados</option>
                    <option value="anonymization">Anonimização</option>
                    <option value="deletion">Exclusão de dados</option>
                    <option value="other">Outro assunto de privacidade</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lgpd-notes">Detalhes (opcional)</Label>
                  <Textarea
                    id="lgpd-notes"
                    placeholder="Se desejar, informe o número do protocolo ou detalhe o pedido."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="min-h-20"
                  />
                </div>

                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Enviar solicitação
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
