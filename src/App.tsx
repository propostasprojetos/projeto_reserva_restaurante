import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/features/auth/auth-context';
import { PublicLayout } from '@/components/layout/public-layout';
import { AdminLayout } from '@/components/layout/admin-layout';
import { ProtectedRoute } from '@/components/layout/protected-route';
import { BookingHomePage } from '@/pages/public/booking-home-page';
import { PrivacyPolicyPage } from '@/pages/public/privacy-policy-page';
import { AdminLoginPage } from '@/pages/admin/admin-login-page';
import { AdminResetPasswordPage } from '@/pages/admin/admin-reset-password-page';
import { AdminModulePlaceholderPage } from '@/pages/admin/admin-module-placeholder-page';
import { NotFoundPage } from '@/pages/not-found-page';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Portal público */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<BookingHomePage />} />
            <Route path="/privacidade" element={<PrivacyPolicyPage />} />
          </Route>

          {/* Autenticação administrativa */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin/redefinir-senha" element={<AdminResetPasswordPage />} />

        {/* Painel administrativo protegido */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={
              <AdminModulePlaceholderPage
                title="Dashboard"
                description="Indicadores diários, semanais, mensais, taxa de ocupação e gráficos."
                stage="Etapa 12"
              />
            }
          />
          <Route
            path="reservas"
            element={
              <AdminModulePlaceholderPage
                title="Reservas"
                description="Listagem, busca, filtros, criação manual, edição, confirmação e histórico."
                stage="Etapa 9"
              />
            }
          />
          <Route
            path="calendario"
            element={
              <AdminModulePlaceholderPage
                title="Calendário Administrativo"
                description="Visualizações diária, semanal e mensal com ocupação por localização."
                stage="Etapa 12"
              />
            }
          />
          <Route
            path="localizacoes"
            element={
              <AdminModulePlaceholderPage
                title="Localizações e Mesas"
                description="Cadastro de ambientes, capacidade por localização e mesas individuais opcionais."
                stage="Etapa 4"
              />
            }
          />
          <Route
            path="horarios"
            element={
              <AdminModulePlaceholderPage
                title="Horários de Funcionamento"
                description="Dias de funcionamento, múltiplos turnos, duração padrão e antecedência."
                stage="Etapa 5"
              />
            }
          />
          <Route
            path="regras"
            element={
              <AdminModulePlaceholderPage
                title="Regras de Capacidade"
                description="Limites flexíveis por dia, horário, reserva, simultaneidade e ativação individual."
                stage="Etapa 6"
              />
            }
          />
          <Route
            path="bloqueios"
            element={
              <AdminModulePlaceholderPage
                title="Bloqueios e Exceções"
                description="Bloqueio de datas, horários ou localizações e exceções de capacidade por data."
                stage="Etapa 11"
              />
            }
          />
          <Route
            path="auditoria"
            element={
              <AdminModulePlaceholderPage
                title="Auditoria e LGPD"
                description="Logs de alterações administrativas, retenção e solicitações dos titulares."
                stage="Etapa 14"
              />
            }
          />
          <Route
            path="configuracoes"
            element={
              <AdminModulePlaceholderPage
                title="Configurações do Restaurante"
                description="Identidade visual, cores, logotipo, endereço, fuso horário, WhatsApp e modo de aprovação."
                stage="Etapa 3"
              />
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <Toaster richColors position="top-right" />
      </BrowserRouter>
    </AuthProvider>
  );
}
