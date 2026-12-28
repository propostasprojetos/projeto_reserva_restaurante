import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/features/auth/auth-context';
import { PublicLayout } from '@/components/layout/public-layout';
import { AdminLayout } from '@/components/layout/admin-layout';
import { ProtectedRoute } from '@/components/layout/protected-route';
import { LoadingState } from '@/components/shared/state-views';
import { BookingHomePage } from '@/pages/public/booking-home-page';
import { PrivacyPolicyPage } from '@/pages/public/privacy-policy-page';
import { NotFoundPage } from '@/pages/not-found-page';

// Code-splitting das telas administrativas para manter o portal público leve no celular
const AdminLoginPage = lazy(() =>
  import('@/pages/admin/admin-login-page').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminResetPasswordPage = lazy(() =>
  import('@/pages/admin/admin-reset-password-page').then((m) => ({
    default: m.AdminResetPasswordPage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('@/pages/admin/admin-dashboard-page').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminReservationsPage = lazy(() =>
  import('@/pages/admin/admin-reservations-page').then((m) => ({
    default: m.AdminReservationsPage,
  }))
);
const AdminCalendarPage = lazy(() =>
  import('@/pages/admin/admin-calendar-page').then((m) => ({ default: m.AdminCalendarPage }))
);
const AdminLocationsPage = lazy(() =>
  import('@/pages/admin/admin-locations-page').then((m) => ({ default: m.AdminLocationsPage }))
);
const AdminReasonsPage = lazy(() =>
  import('@/pages/admin/admin-reasons-page').then((m) => ({ default: m.AdminReasonsPage }))
);
const AdminSchedulePage = lazy(() =>
  import('@/pages/admin/admin-schedule-page').then((m) => ({ default: m.AdminSchedulePage }))
);
const AdminRulesPage = lazy(() =>
  import('@/pages/admin/admin-rules-page').then((m) => ({ default: m.AdminRulesPage }))
);
const AdminBlocksPage = lazy(() =>
  import('@/pages/admin/admin-blocks-page').then((m) => ({ default: m.AdminBlocksPage }))
);
const AdminAuditPage = lazy(() =>
  import('@/pages/admin/admin-audit-page').then((m) => ({ default: m.AdminAuditPage }))
);
const AdminSettingsPage = lazy(() =>
  import('@/pages/admin/admin-settings-page').then((m) => ({ default: m.AdminSettingsPage }))
);

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6">
      <LoadingState label="Carregando módulo..." />
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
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
              <Route path="motivos" element={<AdminReasonsPage />} />
              <Route path="horarios" element={<AdminSchedulePage />} />
              <Route path="regras" element={<AdminRulesPage />} />
              <Route path="bloqueios" element={<AdminBlocksPage />} />
              <Route path="auditoria" element={<AdminAuditPage />} />
              <Route path="configuracoes" element={<AdminSettingsPage />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
        <Toaster richColors position="top-right" />
      </BrowserRouter>
    </AuthProvider>
  );
}
