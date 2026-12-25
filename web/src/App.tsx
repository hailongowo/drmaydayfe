import { SessionProvider, useSession } from '@/core/session/SessionContext';
import { AdminWorkspaceApp } from '@/features/admin/AdminWorkspaceApp';
import { LoginView } from '@/features/auth/LoginView';
import { ToastProvider } from '@/features/shared/ToastContext';
import { DoctorWorkspaceApp } from '@/features/workspace/DoctorWorkspaceApp';

function RootRouter() {
  const { session } = useSession();
  if (!session) return <LoginView />;
  if (session.user.roleName === 'ADMIN') return <AdminWorkspaceApp />;
  return <DoctorWorkspaceApp />;
}

export function App() {
  return (
    <ToastProvider>
      <SessionProvider>
        <RootRouter />
      </SessionProvider>
    </ToastProvider>
  );
}
