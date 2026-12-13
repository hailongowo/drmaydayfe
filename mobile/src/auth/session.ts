import { knownRole, phonePattern } from './contracts.ts';
import type { Credentials, Profile } from './contracts.ts';
import { AuthError, issueFrom } from './issues.ts';
import type { Issue } from './issues.ts';
import { clockTolerance, readClaims } from './jwt.ts';
import type { Claims } from './jwt.ts';
import type { AuthRepository } from './repository.ts';
import type { SessionStore, StoredSession } from './sessionStore.ts';
import type { Target as ActivityTarget } from '../activity-proms/contracts.ts';
import type { AttachmentTarget } from '../attachments/contracts.ts';
import type { LabTarget } from '../labs/contracts.ts';
import type { LesionTrackingTarget } from '../lesion-tracking/contracts.ts';
import type { PrescriptionTarget } from '../prescriptions/contracts.ts';
import type { Target as ProvocationTarget } from '../provocation-tests/contracts.ts';
import type { TopologyTarget } from '../topology/contracts.ts';
import { ProfileError } from '../profile/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export type Route = 'home' | 'settings' | 'profile' | 'notifications' | 'notification-settings' | 'change-password'
  | 'patient-directory' | 'medical-records' | 'encounters' | 'dynamic-forms' | 'patient-intake' | 'clinical-history'
  | 'vital-signs' | 'exam-findings' | 'diagnoses' | 'lesion-details' | 'provocation-tests' | 'daily-scores' | 'activity-proms' | 'labs' | 'prescriptions' | 'attachments' | 'lesion-tracking' | 'topology' | 'admin-rbac';
export type RouteTarget = {
  provocationTarget?: ProvocationTarget;
  dailyRecordId?: string;
  activityTarget?: ActivityTarget;
  labTarget?: LabTarget;
  prescriptionTarget?: PrescriptionTarget;
  attachmentTarget?: AttachmentTarget;
  lesionTrackingTarget?: LesionTrackingTarget;
  topologyTarget?: TopologyTarget;
};

type RouteEntry = { route: Route; key: number; target: RouteTarget; restore?: () => void };
type NavigationContext = { target?: RouteTarget; restore?: () => void };

type Account = { accountId: string; role: string; roleId?: number; expiresAt: number };
type ConfirmedProfile = { data: Profile; fetchedAt: number };
type SessionState =
  | { phase: 'starting' }
  | { phase: 'public'; issue?: Issue; pending: false | 'login' | 'cleanup'; cleanupFailed?: boolean }
  | {
      phase: 'private';
      account: Account;
      route: Route;
      navigationKey: number;
      name?: string;
      profile?: ConfirmedProfile;
      profilePending: boolean;
      profileIssue?: Issue;
    };

type Snapshot = SessionState & { online: boolean };
type Clock = { now(): number; monotonic(): number };
export type SessionAccess = Pick<ProfileAccess, 'owner' | 'now' | 'invalidate'>;
type NotificationsLifecycle = {
  supports(role: string): boolean;
  createKey(): Promise<string>;
  activate(access: SessionAccess & Partial<Pick<ProfileAccess, 'authorize'>>, key: string, online: boolean): void;
  detach?(token: string): Promise<void>;
  setOnline(online: boolean): void;
  stop(): void;
};
type DirectoryLifecycle = NotificationsLifecycle & { open(): void; leave(): void; refresh(): Promise<void> };
type AuthorizedDirectoryLifecycle = Omit<DirectoryLifecycle, 'activate'> & {
  activate(access: ProfileAccess, key: string, online: boolean): void;
};
type MedicalRecordsLifecycle = ProfileLifecycle & { leave(): void };
type MedicalRecordsNavigation = MedicalRecordsLifecycle & { canOpen?(role: string): boolean };
type ProvocationLifecycle = Omit<MedicalRecordsLifecycle, 'open'> & { open(target?: ProvocationTarget): Promise<void> };
type DailyScoresLifecycle = Omit<MedicalRecordsLifecycle, 'open'> & { open(recordId?: string): Promise<void> };
type ActivityLifecycle = Omit<MedicalRecordsLifecycle, 'open'> & { open(target: ActivityTarget): Promise<void> };
type LabsLifecycle = Omit<MedicalRecordsLifecycle, 'open'> & { open(target: LabTarget): Promise<void> };
type PrescriptionsLifecycle = Omit<MedicalRecordsLifecycle, 'open'> & { open(target: PrescriptionTarget): Promise<void> };
type AttachmentsLifecycle = Omit<MedicalRecordsLifecycle, 'open'> & { open(target?: AttachmentTarget): Promise<void> };
type LesionTrackingLifecycle = Omit<MedicalRecordsLifecycle, 'open'> & { open(target?: LesionTrackingTarget): Promise<void> };
type TopologyLifecycle = Omit<MedicalRecordsLifecycle, 'open'> & { open(target?: TopologyTarget): Promise<void> };
type AdminRbacLifecycle = Omit<MedicalRecordsLifecycle, 'activate' | 'open'> & {
  activate(access: ProfileAccess, key: string, online: boolean, roleId?: number): void;
  open(): Promise<void>;
  canOpenAdminQa?(): boolean;
};
type ActiveSession = StoredSession & { claims: Claims; monotonicAt: number };
type ProfileLifecycle = {
  supports(role: string): boolean;
  createKey(): Promise<string>;
  activate(access: ProfileAccess, key: string, online: boolean): void;
  setOnline(online: boolean): void;
  open(): void;
  stop(): void;
  refresh(): Promise<void>;
};

const profileFreshness = 5 * 60 * 1000;
const profileRetention = 24 * 60 * 60 * 1000;

export class AuthSession {
  private state: Snapshot = { phase: 'starting', online: true };
  private readonly listeners = new Set<() => void>();
  private started = false;
  private generation = 0;
  private active?: ActiveSession;
  private profileRequest?: AbortController;
  private readonly repository: AuthRepository;
  private readonly store: SessionStore;
  private readonly clock: Clock;
  private readonly profile?: ProfileLifecycle;
  private readonly notifications?: NotificationsLifecycle;
  private readonly directory?: AuthorizedDirectoryLifecycle;
  private readonly medicalRecords?: MedicalRecordsNavigation;
  private readonly encounters?: AuthorizedDirectoryLifecycle;
  private readonly dynamicForms?: AuthorizedDirectoryLifecycle;
  private readonly patientIntake?: AuthorizedDirectoryLifecycle;
  private readonly clinicalHistory?: MedicalRecordsLifecycle;
  private readonly vitalSigns?: MedicalRecordsLifecycle;
  private readonly examFindings?: MedicalRecordsLifecycle;
  private readonly diagnoses?: MedicalRecordsLifecycle;
  private readonly lesionDetails?: MedicalRecordsLifecycle;
  private readonly provocationTests?: ProvocationLifecycle;
  private readonly dailyScores?: DailyScoresLifecycle;
  private readonly activityProms?: ActivityLifecycle;
  private readonly labs?: LabsLifecycle;
  private readonly prescriptions?: PrescriptionsLifecycle;
  private readonly attachments?: AttachmentsLifecycle;
  private readonly lesionTracking?: LesionTrackingLifecycle;
  private readonly topology?: TopologyLifecycle;
  private readonly adminRbac?: AdminRbacLifecycle;

  constructor(
    repository: AuthRepository,
    store: SessionStore,
    clock: Clock = { now: Date.now, monotonic: () => performance.now() },
    profile?: ProfileLifecycle,
    notifications?: NotificationsLifecycle,
    directory?: AuthorizedDirectoryLifecycle,
    medicalRecords?: MedicalRecordsNavigation,
    encounters?: AuthorizedDirectoryLifecycle,
    dynamicForms?: AuthorizedDirectoryLifecycle,
    patientIntake?: AuthorizedDirectoryLifecycle,
    clinicalHistory?: MedicalRecordsLifecycle,
    vitalSigns?: MedicalRecordsLifecycle,
    examFindings?: MedicalRecordsLifecycle,
    diagnoses?: MedicalRecordsLifecycle,
    lesionDetails?: MedicalRecordsLifecycle,
    provocationTests?: ProvocationLifecycle,
    dailyScores?: DailyScoresLifecycle,
    activityProms?: ActivityLifecycle,
    labs?: LabsLifecycle,
    prescriptions?: PrescriptionsLifecycle,
    attachments?: AttachmentsLifecycle,
    lesionTracking?: LesionTrackingLifecycle,
    topology?: TopologyLifecycle,
    adminRbac?: AdminRbacLifecycle,
  ) {
    this.repository = repository;
    this.store = store;
    this.clock = clock;
    this.profile = profile;
    this.notifications = notifications;
    this.directory = directory;
    this.medicalRecords = medicalRecords;
    this.encounters = encounters;
    this.dynamicForms = dynamicForms;
    this.patientIntake = patientIntake;
    this.clinicalHistory = clinicalHistory;
    this.vitalSigns = vitalSigns;
    this.examFindings = examFindings;
    this.diagnoses = diagnoses;
    this.lesionDetails = lesionDetails;
    this.provocationTests = provocationTests;
    this.dailyScores = dailyScores;
    this.activityProms = activityProms;
    this.labs = labs;
    this.prescriptions = prescriptions;
    this.attachments = attachments;
    this.lesionTracking = lesionTracking;
    this.topology = topology;
    this.adminRbac = adminRbac;
  }

  getSnapshot = () => this.state;

  private navigationId = 0;
  private history: RouteEntry[] = [];
  private navigationGuard?: (retry: () => void) => boolean;

  bindNavigationGuard(guard: (retry: () => void) => boolean) {
    this.navigationGuard = guard;
    return () => { if (this.navigationGuard === guard) this.navigationGuard = undefined; };
  }
  private currentEntry?: RouteEntry;
  private captureNavigation?: (route: Route, next: Route) => NavigationContext | undefined;

  bindNavigationContext(capture: (route: Route, next: Route) => NavigationContext | undefined) {
    this.captureNavigation = capture;
    return () => { if (this.captureNavigation === capture) this.captureNavigation = undefined; };
  }

  navigationKeys() {
    const keys = this.history.map((entry) => entry.key);
    if (this.currentEntry) keys.push(this.currentEntry.key);
    return keys;
  }

  back = () => {
    if (!this.check() || this.state.phase !== 'private' || this.state.route === 'home') return false;
    while (this.history.length) {
      const previous = this.history.pop()!;
      if (this.openRoute(previous.route, previous.target, { resume: previous })) return true;
    }
    return this.openRoute('home', {}, { skipGuard: true });
  };

  addColdLinkParent(route: Route, restore?: () => void) {
    if (this.state.phase !== 'private' || this.state.route === route || this.state.route === 'home' ||
        this.history.length !== 1 || this.history[0].route !== 'home') return;
    this.history.push({ route, key: ++this.navigationId, target: {}, restore });
  }

  openRoot(route: Route, prepare?: () => void) {
    if (this.state.phase === 'private' && this.state.route === route) return;
    this.openRoute(route, {}, { root: true, prepare });
  }

  enforceMedicalRecordsAccess() {
    if (this.state.phase === 'private' && this.state.route === 'medical-records' &&
        this.medicalRecords?.canOpen?.(this.state.account.role) === false) {
      this.openRoute('home', {}, { root: true, skipGuard: true });
    }
  }

  openContext(route: Route, prepare: () => void) {
    this.openRoute(route, {}, { prepare });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(state: SessionState, online = this.state.online) {
    this.state = { ...state, online };
    this.listeners.forEach((listener) => listener());
  }

  async start() {
    if (this.started) return;
    this.started = true;
    try {
      const stored = await this.store.load();
      if (!stored) {
        this.update({ phase: 'public', pending: false });
        return;
      }
      const now = this.clock.now();
      if (now + clockTolerance < stored.checkedAt) throw new AuthError('clock');
      let claims: Claims;
      try {
        claims = readClaims(stored.token, Math.max(now, stored.checkedAt));
      } catch (error) {
        if (!(error instanceof AuthError) || error.issue !== 'expired' || !stored.refreshToken || !this.state.online) throw error;
        // The old token is used only to verify continuity, never for access.
        const previous = readClaims(stored.token, stored.checkedAt);
        const next = await this.repository.refresh(stored.refreshToken, new AbortController().signal);
        claims = readClaims(next.token, this.clock.now());
        if (claims.subject !== previous.subject || claims.role !== previous.role ||
            String(next.user.accountId) !== previous.subject || next.user.roleId !== stored.roleId) throw new AuthError('expired');
        stored.token = next.token;
        stored.refreshToken = next.refreshToken;
        stored.checkedAt = Math.max(now, stored.checkedAt);
        await this.store.save(stored);
      }
      const checkedAt = Math.max(now, stored.checkedAt);
      const session = await this.withFeatureKeys({ ...stored, checkedAt }, claims.role);
      if (session.profileKey !== stored.profileKey || session.notificationsKey !== stored.notificationsKey ||
          session.directoryKey !== stored.directoryKey || session.medicalRecordsKey !== stored.medicalRecordsKey ||
          session.encountersKey !== stored.encountersKey || session.dynamicFormsKey !== stored.dynamicFormsKey ||
          session.patientIntakeKey !== stored.patientIntakeKey || session.clinicalHistoryKey !== stored.clinicalHistoryKey ||
          session.vitalSignsKey !== stored.vitalSignsKey || session.examFindingsKey !== stored.examFindingsKey ||
          session.diagnosesKey !== stored.diagnosesKey || session.lesionDetailsKey !== stored.lesionDetailsKey ||
          session.provocationTestsKey !== stored.provocationTestsKey || session.dailyScoresKey !== stored.dailyScoresKey ||
          session.activityPromsKey !== stored.activityPromsKey || session.labsKey !== stored.labsKey ||
          session.prescriptionsKey !== stored.prescriptionsKey || session.attachmentsKey !== stored.attachmentsKey ||
          session.lesionTrackingKey !== stored.lesionTrackingKey || session.topologyKey !== stored.topologyKey ||
          session.adminRbacKey !== stored.adminRbacKey) {
        await this.store.save(session);
      }
      if (claims.expiresAt <= this.clock.now()) throw new AuthError('expired');
      this.activate(session, claims);
    } catch (error) {
      await this.close(issueFrom(error, 'storage'));
    }
  }

  get supportsUsername() {
    return this.repository.supportsUsername;
  }

  validLoginIdentifier(input: string) {
    const value = input.trim();
    return this.supportsUsername ? value.length > 0 && value.length <= 100 : phonePattern.test(value);
  }

  async login(input: Credentials) {
    if (this.state.phase !== 'public' || this.state.pending || this.state.cleanupFailed) return;
    const phone = input.phone.trim();
    if (!this.validLoginIdentifier(phone) || !input.password.trim()) {
      this.update({ phase: 'public', pending: false, issue: 'validation' });
      return;
    }
    if (!this.state.online) {
      this.update({ phase: 'public', pending: false, issue: 'offline' });
      return;
    }

    this.update({ phase: 'public', pending: 'login' });
    let saving = false;
    try {
      const result = await this.repository.login({ phone, password: input.password }, new AbortController().signal);
      const now = this.clock.now();
      const claims = readClaims(result.token, now);
      if (claims.subject !== String(result.user.accountId) ||
          (result.user.phone !== phone && result.user.username !== phone)) {
        throw new AuthError('data');
      }
      saving = true;
      const session = await this.withFeatureKeys(
        { token: result.token, ...(result.refreshToken ? { refreshToken: result.refreshToken } : {}), checkedAt: now, roleId: result.user.roleId },
        claims.role,
      );
      await this.store.save(session);
      const currentTime = this.clock.now();
      if (currentTime + clockTolerance < now) throw new AuthError('clock');
      if (claims.expiresAt <= currentTime) throw new AuthError('expired');
      this.activate(session, claims, result.user.fullName);
    } catch (error) {
      const issue = issueFrom(error, saving ? 'storage' : 'network');
      if (saving) await this.close(issue);
      else this.update({ phase: 'public', pending: false, issue: this.connectionIssue(issue) });
    }
  }

  private async withFeatureKeys(session: StoredSession, role: string) {
    if (this.profile?.supports(role) && !session.profileKey) session.profileKey = await this.profile.createKey();
    if (this.notifications?.supports(role) && !session.notificationsKey) {
      session.notificationsKey = await this.notifications.createKey();
    }
    if (this.directory?.supports(role) && !session.directoryKey) session.directoryKey = await this.directory.createKey();
    if (this.medicalRecords?.supports(role) && !session.medicalRecordsKey) {
      session.medicalRecordsKey = await this.medicalRecords.createKey();
    }
    if (this.encounters?.supports(role) && !session.encountersKey) {
      session.encountersKey = await this.encounters.createKey();
    }
    if (this.dynamicForms?.supports(role) && !session.dynamicFormsKey) {
      session.dynamicFormsKey = await this.dynamicForms.createKey();
    }
    if (this.patientIntake?.supports(role) && !session.patientIntakeKey) {
      session.patientIntakeKey = await this.patientIntake.createKey();
    }
    if (this.clinicalHistory?.supports(role) && !session.clinicalHistoryKey) {
      session.clinicalHistoryKey = await this.clinicalHistory.createKey();
    }
    if (this.vitalSigns?.supports(role) && !session.vitalSignsKey) {
      session.vitalSignsKey = await this.vitalSigns.createKey();
    }
    if (this.examFindings?.supports(role) && !session.examFindingsKey) {
      session.examFindingsKey = await this.examFindings.createKey();
    }
    if (this.diagnoses?.supports(role) && !session.diagnosesKey) {
      session.diagnosesKey = await this.diagnoses.createKey();
    }
    if (this.provocationTests?.supports(role) && !session.provocationTestsKey) {
      session.provocationTestsKey = await this.provocationTests.createKey();
    }
    if (this.dailyScores?.supports(role) && !session.dailyScoresKey) {
      session.dailyScoresKey = await this.dailyScores.createKey();
    }
    if (this.activityProms?.supports(role) && !session.activityPromsKey) {
      session.activityPromsKey = await this.activityProms.createKey();
    }
    if (this.labs?.supports(role) && !session.labsKey) {
      session.labsKey = await this.labs.createKey();
    }
    if (this.prescriptions?.supports(role) && !session.prescriptionsKey) {
      session.prescriptionsKey = await this.prescriptions.createKey();
    }
    if (this.attachments?.supports(role) && !session.attachmentsKey) {
      session.attachmentsKey = await this.attachments.createKey();
    }
    if (this.lesionTracking?.supports(role) && !session.lesionTrackingKey) {
      session.lesionTrackingKey = await this.lesionTracking.createKey();
    }
    if (this.lesionDetails?.supports(role) && !session.lesionDetailsKey) {
      session.lesionDetailsKey = await this.lesionDetails.createKey();
    }
    if (this.topology?.supports(role) && !session.topologyKey) {
      session.topologyKey = await this.topology.createKey();
    }
    if (this.adminRbac?.supports(role) && !session.adminRbacKey) {
      session.adminRbacKey = await this.adminRbac.createKey();
    }
    return session;
  }

  private activate(session: StoredSession, claims: Claims, name?: string) {
    this.generation += 1;
    const active = { ...session, claims, monotonicAt: this.clock.monotonic() };
    this.active = active;
    const account: Account = {
      accountId: claims.subject,
      role: claims.role,
      ...(session.roleId ? { roleId: session.roleId } : {}),
      expiresAt: claims.expiresAt,
    };
    this.update({
      phase: 'private',
      route: 'home',
      navigationKey: this.resetNavigation(),
      account,
      name: knownRole(claims.role) ? name : undefined,
      profilePending: false,
    });
    const now = () => this.active === active ? this.checkedTime(this.clock.monotonic()) : undefined;
    const access: SessionAccess = {
      owner: account,
      now,
      invalidate: (issue) => {
        if (this.active === active) void this.close(issue);
      },
    };
    const authorize: ProfileAccess['authorize'] = async (send, signal) => {
      if (signal.aborted || now() === undefined) throw new ProfileError('scope');
      if (!this.state.online) throw new ProfileError('offline');
      const reply = await send(active.token);
      if (signal.aborted || now() === undefined) throw new ProfileError('scope');
      return reply;
    };
    if (this.notifications?.supports(account.role) && session.notificationsKey) {
      this.notifications.activate({ ...access, authorize }, session.notificationsKey, this.state.online);
    }
    if (this.directory?.supports(account.role) && session.directoryKey) {
      this.directory.activate({ ...access, authorize }, session.directoryKey, this.state.online);
    }
    if (this.dynamicForms?.supports(account.role) && session.dynamicFormsKey) {
      this.dynamicForms.activate({ ...access, authorize }, session.dynamicFormsKey, this.state.online);
    }
    if (this.patientIntake?.supports(account.role) && session.patientIntakeKey) {
      this.patientIntake.activate({ ...access, authorize }, session.patientIntakeKey, this.state.online);
    }
    if (this.encounters?.supports(account.role) && session.encountersKey) {
      this.encounters.activate({ ...access, authorize }, session.encountersKey, this.state.online);
    }
    if (this.medicalRecords?.supports(account.role) && session.medicalRecordsKey) {
      this.medicalRecords.activate({ ...access, authorize }, session.medicalRecordsKey, this.state.online);
    }
    if (this.clinicalHistory?.supports(account.role) && session.clinicalHistoryKey) {
      this.clinicalHistory.activate({ ...access, authorize }, session.clinicalHistoryKey, this.state.online);
    }
    if (this.vitalSigns?.supports(account.role) && session.vitalSignsKey) {
      this.vitalSigns.activate({ ...access, authorize }, session.vitalSignsKey, this.state.online);
    }
    if (this.examFindings?.supports(account.role) && session.examFindingsKey) {
      this.examFindings.activate({ ...access, authorize }, session.examFindingsKey, this.state.online);
    }
    if (this.diagnoses?.supports(account.role) && session.diagnosesKey) {
      this.diagnoses.activate({ ...access, authorize }, session.diagnosesKey, this.state.online);
    }
    if (this.provocationTests?.supports(account.role) && session.provocationTestsKey) {
      this.provocationTests.activate({ ...access, authorize }, session.provocationTestsKey, this.state.online);
    }
    if (this.dailyScores?.supports(account.role) && session.dailyScoresKey) {
      this.dailyScores.activate({ ...access, authorize }, session.dailyScoresKey, this.state.online);
    }
    if (this.activityProms?.supports(account.role) && session.activityPromsKey) {
      this.activityProms.activate({ ...access, authorize }, session.activityPromsKey, this.state.online);
    }
    if (this.labs?.supports(account.role) && session.labsKey) {
      this.labs.activate({ ...access, authorize }, session.labsKey, this.state.online);
    }
    if (this.prescriptions?.supports(account.role) && session.prescriptionsKey) {
      this.prescriptions.activate({ ...access, authorize }, session.prescriptionsKey, this.state.online);
    }
    if (this.attachments?.supports(account.role) && session.attachmentsKey) {
      this.attachments.activate({ ...access, authorize }, session.attachmentsKey, this.state.online);
    }
    if (this.lesionTracking?.supports(account.role) && session.lesionTrackingKey) {
      this.lesionTracking.activate({ ...access, authorize }, session.lesionTrackingKey, this.state.online);
    }
    if (this.lesionDetails?.supports(account.role) && session.lesionDetailsKey) {
      this.lesionDetails.activate({ ...access, authorize }, session.lesionDetailsKey, this.state.online);
    }
    if (this.topology?.supports(account.role) && session.topologyKey) {
      this.topology.activate({ ...access, authorize }, session.topologyKey, this.state.online);
    }
    if (this.adminRbac?.supports(account.role) && session.adminRbacKey) {
      this.adminRbac.activate({ ...access, authorize }, session.adminRbacKey, this.state.online, session.roleId);
    }
    if (this.profile?.supports(account.role) && session.profileKey) {
      this.profile.activate({ ...access, authorize }, session.profileKey, this.state.online);
    } else {
      void this.loadProfile();
    }
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.update(this.state, online);
    this.profile?.setOnline(online);
    this.notifications?.setOnline(online);
    this.directory?.setOnline(online);
    this.medicalRecords?.setOnline(online);
    this.encounters?.setOnline(online);
    this.dynamicForms?.setOnline(online);
    this.patientIntake?.setOnline(online);
    this.clinicalHistory?.setOnline(online);
    this.vitalSigns?.setOnline(online);
    this.examFindings?.setOnline(online);
    this.diagnoses?.setOnline(online);
    this.lesionDetails?.setOnline(online);
    this.provocationTests?.setOnline(online);
    this.dailyScores?.setOnline(online);
    this.activityProms?.setOnline(online);
    this.labs?.setOnline(online);
    this.prescriptions?.setOnline(online);
    this.attachments?.setOnline(online);
    this.lesionTracking?.setOnline(online);
    this.topology?.setOnline(online);
    this.adminRbac?.setOnline(online);
    if (online) void this.loadProfile(true);
  }

  private resetNavigation() {
    this.history = [];
    const key = ++this.navigationId;
    this.currentEntry = { route: 'home', key, target: {} };
    return key;
  }

  open(route: Route, provocationTarget?: ProvocationTarget) {
    this.openRoute(route, { provocationTarget });
  }

  openDailyScores(dailyRecordId?: string) { this.openRoute('daily-scores', { dailyRecordId }); }
  openActivityProms(activityTarget: ActivityTarget) { this.openRoute('activity-proms', { activityTarget }); }
  openLabs(labTarget: LabTarget) { this.openRoute('labs', { labTarget }); }
  openPrescriptions(prescriptionTarget: PrescriptionTarget) { this.openRoute('prescriptions', { prescriptionTarget }); }
  openAttachments(attachmentTarget?: AttachmentTarget) { this.openRoute('attachments', { attachmentTarget }); }
  openLesionTracking(lesionTrackingTarget?: LesionTrackingTarget) { this.openRoute('lesion-tracking', { lesionTrackingTarget }); }
  openTopology(topologyTarget?: TopologyTarget) { this.openRoute('topology', { topologyTarget }); }

  private openRoute(
    route: Route,
    target: RouteTarget = {},
    { resume, root, prepare, skipGuard }: {
      resume?: RouteEntry; root?: boolean; prepare?: () => void; skipGuard?: boolean;
    } = {},
  ): boolean {
    if (!this.check() || this.state.phase !== 'private') return false;
    const { provocationTarget, dailyRecordId, activityTarget, labTarget, prescriptionTarget,
      attachmentTarget, lesionTrackingTarget, topologyTarget } = target;
    if (route === 'admin-rbac' &&
        (this.state.account.role !== 'admin' || !this.adminRbac?.supports(this.state.account.role) ||
          !this.active?.adminRbacKey || this.adminRbac.canOpenAdminQa?.() === false)) return false;
    if (route === 'topology' &&
        (!this.topology?.supports(this.state.account.role) || !this.active?.topologyKey)) return false;
    if (route === 'lesion-tracking' &&
        (!this.lesionTracking?.supports(this.state.account.role) || !this.active?.lesionTrackingKey)) return false;
    if (route === 'attachments' &&
        (!this.attachments?.supports(this.state.account.role) || !this.active?.attachmentsKey)) return false;
    if (route === 'prescriptions' &&
        (!prescriptionTarget || !this.prescriptions?.supports(this.state.account.role) || !this.active?.prescriptionsKey)) return false;
    if (route === 'labs' &&
        (!labTarget || !this.labs?.supports(this.state.account.role) || !this.active?.labsKey)) return false;
    if (route === 'activity-proms' &&
        (!activityTarget || !this.activityProms?.supports(this.state.account.role) || !this.active?.activityPromsKey)) return false;
    if (route === 'daily-scores') {
      const { role } = this.state.account;
      if (!this.dailyScores?.supports(role) || !this.active?.dailyScoresKey) return false;
      if (role === 'bac_si' && !dailyRecordId) { return !resume && this.openRoute('medical-records'); }
    }
    if (route === 'provocation-tests') {
      const { role } = this.state.account;
      if (!this.provocationTests?.supports(role) || !this.active?.provocationTestsKey) return false;
      if (role === 'bac_si' && !provocationTarget) { return !resume && this.openRoute('encounters'); }
      if (role === 'admin' && provocationTarget) return false;
    }
    if (route === 'change-password' && !knownRole(this.state.account.role)) return false;
    if (route === 'profile' && !this.profile?.supports(this.state.account.role)) return false;
    if (route === 'patient-directory' && (!this.directory?.supports(this.state.account.role) || !this.active?.directoryKey)) return false;
    if (route === 'medical-records' &&
        (!this.medicalRecords?.supports(this.state.account.role) || !this.active?.medicalRecordsKey ||
          this.medicalRecords.canOpen?.(this.state.account.role) === false)) return false;
    if (route === 'encounters' &&
        (!this.encounters?.supports(this.state.account.role) || !this.active?.encountersKey)) return false;
    if (route === 'dynamic-forms' &&
        (!this.dynamicForms?.supports(this.state.account.role) || !this.active?.dynamicFormsKey)) return false;
    if (route === 'patient-intake' &&
        (!this.patientIntake?.supports(this.state.account.role) || !this.active?.patientIntakeKey)) return false;
    if (route === 'clinical-history' &&
        (!this.clinicalHistory?.supports(this.state.account.role) || !this.active?.clinicalHistoryKey)) return false;
    if (route === 'vital-signs' &&
        (!this.vitalSigns?.supports(this.state.account.role) || !this.active?.vitalSignsKey)) return false;
    if (route === 'exam-findings' &&
        (!this.examFindings?.supports(this.state.account.role) || !this.active?.examFindingsKey)) return false;
    if (route === 'diagnoses' &&
        (!this.diagnoses?.supports(this.state.account.role) || !this.active?.diagnosesKey)) return false;
    if (route === 'lesion-details' &&
        (!this.lesionDetails?.supports(this.state.account.role) || !this.active?.lesionDetailsKey)) return false;
    if ((route === 'notifications' || route === 'notification-settings') &&
        !this.notifications?.supports(this.state.account.role)) return false;
    const current = this.currentEntry;
    const reuse = !resume && !root && !prepare && current?.route === route &&
      JSON.stringify(current.target) === JSON.stringify(target);

    if (!resume && !skipGuard && this.navigationGuard && !this.navigationGuard(() => {
      if (this.currentEntry === current) this.openRoute(route, target, { root, prepare, skipGuard: true });
    })) return false;

    let entry: RouteEntry;
    if (resume) {
      entry = resume;
    } else if (reuse) {
      entry = current;
    } else if (route === 'home') {
      entry = { route, key: this.resetNavigation(), target };
    } else {
      if (root) {
        const home = this.history.find((item) => item.route === 'home');
        this.history = home ? [home] : [];
      }
      if (current && (!root || current.route === 'home')) {
        const context = this.captureNavigation?.(current.route, route);
        if (context?.target) current.target = context.target;
        current.restore = context?.restore;
        this.history.push(current);
      }
      entry = { route, key: ++this.navigationId, target };
    }
    this.currentEntry = entry;
    if (this.state.route === 'patient-directory' && route !== 'patient-directory') this.directory?.leave();
    if (this.state.route === 'medical-records' && route !== 'medical-records') this.medicalRecords?.leave();
    if (this.state.route === 'encounters' && route !== 'encounters') this.encounters?.leave();
    if (this.state.route === 'dynamic-forms' && route !== 'dynamic-forms') this.dynamicForms?.leave();
    if (this.state.route === 'patient-intake' && route !== 'patient-intake') this.patientIntake?.leave();
    if (this.state.route === 'clinical-history' && route !== 'clinical-history') this.clinicalHistory?.leave();
    if (this.state.route === 'vital-signs' && route !== 'vital-signs') this.vitalSigns?.leave();
    if (this.state.route === 'exam-findings' && route !== 'exam-findings') this.examFindings?.leave();
    if (this.state.route === 'diagnoses' && route !== 'diagnoses') this.diagnoses?.leave();
    if (this.state.route === 'lesion-details' && route !== 'lesion-details') this.lesionDetails?.leave();
    if (this.state.route === 'provocation-tests' && route !== 'provocation-tests') this.provocationTests?.leave();
    if (this.state.route === 'daily-scores' && route !== 'daily-scores') this.dailyScores?.leave();
    if (this.state.route === 'activity-proms' && route !== 'activity-proms') this.activityProms?.leave();
    if (this.state.route === 'labs' && route !== 'labs') this.labs?.leave();
    if (this.state.route === 'prescriptions' && route !== 'prescriptions') this.prescriptions?.leave();
    if (this.state.route === 'attachments' && route !== 'attachments') this.attachments?.leave();
    if (this.state.route === 'lesion-tracking' && route !== 'lesion-tracking') this.lesionTracking?.leave();
    if (this.state.route === 'topology' && route !== 'topology') this.topology?.leave();
    if (this.state.route === 'admin-rbac' && route !== 'admin-rbac') this.adminRbac?.leave();
    if (entry !== current) this.update({ ...this.state, route, navigationKey: entry.key });
    prepare?.();
    if (route === 'profile') this.profile?.open();
    if (route === 'patient-directory') this.directory?.open();
    if (route === 'medical-records') this.medicalRecords?.open();
    if (route === 'encounters') this.encounters?.open();
    if (route === 'dynamic-forms') this.dynamicForms?.open();
    if (route === 'patient-intake') this.patientIntake?.open();
    if (route === 'clinical-history') this.clinicalHistory?.open();
    if (route === 'vital-signs') this.vitalSigns?.open();
    if (route === 'exam-findings') this.examFindings?.open();
    if (route === 'diagnoses') this.diagnoses?.open();
    if (route === 'lesion-details') this.lesionDetails?.open();
    if (route === 'provocation-tests') void this.provocationTests?.open(provocationTarget);
    if (route === 'daily-scores') void this.dailyScores?.open(dailyRecordId);
    if (route === 'activity-proms' && activityTarget) void this.activityProms?.open(activityTarget);
    if (route === 'labs' && labTarget) void this.labs?.open(labTarget);
    if (route === 'prescriptions' && prescriptionTarget) void this.prescriptions?.open(prescriptionTarget);
    if (route === 'attachments') void this.attachments?.open(attachmentTarget);
    if (route === 'lesion-tracking') void this.lesionTracking?.open(lesionTrackingTarget);
    if (route === 'topology') void this.topology?.open(topologyTarget);
    if (route === 'admin-rbac') void this.adminRbac?.open();
    resume?.restore?.();
    return true;
  }

  openLink(url: string) {
    if (this.state.phase === 'private' && this.state.route === 'change-password') return;
    // Signed-out, starting, or unauthorized sessions drop private destinations inside open().
    if (url === 'drmayday://settings' || url === 'drmayday:///settings') this.open('settings');
    if (url === 'drmayday://home' || url === 'drmayday:///home') this.open('home');
    if (url === 'drmayday://patient-directory' || url === 'drmayday:///patient-directory') this.open('patient-directory');
    if (url === 'drmayday://medical-records' || url === 'drmayday:///medical-records') this.open('medical-records');
    if (url === 'drmayday://encounters' || url === 'drmayday:///encounters') this.open('encounters');
    if (url === 'drmayday://dynamic-forms' || url === 'drmayday:///dynamic-forms') this.open('dynamic-forms');
    if (url === 'drmayday://patient-intake' || url === 'drmayday:///patient-intake') this.open('patient-intake');
    if (url === 'drmayday://clinical-history' || url === 'drmayday:///clinical-history') this.open('clinical-history');
    if (url === 'drmayday://vital-signs' || url === 'drmayday:///vital-signs') this.open('vital-signs');
    if (url === 'drmayday://exam-findings' || url === 'drmayday:///exam-findings') this.open('exam-findings');
    if (url === 'drmayday://diagnoses' || url === 'drmayday:///diagnoses') this.open('diagnoses');
    if (url === 'drmayday://lesion-details' || url === 'drmayday:///lesion-details') this.open('lesion-details');
    const labsMatch = /^drmayday:\/\/\/?labs\?examId=([1-9][0-9]*)(?:&recordId=([1-9][0-9]*))?$/.exec(url);
    if (labsMatch) this.openLabs({ examId: labsMatch[1], ...(labsMatch[2] ? { recordId: labsMatch[2] } : {}), origin: 'link' });
    const rxExamMatch = /^drmayday:\/\/\/?prescriptions\?examId=([1-9][0-9]*)(?:&recordId=([1-9][0-9]*))?$/.exec(url);
    if (rxExamMatch) {
      this.openPrescriptions({
        examId: rxExamMatch[1],
        ...(rxExamMatch[2] ? { recordId: rxExamMatch[2] } : {}),
        origin: 'link',
      });
    }
    const rxRecordMatch = /^drmayday:\/\/\/?prescriptions\?recordId=([1-9][0-9]*)(?:&examId=([1-9][0-9]*))?$/.exec(url);
    if (rxRecordMatch) {
      this.openPrescriptions({
        recordId: rxRecordMatch[1],
        ...(rxRecordMatch[2] ? { examId: rxRecordMatch[2] } : {}),
        origin: 'link',
      });
    }
    const activity = /^drmayday:\/\/\/?activity-proms\?examId=([1-9][0-9]*)&recordId=([1-9][0-9]*)$/.exec(url);
    if (activity) this.openActivityProms({ examId: activity[1], recordId: activity[2] });
    const daily = /^drmayday:\/\/\/?daily-scores(?:\?recordId=([1-9][0-9]*))?$/.exec(url);
    if (daily) this.openDailyScores(daily[1]);
    const provocation = /^drmayday:\/\/\/?provocation-tests(?:\?examId=([1-9][0-9]*)&recordId=([1-9][0-9]*))?$/.exec(url);
    if (provocation) this.open('provocation-tests', provocation[1] && provocation[2]
      ? { examId: provocation[1], recordId: provocation[2] } : undefined);
    const attachmentsMatch = /^drmayday:\/\/\/?attachments(?:\?([^#]+))?$/.exec(url);
    if (attachmentsMatch) {
      const params = new URLSearchParams(attachmentsMatch[1] ?? '');
      const recordId = params.get('recordId');
      const answerId = params.get('answerId');
      const optionValue = params.get('optionValue');
      this.openAttachments({
        recordId: recordId && /^[1-9][0-9]*$/.test(recordId) ? recordId : '63',
        ...(answerId ? { answerId } : {}),
        ...(optionValue ? { optionValue } : {}),
        origin: 'link',
      });
    }
    const lesionTrackingMatch = /^drmayday:\/\/\/?lesion-tracking(?:\?([^#]+))?$/.exec(url);
    if (lesionTrackingMatch) {
      const params = new URLSearchParams(lesionTrackingMatch[1] ?? '');
      const hoSoManId = params.get('ho_so_man_id') ?? params.get('hoSoManId');
      const episodeId = params.get('episode_id') ?? params.get('episodeId');
      const locationId = params.get('location_id') ?? params.get('locationId');
      const attachmentId = params.get('attachment_id') ?? params.get('attachmentId');
      this.openLesionTracking({
        ...(hoSoManId && /^[1-9][0-9]*$/.test(hoSoManId) ? { hoSoManId } : {}),
        ...(episodeId && /^[1-9][0-9]*$/.test(episodeId) ? { episodeId } : {}),
        ...(locationId && /^[1-9][0-9]*$/.test(locationId) ? { locationId } : {}),
        ...(attachmentId && /^[1-9][0-9]*$/.test(attachmentId) ? { attachmentId } : {}),
        origin: 'link',
      });
    }
    const topologyMatch = /^drmayday:\/\/\/?topology(?:\?([^#]+))?$/.exec(url);
    if (topologyMatch) {
      const params = new URLSearchParams(topologyMatch[1] ?? '');
      const branchId = params.get('branch_id') ?? params.get('branchId');
      this.openTopology({
        ...(branchId && /^[1-9][0-9]*$/.test(branchId) ? { branchId } : {}),
        origin: 'link',
      });
    }
    if (url === 'drmayday://admin-rbac' || url === 'drmayday:///admin-rbac') {
      this.open('admin-rbac');
    }
  }

  private renewal?: AbortController;
  private retryRenewalAt = 0;

  async renewIfNeeded() {
    const session = this.active;
    if (!session?.refreshToken || this.renewal || !this.state.online || !this.check()) return;
    const now = this.clock.now();
    const lifetime = session.claims.expiresAt - session.claims.issuedAt;
    if (now < this.retryRenewalAt || session.claims.expiresAt - now > Math.min(60_000, lifetime / 3)) return;
    const controller = new AbortController();
    this.renewal = controller;
    try {
      const result = await this.repository.refresh(session.refreshToken, controller.signal);
      if (this.active !== session || this.state.phase !== 'private' || !this.check()) return;
      const claims = readClaims(result.token, this.clock.now());
      if (claims.subject !== session.claims.subject || claims.role !== session.claims.role ||
          String(result.user.accountId) !== claims.subject || result.user.roleId !== session.roleId ||
          claims.expiresAt <= session.claims.expiresAt) {
        await this.close('expired');
        return;
      }
      session.token = result.token;
      session.refreshToken = result.refreshToken;
      session.claims = claims;
      const { claims: _, monotonicAt: __, ...stored } = session;
      try {
        await this.store.save({ ...stored, checkedAt: Math.floor(session.checkedAt) });
      } catch {
        if (this.active === session) await this.close('storage');
        return;
      }
      if (this.active === session && this.state.phase === 'private') {
        // Feature owners are compared by reference throughout the active session.
        this.state.account.expiresAt = claims.expiresAt;
        this.update({ ...this.state });
      }
    } catch (error) {
      if (this.active !== session) return;
      if (error instanceof AuthError && ['expired', 'forbidden', 'data'].includes(error.issue)) {
        await this.close('expired');
      } else {
        this.retryRenewalAt = this.clock.now() + 10_000;
      }
    } finally {
      if (this.renewal === controller) this.renewal = undefined;
    }
  }

  check(): boolean {
    return this.checkedTime(this.clock.monotonic()) !== undefined;
  }

  private checkedTime(monotonicNow: number): number | undefined {
    const session = this.active;
    if (!session || this.state.phase !== 'private') return undefined;
    const now = this.clock.now();
    const expected = session.checkedAt + Math.max(0, monotonicNow - session.monotonicAt);
    if (now + clockTolerance < expected) {
      void this.close('clock');
      return undefined;
    }
    const effectiveNow = Math.max(now, expected);
    if (session.claims.expiresAt <= effectiveNow) {
      void this.close('expired');
      return undefined;
    }
    if (this.state.profile && effectiveNow - this.state.profile.fetchedAt >= profileRetention) {
      this.update({ ...this.state, profile: undefined, name: undefined });
    }
    return effectiveNow;
  }

  async foreground() {
    const session = this.active;
    if (!session) return;
    const monotonicNow = this.clock.monotonic();
    const checkedAt = this.checkedTime(monotonicNow);
    if (checkedAt === undefined || this.active !== session) return;
    if (Math.floor(checkedAt) > Math.floor(session.checkedAt)) {
      session.checkedAt = checkedAt;
      session.monotonicAt = monotonicNow;
      try {
        await this.store.save({ token: session.token, ...(session.refreshToken ? { refreshToken: session.refreshToken } : {}), checkedAt: Math.floor(checkedAt),
          ...(session.roleId ? { roleId: session.roleId } : {}),
          ...(session.profileKey ? { profileKey: session.profileKey } : {}),
          ...(session.notificationsKey ? { notificationsKey: session.notificationsKey } : {}),
          ...(session.directoryKey ? { directoryKey: session.directoryKey } : {}),
          ...(session.medicalRecordsKey ? { medicalRecordsKey: session.medicalRecordsKey } : {}),
          ...(session.encountersKey ? { encountersKey: session.encountersKey } : {}),
          ...(session.dynamicFormsKey ? { dynamicFormsKey: session.dynamicFormsKey } : {}),
          ...(session.patientIntakeKey ? { patientIntakeKey: session.patientIntakeKey } : {}),
          ...(session.clinicalHistoryKey ? { clinicalHistoryKey: session.clinicalHistoryKey } : {}),
          ...(session.vitalSignsKey ? { vitalSignsKey: session.vitalSignsKey } : {}),
          ...(session.examFindingsKey ? { examFindingsKey: session.examFindingsKey } : {}),
          ...(session.diagnosesKey ? { diagnosesKey: session.diagnosesKey } : {}),
          ...(session.lesionDetailsKey ? { lesionDetailsKey: session.lesionDetailsKey } : {}),
          ...(session.provocationTestsKey ? { provocationTestsKey: session.provocationTestsKey } : {}),
          ...(session.dailyScoresKey ? { dailyScoresKey: session.dailyScoresKey } : {}),
          ...(session.activityPromsKey ? { activityPromsKey: session.activityPromsKey } : {}),
          ...(session.labsKey ? { labsKey: session.labsKey } : {}),
          ...(session.prescriptionsKey ? { prescriptionsKey: session.prescriptionsKey } : {}),
          ...(session.attachmentsKey ? { attachmentsKey: session.attachmentsKey } : {}),
          ...(session.lesionTrackingKey ? { lesionTrackingKey: session.lesionTrackingKey } : {}),
          ...(session.topologyKey ? { topologyKey: session.topologyKey } : {}),
          ...(session.adminRbacKey ? { adminRbacKey: session.adminRbacKey } : {}) });
      } catch {
        if (this.active === session) await this.close('storage');
        return;
      }
    }
    if (this.active === session) {
      if (this.state.phase === 'private' && this.state.route === 'patient-directory') void this.directory?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'medical-records') void this.medicalRecords?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'encounters') void this.encounters?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'dynamic-forms') void this.dynamicForms?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'patient-intake') void this.patientIntake?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'clinical-history') void this.clinicalHistory?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'vital-signs') void this.vitalSigns?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'exam-findings') void this.examFindings?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'diagnoses') void this.diagnoses?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'lesion-details') void this.lesionDetails?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'provocation-tests') void this.provocationTests?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'daily-scores') void this.dailyScores?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'activity-proms') void this.activityProms?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'labs') void this.labs?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'prescriptions') void this.prescriptions?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'attachments') void this.attachments?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'lesion-tracking') void this.lesionTracking?.refresh();
      if (this.state.phase === 'private' && this.state.route === 'topology') void this.topology?.refresh();
      void this.adminRbac?.refresh();
      if (session.profileKey && this.profile?.supports(session.claims.role)) await this.profile.refresh();
      else await this.loadProfile();
    }
  }

  async loadProfile(force = false) {
    if (!this.check() || this.state.phase !== 'private' || !this.active || !this.state.online ||
        (this.active.profileKey && this.profile?.supports(this.state.account.role)) ||
        !knownRole(this.state.account.role) || this.profileRequest) return;
    if (!force && this.state.profile && this.clock.now() - this.state.profile.fetchedAt < profileFreshness) return;

    const request = new AbortController();
    const generation = this.generation;
    const token = this.active.token;
    this.profileRequest = request;
    this.update({ ...this.state, profilePending: true, profileIssue: undefined });
    try {
      const data = await this.repository.profile(token, request.signal);
      if (generation !== this.generation || !this.check() || this.state.phase !== 'private') return;
      this.update({
        ...this.state,
        name: undefined,
        profile: { data, fetchedAt: this.clock.now() },
        profilePending: false,
      });
    } catch (error) {
      if (generation !== this.generation || !this.check() || this.state.phase !== 'private') return;
      const issue = this.connectionIssue(issueFrom(error, 'network'));
      if (issue === 'expired') {
        await this.close(issue);
        return;
      }
      const denied = issue === 'forbidden' || issue === 'missing';
      this.update({
        ...this.state,
        profile: denied ? undefined : this.state.profile,
        name: denied ? undefined : this.state.name,
        profilePending: false,
        profileIssue: issue,
      });
    } finally {
      if (this.profileRequest === request) this.profileRequest = undefined;
    }
  }

  logout() {
    if (this.state.phase === 'private') return this.close(undefined, true);
    return Promise.resolve();
  }

  publicRecoveryScope() {
    const generation = this.generation;
    return () => this.generation === generation && this.state.phase === 'public' &&
      !this.state.pending && !this.state.cleanupFailed;
  }

  async withPatientToken<T>(request: (token: string) => Promise<T>): Promise<T> {
    const session = this.active;
    if (!session || !this.check() || session.claims.role !== 'benh_nhan') throw new AuthError('expired');
    if (!this.state.online) throw new AuthError('offline');
    const result = await request(session.token);
    if (this.active !== session || !this.check()) throw new AuthError('expired');
    return result;
  }

  passwordChangeScope() {
    const active = this.active;
    const current = () => this.active === active && this.state.phase === 'private' &&
      this.state.route === 'change-password';
    if (!active || !current() || !this.check()) return undefined;
    return {
      current,
      send: async (send: (token: string) => Promise<void>, signal: AbortSignal) => {
        if (signal.aborted || !current() || !this.check()) throw new AuthError('expired');
        if (!this.state.online) throw new AuthError('offline');
        await send(active.token);
        if (signal.aborted || !current() || !this.check()) throw new AuthError('expired');
      },
      close: (issue?: Issue) => current() ? this.close(issue) : Promise.resolve(),
    };
  }

  retryCleanup() {
    if (this.state.phase === 'public' && this.state.cleanupFailed && !this.state.pending) {
      return this.close();
    }
    return Promise.resolve();
  }

  private async close(issue?: Issue, revoke = false) {
    this.renewal?.abort();
    this.renewal = undefined;
    this.retryRenewalAt = 0;
    const refreshToken = this.active?.refreshToken;
    const token = revoke && this.state.online ? this.active?.token : undefined;
    const detached = token ? this.notifications?.detach?.(token).catch(() => undefined) : undefined;
    this.generation += 1;
    this.active = undefined;
    this.history = [];
    this.currentEntry = undefined;
    this.profile?.stop();
    this.notifications?.stop();
    this.directory?.stop();
    this.medicalRecords?.stop();
    this.encounters?.stop();
    this.dynamicForms?.stop();
    this.patientIntake?.stop();
    this.clinicalHistory?.stop();
    this.vitalSigns?.stop();
    this.examFindings?.stop();
    this.diagnoses?.stop();
    this.lesionDetails?.stop();
    this.provocationTests?.stop();
    this.dailyScores?.stop();
    this.activityProms?.stop();
    this.labs?.stop();
    this.prescriptions?.stop();
    this.attachments?.stop();
    this.lesionTracking?.stop();
    this.topology?.stop();
    this.adminRbac?.stop();
    this.profileRequest?.abort();
    this.profileRequest = undefined;
    this.update({ phase: 'public', pending: 'cleanup', issue });
    const cleanup = this.store.clear();
    if (token) void Promise.resolve(detached).then(() => this.repository.logout(token, refreshToken)).catch(() => undefined);
    try {
      await cleanup;
      this.update({ phase: 'public', pending: false, issue });
    } catch {
      this.update({ phase: 'public', pending: false, issue: 'storage', cleanupFailed: true });
    }
  }

  private connectionIssue(issue: Issue) {
    return issue === 'network' && !this.state.online ? 'offline' : issue;
  }
}
