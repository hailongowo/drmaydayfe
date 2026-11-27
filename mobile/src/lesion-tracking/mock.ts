import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import {
  canViewLesionTracking,
  canWriteLesionTracking,
  isDurationUnit,
  isForbiddenF19Angle,
  isOtherOnsetContext,
  isProgressionMilestone,
  isValidNrs,
  isValidWhealCount,
  LESION_VALIDATION_MESSAGE,
  LesionTrackingError,
  validIsoTimestamp,
  validPositiveId,
} from './contracts.ts';
import type {
  LesionActorScope,
  LesionAttachmentLookup,
  LesionScopeVerifier,
  LesionTrackingOperation,
  LesionTrackingSource,
} from './contracts.ts';
import {
  initialLesionAnalyses,
  initialLesionEpisodes,
  initialLesionLocations,
  initialLesionPhotos,
} from './fixtures.ts';
import type {
  StoredLesionAnalysis,
  StoredLesionEpisode,
  StoredLesionLocation,
  StoredLesionPhoto,
} from './fixtures.ts';

const ok = (data: unknown = {}): Reply => ({
  status: 200,
  body: { code: '1000', message: 'Thành công', data },
});
const created = (data: unknown): Reply => ({
  status: 201,
  body: { code: '1001', message: 'Tạo thành công', data },
});
const fail = (status: number, code: string, message: string): Reply => ({
  status,
  body: { code, message },
});

const scenarioFailures: Record<string, Reply> = {
  'bad-request': fail(400, '2003', LESION_VALIDATION_MESSAGE),
  unauthorized: fail(401, '3002', 'Phiên hết hạn'),
  forbidden: fail(403, '3106', 'Không có quyền'),
  'not-found': fail(404, '2006', 'Không tìm thấy tài nguyên'),
  'server-error': fail(500, '9999', 'Lỗi hệ thống nội bộ'),
  malformed: { status: 200, body: { code: '1000', message: 'Thành công', data: 'bad-payload' } },
};

function defaultWait(signal: AbortSignal, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new LesionTrackingError('scope')); return; }
    const stop = () => { clearTimeout(timer); reject(new LesionTrackingError('scope')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function toWireEpisode(item: StoredLesionEpisode) {
  return {
    episode_id: item.episode_id,
    patient_id: item.patient_id,
    ho_so_man_id: item.ho_so_man_id,
    ten_dot_ton_thuong_da: item.ten_dot_ton_thuong_da,
    thoi_diem_xuat_hien: item.thoi_diem_xuat_hien,
    hoan_canh_xuat_hien: item.hoan_canh_xuat_hien,
    hoan_canh_xuat_hien_khac: item.hoan_canh_xuat_hien_khac,
    ten_thuoc_dung_gan_thoi_diem_xuat_hien: item.ten_thuoc_dung_gan_thoi_diem_xuat_hien,
    thoi_gian_dung_thuoc_truoc_khi_xuat_hien: item.thoi_gian_dung_thuoc_truoc_khi_xuat_hien,
    don_vi_thoi_gian: item.don_vi_thoi_gian,
    chi_tiet_dot_ton_thuong: item.chi_tiet_dot_ton_thuong,
    thoi_diem_tao: item.thoi_diem_tao,
  };
}

function toWireLocation(item: StoredLesionLocation) {
  return {
    location_id: item.location_id,
    episode_id: item.episode_id,
    vi_tri_co_the: item.vi_tri_co_the,
    thoi_diem_xuat_hien: item.thoi_diem_xuat_hien,
    ten_thuoc_lien_quan: item.ten_thuoc_lien_quan,
    thoi_gian_dung_thuoc_truoc_khi_xuat_hien: item.thoi_gian_dung_thuoc_truoc_khi_xuat_hien,
    hoan_canh_xuat_hien: item.hoan_canh_xuat_hien,
    hoan_canh_xuat_hien_khac: item.hoan_canh_xuat_hien_khac,
    don_vi_thoi_gian: item.don_vi_thoi_gian,
    thoi_diem_tao: item.thoi_diem_tao,
  };
}

function toWirePhoto(item: StoredLesionPhoto, includeAttachment: boolean) {
  return {
    photo_id: item.photo_id,
    attachment_id: item.attachment_id,
    episode_id: item.episode_id,
    location_id: item.location_id,
    thoi_diem_chup: item.thoi_diem_chup,
    moc_tien_trien: item.moc_tien_trien,
    diem_ngua_nrs: item.diem_ngua_nrs,
    diem_dau_nrs: item.diem_dau_nrs,
    diem_bong_rat_nrs: item.diem_bong_rat_nrs,
    so_luong_not_san: item.so_luong_not_san,
    chi_so_auas_cuc_bo: item.chi_so_auas_cuc_bo,
    url_anh: item.url_anh,
    thoi_diem_tao: item.thoi_diem_tao,
    ...(includeAttachment
      ? { attachment: { attachment_id: item.attachment_id, duong_dan_url: item.duong_dan_url } }
      : {}),
  };
}

export class MockLesionTrackingSource implements LesionTrackingSource {
  private readonly episodes = new Map<string, StoredLesionEpisode>();
  private readonly locations = new Map<string, StoredLesionLocation>();
  private readonly photos = new Map<string, StoredLesionPhoto>();
  private readonly analyses = new Map<string, StoredLesionAnalysis>();
  private readonly verifier: LesionScopeVerifier;
  private readonly lookupAttachment: LesionAttachmentLookup;
  private scenario: string;
  private readonly wait: (signal: AbortSignal, ms: number) => Promise<void>;
  private readonly now: () => number;
  private nextEpisodeId = 25;
  private nextLocationId = 35;
  private nextPhotoId = 10;

  constructor(
    verifier: LesionScopeVerifier,
    lookupAttachment: LesionAttachmentLookup,
    scenario = 'happy',
    wait = defaultWait,
    now = Date.now,
  ) {
    this.verifier = verifier;
    this.lookupAttachment = lookupAttachment;
    this.scenario = scenario;
    this.wait = wait;
    this.now = now;
    for (const ep of initialLesionEpisodes()) this.episodes.set(ep.episode_id, { ...ep });
    for (const loc of initialLesionLocations()) this.locations.set(loc.location_id, { ...loc });
    for (const ph of initialLesionPhotos()) this.photos.set(ph.photo_id, { ...ph });
    for (const an of initialLesionAnalyses()) this.analyses.set(an.photo_id, { ...an });
  }

  setScenario(scenario: string) {
    this.scenario = scenario;
  }

  setAnalysis(photoId: string, analysis: StoredLesionAnalysis) {
    this.analyses.set(photoId, { ...analysis });
  }

  async request(access: ProfileAccess, operation: LesionTrackingOperation, signal: AbortSignal): Promise<Reply> {
    if (!canViewLesionTracking(access.owner.role)) {
      return fail(403, '3106', 'Không có quyền');
    }
    if (this.scenario === 'offline-before') {
      throw new LesionTrackingError('offline');
    }

    await this.wait(signal, this.scenario === 'slow' ? 2_000 : 250);
    if (signal.aborted) throw new LesionTrackingError('scope');

    const isMutation =
      operation.kind === 'createEpisode' ||
      operation.kind === 'updateEpisode' ||
      operation.kind === 'deleteEpisode' ||
      operation.kind === 'createLocation' ||
      operation.kind === 'updateLocation' ||
      operation.kind === 'deleteLocation' ||
      operation.kind === 'createPhoto' ||
      operation.kind === 'updatePhoto' ||
      operation.kind === 'deletePhoto';

    if (Object.hasOwn(scenarioFailures, this.scenario)) {
      return scenarioFailures[this.scenario];
    }

    if (this.scenario === 'empty' &&
        (operation.kind === 'listEpisodes' || operation.kind === 'listLocations' || operation.kind === 'listPhotos')) {
      return ok([]);
    }

    let actor: LesionActorScope;
    try {
      actor = await this.verifier.resolveActor(access, signal);
    } catch (error) {
      return this.errorToReply(error);
    }

    let reply: Reply;
    switch (operation.kind) {
      case 'createEpisode':
        reply = await this.handleCreateEpisode(access, actor, operation.input, signal);
        break;
      case 'listEpisodes':
        reply = await this.handleListEpisodes(access, actor, operation.hoSoManId, signal);
        break;
      case 'getEpisode':
        reply = this.handleGetEpisode(actor, operation.id);
        break;
      case 'updateEpisode':
        reply = this.handleUpdateEpisode(actor, operation.id, operation.input);
        break;
      case 'deleteEpisode':
        reply = this.handleDeleteEpisode(actor, operation.id);
        break;
      case 'createLocation':
        reply = this.handleCreateLocation(actor, operation.input);
        break;
      case 'listLocations':
        reply = this.handleListLocations(actor, operation.episodeId);
        break;
      case 'updateLocation':
        reply = this.handleUpdateLocation(actor, operation.id, operation.input);
        break;
      case 'deleteLocation':
        reply = this.handleDeleteLocation(actor, operation.id);
        break;
      case 'createPhoto':
        reply = this.handleCreatePhoto(actor, operation.input);
        break;
      case 'listPhotos':
        reply = this.handleListPhotos(actor, operation.locationId, operation.episodeId);
        break;
      case 'updatePhoto':
        reply = this.handleUpdatePhoto(actor, operation.id, operation.input);
        break;
      case 'deletePhoto':
        reply = this.handleDeletePhoto(actor, operation.id);
        break;
      case 'getPhotoAnalysis':
        reply = this.handleGetPhotoAnalysis(actor, operation.id);
        break;
    }

    if (isMutation && this.scenario === 'offline-after' && reply.status >= 200 && reply.status < 300) {
      throw new LesionTrackingError('offline-after');
    }
    return reply;
  }

  private errorToReply(error: unknown): Reply {
    if (error instanceof LesionTrackingError) {
      if (error.issue === 'forbidden') return fail(403, error.code ?? '3106', 'Không có quyền');
      if (error.issue === 'record-not-found') return fail(404, error.code ?? '4001', 'Không tìm thấy hồ sơ bệnh án');
      if (error.issue === 'record-not-chronic') return fail(400, error.code ?? '2003', 'Hồ sơ không phải loại MAN');
      if (error.issue === 'expired') return fail(401, error.code ?? '3002', 'Phiên hết hạn');
      if (error.issue === 'offline' || error.issue === 'scope') throw error;
    }
    return fail(500, '9999', 'Lỗi hệ thống nội bộ');
  }

  private canReadEpisode(actor: LesionActorScope, episode: StoredLesionEpisode): boolean {
    if (actor.role === 'admin') return true;
    if (actor.role === 'benh_nhan') return actor.personId !== undefined && episode.patient_id === actor.personId;
    if (actor.role === 'bac_si') {
      if (episode.ho_so_man_id && actor.assignedRecordIds.includes(episode.ho_so_man_id)) return true;
      return actor.assignedPatientIds.includes(episode.patient_id);
    }
    return false;
  }

  private canWriteEpisode(actor: LesionActorScope, episode: StoredLesionEpisode): boolean {
    return canWriteLesionTracking(actor.role) && actor.personId !== undefined && episode.patient_id === actor.personId;
  }

  private async handleCreateEpisode(
    access: ProfileAccess,
    actor: LesionActorScope,
    input: Extract<LesionTrackingOperation, { kind: 'createEpisode' }>['input'],
    signal: AbortSignal,
  ): Promise<Reply> {
    if (!canWriteLesionTracking(actor.role) || !actor.personId) {
      return fail(403, '3106', 'Chỉ bệnh nhân mới có quyền tạo đợt tổn thương');
    }
    const name = input.tenDotTonThuongDa?.trim() ?? '';
    if (!name) return fail(400, '7004', 'Lesion name cannot be empty');
    if (isOtherOnsetContext(input.hoanCanhXuatHien) && !(input.hoanCanhXuatHienKhac?.trim())) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }
    if (input.donViThoiGian !== undefined && !isDurationUnit(input.donViThoiGian)) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }
    if (input.thoiDiemXuatHien !== undefined && input.thoiDiemXuatHien.trim() !== '' && !validIsoTimestamp(input.thoiDiemXuatHien)) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }

    let hoSoManId: string | null = null;
    if (input.hoSoManId && input.hoSoManId.trim() !== '') {
      if (!validPositiveId(input.hoSoManId.trim())) {
        return fail(400, '2003', LESION_VALIDATION_MESSAGE);
      }
      try {
        const record = await this.verifier.verifyRecord(access, input.hoSoManId.trim(), signal);
        if (record.loaiBenhAn !== 'MAN') {
          return fail(400, '2003', 'Hồ sơ không phải loại MAN');
        }
        hoSoManId = record.recordId;
      } catch (error) {
        return this.errorToReply(error);
      }
    }

    const nowIso = new Date(this.now()).toISOString();
    const id = String(++this.nextEpisodeId);
    const context = input.hoanCanhXuatHien?.trim() || null;
    const episode: StoredLesionEpisode = {
      episode_id: id,
      patient_id: actor.personId,
      ho_so_man_id: hoSoManId,
      ten_dot_ton_thuong_da: name,
      thoi_diem_xuat_hien: input.thoiDiemXuatHien?.trim() || null,
      hoan_canh_xuat_hien: context,
      hoan_canh_xuat_hien_khac: isOtherOnsetContext(context) ? (input.hoanCanhXuatHienKhac?.trim() || null) : null,
      ten_thuoc_dung_gan_thoi_diem_xuat_hien: input.tenThuocDungGanThoiDiemXuatHien?.trim() || null,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: input.thoiGianDungThuocTruocKhiXuatHien?.trim() || null,
      don_vi_thoi_gian: input.donViThoiGian ?? null,
      chi_tiet_dot_ton_thuong: input.chiTietDotTonThuong?.trim() || null,
      thoi_diem_tao: nowIso,
    };
    this.episodes.set(id, episode);
    return created(toWireEpisode(episode));
  }

  private async handleListEpisodes(
    access: ProfileAccess,
    actor: LesionActorScope,
    hoSoManId: string | undefined,
    signal: AbortSignal,
  ): Promise<Reply> {
    if (hoSoManId !== undefined && hoSoManId.trim() !== '') {
      if (!validPositiveId(hoSoManId.trim())) {
        return fail(400, '2003', LESION_VALIDATION_MESSAGE);
      }
      try {
        await this.verifier.verifyRecord(access, hoSoManId.trim(), signal);
      } catch (error) {
        return this.errorToReply(error);
      }
    }
    const rows = [...this.episodes.values()]
      .filter((ep) => this.canReadEpisode(actor, ep))
      .filter((ep) => !hoSoManId || ep.ho_so_man_id === hoSoManId.trim())
      .map(toWireEpisode);
    return ok(rows);
  }

  private handleGetEpisode(actor: LesionActorScope, id: string): Reply {
    if (!validPositiveId(id)) return fail(404, '7001', 'Lesion episode not found');
    const ep = this.episodes.get(id);
    if (!ep) return fail(404, '7001', 'Lesion episode not found');
    if (!this.canReadEpisode(actor, ep)) return fail(403, '3106', 'Cannot access another user data');
    return ok(toWireEpisode(ep));
  }

  private handleUpdateEpisode(
    actor: LesionActorScope,
    id: string,
    input: Extract<LesionTrackingOperation, { kind: 'updateEpisode' }>['input'],
  ): Reply {
    if (!validPositiveId(id)) return fail(404, '7001', 'Lesion episode not found');
    const existing = this.episodes.get(id);
    if (!existing) return fail(404, '7001', 'Lesion episode not found');
    if (!this.canWriteEpisode(actor, existing)) return fail(403, '3106', 'Cannot access another user data');

    if (input.tenDotTonThuongDa !== undefined && !input.tenDotTonThuongDa.trim()) {
      return fail(400, '7004', 'Lesion name cannot be empty');
    }
    const nextContext = input.hoanCanhXuatHien !== undefined
      ? (input.hoanCanhXuatHien?.trim() || null)
      : existing.hoan_canh_xuat_hien;
    const nextContextOther = input.hoanCanhXuatHienKhac !== undefined
      ? (input.hoanCanhXuatHienKhac?.trim() || null)
      : existing.hoan_canh_xuat_hien_khac;
    if (isOtherOnsetContext(nextContext) && !nextContextOther) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }
    if (input.donViThoiGian !== undefined && input.donViThoiGian !== null && !isDurationUnit(input.donViThoiGian)) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }

    const updated: StoredLesionEpisode = {
      ...existing,
      ten_dot_ton_thuong_da: input.tenDotTonThuongDa !== undefined
        ? input.tenDotTonThuongDa.trim()
        : existing.ten_dot_ton_thuong_da,
      thoi_diem_xuat_hien: input.thoiDiemXuatHien !== undefined
        ? (input.thoiDiemXuatHien?.trim() || null)
        : existing.thoi_diem_xuat_hien,
      hoan_canh_xuat_hien: nextContext,
      hoan_canh_xuat_hien_khac: isOtherOnsetContext(nextContext) ? nextContextOther : null,
      ten_thuoc_dung_gan_thoi_diem_xuat_hien: input.tenThuocDungGanThoiDiemXuatHien !== undefined
        ? (input.tenThuocDungGanThoiDiemXuatHien?.trim() || null)
        : existing.ten_thuoc_dung_gan_thoi_diem_xuat_hien,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: input.thoiGianDungThuocTruocKhiXuatHien !== undefined
        ? (input.thoiGianDungThuocTruocKhiXuatHien?.trim() || null)
        : existing.thoi_gian_dung_thuoc_truoc_khi_xuat_hien,
      don_vi_thoi_gian: input.donViThoiGian !== undefined ? input.donViThoiGian : existing.don_vi_thoi_gian,
      chi_tiet_dot_ton_thuong: input.chiTietDotTonThuong !== undefined
        ? (input.chiTietDotTonThuong?.trim() || null)
        : existing.chi_tiet_dot_ton_thuong,
    };
    this.episodes.set(id, updated);
    return ok(toWireEpisode(updated));
  }

  private handleDeleteEpisode(actor: LesionActorScope, id: string): Reply {
    if (!validPositiveId(id)) return fail(404, '7001', 'Lesion episode not found');
    const existing = this.episodes.get(id);
    if (!existing) return fail(404, '7001', 'Lesion episode not found');
    if (!this.canWriteEpisode(actor, existing)) return fail(403, '3106', 'Cannot access another user data');

    const hasLocations = [...this.locations.values()].some((loc) => loc.episode_id === id);
    const hasPhotos = [...this.photos.values()].some((ph) => ph.episode_id === id);
    if (hasLocations || hasPhotos) {
      return fail(409, '7009', 'Episode has child locations/photos (cannot delete)');
    }
    this.episodes.delete(id);
    return ok({});
  }

  private handleCreateLocation(
    actor: LesionActorScope,
    input: Extract<LesionTrackingOperation, { kind: 'createLocation' }>['input'],
  ): Reply {
    if (!validPositiveId(input.episodeId)) return fail(404, '7001', 'Lesion episode not found');
    const episode = this.episodes.get(input.episodeId);
    if (!episode) return fail(404, '7001', 'Lesion episode not found');
    if (!this.canWriteEpisode(actor, episode)) return fail(403, '3106', 'Cannot access another user data');

    const bodyPart = input.viTriCoThe?.trim() ?? '';
    if (!bodyPart) return fail(400, '7005', 'Body part cannot be empty');
    if (isOtherOnsetContext(input.hoanCanhXuatHien) && !(input.hoanCanhXuatHienKhac?.trim())) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }

    const id = String(++this.nextLocationId);
    const context = input.hoanCanhXuatHien?.trim() || null;
    const loc: StoredLesionLocation = {
      location_id: id,
      episode_id: episode.episode_id,
      vi_tri_co_the: bodyPart,
      thoi_diem_xuat_hien: input.thoiDiemXuatHien?.trim() || null,
      ten_thuoc_lien_quan: input.tenThuocLienQuan?.trim() || null,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: input.thoiGianDungThuocTruocKhiXuatHien?.trim() || null,
      hoan_canh_xuat_hien: context,
      hoan_canh_xuat_hien_khac: isOtherOnsetContext(context) ? (input.hoanCanhXuatHienKhac?.trim() || null) : null,
      don_vi_thoi_gian: input.donViThoiGian ?? null,
      thoi_diem_tao: new Date(this.now()).toISOString(),
    };
    this.locations.set(id, loc);
    return created(toWireLocation(loc));
  }

  private handleListLocations(actor: LesionActorScope, episodeId: string): Reply {
    if (!episodeId || !episodeId.trim()) return fail(400, '2001', 'Missing required parameter (episode_id)');
    if (!validPositiveId(episodeId)) return fail(404, '7001', 'Lesion episode not found');
    const episode = this.episodes.get(episodeId);
    if (!episode) return fail(404, '7001', 'Lesion episode not found');
    if (!this.canReadEpisode(actor, episode)) return fail(403, '3106', 'Cannot access another user data');
    const rows = [...this.locations.values()]
      .filter((loc) => loc.episode_id === episodeId)
      .map(toWireLocation);
    return ok(rows);
  }

  private handleUpdateLocation(
    actor: LesionActorScope,
    id: string,
    input: Extract<LesionTrackingOperation, { kind: 'updateLocation' }>['input'],
  ): Reply {
    if (!validPositiveId(id)) return fail(404, '7002', 'Lesion location not found');
    const existing = this.locations.get(id);
    if (!existing) return fail(404, '7002', 'Lesion location not found');
    const episode = this.episodes.get(existing.episode_id);
    if (!episode || !this.canWriteEpisode(actor, episode)) return fail(403, '3106', 'Cannot access another user data');

    if (input.viTriCoThe !== undefined && !input.viTriCoThe.trim()) {
      return fail(400, '7005', 'Body part cannot be empty');
    }
    const nextContext = input.hoanCanhXuatHien !== undefined
      ? (input.hoanCanhXuatHien?.trim() || null)
      : existing.hoan_canh_xuat_hien;
    const nextContextOther = input.hoanCanhXuatHienKhac !== undefined
      ? (input.hoanCanhXuatHienKhac?.trim() || null)
      : existing.hoan_canh_xuat_hien_khac;
    if (isOtherOnsetContext(nextContext) && !nextContextOther) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }

    const updated: StoredLesionLocation = {
      ...existing,
      vi_tri_co_the: input.viTriCoThe !== undefined ? input.viTriCoThe.trim() : existing.vi_tri_co_the,
      thoi_diem_xuat_hien: input.thoiDiemXuatHien !== undefined
        ? (input.thoiDiemXuatHien?.trim() || null)
        : existing.thoi_diem_xuat_hien,
      ten_thuoc_lien_quan: input.tenThuocLienQuan !== undefined
        ? (input.tenThuocLienQuan?.trim() || null)
        : existing.ten_thuoc_lien_quan,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: input.thoiGianDungThuocTruocKhiXuatHien !== undefined
        ? (input.thoiGianDungThuocTruocKhiXuatHien?.trim() || null)
        : existing.thoi_gian_dung_thuoc_truoc_khi_xuat_hien,
      hoan_canh_xuat_hien: nextContext,
      hoan_canh_xuat_hien_khac: isOtherOnsetContext(nextContext) ? nextContextOther : null,
      don_vi_thoi_gian: input.donViThoiGian !== undefined ? input.donViThoiGian : existing.don_vi_thoi_gian,
    };
    this.locations.set(id, updated);
    return ok(toWireLocation(updated));
  }

  private handleDeleteLocation(actor: LesionActorScope, id: string): Reply {
    if (!validPositiveId(id)) return fail(404, '7002', 'Lesion location not found');
    const existing = this.locations.get(id);
    if (!existing) return fail(404, '7002', 'Lesion location not found');
    const episode = this.episodes.get(existing.episode_id);
    if (!episode || !this.canWriteEpisode(actor, episode)) return fail(403, '3106', 'Cannot access another user data');

    const hasPhotos = [...this.photos.values()].some((ph) => ph.location_id === id);
    if (hasPhotos) {
      return fail(409, '7009', 'Location has child photos (cannot delete)');
    }
    this.locations.delete(id);
    return ok({});
  }

  private handleCreatePhoto(
    actor: LesionActorScope,
    input: Extract<LesionTrackingOperation, { kind: 'createPhoto' }>['input'],
  ): Reply {
    if (!canWriteLesionTracking(actor.role) || !actor.personId) {
      return fail(403, '3106', 'Cannot access another user data');
    }
    if (!input.attachmentId?.trim() || !input.thoiDiemChup?.trim()) {
      return fail(400, '2001', 'Missing required parameter (attachment_id / thoi_diem_chup)');
    }
    if (!validIsoTimestamp(input.thoiDiemChup)) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }
    if (!input.episodeId && !input.locationId) {
      return fail(400, '7008', 'Photo must link to an episode or a location');
    }
    if (input.mocTienTrien !== undefined && (!isProgressionMilestone(input.mocTienTrien) || isForbiddenF19Angle(input.mocTienTrien))) {
      return fail(400, '7006', 'Invalid milestone value');
    }
    for (const score of [input.diemNguaNrs, input.diemDauNrs, input.diemBongRatNrs]) {
      if (score !== undefined && score !== null && !isValidNrs(score)) {
        return fail(400, '7007', 'Symptom score out of range');
      }
    }
    if (input.soLuongNotSan !== undefined && input.soLuongNotSan !== null && !isValidWhealCount(input.soLuongNotSan)) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }

    const attachment = validPositiveId(input.attachmentId) ? this.lookupAttachment(input.attachmentId) : undefined;
    if (!attachment) {
      return fail(404, '6005', 'Attachment not found');
    }

    let resolvedLocation: StoredLesionLocation | undefined;
    if (input.locationId) {
      if (!validPositiveId(input.locationId)) return fail(404, '7002', 'Lesion location not found');
      resolvedLocation = this.locations.get(input.locationId);
      if (!resolvedLocation) return fail(404, '7002', 'Lesion location not found');
    }

    const resolvedEpisodeId = input.episodeId ?? resolvedLocation?.episode_id;
    if (!resolvedEpisodeId || !validPositiveId(resolvedEpisodeId)) {
      return fail(404, '7001', 'Lesion episode not found');
    }
    const resolvedEpisode = this.episodes.get(resolvedEpisodeId);
    if (!resolvedEpisode) return fail(404, '7001', 'Lesion episode not found');
    if (resolvedLocation && resolvedLocation.episode_id !== resolvedEpisode.episode_id) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }
    if (!this.canWriteEpisode(actor, resolvedEpisode)) {
      return fail(403, '3106', 'Cannot access another user data');
    }

    const id = String(++this.nextPhotoId);
    const photo: StoredLesionPhoto = {
      photo_id: id,
      attachment_id: attachment.attachmentId,
      episode_id: resolvedEpisode.episode_id,
      location_id: resolvedLocation?.location_id ?? null,
      thoi_diem_chup: input.thoiDiemChup,
      moc_tien_trien: input.mocTienTrien ?? null,
      diem_ngua_nrs: input.diemNguaNrs ?? null,
      diem_dau_nrs: input.diemDauNrs ?? null,
      diem_bong_rat_nrs: input.diemBongRatNrs ?? null,
      so_luong_not_san: input.soLuongNotSan ?? null,
      chi_so_auas_cuc_bo: input.chiSoAuasCucBo ?? null,
      url_anh: input.urlAnh ?? null,
      thoi_diem_tao: new Date(this.now()).toISOString(),
      duong_dan_url: attachment.duongDanUrl,
    };
    this.photos.set(id, photo);
    // New photos start with AI analysis pending (must NOT unlink photo).
    this.analyses.set(id, {
      photo_id: id,
      status: 'pending',
      so_luong_not_san: photo.so_luong_not_san ?? 0,
      chi_so_auas_cuc_bo: photo.chi_so_auas_cuc_bo,
    });
    return created(toWirePhoto(photo, false));
  }

  private handleListPhotos(
    actor: LesionActorScope,
    locationId: string | undefined,
    episodeId: string | undefined,
  ): Reply {
    if (!locationId && !episodeId) {
      return fail(400, '2001', 'Thiếu cả location_id lẫn episode_id');
    }
    if (locationId) {
      if (!validPositiveId(locationId)) return fail(404, '7002', 'Lesion location not found');
      const loc = this.locations.get(locationId);
      if (!loc) return fail(404, '7002', 'Lesion location not found');
      const ep = this.episodes.get(loc.episode_id);
      if (!ep || !this.canReadEpisode(actor, ep)) return fail(403, '3106', 'Cannot access another user data');
    }
    if (episodeId) {
      if (!validPositiveId(episodeId)) return fail(404, '7001', 'Lesion episode not found');
      const ep = this.episodes.get(episodeId);
      if (!ep) return fail(404, '7001', 'Lesion episode not found');
      if (!this.canReadEpisode(actor, ep)) return fail(403, '3106', 'Cannot access another user data');
    }

    const rows = [...this.photos.values()]
      .filter((ph) => (!locationId || ph.location_id === locationId) && (!episodeId || ph.episode_id === episodeId))
      .map((ph) => toWirePhoto(ph, true));
    return ok(rows);
  }

  private handleUpdatePhoto(
    actor: LesionActorScope,
    id: string,
    input: Extract<LesionTrackingOperation, { kind: 'updatePhoto' }>['input'],
  ): Reply {
    if (!validPositiveId(id)) return fail(404, '7003', 'Lesion photo not found');
    const existing = this.photos.get(id);
    if (!existing) return fail(404, '7003', 'Lesion photo not found');
    const ep = existing.episode_id ? this.episodes.get(existing.episode_id) : undefined;
    if (!ep || !this.canWriteEpisode(actor, ep)) return fail(403, '3106', 'Cannot access another user data');

    if (input.thoiDiemChup !== undefined && !validIsoTimestamp(input.thoiDiemChup)) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }
    if (input.mocTienTrien !== undefined && input.mocTienTrien !== null &&
        (!isProgressionMilestone(input.mocTienTrien) || isForbiddenF19Angle(input.mocTienTrien))) {
      return fail(400, '7006', 'Invalid milestone value');
    }
    for (const score of [input.diemNguaNrs, input.diemDauNrs, input.diemBongRatNrs]) {
      if (score !== undefined && score !== null && !isValidNrs(score)) {
        return fail(400, '7007', 'Symptom score out of range');
      }
    }
    if (input.soLuongNotSan !== undefined && input.soLuongNotSan !== null && !isValidWhealCount(input.soLuongNotSan)) {
      return fail(400, '2003', LESION_VALIDATION_MESSAGE);
    }

    const updated: StoredLesionPhoto = {
      ...existing,
      thoi_diem_chup: input.thoiDiemChup !== undefined ? input.thoiDiemChup : existing.thoi_diem_chup,
      moc_tien_trien: input.mocTienTrien !== undefined ? input.mocTienTrien : existing.moc_tien_trien,
      diem_ngua_nrs: input.diemNguaNrs !== undefined ? input.diemNguaNrs : existing.diem_ngua_nrs,
      diem_dau_nrs: input.diemDauNrs !== undefined ? input.diemDauNrs : existing.diem_dau_nrs,
      diem_bong_rat_nrs: input.diemBongRatNrs !== undefined ? input.diemBongRatNrs : existing.diem_bong_rat_nrs,
      so_luong_not_san: input.soLuongNotSan !== undefined ? input.soLuongNotSan : existing.so_luong_not_san,
      chi_so_auas_cuc_bo: input.chiSoAuasCucBo !== undefined ? input.chiSoAuasCucBo : existing.chi_so_auas_cuc_bo,
      url_anh: input.urlAnh !== undefined ? input.urlAnh : existing.url_anh,
    };
    this.photos.set(id, updated);
    return ok(toWirePhoto(updated, false));
  }

  private handleDeletePhoto(actor: LesionActorScope, id: string): Reply {
    if (!validPositiveId(id)) return fail(404, '7003', 'Lesion photo not found');
    const existing = this.photos.get(id);
    if (!existing) return fail(404, '7003', 'Lesion photo not found');
    const ep = existing.episode_id ? this.episodes.get(existing.episode_id) : undefined;
    if (!ep || !this.canWriteEpisode(actor, ep)) return fail(403, '3106', 'Cannot access another user data');

    // Only delete the lesion photo record; never delete the underlying F19 attachment.
    this.photos.delete(id);
    this.analyses.delete(id);
    return ok({});
  }

  private handleGetPhotoAnalysis(actor: LesionActorScope, id: string): Reply {
    if (!validPositiveId(id)) return fail(404, '7003', 'Lesion photo not found');
    const existing = this.photos.get(id);
    if (!existing) return fail(404, '7003', 'Lesion photo not found');
    const ep = existing.episode_id ? this.episodes.get(existing.episode_id) : undefined;
    if (!ep || !this.canReadEpisode(actor, ep)) return fail(403, '3106', 'Cannot access another user data');

    if (this.scenario === 'ai-error') {
      return fail(500, '9999', 'Dịch vụ AI tạm thời không phản hồi');
    }
    if (this.scenario === 'ai-pending') {
      return ok({
        photo_id: id,
        status: 'pending',
        so_luong_not_san: existing.so_luong_not_san ?? 0,
        chi_so_auas_cuc_bo: null,
      });
    }
    if (this.scenario === 'ai-null') {
      return ok({
        photo_id: id,
        status: null,
        so_luong_not_san: existing.so_luong_not_san ?? 0,
        chi_so_auas_cuc_bo: null,
      });
    }

    const analysis = this.analyses.get(id) ?? {
      photo_id: id,
      status: 'pending' as const,
      so_luong_not_san: existing.so_luong_not_san ?? 0,
      chi_so_auas_cuc_bo: existing.chi_so_auas_cuc_bo,
    };
    return ok({ ...analysis });
  }
}
