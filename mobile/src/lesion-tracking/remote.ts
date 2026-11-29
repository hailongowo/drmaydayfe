import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { LesionTrackingError } from './contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { LesionTrackingOperation, LesionTrackingSource } from './contracts.ts';

const fields = {
  hoSoManId: 'ho_so_man_id',
  episodeId: 'episode_id',
  locationId: 'location_id',
  attachmentId: 'attachment_id',
  tenDotTonThuongDa: 'ten_dot_ton_thuong_da',
  thoiDiemXuatHien: 'thoi_diem_xuat_hien',
  hoanCanhXuatHien: 'hoan_canh_xuat_hien',
  hoanCanhXuatHienKhac: 'hoan_canh_xuat_hien_khac',
  tenThuocDungGanThoiDiemXuatHien: 'ten_thuoc_dung_gan_thoi_diem_xuat_hien',
  thoiGianDungThuocTruocKhiXuatHien: 'thoi_gian_dung_thuoc_truoc_khi_xuat_hien',
  donViThoiGian: 'don_vi_thoi_gian',
  chiTietDotTonThuong: 'chi_tiet_dot_ton_thuong',
  viTriCoThe: 'vi_tri_co_the',
  tenThuocLienQuan: 'ten_thuoc_lien_quan',
  thoiDiemChup: 'thoi_diem_chup',
  mocTienTrien: 'moc_tien_trien',
  diemNguaNrs: 'diem_ngua_nrs',
  diemDauNrs: 'diem_dau_nrs',
  diemBongRatNrs: 'diem_bong_rat_nrs',
  soLuongNotSan: 'so_luong_not_san',
  chiSoAuasCucBo: 'chi_so_auas_cuc_bo',
} as const;

function route(operation: LesionTrackingOperation) {
  const kind = operation.kind;
  const group = kind.endsWith('Episode') || kind === 'listEpisodes' ? 'episodes'
    : kind.endsWith('Location') || kind === 'listLocations' ? 'locations' : 'photos';
  const path = '/api/v1/lesion-' + group;
  const id = 'id' in operation ? '/' + encodeURIComponent(operation.id) : '';
  if (kind === 'getPhotoAnalysis') return path + id + '/analysis';
  const params = new URLSearchParams();
  if (kind === 'listEpisodes' && operation.hoSoManId) params.set('ho_so_man_id', operation.hoSoManId);
  if (kind === 'listLocations' || kind === 'listPhotos') {
    if (operation.episodeId) params.set('episode_id', operation.episodeId);
    if (kind === 'listPhotos' && operation.locationId) params.set('location_id', operation.locationId);
  }
  const query = params.toString();
  return path + id + (query ? '?' + query : '');
}

export function remoteLesionTracking(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): LesionTrackingSource {
  return {
    async request(access, operation, signal) {
      const body = 'input' in operation ? Object.fromEntries(Object.entries(operation.input)
        .filter(([key]) => Object.prototype.hasOwnProperty.call(fields, key))
        .map(([key, value]) => [fields[key as keyof typeof fields], value])) : undefined;
      const method = operation.kind.startsWith('create') ? 'POST'
        : operation.kind.startsWith('update') ? 'PUT' : operation.kind.startsWith('delete') ? 'DELETE' : 'GET';
      try {
        return await access.authorize(token => requestApi(fetch, apiOrigin(origin, allowLocalHttp) + route(operation),
          10_000, { method, token, signal, body }), signal);
      } catch (error) {
        if (error instanceof AuthError && (error.issue === 'offline' || error.issue === 'timeout')) {
          throw new LesionTrackingError(error.issue);
        }
        throw error;
      }
    },
  };
}

export function lesionPhotoPreview(origin: string | undefined, allowLocalHttp = false) {
  return async (access: ProfileAccess, attachment: string, signal: AbortSignal) => {
    const endpoint = apiOrigin(origin, allowLocalHttp) + '/api/v1/attachments/' + encodeURIComponent(attachment) + '/content';
    const { fetch } = await import('expo/fetch');
    const response = await access.authorize(async (token) => {
      const result = await fetch(endpoint, { signal, headers: { Authorization: 'Bearer ' + token }, redirect: 'error' });
      const mime = result.headers.get('content-type')?.split(';')[0];
      if (result.status !== 200 || !mime || !/^image\/(jpeg|png|webp|gif|heic|heif)$/.test(mime)) {
        return { status: result.status, body: undefined };
      }
      const bytes = new Uint8Array(await result.arrayBuffer());
      if (bytes.length > 10 * 1024 * 1024) return { status: 413, body: undefined };
      return { status: result.status, body: 'data:' + mime + ';base64,' + encodeImage(bytes) };
    }, signal);
    if (response.status !== 200 || typeof response.body !== 'string') return;
    return response.body;
  };
}

function encodeImage(bytes: Uint8Array) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 12_288) {
    let chunk = '';
    const end = Math.min(offset + 12_288, bytes.length);
    for (let index = offset; index < end; index += 3) {
      const first = bytes[index];
      const second = bytes[index + 1] ?? 0;
      const third = bytes[index + 2] ?? 0;
      chunk += alphabet[first >> 2] + alphabet[((first & 3) << 4) | (second >> 4)]
        + (index + 1 < end ? alphabet[((second & 15) << 2) | (third >> 6)] : '=')
        + (index + 2 < end ? alphabet[third & 63] : '=');
    }
    chunks.push(chunk);
  }
  return chunks.join('');
}
