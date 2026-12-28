import { CalendarDays, Clock, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AVAILABILITY_STATUS_META } from '@/lib/constants';
import { env } from '@/lib/env';

const LEGEND_ITEMS = [
  AVAILABILITY_STATUS_META.available,
  AVAILABILITY_STATUS_META.low,
  AVAILABILITY_STATUS_META.full,
  AVAILABILITY_STATUS_META.closed,
];

export function BookingHomePage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-primary px-6 py-12 text-primary-foreground shadow-sm sm:px-12 sm:py-16">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/15 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative max-w-2xl">
          <Badge className="mb-4 border-accent/30 bg-accent/20 text-accent">
            Reservas online
          </Badge>
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-5xl">
            Sua mesa reservada com conforto e praticidade.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-primary-foreground/80 sm:text-base">
            Consulte a disponibilidade real do restaurante, escolha a data, o horário, a
            quantidade de pessoas e o ambiente ideal para sua experiência.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild variant="accent" size="lg">
              <Link to="/privacidade">Política de Privacidade</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="border-primary-foreground/25 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
            >
              <Link to="/admin/login">Acesso administrativo</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Status da estrutura inicial */}
      <section className="mt-8 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" />
              Calendário e Formulário de Reserva
            </CardTitle>
            <CardDescription>
              {env.isSupabaseConfigured
                ? 'Conectado ao ambiente Supabase. Os módulos públicos de disponibilidade e reserva serão ativados nas Etapas 6 a 8.'
                : 'Base da aplicação criada (Etapa 1). Nenhuma disponibilidade simulada está sendo exibida — o calendário real será conectado na Etapa 2 (Supabase) e ativado nas Etapas 6 a 8.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { icon: Clock, title: 'Horários reais', desc: 'Múltiplos turnos por dia e antecedência configurável.' },
                { icon: Users, title: 'Capacidade flexível', desc: 'Controle por reserva, por dia, horário e simultaneidade.' },
                { icon: MapPin, title: 'Ambientes dinâmicos', desc: 'Localizações e mesas gerenciadas pelo restaurante.' },
              ].map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-border bg-background p-4"
                >
                  <Icon className="h-4 w-4 text-accent mb-2" aria-hidden="true" />
                  <p className="text-sm font-semibold text-foreground">{title}</p>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-border bg-background/70 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Legenda de disponibilidade do calendário
              </p>
              <div className="flex flex-wrap gap-2">
                {LEGEND_ITEMS.map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${item.badgeClass}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${item.dotClass}`} aria-hidden="true" />
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
              Privacidade e Dados
            </CardTitle>
            <CardDescription>
              Em conformidade com a LGPD, seus dados pessoais nunca são expostos em consultas
              públicas de disponibilidade.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-muted-foreground space-y-3">
            <p>
              Nome, telefone/WhatsApp e e-mail opcional serão utilizados exclusivamente para
              identificar, confirmar e atender sua reserva.
            </p>
            <p>
              O botão de WhatsApp (Etapa 13) abrirá uma conversa com a mensagem preenchida; o
              envio é sempre feito pelo próprio cliente.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
