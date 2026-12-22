import { SessionProvider, useSession } from '@/core/session/SessionContext';
import { LoginView } from '@/features/auth/LoginView';
import { ToastProvider } from '@/features/shared/ToastContext';
import { DoctorWorkspaceApp } from '@/features/workspace/DoctorWorkspaceApp';

function RootRouter() {
  const { session } = useSession();
  if (!session) return <LoginView />;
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
