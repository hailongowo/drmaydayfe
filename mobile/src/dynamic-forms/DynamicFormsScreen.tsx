import { FocusedInput } from '../ui/FocusedInput';
import { SectionTabs } from '../ui/Overlay';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useRememberedState, useScreenPanel } from '../ui/screenNavigation';
import { useState, useSyncExternalStore } from 'react';
import type { ComponentRef, ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  canDesignTemplates, canEditSection, evaluateQuestionVisibility, filledByRoles, questionTypes, validateVisibleRequiredAnswers,
} from './contracts';
import type {
  DynamicFormIssue, FilledBy, FormQuestion, OptionWireBody, QuestionType,
} from './contracts';
import type { DynamicFormsFeature, DynamicFormsView } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const filledByLabels: Record<FilledBy, string> = {
  patient: 'Bệnh nhân điền',
  doctor: 'Bác sĩ điền',
  patdoc: 'Bệnh nhân & Bác sĩ',
};

const issueMessages: Record<DynamicFormIssue, string> = {
  validation: 'Kiểm tra câu cha và thứ tự phần.',
  'required-answers': 'Vui lòng hoàn tất các câu hỏi bắt buộc đang hiển thị.',
  data: 'Không đọc được dữ liệu biểu mẫu từ dịch vụ.',
  offline: 'Cần kết nối mạng để thực hiện thao tác này.',
  unsent: 'Chưa gửi dữ liệu lên hệ thống. Bạn có thể thử lại.',
  'offline-after': 'Mất kết nối sau khi gửi câu trả lời. Hãy đối soát lại trước khi gửi tiếp.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy biểu mẫu hoặc hồ sơ.',
  server: 'Dịch vụ tạm thời gián đoạn.',
  'template-in-use': 'Không thể xóa mẫu đã được sử dụng trong hồ sơ.',
  'duplicate-code': 'Mã mẫu đã tồn tại. Kiểm tra câu cha và thứ tự phần.',
  uncertain: 'Chưa xác nhận kết quả lưu. Vui lòng đối soát lại.',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  timeout: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
};

function Field({
  label, value, onChange, disabled = false, multiline = false, numeric = false, placeholder,
}: {
  label: string; value: string; onChange: (value: string) => void;
  disabled?: boolean; multiline?: boolean; numeric?: boolean; placeholder?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <FocusedInput
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={onChange}
        editable={!disabled}
        multiline={multiline}
        inputMode={numeric ? 'numeric' : 'text'}
        placeholder={placeholder}
        autoCorrect={false}
        autoComplete="off"
      />
    </View>
  );
}

export function DynamicFormsScreen({
  feature, openRecords, openAttachments, scrollToField, Action, Feedback,
}: {
  feature: DynamicFormsFeature;
  openRecords?: () => void;
  openAttachments?: (recordId: string, answerId: string, optionValue: string) => void;
  scrollToField: (field: ComponentRef<typeof View>) => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const [recordInput, setRecordInput] = useState(state.recordId);

  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newVersion, setNewVersion] = useState('1.0');
  const [secTitle, setSecTitle] = useState('');
  const [secOrder, setSecOrder] = useState('4');
  const [secFilledBy, setSecFilledBy] = useState<FilledBy>('patient');
  const [qSectionId, setQSectionId] = useState('');
  const [qId, setQId] = useState('');
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState<QuestionType>('text');
  const [qOrder, setQOrder] = useState('4');
  const [qParentId, setQParentId] = useState('');
  const [qShowIf, setQShowIf] = useState('');

  const isAdmin = canDesignTemplates(state.role);
  const writeBlocked = !state.online || Boolean(state.busy);
  const [entryView] = useRememberedState('entry-view', state.view);
  useScreenPanel({ id: state.view, busy: state.busy, detail: state.view !== 'templates',
    back: state.view !== entryView ? () => feature.setView(entryView) : undefined });

  const visibleQuestionIds = state.template
    ? evaluateQuestionVisibility(state.template.sections, state.formAnswers)
    : new Set<string>();

  const renderQuestion = (question: FormQuestion, editable: boolean) => {
    const entry = state.formAnswers[question.questionId];
    const missing = state.missingRequiredIds.includes(question.questionId);
    const selectedOption = question.options.find((opt) => opt.optionValue === entry?.optionValue);
    const showImageHint = question.allowImage || Boolean(selectedOption?.triggerImageUpload);

    return (
      <View key={question.questionId} style={[styles.item, missing && styles.missingItem]}>
        <Text style={styles.itemTitle}>
          {`${question.questionText}${question.isRequired ? ' *' : ''}`}
        </Text>
        <Text style={styles.meta}>
          {`Mã câu: ${question.questionId}${question.parentQuestionId ? ` · Phụ thuộc: ${question.parentQuestionId}` : ''}`}
        </Text>

        {question.typeQuestion === 'radio' && (
          <View style={styles.row}>
            {question.options.map((opt) => {
              const selected = entry?.optionValue === opt.optionValue;
              return (
                <Action
                  key={opt.optionValue}
                  label={opt.optionText}
                  secondary={!selected}
                  disabled={!editable || Boolean(state.busy)}
                  onPress={() => feature.setAnswer(question.questionId, {
                    ...(opt.id && /^\d+$/.test(opt.id) ? { questionOptionId: Number(opt.id) } : {}),
                    optionValue: opt.optionValue,
                    ...(entry?.attachmentIds ? { attachmentIds: entry.attachmentIds } : {}),
                  })}
                />
              );
            })}
          </View>
        )}

        {question.typeQuestion === 'checkbox' && (
          <View style={styles.row}>
            {question.options.map((opt) => {
              const current = entry?.selectedValues ?? [];
              const selected = current.includes(opt.optionValue);
              return (
                <Action
                  key={opt.optionValue}
                  label={opt.optionText}
                  secondary={!selected}
                  disabled={!editable || Boolean(state.busy)}
                  onPress={() => {
                    const next = selected
                      ? current.filter((v) => v !== opt.optionValue)
                      : [...current, opt.optionValue];
                    feature.setAnswer(question.questionId, {
                      ...entry,
                      selectedValues: next,
                    });
                  }}
                />
              );
            })}
          </View>
        )}

        {(question.typeQuestion === 'text' || question.typeQuestion === 'textarea' || question.typeQuestion === 'number') && (
          <Field
            label={editable ? 'Câu trả lời' : 'Câu trả lời (chỉ đọc)'}
            value={entry?.answerText ?? ''}
            disabled={!editable || Boolean(state.busy)}
            multiline={question.typeQuestion === 'textarea'}
            numeric={question.typeQuestion === 'number'}
            placeholder={question.placeholder}
            onChange={(text) => feature.setAnswer(question.questionId, { ...entry, answerText: text })}
          />
        )}

        {showImageHint && (
          <View style={styles.row}>
            <Text style={styles.meta}>
              {`Ảnh đính kèm: ${(entry?.attachmentIds ?? []).length} tệp`}
            </Text>
            {editable && (
              <>
                {openAttachments && (
                  <Action
                    label="Mở kho ảnh"
                    disabled={Boolean(state.busy) || !state.recordId}
                    onPress={() => openAttachments(
                      state.recordId,
                      question.questionId,
                      entry?.optionValue ?? 'co',
                    )}
                  />
                )}
                {state.source === 'mock' && <Action
                  label="+ Gắn ảnh mẫu"
                  secondary
                  disabled={Boolean(state.busy)}
                  onPress={() => {
                    const list = entry?.attachmentIds ?? [];
                    const nextId = `att-qa-${list.length + 1}`;
                    feature.setAnswer(question.questionId, {
                      ...entry,
                      attachmentIds: [...list, nextId],
                    });
                  }}
                />}
              </>
            )}
          </View>
        )}

        {missing && <Feedback error>Câu hỏi bắt buộc chưa được điền.</Feedback>}
      </View>
    );
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Biểu mẫu động</Text>

      <View style={styles.row}>
        {openRecords && <Action label="Hồ sơ bệnh án" secondary onPress={openRecords} />}
      </View>

      <SectionTabs<DynamicFormsView> items={[
        { id: 'templates', label: 'Chọn mẫu' },
        { id: 'form', label: 'Điền biểu mẫu' },
        { id: 'history', label: 'Lịch sử' },
        ...(isAdmin ? [{ id: 'design' as const, label: 'Thiết kế mẫu' }] : []),
      ]} selected={state.view} select={(view) => feature.setView(view)} />

      {state.view !== 'form' && state.notice && <Feedback>{state.notice}</Feedback>}
      {state.view !== 'form' && state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}

      {state.view === 'templates' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>Danh sách mẫu biểu mẫu</Text>
          <Field
            label="Mã hồ sơ"
            value={recordInput}
            numeric
            onChange={setRecordInput}
          />
          <View style={styles.row}>
            <Action label="Áp dụng hồ sơ" secondary onPress={() => feature.openForRecord(recordInput, state.selectedTemplateId)} />
            <Action label="Làm mới mẫu" secondary disabled={!state.online} onPress={() => void feature.loadTemplates(true)} />
          </View>

          {!state.online && (
            <Feedback>{state.templateList ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>
          )}
          {state.templateList && (
            <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.templateList.fetchedAt)}`}</Feedback>
          )}
          {state.templateListReading && <ActivityIndicator accessibilityLabel="Đang tải danh sách mẫu" />}
          {state.templateListIssue && <Feedback error>{issueMessages[state.templateListIssue]}</Feedback>}
          {!state.templateListReading && !state.online && !state.templateList && !state.templateListIssue && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}
          {state.templateList && state.templateList.items.length === 0 && <Feedback>Chưa có dữ liệu.</Feedback>}

          {state.templateList && state.templateList.items.map((item) => (
            <View key={item.templateId} style={styles.item}>
              <Text style={styles.itemTitle}>{`${item.name} (${item.codeTemplate})`}</Text>
              <Text style={styles.meta}>{`Phiên bản: v${item.version} · ${item.isActive ? 'Đang áp dụng' : 'Tạm ngưng'}`}</Text>
              {item.description ? <Text style={styles.meta}>{item.description}</Text> : null}
              <View style={styles.row}>
                <Action
                  label="Mở biểu mẫu"
                  onPress={() => {
                    feature.openForRecord(recordInput || state.recordId, item.templateId, item.name);
                  }}
                />
                {isAdmin && (
                  <Action
                    label="Xóa mẫu"
                    secondary
                    disabled={writeBlocked}
                    onPress={() => void feature.deleteTemplate(item.templateId)}
                  />
                )}
              </View>
            </View>
          ))}
        </View>
      )}

      {state.view === 'form' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>
            {`Hồ sơ #${state.recordId}${state.recordLabel ? ` · ${state.recordLabel}` : ''}`}
          </Text>
          {state.template && (
            <Text style={styles.meta}>
              {`Mẫu: ${state.template.name} (${state.template.codeTemplate}) · v${state.template.version}`}
            </Text>
          )}
          {!state.online && (
            <Feedback>{state.template ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>
          )}
          {state.template && (
            <Feedback>{`Tải mẫu lúc ${formatVietnameseDateTime(state.template.fetchedAt)}`}</Feedback>
          )}
          {state.draft && !state.migrationReport && (
            <Feedback>{`Nháp trên máy (v${state.draft.templateVersion}) · lưu lúc ${formatVietnameseDateTime(state.draft.savedAt)}`}</Feedback>
          )}
          {(state.templateReading || state.answersReading) && (
            <ActivityIndicator accessibilityLabel="Đang tải biểu mẫu và câu trả lời" />
          )}
          {state.templateIssue && <Feedback error>{issueMessages[state.templateIssue]}</Feedback>}
          {state.answersIssue && <Feedback error>{issueMessages[state.answersIssue]}</Feedback>}
          {!state.templateReading && !state.online && !state.template && !state.templateIssue && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}

          {state.migrationReport && (
            <View style={styles.migrationBox}>
              <Text style={styles.itemTitle}>
                {`Mẫu đã nâng phiên bản v${state.migrationReport.fromVersion} → v${state.migrationReport.toVersion}`}
              </Text>
              <Text style={styles.meta}>
                {`Khớp ID: ${state.migrationReport.matchedQuestionIds.length} · Thay đổi: ${state.migrationReport.changedQuestionIds.length} · Không còn trong v${state.migrationReport.toVersion}: ${state.migrationReport.removedQuestionIds.length}`}
              </Text>
              <Text style={styles.meta}>Nháp cũ vẫn được giữ nguyên để đối chiếu, không tự đổi ID câu trả lời.</Text>
              <View style={styles.row}>
                <Action label="Chuyển câu khớp sang phiên bản mới" onPress={() => feature.acceptMigration()} />
                <Action label="Hủy nháp cũ" secondary onPress={() => void feature.discardDraft()} />
              </View>
            </View>
          )}

          {state.template && state.template.sections.map((section) => {
            const editable = canEditSection(state.role, section.filledBy, state.recordStatus);
            const visibleQuestions = section.questions.filter((q) => visibleQuestionIds.has(q.questionId));
            return (
              <View key={section.sectionId} style={styles.sectionBox}>
                <Text style={styles.subtitle}>{`${section.order}. ${section.title}`}</Text>
                <Text style={styles.meta}>
                  {`${filledByLabels[section.filledBy]} · ${editable ? 'Có thể nhập' : 'Chỉ đọc theo phân quyền'}`}
                </Text>
                {visibleQuestions.map((question) => renderQuestion(question, editable))}
              </View>
            );
          })}

          {state.notice && <Feedback>{state.notice}</Feedback>}
          {!state.recordId && <Feedback>Nhập mã hồ sơ để lưu câu trả lời.</Feedback>}
          {state.writeIssue && (
            <View
              collapsable={false}
              ref={(feedback) => {
                if (feedback) scrollToField(feedback);
              }}
            >
              <Feedback error>{issueMessages[state.writeIssue]}</Feedback>
            </View>
          )}
          {state.unconfirmedSave ? (
            <Action
              label="Tra cứu lại câu trả lời"
              pending={state.busy}
              disabled={writeBlocked}
              onPress={() => void feature.reconcileSave()}
            />
          ) : (
            <View style={styles.row}>
              <Action
                label="Lưu câu trả lời"
                secondary={Boolean(state.template && validateVisibleRequiredAnswers(
                  state.template.sections, state.formAnswers, state.role, state.recordStatus,
                ).length)}
                pending={state.busy}
                disabled={writeBlocked || !state.template || !state.recordId}
                onPress={() => void feature.submitAnswers()}
              />
              {state.draft && (
                <Action
                  label="Hủy nháp"
                  secondary
                  disabled={Boolean(state.busy)}
                  onPress={() => void feature.discardDraft()}
                />
              )}
            </View>
          )}
        </View>
      )}

      {state.view === 'history' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>
            {`Lịch sử câu trả lời · Hồ sơ #${state.recordId}`}
          </Text>
          {state.answers && (
            <Text style={styles.meta}>
              {`Phiên bản mẫu đã lưu: v${state.answers.templateVersion} · Tải lúc ${formatVietnameseDateTime(state.answers.fetchedAt)}`}
            </Text>
          )}
          {state.historyTemplate && (
            <Text style={styles.meta}>
              {`Đang hiển thị bằng mẫu ${state.historyTemplate.codeTemplate} v${state.historyTemplate.version}`}
            </Text>
          )}
          {!state.online && (
            <Feedback>{state.answers ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>
          )}
          {state.answersReading && <ActivityIndicator accessibilityLabel="Đang tải lịch sử câu trả lời" />}
          {state.answersIssue && <Feedback error>{issueMessages[state.answersIssue]}</Feedback>}
          {!state.answersReading && !state.online && !state.answers && !state.answersIssue && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}
          {state.answers && state.answers.items.length === 0 && <Feedback>Chưa có câu trả lời nào.</Feedback>}
          {state.answers && state.answers.items.map((item) => (
            <View key={item.id} style={styles.item}>
              <Text style={styles.itemTitle}>{item.questionId}</Text>
              <Text style={styles.meta}>
                {`Người nhập: #${item.answeredBy} · Cập nhật: ${formatVietnameseDateTime(item.updatedAt)}`}
              </Text>
              <Text style={styles.label}>
                {item.answerText ??
                  (item.answerValue ? JSON.stringify(item.answerValue) :
                    item.questionOptionId !== undefined ? `Option #${item.questionOptionId}` : '—')}
              </Text>
            </View>
          ))}
        </View>
      )}

      {state.view === 'design' && isAdmin && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>
            Thiết kế mẫu biểu mẫu
          </Text>
          <Feedback>
            Quản lý phần, câu hỏi và điều kiện hiển thị của mẫu.
          </Feedback>

          {state.template && (
            <View style={styles.item}>
              <Text style={styles.itemTitle}>
                {`Mẫu hiện tại: ${state.template.codeTemplate} · v${state.template.version}`}
              </Text>
              <View style={styles.row}>
                <Action
                  label="Nâng lên v2.0"
                  pending={state.busy}
                  disabled={writeBlocked}
                  onPress={() => void feature.updateTemplate(state.template!.templateId, {
                    codeTemplate: state.template!.codeTemplate,
                    name: state.template!.name,
                    description: state.template!.description,
                    version: '2.0',
                    isActive: state.template!.isActive,
                  })}
                />
                <Action
                  label="Xóa mẫu này"
                  secondary
                  disabled={writeBlocked}
                  onPress={() => void feature.deleteTemplate(state.template!.templateId)}
                />
              </View>
            </View>
          )}

          <View style={styles.item}>
            <Text style={styles.itemTitle}>Tạo mẫu mới</Text>
            <Field label="Mã mẫu (code_template)" value={newCode} disabled={writeBlocked} onChange={setNewCode} />
            <Field label="Tên mẫu" value={newName} disabled={writeBlocked} onChange={setNewName} />
            <Field label="Mô tả" value={newDesc} disabled={writeBlocked} onChange={setNewDesc} />
            <Field label="Phiên bản" value={newVersion} disabled={writeBlocked} onChange={setNewVersion} />
            <Action
              label="Tạo mẫu"
              pending={state.busy}
              disabled={writeBlocked}
              onPress={() => void feature.createTemplate({
                codeTemplate: newCode,
                name: newName,
                description: newDesc,
                version: newVersion,
                isActive: true,
              }).then((ok) => {
                if (ok) { setNewCode(''); setNewName(''); setNewDesc(''); }
              })}
            />
          </View>

          {state.template && (
            <>
              <View style={styles.item}>
                <Text style={styles.itemTitle}>Thêm phần (section)</Text>
                <Field label="Tiêu đề phần" value={secTitle} disabled={writeBlocked} onChange={setSecTitle} />
                <Field label="Thứ tự (order)" value={secOrder} numeric disabled={writeBlocked} onChange={setSecOrder} />
                <View style={styles.row}>
                  {filledByRoles.map((role) => (
                    <Action
                      key={role}
                      label={role}
                      secondary={secFilledBy !== role}
                      disabled={writeBlocked}
                      onPress={() => setSecFilledBy(role)}
                    />
                  ))}
                </View>
                <Action
                  label="Thêm phần"
                  pending={state.busy}
                  disabled={writeBlocked}
                  onPress={() => void feature.createSection(state.template!.templateId, {
                    title: secTitle,
                    order: secOrder,
                    isRequired: false,
                    filledBy: secFilledBy,
                  }).then((ok) => { if (ok) setSecTitle(''); })}
                />
              </View>

              <View style={styles.item}>
                <Text style={styles.itemTitle}>Thêm câu hỏi vào phần</Text>
                <Field
                  label="Mã phần của biểu mẫu"
                  value={qSectionId || state.template.sections[0]?.sectionId || ''}
                  disabled={writeBlocked}
                  onChange={setQSectionId}
                />
                <Field label="Mã câu hỏi" value={qId} disabled={writeBlocked} onChange={setQId} />
                <Field label="Nội dung câu hỏi" value={qText} disabled={writeBlocked} onChange={setQText} />
                <View style={styles.row}>
                  {questionTypes.map((type) => (
                    <Action
                      key={type}
                      label={type}
                      secondary={qType !== type}
                      disabled={writeBlocked}
                      onPress={() => setQType(type)}
                    />
                  ))}
                </View>
                <Field label="Thứ tự câu (order)" value={qOrder} numeric disabled={writeBlocked} onChange={setQOrder} />
                <Field label="Câu cha (parent_question_id, tùy chọn)" value={qParentId} disabled={writeBlocked} onChange={setQParentId} />
                <Field label="Điều kiện hiện (show_if_answer, tùy chọn)" value={qShowIf} disabled={writeBlocked} onChange={setQShowIf} />
                <Action
                  label="Thêm câu hỏi"
                  pending={state.busy}
                  disabled={writeBlocked}
                  onPress={() => {
                    const targetSection = (qSectionId || state.template!.sections[0]?.sectionId || '').trim();
                    const options: OptionWireBody[] = qType === 'radio' || qType === 'checkbox'
                      ? [{ option_text: 'Có', option_value: 'co', order: '1', trigger_image_upload: '0' }]
                      : [];
                    void feature.createQuestion(targetSection, {
                      questionId: qId,
                      questionText: qText,
                      typeQuestion: qType,
                      order: qOrder,
                      isRequired: false,
                      parentQuestionId: qParentId.trim() || null,
                      showIfAnswer: qShowIf.trim() || null,
                      allowImage: false,
                      options,
                    }).then((ok) => {
                      if (ok) { setQId(''); setQText(''); setQParentId(''); setQShowIf(''); }
                    });
                  }}
                />
              </View>
            </>
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 30, fontWeight: '800' },
  subtitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 18, gap: 14, borderWidth: 1, borderColor: colors.divider },
  sectionBox: { gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  migrationBox: { backgroundColor: '#FFF8E6', borderRadius: 12, padding: 12, gap: 8, borderWidth: 1, borderColor: '#E5C77A' },
  item: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.divider, backgroundColor: '#F8FBFA' },
  missingItem: { borderColor: colors.error },
  itemTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  field: { gap: 6 },
  label: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 13 },
  input: { color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 16, backgroundColor: colors.surface },
  multiline: { minHeight: 84, textAlignVertical: 'top', paddingVertical: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
});
