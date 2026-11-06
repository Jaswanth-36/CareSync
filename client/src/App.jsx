import { useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UIProvider } from './context/UIContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { MedicineProvider } from './context/MedicineContext';
import Layout, { Logo } from './components/Layout';
import { Login, Register, ForgotPassword, ResetPassword, VerifyEmail } from './pages/AuthPages';
import Dashboard from './pages/Dashboard';
import Medicines from './pages/Medicines';
import Care from './pages/Care';
import PatientView from './pages/PatientView';
import Reports from './pages/Reports';
import { Library, Article } from './pages/Library';
import History from './pages/History';
import Notifications from './pages/Notifications';
import Settings from './pages/Settings';
import AlarmModal from './components/AlarmModal';
import { AdminActivity, AdminOverview, AdminShell, AdminUsers } from './pages/Admin';
import { initAlarms } from './utils/alarms';

function Splash() {
  return (
    <div className="splash">
      <Logo size={56} />
    </div>
  );
}

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <RealtimeProvider>
      <MedicineProvider>
        <Outlet />
        <AlarmModal />
      </MedicineProvider>
    </RealtimeProvider>
  );
}

// Only administrators get past this. (The server enforces it too - this just avoids showing a broken page.)
function AdminOnly() {
  const { user } = useAuth();
  return user?.isAdmin ? <AdminShell /> : <Navigate to="/" replace />;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  return user ? <Navigate to={user.isAdmin ? '/admin' : '/'} replace /> : children;
}

export default function App() {
  // Android app: ask for notification permission and set up the alarm channel (does nothing on the website)
  useEffect(() => {
    initAlarms().catch(console.error);
  }, []);

  return (
    <UIProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
            <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
            <Route path="/verify-email" element={<GuestOnly><VerifyEmail /></GuestOnly>} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />

            <Route element={<Protected />}>
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="medicines" element={<Medicines />} />
                <Route path="reminders" element={<Navigate to="/medicines" replace />} />
                <Route path="care" element={<Care />} />
                <Route path="care/patient/:id" element={<PatientView />} />
                <Route path="reports" element={<Reports />} />
                <Route path="history" element={<History />} />
                <Route path="library" element={<Library />} />
                <Route path="library/:slug" element={<Article />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="settings" element={<Settings />} />
              </Route>
              <Route path="admin" element={<AdminOnly />}>
                <Route index element={<AdminOverview />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="activity" element={<AdminActivity />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </UIProvider>
  );
}
