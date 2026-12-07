import type { ProfileAccess } from '../profile/contracts.ts';
import {
  canViewLesionTracking,
  canWriteLesionTracking,
  groupPhotosForComparison,
  lesionTrackingFreshness,
  validateCreateEpisodeInput,
  validateCreateLocationInput,
  validateCreatePhotoInput,
  validateUpdateEpisodeInput,
  validateUpdateLocationInput,
  validateUpdatePhotoInput,
} from './contracts.ts';
import type {
  CreateEpisodeInput,
  CreateLocationInput,
  CreatePhotoInput,
  LesionEpisode,
  LesionLocation,
  LesionPhoto,
  LesionPhotoAnalysis,
  LesionTrackingIssue,
  LesionTrackingTarget,
  MilestoneComparison,
  UpdateEpisodeInput,
  UpdateLocationInput,
  UpdatePhotoInput,
} from './contracts.ts';
import { emptyLesionTrackingCache, pruneLesionTrackingCache } from './cache.ts';
import type { LesionTrackingCache, LesionTrackingCacheData } from './cache.ts';
import { issueFromError } from './repository.ts';
import type { LesionTrackingRepository } from './repository.ts';

export type LesionTrackingBusy =
  | false
  | 'create-episode'
  | 'update-episode'
  | 'delete-episode'
  | 'create-location'
  | 'update-location'
  | 'delete-location'
  | 'create-photo'
  | 'update-photo'
  | 'delete-photo'
  | 'analysis';

export type LesionTrackingSnapshot = {
  active: boolean;
  role: string;
  canWrite: boolean;
  online: boolean;
  loading: boolean;
  busy: LesionTrackingBusy;
  target?: LesionTrackingTarget;
  hoSoManFilter?: string;
  episodes: LesionEpisode[];
  selectedEpisodeId?: string;
  locations: LesionLocation[];
  selectedLocationId?: string;
  photos: LesionPhoto[];
  comparison: MilestoneComparison;
  analyses: Record<string, LesionPhotoAnalysis>;
  analysisErrors: Record<string, LesionTrackingIssue>;
  prefilledAttachmentId?: string;
  fetchedAt?: number;
  issue?: LesionTrackingIssue;
  issueCode?: string;
  validationMessage?: string;
  fieldErrors: string[];
  uncertain: boolean;
  notice?: string;
};

const emptyComparison = groupPhotosForComparison([]);

function initialSnapshot(): LesionTrackingSnapshot {
  return {
    active: false,
    role: '',
    canWrite: false,
    online: true,
    loading: false,
    busy: false,
    episodes: [],
    locations: [],
    photos: [],
    comparison: emptyComparison,
    analyses: {},
    analysisErrors: {},
    fieldErrors: [],
    uncertain: false,
  };
}

function episodeListKey(hoSoManId?: string): string {
  return hoSoManId ? `record:${hoSoManId}` : 'all';
}

function photoListKey(locationId?: string, episodeId?: string): string {
  if (locationId) return `loc:${locationId}`;
  if (episodeId) return `ep:${episodeId}`;
  return 'none';
}

export class LesionTrackingFeature {
  private state: LesionTrackingSnapshot = initialSnapshot();
  private readonly listeners = new Set<() => void>();
  private readonly repository: LesionTrackingRepository;
  private readonly cache: LesionTrackingCache;
  readonly sourceKind: 'mock' | 'remote';
  private readonly environment: string;
  private readonly preview?: (access: ProfileAccess, attachmentId: string, signal: AbortSignal) => Promise<string | undefined>;
  private access?: ProfileAccess;
  private cacheKey?: string;
  private cacheData: LesionTrackingCacheData = emptyLesionTrackingCache();
  private cacheLoaded = false;
  private generation = 0;
  private controller?: AbortController;

  constructor(
    repository: LesionTrackingRepository,
    cache: LesionTrackingCache,
    sourceKind: 'mock' | 'remote' = 'mock',
    environment = 'qa',
    preview?: (access: ProfileAccess, attachmentId: string, signal: AbortSignal) => Promise<string | undefined>,
  ) {
    this.repository = repository;
    this.cache = cache;
    this.sourceKind = sourceKind;
    this.environment = environment;
    this.preview = preview;
  }

  get canPreview() { return Boolean(this.preview); }

  async loadPreview(attachmentId: string, signal: AbortSignal) {
    const access = this.access;
    if (!access || !this.preview || access.now() === undefined) return;
    if (!this.state.photos.some(photo => photo.attachmentId === attachmentId) &&
        !Object.values(this.state.comparison).some(photos => photos.some(photo => photo.attachmentId === attachmentId))) return;
    const result = await this.preview(access, attachmentId, signal);
    if (this.access === access && access.now() !== undefined && !signal.aborted) return result;
  }

  getSnapshot = (): LesionTrackingSnapshot => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private emit(patch: Partial<LesionTrackingSnapshot>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private scopeString(access: ProfileAccess): string {
    return `lesion-tracking:${this.sourceKind}:${this.environment}:${access.owner.accountId}:${access.owner.role}`;
  }

  private now(access = this.access): number {
    return access?.now() ?? Date.now();
  }

  activate(access: ProfileAccess, cacheKey: string, online: boolean) {
    this.generation += 1;
    this.controller?.abort();
    this.controller = undefined;
    this.access = access;
    this.cacheKey = cacheKey;
    this.cacheData = emptyLesionTrackingCache();
    this.cacheLoaded = false;
    this.state = {
      ...initialSnapshot(),
      active: canViewLesionTracking(access.owner.role),
      role: access.owner.role,
      canWrite: canWriteLesionTracking(access.owner.role),
      online,
    };
    this.listeners.forEach((listener) => listener());
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.emit({ online });
    if (online && this.state.active && this.state.target !== undefined) {
      void this.refresh(false);
    }
  }

  setPrefilledAttachmentId(attachmentId?: string) {
    this.emit({ prefilledAttachmentId: attachmentId });
  }

  private opening = 0;

  async open(target?: LesionTrackingTarget) {
    const access = this.access;
    if (!access || !canViewLesionTracking(access.owner.role)) return;
    const gen = this.generation;
    const opening = ++this.opening;
    const hoSoManFilter = target?.hoSoManId;
    this.emit({
      target: target ?? { origin: 'home' },
      hoSoManFilter,
      ...(target?.attachmentId ? { prefilledAttachmentId: target.attachmentId } : {}),
      issue: undefined,
      issueCode: undefined,
      validationMessage: undefined,
      fieldErrors: [],
      notice: undefined,
    });

    await this.ensureCacheLoaded(access, gen);
    if (gen !== this.generation || this.access !== access || opening !== this.opening) return;

    this.applyFromCache(hoSoManFilter, target?.episodeId, target?.locationId);
    await this.refresh(false);
  }

  leave() {
    this.opening += 1;
    this.controller?.abort();
    this.controller = undefined;
    this.emit({ loading: false, busy: false });
  }

  stop() {
    this.generation += 1;
    this.controller?.abort();
    this.controller = undefined;
    this.access = undefined;
    this.cacheKey = undefined;
    this.cacheData = emptyLesionTrackingCache();
    this.cacheLoaded = false;
    this.state = initialSnapshot();
    this.listeners.forEach((listener) => listener());
  }

  tick() {
    if (!this.access || !this.cacheLoaded) return;
    const now = this.now();
    this.cacheData = pruneLesionTrackingCache(this.cacheData, now);
    if (!this.state.online) {
      this.applyFromCache(this.state.hoSoManFilter, this.state.selectedEpisodeId, this.state.selectedLocationId);
    }
  }

  private async ensureCacheLoaded(access: ProfileAccess, gen: number) {
    if (this.cacheLoaded || !this.cacheKey) return;
    try {
      const loaded = await this.cache.load(this.cacheKey, this.scopeString(access), this.now(access));
      if (gen !== this.generation || this.access !== access) return;
      this.cacheData = loaded;
      this.cacheLoaded = true;
    } catch {
      if (gen !== this.generation || this.access !== access) return;
      this.cacheData = emptyLesionTrackingCache();
      this.cacheLoaded = true;
    }
  }

  private async persistCache(access: ProfileAccess, gen: number) {
    if (!this.cacheKey || gen !== this.generation || this.access !== access) return;
    try {
      await this.cache.save(this.cacheKey, this.scopeString(access), this.cacheData);
    } catch {
      // Cache persistence error should not discard confirmed in-memory server data.
    }
  }

  private applyFromCache(hoSoManFilter?: string, preferredEpisodeId?: string, preferredLocationId?: string) {
    const epEntry = this.cacheData.episodes[episodeListKey(hoSoManFilter)];
    const episodes = epEntry ? [...epEntry.items] : [];
    const selectedEpisodeId = preferredEpisodeId && episodes.some((e) => e.episodeId === preferredEpisodeId)
      ? preferredEpisodeId
      : episodes[0]?.episodeId;

    const locEntry = selectedEpisodeId ? this.cacheData.locations[selectedEpisodeId] : undefined;
    const locations = locEntry ? [...locEntry.items] : [];
    const selectedLocationId = preferredLocationId && locations.some((l) => l.locationId === preferredLocationId)
      ? preferredLocationId
      : locations[0]?.locationId;

    const pKey = photoListKey(selectedLocationId, selectedEpisodeId);
    const photoEntry = this.cacheData.photos[pKey];
    const photos = photoEntry ? [...photoEntry.items] : [];

    const analyses: Record<string, LesionPhotoAnalysis> = {};
    for (const photo of photos) {
      const cached = this.cacheData.analyses[photo.photoId];
      if (cached) analyses[photo.photoId] = cached.analysis;
    }

    const fetchedAt = photoEntry?.fetchedAt ?? locEntry?.fetchedAt ?? epEntry?.fetchedAt;
    this.emit({
      episodes,
      selectedEpisodeId,
      locations,
      selectedLocationId,
      photos,
      comparison: groupPhotosForComparison(photos),
      analyses,
      fetchedAt,
    });
  }

  async refresh(force = true): Promise<void> {
    const access = this.access;
    if (!access || !canViewLesionTracking(access.owner.role)) return;
    const gen = this.generation;
    await this.ensureCacheLoaded(access, gen);
    if (gen !== this.generation || this.access !== access) return;

    const filter = this.state.hoSoManFilter;
    const epKey = episodeListKey(filter);
    const cachedEp = this.cacheData.episodes[epKey];
    const now = this.now(access);

    if (!this.state.online) {
      this.applyFromCache(filter, this.state.selectedEpisodeId, this.state.selectedLocationId);
      return;
    }
    if (!force && cachedEp && now - cachedEp.fetchedAt < lesionTrackingFreshness && this.state.episodes.length > 0) {
      return;
    }

    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.emit({ loading: true, issue: undefined, issueCode: undefined });

    try {
      const episodes = await this.repository.listEpisodes(access, filter, controller.signal);
      if (gen !== this.generation || this.access !== access) return;
      const fetchedAt = this.now(access);
      this.cacheData.episodes[epKey] = { items: episodes, fetchedAt };

      const preferredEpisodeId = this.state.selectedEpisodeId ?? this.state.target?.episodeId;
      const selectedEpisodeId = preferredEpisodeId && episodes.some((e) => e.episodeId === preferredEpisodeId)
        ? preferredEpisodeId
        : episodes[0]?.episodeId;

      let locations: LesionLocation[] = [];
      let selectedLocationId: string | undefined;
      let photos: LesionPhoto[] = [];

      if (selectedEpisodeId) {
        locations = await this.repository.listLocations(access, selectedEpisodeId, controller.signal);
        if (gen !== this.generation || this.access !== access) return;
        this.cacheData.locations[selectedEpisodeId] = { items: locations, fetchedAt: this.now(access) };

        const preferredLocationId = this.state.selectedLocationId ?? this.state.target?.locationId;
        selectedLocationId = preferredLocationId && locations.some((l) => l.locationId === preferredLocationId)
          ? preferredLocationId
          : locations[0]?.locationId;

        photos = await this.repository.listPhotos(
          access,
          selectedLocationId ? { locationId: selectedLocationId } : { episodeId: selectedEpisodeId },
          controller.signal,
        );
        if (gen !== this.generation || this.access !== access) return;
        this.cacheData.photos[photoListKey(selectedLocationId, selectedEpisodeId)] = {
          items: photos,
          fetchedAt: this.now(access),
        };
      }

      const analyses: Record<string, LesionPhotoAnalysis> = {};
      const analysisErrors: Record<string, LesionTrackingIssue> = {};
      for (const photo of this.sourceKind === 'mock' ? photos : []) {
        try {
          const analysis = await this.repository.getPhotoAnalysis(access, photo.photoId, controller.signal);
          if (gen !== this.generation || this.access !== access) return;
          analyses[photo.photoId] = analysis;
          this.cacheData.analyses[photo.photoId] = { analysis, fetchedAt: this.now(access) };
        } catch (err) {
          if (gen !== this.generation || this.access !== access) return;
          const mapped = issueFromError(err);
          if (mapped.issue === 'expired') {
            access.invalidate('expired');
            return;
          }
          // Never unlink or drop a photo if AI analysis is pending/unavailable/errors.
          analysisErrors[photo.photoId] = mapped.issue;
        }
      }

      await this.persistCache(access, gen);
      if (gen !== this.generation || this.access !== access) return;

      this.emit({
        loading: false,
        episodes,
        selectedEpisodeId,
        locations,
        selectedLocationId,
        photos,
        comparison: groupPhotosForComparison(photos),
        analyses,
        analysisErrors,
        fetchedAt: this.now(access),
        uncertain: false,
        issue: undefined,
        issueCode: undefined,
      });
    } catch (error) {
      if (gen !== this.generation || this.access !== access) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'scope') return;
      if (mapped.issue === 'expired') {
        access.invalidate('expired');
        return;
      }
      this.emit({
        loading: false,
        issue: mapped.issue,
        issueCode: mapped.code,
      });
    }
  }

  async reconcile(): Promise<void> {
    await this.refresh(true);
  }

  async selectEpisode(episodeId: string): Promise<void> {
    if (!this.access) return;
    this.emit({
      selectedEpisodeId: episodeId,
      selectedLocationId: undefined,
      issue: undefined,
      issueCode: undefined,
      validationMessage: undefined,
      fieldErrors: [],
    });
    if (!this.state.online) {
      this.applyFromCache(this.state.hoSoManFilter, episodeId, undefined);
      return;
    }
    await this.loadEpisodeChildren(episodeId);
  }

  async selectLocation(locationId?: string): Promise<void> {
    const episodeId = this.state.selectedEpisodeId;
    if (!this.access || !episodeId) return;
    this.emit({
      selectedLocationId: locationId,
      issue: undefined,
      issueCode: undefined,
      validationMessage: undefined,
      fieldErrors: [],
    });
    if (!this.state.online) {
      this.applyFromCache(this.state.hoSoManFilter, episodeId, locationId);
      return;
    }
    await this.loadPhotosForSelection(locationId, episodeId);
  }

  private async loadEpisodeChildren(episodeId: string) {
    const access = this.access;
    if (!access) return;
    const gen = this.generation;
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.emit({ loading: true, issue: undefined, issueCode: undefined });
    try {
      const locations = await this.repository.listLocations(access, episodeId, controller.signal);
      if (gen !== this.generation || this.access !== access) return;
      this.cacheData.locations[episodeId] = { items: locations, fetchedAt: this.now(access) };
      const selectedLocationId = locations[0]?.locationId;
      const photos = await this.repository.listPhotos(
        access,
        selectedLocationId ? { locationId: selectedLocationId } : { episodeId },
        controller.signal,
      );
      if (gen !== this.generation || this.access !== access) return;
      this.cacheData.photos[photoListKey(selectedLocationId, episodeId)] = {
        items: photos,
        fetchedAt: this.now(access),
      };
      const analyses: Record<string, LesionPhotoAnalysis> = {};
      const analysisErrors: Record<string, LesionTrackingIssue> = {};
      for (const photo of this.sourceKind === 'mock' ? photos : []) {
        try {
          const analysis = await this.repository.getPhotoAnalysis(access, photo.photoId, controller.signal);
          if (gen !== this.generation || this.access !== access) return;
          analyses[photo.photoId] = analysis;
          this.cacheData.analyses[photo.photoId] = { analysis, fetchedAt: this.now(access) };
        } catch (err) {
          if (gen !== this.generation || this.access !== access) return;
          analysisErrors[photo.photoId] = issueFromError(err).issue;
        }
      }
      await this.persistCache(access, gen);
      if (gen !== this.generation || this.access !== access) return;
      this.emit({
        loading: false,
        locations,
        selectedLocationId,
        photos,
        comparison: groupPhotosForComparison(photos),
        analyses,
        analysisErrors,
        fetchedAt: this.now(access),
      });
    } catch (error) {
      if (gen !== this.generation || this.access !== access) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'scope') return;
      if (mapped.issue === 'expired') { access.invalidate('expired'); return; }
      this.emit({ loading: false, issue: mapped.issue, issueCode: mapped.code });
    }
  }

  private async loadPhotosForSelection(locationId: string | undefined, episodeId: string) {
    const access = this.access;
    if (!access) return;
    const gen = this.generation;
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.emit({ loading: true, issue: undefined, issueCode: undefined });
    try {
      const photos = await this.repository.listPhotos(
        access,
        locationId ? { locationId } : { episodeId },
        controller.signal,
      );
      if (gen !== this.generation || this.access !== access) return;
      this.cacheData.photos[photoListKey(locationId, episodeId)] = {
        items: photos,
        fetchedAt: this.now(access),
      };
      const analyses: Record<string, LesionPhotoAnalysis> = {};
      const analysisErrors: Record<string, LesionTrackingIssue> = {};
      for (const photo of this.sourceKind === 'mock' ? photos : []) {
        try {
          const analysis = await this.repository.getPhotoAnalysis(access, photo.photoId, controller.signal);
          if (gen !== this.generation || this.access !== access) return;
          analyses[photo.photoId] = analysis;
          this.cacheData.analyses[photo.photoId] = { analysis, fetchedAt: this.now(access) };
        } catch (err) {
          if (gen !== this.generation || this.access !== access) return;
          analysisErrors[photo.photoId] = issueFromError(err).issue;
        }
      }
      await this.persistCache(access, gen);
      if (gen !== this.generation || this.access !== access) return;
      this.emit({
        loading: false,
        photos,
        comparison: groupPhotosForComparison(photos),
        analyses,
        analysisErrors,
        fetchedAt: this.now(access),
      });
    } catch (error) {
      if (gen !== this.generation || this.access !== access) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'scope') return;
      if (mapped.issue === 'expired') { access.invalidate('expired'); return; }
      this.emit({ loading: false, issue: mapped.issue, issueCode: mapped.code });
    }
  }

  async createEpisode(input: CreateEpisodeInput): Promise<LesionEpisode | undefined> {
    if (this.state.busy) return undefined;
    const check = validateCreateEpisodeInput(input);
    if (!check.ok) {
      this.emit({ validationMessage: check.message, fieldErrors: check.fields, issue: 'validation' });
      return undefined;
    }
    return this.runMutation('create-episode', async (access, signal) => {
      const created = await this.repository.createEpisode(access, input, signal);
      this.emit({ selectedEpisodeId: created.episodeId, selectedLocationId: undefined, notice: `Đã tạo đợt #${created.episodeId}.` });
      await this.refresh(true);
      return created;
    });
  }

  async updateEpisode(id: string, input: UpdateEpisodeInput): Promise<LesionEpisode | undefined> {
    if (this.state.busy) return undefined;
    const check = validateUpdateEpisodeInput(input);
    if (!check.ok) {
      this.emit({ validationMessage: check.message, fieldErrors: check.fields, issue: 'validation' });
      return undefined;
    }
    return this.runMutation('update-episode', async (access, signal) => {
      const updated = await this.repository.updateEpisode(access, id, input, signal);
      this.emit({ notice: `Đã cập nhật đợt #${updated.episodeId}.` });
      await this.refresh(true);
      return updated;
    });
  }

  async deleteEpisode(id: string): Promise<boolean> {
    if (this.state.busy) return false;
    const ok = await this.runMutation('delete-episode', async (access, signal) => {
      await this.repository.deleteEpisode(access, id, signal);
      this.emit({
        selectedEpisodeId: this.state.selectedEpisodeId === id ? undefined : this.state.selectedEpisodeId,
        selectedLocationId: undefined,
        notice: `Đã xóa đợt #${id}.`,
      });
      await this.refresh(true);
      return true;
    });
    return Boolean(ok);
  }

  async createLocation(input: CreateLocationInput): Promise<LesionLocation | undefined> {
    if (this.state.busy) return undefined;
    const check = validateCreateLocationInput(input);
    if (!check.ok) {
      this.emit({ validationMessage: check.message, fieldErrors: check.fields, issue: 'validation' });
      return undefined;
    }
    return this.runMutation('create-location', async (access, signal) => {
      const created = await this.repository.createLocation(access, input, signal);
      this.emit({ selectedLocationId: created.locationId, notice: `Đã thêm vị trí #${created.locationId}.` });
      await this.refresh(true);
      return created;
    });
  }

  async updateLocation(id: string, input: UpdateLocationInput): Promise<LesionLocation | undefined> {
    if (this.state.busy) return undefined;
    const check = validateUpdateLocationInput(input);
    if (!check.ok) {
      this.emit({ validationMessage: check.message, fieldErrors: check.fields, issue: 'validation' });
      return undefined;
    }
    return this.runMutation('update-location', async (access, signal) => {
      const updated = await this.repository.updateLocation(access, id, input, signal);
      this.emit({ notice: `Đã cập nhật vị trí #${updated.locationId}.` });
      await this.refresh(true);
      return updated;
    });
  }

  async deleteLocation(id: string): Promise<boolean> {
    if (this.state.busy) return false;
    const ok = await this.runMutation('delete-location', async (access, signal) => {
      await this.repository.deleteLocation(access, id, signal);
      this.emit({
        selectedLocationId: this.state.selectedLocationId === id ? undefined : this.state.selectedLocationId,
        notice: `Đã xóa vị trí #${id}.`,
      });
      await this.refresh(true);
      return true;
    });
    return Boolean(ok);
  }

  async createPhoto(input: CreatePhotoInput): Promise<LesionPhoto | undefined> {
    if (this.state.busy) return undefined;
    const check = validateCreatePhotoInput(input);
    if (!check.ok) {
      this.emit({ validationMessage: check.message, fieldErrors: check.fields, issue: 'validation' });
      return undefined;
    }
    return this.runMutation('create-photo', async (access, signal) => {
      const created = await this.repository.createPhoto(access, input, signal);
      this.emit({
        prefilledAttachmentId: undefined,
        notice: `Đã gắn ảnh #${created.photoId} (tệp #${created.attachmentId}).`,
      });
      await this.refresh(true);
      return created;
    });
  }

  async updatePhoto(id: string, input: UpdatePhotoInput): Promise<LesionPhoto | undefined> {
    if (this.state.busy) return undefined;
    const check = validateUpdatePhotoInput(input);
    if (!check.ok) {
      this.emit({ validationMessage: check.message, fieldErrors: check.fields, issue: 'validation' });
      return undefined;
    }
    return this.runMutation('update-photo', async (access, signal) => {
      const updated = await this.repository.updatePhoto(access, id, input, signal);
      this.emit({ notice: `Đã cập nhật ảnh #${updated.photoId}.` });
      await this.refresh(true);
      return updated;
    });
  }

  async deletePhoto(id: string): Promise<boolean> {
    if (this.state.busy) return false;
    const ok = await this.runMutation('delete-photo', async (access, signal) => {
      await this.repository.deletePhoto(access, id, signal);
      this.emit({ notice: `Đã xóa bản ghi ảnh #${id} (tệp gốc F19 được giữ nguyên).` });
      await this.refresh(true);
      return true;
    });
    return Boolean(ok);
  }

  async refreshAnalysis(photoId: string): Promise<LesionPhotoAnalysis | undefined> {
    const access = this.access;
    if (!access || !canViewLesionTracking(access.owner.role) || this.state.busy) return undefined;
    if (!this.state.online) {
      this.emit({ issue: 'offline', issueCode: undefined });
      return undefined;
    }
    const gen = this.generation;
    const controller = new AbortController();
    this.emit({ busy: 'analysis', issue: undefined, issueCode: undefined });
    try {
      const analysis = await this.repository.getPhotoAnalysis(access, photoId, controller.signal);
      if (gen !== this.generation || this.access !== access) return undefined;
      this.cacheData.analyses[photoId] = { analysis, fetchedAt: this.now(access) };
      await this.persistCache(access, gen);
      if (gen !== this.generation || this.access !== access) return undefined;
      const nextErrors = { ...this.state.analysisErrors };
      delete nextErrors[photoId];
      this.emit({
        busy: false,
        analyses: { ...this.state.analyses, [photoId]: analysis },
        analysisErrors: nextErrors,
        notice: analysis.status === 'completed'
          ? `AI ảnh #${photoId}: hoàn tất (${analysis.soLuongNotSan ?? 0} nốt sẩn).`
          : `AI ảnh #${photoId}: chưa có kết quả (${analysis.status ?? 'null'}) — ảnh vẫn được giữ nguyên.`,
      });
      return analysis;
    } catch (error) {
      if (gen !== this.generation || this.access !== access) return undefined;
      const mapped = issueFromError(error);
      if (mapped.issue === 'expired') { access.invalidate('expired'); return undefined; }
      // Keep the photo linked; record only the analysis error for this photoId.
      this.emit({
        busy: false,
        analysisErrors: { ...this.state.analysisErrors, [photoId]: mapped.issue },
        notice: `Chưa lấy được kết quả AI cho ảnh #${photoId} — ảnh vẫn được giữ nguyên.`,
      });
      return undefined;
    }
  }

  private async runMutation<T>(
    busy: Exclude<LesionTrackingBusy, false>,
    task: (access: ProfileAccess, signal: AbortSignal) => Promise<T>,
  ): Promise<T | undefined> {
    const access = this.access;
    if (!access || !canViewLesionTracking(access.owner.role)) return undefined;
    if (!this.state.online) {
      this.emit({ issue: 'offline', issueCode: undefined, validationMessage: undefined, fieldErrors: [] });
      return undefined;
    }
    const gen = this.generation;
    const controller = new AbortController();
    this.emit({
      busy,
      issue: undefined,
      issueCode: undefined,
      validationMessage: undefined,
      fieldErrors: [],
      notice: undefined,
    });
    try {
      const result = await task(access, controller.signal);
      if (gen !== this.generation || this.access !== access) return undefined;
      this.emit({ busy: false, uncertain: false });
      return result;
    } catch (error) {
      if (gen !== this.generation || this.access !== access) return undefined;
      const mapped = issueFromError(error);
      if (mapped.issue === 'scope') return undefined;
      if (mapped.issue === 'expired') {
        access.invalidate('expired');
        return undefined;
      }
      if (mapped.issue === 'offline-after') {
        this.emit({ busy: false, uncertain: true, issue: 'offline-after', issueCode: mapped.code });
        return undefined;
      }
      this.emit({ busy: false, issue: mapped.issue, issueCode: mapped.code });
      return undefined;
    }
  }
}
