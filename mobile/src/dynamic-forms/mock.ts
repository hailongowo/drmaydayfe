import type { Reply } from '../auth/contracts.ts';
import {
  canDesignTemplates, canEditSection, canViewDynamicForms, DynamicFormError,
  formatFlag, isFilledBy, isQuestionType, parseFlag, parseOrder, validateTemplateGraph,
} from './contracts.ts';
import type {
  DynamicFormsScope, DynamicFormsSource, FilledBy, FormOption, FormQuestion, FormSection,
  PutAnswersWireBody, QuestionWireBody, SectionWireBody, TemplateDetail, TemplateWireBody,
} from './contracts.ts';

type StoredRecordMeta = {
  recordId: string;
  ownerAccountId: string;
  status: 'draft' | 'pending' | 'in_progress' | 'completed' | 'cancelled';
  templateId: string;
  templateVersion: string;
};

type StoredAnswer = {
  id: number;
  medical_record_id: number;
  answered_by: number;
  created_at: string;
  updated_at: string;
  question_id: string;
  question_option_id?: number;
  answer_text?: string;
  answer_value?: Record<string, unknown>;
};

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', 'Kiểm tra câu cha và thứ tự phần.'],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '2006', 'Không tìm thấy tài nguyên'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
};

const ok = (data: unknown): Reply => ({ status: 200, body: { code: '1000', message: 'Thành công', data } });
const created = (data: unknown): Reply => ({ status: 201, body: { code: '1001', message: 'Thành công', data } });
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } });

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new DynamicFormError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new DynamicFormError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function cloneTemplate(template: TemplateDetail): TemplateDetail {
  return {
    ...template,
    sections: template.sections.map((section) => ({
      ...section,
      questions: section.questions.map((question) => ({
        ...question,
        options: question.options.map((opt) => ({ ...opt })),
      })),
    })),
  };
}

function toWireSummary(template: TemplateDetail) {
  return {
    template_id: template.templateId,
    code_template: template.codeTemplate,
    name: template.name,
    description: template.description,
    version: template.version,
    is_active: formatFlag(template.isActive),
    created_at: template.createdAt,
    updated_at: template.updatedAt,
  };
}

function toWireOption(option: FormOption) {
  return {
    ...(option.id ? { id: option.id } : {}),
    option_text: option.optionText,
    option_value: option.optionValue,
    order: String(option.order),
    trigger_image_upload: formatFlag(option.triggerImageUpload),
  };
}

function toWireQuestion(question: FormQuestion) {
  return {
    ...(question.id ? { id: question.id } : {}),
    question_id: question.questionId,
    question_text: question.questionText,
    type_question: question.typeQuestion,
    order: String(question.order),
    is_required: formatFlag(question.isRequired),
    parent_question_id: question.parentQuestionId,
    show_if_answer: question.showIfAnswer,
    allow_image: formatFlag(question.allowImage),
    ...(question.placeholder ? { placeholder: question.placeholder } : {}),
    ...(question.helpText ? { help_text: question.helpText } : {}),
    options: question.options.map(toWireOption),
    section_id: question.sectionId,
  };
}

function toWireSection(section: FormSection, includeQuestions: boolean) {
  return {
    section_id: section.sectionId,
    template_id: section.templateId,
    title: section.title,
    order: String(section.order),
    is_required: formatFlag(section.isRequired),
    filled_by: section.filledBy,
    ...(includeQuestions ? { questions: section.questions.map(toWireQuestion) } : {}),
  };
}

function toWireDetail(template: TemplateDetail) {
  return {
    ...toWireSummary(template),
    sections: template.sections
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((section) => toWireSection({
        ...section,
        questions: section.questions.slice().sort((a, b) => a.order - b.order),
      }, true)),
  };
}

function initialTemplates(): TemplateDetail[] {
  return [
    {
      templateId: '1',
      codeTemplate: 'QA_MAN',
      name: 'Phiếu mày đay mạn QA',
      description: 'Phiếu bệnh án mạn tính có rẽ nhánh sẩn phù / phù mạch và phân quyền filled_by.',
      version: '1.0',
      isActive: true,
      createdAt: '2026-11-25T02:00:00Z',
      updatedAt: '2026-11-25T02:00:00Z',
      sections: [
        {
          sectionId: '10',
          templateId: 'QA_MAN',
          title: 'Triệu chứng hiện tại',
          order: 1,
          isRequired: true,
          filledBy: 'patient',
          questions: [
            {
              id: '101',
              sectionId: '10',
              questionId: 'Q_BIEU_HIEN',
              questionText: 'Bạn có triệu chứng nào hôm nay?',
              typeQuestion: 'radio',
              order: 1,
              isRequired: true,
              parentQuestionId: null,
              showIfAnswer: null,
              allowImage: false,
              options: [
                { id: '1', optionText: 'Không', optionValue: 'khong', order: 1, triggerImageUpload: false },
                { id: '2', optionText: 'Chỉ sẩn phù', optionValue: 'san_phu', order: 2, triggerImageUpload: true },
                { id: '3', optionText: 'Chỉ phù mạch', optionValue: 'phu_mach', order: 3, triggerImageUpload: true },
                { id: '4', optionText: 'Cả sẩn phù và phù mạch', optionValue: 'ca_hai', order: 4, triggerImageUpload: true },
              ],
            },
            {
              id: '102',
              sectionId: '10',
              questionId: 'Q_SAN_PHU_VI_TRI',
              questionText: 'Vị trí sẩn phù thường xuất hiện?',
              typeQuestion: 'text',
              order: 2,
              isRequired: true,
              parentQuestionId: 'Q_BIEU_HIEN',
              showIfAnswer: '{"in":["san_phu","ca_hai"]}',
              allowImage: true,
              placeholder: 'Ví dụ: cẳng tay, lưng, toàn thân',
              options: [],
            },
            {
              id: '103',
              sectionId: '10',
              questionId: 'Q_PHU_MACH_VI_TRI',
              questionText: 'Vị trí phù mạch hiện tại?',
              typeQuestion: 'checkbox',
              order: 3,
              isRequired: true,
              parentQuestionId: 'Q_BIEU_HIEN',
              showIfAnswer: '{"in":["phu_mach","ca_hai"]}',
              allowImage: true,
              options: [
                { id: '5', optionText: 'Mí mắt', optionValue: 'mi_mat', order: 1, triggerImageUpload: true },
                { id: '6', optionText: 'Môi', optionValue: 'moi', order: 2, triggerImageUpload: true },
                { id: '7', optionText: 'Bàn tay / bàn chân', optionValue: 'ban_tay_chan', order: 3, triggerImageUpload: false },
              ],
            },
          ],
        },
        {
          sectionId: '11',
          templateId: 'QA_MAN',
          title: 'Tiền sử & ghi chú chung',
          order: 2,
          isRequired: false,
          filledBy: 'patdoc',
          questions: [
            {
              id: '104',
              sectionId: '11',
              questionId: 'Q_THOI_GIAN_TUAN',
              questionText: 'Thời gian khởi phát (số tuần)',
              typeQuestion: 'number',
              order: 1,
              isRequired: false,
              parentQuestionId: null,
              showIfAnswer: null,
              allowImage: false,
              placeholder: 'Ví dụ: 8',
              options: [],
            },
            {
              id: '105',
              sectionId: '11',
              questionId: 'Q_GHI_CHU_CHUNG',
              questionText: 'Ghi chú diễn biến / yếu tố làm nặng',
              typeQuestion: 'textarea',
              order: 2,
              isRequired: false,
              parentQuestionId: null,
              showIfAnswer: null,
              allowImage: false,
              options: [],
            },
          ],
        },
        {
          sectionId: '12',
          templateId: 'QA_MAN',
          title: 'Đánh giá chuyên môn (Bác sĩ)',
          order: 3,
          isRequired: true,
          filledBy: 'doctor',
          questions: [
            {
              id: '106',
              sectionId: '12',
              questionId: 'Q_BS_DANH_GIA',
              questionText: 'Đánh giá đáp ứng lâm sàng',
              typeQuestion: 'radio',
              order: 1,
              isRequired: true,
              parentQuestionId: null,
              showIfAnswer: null,
              allowImage: false,
              options: [
                { id: '8', optionText: 'Kiểm soát tốt', optionValue: 'kiem_soat_tot', order: 1, triggerImageUpload: false },
                { id: '9', optionText: 'Cần điều chỉnh phác đồ', optionValue: 'dieu_chinh', order: 2, triggerImageUpload: false },
              ],
            },
            {
              id: '107',
              sectionId: '12',
              questionId: 'Q_BS_GHI_CHU',
              questionText: 'Nhận xét chuyên môn của bác sĩ',
              typeQuestion: 'textarea',
              order: 2,
              isRequired: false,
              parentQuestionId: null,
              showIfAnswer: null,
              allowImage: false,
              options: [],
            },
          ],
        },
      ],
    },
    {
      templateId: '2',
      codeTemplate: 'QA_CAP',
      name: 'Phiếu mày đay cấp QA',
      description: 'Phiếu mẫu chưa gắn hồ sơ (dùng kiểm thử xóa mẫu chưa sử dụng).',
      version: '1.0',
      isActive: true,
      createdAt: '2026-11-25T02:00:00Z',
      updatedAt: '2026-11-25T02:00:00Z',
      sections: [
        {
          sectionId: '20',
          templateId: 'QA_CAP',
          title: 'Triệu chứng cấp tính',
          order: 1,
          isRequired: true,
          filledBy: 'patient',
          questions: [
            {
              id: '201',
              sectionId: '20',
              questionId: 'Q_CAP_KHOI_PHAT',
              questionText: 'Triệu chứng xuất hiện từ khi nào?',
              typeQuestion: 'text',
              order: 1,
              isRequired: true,
              parentQuestionId: null,
              showIfAnswer: null,
              allowImage: false,
              options: [],
            },
          ],
        },
      ],
    },
  ];
}

function initialRecords(): StoredRecordMeta[] {
  return [
    { recordId: '61', ownerAccountId: '41', status: 'pending', templateId: '1', templateVersion: '1.0' },
    { recordId: '62', ownerAccountId: '41', status: 'completed', templateId: '1', templateVersion: '1.0' },
    { recordId: '63', ownerAccountId: '41', status: 'in_progress', templateId: '1', templateVersion: '1.0' },
  ];
}

function initialAnswers(): Map<string, StoredAnswer[]> {
  return new Map([
    ['61', [
      {
        id: 10,
        medical_record_id: 61,
        answered_by: 41,
        created_at: '2026-11-25T02:00:00Z',
        updated_at: '2026-11-25T02:00:00Z',
        question_id: 'Q_BIEU_HIEN',
        question_option_id: 1,
      },
    ]],
    ['62', [
      {
        id: 11,
        medical_record_id: 62,
        answered_by: 41,
        created_at: '2026-10-10T08:00:00Z',
        updated_at: '2026-10-10T08:00:00Z',
        question_id: 'Q_BIEU_HIEN',
        question_option_id: 2,
        answer_value: { option_value: 'san_phu' },
      },
      {
        id: 12,
        medical_record_id: 62,
        answered_by: 41,
        created_at: '2026-10-10T08:00:00Z',
        updated_at: '2026-10-10T08:00:00Z',
        question_id: 'Q_SAN_PHU_VI_TRI',
        answer_text: 'Cẳng tay hai bên',
      },
    ]],
    ['63', []],
  ]);
}

export class MockDynamicFormsSource implements DynamicFormsSource {
  private scenario: string;
  private readonly now: () => number;
  private readonly templates = new Map<string, TemplateDetail>();
  private readonly records = new Map<string, StoredRecordMeta>();
  private readonly answersByRecord = new Map<string, StoredAnswer[]>();
  private nextTemplateId = 3;
  private nextSectionId = 30;
  private nextQuestionNumericId = 300;
  private nextOptionId = 50;
  private nextAnswerId = 20;

  constructor(scenario = 'happy', now = Date.now) {
    this.scenario = scenario;
    this.now = now;
    for (const template of initialTemplates()) this.templates.set(template.templateId, template);
    for (const record of initialRecords()) this.records.set(record.recordId, record);
    for (const [recordId, list] of initialAnswers()) this.answersByRecord.set(recordId, list);
  }

  setScenario(scenario: string) {
    this.scenario = scenario;
  }

  getRecordMeta(recordId: string): StoredRecordMeta | undefined {
    const found = this.records.get(recordId);
    return found ? { ...found } : undefined;
  }

  getAnswers(scope: DynamicFormsScope, recordId: string, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canViewDynamicForms(scope.role)) return fail(403, '3106', 'Không có quyền');
      const record = this.records.get(recordId);
      if (!record) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      if (scope.role === 'benh_nhan' && record.ownerAccountId !== scope.accountId) {
        return fail(403, '3106', 'Không có quyền');
      }
      if (this.scenario === 'empty') return ok([]);
      const list = this.answersByRecord.get(recordId) ?? [];
      return ok(list.map((item) => ({ ...item })));
    });
  }

  putAnswers(scope: DynamicFormsScope, recordId: string, body: PutAnswersWireBody, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canViewDynamicForms(scope.role)) return fail(403, '3106', 'Không có quyền');
      const record = this.records.get(recordId);
      if (!record) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      if (scope.role === 'benh_nhan' && record.ownerAccountId !== scope.accountId) {
        return fail(403, '3106', 'Không có quyền');
      }
      const template = this.templates.get(record.templateId);
      if (!template) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      if (!Array.isArray(body.answers)) return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');

      const questionSection = new Map<string, FormSection>();
      for (const section of template.sections) {
        for (const question of section.questions) {
          questionSection.set(question.questionId, section);
        }
      }

      for (const item of body.answers) {
        const section = questionSection.get(item.question_id);
        if (!section) return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
        if (!canEditSection(scope.role, section.filledBy, record.status)) {
          return fail(403, '3106', 'Không có quyền');
        }
      }

      const existing = this.answersByRecord.get(recordId) ?? [];
      const editableQuestionIds = new Set<string>();
      for (const [qId, section] of questionSection) {
        if (canEditSection(scope.role, section.filledBy, record.status)) {
          editableQuestionIds.add(qId);
        }
      }

      const preserved = existing.filter((item) => !editableQuestionIds.has(item.question_id));
      const existingByQuestion = new Map(existing.map((item) => [item.question_id, item]));
      const timestamp = new Date(this.now()).toISOString();
      const actorId = Number(scope.accountId);
      const recordNumericId = Number(recordId);

      const upserted: StoredAnswer[] = body.answers.map((item) => {
        const previous = existingByQuestion.get(item.question_id);
        return {
          id: previous?.id ?? this.nextAnswerId++,
          medical_record_id: Number.isSafeInteger(recordNumericId) ? recordNumericId : 0,
          answered_by: Number.isSafeInteger(actorId) ? actorId : 0,
          created_at: previous?.created_at ?? timestamp,
          updated_at: timestamp,
          question_id: item.question_id,
          ...(item.question_option_id !== undefined ? { question_option_id: item.question_option_id } : {}),
          ...(item.answer_text !== undefined ? { answer_text: item.answer_text } : {}),
          ...(item.answer_value !== undefined ? { answer_value: item.answer_value } : {}),
        };
      });

      this.answersByRecord.set(recordId, [...preserved, ...upserted]);
      return ok({ count: upserted.length });
    }, true);
  }

  listTemplates(scope: DynamicFormsScope, isActive: '0' | '1' | undefined, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canViewDynamicForms(scope.role)) return fail(403, '3106', 'Không có quyền');
      if (this.scenario === 'empty') return ok([]);
      const all = Array.from(this.templates.values());
      const effectiveActive = scope.role === 'benh_nhan' ? '1' : isActive;
      const filtered = effectiveActive === undefined
        ? all
        : all.filter((item) => formatFlag(item.isActive) === effectiveActive);
      return ok(filtered.map(toWireSummary));
    });
  }

  getTemplate(scope: DynamicFormsScope, templateId: string, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canViewDynamicForms(scope.role)) return fail(403, '3106', 'Không có quyền');
      const template = this.findTemplate(templateId);
      if (!template) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      if (scope.role === 'benh_nhan' && !template.isActive) return fail(403, '3106', 'Không có quyền');
      return ok(toWireDetail(template));
    });
  }

  createTemplate(scope: DynamicFormsScope, body: TemplateWireBody, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const code = body.code_template?.trim();
      const name = body.name?.trim();
      const version = body.version?.trim() || '1.0';
      if (!code || !name) return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
      const duplicate = Array.from(this.templates.values())
        .some((item) => item.codeTemplate.toLowerCase() === code.toLowerCase());
      if (duplicate) return fail(409, '4006', 'Mã mẫu đã tồn tại.');

      let active: boolean;
      try { active = parseFlag(body.is_active); } catch { return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.'); }

      const nowIso = new Date(this.now()).toISOString();
      const id = String(this.nextTemplateId++);
      const template: TemplateDetail = {
        templateId: id,
        codeTemplate: code,
        name,
        description: body.description?.trim() ?? '',
        version,
        isActive: active,
        createdAt: nowIso,
        updatedAt: nowIso,
        sections: [],
      };
      this.templates.set(id, template);
      return created(toWireSummary(template));
    }, true);
  }

  updateTemplate(scope: DynamicFormsScope, templateId: string, body: TemplateWireBody, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const existing = this.findTemplate(templateId);
      if (!existing) return fail(404, '2006', 'Không tìm thấy tài nguyên');

      const code = body.code_template?.trim();
      const name = body.name?.trim();
      const version = body.version?.trim();
      if (!code || !name || !version) return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
      const duplicate = Array.from(this.templates.values())
        .some((item) => item.templateId !== existing.templateId && item.codeTemplate.toLowerCase() === code.toLowerCase());
      if (duplicate) return fail(409, '4006', 'Mã mẫu đã tồn tại.');

      let active: boolean;
      try { active = parseFlag(body.is_active); } catch { return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.'); }

      const updated: TemplateDetail = {
        ...cloneTemplate(existing),
        codeTemplate: code,
        name,
        description: body.description?.trim() ?? '',
        version,
        isActive: active,
        updatedAt: new Date(this.now()).toISOString(),
      };
      this.templates.set(existing.templateId, updated);
      return ok(toWireSummary(updated));
    }, true);
  }

  deleteTemplate(scope: DynamicFormsScope, templateId: string, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const existing = this.findTemplate(templateId);
      if (!existing) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      const used = Array.from(this.records.values()).some((record) => record.templateId === existing.templateId);
      if (used) return fail(409, '4007', 'Không thể xóa mẫu đã được sử dụng trong hồ sơ.');
      this.templates.delete(existing.templateId);
      return ok({});
    }, true);
  }

  createSection(scope: DynamicFormsScope, templateId: string, body: SectionWireBody, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const existing = this.findTemplate(templateId);
      if (!existing) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      const parsed = this.parseSectionBody(body);
      if (!parsed) return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');

      const candidate = cloneTemplate(existing);
      const section: FormSection = {
        sectionId: String(this.nextSectionId++),
        templateId: existing.codeTemplate,
        title: parsed.title,
        order: parsed.order,
        isRequired: parsed.isRequired,
        filledBy: parsed.filledBy,
        questions: [],
      };
      candidate.sections.push(section);
      try { validateTemplateGraph(candidate.sections); } catch {
        return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
      }
      candidate.updatedAt = new Date(this.now()).toISOString();
      this.templates.set(existing.templateId, candidate);
      return created(toWireSection(section, false));
    }, true);
  }

  updateSection(scope: DynamicFormsScope, sectionId: string, body: SectionWireBody, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const found = this.findSection(sectionId);
      if (!found) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      const parsed = this.parseSectionBody(body);
      if (!parsed) return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');

      const candidate = cloneTemplate(found.template);
      const target = candidate.sections.find((item) => item.sectionId === sectionId)!;
      target.title = parsed.title;
      target.order = parsed.order;
      target.isRequired = parsed.isRequired;
      target.filledBy = parsed.filledBy;
      try { validateTemplateGraph(candidate.sections); } catch {
        return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
      }
      candidate.updatedAt = new Date(this.now()).toISOString();
      this.templates.set(found.template.templateId, candidate);
      return ok(toWireSection(target, false));
    }, true);
  }

  deleteSection(scope: DynamicFormsScope, sectionId: string, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const found = this.findSection(sectionId);
      if (!found) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      const candidate = cloneTemplate(found.template);
      candidate.sections = candidate.sections.filter((item) => item.sectionId !== sectionId);
      try { validateTemplateGraph(candidate.sections); } catch {
        return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
      }
      candidate.updatedAt = new Date(this.now()).toISOString();
      this.templates.set(found.template.templateId, candidate);
      return ok({});
    }, true);
  }

  createQuestion(scope: DynamicFormsScope, sectionId: string, body: QuestionWireBody, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const found = this.findSection(sectionId);
      if (!found) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      const parsed = this.parseQuestionBody(sectionId, body);
      if (!parsed) return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');

      const candidate = cloneTemplate(found.template);
      const targetSection = candidate.sections.find((item) => item.sectionId === sectionId)!;
      const question: FormQuestion = { ...parsed, id: String(this.nextQuestionNumericId++) };
      targetSection.questions.push(question);
      try { validateTemplateGraph(candidate.sections); } catch {
        return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
      }
      candidate.updatedAt = new Date(this.now()).toISOString();
      this.templates.set(found.template.templateId, candidate);
      return created(toWireQuestion(question));
    }, true);
  }

  updateQuestion(scope: DynamicFormsScope, questionId: string, body: QuestionWireBody, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const found = this.findQuestion(questionId);
      if (!found) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      const parsed = this.parseQuestionBody(found.section.sectionId, body);
      if (!parsed) return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');

      const candidate = cloneTemplate(found.template);
      const targetSection = candidate.sections.find((item) => item.sectionId === found.section.sectionId)!;
      const index = targetSection.questions.findIndex(
        (item) => item.id === questionId || item.questionId === questionId,
      );
      const updated: FormQuestion = { ...parsed, id: targetSection.questions[index].id };
      targetSection.questions[index] = updated;
      try { validateTemplateGraph(candidate.sections); } catch {
        return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
      }
      candidate.updatedAt = new Date(this.now()).toISOString();
      this.templates.set(found.template.templateId, candidate);
      return ok(toWireQuestion(updated));
    }, true);
  }

  deleteQuestion(scope: DynamicFormsScope, questionId: string, signal: AbortSignal) {
    return this.run(signal, () => {
      if (!canDesignTemplates(scope.role)) return fail(403, '3106', 'Không có quyền');
      const found = this.findQuestion(questionId);
      if (!found) return fail(404, '2006', 'Không tìm thấy tài nguyên');

      const candidate = cloneTemplate(found.template);
      const targetSection = candidate.sections.find((item) => item.sectionId === found.section.sectionId)!;
      targetSection.questions = targetSection.questions.filter(
        (item) => item.id !== questionId && item.questionId !== questionId,
      );
      try { validateTemplateGraph(candidate.sections); } catch {
        return fail(400, '2003', 'Kiểm tra câu cha và thứ tự phần.');
      }
      candidate.updatedAt = new Date(this.now()).toISOString();
      this.templates.set(found.template.templateId, candidate);
      return ok({});
    }, true);
  }

  private findTemplate(idOrCode: string): TemplateDetail | undefined {
    const direct = this.templates.get(idOrCode);
    if (direct) return direct;
    return Array.from(this.templates.values()).find((item) => item.codeTemplate === idOrCode);
  }

  private findSection(sectionId: string): { template: TemplateDetail; section: FormSection } | undefined {
    for (const template of this.templates.values()) {
      const section = template.sections.find((item) => item.sectionId === sectionId);
      if (section) return { template, section };
    }
    return undefined;
  }

  private findQuestion(questionId: string) {
    for (const template of this.templates.values()) {
      for (const section of template.sections) {
        const question = section.questions.find(
          (item) => item.id === questionId || item.questionId === questionId,
        );
        if (question) return { template, section, question };
      }
    }
    return undefined;
  }

  private parseSectionBody(body: SectionWireBody): {
    title: string; order: number; isRequired: boolean; filledBy: FilledBy;
  } | undefined {
    const title = body.title?.trim();
    if (!title || !isFilledBy(body.filled_by)) return undefined;
    try {
      return {
        title,
        order: parseOrder(body.order),
        isRequired: parseFlag(body.is_required),
        filledBy: body.filled_by,
      };
    } catch {
      return undefined;
    }
  }

  private parseQuestionBody(sectionId: string, body: QuestionWireBody): FormQuestion | undefined {
    const questionId = body.question_id?.trim();
    const questionText = body.question_text?.trim();
    if (!questionId || !questionText || !isQuestionType(body.type_question) || !Array.isArray(body.options)) {
      return undefined;
    }
    try {
      const options: FormOption[] = body.options.map((opt) => ({
        id: String(this.nextOptionId++),
        optionText: opt.option_text.trim(),
        optionValue: opt.option_value.trim(),
        order: parseOrder(opt.order),
        triggerImageUpload: parseFlag(opt.trigger_image_upload),
      }));
      if (options.some((opt) => !opt.optionText || !opt.optionValue)) return undefined;
      return {
        sectionId,
        questionId,
        questionText,
        typeQuestion: body.type_question,
        order: parseOrder(body.order),
        isRequired: parseFlag(body.is_required),
        parentQuestionId: body.parent_question_id?.trim() || null,
        showIfAnswer: body.show_if_answer?.trim() || null,
        allowImage: parseFlag(body.allow_image),
        ...(body.placeholder?.trim() ? { placeholder: body.placeholder.trim() } : {}),
        ...(body.help_text?.trim() ? { helpText: body.help_text.trim() } : {}),
        options,
      };
    } catch {
      return undefined;
    }
  }

  private async run(signal: AbortSignal, execute: () => Reply, mutation = false): Promise<Reply> {
    if (this.scenario === 'offline-before') {
      throw new DynamicFormError(mutation ? 'unsent' : 'offline');
    }
    await pause(this.scenario === 'slow' ? 2_000 : 250, signal);
    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: 'bad-payload' } };
    }
    if (Object.hasOwn(faults, this.scenario)) {
      const [status, code, message] = faults[this.scenario];
      return fail(status, code, message);
    }
    const reply = execute();
    if (mutation && this.scenario === 'offline-after') {
      throw new DynamicFormError('offline-after');
    }
    return reply;
  }
}
