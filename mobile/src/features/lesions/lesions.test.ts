import {
  decodeLesionDetailList,
  decodeWhealCharacteristics,
  validateLesionDraft,
} from './lesions';

describe('P807 lesions', () => {
  test('decodes wheal characteristics catalog (A133)', () => {
    const list = decodeWhealCharacteristics([
      { wheal_characteristic_id: 1, characteristic_name: 'Sẩn đỏ', description: 'Viền rõ' },
    ]);
    expect(list).toEqual([{ id: 1, name: 'Sẩn đỏ', description: 'Viền rõ' }]);
  });

  test('decodes lesion detail list (A67)', () => {
    const list = decodeLesionDetailList([
      {
        lesion_detail_id: 10,
        exam_id: 5,
        record_type: 'CAP',
        location: 'Cánh tay',
        lesion_type: 'Sẩn phù',
        maximum_size_mm: 15,
        associated_angioedema: false,
      },
    ]);
    expect(list[0]).toMatchObject({
      lesionDetailId: 10,
      examId: 5,
      recordType: 'CAP',
      location: 'Cánh tay',
      maximumSizeMm: 15,
      associatedAngioedema: false,
    });
  });

  test('validates CAP vs MAN lesion drafts separately', () => {
    const cap = validateLesionDraft('CAP', {
      location: 'Lưng',
      lesionType: 'Sẩn phù',
      maximumSizeMm: '12',
      averageDuration: '6',
      whealCount: '10',
      associatedAngioedema: 'true',
      whealCharacteristicId: '99',
      size: '99',
      duration: '',
      quantity: '',
      medicationStatus: '',
    });
    expect(cap.valid).toBe(true);
    expect(cap.item).toEqual({
      location: 'Lưng',
      lesion_type: 'Sẩn phù',
      maximum_size_mm: 12,
      average_duration: 6,
      wheal_count: 10,
      associated_angioedema: true,
    });

    const man = validateLesionDraft('MAN', {
      location: 'Ignored',
      lesionType: '',
      maximumSizeMm: '',
      averageDuration: '',
      whealCount: '',
      associatedAngioedema: '',
      whealCharacteristicId: '2',
      size: '8',
      duration: '4',
      quantity: '5',
      medicationStatus: 'Đang dùng thuốc',
    });
    expect(man.valid).toBe(true);
    expect(man.item).toEqual({
      wheal_characteristic_id: '2',
      size: 8,
      duration: 4,
      quantity: 5,
      medication_status: 'Đang dùng thuốc',
    });
  });
});
