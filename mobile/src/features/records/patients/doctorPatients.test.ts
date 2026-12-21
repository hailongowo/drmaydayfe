import { decodeDoctorPatientDetail, decodeDoctorPatientPage } from './doctorPatients';

describe('doctor patient directory (F50–F51)', () => {
  test('decodes search page and patient detail with BHYT & current_record', () => {
    const page = decodeDoctorPatientPage({
      items: [
        { patient_id: 12, full_name: 'Nguyễn Văn A', phone: '0912345678', year_of_birth: 1995, gender: 'Nam' },
      ],
      page: 1,
      page_size: 20,
      total_items: 1,
      total_pages: 1,
    });
    expect(page.items).toHaveLength(1);
    expect(page.items[0].patientId).toBe(12);

    const detail = decodeDoctorPatientDetail({
      patient_id: 12,
      full_name: 'Nguyễn Văn A',
      date_of_birth: '1995-05-01',
      year_of_birth: 1995,
      gender: 'Nam',
      phone: '0912345678',
      his_code: 'HIS-001',
      health_insurance_number: 'DN4010012345678',
      health_insurance_valid_until: '2027-12-31',
      current_record: {
        record_id: 16,
        record_type: 'MAN',
        status: 'in_progress',
        primary_diagnosis: 'CSU',
        latest_uas7: { latest_score: 18 },
        latest_uct: { uct_score: 11 },
      },
    });
    expect(detail.healthInsuranceNumber).toBe('DN4010012345678');
    expect(detail.currentRecord?.latestUas7Score).toBe(18);
    expect(detail.currentRecord?.latestUctScore).toBe(11);
  });
});
