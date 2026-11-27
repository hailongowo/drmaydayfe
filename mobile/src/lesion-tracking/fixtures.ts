import type { DurationUnit, LesionAnalysisStatus, ProgressionMilestone } from './contracts.ts';

export type StoredLesionEpisode = {
  episode_id: string;
  patient_id: string;
  ho_so_man_id: string | null;
  ten_dot_ton_thuong_da: string;
  thoi_diem_xuat_hien: string | null;
  hoan_canh_xuat_hien: string | null;
  hoan_canh_xuat_hien_khac: string | null;
  ten_thuoc_dung_gan_thoi_diem_xuat_hien: string | null;
  thoi_gian_dung_thuoc_truoc_khi_xuat_hien: string | null;
  don_vi_thoi_gian: DurationUnit | null;
  chi_tiet_dot_ton_thuong: string | null;
  thoi_diem_tao: string;
};

export type StoredLesionLocation = {
  location_id: string;
  episode_id: string;
  vi_tri_co_the: string;
  thoi_diem_xuat_hien: string | null;
  ten_thuoc_lien_quan: string | null;
  thoi_gian_dung_thuoc_truoc_khi_xuat_hien: string | null;
  hoan_canh_xuat_hien: string | null;
  hoan_canh_xuat_hien_khac: string | null;
  don_vi_thoi_gian: DurationUnit | null;
  thoi_diem_tao: string;
};

export type StoredLesionPhoto = {
  photo_id: string;
  attachment_id: string;
  episode_id: string | null;
  location_id: string | null;
  thoi_diem_chup: string;
  moc_tien_trien: ProgressionMilestone | null;
  diem_ngua_nrs: number | null;
  diem_dau_nrs: number | null;
  diem_bong_rat_nrs: number | null;
  so_luong_not_san: number | null;
  chi_so_auas_cuc_bo: number | null;
  url_anh: string | null;
  thoi_diem_tao: string;
  duong_dan_url: string;
};

export type StoredLesionAnalysis = {
  photo_id: string;
  status: LesionAnalysisStatus;
  so_luong_not_san: number | null;
  chi_so_auas_cuc_bo: number | null;
};

export function initialLesionEpisodes(): StoredLesionEpisode[] {
  return [
    {
      episode_id: '21',
      patient_id: '1041',
      ho_so_man_id: '63',
      ten_dot_ton_thuong_da: 'Đợt QA',
      thoi_diem_xuat_hien: '2026-11-25T02:00:00Z',
      hoan_canh_xuat_hien: null,
      hoan_canh_xuat_hien_khac: null,
      ten_thuoc_dung_gan_thoi_diem_xuat_hien: null,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: null,
      don_vi_thoi_gian: null,
      chi_tiet_dot_ton_thuong: null,
      thoi_diem_tao: '2026-11-25T02:00:00Z',
    },
    {
      episode_id: '22',
      patient_id: '1041',
      ho_so_man_id: '63',
      ten_dot_ton_thuong_da: 'Đợt trống QA',
      thoi_diem_xuat_hien: '2026-11-26T01:00:00Z',
      hoan_canh_xuat_hien: 'Tự phát',
      hoan_canh_xuat_hien_khac: null,
      ten_thuoc_dung_gan_thoi_diem_xuat_hien: null,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: null,
      don_vi_thoi_gian: null,
      chi_tiet_dot_ton_thuong: 'Chưa có vị trí hoặc ảnh con',
      thoi_diem_tao: '2026-11-26T01:00:00Z',
    },
    {
      episode_id: '23',
      patient_id: '1045',
      ho_so_man_id: null,
      ten_dot_ton_thuong_da: 'Đợt bệnh nhân khác (QA)',
      thoi_diem_xuat_hien: '2026-11-24T04:00:00Z',
      hoan_canh_xuat_hien: null,
      hoan_canh_xuat_hien_khac: null,
      ten_thuoc_dung_gan_thoi_diem_xuat_hien: null,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: null,
      don_vi_thoi_gian: null,
      chi_tiet_dot_ton_thuong: null,
      thoi_diem_tao: '2026-11-24T04:00:00Z',
    },
  ];
}

export function initialLesionLocations(): StoredLesionLocation[] {
  return [
    {
      location_id: '31',
      episode_id: '21',
      vi_tri_co_the: 'Chi trên',
      thoi_diem_xuat_hien: null,
      ten_thuoc_lien_quan: null,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: null,
      hoan_canh_xuat_hien: null,
      hoan_canh_xuat_hien_khac: null,
      don_vi_thoi_gian: null,
      thoi_diem_tao: '2026-11-25T02:00:00Z',
    },
    {
      location_id: '32',
      episode_id: '21',
      vi_tri_co_the: 'Thân mình',
      thoi_diem_xuat_hien: null,
      ten_thuoc_lien_quan: null,
      thoi_gian_dung_thuoc_truoc_khi_xuat_hien: null,
      hoan_canh_xuat_hien: null,
      hoan_canh_xuat_hien_khac: null,
      don_vi_thoi_gian: null,
      thoi_diem_tao: '2026-11-25T02:30:00Z',
    },
  ];
}

export function initialLesionPhotos(): StoredLesionPhoto[] {
  return [
    {
      photo_id: '1',
      attachment_id: '91',
      episode_id: '21',
      location_id: '31',
      thoi_diem_chup: '2026-11-25T02:00:00Z',
      moc_tien_trien: 'start',
      diem_ngua_nrs: 4,
      diem_dau_nrs: 1,
      diem_bong_rat_nrs: 2,
      so_luong_not_san: 1,
      chi_so_auas_cuc_bo: null,
      url_anh: null,
      thoi_diem_tao: '2026-11-25T02:00:00Z',
      duong_dan_url: 'https://example.invalid/qa-lesion.jpg',
    },
    {
      photo_id: '2',
      attachment_id: '92',
      episode_id: '21',
      location_id: '31',
      thoi_diem_chup: '2026-11-25T10:00:00Z',
      moc_tien_trien: 'peak',
      diem_ngua_nrs: 8,
      diem_dau_nrs: 3,
      diem_bong_rat_nrs: 5,
      so_luong_not_san: 6,
      chi_so_auas_cuc_bo: null,
      url_anh: null,
      thoi_diem_tao: '2026-11-25T10:00:00Z',
      duong_dan_url: 'https://example.invalid/qa-lesion-referenced.jpg',
    },
  ];
}

export function initialLesionAnalyses(): StoredLesionAnalysis[] {
  return [
    {
      photo_id: '1',
      status: 'completed',
      so_luong_not_san: 1,
      chi_so_auas_cuc_bo: null,
    },
    {
      photo_id: '2',
      status: 'pending',
      so_luong_not_san: 0,
      chi_so_auas_cuc_bo: null,
    },
  ];
}
