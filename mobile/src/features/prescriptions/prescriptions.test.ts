import {
  decodePrescriptionList,
  decodeStopMedication,
  validatePrescriptionForm,
  validateStopInstructions,
} from './prescriptions';

describe('prescriptions & stop instructions (P621-P625)', () => {
  test('keeps two prescriptions on the same date distinct by ID', () => {
    const list = decodePrescriptionList(10)([
      {
        prescription_id: '101',
        record_id: '10',
        exam_id: '50',
        prescribed_date: '2026-12-14',
        prescription_status: 'DANG_DIEU_TRI',
        stop_medication_next_time: false,
        items: [{ medicine_id: '1', medicine_name: 'Cetirizine', dosage: '10mg', duration: '14 ngày' }],
      },
      {
        prescription_id: '102',
        record_id: '10',
        exam_id: '51',
        prescribed_date: '2026-12-14',
        prescription_status: 'DANG_DIEU_TRI',
        stop_medication_next_time: false,
        items: [{ custom_medicine_name: 'Thuốc riêng', dosage: '1 viên', duration: '7 ngày' }],
      },
    ]);
    expect(list).toHaveLength(2);
    expect(list[0].prescriptionId).toBe('101');
    expect(list[0].examId).toBe('50');
    expect(list[1].prescriptionId).toBe('102');
    expect(list[1].examId).toBe('51');
  });

  test('validates XOR medicine_id/custom_medicine_name, required dosage/duration, and stop_medication_next_time', () => {
    const bad = validatePrescriptionForm({
      mode: 'create',
      recordId: 10,
      prescribedDate: '2026-12-14',
      status: 'DANG_DIEU_TRI',
      treatmentNotes: '',
      stopNextTime: true,
      medicationsToStop: '',
      rows: [
        { key: '1', mode: 'catalog', medicineId: '', customMedicineName: '', dosage: '', duration: '', treatmentPlanId: '' },
      ],
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThanOrEqual(4);

    const createOk = validatePrescriptionForm({
      mode: 'create',
      recordId: 10,
      examId: 50,
      prescribedDate: '2026-12-14',
      status: 'DANG_DIEU_TRI',
      treatmentNotes: '',
      stopNextTime: false,
      medicationsToStop: '',
      rows: [
        { key: '1', mode: 'catalog', medicineId: '1', customMedicineName: '', dosage: '10mg', duration: '14 ngày', treatmentPlanId: '' },
      ],
    });
    expect(createOk.valid).toBe(true);
    expect(createOk.body).toMatchObject({ record_id: 10, exam_id: 50, prescribed_date: '2026-12-14' });

    const ok = validatePrescriptionForm({
      mode: 'edit',
      recordId: 10,
      prescribedDate: '2026-12-14',
      status: 'DANG_DIEU_TRI',
      treatmentNotes: 'Uống tối',
      stopNextTime: false,
      medicationsToStop: 'Should be omitted',
      rows: [
        { key: '1', mode: 'catalog', medicineId: '1', customMedicineName: '', dosage: '10mg', duration: '14 ngày', treatmentPlanId: '9' },
        { key: '2', mode: 'custom', medicineId: '', customMedicineName: 'Thuốc ngoài', dosage: '1 viên', duration: '7 ngày', treatmentPlanId: '' },
      ],
    });
    expect(ok.valid).toBe(true);
    expect(ok.body).toMatchObject({
      prescription_status: 'DANG_DIEU_TRI',
      stop_medication_next_time: false,
      items: [
        { medicine_id: '1', dosage: '10mg', duration: '14 ngày', treatment_plan_id: '9' },
        { custom_medicine_name: 'Thuốc ngoài', dosage: '1 viên', duration: '7 ngày' },
      ],
    });
    expect(ok.body).not.toHaveProperty('medications_to_stop_before_follow_up');
    expect(ok.body).not.toHaveProperty('prescribed_date');
  });

  test('validates stop instructions: Khac requires details, non-negative integer days', () => {
    const bad = validateStopInstructions('101', [
      { key: '1', medicationToStop: 'Desloratadine', stopFromDate: '2026-12-15', durationOffDays: '-1', purpose: 'Khac', otherPurposeDetails: '' },
    ]);
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBe(2);

    const ok = validateStopInstructions('101', [
      { key: '1', medicationToStop: 'Desloratadine', stopFromDate: '2026-12-15', durationOffDays: '3', purpose: 'Khac', otherPurposeDetails: 'Theo chỉ định' },
    ]);
    expect(ok.valid).toBe(true);
    expect(ok.body).toEqual({
      prescription_id: 101,
      instructions: [
        {
          medication_to_stop: 'Desloratadine',
          stop_from_date: '2026-12-15',
          duration_off_days: 3,
          purpose: 'Khac',
          other_purpose_details: 'Theo chỉ định',
        },
      ],
    });

    const decoded = decodeStopMedication('101')({
      prescription_id: '101',
      stop_medication_next_time: true,
      instructions: [],
    });
    expect(decoded.instructions).toEqual([]);
  });
});
