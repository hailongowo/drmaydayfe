import { useEffect, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  type Aas7LogItem,
  type ActivityAssessmentData,
  decodeAas7Logs,
  decodeActivityAssessment,
  decodeLabResult,
  decodeProms,
  decodeUas7CycleDetail,
  decodeUas7Cycles,
  decodeUas7PatientScores,
  decodeVitalSignsList,
  enrichUas7CyclesWithScores,
  type Uas7CycleDetail,
  type Uas7CycleSummary,
  type VitalSignItem,
} from '@/features/records/types';
import { Icon } from '@/features/shared/Icon';
import { useToast } from '@/features/shared/ToastContext';
import {
  addDaysIso,
  formatDateTimeVn,
  formatDateVn,
  interpretAect,
  interpretDlqi,
  interpretUas7,
  interpretUct,
  todayIso,
} from '@/shared/dates';

type Props = {
  mode: 'scores' | 'vitals' | 'labs';
  recordId: number;
  patientId: number;
  recordType: 'CAP' | 'MAN';
  examId: number | null;
  isClosed?: boolean;
  onScoresUpdated?: (summary: { uas7?: number | null; uct?: number | null; dlqi?: number | null }) => void;
};

function nowDatetimeLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Converts a local datetime-local input value into an ISO-8601 OffsetDateTime with local timezone offset. */
function toOffsetDateTime(localValue: string): string {
  const dt = new Date(localValue);
  if (Number.isNaN(dt.getTime())) return new Date().toISOString();
  const pad = (n: number) => String(n).padStart(2, '0');
  const offsetMin = -dt.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const oh = pad(Math.floor(absMin / 60));
  const om = pad(absMin % 60);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}${sign}${oh}:${om}`;
}

function LabFlag({ value, lo, hi }: { value: string; lo: number; hi: number }) {
  const n = Number(value);
  if (!value.trim() || Number.isNaN(n)) return null;
  if (n > hi) {
    return (
      <span className="flag hi">
        <Icon name="arrow-up" size={11} />
        Cao
      </span>
    );
  }
  if (n < lo) {
    return (
      <span className="flag lo">
        <Icon name="arrow-down" size={11} />
        Thấp
      </span>
    );
  }
  return null;
}

function optNumField(obj: Record<string, unknown>, key: string): number | null {
  const v = obj[key];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Decode CL01/CL02 supporting both backend `hss7_wheal_*`/`iss7_itch_*` and fallback `*_total_*` keys. */
function decodeRichActivityAssessment(data: unknown): ActivityAssessmentData {
  const base = decodeActivityAssessment(data);
  if (!isRecord(data)) return base;
  return {
    ...base,
    hss7WithoutMed: optNumField(data, 'hss7_wheal_without_medication') ?? base.hss7WithoutMed,
    hss7RegularMed: optNumField(data, 'hss7_wheal_with_regular_medication') ?? base.hss7RegularMed,
    hss7IrregularMed: optNumField(data, 'hss7_wheal_with_irregular_medication') ?? base.hss7IrregularMed,
    iss7WithoutMed: optNumField(data, 'iss7_itch_without_medication') ?? base.iss7WithoutMed,
    iss7RegularMed: optNumField(data, 'iss7_itch_with_regular_medication') ?? base.iss7RegularMed,
    iss7IrregularMed: optNumField(data, 'iss7_itch_with_irregular_medication') ?? base.iss7IrregularMed,
  };
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  return m ? m[1]! : '';
}

function barColorForUas7(score: number): string {
  if (score <= 6) return '#15743d';
  if (score <= 15) return '#b9770e';
  if (score <= 27) return '#c85a17';
  return '#b72936';
}

const TRI_STATE_LAB_OPTIONS = [
  { value: 'Duong tinh', label: 'Dương tính' },
  { value: 'Am tinh', label: 'Âm tính' },
  { value: 'Chua lam', label: 'Chưa làm' },
] as const;

const BINARY_LAB_OPTIONS = [
  { value: 'Duong tinh', label: 'Dương tính' },
  { value: 'Am tinh', label: 'Âm tính' },
] as const;

export function StepLabsScoresVitals({
  mode,
  recordId,
  patientId,
  recordType,
  examId,
  isClosed = false,
  onScoresUpdated,
}: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const isMan = recordType === 'MAN';
  const [error, setError] = useState('');

  // Activity & PROMs (CL01-CL04) + Diaries (A88, A86, A91, A136)
  const [has7Days, setHas7Days] = useState<'' | 'true' | 'false'>('');
  const [hssKdt, setHssKdt] = useState('');
  const [hssDeu, setHssDeu] = useState('');
  const [hssKdeu, setHssKdeu] = useState('');
  const [issKdt, setIssKdt] = useState('');
  const [issDeu, setIssDeu] = useState('');
  const [issKdeu, setIssKdeu] = useState('');
  const [uasKdt, setUasKdt] = useState('');
  const [uasDeu, setUasDeu] = useState('');
  const [uasKdeu, setUasKdeu] = useState('');
  const [actNotes, setActNotes] = useState('');

  const [uct, setUct] = useState('');
  const [aect, setAect] = useState('');
  const [actLegacy, setActLegacy] = useState('');
  const [dlqi, setDlqi] = useState('');
  const [cuQ2ol, setCuQ2ol] = useState('');

  const [cycles, setCycles] = useState<Uas7CycleSummary[]>([]);
  const [selectedCycleDetail, setSelectedCycleDetail] = useState<Uas7CycleDetail | null>(null);
  const [loadingCycleDetail, setLoadingCycleDetail] = useState(false);
  const [editingScoreId, setEditingScoreId] = useState<number | null>(null);
  const [editHss, setEditHss] = useState('0');
  const [editIss, setEditIss] = useState('0');
  const [editMedStatus, setEditMedStatus] = useState('KHONG_DUNG_THUOC');
  const [editDailyStatus, setEditDailyStatus] = useState('HOP_LE');
  const [savingUasDay, setSavingUasDay] = useState(false);

  const [aas7Logs, setAas7Logs] = useState<Aas7LogItem[]>([]);
  const [savingAct, setSavingAct] = useState(false);
  const [savingProms, setSavingProms] = useState(false);

  // Vitals (A68, A59)
  const [vitals, setVitals] = useState<VitalSignItem[]>([]);
  const [vMeasuredAt, setVMeasuredAt] = useState(() => nowDatetimeLocal());
  const [vHr, setVHr] = useState('');
  const [vSys, setVSys] = useState('');
  const [vDia, setVDia] = useState('');
  const [vResp, setVResp] = useState('');
  const [vSpo2, setVSpo2] = useState('');
  const [vTemp, setVTemp] = useState('');
  const [vConscious, setVConscious] = useState('');
  const [savingVital, setSavingVital] = useState(false);

  // Labs (A92, A93)
  const [performedAt, setPerformedAt] = useState('');
  const [wbc, setWbc] = useState('');
  const [crp, setCrp] = useState('');
  const [totalIge, setTotalIge] = useState('');
  const [lymph, setLymph] = useState('');
  const [neut, setNeut] = useState('');
  const [plt, setPlt] = useState('');
  const [acuteTryp, setAcuteTryp] = useState('');
  const [baseTryp, setBaseTryp] = useState('');
  const [asst, setAsst] = useState('');
  const [asstDiam, setAsstDiam] = useState('');
  const [antiTpo, setAntiTpo] = useState('');
  const [tsh, setTsh] = useState('');
  const [ft4, setFt4] = useState('');
  const [ft3, setFt3] = useState('');
  const [esr1h, setEsr1h] = useState('');
  const [esr2h, setEsr2h] = useState('');
  const [eosinophils, setEosinophils] = useState('');
  const [basophils, setBasophils] = useState('');
  const [thyroidUs, setThyroidUs] = useState('');
  const [antiTpoIge, setAntiTpoIge] = useState('');
  const [batRes, setBatRes] = useState('');
  const [antiIl24Ige, setAntiIl24Ige] = useState('');
  const [anaHep2, setAnaHep2] = useState('');
  const [otherTests, setOtherTests] = useState('');
  const [otherLabNotes, setOtherLabNotes] = useState('');
  const [savingLab, setSavingLab] = useState(false);

  useEffect(() => {
    if (!examId) return;
    let active = true;
    setError('');

    if (mode === 'scores' && isMan) {
      const toDate = todayIso();
      const fromDate = addDaysIso(toDate, -6);
      void Promise.allSettled([
        client.get('CL01', { query: { exam_id: examId } }, decodeRichActivityAssessment),
        client.get('CL03', { query: { exam_id: examId } }, decodeProms),
        client.get('A88', { path: { patient_id: patientId } }, decodeUas7Cycles),
        client.get('A89', { path: { patient_id: patientId } }, decodeUas7PatientScores),
        client.get('A136', { path: { patient_id: patientId }, query: { from_date: fromDate, to_date: toDate } }, decodeAas7Logs),
      ]).then(([aRes, pRes, cRes, sRes, aasRes]) => {
        if (!active) return;
        if (aRes.status === 'fulfilled') {
          const a = aRes.value;
          setHas7Days(a.hasSevenDaysData == null ? '' : a.hasSevenDaysData ? 'true' : 'false');
          setHssKdt(a.hss7WithoutMed != null ? String(a.hss7WithoutMed) : '');
          setHssDeu(a.hss7RegularMed != null ? String(a.hss7RegularMed) : '');
          setHssKdeu(a.hss7IrregularMed != null ? String(a.hss7IrregularMed) : '');
          setIssKdt(a.iss7WithoutMed != null ? String(a.iss7WithoutMed) : '');
          setIssDeu(a.iss7RegularMed != null ? String(a.iss7RegularMed) : '');
          setIssKdeu(a.iss7IrregularMed != null ? String(a.iss7IrregularMed) : '');
          setUasKdt(a.uas7WithoutMed != null ? String(a.uas7WithoutMed) : '');
          setUasDeu(a.uas7RegularMed != null ? String(a.uas7RegularMed) : '');
          setUasKdeu(a.uas7IrregularMed != null ? String(a.uas7IrregularMed) : '');
          setActNotes(a.notes ?? '');
        }
        if (pRes.status === 'fulfilled') {
          const p = pRes.value;
          setUct(p.uctScore != null ? String(p.uctScore) : '');
          setAect(p.aectScore != null ? String(p.aectScore) : '');
          setActLegacy(p.actLegacyScore != null ? String(p.actLegacyScore) : '');
          setDlqi(p.dlqiScore != null ? String(p.dlqiScore) : '');
          setCuQ2ol(p.cuQ2olScore != null ? String(p.cuQ2olScore) : '');
        }
        if (cRes.status === 'fulfilled') {
          const patientScores = sRes.status === 'fulfilled' ? sRes.value : [];
          setCycles(enrichUas7CyclesWithScores(cRes.value, patientScores));
        }
        if (aasRes.status === 'fulfilled') setAas7Logs(aasRes.value);
      });
    } else if (mode === 'vitals') {
      void client
        .get('A68', { query: { exam_id: examId } }, decodeVitalSignsList)
        .then(list => {
          if (active) setVitals(list);
        })
        .catch(() => {});
    } else if (mode === 'labs') {
      void client
        .get('A92', { query: { exam_id: examId } }, decodeLabResult)
        .then(lab => {
          if (!active) return;
          setPerformedAt(toDatetimeLocal(lab.performedAt));
          setWbc(lab.wbc != null ? String(lab.wbc) : '');
          setCrp(lab.crp != null ? String(lab.crp) : '');
          setTotalIge(lab.totalIge != null ? String(lab.totalIge) : '');
          setLymph(lab.lymphocytes != null ? String(lab.lymphocytes) : '');
          setNeut(lab.neutrophils != null ? String(lab.neutrophils) : '');
          setPlt(lab.platelets != null ? String(lab.platelets) : '');
          setAcuteTryp(lab.acuteTryptase != null ? String(lab.acuteTryptase) : '');
          setBaseTryp(lab.baselineTryptase != null ? String(lab.baselineTryptase) : '');
          setAsst(lab.asst ?? '');
          setAsstDiam(lab.asstWhealDiameterMm != null ? String(lab.asstWhealDiameterMm) : '');
          setAntiTpo(lab.antiTpo != null ? String(lab.antiTpo) : '');
          setTsh(lab.tsh != null ? String(lab.tsh) : '');
          setFt4(lab.ft4 != null ? String(lab.ft4) : '');
          setFt3(lab.ft3 != null ? String(lab.ft3) : '');
          setEsr1h(lab.esr1h != null ? String(lab.esr1h) : '');
          setEsr2h(lab.esr2h != null ? String(lab.esr2h) : '');
          setEosinophils(lab.eosinophils != null ? String(lab.eosinophils) : '');
          setBasophils(lab.basophils != null ? String(lab.basophils) : '');
          setThyroidUs(lab.thyroidUltrasound ?? '');
          setAntiTpoIge(lab.antiTpoIgeResult ?? '');
          setBatRes(lab.basophilActivationTestResult ?? '');
          setAntiIl24Ige(lab.antiIl24IgeResult ?? '');
          setAnaHep2(lab.anaHep2Result ?? '');
          setOtherTests(lab.otherTests ?? '');
          setOtherLabNotes(lab.otherLabNotes ?? '');
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [client, examId, isMan, mode, patientId]);

  if (!examId) {
    return (
      <div className="empty">
        Chưa chọn lần khám. Vui lòng tạo hoặc chọn một lần khám ở mục <b>1. Phần lưu trữ</b> trước.
      </div>
    );
  }

  async function saveActivity() {
    if (!examId || savingAct || isClosed) return;
    const body: Record<string, unknown> = { exam_id: examId };
    if (has7Days) body.has_seven_days_data = has7Days === 'true';
    if (hssKdt.trim()) body.hss7_wheal_without_medication = Number(hssKdt);
    if (hssDeu.trim()) body.hss7_wheal_with_regular_medication = Number(hssDeu);
    if (hssKdeu.trim()) body.hss7_wheal_with_irregular_medication = Number(hssKdeu);
    if (issKdt.trim()) body.iss7_itch_without_medication = Number(issKdt);
    if (issDeu.trim()) body.iss7_itch_with_regular_medication = Number(issDeu);
    if (issKdeu.trim()) body.iss7_itch_with_irregular_medication = Number(issKdeu);
    if (uasKdt.trim()) body.uas7_total_without_medication = Number(uasKdt);
    if (uasDeu.trim()) body.uas7_total_with_regular_medication = Number(uasDeu);
    if (uasKdeu.trim()) body.uas7_total_with_irregular_medication = Number(uasKdeu);
    if (actNotes.trim()) body.notes = actNotes.trim();
    setSavingAct(true);
    setError('');
    try {
      const saved = await client.write('CL02', { body }, decodeRichActivityAssessment);
      onScoresUpdated?.({ uas7: saved.uas7WithoutMed ?? saved.uas7RegularMed ?? saved.uas7IrregularMed });
      pushToast('Đã lưu đánh giá mức độ hoạt động bệnh (HSS7 / ISS7 / UAS7).', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được bảng hoạt động bệnh.'));
    } finally {
      setSavingAct(false);
    }
  }

  async function saveProms() {
    if (!examId || savingProms || isClosed) return;
    const body: Record<string, unknown> = { exam_id: examId };
    if (uct.trim()) body.uct_score = Number(uct);
    if (aect.trim()) body.aect_score = Number(aect);
    if (actLegacy.trim()) body.act_legacy_score = Number(actLegacy);
    if (dlqi.trim()) body.dlqi_score = Number(dlqi);
    if (cuQ2ol.trim()) body.cu_q2ol_score = Number(cuQ2ol);
    if (Object.keys(body).length <= 1) {
      setError('Nhập ít nhất một thang điểm PROMs trước khi lưu.');
      return;
    }
    setSavingProms(true);
    setError('');
    try {
      const saved = await client.write('CL04', { body }, decodeProms);
      onScoresUpdated?.({ uct: saved.uctScore, dlqi: saved.dlqiScore });
      pushToast('Đã lưu thang điểm kiểm soát bệnh & CLCS.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được thang điểm PROMs.'));
    } finally {
      setSavingProms(false);
    }
  }

  async function addVital() {
    if (!examId || savingVital || isClosed) return;
    const body: Record<string, unknown> = {
      exam_id: examId,
      thoi_diem_do: toOffsetDateTime(vMeasuredAt),
    };
    if (vHr.trim()) body.mach_lan_phut = Number(vHr);
    if (vSys.trim()) body.huyet_ap_tam_thu = Number(vSys);
    if (vDia.trim()) body.huyet_ap_tam_truong = Number(vDia);
    if (vResp.trim()) body.nhip_tho_lan_phut = Number(vResp);
    if (vSpo2.trim()) body.spo2_phan_tram = Number(vSpo2);
    if (vTemp.trim()) body.temperature = Number(vTemp);
    if (vConscious.trim()) body.consciousness_level = vConscious.trim();

    setSavingVital(true);
    setError('');
    try {
      await client.write('A59', { body }, () => ({}));
      const list = await client.get('A68', { query: { exam_id: examId } }, decodeVitalSignsList);
      setVitals(list);
      setVHr('');
      setVSys('');
      setVDia('');
      setVResp('');
      setVSpo2('');
      setVTemp('');
      setVConscious('');
      pushToast('Đã thêm bản ghi sinh hiệu.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được sinh hiệu.'));
    } finally {
      setSavingVital(false);
    }
  }

  async function saveLabs() {
    if (!examId || savingLab || isClosed) return;
    if (isMan && asstDiam.trim() && asst !== 'Duong tinh') {
      setError('Chỉ nhập đường kính sẩn ASST khi kết quả ASST là Dương tính.');
      return;
    }

    const body: Record<string, unknown> = { record_id: recordId, exam_id: examId };
    const putNum = (k: string, raw: string) => {
      if (raw.trim() !== '') body[k] = Number(raw);
    };
    if (performedAt) body.performed_at = new Date(performedAt).toISOString();
    putNum('wbc', wbc);
    putNum('crp', crp);
    putNum('total_ige', totalIge);
    if (otherTests.trim()) body.other_tests = otherTests.trim();
    if (otherLabNotes.trim()) body.other_lab_notes = otherLabNotes.trim();

    if (isMan) {
      if (asst) body.autologous_serum_skin_test_result = asst;
      if (asst === 'Duong tinh') putNum('asst_wheal_diameter_mm', asstDiam);
      putNum('anti_tpo', antiTpo);
      putNum('tsh', tsh);
      putNum('ft4', ft4);
      putNum('ft3', ft3);
      putNum('esr_1h', esr1h);
      putNum('esr_2h', esr2h);
      putNum('eosinophils', eosinophils);
      putNum('basophils', basophils);
      if (thyroidUs.trim()) body.thyroid_ultrasound = thyroidUs.trim();
      if (antiTpoIge) body.anti_tpo_ige_result = antiTpoIge;
      if (batRes) body.basophil_activation_test_result = batRes;
      if (antiIl24Ige) body.anti_il24_ige_result = antiIl24Ige;
      if (anaHep2) body.ana_hep2_result = anaHep2;
    } else {
      putNum('lymphocytes', lymph);
      putNum('neutrophils', neut);
      putNum('platelets', plt);
      putNum('acute_tryptase', acuteTryp);
      putNum('baseline_tryptase', baseTryp);
    }

    setSavingLab(true);
    setError('');
    try {
      await client.write('A93', { body }, decodeLabResult);
      pushToast('Đã lưu kết quả cận lâm sàng.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được kết quả cận lâm sàng.'));
    } finally {
      setSavingLab(false);
    }
  }

  if (mode === 'scores') {
    if (!isMan) {
      return <div className="empty">Thang điểm UAS7, AAS7 và PROMs (UCT, AECT, DLQI, CU-Q2oL) áp dụng cho bệnh án MẠN.</div>;
    }
    const uasSev = interpretUas7(uasKdt ? Number(uasKdt) : null);
    const uctSev = interpretUct(uct ? Number(uct) : null);
    const aectSev = interpretAect(aect ? Number(aect) : null);
    const dlqiSev = interpretDlqi(dlqi ? Number(dlqi) : null);

    // Trend chart data (up to 8 cycles, chronological left-to-right)
    const chartCycles = [...cycles]
      .filter(c => c.totalScore != null)
      .slice(0, 8)
      .reverse();
    const aas7Total = aas7Logs.reduce((acc, l) => acc + (l.totalScore ?? 0), 0);

    return (
      <div>
        {error && (
          <div className="alert err">
            <Icon name="alert-circle" size={18} />
            <div>{error}</div>
          </div>
        )}

        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">2.5a</span>Đánh giá mức độ hoạt động bệnh – HSS7 / ISS7 / UAS7
            </h3>
            <button type="button" className="btn sm" disabled={savingAct || isClosed} onClick={() => void saveActivity()}>
              {savingAct ? 'Đang lưu…' : 'Lưu hoạt động bệnh'}
            </button>
          </header>

          <div className="fld" style={{ marginBottom: 12 }}>
            <div className="lbl"><span>Dữ liệu nhật ký 7 ngày</span><span className="src bn">BN nhập</span></div>
            <div className="chips">
              {[
                { id: 'true' as const, label: 'Đủ dữ liệu 7 ngày' },
                { id: 'false' as const, label: 'Chưa đủ dữ liệu 7 ngày' },
              ].map(o => (
                <button
                  key={o.id}
                  type="button"
                  disabled={isClosed}
                  className={`chip-btn ${has7Days === o.id ? 'on' : ''}`}
                  onClick={() => setHas7Days(o.id)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div className="tblwrap" style={{ marginBottom: 12 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Chỉ số (7 ngày)</th>
                  <th>Không dùng thuốc</th>
                  <th>Dùng thuốc đều</th>
                  <th>Dùng thuốc không đều</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>HSS7 (Sẩn phù · /21)</b></td>
                  <td><input type="number" min={0} max={21} disabled={isClosed} value={hssKdt} onChange={e => setHssKdt(e.target.value)} aria-label="HSS7 không dùng thuốc" /></td>
                  <td><input type="number" min={0} max={21} disabled={isClosed} value={hssDeu} onChange={e => setHssDeu(e.target.value)} aria-label="HSS7 dùng thuốc đều" /></td>
                  <td><input type="number" min={0} max={21} disabled={isClosed} value={hssKdeu} onChange={e => setHssKdeu(e.target.value)} aria-label="HSS7 dùng thuốc không đều" /></td>
                </tr>
                <tr>
                  <td><b>ISS7 (Ngứa · /21)</b></td>
                  <td><input type="number" min={0} max={21} disabled={isClosed} value={issKdt} onChange={e => setIssKdt(e.target.value)} aria-label="ISS7 không dùng thuốc" /></td>
                  <td><input type="number" min={0} max={21} disabled={isClosed} value={issDeu} onChange={e => setIssDeu(e.target.value)} aria-label="ISS7 dùng thuốc đều" /></td>
                  <td><input type="number" min={0} max={21} disabled={isClosed} value={issKdeu} onChange={e => setIssKdeu(e.target.value)} aria-label="ISS7 dùng thuốc không đều" /></td>
                </tr>
                <tr>
                  <td>
                    <b>UAS7 (Tổng · /42)</b>
                    {uasSev && (
                      <div style={{ marginTop: 4 }}>
                        <span className={`sev ${uasSev.tone}`}>{uasSev.label}</span>
                      </div>
                    )}
                  </td>
                  <td><input type="number" min={0} max={42} disabled={isClosed} value={uasKdt} onChange={e => setUasKdt(e.target.value)} aria-label="UAS7 không dùng thuốc" /></td>
                  <td><input type="number" min={0} max={42} disabled={isClosed} value={uasDeu} onChange={e => setUasDeu(e.target.value)} aria-label="UAS7 dùng thuốc đều" /></td>
                  <td><input type="number" min={0} max={42} disabled={isClosed} value={uasKdeu} onChange={e => setUasKdeu(e.target.value)} aria-label="UAS7 dùng thuốc không đều" /></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="fld">
            <label className="lbl" htmlFor="uas-notes"><span>Ghi chú hoạt động bệnh</span></label>
            <input id="uas-notes" type="text" disabled={isClosed} value={actNotes} onChange={e => setActNotes(e.target.value)} />
          </div>
        </section>

        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">2.5b</span>Kiểm soát bệnh &amp; Chất lượng cuộc sống – PROMs
            </h3>
            <button type="button" className="btn sm" disabled={savingProms || isClosed} onClick={() => void saveProms()}>
              {savingProms ? 'Đang lưu…' : 'Lưu thang điểm'}
            </button>
          </header>
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Thang điểm</th>
                  <th>Áp dụng</th>
                  <th style={{ width: 170 }}>Kết quả</th>
                  <th>Diễn giải</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>UCT</b></td>
                  <td className="muted">CSU và CIndU</td>
                  <td>
                    <div className="ig">
                      <input type="number" min={0} max={16} disabled={isClosed} value={uct} onChange={e => setUct(e.target.value)} />
                      <span className="sfx">/ 16</span>
                    </div>
                  </td>
                  <td>{uctSev ? <span className={`sev ${uctSev.tone}`}>{uctSev.label}</span> : <span className="muted">—</span>}</td>
                </tr>
                <tr>
                  <td><b>AECT</b></td>
                  <td className="muted">Có phù mạch</td>
                  <td>
                    <div className="ig">
                      <input type="number" min={0} max={16} disabled={isClosed} value={aect} onChange={e => setAect(e.target.value)} />
                      <span className="sfx">/ 16</span>
                    </div>
                  </td>
                  <td>{aectSev ? <span className={`sev ${aectSev.tone}`}>{aectSev.label}</span> : <span className="muted">—</span>}</td>
                </tr>
                <tr>
                  <td><b>ACT (Legacy)</b></td>
                  <td className="muted">Điểm ACT cũ (nếu có)</td>
                  <td>
                    <div className="ig">
                      <input type="number" min={0} max={25} disabled={isClosed} value={actLegacy} onChange={e => setActLegacy(e.target.value)} />
                      <span className="sfx">điểm</span>
                    </div>
                  </td>
                  <td><span className="muted sm">Lưu tương thích hồ sơ cũ</span></td>
                </tr>
                <tr>
                  <td><b>DLQI</b></td>
                  <td className="muted">CSU và CIndU</td>
                  <td>
                    <div className="ig">
                      <input type="number" min={0} max={30} disabled={isClosed} value={dlqi} onChange={e => setDlqi(e.target.value)} />
                      <span className="sfx">/ 30</span>
                    </div>
                  </td>
                  <td>{dlqiSev ? <span className={`sev ${dlqiSev.tone}`}>{dlqiSev.label}</span> : <span className="muted">—</span>}</td>
                </tr>
                <tr>
                  <td><b>CU-Q2oL</b></td>
                  <td className="muted">CSU và CIndU</td>
                  <td>
                    <div className="ig">
                      <input type="number" min={0} max={100} step="any" disabled={isClosed} value={cuQ2ol} onChange={e => setCuQ2ol(e.target.value)} />
                      <span className="sfx">điểm</span>
                    </div>
                  </td>
                  <td>{cuQ2ol ? <span className="sev n">Điểm càng cao, CLCS càng giảm</span> : <span className="muted">—</span>}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Patient self-logged UAS7 & AAS7 reference */}
        <section className="card">
          <header className="card-h">
            <h3>
              Nhật ký UAS7 &amp; AAS7 do bệnh nhân ghi trên app <span className="src bn">BN nhập</span>
            </h3>
          </header>

          {/* Inline SVG Bar Trend Chart for weekly UAS7 totals (up to 8 cycles) */}
          {chartCycles.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div className="subh" style={{ marginTop: 0 }}>Biểu đồ xu hướng UAS7 theo chu kỳ (tối đa 8 chu kỳ gần nhất)</div>
              <svg
                role="img"
                aria-label="Biểu đồ cột tổng điểm UAS7 theo chu kỳ"
                viewBox={`0 0 ${Math.max(320, chartCycles.length * 64 + 40)} 148`}
                style={{ width: '100%', maxWidth: 560, height: 148, display: 'block', background: '#fafdfc', borderRadius: 10, border: '1px solid var(--line2)' }}
              >
                {[0, 14, 28, 42].map(mark => {
                  const y = 114 - (mark / 42) * 90;
                  return (
                    <g key={mark}>
                      <line x1={32} y1={y} x2={Math.max(320, chartCycles.length * 64 + 30)} y2={y} stroke="#e3eeec" strokeDasharray="3 3" />
                      <text x={26} y={y + 4} textAnchor="end" fontSize="10" fill="#486260">{mark}</text>
                    </g>
                  );
                })}
                {chartCycles.map((c, idx) => {
                  const score = Math.min(42, Math.max(0, c.totalScore ?? 0));
                  const barH = (score / 42) * 90;
                  const x = 44 + idx * 62;
                  const y = 114 - barH;
                  return (
                    <g key={c.cycleId}>
                      <rect x={x} y={y} width={34} height={Math.max(2, barH)} rx={5} fill={barColorForUas7(score)} />
                      <text x={x + 17} y={Math.max(14, y - 4)} textAnchor="middle" fontSize="11" fontWeight="700" fill="#193937">
                        {score}
                      </text>
                      <text x={x + 17} y={132} textAnchor="middle" fontSize="9.5" fill="#486260">
                        {formatDateVn(c.startDate).slice(0, 5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          <div className="grid-2">
            <div>
              <div className="subh">Chu kỳ UAS7 (bấm để xem &amp; chỉnh sửa 7 ngày)</div>
              {cycles.length === 0 ? (
                <div className="muted sm">Chưa có chu kỳ UAS7 nào.</div>
              ) : (
                <div className="tblwrap">
                  <table className="tbl">
                    <thead>
                      <tr><th>Bắt đầu</th><th>Số ngày</th><th>Tổng UAS7</th><th></th></tr>
                    </thead>
                    <tbody>
                      {cycles.slice(0, 8).map(c => (
                        <tr key={c.cycleId} className={selectedCycleDetail?.cycleId === c.cycleId ? 'active-row' : ''}>
                          <td>{formatDateVn(c.startDate)}</td>
                          <td>{c.daysLogged ?? '—'}/7</td>
                          <td><b>{c.totalScore ?? '—'}</b></td>
                          <td>
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={() => {
                                setLoadingCycleDetail(true);
                                setEditingScoreId(null);
                                void client
                                  .get('A86', { path: { id: c.cycleId } }, decodeUas7CycleDetail)
                                  .then(det => setSelectedCycleDetail(det))
                                  .catch(() => setSelectedCycleDetail(null))
                                  .finally(() => setLoadingCycleDetail(false));
                              }}
                            >
                              Chi tiết
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {loadingCycleDetail && <div className="muted sm">Đang tải chi tiết 7 ngày…</div>}
              {selectedCycleDetail && !loadingCycleDetail && (
                <div style={{ marginTop: 10 }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                    <b className="sm">
                      Chi tiết chu kỳ #{selectedCycleDetail.cycleId} ({formatDateVn(selectedCycleDetail.startDate)} – {formatDateVn(selectedCycleDetail.endDate)})
                    </b>
                    <button type="button" className="btn ghost sm" onClick={() => setSelectedCycleDetail(null)}>
                      Đóng
                    </button>
                  </div>
                  {selectedCycleDetail.logs.length === 0 ? (
                    <div className="muted sm">Chưa có ngày chấm điểm nào trong chu kỳ này.</div>
                  ) : (
                    <div className="tblwrap">
                      <table className="tbl">
                        <thead>
                          <tr><th>Ngày</th><th>HSS</th><th>ISS</th><th>Tổng</th><th>Thuốc</th><th>Trạng thái</th><th></th></tr>
                        </thead>
                        <tbody>
                          {selectedCycleDetail.logs.map(log => {
                            const isEditing = editingScoreId === log.scoreId && log.scoreId > 0;
                            return (
                              <tr key={log.scoreId || log.scoreDate}>
                                <td>{formatDateVn(log.scoreDate)}</td>
                                <td>
                                  {isEditing ? (
                                    <select value={editHss} onChange={e => setEditHss(e.target.value)} aria-label="HSS">
                                      {[0, 1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}
                                    </select>
                                  ) : (
                                    log.hssScore ?? '—'
                                  )}
                                </td>
                                <td>
                                  {isEditing ? (
                                    <select value={editIss} onChange={e => setEditIss(e.target.value)} aria-label="ISS">
                                      {[0, 1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}
                                    </select>
                                  ) : (
                                    log.issScore ?? '—'
                                  )}
                                </td>
                                <td><b>{isEditing ? Number(editHss) + Number(editIss) : (log.dailyScore ?? '—')}</b></td>
                                <td className="sm">
                                  {isEditing ? (
                                    <input
                                      type="text"
                                      value={editMedStatus}
                                      onChange={e => setEditMedStatus(e.target.value)}
                                      style={{ minWidth: 110 }}
                                      aria-label="Trạng thái dùng thuốc"
                                    />
                                  ) : (
                                    log.medicationStatus ?? '—'
                                  )}
                                </td>
                                <td className="sm">
                                  {isEditing ? (
                                    <select value={editDailyStatus} onChange={e => setEditDailyStatus(e.target.value)} aria-label="Trạng thái ngày">
                                      <option value="HOP_LE">Hợp lệ</option>
                                      <option value="KHONG_HOP_LE">Không hợp lệ</option>
                                    </select>
                                  ) : (
                                    log.dailyStatus === 'KHONG_HOP_LE' ? 'Không hợp lệ' : log.dailyStatus === 'HOP_LE' ? 'Hợp lệ' : log.dailyStatus ?? '—'
                                  )}
                                </td>
                                <td>
                                  {isClosed ? null : isEditing ? (
                                    <div className="row" style={{ gap: 4 }}>
                                      <button
                                        type="button"
                                        className="btn sm"
                                        disabled={savingUasDay}
                                        onClick={async () => {
                                          setSavingUasDay(true);
                                          try {
                                            const body: Record<string, unknown> = {
                                              hss_score: Number(editHss),
                                              iss_score: Number(editIss),
                                              daily_status: editDailyStatus,
                                            };
                                            if (editMedStatus.trim()) {
                                              body.medication_adherence_status = editMedStatus.trim();
                                            }
                                            await client.write(
                                              'A91',
                                              { path: { uas7_score_id: log.scoreId }, body },
                                              () => ({}),
                                            );
                                            const [refreshed, cRes, sRes] = await Promise.all([
                                              client.get(
                                                'A86',
                                                { path: { id: selectedCycleDetail.cycleId } },
                                                decodeUas7CycleDetail,
                                              ),
                                              client.get('A88', { path: { patient_id: patientId } }, decodeUas7Cycles).catch(() => null),
                                              client.get('A89', { path: { patient_id: patientId } }, decodeUas7PatientScores).catch(() => []),
                                            ]);
                                            setSelectedCycleDetail(refreshed);
                                            if (cRes) setCycles(enrichUas7CyclesWithScores(cRes, sRes));
                                            setEditingScoreId(null);
                                            pushToast('Đã cập nhật điểm UAS7 ngày ' + formatDateVn(log.scoreDate), 'ok');
                                          } catch (err) {
                                            pushToast(describeError(err, 'Không thể sửa điểm UAS7.'), 'err');
                                          } finally {
                                            setSavingUasDay(false);
                                          }
                                        }}
                                      >
                                        Lưu
                                      </button>
                                      <button type="button" className="btn ghost sm" onClick={() => setEditingScoreId(null)}>
                                        Hủy
                                      </button>
                                    </div>
                                  ) : log.scoreId > 0 ? (
                                    <button
                                      type="button"
                                      className="btn ghost sm"
                                      onClick={() => {
                                        setEditingScoreId(log.scoreId);
                                        setEditHss(String(log.hssScore ?? 0));
                                        setEditIss(String(log.issScore ?? 0));
                                        setEditMedStatus(log.medicationStatus ?? 'KHONG_DUNG_THUOC');
                                        setEditDailyStatus(log.dailyStatus === 'KHONG_HOP_LE' ? 'KHONG_HOP_LE' : 'HOP_LE');
                                      }}
                                    >
                                      Sửa
                                    </button>
                                  ) : null}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="subh">
                Nhật ký phù mạch AAS7 — 7 ngày gần nhất{' '}
                {aas7Logs.length > 0 && <span className="st man" style={{ marginLeft: 6 }}>Tổng 7 ngày: {aas7Total}/84</span>}
              </div>
              {aas7Logs.length === 0 ? (
                <div className="muted sm">Chưa có bản ghi AAS7 trong 7 ngày gần nhất.</div>
              ) : (
                <div className="tblwrap">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Ngày</th>
                        <th>Phù mạch</th>
                        <th>Điểm (/12)</th>
                        <th>4 tiêu chí (Khó chịu / Sinh hoạt / Thẩm mỹ / Mức độ)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {aas7Logs.slice(0, 7).map(l => (
                        <tr key={l.id || l.scoreDate}>
                          <td>
                            {formatDateVn(l.scoreDate)}
                            {l.onsetTime && <div className="muted sm">Khởi phát: {l.onsetTime}</div>}
                          </td>
                          <td>{l.hadAngioedema === true ? 'Có' : l.hadAngioedema === false ? 'Không' : '—'}</td>
                          <td><b>{l.totalScore != null ? `${l.totalScore}/12` : '—'}</b></td>
                          <td className="sm">
                            {l.discomfortLevel ?? '—'} / {l.activityLimitation ?? '—'} / {l.appearanceImpact ?? '—'} /{' '}
                            {l.overallSeverity ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (mode === 'vitals') {
    return (
      <div>
        {error && (
          <div className="alert err">
            <Icon name="alert-circle" size={18} />
            <div>{error}</div>
          </div>
        )}
        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">4</span>Khám thực thể &amp; Sinh hiệu
            </h3>
          </header>

          {vitals.length > 0 ? (
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Thời điểm đo</th>
                    <th>Mạch</th>
                    <th>Huyết áp</th>
                    <th>Nhịp thở</th>
                    <th>SpO₂</th>
                    <th>Nhiệt độ</th>
                    <th>Tri giác</th>
                  </tr>
                </thead>
                <tbody>
                  {vitals.map(v => (
                    <tr key={v.vitalSignId}>
                      <td>{formatDateTimeVn(v.measuredAt)}</td>
                      <td>{v.heartRate != null ? `${v.heartRate} l/p` : '—'}</td>
                      <td>{v.systolicBp != null && v.diastolicBp != null ? `${v.systolicBp}/${v.diastolicBp} mmHg` : '—'}</td>
                      <td>{v.respiratoryRate != null ? `${v.respiratoryRate} l/p` : '—'}</td>
                      <td>{v.spo2 != null ? `${v.spo2}%` : '—'}</td>
                      <td>{v.temperature != null ? `${v.temperature}°C` : '—'}</td>
                      <td>{v.consciousnessLevel ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty" style={{ marginBottom: 14 }}>
              Chưa có bản ghi sinh hiệu nào trong lần khám này.
            </div>
          )}

          {!isClosed && (
            <>
              <div className="subh">Ghi nhận sinh hiệu mới</div>
              <div className="grid">
                <div className="fld">
                  <label className="lbl" htmlFor="v-dt"><span>Thời điểm đo</span></label>
                  <input id="v-dt" type="datetime-local" value={vMeasuredAt} onChange={e => setVMeasuredAt(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="v-hr"><span>Mạch</span></label>
                  <div className="ig">
                    <input id="v-hr" type="number" min={30} max={220} value={vHr} onChange={e => setVHr(e.target.value)} />
                    <span className="sfx">lần/phút</span>
                  </div>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="v-sys"><span>Huyết áp tâm thu</span></label>
                  <div className="ig">
                    <input id="v-sys" type="number" min={50} max={260} value={vSys} onChange={e => setVSys(e.target.value)} />
                    <span className="sfx">mmHg</span>
                  </div>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="v-dia"><span>Huyết áp tâm trương</span></label>
                  <div className="ig">
                    <input id="v-dia" type="number" min={30} max={160} value={vDia} onChange={e => setVDia(e.target.value)} />
                    <span className="sfx">mmHg</span>
                  </div>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="v-resp"><span>Nhịp thở</span></label>
                  <div className="ig">
                    <input id="v-resp" type="number" min={5} max={80} value={vResp} onChange={e => setVResp(e.target.value)} />
                    <span className="sfx">lần/phút</span>
                  </div>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="v-spo2"><span>SpO₂</span></label>
                  <div className="ig">
                    <input id="v-spo2" type="number" min={50} max={100} value={vSpo2} onChange={e => setVSpo2(e.target.value)} />
                    <span className="sfx">%</span>
                  </div>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="v-temp"><span>Nhiệt độ</span></label>
                  <div className="ig">
                    <input id="v-temp" type="number" min={34} max={43} step="0.1" value={vTemp} onChange={e => setVTemp(e.target.value)} />
                    <span className="sfx">°C</span>
                  </div>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="v-con"><span>Tri giác</span></label>
                  <input id="v-con" type="text" value={vConscious} onChange={e => setVConscious(e.target.value)} placeholder="VD: Tỉnh, tiếp xúc tốt" />
                </div>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                <button type="button" className="btn sm" disabled={savingVital} onClick={() => void addVital()}>
                  {savingVital ? 'Đang lưu…' : '+ Thêm sinh hiệu'}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    );
  }

  // mode === 'labs' (Step 5)
  return (
    <div>
      {error && (
        <div className="alert err">
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">5</span>Cận lâm sàng ({recordType})
          </h3>
          <button type="button" className="btn sm" disabled={savingLab || isClosed} onClick={() => void saveLabs()}>
            {savingLab ? 'Đang lưu…' : 'Lưu kết quả xét nghiệm'}
          </button>
        </header>

        <div className="grid" style={{ marginBottom: 14 }}>
          <div className="fld">
            <label className="lbl" htmlFor="lab-perf"><span>Thời điểm thực hiện xét nghiệm</span></label>
            <input id="lab-perf" type="datetime-local" disabled={isClosed} value={performedAt} onChange={e => setPerformedAt(e.target.value)} />
          </div>
        </div>

        {isMan && (
          <div className="grid" style={{ marginBottom: 16 }}>
            <div className="fld">
              <div className="lbl"><span>5.1 Test huyết thanh tự thân (ASST)</span></div>
              <div className="chips">
                {TRI_STATE_LAB_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isClosed}
                    className={`chip-btn ${asst === opt.value ? 'on' : ''}`}
                    onClick={() => {
                      const next = asst === opt.value ? '' : opt.value;
                      setAsst(next);
                      if (next !== 'Duong tinh') setAsstDiam('');
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {asst === 'Duong tinh' && (
              <div className="fld">
                <label className="lbl" htmlFor="lab-asst-mm"><span>Đường kính sẩn ASST</span></label>
                <div className="ig">
                  <input id="lab-asst-mm" type="number" min={0} step="any" disabled={isClosed} value={asstDiam} onChange={e => setAsstDiam(e.target.value)} />
                  <span className="sfx">mm</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="subh">5.2 Xét nghiệm thường quy</div>
        <div className="grid">
          <div className="fld">
            <label className="lbl" htmlFor="lab-wbc">
              <span>WBC</span>
              <LabFlag value={wbc} lo={4} hi={10} />
            </label>
            <div className="ig">
              <input id="lab-wbc" type="number" step="any" disabled={isClosed} value={wbc} onChange={e => setWbc(e.target.value)} />
              <span className="sfx">G/L</span>
            </div>
            <div className="hint">Tham chiếu: 4–10 G/L</div>
          </div>

          <div className="fld">
            <label className="lbl" htmlFor="lab-crp">
              <span>CRP</span>
              <LabFlag value={crp} lo={0} hi={5} />
            </label>
            <div className="ig">
              <input id="lab-crp" type="number" step="any" disabled={isClosed} value={crp} onChange={e => setCrp(e.target.value)} />
              <span className="sfx">mg/L</span>
            </div>
            <div className="hint">Tham chiếu: 0–5 mg/L</div>
          </div>

          <div className="fld">
            <label className="lbl" htmlFor="lab-ige">
              <span>IgE toàn phần</span>
              <LabFlag value={totalIge} lo={0} hi={100} />
            </label>
            <div className="ig">
              <input id="lab-ige" type="number" step="any" disabled={isClosed} value={totalIge} onChange={e => setTotalIge(e.target.value)} />
              <span className="sfx">IU/mL</span>
            </div>
            <div className="hint">Tham chiếu: 0–100 IU/mL</div>
          </div>

          {isMan ? (
            <>
              <div className="fld">
                <label className="lbl" htmlFor="lab-esr1"><span>Máu lắng 1h (ESR 1h)</span></label>
                <div className="ig">
                  <input id="lab-esr1" type="number" min={0} step="any" disabled={isClosed} value={esr1h} onChange={e => setEsr1h(e.target.value)} />
                  <span className="sfx">mm</span>
                </div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-esr2"><span>Máu lắng 2h (ESR 2h)</span></label>
                <div className="ig">
                  <input id="lab-esr2" type="number" min={0} step="any" disabled={isClosed} value={esr2h} onChange={e => setEsr2h(e.target.value)} />
                  <span className="sfx">mm</span>
                </div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-eo"><span>Bạch cầu ái toan (Eosinophils)</span></label>
                <input id="lab-eo" type="number" min={0} step="any" disabled={isClosed} value={eosinophils} onChange={e => setEosinophils(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-ba"><span>Bạch cầu ái kiềm (Basophils)</span></label>
                <input id="lab-ba" type="number" min={0} step="any" disabled={isClosed} value={basophils} onChange={e => setBasophils(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-tpo">
                  <span>Anti-TPO</span>
                  <LabFlag value={antiTpo} lo={0} hi={34} />
                </label>
                <div className="ig">
                  <input id="lab-tpo" type="number" step="any" disabled={isClosed} value={antiTpo} onChange={e => setAntiTpo(e.target.value)} />
                  <span className="sfx">IU/mL</span>
                </div>
                <div className="hint">Tham chiếu: 0–34 IU/mL</div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-tsh">
                  <span>TSH</span>
                  <LabFlag value={tsh} lo={0.27} hi={4.2} />
                </label>
                <div className="ig">
                  <input id="lab-tsh" type="number" step="any" disabled={isClosed} value={tsh} onChange={e => setTsh(e.target.value)} />
                  <span className="sfx">μU/mL</span>
                </div>
                <div className="hint">Tham chiếu: 0.27–4.2 μU/mL</div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-ft4">
                  <span>FT4</span>
                  <LabFlag value={ft4} lo={12} hi={22} />
                </label>
                <div className="ig">
                  <input id="lab-ft4" type="number" step="any" disabled={isClosed} value={ft4} onChange={e => setFt4(e.target.value)} />
                  <span className="sfx">pmol/L</span>
                </div>
                <div className="hint">Tham chiếu: 12–22 pmol/L</div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-ft3">
                  <span>FT3</span>
                  <LabFlag value={ft3} lo={3.1} hi={6.8} />
                </label>
                <div className="ig">
                  <input id="lab-ft3" type="number" step="any" disabled={isClosed} value={ft3} onChange={e => setFt3(e.target.value)} />
                  <span className="sfx">pmol/L</span>
                </div>
                <div className="hint">Tham chiếu: 3.1–6.8 pmol/L</div>
              </div>
              <div className="fld full">
                <label className="lbl" htmlFor="lab-thus"><span>Siêu âm tuyến giáp</span></label>
                <input id="lab-thus" type="text" disabled={isClosed} value={thyroidUs} onChange={e => setThyroidUs(e.target.value)} placeholder="Kết quả siêu âm tuyến giáp…" />
              </div>

              <div className="fld">
                <label className="lbl" htmlFor="lab-tpoige"><span>IgE kháng TPO</span></label>
                <select id="lab-tpoige" disabled={isClosed} value={antiTpoIge} onChange={e => setAntiTpoIge(e.target.value)}>
                  <option value="">— Chọn —</option>
                  {TRI_STATE_LAB_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-bat"><span>Test hoạt hóa bạch cầu ái kiềm (BAT)</span></label>
                <select id="lab-bat" disabled={isClosed} value={batRes} onChange={e => setBatRes(e.target.value)}>
                  <option value="">— Chọn —</option>
                  {TRI_STATE_LAB_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-il24"><span>IgE kháng IL-24</span></label>
                <select id="lab-il24" disabled={isClosed} value={antiIl24Ige} onChange={e => setAntiIl24Ige(e.target.value)}>
                  <option value="">— Chọn —</option>
                  {TRI_STATE_LAB_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-ana"><span>ANA (Hep-2)</span></label>
                <select id="lab-ana" disabled={isClosed} value={anaHep2} onChange={e => setAnaHep2(e.target.value)}>
                  <option value="">— Chọn —</option>
                  {BINARY_LAB_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="fld">
                <label className="lbl" htmlFor="lab-lym"><span>Lymphocytes</span></label>
                <input id="lab-lym" type="number" step="any" disabled={isClosed} value={lymph} onChange={e => setLymph(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-neu"><span>Neutrophils</span></label>
                <input id="lab-neu" type="number" step="any" disabled={isClosed} value={neut} onChange={e => setNeut(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-plt"><span>Platelets</span></label>
                <input id="lab-plt" type="number" step="any" disabled={isClosed} value={plt} onChange={e => setPlt(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-at"><span>Tryptase cấp</span></label>
                <input id="lab-at" type="number" step="any" disabled={isClosed} value={acuteTryp} onChange={e => setAcuteTryp(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-bt"><span>Tryptase nền</span></label>
                <input id="lab-bt" type="number" step="any" disabled={isClosed} value={baseTryp} onChange={e => setBaseTryp(e.target.value)} />
              </div>
            </>
          )}

          <div className="fld">
            <label className="lbl" htmlFor="lab-other"><span>Xét nghiệm khác</span></label>
            <input id="lab-other" type="text" disabled={isClosed} value={otherTests} onChange={e => setOtherTests(e.target.value)} />
          </div>
          <div className="fld full">
            <label className="lbl" htmlFor="lab-notes"><span>Ghi chú cận lâm sàng</span></label>
            <textarea id="lab-notes" rows={2} disabled={isClosed} value={otherLabNotes} onChange={e => setOtherLabNotes(e.target.value)} />
          </div>
        </div>
      </section>
    </div>
  );
}
