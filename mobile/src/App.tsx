import { FocusedInput, InputFocus, useKeyboardScroll } from './ui/FocusedInput';
import { formatVietnameseDateTime } from './ui/vietnameseDate';
import * as Network from 'expo-network';
import { StatusBar } from 'expo-status-bar';
import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import type { Route } from './auth/session';
import type { Tab } from './ui/AppChrome';
import type { Panel } from './ui/screenNavigation';
import { AppHeader, TabBar } from './ui/AppChrome';
import { ScreenMemory, ScreenNavigation, confirmDiscard } from './ui/screenNavigation';
import { colors } from './ui/theme';
import {
  ActivityIndicator, Alert, AppState, BackHandler, KeyboardAvoidingView, Linking, Platform,
  Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { knownRole, roles } from './auth/contracts';
import { messages } from './auth/issues';
import type { Issue } from './auth/issues';
import { auth, adminRbac, adminRbacAvailable, canOpenAdminRbac, canOpenMedicalRecords, canShowOwnPermissions, attachments, attachmentsAvailable, clinicalHistory, clinicalHistoryAvailable, diagnoses, diagnosesAvailable, directory, directoryAvailable, dynamicForms, dynamicFormsAvailable, encounters,
  encountersAvailable, examFindings, examFindingsAvailable, featureSource, lesionDetails, lesionDetailsAvailable, lesionTracking, lesionTrackingAvailable, medicalRecords, medicalRecordsAvailable, notifications,
  notificationsAvailable, patientIntake, patientIntakeAvailable, profile, profileEnabled, recovery, triage, triageAvailable, triageEmergencyNumber,
  activityProms, activityPromsAvailable, dailyScores, dailyScoresAvailable, labs, labsAvailable,
  prescriptions, prescriptionsAvailable, provocationEmployeeId, provocationTests, provocationTestsAvailable, topology, topologyAvailable, vitalSigns, vitalSignsAvailable } from './nativeSession';
import { profileSection } from './profile/contracts';
import { ProfileScreen } from './profile/ProfileScreen';
import { profileMessage } from './profile/state';
import { TriageScreen } from './triage/TriageScreen';
import { readPush } from './notifications/contracts';
import type { Push } from './notifications/contracts';
import { subscribeToPush } from './notifications/native';
import { InboxScreen, PreferencesScreen } from './notifications/Screens';
import { RecoveryScreen, recoveryNotice } from './recovery/Screens';
import { DirectoryScreen } from './patient-directory/DirectoryScreen';
import { canSearch } from './patient-directory/contracts';
import { MedicalRecordsScreen } from './medical-records/MedicalRecordsScreen';
import { canListRecords } from './medical-records/contracts';
import { EncountersScreen } from './encounters/EncountersScreen';
import { canViewEncounters } from './encounters/contracts';
import { DynamicFormsScreen } from './dynamic-forms/DynamicFormsScreen';
import { canViewDynamicForms } from './dynamic-forms/contracts';
import { PatientIntakeScreen } from './patient-intake/PatientIntakeScreen';
import { canUsePatientIntake } from './patient-intake/contracts';
import { ClinicalHistoryScreen } from './clinical-history/ClinicalHistoryScreen';
import { canViewClinicalHistory } from './clinical-history/contracts';
import { VitalSignsScreen } from './vital-signs/VitalSignsScreen';
import { canViewVitalSigns } from './vital-signs/contracts';
import { ExamFindingsScreen } from './exam-findings/ExamFindingsScreen';
import { canManageExamFindings } from './exam-findings/contracts';
import { DiagnosesScreen } from './diagnoses/DiagnosesScreen';
import { canManageDiagnoses } from './diagnoses/contracts';
import { LesionDetailsScreen } from './lesion-details/LesionDetailsScreen';
import { canViewLesionDetails } from './lesion-details/contracts';
import { ActivityPromsScreen } from './activity-proms/ActivityPromsScreen';
import { canRead as canReadActivity } from './activity-proms/contracts';
import { DailyScoresScreen } from './daily-scores/DailyScoresScreen';
import { ProvocationTestsScreen } from './provocation-tests/ProvocationTestsScreen';
import { LabsScreen } from './labs/LabsScreen';
import { canReadLabs } from './labs/contracts';
import { PrescriptionsScreen } from './prescriptions/PrescriptionsScreen';
import { canReadPrescriptions } from './prescriptions/contracts';
import { AttachmentsScreen } from './attachments/AttachmentsScreen';
import { canUseAttachments } from './attachments/contracts';
import { LesionTrackingScreen } from './lesion-tracking/LesionTrackingScreen';
import { canViewLesionTracking } from './lesion-tracking/contracts';
import { TopologyScreen } from './topology/TopologyScreen';
import { canReadTopology } from './topology/contracts';
import { AdminRbacScreen } from './admin-rbac/AdminRbacScreen';

const titles: Record<Route, string> = {
  home: 'Trang chủ', settings: 'Cài đặt', profile: 'Hồ sơ cá nhân',
  notifications: 'Thông báo', 'notification-settings': 'Cài đặt thông báo', 'change-password': 'Đổi mật khẩu',
  'patient-directory': 'Tìm bệnh nhân', 'medical-records': 'Bệnh án', encounters: 'Phiên khám',
  'dynamic-forms': 'Biểu mẫu', 'patient-intake': 'Khai hồ sơ', 'clinical-history': 'Bệnh sử',
  'vital-signs': 'Dấu hiệu sinh tồn', 'exam-findings': 'Khám thực thể', diagnoses: 'Chẩn đoán',
  'lesion-details': 'Chi tiết tổn thương', 'provocation-tests': 'Nghiệm pháp', 'daily-scores': 'Nhật ký điểm',
  'activity-proms': 'Theo dõi hoạt động bệnh', labs: 'Xét nghiệm', prescriptions: 'Đơn thuốc',
  attachments: 'Kho ảnh', 'lesion-tracking': 'Theo dõi tổn thương', topology: 'Cơ sở khám',
  'admin-rbac': 'Quản trị',
};

function captureScreen(route: Route, next: Route) {
  if (route === 'home' && next === 'patient-intake') return { restore: triage.captureHandoff() };
  if (route === 'encounters') {
    const { examId, recordId, recordLabel, view, activeTab } = encounters.getSnapshot();
    return { restore: () => {
      const current = encounters.getSnapshot();
      if (view !== current.view || recordId !== current.recordId || examId !== current.examId) {
        if (view === 'detail' && examId) void encounters.openExam(examId, recordId);
        else encounters.openForRecord(recordId, recordLabel);
      }
      encounters.setTab(activeTab);
    } };
  }
  if (route === 'medical-records') {
    const { view, query, historyPatientId, detailRecordId, selectedExam } = medicalRecords.getSnapshot();
    return { restore: () => {
      const current = medicalRecords.getSnapshot();
      if (view === 'detail' && detailRecordId && (current.view !== view || current.detailRecordId !== detailRecordId)) {
        void medicalRecords.openDetail(detailRecordId);
      } else if (view === 'history' && historyPatientId && (current.view !== view || current.historyPatientId !== historyPatientId)) {
        const entry = auth.getSnapshot();
        const examId = selectedExam?.examId;
        void medicalRecords.loadHistory(historyPatientId).then(() => {
          const active = auth.getSnapshot();
          if (examId && entry.phase === 'private' && active.phase === 'private' && entry.navigationKey === active.navigationKey) {
            medicalRecords.selectExam(examId);
          }
        });
      } else if (view === 'list' && (current.view !== view || current.query !== query)) {
        void medicalRecords.search(query);
      }
    } };
  }
  if (route === 'notifications') {
    const noticeId = notifications.getSnapshot().opened?.id;
    return { restore: () => {
      if (notifications.getSnapshot().opened?.id === noticeId) return;
      if (noticeId) void notifications.openNotice(noticeId);
      else notifications.closeNotice();
    } };
  }
  if (route === 'clinical-history') {
    const { recordId, recordLabel } = clinicalHistory.getSnapshot();
    return { restore: () => {
      if (clinicalHistory.getSnapshot().recordId !== recordId) void clinicalHistory.openForRecord(recordId, recordLabel);
    } };
  }
  if (route === 'dynamic-forms') {
    const { recordId, selectedTemplateId, view, recordLabel, recordStatus } = dynamicForms.getSnapshot();
    return { restore: () => {
      const current = dynamicForms.getSnapshot();
      if (current.recordId !== recordId || current.selectedTemplateId !== selectedTemplateId) {
        dynamicForms.openForRecord(recordId, selectedTemplateId, recordLabel, recordStatus);
      }
      if (dynamicForms.getSnapshot().view !== view) dynamicForms.setView(view);
    } };
  }
  if (route === 'diagnoses') {
    const { recordId, examId, loaiBenhAn, recordLabel } = diagnoses.getSnapshot();
    return { restore: () => {
      const current = diagnoses.getSnapshot();
      if (current.recordId !== recordId || current.examId !== examId) {
        void diagnoses.openForRecord(recordId, loaiBenhAn, recordLabel, examId);
      }
    } };
  }
  if (route === 'exam-findings') {
    const { examId, subtype, examLabel } = examFindings.getSnapshot();
    return { restore: () => {
      if (examFindings.getSnapshot().examId !== examId) void examFindings.openForExam(examId, subtype, examLabel);
    } };
  }
  if (route === 'lesion-details') {
    const { examId, subtype, examLabel } = lesionDetails.getSnapshot();
    return { restore: () => {
      if (lesionDetails.getSnapshot().examId !== examId) void lesionDetails.openForExam(examId, subtype, examLabel);
    } };
  }
  if (route === 'vital-signs') {
    const { examId, examLabel, fever } = vitalSigns.getSnapshot();
    return { restore: () => {
      if (vitalSigns.getSnapshot().examId !== examId) void vitalSigns.openForExam(examId, examLabel, fever);
    } };
  }
  if (route === 'attachments') return { target: { attachmentTarget: attachments.getSnapshot().target } };
  if (route === 'activity-proms') return { target: { activityTarget: activityProms.getSnapshot().target } };
  if (route === 'lesion-tracking') {
    const { target, hoSoManFilter, selectedEpisodeId, selectedLocationId } = lesionTracking.getSnapshot();
    return { target: { lesionTrackingTarget: { ...target, origin: target?.origin ?? 'home',
      hoSoManId: hoSoManFilter, episodeId: selectedEpisodeId, locationId: selectedLocationId } } };
  }
}

function mainTabs(role: string, showNotifications: boolean, unread: number): Tab[] {
  const tabs: Tab[] = [{ route: 'home', label: 'Trang chủ' }];
  if (role === 'bac_si' && directoryAvailable && canSearch(role)) {
    tabs.push({ route: 'patient-directory', label: 'Bệnh nhân' });
  } else if ((role === 'benh_nhan' || role === 'bac_si') && canOpenMedicalRecords(role)) {
    tabs.push({ route: 'medical-records', label: role === 'benh_nhan' ? 'Lịch sử' : 'Bệnh án' });
  } else if (role === 'dieu_duong' && profileEnabled && profileSection(role)) {
    tabs.push({ route: 'profile', label: 'Hồ sơ' });
  } else if (canOpenAdminRbac(role)) {
    tabs.push({ route: 'admin-rbac', label: 'Quản trị' });
  }
  if (showNotifications) tabs.push({ route: 'notifications', label: 'Thông báo', unread });
  tabs.push({ route: 'settings', label: 'Cài đặt' });
  return tabs;
}

function useSession() {
  const state = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const expiresAt = state.phase === 'private' ? state.account.expiresAt : undefined;

  useEffect(() => {
    let mounted = true;
    let networkEventReceived = false;
    const onNetwork = (network: Network.NetworkState) => {
      auth.setOnline(network.isConnected !== false && network.isInternetReachable !== false);
    };
    const network = Network.addNetworkStateListener((next) => {
      networkEventReceived = true;
      onNetwork(next);
    });
    const foreground = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void auth.foreground();
        void notifications.refreshDevicePermission();
        void notifications.refresh(false);
      }
    });
    const links = Linking.addEventListener('url', ({ url }) => auth.openLink(url));
    void (async () => {
      const initialNetwork = await Network.getNetworkStateAsync().catch(() => undefined);
      if (!mounted) return;
      if (!networkEventReceived && initialNetwork) onNetwork(initialNetwork);
      await auth.start();
      const restored = auth.getSnapshot();
      if (!mounted || restored.phase !== 'private') return;
      const url = await Linking.getInitialURL().catch(() => null);
      const current = auth.getSnapshot();
      if (mounted && url && current.phase === 'private' && current.account === restored.account) {
        auth.openLink(url);
        const linked = auth.getSnapshot();
        if (linked.phase !== 'private') return;
        if (linked.route === 'activity-proms' && encountersAvailable && canViewEncounters(linked.account.role)) {
          const target = activityProms.getSnapshot().target;
          auth.addColdLinkParent('encounters', target ? () => { void encounters.openExam(target.examId, target.recordId); } : undefined);
        } else if (linked.route === 'daily-scores' && linked.account.role === 'bac_si') {
          auth.addColdLinkParent('medical-records');
        } else if (linked.route === 'provocation-tests' && linked.account.role === 'bac_si') {
          const target = provocationTests.getSnapshot().target;
          auth.addColdLinkParent('encounters', target ? () => { void encounters.openExam(target.examId, target.recordId); } : undefined);
        }
      }
    })();
    return () => {
      mounted = false;
      network.remove();
      foreground.remove();
      links.remove();
    };
  }, []);

  useEffect(() => {
    if (expiresAt === undefined) return;
    // Recheck wall-clock changes as well as expiry while the app is active.
    const timer = setInterval(() => {
      if (auth.check()) {
        void auth.renewIfNeeded();
        profile.tick();
        notifications.tick();
        if (directoryAvailable) directory.tick();
        if (medicalRecordsAvailable) medicalRecords.tick();
        if (encountersAvailable) encounters.tick();
        if (dynamicFormsAvailable) dynamicForms.tick();
        if (patientIntakeAvailable) patientIntake.tick();
        if (clinicalHistoryAvailable) clinicalHistory.tick();
        if (vitalSignsAvailable) vitalSigns.tick();
        if (examFindingsAvailable) examFindings.tick();
        if (diagnosesAvailable) diagnoses.tick();
        if (lesionDetailsAvailable) lesionDetails.tick();
        if (provocationTestsAvailable) provocationTests.tick();
        if (dailyScoresAvailable) dailyScores.tick();
        if (activityPromsAvailable) activityProms.tick();
        if (labsAvailable) labs.tick();
        if (prescriptionsAvailable) prescriptions.tick();
        if (attachmentsAvailable) attachments.tick();
        if (lesionTrackingAvailable) lesionTracking.tick();
        if (topologyAvailable) topology.tick();
        if (adminRbacAvailable) adminRbac.tick();
      }
    }, 1_000);
    const expiry = setTimeout(() => auth.check(), Math.min(Math.max(0, expiresAt - Date.now()), 2_147_483_647));
    return () => {
      clearInterval(timer);
      clearTimeout(expiry);
    };
  }, [expiresAt]);

  return state;
}

const actionIcons: [RegExp, string][] = [
  [/^đăng nhập/i, '→'], [/^(gửi|xác nhận gửi|đăng ký)/i, '↑'],
  [/^(phần tiếp|tiếp tục|trang sau|bước tiếp)/i, '›'], [/^(quay lại|trang trước)/i, '‹'],
  [/^(lưu|áp dụng)/i, '✓'], [/^(thêm|tạo|mở hồ sơ mới)/i, '+'],
  [/^(x[oó]a|xoá|bỏ lọc)/i, '×'], [/^bộ lọc/i, '≡'], [/^(sửa|chỉnh sửa)/i, '✎'],
];

function Action({
  label, onPress, pending = false, disabled = false, secondary = false, muted = false, testID,
}: {
  label: string;
  onPress: () => void;
  pending?: boolean;
  disabled?: boolean;
  secondary?: boolean;
  muted?: boolean;
  testID?: string;
}) {
  const icon = actionIcons.find(([pattern]) => pattern.test(label))?.[1];
  const lightText = secondary || muted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      accessibilityState={{ disabled: disabled || pending, busy: pending }}
      disabled={disabled || pending}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, secondary && styles.secondary, muted && (disabled ? styles.inactiveButton : styles.partialButton),
        (pressed || disabled || pending) && styles.dim,
      ]}
    >
      {pending && <ActivityIndicator color={lightText ? colors.accent : colors.surface} />}
      {icon && !pending && <Text aria-hidden style={[styles.buttonText, lightText && styles.secondaryText]}>{icon}</Text>}
      <Text style={[styles.buttonText, lightText && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

function Feedback({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <Text accessibilityLiveRegion="polite" accessibilityRole={error ? 'alert' : undefined}
      style={error ? styles.error : styles.body}>
      {children}
    </Text>
  );
}

function HomeGroup({ title, children }: { title: string; children: ReactNode }) {
  if (Children.toArray(children).length === 0) return null;
  return <View style={styles.homeGroup}>
    <Text accessibilityRole="header" style={styles.groupTitle}>{title}</Text>
    <View style={styles.homeList}>{children}</View>
  </View>;
}

function HomeLink({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.homeLink, pressed && styles.homeLinkPressed]}>
    <Text style={styles.homeLinkLabel}>{label}</Text>
    <Text aria-hidden style={styles.homeChevron}>›</Text>
  </Pressable>;
}

function Login({
  issue, pending, online, cleanupFailed,
}: { issue?: Issue; pending: boolean; online: boolean; cleanupFailed?: boolean }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const passwordField = useRef<ComponentRef<typeof FocusedInput>>(null);
  const loginLabel = auth.supportsUsername ? 'Số điện thoại hoặc tên đăng nhập' : 'Số điện thoại';
  const validIdentifier = auth.validLoginIdentifier(phone);
  let phoneError: string | undefined;
  if (issue === 'phoneFormat' || (issue === 'validation' && !validIdentifier)) {
    phoneError = auth.supportsUsername ? `Kiểm tra ${loginLabel.toLowerCase()}.`
      : phone.trim() ? messages.phoneFormat : 'Nhập số điện thoại.';
  }
  const passwordError = issue === 'validation' && !password.trim() ? 'Nhập mật khẩu.' : undefined;
  useEffect(() => {
    if (issue === 'credentials') {
      setPassword('');
      passwordField.current?.focus();
    }
  }, [issue]);

  const submit = () => {
    if (pending || cleanupFailed) return;
    const offline = () => Alert.alert('Không có kết nối mạng', 'Kiểm tra kết nối rồi thử đăng nhập lại.');
    if (validIdentifier && password.trim() && !auth.getSnapshot().online) {
      offline();
      return;
    }
    void auth.login({ phone, password }).then(async () => {
      const result = auth.getSnapshot();
      if (!('issue' in result)) return;
      if (result.issue === 'offline') offline();
      if (result.issue === 'network') {
        const connection = await Network.getNetworkStateAsync().catch(() => undefined);
        if (auth.getSnapshot() === result &&
          (connection?.isConnected === false || connection?.isInternetReachable === false)) offline();
      }
    });
  };
  const hasInput = Boolean(phone.trim() || password.trim());
  const ready = validIdentifier && Boolean(password.trim());

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Đăng nhập</Text>
      <View style={styles.card}>
        <View style={styles.field}>
          <Text style={styles.label}>{loginLabel}</Text>
          <FocusedInput
            testID="login-identifier"
            accessibilityLabel={loginLabel}
            autoFocus
            autoCapitalize="none"
            autoComplete={auth.supportsUsername ? 'username' : 'tel'}
            keyboardType={auth.supportsUsername ? 'default' : 'phone-pad'}
            returnKeyType="next"
            editable={!pending && !cleanupFailed}
            onSubmitEditing={() => passwordField.current?.focus()}
            onChangeText={setPhone}
            value={phone}
            style={[styles.input, phoneError && styles.invalid]}
          />
          {phoneError && <Feedback error>{phoneError}</Feedback>}
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Mật khẩu</Text>
          <FocusedInput
            ref={passwordField}
            testID="login-password"
            accessibilityLabel="Mật khẩu"
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            returnKeyType="go"
            editable={!pending && !cleanupFailed}
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
            style={[styles.input, passwordError && styles.invalid]}
          />
          {passwordError && <Feedback error>{passwordError}</Feedback>}
        </View>
        {issue && issue !== 'phoneFormat' && (issue !== 'offline' || online) && (
          <Feedback error>{issue === 'credentials' && auth.supportsUsername
          ? 'Thông tin đăng nhập hoặc mật khẩu chưa đúng.' : messages[issue]}</Feedback>
        )}
        {!online && <Feedback>{messages.offline}</Feedback>}
        <Action label="Đăng nhập" testID="login-submit" onPress={submit} pending={pending} disabled={cleanupFailed || !hasInput} muted={!ready} />
        {cleanupFailed && <Action label="Thử lại" secondary onPress={() => void auth.retryCleanup()} />}
      </View>
    </>
  );
}

export default function App() {
  const state = useSession();
  const profileState = useSyncExternalStore(profile.subscribe, profile.getSnapshot);
  const triageState = useSyncExternalStore(triage.subscribe, triage.getSnapshot);
  const notificationState = useSyncExternalStore(notifications.subscribe, notifications.getSnapshot);
  const recoveryState = useSyncExternalStore(recovery.subscribe, recovery.getSnapshot);
  const adminRbacState = useSyncExternalStore(adminRbac.subscribe, adminRbac.getSnapshot);
  const intakeState = useSyncExternalStore(patientIntake.subscribe, patientIntake.getSnapshot);
  const viewingPatientHistory = state.phase === 'private' && state.route === 'medical-records' &&
    patientIntakeAvailable && canUsePatientIntake(state.account.role);
  useEffect(() => {
    if (viewingPatientHistory) patientIntake.refreshRecords();
  }, [viewingPatientHistory, intakeState.online]);
  const recoveryOpen = Boolean(recoveryState.screen);
  const triageStep = triageState.step;
  const usedHandoffs = useRef(new WeakSet<object>());
  const inTriage = triageAvailable && triageStep !== 'closed';
  const showNotifications = notificationsAvailable && state.phase === 'private' && knownRole(state.account.role);
  const unread = notificationState.inbox?.rows.filter((row) => !row.is_read).length ?? 0;
  const banner = showNotifications && !inTriage && !recoveryOpen ? notificationState.banner : undefined;

  const [pendingPush, setPendingPush] = useState<Push>();
  useEffect(() => {
    if (featureSource['push-notifications'] !== 'remote') return;
    return subscribeToPush(
      (data) => { void notifications.receive(data); },
      (data) => {
        if (auth.getSnapshot().phase !== 'public') setPendingPush(readPush(data));
      },
      (token) => notifications.nativeTokenRotated(token),
    );
  }, []);
  useEffect(() => {
    if (!pendingPush) return;
    if (state.phase === 'public') { setPendingPush(undefined); return; }
    if (!showNotifications || !notificationState.online || notificationState.loading ||
        notificationState.pending || !notificationState.preferences) return;
    const open = () => { setPendingPush(undefined); void notifications.openNativePush(pendingPush); };
    if (state.phase === 'private' && state.route === 'notifications') open();
    else auth.openContext('notifications', open);
  }, [pendingPush, showNotifications, notificationState.online, notificationState.loading,
    notificationState.pending, notificationState.preferences, state.phase, state.phase === 'private' ? state.route : undefined]);

  const [panel, setPanel] = useState<Panel>({});
  const navigationKey = state.phase === 'private' ? state.navigationKey : undefined;
  const route = state.phase === 'private' ? state.route : undefined;
  const recordsAllowed = state.phase === 'private' && canOpenMedicalRecords(state.account.role);
  useEffect(() => {
    if (route === 'medical-records' && !recordsAllowed) auth.enforceMedicalRecordsAccess();
  }, [route, recordsAllowed]);
  const registerPanel = useCallback((next: Panel) => {
    setPanel(next);
    return () => setPanel((current) => current === next ? {} : current);
  }, []);
  useLayoutEffect(() => auth.bindNavigationContext(captureScreen), []);

  const hasBack = Boolean(recoveryOpen || inTriage || (route && route !== 'home'));
  const busy = Boolean(panel.busy || recoveryState.pending || (state.phase === 'public' && state.pending));
  useLayoutEffect(() => auth.bindNavigationGuard((proceed) => {
    if (busy) return false;
    if (!panel.dirty) return true;
    confirmDiscard(proceed);
    return false;
  }), [busy, panel.dirty]);

  const goBack = useCallback(() => {
    if (!hasBack) return false;
    if (busy) return true;
    const source = auth.getSnapshot();
    const action = () => {
      const active = auth.getSnapshot();
      if (source.phase === 'private' && (active.phase !== 'private' || source.navigationKey !== active.navigationKey)) return;
      if (recoveryOpen) recovery.back();
      else if (inTriage) triage.back();
      else if (panel.back) panel.back();
      else auth.back();
    };
    if (panel.dirty) confirmDiscard(action);
    else action();
    return true;
  }, [hasBack, busy, recoveryOpen, inTriage, panel]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', goBack);
    return () => back.remove();
  }, [goBack]);

  const { scroll, scrollOffset, revealInput, keyboardVisible } = useKeyboardScroll();
  const scrollContent = useRef<ComponentRef<typeof View>>(null);
  const scrollToField = (field: ComponentRef<typeof View>) => {
    const content = scrollContent.current;
    if (content) field.measureLayout(content, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y), animated: false }));
  };
  const offsets = useRef(new Map<string, number>());
  const memories = useRef(new Map<number, Map<string, unknown>>());
  let memory = navigationKey === undefined ? undefined : memories.current.get(navigationKey);
  if (navigationKey !== undefined && !memory) {
    memory = new Map();
    memories.current.set(navigationKey, memory);
  }
  const scrollKey = navigationKey === undefined ? undefined : `${navigationKey}/${panel.id ?? ''}`;
  const restoreOffset = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const keys = new Set(auth.navigationKeys().map(String));
    for (const key of memories.current.keys()) {
      if (!keys.has(String(key))) memories.current.delete(key);
    }
    for (const key of offsets.current.keys()) {
      if (!keys.has(key.split('/')[0])) offsets.current.delete(key);
    }
    const y = scrollKey ? offsets.current.get(scrollKey) ?? 0 : 0;
    restoreOffset.current = y || undefined;
    scroll.current?.scrollTo({ y, animated: false });
  }, [scrollKey, triageStep, recoveryState.screen]);

  const tabs = state.phase === 'private' ? mainTabs(state.account.role, showNotifications, unread) : [];
  const showTabs = !inTriage && !recoveryOpen && !panel.detail && tabs.some((tab) => tab.route === route);
  const openTab = (next: Route) => {
    if (busy || route === next) return;
    auth.openRoot(next, next === 'notifications' ? () => notifications.closeNotice()
      : next === 'medical-records' && state.phase === 'private'
        ? () => { if (canListRecords(state.account.role)) medicalRecords.openList(); else medicalRecords.closeDetail(); }
        : undefined);
  };
  useEffect(() => {
    if (triageStep !== 'identity') return;
    profile.open();
    return () => profile.closeHis();
  }, [triageStep]);

  let content: ReactNode;

  if (state.phase === 'starting') {
    content = <ActivityIndicator accessibilityLabel="Đang kiểm tra phiên" color={colors.accent} size="large" />;
  } else if (state.phase === 'public' && state.pending === 'cleanup') {
    content = <ActivityIndicator accessibilityLabel="Đang kết thúc phiên" color={colors.accent} size="large" />;
  } else if (recoveryState.screen &&
      (state.phase === 'public' || (state.route === 'change-password' && recoveryState.screen === 'change'))) {
    content = <RecoveryScreen key={recoveryState.screen} flow={recovery} state={recoveryState}
      online={state.online} Action={Action} Feedback={Feedback} />;
  } else if (inTriage && triageStep !== 'login') {
    const scopedProfile = state.phase === 'private' ? profile.snapshotFor(state.account) : undefined;
    const canContinueIntake = Boolean(
      patientIntakeAvailable && state.phase === 'private' && canUsePatientIntake(state.account.role) &&
      triageState.step === 'handoff',
    );
    content = <TriageScreen flow={triage} state={triageState} online={state.online} profile={scopedProfile}
      emergencyNumber={triageEmergencyNumber}
      canOpenHis={Boolean(scopedProfile && profile.canOpenHis())} openHis={() => void profile.openHis()}
      retryProfile={() => void profile.refresh(true)}
      continueIntake={canContinueIntake ? () => {
        const handoff = triage.getHandoffContext();
        if (!handoff) return;
        auth.openContext('patient-intake', () => {
          if (usedHandoffs.current.has(handoff)) return;
          usedHandoffs.current.add(handoff);
          void patientIntake.startFromTriage({
            branch: handoff.branch,
            weeks: handoff.duration.weeks,
            manifestation: handoff.duration.manifestation,
            lesionDuration: handoff.duration.lesionDuration,
            risk: handoff.risk,
          });
        });
      } : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.phase === 'public') {
    content = (
      <>
        {inTriage && <Feedback>Đăng nhập tài khoản bệnh nhân để tiếp tục sàng lọc.</Feedback>}
        {recoveryState.notice && <Feedback>{recoveryNotice(recoveryState.notice)}</Feedback>}
        <Login {...state} pending={state.pending === 'login'} />
        <Action label="Quên mật khẩu" secondary disabled={Boolean(state.pending || state.cleanupFailed)}
          onPress={() => recovery.open('forgot')} />
        {recovery.signupAvailable && (
          <Action label={recovery.signupTitle} secondary disabled={Boolean(state.pending || state.cleanupFailed)}
            onPress={() => recovery.open('signup')} />
        )}
        {inTriage ? <Action label="Thoát sàng lọc" secondary onPress={triage.close} /> : (
          triageAvailable && <Action label="Sàng lọc" secondary disabled={Boolean(state.pending || state.cleanupFailed)}
            onPress={() => triage.start()} />
        )}
      </>
    );
  } else if (state.route === 'settings') {
    content = (
      <>
        <Text accessibilityRole="header" style={styles.title}>Cài đặt</Text>
        <View style={styles.card}>
          {showNotifications && <Action label="Cài đặt thông báo" secondary
            onPress={() => auth.open('notification-settings')} />}
          {knownRole(state.account.role) && <Action label="Đổi mật khẩu" secondary
            onPress={() => recovery.open('change')} />}
          <Action label="Đăng xuất" onPress={() => void auth.logout()} />
        </View>
      </>
    );
  } else if (state.route === 'profile') {
    content = <ProfileScreen feature={profile} state={profileState}
      accountId={state.account.accountId} role={state.account.role} source={featureSource.profile}
      openTopology={topologyAvailable && canReadTopology(state.account.role)
        ? (branchId) => auth.openTopology({ ...(branchId ? { branchId } : {}), origin: 'profile' }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'topology') {
    content = <TopologyScreen feature={topology} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'admin-rbac' && canOpenAdminRbac(state.account.role)) {
    content = <AdminRbacScreen feature={adminRbac} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'patient-directory') {
    content = <DirectoryScreen feature={directory}
      openRecords={canOpenMedicalRecords(state.account.role) ? (personId, name) => {
        auth.openContext('medical-records', () => { medicalRecords.openForPatient(String(personId), name); });
      } : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'medical-records' && canOpenMedicalRecords(state.account.role)) {
    content = <MedicalRecordsScreen feature={medicalRecords}
      intakeRecords={viewingPatientHistory ? intakeState.records : undefined}
      openIntakeRecord={viewingPatientHistory ? (record) => {
        auth.openContext('patient-intake', () => {
          void patientIntake.openExistingRecord(record.recordId, record.branch, record.status);
        });
      } : undefined}
      openDailyScores={dailyScoresAvailable && state.account.role === 'bac_si' ? (recordId) => auth.openDailyScores(recordId) : undefined}
      openEncounters={encountersAvailable ? (recordId, label) => {
        auth.openContext('encounters', () => { encounters.openForRecord(recordId, label); });
      } : undefined}
      openExam={encountersAvailable ? (examId, recordId) => {
        auth.openContext('encounters', () => { void encounters.openExam(examId, recordId); });
      } : undefined}
      openDynamicForms={dynamicFormsAvailable && canViewDynamicForms(state.account.role)
        ? (recordId, templateId, label, recordStatus) => {
            auth.openContext('dynamic-forms', () => { dynamicForms.openForRecord(recordId, templateId, label, recordStatus); });
          } : undefined}
      openClinicalHistory={clinicalHistoryAvailable && canViewClinicalHistory(state.account.role)
        ? (recordId, label) => {
            auth.openContext('clinical-history', () => { void clinicalHistory.openForRecord(recordId, label); });
          } : undefined}
      openDiagnoses={diagnosesAvailable && canManageDiagnoses(state.account.role)
        ? (recordId, loaiBenhAn, label) => {
            auth.openContext('diagnoses', () => { void diagnoses.openForRecord(recordId, loaiBenhAn, label); });
          } : undefined}
      openLabs={labsAvailable && canReadLabs(state.account.role)
        ? (target) => auth.openLabs(target) : undefined}
      openPrescriptions={prescriptionsAvailable && canReadPrescriptions(state.account.role)
        ? (target) => auth.openPrescriptions(target) : undefined}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (recordId, label) => auth.openAttachments({ recordId, label, origin: 'medical-records' }) : undefined}
      openLesionTracking={lesionTrackingAvailable && canViewLesionTracking(state.account.role)
        ? (recordId, label) => auth.openLesionTracking({ hoSoManId: recordId, label, origin: 'medical-records' }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'attachments') {
    content = <AttachmentsScreen feature={attachments}
      openLesionTracking={lesionTrackingAvailable && canViewLesionTracking(state.account.role)
        ? (recordId, attachmentId) => auth.openLesionTracking({
            hoSoManId: recordId,
            attachmentId,
            label: `Từ Kho ảnh · Tệp #${attachmentId}`,
            origin: 'attachments',
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'lesion-tracking') {
    content = <LesionTrackingScreen feature={lesionTracking}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (recordId) => auth.openAttachments({
            recordId,
            purposeHint: 'Anh ton thuong',
            label: `Chọn ảnh cho nhật ký tổn thương`,
            origin: 'lesion-tracking',
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'daily-scores') {
    content = <DailyScoresScreen feature={dailyScores}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'activity-proms') {
    content = <ActivityPromsScreen feature={activityProms} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'labs') {
    content = <LabsScreen feature={labs} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'prescriptions') {
    content = <PrescriptionsScreen feature={prescriptions} scrollToField={scrollToField} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'encounters') {
    content = <EncountersScreen feature={encounters}
      openRecords={canOpenMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      openClinicalHistory={clinicalHistoryAvailable && canViewClinicalHistory(state.account.role)
        ? (recordId, label) => {
            auth.openContext('clinical-history', () => { void clinicalHistory.openForRecord(recordId, label); });
          } : undefined}
      openVitalSigns={vitalSignsAvailable && canViewVitalSigns(state.account.role)
        ? (examId, label, fever) => {
            auth.openContext('vital-signs', () => { void vitalSigns.openForExam(examId, label, fever); });
          } : undefined}
      openExamFindings={examFindingsAvailable && canManageExamFindings(state.account.role)
        ? (examId, subtype, label) => {
            auth.openContext('exam-findings', () => { void examFindings.openForExam(examId, subtype, label); });
          } : undefined}
      openDiagnoses={diagnosesAvailable && canManageDiagnoses(state.account.role)
        ? (recordId, loaiBenhAn, label, examId) => {
            auth.openContext('diagnoses', () => { void diagnoses.openForRecord(recordId, loaiBenhAn, label, examId); });
          } : undefined}
      openLesionDetails={lesionDetailsAvailable && canViewLesionDetails(state.account.role)
        ? (examId, subtype, label) => {
            auth.openContext('lesion-details', () => { void lesionDetails.openForExam(examId, subtype, label); });
          } : undefined}
      openActivityProms={activityPromsAvailable && canReadActivity(state.account.role)
        ? (target) => auth.openActivityProms(target) : undefined}
      provocationEmployeeId={provocationEmployeeId(state.account.accountId)}
      openProvocationTests={provocationTestsAvailable && state.account.role === 'bac_si'
        ? (target) => auth.open('provocation-tests', target) : undefined}
      openLabs={labsAvailable && canReadLabs(state.account.role)
        ? (target) => auth.openLabs(target) : undefined}
      openPrescriptions={prescriptionsAvailable && canReadPrescriptions(state.account.role)
        ? (target) => auth.openPrescriptions(target) : undefined}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (target) => auth.openAttachments(target) : undefined}
      openLesionTracking={lesionTrackingAvailable && canViewLesionTracking(state.account.role)
        ? (target) => auth.openLesionTracking(target) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'provocation-tests') {
    content = <ProvocationTestsScreen feature={provocationTests}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'vital-signs') {
    content = <VitalSignsScreen feature={vitalSigns}
      openEncounters={encountersAvailable && canViewEncounters(state.account.role)
        ? () => auth.open('encounters') : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'exam-findings') {
    content = <ExamFindingsScreen feature={examFindings}
      openEncounters={encountersAvailable && canViewEncounters(state.account.role)
        ? () => auth.open('encounters') : undefined}
      openLesionDetails={lesionDetailsAvailable && canViewLesionDetails(state.account.role)
        ? (examId, subtype, label) => {
            auth.openContext('lesion-details', () => { void lesionDetails.openForExam(examId, subtype, label); });
          } : undefined}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (purposeHint, label) => auth.openAttachments({
            recordId: encounters.getSnapshot().detail?.recordId ?? '',
            purposeHint,
            label,
            origin: 'exam-findings',
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'lesion-details') {
    content = <LesionDetailsScreen feature={lesionDetails}
      openEncounters={encountersAvailable && canViewEncounters(state.account.role)
        ? () => auth.open('encounters') : undefined}
      openExamFindings={examFindingsAvailable && canManageExamFindings(state.account.role)
        ? (examId, subtype, label) => {
            auth.openContext('exam-findings', () => { void examFindings.openForExam(examId, subtype, label); });
          } : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'diagnoses') {
    content = <DiagnosesScreen feature={diagnoses}
      openRecords={canOpenMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      openEncounters={encountersAvailable && canViewEncounters(state.account.role)
        ? () => auth.open('encounters') : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'clinical-history') {
    content = <ClinicalHistoryScreen feature={clinicalHistory}
      openRecords={canOpenMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'dynamic-forms') {
    content = <DynamicFormsScreen feature={dynamicForms} scrollToField={scrollToField}
      openRecords={canOpenMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (recordId, questionKey, optionValue) => auth.openAttachments({
            recordId, questionKey, optionValue, origin: 'dynamic-forms',
            answerId: attachments.mode === 'mock' ? questionKey
              : dynamicForms.getSnapshot().answers?.items.find(answer => answer.questionId === questionKey)?.id,
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'patient-intake') {
    content = <PatientIntakeScreen feature={patientIntake} scrollToField={scrollToField}
      openHistory={canOpenMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (recordId, questionKey, optionValue) => auth.openAttachments({
            recordId, questionKey, optionValue, origin: 'patient-intake',
            answerId: attachments.mode === 'mock' ? questionKey : undefined,
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'notifications') {
    content = <InboxScreen feature={notifications} state={notificationState} Action={Action} Feedback={Feedback}
      settings={() => auth.open('notification-settings')}
      openEncounter={encountersAvailable && canViewEncounters(state.account.role) ? (examId) => {
        auth.openContext('encounters', () => { void encounters.openExam(examId); });
      } : undefined}
      openLabResult={labsAvailable && canReadLabs(state.account.role) ? (examId) => {
        auth.openLabs({ examId, origin: 'notifications' });
      } : undefined}
      openPrescription={prescriptionsAvailable && canReadPrescriptions(state.account.role) ? (examId) => {
        auth.openPrescriptions({ examId, origin: 'notifications' });
      } : undefined} />;
  } else if (state.route === 'notification-settings') {
    content = <PreferencesScreen mock={featureSource['push-notifications'] === 'mock'} feature={notifications} state={notificationState} Action={Action} Feedback={Feedback}
      simulate={() => {
        const row = notificationState.inbox?.rows[0];
        if (row) void notifications.receive({ notification_id: row.id, type: row.type, reference_id: row.reference_id });
      }} />;
  } else {
    const role = state.account.role;
    const roleLabel = knownRole(role) ? roles[role] : undefined;
    const hasProfile = profileEnabled && Boolean(profileSection(role));
    const confirmed = hasProfile ? profileState.person : state.profile;
    const name = hasProfile ? profileState.person?.fields.full_name : state.profile?.data.fullName ?? state.name;
    const pending = hasProfile ? profileState.restoring || profileState.reading === 'person' : state.profilePending;
    const issue = hasProfile && profileState.reads.person ? profileMessage(profileState.reads.person)
      : state.profileIssue ? messages[state.profileIssue] : undefined;
    content = (
      <>
        <View style={styles.homeIntro}>
          {roleLabel && name && <Text style={styles.role}>{roleLabel}</Text>}
          <Text accessibilityRole="header" style={styles.title}>{name ?? roleLabel ?? 'Trang chủ'}</Text>
          {!roleLabel && <Feedback error>Vai trò này chưa có quyền sử dụng trang chủ.</Feedback>}
          {!state.online && <Feedback>
            {confirmed ? 'Đang xem thông tin đã tải.' : 'Bạn đang ngoại tuyến.'}
          </Feedback>}
          {confirmed && (
            <Feedback>{`Tải lúc ${formatVietnameseDateTime(confirmed.fetchedAt)}`}</Feedback>
          )}
          {!state.online && roleLabel && !confirmed && !pending && (
            <Feedback>Chưa có thông tin hồ sơ trên thiết bị.</Feedback>
          )}
          {pending && <ActivityIndicator accessibilityLabel="Đang tải thông tin" color={colors.accent} />}
          {issue && <Feedback error>{issue}</Feedback>}
          {issue && state.online && (
            <Action label="Thử lại" onPress={() => void (hasProfile ? profile.refresh(true) : auth.loadProfile(true))} secondary />
          )}
        </View>
        <HomeGroup title={role === 'benh_nhan' ? 'Hồ sơ và tái khám' : 'Bệnh án và phiên khám'}>
          {triageAvailable && role === 'benh_nhan' && <HomeLink label="Sàng lọc" onPress={() => triage.start()} />}
          {patientIntakeAvailable && canUsePatientIntake(role) && (
            <HomeLink label="Khai hồ sơ bệnh án" onPress={() => auth.openContext('patient-intake', () => patientIntake.backToSelect())} />
          )}
          {directoryAvailable && canSearch(role) && <HomeLink label="Tìm bệnh nhân"
            onPress={() => auth.open('patient-directory')} />}
          {canOpenMedicalRecords(role) && (
            <HomeLink label={canListRecords(role) ? 'Hồ sơ bệnh án' : 'Lịch sử hồ sơ'}
              onPress={() => auth.open('medical-records')} />
          )}
          {encountersAvailable && canViewEncounters(role) && (
            <HomeLink label={canListRecords(role) ? 'Phiên khám & Tái khám' : 'Dặn dò & Tái khám'}
              onPress={() => auth.open('encounters')} />
          )}
        </HomeGroup>
        <HomeGroup title={role === 'benh_nhan' ? 'Theo dõi và hình ảnh' : 'Công cụ chuyên môn'}>
          {dailyScoresAvailable && role === 'benh_nhan' && (
            <HomeLink label="Nhật ký điểm" onPress={() => auth.openDailyScores()} />
          )}
          {clinicalHistoryAvailable && canViewClinicalHistory(role) && (
            <HomeLink label="Bệnh sử"
              onPress={() => auth.open('clinical-history')} />
          )}
          {vitalSignsAvailable && canViewVitalSigns(role) && (
            <HomeLink label="Dấu hiệu sinh tồn"
              onPress={() => auth.open('vital-signs')} />
          )}
          {examFindingsAvailable && canManageExamFindings(role) && (
            <HomeLink label="Khám thực thể"
              onPress={() => auth.open('exam-findings')} />
          )}
          {diagnosesAvailable && canManageDiagnoses(role) && (
            <HomeLink label="Chẩn đoán"
              onPress={() => auth.open('diagnoses')} />
          )}
          {lesionDetailsAvailable && canViewLesionDetails(role) && (
            <HomeLink label="Chi tiết tổn thương"
              onPress={() => auth.open('lesion-details')} />
          )}
          {provocationTestsAvailable && role === 'admin' && (
            <HomeLink label="Danh mục nghiệm pháp" onPress={() => auth.open('provocation-tests')} />
          )}
          {attachmentsAvailable && canUseAttachments(role) && (
            <HomeLink label="Kho ảnh" onPress={() => auth.openAttachments({ recordId: '', origin: 'home' })} />
          )}
          {lesionTrackingAvailable && canViewLesionTracking(role) && (
            <HomeLink label="Nhật ký đợt tổn thương" onPress={() => auth.openLesionTracking({ origin: 'home' })} />
          )}
          {dynamicFormsAvailable && canViewDynamicForms(role) && (
            <HomeLink label="Biểu mẫu động" onPress={() => auth.open('dynamic-forms')} />
          )}
        </HomeGroup>
        <HomeGroup title={role === 'admin' ? 'Quản lý hệ thống' : 'Thông tin cá nhân và cơ sở khám'}>
          {hasProfile && <HomeLink label="Hồ sơ" onPress={() => auth.open('profile')} />}
          {topologyAvailable && canReadTopology(role) && (
            <HomeLink
              label="Chi nhánh & Phòng khám"
              onPress={() => auth.openTopology({ origin: 'home' })}
            />
          )}
          {canOpenAdminRbac(role) && (
            <HomeLink
              label="Tài khoản và phân quyền"
              onPress={() => auth.open('admin-rbac')}
            />
          )}
          {!canOpenAdminRbac(role) && canShowOwnPermissions(role) && (
            <View style={{ gap: 6, padding: 14 }}>
              <Text style={styles.label}>Quyền vai trò của tôi (chỉ đọc)</Text>
              {adminRbacState.ownPermissionsError ? (
                <Feedback error>{adminRbacState.ownPermissionsError}</Feedback>
              ) : adminRbacState.loadingMyPermissions ? (
                <Feedback>Đang tải quyền vai trò...</Feedback>
              ) : adminRbacState.myPermissions && adminRbacState.myPermissions.length > 0 ? (
                <Feedback>
                  {adminRbacState.myPermissions.map((p) => p.permissionName).join(', ')}
                </Feedback>
              ) : (
                <Feedback>Chưa có dữ liệu quyền vai trò.</Feedback>
              )}
              {state.online && (
                <Action
                  label="Tải lại quyền vai trò"
                  secondary
                  disabled={adminRbacState.loadingMyPermissions}
                  onPress={() => void adminRbac.loadMyPermissions(true)}
                />
              )}
            </View>
          )}
          {!profileEnabled && profileSection(role) && <Feedback error>Kiểm tra cấu hình nguồn hồ sơ.</Feedback>}
        </HomeGroup>
      </>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView behavior="padding" style={styles.safeArea}>
          <AppHeader title={recoveryOpen || inTriage ? 'DrMayDay' : route ? titles[route] : 'DrMayDay'}
            back={hasBack ? goBack : undefined} busy={busy} />
          <ScrollView ref={scroll} contentContainerStyle={[styles.scroll, keyboardVisible && { paddingBottom: 64 }]} keyboardShouldPersistTaps="handled"
            scrollEventThrottle={32}
            onScrollBeginDrag={() => { restoreOffset.current = undefined; }}
            onScroll={({ nativeEvent }) => {
              scrollOffset.current = nativeEvent.contentOffset.y;
              if (scrollKey && restoreOffset.current === undefined) offsets.current.set(scrollKey, Math.max(0, nativeEvent.contentOffset.y));
            }}
            onContentSizeChange={(_, height) => {
              const y = restoreOffset.current;
              if (y === undefined || height < y) return;
              restoreOffset.current = undefined;
              scroll.current?.scrollTo({ y, animated: false });
            }}>
            <ScreenNavigation.Provider value={registerPanel}>
              <ScreenMemory.Provider value={memory}>
                <View ref={scrollContent} collapsable={false} key={navigationKey ?? state.phase} style={styles.column}>
                  {banner && <Action label="Có thông báo mới · Mở hộp thư" secondary disabled={notificationState.pending || busy}
                    onPress={() => {
                      if (notifications.getSnapshot().banner !== banner || !auth.check()) return;
                      if (route === 'notifications') void notifications.openPush(banner);
                      else auth.openContext('notifications', () => { void notifications.openPush(banner); });
                    }} />}
                  <InputFocus.Provider value={revealInput}>{content}</InputFocus.Provider>
                </View>
              </ScreenMemory.Provider>
            </ScreenNavigation.Provider>
          </ScrollView>
          {showTabs && route && !keyboardVisible && <TabBar tabs={tabs} active={route} open={openTab} />}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 28 },
  column: { alignSelf: 'center', width: '100%', maxWidth: 640, gap: 16 },
  role: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 28, fontWeight: '800' },
  homeIntro: { backgroundColor: colors.accentTint, borderRadius: 14, padding: 18, gap: 8 },
  homeGroup: { gap: 8, marginBottom: 3 },
  groupTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  homeList: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.divider, overflow: 'hidden' },
  homeLink: { minHeight: 54, paddingHorizontal: 14, paddingVertical: 9, alignItems: 'center', flexDirection: 'row',
    justifyContent: 'space-between', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.divider },
  homeLinkPressed: { backgroundColor: colors.accentTint },
  homeLinkLabel: { color: colors.ink, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  homeChevron: { color: colors.accent, fontSize: 24 },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, gap: 16, borderWidth: 1, borderColor: colors.divider },
  field: { gap: 6 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  input: { color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10, minHeight: 52, paddingHorizontal: 12, fontSize: 17 },
  invalid: { borderColor: colors.error },
  body: { color: colors.muted, fontSize: 16, lineHeight: 23 },
  error: { color: colors.error, fontSize: 16, lineHeight: 23 },
  button: {
    minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accent, padding: 12, flexDirection: 'row', gap: 8,
  },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  secondary: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  inactiveButton: { backgroundColor: colors.divider },
  partialButton: { backgroundColor: colors.accentTint },
  secondaryText: { color: colors.accent },
  dim: { opacity: 0.65 },
});
