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
import { AdminSettingsPage } from '@/pages/admin/admin-settings-page';
import { AdminLocationsPage } from '@/pages/admin/admin-locations-page';
import { AdminSchedulePage } from '@/pages/admin/admin-schedule-page';
import { AdminRulesPage } from '@/pages/admin/admin-rules-page';
import { AdminReservationsPage } from '@/pages/admin/admin-reservations-page';
import { AdminBlocksPage } from '@/pages/admin/admin-blocks-page';
import { AdminDashboardPage } from '@/pages/admin/admin-dashboard-page';
import { AdminCalendarPage } from '@/pages/admin/admin-calendar-page';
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
          <Route index element={<AdminDashboardPage />} />
          <Route path="reservas" element={<AdminReservationsPage />} />
          <Route path="calendario" element={<AdminCalendarPage />} />
          <Route path="localizacoes" element={<AdminLocationsPage />} />
          <Route path="horarios" element={<AdminSchedulePage />} />
          <Route path="regras" element={<AdminRulesPage />} />
          <Route path="bloqueios" element={<AdminBlocksPage />} />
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
          <Route path="configuracoes" element={<AdminSettingsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <Toaster richColors position="top-right" />
      </BrowserRouter>
    </AuthProvider>
  );
}
