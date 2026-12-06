import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDate, formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useRememberedState, useScreenPanel } from '../ui/screenNavigation';
import { useEffect, useRef } from 'react';
import type { ComponentRef, ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Confirmed, Section } from './contracts';
import { hisKeys, profileSection } from './contracts';
import { fields } from './fields';
import { hisProfileMessage, profileMessage } from './state';
import type { ProfileFeature, ProfileState } from './state';

type Step = 'profile' | 'administrative' | 'detail' | 'edit';
const previous: Record<Step, Step | undefined> = {
  profile: undefined, administrative: 'profile', detail: 'administrative', edit: 'detail',
};
const sectionLabels = { person: 'Thông tin cá nhân', patient: 'Thông tin bệnh nhân và BHYT', employee: 'Thông tin nhân viên' };
const hisLabels = {
  ma_benh_nhan: 'Mã bệnh nhân', ho_ten: 'Họ và tên', ngay_sinh: 'Ngày sinh',
  gioi_tinh: 'Giới', noi_lam_viec: 'Nơi làm việc',
};
const inputDateHint = 'DD/MM/YYYY';

export function ProfileScreen({ feature, state, accountId, role, source, openTopology, Action, Feedback }: {
  feature: ProfileFeature;
  state: ProfileState;
  accountId: string;
  role: string;
  source: 'mock' | 'remote';
  openTopology?: (branchId?: string) => void;
  Action: ComponentType<{ label: string; onPress: () => void; secondary?: boolean; pending?: boolean; disabled?: boolean }>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const [step, setStep] = useRememberedState<Step>('profile-step', 'profile');
  const inputs = useRef<Record<string, ComponentRef<typeof FocusedInput> | null>>({});
  const extension = profileSection(role);
  const hisTitle = source === 'mock' ? 'HIS mô phỏng' : 'Hồ sơ HIS đã lưu';
  const sections = extension ? ['person', extension] as const : ['person'] as const;

  useEffect(() => () => feature.closeHis(), [feature]);
  useEffect(() => {
    const first = Object.keys(state.errors)[0];
    if (first) inputs.current[first]?.focus();
  }, [state.errors]);

  function goBack() {
    if (state.his || state.hisPending || state.hisIssue) {
      feature.closeHis();
      return;
    }
    const target = previous[step];
    if (target) setStep(target);
  }

  useScreenPanel({ id: step, busy: state.saving, detail: step !== 'profile',
    back: step !== 'profile' || state.his || state.hisPending || state.hisIssue ? goBack : undefined });

  async function save() {
    await feature.save();
    const current = feature.getSnapshot();
    if (!current.draft && !current.pending && Object.values(current.writes).some((status) => status?.kind === 'saved')) {
      setStep((currentStep) => currentStep === 'edit' ? 'detail' : currentStep);
    }
  }

  function sectionCard(section: Section, record: Confirmed | undefined) {
    const read = state.reads[section];
    const write = state.writes[section];
    const allowed = step === 'edit' ? feature.editable(section) : [];
    const locked = state.saving || Boolean(state.pending) || Boolean(state.blockedWrites);
    return (
      <View key={section} style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{sectionLabels[section]}</Text>
        {(state.restoring || state.reading === section) && <ActivityIndicator accessibilityLabel="Đang tải hồ sơ" />}
        {read && <Feedback error={read.status !== 404}>{profileMessage(read)}</Feedback>}
        {write?.kind === 'saved' && <Feedback>{sectionLabels[section] + ' đã lưu.'}</Feedback>}
        {write?.kind === 'failed' && <Feedback error>{write.message}</Feedback>}
        {(write?.kind === 'unknown' || (!state.saving && state.pending?.section === section)) &&
          <Feedback error>Chưa xác nhận lần lưu. Kiểm tra lại với máy chủ.</Feedback>}
        {!record && !read && !state.restoring && state.reading !== section && (
          <Feedback>{state.online ? 'Chưa tải phần này.' : 'Chưa có dữ liệu trên thiết bị.'}</Feedback>
        )}
        {record && (
          <>
            <Feedback>{(!state.online ? 'Đang xem bản đã lưu. ' : '') +
              'Tải lúc ' + formatVietnameseDateTime(record.fetchedAt)}</Feedback>
            {section === 'person' && (
              <>
                <Text style={styles.value}>{'Mã tài khoản ' + accountId}</Text>
                <Text style={styles.value}>{'Mã người ' + record.personId}</Text>
              </>
            )}
            {fields[section].map((field) => {
              const saved = record.fields[field.key];
              if (field.key === 'year_of_birth' && (record.fields.date_of_birth || !saved)) return null;
              const display = field.key === 'gender' && saved === 'Khac' ? 'Khác'
                : (saved && field.options?.[saved]) ?? ((field.day ? formatVietnameseDate(saved)
                  : field.key === 'updated_at' ? formatVietnameseDateTime(saved) : saved) || 'Chưa nhập');
              const value = state.draft?.edits[section]?.values[field.key] ?? saved ?? '';
              const editable = allowed.includes(field);
              const error = state.errors[field.key];
              return (
                <View key={field.key} style={styles.field}>
                  <Text style={styles.label}>{field.label}</Text>
                  {!editable && <Text style={styles.value}>{display}</Text>}
                  {editable && field.options && (
                    <View accessibilityRole="radiogroup" style={styles.options}>
                      {Object.entries(field.options).map(([code, label]) => (
                        <Pressable key={code} accessibilityRole="radio" accessibilityLabel={label}
                          accessibilityState={{ checked: value === code, disabled: locked }} disabled={locked}
                          onPress={() => feature.setField(section, field.key, code)}
                          style={[styles.option, value === code && styles.selected]}>
                          <Text style={styles.value}>{label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                  {editable && !field.options && (
                    <FocusedInput ref={(input) => { inputs.current[field.key] = input; }}
                      testID={`profile-${field.key}`}
                      accessibilityLabel={field.label} placeholder={field.day ? inputDateHint : undefined}
                      accessibilityHint={field.day ? 'Nhập ngày, tháng, năm' : undefined}
                      calendarDate={field.day}
                      editable={!locked} keyboardType={field.phone ? 'phone-pad' : 'default'}
                      value={value} onChangeText={(text) => feature.setField(section, field.key, text)}
                      style={[styles.input, error && styles.invalid]} />
                  )}
                  {error && <Feedback error>{error}</Feedback>}
                  {editable && state.pending?.section === section &&
                    Object.hasOwn(state.pending.edit.values, field.key) && (
                    <Feedback>{'Giá trị xác nhận gần nhất · ' + display}</Feedback>
                  )}
                </View>
              );
            })}
            {section === 'employee' && step === 'detail' && openTopology && (
              <Action
                label="Xem chi nhánh & phòng khám"
                secondary
                onPress={() => openTopology(record.fields.branch_id ?? undefined)}
              />
            )}
          </>
        )}
      </View>
    );
  }

  const title = step === 'profile' ? 'Hồ sơ' : step === 'administrative' ? 'Hành chính'
    : step === 'edit' ? 'Chỉnh sửa hồ sơ' : extension === 'patient' ? 'Chi tiết bệnh nhân' : 'Chi tiết nhân viên';
  const canEdit = !state.blockedWrites && !state.pending &&
    sections.some((section) => feature.editable(section).length > 0);

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {step === 'profile' && <Action label="Hành chính" onPress={() => setStep('administrative')} />}
      {step === 'administrative' && extension && (
        <Action label={extension === 'patient' ? 'Bệnh nhân' : 'Nhân viên'} onPress={() => setStep('detail')} />
      )}
      {(step === 'detail' || step === 'edit') && (
        <>
          {state.storageIssue && <Feedback error>Không thể đọc hoặc cập nhật bản lưu trên thiết bị.</Feedback>}
          {state.blockedWrites && <Feedback error>Phiên này chưa thể lưu thay đổi. Kiểm tra dữ liệu hiện hành với máy chủ.</Feedback>}
          {state.writeIssue && <Feedback error>{state.writeIssue}</Feedback>}
          {sections.map((section) => sectionCard(section, section === 'person' ? state.person : state.details))}
          {state.online && (
            <Action label={state.pending ? 'Kiểm tra lần lưu' : 'Tải lại'}
              onPress={() => void feature.refresh(true)} disabled={state.saving || Boolean(state.reading)} secondary />
          )}
          {step === 'detail' && canEdit && (
            <Action label={state.draft ? 'Tiếp tục chỉnh sửa' : 'Chỉnh sửa'}
              onPress={() => { feature.closeHis(); setStep('edit'); }} />
          )}
          {step === 'edit' && (
            <>
              <Action label="Lưu" onPress={() => void save()} pending={state.saving}
                disabled={!state.online || !state.draft || Boolean(state.pending) || Boolean(state.blockedWrites)} />
              {state.draft && !state.pending && (
                <Action label="Bỏ bản nháp" secondary disabled={state.saving}
                  onPress={() => { void feature.discard(); setStep('detail'); }} />
              )}
            </>
          )}
          {step === 'detail' && feature.canOpenHis() && (
            <Action label={state.his ? `Đóng ${hisTitle}` : `Xem ${hisTitle}`} secondary
              pending={state.hisPending} onPress={() => state.his ? feature.closeHis() : void feature.openHis()} />
          )}
          {step === 'detail' && state.hisIssue && <Feedback error={state.hisIssue.code !== '3016'}>
            {hisProfileMessage(state.hisIssue)}
          </Feedback>}
          {step === 'detail' && state.his && feature.canOpenHis() && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.heading}>{hisTitle}</Text>
              {hisKeys.map((key) => (
                <Text key={key} style={styles.value}>
                  {hisLabels[key] + ' · ' + ((key === 'ngay_sinh' ? formatVietnameseDate(state.his?.[key]) : state.his?.[key]) || 'Chưa nhập')}
                </Text>
              ))}
            </View>
          )}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 32, fontWeight: '800' },
  heading: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: colors.divider },
  field: { gap: 4 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  value: { color: colors.muted, fontSize: 16 },
  input: { color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10, minHeight: 48,
    paddingHorizontal: 12, fontSize: 17 },
  invalid: { borderColor: colors.error },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { borderColor: colors.border, borderWidth: 1, borderRadius: 10, minHeight: 48,
    justifyContent: 'center', paddingHorizontal: 12 },
  selected: { backgroundColor: colors.accentTint, borderColor: colors.accent },
});
