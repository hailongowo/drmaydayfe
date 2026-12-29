import { createContext, ReactNode, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, AppState, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { enableAppSwitcherProtectionAsync, preventScreenCaptureAsync } from 'expo-screen-capture';

import { readEnvironment } from '@/core/config/environment';
import { RequestError } from '@/core/http/contracts/decode';
import { raw } from '@/core/http/raw';
import { hideOfflinePopup, refreshLiveNetworkState } from '@/core/network/offline';
import { createSession } from '@/core/session/coordinator';
import { treeFor, Tree } from '@/core/policy/access';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { login, revoke } from '@/features/auth/api/session';
import { refresh } from '@/features/auth/api/refresh';
import { createGate, Gate } from '@/features/triage/gate';
import { cancelAllReminders } from '@/platform/notifications/reminders';
import { createVault } from '@/platform/vault';
import { createSnapshotVault, type SnapshotVault } from '@/platform/vault/snapshot';
import { OfflinePopup } from '@/shared/ui/OfflinePopup';
import { TextBlock } from '@/shared/ui/TextBlock';

const SESSION_HEARTBEAT_MS = 4000;
const SESSION_REPLACED_LOCK_MS = 2200;

function runtime() {
  const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
  const snapshots = createSnapshotVault(env);
  const session = createSession(env, createVault(env), token => refresh(env, token));
  return {
    ...session,
    env,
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
type Actions = { client: Runtime['client']; snapshots: SnapshotVault; gate: Gate; retry: () => void; leave: () => void; signIn: (id: string, password: string, onAuthenticated?: () => Promise<void>) => Promise<void>; signOut: () => void; passwordChanged: () => void; announce: (text: string) => void; prefillLoginId: string; setPrefillLoginId: (id: string) => void; consumeFreshLogin: () => boolean; notice: string; showLogin: boolean };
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
      if (active) void refreshLiveNetworkState();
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
  const passed = screening.write === 'saved' && (
    (screening.none && !screening.warning) ||
    (screening.warning && !!screening.proceedToLogin)
  );
  const readyForClaim = screening.none || !!screening.proceedToLogin;
  const active = state.phase === 'active';
  const stale = boundGeneration !== undefined && boundGeneration !== state.generation;
  function retry() {
    const user = session.port.current();
    if (user?.role === 'PATIENT' && user.generation === boundGeneration && passed) {
      void gate.bind(Number(user.personId));
    }
  }
  useEffect(() => {
    if (stale && (!screening.warning || screening.proceedToLogin)) {
      gate.reset();
    } else if (active && !covered && readyForClaim) {
      if (boundGeneration === undefined) gate.claim(state.generation);
      else if (passed && screening.binding === 'attached' && !state.screeningAttached) {
        void session.rememberScreening(boundGeneration);
      } else if (passed && state.role === 'PATIENT' && !screening.binding) {
        const user = session.port.current();
        if (user?.generation === boundGeneration && user.role === 'PATIENT') void gate.bind(Number(user.personId));
      }
    }
  }, [active, boundGeneration, covered, gate, passed, readyForClaim, screening.proceedToLogin, screening.warning, screening.binding, session, stale, state.generation, state.role, state.screeningAttached]);
  const [notice, message] = useState('');
  const [prefillLoginId, setPrefillLoginId] = useState('');
  const freshLogin = useRef(false);
  const sessionReplaced = state.phase === 'expired' && state.expiredReason === 'replaced';

  // Detect single-device login promptly while the patient is active in foreground
  useEffect(() => {
    if (process.env.NODE_ENV === 'test' || !active || covered) return;
    let alive = true;
    const probe = async () => {
      const current = session.port.current();
      if (!current || !alive) return;
      try {
        await raw(session.env, 'A12', { token: current.token }, value => value);
      } catch (err) {
        if (!alive) return;
        if (err instanceof RequestError && err.sessionReason === 'replaced') {
          session.port.reject?.('replaced');
        }
      }
    };
    const timer = setInterval(() => {
      void probe();
    }, SESSION_HEARTBEAT_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [active, covered, session]);

  // When replaced by another device: lock UI with non-dismissible modal while booting back to triage screen
  useEffect(() => {
    if (!sessionReplaced) return;
    hideOfflinePopup();
    freshLogin.current = false;
    gate.reset();
    void session.snapshots.clear().catch(() => { });
    void cancelAllReminders().catch(() => { });
    const holdMs = process.env.NODE_ENV === 'test' ? 0 : SESSION_REPLACED_LOCK_MS;
    const timer = setTimeout(() => {
      setPrefillLoginId('');
      void session.reset();
    }, holdMs);
    return () => clearTimeout(timer);
  }, [gate, session, sessionReplaced]);

  const patient = state.screeningAttached === true && (!screening.warning || screening.binding === 'attached');
  const tree = treeFor(state.phase, state.role, patient ? 'attached' : 'triage');
  const actions: Actions = {
    client: session.client, snapshots: session.snapshots, notice, gate, retry, announce: message,
    prefillLoginId: sessionReplaced ? '' : prefillLoginId, setPrefillLoginId,
    consumeFreshLogin() {
      const value = freshLogin.current;
      freshLogin.current = false;
      return value;
    },
    showLogin: !sessionReplaced && !stale && passed && (state.phase === 'guest' || state.phase === 'expired' ||
      (active && state.role === 'PATIENT' && !patient)),
    leave() {
      hideOfflinePopup();
      freshLogin.current = false;
      setPrefillLoginId('');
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
      setPrefillLoginId('');
      freshLogin.current = true;
      await session.start(c, g);
    },
    signOut() {
      hideOfflinePopup();
      freshLogin.current = false;
      setPrefillLoginId('');
      gate.reset();
      message('Đã đăng xuất trên thiết bị.');
      const done = session.logout();
      const g = session.snapshot().generation;
      void done.then(ok => { if (ok && session.snapshot().generation === g) message('Đã đăng xuất.'); });
    },
    passwordChanged() {
      hideOfflinePopup();
      freshLogin.current = false;
      setPrefillLoginId('');
      gate.reset();
      void session.logout();
      message('Đã đổi mật khẩu. Vui lòng sàng lọc và đăng nhập lại.');
    }
  };

  return <ActionsContext.Provider value={actions}><Context.Provider value={{ ...state, tree }}>
    <View style={{ flex: 1 }} accessibilityElementsHidden={covered || sessionReplaced} importantForAccessibility={covered || sessionReplaced ? 'no-hide-descendants' : 'auto'}>
      {children}
    </View>
    <Modal
      visible={sessionReplaced}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => { /* Non-dismissible while booting user back to triage */ }}
    >
      <View style={lockStyles.scrim} accessibilityViewIsModal>
        <View style={lockStyles.card}>
          <View style={lockStyles.iconWrap}>
            <Icon name="lock" color={colors.danger} size={26} />
          </View>
          <TextBlock
            role="header"
            variant="question"
            text="Tài khoản đã đăng nhập trên thiết bị khác"
            style={lockStyles.title}
          />
          <TextBlock
            tone="inkMuted"
            text="Phiên đăng nhập trên thiết bị này đã hết hiệu lực. Đang đưa bạn về màn hình sàng lọc ban đầu…"
            style={lockStyles.body}
          />
          <ActivityIndicator size="small" color={colors.primary} style={lockStyles.spinner} />
        </View>
      </View>
    </Modal>
    <OfflinePopup />
    {failed && <Text>Không thể bảo vệ màn hình. Vui lòng mở lại ứng dụng.</Text>}
    {state.phase === 'storage' && <Text accessibilityRole="alert">Lỗi kho phiên. Dữ liệu đã bị khóa. Vui lòng mở lại ứng dụng.</Text>}
    {covered && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'white' }]} />}
  </Context.Provider></ActionsContext.Provider>;
}

const lockStyles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: space.group,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: radius.sheet,
    padding: space.group,
    alignItems: 'center',
    gap: space.padding,
    ...shadows.overlay,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.offlineSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    textAlign: 'center',
  },
  body: {
    textAlign: 'center',
  },
  spinner: {
    marginTop: space.gap,
  },
});
