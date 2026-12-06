import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setOnSessionExpired } from '@/lib/api';
import { disconnectSocket } from '@/lib/socket';
import { AUTH_QUERY_KEY, useAuth } from '@/features/auth/useAuth';
import { useCallStore } from '@/store/useCallStore';
import { AppShell } from '@/components/layout/AppShell';
import { GuestRoute, ProtectedRoute } from '@/components/layout/RouteGuards';
import { Skeleton } from '@/components/ui/EmptyState';
import { ToastContainer } from '@/components/ui/ToastContainer';
import { CallRoomPage } from '@/pages/CallRoomPage';
import { CallsPage } from '@/pages/CallsPage';
import { ChatPage } from '@/pages/ChatPage';
import { ContactsPage } from '@/pages/ContactsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { RegisterPage } from '@/pages/RegisterPage';
import { SettingsPage } from '@/pages/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

const HomeEntry: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LandingPage />;
  }

  return <AppShell />;
};

export const App: React.FC = () => {
  useEffect(() => {
    setOnSessionExpired(() => {
      disconnectSocket();
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      useCallStore.getState().addToast({
        title: 'Session expired',
        description: 'Please sign in again.',
        variant: 'warning',
      });
    });
    return () => setOnSessionExpired(null);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/welcome" element={<LandingPage />} />

          <Route element={<HomeEntry />}>
            <Route path="/" element={<DashboardPage />} />
          </Route>

          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/contacts" element={<ContactsPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/chat/:userId" element={<ChatPage />} />
              <Route path="/calls" element={<CallsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/call/:callId" element={<CallRoomPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ToastContainer />
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
