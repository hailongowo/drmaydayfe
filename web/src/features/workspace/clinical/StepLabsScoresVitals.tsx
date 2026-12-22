import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  type Aas7LogItem,
  decodeAas7Logs,
  decodeActivityAssessment,
  decodeLabResult,
  decodeProms,
  decodeUas7CycleDetail,
  decodeUas7Cycles,
  decodeVitalSignsList,
  type Uas7CycleDetail,
  type Uas7CycleSummary,
  type VitalSignItem,
} from '@/features/records/types';
import { useToast } from '@/features/shared/ToastContext';
import { formatDateTimeVn, formatDateVn, interpretAect, interpretDlqi, interpretUas7, interpretUct } from '@/shared/dates';

type Props = {
  mode: 'scores' | 'vitals' | 'labs';
  recordId: number;
  patientId: number;
  recordType: 'CAP' | 'MAN';
  examId: number | null;
  onScoresUpdated?: (summary: { uas7?: number | null; uct?: number | null }) => void;
};

function LabFlag({ value, lo, hi }: { value: string; lo: number; hi: number }) {
  const n = Number(value);
  if (!value.trim() || Number.isNaN(n)) return null;
  if (n > hi) return <span className="flag hi">↑ Cao</span>;
  if (n < lo) return <span className="flag lo">↓ Thấp</span>;
  return null;
}

export function StepLabsScoresVitals({ mode, recordId, patientId, recordType, examId, onScoresUpdated }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const isMan = recordType === 'MAN';
  const [error, setError] = useState('');

  // Activity & PROMs (CL01-CL04) + Diaries (A88, A136)
  const [has7Days, setHas7Days] = useState<'' | 'true' | 'false'>('');
  const [uasKdt, setUasKdt] = useState('');
  const [uasDeu, setUasDeu] = useState('');
  const [uasKdeu, setUasKdeu] = useState('');
  const [actNotes, setActNotes] = useState('');
  const [uct, setUct] = useState('');
  const [aect, setAect] = useState('');
  const [dlqi, setDlqi] = useState('');
  const [cuQ2ol, setCuQ2ol] = useState('');
  const [cycles, setCycles] = useState<Uas7CycleSummary[]>([]);
  const [selectedCycleDetail, setSelectedCycleDetail] = useState<Uas7CycleDetail | null>(null);
  const [loadingCycleDetail, setLoadingCycleDetail] = useState(false);
  const [aas7Logs, setAas7Logs] = useState<Aas7LogItem[]>([]);
  const [savingAct, setSavingAct] = useState(false);
  const [savingProms, setSavingProms] = useState(false);

  // Vitals (A68, A59)
  const [vitals, setVitals] = useState<VitalSignItem[]>([]);
  const [vMeasuredAt, setVMeasuredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [vHr, setVHr] = useState('');
  const [vSys, setVSys] = useState('');
  const [vDia, setVDia] = useState('');
  const [vResp, setVResp] = useState('');
  const [vSpo2, setVSpo2] = useState('');
  const [vTemp, setVTemp] = useState('');
  const [vConscious, setVConscious] = useState('');
  const [savingVital, setSavingVital] = useState(false);

  // Labs (A92, A93)
  const [wbc, setWbc] = useState('');
  const [crp, setCrp] = useState('');
  const [totalIge, setTotalIge] = useState('');
  const [lymph, setLymph] = useState('');
  const [neut, setNeut] = useState('');
  const [plt, setPlt] = useState('');
  const [acuteTryp, setAcuteTryp] = useState('');
  const [baseTryp, setBaseTryp] = useState('');
  const [asst, setAsst] = useState('');
  const [antiTpo, setAntiTpo] = useState('');
  const [tsh, setTsh] = useState('');
  const [ft4, setFt4] = useState('');
  const [ft3, setFt3] = useState('');
  const [otherTests, setOtherTests] = useState('');
  const [otherLabNotes, setOtherLabNotes] = useState('');
  const [savingLab, setSavingLab] = useState(false);

  useEffect(() => {
    if (!examId) return;
    let active = true;
    setError('');

    if (mode === 'scores' && isMan) {
      void Promise.allSettled([
        client.get('CL01', { query: { exam_id: examId } }, decodeActivityAssessment),
        client.get('CL03', { query: { exam_id: examId } }, decodeProms),
        client.get('A88', { path: { patient_id: patientId } }, decodeUas7Cycles),
        client.get('A136', { path: { patient_id: patientId } }, decodeAas7Logs),
      ]).then(([aRes, pRes, cRes, aasRes]) => {
        if (!active) return;
        if (aRes.status === 'fulfilled') {
          const a = aRes.value;
          setHas7Days(a.hasSevenDaysData == null ? '' : a.hasSevenDaysData ? 'true' : 'false');
          setUasKdt(a.uas7WithoutMed != null ? String(a.uas7WithoutMed) : '');
          setUasDeu(a.uas7RegularMed != null ? String(a.uas7RegularMed) : '');
          setUasKdeu(a.uas7IrregularMed != null ? String(a.uas7IrregularMed) : '');
          setActNotes(a.notes ?? '');
        }
        if (pRes.status === 'fulfilled') {
          const p = pRes.value;
          setUct(p.uctScore != null ? String(p.uctScore) : '');
          setAect(p.aectScore != null ? String(p.aectScore) : '');
          setDlqi(p.dlqiScore != null ? String(p.dlqiScore) : '');
          setCuQ2ol(p.cuQ2olScore != null ? String(p.cuQ2olScore) : '');
        }
        if (cRes.status === 'fulfilled') setCycles(cRes.value);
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
          setWbc(lab.wbc != null ? String(lab.wbc) : '');
          setCrp(lab.crp != null ? String(lab.crp) : '');
          setTotalIge(lab.totalIge != null ? String(lab.totalIge) : '');
          setLymph(lab.lymphocytes != null ? String(lab.lymphocytes) : '');
          setNeut(lab.neutrophils != null ? String(lab.neutrophils) : '');
          setPlt(lab.platelets != null ? String(lab.platelets) : '');
          setAcuteTryp(lab.acuteTryptase != null ? String(lab.acuteTryptase) : '');
          setBaseTryp(lab.baselineTryptase != null ? String(lab.baselineTryptase) : '');
          setAsst(lab.asst ?? '');
          setAntiTpo(lab.antiTpo != null ? String(lab.antiTpo) : '');
          setTsh(lab.tsh != null ? String(lab.tsh) : '');
          setFt4(lab.ft4 != null ? String(lab.ft4) : '');
          setFt3(lab.ft3 != null ? String(lab.ft3) : '');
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
    if (!examId || savingAct) return;
    const body: Record<string, unknown> = { exam_id: examId };
    if (has7Days) body.has_seven_days_data = has7Days === 'true';
    if (uasKdt.trim()) body.uas7_total_without_medication = Number(uasKdt);
    if (uasDeu.trim()) body.uas7_total_with_regular_medication = Number(uasDeu);
    if (uasKdeu.trim()) body.uas7_total_with_irregular_medication = Number(uasKdeu);
    if (actNotes.trim()) body.notes = actNotes.trim();
    setSavingAct(true);
    setError('');
    try {
      const saved = await client.write('CL02', { body }, decodeActivityAssessment);
      onScoresUpdated?.({ uas7: saved.uas7WithoutMed });
      pushToast('Đã lưu đánh giá mức độ hoạt động bệnh (UAS7).', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được bảng hoạt động bệnh.'));
    } finally {
      setSavingAct(false);
    }
  }

  async function saveProms() {
    if (!examId || savingProms) return;
    const body: Record<string, unknown> = { exam_id: examId };
    if (uct.trim()) body.uct_score = Number(uct);
    if (aect.trim()) body.aect_score = Number(aect);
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
      onScoresUpdated?.({ uct: saved.uctScore });
      pushToast('Đã lưu thang điểm kiểm soát bệnh & CLCS.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được thang điểm PROMs.'));
    } finally {
      setSavingProms(false);
    }
  }

  async function addVital() {
    if (!examId || savingVital) return;
    const body: Record<string, unknown> = {
      exam_id: examId,
      thoi_diem_do: vMeasuredAt.length === 16 ? `${vMeasuredAt}:00` : vMeasuredAt,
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
    if (!examId || savingLab) return;
    const body: Record<string, unknown> = { record_id: recordId, exam_id: examId };
    const putNum = (k: string, raw: string) => {
      if (raw.trim() !== '') body[k] = Number(raw);
    };
    putNum('wbc', wbc);
    putNum('crp', crp);
    putNum('total_ige', totalIge);
    if (otherTests.trim()) body.other_tests = otherTests.trim();
    if (otherLabNotes.trim()) body.other_lab_notes = otherLabNotes.trim();

    if (isMan) {
      if (asst.trim()) body.autologous_serum_skin_test_result = asst.trim();
      putNum('anti_tpo', antiTpo);
      putNum('tsh', tsh);
      putNum('ft4', ft4);
      putNum('ft3', ft3);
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

    return (
      <div>
        {error && (
          <div className="alert err">
            <span>⚠</span>
            <div>{error}</div>
          </div>
        )}

        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">2.5a</span>Đánh giá mức độ hoạt động bệnh – UAS7 (CL01 / CL02)
            </h3>
            <button type="button" className="btn sm" disabled={savingAct} onClick={() => void saveActivity()}>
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
                <button key={o.id} type="button" className={`chip-btn ${has7Days === o.id ? 'on' : ''}`} onClick={() => setHas7Days(o.id)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid">
            <div className="fld">
              <label className="lbl" htmlFor="uas-kdt"><span>UAS7 – Không dùng thuốc</span></label>
              <div className="ig">
                <input id="uas-kdt" type="number" min={0} max={42} value={uasKdt} onChange={e => setUasKdt(e.target.value)} />
                <span className="sfx">/ 42</span>
              </div>
              {uasSev && <div className="hint"><span className={`sev ${uasSev.tone}`}>{uasSev.label}</span></div>}
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="uas-deu"><span>UAS7 – Dùng thuốc đều</span></label>
              <div className="ig">
                <input id="uas-deu" type="number" min={0} max={42} value={uasDeu} onChange={e => setUasDeu(e.target.value)} />
                <span className="sfx">/ 42</span>
              </div>
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="uas-kdeu"><span>UAS7 – Dùng thuốc không đều</span></label>
              <div className="ig">
                <input id="uas-kdeu" type="number" min={0} max={42} value={uasKdeu} onChange={e => setUasKdeu(e.target.value)} />
                <span className="sfx">/ 42</span>
              </div>
            </div>
            <div className="fld full">
              <label className="lbl" htmlFor="uas-notes"><span>Ghi chú hoạt động bệnh</span></label>
              <input id="uas-notes" type="text" value={actNotes} onChange={e => setActNotes(e.target.value)} />
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">2.5b</span>Kiểm soát bệnh &amp; Chất lượng cuộc sống – PROMs (CL03 / CL04)
            </h3>
            <button type="button" className="btn sm" disabled={savingProms} onClick={() => void saveProms()}>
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
                      <input type="number" min={0} max={16} value={uct} onChange={e => setUct(e.target.value)} />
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
                      <input type="number" min={0} max={16} value={aect} onChange={e => setAect(e.target.value)} />
                      <span className="sfx">/ 16</span>
                    </div>
                  </td>
                  <td>{aectSev ? <span className={`sev ${aectSev.tone}`}>{aectSev.label}</span> : <span className="muted">—</span>}</td>
                </tr>
                <tr>
                  <td><b>DLQI</b></td>
                  <td className="muted">CSU và CIndU</td>
                  <td>
                    <div className="ig">
                      <input type="number" min={0} max={30} value={dlqi} onChange={e => setDlqi(e.target.value)} />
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
                      <input type="number" min={0} max={100} value={cuQ2ol} onChange={e => setCuQ2ol(e.target.value)} />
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
          <div className="grid-2">
            <div>
              <div className="subh">Chu kỳ UAS7 (A88 / A86 — bấm để xem 7 ngày)</div>
              {cycles.length === 0 ? (
                <div className="muted sm">Chưa có chu kỳ UAS7 nào.</div>
              ) : (
                <div className="tblwrap">
                  <table className="tbl">
                    <thead>
                      <tr><th>Bắt đầu</th><th>Số ngày</th><th>Tổng UAS7</th><th></th></tr>
                    </thead>
                    <tbody>
                      {cycles.slice(0, 6).map(c => (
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
                          <tr><th>Ngày</th><th>Sẩn (HSS)</th><th>Ngứa (ISS)</th><th>Tổng</th><th>Thuốc</th></tr>
                        </thead>
                        <tbody>
                          {selectedCycleDetail.logs.map(log => (
                            <tr key={log.scoreId || log.scoreDate}>
                              <td>{formatDateVn(log.scoreDate)}</td>
                              <td>{log.hssScore ?? '—'}</td>
                              <td>{log.issScore ?? '—'}</td>
                              <td><b>{log.dailyScore ?? '—'}</b></td>
                              <td className="sm">{log.medicationStatus ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div>
              <div className="subh">Nhật ký phù mạch AAS7 (A136)</div>
              {aas7Logs.length === 0 ? (
                <div className="muted sm">Chưa có bản ghi AAS7 nào.</div>
              ) : (
                <div className="tblwrap">
                  <table className="tbl">
                    <thead>
                      <tr><th>Ngày</th><th>Phù mạch</th><th>Điểm</th></tr>
                    </thead>
                    <tbody>
                      {aas7Logs.slice(0, 7).map(l => (
                        <tr key={l.id}>
                          <td>{formatDateVn(l.scoreDate)}</td>
                          <td>{l.hadAngioedema === true ? 'Có' : l.hadAngioedema === false ? 'Không' : '—'}</td>
                          <td><b>{l.totalScore ?? '—'}</b></td>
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
            <span>⚠</span>
            <div>{error}</div>
          </div>
        )}
        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">4</span>Khám thực thể &amp; Sinh hiệu (A68 / A59)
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
        </section>
      </div>
    );
  }

  // mode === 'labs' (Step 5)
  return (
    <div>
      {error && (
        <div className="alert err">
          <span>⚠</span>
          <div>{error}</div>
        </div>
      )}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">5</span>Cận lâm sàng ({recordType} · A92 / A93)
          </h3>
          <button type="button" className="btn sm" disabled={savingLab} onClick={() => void saveLabs()}>
            {savingLab ? 'Đang lưu…' : 'Lưu kết quả xét nghiệm'}
          </button>
        </header>

        {isMan && (
          <div className="fld" style={{ marginBottom: 16 }}>
            <div className="lbl"><span>5.1 Test huyết thanh tự thân (ASST)</span></div>
            <div className="chips">
              {['Dương tính', 'Nghi ngờ', 'Âm tính', 'Chưa làm'].map(opt => (
                <button
                  key={opt}
                  type="button"
                  className={`chip-btn ${asst === opt ? 'on' : ''}`}
                  onClick={() => setAsst(asst === opt ? '' : opt)}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="subh">5.2 Xét nghiệm thường quy</div>
        <div className="grid">
          <div className="fld">
            <label className="lbl" htmlFor="lab-wbc">
              <span>WBC</span>
              <span className="src his">HIS</span>
              <LabFlag value={wbc} lo={4} hi={10} />
            </label>
            <div className="ig">
              <input id="lab-wbc" type="number" step="any" value={wbc} onChange={e => setWbc(e.target.value)} />
              <span className="sfx">G/L</span>
            </div>
            <div className="hint">Tham chiếu: 4–10 G/L</div>
          </div>

          <div className="fld">
            <label className="lbl" htmlFor="lab-crp">
              <span>CRP</span>
              <span className="src his">HIS</span>
              <LabFlag value={crp} lo={0} hi={5} />
            </label>
            <div className="ig">
              <input id="lab-crp" type="number" step="any" value={crp} onChange={e => setCrp(e.target.value)} />
              <span className="sfx">mg/L</span>
            </div>
            <div className="hint">Tham chiếu: 0–5 mg/L</div>
          </div>

          <div className="fld">
            <label className="lbl" htmlFor="lab-ige">
              <span>IgE toàn phần</span>
              <span className="src his">HIS</span>
              <LabFlag value={totalIge} lo={0} hi={100} />
            </label>
            <div className="ig">
              <input id="lab-ige" type="number" step="any" value={totalIge} onChange={e => setTotalIge(e.target.value)} />
              <span className="sfx">IU/mL</span>
            </div>
            <div className="hint">Tham chiếu: 0–100 IU/mL</div>
          </div>

          {isMan ? (
            <>
              <div className="fld">
                <label className="lbl" htmlFor="lab-tpo">
                  <span>Anti-TPO</span>
                  <LabFlag value={antiTpo} lo={0} hi={34} />
                </label>
                <div className="ig">
                  <input id="lab-tpo" type="number" step="any" value={antiTpo} onChange={e => setAntiTpo(e.target.value)} />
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
                  <input id="lab-tsh" type="number" step="any" value={tsh} onChange={e => setTsh(e.target.value)} />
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
                  <input id="lab-ft4" type="number" step="any" value={ft4} onChange={e => setFt4(e.target.value)} />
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
                  <input id="lab-ft3" type="number" step="any" value={ft3} onChange={e => setFt3(e.target.value)} />
                  <span className="sfx">pmol/L</span>
                </div>
                <div className="hint">Tham chiếu: 3.1–6.8 pmol/L</div>
              </div>
            </>
          ) : (
            <>
              <div className="fld">
                <label className="lbl" htmlFor="lab-lym"><span>Lymphocytes</span></label>
                <input id="lab-lym" type="number" step="any" value={lymph} onChange={e => setLymph(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-neu"><span>Neutrophils</span></label>
                <input id="lab-neu" type="number" step="any" value={neut} onChange={e => setNeut(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-plt"><span>Platelets</span></label>
                <input id="lab-plt" type="number" step="any" value={plt} onChange={e => setPlt(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-at"><span>Tryptase cấp</span></label>
                <input id="lab-at" type="number" step="any" value={acuteTryp} onChange={e => setAcuteTryp(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="lab-bt"><span>Tryptase nền</span></label>
                <input id="lab-bt" type="number" step="any" value={baseTryp} onChange={e => setBaseTryp(e.target.value)} />
              </div>
            </>
          )}

          <div className="fld">
            <label className="lbl" htmlFor="lab-other"><span>Xét nghiệm khác</span></label>
            <input id="lab-other" type="text" value={otherTests} onChange={e => setOtherTests(e.target.value)} />
          </div>
          <div className="fld full">
            <label className="lbl" htmlFor="lab-notes"><span>Ghi chú cận lâm sàng</span></label>
            <textarea id="lab-notes" rows={2} value={otherLabNotes} onChange={e => setOtherLabNotes(e.target.value)} />
          </div>
        </div>
      </section>
    </div>
  );
}
