import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  DatabaseZap,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { FieldLabel, TabIntro } from '@/components/shared/help-tip';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/state-views';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-context';
import { formatDateTimeInTimezone } from '@/features/reservations/reservation-helpers';
import type { AuditLogRow, PrivacyRequestRow } from '@/lib/database.types';
import { formatDateBR } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';

const REQUEST_TYPE_LABELS: Record<PrivacyRequestRow['request_type'], string> = {
  access: 'Acesso aos dados',
  correction: 'Correção',
  anonymization: 'Anonimização',
  deletion: 'Exclusão',
  other: 'Outro',
};

const REQUEST_STATUS_META: Record<
  PrivacyRequestRow['status'],
  { label: string; badgeClass: string }
> = {
  open: {
    label: 'Aberta',
    badgeClass: 'bg-low-bg text-low-text border-low-border',
  },
  in_progress: {
    label: 'Em análise',
    badgeClass: 'bg-primary/10 text-primary border-primary/20',
  },
  resolved: {
    label: 'Atendida',
    badgeClass: 'bg-available-bg text-available-text border-available-border',
  },
  rejected: {
    label: 'Recusada',
    badgeClass: 'bg-full-bg text-full-text border-full-border',
  },
};

const ACTION_LABELS: Record<string, string> = {
  'settings.updated': 'Configurações atualizadas',
  'settings.logo_updated': 'Logotipo atualizado',
  'settings.logo_removed': 'Logotipo removido',
  'location.created': 'Localização criada',
  'location.updated': 'Localização editada',
  'location.inactive': 'Localização desativada',
  'location.active': 'Localização reativada',
  'location.archived': 'Localização arquivada',
  'table.created': 'Mesa criada',
  'table.updated': 'Mesa editada',
  'table.inactive': 'Mesa desativada',
  'table.active': 'Mesa reativada',
  'table.archived': 'Mesa arquivada',
  'schedule.updated': 'Horários atualizados',
  'capacity_rules.updated': 'Regras de capacidade salvas',
  'reservation.created_admin': 'Reserva criada (admin)',
  'reservation.updated': 'Reserva editada',
  'reservation.approved': 'Reserva aprovada',
  'reservation.confirmed': 'Reserva confirmada',
  'reservation.cancelled': 'Reserva cancelada',
  'reservation.completed': 'Comparecimento registrado',
  'reservation.no_show': 'Não compareceu',
  'block.created': 'Bloqueio criado',
  'block.reopened': 'Período reaberto',
  'block.reactivated': 'Bloqueio reativado',
  'block.deleted': 'Bloqueio excluído',
  'rule_exception.created': 'Exceção por data criada',
  'lgpd.request_created': 'Solicitação LGPD registrada',
  'lgpd.request_updated': 'Solicitação LGPD atualizada',
  'lgpd.anonymization_executed': 'Anonimização LGPD executada',
};

export function AdminAuditPage() {
  const { restaurant, adminProfile } = useAuth();
  const queryClient = useQueryClient();
  const timezone = restaurant?.timezone ?? 'America/Sao_Paulo';

  const [logSearch, setLogSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const [newReqOpen, setNewReqOpen] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqContact, setReqContact] = useState('');
  const [reqType, setReqType] = useState<PrivacyRequestRow['request_type']>('access');
  const [reqNotes, setReqNotes] = useState('');
  const [savingReq, setSavingReq] = useState(false);

  const [simResult, setSimResult] = useState<{
    retention_days: number;
    cutoff_date: string;
    affected_count: number;
  } | null>(null);
  const [retentionBusy, setRetentionBusy] = useState(false);

  const logsQuery = useQuery<AuditLogRow[]>({
    queryKey: ['audit-logs', restaurant?.id],
    enabled: Boolean(restaurant?.id),
    queryFn: async () => {
      if (!restaurant?.id) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('audit_logs')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;
      return data ?? [];
    },
  });

  const privacyQuery = useQuery<PrivacyRequestRow[]>({
    queryKey: ['privacy-requests', restaurant?.id],
    enabled: Boolean(restaurant?.id),
    queryFn: async () => {
      if (!restaurant?.id) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('privacy_requests')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return (logsQuery.data ?? []).filter((log) => {
      const matchEntity = entityFilter === 'all' || log.entity_type === entityFilter;
      if (!matchEntity) return false;
      if (!q) return true;
      const friendly = (ACTION_LABELS[log.action] ?? log.action).toLowerCase();
      return (
        friendly.includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.entity_type.toLowerCase().includes(q) ||
        JSON.stringify(log.metadata ?? {}).toLowerCase().includes(q)
      );
    });
  }, [logsQuery.data, entityFilter, logSearch]);

  if (!restaurant || !adminProfile) {
    return <LoadingState label="Carregando auditoria e LGPD..." />;
  }

  const isOwner = adminProfile.role === 'owner';
  const canManageRequests = adminProfile.role === 'owner' || adminProfile.role === 'manager';

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reqName.trim().length < 3 || reqContact.trim().length < 6) {
      toast.error('Informe nome completo e um contato válido do titular.');
      return;
    }

    setSavingReq(true);
    try {
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('privacy_requests')
        .insert({
          restaurant_id: restaurant.id,
          requester_name: reqName.trim(),
          requester_contact: reqContact.trim(),
          request_type: reqType,
          status: 'open',
          notes: reqNotes.trim() || null,
          handled_by: adminProfile.id,
        })
        .select('id')
        .single();

      if (error) throw error;

      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'lgpd.request_created',
        entity_type: 'privacy_requests',
        entity_id: data.id,
        metadata: { request_type: reqType },
      });

      toast.success('Solicitação LGPD registrada.');
      setNewReqOpen(false);
      setReqName('');
      setReqContact('');
      setReqNotes('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['privacy-requests', restaurant.id] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs', restaurant.id] }),
      ]);
    } catch {
      toast.error('Erro ao registrar solicitação.');
    } finally {
      setSavingReq(false);
    }
  };

  const handleUpdateRequestStatus = async (
    req: PrivacyRequestRow,
    nextStatus: PrivacyRequestRow['status']
  ) => {
    const sb = requireSupabase();
    const { error } = await sb
      .from('privacy_requests')
      .update({
        status: nextStatus,
        handled_by: adminProfile.id,
        resolved_at: nextStatus === 'resolved' || nextStatus === 'rejected' ? new Date().toISOString() : null,
      })
      .eq('id', req.id);

    if (error) {
      toast.error('Não foi possível atualizar a solicitação.');
      return;
    }

    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: 'lgpd.request_updated',
      entity_type: 'privacy_requests',
      entity_id: req.id,
      metadata: { previous_status: req.status, new_status: nextStatus },
    });

    toast.success(`Solicitação marcada como "${REQUEST_STATUS_META[nextStatus].label}".`);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['privacy-requests', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['audit-logs', restaurant.id] }),
    ]);
  };

  const runRetention = async (dryRun: boolean) => {
    if (!isOwner) {
      toast.error('Apenas o proprietário pode executar a anonimização de dados.');
      return;
    }

    if (
      !dryRun &&
      !window.confirm(
        `Confirmar anonimização irreversível dos dados pessoais de ${simResult?.affected_count ?? 0} reserva(s) encerrada(s) anteriores a ${simResult ? formatDateBR(simResult.cutoff_date) : 'o prazo'}?\n\nAs estatísticas de data, horário, pessoas e localização serão preservadas.`
      )
    ) {
      return;
    }

    setRetentionBusy(true);
    try {
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('admin_anonymize_expired_data', {
        p_restaurant_id: restaurant.id,
        p_dry_run: dryRun,
      });

      if (error) throw error;
      if (!data?.ok) {
        toast.error(data?.message ?? 'Operação não permitida.');
        return;
      }

      if (dryRun) {
        setSimResult({
          retention_days: data.retention_days ?? restaurant.data_retention_days,
          cutoff_date: data.cutoff_date ?? '',
          affected_count: data.affected_count ?? 0,
        });
        toast.info(`Simulação concluída: ${data.affected_count ?? 0} registro(s) elegível(is).`);
      } else {
        toast.success(`${data.affected_count ?? 0} reserva(s) anonimizada(s) com sucesso.`);
        setSimResult(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['audit-logs', restaurant.id] }),
          queryClient.invalidateQueries({ queryKey: ['admin-reservations'] }),
        ]);
      }
    } catch {
      toast.error('Erro ao executar. Verifique se a migration 0005 foi aplicada no Supabase.');
    } finally {
      setRetentionBusy(false);
    }
  };

  const openRequestsCount = (privacyQuery.data ?? []).filter(
    (r) => r.status === 'open' || r.status === 'in_progress'
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Auditoria e LGPD"
        description="Rastreabilidade de alterações administrativas, solicitações dos titulares e retenção de dados pessoais."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void logsQuery.refetch();
              void privacyQuery.refetch();
            }}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Atualizar
          </Button>
        }
      />

      <Tabs defaultValue="logs">
        <TabsList className="w-full overflow-x-auto justify-start sm:w-auto">
          <TabsTrigger value="logs" className="gap-2">
            <History className="h-4 w-4" aria-hidden="true" />
            Logs ({logsQuery.data?.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="requests" className="gap-2">
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            Solicitações LGPD ({openRequestsCount} abertas)
          </TabsTrigger>
          <TabsTrigger value="retention" className="gap-2">
            <DatabaseZap className="h-4 w-4" aria-hidden="true" />
            Retenção & Segurança
          </TabsTrigger>
        </TabsList>

        {/* ABA 1: LOGS */}
        <TabsContent value="logs" className="space-y-4">
          <TabIntro
            title="Aba Logs de Auditoria"
            description="Histórico imutável de alterações administrativas (configurações, regras, horários, bloqueios, reservas e ações LGPD)."
            tip="Clique em 'Ver dados' para inspecionar exatamente quais parâmetros foram registrados em cada ação."
          />
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="relative sm:col-span-2">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  placeholder="Filtrar por ação, entidade ou conteúdo..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  className="pl-9"
                />
              </div>

              <select
                aria-label="Filtrar logs por entidade"
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="h-11 rounded-xl border border-input bg-card px-3 text-sm text-foreground"
              >
                <option value="all">Todas as entidades</option>
                <option value="reservations">Reservas</option>
                <option value="restaurants">Configurações</option>
                <option value="locations">Localizações</option>
                <option value="tables">Mesas</option>
                <option value="operating_hours">Horários</option>
                <option value="capacity_rules">Regras</option>
                <option value="blocks">Bloqueios</option>
                <option value="rule_exceptions">Exceções</option>
                <option value="privacy_requests">LGPD</option>
              </select>
            </div>
          </Card>

          {logsQuery.isLoading ? (
            <LoadingState label="Carregando logs de auditoria..." />
          ) : logsQuery.isError ? (
            <ErrorState onRetry={() => void logsQuery.refetch()} />
          ) : filteredLogs.length === 0 ? (
            <EmptyState
              icon={History}
              title="Nenhum log encontrado"
              description="Alterações relevantes no painel ficam registradas aqui de forma imutável."
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data / Hora</TableHead>
                    <TableHead>Ação</TableHead>
                    <TableHead>Entidade</TableHead>
                    <TableHead className="text-right">Detalhes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map((log) => {
                    const isExpanded = expandedLogId === log.id;
                    return (
                      <TableRow key={log.id}>
                        <TableCell className="whitespace-nowrap text-xs font-mono text-muted-foreground">
                          {formatDateTimeInTimezone(log.created_at, timezone)}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium text-foreground">
                            {ACTION_LABELS[log.action] ?? log.action}
                          </p>
                          <p className="text-[11px] font-mono text-muted-foreground">
                            {log.action}
                          </p>
                          {isExpanded && (
                            <pre className="mt-2 max-w-md overflow-x-auto rounded-lg border border-border bg-background p-2.5 text-[11px] font-mono text-foreground">
                              {JSON.stringify(log.metadata, null, 2)}
                            </pre>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {log.entity_type}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                          >
                            {isExpanded ? 'Ocultar' : 'Ver dados'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* ABA 2: SOLICITAÇÕES LGPD */}
        <TabsContent value="requests" className="space-y-4">
          <TabIntro
            title="Aba Solicitações LGPD"
            description="Centralize pedidos de acesso, correção, anonimização ou exclusão enviados pelos clientes pela página pública /privacidade ou recebidos por WhatsApp/telefone."
            tip="Atualize o status conforme o andamento para manter a rastreabilidade exigida pela LGPD."
          />
          <div className="flex justify-end">
            <Button disabled={!canManageRequests} onClick={() => setNewReqOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Registrar solicitação
            </Button>
          </div>

          {privacyQuery.isLoading ? (
            <LoadingState label="Carregando solicitações LGPD..." />
          ) : privacyQuery.isError ? (
            <ErrorState onRetry={() => void privacyQuery.refetch()} />
          ) : (privacyQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="Nenhuma solicitação registrada"
              description="Pedidos enviados pela página pública de Privacidade ou registrados manualmente aparecerão aqui."
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Titular</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(privacyQuery.data ?? []).map((req) => {
                    const meta = REQUEST_STATUS_META[req.status];
                    return (
                      <TableRow key={req.id}>
                        <TableCell className="whitespace-nowrap text-xs font-mono text-muted-foreground">
                          {formatDateTimeInTimezone(req.created_at, timezone)}
                        </TableCell>
                        <TableCell className="min-w-[180px]">
                          <p className="text-sm font-semibold">{req.requester_name}</p>
                          <p className="text-xs text-muted-foreground">{req.requester_contact}</p>
                          {req.notes && (
                            <p className="mt-1 text-xs text-foreground/80">{req.notes}</p>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-medium">
                          {REQUEST_TYPE_LABELS[req.request_type]}
                        </TableCell>
                        <TableCell>
                          <Badge className={`border ${meta.badgeClass}`}>{meta.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {canManageRequests && (
                            <div className="inline-flex gap-1">
                              {req.status === 'open' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleUpdateRequestStatus(req, 'in_progress')}
                                >
                                  Iniciar
                                </Button>
                              )}
                              {(req.status === 'open' || req.status === 'in_progress') && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => void handleUpdateRequestStatus(req, 'resolved')}
                                  >
                                    Atender
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="text-full-text hover:bg-full-bg"
                                    onClick={() => void handleUpdateRequestStatus(req, 'rejected')}
                                  >
                                    Recusar
                                  </Button>
                                </>
                              )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* ABA 3: RETENÇÃO & CHECKLIST DE SEGURANÇA */}
        <TabsContent value="retention" className="space-y-6">
          <TabIntro
            title="Aba Retenção & Segurança"
            description="Gerencie o ciclo de vida dos dados pessoais antigos (anonimização segura preservando estatísticas) e confira as proteções técnicas ativas no sistema."
            tip="Execute sempre 'Simular contagem' antes de confirmar qualquer anonimização definitiva."
          />
          <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <DatabaseZap className="h-4 w-4 text-primary" aria-hidden="true" />
                Retenção e anonimização de dados
              </CardTitle>
              <CardDescription>
                Prazo atual configurado:{' '}
                <strong>{restaurant.data_retention_days} dias</strong>. Você pode ajustar em{' '}
                <Link
                  to="/admin/configuracoes"
                  className="text-primary underline underline-offset-2"
                >
                  Configurações → LGPD
                </Link>
                .
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs leading-relaxed text-muted-foreground">
              <p>
                A anonimização remove nome, telefone, e-mail e observações de reservas já encerradas
                (canceladas, expiradas, concluídas ou não compareceu) mais antigas que o prazo de
                retenção, <strong>preservando</strong> os dados agregados para relatórios históricos.
              </p>

              {simResult && (
                <div className="rounded-xl border border-low-border bg-low-bg p-3.5 text-low-text space-y-1">
                  <p className="font-semibold">
                    Simulação ({simResult.retention_days} dias — corte em{' '}
                    {formatDateBR(simResult.cutoff_date)}):
                  </p>
                  <p>
                    <strong>{simResult.affected_count}</strong> reserva(s) elegível(is) para
                    anonimização.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!isOwner || retentionBusy}
                  onClick={() => void runRetention(true)}
                >
                  {retentionBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Simular contagem
                </Button>

                {simResult && simResult.affected_count > 0 && (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={!isOwner || retentionBusy}
                    onClick={() => void runRetention(false)}
                  >
                    Executar anonimização
                  </Button>
                )}
              </div>

              {!isOwner && (
                <p className="text-[11px] text-low-text">
                  Apenas o proprietário (owner) pode executar anonimização de dados.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
                Checklist de segurança ativo
              </CardTitle>
              <CardDescription>
                Proteções já implementadas na arquitetura do sistema.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {[
                'RLS restritiva habilitada em todas as 12 tabelas (zero leitura pública de PII).',
                'RPCs públicas SECURITY DEFINER com search_path fixo e sem retorno de dados de clientes.',
                'Controle transacional de concorrência com pg_advisory_xact_lock + EXCLUDE USING gist.',
                'Proteção contra duplicidade por idempotency_key e honeypot anti-spam.',
                'Consentimento LGPD obrigatório com timestamp (lgpd_consent_at).',
                'Headers HTTP de segurança em vercel.json e escape CSV contra formula injection.',
                'Nenhuma credencial privada ou chave do SaaS antigo no repositório.',
              ].map((item) => (
                <div key={item} className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-available-text mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Modal registrar solicitação manual */}
      <Dialog open={newReqOpen} onOpenChange={setNewReqOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar solicitação LGPD</DialogTitle>
            <DialogDescription>
              Use para registrar pedidos recebidos por WhatsApp, telefone ou e-mail.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateRequest(e)} className="space-y-4">
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="req-name"
                tip="Nome completo do cliente ou titular que solicitou a ação sobre seus dados."
              >
                Nome do titular *
              </FieldLabel>
              <Input
                id="req-name"
                value={reqName}
                onChange={(e) => setReqName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="req-contact"
                tip="E-mail ou telefone/WhatsApp usado para confirmar a identidade e responder ao titular."
              >
                Contato (e-mail ou telefone) *
              </FieldLabel>
              <Input
                id="req-contact"
                value={reqContact}
                onChange={(e) => setReqContact(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="req-type"
                tip="Selecione o direito previsto na LGPD que o titular está exercendo."
              >
                Tipo de solicitação
              </FieldLabel>
              <select
                id="req-type"
                value={reqType}
                onChange={(e) => setReqType(e.target.value as PrivacyRequestRow['request_type'])}
                className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground"
              >
                {Object.entries(REQUEST_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="req-notes"
                tip="Resumo do pedido (ex.: protocolo da reserva relacionada ou detalhe solicitado)."
              >
                Detalhes
              </FieldLabel>
              <Textarea
                id="req-notes"
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                className="min-h-20"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewReqOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={savingReq}>
                {savingReq && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
