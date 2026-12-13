import type { Reply } from '../auth/contracts.ts';
import {
  canEditLesionDetails, canManageWhealCatalog, canViewLesionDetails, LesionDetailsError,
  validationMessage,
} from './contracts.ts';
import type {
  AddLesionDetailsBulkWireBody, LesionDetailItemWire, LesionDetailsAccess, LesionDetailsScope,
  LesionDetailsSource, LesionSubtype, WhealCharacteristicWireBody,
} from './contracts.ts';

type SeedExam = {
  examId: string;
  loaiBenhAn: LesionSubtype;
  ownerPersonId: string;
};

type StoredLesion = {
  lesion_detail_id: string;
  exam_id: string;
  record_type: LesionSubtype;
  location?: string;
  lesion_type?: string;
  maximum_size_mm?: number;
  other_lesion_type?: string;
  average_duration?: number;
  special_location_details?: string;
  wheal_characteristic_id?: string;
  wheal_characteristic_name?: string;
  gia_tri_ghi_nhan?: string;
  vi_tri_ghi_nhan?: string;
  ghi_chu?: string;
};

type StoredWheal = {
  wheal_characteristic_id: number;
  characteristic_name: string;
  description?: string;
};

const ok = (data: unknown): Reply => ({
  status: 200,
  body: { code: '1000', message: 'Thành công', ...(data !== undefined ? { data } : {}) },
});

const created = (data: unknown): Reply => ({
  status: 201,
  body: { code: '1000', message: 'Tạo thành công', data },
});

const fail = (status: number, code: string, message: string): Reply => ({
  status,
  body: { code, message },
});

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new LesionDetailsError('unsent'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new LesionDetailsError('unsent'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export class MockLesionDetailsSource implements LesionDetailsSource {
  private scenario: string;
  private readonly delayOverride?: number;
  private readonly exams = new Map<string, SeedExam>();
  private readonly acuteDetails = new Map<string, StoredLesion>();
  private readonly chronicDetails = new Map<string, StoredLesion>();
  private readonly whealCatalog = new Map<number, StoredWheal>();
  private nextAcuteId = 2;
  private nextChronicId = 2;
  private nextWhealId = 4;

  constructor(scenario = 'happy', delayOverride?: number) {
    this.scenario = scenario.trim().toLowerCase() || 'happy';
    this.delayOverride = delayOverride;
    this.seed();
  }

  setScenario(scenario: string) {
    this.scenario = scenario.trim().toLowerCase() || 'happy';
  }

  private seed() {
    this.exams.set('83', { examId: '83', loaiBenhAn: 'CAP', ownerPersonId: '101' });
    this.exams.set('82', { examId: '82', loaiBenhAn: 'MAN', ownerPersonId: '101' });
    this.exams.set('81', { examId: '81', loaiBenhAn: 'MAN', ownerPersonId: '101' });
    this.exams.set('84', { examId: '84', loaiBenhAn: 'CAP', ownerPersonId: '202' });

    this.whealCatalog.set(1, {
      wheal_characteristic_id: 1,
      characteristic_name: 'Sẩn phù hình vòng',
      description: 'Sẩn phù dạng vòng hoặc đứt đoạn',
    });
    this.whealCatalog.set(2, {
      wheal_characteristic_id: 2,
      characteristic_name: 'Sẩn phù dạng bản đồ',
      description: 'Tổn thương kết tụ thành mảng rộng',
    });
    this.whealCatalog.set(3, {
      wheal_characteristic_id: 3,
      characteristic_name: 'Sẩn phù dạng dải',
      description: 'Xuất hiện dọc theo vết gãi hoặc tì đè',
    });

    // Deliberately use lesion_detail_id '1' in both CAP (83) and MAN (82) to verify subtype routing.
    this.acuteDetails.set('1', {
      lesion_detail_id: '1',
      exam_id: '83',
      record_type: 'CAP',
      location: 'Chi trên',
      lesion_type: 'Sẩn phù',
      maximum_size_mm: 8,
      other_lesion_type: 'Đỏ hồng',
      average_duration: 2.5,
      special_location_details: 'Ranh giới rõ, ngứa nhiều',
    });

    this.chronicDetails.set('1', {
      lesion_detail_id: '1',
      exam_id: '82',
      record_type: 'MAN',
      wheal_characteristic_id: '1',
      wheal_characteristic_name: 'Sẩn phù hình vòng',
      gia_tri_ghi_nhan: 'Không dùng thuốc · >5mm · 1–6h · Tối',
      vi_tri_ghi_nhan: 'Khắp cơ thể',
      ghi_chu: 'Nặng hơn vào buổi tối',
    });

    this.acuteDetails.set('2', {
      lesion_detail_id: '2',
      exam_id: '84',
      record_type: 'CAP',
      location: 'Thân mình',
      lesion_type: 'Sẩn phù',
    });
    this.nextAcuteId = 3;
  }

  private async delayAndCheckError(signal: AbortSignal, isMutation: boolean): Promise<Reply | undefined> {
    const ms = this.delayOverride !== undefined
      ? this.delayOverride
      : (this.scenario === 'slow' ? 2_000 : 250);
    if (ms > 0) await wait(ms, signal);

    if (this.scenario === 'offline-before' || this.scenario === 'offline') {
      throw new LesionDetailsError('offline');
    }
    if (this.scenario === 'timeout') {
      throw new LesionDetailsError('timeout');
    }
    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'OK', data: 'bad-payload' } };
    }
    if (this.scenario === 'unauthorized' || this.scenario === '401') {
      return fail(401, '3002', 'Phiên hết hạn');
    }
    if (this.scenario === 'forbidden' || this.scenario === '403') {
      return fail(403, '3106', 'Không có quyền');
    }
    if (this.scenario === 'bad-request' || this.scenario === '400') {
      return fail(400, '2003', validationMessage);
    }
    if (this.scenario === 'not-found' || this.scenario === '404') {
      return fail(404, isMutation ? '7010' : '5008', isMutation ? 'Không tìm thấy chi tiết tổn thương' : 'Không tìm thấy phiên khám');
    }
    if (this.scenario === 'server-error' || this.scenario === '500') {
      return fail(500, '9999', 'Lỗi hệ thống nội bộ');
    }
    return undefined;
  }

  private resolvePatientPersonId(scope: LesionDetailsScope): string {
    if (scope.personId) return scope.personId;
    if (scope.accountId === '1001') return '101';
    return scope.accountId;
  }

  async getListLesionDetails(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    return access.authorize(async () => {
      const err = await this.delayAndCheckError(signal, false);
      if (err) return err;

      if (!canViewLesionDetails(scope.role)) {
        return fail(403, '3102', 'Không có quyền');
      }
      if (!examId.trim()) {
        return fail(400, '2001', 'Thiếu tham số bắt buộc: exam_id');
      }
      const exam = this.exams.get(examId.trim());
      if (!exam) {
        return fail(404, '5008', `Không tìm thấy phiên khám: ${examId}`);
      }
      if (scope.role === 'benh_nhan' && exam.ownerPersonId !== this.resolvePatientPersonId(scope)) {
        return fail(403, '3106', 'Người dùng không có quyền truy cập dữ liệu của người khác');
      }
      if (this.scenario === 'empty') {
        return ok([]);
      }

      if (exam.loaiBenhAn === 'CAP') {
        const list = [...this.acuteDetails.values()]
          .filter((item) => item.exam_id === exam.examId)
          .map((item) => ({ ...item }));
        return ok(list);
      }

      const list = [...this.chronicDetails.values()]
        .filter((item) => item.exam_id === exam.examId)
        .map((item) => {
          const catalog = item.wheal_characteristic_id ? this.whealCatalog.get(Number(item.wheal_characteristic_id)) : undefined;
          return {
            ...item,
            ...(catalog ? { wheal_characteristic_name: catalog.characteristic_name } : {}),
          };
        });
      return ok(list);
    }, signal);
  }

  async addLesionDetailsBulk(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    body: AddLesionDetailsBulkWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    return access.authorize(async () => {
      const err = await this.delayAndCheckError(signal, true);
      if (err) return err;

      if (!canEditLesionDetails(scope.role)) {
        return fail(403, '3102', 'Không có quyền');
      }
      if (!body.exam_id?.trim() || !Array.isArray(body.items) || body.items.length === 0) {
        return fail(400, '2001', validationMessage);
      }
      const exam = this.exams.get(body.exam_id.trim());
      if (!exam) {
        return fail(404, '5008', `Không tìm thấy phiên khám: ${body.exam_id}`);
      }

      const added: StoredLesion[] = [];
      if (exam.loaiBenhAn === 'CAP') {
        for (const item of body.items) {
          if (!item.vi_tri_ton_thuong?.trim()) {
            return fail(400, '2003', validationMessage);
          }
          if (item.kich_thuoc_mm !== undefined && item.kich_thuoc_mm <= 0) {
            return fail(400, '2003', validationMessage);
          }
          if (item.thoi_gian_ton_tai_gio !== undefined && item.thoi_gian_ton_tai_gio < 0) {
            return fail(400, '2003', validationMessage);
          }
        }
        for (const item of body.items) {
          const id = String(this.nextAcuteId++);
          const record: StoredLesion = {
            lesion_detail_id: id,
            exam_id: exam.examId,
            record_type: 'CAP',
            location: item.vi_tri_ton_thuong?.trim(),
            ...(item.loai_ton_thuong ? { lesion_type: item.loai_ton_thuong } : {}),
            ...(item.kich_thuoc_mm !== undefined ? { maximum_size_mm: item.kich_thuoc_mm } : {}),
            ...(item.mau_sac ? { other_lesion_type: item.mau_sac } : {}),
            ...(item.thoi_gian_ton_tai_gio !== undefined ? { average_duration: item.thoi_gian_ton_tai_gio } : {}),
            ...(item.mo_ta_chi_tiet ? { special_location_details: item.mo_ta_chi_tiet } : {}),
          };
          this.acuteDetails.set(id, record);
          added.push({ ...record });
        }
      } else {
        for (const item of body.items) {
          if (!item.ma_dac_diem_san_phu?.trim() || !item.gia_tri_ghi_nhan?.trim()) {
            return fail(400, '2003', validationMessage);
          }
          const featureId = Number(item.ma_dac_diem_san_phu.trim());
          if (!Number.isSafeInteger(featureId) || !this.whealCatalog.has(featureId)) {
            return fail(400, '2003', validationMessage);
          }
        }
        for (const item of body.items) {
          const id = String(this.nextChronicId++);
          const featureId = Number(item.ma_dac_diem_san_phu!.trim());
          const feature = this.whealCatalog.get(featureId)!;
          const record: StoredLesion = {
            lesion_detail_id: id,
            exam_id: exam.examId,
            record_type: 'MAN',
            wheal_characteristic_id: String(featureId),
            wheal_characteristic_name: feature.characteristic_name,
            gia_tri_ghi_nhan: item.gia_tri_ghi_nhan!.trim(),
            ...(item.vi_tri_ghi_nhan ? { vi_tri_ghi_nhan: item.vi_tri_ghi_nhan } : {}),
            ...(item.ghi_chu ? { ghi_chu: item.ghi_chu } : {}),
          };
          this.chronicDetails.set(id, record);
          added.push({ ...record });
        }
      }

      if (this.scenario === 'offline-after') {
        throw new LesionDetailsError('offline-after');
      }
      return created(added);
    }, signal);
  }

  async updateLesionDetail(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    loaiBenhAn: LesionSubtype,
    body: LesionDetailItemWire,
    signal: AbortSignal,
  ): Promise<Reply> {
    return access.authorize(async () => {
      const err = await this.delayAndCheckError(signal, true);
      if (err) return err;

      if (!canEditLesionDetails(scope.role)) {
        return fail(403, '3102', 'Không có quyền');
      }
      if (loaiBenhAn !== 'CAP' && loaiBenhAn !== 'MAN') {
        return fail(400, '2003', validationMessage);
      }

      if (loaiBenhAn === 'CAP') {
        const existing = this.acuteDetails.get(id);
        if (!existing) return fail(404, '7010', `Không tìm thấy chi tiết tổn thương với id: ${id}`);
        if (body.kich_thuoc_mm !== undefined && body.kich_thuoc_mm <= 0) {
          return fail(400, '2003', validationMessage);
        }
        if (body.thoi_gian_ton_tai_gio !== undefined && body.thoi_gian_ton_tai_gio < 0) {
          return fail(400, '2003', validationMessage);
        }
        const updated: StoredLesion = {
          ...existing,
          ...(body.vi_tri_ton_thuong !== undefined ? { location: body.vi_tri_ton_thuong } : {}),
          ...(body.loai_ton_thuong !== undefined ? { lesion_type: body.loai_ton_thuong } : {}),
          ...(body.kich_thuoc_mm !== undefined ? { maximum_size_mm: body.kich_thuoc_mm } : {}),
          ...(body.mau_sac !== undefined ? { other_lesion_type: body.mau_sac } : {}),
          ...(body.thoi_gian_ton_tai_gio !== undefined ? { average_duration: body.thoi_gian_ton_tai_gio } : {}),
          ...(body.mo_ta_chi_tiet !== undefined ? { special_location_details: body.mo_ta_chi_tiet } : {}),
        };
        this.acuteDetails.set(id, updated);
        if (this.scenario === 'offline-after') throw new LesionDetailsError('offline-after');
        return ok({ ...updated });
      }

      const existing = this.chronicDetails.get(id);
      if (!existing) return fail(404, '7010', `Không tìm thấy chi tiết tổn thương với id: ${id}`);
      let nextFeatureId = existing.wheal_characteristic_id;
      let nextFeatureName = existing.wheal_characteristic_name;
      if (body.ma_dac_diem_san_phu !== undefined) {
        const featureId = Number(body.ma_dac_diem_san_phu.trim());
        const feature = Number.isSafeInteger(featureId) ? this.whealCatalog.get(featureId) : undefined;
        if (!feature) return fail(400, '2003', validationMessage);
        nextFeatureId = String(featureId);
        nextFeatureName = feature.characteristic_name;
      }
      const updated: StoredLesion = {
        ...existing,
        wheal_characteristic_id: nextFeatureId,
        wheal_characteristic_name: nextFeatureName,
        ...(body.gia_tri_ghi_nhan !== undefined ? { gia_tri_ghi_nhan: body.gia_tri_ghi_nhan } : {}),
        ...(body.vi_tri_ghi_nhan !== undefined ? { vi_tri_ghi_nhan: body.vi_tri_ghi_nhan } : {}),
        ...(body.ghi_chu !== undefined ? { ghi_chu: body.ghi_chu } : {}),
      };
      this.chronicDetails.set(id, updated);
      if (this.scenario === 'offline-after') throw new LesionDetailsError('offline-after');
      return ok({ ...updated });
    }, signal);
  }

  async deleteLesionDetail(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    loaiBenhAn: LesionSubtype,
    signal: AbortSignal,
  ): Promise<Reply> {
    return access.authorize(async () => {
      const err = await this.delayAndCheckError(signal, true);
      if (err) return err;

      if (!canEditLesionDetails(scope.role)) {
        return fail(403, '3102', 'Không có quyền');
      }
      const map = loaiBenhAn === 'CAP' ? this.acuteDetails : this.chronicDetails;
      if (!map.has(id)) {
        return fail(404, '7010', `Không tìm thấy chi tiết tổn thương với id: ${id}`);
      }
      map.delete(id);
      if (this.scenario === 'offline-after') throw new LesionDetailsError('offline-after');
      return ok(undefined);
    }, signal);
  }

  async listWhealCharacteristics(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    signal: AbortSignal,
  ): Promise<Reply> {
    return access.authorize(async () => {
      const err = await this.delayAndCheckError(signal, false);
      if (err) return err;

      if (!canViewLesionDetails(scope.role)) {
        return fail(403, '3102', 'Không có quyền');
      }
      if (this.scenario === 'empty') {
        return ok([]);
      }
      const list = [...this.whealCatalog.values()]
        .sort((a, b) => a.wheal_characteristic_id - b.wheal_characteristic_id)
        .map((item) => ({ ...item }));
      return ok(list);
    }, signal);
  }

  async createWhealCharacteristic(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    body: WhealCharacteristicWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    return access.authorize(async () => {
      const err = await this.delayAndCheckError(signal, true);
      if (err) return err;

      if (!canManageWhealCatalog(scope.role)) {
        return fail(403, '3102', 'Chỉ quản trị viên mới được chỉnh sửa danh mục đặc điểm sẩn phù.');
      }
      const ten = body.ten_dac_diem?.trim() ?? '';
      if (!ten || ten.length > 150) {
        return fail(400, '2001', 'Tên đặc điểm không hợp lệ.');
      }
      const dup = [...this.whealCatalog.values()].some(
        (item) => item.characteristic_name.toLowerCase() === ten.toLowerCase(),
      );
      if (dup) {
        return fail(409, '2005', 'Đặc điểm sẩn phù đã tồn tại.');
      }
      const id = this.nextWhealId++;
      const item: StoredWheal = {
        wheal_characteristic_id: id,
        characteristic_name: ten,
        ...(body.mo_ta?.trim() ? { description: body.mo_ta.trim() } : {}),
      };
      this.whealCatalog.set(id, item);
      if (this.scenario === 'offline-after') throw new LesionDetailsError('offline-after');
      return created({ ...item });
    }, signal);
  }

  async updateWhealCharacteristic(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    body: WhealCharacteristicWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    return access.authorize(async () => {
      const err = await this.delayAndCheckError(signal, true);
      if (err) return err;

      if (!canManageWhealCatalog(scope.role)) {
        return fail(403, '3102', 'Chỉ quản trị viên mới được chỉnh sửa danh mục đặc điểm sẩn phù.');
      }
      const numId = Number(id.trim());
      if (!Number.isSafeInteger(numId) || !this.whealCatalog.has(numId)) {
        return fail(404, '2006', 'Không tìm thấy đặc điểm sẩn phù.');
      }
      const ten = body.ten_dac_diem?.trim() ?? '';
      if (!ten || ten.length > 150) {
        return fail(400, '2001', 'Tên đặc điểm không hợp lệ.');
      }
      const dup = [...this.whealCatalog.values()].some(
        (item) => item.wheal_characteristic_id !== numId && item.characteristic_name.toLowerCase() === ten.toLowerCase(),
      );
      if (dup) {
        return fail(409, '2005', 'Tên đặc điểm sẩn phù đã tồn tại.');
      }
      const updated: StoredWheal = {
        wheal_characteristic_id: numId,
        characteristic_name: ten,
        ...(body.mo_ta?.trim() ? { description: body.mo_ta.trim() } : {}),
      };
      this.whealCatalog.set(numId, updated);
      if (this.scenario === 'offline-after') throw new LesionDetailsError('offline-after');
      return ok({ ...updated });
    }, signal);
  }

  async deleteWhealCharacteristic(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    return access.authorize(async () => {
      const err = await this.delayAndCheckError(signal, true);
      if (err) return err;

      if (!canManageWhealCatalog(scope.role)) {
        return fail(403, '3102', 'Chỉ quản trị viên mới được chỉnh sửa danh mục đặc điểm sẩn phù.');
      }
      const numId = Number(id.trim());
      if (!Number.isSafeInteger(numId) || !this.whealCatalog.has(numId)) {
        return fail(404, '2006', 'Không tìm thấy đặc điểm sẩn phù.');
      }
      const inUse = [...this.chronicDetails.values()].some(
        (entry) => entry.wheal_characteristic_id === String(numId),
      );
      if (inUse) {
        return fail(409, '4007', 'Đặc điểm sẩn phù đang được sử dụng trong chi tiết tổn thương.');
      }
      this.whealCatalog.delete(numId);
      if (this.scenario === 'offline-after') throw new LesionDetailsError('offline-after');
      return ok(undefined);
    }, signal);
  }
}
