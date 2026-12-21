import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type LesionManifestation = 'wheals' | 'angioedema' | 'both';
export type WhealDuration = 'lt1h' | '1_24h' | 'gt24h';
export type BranchType = 'CAP' | 'MAN';

export const MANIFESTATION_OPTIONS = [
  { id: 'wheals', label: 'Chỉ nổi sẩn đỏ ngứa (mày đay)' },
  { id: 'angioedema', label: 'Chỉ sưng nề da/niêm mạc không ngứa (phù mạch)' },
  { id: 'both', label: 'Cả sẩn phù và phù mạch' },
] as const;

export const DURATION_6_WEEKS_OPTIONS = [
  { id: 'lt6w', label: 'Chưa đến 6 tuần (dưới 6 tuần)' },
  { id: 'gte6w', label: 'Đã kéo dài từ 6 tuần trở lên' },
] as const;

export const WHEAL_DURATION_OPTIONS = [
  { id: 'lt1h', label: 'Dưới 1 giờ' },
  { id: '1_24h', label: 'Từ 1 đến 24 giờ' },
  { id: 'gt24h', label: 'Trên 24 giờ' },
] as const;

export const YES_NO_UNKNOWN_OPTIONS = [
  { id: 'Khong', label: 'Không' },
  { id: 'Co', label: 'Có' },
  { id: 'Khong_ro', label: 'Không rõ' },
] as const;

export const ANAPHYLAXIS_HISTORY_OPTIONS = [
  { id: 'none', label: 'Không' },
  { id: 'allergy', label: 'Có tiền sử dị ứng' },
  { id: 'anaphylaxis', label: 'Có tiền sử phản vệ (dị ứng nặng)' },
] as const;

export const UNDERLYING_RISK_CONDITIONS = [
  { id: 'asthma', label: 'Hen phế quản' },
  { id: 'copd', label: 'Bệnh phổi tắc nghẽn mạn tính (COPD)' },
  { id: 'allergic_rhinitis', label: 'Viêm mũi dị ứng' },
  { id: 'cardiovascular', label: 'Bệnh tim mạch' },
  { id: 'recurrent_syncope', label: 'Tiền sử ngất / choáng tái diễn' },
  { id: 'mast_cell', label: 'Rối loạn tế bào mast' },
  { id: 'atopic_dermatitis', label: 'Viêm da cơ địa' },
] as const;

export type Step2Answers = {
  manifestation: LesionManifestation | '';
  overSixWeeks: 'lt6w' | 'gte6w' | '';
  whealDuration: WhealDuration | '';
};

export type Step3Answers = {
  suspectedFood: string;
  suspectedDrug: string;
  suspectedInsect: string;
  suspectedOther: string;
  previousSimilarReaction: string;
  anaphylaxisHistory: 'none' | 'allergy' | 'anaphylaxis' | '';
  anaphylaxisDetails: string;
  underlyingConditions: string[];
};

export type RiskAssessment = {
  highRisk: boolean;
  reasons: string[];
};

export function classifyBranch(step2: Step2Answers): BranchType | null {
  if (!step2.manifestation || !step2.overSixWeeks) return null;
  return step2.overSixWeeks === 'gte6w' ? 'MAN' : 'CAP';
}

export function evaluateStep3Risk(step2: Step2Answers, step3: Step3Answers): RiskAssessment {
  const reasons: string[] = [];
  if (step3.anaphylaxisHistory === 'anaphylaxis') {
    reasons.push('Có tiền sử phản vệ (nguy cơ tái phát phản vệ nặng).');
  }
  if (step3.underlyingConditions.includes('cardiovascular')) {
    reasons.push('Có bệnh nền tim mạch.');
  }
  if (step3.underlyingConditions.includes('asthma') || step3.underlyingConditions.includes('copd')) {
    reasons.push('Có bệnh nền hô hấp (hen phế quản / COPD).');
  }
  if (step3.underlyingConditions.includes('recurrent_syncope')) {
    reasons.push('Có tiền sử ngất / choáng tái diễn.');
  }
  if (step3.underlyingConditions.includes('mast_cell')) {
    reasons.push('Có rối loạn tế bào mast.');
  }
  if (step2.whealDuration === 'gt24h') {
    reasons.push('Nốt sẩn phù tồn tại trên 24 giờ (cần bác sĩ phân biệt tổn thương mạch máu).');
  }
  return { highRisk: reasons.length > 0, reasons };
}

export function chronicSubgroupGuidance(manifestation: LesionManifestation | '') {
  if (manifestation === 'angioedema') {
    return {
      title: 'Phù mạch đơn thuần (≥ 6 tuần)',
      advice: 'NÊN ĐẾN CƠ SỞ Y TẾ ĐỂ ĐÁNH GIÁ VÀ TÌM NGUYÊN NHÂN.',
      scales: 'Khuyến nghị theo dõi nhật ký phù mạch AAS7 hằng ngày.',
    };
  }
  if (manifestation === 'both') {
    return {
      title: 'Mày đay mạn tính có kèm phù mạch (CSU / CIndU)',
      advice: 'NÊN ĐẾN CƠ SỞ Y TẾ ĐỂ LÀM TEST CHUYÊN SÂU, QUẢN LÝ VÀ ĐIỀU TRỊ LÂU DÀI.',
      scales: 'Khuyến nghị theo dõi đồng thời UAS7 (sẩn phù & ngứa) và AAS7 (phù mạch).',
    };
  }
  return {
    title: 'Mày đay mạn tính (CSU / CIndU, ≥ 6 tuần)',
    advice: 'NÊN ĐẾN CƠ SỞ Y TẾ ĐỂ QUẢN LÝ, LÀM TEST KÍCH THÍCH KHI CẦN VÀ ĐIỀU TRỊ LÂU DÀI.',
    scales: 'Khuyến nghị theo dõi nhật ký UAS7 liên tục 7 ngày.',
  };
}

// Form Builder types & decoders (FB01–FB04)
export type TemplateOption = {
  id: number;
  optionText: string;
  optionValue: string;
  order: number;
  hasTextInput: boolean;
  triggerImageUpload: boolean;
};

export type TemplateQuestion = {
  questionId: string;
  sectionId: number;
  questionText: string;
  typeQuestion: string;
  placeholder: string | null;
  order: number;
  isRequired: boolean;
  helpText: string | null;
  options: TemplateOption[];
};

export type TemplateSection = {
  sectionId: number;
  title: string;
  order: number;
  isRequired: boolean;
  filledBy: string | null;
  questions: TemplateQuestion[];
};

export type TemplateTree = {
  codeTemplate: string;
  name: string;
  description: string | null;
  sections: TemplateSection[];
};

export type FormRecordCreated = {
  medicalRecordId: number;
  patientId: number;
  recordType: string;
  templateId: string | null;
  status: string;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}

export function decodeTemplateTree(data: unknown): TemplateTree {
  if (!object(data) || typeof data.code_template !== 'string' || typeof data.name !== 'string') {
    throw new RequestError('malformed');
  }
  const rawSections = Array.isArray(data.sections) ? data.sections : [];
  const sections: TemplateSection[] = rawSections.map(s => {
    if (!object(s)) throw new RequestError('malformed');
    const sectionId = positiveInt(s.section_id);
    if (!sectionId || typeof s.title !== 'string') throw new RequestError('malformed');
    const rawQs = Array.isArray(s.questions) ? s.questions : [];
    const questions: TemplateQuestion[] = rawQs.map(q => {
      if (!object(q) || typeof q.question_id !== 'string' || typeof q.question_text !== 'string') {
        throw new RequestError('malformed');
      }
      const rawOpts = Array.isArray(q.options) ? q.options : [];
      const options: TemplateOption[] = rawOpts.map(o => {
        if (!object(o)) throw new RequestError('malformed');
        const id = positiveInt(o.id);
        if (!id || typeof o.option_text !== 'string' || typeof o.option_value !== 'string') {
          throw new RequestError('malformed');
        }
        return {
          id,
          optionText: o.option_text,
          optionValue: o.option_value,
          order: typeof o.order === 'number' ? o.order : 0,
          hasTextInput: Boolean(o.has_text_input),
          triggerImageUpload: Boolean(o.trigger_image_upload),
        };
      }).sort((a, b) => a.order - b.order);

      return {
        questionId: q.question_id,
        sectionId,
        questionText: q.question_text,
        typeQuestion: typeof q.type_question === 'string' ? q.type_question : 'text',
        placeholder: optStr(q.placeholder),
        order: typeof q.order === 'number' ? q.order : 0,
        isRequired: Boolean(q.is_required),
        helpText: optStr(q.help_text),
        options,
      };
    }).sort((a, b) => a.order - b.order);

    return {
      sectionId,
      title: s.title,
      order: typeof s.order === 'number' ? s.order : 0,
      isRequired: Boolean(s.is_required),
      filledBy: optStr(s.filled_by),
      questions,
    };
  }).sort((a, b) => a.order - b.order);

  return {
    codeTemplate: data.code_template,
    name: data.name,
    description: optStr(data.description),
    sections,
  };
}

export function decodeFormRecordCreated(data: unknown): FormRecordCreated {
  if (!object(data)) throw new RequestError('malformed');
  const medicalRecordId = positiveInt(data.medical_record_id);
  const patientId = positiveInt(data.patient_id);
  if (!medicalRecordId || !patientId || typeof data.record_type !== 'string') {
    throw new RequestError('malformed');
  }
  return {
    medicalRecordId,
    patientId,
    recordType: data.record_type,
    templateId: optStr(data.template_id),
    status: typeof data.status === 'string' ? data.status : 'draft',
  };
}

export type AnswerValueMap = Record<string, { text?: string; optionId?: number; multiValues?: string[] }>;

export type StoredFormAnswer = {
  id: number;
  medicalRecordId: number;
  questionId: string;
  questionOptionId: number | null;
  answerText: string | null;
  answerValue: unknown;
};

export function decodeStoredAnswers(data: unknown): StoredFormAnswer[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!object(row)) throw new RequestError('malformed');
    const id = positiveInt(row.id);
    const medicalRecordId = positiveInt(row.medical_record_id);
    if (!id || !medicalRecordId || typeof row.question_id !== 'string') {
      throw new RequestError('malformed');
    }
    return {
      id,
      medicalRecordId,
      questionId: row.question_id,
      questionOptionId: positiveInt(row.question_option_id) ?? null,
      answerText: optStr(row.answer_text),
      answerValue: row.answer_value ?? null,
    };
  });
}

export function storedAnswersToMap(list: readonly StoredFormAnswer[]): AnswerValueMap {
  const map: AnswerValueMap = {};
  for (const item of list) {
    const entry: { text?: string; optionId?: number; multiValues?: string[] } = {};
    if (item.questionOptionId !== null) entry.optionId = item.questionOptionId;
    if (item.answerText) entry.text = item.answerText;
    if (Array.isArray(item.answerValue)) {
      entry.multiValues = item.answerValue.map(v => String(v));
    }
    map[item.questionId] = entry;
  }
  return map;
}

// FB05 · Active templates list & AI01–AI03 · Answer images
export type TemplateSummary = {
  codeTemplate: string;
  name: string;
  description: string | null;
  version: string | null;
  isActive: boolean;
};

export function decodeTemplateListPage(data: unknown): TemplateSummary[] {
  if (!object(data) || !Array.isArray(data.content)) throw new RequestError('malformed');
  return data.content.map(item => {
    if (!object(item) || typeof item.code_template !== 'string' || typeof item.name !== 'string') {
      throw new RequestError('malformed');
    }
    return {
      codeTemplate: item.code_template,
      name: item.name,
      description: optStr(item.description),
      version: optStr(item.version),
      isActive: Boolean(item.is_active),
    };
  });
}

export type AnswerImageItem = {
  id: number;
  attachmentId: number;
  optionValue: string | null;
  fileUrl: string;
  fileName: string | null;
};

export function decodeAnswerImageCreated(data: unknown): AnswerImageItem {
  if (!object(data)) throw new RequestError('malformed');
  const id = positiveInt(data.answer_image_id);
  const attachmentId = positiveInt(data.attachment_id);
  if (!id || !attachmentId || typeof data.file_url !== 'string' || !/^https?:\/\//i.test(data.file_url.trim())) {
    throw new RequestError('malformed');
  }
  return {
    id,
    attachmentId,
    optionValue: optStr(data.option_value),
    fileUrl: data.file_url.trim(),
    fileName: null,
  };
}

export function decodeAnswerImageList(data: unknown): AnswerImageItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!object(row) || !object(row.attachment)) throw new RequestError('malformed');
    const id = positiveInt(row.id);
    const attachmentId = positiveInt(row.attachment.attachment_id);
    const fileUrl = typeof row.attachment.file_url === 'string' ? row.attachment.file_url.trim() : '';
    if (!id || !attachmentId || !/^https?:\/\//i.test(fileUrl)) {
      throw new RequestError('malformed');
    }
    return {
      id,
      attachmentId,
      optionValue: optStr(row.option_value),
      fileUrl,
      fileName: optStr(row.attachment.file_name),
    };
  });
}

export function buildAnswerItems(questions: readonly TemplateQuestion[], values: AnswerValueMap) {
  const items: Record<string, unknown>[] = [];
  for (const q of questions) {
    const val = values[q.questionId];
    if (!val) continue;
    if (val.optionId !== undefined) {
      items.push({
        question_id: q.questionId,
        question_option_id: val.optionId,
        ...(val.text?.trim() ? { answer_text: val.text.trim() } : {}),
      });
    } else if (val.multiValues && val.multiValues.length > 0) {
      items.push({
        question_id: q.questionId,
        answer_value: val.multiValues,
        ...(val.text?.trim() ? { answer_text: val.text.trim() } : {}),
      });
    } else if (val.text?.trim()) {
      items.push({
        question_id: q.questionId,
        answer_text: val.text.trim(),
      });
    }
  }
  return items;
}
