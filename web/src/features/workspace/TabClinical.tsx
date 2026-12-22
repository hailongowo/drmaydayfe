import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeExamDetail,
  decodePreVisitReport,
  type ExamDetail,
  type ExamHistoryItem,
  type MedicalRecordDetail,
  type MedicalRecordItem,
  type PreVisitReportData,
} from '@/features/records/types';
import { CheckMorphIcon } from '@/features/shared/MorphingIcons';
import { useToast } from '@/features/shared/ToastContext';
import { StepHistoryDiagnosis } from '@/features/workspace/clinical/StepHistoryDiagnosis';
import { StepLabsScoresVitals } from '@/features/workspace/clinical/StepLabsScoresVitals';
import { StepLesionsStimulation } from '@/features/workspace/clinical/StepLesionsStimulation';
import { StepPrescriptions } from '@/features/workspace/clinical/StepPrescriptions';
import { addDaysIso, formatDateVn, todayIso } from '@/shared/dates';

export type ClinicalStepId = 's1' | 's22' | 's24' | 's25' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8';

export const CLINICAL_STEPS: Array<{
  id: ClinicalStepId;
  no: string;
  label: string;
  group?: string;
  manOnly?: boolean;
}> = [
  { id: 's1', no: '1', label: 'Phần lưu trữ & Lần khám' },
  { id: 's22', no: '2.2', label: 'Khám & Tổn thương', group: '2. Định hướng căn nguyên' },
  { id: 's24', no: '2.4', label: 'Test kích thích CIndU', manOnly: true },
  { id: 's25', no: '2.5', label: 'Hoạt động & PROMs', manOnly: true },
  { id: 's3', no: '3', label: 'Bệnh sử & Tiền sử' },
  { id: 's4', no: '4', label: 'Khám thực thể & Sinh hiệu' },
  { id: 's5', no: '5', label: 'Cận lâm sàng' },
  { id: 's6', no: '6', label: 'Chẩn đoán xác định' },
  { id: 's7', no: '7', label: 'Điều trị & Đơn thuốc' },
  { id: 's8', no: '8–9', label: 'Hẹn khám lại & Tóm tắt' },
];

type Props = {
  record: MedicalRecordItem;
  detail: MedicalRecordDetail | null;
  visits: ExamHistoryItem[];
  activeExamId: number | null;
  activeStep: ClinicalStepId;
  onSelectStep: (step: ClinicalStepId) => void;
  onSelectExamId: (examId: number) => void;
  onRecordUpdated: (next: MedicalRecordItem) => void;
  onDetailChanged: () => void;
  onVisitsChanged: (createdExamId?: number) => void;
  onScoresUpdated?: (summary: { uas7?: number | null; uct?: number | null }) => void;
};

export function TabClinical({
  record,
  detail,
  visits,
  activeExamId,
  activeStep,
  onSelectStep,
  onSelectExamId,
  onRecordUpdated,
  onDetailChanged,
  onVisitsChanged,
  onScoresUpdated,
}: Props) {
  const { client, session } = useSession();
  const { pushToast } = useToast();
  const isMan = record.recordType === 'MAN';

  const [examDetail, setExamDetail] = useState<ExamDetail | null>(null);
  const [preVisit, setPreVisit] = useState<PreVisitReportData | null>(null);
  const [creatingVisit, setCreatingVisit] = useState(false);

  // Visit fields (A60 / A72)
  const [examDate, setExamDate] = useState(todayIso());
  const [serumCollected, setSerumCollected] = useState<'' | 'true' | 'false'>('');
  const [hasFever, setHasFever] = useState<'' | 'true' | 'false'>('');
  const [feverTemp, setFeverTemp] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [visitSummary, setVisitSummary] = useState('');
  const [nextVisitPlan, setNextVisitPlan] = useState('');
  const [instructions, setInstructions] = useState('');
  const [savingExam, setSavingExam] = useState(false);
  const [examError, setExamError] = useState('');

  useEffect(() => {
    if (!activeExamId) {
      setExamDetail(null);
      setPreVisit(null);
      return;
    }
    let active = true;
    setExamError('');
    void Promise.allSettled([
      client.get('A65', { path: { exam_id: activeExamId } }, decodeExamDetail),
      isMan ? client.get('B01', { path: { exam_id: activeExamId } }, decodePreVisitReport) : Promise.resolve(null),
    ]).then(([exRes, pvRes]) => {
      if (!active) return;
      if (exRes.status === 'fulfilled') {
        const ex = exRes.value;
        setExamDetail(ex);
        setExamDate(ex.examDate.slice(0, 10));
        setSerumCollected(ex.serumSampleCollected == null ? '' : ex.serumSampleCollected ? 'true' : 'false');
        setHasFever(ex.hasFever == null ? '' : ex.hasFever ? 'true' : 'false');
        setFeverTemp(ex.feverTemperatureC != null ? String(ex.feverTemperatureC) : '');
        setFollowUpDate(ex.followUpDate?.slice(0, 10) ?? '');
        setVisitSummary(ex.visitSummary ?? '');
        setNextVisitPlan(ex.nextVisitPlan ?? '');
        setInstructions(ex.instructions ?? '');
      }
      if (pvRes.status === 'fulfilled') {
        setPreVisit(pvRes.value);
      } else {
        setPreVisit(null);
      }
    });
    return () => {
      active = false;
    };
  }, [client, activeExamId, isMan]);

  const responsibleDoctorId = examDetail?.doctorId ?? null;
  const isResponsibleDoctor =
    responsibleDoctorId !== null && session !== null && responsibleDoctorId === session.user.personId;

  async function createNewVisit() {
    if (savingExam) return;
    setSavingExam(true);
    setExamError('');
    try {
      const body: Record<string, unknown> = {
        record_id: record.recordId,
        exam_date: examDate || todayIso(),
      };
      if (serumCollected) body.serum_sample_collected = serumCollected === 'true';
      if (hasFever) body.has_fever = hasFever === 'true';
      if (hasFever === 'true' && feverTemp.trim()) body.fever_temperature_c = Number(feverTemp);
      if (followUpDate) body.follow_up_date = followUpDate;
      if (visitSummary.trim()) body.visit_summary = visitSummary.trim();
      if (nextVisitPlan.trim()) body.next_visit_plan = nextVisitPlan.trim();
      if (instructions.trim()) body.instructions = instructions.trim();

      const created = await client.write('A60', { body }, decodeExamDetail);
      setCreatingVisit(false);
      setExamDetail(created);
      onVisitsChanged(created.examId);
      pushToast(`Đã tạo lần khám #${created.examId} (lần ${created.visitNumber}).`, 'ok');
    } catch (err) {
      setExamError(describeError(err, 'Không thể tạo lần khám mới.'));
    } finally {
      setSavingExam(false);
    }
  }

  async function updateCurrentVisit(targetStatus?: 'draft' | 'completed') {
    if (!activeExamId || savingExam) return;
    setSavingExam(true);
    setExamError('');
    try {
      const body: Record<string, unknown> = {};
      if (examDate) body.exam_date = examDate;
      if (serumCollected) body.serum_sample_collected = serumCollected === 'true';
      if (hasFever) body.has_fever = hasFever === 'true';
      if (hasFever === 'true' && feverTemp.trim()) body.fever_temperature_c = Number(feverTemp);
      if (followUpDate) body.follow_up_date = followUpDate;
      if (visitSummary.trim()) body.visit_summary = visitSummary.trim();
      if (nextVisitPlan.trim()) body.next_visit_plan = nextVisitPlan.trim();
      if (instructions.trim()) body.instructions = instructions.trim();
      if (targetStatus) body.status = targetStatus;

      const updated = await client.write('A72', { path: { exam_id: activeExamId }, body }, decodeExamDetail);
      setExamDetail(updated);
      onVisitsChanged();
      pushToast(
        targetStatus === 'completed'
          ? `Đã hoàn tất lần khám #${updated.examId}.`
          : targetStatus === 'draft'
            ? `Đã lưu nháp lần khám #${updated.examId}.`
            : `Đã lưu thông tin lần khám #${updated.examId}.`,
        'ok',
      );
    } catch (err) {
      setExamError(describeError(err, 'Không thể cập nhật lần khám.'));
    } finally {
      setSavingExam(false);
    }
  }

  function generateAutoSummary() {
    const parts: string[] = [];
    parts.push(`Bệnh nhân ${record.fullName}, bệnh án ${record.recordType} #${record.recordId}.`);
    if (examDetail) {
      parts.push(`Lần khám thứ ${examDetail.visitNumber} ngày ${formatDateVn(examDetail.examDate)}.`);
    }
    if (detail?.diagnosis && typeof detail.diagnosis.primary_diagnosis === 'string') {
      parts.push(`Chẩn đoán xác định: ${detail.diagnosis.primary_diagnosis}.`);
    }
    if (hasFever === 'true') {
      parts.push(`Có sốt${feverTemp ? ` (${feverTemp}°C)` : ''}.`);
    }
    if (followUpDate) {
      parts.push(`Hẹn tái khám ngày ${formatDateVn(followUpDate)}.`);
    }
    setVisitSummary(parts.join(' '));
  }

  const visibleSteps = CLINICAL_STEPS.filter(s => isMan || !s.manOnly);
  const currentStepMeta = visibleSteps.find(s => s.id === activeStep) ?? visibleSteps[0]!;

  return (
    <div className="pane">
      <div className="bwrap">
        {/* Left Stepper */}
        <nav className="stepper" aria-label="Các mục chuyên môn">
          {visibleSteps.map(s => (
            <div key={s.id}>
              {s.group && <div className="grp">{s.group}</div>}
              <button
                type="button"
                className={`step ${activeStep === s.id ? 'on' : ''}`}
                onClick={() => onSelectStep(s.id)}
              >
                <span className="sn">{s.no}</span>
                <span>{s.label}</span>
              </button>
            </div>
          ))}
        </nav>

        {/* Right Step Content */}
        <div style={{ minWidth: 0 }}>
          {/* Active visit selector banner */}
          <div className="alert info" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 8 }}>
              <span>🩺</span>
              <b>Lần khám đang làm việc:</b>
              {visits.length > 0 ? (
                <select
                  aria-label="Chọn lần khám"
                  style={{ width: 'auto', minHeight: 32, padding: '4px 10px' }}
                  value={activeExamId ?? ''}
                  onChange={e => {
                    setCreatingVisit(false);
                    onSelectExamId(Number(e.target.value));
                  }}
                >
                  {visits.map(v => (
                    <option key={v.examId} value={v.examId}>
                      Lần {v.visitNumber} · {formatDateVn(v.examDate)} (#{v.examId}
                      {v.status === 'completed' ? ' · Hoàn tất' : v.status === 'draft' ? ' · Nháp' : ''})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="muted">Chưa có lần khám nào</span>
              )}
            </div>
            <button
              type="button"
              className="btn sec sm"
              onClick={() => {
                setCreatingVisit(true);
                setExamDate(todayIso());
                setSerumCollected('');
                setHasFever('');
                setFeverTemp('');
                setFollowUpDate('');
                setVisitSummary('');
                setNextVisitPlan('');
                setInstructions('');
                onSelectStep('s1');
              }}
            >
              ＋ Tạo lần khám mới
            </button>
          </div>

          <div className="stitle">
            <h2>
              {currentStepMeta.no}. {currentStepMeta.label}
            </h2>
            <span className="crumb">B. Chuyên môn · {record.recordType}</span>
          </div>

          <div key={activeStep} className="pane-enter">
          {activeStep === 's1' && (
            <div>
              {examError && (
                <div className="alert err">
                  <span>⚠</span>
                  <div>{examError}</div>
                </div>
              )}

              <section className="card">
                <header className="card-h">
                  <h3>
                    <span className="no">1</span>
                    {creatingVisit || !activeExamId
                      ? 'Tạo lần khám mới (A60)'
                      : `Thông tin lần khám #${activeExamId} (A65 / A72)`}
                  </h3>
                  <div className="row">
                    {creatingVisit && visits.length > 0 && (
                      <button type="button" className="btn sec sm" onClick={() => setCreatingVisit(false)}>
                        Hủy tạo mới
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn ok sm"
                      disabled={savingExam}
                      onClick={() => void (creatingVisit || !activeExamId ? createNewVisit() : updateCurrentVisit())}
                    >
                      {savingExam ? 'Đang lưu…' : creatingVisit || !activeExamId ? 'Tạo lần khám' : 'Lưu lần khám'}
                    </button>
                  </div>
                </header>

                <div className="grid">
                  <div className="fld">
                    <label className="lbl" htmlFor="ex-date"><span>Ngày khám</span><b className="req">*</b></label>
                    <input id="ex-date" type="date" value={examDate} onChange={e => setExamDate(e.target.value)} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Bác sĩ khám</span><span className="src auto">Tự động</span></div>
                    <input type="text" readOnly value={examDetail?.doctorName ?? session?.user.fullName ?? 'Bác sĩ'} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Lưu huyết thanh</span></div>
                    <div className="chips">
                      {(['true', 'false'] as const).map(v => (
                        <button
                          key={v}
                          type="button"
                          className={`chip-btn ${serumCollected === v ? 'on' : ''}`}
                          onClick={() => setSerumCollected(serumCollected === v ? '' : v)}
                        >
                          {serumCollected === v && <CheckMorphIcon checked={true} size={14} />}
                          {v === 'true' ? 'Có' : 'Không'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Sốt</span></div>
                    <div className="row" style={{ gap: 8 }}>
                      <div className="chips">
                        {(['true', 'false'] as const).map(v => (
                          <button
                            key={v}
                            type="button"
                            className={`chip-btn ${hasFever === v ? 'on' : ''}`}
                            onClick={() => setHasFever(hasFever === v ? '' : v)}
                          >
                            {hasFever === v && <CheckMorphIcon checked={true} size={14} />}
                            {v === 'true' ? 'Có' : 'Không'}
                          </button>
                        ))}
                      </div>
                      {hasFever === 'true' && (
                        <div className="ig" style={{ width: 120 }}>
                          <input
                            type="number"
                            min={35}
                            max={43}
                            step="0.1"
                            value={feverTemp}
                            onChange={e => setFeverTemp(e.target.value)}
                            placeholder="38.2"
                          />
                          <span className="sfx">°C</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Pre-visit report (B01 - MAN only, read-only for doctor) */}
              {isMan && activeExamId && !creatingVisit && (
                <section className="card">
                  <header className="card-h">
                    <h3>
                      Báo cáo trước tái khám của bệnh nhân (B01) <span className="src bn">BN nhập</span>
                    </h3>
                  </header>
                  {!preVisit ? (
                    <div className="empty">Bệnh nhân chưa gửi báo cáo trước tái khám cho lần khám này.</div>
                  ) : (
                    <dl className="kv">
                      <dt>Tuân thủ thuốc</dt>
                      <dd>{preVisit.medicationAdherence ?? '—'}</dd>
                      <dt>Tác dụng phụ</dt>
                      <dd>{preVisit.adverseEffects ?? '—'}</dd>
                      <dt>Diễn biến triệu chứng</dt>
                      <dd>{preVisit.symptomChange ?? '—'}</dd>
                      <dt>Câu hỏi cho bác sĩ</dt>
                      <dd>{preVisit.patientQuestions ?? '—'}</dd>
                    </dl>
                  )}
                </section>
              )}
            </div>
          )}

          {activeStep === 's22' && (
            <StepLesionsStimulation
              mode="lesions"
              recordId={record.recordId}
              recordType={record.recordType}
              examId={activeExamId}
              isResponsibleDoctor={isResponsibleDoctor}
            />
          )}

          {activeStep === 's24' && (
            <StepLesionsStimulation
              mode="stimulation"
              recordId={record.recordId}
              recordType={record.recordType}
              examId={activeExamId}
              isResponsibleDoctor={isResponsibleDoctor}
            />
          )}

          {activeStep === 's25' && (
            <StepLabsScoresVitals
              mode="scores"
              recordId={record.recordId}
              patientId={record.patientId}
              recordType={record.recordType}
              examId={activeExamId}
              onScoresUpdated={onScoresUpdated}
            />
          )}

          {activeStep === 's3' && (
            <StepHistoryDiagnosis
              mode="history"
              record={record}
              detail={detail}
              onRecordUpdated={onRecordUpdated}
              onDetailChanged={onDetailChanged}
            />
          )}

          {activeStep === 's4' && (
            <StepLabsScoresVitals
              mode="vitals"
              recordId={record.recordId}
              patientId={record.patientId}
              recordType={record.recordType}
              examId={activeExamId}
            />
          )}

          {activeStep === 's5' && (
            <StepLabsScoresVitals
              mode="labs"
              recordId={record.recordId}
              patientId={record.patientId}
              recordType={record.recordType}
              examId={activeExamId}
            />
          )}

          {activeStep === 's6' && (
            <StepHistoryDiagnosis
              mode="diagnosis"
              record={record}
              detail={detail}
              onRecordUpdated={onRecordUpdated}
              onDetailChanged={onDetailChanged}
            />
          )}

          {activeStep === 's7' && <StepPrescriptions recordId={record.recordId} examId={activeExamId} />}

          {activeStep === 's8' && (
            <div>
              {examError && (
                <div className="alert err">
                  <span>⚠</span>
                  <div>{examError}</div>
                </div>
              )}

              <section className="card">
                <header className="card-h">
                  <h3>
                    <span className="no">8</span>Hẹn khám lại
                  </h3>
                  <div className="row" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="btn sec sm"
                      disabled={savingExam || !activeExamId}
                      onClick={() => void updateCurrentVisit('draft')}
                    >
                      {savingExam ? 'Đang lưu…' : 'Lưu nháp'}
                    </button>
                    <button
                      type="button"
                      className="btn ok sm"
                      disabled={savingExam || !activeExamId}
                      onClick={() => void updateCurrentVisit('completed')}
                    >
                      {savingExam ? 'Đang lưu…' : '✓ Hoàn tất lần khám'}
                    </button>
                  </div>
                </header>
                <div className="grid">
                  <div className="fld">
                    <label className="lbl" htmlFor="fup-date"><span>Ngày hẹn tái khám</span></label>
                    <input id="fup-date" type="date" value={followUpDate} onChange={e => setFollowUpDate(e.target.value)} />
                    <div className="hint">Bệnh nhân sẽ nhận lời nhắc lịch qua app.</div>
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Chọn nhanh</span></div>
                    <div className="row" style={{ gap: 6 }}>
                      {[
                        { label: '+2 tuần', days: 14 },
                        { label: '+4 tuần', days: 28 },
                        { label: '+8 tuần', days: 56 },
                        { label: '+3 tháng', days: 90 },
                      ].map(q => (
                        <button
                          key={q.days}
                          type="button"
                          className="btn sec sm"
                          onClick={() => setFollowUpDate(addDaysIso(examDate || todayIso(), q.days))}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              <section className="card">
                <header className="card-h">
                  <h3>
                    <span className="no">9</span>Tóm tắt buổi khám &amp; Hướng xử trí lần sau
                  </h3>
                  <button type="button" className="btn sec sm" onClick={generateAutoSummary}>
                    ✦ Tạo tóm tắt tự động
                  </button>
                </header>
                <div className="fld" style={{ marginBottom: 12 }}>
                  <label className="lbl" htmlFor="ex-sum"><span>Tóm tắt buổi khám</span></label>
                  <textarea id="ex-sum" rows={5} value={visitSummary} onChange={e => setVisitSummary(e.target.value)} />
                </div>
                <div className="fld" style={{ marginBottom: 12 }}>
                  <label className="lbl" htmlFor="ex-plan"><span>Hướng xử trí lần sau</span></label>
                  <textarea id="ex-plan" rows={3} value={nextVisitPlan} onChange={e => setNextVisitPlan(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="ex-inst"><span>Lời dặn cho bệnh nhân</span></label>
                  <textarea id="ex-inst" rows={2} value={instructions} onChange={e => setInstructions(e.target.value)} />
                </div>
              </section>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
