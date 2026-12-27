import { createContext, ReactNode, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { enableAppSwitcherProtectionAsync, preventScreenCaptureAsync } from 'expo-screen-capture';

import { readEnvironment } from '@/core/config/environment';
import { createSession } from '@/core/session/coordinator';
import { treeFor, Tree } from '@/core/policy/access';
import { login, revoke } from '@/features/auth/api/session';
import { refresh } from '@/features/auth/api/refresh';
import { createGate, Gate } from '@/features/triage/gate';
import { cancelAllReminders } from '@/platform/notifications/reminders';
import { createVault } from '@/platform/vault';
import { createSnapshotVault, type SnapshotVault } from '@/platform/vault/snapshot';

function runtime() {
  const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
  const snapshots = createSnapshotVault(env);
  const session = createSession(env, createVault(env), token => refresh(env, token));
  return {
    ...session,
    snapshots,
    revokeCredentials: (value: Parameters<typeof revoke>[1]) => revoke(env, value),
    logout: () => {
      void snapshots.clear().catch(() => { });
      void cancelAllReminders().catch(() => { });
      return session.logout(value => revoke(env, value));
    },
    reset: () => {
      void snapshots.clear().catch(() => { });
      void cancelAllReminders().catch(() => { });
      return session.reset();
    },
  };
}
type Runtime = ReturnType<typeof runtime>;
type Actions = { client: Runtime['client']; snapshots: SnapshotVault; gate: Gate; retry: () => void; leave: () => void; signIn: (id: string, password: string, onAuthenticated?: () => Promise<void>) => Promise<void>; signOut: () => void; passwordChanged: () => void; announce: (text: string) => void; consumeFreshLogin: () => boolean; notice: string; showLogin: boolean };
const ActionsContext = createContext<Actions | null>(null);
export function useActions() {
  const actions = useContext(ActionsContext);
  if (!actions) throw Error('Missing actions');
  return actions;
}
const Context = createContext<(ReturnType<Runtime['snapshot']> & { tree: Tree }) | null>(null);
export function useSession() {
  const state = useContext(Context);
  if (!state) throw Error('Missing provider');
  return state;
}
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session] = useState(runtime);
  const state = useSyncExternalStore(session.subscribe, session.snapshot);
  const [covered, cover] = useState(AppState.currentState !== 'active');
  const [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    let blurred = false;
    function sync() {
      const active = AppState.currentState === 'active' && !blurred;
      session.focus(active);
      cover(!active);
    }
    const change = AppState.addEventListener('change', sync);
    const blur = AppState.addEventListener('blur', () => { blurred = true; sync(); });
    const focus = AppState.addEventListener('focus', () => { blurred = false; sync(); });
    sync();
    async function init() {
      try {
        if (Platform.OS === 'ios') await enableAppSwitcherProtectionAsync(1);
        else await preventScreenCaptureAsync('drmayday');
        if (live) await session.restore();
      } catch { if (live) fail(true); }
    }
    void init();
    return () => { live = false; change.remove(); blur.remove(); focus.remove(); session.focus(false); };
  }, [session]);
  const [gate] = useState(() => createGate(session.client));
  const screening = useSyncExternalStore(gate.subscribe, gate.snapshot);
  const boundGeneration = screening.generation;
  const passed = screening.write === 'saved' && screening.none && !screening.warning;
  const active = state.phase === 'active';
  const stale = boundGeneration !== undefined && boundGeneration !== state.generation;
  function retry() {
    const user = session.port.current();
    if (user?.role === 'PATIENT' && user.generation === boundGeneration && passed) {
      void gate.bind(Number(user.personId));
    }
  }
  useEffect(() => {
    if (stale && !screening.warning) {
      gate.reset();
    } else if (active && !covered && screening.none) {
      if (boundGeneration === undefined) gate.claim(state.generation);
      else if (passed && screening.binding === 'attached' && !state.screeningAttached) {
        void session.rememberScreening(boundGeneration);
      } else if (passed && state.role === 'PATIENT' && !screening.binding) {
        const user = session.port.current();
        if (user?.generation === boundGeneration && user.role === 'PATIENT') void gate.bind(Number(user.personId));
      }
    }
  }, [active, boundGeneration, covered, gate, passed, screening.none, screening.warning, screening.binding, session, stale, state.generation, state.role, state.screeningAttached]);
  const [notice, message] = useState('');
  const freshLogin = useRef(false);
  const patient = state.screeningAttached === true && !screening.warning;
  const tree = treeFor(state.phase, state.role, patient ? 'attached' : 'triage');
  const actions: Actions = {
    client: session.client, snapshots: session.snapshots, notice, gate, retry, announce: message,
    consumeFreshLogin() {
      const value = freshLogin.current;
      freshLogin.current = false;
      return value;
    },
    showLogin: !stale && passed && (state.phase === 'guest' || state.phase === 'expired' ||
      (active && state.role === 'PATIENT' && !patient)),
    leave() {
      freshLogin.current = false;
      gate.reset();
      if (active) void session.logout();
      else void session.reset();
    },
    async signIn(id, password, onAuthenticated) {
      const g = session.snapshot().generation;
      const c = await login(session.client, id, password);
      if (session.snapshot().generation !== g) return;
      if (!passed) {
        void session.revokeCredentials(c).catch(() => { });
        message(screening.warning
          ? 'Bạn đã chọn dấu hiệu cảnh báo đỏ. Vui lòng hoàn tất hoặc thực hiện lại sàng lọc trước khi đăng nhập.'
          : 'Vui lòng hoàn tất sàng lọc trước khi đăng nhập.');
        return;
      }
      if (onAuthenticated) await onAuthenticated();
      if (session.snapshot().generation !== g) return;
      freshLogin.current = true;
      await session.start(c, g);
    },
    signOut() {
      freshLogin.current = false;
      gate.reset();
      message('Đã đăng xuất trên thiết bị.');
      const done = session.logout();
      const g = session.snapshot().generation;
      void done.then(ok => { if (ok && session.snapshot().generation === g) message('Đã đăng xuất.'); });
    },
    passwordChanged() {
      freshLogin.current = false;
      gate.reset();
      void session.logout();
      message('Đã đổi mật khẩu. Vui lòng sàng lọc và đăng nhập lại.');
    }
  };

  return <ActionsContext.Provider value={actions}><Context.Provider value={{ ...state, tree }}>
    <View style={{ flex: 1 }} accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
      {children}
    </View>
    {failed && <Text>Không thể bảo vệ màn hình. Vui lòng mở lại ứng dụng.</Text>}
    {state.phase === 'storage' && <Text accessibilityRole="alert">Lỗi kho phiên. Dữ liệu đã bị khóa. Vui lòng mở lại ứng dụng.</Text>}
    {covered && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'white' }]} />}
  </Context.Provider></ActionsContext.Provider>;
}
