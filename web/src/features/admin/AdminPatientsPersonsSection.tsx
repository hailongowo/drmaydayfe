import { type FormEvent, useEffect, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { OCCUPATION_LABELS } from '@/features/records/types';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';

const ADMIN_OCCUPATION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Cong nhan', label: OCCUPATION_LABELS.Cong_nhan ?? 'Công nhân' },
  { value: 'Nong dan', label: OCCUPATION_LABELS.Nong_dan ?? 'Nông dân' },
  { value: 'Hoc sinh - Sinh vien', label: OCCUPATION_LABELS.Hoc_sinh_Sinh_vien ?? 'Học sinh / Sinh viên' },
  { value: 'Can bo cong chuc', label: OCCUPATION_LABELS.Can_bo_Vien_chuc ?? 'Cán bộ / Công chức' },
  { value: 'Khac', label: OCCUPATION_LABELS.Khac ?? 'Khác' },
];

function formatOccupation(code: string | null | undefined): string {
  if (!code) return '—';
  const matched = ADMIN_OCCUPATION_OPTIONS.find(o => o.value === code);
  if (matched) return matched.label;
  return OCCUPATION_LABELS[code] ?? code;
}

type PatientSummaryRow = {
  personId: number;
  fullName: string;
  phone: string;
  occupation: string;
  ethnicity: string;
  bhyt: string;
  bhytValidUntil: string;
  emergencyNameAddress: string;
  emergencyPhone: string;
};

type PatientPiiDetail = {
  personId: number;
  fullName: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  provinceCity: string;
  wardCommune: string;
  streetAddress: string;
  occupation: string;
  ethnicity: string;
  healthInsuranceNumber: string;
  healthInsuranceValidUntil: string;
  emergencyContactNameAndAddress: string;
  emergencyContactPhoneNumber: string;
  reason: string;
};

type PersonRow = {
  personId: number;
  fullName: string;
  phone: string;
  gender: string;
  dob: string;
  provinceCity: string;
  wardCommune: string;
  streetAddress: string;
};

function decodeArr(d: unknown): Record<string, unknown>[] {
  const arr =
    isRecord(d) && Array.isArray(d.items)
      ? d.items
      : isRecord(d) && Array.isArray(d.content)
        ? d.content
        : Array.isArray(d)
          ? d
          : [];
  return arr.filter(isRecord);
}

function maskPhone(phone: string): string {
  if (!phone || phone === '—' || phone.length < 4) return '••••';
  return `${phone.slice(0, 3)}••••${phone.slice(-3)}`;
}

function maskBhyt(bhyt: string): string {
  if (!bhyt || bhyt === '—') return '—';
  if (bhyt.length <= 4) return '••••';
  return `${bhyt.slice(0, 2)}••••••${bhyt.slice(-2)}`;
}

function decodePatientDetail(d: unknown, reason: string): PatientPiiDetail {
  const r = isRecord(d) ? d : {};
  return {
    personId: Number(r.person_id ?? r.patient_id ?? 0),
    fullName: String(r.full_name ?? '—'),
    phoneNumber: String(r.phone_number ?? '—'),
    dateOfBirth: r.date_of_birth != null ? String(r.date_of_birth) : '—',
    gender: String(r.gender ?? '—'),
    provinceCity: String(r.province_city ?? ''),
    wardCommune: String(r.ward_commune ?? ''),
    streetAddress: String(r.street_address ?? ''),
    occupation: String(r.occupation ?? ''),
    ethnicity: String(r.ethnicity ?? ''),
    healthInsuranceNumber: String(r.health_insurance_number ?? ''),
    healthInsuranceValidUntil: String(r.health_insurance_valid_until ?? ''),
    emergencyContactNameAndAddress: String(r.emergency_contact_name_and_address ?? ''),
    emergencyContactPhoneNumber: String(r.emergency_contact_phone_number ?? ''),
    reason,
  };
}

export function AdminPatientsPersonsSection() {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [subTab, setSubTab] = useState<'patients' | 'persons'>('patients');
  const [keyword, setKeyword] = useState('');
  const [patients, setPatients] = useState<PatientSummaryRow[]>([]);
  const [persons, setPersons] = useState<PersonRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Real PII reveal via ADM_PAT_GET
  const [revealedPii, setRevealedPii] = useState<Record<number, PatientPiiDetail>>({});
  const [piiPromptId, setPiiPromptId] = useState<number | null>(null);
  const [piiReason, setPiiReason] = useState('');
  const [piiBusy, setPiiBusy] = useState(false);
  const [viewPiiDetail, setViewPiiDetail] = useState<PatientPiiDetail | null>(null);

  // Create Patient modal (A4)
  const [showCreatePatient, setShowCreatePatient] = useState(false);
  const [cpSearch, setCpSearch] = useState('');
  const [cpCandidates, setCpCandidates] = useState<PersonRow[]>([]);
  const [cpPersonId, setCpPersonId] = useState('');
  const [cpOccupation, setCpOccupation] = useState('');
  const [cpEthnicity, setCpEthnicity] = useState('');
  const [cpBhyt, setCpBhyt] = useState('');
  const [cpBhytValidUntil, setCpBhytValidUntil] = useState('');
  const [cpEmergName, setCpEmergName] = useState('');
  const [cpEmergPhone, setCpEmergPhone] = useState('');
  const [savingPatient, setSavingPatient] = useState(false);

  // Edit Patient modal (A4)
  const [editPatientId, setEditPatientId] = useState<number | null>(null);
  const [epLoading, setEpLoading] = useState(false);
  const [epOccupation, setEpOccupation] = useState('');
  const [epEthnicity, setEpEthnicity] = useState('');
  const [epBhyt, setEpBhyt] = useState('');
  const [epBhytValidUntil, setEpBhytValidUntil] = useState('');
  const [epEmergName, setEpEmergName] = useState('');
  const [epEmergPhone, setEpEmergPhone] = useState('');

  // Create Person modal (A2)
  const [showNewPerson, setShowNewPerson] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newCitizenId, setNewCitizenId] = useState('');
  const [newGender, setNewGender] = useState('Nam');
  const [newDob, setNewDob] = useState('');
  const [newProvince, setNewProvince] = useState('');
  const [newWard, setNewWard] = useState('');
  const [newStreet, setNewStreet] = useState('');
  const [personErr, setPersonErr] = useState('');
  const [savingPerson, setSavingPerson] = useState(false);

  // Edit Person modal (A2)
  const [editPerson, setEditPerson] = useState<PersonRow | null>(null);
  const [eperName, setEperName] = useState('');
  const [eperPhone, setEperPhone] = useState('');
  const [eperDob, setEperDob] = useState('');
  const [eperGender, setEperGender] = useState('Nam');
  const [eperProvince, setEperProvince] = useState('');
  const [eperWard, setEperWard] = useState('');
  const [eperStreet, setEperStreet] = useState('');

  async function loadData(q = keyword) {
    setLoading(true);
    setError('');
    try {
      const [patRes, perRes] = await Promise.allSettled([
        client.get('ADM_PAT_LIST', { query: { keyword: q.trim() || undefined, page: 1, page_size: 50 } }, d =>
          decodeArr(d).map(r => ({
            personId: Number(r.person_id ?? r.patient_id ?? r.id ?? 0),
            fullName: String(r.full_name ?? '—'),
            phone: String(r.phone_number ?? '—'),
            occupation: String(r.occupation ?? ''),
            ethnicity: String(r.ethnicity ?? ''),
            bhyt: String(r.health_insurance_number ?? ''),
            bhytValidUntil: String(r.health_insurance_valid_until ?? ''),
            emergencyNameAddress: String(r.emergency_contact_name_and_address ?? ''),
            emergencyPhone: String(r.emergency_contact_phone_number ?? ''),
          })),
        ),
        client.get('ADM_PERSON_LIST', { query: { keyword: q.trim() || undefined, page: 1, page_size: 50 } }, d =>
          decodeArr(d).map(r => ({
            personId: Number(r.person_id ?? r.id ?? 0),
            fullName: String(r.full_name ?? '—'),
            phone: String(r.phone_number ?? '—'),
            gender: String(r.gender ?? '—'),
            dob: r.date_of_birth != null ? String(r.date_of_birth) : '—',
            provinceCity: String(r.province_city ?? ''),
            wardCommune: String(r.ward_commune ?? ''),
            streetAddress: String(r.street_address ?? ''),
          })),
        ),
      ]);
      if (patRes.status === 'fulfilled') setPatients(patRes.value);
      if (perRes.status === 'fulfilled') setPersons(perRes.value);
      if (patRes.status === 'rejected' && perRes.status === 'rejected') {
        setError(describeError(patRes.reason, 'Không tải được dữ liệu bệnh nhân / người.'));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData('');
  }, [client]);

  async function submitRevealPii(e: FormEvent) {
    e.preventDefault();
    if (piiPromptId === null || !piiReason.trim() || piiBusy) return;
    const reason = piiReason.trim();
    setPiiBusy(true);
    try {
      const detail = await client.get(
        'ADM_PAT_GET',
        { path: { person_id: piiPromptId } },
        d => decodePatientDetail(d, reason),
      );
      setRevealedPii(cur => ({ ...cur, [piiPromptId]: detail }));
      setViewPiiDetail(detail);
      setPiiPromptId(null);
      setPiiReason('');
    } catch (err) {
      pushToast(describeError(err, 'Không thể tải thông tin chi tiết bệnh nhân.'), 'err');
    } finally {
      setPiiBusy(false);
    }
  }

  async function searchPatientCandidates(q: string) {
    try {
      const list = await client.get(
        'ADM_PERSON_LIST',
        { query: { keyword: q.trim() || undefined, page: 1, page_size: 30 } },
        d =>
          decodeArr(d).map(r => ({
            personId: Number(r.person_id ?? r.id ?? 0),
            fullName: String(r.full_name ?? '—'),
            phone: String(r.phone_number ?? '—'),
            gender: String(r.gender ?? '—'),
            dob: r.date_of_birth != null ? String(r.date_of_birth) : '—',
            provinceCity: String(r.province_city ?? ''),
            wardCommune: String(r.ward_commune ?? ''),
            streetAddress: String(r.street_address ?? ''),
          })),
      );
      setCpCandidates(list);
    } catch {
      setCpCandidates([]);
    }
  }

  function openCreatePatient() {
    setShowCreatePatient(true);
    setCpSearch('');
    setCpPersonId('');
    setCpOccupation('');
    setCpEthnicity('');
    setCpBhyt('');
    setCpBhytValidUntil('');
    setCpEmergName('');
    setCpEmergPhone('');
    void searchPatientCandidates('');
  }

  async function createPatient(e: FormEvent) {
    e.preventDefault();
    if (savingPatient) return;
    if (!cpPersonId) {
      pushToast('Vui lòng chọn Hồ sơ Người để tạo bệnh nhân.', 'err');
      return;
    }
    if (cpEmergPhone.trim() && !/^[0-9]{10}$/.test(cpEmergPhone.trim())) {
      pushToast('SĐT liên hệ khẩn cấp phải gồm đúng 10 chữ số.', 'err');
      return;
    }
    setSavingPatient(true);
    try {
      await client.write(
        'ADM_PAT_CREATE',
        {
          body: {
            person_id: Number(cpPersonId),
            occupation: cpOccupation || undefined,
            ethnicity: cpEthnicity.trim() || undefined,
            health_insurance_number: cpBhyt.trim() || undefined,
            health_insurance_valid_until: cpBhytValidUntil || undefined,
            emergency_contact_name_and_address: cpEmergName.trim() || undefined,
            emergency_contact_phone_number: cpEmergPhone.trim() || undefined,
          },
        },
        () => ({}),
      );
      pushToast('Đã tạo hồ sơ bệnh nhân mới.', 'ok');
      setShowCreatePatient(false);
      void loadData();
    } catch (err) {
      pushToast(describeError(err, 'Không thể tạo hồ sơ bệnh nhân.'), 'err');
    } finally {
      setSavingPatient(false);
    }
  }

  async function openEditPatient(personId: number) {
    setEditPatientId(personId);
    setEpLoading(true);
    try {
      const existing = revealedPii[personId];
      const detail =
        existing ??
        (await client.get('ADM_PAT_GET', { path: { person_id: personId } }, d => decodePatientDetail(d, 'Cập nhật hồ sơ')));
      setEpOccupation(
        ADMIN_OCCUPATION_OPTIONS.some(o => o.value === detail.occupation) ? detail.occupation : '',
      );
      setEpEthnicity(detail.ethnicity);
      setEpBhyt(detail.healthInsuranceNumber);
      setEpBhytValidUntil(detail.healthInsuranceValidUntil);
      setEpEmergName(detail.emergencyContactNameAndAddress);
      setEpEmergPhone(detail.emergencyContactPhoneNumber);
    } catch (err) {
      pushToast(describeError(err, 'Không tải được hồ sơ bệnh nhân để chỉnh sửa.'), 'err');
      setEditPatientId(null);
    } finally {
      setEpLoading(false);
    }
  }

  async function saveEditPatient(e: FormEvent) {
    e.preventDefault();
    if (editPatientId === null || savingPatient) return;
    if (epEmergPhone.trim() && !/^[0-9]{10}$/.test(epEmergPhone.trim())) {
      pushToast('SĐT liên hệ khẩn cấp phải gồm đúng 10 chữ số.', 'err');
      return;
    }
    const body: Record<string, unknown> = {};
    if (epOccupation) body.occupation = epOccupation;
    if (epEthnicity.trim()) body.ethnicity = epEthnicity.trim();
    if (epBhyt.trim()) body.health_insurance_number = epBhyt.trim();
    if (epBhytValidUntil) body.health_insurance_valid_until = epBhytValidUntil;
    if (epEmergName.trim()) body.emergency_contact_name_and_address = epEmergName.trim();
    if (epEmergPhone.trim()) body.emergency_contact_phone_number = epEmergPhone.trim();

    if (Object.keys(body).length === 0) {
      pushToast('Vui lòng nhập ít nhất một trường cần cập nhật.', 'err');
      return;
    }

    setSavingPatient(true);
    try {
      await client.write(
        'ADM_PAT_UPDATE',
        { path: { person_id: editPatientId }, body },
        () => ({}),
      );
      pushToast(`Đã cập nhật hồ sơ BN-${editPatientId}.`, 'ok');
      const prevReason = revealedPii[editPatientId]?.reason;
      if (prevReason) {
        const refreshed = await client.get(
          'ADM_PAT_GET',
          { path: { person_id: editPatientId } },
          d => decodePatientDetail(d, prevReason),
        );
        setRevealedPii(cur => ({ ...cur, [editPatientId]: refreshed }));
        if (viewPiiDetail?.personId === editPatientId) setViewPiiDetail(refreshed);
      }
      setEditPatientId(null);
      void loadData();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật hồ sơ bệnh nhân.'), 'err');
    } finally {
      setSavingPatient(false);
    }
  }

  async function createPerson(e: FormEvent) {
    e.preventDefault();
    if (savingPerson) return;
    const trimmedPhone = newPhone.trim();
    if (!newName.trim() || !trimmedPhone) {
      setPersonErr('Vui lòng nhập Họ tên và Số điện thoại.');
      return;
    }
    if (!/^[0-9]{10}$/.test(trimmedPhone)) {
      setPersonErr('Số điện thoại phải gồm đúng 10 chữ số.');
      return;
    }
    setSavingPerson(true);
    setPersonErr('');
    try {
      // Pre-check duplicate phone via ADM_PERSON_LIST
      const matches = await client.get(
        'ADM_PERSON_LIST',
        { query: { keyword: trimmedPhone, page: 1, page_size: 20 } },
        d => decodeArr(d),
      );
      const dup = matches.find(m => String(m.phone_number ?? '').trim() === trimmedPhone);
      if (dup) {
        setPersonErr(`Số điện thoại ${trimmedPhone} đã tồn tại (Hồ sơ #${String(dup.person_id ?? '')} — ${String(dup.full_name ?? '')}).`);
        return;
      }

      await client.write(
        'ADM_PERSON_CREATE',
        {
          body: {
            full_name: newName.trim(),
            phone_number: trimmedPhone,
            citizen_id: newCitizenId.trim() || undefined,
            gender: newGender,
            date_of_birth: newDob || undefined,
            province_city: newProvince.trim() || undefined,
            ward_commune: newWard.trim() || undefined,
            street_address: newStreet.trim() || undefined,
          },
        },
        () => ({}),
      );
      pushToast('Đã tạo hồ sơ người mới.', 'ok');
      setShowNewPerson(false);
      setNewName('');
      setNewPhone('');
      setNewCitizenId('');
      setNewDob('');
      setNewProvince('');
      setNewWard('');
      setNewStreet('');
      void loadData();
    } catch (err) {
      setPersonErr(describeError(err, 'Không thể tạo hồ sơ người.'));
    } finally {
      setSavingPerson(false);
    }
  }

  function openEditPerson(p: PersonRow) {
    setEditPerson(p);
    setEperName(p.fullName === '—' ? '' : p.fullName);
    setEperPhone(p.phone === '—' ? '' : p.phone);
    setEperDob(/^\d{4}-\d{2}-\d{2}$/.test(p.dob) ? p.dob : '');
    setEperGender(p.gender === 'Nu' ? 'Nu' : 'Nam');
    setEperProvince(p.provinceCity);
    setEperWard(p.wardCommune);
    setEperStreet(p.streetAddress);
  }

  async function saveEditPerson(e: FormEvent) {
    e.preventDefault();
    if (!editPerson || savingPerson) return;
    if (eperPhone.trim() && !/^[0-9]{10}$/.test(eperPhone.trim())) {
      pushToast('Số điện thoại phải gồm đúng 10 chữ số.', 'err');
      return;
    }
    const body: Record<string, unknown> = {};
    if (eperName.trim()) body.full_name = eperName.trim();
    if (eperPhone.trim()) body.phone_number = eperPhone.trim();
    if (eperDob) body.date_of_birth = eperDob;
    if (eperGender) body.gender = eperGender;
    if (eperProvince.trim() !== editPerson.provinceCity) body.province_city = eperProvince.trim();
    if (eperWard.trim() !== editPerson.wardCommune) body.ward_commune = eperWard.trim();
    if (eperStreet.trim() !== editPerson.streetAddress) body.street_address = eperStreet.trim();

    if (Object.keys(body).length === 0) {
      pushToast('Không có thay đổi nào cần lưu.', 'default');
      setEditPerson(null);
      return;
    }

    setSavingPerson(true);
    try {
      await client.write(
        'ADM_PERSON_UPDATE',
        { path: { person_id: editPerson.personId }, body },
        () => ({}),
      );
      pushToast(`Đã cập nhật hồ sơ Người #${editPerson.personId}.`, 'ok');
      setEditPerson(null);
      void loadData();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật hồ sơ Người.'), 'err');
    } finally {
      setSavingPerson(false);
    }
  }

  const existingPatientIds = new Set(patients.map(p => p.personId));

  return (
    <div className="pane">
      <section className="card">
        <header className="card-h">
          <div className="tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`tab ${subTab === 'patients' ? 'on' : ''}`}
              onClick={() => setSubTab('patients')}
            >
              Bệnh nhân ({patients.length}) (A4)
            </button>
            <button
              type="button"
              className={`tab ${subTab === 'persons' ? 'on' : ''}`}
              onClick={() => setSubTab('persons')}
            >
              Hồ sơ Người ({persons.length}) (A2)
            </button>
          </div>
          {subTab === 'patients' ? (
            <button type="button" className="btn sm" onClick={openCreatePatient}>
              + Tạo hồ sơ Bệnh nhân
            </button>
          ) : (
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                setPersonErr('');
                setShowNewPerson(true);
              }}
            >
              + Thêm hồ sơ Người
            </button>
          )}
        </header>

        <form
          className="row"
          style={{ gap: 8, marginBottom: 12 }}
          onSubmit={e => {
            e.preventDefault();
            void loadData(keyword);
          }}
        >
          <input
            type="text"
            className="search"
            style={{ flex: 1 }}
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            placeholder="Tìm theo tên, số điện thoại…"
          />
          <button type="submit" className="btn sec sm" disabled={loading}>
            Tìm kiếm
          </button>
        </form>

        {error && (
          <div className="alert err" style={{ marginBottom: 12 }}>
            <div>{error}</div>
          </div>
        )}

        {loading ? (
          <SkeletonPlaceholder variant="list" count={5} />
        ) : subTab === 'patients' ? (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Mã BN (ẩn danh)</th>
                  <th>Họ tên</th>
                  <th>SĐT</th>
                  <th>Nghề nghiệp</th>
                  <th>BHYT</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {patients.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted sm">Không có bệnh nhân phù hợp.</td>
                  </tr>
                ) : (
                  patients.map(p => {
                    const pii = revealedPii[p.personId];
                    return (
                      <tr key={p.personId}>
                        <td><code>BN-{p.personId}</code></td>
                        <td>
                          {pii ? (
                            <>
                              <b>{pii.fullName}</b>
                              <div className="muted sm">Lý do mở: {pii.reason}</div>
                            </>
                          ) : (
                            <span className="muted">BN-{p.personId} (đã che PII)</span>
                          )}
                        </td>
                        <td>{pii ? pii.phoneNumber : maskPhone(p.phone)}</td>
                        <td className="sm">{formatOccupation(pii ? pii.occupation : p.occupation)}</td>
                        <td>
                          {pii ? (
                            <div>
                              <div>{pii.healthInsuranceNumber || '—'}</div>
                              {pii.healthInsuranceValidUntil && (
                                <div className="muted sm">HSD: {pii.healthInsuranceValidUntil}</div>
                              )}
                            </div>
                          ) : (
                            maskBhyt(p.bhyt)
                          )}
                        </td>
                        <td>
                          <div className="row" style={{ gap: 4 }}>
                            {pii ? (
                              <>
                                <button
                                  type="button"
                                  className="btn sec sm"
                                  onClick={() => setViewPiiDetail(pii)}
                                >
                                  Chi tiết PII
                                </button>
                                <button
                                  type="button"
                                  className="btn ghost sm"
                                  onClick={() =>
                                    setRevealedPii(cur => {
                                      const next = { ...cur };
                                      delete next[p.personId];
                                      return next;
                                    })
                                  }
                                >
                                  Ẩn PII
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="btn ghost sm"
                                onClick={() => {
                                  setPiiPromptId(p.personId);
                                  setPiiReason('');
                                }}
                              >
                                Xem PII
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={() => void openEditPatient(p.personId)}
                            >
                              Sửa
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Họ tên</th>
                  <th>SĐT</th>
                  <th>Giới tính</th>
                  <th>Năm sinh</th>
                  <th>Địa chỉ</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {persons.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="muted sm">Không có hồ sơ người phù hợp.</td>
                  </tr>
                ) : (
                  persons.map(p => (
                    <tr key={p.personId}>
                      <td>#{p.personId}</td>
                      <td><b>{p.fullName}</b></td>
                      <td>{p.phone}</td>
                      <td>{p.gender}</td>
                      <td>{p.dob}</td>
                      <td className="sm">
                        {[p.streetAddress, p.wardCommune, p.provinceCity].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td>
                        <button type="button" className="btn ghost sm" onClick={() => openEditPerson(p)}>
                          Sửa
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {piiPromptId !== null && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Xác nhận xem PII" onClick={() => setPiiPromptId(null)}>
          <div className="modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <h3>Xác nhận lý do xem thông tin cá nhân (PII)</h3>
            <p className="muted sm">
              Nhập lý do nghiệp vụ để truy vấn và hiển thị thông tin định danh của bệnh nhân <b>BN-{piiPromptId}</b>.
            </p>
            <form onSubmit={e => void submitRevealPii(e)}>
              <div className="fld">
                <div className="lbl"><span>Lý do truy cập PII <span className="req">*</span></span></div>
                <input
                  type="text"
                  value={piiReason}
                  onChange={e => setPiiReason(e.target.value)}
                  placeholder="Ví dụ: Đối chiếu hồ sơ BHYT theo yêu cầu…"
                  required
                />
              </div>
              <div className="acts">
                <button type="button" className="btn sec sm" onClick={() => setPiiPromptId(null)}>Hủy</button>
                <button type="submit" className="btn sm" disabled={!piiReason.trim() || piiBusy}>
                  {piiBusy ? 'Đang truy vấn…' : 'Hiển thị PII'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewPiiDetail && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Thông tin chi tiết bệnh nhân" onClick={() => setViewPiiDetail(null)}>
          <div className="modal" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
            <h3>Hồ sơ định danh BN-{viewPiiDetail.personId}</h3>
            <div className="alert info" style={{ marginBottom: 12 }}>
              <div>Lý do mở PII: <b>{viewPiiDetail.reason}</b></div>
            </div>
            <div className="grid-2" style={{ gap: 10 }}>
              <div><div className="muted sm">Họ và tên</div><b>{viewPiiDetail.fullName}</b></div>
              <div><div className="muted sm">Số điện thoại</div><b>{viewPiiDetail.phoneNumber}</b></div>
              <div><div className="muted sm">Năm sinh / Giới tính</div><span>{viewPiiDetail.dateOfBirth} · {viewPiiDetail.gender}</span></div>
              <div><div className="muted sm">Nghề nghiệp</div><span>{formatOccupation(viewPiiDetail.occupation)}</span></div>
              <div><div className="muted sm">Dân tộc</div><span>{viewPiiDetail.ethnicity || '—'}</span></div>
              <div><div className="muted sm">Số thẻ BHYT</div><code>{viewPiiDetail.healthInsuranceNumber || '—'}</code></div>
              <div><div className="muted sm">Hạn thẻ BHYT</div><span>{viewPiiDetail.healthInsuranceValidUntil || '—'}</span></div>
              <div>
                <div className="muted sm">Địa chỉ</div>
                <span>{[viewPiiDetail.streetAddress, viewPiiDetail.wardCommune, viewPiiDetail.provinceCity].filter(Boolean).join(', ') || '—'}</span>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="muted sm">Liên hệ khẩn cấp (Họ tên &amp; địa chỉ)</div>
                <span>{viewPiiDetail.emergencyContactNameAndAddress || '—'}</span>
              </div>
              <div>
                <div className="muted sm">SĐT liên hệ khẩn cấp</div>
                <span>{viewPiiDetail.emergencyContactPhoneNumber || '—'}</span>
              </div>
            </div>
            <div className="acts">
              <button
                type="button"
                className="btn sec sm"
                onClick={() => {
                  const id = viewPiiDetail.personId;
                  setViewPiiDetail(null);
                  void openEditPatient(id);
                }}
              >
                Chỉnh sửa hồ sơ BN
              </button>
              <button type="button" className="btn sm" onClick={() => setViewPiiDetail(null)}>Đóng</button>
            </div>
          </div>
        </div>
      )}

      {showCreatePatient && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Tạo hồ sơ bệnh nhân" onClick={() => setShowCreatePatient(false)}>
          <div className="modal" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
            <h3>Tạo hồ sơ Bệnh nhân (A4)</h3>
            <div className="row" style={{ gap: 6, marginBottom: 10 }}>
              <input
                type="text"
                className="search"
                style={{ flex: 1 }}
                value={cpSearch}
                onChange={e => setCpSearch(e.target.value)}
                placeholder="Tìm Hồ sơ Người theo tên hoặc SĐT…"
              />
              <button type="button" className="btn sec sm" onClick={() => void searchPatientCandidates(cpSearch)}>
                Tìm Người
              </button>
            </div>
            <form onSubmit={e => void createPatient(e)}>
              <div className="grid-2">
                <div className="fld full">
                  <div className="lbl"><span>Chọn Hồ sơ Người <span className="req">*</span></span></div>
                  <select value={cpPersonId} onChange={e => setCpPersonId(e.target.value)} required>
                    <option value="">— Chọn một người —</option>
                    {cpCandidates.map(c => {
                      const alreadyPat = existingPatientIds.has(c.personId);
                      return (
                        <option key={c.personId} value={c.personId} disabled={alreadyPat}>
                          #{c.personId} — {c.fullName} ({c.phone}){alreadyPat ? ' [Đã là BN]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="fld">
                  <div className="lbl"><span>Nghề nghiệp</span></div>
                  <select value={cpOccupation} onChange={e => setCpOccupation(e.target.value)}>
                    <option value="">— Không chọn —</option>
                    {ADMIN_OCCUPATION_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <div className="lbl"><span>Dân tộc</span></div>
                  <input type="text" value={cpEthnicity} onChange={e => setCpEthnicity(e.target.value)} placeholder="VD: Kinh" />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Số thẻ BHYT</span></div>
                  <input type="text" value={cpBhyt} onChange={e => setCpBhyt(e.target.value)} maxLength={30} />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Hạn thẻ BHYT</span></div>
                  <input type="date" value={cpBhytValidUntil} onChange={e => setCpBhytValidUntil(e.target.value)} />
                </div>
                <div className="fld full">
                  <div className="lbl"><span>Liên hệ khẩn cấp (Họ tên &amp; địa chỉ)</span></div>
                  <input type="text" value={cpEmergName} onChange={e => setCpEmergName(e.target.value)} />
                </div>
                <div className="fld">
                  <div className="lbl"><span>SĐT liên hệ khẩn cấp</span></div>
                  <input type="text" value={cpEmergPhone} onChange={e => setCpEmergPhone(e.target.value)} placeholder="10 chữ số" />
                </div>
              </div>
              <div className="acts">
                <button type="button" className="btn sec sm" onClick={() => setShowCreatePatient(false)}>Hủy</button>
                <button type="submit" className="btn sm" disabled={savingPatient}>
                  {savingPatient ? 'Đang tạo…' : 'Tạo hồ sơ BN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editPatientId !== null && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Cập nhật hồ sơ bệnh nhân" onClick={() => setEditPatientId(null)}>
          <div className="modal" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
            <h3>Cập nhật hồ sơ Bệnh nhân BN-{editPatientId}</h3>
            {epLoading ? (
              <SkeletonPlaceholder variant="card" />
            ) : (
              <form onSubmit={e => void saveEditPatient(e)}>
                <div className="grid-2">
                  <div className="fld">
                    <div className="lbl"><span>Nghề nghiệp</span></div>
                    <select value={epOccupation} onChange={e => setEpOccupation(e.target.value)}>
                      <option value="">— Giữ nguyên —</option>
                      {ADMIN_OCCUPATION_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Dân tộc</span></div>
                    <input type="text" value={epEthnicity} onChange={e => setEpEthnicity(e.target.value)} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Số thẻ BHYT</span></div>
                    <input type="text" value={epBhyt} onChange={e => setEpBhyt(e.target.value)} maxLength={30} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Hạn thẻ BHYT</span></div>
                    <input type="date" value={epBhytValidUntil} onChange={e => setEpBhytValidUntil(e.target.value)} />
                  </div>
                  <div className="fld full">
                    <div className="lbl"><span>Liên hệ khẩn cấp (Họ tên &amp; địa chỉ)</span></div>
                    <input type="text" value={epEmergName} onChange={e => setEpEmergName(e.target.value)} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>SĐT liên hệ khẩn cấp</span></div>
                    <input type="text" value={epEmergPhone} onChange={e => setEpEmergPhone(e.target.value)} placeholder="10 chữ số" />
                  </div>
                </div>
                <div className="acts">
                  <button type="button" className="btn sec sm" onClick={() => setEditPatientId(null)}>Hủy</button>
                  <button type="submit" className="btn sm" disabled={savingPatient}>
                    {savingPatient ? 'Đang lưu…' : 'Lưu thay đổi'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showNewPerson && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Thêm hồ sơ người" onClick={() => setShowNewPerson(false)}>
          <div className="modal" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
            <h3>Thêm hồ sơ Người (A2)</h3>
            {personErr && (
              <div className="alert err" style={{ marginBottom: 10 }}>
                <div>{personErr}</div>
              </div>
            )}
            <form onSubmit={e => void createPerson(e)}>
              <div className="grid-2">
                <div className="fld">
                  <div className="lbl"><span>Họ tên <span className="req">*</span></span></div>
                  <input type="text" value={newName} onChange={e => setNewName(e.target.value)} required />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Số điện thoại <span className="req">*</span></span></div>
                  <input type="text" value={newPhone} onChange={e => setNewPhone(e.target.value)} placeholder="10 chữ số" required />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Số CCCD / CMND</span></div>
                  <input type="text" value={newCitizenId} onChange={e => setNewCitizenId(e.target.value)} placeholder="Tùy chọn" />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Giới tính</span></div>
                  <select value={newGender} onChange={e => setNewGender(e.target.value)}>
                    <option value="Nam">Nam</option>
                    <option value="Nu">Nữ</option>
                  </select>
                </div>
                <div className="fld">
                  <div className="lbl"><span>Ngày sinh</span></div>
                  <input type="date" value={newDob} onChange={e => setNewDob(e.target.value)} />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Tỉnh / Thành phố</span></div>
                  <input type="text" value={newProvince} onChange={e => setNewProvince(e.target.value)} />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Phường / Xã</span></div>
                  <input type="text" value={newWard} onChange={e => setNewWard(e.target.value)} />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Số nhà, đường</span></div>
                  <input type="text" value={newStreet} onChange={e => setNewStreet(e.target.value)} />
                </div>
              </div>
              <div className="acts">
                <button type="button" className="btn sec sm" onClick={() => setShowNewPerson(false)}>Hủy</button>
                <button type="submit" className="btn sm" disabled={savingPerson}>
                  {savingPerson ? 'Đang lưu…' : 'Tạo hồ sơ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editPerson && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Cập nhật hồ sơ người" onClick={() => setEditPerson(null)}>
          <div className="modal" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
            <h3>Cập nhật hồ sơ Người #{editPerson.personId}</h3>
            <form onSubmit={e => void saveEditPerson(e)}>
              <div className="grid-2">
                <div className="fld">
                  <div className="lbl"><span>Họ tên <span className="req">*</span></span></div>
                  <input type="text" value={eperName} onChange={e => setEperName(e.target.value)} required />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Số điện thoại</span></div>
                  <input type="text" value={eperPhone} onChange={e => setEperPhone(e.target.value)} placeholder="10 chữ số" />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Giới tính</span></div>
                  <select value={eperGender} onChange={e => setEperGender(e.target.value)}>
                    <option value="Nam">Nam</option>
                    <option value="Nu">Nữ</option>
                  </select>
                </div>
                <div className="fld">
                  <div className="lbl"><span>Ngày sinh</span></div>
                  <input type="date" value={eperDob} onChange={e => setEperDob(e.target.value)} />
                  {editPerson.dob !== '—' && !eperDob && (
                    <div className="hint">Năm sinh hiện tại: {editPerson.dob} (chỉ nhập nếu đổi ngày sinh đầy đủ)</div>
                  )}
                </div>
                <div className="fld">
                  <div className="lbl"><span>Tỉnh / Thành phố</span></div>
                  <input type="text" value={eperProvince} onChange={e => setEperProvince(e.target.value)} />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Phường / Xã</span></div>
                  <input type="text" value={eperWard} onChange={e => setEperWard(e.target.value)} />
                </div>
                <div className="fld full">
                  <div className="lbl"><span>Số nhà, đường</span></div>
                  <input type="text" value={eperStreet} onChange={e => setEperStreet(e.target.value)} />
                </div>
              </div>
              <div className="acts">
                <button type="button" className="btn sec sm" onClick={() => setEditPerson(null)}>Hủy</button>
                <button type="submit" className="btn sm" disabled={savingPerson}>
                  {savingPerson ? 'Đang lưu…' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
