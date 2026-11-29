import { fetch } from 'expo/fetch';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { knownRole } from './auth/contracts';
import { MockDataSource } from './auth/mock';
import { RemoteDataSource } from './auth/remote';
import { AuthRepository } from './auth/repository';
import { AuthSession } from './auth/session';
import { SecureSessionStore } from './auth/sessionStore';
import { ProfileCache } from './profile/cache';
import { profileSection } from './profile/contracts';
import { MockProfileSource } from './profile/mock';
import { createProfileKey, encryptedCacheStorage, nativeProfileStorage } from './profile/nativeCache';
import { RemoteProfileSource } from './profile/remote';
import { ProfileRepository } from './profile/repository';
import { ProfileFeature } from './profile/state';
import { mockScreening } from './triage/mock';
import { remoteScreening } from './triage/remote';
import { ScreeningRepository } from './triage/repository';
import { TriageFlow, triageEnabled } from './triage/state';
import { notificationsEnabled } from './notifications/contracts';
import { NotificationCache } from './notifications/cache';
import { MockNotificationSource } from './notifications/mock';
import { nativePushToken, notificationPermission } from './notifications/native';
import { remoteNotifications } from './notifications/remote';
import { NotificationRepository } from './notifications/repository';
import { NotificationFeature } from './notifications/state';
import { MockRecoverySource } from './recovery/mock';
import { RemoteRecoverySource } from './recovery/remote';
import { RecoveryRepository } from './recovery/repository';
import { RecoveryFlow } from './recovery/state';
import { DirectoryCache } from './patient-directory/cache';
import { canSearch, directoryEnabled } from './patient-directory/contracts';
import { MockDirectorySource } from './patient-directory/mock';
import { RemoteDirectorySource } from './patient-directory/remote';
import { DirectoryRepository } from './patient-directory/repository';
import { DirectoryFeature } from './patient-directory/state';
import { MedicalRecordsCache } from './medical-records/cache';
import { canViewMedicalRecords, resolveMedicalRecordsSource } from './medical-records/contracts';
import { MockMedicalRecordsSource } from './medical-records/mock';
import { RemoteMedicalRecordsSource } from './medical-records/remote';
import { MedicalRecordsRepository } from './medical-records/repository';
import { MedicalRecordsFeature } from './medical-records/state';
import { EncountersCache } from './encounters/cache';
import { canViewEncounters, encountersEnabled } from './encounters/contracts';
import { MockEncountersSource, qaDoctorEmployees } from './encounters/mock';
import { remoteEncounters } from './encounters/remote';
import { EncountersRepository } from './encounters/repository';
import { EncountersFeature } from './encounters/state';
import { DynamicFormsCache } from './dynamic-forms/cache';
import { canViewDynamicForms, dynamicFormsEnabled } from './dynamic-forms/contracts';
import { MockDynamicFormsSource } from './dynamic-forms/mock';
import { remoteDynamicForms } from './dynamic-forms/remote';
import { DynamicFormsRepository } from './dynamic-forms/repository';
import { DynamicFormsFeature } from './dynamic-forms/state';
import { PatientIntakeCache } from './patient-intake/cache';
import { canUsePatientIntake, patientIntakeEnabled } from './patient-intake/contracts';
import { MockPatientIntakeSource } from './patient-intake/mock';
import { remotePatientIntake } from './patient-intake/remote';
import { PatientIntakeRepository } from './patient-intake/repository';
import { PatientIntakeFeature } from './patient-intake/state';
import { ClinicalHistoryCache } from './clinical-history/cache';
import { canViewClinicalHistory, resolveClinicalHistorySource } from './clinical-history/contracts';
import { MockClinicalHistorySource } from './clinical-history/mock';
import { RemoteClinicalHistorySource } from './clinical-history/remote';
import { ClinicalHistoryRepository } from './clinical-history/repository';
import { ClinicalHistoryFeature } from './clinical-history/state';
import { VitalSignsCache } from './vital-signs/cache';
import { canViewVitalSigns, resolveVitalSignsSource } from './vital-signs/contracts';
import { MockVitalSignsSource } from './vital-signs/mock';
import { RemoteVitalSignsSource } from './vital-signs/remote';
import { VitalSignsRepository } from './vital-signs/repository';
import { VitalSignsFeature } from './vital-signs/state';
import { ExamFindingsCache } from './exam-findings/cache';
import { canManageExamFindings, resolveExamFindingsSource } from './exam-findings/contracts';
import { MockExamFindingsSource } from './exam-findings/mock';
import { RemoteExamFindingsSource } from './exam-findings/remote';
import { ExamFindingsRepository } from './exam-findings/repository';
import { ExamFindingsFeature } from './exam-findings/state';
import { DiagnosesCache } from './diagnoses/cache';
import { canManageDiagnoses, resolveDiagnosesSource, toWireDiagnosis } from './diagnoses/contracts';
import { MockDiagnosesSource } from './diagnoses/mock';
import { RemoteDiagnosesSource } from './diagnoses/remote';
import { DiagnosesRepository } from './diagnoses/repository';
import { DiagnosesFeature } from './diagnoses/state';
import { LesionDetailsCache } from './lesion-details/cache';
import { canViewLesionDetails, resolveLesionDetailsSource } from './lesion-details/contracts';
import { MockLesionDetailsSource } from './lesion-details/mock';
import { RemoteLesionDetailsSource } from './lesion-details/remote';
import { LesionDetailsRepository } from './lesion-details/repository';
import { LesionDetailsFeature } from './lesion-details/state';
import { DailyScoresCache } from './daily-scores/cache';
import { canOpen as canOpenDailyScores, enabled as dailyScoresEnabled, DailyError } from './daily-scores/contracts';
import { MockDailyScoresSource } from './daily-scores/mock';
import { ActivityCache } from './activity-proms/cache';
import { ActivityError, canRead as canReadActivity } from './activity-proms/contracts';
import { MockActivitySource } from './activity-proms/mock';
import { remoteActivity } from './activity-proms/remote';
import { ActivityRepository, verifyActivityScope } from './activity-proms/repository';
import { ActivityFeature } from './activity-proms/state';
import { localDate } from './daily-scores/contracts';
import { DailyScoresRepository, recordVerifier } from './daily-scores/repository';
import { remoteDailyScores } from './daily-scores/remote';
import { DailyScoresFeature } from './daily-scores/state';
import { ProvocationCache } from './provocation-tests/cache';
import { canReadCatalog, enabled as provocationEnabled, ProvocationError } from './provocation-tests/contracts';
import { MockProvocationSource } from './provocation-tests/mock';
import { remoteProvocation, unsupportedSource } from './provocation-tests/remote';
import { diagnosisReader, examVerifier, ProvocationRepository } from './provocation-tests/repository';
import { ProvocationFeature } from './provocation-tests/state';
import { LabsCache } from './labs/cache';
import { canReadLabs, resolveLabsSource } from './labs/contracts';
import { MockLabsSource } from './labs/mock';
import { RemoteLabsSource } from './labs/remote';
import { createQaLabsVerifier, createRemoteLabsVerifier, LabsRepository } from './labs/repository';
import { LabsFeature } from './labs/state';
import { PrescriptionsCache } from './prescriptions/cache';
import { canReadPrescriptions, resolvePrescriptionsSource } from './prescriptions/contracts';
import { MockPrescriptionsSource } from './prescriptions/mock';
import { RemotePrescriptionsSource } from './prescriptions/remote';
import {
  createQaPrescriptionsVerifier, createRemotePrescriptionsVerifier, PrescriptionsRepository,
} from './prescriptions/repository';
import { PrescriptionsFeature } from './prescriptions/state';
import { AttachmentsCache } from './attachments/cache';
import { attachmentsEnabled, AttachmentsError, canUseAttachments } from './attachments/contracts';
import { qaMediaPicker } from './attachments/fixtures';
import { MockAttachmentsSource } from './attachments/mock';
import { nativeTempMediaStore } from './attachments/nativeTempStorage';
import { remoteAttachments } from './attachments/remote';
import { nativeMediaPicker } from './attachments/nativePicker';
import type { AttachmentsVerifier } from './attachments/contracts';
import { AttachmentsRepository, createQaAttachmentsVerifier } from './attachments/repository';
import { AttachmentsFeature } from './attachments/state';
import { LesionTrackingCache } from './lesion-tracking/cache';
import { canViewLesionTracking, lesionTrackingEnabled, LesionTrackingError } from './lesion-tracking/contracts';
import { MockLesionTrackingSource } from './lesion-tracking/mock';
import { lesionPhotoPreview, remoteLesionTracking } from './lesion-tracking/remote';
import { createQaLesionTrackingVerifier, LesionTrackingRepository } from './lesion-tracking/repository';
import { LesionTrackingFeature } from './lesion-tracking/state';
import { TopologyCache } from './topology/cache';
import { canReadTopology, resolveTopologySource } from './topology/contracts';
import { MockTopologySource } from './topology/mock';
import { RemoteTopologySource } from './topology/remote';
import { TopologyRepository } from './topology/repository';
import { TopologyFeature } from './topology/state';
import { AdminRbacCache } from './admin-rbac/cache';
import { canAccessAdminRbac, canReadOwnPermissions, hasMedicalRecordsPermission, resolveAdminRbacSource } from './admin-rbac/contracts';
import { MockAdminRbacSource } from './admin-rbac/mock';
import { RemoteAdminRbacSource } from './admin-rbac/remote';
import { AdminRbacRepository } from './admin-rbac/repository';
import { AdminRbacFeature } from './admin-rbac/state';

const source = __DEV__ && process.env.EXPO_PUBLIC_INTERNAL_FIXTURES === '1' ? 'mock' : 'remote';
const fixtureOptIn = source === 'mock' ? '1' : undefined;
export const profileEnabled = true;
export const triageAvailable = triageEnabled(source, fixtureOptIn);
export const notificationsAvailable = (Platform.OS === 'ios' || Platform.OS === 'android') &&
  notificationsEnabled(source, fixtureOptIn);
export const directoryAvailable = (Platform.OS === 'ios' || Platform.OS === 'android') &&
  directoryEnabled(source, fixtureOptIn);
const medicalRecordsMode = resolveMedicalRecordsSource(source);
export const medicalRecordsAvailable = medicalRecordsMode !== 'off';
export const dailyScoresAvailable = dailyScoresEnabled(source, medicalRecordsMode, fixtureOptIn);
const dailyScoresAccounts = source === 'mock' && dailyScoresAvailable
  ? [{ id: 142, name: 'Bác sĩ không được giao (QA)', phone: '0900000142', role: 'bac_si', roleId: 2 }]
  : [];
export const encountersAvailable = encountersEnabled(source, fixtureOptIn);
export const activityPromsAvailable = encountersAvailable && dailyScoresAvailable;
const activityQaDate = source === 'mock' && activityPromsAvailable ? localDate(Date.now()) : undefined;
export const provocationTestsAvailable = provocationEnabled(source, fixtureOptIn);
export const dynamicFormsAvailable = dynamicFormsEnabled(source, fixtureOptIn);
export const patientIntakeAvailable = patientIntakeEnabled(source, fixtureOptIn);
const clinicalHistoryMode = resolveClinicalHistorySource(source);
export const clinicalHistoryAvailable = clinicalHistoryMode !== 'off';
const vitalSignsMode = resolveVitalSignsSource(source);
export const vitalSignsAvailable = vitalSignsMode !== 'off';
const examFindingsMode = resolveExamFindingsSource(source);
export const examFindingsAvailable = examFindingsMode !== 'off';
const diagnosesMode = resolveDiagnosesSource(source);
export const diagnosesAvailable = diagnosesMode !== 'off';
const lesionDetailsMode = resolveLesionDetailsSource(source);
export const lesionDetailsAvailable = lesionDetailsMode !== 'off';
const labsMode = resolveLabsSource(source);
export const labsAvailable = labsMode !== 'off';
const prescriptionsMode = resolvePrescriptionsSource(source);
export const prescriptionsAvailable = prescriptionsMode !== 'off';
export const attachmentsAvailable = attachmentsEnabled(source, medicalRecordsMode, fixtureOptIn);
export const lesionTrackingAvailable = lesionTrackingEnabled(
  source,
  medicalRecordsMode,
  attachmentsAvailable,
  fixtureOptIn,
);
const topologyMode = resolveTopologySource(source);
export const topologyAvailable = topologyMode !== 'off';
const adminRbacMode = resolveAdminRbacSource(source);
export const adminRbacAvailable = adminRbacMode !== 'off';
export const featureSource = {
  'auth-login': source,
  profile: source,
  'patient-triage': triageAvailable ? source : 'off',
  'push-notifications': notificationsAvailable ? source : 'off',
  'account-recovery': source,
  'patient-directory': directoryAvailable ? source : 'off',
  'medical-records': medicalRecordsMode,
  'encounters-follow-up': encountersAvailable ? source : 'off',
  'dynamic-forms': dynamicFormsAvailable ? source : 'off',
  'patient-intake': patientIntakeAvailable ? source : 'off',
  'clinical-history': clinicalHistoryMode,
  'vital-signs': vitalSignsMode,
  'exam-findings': examFindingsMode,
  diagnoses: diagnosesMode,
  'lesion-details': lesionDetailsMode,
  'provocation-tests': provocationTestsAvailable ? source : 'off',
  'daily-scores': dailyScoresAvailable ? source : 'off',
  'activity-proms': activityPromsAvailable ? source : 'off',
  labs: labsMode,
  prescriptions: prescriptionsMode,
  attachments: attachmentsAvailable ? source : 'off',
  'lesion-tracking': lesionTrackingAvailable ? source : 'off',
  topology: topologyMode,
  'admin-users-rbac': adminRbacMode,
} as const;

const origin = process.env.EXPO_PUBLIC_API_ORIGIN?.trim();
const mockScenario = process.env.EXPO_PUBLIC_AUTH_MOCK_SCENARIO;
const authMock = source === 'mock'
  ? new MockDataSource(mockScenario, Date.now, (value) => digestStringAsync(CryptoDigestAlgorithm.SHA256, value), dailyScoresAccounts)
  : undefined;
const dataSource = authMock ?? new RemoteDataSource(origin, fetch, __DEV__);

const key = 'drmayday.auth.session';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const cache = new ProfileCache(nativeProfileStorage);
const notificationCache = new NotificationCache(encryptedCacheStorage('notifications'), source,
  source === 'mock' ? 'qa' : (origin ?? ''));
const directoryCache = new DirectoryCache(encryptedCacheStorage('patient-directory'));
const medicalRecordsCache = new MedicalRecordsCache(encryptedCacheStorage('medical-records'));
const encountersCache = new EncountersCache(encryptedCacheStorage('encounters'));
const dynamicFormsCache = new DynamicFormsCache(encryptedCacheStorage('dynamic-forms'));
const patientIntakeCache = new PatientIntakeCache(encryptedCacheStorage('patient-intake'));
const clinicalHistoryCache = new ClinicalHistoryCache(encryptedCacheStorage('clinical-history'));
const vitalSignsCache = new VitalSignsCache(encryptedCacheStorage('vital-signs'));
const examFindingsCache = new ExamFindingsCache(encryptedCacheStorage('exam-findings'));
const diagnosesCache = new DiagnosesCache(encryptedCacheStorage('diagnoses'));
const lesionDetailsCache = new LesionDetailsCache(encryptedCacheStorage('lesion-details'));
const activityPromsCache = new ActivityCache(encryptedCacheStorage('activity-proms'));
const dailyScoresCache = new DailyScoresCache(encryptedCacheStorage('daily-scores'));
const provocationCache = new ProvocationCache(encryptedCacheStorage('provocation-tests'));
const labsCache = new LabsCache(encryptedCacheStorage('labs'));
const prescriptionsCache = new PrescriptionsCache(encryptedCacheStorage('prescriptions'));
const attachmentsCache = new AttachmentsCache(encryptedCacheStorage('attachments'));
const lesionTrackingCache = new LesionTrackingCache(encryptedCacheStorage('lesion-tracking'));
const topologyCache = new TopologyCache(encryptedCacheStorage('topology'));
const adminRbacCache = new AdminRbacCache(encryptedCacheStorage('admin-rbac'));
const lesionDetailsSource = lesionDetailsMode === 'mock'
  ? new MockLesionDetailsSource(process.env.EXPO_PUBLIC_LESION_DETAILS_MOCK_SCENARIO)
  : new RemoteLesionDetailsSource(origin, fetch, __DEV__);
export const lesionDetails = new LesionDetailsFeature(
  lesionDetailsMode === 'mock' ? 'mock' : 'remote',
  lesionDetailsMode === 'mock' ? 'qa' : (origin ?? ''),
  new LesionDetailsRepository(lesionDetailsSource),
  lesionDetailsCache,
);
const diagnosesSource = diagnosesMode === 'mock'
  ? new MockDiagnosesSource(process.env.EXPO_PUBLIC_DIAGNOSES_MOCK_SCENARIO)
  : new RemoteDiagnosesSource(origin, fetch, __DEV__);
const diagnosesRepository = new DiagnosesRepository(diagnosesSource);
export const diagnoses = new DiagnosesFeature(
  diagnosesMode === 'mock' ? 'mock' : 'remote',
  diagnosesMode === 'mock' ? 'qa' : (origin ?? ''),
  diagnosesRepository,
  diagnosesCache,
  (recordId, saved) => {
    medicalRecords.applyConfirmedDiagnosis(recordId, toWireDiagnosis(saved));
  },
);
const examFindingsSource = examFindingsMode === 'mock'
  ? new MockExamFindingsSource(process.env.EXPO_PUBLIC_EXAM_FINDINGS_MOCK_SCENARIO)
  : new RemoteExamFindingsSource(origin, fetch, __DEV__);
export const examFindings = new ExamFindingsFeature(
  examFindingsMode === 'mock' ? 'mock' : 'remote',
  examFindingsMode === 'mock' ? 'qa' : (origin ?? ''),
  new ExamFindingsRepository(examFindingsSource),
  examFindingsCache,
);
const vitalSignsSource = vitalSignsMode === 'mock'
  ? new MockVitalSignsSource(process.env.EXPO_PUBLIC_VITAL_SIGNS_MOCK_SCENARIO)
  : new RemoteVitalSignsSource(origin, fetch, __DEV__);
export const vitalSigns = new VitalSignsFeature(
  vitalSignsMode === 'mock' ? 'mock' : 'remote',
  vitalSignsMode === 'mock' ? 'qa' : (origin ?? ''),
  new VitalSignsRepository(vitalSignsSource),
  vitalSignsCache,
);
const clinicalHistorySource = clinicalHistoryMode === 'mock'
  ? new MockClinicalHistorySource(process.env.EXPO_PUBLIC_CLINICAL_HISTORY_MOCK_SCENARIO)
  : new RemoteClinicalHistorySource(origin, fetch, __DEV__);
export const clinicalHistory = new ClinicalHistoryFeature(
  clinicalHistoryMode === 'mock' ? 'mock' : 'remote',
  clinicalHistoryMode === 'mock' ? 'qa' : (origin ?? ''),
  new ClinicalHistoryRepository(clinicalHistorySource),
  clinicalHistoryCache,
);
export const patientIntake = new PatientIntakeFeature(
  source,
  source === 'mock' ? 'qa' : (origin ?? ''),
  new PatientIntakeRepository(source === 'mock'
    ? new MockPatientIntakeSource(process.env.EXPO_PUBLIC_PATIENT_INTAKE_MOCK_SCENARIO)
    : remotePatientIntake(origin, fetch, __DEV__)),
  patientIntakeCache,
);
export const dynamicForms = new DynamicFormsFeature(
  source,
  source === 'mock' ? 'qa' : (origin ?? ''),
  new DynamicFormsRepository(source === 'mock'
    ? new MockDynamicFormsSource(process.env.EXPO_PUBLIC_DYNAMIC_FORMS_MOCK_SCENARIO)
    : remoteDynamicForms(origin, fetch, __DEV__)),
  dynamicFormsCache,
);
const encountersRepository = new EncountersRepository(source === 'mock'
  ? new MockEncountersSource(process.env.EXPO_PUBLIC_ENCOUNTERS_MOCK_SCENARIO, undefined, activityQaDate)
  : remoteEncounters(origin, fetch, __DEV__));
export const encounters = new EncountersFeature(
  source,
  source === 'mock' ? 'qa' : (origin ?? ''),
  encountersRepository,
  encountersCache,
);
const verifyProvocationExam: ReturnType<typeof examVerifier> = source === 'remote'
  ? async (scope, target, signal) => {
      const exam = await encountersRepository.getExamDetail({
        ...scope, source: 'remote', environment: origin ?? '',
      }, target.examId, signal);
      if (scope.role !== 'bac_si' || exam.recordId !== target.recordId || exam.loaiBenhAn !== 'MAN') {
        throw new ProvocationError('forbidden');
      }
    }
  : encountersAvailable
  ? examVerifier(encountersRepository, qaDoctorEmployees)
  : async () => { throw new ProvocationError('unsupported'); };
export const provocationTests = new ProvocationFeature(
  new ProvocationRepository(source === 'remote' ? remoteProvocation(origin, fetch, __DEV__) : provocationTestsAvailable
    ? new MockProvocationSource(verifyProvocationExam, process.env.EXPO_PUBLIC_PROVOCATION_TESTS_MOCK_SCENARIO)
    : unsupportedSource),
  provocationCache, verifyProvocationExam, randomUUID(),
  diagnosesMode === 'mock' ? diagnosisReader(diagnosesRepository) : undefined,
  source, source === 'mock' ? 'qa' : (origin ?? ''),
);
export const provocationEmployeeId = (accountId: string) => provocationTestsAvailable ? qaDoctorEmployees.get(accountId) : undefined;
export const directory = new DirectoryFeature(
  new DirectoryRepository(source === 'remote' ? new RemoteDirectorySource(origin, fetch, __DEV__)
    : new MockDirectorySource(process.env.EXPO_PUBLIC_PATIENT_DIRECTORY_MOCK_SCENARIO)),
  directoryCache, source, source === 'mock' ? 'qa' : (origin ?? ''),
);
const medicalRecordsSource = medicalRecordsMode === 'mock'
  ? new MockMedicalRecordsSource(process.env.EXPO_PUBLIC_MEDICAL_RECORDS_MOCK_SCENARIO, undefined, activityQaDate)
  : new RemoteMedicalRecordsSource(origin, fetch, __DEV__);
const medicalRecordsRepository = new MedicalRecordsRepository(medicalRecordsSource);
export const medicalRecords = new MedicalRecordsFeature(
  medicalRecordsMode === 'mock' ? 'mock' : 'remote',
  medicalRecordsMode === 'mock' ? 'qa' : (origin ?? ''),
  medicalRecordsRepository,
  medicalRecordsCache,
);
const installationKey = 'drmayday.notifications.installation';

async function installationId() {
  const stored = await SecureStore.getItemAsync(installationKey, options);
  if (stored) return stored;
  const id = randomUUID();
  await SecureStore.setItemAsync(installationKey, id, options);
  return id;
}

export const notifications = new NotificationFeature(
  new NotificationRepository(source === 'remote' ? remoteNotifications(origin, fetch, __DEV__)
    : new MockNotificationSource(process.env.EXPO_PUBLIC_NOTIFICATIONS_MOCK_SCENARIO)),
  notificationCache, installationId, Platform.OS === 'ios' ? 'ios' : 'android',
  source === 'remote' ? { permission: notificationPermission, token: nativePushToken } : undefined,
);
const mockProfile = source === 'mock' ? new MockProfileSource(process.env.EXPO_PUBLIC_PROFILE_MOCK_SCENARIO, undefined, dailyScoresAccounts) : undefined;
const profileSource = mockProfile ?? new RemoteProfileSource(origin, fetch, __DEV__);
const profileRepository = new ProfileRepository(profileSource);
export const profile = new ProfileFeature(source, source === 'mock' ? 'qa' : (origin ?? ''),
  profileRepository, cache, mockProfile);
const labsSource = labsMode === 'mock'
  ? new MockLabsSource(process.env.EXPO_PUBLIC_LABS_MOCK_SCENARIO)
  : new RemoteLabsSource(origin, fetch, __DEV__);
const labsVerifier = labsMode === 'mock'
  ? createQaLabsVerifier(encountersRepository, profileRepository, qaDoctorEmployees)
  : createRemoteLabsVerifier(medicalRecordsRepository, profileRepository);
export const labs = new LabsFeature(
  labsMode === 'mock' ? 'mock' : 'remote',
  labsMode === 'mock' ? 'qa' : (origin ?? ''),
  new LabsRepository(labsSource, labsVerifier),
  labsCache,
);
const prescriptionsSource = prescriptionsMode === 'mock'
  ? new MockPrescriptionsSource(process.env.EXPO_PUBLIC_PRESCRIPTIONS_MOCK_SCENARIO)
  : new RemotePrescriptionsSource(origin, fetch, __DEV__);
const prescriptionsVerifier = prescriptionsMode === 'mock'
  ? createQaPrescriptionsVerifier(encountersRepository, medicalRecordsRepository, profileRepository, qaDoctorEmployees)
  : createRemotePrescriptionsVerifier(medicalRecordsRepository, profileRepository);
export const prescriptions = new PrescriptionsFeature(
  prescriptionsMode === 'mock' ? 'mock' : 'remote',
  prescriptionsMode === 'mock' ? 'qa' : (origin ?? ''),
  new PrescriptionsRepository(prescriptionsSource, prescriptionsVerifier),
  prescriptionsCache,
);
const verifyDailyScores: ReturnType<typeof recordVerifier> = source === 'remote'
  ? async (access, signal, recordId) => {
      const scope = { ...access.owner, source: 'remote' as const, environment: origin ?? '' };
      if (access.owner.role === 'bac_si' && recordId) {
        const { record } = await medicalRecordsRepository.getDetail(access, scope, recordId, signal);
        if (record.loaiBenhAn !== 'MAN' || record.assignedDoctorId !== access.owner.accountId) {
          throw new DailyError('forbidden');
        }
        return { records: [record] };
      }
      if (access.owner.role !== 'benh_nhan') throw new DailyError('forbidden');
      const profile = await profileRepository.get(access, 'patient', signal);
      const verifiedScope = { ...scope, personId: profile.personId };
      const { recordId: activeId } = await dailyScoresRepository.eligibility(access, signal);
      const ids = [...new Set([recordId, activeId].filter((id): id is string => Boolean(id)))];
      const records = await Promise.all(ids.map(async id => {
        const { record } = await medicalRecordsRepository.getDetail(access, verifiedScope, id, signal);
        if (record.loaiBenhAn !== 'MAN' || record.patientId !== profile.personId) throw new DailyError('forbidden');
        return record;
      }));
      return { personId: profile.personId, records };
    }
  : mockProfile && medicalRecordsSource instanceof MockMedicalRecordsSource
    ? recordVerifier(new ProfileRepository(mockProfile), medicalRecordsSource)
    : async () => { throw new DailyError('unsupported'); };
const dailyScoresRepository: DailyScoresRepository = new DailyScoresRepository(
  source === 'remote' ? remoteDailyScores(origin, fetch, __DEV__)
    : new MockDailyScoresSource(verifyDailyScores, process.env.EXPO_PUBLIC_DAILY_SCORES_MOCK_SCENARIO, undefined, activityQaDate),
  verifyDailyScores,
);
export const dailyScores = new DailyScoresFeature(dailyScoresRepository, dailyScoresCache, randomUUID(),
  source, source === 'mock' ? 'qa' : (origin ?? ''));
const activityRemoteScope = (access: Parameters<ReturnType<typeof verifyActivityScope>>[0]) => ({
  ...access.owner, authorize: access.authorize, source: 'remote' as const, environment: origin ?? '',
});
const verifyActivity: ReturnType<typeof verifyActivityScope> = source === 'remote'
  ? async (access, target, signal) => {
      const scope = activityRemoteScope(access);
      const exam = await encountersRepository.getExamDetail(scope, target.examId, signal);
      if (exam.loaiBenhAn !== 'MAN' || target.recordId && exam.recordId !== target.recordId) {
        throw new ActivityError('missing', '5008');
      }
      const role = access.owner.role;
      const profile = await profileRepository.get(access, role === 'benh_nhan' ? 'patient'
        : role === 'bac_si' ? 'employee' : 'person', signal);
      const { record } = await medicalRecordsRepository.getDetail(access, { ...scope, personId: profile.personId },
        exam.recordId, signal);
      if (role === 'bac_si' && record.assignedDoctorId !== access.owner.accountId ||
          role === 'benh_nhan' && record.patientId !== profile.personId) {
        throw new ActivityError('forbidden', '3106');
      }
      return { examId: exam.examId, recordId: record.recordId, patientId: record.patientId,
        personId: profile.personId, examDate: exam.ngayKham, assignment: record.assignedDoctorId };
    }
  : mockProfile && medicalRecordsSource instanceof MockMedicalRecordsSource
    ? verifyActivityScope(encountersRepository, medicalRecordsSource, new ProfileRepository(mockProfile))
    : async () => { throw new ActivityError('unsupported'); };
export const activityProms = new ActivityFeature(
  new ActivityRepository(source === 'remote' ? remoteActivity(origin, fetch, __DEV__)
    : new MockActivitySource(verifyActivity, process.env.EXPO_PUBLIC_ACTIVITY_PROMS_MOCK_SCENARIO),
    verifyActivity, encountersRepository, dailyScoresRepository,
    source === 'remote' ? activityRemoteScope : undefined),
  activityPromsCache, randomUUID(), source, source === 'mock' ? 'qa' : (origin ?? ''),
);
const verifyAttachments: AttachmentsVerifier = mockProfile && medicalRecordsSource instanceof MockMedicalRecordsSource
  ? createQaAttachmentsVerifier(new ProfileRepository(mockProfile), medicalRecordsSource)
  : async (access, recordId, signal) => {
    const { record } = await medicalRecordsRepository.getDetail(access, {
      ...access.owner, source: 'remote', environment: origin ?? '',
    }, recordId, signal);
    if (access.owner.role === 'bac_si' && record.assignedDoctorId !== access.owner.accountId) {
      throw new AttachmentsError('forbidden', '3106', 403);
    }
    return { recordId: record.recordId, patientId: record.patientId, assignedDoctorId: record.assignedDoctorId };
  };
const mockAttachmentsSource = source === 'mock' && attachmentsAvailable
  ? new MockAttachmentsSource(verifyAttachments, process.env.EXPO_PUBLIC_ATTACHMENTS_MOCK_SCENARIO)
  : undefined;
export const attachments = new AttachmentsFeature(
  new AttachmentsRepository(
    mockAttachmentsSource ?? remoteAttachments(origin, fetch, __DEV__),
    verifyAttachments,
  ),
  attachmentsCache,
  nativeTempMediaStore,
  source === 'mock' ? qaMediaPicker : nativeMediaPicker,
  (target, attachmentId) => {
    if (target.origin === 'patient-intake' && (target.questionKey || target.answerId)) {
      const question = target.questionKey ?? target.answerId!;
      const current = patientIntake.getSnapshot().formAnswers[question]?.attachmentIds ?? [];
      if (!current.includes(attachmentId)) {
        patientIntake.toggleSimulatedPhoto(question, attachmentId);
      }
    } else if (target.origin === 'dynamic-forms' && (target.questionKey || target.answerId)) {
      const question = target.questionKey ?? target.answerId!;
      const entry = dynamicForms.getSnapshot().formAnswers[question];
      const current = entry?.attachmentIds ?? [];
      if (!current.includes(attachmentId)) {
        dynamicForms.setAnswer(question, { ...entry, attachmentIds: [...current, attachmentId] });
      }
    } else if (target.origin === 'encounters' && target.examId) {
      const snap = encounters.getSnapshot();
      const draft = snap.followUpDraft;
      const confirmed = snap.followUp;
      const baseIds = draft?.attachmentIds ?? confirmed?.attachmentIds ?? [];
      if (!baseIds.includes(attachmentId)) {
        const tacDungPhu = draft?.tacDungPhu ?? confirmed?.tacDungPhu ?? '';
        void encounters.saveFollowUpDraft(target.examId, {
          tuanThu: draft?.tuanThu ?? confirmed?.tuanThu ?? 'Uong du lieu',
          lyDo: [...(draft?.lyDo ?? confirmed?.lyDo ?? [])],
          hasTacDungPhu: draft?.hasTacDungPhu ?? Boolean(confirmed?.tacDungPhu),
          tacDungPhu,
          dapUng: draft?.dapUng ?? confirmed?.dapUng ?? 'Do mot phan',
          cauHoi: draft?.cauHoi ?? confirmed?.cauHoi ?? '',
          attachmentIds: [...baseIds, attachmentId],
        });
      }
    }
  },
  source,
);
const verifyLesionTracking = lesionTrackingAvailable && mockProfile && medicalRecordsSource instanceof MockMedicalRecordsSource
  ? createQaLesionTrackingVerifier(new ProfileRepository(mockProfile), medicalRecordsSource)
  : {
      resolveActor: async () => { throw new LesionTrackingError('unsupported'); },
      verifyRecord: async () => { throw new LesionTrackingError('unsupported'); },
    };
export const lesionTracking = new LesionTrackingFeature(
  new LesionTrackingRepository(
    source === 'mock' && lesionTrackingAvailable && mockAttachmentsSource
      ? new MockLesionTrackingSource(
          verifyLesionTracking,
          (id) => mockAttachmentsSource.getStoredAttachment(id),
          process.env.EXPO_PUBLIC_LESION_TRACKING_MOCK_SCENARIO,
        )
      : remoteLesionTracking(origin, fetch, __DEV__),
  ),
  lesionTrackingCache,
  source,
  source === 'mock' ? 'qa' : (origin ?? ''),
  source === 'remote' ? lesionPhotoPreview(origin, __DEV__) : undefined,
);
const topologySource = topologyMode === 'mock'
  ? new MockTopologySource(process.env.EXPO_PUBLIC_TOPOLOGY_MOCK_SCENARIO)
  : new RemoteTopologySource(origin, fetch, __DEV__);
const topologyRepository = new TopologyRepository(topologySource);
export const topology = new TopologyFeature(
  topologyMode === 'mock' ? 'mock' : 'remote',
  topologyMode === 'mock' ? 'qa' : (origin ?? ''),
  topologyRepository,
  topologyCache,
);
const adminRbacSource = adminRbacMode === 'mock'
  ? new MockAdminRbacSource(process.env.EXPO_PUBLIC_ADMIN_RBAC_MOCK_SCENARIO)
  : new RemoteAdminRbacSource(origin, fetch, __DEV__);
const adminRbacTopologyScope = (access: { owner: { accountId: string; role: string } }) => ({
  environment: topologyMode === 'mock' ? 'qa' : (origin ?? ''),
  source: (topologyMode === 'mock' ? 'mock' : 'remote') as 'mock' | 'remote',
  accountId: access.owner.accountId,
  role: access.owner.role,
});
export const adminRbac = new AdminRbacFeature(
  adminRbacMode === 'mock' ? 'mock' : 'remote',
  adminRbacMode === 'mock' ? 'qa' : (origin ?? ''),
  new AdminRbacRepository(adminRbacSource),
  adminRbacCache,
  topologyAvailable
    ? {
        listBranches: (access, signal) => topologyRepository.listBranches(access, adminRbacTopologyScope(access), signal),
        listDepartments: (access, branchId, signal) =>
          topologyRepository.listDepartments(access, adminRbacTopologyScope(access), branchId, signal),
        listRooms: (access, branchId, signal) =>
          topologyRepository.listRooms(access, adminRbacTopologyScope(access), branchId, signal),
      }
    : undefined,
);

export function canOpenMedicalRecords(role: string) {
  if (!medicalRecordsAvailable || !canViewMedicalRecords(role)) return false;
  if (source === 'mock') return true;
  const permissionState = adminRbac.getSnapshot();
  return adminRbacMode === 'remote' && permissionState.ownPermissionsConfirmed &&
    hasMedicalRecordsPermission(permissionState.myPermissions);
}

export function canOpenAdminRbac(role: string) {
  return adminRbacAvailable && canAccessAdminRbac(role);
}

export function canShowOwnPermissions(role: string) {
  return adminRbacMode === 'remote' ? Boolean(role) : adminRbacMode === 'mock' && canReadOwnPermissions(role);
}

const storage = new SecureSessionStore(
  {
    read: () => SecureStore.getItemAsync(key, options),
    write: (value) => SecureStore.setItemAsync(key, value, options),
    remove: () => SecureStore.deleteItemAsync(key, options),
  },
  source === 'mock' ? 'auth-login:mock' : `auth-login:remote:${origin ?? ''}`,
  async () => {
    const results = await Promise.allSettled([
      cache.clear(),
      notificationCache.clear(),
      directoryCache.clear(),
      medicalRecordsCache.clear(),
      encountersCache.clear(),
      dynamicFormsCache.clear(),
      patientIntakeCache.clear(),
      clinicalHistoryCache.clear(),
      vitalSignsCache.clear(),
      examFindingsCache.clear(),
      diagnosesCache.clear(),
      provocationCache.clear(),
      dailyScoresCache.clear(),
      activityPromsCache.clear(),
      lesionDetailsCache.clear(),
      labsCache.clear(),
      prescriptionsCache.clear(),
      attachmentsCache.clear(),
      lesionTrackingCache.clear(),
      topologyCache.clear(),
      adminRbacCache.clear(),
      nativeTempMediaStore.clearAll(),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
  },
);

export const auth = new AuthSession(new AuthRepository(dataSource), storage, undefined, {
  supports: (role) => profileEnabled && Boolean(profileSection(role)),
  createKey: createProfileKey,
  activate: (access, key, online) => profile.activate(access, key, online),
  setOnline: (online) => profile.setOnline(online),
  open: () => profile.open(),
  stop: () => profile.stop(),
  refresh: () => profile.refresh(),
}, notificationsAvailable ? {
  supports: knownRole,
  createKey: createProfileKey,
  activate: (access, key, online) => void notifications.activate(access, key, online),
  setOnline: (online) => notifications.setOnline(online),
  detach: (token) => notifications.detach(token),
  stop: () => notifications.stop(),
} : undefined, directoryAvailable ? {
  supports: canSearch,
  createKey: createProfileKey,
  activate: (access, key, online) => directory.activate(access, key, online),
  setOnline: (online) => directory.setOnline(online),
  open: () => directory.open(),
  leave: () => directory.leave(),
  refresh: () => directory.refresh(),
  stop: () => directory.stop(),
} : undefined, medicalRecordsAvailable ? {
  supports: canViewMedicalRecords,
  canOpen: canOpenMedicalRecords,
  createKey: createProfileKey,
  activate: (access, key, online) => medicalRecords.activate(access, key, online),
  setOnline: (online) => medicalRecords.setOnline(online),
  open: () => medicalRecords.open(),
  leave: () => medicalRecords.leave(),
  refresh: () => medicalRecords.refresh(),
  stop: () => medicalRecords.stop(),
} : undefined, encountersAvailable ? {
  supports: canViewEncounters,
  createKey: createProfileKey,
  activate: (access, key, online) => encounters.activate(access, key, online),
  setOnline: (online) => encounters.setOnline(online),
  open: () => encounters.open(),
  leave: () => encounters.leave(),
  refresh: () => encounters.refresh(),
  stop: () => encounters.stop(),
} : undefined, dynamicFormsAvailable ? {
  supports: canViewDynamicForms,
  createKey: createProfileKey,
  activate: (access, key, online) => dynamicForms.activate(access, key, online),
  setOnline: (online) => dynamicForms.setOnline(online),
  open: () => dynamicForms.open(),
  leave: () => dynamicForms.leave(),
  refresh: () => dynamicForms.refresh(),
  stop: () => dynamicForms.stop(),
} : undefined, patientIntakeAvailable ? {
  supports: canUsePatientIntake,
  createKey: createProfileKey,
  activate: (access, key, online) => patientIntake.activate(access, key, online),
  setOnline: (online) => patientIntake.setOnline(online),
  open: () => patientIntake.open(),
  leave: () => patientIntake.leave(),
  refresh: () => patientIntake.refresh(),
  stop: () => patientIntake.stop(),
} : undefined, clinicalHistoryAvailable ? {
  supports: canViewClinicalHistory,
  createKey: createProfileKey,
  activate: (access, key, online) => clinicalHistory.activate(access, key, online),
  setOnline: (online) => clinicalHistory.setOnline(online),
  open: () => clinicalHistory.open(),
  leave: () => clinicalHistory.leave(),
  refresh: () => clinicalHistory.refresh(),
  stop: () => clinicalHistory.stop(),
} : undefined, vitalSignsAvailable ? {
  supports: canViewVitalSigns,
  createKey: createProfileKey,
  activate: (access, key, online) => vitalSigns.activate(access, key, online),
  setOnline: (online) => vitalSigns.setOnline(online),
  open: () => vitalSigns.open(),
  leave: () => vitalSigns.leave(),
  refresh: () => vitalSigns.refresh(),
  stop: () => vitalSigns.stop(),
} : undefined, examFindingsAvailable ? {
  supports: canManageExamFindings,
  createKey: createProfileKey,
  activate: (access, key, online) => examFindings.activate(access, key, online),
  setOnline: (online) => examFindings.setOnline(online),
  open: () => examFindings.open(),
  leave: () => examFindings.leave(),
  refresh: () => examFindings.refresh(),
  stop: () => examFindings.stop(),
} : undefined, diagnosesAvailable ? {
  supports: canManageDiagnoses,
  createKey: createProfileKey,
  activate: (access, key, online) => diagnoses.activate(access, key, online),
  setOnline: (online) => diagnoses.setOnline(online),
  open: () => diagnoses.open(),
  leave: () => diagnoses.leave(),
  refresh: () => diagnoses.refresh(),
  stop: () => diagnoses.stop(),
} : undefined, lesionDetailsAvailable ? {
  supports: canViewLesionDetails,
  createKey: createProfileKey,
  activate: (access, key, online) => lesionDetails.activate(access, key, online),
  setOnline: (online) => lesionDetails.setOnline(online),
  open: () => lesionDetails.open(),
  leave: () => lesionDetails.leave(),
  refresh: () => lesionDetails.refresh(),
  stop: () => lesionDetails.stop(),
} : undefined, provocationTestsAvailable ? {
  supports: (role) => canReadCatalog(role) && (role === 'admin' || encountersAvailable),
  createKey: createProfileKey,
  activate: (access, key, online) => provocationTests.activate(access, key, online),
  setOnline: (online) => provocationTests.setOnline(online),
  open: (target) => provocationTests.open(target),
  leave: () => provocationTests.leave(),
  refresh: () => provocationTests.refresh(),
  stop: () => provocationTests.stop(),
} : undefined, dailyScoresAvailable ? {
  supports: canOpenDailyScores,
  createKey: createProfileKey,
  activate: (access, key, online) => dailyScores.activate(access, key, online),
  setOnline: (online) => dailyScores.setOnline(online),
  open: (recordId) => dailyScores.open(recordId),
  leave: () => dailyScores.leave(),
  refresh: () => dailyScores.refresh(),
  stop: () => dailyScores.stop(),
} : undefined, activityPromsAvailable ? {
  supports: canReadActivity,
  createKey: createProfileKey,
  activate: (access, key, online) => activityProms.activate(access, key, online),
  setOnline: (online) => activityProms.setOnline(online),
  open: (target) => activityProms.open(target),
  leave: () => activityProms.leave(),
  refresh: () => activityProms.refresh(),
  stop: () => activityProms.stop(),
} : undefined, labsAvailable ? {
  supports: canReadLabs,
  createKey: createProfileKey,
  activate: (access, key, online) => labs.activate(access, key, online),
  setOnline: (online) => labs.setOnline(online),
  open: (target) => labs.open(target),
  leave: () => labs.leave(),
  refresh: () => labs.refresh(),
  stop: () => labs.stop(),
} : undefined, prescriptionsAvailable ? {
  supports: canReadPrescriptions,
  createKey: createProfileKey,
  activate: (access, key, online) => prescriptions.activate(access, key, online),
  setOnline: (online) => prescriptions.setOnline(online),
  open: (target) => prescriptions.open(target),
  leave: () => prescriptions.leave(),
  refresh: () => prescriptions.refresh(),
  stop: () => prescriptions.stop(),
} : undefined, attachmentsAvailable ? {
  supports: canUseAttachments,
  createKey: createProfileKey,
  activate: (access, key, online) => attachments.activate(access, key, online),
  setOnline: (online) => attachments.setOnline(online),
  open: (target) => attachments.open(target),
  leave: () => attachments.leave(),
  refresh: () => attachments.refresh(),
  stop: () => attachments.stop(),
} : undefined, lesionTrackingAvailable ? {
  supports: canViewLesionTracking,
  createKey: createProfileKey,
  activate: (access, key, online) => lesionTracking.activate(access, key, online),
  setOnline: (online) => lesionTracking.setOnline(online),
  open: (target) => lesionTracking.open(target),
  leave: () => lesionTracking.leave(),
  refresh: () => lesionTracking.refresh(),
  stop: () => lesionTracking.stop(),
} : undefined, topologyAvailable ? {
  supports: canReadTopology,
  createKey: createProfileKey,
  activate: (access, key, online) => topology.activate(access, key, online),
  setOnline: (online) => topology.setOnline(online),
  open: (target) => topology.open(target),
  leave: () => topology.leave(),
  refresh: () => topology.refresh(),
  stop: () => topology.stop(),
} : undefined, adminRbacAvailable ? {
  supports: canShowOwnPermissions,
  canOpenAdminQa: () => canOpenAdminRbac('admin'),
  createKey: createProfileKey,
  activate: (access, key, online, roleId) => adminRbac.activate(access, key, online, roleId),
  setOnline: (online) => adminRbac.setOnline(online),
  open: () => adminRbac.open(),
  leave: () => adminRbac.leave(),
  refresh: () => adminRbac.refresh(),
  stop: () => adminRbac.stop(),
} : undefined);

const recoveryMock = authMock && new MockRecoverySource(authMock, process.env.EXPO_PUBLIC_RECOVERY_MOCK_SCENARIO);
export const recovery = new RecoveryFlow(auth, new RecoveryRepository(
  recoveryMock ?? new RemoteRecoverySource(origin, fetch, __DEV__),
  !recoveryMock || fixtureOptIn === '1',
), recoveryMock?.qaCode);

export const triage = new TriageFlow(auth, new ScreeningRepository(source === 'remote'
  ? remoteScreening(origin, fetch, __DEV__)
  : mockScreening(process.env.EXPO_PUBLIC_TRIAGE_MOCK_SCENARIO)), randomUUID, source);
const emergencyNumber = process.env.EXPO_PUBLIC_TRIAGE_EMERGENCY_NUMBER?.trim();
export const triageEmergencyNumber = emergencyNumber && /^\+?\d{3,15}$/.test(emergencyNumber)
  ? emergencyNumber : undefined;

function checkTriageProfileAccess() {
  const session = auth.getSnapshot();
  if (session.phase !== 'private') return;
  const reads = profile.snapshotFor(session.account)?.reads;
  if (reads?.person?.status === 403 || reads?.patient?.status === 403) triage.deny(session.account);
}

if (triageAvailable) {
  profile.subscribe(checkTriageProfileAccess);
  triage.subscribe(checkTriageProfileAccess);
}

if (medicalRecordsAvailable) {
  const syncMedicalRecordsPersonId = () => {
    const session = auth.getSnapshot();
    if (session.phase !== 'private') return;
    const personId = profile.snapshotFor(session.account)?.person?.fields.person_id ?? session.profile?.data.personId;
    if (personId) medicalRecords.setPersonId(String(personId));
  };
  profile.subscribe(syncMedicalRecordsPersonId);
  auth.subscribe(syncMedicalRecordsPersonId);
}

if (clinicalHistoryAvailable) {
  const syncClinicalHistoryPersonId = () => {
    const session = auth.getSnapshot();
    if (session.phase !== 'private') return;
    const personId = profile.snapshotFor(session.account)?.person?.fields.person_id ?? session.profile?.data.personId;
    if (personId) clinicalHistory.setPersonId(String(personId));
  };
  profile.subscribe(syncClinicalHistoryPersonId);
  auth.subscribe(syncClinicalHistoryPersonId);
}

if (vitalSignsAvailable) {
  const syncVitalSignsPersonId = () => {
    const session = auth.getSnapshot();
    if (session.phase !== 'private') return;
    const personId = profile.snapshotFor(session.account)?.person?.fields.person_id ?? session.profile?.data.personId;
    if (personId) vitalSigns.setPersonId(String(personId));
  };
  profile.subscribe(syncVitalSignsPersonId);
  auth.subscribe(syncVitalSignsPersonId);
}

if (lesionDetailsAvailable) {
  const syncLesionDetailsPersonId = () => {
    const session = auth.getSnapshot();
    if (session.phase !== 'private') return;
    const personId = profile.snapshotFor(session.account)?.person?.fields.person_id ?? session.profile?.data.personId;
    if (personId) lesionDetails.setPersonId(String(personId));
  };
  profile.subscribe(syncLesionDetailsPersonId);
  auth.subscribe(syncLesionDetailsPersonId);
}

if (labsAvailable) {
  const syncLabsPersonId = () => {
    const session = auth.getSnapshot();
    if (session.phase !== 'private') return;
    const personId = profile.snapshotFor(session.account)?.person?.fields.person_id ?? session.profile?.data.personId;
    if (personId) labs.setPersonId(String(personId));
  };
  profile.subscribe(syncLabsPersonId);
  auth.subscribe(syncLabsPersonId);
}

if (prescriptionsAvailable) {
  const syncPrescriptionsPersonId = () => {
    const session = auth.getSnapshot();
    if (session.phase !== 'private') return;
    const personId = profile.snapshotFor(session.account)?.person?.fields.person_id ?? session.profile?.data.personId;
    if (personId) prescriptions.setPersonId(String(personId));
  };
  profile.subscribe(syncPrescriptionsPersonId);
  auth.subscribe(syncPrescriptionsPersonId);
}
