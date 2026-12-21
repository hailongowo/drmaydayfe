import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type StimulationResultItem = {
  resultId: number;
  sessionId: number;
  testTypeId: number;
  testTypeName: string;
  result: string | null;
  otherTriggerName: string | null;
  numericThreshold: number | null;
  textThreshold: string | null;
  unit: string | null;
  itchNrsScore: number | null;
  painNrsScore: number | null;
  burningNrsScore: number | null;
};

export type StimulationSession = {
  sessionId: number;
  examId: number;
  antihistamineDiscontinued: boolean | null;
  antihistamineDiscontinuationDays: number | null;
  corticosteroidDiscontinued: boolean | null;
  corticosteroidDiscontinuationDays: number | null;
  results: StimulationResultItem[];
};

export type StimulationDraft = {
  antihistamineDiscontinued: '' | 'true' | 'false';
  antihistamineDays: string;
  corticosteroidDiscontinued: '' | 'true' | 'false';
  corticosteroidDays: string;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new RequestError('malformed');
  return v;
}

function optNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v !== 'number' || Number.isNaN(v)) throw new RequestError('malformed');
  return v;
}

function optBool(v: unknown): boolean | null {
  if (v == null) return null;
  if (typeof v !== 'boolean') throw new RequestError('malformed');
  return v;
}

function decodeResultItem(data: unknown): StimulationResultItem {
  if (!object(data)) throw new RequestError('malformed');
  const resultId = positiveInt(data.stimulation_test_result_id);
  const sessionId = positiveInt(data.stimulation_test_session_id);
  const testTypeId = positiveInt(data.test_type_id);
  if (!resultId || !sessionId || !testTypeId || typeof data.test_type_name !== 'string') {
    throw new RequestError('malformed');
  }
  return {
    resultId,
    sessionId,
    testTypeId,
    testTypeName: data.test_type_name,
    result: optStr(data.result),
    otherTriggerName: optStr(data.other_trigger_name),
    numericThreshold: optNum(data.numeric_threshold),
    textThreshold: optStr(data.text_threshold),
    unit: optStr(data.unit),
    itchNrsScore: optNum(data.itch_nrs_score),
    painNrsScore: optNum(data.pain_nrs_score),
    burningNrsScore: optNum(data.burning_nrs_score),
  };
}

export function decodeStimulationSession(expectedExamId?: number) {
  return (data: unknown): StimulationSession => {
    if (!object(data)) throw new RequestError('malformed');
    const sessionId = positiveInt(data.stimulation_test_session_id);
    const examId = positiveInt(data.exam_id);
    if (!sessionId || !examId || (expectedExamId !== undefined && examId !== expectedExamId)) {
      throw new RequestError('malformed');
    }
    const rawResults = Array.isArray(data.results) ? data.results : [];
    return {
      sessionId,
      examId,
      antihistamineDiscontinued: optBool(data.antihistamine_discontinued),
      antihistamineDiscontinuationDays: optNum(data.antihistamine_discontinuation_days),
      corticosteroidDiscontinued: optBool(data.corticosteroid_discontinued),
      corticosteroidDiscontinuationDays: optNum(data.corticosteroid_discontinuation_days),
      results: rawResults.map(decodeResultItem),
    };
  };
}

export function validateStimulationDraft(draft: StimulationDraft) {
  const errors: Partial<Record<keyof StimulationDraft, string>> = {};
  const body: Record<string, unknown> = {};

  if (!draft.antihistamineDiscontinued) {
    errors.antihistamineDiscontinued = 'Chọn trạng thái ngừng thuốc kháng histamine.';
  } else {
    const dis = draft.antihistamineDiscontinued === 'true';
    body.antihistamine_discontinued = dis;
    if (dis) {
      const t = draft.antihistamineDays.trim();
      if (!/^\d+$/.test(t)) {
        errors.antihistamineDays = 'Nhập số ngày ngừng thuốc (số nguyên không âm).';
      } else {
        body.antihistamine_discontinuation_days = Number(t);
      }
    }
    // AC-O: when switching Có → Không, do NOT send old discontinuation days
  }

  if (!draft.corticosteroidDiscontinued) {
    errors.corticosteroidDiscontinued = 'Chọn trạng thái ngừng thuốc corticosteroid.';
  } else {
    const dis = draft.corticosteroidDiscontinued === 'true';
    body.corticosteroid_discontinued = dis;
    if (dis) {
      const t = draft.corticosteroidDays.trim();
      if (!/^\d+$/.test(t)) {
        errors.corticosteroidDays = 'Nhập số ngày ngừng thuốc (số nguyên không âm).';
      } else {
        body.corticosteroid_discontinuation_days = Number(t);
      }
    }
  }

  const valid = Object.keys(errors).length === 0;
  return { valid, errors, body };
}

// P808 · CIndU Test Types (A119) & Result CRUD (A121–A123)
export type TestTypeItem = {
  testTypeId: number;
  testTypeName: string;
  procedureMethod: string | null;
  standardDuration: number | null;
};

export function decodeTestTypes(data: unknown): TestTypeItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!object(row)) throw new RequestError('malformed');
    const testTypeId = positiveInt(row.test_type_id);
    if (!testTypeId || typeof row.test_type_name !== 'string') throw new RequestError('malformed');
    return {
      testTypeId,
      testTypeName: row.test_type_name,
      procedureMethod: optStr(row.procedure_method),
      standardDuration: optNum(row.standard_duration),
    };
  });
}

export function decodeStimulationResultList(data: unknown): StimulationResultItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(decodeResultItem);
}

export function decodeStimulationResult(data: unknown): StimulationResultItem {
  return decodeResultItem(data);
}

export type StimulationResultDraft = {
  testTypeId: string;
  result: string;
  otherTriggerName: string;
  numericThreshold: string;
  textThreshold: string;
  unit: string;
  itchNrs: string;
  painNrs: string;
  burningNrs: string;
};

export function validateStimulationResultDraft(draft: StimulationResultDraft) {
  const errors: string[] = [];
  const body: Record<string, unknown> = {};

  const typeId = positiveInt(Number(draft.testTypeId));
  if (!typeId) errors.push('Chọn loại nghiệm pháp kích thích.');
  else body.test_type_id = typeId;

  if (draft.result.trim()) body.result = draft.result.trim();
  if (draft.otherTriggerName.trim()) body.other_trigger_name = draft.otherTriggerName.trim();
  if (draft.unit.trim()) body.unit = draft.unit.trim();

  const numRaw = draft.numericThreshold.trim();
  const txtRaw = draft.textThreshold.trim();
  // AC-O: XOR threshold check — never send both numeric_threshold and text_threshold
  if (numRaw && txtRaw) {
    errors.push('Chỉ nhập ngưỡng số HOẶC ngưỡng chữ, không gửi đồng thời cả hai.');
  } else if (numRaw) {
    const n = Number(numRaw);
    if (!Number.isFinite(n)) errors.push('Ngưỡng số không hợp lệ.');
    else body.numeric_threshold = n;
  } else if (txtRaw) {
    body.text_threshold = txtRaw;
  }

  const checkNrs = (raw: string, label: string, key: string) => {
    const s = raw.trim();
    if (!s) return;
    if (!/^\d+$/.test(s)) {
      errors.push(`${label} phải là số nguyên 0–10.`);
      return;
    }
    const n = Number(s);
    if (n < 0 || n > 10) errors.push(`${label} phải nằm trong khoảng 0–10.`);
    else body[key] = n;
  };

  checkNrs(draft.itchNrs, 'Ngứa NRS', 'itch_nrs_score');
  checkNrs(draft.painNrs, 'Đau NRS', 'pain_nrs_score');
  checkNrs(draft.burningNrs, 'Bỏng rát NRS', 'burning_nrs_score');

  const valid = errors.length === 0;
  return { valid, errors, body: valid ? body : undefined };
}
