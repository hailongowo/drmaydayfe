import { useEffect, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeExamDetail,
  decodePreVisitReport,
  type ExamDetail,
  type ExamHistoryItem,
  type MedicalRecordDetail,
  type MedicalRecordItem,
  PRE_VISIT_ADHERENCE_LABELS,
  PRE_VISIT_REASON_LABELS,
  PRE_VISIT_RESPONSE_LABELS,
  type PreVisitReportData,
} from '@/features/records/types';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { Icon } from '@/features/shared/Icon';
import { CheckMorphIcon } from '@/features/shared/MorphingIcons';
import { useToast } from '@/features/shared/ToastContext';
import { StepHistoryDiagnosis } from '@/features/workspace/clinical/StepHistoryDiagnosis';
import { StepLabsScoresVitals } from '@/features/workspace/clinical/StepLabsScoresVitals';
import { StepLesionsStimulation } from '@/features/workspace/clinical/StepLesionsStimulation';
import { StepPrescriptions } from '@/features/workspace/clinical/StepPrescriptions';
import { addDaysIso, formatDateTimeVn, formatDateVn, positiveInt, todayIso } from '@/shared/dates';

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

const EXAM_SESSION_TYPES = [
  { value: 'Kham lan dau', label: 'Khám lần đầu' },
  { value: 'Tai kham', label: 'Tái khám' },
  { value: 'Cap cuu', label: 'Cấp cứu' },
  { value: 'Kham chuyen khoa', label: 'Khám chuyên khoa' },
] as const;

type ClinicOption = { clinicId: number; clinicName: string };

type Props = {
  record: MedicalRecordItem;
  detail: MedicalRecordDetail | null;
  visits: ExamHistoryItem[];
  activeExamId: number | null;
  activeStep: ClinicalStepId;
  isClosed?: boolean;
  onSelectStep: (step: ClinicalStepId) => void;
  onMoveStep?: (dir: -1 | 1) => void;
  onSelectExamId: (examId: number) => void;
  onRecordUpdated: (next: MedicalRecordItem) => void;
  onDetailChanged: () => void;
  onVisitsChanged: (createdExamId?: number) => void;
  onScoresUpdated?: (summary: { uas7?: number | null; uct?: number | null; dlqi?: number | null }) => void;
};

export function TabClinical({
  record,
  detail,
  visits,
  activeExamId,
  activeStep,
  isClosed = false,
  onSelectStep,
  onMoveStep,
  onSelectExamId,
  onRecordUpdated,
  onDetailChanged,
  onVisitsChanged,
  onScoresUpdated,
}: Props) {
  const { client, session } = useSession();
  const { pushToast } = useToast();
  const isMan = record.recordType === 'MAN';

  const [clinics, setClinics] = useState<ClinicOption[]>([]);
  const [examDetail, setExamDetail] = useState<ExamDetail | null>(null);
  const [preVisit, setPreVisit] = useState<PreVisitReportData | null>(null);
  const [creatingVisit, setCreatingVisit] = useState(false);
  const [confirmCompleteExam, setConfirmCompleteExam] = useState(false);

  // Visit fields (A60 / A72)
  const [examDate, setExamDate] = useState(todayIso());
  const [clinicId, setClinicId] = useState('');
  const [examSessionType, setExamSessionType] = useState('');
  const [serumCollected, setSerumCollected] = useState<'' | 'true' | 'false'>('');
  const [hasFever, setHasFever] = useState<'' | 'true' | 'false'>('');
  const [feverTemp, setFeverTemp] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [visitSummary, setVisitSummary] = useState('');
  const [nextVisitPlan, setNextVisitPlan] = useState('');
  const [instructions, setInstructions] = useState('');
  const [savingExam, setSavingExam] = useState(false);
  const [examError, setExamError] = useState('');

  // Load clinics for doctor's branch (A08 -> ADM_CLINIC_LIST)
  useEffect(() => {
    let active = true;
    void client
      .get('A08', undefined, data => (isRecord(data) ? positiveInt(data.branch_id) ?? null : null))
      .then(branchId => {
        if (!active || !branchId) return [];
        return client.get('ADM_CLINIC_LIST', { path: { branch_id: branchId } }, data => {
          if (!Array.isArray(data)) return [];
          return data
            .filter(isRecord)
            .map(c => ({
              clinicId: positiveInt(c.clinic_id) ?? 0,
              clinicName: typeof c.clinic_name === 'string' ? c.clinic_name : `Phòng khám #${c.clinic_id ?? ''}`,
            }))
            .filter(c => c.clinicId > 0);
        });
      })
      .then(list => {
        if (active && Array.isArray(list)) setClinics(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [client]);

  useEffect(() => {
    if (!activeExamId) {
      setExamDetail(null);
      setPreVisit(null);
      return;
    }
    let active = true;
    setExamError('');
    // Task 7.6: Pre-visit report B.9 for MAN visit N (N >= 2) was submitted against the previous visit (N - 1).
    const currentSummary = visits.find(v => v.examId === activeExamId);
    const prevVisit =
      isMan && currentSummary && currentSummary.visitNumber > 1
        ? visits
            .filter(v => v.visitNumber < currentSummary.visitNumber)
            .sort((a, b) => b.visitNumber - a.visitNumber)[0] ?? null
        : null;

    void Promise.allSettled([
      client.get('A65', { path: { exam_id: activeExamId } }, decodeExamDetail),
      prevVisit
        ? client.get('B01', { path: { exam_id: prevVisit.examId } }, decodePreVisitReport)
        : Promise.resolve(null),
    ]).then(([exRes, pvRes]) => {
      if (!active) return;
      if (exRes.status === 'fulfilled') {
        const ex = exRes.value;
        setExamDetail(ex);
        setExamDate(ex.examDate.slice(0, 10));
        setClinicId(ex.clinicId != null ? String(ex.clinicId) : '');
        setExamSessionType(ex.examSessionType ?? '');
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
  }, [client, activeExamId, isMan, visits]);

  function refreshActiveExam() {
    if (!activeExamId) return;
    void client
      .get('A65', { path: { exam_id: activeExamId } }, decodeExamDetail)
      .then(ex => setExamDetail(ex))
      .catch(() => {});
  }

  const responsibleDoctorId = examDetail?.doctorId ?? null;
  const isResponsibleDoctor =
    responsibleDoctorId !== null && session !== null && responsibleDoctorId === session.user.personId;

  const currentVisitNumber =
    examDetail?.visitNumber ?? visits.find(v => v.examId === activeExamId)?.visitNumber ?? 1;

  async function createNewVisit() {
    if (savingExam || isClosed) return;
    if (hasFever === 'true' && !feverTemp.trim()) {
      setExamError('Khi chọn có sốt, vui lòng nhập nhiệt độ (°C).');
      return;
    }
    setSavingExam(true);
    setExamError('');
    try {
      const body: Record<string, unknown> = {
        record_id: record.recordId,
        exam_date: examDate || todayIso(),
      };
      if (clinicId) body.clinic_id = Number(clinicId);
      if (examSessionType) body.exam_session_type = examSessionType;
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
    if (!activeExamId || savingExam || isClosed) return;
    if (hasFever === 'true' && !feverTemp.trim()) {
      setExamError('Khi chọn có sốt, vui lòng nhập nhiệt độ (°C).');
      return;
    }
    setSavingExam(true);
    setExamError('');
    try {
      const body: Record<string, unknown> = {};
      if (examDate) body.exam_date = examDate;
      if (clinicId) body.clinic_id = Number(clinicId);
      if (examSessionType) body.exam_session_type = examSessionType;
      if (serumCollected) body.serum_sample_collected = serumCollected === 'true';
      if (hasFever) body.has_fever = hasFever === 'true';
      if (hasFever === 'true' && feverTemp.trim()) body.fever_temperature_c = Number(feverTemp);
      if (followUpDate) body.follow_up_date = followUpDate;
      if (visitSummary.trim()) body.visit_summary = visitSummary.trim();
      if (nextVisitPlan.trim()) body.next_visit_plan = nextVisitPlan.trim();
      if (instructions.trim()) body.instructions = instructions.trim();
      if (targetStatus) body.status = targetStatus;

      const updated = await client.write('A72', { path: { exam_id: activeExamId }, body }, decodeExamDetail);
      setConfirmCompleteExam(false);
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
      setConfirmCompleteExam(false);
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
  const currentStepIdx = Math.max(0, visibleSteps.findIndex(s => s.id === activeStep));
  const currentStepMeta = visibleSteps[currentStepIdx] ?? visibleSteps[0]!;
  const hasCustomSessionType =
    examSessionType !== '' && !EXAM_SESSION_TYPES.some(t => t.value === examSessionType);

  return (
    <div className="pane">
      {isClosed && (
        <div className="alert warn" style={{ marginBottom: 12 }}>
          <Icon name="lock" size={18} />
          <div>Hồ sơ bệnh án đã đóng. Tab chuyên môn hiện đang ở chế độ chỉ đọc.</div>
        </div>
      )}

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
              <Icon name="stethoscope" size={18} color="var(--pri)" />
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
              disabled={isClosed}
              onClick={() => {
                setCreatingVisit(true);
                setExamDate(todayIso());
                setClinicId(clinics[0] ? String(clinics[0].clinicId) : '');
                setExamSessionType(visits.length === 0 ? 'Kham lan dau' : 'Tai kham');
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
              <Icon name="plus" size={15} />
              Tạo lần khám mới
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
                    <Icon name="alert-circle" size={18} />
                    <div>{examError}</div>
                  </div>
                )}

                <section className="card">
                  <header className="card-h">
                    <h3>
                      <span className="no">1</span>
                      {creatingVisit || !activeExamId
                        ? 'Tạo lần khám mới'
                        : `Thông tin lần khám #${activeExamId}`}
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
                        disabled={savingExam || isClosed}
                        onClick={() => void (creatingVisit || !activeExamId ? createNewVisit() : updateCurrentVisit())}
                      >
                        {savingExam ? 'Đang lưu…' : creatingVisit || !activeExamId ? 'Tạo lần khám' : 'Lưu lần khám'}
                      </button>
                    </div>
                  </header>

                  <div className="grid">
                    <div className="fld">
                      <label className="lbl" htmlFor="ex-date">
                        <span>Ngày khám</span>
                        <b className="req">*</b>
                      </label>
                      <input
                        id="ex-date"
                        type="date"
                        disabled={isClosed}
                        value={examDate}
                        onChange={e => setExamDate(e.target.value)}
                      />
                    </div>
                    <div className="fld">
                      <label className="lbl" htmlFor="ex-clinic">
                        <span>Phòng khám</span>
                      </label>
                      <select
                        id="ex-clinic"
                        disabled={isClosed}
                        value={clinicId}
                        onChange={e => setClinicId(e.target.value)}
                      >
                        <option value="">— Chọn phòng khám —</option>
                        {clinics.map(c => (
                          <option key={c.clinicId} value={c.clinicId}>
                            {c.clinicName}
                          </option>
                        ))}
                        {clinicId && !clinics.some(c => String(c.clinicId) === clinicId) && (
                          <option value={clinicId}>
                            {examDetail?.clinicName ?? `Phòng khám #${clinicId}`}
                          </option>
                        )}
                      </select>
                    </div>
                    <div className="fld">
                      <label className="lbl" htmlFor="ex-session-type">
                        <span>Loại phiên khám</span>
                      </label>
                      <select
                        id="ex-session-type"
                        disabled={isClosed}
                        value={examSessionType}
                        onChange={e => setExamSessionType(e.target.value)}
                      >
                        <option value="">— Chọn loại phiên khám —</option>
                        {EXAM_SESSION_TYPES.map(t => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                        {hasCustomSessionType && <option value={examSessionType}>{examSessionType}</option>}
                      </select>
                    </div>
                    <div className="fld">
                      <div className="lbl">
                        <span>Bác sĩ khám</span>
                        <span className="src auto">Tự động</span>
                      </div>
                      <input type="text" readOnly value={examDetail?.doctorName ?? session?.user.fullName ?? 'Bác sĩ'} />
                    </div>
                    <div className="fld">
                      <div className="lbl"><span>Lưu huyết thanh</span></div>
                      <div className="chips">
                        {(['true', 'false'] as const).map(v => (
                          <button
                            key={v}
                            type="button"
                            disabled={isClosed}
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
                              disabled={isClosed}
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
                              disabled={isClosed}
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

                {/* Pre-visit report B.9 (B01 - MAN only, visit >= 2, read-only for doctor) */}
                {isMan && activeExamId && !creatingVisit && currentVisitNumber >= 2 && (
                  <section className="card">
                    <header className="card-h">
                      <h3>
                        Báo cáo trước tái khám của bệnh nhân <span className="src bn">BN nhập</span>
                      </h3>
                      {preVisit?.updatedAt && (
                        <span className="muted sm">
                          Cập nhật: {formatDateTimeVn(preVisit.updatedAt)}
                          {preVisit.locked ? ' · Đã khóa' : ''}
                        </span>
                      )}
                    </header>
                    {!preVisit ? (
                      <div className="empty">Bệnh nhân chưa gửi báo cáo trước tái khám cho lần khám này.</div>
                    ) : (
                      <dl className="kv">
                        <dt>Tuân thủ thuốc</dt>
                        <dd>
                          {preVisit.medicationAdherence
                            ? PRE_VISIT_ADHERENCE_LABELS[preVisit.medicationAdherence] ?? preVisit.medicationAdherence
                            : '—'}
                        </dd>
                        {(preVisit.nonAdherenceReasons.length > 0 || preVisit.nonAdherenceOtherReason) && (
                          <>
                            <dt>Lý do chưa tuân thủ</dt>
                            <dd>
                              {preVisit.nonAdherenceReasons
                                .map(r => PRE_VISIT_REASON_LABELS[r] ?? r)
                                .join(', ')}
                              {preVisit.nonAdherenceOtherReason ? ` (${preVisit.nonAdherenceOtherReason})` : ''}
                            </dd>
                          </>
                        )}
                        <dt>Tác dụng phụ</dt>
                        <dd>
                          {preVisit.hasSideEffects === true
                            ? `Có${preVisit.adverseEffects ? ` — ${preVisit.adverseEffects}` : ''}`
                            : preVisit.hasSideEffects === false
                              ? 'Không có tác dụng phụ'
                              : preVisit.adverseEffects ?? '—'}
                        </dd>
                        <dt>Đáp ứng điều trị / Diễn biến</dt>
                        <dd>
                          {preVisit.symptomChange
                            ? PRE_VISIT_RESPONSE_LABELS[preVisit.symptomChange] ?? preVisit.symptomChange
                            : '—'}
                        </dd>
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
                examDetail={examDetail}
                isClosed={isClosed}
                isResponsibleDoctor={isResponsibleDoctor}
                onFindingsSaved={refreshActiveExam}
              />
            )}

            {activeStep === 's24' && (
              <StepLesionsStimulation
                mode="stimulation"
                recordId={record.recordId}
                recordType={record.recordType}
                examId={activeExamId}
                examDetail={examDetail}
                isClosed={isClosed}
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
                isClosed={isClosed}
                onScoresUpdated={onScoresUpdated}
              />
            )}

            {activeStep === 's3' && (
              <StepHistoryDiagnosis
                mode="history"
                record={record}
                detail={detail}
                isClosed={isClosed}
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
                isClosed={isClosed}
              />
            )}

            {activeStep === 's5' && (
              <StepLabsScoresVitals
                mode="labs"
                recordId={record.recordId}
                patientId={record.patientId}
                recordType={record.recordType}
                examId={activeExamId}
                isClosed={isClosed}
              />
            )}

            {activeStep === 's6' && (
              <StepHistoryDiagnosis
                mode="diagnosis"
                record={record}
                detail={detail}
                isClosed={isClosed}
                onRecordUpdated={onRecordUpdated}
                onDetailChanged={onDetailChanged}
              />
            )}

            {activeStep === 's7' && (
              <StepPrescriptions recordId={record.recordId} examId={activeExamId} isClosed={isClosed} />
            )}

            {activeStep === 's8' && (
              <div>
                {examError && (
                  <div className="alert err">
                    <Icon name="alert-circle" size={18} />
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
                        disabled={savingExam || !activeExamId || isClosed}
                        onClick={() => void updateCurrentVisit('draft')}
                      >
                        {savingExam ? 'Đang lưu…' : 'Lưu nháp'}
                      </button>
                      <button
                        type="button"
                        className="btn ok sm"
                        disabled={savingExam || !activeExamId || isClosed}
                        onClick={() => setConfirmCompleteExam(true)}
                      >
                        {savingExam ? (
                          'Đang lưu…'
                        ) : (
                          <>
                            <Icon name="check" size={15} />
                            Hoàn tất lần khám
                          </>
                        )}
                      </button>
                    </div>
                  </header>
                  <div className="grid">
                    <div className="fld">
                      <label className="lbl" htmlFor="fup-date"><span>Ngày hẹn tái khám</span></label>
                      <input
                        id="fup-date"
                        type="date"
                        disabled={isClosed}
                        value={followUpDate}
                        onChange={e => setFollowUpDate(e.target.value)}
                      />
                      <div className="hint">
                        {isMan
                          ? 'Bệnh nhân cần có ngày hẹn tái khám để nhận nhắc lịch và gửi Báo cáo trước tái khám (B.9).'
                          : 'Bệnh nhân sẽ nhận lời nhắc lịch qua app.'}
                      </div>
                    </div>
                    <div className="fld">
                      <div className="lbl"><span>Chọn nhanh</span></div>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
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
                            disabled={isClosed}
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
                    <button type="button" className="btn sec sm" disabled={isClosed} onClick={generateAutoSummary}>
                      <Icon name="sparkles" size={15} />
                      Tạo tóm tắt tự động
                    </button>
                  </header>
                  <div className="fld" style={{ marginBottom: 12 }}>
                    <label className="lbl" htmlFor="ex-sum"><span>Tóm tắt buổi khám</span></label>
                    <textarea
                      id="ex-sum"
                      rows={5}
                      disabled={isClosed}
                      value={visitSummary}
                      onChange={e => setVisitSummary(e.target.value)}
                    />
                  </div>
                  <div className="fld" style={{ marginBottom: 12 }}>
                    <label className="lbl" htmlFor="ex-plan"><span>Hướng xử trí lần sau</span></label>
                    <textarea
                      id="ex-plan"
                      rows={3}
                      disabled={isClosed}
                      value={nextVisitPlan}
                      onChange={e => setNextVisitPlan(e.target.value)}
                    />
                  </div>
                  <div className="fld">
                    <label className="lbl" htmlFor="ex-inst"><span>Lời dặn cho bệnh nhân</span></label>
                    <textarea
                      id="ex-inst"
                      rows={2}
                      disabled={isClosed}
                      value={instructions}
                      onChange={e => setInstructions(e.target.value)}
                    />
                  </div>
                </section>
              </div>
            )}
          </div>

          {onMoveStep && (
            <div className="step-footer">
              <span className="muted sm">
                Bước {currentStepIdx + 1} / {visibleSteps.length} · Dữ liệu được lưu theo từng mục
              </span>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn ghost sm"
                  disabled={currentStepIdx <= 0}
                  onClick={() => onMoveStep(-1)}
                >
                  <Icon name="chevron-left" size={16} />
                  Bước trước
                </button>
                <button
                  type="button"
                  className="btn sec sm"
                  disabled={currentStepIdx >= visibleSteps.length - 1}
                  onClick={() => onMoveStep(1)}
                >
                  Bước tiếp
                  <Icon name="chevron-right" size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        visible={confirmCompleteExam}
        summary={`Hoàn tất lần khám #${activeExamId ?? ''}?`}
        detail={
          isMan && !followUpDate
            ? 'Cảnh báo: Bạn chưa nhập Ngày hẹn tái khám cho bệnh án MẠN này. Nếu hoàn tất khi chưa có ngày hẹn tái khám, bệnh nhân sẽ KHÔNG thể gửi Báo cáo trước tái khám (B.9) trên ứng dụng. Bạn vẫn muốn hoàn tất?'
            : 'Xác nhận lưu tất cả thông tin buổi khám và đánh dấu lần khám này đã hoàn tất?'
        }
        confirmLabel="Hoàn tất lần khám"
        danger={isMan && !followUpDate}
        busy={savingExam}
        onCancel={() => setConfirmCompleteExam(false)}
        onConfirm={() => void updateCurrentVisit('completed')}
      />
    </div>
  );
}
