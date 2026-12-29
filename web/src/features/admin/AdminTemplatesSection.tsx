import { type FormEvent, useEffect, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { DateInputVn } from '@/features/shared/DateInputVn';
import { Icon } from '@/features/shared/Icon';
import { Modal } from '@/features/shared/Modal';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { formatFilledBy } from '@/shared/dates';

const QUESTION_TYPES = [
  'text',
  'number',
  'date',
  'radio',
  'checkbox',
  'image_upload',
  'mix_text_image',
  'label',
  'group_questions',
] as const;

const NOT_REQUIRED_TYPES = new Set(['label', 'group_questions']);
const CHOICE_TYPES = new Set(['radio', 'checkbox']);

type TemplateSummary = {
  codeTemplate: string;
  name: string;
  description: string;
  version: string;
  isActive: boolean;
};

type OptionDraft = {
  id?: number;
  optionValue: string;
  optionText: string;
  hasTextInput: boolean;
};

type QuestionNode = {
  questionId: string;
  questionText: string;
  typeQuestion: string;
  order: number;
  isRequired: boolean;
  placeholder: string;
  helpText: string;
  parentQuestionId: string | null;
  options: OptionDraft[];
};

type SectionNode = {
  sectionId: number;
  title: string;
  order: number;
  filledBy: string;
  isRequired: boolean;
  questions: QuestionNode[];
};

type ConfirmTarget =
  | { kind: 'toggleTemplate'; item: TemplateSummary }
  | { kind: 'deleteTemplate'; item: TemplateSummary }
  | { kind: 'deleteSection'; item: SectionNode }
  | { kind: 'deleteQuestion'; item: QuestionNode }
  | null;

function generateQuestionId(sectionId: number): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `Q_${sectionId}_${Date.now().toString(36).toUpperCase()}_${rand}`;
}

function defaultOptionsForType(type: string): OptionDraft[] {
  if (type === 'radio') {
    return [
      { optionValue: 'opt_1', optionText: 'Lựa chọn 1', hasTextInput: false },
      { optionValue: 'opt_2', optionText: 'Lựa chọn 2', hasTextInput: false },
    ];
  }
  if (type === 'checkbox') {
    return [{ optionValue: 'opt_1', optionText: 'Lựa chọn 1', hasTextInput: false }];
  }
  return [];
}

function validateQuestionOptions(type: string, options: OptionDraft[]): string | null {
  if (!CHOICE_TYPES.has(type)) return null;
  if (type === 'radio' && options.length < 2) return 'Câu hỏi radio cần ít nhất 2 lựa chọn.';
  if (type === 'checkbox' && options.length < 1) return 'Câu hỏi checkbox cần ít nhất 1 lựa chọn.';
  const seen = new Set<string>();
  for (let i = 0; i < options.length; i++) {
    const o = options[i]!;
    const v = o.optionValue.trim();
    const t = o.optionText.trim();
    if (!v || !t) return `Lựa chọn #${i + 1} phải có đủ giá trị và nhãn hiển thị.`;
    if (seen.has(v)) return `Giá trị lựa chọn "${v}" bị trùng lặp.`;
    seen.add(v);
  }
  return null;
}

function mapOptionsToPayload(options: OptionDraft[], includeId: boolean) {
  return options.map((o, i) => ({
    ...(includeId && o.id != null ? { id: o.id } : {}),
    option_value: o.optionValue.trim(),
    option_text: o.optionText.trim(),
    order: i + 1,
    has_text_input: Boolean(o.hasTextInput),
  }));
}

export function AdminTemplatesSection() {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [selected, setSelected] = useState<TemplateSummary | null>(null);
  const [sections, setSections] = useState<SectionNode[]>([]);
  const [rightMode, setRightMode] = useState<'editor' | 'preview'>('editor');
  const [previewAudience, setPreviewAudience] = useState<'all' | 'patient' | 'doctor'>('all');
  const [loading, setLoading] = useState(true);
  const [loadingTree, setLoadingTree] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create template modal
  const [showCreateTpl, setShowCreateTpl] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newVersion, setNewVersion] = useState('1.0');

  // Edit template modal
  const [editTpl, setEditTpl] = useState<TemplateSummary | null>(null);
  const [etName, setEtName] = useState('');
  const [etDesc, setEtDesc] = useState('');
  const [etVersion, setEtVersion] = useState('');
  const [etActive, setEtActive] = useState(true);

  // Create section modal
  const [showCreateSec, setShowCreateSec] = useState(false);
  const [secTitle, setSecTitle] = useState('');
  const [secFilledBy, setSecFilledBy] = useState('patient');
  const [secRequired, setSecRequired] = useState(false);

  // Edit section modal
  const [editSec, setEditSec] = useState<SectionNode | null>(null);
  const [esTitle, setEsTitle] = useState('');
  const [esFilledBy, setEsFilledBy] = useState('patient');
  const [esRequired, setEsRequired] = useState(false);
  const [esOrder, setEsOrder] = useState('1');

  // Create question modal
  const [qSectionId, setQSectionId] = useState<number | null>(null);
  const [qId, setQId] = useState('');
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState('text');
  const [qRequired, setQRequired] = useState(false);
  const [qPlaceholder, setQPlaceholder] = useState('');
  const [qHelpText, setQHelpText] = useState('');
  const [qOptions, setQOptions] = useState<OptionDraft[]>([]);

  // Edit question modal
  const [editQ, setEditQ] = useState<QuestionNode | null>(null);
  const [eqText, setEqText] = useState('');
  const [eqType, setEqType] = useState('text');
  const [eqRequired, setEqRequired] = useState(false);
  const [eqPlaceholder, setEqPlaceholder] = useState('');
  const [eqHelpText, setEqHelpText] = useState('');
  const [eqOrder, setEqOrder] = useState('1');
  const [eqOptions, setEqOptions] = useState<OptionDraft[]>([]);

  // Confirm dialog
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // AD-32 interactive preview state
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, unknown>>({});
  const [previewExtraText, setPreviewExtraText] = useState<Record<string, string>>({});

  async function loadTemplates(filter: 'all' | 'active' | 'inactive' = statusFilter) {
    setLoading(true);
    try {
      const isActiveParam = filter === 'all' ? undefined : filter === 'active';
      const list = await client.get(
        'FB05',
        { query: { is_active: isActiveParam, page: 1, limit: 50 } },
        d => {
          const arr =
            isRecord(d) && Array.isArray(d.items)
              ? d.items
              : isRecord(d) && Array.isArray(d.content)
                ? d.content
                : Array.isArray(d)
                  ? d
                  : [];
          return arr.filter(isRecord).map(t => ({
            codeTemplate: String(t.code_template ?? ''),
            name: String(t.name ?? ''),
            description: String(t.description ?? ''),
            version: String(t.version ?? '1.0'),
            isActive: Boolean(t.is_active),
          }));
        },
      );
      setTemplates(list);
      setSelected(prev => {
        if (prev) {
          const updated = list.find(x => x.codeTemplate === prev.codeTemplate);
          if (updated) return updated;
        }
        return list.length > 0 ? list[0]! : null;
      });
    } catch (err) {
      pushToast(describeError(err, 'Không tải được danh sách biểu mẫu.'), 'err');
    } finally {
      setLoading(false);
    }
  }

  async function loadTree(code: string) {
    setLoadingTree(true);
    try {
      const list = await client.get('FB01', { path: { template_id: code } }, d => {
        if (!isRecord(d) || !Array.isArray(d.sections)) return [];
        return d.sections
          .filter(isRecord)
          .map(s => ({
            sectionId: Number(s.section_id ?? 0),
            title: String(s.title ?? ''),
            order: Number(s.order ?? 0),
            filledBy: String(s.filled_by ?? 'both'),
            isRequired: Boolean(s.is_required),
            questions: (Array.isArray(s.questions) ? s.questions : [])
              .filter(isRecord)
              .map(q => ({
                questionId: String(q.question_id ?? ''),
                questionText: String(q.question_text ?? ''),
                typeQuestion: String(q.type_question ?? 'text'),
                order: Number(q.order ?? 0),
                isRequired: Boolean(q.is_required),
                placeholder: String(q.placeholder ?? ''),
                helpText: String(q.help_text ?? ''),
                parentQuestionId: typeof q.parent_question_id === 'string' ? q.parent_question_id : null,
                options: (Array.isArray(q.options) ? q.options : [])
                  .filter(isRecord)
                  .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
                  .map(o => ({
                    id: o.id != null ? Number(o.id) : undefined,
                    optionValue: String(o.option_value ?? o.value ?? ''),
                    optionText: String(o.option_text ?? o.label ?? ''),
                    hasTextInput: Boolean(o.has_text_input),
                  })),
              }))
              .sort((a, b) => a.order - b.order),
          }))
          .sort((a, b) => a.order - b.order);
      });
      setSections(list);
    } catch {
      setSections([]);
    } finally {
      setLoadingTree(false);
    }
  }

  useEffect(() => {
    void loadTemplates('all');
  }, [client]);

  useEffect(() => {
    setPreviewAnswers({});
    setPreviewExtraText({});
    if (selected) void loadTree(selected.codeTemplate);
    else setSections([]);
  }, [selected?.codeTemplate]);

  async function createTemplate(e: FormEvent) {
    e.preventDefault();
    if (saving || !newCode.trim() || !newName.trim()) return;
    setSaving(true);
    try {
      await client.write(
        'ADM_TPL_CREATE',
        {
          body: {
            code_template: newCode.trim(),
            name: newName.trim(),
            description: newDesc.trim() || undefined,
            version: newVersion.trim() || '1.0',
            is_active: true,
          },
        },
        () => ({}),
      );
      setNewCode('');
      setNewName('');
      setNewDesc('');
      setShowCreateTpl(false);
      pushToast('Đã tạo biểu mẫu mới.', 'ok');
      void loadTemplates();
    } catch (err) {
      pushToast(describeError(err, 'Không thể tạo biểu mẫu.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEditTemplate(t: TemplateSummary) {
    setEditTpl(t);
    setEtName(t.name);
    setEtDesc(t.description);
    setEtVersion(t.version);
    setEtActive(t.isActive);
  }

  async function saveEditTemplate(e: FormEvent) {
    e.preventDefault();
    if (!editTpl || saving || !etName.trim()) return;
    setSaving(true);
    try {
      await client.write(
        'ADM_TPL_UPDATE',
        {
          path: { id: editTpl.codeTemplate },
          body: {
            name: etName.trim(),
            description: etDesc.trim(),
            version: etVersion.trim() || '1.0',
            is_active: etActive,
          },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật biểu mẫu ${editTpl.codeTemplate}.`, 'ok');
      setEditTpl(null);
      void loadTemplates();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật biểu mẫu.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  async function addSection(e: FormEvent) {
    e.preventDefault();
    if (!selected || saving || !secTitle.trim()) return;
    setSaving(true);
    try {
      await client.write(
        'ADM_SEC_CREATE',
        {
          path: { template_id: selected.codeTemplate },
          body: {
            title: secTitle.trim(),
            filled_by: secFilledBy,
            order: sections.length + 1,
            is_required: secRequired,
          },
        },
        () => ({}),
      );
      setSecTitle('');
      setSecRequired(false);
      setShowCreateSec(false);
      pushToast('Đã thêm mục mới vào biểu mẫu.', 'ok');
      void loadTree(selected.codeTemplate);
    } catch (err) {
      pushToast(describeError(err, 'Không thể thêm mục.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEditSection(s: SectionNode) {
    setEditSec(s);
    setEsTitle(s.title);
    setEsFilledBy(s.filledBy);
    setEsRequired(s.isRequired);
    setEsOrder(String(s.order));
  }

  async function saveEditSection(e: FormEvent) {
    e.preventDefault();
    if (!editSec || !selected || saving || !esTitle.trim()) return;
    const ord = Number(esOrder);
    if (!Number.isInteger(ord) || ord < 0) {
      pushToast('Thứ tự mục phải là số nguyên không âm.', 'err');
      return;
    }
    setSaving(true);
    try {
      await client.write(
        'ADM_SEC_UPDATE',
        {
          path: { section_id: editSec.sectionId },
          body: {
            title: esTitle.trim(),
            filled_by: esFilledBy,
            is_required: esRequired,
            order: ord,
          },
        },
        () => ({}),
      );
      pushToast('Đã cập nhật mục biểu mẫu.', 'ok');
      setEditSec(null);
      void loadTree(selected.codeTemplate);
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật mục.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  // Fixed moveSection: uses real sectionId in unfiltered sections array
  async function moveSection(sectionId: number, dir: -1 | 1) {
    if (!selected) return;
    const idx = sections.findIndex(s => s.sectionId === sectionId);
    if (idx < 0) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= sections.length) return;
    const a = sections[idx]!;
    const b = sections[targetIdx]!;
    try {
      await client.write(
        'ADM_SEC_UPDATE',
        {
          path: { section_id: a.sectionId },
          body: { title: a.title, filled_by: a.filledBy, is_required: a.isRequired, order: targetIdx + 1 },
        },
        () => ({}),
      );
      await client.write(
        'ADM_SEC_UPDATE',
        {
          path: { section_id: b.sectionId },
          body: { title: b.title, filled_by: b.filledBy, is_required: b.isRequired, order: idx + 1 },
        },
        () => ({}),
      );
      void loadTree(selected.codeTemplate);
    } catch (err) {
      pushToast(describeError(err, 'Không thể đổi thứ tự mục.'), 'err');
      void loadTree(selected.codeTemplate);
    }
  }

  function openAddQuestion(sectionId: number) {
    setQSectionId(sectionId);
    setQId('');
    setQText('');
    setQType('text');
    setQRequired(false);
    setQPlaceholder('');
    setQHelpText('');
    setQOptions([]);
  }

  function handleNewQTypeChange(nextType: string) {
    setQType(nextType);
    if (NOT_REQUIRED_TYPES.has(nextType)) setQRequired(false);
    if (CHOICE_TYPES.has(nextType)) {
      if (qOptions.length === 0) setQOptions(defaultOptionsForType(nextType));
      else if (nextType === 'radio' && qOptions.length < 2) {
        setQOptions([...qOptions, { optionValue: `opt_${qOptions.length + 1}`, optionText: `Lựa chọn ${qOptions.length + 1}`, hasTextInput: false }]);
      }
    } else {
      setQOptions([]);
    }
  }

  async function addQuestion(e: FormEvent) {
    e.preventDefault();
    if (!selected || !qSectionId || saving || !qText.trim()) return;
    const optErr = validateQuestionOptions(qType, qOptions);
    if (optErr) {
      pushToast(optErr, 'err');
      return;
    }
    const finalQId = qId.trim() || generateQuestionId(qSectionId);
    if (!/^[A-Za-z0-9_-]+$/.test(finalQId)) {
      pushToast('Mã câu hỏi chỉ gồm chữ cái, số, gạch dưới (_) và gạch ngang (-).', 'err');
      return;
    }
    const sec = sections.find(s => s.sectionId === qSectionId);
    setSaving(true);
    try {
      await client.write(
        'ADM_Q_CREATE',
        {
          path: { section_id: qSectionId },
          body: {
            question_id: finalQId,
            question_text: qText.trim(),
            type_question: qType,
            order: (sec?.questions.length ?? 0) + 1,
            is_required: NOT_REQUIRED_TYPES.has(qType) ? false : qRequired,
            placeholder: qPlaceholder.trim() || undefined,
            help_text: qHelpText.trim() || undefined,
            ...(CHOICE_TYPES.has(qType) ? { options: mapOptionsToPayload(qOptions, false) } : {}),
          },
        },
        () => ({}),
      );
      setQSectionId(null);
      pushToast(`Đã thêm câu hỏi ${finalQId}.`, 'ok');
      void loadTree(selected.codeTemplate);
    } catch (err) {
      pushToast(describeError(err, 'Không thể thêm câu hỏi.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEditQuestion(q: QuestionNode) {
    setEditQ(q);
    setEqText(q.questionText);
    setEqType(q.typeQuestion);
    setEqRequired(q.isRequired);
    setEqPlaceholder(q.placeholder);
    setEqHelpText(q.helpText);
    setEqOrder(String(q.order));
    setEqOptions(q.options.map(o => ({ ...o })));
  }

  function handleEditQTypeChange(nextType: string) {
    setEqType(nextType);
    if (NOT_REQUIRED_TYPES.has(nextType)) setEqRequired(false);
    if (CHOICE_TYPES.has(nextType)) {
      if (eqOptions.length === 0) setEqOptions(defaultOptionsForType(nextType));
      else if (nextType === 'radio' && eqOptions.length < 2) {
        setEqOptions([...eqOptions, { optionValue: `opt_${eqOptions.length + 1}`, optionText: `Lựa chọn ${eqOptions.length + 1}`, hasTextInput: false }]);
      }
    } else {
      setEqOptions([]);
    }
  }

  async function saveEditQuestion(e: FormEvent) {
    e.preventDefault();
    if (!editQ || !selected || saving || !eqText.trim()) return;
    const ord = Number(eqOrder);
    if (!Number.isInteger(ord) || ord < 0) {
      pushToast('Thứ tự câu hỏi phải là số nguyên không âm.', 'err');
      return;
    }
    const optErr = validateQuestionOptions(eqType, eqOptions);
    if (optErr) {
      pushToast(optErr, 'err');
      return;
    }
    setSaving(true);
    try {
      await client.write(
        'ADM_Q_UPDATE',
        {
          path: { question_id: editQ.questionId },
          body: {
            question_text: eqText.trim(),
            type_question: eqType,
            order: ord,
            is_required: NOT_REQUIRED_TYPES.has(eqType) ? false : eqRequired,
            placeholder: eqPlaceholder.trim() || null,
            help_text: eqHelpText.trim() || null,
            ...(CHOICE_TYPES.has(eqType)
              ? { options: mapOptionsToPayload(eqOptions, true) }
              : CHOICE_TYPES.has(editQ.typeQuestion)
                ? { options: [] }
                : {}),
          },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật câu hỏi ${editQ.questionId}.`, 'ok');
      setEditQ(null);
      void loadTree(selected.codeTemplate);
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật câu hỏi.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  async function moveQuestion(sec: SectionNode, idx: number, dir: -1 | 1) {
    if (!selected) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= sec.questions.length) return;
    const a = sec.questions[idx]!;
    const b = sec.questions[targetIdx]!;
    const buildReorderBody = (q: QuestionNode, nextOrder: number) => ({
      question_text: q.questionText,
      type_question: q.typeQuestion,
      is_required: q.isRequired,
      order: nextOrder,
      ...(CHOICE_TYPES.has(q.typeQuestion) && q.options.length > 0
        ? { options: mapOptionsToPayload(q.options, true) }
        : {}),
    });
    try {
      await client.write(
        'ADM_Q_UPDATE',
        { path: { question_id: a.questionId }, body: buildReorderBody(a, targetIdx + 1) },
        () => ({}),
      );
      await client.write(
        'ADM_Q_UPDATE',
        { path: { question_id: b.questionId }, body: buildReorderBody(b, idx + 1) },
        () => ({}),
      );
      void loadTree(selected.codeTemplate);
    } catch (err) {
      pushToast(describeError(err, 'Không thể đổi thứ tự câu hỏi.'), 'err');
      void loadTree(selected.codeTemplate);
    }
  }

  async function executeConfirm() {
    if (!confirmTarget || confirmBusy) return;
    setConfirmBusy(true);
    try {
      if (confirmTarget.kind === 'toggleTemplate') {
        const t = confirmTarget.item;
        await client.write(
          'ADM_TPL_UPDATE',
          { path: { id: t.codeTemplate }, body: { name: t.name, is_active: !t.isActive } },
          () => ({}),
        );
        pushToast(t.isActive ? `Đã tắt biểu mẫu ${t.codeTemplate}.` : `Đã bật biểu mẫu ${t.codeTemplate}.`, 'ok');
        setConfirmTarget(null);
        void loadTemplates();
      } else if (confirmTarget.kind === 'deleteTemplate') {
        const t = confirmTarget.item;
        await client.write('ADM_TPL_DELETE', { path: { id: t.codeTemplate } }, () => undefined);
        pushToast(`Đã xóa biểu mẫu ${t.codeTemplate}.`, 'ok');
        if (selected?.codeTemplate === t.codeTemplate) setSelected(null);
        setConfirmTarget(null);
        void loadTemplates();
      } else if (confirmTarget.kind === 'deleteSection') {
        await client.write('ADM_SEC_DELETE', { path: { section_id: confirmTarget.item.sectionId } }, () => undefined);
        pushToast(`Đã xóa mục "${confirmTarget.item.title}".`, 'ok');
        setConfirmTarget(null);
        if (selected) void loadTree(selected.codeTemplate);
      } else {
        await client.write('ADM_Q_DELETE', { path: { question_id: confirmTarget.item.questionId } }, () => undefined);
        pushToast(`Đã xóa câu hỏi ${confirmTarget.item.questionId}.`, 'ok');
        setConfirmTarget(null);
        if (selected) void loadTree(selected.codeTemplate);
      }
    } catch (err) {
      pushToast(describeError(err, 'Không thể thực hiện thao tác này.'), 'err');
    } finally {
      setConfirmBusy(false);
    }
  }

  const visibleSections = sections.filter(s => {
    if (previewAudience === 'all') return true;
    const fb = s.filledBy.toLowerCase();
    return fb === 'both' || fb === previewAudience;
  });

  function renderOptionsEditor(
    options: OptionDraft[],
    setOptions: (next: OptionDraft[]) => void,
    type: string,
  ) {
    if (!CHOICE_TYPES.has(type)) return null;
    return (
      <div
        className="fld full"
        style={{
          padding: 10,
          background: 'var(--bg)',
          border: '1px solid var(--line)',
          borderRadius: 10,
        }}
      >
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="lbl" style={{ marginBottom: 0 }}>
            <span>
              Danh sách lựa chọn ({type === 'radio' ? 'tối thiểu 2' : 'tối thiểu 1'}) <span className="req">*</span>
            </span>
          </div>
          <button
            type="button"
            className="btn sec sm"
            onClick={() =>
              setOptions([
                ...options,
                {
                  optionValue: `opt_${options.length + 1}`,
                  optionText: '',
                  hasTextInput: false,
                },
              ])
            }
          >
            + Thêm lựa chọn
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {options.map((opt, idx) => (
            <div key={idx} className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <input
                type="text"
                style={{ width: 130 }}
                placeholder="Giá trị (value) *"
                value={opt.optionValue}
                onChange={e =>
                  setOptions(options.map((o, i) => (i === idx ? { ...o, optionValue: e.target.value } : o)))
                }
                required
              />
              <input
                type="text"
                style={{ flex: '1 1 160px' }}
                placeholder="Nhãn hiển thị (label) *"
                value={opt.optionText}
                onChange={e =>
                  setOptions(options.map((o, i) => (i === idx ? { ...o, optionText: e.target.value } : o)))
                }
                required
              />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={opt.hasTextInput}
                  onChange={e =>
                    setOptions(options.map((o, i) => (i === idx ? { ...o, hasTextInput: e.target.checked } : o)))
                  }
                />
                Nhập thêm
              </label>
              <button
                type="button"
                className="btn ghost sm"
                style={{ color: 'var(--err)' }}
                onClick={() => setOptions(options.filter((_, i) => i !== idx))}
              >
                Xóa
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderPreviewQuestion(q: QuestionNode) {
    if (q.typeQuestion === 'label' || q.typeQuestion === 'group_questions') {
      return (
        <div
          key={q.questionId}
          style={{
            padding: '8px 12px',
            background: 'var(--surface-tint)',
            borderLeft: '3px solid var(--pri)',
            borderRadius: 8,
          }}
        >
          <b>{q.questionText}</b>
          {q.helpText && <div className="hint">{q.helpText}</div>}
        </div>
      );
    }

    const ans = previewAnswers[q.questionId];

    return (
      <div key={q.questionId} className="fld" style={{ paddingBottom: 8, borderBottom: '1px solid var(--line2)' }}>
        <div className="lbl">
          <span>
            {q.questionText}
            {q.isRequired && <span className="req"> *</span>}
          </span>
          <code className="muted sm">{q.questionId}</code>
        </div>

        {q.typeQuestion === 'text' && (
          <input
            type="text"
            placeholder={q.placeholder || 'Nhập câu trả lời…'}
            value={typeof ans === 'string' ? ans : ''}
            onChange={e => setPreviewAnswers(cur => ({ ...cur, [q.questionId]: e.target.value }))}
          />
        )}

        {q.typeQuestion === 'number' && (
          <input
            type="number"
            placeholder={q.placeholder || 'Nhập số…'}
            value={typeof ans === 'string' ? ans : ''}
            onChange={e => setPreviewAnswers(cur => ({ ...cur, [q.questionId]: e.target.value }))}
          />
        )}

        {q.typeQuestion === 'date' && (
          <DateInputVn
            value={typeof ans === 'string' ? ans : ''}
            onChange={val => setPreviewAnswers(cur => ({ ...cur, [q.questionId]: val }))}
          />
        )}

        {q.typeQuestion === 'radio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {q.options.map(opt => {
              const checked = ans === opt.optionValue;
              const extraKey = `${q.questionId}__${opt.optionValue}`;
              return (
                <div key={opt.optionValue}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name={`preview_${q.questionId}`}
                      checked={checked}
                      onChange={() => setPreviewAnswers(cur => ({ ...cur, [q.questionId]: opt.optionValue }))}
                    />
                    <span>{opt.optionText}</span>
                  </label>
                  {checked && opt.hasTextInput && (
                    <input
                      type="text"
                      style={{ marginTop: 6 }}
                      placeholder="Nhập chi tiết bổ sung…"
                      value={previewExtraText[extraKey] ?? ''}
                      onChange={e => setPreviewExtraText(cur => ({ ...cur, [extraKey]: e.target.value }))}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {q.typeQuestion === 'checkbox' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {q.options.map(opt => {
              const selectedArr = Array.isArray(ans) ? (ans as string[]) : [];
              const checked = selectedArr.includes(opt.optionValue);
              const extraKey = `${q.questionId}__${opt.optionValue}`;
              return (
                <div key={opt.optionValue}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e => {
                        const next = e.target.checked
                          ? [...selectedArr, opt.optionValue]
                          : selectedArr.filter(v => v !== opt.optionValue);
                        setPreviewAnswers(cur => ({ ...cur, [q.questionId]: next }));
                      }}
                    />
                    <span>{opt.optionText}</span>
                  </label>
                  {checked && opt.hasTextInput && (
                    <input
                      type="text"
                      style={{ marginTop: 6 }}
                      placeholder="Nhập chi tiết bổ sung…"
                      value={previewExtraText[extraKey] ?? ''}
                      onChange={e => setPreviewExtraText(cur => ({ ...cur, [extraKey]: e.target.value }))}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {q.typeQuestion === 'image_upload' && (
          <div
            style={{
              border: '1.5px dashed var(--line)',
              borderRadius: 10,
              padding: 12,
              textAlign: 'center',
              color: 'var(--muted)',
              fontSize: 13,
            }}
          >
            [Khu vực tải ảnh đính kèm — chế độ xem trước]
          </div>
        )}

        {q.typeQuestion === 'mix_text_image' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <textarea
              placeholder={q.placeholder || 'Nhập mô tả chi tiết…'}
              value={typeof ans === 'string' ? ans : ''}
              onChange={e => setPreviewAnswers(cur => ({ ...cur, [q.questionId]: e.target.value }))}
            />
            <div
              style={{
                border: '1.5px dashed var(--line)',
                borderRadius: 10,
                padding: 10,
                textAlign: 'center',
                color: 'var(--muted)',
                fontSize: 12.5,
              }}
            >
              [Ảnh minh họa đính kèm — chế độ xem trước]
            </div>
          </div>
        )}

        {q.helpText && <div className="hint">{q.helpText}</div>}
      </div>
    );
  }

  return (
    <div className="pane">
      <div className="page-head">
        <div>
          <h2>Biểu mẫu động</h2>
          <p>Thiết kế cấu trúc mục, câu hỏi phân nhánh và xem trước giao diện điền biểu mẫu theo vai trò.</p>
        </div>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            setNewCode('');
            setNewName('');
            setNewDesc('');
            setNewVersion('1.0');
            setShowCreateTpl(true);
          }}
        >
          <Icon name="plus" size={15} />
          Tạo biểu mẫu
        </button>
      </div>

      <div className="grid-2">
        <section className="card">
          <header className="card-h">
            <h3>Danh sách biểu mẫu ({templates.length})</h3>
            <select
              style={{ width: 145, minHeight: 36, padding: '4px 10px' }}
              aria-label="Lọc trạng thái biểu mẫu"
              value={statusFilter}
              onChange={e => {
                const next = e.target.value as 'all' | 'active' | 'inactive';
                setStatusFilter(next);
                void loadTemplates(next);
              }}
            >
              <option value="all">Tất cả</option>
              <option value="active">Đang bật</option>
              <option value="inactive">Đã tắt</option>
            </select>
          </header>

          {loading ? (
            <SkeletonPlaceholder variant="list" count={4} />
          ) : (
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Mã / Phiên bản</th>
                    <th>Tên &amp; Mô tả</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {templates.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="muted sm">Không có biểu mẫu nào phù hợp.</td>
                    </tr>
                  ) : (
                    templates.map(t => (
                      <tr
                        key={t.codeTemplate}
                        className={selected?.codeTemplate === t.codeTemplate ? 'active-row' : ''}
                        onClick={() => setSelected(t)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <code>{t.codeTemplate}</code>
                          <div className="muted sm">v{t.version}</div>
                        </td>
                        <td>
                          <b>{t.name}</b>
                          {t.description && <div className="muted sm">{t.description}</div>}
                        </td>
                        <td>
                          <span className={`st ${t.isActive ? 'ok' : 'muted'}`}>
                            {t.isActive ? 'Đang bật' : 'Đã tắt'}
                          </span>
                        </td>
                        <td>
                          <div className="row" style={{ gap: 4 }}>
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={e => {
                                e.stopPropagation();
                                openEditTemplate(t);
                              }}
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={e => {
                                e.stopPropagation();
                                setConfirmTarget({ kind: 'toggleTemplate', item: t });
                              }}
                            >
                              {t.isActive ? 'Tắt' : 'Bật'}
                            </button>
                            <button
                              type="button"
                              className="btn ghost sm"
                              style={{ color: 'var(--err)' }}
                              onClick={e => {
                                e.stopPropagation();
                                setConfirmTarget({ kind: 'deleteTemplate', item: t });
                              }}
                            >
                              Xóa
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <header className="card-h">
            <div>
              <h3>
                {rightMode === 'editor' ? 'Cấu trúc biểu mẫu' : 'Xem trước tương tác'}
                {selected ? ` — ${selected.codeTemplate}` : ''}
              </h3>
            </div>
            <div className="seg-tabs" role="tablist" aria-label="Chế độ biểu mẫu">
              <button
                type="button"
                role="tab"
                aria-selected={rightMode === 'editor'}
                className={`seg-tab ${rightMode === 'editor' ? 'on' : ''}`}
                onClick={() => setRightMode('editor')}
              >
                Soạn thảo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightMode === 'preview'}
                className={`seg-tab ${rightMode === 'preview' ? 'on' : ''}`}
                onClick={() => {
                  setRightMode('preview');
                  if (previewAudience === 'all') setPreviewAudience('patient');
                }}
              >
                Xem trước
              </button>
            </div>
          </header>

          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 6 }}>
              <span className="muted sm">Góc nhìn:</span>
              {(['all', 'patient', 'doctor'] as const).map(aud => (
                <button
                  key={aud}
                  type="button"
                  className={`chip-btn ${previewAudience === aud ? 'on' : ''}`}
                  style={{ minHeight: 34, padding: '5px 11px', fontSize: 12.5 }}
                  onClick={() => setPreviewAudience(aud)}
                >
                  {aud === 'all' ? 'Tất cả' : aud === 'patient' ? 'Bệnh nhân' : 'Bác sĩ'}
                </button>
              ))}
            </div>
            {rightMode === 'editor' && selected ? (
              <button
                type="button"
                className="btn sec sm"
                onClick={() => {
                  setSecTitle('');
                  setSecFilledBy('patient');
                  setSecRequired(false);
                  setShowCreateSec(true);
                }}
              >
                <Icon name="plus" size={15} />
                Thêm mục
              </button>
            ) : rightMode === 'preview' ? (
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  setPreviewAnswers({});
                  setPreviewExtraText({});
                }}
              >
                Đặt lại bản xem trước
              </button>
            ) : null}
          </div>

          {loadingTree ? (
            <SkeletonPlaceholder variant="card" />
          ) : !selected ? (
            <div className="empty">Chọn một biểu mẫu bên trái để xem cấu trúc và soạn câu hỏi.</div>
          ) : visibleSections.length === 0 ? (
            <div className="empty">Chưa có mục nào phù hợp góc nhìn này.</div>
          ) : rightMode === 'preview' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="alert info">
                <div>
                  Đang xem trước biểu mẫu <b>{selected.name}</b> (v{selected.version}) theo vai trò{' '}
                  <b>{previewAudience === 'patient' ? 'Bệnh nhân' : previewAudience === 'doctor' ? 'Bác sĩ' : 'Tất cả'}</b>.
                  Các thao tác nhập liệu ở đây chỉ dùng để kiểm tra hiển thị và không lưu lên máy chủ.
                </div>
              </div>
              {visibleSections.map((sec, idx) => (
                <div key={sec.sectionId} className="card" style={{ marginBottom: 0 }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                    <h4 style={{ margin: 0 }}>
                      {idx + 1}. {sec.title}
                      {sec.isRequired && <span className="req"> *</span>}
                    </h4>
                    <span className={`src ${sec.filledBy === 'patient' ? 'bn' : sec.filledBy === 'doctor' ? 'bs' : 'auto'}`}>
                      {sec.filledBy === 'patient' ? 'Bệnh nhân điền' : sec.filledBy === 'doctor' ? 'Bác sĩ điền' : 'Cả hai'}
                    </span>
                  </div>
                  {sec.questions.length === 0 ? (
                    <div className="muted sm">Mục này chưa có câu hỏi nào.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {sec.questions.map(renderPreviewQuestion)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {visibleSections.map(sec => {
                const realIdx = sections.findIndex(s => s.sectionId === sec.sectionId);
                return (
                  <div key={sec.sectionId} className="card" style={{ marginBottom: 0 }}>
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                      <div>
                        <b>{sec.title}</b>{' '}
                        <span className="muted sm">({formatFilledBy(sec.filledBy)} · Thứ tự {sec.order})</span>
                        {sec.isRequired && <span className="st warn" style={{ marginLeft: 6 }}>Bắt buộc</span>}
                      </div>
                      <div className="row" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="btn ghost sm icon-only"
                          aria-label="Chuyển mục lên"
                          title="Chuyển mục lên"
                          disabled={realIdx <= 0}
                          onClick={() => void moveSection(sec.sectionId, -1)}
                        >
                          <Icon name="arrow-up" size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn ghost sm icon-only"
                          aria-label="Chuyển mục xuống"
                          title="Chuyển mục xuống"
                          disabled={realIdx < 0 || realIdx >= sections.length - 1}
                          onClick={() => void moveSection(sec.sectionId, 1)}
                        >
                          <Icon name="arrow-down" size={14} />
                        </button>
                        <button type="button" className="btn ghost sm" onClick={() => openEditSection(sec)}>
                          Sửa mục
                        </button>
                        <button type="button" className="btn sec sm" onClick={() => openAddQuestion(sec.sectionId)}>
                          + Câu hỏi
                        </button>
                        <button
                          type="button"
                          className="btn ghost sm"
                          style={{ color: 'var(--err)' }}
                          onClick={() => setConfirmTarget({ kind: 'deleteSection', item: sec })}
                        >
                          Xóa
                        </button>
                      </div>
                    </div>

                    {sec.questions.length === 0 ? (
                      <div className="muted sm">Chưa có câu hỏi trong mục này.</div>
                    ) : (
                      <div className="tblwrap">
                        <table className="tbl">
                          <thead>
                            <tr>
                              <th>Mã</th>
                              <th>Câu hỏi</th>
                              <th>Loại</th>
                              <th>Thao tác</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sec.questions.map((q, qIdx) => (
                              <tr key={q.questionId}>
                                <td><code>{q.questionId}</code></td>
                                <td>
                                  <div>
                                    {q.questionText}
                                    {q.isRequired && <span style={{ color: 'var(--err)' }}> *</span>}
                                  </div>
                                  {q.helpText && <div className="muted sm">Gợi ý: {q.helpText}</div>}
                                  {q.options.length > 0 && (
                                    <div className="muted sm">
                                      Lựa chọn: {q.options.map(o => o.optionText).join(' · ')}
                                    </div>
                                  )}
                                  {q.parentQuestionId && (
                                    <div className="muted sm">Phụ thuộc: {q.parentQuestionId}</div>
                                  )}
                                </td>
                                <td className="sm">{q.typeQuestion}</td>
                                <td>
                                  <div className="row" style={{ gap: 4 }}>
                                    <button
                                      type="button"
                                      className="btn ghost sm icon-only"
                                      aria-label="Chuyển câu hỏi lên"
                                      title="Chuyển câu hỏi lên"
                                      disabled={qIdx === 0}
                                      onClick={() => void moveQuestion(sec, qIdx, -1)}
                                    >
                                      <Icon name="arrow-up" size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn ghost sm icon-only"
                                      aria-label="Chuyển câu hỏi xuống"
                                      title="Chuyển câu hỏi xuống"
                                      disabled={qIdx === sec.questions.length - 1}
                                      onClick={() => void moveQuestion(sec, qIdx, 1)}
                                    >
                                      <Icon name="arrow-down" size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn ghost sm"
                                      onClick={() => openEditQuestion(q)}
                                    >
                                      Sửa
                                    </button>
                                    <button
                                      type="button"
                                      className="btn ghost sm"
                                      style={{ color: 'var(--err)' }}
                                      onClick={() => setConfirmTarget({ kind: 'deleteQuestion', item: q })}
                                    >
                                      Xóa
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Create Template Modal */}
      {showCreateTpl && (
        <Modal
          title="Tạo biểu mẫu mới"
          maxWidth={480}
          busy={saving}
          onClose={() => setShowCreateTpl(false)}
        >
          <form onSubmit={e => void createTemplate(e)}>
            <div className="grid-2" style={{ marginBottom: 10 }}>
              <div className="fld">
                <label className="lbl" htmlFor="new-tpl-code"><span>Mã biểu mẫu <span className="req">*</span></span></label>
                <input id="new-tpl-code" type="text" value={newCode} onChange={e => setNewCode(e.target.value)} placeholder="VD: CSU_SCREEN_V1" required />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="new-tpl-ver"><span>Phiên bản</span></label>
                <input id="new-tpl-ver" type="text" value={newVersion} onChange={e => setNewVersion(e.target.value)} placeholder="1.0" />
              </div>
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-tpl-name"><span>Tên biểu mẫu <span className="req">*</span></span></label>
              <input id="new-tpl-name" type="text" value={newName} onChange={e => setNewName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-tpl-desc"><span>Mô tả</span></label>
              <textarea id="new-tpl-desc" value={newDesc} onChange={e => setNewDesc(e.target.value)} />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setShowCreateTpl(false)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang tạo…' : 'Tạo biểu mẫu'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Create Section Modal */}
      {showCreateSec && selected && (
        <Modal
          title={`Thêm mục cho ${selected.codeTemplate}`}
          maxWidth={460}
          busy={saving}
          onClose={() => setShowCreateSec(false)}
        >
          <form onSubmit={e => void addSection(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-sec-title"><span>Tiêu đề mục <span className="req">*</span></span></label>
              <input id="new-sec-title" type="text" value={secTitle} onChange={e => setSecTitle(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-sec-filled"><span>Đối tượng điền</span></label>
              <select id="new-sec-filled" value={secFilledBy} onChange={e => setSecFilledBy(e.target.value)}>
                <option value="patient">Bệnh nhân</option>
                <option value="doctor">Bác sĩ</option>
                <option value="both">Cả hai</option>
              </select>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <input type="checkbox" checked={secRequired} onChange={e => setSecRequired(e.target.checked)} />
              <span>Mục bắt buộc</span>
            </label>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setShowCreateSec(false)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang tạo…' : 'Thêm mục'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Template Modal */}
      {editTpl && (
        <Modal
          title={<>Cập nhật biểu mẫu <code>{editTpl.codeTemplate}</code></>}
          maxWidth={480}
          busy={saving}
          onClose={() => setEditTpl(null)}
        >
          <form onSubmit={e => void saveEditTemplate(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Tên biểu mẫu <span className="req">*</span></span></div>
              <input type="text" value={etName} onChange={e => setEtName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Mô tả</span></div>
              <textarea value={etDesc} onChange={e => setEtDesc(e.target.value)} />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Phiên bản</span></div>
              <input type="text" value={etVersion} onChange={e => setEtVersion(e.target.value)} />
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <input type="checkbox" checked={etActive} onChange={e => setEtActive(e.target.checked)} />
              <span>Biểu mẫu đang bật</span>
            </label>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditTpl(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Section Modal */}
      {editSec && (
        <Modal
          title={`Cập nhật mục #${editSec.sectionId}`}
          maxWidth={480}
          busy={saving}
          onClose={() => setEditSec(null)}
        >
          <form onSubmit={e => void saveEditSection(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Tiêu đề mục <span className="req">*</span></span></div>
              <input type="text" value={esTitle} onChange={e => setEsTitle(e.target.value)} required />
            </div>
            <div className="grid-2" style={{ marginBottom: 10 }}>
              <div className="fld">
                <div className="lbl"><span>Đối tượng điền</span></div>
                <select value={esFilledBy} onChange={e => setEsFilledBy(e.target.value)}>
                  <option value="patient">Bệnh nhân</option>
                  <option value="doctor">Bác sĩ</option>
                  <option value="both">Cả hai</option>
                </select>
              </div>
              <div className="fld">
                <div className="lbl"><span>Thứ tự hiển thị</span></div>
                <input type="number" min="0" value={esOrder} onChange={e => setEsOrder(e.target.value)} required />
              </div>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <input type="checkbox" checked={esRequired} onChange={e => setEsRequired(e.target.checked)} />
              <span>Mục bắt buộc</span>
            </label>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditSec(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Create Question Modal */}
      {qSectionId !== null && (
        <Modal
          title={`Thêm câu hỏi vào mục #${qSectionId}`}
          maxWidth={620}
          busy={saving}
          onClose={() => setQSectionId(null)}
        >
          <form onSubmit={e => void addQuestion(e)}>
            <div className="grid-2">
              <div className="fld">
                <div className="lbl"><span>Mã câu hỏi (để trống để tự sinh)</span></div>
                <div className="row" style={{ gap: 6 }}>
                  <input
                    type="text"
                    value={qId}
                    onChange={e => setQId(e.target.value)}
                    placeholder="VD: Q_SYMPTOM_01"
                  />
                  <button
                    type="button"
                    className="btn sec sm"
                    onClick={() => setQId(generateQuestionId(qSectionId))}
                  >
                    Tự sinh
                  </button>
                </div>
              </div>
              <div className="fld">
                <div className="lbl"><span>Loại câu hỏi <span className="req">*</span></span></div>
                <select value={qType} onChange={e => handleNewQTypeChange(e.target.value)}>
                  {QUESTION_TYPES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="fld full">
                <div className="lbl"><span>Nội dung câu hỏi <span className="req">*</span></span></div>
                <input type="text" value={qText} onChange={e => setQText(e.target.value)} required />
              </div>
              <div className="fld">
                <div className="lbl"><span>Văn bản gợi ý trong ô</span></div>
                <input type="text" value={qPlaceholder} onChange={e => setQPlaceholder(e.target.value)} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Ghi chú hướng dẫn</span></div>
                <input type="text" value={qHelpText} onChange={e => setQHelpText(e.target.value)} />
              </div>
              <div className="fld full">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={qRequired}
                    disabled={NOT_REQUIRED_TYPES.has(qType)}
                    onChange={e => setQRequired(e.target.checked)}
                  />
                  <span>Câu hỏi bắt buộc</span>
                </label>
              </div>
              {renderOptionsEditor(qOptions, setQOptions, qType)}
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setQSectionId(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Thêm câu hỏi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Question Modal */}
      {editQ && (
        <Modal
          title={<>Cập nhật câu hỏi <code>{editQ.questionId}</code></>}
          maxWidth={620}
          busy={saving}
          onClose={() => setEditQ(null)}
        >
          <form onSubmit={e => void saveEditQuestion(e)}>
            <div className="grid-2">
              <div className="fld">
                <div className="lbl"><span>Loại câu hỏi <span className="req">*</span></span></div>
                <select value={eqType} onChange={e => handleEditQTypeChange(e.target.value)}>
                  {QUESTION_TYPES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <div className="lbl"><span>Thứ tự hiển thị</span></div>
                <input type="number" min="0" value={eqOrder} onChange={e => setEqOrder(e.target.value)} required />
              </div>
              <div className="fld full">
                <div className="lbl"><span>Nội dung câu hỏi <span className="req">*</span></span></div>
                <input type="text" value={eqText} onChange={e => setEqText(e.target.value)} required />
              </div>
              <div className="fld">
                <div className="lbl"><span>Văn bản gợi ý trong ô</span></div>
                <input type="text" value={eqPlaceholder} onChange={e => setEqPlaceholder(e.target.value)} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Ghi chú hướng dẫn</span></div>
                <input type="text" value={eqHelpText} onChange={e => setEqHelpText(e.target.value)} />
              </div>
              <div className="fld full">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={eqRequired}
                    disabled={NOT_REQUIRED_TYPES.has(eqType)}
                    onChange={e => setEqRequired(e.target.checked)}
                  />
                  <span>Câu hỏi bắt buộc</span>
                </label>
              </div>
              {renderOptionsEditor(eqOptions, setEqOptions, eqType)}
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditQ(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        visible={confirmTarget !== null}
        summary={
          confirmTarget?.kind === 'toggleTemplate'
            ? confirmTarget.item.isActive
              ? `Tắt biểu mẫu "${confirmTarget.item.codeTemplate}"?`
              : `Bật lại biểu mẫu "${confirmTarget.item.codeTemplate}"?`
            : confirmTarget?.kind === 'deleteTemplate'
              ? `Xóa biểu mẫu "${confirmTarget.item.codeTemplate}"?`
              : confirmTarget?.kind === 'deleteSection'
                ? `Xóa mục "${confirmTarget.item.title}"?`
                : confirmTarget?.kind === 'deleteQuestion'
                  ? `Xóa câu hỏi "${confirmTarget.item.questionId}"?`
                  : ''
        }
        detail={
          confirmTarget?.kind === 'toggleTemplate'
            ? confirmTarget.item.isActive
              ? 'Biểu mẫu đã tắt sẽ không còn xuất hiện cho bệnh nhân hoặc bác sĩ khi tạo hồ sơ mới.'
              : 'Biểu mẫu sẽ được kích hoạt trở lại.'
            : confirmTarget?.kind === 'deleteTemplate'
              ? 'Hành động này sẽ xóa biểu mẫu cùng toàn bộ mục và câu hỏi. Biểu mẫu đã gắn vào hồ sơ sẽ bị máy chủ từ chối xóa.'
              : confirmTarget?.kind === 'deleteSection'
                ? 'Xóa mục sẽ xóa toàn bộ câu hỏi bên trong mục này (nếu chưa có câu trả lời).'
                : 'Hành động này không thể hoàn tác. Câu hỏi đã có câu trả lời có thể bị máy chủ từ chối xóa.'
        }
        confirmLabel={
          confirmTarget?.kind === 'toggleTemplate'
            ? confirmTarget.item.isActive
              ? 'Tắt biểu mẫu'
              : 'Bật biểu mẫu'
            : 'Xóa'
        }
        danger={confirmTarget?.kind !== 'toggleTemplate' || confirmTarget.item.isActive}
        busy={confirmBusy}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => void executeConfirm()}
      />
    </div>
  );
}
