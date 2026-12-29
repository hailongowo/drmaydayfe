import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeMedicineList,
  decodePrescription,
  decodePrescriptionList,
  decodeStopMedication,
  type MedicineItem,
  type PrescriptionItem,
  type StopMedicationData,
} from '@/features/records/types';
import { DateInputVn } from '@/features/shared/DateInputVn';
import { Icon } from '@/features/shared/Icon';
import { useToast } from '@/features/shared/ToastContext';
import { formatDateVn, formatTreatmentGroupVn, todayIso } from '@/shared/dates';

type Props = {
  recordId: number;
  examId: number | null;
  isClosed?: boolean;
};

type DrugRow = {
  mode: 'catalog' | 'custom';
  medicineId: string;
  customMedicineName: string;
  dosage: string;
  duration: string;
};

type StopRow = {
  medicationToStop: string;
  stopFromDate: string;
  durationOffDays: string;
  purpose: string;
  otherPurposeDetails: string;
};

const emptyDrug = (): DrugRow => ({ mode: 'catalog', medicineId: '', customMedicineName: '', dosage: '', duration: '' });
const emptyStop = (): StopRow => ({
  medicationToStop: '',
  stopFromDate: '',
  durationOffDays: '',
  purpose: 'Test kich thich',
  otherPurposeDetails: '',
});

export function StepPrescriptions({ recordId, examId, isClosed = false }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();

  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [list, setList] = useState<PrescriptionItem[]>([]);
  const [stopMap, setStopMap] = useState<Record<string, StopMedicationData>>({});
  const [editingId, setEditingId] = useState<string | null>(null);

  const [prescribedDate, setPrescribedDate] = useState(todayIso());
  const [status, setStatus] = useState('DANG_DIEU_TRI');
  const [notes, setNotes] = useState('');
  const [stopNext, setStopNext] = useState(false);
  const [medsToStop, setMedsToStop] = useState('');
  const [drugs, setDrugs] = useState<DrugRow[]>([emptyDrug()]);
  const [stops, setStops] = useState<StopRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [savingStops, setSavingStops] = useState(false);
  const [error, setError] = useState('');

  async function loadAll() {
    const [medRes, rxRes] = await Promise.allSettled([
      client.get('A129', undefined, decodeMedicineList),
      client.get('A95', { query: { record_id: recordId, page: 1, page_size: 30 } }, decodePrescriptionList),
    ]);
    if (medRes.status === 'fulfilled') setMedicines(medRes.value);
    if (rxRes.status === 'fulfilled') {
      setList(rxRes.value);
      for (const rx of rxRes.value) {
        if (!rx.stopMedicationNextTime) continue;
        void client
          .get('A96', { query: { prescription_id: rx.prescriptionId } }, decodeStopMedication)
          .then(stop => setStopMap(prev => ({ ...prev, [rx.prescriptionId]: stop })))
          .catch(() => {});
      }
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId]);

  function resetForm() {
    setEditingId(null);
    setPrescribedDate(todayIso());
    setStatus('DANG_DIEU_TRI');
    setNotes('');
    setStopNext(false);
    setMedsToStop('');
    setDrugs([emptyDrug()]);
    setStops([]);
    setError('');
  }

  function startEdit(rx: PrescriptionItem) {
    setEditingId(rx.prescriptionId);
    setPrescribedDate(rx.prescribedDate.slice(0, 10));
    setStatus(rx.prescriptionStatus);
    setNotes(rx.treatmentNotes ?? '');
    setStopNext(rx.stopMedicationNextTime);
    setMedsToStop(rx.medicationsToStopBeforeFollowUp ?? '');
    setDrugs(
      rx.items.length > 0
        ? rx.items.map(i => ({
            mode: i.medicineId ? 'catalog' : 'custom',
            medicineId: i.medicineId ?? '',
            customMedicineName: i.customMedicineName ?? '',
            dosage: i.dosage,
            duration: i.duration,
          }))
        : [emptyDrug()],
    );
    const existingStops = stopMap[rx.prescriptionId]?.instructions ?? [];
    setStops(
      existingStops.map(s => ({
        medicationToStop: s.medicationToStop,
        stopFromDate: s.stopFromDate?.slice(0, 10) ?? '',
        durationOffDays: s.durationOffDays != null ? String(s.durationOffDays) : '',
        purpose: s.purpose,
        otherPurposeDetails: s.otherPurposeDetails ?? '',
      })),
    );
    setError('');
  }

  function buildValidatedStopInstructions():
    | { ok: true; instructions: Record<string, unknown>[] }
    | { ok: false; message: string } {
    if (!stopNext) return { ok: true, instructions: [] };
    const filled = stops.filter(s => s.medicationToStop.trim());
    for (let idx = 0; idx < filled.length; idx++) {
      const s = filled[idx]!;
      if (s.purpose === 'Khac' && !s.otherPurposeDetails.trim()) {
        return {
          ok: false,
          message: `Dòng ngừng thuốc #${idx + 1}: khi chọn mục đích "Khác", vui lòng nhập lý do chi tiết.`,
        };
      }
    }
    return {
      ok: true,
      instructions: filled.map(s => ({
        medication_to_stop: s.medicationToStop.trim(),
        stop_from_date: s.stopFromDate || undefined,
        duration_off_days: s.durationOffDays.trim() ? Number(s.durationOffDays) : undefined,
        purpose: s.purpose,
        other_purpose_details: s.purpose === 'Khac' ? s.otherPurposeDetails.trim() : undefined,
      })),
    };
  }

  async function saveStopInstructionsOnly(clearAll = false) {
    if (!editingId || savingStops || isClosed) return;
    setError('');
    let instructions: Record<string, unknown>[] = [];
    if (!clearAll) {
      const check = buildValidatedStopInstructions();
      if (!check.ok) {
        setError(check.message);
        return;
      }
      instructions = check.instructions;
    }

    setSavingStops(true);
    try {
      const updatedStop = await client.write(
        'A98',
        { body: { prescription_id: Number(editingId), instructions } },
        decodeStopMedication,
      );
      setStopMap(prev => ({ ...prev, [editingId]: updatedStop }));
      if (instructions.length === 0) {
        setStopNext(false);
        setMedsToStop('');
        setStops([]);
        pushToast('Đã xóa toàn bộ chỉ dẫn ngừng thuốc của đơn #' + editingId + '.', 'ok');
      } else {
        setStopNext(true);
        pushToast('Đã lưu chỉ dẫn ngừng thuốc cho đơn #' + editingId + '.', 'ok');
      }
      await loadAll();
    } catch (err) {
      setError(describeError(err, 'Không lưu được chỉ dẫn ngừng thuốc.'));
    } finally {
      setSavingStops(false);
    }
  }

  async function savePrescription() {
    if (saving || isClosed) return;
    if (!editingId && !examId) {
      setError('Cần chọn hoặc tạo một lần khám ở mục 1 trước khi kê đơn thuốc mới.');
      return;
    }

    const mappedItems = drugs
      .filter(d => (d.mode === 'catalog' ? d.medicineId.trim() : d.customMedicineName.trim()))
      .map(d => ({
        ...(d.mode === 'catalog'
          ? { medicine_id: d.medicineId.trim() }
          : { custom_medicine_name: d.customMedicineName.trim() }),
        dosage: d.dosage.trim(),
        duration: d.duration.trim(),
      }));

    if (mappedItems.length === 0 || mappedItems.some(i => !i.dosage || !i.duration)) {
      setError('Mỗi dòng thuốc cần chọn thuốc (hoặc nhập tên thuốc), liều dùng và thời gian dùng.');
      return;
    }

    const stopCheck = buildValidatedStopInstructions();
    if (!stopCheck.ok) {
      setError(stopCheck.message);
      return;
    }

    const computedSummary =
      medsToStop.trim() ||
      stops
        .map(s => s.medicationToStop.trim())
        .filter(Boolean)
        .join(', ');
    if (stopNext && !computedSummary) {
      setError('Khi chọn cần ngừng thuốc lần sau, vui lòng nhập tóm tắt thuốc cần ngừng hoặc thêm dòng ngừng thuốc.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      let saved: PrescriptionItem;
      if (editingId) {
        saved = await client.write(
          'A97',
          {
            path: { prescription_id: editingId },
            body: {
              prescription_status: status,
              treatment_notes: notes.trim() || undefined,
              stop_medication_next_time: stopNext,
              medications_to_stop_before_follow_up: stopNext ? computedSummary : undefined,
              items: mappedItems,
            },
          },
          decodePrescription,
        );
      } else {
        saved = await client.write(
          'A94',
          {
            body: {
              record_id: recordId,
              exam_id: examId,
              prescribed_date: prescribedDate,
              prescription_status: status,
              treatment_notes: notes.trim() || undefined,
              stop_medication_next_time: stopNext,
              medications_to_stop_before_follow_up: stopNext ? computedSummary : undefined,
              items: mappedItems,
            },
          },
          decodePrescription,
        );
      }

      if (stopNext && stopCheck.instructions.length > 0) {
        await client.write(
          'A98',
          { body: { prescription_id: Number(saved.prescriptionId), instructions: stopCheck.instructions } },
          decodeStopMedication,
        );
      } else if (!stopNext && editingId && (stopMap[editingId]?.instructions.length ?? 0) > 0) {
        // Clear existing stop instructions on BE as well
        await client.write(
          'A98',
          { body: { prescription_id: Number(saved.prescriptionId), instructions: [] } },
          decodeStopMedication,
        );
      }

      pushToast(editingId ? 'Đã cập nhật đơn thuốc.' : 'Đã kê đơn thuốc mới.', 'ok');
      resetForm();
      await loadAll();
    } catch (err) {
      setError(describeError(err, 'Không lưu được đơn thuốc.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      {error && (
        <div className="alert err">
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}

      {/* Existing prescriptions list (A95) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">7</span>Danh sách đơn thuốc của bệnh án
          </h3>
        </header>
        {list.length === 0 ? (
          <div className="empty">Chưa có đơn thuốc nào được kê cho bệnh án này.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Đơn #</th>
                  <th>Ngày kê</th>
                  <th>Trạng thái</th>
                  <th>Thuốc trong đơn</th>
                  <th>Ngừng thuốc lần sau</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.map(rx => (
                  <tr key={rx.prescriptionId} className={editingId === rx.prescriptionId ? 'active-row' : ''}>
                    <td><b>#{rx.prescriptionId}</b></td>
                    <td>{formatDateVn(rx.prescribedDate)}</td>
                    <td>
                      <span
                        className={`st ${
                          rx.prescriptionStatus === 'HOAN_THANH'
                            ? 'ok'
                            : rx.prescriptionStatus === 'HUY'
                              ? 'err'
                              : 'info'
                        }`}
                      >
                        {rx.prescriptionStatus === 'DANG_DIEU_TRI'
                          ? 'Đang điều trị'
                          : rx.prescriptionStatus === 'HOAN_THANH'
                            ? 'Hoàn thành'
                            : rx.prescriptionStatus === 'HUY'
                              ? 'Đã hủy'
                              : rx.prescriptionStatus}
                      </span>
                    </td>
                    <td>
                      {rx.items.map((it, idx) => (
                        <div key={idx}>
                          <b>{it.medicineName ?? it.customMedicineName ?? 'Thuốc'}</b> · {it.dosage} · {it.duration}
                        </div>
                      ))}
                      {rx.treatmentNotes && <div className="muted sm">Ghi chú: {rx.treatmentNotes}</div>}
                    </td>
                    <td>
                      {rx.stopMedicationNextTime ? (
                        <div>
                          <span className="sev y">Có ngừng thuốc</span>
                          {rx.medicationsToStopBeforeFollowUp && (
                            <div className="muted sm">{rx.medicationsToStopBeforeFollowUp}</div>
                          )}
                        </div>
                      ) : (
                        'Không'
                      )}
                    </td>
                    <td>
                      {!isClosed && (
                        <button type="button" className="btn sec sm" onClick={() => startEdit(rx)}>
                          Chỉnh sửa
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Prescription create/edit form (A94 / A97 / A98) */}
      {!isClosed && (
        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">7.1</span>
              {editingId ? `Cập nhật đơn thuốc #${editingId}` : 'Kê đơn thuốc mới'}
            </h3>
            <div className="row">
              {editingId && (
                <button type="button" className="btn sec sm" onClick={resetForm}>
                  Hủy sửa
                </button>
              )}
              <button type="button" className="btn ok sm" disabled={saving} onClick={() => void savePrescription()}>
                {saving ? 'Đang lưu…' : editingId ? 'Lưu cập nhật đơn' : 'Lưu đơn thuốc mới'}
              </button>
            </div>
          </header>

          <div className="grid" style={{ marginBottom: 14 }}>
            <div className="fld">
              <label className="lbl" htmlFor="rx-date"><span>Ngày kê đơn</span></label>
              <DateInputVn id="rx-date" value={prescribedDate} disabled={!!editingId} onChange={setPrescribedDate} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="rx-st"><span>Trạng thái đơn</span></label>
              <select id="rx-st" value={status} onChange={e => setStatus(e.target.value)}>
                <option value="DANG_DIEU_TRI">Đang điều trị</option>
                <option value="HOAN_THANH">Hoàn thành</option>
                <option value="HUY">Hủy</option>
              </select>
            </div>
            <div className="fld full">
              <label className="lbl" htmlFor="rx-notes"><span>Ghi chú điều trị</span></label>
              <textarea id="rx-notes" rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Hướng dẫn dùng thuốc, theo dõi tác dụng phụ…" />
            </div>
          </div>

          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Nguồn</th>
                  <th>Tên thuốc</th>
                  <th>Liều dùng</th>
                  <th>Thời gian dùng</th>
                  <th style={{ width: 44 }}></th>
                </tr>
              </thead>
              <tbody>
                {drugs.map((row, idx) => (
                  <tr key={idx}>
                    <td style={{ width: 120 }}>
                      <select
                        value={row.mode}
                        onChange={e =>
                          setDrugs(prev =>
                            prev.map((r, i) => (i === idx ? { ...r, mode: e.target.value as 'catalog' | 'custom' } : r)),
                          )
                        }
                      >
                        <option value="catalog">Danh mục</option>
                        <option value="custom">Tự nhập</option>
                      </select>
                    </td>
                    <td>
                      {row.mode === 'catalog' ? (
                        <select
                          value={row.medicineId}
                          onChange={e =>
                            setDrugs(prev => prev.map((r, i) => (i === idx ? { ...r, medicineId: e.target.value } : r)))
                          }
                        >
                          <option value="">— Chọn thuốc —</option>
                          {medicines.map(m => (
                            <option key={m.medicineId} value={m.medicineId}>
                              {m.medicineName}
                              {m.activeIngredient ? ` (${m.activeIngredient})` : ''}
                              {m.treatmentGroup ? ` · ${formatTreatmentGroupVn(m.treatmentGroup)}` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={row.customMedicineName}
                          onChange={e =>
                            setDrugs(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, customMedicineName: e.target.value } : r)),
                            )
                          }
                          placeholder="Tên thuốc ngoài danh mục…"
                        />
                      )}
                    </td>
                    <td>
                      <input
                        type="text"
                        value={row.dosage}
                        onChange={e => setDrugs(prev => prev.map((r, i) => (i === idx ? { ...r, dosage: e.target.value } : r)))}
                        placeholder="VD: 1 viên/ngày"
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={row.duration}
                        onChange={e => setDrugs(prev => prev.map((r, i) => (i === idx ? { ...r, duration: e.target.value } : r)))}
                        placeholder="VD: 4 tuần"
                      />
                    </td>
                    <td>
                      {drugs.length > 1 && (
                        <button
                          type="button"
                          className="btn ghost sm icon-only"
                          aria-label="Xóa dòng thuốc"
                          onClick={() => setDrugs(prev => prev.filter((_, i) => i !== idx))}
                        >
                          <Icon name="close" size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="btn ghost sm" onClick={() => setDrugs(prev => [...prev, emptyDrug()])}>
            <Icon name="plus" size={15} />
            Thêm thuốc
          </button>

          {/* 7.2 Stop medication before next visit (A98) */}
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
            <div className="subh" style={{ margin: 0 }}>7.2 Ngừng thuốc trước lần khám tiếp theo</div>
            {editingId && (
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn sec sm"
                  disabled={savingStops}
                  onClick={() => void saveStopInstructionsOnly(false)}
                >
                  {savingStops ? 'Đang lưu…' : 'Lưu riêng chỉ dẫn ngừng thuốc'}
                </button>
                <button
                  type="button"
                  className="btn ghost sm"
                  style={{ color: 'var(--err)' }}
                  disabled={savingStops}
                  onClick={() => void saveStopInstructionsOnly(true)}
                >
                  Xóa hết chỉ dẫn ngừng thuốc
                </button>
              </div>
            )}
          </div>

          <div className="chips" style={{ margin: '10px 0 12px' }}>
            <button type="button" className={`chip-btn ${!stopNext ? 'on' : ''}`} onClick={() => setStopNext(false)}>
              Không
            </button>
            <button
              type="button"
              className={`chip-btn ${stopNext ? 'on' : ''}`}
              onClick={() => {
                setStopNext(true);
                if (stops.length === 0) setStops([emptyStop()]);
              }}
            >
              Có – cần ngừng thuốc
            </button>
          </div>

          {stopNext && (
            <div>
              <div className="fld" style={{ marginBottom: 10 }}>
                <label className="lbl" htmlFor="rx-stop-sum"><span>Tóm tắt thuốc cần ngừng</span></label>
                <input
                  id="rx-stop-sum"
                  type="text"
                  value={medsToStop}
                  onChange={e => setMedsToStop(e.target.value)}
                  placeholder="VD: Ngừng kháng H1 5 ngày trước test kích thích"
                />
              </div>
              <div className="tblwrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Thuốc cần ngừng</th>
                      <th>Ngừng từ ngày</th>
                      <th>Số ngày</th>
                      <th>Mục đích</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {stops.map((s, idx) => (
                      <tr key={idx}>
                        <td>
                          <input
                            type="text"
                            value={s.medicationToStop}
                            onChange={e =>
                              setStops(prev => prev.map((r, i) => (i === idx ? { ...r, medicationToStop: e.target.value } : r)))
                            }
                            placeholder="Tên thuốc…"
                          />
                        </td>
                        <td>
                          <DateInputVn
                            value={s.stopFromDate}
                            onChange={val =>
                              setStops(prev => prev.map((r, i) => (i === idx ? { ...r, stopFromDate: val } : r)))
                            }
                          />
                        </td>
                        <td style={{ width: 95 }}>
                          <input
                            type="number"
                            min={0}
                            value={s.durationOffDays}
                            onChange={e =>
                              setStops(prev => prev.map((r, i) => (i === idx ? { ...r, durationOffDays: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td>
                          <select
                            value={s.purpose}
                            onChange={e =>
                              setStops(prev =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        purpose: e.target.value,
                                        otherPurposeDetails: e.target.value === 'Khac' ? r.otherPurposeDetails : '',
                                      }
                                    : r,
                                ),
                              )
                            }
                          >
                            <option value="Test huyet thanh tu than">Test huyết thanh tự thân</option>
                            <option value="Test kich thich">Test kích thích</option>
                            <option value="Khac">Khác</option>
                          </select>
                          {s.purpose === 'Khac' && (
                            <input
                              type="text"
                              style={{ marginTop: 6 }}
                              value={s.otherPurposeDetails}
                              onChange={e =>
                                setStops(prev =>
                                  prev.map((r, i) => (i === idx ? { ...r, otherPurposeDetails: e.target.value } : r)),
                                )
                              }
                              placeholder="Ghi rõ mục đích khác (*)"
                            />
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn ghost sm icon-only"
                            aria-label="Xóa dòng ngừng thuốc"
                            onClick={() => setStops(prev => prev.filter((_, i) => i !== idx))}
                          >
                            <Icon name="close" size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button type="button" className="btn ghost sm" onClick={() => setStops(prev => [...prev, emptyStop()])}>
                <Icon name="plus" size={15} />
                Thêm dòng ngừng thuốc
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
