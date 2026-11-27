import * as Network from 'expo-network';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, AppState, BackHandler, KeyboardAvoidingView, Linking, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { knownRole, phonePattern, roles } from './auth/contracts';
import { messages } from './auth/issues';
import type { Issue } from './auth/issues';
import { auth, adminRbac, adminRbacAvailable, attachments, attachmentsAvailable, clinicalHistory, clinicalHistoryAvailable, diagnoses, diagnosesAvailable, directory, directoryAvailable, dynamicForms, dynamicFormsAvailable, encounters,
  encountersAvailable, examFindings, examFindingsAvailable, featureSource, lesionDetails, lesionDetailsAvailable, lesionTracking, lesionTrackingAvailable, medicalRecords, medicalRecordsAvailable, notifications,
  notificationsAvailable, patientIntake, patientIntakeAvailable, profile, profileEnabled, recovery, triage, triageAvailable,
  activityProms, activityPromsAvailable, dailyScores, dailyScoresAvailable, labs, labsAvailable,
  prescriptions, prescriptionsAvailable, provocationEmployeeId, provocationTests, provocationTestsAvailable, topology, topologyAvailable, vitalSigns, vitalSignsAvailable } from './nativeSession';
import { profileSection } from './profile/contracts';
import { ProfileScreen } from './profile/ProfileScreen';
import { profileMessage } from './profile/state';
import { TriageScreen } from './triage/TriageScreen';
import { InboxScreen, PreferencesScreen } from './notifications/Screens';
import { RecoveryScreen, recoveryNotice } from './recovery/Screens';
import { DirectoryScreen } from './patient-directory/DirectoryScreen';
import { canSearch } from './patient-directory/contracts';
import { MedicalRecordsScreen } from './medical-records/MedicalRecordsScreen';
import { canListRecords, canViewMedicalRecords } from './medical-records/contracts';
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
import { canAccessAdminRbac, canReadOwnPermissions } from './admin-rbac/contracts';

const colors = {
  background: '#EFF5F1',
  surface: '#FFFFFF',
  ink: '#102A25',
  muted: '#405D56',
  accent: '#075A47',
  border: '#B6CCC3',
  error: '#A12430',
};

function useSession() {
  const state = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const expiresAt = state.phase === 'private' ? state.account.expiresAt : undefined;
  const route = state.phase === 'private' ? state.route : undefined;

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

  useEffect(() => {
    if (route !== 'settings' && route !== 'notifications' && route !== 'notification-settings' &&
        route !== 'patient-directory' && route !== 'medical-records' && route !== 'encounters' &&
        route !== 'dynamic-forms' && route !== 'patient-intake' && route !== 'clinical-history' &&
        route !== 'vital-signs' && route !== 'exam-findings' && route !== 'diagnoses' &&
        route !== 'lesion-details' && route !== 'provocation-tests' && route !== 'daily-scores' &&
        route !== 'activity-proms' && route !== 'labs' && route !== 'prescriptions' && route !== 'attachments' && route !== 'lesion-tracking' && route !== 'topology' && route !== 'admin-rbac') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route === 'activity-proms') {
        backFromActivity();
        return true;
      }
      if (route === 'labs') {
        backFromLabs();
        return true;
      }
      if (route === 'prescriptions') {
        backFromPrescriptions();
        return true;
      }
      if (route === 'attachments') {
        backFromAttachments();
        return true;
      }
      if (route === 'lesion-tracking') {
        backFromLesionTracking();
        return true;
      }
      if (route === 'topology') {
        backFromTopology();
        return true;
      }
      const clinicalProvocation = route === 'provocation-tests' && Boolean(provocationTests.getSnapshot().target);
      const session = auth.getSnapshot();
      const dailyDoctor = route === 'daily-scores' && session.phase === 'private' && session.account.role === 'bac_si';
      auth.open(dailyDoctor ? 'medical-records' : clinicalProvocation ? 'encounters' : route === 'notification-settings' ? 'settings' : 'home');
      return true;
    });
    return () => back.remove();
  }, [route]);

  return state;
}

function backFromActivity() {
  const activity = activityProms.getSnapshot();
  const session = auth.getSnapshot();
  if (session.phase !== 'private') return;
  const target = activity.target;
  if (target && activity.entry && encounters.getSnapshot().examId !== target.examId) {
    void encounters.openExam(target.examId, target.recordId);
  }
  auth.open('encounters');
}

function backFromLabs() {
  const origin = labs.getSnapshot().target?.origin;
  if (origin === 'encounters' && encountersAvailable) {
    auth.open('encounters');
    return;
  }
  if (origin === 'medical-records' && medicalRecordsAvailable) {
    auth.open('medical-records');
    return;
  }
  if (origin === 'notifications' && notificationsAvailable) {
    auth.open('notifications');
    return;
  }
  auth.open('home');
}

function backFromPrescriptions() {
  const origin = prescriptions.getSnapshot().target?.origin;
  if (origin === 'encounters' && encountersAvailable) {
    auth.open('encounters');
    return;
  }
  if (origin === 'records' && medicalRecordsAvailable) {
    auth.open('medical-records');
    return;
  }
  if (origin === 'notifications' && notificationsAvailable) {
    auth.open('notifications');
    return;
  }
  auth.open('home');
}

function backFromAttachments() {
  const origin = attachments.getSnapshot().target?.origin;
  if (origin === 'medical-records' && medicalRecordsAvailable) { auth.open('medical-records'); return; }
  if (origin === 'encounters' && encountersAvailable) { auth.open('encounters'); return; }
  if (origin === 'exam-findings' && examFindingsAvailable) { auth.open('exam-findings'); return; }
  if (origin === 'patient-intake' && patientIntakeAvailable) { auth.open('patient-intake'); return; }
  if (origin === 'dynamic-forms' && dynamicFormsAvailable) { auth.open('dynamic-forms'); return; }
  if (origin === 'lesion-tracking' && lesionTrackingAvailable) { auth.open('lesion-tracking'); return; }
  auth.open('home');
}

function backFromLesionTracking() {
  const origin = lesionTracking.getSnapshot().target?.origin;
  if (origin === 'medical-records' && medicalRecordsAvailable) { auth.open('medical-records'); return; }
  if (origin === 'encounters' && encountersAvailable) { auth.open('encounters'); return; }
  if (origin === 'attachments' && attachmentsAvailable) { auth.open('attachments'); return; }
  auth.open('home');
}

function backFromTopology() {
  const origin = topology.getSnapshot().target?.origin;
  if (origin === 'profile' && profileEnabled) { auth.open('profile'); return; }
  auth.open('home');
}

function Action({
  label, onPress, pending = false, disabled = false, secondary = false,
}: {
  label: string;
  onPress: () => void;
  pending?: boolean;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || pending, busy: pending }}
      disabled={disabled || pending}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, secondary && styles.secondary, (pressed || disabled || pending) && styles.dim,
      ]}
    >
      {pending && <ActivityIndicator color={secondary ? colors.accent : colors.surface} />}
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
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

function Login({
  issue, pending, online, cleanupFailed,
}: { issue?: Issue; pending: boolean; online: boolean; cleanupFailed?: boolean }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const passwordField = useRef<TextInput>(null);
  let phoneError: string | undefined;
  if (issue === 'phoneFormat' || (issue === 'validation' && !phonePattern.test(phone.trim()))) {
    phoneError = phone.trim() ? messages.phoneFormat : 'Nhập số điện thoại.';
  }
  const passwordError = issue === 'validation' && !password.trim() ? 'Nhập mật khẩu.' : undefined;
  useEffect(() => {
    if (issue === 'credentials') {
      setPassword('');
      passwordField.current?.focus();
    }
  }, [issue]);

  const submit = () => {
    if (!pending && !cleanupFailed) void auth.login({ phone, password });
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Đăng nhập</Text>
      <View style={styles.card}>
        <View style={styles.field}>
          <Text style={styles.label}>Số điện thoại</Text>
          <TextInput
            accessibilityLabel="Số điện thoại"
            autoFocus
            autoComplete="tel"
            keyboardType="phone-pad"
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
          <TextInput
            ref={passwordField}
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
          <Feedback error>{messages[issue]}</Feedback>
        )}
        {!online && <Feedback>{messages.offline}</Feedback>}
        <Action label="Đăng nhập" onPress={submit} pending={pending} disabled={cleanupFailed} />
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
  const recoveryOpen = Boolean(recoveryState.screen);
  const triageStep = triageState.step;
  const inTriage = triageAvailable && triageStep !== 'closed';
  const showNotifications = notificationsAvailable && state.phase === 'private' && knownRole(state.account.role);
  const unread = notificationState.inbox?.rows.filter((row) => !row.is_read).length ?? 0;
  const banner = showNotifications && !inTriage && !recoveryOpen ? notificationState.banner : undefined;

  useEffect(() => {
    if (!inTriage && !recoveryOpen) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (recovery.getSnapshot().screen) {
        recovery.back();
        return true;
      }
      if (inTriage) triage.close();
      return inTriage;
    });
    return () => back.remove();
  }, [inTriage, recoveryOpen]);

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
      canOpenHis={Boolean(scopedProfile && profile.canOpenHis())} openHis={() => void profile.openHis()}
      retryProfile={() => void profile.refresh(true)}
      continueIntake={canContinueIntake ? () => {
        const handoff = triage.getHandoffContext();
        triage.close();
        if (handoff) {
          void patientIntake.startFromTriage({
            branch: handoff.branch,
            weeks: handoff.duration.weeks,
            manifestation: handoff.duration.manifestation,
            lesionDuration: handoff.duration.lesionDuration,
            risk: handoff.risk,
          });
        }
        auth.open('patient-intake');
      } : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.phase === 'public') {
    content = (
      <>
        {inTriage && <Feedback>Đăng nhập tài khoản bệnh nhân để tiếp tục sàng lọc QA.</Feedback>}
        {recoveryState.notice && <Feedback>{recoveryNotice(recoveryState.notice)}</Feedback>}
        <Login {...state} pending={state.pending === 'login'} />
        <Action label="Quên mật khẩu" secondary disabled={Boolean(state.pending || state.cleanupFailed)}
          onPress={() => recovery.open('forgot')} />
        {recovery.signupAvailable && (
          <Action label="Đăng ký bệnh nhân · QA" secondary disabled={Boolean(state.pending || state.cleanupFailed)}
            onPress={() => recovery.open('signup')} />
        )}
        {inTriage ? <Action label="Thoát sàng lọc" secondary onPress={triage.close} /> : (
          triageAvailable && <Action label="Sàng lọc · QA/Demo" secondary disabled={Boolean(state.pending || state.cleanupFailed)}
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
          <Action label="Về trang chủ" onPress={() => auth.open('home')} secondary />
        </View>
      </>
    );
  } else if (state.route === 'profile') {
    content = <ProfileScreen feature={profile} state={profileState} role={state.account.role}
      home={() => auth.open('home')}
      openTopology={topologyAvailable && canReadTopology(state.account.role)
        ? (branchId) => auth.openTopology({ ...(branchId ? { branchId } : {}), origin: 'profile' }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'topology') {
    content = <TopologyScreen feature={topology} back={backFromTopology} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'admin-rbac') {
    content = <AdminRbacScreen feature={adminRbac} back={() => auth.open('home')} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'patient-directory') {
    content = <DirectoryScreen feature={directory} home={() => auth.open('home')}
      openRecords={medicalRecordsAvailable ? (personId, name) => {
        medicalRecords.openForPatient(String(personId), name);
        auth.open('medical-records');
      } : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'medical-records') {
    content = <MedicalRecordsScreen feature={medicalRecords} home={() => auth.open('home')}
      openDailyScores={dailyScoresAvailable && state.account.role === 'bac_si' ? (recordId) => auth.openDailyScores(recordId) : undefined}
      openEncounters={encountersAvailable ? (recordId, label) => {
        encounters.openForRecord(recordId, label);
        auth.open('encounters');
      } : undefined}
      openExam={encountersAvailable ? (examId, recordId) => {
        void encounters.openExam(examId, recordId);
        auth.open('encounters');
      } : undefined}
      openDynamicForms={dynamicFormsAvailable && canViewDynamicForms(state.account.role)
        ? (recordId, templateId, label, recordStatus) => {
            dynamicForms.openForRecord(recordId, templateId, label, recordStatus);
            auth.open('dynamic-forms');
          } : undefined}
      openClinicalHistory={clinicalHistoryAvailable && canViewClinicalHistory(state.account.role)
        ? (recordId, label) => {
            void clinicalHistory.openForRecord(recordId, label);
            auth.open('clinical-history');
          } : undefined}
      openDiagnoses={diagnosesAvailable && canManageDiagnoses(state.account.role)
        ? (recordId, loaiBenhAn, label) => {
            void diagnoses.openForRecord(recordId, loaiBenhAn, label);
            auth.open('diagnoses');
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
    content = <AttachmentsScreen feature={attachments} back={backFromAttachments}
      openLesionTracking={lesionTrackingAvailable && canViewLesionTracking(state.account.role)
        ? (recordId, attachmentId) => auth.openLesionTracking({
            hoSoManId: recordId,
            attachmentId,
            label: `Từ Kho ảnh F19 · Tệp #${attachmentId}`,
            origin: 'attachments',
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'lesion-tracking') {
    content = <LesionTrackingScreen feature={lesionTracking} back={backFromLesionTracking}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (recordId) => auth.openAttachments({
            recordId,
            purposeHint: 'Anh ton thuong',
            label: `Chọn ảnh cho Nhật ký tổn thương (F20)`,
            origin: 'lesion-tracking',
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'daily-scores') {
    content = <DailyScoresScreen feature={dailyScores}
      back={() => auth.open(state.account.role === 'bac_si' ? 'medical-records' : 'home')} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'activity-proms') {
    content = <ActivityPromsScreen feature={activityProms} back={backFromActivity} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'labs') {
    content = <LabsScreen feature={labs} back={backFromLabs} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'prescriptions') {
    content = <PrescriptionsScreen feature={prescriptions} back={backFromPrescriptions} Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'encounters') {
    content = <EncountersScreen feature={encounters} home={() => auth.open('home')}
      openRecords={medicalRecordsAvailable && canViewMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      openClinicalHistory={clinicalHistoryAvailable && canViewClinicalHistory(state.account.role)
        ? (recordId, label) => {
            void clinicalHistory.openForRecord(recordId, label);
            auth.open('clinical-history');
          } : undefined}
      openVitalSigns={vitalSignsAvailable && canViewVitalSigns(state.account.role)
        ? (examId, label, fever) => {
            void vitalSigns.openForExam(examId, label, fever);
            auth.open('vital-signs');
          } : undefined}
      openExamFindings={examFindingsAvailable && canManageExamFindings(state.account.role)
        ? (examId, subtype, label) => {
            void examFindings.openForExam(examId, subtype, label);
            auth.open('exam-findings');
          } : undefined}
      openDiagnoses={diagnosesAvailable && canManageDiagnoses(state.account.role)
        ? (recordId, loaiBenhAn, label, examId) => {
            void diagnoses.openForRecord(recordId, loaiBenhAn, label, examId);
            auth.open('diagnoses');
          } : undefined}
      openLesionDetails={lesionDetailsAvailable && canViewLesionDetails(state.account.role)
        ? (examId, subtype, label) => {
            void lesionDetails.openForExam(examId, subtype, label);
            auth.open('lesion-details');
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
      back={() => auth.open(state.account.role === 'bac_si' ? 'encounters' : 'home')}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'vital-signs') {
    content = <VitalSignsScreen feature={vitalSigns} home={() => auth.open('home')}
      openEncounters={encountersAvailable && canViewEncounters(state.account.role)
        ? () => auth.open('encounters') : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'exam-findings') {
    content = <ExamFindingsScreen feature={examFindings} home={() => auth.open('home')}
      openEncounters={encountersAvailable && canViewEncounters(state.account.role)
        ? () => auth.open('encounters') : undefined}
      openLesionDetails={lesionDetailsAvailable && canViewLesionDetails(state.account.role)
        ? (examId, subtype, label) => {
            void lesionDetails.openForExam(examId, subtype, label);
            auth.open('lesion-details');
          } : undefined}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (purposeHint, label) => auth.openAttachments({
            recordId: encounters.getSnapshot().detail?.recordId ?? '63',
            purposeHint,
            label,
            origin: 'exam-findings',
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'lesion-details') {
    content = <LesionDetailsScreen feature={lesionDetails} home={() => auth.open('home')}
      openEncounters={encountersAvailable && canViewEncounters(state.account.role)
        ? () => auth.open('encounters') : undefined}
      openExamFindings={examFindingsAvailable && canManageExamFindings(state.account.role)
        ? (examId, subtype, label) => {
            void examFindings.openForExam(examId, subtype, label);
            auth.open('exam-findings');
          } : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'diagnoses') {
    content = <DiagnosesScreen feature={diagnoses} home={() => auth.open('home')}
      openRecords={medicalRecordsAvailable && canViewMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      openEncounters={encountersAvailable && canViewEncounters(state.account.role)
        ? () => auth.open('encounters') : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'clinical-history') {
    content = <ClinicalHistoryScreen feature={clinicalHistory} home={() => auth.open('home')}
      openRecords={medicalRecordsAvailable && canViewMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'dynamic-forms') {
    content = <DynamicFormsScreen feature={dynamicForms} home={() => auth.open('home')}
      openRecords={medicalRecordsAvailable && canViewMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (recordId, answerId, optionValue) => auth.openAttachments({
            recordId, answerId, optionValue, origin: 'dynamic-forms',
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'patient-intake') {
    content = <PatientIntakeScreen feature={patientIntake} home={() => auth.open('home')}
      openHistory={medicalRecordsAvailable && canViewMedicalRecords(state.account.role)
        ? () => auth.open('medical-records') : undefined}
      openAttachments={attachmentsAvailable && canUseAttachments(state.account.role)
        ? (recordId, answerId, optionValue) => auth.openAttachments({
            recordId, answerId, optionValue, origin: 'patient-intake',
          }) : undefined}
      Action={Action} Feedback={Feedback} />;
  } else if (state.route === 'notifications') {
    content = <InboxScreen feature={notifications} state={notificationState} Action={Action} Feedback={Feedback}
      home={() => auth.open('home')} settings={() => auth.open('notification-settings')}
      openEncounter={encountersAvailable && canViewEncounters(state.account.role) ? (examId) => {
        void encounters.openExam(examId);
        auth.open('encounters');
      } : undefined}
      openLabResult={labsAvailable && canReadLabs(state.account.role) ? (examId) => {
        auth.openLabs({ examId, origin: 'notifications' });
      } : undefined}
      openPrescription={prescriptionsAvailable && canReadPrescriptions(state.account.role) ? (examId) => {
        auth.openPrescriptions({ examId, origin: 'notifications' });
      } : undefined} />;
  } else if (state.route === 'notification-settings') {
    content = <PreferencesScreen feature={notifications} state={notificationState} Action={Action} Feedback={Feedback}
      back={() => auth.open('settings')} simulate={() => {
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
        {roleLabel && <Text style={styles.role}>{roleLabel}</Text>}
        <Text accessibilityRole="header" style={styles.title}>Trang chủ</Text>
        <View style={styles.card}>
          {name && <Text style={styles.name}>{name}</Text>}
          {!roleLabel && <Feedback error>Vai trò này chưa có quyền sử dụng trang chủ.</Feedback>}
          {!state.online && <Feedback>
            {confirmed ? 'Đang xem thông tin đã tải.' : 'Bạn đang ngoại tuyến.'}
          </Feedback>}
          {confirmed && (
            <Feedback>{`Tải lúc ${new Date(confirmed.fetchedAt).toLocaleString('vi-VN')}`}</Feedback>
          )}
          {!state.online && roleLabel && !confirmed && !pending && (
            <Feedback>Chưa có thông tin hồ sơ trên thiết bị.</Feedback>
          )}
          {pending && <ActivityIndicator accessibilityLabel="Đang tải thông tin" color={colors.accent} />}
          {issue && <Feedback error>{issue}</Feedback>}
          {issue && state.online && (
            <Action label="Thử lại" onPress={() => void (hasProfile ? profile.refresh(true) : auth.loadProfile(true))} secondary />
          )}
          {hasProfile && <Action label="Hồ sơ" onPress={() => auth.open('profile')} />}
          {directoryAvailable && canSearch(role) && <Action label="Tìm bệnh nhân · QA"
            onPress={() => auth.open('patient-directory')} />}
          {medicalRecordsAvailable && canViewMedicalRecords(role) && (
            <Action label={canListRecords(role) ? 'Hồ sơ bệnh án' : 'Lịch sử hồ sơ'}
              onPress={() => auth.open('medical-records')} />
          )}
          {dailyScoresAvailable && role === 'benh_nhan' && (
            <Action label="Nhật ký điểm · QA" onPress={() => auth.openDailyScores()} />
          )}
          {encountersAvailable && canViewEncounters(role) && (
            <Action label={canListRecords(role) ? 'Phiên khám & Tái khám · QA' : 'Dặn dò & Tái khám · QA'}
              onPress={() => auth.open('encounters')} />
          )}
          {dynamicFormsAvailable && canViewDynamicForms(role) && (
            <Action label="Biểu mẫu động · QA" onPress={() => auth.open('dynamic-forms')} />
          )}
          {patientIntakeAvailable && canUsePatientIntake(role) && (
            <Action label="Khai hồ sơ bệnh án · QA" onPress={() => auth.open('patient-intake')} />
          )}
          {clinicalHistoryAvailable && canViewClinicalHistory(role) && (
            <Action label={featureSource['clinical-history'] === 'mock' ? 'Bệnh sử · QA' : 'Bệnh sử'}
              onPress={() => auth.open('clinical-history')} />
          )}
          {vitalSignsAvailable && canViewVitalSigns(role) && (
            <Action label={featureSource['vital-signs'] === 'mock' ? 'Dấu hiệu sinh tồn · QA' : 'Dấu hiệu sinh tồn'}
              onPress={() => auth.open('vital-signs')} />
          )}
          {examFindingsAvailable && canManageExamFindings(role) && (
            <Action label={featureSource['exam-findings'] === 'mock' ? 'Khám thực thể · QA' : 'Khám thực thể'}
              onPress={() => auth.open('exam-findings')} />
          )}
          {diagnosesAvailable && canManageDiagnoses(role) && (
            <Action label={featureSource.diagnoses === 'mock' ? 'Chẩn đoán · QA' : 'Chẩn đoán'}
              onPress={() => auth.open('diagnoses')} />
          )}
          {lesionDetailsAvailable && canViewLesionDetails(role) && (
            <Action label={featureSource['lesion-details'] === 'mock' ? 'Chi tiết tổn thương · QA' : 'Chi tiết tổn thương'}
              onPress={() => auth.open('lesion-details')} />
          )}
          {provocationTestsAvailable && role === 'admin' && (
            <Action label="Danh mục nghiệm pháp · QA" onPress={() => auth.open('provocation-tests')} />
          )}
          {attachmentsAvailable && canUseAttachments(role) && (
            <Action label="Kho ảnh · QA" onPress={() => auth.openAttachments({ recordId: '63', origin: 'home' })} />
          )}
          {lesionTrackingAvailable && canViewLesionTracking(role) && (
            <Action label="Nhật ký đợt tổn thương · QA" onPress={() => auth.openLesionTracking({ origin: 'home' })} />
          )}
          {topologyAvailable && canReadTopology(role) && (
            <Action
              label={featureSource.topology === 'mock' ? 'Chi nhánh & Phòng khám · QA' : 'Chi nhánh & Phòng khám'}
              onPress={() => auth.openTopology({ origin: 'home' })}
            />
          )}
          {adminRbacAvailable && canAccessAdminRbac(role) && (
            <Action
              label={featureSource['admin-users-rbac'] === 'mock' ? 'Quản trị người dùng & RBAC · QA' : 'Quản trị người dùng & RBAC'}
              onPress={() => auth.open('admin-rbac')}
            />
          )}
          {adminRbacAvailable && !canAccessAdminRbac(role) && canReadOwnPermissions(role) && (
            <View style={{ gap: 6, paddingTop: 4 }}>
              <Text style={styles.label}>Quyền vai trò của tôi (chỉ đọc)</Text>
              {adminRbacState.loadingMyPermissions ? (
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
          {showNotifications && <Action label={unread ? `Thông báo (${unread} chưa đọc)` : 'Thông báo'}
            onPress={() => auth.open('notifications')} />}
          {!profileEnabled && profileSection(role) && <Feedback error>Kiểm tra cấu hình nguồn hồ sơ.</Feedback>}
          {triageAvailable && role === 'benh_nhan' && <Action label="Sàng lọc · QA/Demo" onPress={() => triage.start()} />}
          <Action label="Cài đặt" onPress={() => auth.open('settings')} />
        </View>
      </>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safeArea}>
          <ScrollView key={triageStep} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.column}>
              <View style={styles.brandRow}>
                <Text style={styles.brand}>DrMayDay</Text>
                {featureSource['auth-login'] === 'mock' && <Text style={styles.demo}>Bản thử nghiệm</Text>}
              </View>
              {banner && <Action label="Có thông báo mới · Mở hộp thư" secondary disabled={notificationState.pending}
                onPress={() => {
                  if (notifications.getSnapshot().banner !== banner || !auth.check()) return;
                  auth.open('notifications');
                  void notifications.openPush(banner);
                }} />}
              {content}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  column: { alignSelf: 'center', width: '100%', maxWidth: 460, gap: 16 },
  brandRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 12 },
  brand: { color: colors.accent, fontSize: 20, fontWeight: '800' },
  demo: { color: colors.accent, backgroundColor: '#D7ECE1', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6 },
  role: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 36, fontWeight: '800' },
  name: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, gap: 16, borderWidth: 1, borderColor: '#D5E5DD' },
  field: { gap: 6 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  input: { color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10, minHeight: 52, paddingHorizontal: 12, fontSize: 17 },
  invalid: { borderColor: colors.error },
  body: { color: colors.muted, fontSize: 15 },
  error: { color: colors.error, fontSize: 15 },
  button: {
    minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accent, padding: 12, flexDirection: 'row', gap: 8,
  },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  secondary: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  secondaryText: { color: colors.accent },
  dim: { opacity: 0.65 },
});
