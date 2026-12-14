import { emptyVitalsDraft, validateVitalsDraft } from './vitals';

describe('vitals validation (P618 / G27)', () => {
  test('rejects SpO2 > 100, diastolic >= systolic, and empty measurements; accepts comma decimals', () => {
    const empty = validateVitalsDraft(101, emptyVitalsDraft());
    expect(empty.valid).toBe(false);
    expect(empty.emptyValues).toBe(true);

    const bad = validateVitalsDraft(101, {
      ...emptyVitalsDraft(),
      systolicBp: '120',
      diastolicBp: '120',
      oxygenSaturation: '101',
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.diastolicBp).toBeTruthy();
    expect(bad.errors.oxygenSaturation).toBeTruthy();

    const ok = validateVitalsDraft(101, {
      ...emptyVitalsDraft(),
      heartRate: '78',
      systolicBp: '120',
      diastolicBp: '80',
      oxygenSaturation: '98,5',
      temperature: '37,2',
    });
    expect(ok.valid).toBe(true);
    expect(ok.body).toMatchObject({
      exam_id: '101',
      mach_lan_phut: 78,
      huyet_ap_tam_thu: 120,
      huyet_ap_tam_truong: 80,
      spo2_phan_tram: 98.5,
      temperature: 37.2,
    });
    // G27: organ abnormality fields are omitted
    expect(ok.body).not.toHaveProperty('co_bat_thuong_co_quan');
  });
});
