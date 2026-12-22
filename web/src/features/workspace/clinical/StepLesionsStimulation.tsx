import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeLesionDetail,
  decodeLesionDetailList,
  decodeStimulationSession,
  decodeTestTypes,
  decodeWhealCharacteristics,
  type LesionDetailItem,
  type StimulationSession,
  type TestTypeItem,
  type WhealCharacteristic,
} from '@/features/records/types';
import { useToast } from '@/features/shared/ToastContext';

type Props = {
  mode: 'lesions' | 'stimulation';
  recordId: number;
  recordType: 'CAP' | 'MAN';
  examId: number | null;
  isResponsibleDoctor: boolean;
};

export function StepLesionsStimulation({ mode, recordId, recordType, examId, isResponsibleDoctor }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const isMan = recordType === 'MAN';

  // Exam findings (A77 / A80)
  const [hasWheals, setHasWheals] = useState<'' | 'true' | 'false'>('');
  const [hasAngio, setHasAngio] = useState<'' | 'true' | 'false'>('');
  const [spontaneousPredom, setSpontaneousPredom] = useState<'' | 'true' | 'false'>('');
  const [followUpDiag, setFollowUpDiag] = useState('');
  const [whealLocations, setWhealLocations] = useState('');
  const [skinSymp, setSkinSymp] = useState('');
  const [respSymp, setRespSymp] = useState('');
  const [cardioSymp, setCardioSymp] = useState('');
  const [giSymp, setGiSymp] = useState('');
  const [savingFindings, setSavingFindings] = useState(false);

  // Lesions (A133, A67, A58, A74, A63)
  const [catalog, setCatalog] = useState<WhealCharacteristic[]>([]);
  const [lesions, setLesions] = useState<LesionDetailItem[]>([]);
  const [editingLesionId, setEditingLesionId] = useState<number | null>(null);
  const [lLoc, setLLoc] = useState('');
  const [lType, setLType] = useState('');
  const [lMaxSize, setLMaxSize] = useState('');
  const [lAvgDur, setLAvgDur] = useState('');
  const [lCount, setLCount] = useState('');
  const [lAngio, setLAngio] = useState<'' | 'true' | 'false'>('');
  const [lCharId, setLCharId] = useState('');
  const [lSize, setLSize] = useState('');
  const [lDur, setLDur] = useState('');
  const [lQty, setLQty] = useState('');
  const [lMedStatus, setLMedStatus] = useState('');
  const [savingLesion, setSavingLesion] = useState(false);

  // Stimulation (A119, A124, A125, A121, A122, A123)
  const [testTypes, setTestTypes] = useState<TestTypeItem[]>([]);
  const [session, setSession] = useState<StimulationSession | null>(null);
  const [antiDisc, setAntiDisc] = useState<'' | 'true' | 'false'>('');
  const [antiDays, setAntiDays] = useState('');
  const [cortDisc, setCortDisc] = useState<'' | 'true' | 'false'>('');
  const [cortDays, setCortDays] = useState('');
  const [savingSession, setSavingSession] = useState(false);

  // Result form (A121 create / A123 edit)
  const [editingResultId, setEditingResultId] = useState<number | null>(null);
  const [resTestTypeId, setResTestTypeId] = useState('');
  const [resOutcome, setResOutcome] = useState('');
  const [resNumThresh, setResNumThresh] = useState('');
  const [resTextThresh, setResTextThresh] = useState('');
  const [resUnit, setResUnit] = useState('');
  const [resItch, setResItch] = useState('');
  const [resPain, setResPain] = useState('');
  const [resBurn, setResBurn] = useState('');
  const [resOtherTrigger, setResOtherTrigger] = useState('');
  const [savingResult, setSavingResult] = useState(false);

  const [error, setError] = useState('');

  useEffect(() => {
    if (!examId) return;
    let active = true;
    setError('');

    if (mode === 'lesions') {
      void Promise.allSettled([
        client.get('A67', { query: { exam_id: examId } }, decodeLesionDetailList),
        isMan ? client.get('A133', undefined, decodeWhealCharacteristics) : Promise.resolve([]),
      ]).then(([lesRes, catRes]) => {
        if (!active) return;
        if (lesRes.status === 'fulfilled') setLesions(lesRes.value);
        if (catRes.status === 'fulfilled') setCatalog(catRes.value);
      });
    } else if (isMan) {
      void Promise.allSettled([
        client.get('A119', undefined, decodeTestTypes),
        client.get('A124', { path: { record_id: recordId, exam_id: examId } }, decodeStimulationSession),
      ]).then(([ttRes, sessRes]) => {
        if (!active) return;
        if (ttRes.status === 'fulfilled') setTestTypes(ttRes.value);
        if (sessRes.status === 'fulfilled') {
          const s = sessRes.value;
          setSession(s);
          setAntiDisc(s.antihistamineDiscontinued == null ? '' : s.antihistamineDiscontinued ? 'true' : 'false');
          setAntiDays(s.antihistamineDiscontinuationDays != null ? String(s.antihistamineDiscontinuationDays) : '');
          setCortDisc(s.corticosteroidDiscontinued == null ? '' : s.corticosteroidDiscontinued ? 'true' : 'false');
          setCortDays(s.corticosteroidDiscontinuationDays != null ? String(s.corticosteroidDiscontinuationDays) : '');
        } else {
          setSession(null);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [client, examId, isMan, mode, recordId]);

  if (!examId) {
    return (
      <div className="empty">
        Chưa chọn lần khám. Vui lòng tạo hoặc chọn một lần khám ở mục <b>1. Phần lưu trữ</b> trước.
      </div>
    );
  }

  async function saveFindings() {
    if (!examId || savingFindings) return;
    const body: Record<string, unknown> = { exam_id: examId };
    if (isMan) {
      if (hasWheals) body.currently_has_wheals = hasWheals === 'true';
      if (hasAngio) body.currently_has_angioedema = hasAngio === 'true';
      if (spontaneousPredom) body.spontaneous_urticaria_predominant = spontaneousPredom === 'true';
      if (followUpDiag.trim()) body.follow_up_diagnosis = followUpDiag.trim();
      if (whealLocations.trim()) body.wheal_locations = whealLocations.trim();
    } else {
      if (hasWheals) body.has_wheals = hasWheals === 'true';
      if (skinSymp.trim()) body.skin_symptoms = skinSymp.trim();
      if (respSymp.trim()) body.respiratory_symptoms = respSymp.trim();
      if (cardioSymp.trim()) body.cardiovascular_symptoms = cardioSymp.trim();
      if (giSymp.trim()) body.gastrointestinal_symptoms = giSymp.trim();
    }
    if (Object.keys(body).length <= 1) {
      setError('Nhập ít nhất một thông tin khám lâm sàng.');
      return;
    }
    setSavingFindings(true);
    setError('');
    try {
      await client.write(isMan ? 'A80' : 'A77', { body }, () => ({}));
      pushToast(`Đã lưu khám lâm sàng thể ${recordType}.`, 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được khám lâm sàng.'));
    } finally {
      setSavingFindings(false);
    }
  }

  function resetLesionForm() {
    setEditingLesionId(null);
    setLLoc('');
    setLType('');
    setLMaxSize('');
    setLAvgDur('');
    setLCount('');
    setLAngio('');
    setLCharId('');
    setLSize('');
    setLDur('');
    setLQty('');
    setLMedStatus('');
  }

  async function saveLesion() {
    if (!examId || savingLesion) return;
    const item: Record<string, unknown> = {};
    if (isMan) {
      if (lCharId) item.wheal_characteristic_id = Number(lCharId);
      if (lSize.trim()) item.size = Number(lSize);
      if (lDur.trim()) item.duration = Number(lDur);
      if (lQty.trim()) item.quantity = Number(lQty);
      if (lMedStatus.trim()) item.medication_status = lMedStatus.trim();
    } else {
      if (lLoc.trim()) item.location = lLoc.trim();
      if (lType.trim()) item.lesion_type = lType.trim();
      if (lMaxSize.trim()) item.maximum_size_mm = Number(lMaxSize);
      if (lAvgDur.trim()) item.average_duration = Number(lAvgDur);
      if (lCount.trim()) item.wheal_count = Number(lCount);
      if (lAngio) item.associated_angioedema = lAngio === 'true';
    }
    if (Object.keys(item).length === 0) {
      setError('Nhập ít nhất một trường đặc điểm tổn thương.');
      return;
    }

    setSavingLesion(true);
    setError('');
    try {
      if (editingLesionId) {
        const updated = await client.write(
          'A74',
          { path: { record_type: recordType, lesion_detail_id: editingLesionId }, body: item },
          decodeLesionDetail,
        );
        setLesions(prev => prev.map(x => (x.lesionDetailId === editingLesionId ? updated : x)));
        pushToast('Đã cập nhật dòng tổn thương.', 'ok');
      } else {
        const created = await client.write(
          'A58',
          { body: { exam_id: examId, record_type: recordType, items: [item] } },
          decodeLesionDetailList,
        );
        setLesions(prev => [...prev, ...created]);
        pushToast('Đã thêm chi tiết tổn thương.', 'ok');
      }
      resetLesionForm();
    } catch (err) {
      setError(describeError(err, 'Không lưu được chi tiết tổn thương.'));
    } finally {
      setSavingLesion(false);
    }
  }

  async function deleteLesion(id: number) {
    if (!window.confirm('Xác nhận xóa chi tiết tổn thương này?')) return;
    try {
      await client.write('A63', { path: { record_type: recordType, lesion_detail_id: id } }, () => undefined);
      setLesions(prev => prev.filter(x => x.lesionDetailId !== id));
      pushToast('Đã xóa chi tiết tổn thương.');
    } catch (err) {
      setError(describeError(err, 'Không xóa được chi tiết tổn thương.'));
    }
  }

  async function saveStimSession() {
    if (!examId || savingSession || !isResponsibleDoctor) return;
    if (!antiDisc || !cortDisc) {
      setError('Chọn đủ trạng thái ngừng kháng histamine và corticosteroid trước test.');
      return;
    }
    const body: Record<string, unknown> = {
      antihistamine_discontinued: antiDisc === 'true',
      corticosteroid_discontinued: cortDisc === 'true',
    };
    if (antiDisc === 'true') {
      if (!/^\d+$/.test(antiDays.trim())) {
        setError('Nhập số ngày ngừng kháng histamine (số nguyên không âm).');
        return;
      }
      body.antihistamine_discontinuation_days = Number(antiDays.trim());
    }
    if (cortDisc === 'true') {
      if (!/^\d+$/.test(cortDays.trim())) {
        setError('Nhập số ngày ngừng corticosteroid (số nguyên không âm).');
        return;
      }
      body.corticosteroid_discontinuation_days = Number(cortDays.trim());
    }

    setSavingSession(true);
    setError('');
    try {
      const saved = await client.write(
        'A125',
        { path: { record_id: recordId, exam_id: examId }, body },
        decodeStimulationSession,
      );
      setSession(saved);
      pushToast('Đã lưu thông tin chuẩn bị phiên test kích thích.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được phiên test kích thích.'));
    } finally {
      setSavingSession(false);
    }
  }

  function resetStimResultForm() {
    setEditingResultId(null);
    setResTestTypeId('');
    setResOutcome('');
    setResNumThresh('');
    setResTextThresh('');
    setResUnit('');
    setResItch('');
    setResPain('');
    setResBurn('');
    setResOtherTrigger('');
  }

  async function saveStimResult() {
    if (!examId || savingResult || !isResponsibleDoctor) return;
    if (!editingResultId && !resTestTypeId) {
      setError('Chọn loại test kích thích.');
      return;
    }
    if (resNumThresh.trim() && resTextThresh.trim()) {
      setError('Chỉ nhập ngưỡng số HOẶC ngưỡng văn bản, không nhập đồng thời cả hai.');
      return;
    }
    const item: Record<string, unknown> = {};
    if (resTestTypeId) item.test_type_id = Number(resTestTypeId);
    if (resOutcome) item.result = resOutcome;
    if (resOtherTrigger.trim()) item.other_trigger_name = resOtherTrigger.trim();
    if (resNumThresh.trim()) item.numeric_threshold = Number(resNumThresh);
    if (resTextThresh.trim()) item.text_threshold = resTextThresh.trim();
    if (resUnit.trim()) item.unit = resUnit.trim();
    if (resItch.trim()) item.itch_nrs_score = Number(resItch);
    if (resPain.trim()) item.pain_nrs_score = Number(resPain);
    if (resBurn.trim()) item.burning_nrs_score = Number(resBurn);

    setSavingResult(true);
    setError('');
    try {
      if (editingResultId) {
        await client.write(
          'A123',
          { path: { stimulation_test_result_id: editingResultId }, body: item },
          () => ({}),
        );
      } else {
        await client.write(
          'A121',
          { path: { record_id: recordId, exam_id: examId }, body: { results: [item] } },
          () => [],
        );
      }
      const refreshed = await client.get(
        'A124',
        { path: { record_id: recordId, exam_id: examId } },
        decodeStimulationSession,
      );
      setSession(refreshed);
      resetStimResultForm();
      pushToast(editingResultId ? 'Đã cập nhật kết quả test kích thích.' : 'Đã thêm kết quả test kích thích.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không thể lưu kết quả test kích thích.'));
    } finally {
      setSavingResult(false);
    }
  }

  async function deleteStimResult(resultId: number) {
    if (!isResponsibleDoctor || !window.confirm('Xác nhận xóa kết quả test này?')) return;
    try {
      await client.write('A122', { path: { stimulation_test_result_id: resultId } }, () => undefined);
      setSession(prev => (prev ? { ...prev, results: prev.results.filter(r => r.resultId !== resultId) } : null));
      pushToast('Đã xóa kết quả test.');
    } catch (err) {
      setError(describeError(err, 'Không xóa được kết quả test.'));
    }
  }

  if (mode === 'stimulation') {
    if (!isMan) {
      return <div className="empty">Test kích thích CIndU chỉ áp dụng cho bệnh án MẠN.</div>;
    }
    return (
      <div>
        {error && (
          <div className="alert err">
            <span>⚠</span>
            <div>{error}</div>
          </div>
        )}
        {!isResponsibleDoctor && (
          <div className="alert warn">
            <span>🔒</span>
            <div>Chỉ bác sĩ phụ trách lần khám này mới có quyền chỉnh sửa phiên test kích thích. Hiện ở chế độ chỉ đọc.</div>
          </div>
        )}

        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">2.4</span>Chuẩn bị trước test kích thích (A124 / A125)
            </h3>
            {isResponsibleDoctor && (
              <button type="button" className="btn sm" disabled={savingSession} onClick={() => void saveStimSession()}>
                {savingSession ? 'Đang lưu…' : 'Lưu chuẩn bị test'}
              </button>
            )}
          </header>
          <div className="grid-2">
            <div className="fld">
              <div className="lbl"><span>Ngừng thuốc kháng histamine trước test</span></div>
              <div className="chips" style={{ marginBottom: 8 }}>
                {(['true', 'false'] as const).map(v => (
                  <button
                    key={v}
                    type="button"
                    disabled={!isResponsibleDoctor}
                    className={`chip-btn ${antiDisc === v ? 'on' : ''}`}
                    onClick={() => {
                      setAntiDisc(v);
                      if (v === 'false') setAntiDays('');
                    }}
                  >
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
              {antiDisc === 'true' && (
                <div className="ig">
                  <input
                    type="number"
                    min={0}
                    disabled={!isResponsibleDoctor}
                    value={antiDays}
                    onChange={e => setAntiDays(e.target.value)}
                    placeholder="Số ngày ngừng…"
                  />
                  <span className="sfx">ngày</span>
                </div>
              )}
            </div>

            <div className="fld">
              <div className="lbl"><span>Ngừng corticoid trước test</span></div>
              <div className="chips" style={{ marginBottom: 8 }}>
                {(['true', 'false'] as const).map(v => (
                  <button
                    key={v}
                    type="button"
                    disabled={!isResponsibleDoctor}
                    className={`chip-btn ${cortDisc === v ? 'on' : ''}`}
                    onClick={() => {
                      setCortDisc(v);
                      if (v === 'false') setCortDays('');
                    }}
                  >
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
              {cortDisc === 'true' && (
                <div className="ig">
                  <input
                    type="number"
                    min={0}
                    disabled={!isResponsibleDoctor}
                    value={cortDays}
                    onChange={e => setCortDays(e.target.value)}
                    placeholder="Số ngày ngừng…"
                  />
                  <span className="sfx">ngày</span>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card-h">
            <h3>Kết quả test kích thích đặc hiệu (A121–A123)</h3>
            <span className="muted sm">NRS: thang điểm 0–10</span>
          </header>

          {session && session.results.length > 0 ? (
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Loại test</th>
                    <th>Kết quả</th>
                    <th>Ngưỡng</th>
                    <th>NRS (Ngứa / Đau / Bỏng rát)</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {session.results.map(r => (
                    <tr key={r.resultId}>
                      <td>
                        <b>{r.testTypeName}</b>
                        {r.otherTriggerName && <div className="muted sm">{r.otherTriggerName}</div>}
                      </td>
                      <td>
                        <span className={`sev ${r.result === 'DUONG_TINH' || r.result === 'duong' ? 'r' : 'g'}`}>
                          {r.result ?? '—'}
                        </span>
                      </td>
                      <td>
                        {r.numericThreshold != null
                          ? `${r.numericThreshold} ${r.unit ?? ''}`
                          : r.textThreshold || '—'}
                      </td>
                      <td>
                        {r.itchNrsScore ?? '—'} / {r.painNrsScore ?? '—'} / {r.burningNrsScore ?? '—'}
                      </td>
                      <td>
                        {isResponsibleDoctor && (
                          <div className="row" style={{ gap: 4 }}>
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={() => {
                                setEditingResultId(r.resultId);
                                setResTestTypeId(String(r.testTypeId));
                                setResOutcome(r.result ?? '');
                                setResOtherTrigger(r.otherTriggerName ?? '');
                                setResNumThresh(r.numericThreshold != null ? String(r.numericThreshold) : '');
                                setResTextThresh(r.textThreshold ?? '');
                                setResUnit(r.unit ?? '');
                                setResItch(r.itchNrsScore != null ? String(r.itchNrsScore) : '');
                                setResPain(r.painNrsScore != null ? String(r.painNrsScore) : '');
                                setResBurn(r.burningNrsScore != null ? String(r.burningNrsScore) : '');
                              }}
                            >
                              Sửa
                            </button>
                            <button type="button" className="btn ghost sm" onClick={() => void deleteStimResult(r.resultId)}>
                              Xóa
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty" style={{ marginBottom: 14 }}>
              Chưa có kết quả test kích thích nào trong lần khám này.
            </div>
          )}

          {isResponsibleDoctor && (
            <div>
              <div className="subh">{editingResultId ? `Chỉnh sửa kết quả test #${editingResultId} (A123)` : 'Thêm kết quả test mới (A121)'}</div>
              <div className="grid">
                <div className="fld">
                  <label className="lbl" htmlFor="st-type"><span>Loại test</span><b className="req">*</b></label>
                  <select id="st-type" value={resTestTypeId} onChange={e => setResTestTypeId(e.target.value)}>
                    <option value="">— Chọn loại test —</option>
                    {testTypes.map(t => (
                      <option key={t.testTypeId} value={t.testTypeId}>
                        {t.testTypeName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-res"><span>Kết quả</span></label>
                  <select id="st-res" value={resOutcome} onChange={e => setResOutcome(e.target.value)}>
                    <option value="">— Chọn —</option>
                    <option value="DUONG_TINH">(+) Dương tính</option>
                    <option value="AM_TINH">(−) Âm tính</option>
                  </select>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-nth"><span>Ngưỡng số</span></label>
                  <input id="st-nth" type="number" step="any" value={resNumThresh} onChange={e => setResNumThresh(e.target.value)} placeholder="VD: 18" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-tth"><span>Hoặc ngưỡng chữ</span></label>
                  <input id="st-tth" type="text" value={resTextThresh} onChange={e => setResTextThresh(e.target.value)} placeholder="VD: UVA" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-unit"><span>Đơn vị</span></label>
                  <input id="st-unit" type="text" value={resUnit} onChange={e => setResUnit(e.target.value)} placeholder="°C, phút, kg…" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-oth"><span>Căn nguyên khác</span></label>
                  <input id="st-oth" type="text" value={resOtherTrigger} onChange={e => setResOtherTrigger(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-itch"><span>NRS Ngứa (0–10)</span></label>
                  <input id="st-itch" type="number" min={0} max={10} value={resItch} onChange={e => setResItch(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-pain"><span>NRS Đau (0–10)</span></label>
                  <input id="st-pain" type="number" min={0} max={10} value={resPain} onChange={e => setResPain(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-burn"><span>NRS Bỏng rát (0–10)</span></label>
                  <input id="st-burn" type="number" min={0} max={10} value={resBurn} onChange={e => setResBurn(e.target.value)} />
                </div>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                {editingResultId && (
                  <button type="button" className="btn sec sm" onClick={resetStimResultForm}>
                    Hủy sửa
                  </button>
                )}
                <button type="button" className="btn sm" disabled={savingResult} onClick={() => void saveStimResult()}>
                  {savingResult ? 'Đang lưu…' : editingResultId ? 'Cập nhật kết quả test' : '+ Thêm kết quả test'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  // mode === 'lesions' (Step 2.2)
  return (
    <div>
      {error && (
        <div className="alert err">
          <span>⚠</span>
          <div>{error}</div>
        </div>
      )}

      {/* Exam findings */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">2.2a</span>Khám lâm sàng đợt hiện tại ({isMan ? 'MAN · A80' : 'CAP · A77'})
          </h3>
          <button type="button" className="btn sm" disabled={savingFindings} onClick={() => void saveFindings()}>
            {savingFindings ? 'Đang lưu…' : 'Lưu khám lâm sàng'}
          </button>
        </header>

        {isMan ? (
          <div className="grid">
            <div className="fld">
              <div className="lbl"><span>Hiện tại có sẩn phù</span></div>
              <div className="chips">
                {(['true', 'false'] as const).map(v => (
                  <button key={v} type="button" className={`chip-btn ${hasWheals === v ? 'on' : ''}`} onClick={() => setHasWheals(hasWheals === v ? '' : v)}>
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
            </div>
            <div className="fld">
              <div className="lbl"><span>Hiện tại có phù mạch</span></div>
              <div className="chips">
                {(['true', 'false'] as const).map(v => (
                  <button key={v} type="button" className={`chip-btn ${hasAngio === v ? 'on' : ''}`} onClick={() => setHasAngio(hasAngio === v ? '' : v)}>
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
            </div>
            <div className="fld">
              <div className="lbl"><span>Tự phát chiếm ưu thế</span></div>
              <div className="chips">
                {(['true', 'false'] as const).map(v => (
                  <button key={v} type="button" className={`chip-btn ${spontaneousPredom === v ? 'on' : ''}`} onClick={() => setSpontaneousPredom(spontaneousPredom === v ? '' : v)}>
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="man-wl"><span>Vị trí sẩn phù</span></label>
              <input id="man-wl" type="text" value={whealLocations} onChange={e => setWhealLocations(e.target.value)} placeholder="VD: Thân mình, tay chân…" />
            </div>
            <div className="fld full">
              <label className="lbl" htmlFor="man-fud"><span>Chẩn đoán theo dõi tái khám</span></label>
              <input id="man-fud" type="text" value={followUpDiag} onChange={e => setFollowUpDiag(e.target.value)} />
            </div>
          </div>
        ) : (
          <div className="grid">
            <div className="fld">
              <div className="lbl"><span>Có sẩn phù</span></div>
              <div className="chips">
                {(['true', 'false'] as const).map(v => (
                  <button key={v} type="button" className={`chip-btn ${hasWheals === v ? 'on' : ''}`} onClick={() => setHasWheals(hasWheals === v ? '' : v)}>
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-skin"><span>Triệu chứng da niêm</span></label>
              <input id="cap-skin" type="text" value={skinSymp} onChange={e => setSkinSymp(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-resp"><span>Triệu chứng hô hấp</span></label>
              <input id="cap-resp" type="text" value={respSymp} onChange={e => setRespSymp(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-cardio"><span>Triệu chứng tim mạch</span></label>
              <input id="cap-cardio" type="text" value={cardioSymp} onChange={e => setCardioSymp(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-gi"><span>Triệu chứng tiêu hóa</span></label>
              <input id="cap-gi" type="text" value={giSymp} onChange={e => setGiSymp(e.target.value)} />
            </div>
          </div>
        )}
      </section>

      {/* Lesion details repeating table */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">2.2b</span>Bảng chi tiết tổn thương ({recordType} · A67/A58/A74/A63)
          </h3>
        </header>

        {lesions.length > 0 ? (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                {isMan ? (
                  <tr>
                    <th>Dạng tổn thương</th>
                    <th>Kích thước (mm)</th>
                    <th>Thời gian (giờ)</th>
                    <th>Số lượng</th>
                    <th>Tình trạng dùng thuốc</th>
                    <th></th>
                  </tr>
                ) : (
                  <tr>
                    <th>Vị trí</th>
                    <th>Loại tổn thương</th>
                    <th>Kích thước tối đa (mm)</th>
                    <th>Thời gian TB (giờ)</th>
                    <th>Số sẩn</th>
                    <th>Phù mạch kèm</th>
                    <th></th>
                  </tr>
                )}
              </thead>
              <tbody>
                {lesions.map(row => (
                  <tr key={row.lesionDetailId}>
                    {isMan ? (
                      <>
                        <td><b>{row.whealCharacteristicName ?? `#${row.whealCharacteristicId ?? '—'}`}</b></td>
                        <td>{row.size ?? '—'}</td>
                        <td>{row.duration ?? '—'}</td>
                        <td>{row.quantity ?? '—'}</td>
                        <td>{row.medicationStatus ?? '—'}</td>
                      </>
                    ) : (
                      <>
                        <td><b>{row.location ?? '—'}</b></td>
                        <td>{row.lesionType ?? '—'}</td>
                        <td>{row.maximumSizeMm ?? '—'}</td>
                        <td>{row.averageDuration ?? '—'}</td>
                        <td>{row.whealCount ?? '—'}</td>
                        <td>{row.associatedAngioedema === true ? 'Có' : row.associatedAngioedema === false ? 'Không' : '—'}</td>
                      </>
                    )}
                    <td>
                      <div className="row" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="btn ghost sm"
                          onClick={() => {
                            setEditingLesionId(row.lesionDetailId);
                            setLLoc(row.location ?? '');
                            setLType(row.lesionType ?? '');
                            setLMaxSize(row.maximumSizeMm != null ? String(row.maximumSizeMm) : '');
                            setLAvgDur(row.averageDuration != null ? String(row.averageDuration) : '');
                            setLCount(row.whealCount != null ? String(row.whealCount) : '');
                            setLAngio(row.associatedAngioedema == null ? '' : row.associatedAngioedema ? 'true' : 'false');
                            setLCharId(row.whealCharacteristicId != null ? String(row.whealCharacteristicId) : '');
                            setLSize(row.size != null ? String(row.size) : '');
                            setLDur(row.duration != null ? String(row.duration) : '');
                            setLQty(row.quantity != null ? String(row.quantity) : '');
                            setLMedStatus(row.medicationStatus ?? '');
                          }}
                        >
                          Sửa
                        </button>
                        <button type="button" className="btn ghost sm" onClick={() => void deleteLesion(row.lesionDetailId)}>
                          ✕
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty" style={{ marginBottom: 14 }}>
            Chưa có chi tiết tổn thương nào cho lần khám này.
          </div>
        )}

        <div className="subh">{editingLesionId ? `Chỉnh sửa dòng #${editingLesionId}` : 'Thêm chi tiết tổn thương'}</div>
        {isMan ? (
          <div className="grid">
            <div className="fld">
              <label className="lbl" htmlFor="les-char"><span>Đặc điểm sẩn phù</span></label>
              <select id="les-char" value={lCharId} onChange={e => setLCharId(e.target.value)}>
                <option value="">— Chọn dạng tổn thương —</option>
                {catalog.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="les-sz"><span>Kích thước (mm)</span></label>
              <input id="les-sz" type="number" min={0} step="any" value={lSize} onChange={e => setLSize(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="les-dur"><span>Thời gian tồn tại (giờ)</span></label>
              <input id="les-dur" type="number" min={0} step="any" value={lDur} onChange={e => setLDur(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="les-qty"><span>Số lượng</span></label>
              <input id="les-qty" type="number" min={0} value={lQty} onChange={e => setLQty(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="les-med"><span>Trạng thái dùng thuốc</span></label>
              <select id="les-med" value={lMedStatus} onChange={e => setLMedStatus(e.target.value)}>
                <option value="">— Chọn —</option>
                <option value="KHONG_DUNG_THUOC">Khi không dùng thuốc</option>
                <option value="CO_DUNG_THUOC">Khi đang dùng thuốc</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="grid">
            <div className="fld">
              <label className="lbl" htmlFor="les-loc"><span>Vị trí</span></label>
              <input id="les-loc" type="text" value={lLoc} onChange={e => setLLoc(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="les-tp"><span>Loại tổn thương</span></label>
              <input id="les-tp" type="text" value={lType} onChange={e => setLType(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="les-ms"><span>Kích thước tối đa (mm)</span></label>
              <input id="les-ms" type="number" min={0} step="any" value={lMaxSize} onChange={e => setLMaxSize(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="les-ad"><span>Thời gian TB (giờ)</span></label>
              <input id="les-ad" type="number" min={0} step="any" value={lAvgDur} onChange={e => setLAvgDur(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="les-wc"><span>Số lượng sẩn</span></label>
              <input id="les-wc" type="number" min={0} value={lCount} onChange={e => setLCount(e.target.value)} />
            </div>
            <div className="fld">
              <div className="lbl"><span>Phù mạch kèm theo</span></div>
              <div className="chips">
                {(['true', 'false'] as const).map(v => (
                  <button key={v} type="button" className={`chip-btn ${lAngio === v ? 'on' : ''}`} onClick={() => setLAngio(lAngio === v ? '' : v)}>
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          {editingLesionId && (
            <button type="button" className="btn sec sm" onClick={resetLesionForm}>
              Hủy sửa
            </button>
          )}
          <button type="button" className="btn sm" disabled={savingLesion} onClick={() => void saveLesion()}>
            {savingLesion ? 'Đang lưu…' : editingLesionId ? 'Cập nhật dòng' : '+ Thêm dòng'}
          </button>
        </div>
      </section>
    </div>
  );
}
