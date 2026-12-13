import { isId, isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import { questionnaireVersion, redFlags } from './questions.ts';

export type FlagKey = typeof redFlags[number][0];
export type Flags = Partial<Record<FlagKey, boolean>>;
export type ScreeningRequest = Record<FlagKey, boolean> & {
  ma_phien_ung_dung: string;
  phien_ban_bo_cau_hoi: string;
};
export type ScreeningSource = (body: ScreeningRequest, signal: AbortSignal) => Promise<Reply>;

export const incompleteFlags = 'Chọn các dấu hiệu hoặc xác nhận không có dấu hiệu.';

export function complete(flags: Flags): flags is Record<FlagKey, boolean> {
  return redFlags.every(([key]) => typeof flags[key] === 'boolean');
}

export class ScreeningError extends Error {
  readonly kind: 'http' | 'data' | 'offline' | 'unknown';
  readonly status?: number;
  readonly code?: string;

  constructor(kind: ScreeningError['kind'], status?: number, code?: string) {
    super(kind);
    this.kind = kind;
    this.status = status;
    this.code = code;
  }
}

export class ScreeningRepository {
  private readonly source: ScreeningSource;

  constructor(source: ScreeningSource) {
    this.source = source;
  }

  async submit(flags: Flags, applicationSession: string, signal: AbortSignal) {
    if (!complete(flags)) throw new ScreeningError('http', 400, '2003');
    const { status, body } = await this.source({
      co_kho_tho_kho_khe_nghen_hong: flags.co_kho_tho_kho_khe_nghen_hong,
      co_chong_mat_tuc_nguc_sap_ngat: flags.co_chong_mat_tuc_nguc_sap_ngat,
      co_sung_moi_luoi_co_hong: flags.co_sung_moi_luoi_co_hong,
      co_dau_bung_non_lien_tuc: flags.co_dau_bung_non_lien_tuc,
      ma_phien_ung_dung: applicationSession,
      phien_ban_bo_cau_hoi: questionnaireVersion,
    }, signal);
    const code = isObject(body) && typeof body.code === 'string' ? body.code : undefined;
    if (status !== 201 && status !== 200) throw new ScreeningError('http', status, code);
    if (!isObject(body) || code !== '1000' || typeof body.message !== 'string' ||
        !isObject(body.data) || !isId(body.data.ma_luot_sang_loc) ||
        typeof body.data.co_nguy_co_phan_ve !== 'boolean') {
      throw new ScreeningError('data');
    }
    return { id: body.data.ma_luot_sang_loc, flagged: body.data.co_nguy_co_phan_ve };
  }
}
