import { describe, expect, it } from 'vitest';

import {
  decodeAnswerImages,
  decodeMedicalRecord,
  decodeUas7Cycles,
  decodeUas7PatientScores,
  enrichUas7CyclesWithScores,
  PRE_VISIT_ADHERENCE_LABELS,
  PRE_VISIT_REASON_LABELS,
  PRE_VISIT_RESPONSE_LABELS,
  preservePatientName,
  readDuration,
  writeDuration,
} from './types';

describe('web records decoders & critical contract fixes', () => {
  it('decodes AI02 nested attachment.file_url and attachment.file_name', () => {
    const items = decodeAnswerImages([
      {
        id: 12,
        option_value: 'co',
        attachment: {
          attachment_id: 77,
          file_url: 'https://cdn.example.com/img.jpg?sig=1',
          file_name: 'lesion.jpg',
        },
      },
    ]);
    expect(items).toEqual([
      { id: 12, imageUrl: 'https://cdn.example.com/img.jpg?sig=1', fileName: 'lesion.jpg' },
    ]);
  });

  it('parses and formats ISO-8601 durations for A76', () => {
    expect(readDuration('PT30M')).toEqual({ amount: 30, unit: 'M' });
    expect(readDuration('PT2H')).toEqual({ amount: 2, unit: 'H' });
    expect(readDuration('P3D')).toEqual({ amount: 3, unit: 'D' });
    expect(readDuration('PT72H')).toEqual({ amount: 3, unit: 'D' });
    expect(readDuration('30 phút')).toBeNull();
    expect(writeDuration(30, 'M')).toBe('PT30M');
    expect(writeDuration(2, 'H')).toBe('PT2H');
    expect(writeDuration(3, 'D')).toBe('P3D');
  });

  it('enriches A88 UAS7 cycles with totalScore summed from A89 daily scores', () => {
    const cycles = decodeUas7Cycles([
      {
        cycle_id: 10,
        start_date: '2026-12-01',
        end_date: '2026-12-07',
        cycle_status: 'HOAN_THANH',
        eligible_day_count: 2,
      },
      {
        cycle_id: 11,
        start_date: '2026-12-08',
        end_date: '2026-12-14',
        cycle_status: 'DANG_THEO_DOI',
        eligible_day_count: 0,
      },
    ]);
    const scores = decodeUas7PatientScores([
      { uas7_id: 1, cycle_id: 10, score_date: '2026-12-01', hss_score: 2, iss_score: 3, total_score: 5, daily_status: 'HOP_LE' },
      { uas7_id: 2, cycle_id: 10, score_date: '2026-12-02', hss_score: 1, iss_score: 2, total_score: 3, daily_status: 'HOP_LE' },
    ]);
    const enriched = enrichUas7CyclesWithScores(cycles, scores);
    expect(enriched[0]?.totalScore).toBe(8);
    expect(enriched[0]?.daysLogged).toBe(2);
    expect(enriched[1]?.totalScore).toBeNull();
  });

  it('preserves existing patient fullName when BE omits full_name (BE-10)', () => {
    const updated = decodeMedicalRecord({
      record_id: 5,
      patient_id: 42,
      record_type: 'CAP',
      status: 'completed',
    });
    expect(updated.fullName).toBe('Bệnh nhân #42');
    expect(preservePatientName(updated, 'Nguyễn Văn A').fullName).toBe('Nguyễn Văn A');
    expect(preservePatientName(updated, 'Bệnh nhân #42').fullName).toBe('Bệnh nhân #42');
  });

  it('maps all 15 BE pre-visit report B.9 slugs to Vietnamese labels', () => {
    expect(Object.keys(PRE_VISIT_ADHERENCE_LABELS).sort()).toEqual([
      'dung_deu',
      'dung_khong_deu',
      'khong_duoc_ke_don',
      'tu_dung_thuoc',
    ]);
    expect(Object.keys(PRE_VISIT_REASON_LABELS).sort()).toEqual([
      'dung_khong_do',
      'khac',
      'khong_mua_duoc',
      'quen_uong',
      'tac_dung_phu',
      'tu_dung_giam_lieu',
    ]);
    expect(Object.keys(PRE_VISIT_RESPONSE_LABELS).sort()).toEqual([
      'do_mot_phan',
      'do_nhieu',
      'het_trieu_chung',
      'khong_do',
      'nang_hon',
    ]);
  });
});
