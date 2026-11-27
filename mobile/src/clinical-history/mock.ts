import type { Reply } from '../auth/contracts.ts';
import {
  canEditClinicalHistory, canViewClinicalHistory, ClinicalHistoryError,
  isAllergyHistoryType, isEpisodeCourseType, isEpisodeManifestationType, isFamilyHistory,
  isTriState, validationMessage,
} from './contracts.ts';
import type {
  ClinicalHistoryAccess, ClinicalHistoryScope, ClinicalHistorySource, RecordType,
  UpdateFamilyHistoryWireBody, UpsertAllergyContextWireBody, UpsertInfectionStatusWireBody,
  UpsertPreviousEpisodesWireBody, UpsertSelfHistoryWireBody,
} from './contracts.ts';

type StoredRecord = {
  record_id: number;
  patient_id: number;
  patient_account_id: string;
  loai_benh_an: RecordType;
  trang_thai: string;
  ho_ten: string;
  tien_su_gia_dinh?: string;
  tien_su_gia_dinh_ghi_ro?: string;
  da_dieu_tri_truoc_kham?: boolean;
};

type StoredSelfHistory = UpsertSelfHistoryWireBody & {
  record_id: number;
  ma_tien_su_ban_than: number;
};

type StoredAllergyContext = UpsertAllergyContextWireBody & {
  ma_hoan_canh_khoi_phat: string;
};

type StoredPreviousEpisodes = UpsertPreviousEpisodesWireBody & {
  ma_tien_su: string;
};

type StoredInfectionStatus = UpsertInfectionStatusWireBody & {
  ma_tinh_trang_nhiem_trung: string;
};

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', validationMessage],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '4001', 'Không tìm thấy hồ sơ bệnh án'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
};

const ok = (data: unknown): Reply => ({
  status: 200,
  body: { code: '1000', message: 'Thành công', data },
});
const created = (data: unknown): Reply => ({
  status: 201,
  body: { code: '1001', message: 'Tạo thành công', data },
});
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } });

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new ClinicalHistoryError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new ClinicalHistoryError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function initialRecords(): StoredRecord[] {
  return [
    {
      record_id: 61,
      patient_id: 541,
      patient_account_id: '41',
      loai_benh_an: 'MAN',
      trang_thai: 'in_progress',
      ho_ten: 'Nguyễn An (QA)',
      tien_su_gia_dinh: 'Khong',
      da_dieu_tri_truoc_kham: true,
    },
    {
      record_id: 63,
      patient_id: 541,
      patient_account_id: '41',
      loai_benh_an: 'CAP',
      trang_thai: 'in_progress',
      ho_ten: 'Nguyễn An (QA)',
      tien_su_gia_dinh: 'Khong ro',
      da_dieu_tri_truoc_kham: false,
    },
    {
      record_id: 64,
      patient_id: 542,
      patient_account_id: '45',
      loai_benh_an: 'MAN',
      trang_thai: 'pending',
      ho_ten: 'Nguyễn Bình (QA)',
    },
  ];
}

export class MockClinicalHistorySource implements ClinicalHistorySource {
  private readonly scenario: string;
  private readonly delayMs?: number;
  private readonly records = new Map<number, StoredRecord>();
  private readonly selfHistories = new Map<number, StoredSelfHistory>();
  private readonly allergyContexts = new Map<number, StoredAllergyContext>();
  private readonly previousEpisodes = new Map<number, StoredPreviousEpisodes>();
  private readonly infectionStatuses = new Map<number, StoredInfectionStatus>();
  private nextSelfId = 2;
  private nextAllergyId = 2;
  private nextPrevId = 2;
  private nextInfectionId = 2;
  calls = 0;

  constructor(scenario = 'happy', delayMs?: number) {
    this.scenario = scenario;
    this.delayMs = delayMs;
    for (const rec of initialRecords()) this.records.set(rec.record_id, rec);
    this.selfHistories.set(61, {
      record_id: 61,
      ma_tien_su_ban_than: 1,
      tien_su_co_dia: 'KHONG_RO',
      tien_su_di_ung: 'CO',
      di_ung_thuc_an: true,
      di_ung_thuc_an_ghi_ro: 'Tôm, cua',
      tien_su_tuyen_giap: false,
      tien_su_tu_mien: false,
      tien_su_phan_ve: false,
      tien_su_viem_nhiem_man: false,
      tien_su_benh_khac: false,
    });
    this.allergyContexts.set(61, {
      record_id: '61',
      ma_hoan_canh_khoi_phat: '1',
      thuc_an_nghi_ngo: 'Hải sản (QA)',
      thuc_an_thoi_gian: 2,
      thuc_an_tung_bi: true,
      thuc_an_loai_tien_su: 'Di ung',
      thuc_an_tien_su_ghi_ro: 'Nổi mề đay sau ăn hải sản',
    });
    this.previousEpisodes.set(61, {
      record_id: '61',
      ma_tien_su: '1',
      tung_co_dot_tuong_tu: true,
      tuoi_khoi_phat: 26,
      so_dot_truoc: 2,
      kieu_dien_bien: 'Tung dot, giua cac dot het hoan toan',
      bieu_hien_dot_truoc: 'San phu',
      da_tung_nhap_vien: false,
      thoi_gian_tu_dot_gan_nhat: 6,
      dien_bien_cac_dot_truoc: 'Tự lui sau dùng kháng histamine',
      dieu_tri_truoc_do: [
        {
          ten_thuoc: 'Cetirizine 10mg',
          lieu_dung: '1 viên/ngày',
          thoi_gian_dung: '14 ngày',
          tuan_thu: 'Deu',
          dap_ung: 'Mot phan',
        },
      ],
    });
    this.infectionStatuses.set(63, {
      record_id: '63',
      ma_tinh_trang_nhiem_trung: '1',
      ho_hap_ho: true,
      ho_hap_dau_hong: true,
      ho_hap_thoi_gian: 3,
      ho_hap_khoang_cach: 2,
    });
  }

  async getRecordDetail(
    _access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls += 1;
    await this.wait(signal);
    const fault = this.fault('read');
    if (fault) return fault;
    if (!canViewClinicalHistory(scope.role)) return fail(403, '3106', 'Không có quyền');

    const id = Number(recordId);
    const rec = Number.isSafeInteger(id) ? this.records.get(id) : undefined;
    if (!rec) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (scope.role === 'benh_nhan' && !this.ownsRecord(scope, rec)) {
      return fail(403, '3106', 'Không có quyền truy cập dữ liệu của bệnh nhân khác');
    }

    return ok({
      record: { ...rec },
      self_history: this.selfHistories.has(id) ? { ...this.selfHistories.get(id)! } : undefined,
      allergy_context: this.allergyContexts.has(id) ? { ...this.allergyContexts.get(id)! } : undefined,
      previous_episodes: rec.loai_benh_an === 'MAN' && this.previousEpisodes.has(id)
        ? {
            ...this.previousEpisodes.get(id)!,
            dieu_tri_truoc_do: this.previousEpisodes.get(id)!.dieu_tri_truoc_do?.map((r) => ({ ...r })),
          }
        : undefined,
      infection_status: rec.loai_benh_an === 'CAP' && this.infectionStatuses.has(id)
        ? { ...this.infectionStatuses.get(id)! }
        : undefined,
    });
  }

  async upsertSelfHistory(
    _access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    body: UpsertSelfHistoryWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls += 1;
    await this.wait(signal);
    const fault = this.fault('write');
    if (fault) return fault;
    if (!canEditClinicalHistory(scope.role)) return fail(403, '3106', 'Không có quyền');

    const id = Number(recordId);
    if (!Number.isSafeInteger(id) || !this.records.has(id)) {
      return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    }

    if ((body.tien_su_co_dia !== undefined && !isTriState(body.tien_su_co_dia)) ||
        (body.tien_su_di_ung !== undefined && !isTriState(body.tien_su_di_ung))) {
      return fail(400, '2003', validationMessage);
    }

    const pairs: readonly [boolean | undefined, string | undefined][] = [
      [body.tien_su_tuyen_giap, body.tien_su_tuyen_giap_ghi_ro],
      [body.tien_su_tu_mien, body.tien_su_tu_mien_ghi_ro],
      [body.tien_su_phan_ve, body.tien_su_phan_ve_ghi_ro],
      [body.tien_su_viem_nhiem_man, body.tien_su_viem_nhiem_man_ghi_ro],
      [body.tien_su_benh_khac, body.tien_su_benh_khac_ghi_ro],
    ];
    for (const [flag, detail] of pairs) {
      if (flag === true && (!detail || !detail.trim())) return fail(400, '2003', validationMessage);
      if (flag !== true && detail !== undefined) return fail(400, '2003', validationMessage);
    }

    const existing = this.selfHistories.get(id);
    const isNew = !existing;
    const saved: StoredSelfHistory = {
      ...body,
      record_id: id,
      ma_tien_su_ban_than: existing ? existing.ma_tien_su_ban_than : this.nextSelfId++,
    };
    this.selfHistories.set(id, saved);
    if (this.scenario === 'offline-after') throw new ClinicalHistoryError('offline-after');
    return isNew ? created({ ...saved }) : ok({ ...saved });
  }

  async updateFamilyHistory(
    _access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    body: UpdateFamilyHistoryWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls += 1;
    await this.wait(signal);
    const fault = this.fault('write');
    if (fault) return fault;
    if (!canEditClinicalHistory(scope.role)) return fail(403, '3106', 'Không có quyền');

    const id = Number(recordId);
    const rec = Number.isSafeInteger(id) ? this.records.get(id) : undefined;
    if (!rec) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');

    if (body.tien_su_gia_dinh !== undefined) {
      if (!isFamilyHistory(body.tien_su_gia_dinh)) return fail(400, '2003', validationMessage);
      if (body.tien_su_gia_dinh === 'Co' && !body.tien_su_gia_dinh_ghi_ro?.trim()) {
        return fail(400, '2003', validationMessage);
      }
      rec.tien_su_gia_dinh = body.tien_su_gia_dinh;
      rec.tien_su_gia_dinh_ghi_ro = body.tien_su_gia_dinh === 'Co'
        ? body.tien_su_gia_dinh_ghi_ro!.trim()
        : undefined;
    }
    if (typeof body.da_dieu_tri_truoc_kham === 'boolean') {
      rec.da_dieu_tri_truoc_kham = body.da_dieu_tri_truoc_kham;
    }

    if (this.scenario === 'offline-after') throw new ClinicalHistoryError('offline-after');
    return ok({ ...rec });
  }

  async upsertAllergyContext(
    _access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    body: UpsertAllergyContextWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls += 1;
    await this.wait(signal);
    const fault = this.fault('write');
    if (fault) return fault;
    if (!canEditClinicalHistory(scope.role)) return fail(403, '3106', 'Không có quyền');

    const id = Number(body.record_id);
    if (!Number.isSafeInteger(id) || !this.records.has(id)) {
      return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    }

    const checks: readonly [number | undefined, boolean | undefined, string | undefined, string | undefined][] = [
      [body.thuc_an_thoi_gian, body.thuc_an_tung_bi, body.thuc_an_loai_tien_su, body.thuc_an_tien_su_ghi_ro],
      [body.thuoc_thoi_gian, body.thuoc_tung_bi, body.thuoc_loai_tien_su, body.thuoc_tien_su_ghi_ro],
      [body.con_trung_thoi_gian, body.con_trung_tung_bi, body.con_trung_loai_tien_su, body.con_trung_tien_su_ghi_ro],
      [body.khac_thoi_gian, body.khac_tung_bi, body.khac_loai_tien_su, body.khac_tien_su_ghi_ro],
    ];
    for (const [time, flag, kind, detail] of checks) {
      if (time !== undefined && time < 0) return fail(400, '2003', validationMessage);
      if (flag === true && !detail?.trim()) return fail(400, '2003', validationMessage);
      if (kind !== undefined && !isAllergyHistoryType(kind)) return fail(400, '2003', validationMessage);
    }

    const existing = this.allergyContexts.get(id);
    const saved: StoredAllergyContext = {
      ...body,
      record_id: String(id),
      ma_hoan_canh_khoi_phat: existing ? existing.ma_hoan_canh_khoi_phat : String(this.nextAllergyId++),
    };
    this.allergyContexts.set(id, saved);
    if (this.scenario === 'offline-after') throw new ClinicalHistoryError('offline-after');
    return ok({ ...saved });
  }

  async upsertPreviousEpisodes(
    _access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    body: UpsertPreviousEpisodesWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls += 1;
    await this.wait(signal);
    const fault = this.fault('write');
    if (fault) return fault;
    if (!canEditClinicalHistory(scope.role)) return fail(403, '3106', 'Không có quyền');

    const id = Number(body.record_id);
    const rec = Number.isSafeInteger(id) ? this.records.get(id) : undefined;
    if (!rec) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (rec.loai_benh_an !== 'MAN') {
      return fail(409, '4008', 'Hồ sơ không phải MẠN TÍNH (MAN)');
    }

    const nums = [body.tuoi_khoi_phat, body.so_dot_truoc, body.so_lan_nhap_vien, body.thoi_gian_tu_dot_gan_nhat];
    if (nums.some((n) => n !== undefined && n < 0)) return fail(400, '2003', validationMessage);
    if (body.kieu_dien_bien !== undefined && !isEpisodeCourseType(body.kieu_dien_bien)) {
      return fail(400, '2003', validationMessage);
    }
    if (body.bieu_hien_dot_truoc !== undefined && !isEpisodeManifestationType(body.bieu_hien_dot_truoc)) {
      return fail(400, '2003', validationMessage);
    }

    const existing = this.previousEpisodes.get(id);
    const saved: StoredPreviousEpisodes = {
      ...body,
      record_id: String(id),
      ma_tien_su: existing ? existing.ma_tien_su : String(this.nextPrevId++),
      ...(body.dieu_tri_truoc_do ? { dieu_tri_truoc_do: body.dieu_tri_truoc_do.map((r) => ({ ...r })) } : {}),
    };
    this.previousEpisodes.set(id, saved);
    if (this.scenario === 'offline-after') throw new ClinicalHistoryError('offline-after');
    return ok({
      ...saved,
      ...(saved.dieu_tri_truoc_do ? { dieu_tri_truoc_do: saved.dieu_tri_truoc_do.map((r) => ({ ...r })) } : {}),
    });
  }

  async upsertInfectionStatus(
    _access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    body: UpsertInfectionStatusWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls += 1;
    await this.wait(signal);
    const fault = this.fault('write');
    if (fault) return fault;
    if (!canEditClinicalHistory(scope.role)) return fail(403, '3106', 'Không có quyền');

    const id = Number(body.record_id);
    const rec = Number.isSafeInteger(id) ? this.records.get(id) : undefined;
    if (!rec) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (rec.loai_benh_an !== 'CAP') {
      return fail(409, '4008', 'Hồ sơ không phải CẤP TÍNH (CAP)');
    }

    const nums = [
      body.ho_hap_thoi_gian, body.ho_hap_khoang_cach,
      body.tiet_nieu_thoi_gian, body.tiet_nieu_khoang_cach,
      body.da_thoi_gian, body.da_khoang_cach,
      body.khac_thoi_gian, body.khac_khoang_cach,
    ];
    if (nums.some((n) => n !== undefined && n < 0)) return fail(400, '2003', validationMessage);
    if (body.khac_ghi_ro !== undefined && !body.khac_ghi_ro.trim()) {
      return fail(400, '2003', validationMessage);
    }

    const existing = this.infectionStatuses.get(id);
    const saved: StoredInfectionStatus = {
      ...body,
      record_id: String(id),
      ma_tinh_trang_nhiem_trung: existing ? existing.ma_tinh_trang_nhiem_trung : String(this.nextInfectionId++),
    };
    this.infectionStatuses.set(id, saved);
    if (this.scenario === 'offline-after') throw new ClinicalHistoryError('offline-after');
    return ok({ ...saved });
  }

  private ownsRecord(scope: ClinicalHistoryScope, rec: StoredRecord) {
    if (rec.patient_account_id === scope.accountId) return true;
    return Boolean(scope.personId && String(rec.patient_id) === scope.personId);
  }

  private async wait(signal: AbortSignal) {
    const ms = this.delayMs ?? (this.scenario === 'slow' ? 2000 : 250);
    if (ms > 0) await pause(ms, signal);
  }

  private fault(kind: 'read' | 'write'): Reply | undefined {
    if (this.scenario === 'offline-before') {
      throw new ClinicalHistoryError(kind === 'write' ? 'unsent' : 'offline');
    }
    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: 'bad-payload' } };
    }
    const spec = faults[this.scenario];
    if (!spec) return undefined;
    return fail(spec[0], spec[1], spec[2]);
  }
}
