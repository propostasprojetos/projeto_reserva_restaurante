import { CalendarDays, Clock, MapPin, MessageCircle, Phone, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { usePublicRestaurant } from '@/features/settings/use-public-restaurant';
import { AVAILABILITY_STATUS_META } from '@/lib/constants';
import { buildWhatsAppLink } from '@/lib/whatsapp';

const LEGEND_ITEMS = [
  AVAILABILITY_STATUS_META.available,
  AVAILABILITY_STATUS_META.low,
  AVAILABILITY_STATUS_META.full,
  AVAILABILITY_STATUS_META.closed,
];

export function BookingHomePage() {
  const { data: restaurant } = usePublicRestaurant();
  const displayName = restaurant?.name ?? 'Dona Ivone Butiquim';
  const whatsappUrl = restaurant?.whatsapp_number
    ? buildWhatsAppLink(
        restaurant.whatsapp_number,
        `Olá! Gostaria de informações sobre reservas no ${displayName}.`
      )
    : null;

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
            {displayName}
          </Badge>
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-5xl">
            Sua mesa reservada com conforto e praticidade.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-primary-foreground/85 sm:text-base">
            {restaurant?.description?.trim()
              ? restaurant.description
              : 'Consulte a disponibilidade real do restaurante, escolha a data, o horário, a quantidade de pessoas e o ambiente ideal para sua experiência.'}
          </p>

          {(restaurant?.address || restaurant?.phone) && (
            <div className="mt-5 flex flex-wrap gap-4 text-xs text-primary-foreground/80">
              {restaurant.address && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {restaurant.address}
                </span>
              )}
              {restaurant.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {restaurant.phone}
                </span>
              )}
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {whatsappUrl && (
              <Button asChild variant="accent" size="lg">
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Falar no WhatsApp
                </a>
              </Button>
            )}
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

      {/* Informações & legenda */}
      <section className="mt-8 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" />
              Calendário e Formulário de Reserva
            </CardTitle>
            <CardDescription>
              A consulta real de disponibilidade e o formulário de solicitação serão ativados nas
              Etapas 6 a 8 — nenhuma vaga simulada é exibida.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  icon: Clock,
                  title: 'Horários reais',
                  desc: 'Múltiplos turnos por dia e antecedência configurável.',
                },
                {
                  icon: Users,
                  title: 'Capacidade flexível',
                  desc: 'Controle por reserva, por dia, horário e simultaneidade.',
                },
                {
                  icon: MapPin,
                  title: 'Ambientes dinâmicos',
                  desc: 'Localizações e mesas gerenciadas pelo restaurante.',
                },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="rounded-2xl border border-border bg-background p-4">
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
              O botão de WhatsApp apenas abre uma conversa com a mensagem preenchida; o envio é
              sempre realizado pelo próprio cliente.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
