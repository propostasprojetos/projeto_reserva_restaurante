import { Layers } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/state-views';

interface AdminModulePlaceholderPageProps {
  title: string;
  description: string;
  stage: string;
}

export function AdminModulePlaceholderPage({
  title,
  description,
  stage,
}: AdminModulePlaceholderPageProps) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={Layers}
        title={`Módulo planejado para a ${stage}`}
        description="Esta rota já faz parte da estrutura do painel administrativo e será conectada ao banco de dados real na etapa correspondente."
      />
    </div>
  );
}
