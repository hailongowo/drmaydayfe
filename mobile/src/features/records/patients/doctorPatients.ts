import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type DoctorPatientSummary = {
  patientId: number;
  fullName: string;
  phone: string | null;
  yearOfBirth: number | null;
  gender: string | null;
};

export type DoctorPatientPage = {
  items: DoctorPatientSummary[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

export type DoctorPatientDetail = {
  patientId: number;
  fullName: string;
  dateOfBirth: string | null;
  yearOfBirth: number | null;
  gender: string | null;
  phone: string | null;
  hisCode: string | null;
  provinceCity: string | null;
  wardCommune: string | null;
  streetAddress: string | null;
  occupation: string | null;
  ethnicity: string | null;
  healthInsuranceNumber: string | null;
  healthInsuranceValidUntil: string | null;
  emergencyContactNameAndAddress: string | null;
  emergencyContactPhoneNumber: string | null;
  currentRecord: {
    recordId: number;
    recordType: string;
    status: string;
    primaryDiagnosis: string | null;
    latestUas7Score: number | null;
    latestUctScore: number | null;
  } | null;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}

function optInt(v: unknown): number | null {
  if (v == null) return null;
  return typeof v === 'number' && Number.isInteger(v) ? v : null;
}

export function decodeDoctorPatientPage(data: unknown): DoctorPatientPage {
  if (!object(data) || !Array.isArray(data.items)) throw new RequestError('malformed');
  const items: DoctorPatientSummary[] = data.items.map(row => {
    if (!object(row)) throw new RequestError('malformed');
    const patientId = positiveInt(row.patient_id);
    if (!patientId || typeof row.full_name !== 'string') throw new RequestError('malformed');
    return {
      patientId,
      fullName: row.full_name,
      phone: optStr(row.phone),
      yearOfBirth: optInt(row.year_of_birth),
      gender: optStr(row.gender),
    };
  });
  return {
    items,
    page: typeof data.page === 'number' ? data.page : 1,
    pageSize: typeof data.page_size === 'number' ? data.page_size : 20,
    totalItems: typeof data.total_items === 'number' ? data.total_items : items.length,
    totalPages: typeof data.total_pages === 'number' ? data.total_pages : 1,
  };
}

export function decodeDoctorPatientDetail(data: unknown): DoctorPatientDetail {
  if (!object(data)) throw new RequestError('malformed');
  const patientId = positiveInt(data.patient_id);
  if (!patientId || typeof data.full_name !== 'string') throw new RequestError('malformed');

  let currentRecord: DoctorPatientDetail['currentRecord'] = null;
  if (object(data.current_record)) {
    const cr = data.current_record;
    const recordId = positiveInt(cr.record_id);
    if (recordId && typeof cr.record_type === 'string') {
      const latestUas7 = object(cr.latest_uas7) ? optInt(cr.latest_uas7.latest_score) : null;
      const latestUct = object(cr.latest_uct) ? optInt(cr.latest_uct.uct_score) : null;
      currentRecord = {
        recordId,
        recordType: cr.record_type,
        status: typeof cr.status === 'string' ? cr.status : '',
        primaryDiagnosis: optStr(cr.primary_diagnosis),
        latestUas7Score: latestUas7,
        latestUctScore: latestUct,
      };
    }
  }

  return {
    patientId,
    fullName: data.full_name,
    dateOfBirth: optStr(data.date_of_birth),
    yearOfBirth: optInt(data.year_of_birth),
    gender: optStr(data.gender),
    phone: optStr(data.phone),
    hisCode: optStr(data.his_code),
    provinceCity: optStr(data.province_city),
    wardCommune: optStr(data.ward_commune),
    streetAddress: optStr(data.street_address),
    occupation: optStr(data.occupation),
    ethnicity: optStr(data.ethnicity),
    healthInsuranceNumber: optStr(data.health_insurance_number),
    healthInsuranceValidUntil: optStr(data.health_insurance_valid_until),
    emergencyContactNameAndAddress: optStr(data.emergency_contact_name_and_address),
    emergencyContactPhoneNumber: optStr(data.emergency_contact_phone_number),
    currentRecord,
  };
}
