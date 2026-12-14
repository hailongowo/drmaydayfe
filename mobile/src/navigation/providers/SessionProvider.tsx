import { createContext, ReactNode, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { enableAppSwitcherProtectionAsync, preventScreenCaptureAsync } from 'expo-screen-capture';

import { readEnvironment } from '@/core/config/environment';
import { createSession } from '@/core/session/coordinator';
import { treeFor, Tree } from '@/core/policy/access';
import { login, revoke } from '@/features/auth/api/session';
import { refresh } from '@/features/auth/api/refresh';
import { createVault } from '@/platform/vault';

function runtime() {
  const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
  const session = createSession(env, createVault(env), token => refresh(env, token));
  return { ...session, logout: () => session.logout(value => revoke(env, value)) };
}
type Runtime = ReturnType<typeof runtime>;
type Actions = { enter: () => void; leave: () => void; signIn: (id: string, password: string) => Promise<void>; signOut: () => void; notice: string; showLogin: boolean };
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
  const [staff, setStaff] = useState(false);
  const [notice, message] = useState('');
  const tree = treeFor(state.phase, state.role, staff ? 'staff' : 'triage');
  const actions: Actions = {
    notice,
    showLogin: staff && (state.phase === 'guest' || state.phase === 'expired'),
    enter() {
      message('');
      if (state.phase === 'active' && state.role !== 'DOCTOR') {
        void session.logout();
        message('Vui lòng thực hiện sàng lọc trước khi đăng nhập.');
        return;
      }
      setStaff(true);
    },
    leave() {
      setStaff(false);
      void session.reset();
    },
    async signIn(id, password) {
      const g = session.snapshot().generation;
      const c = await login(session.client, id, password);
      if (c.user.role_name !== 'DOCTOR') {
        setStaff(false);
        message('Vui lòng thực hiện sàng lọc trước khi đăng nhập.');
        return;
      }
      await session.start(c, g);
    },
    signOut() {
      setStaff(false);
      message('Đã thoát trên thiết bị. Chưa xác nhận thu hồi trên máy chủ.');
      const done = session.logout();
      const g = session.snapshot().generation;
      void done.then(ok => { if (ok && session.snapshot().generation === g) message('Đã đăng xuất.'); });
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
