import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';

import { type ApiClient, createApiClient, type RefreshSessionOptions } from '@/core/http/client';
import {
  clearAllDoctorLocalData,
  decodeDoctorSession,
  type DoctorSession,
  loadStoredSession,
  saveStoredSession,
} from '@/core/session/auth';

type SessionContextValue = {
  session: DoctorSession | null;
  client: ApiClient;
  sessionExpired: boolean;
  sessionExpiredMessage: string;
  authNotice: string;
  clearAuthNotice: () => void;
  login: (identifier: string, password: string, onAuthenticated?: () => Promise<void>) => Promise<void>;
  logout: (notice?: string) => Promise<void>;
  updateUserDisplay: (fullName: string, phoneNumber: string) => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<DoctorSession | null>(() => loadStoredSession());
  const [sessionExpired, setSessionExpired] = useState(false);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const sessionRef = useRef<DoctorSession | null>(session);
  const generationRef = useRef(1);
  const refreshInFlight = useRef<Promise<DoctorSession | null> | null>(null);

  const commitSession = useCallback((next: DoctorSession | null) => {
    sessionRef.current = next;
    saveStoredSession(next);
    setSession(next);
  }, []);

  const clearAuthNotice = useCallback(() => {
    setSessionExpired(false);
    setSessionExpiredMessage('');
    setAuthNotice('');
  }, []);

  const expireSession = useCallback(
    (forGeneration: number, reason?: string) => {
      if (generationRef.current !== forGeneration) return;
      generationRef.current += 1;
      clearAllDoctorLocalData();
      setSessionExpired(true);
      setSessionExpiredMessage(reason ?? '');
      setAuthNotice('');
      commitSession(null);
    },
    [commitSession],
  );

  const refreshSession = useCallback(
    async (forGeneration: number, options?: RefreshSessionOptions): Promise<DoctorSession | null> => {
      if (options?.skipRefresh) {
        expireSession(forGeneration, options.reason);
        return null;
      }
      if (refreshInFlight.current) return refreshInFlight.current;
      const current = sessionRef.current;
      if (!current?.refreshToken || generationRef.current !== forGeneration) {
        return null;
      }

      const task = (async () => {
        try {
          const tempClient = createApiClient({
            getSession: () => null,
            getGeneration: () => generationRef.current,
            refreshSession: async () => null,
          });
          const next = await tempClient.write(
            'A05',
            { body: { refresh_token: current.refreshToken } },
            decodeDoctorSession,
          );
          if (generationRef.current !== forGeneration) return null;
          setSessionExpired(false);
          setSessionExpiredMessage('');
          commitSession(next);
          return next;
        } catch {
          expireSession(forGeneration, options?.reason);
          return null;
        } finally {
          refreshInFlight.current = null;
        }
      })();

      refreshInFlight.current = task;
      return task;
    },
    [commitSession, expireSession],
  );

  const client = useMemo(
    () =>
      createApiClient({
        getSession: () => sessionRef.current,
        getGeneration: () => generationRef.current,
        refreshSession,
      }),
    [refreshSession],
  );

  const login = useCallback(
    async (identifier: string, password: string, onAuthenticated?: () => Promise<void>) => {
      const next = await client.write(
        'A03',
        { body: { login_identifier: identifier.trim(), password } },
        decodeDoctorSession,
      );
      if (onAuthenticated) await onAuthenticated();
      generationRef.current += 1;
      setSessionExpired(false);
      setSessionExpiredMessage('');
      setAuthNotice('');
      commitSession(next);
    },
    [client, commitSession],
  );

  const logout = useCallback(async (notice?: string) => {
    const active = sessionRef.current;
    // Immediately bump generation and clear local state (even offline) so delayed responses are blocked
    generationRef.current += 1;
    clearAllDoctorLocalData();
    setSessionExpired(false);
    setSessionExpiredMessage('');
    setAuthNotice(typeof notice === 'string' ? notice : '');
    commitSession(null);

    if (active?.accessToken && active?.refreshToken) {
      try {
        await fetch(`${client.baseUrl}/api/v1/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${active.accessToken}`,
          },
          body: JSON.stringify({ refresh_token: active.refreshToken }),
        });
      } catch {
        // Offline logout succeeds locally without waiting
      }
    }
  }, [client.baseUrl, commitSession]);

  const updateUserDisplay = useCallback(
    (fullName: string, phoneNumber: string) => {
      const cur = sessionRef.current;
      if (!cur) return;
      commitSession({
        ...cur,
        user: {
          ...cur.user,
          fullName: fullName || cur.user.fullName,
          phoneNumber: phoneNumber || cur.user.phoneNumber,
        },
      });
    },
    [commitSession],
  );

  const value = useMemo(
    () => ({
      session,
      client,
      sessionExpired,
      sessionExpiredMessage,
      authNotice,
      clearAuthNotice,
      login,
      logout,
      updateUserDisplay,
    }),
    [session, client, sessionExpired, sessionExpiredMessage, authNotice, clearAuthNotice, login, logout, updateUserDisplay],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
