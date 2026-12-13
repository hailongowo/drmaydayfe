export const allergyFields = {
  thuc_an_nghi_ngo: 'suspected_food',
  thuc_an_thoi_gian: 'food_exposure_duration',
  thuc_an_tung_bi: 'previous_food_reaction',
  thuc_an_loai_tien_su: 'food_history_type',
  thuc_an_tien_su_ghi_ro: 'food_history_details',
  thuoc_nghi_ngo: 'suspected_medication',
  thuoc_thoi_gian: 'medication_exposure_duration',
  thuoc_tung_bi: 'previous_medication_reaction',
  thuoc_loai_tien_su: 'medication_history_type',
  thuoc_tien_su_ghi_ro: 'medication_history_details',
  con_trung_nghi_ngo: 'suspected_insect',
  con_trung_thoi_gian: 'insect_exposure_duration',
  con_trung_tung_bi: 'previous_insect_reaction',
  con_trung_loai_tien_su: 'insect_history_type',
  con_trung_tien_su_ghi_ro: 'insect_history_details',
  khac_nghi_ngo: 'other_suspected_trigger',
  khac_thoi_gian: 'other_symptom_duration',
  khac_tung_bi: 'previous_other_trigger_reaction',
  khac_loai_tien_su: 'other_trigger_history_type',
  khac_tien_su_ghi_ro: 'other_trigger_history_details',
};

export const previousEpisodeFields = {
  tung_co_dot_tuong_tu: 'had_similar_previous_episodes',
  tuoi_khoi_phat: 'age_at_onset',
  so_dot_truoc: 'previous_episode_count',
  kieu_dien_bien: 'episode_course',
  so_lan_nhap_vien: 'hospitalization_count',
  thoi_gian_tu_dot_gan_nhat: 'time_since_last_episode',
  dien_bien_cac_dot_truoc: 'previous_episode_course',
};

export const infectionFields = {
  ho_hap_ho: 'cough',
  ho_hap_dau_hong: 'sore_throat',
  ho_hap_hat_hoi: 'sneezing',
  ho_hap_so_mui: 'runny_nose',
  ho_hap_thoi_gian: 'respiratory_symptom_duration',
  ho_hap_khoang_cach: 'respiratory_symptom_interval',
  tiet_nieu_tieu_rat: 'burning_urination',
  tiet_nieu_tieu_buot: 'painful_urination',
  tiet_nieu_thoi_gian: 'urinary_symptom_duration',
  tiet_nieu_khoang_cach: 'urinary_symptom_interval',
  da_mun: 'acne',
  da_nhot: 'skin_abscess',
  da_thoi_gian: 'skin_symptom_duration',
  da_khoang_cach: 'skin_symptom_interval',
  khac_ghi_ro: 'other_infection_details',
  khac_thoi_gian: 'other_symptom_duration',
  khac_khoang_cach: 'other_symptom_interval',
};

export function toClinicalWire(body: { record_id: string }, fields: Record<string, string>) {
  return { record_id: Number(body.record_id), ...Object.fromEntries(
    Object.entries(body).filter(([key]) => Object.hasOwn(fields, key)).map(([key, value]) => [fields[key], value]),
  ) };
}

export function fromClinicalWire(data: Record<string, unknown>, fields: Record<string, string>) {
  return { ...data, ...Object.fromEntries(
    Object.entries(fields).filter(([, wireKey]) => Object.hasOwn(data, wireKey)).map(([key, wireKey]) => [key, data[wireKey]]),
  ) };
}
