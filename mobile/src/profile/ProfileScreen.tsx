import { useEffect, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Confirmed, Section } from './contracts';
import { hisKeys, profileSection } from './contracts';
import { fields } from './fields';
import { profileMessage } from './state';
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
const inputDateHint = 'YYYY-MM-DD';

export function ProfileScreen({ feature, state, role, home, openTopology, Action, Feedback }: {
  feature: ProfileFeature;
  state: ProfileState;
  role: string;
  home: () => void;
  openTopology?: (branchId?: string) => void;
  Action: ComponentType<{ label: string; onPress: () => void; secondary?: boolean; pending?: boolean; disabled?: boolean }>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const [step, setStep] = useState<Step>('profile');
  const inputs = useRef<Record<string, TextInput | null>>({});
  const extension = profileSection(role);
  const sections = extension ? ['person', extension] as const : ['person'] as const;

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      feature.closeHis();
      const target = previous[step];
      if (target) setStep(target);
      else home();
      return true;
    });
    return () => back.remove();
  }, [feature, home, step]);

  useEffect(() => () => feature.closeHis(), [feature]);
  useEffect(() => {
    const first = Object.keys(state.errors)[0];
    if (first) inputs.current[first]?.focus();
  }, [state.errors]);

  function goBack() {
    feature.closeHis();
    const target = previous[step];
    if (target) setStep(target);
    else home();
  }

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
              'Tải lúc ' + new Date(record.fetchedAt).toLocaleString('vi-VN')}</Feedback>
            {section === 'person' && <Text style={styles.value}>{'Mã người ' + record.personId}</Text>}
            {fields[section].map((field) => {
              const saved = record.fields[field.key];
              const value = state.draft?.edits[section]?.values[field.key] ?? saved ?? '';
              const editable = allowed.includes(field);
              const error = state.errors[field.key];
              return (
                <View key={field.key} style={styles.field}>
                  <Text style={styles.label}>{field.label}</Text>
                  {!editable && <Text style={styles.value}>{(saved && field.options?.[saved]) ?? (saved || 'Chưa nhập')}</Text>}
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
                    <TextInput ref={(input) => { inputs.current[field.key] = input; }}
                      accessibilityLabel={field.label} placeholder={field.day ? inputDateHint : undefined}
                      accessibilityHint={field.day ? 'Nhập năm, tháng, ngày' : undefined}
                      editable={!locked} keyboardType={field.phone ? 'phone-pad' : 'default'}
                      value={value} onChangeText={(text) => feature.setField(section, field.key, text)}
                      style={[styles.input, error && styles.invalid]} />
                  )}
                  {error && <Feedback error>{error}</Feedback>}
                  {editable && state.pending?.section === section &&
                    Object.hasOwn(state.pending.edit.values, field.key) && (
                    <Feedback>{'Giá trị xác nhận gần nhất · ' + ((saved && field.options?.[saved]) ?? (saved || 'Chưa nhập'))}</Feedback>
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
            <Action label={state.his ? 'Đóng HIS mô phỏng' : 'Xem HIS mô phỏng'} secondary
              pending={state.hisPending} onPress={() => state.his ? feature.closeHis() : void feature.openHis()} />
          )}
          {step === 'detail' && state.hisIssue && <Feedback error>{profileMessage(state.hisIssue)}</Feedback>}
          {step === 'detail' && state.his && feature.canOpenHis() && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.heading}>HIS mô phỏng</Text>
              {hisKeys.map((key) => (
                <Text key={key} style={styles.value}>{hisLabels[key] + ' · ' + (state.his?.[key] ?? 'Chưa nhập')}</Text>
              ))}
            </View>
          )}
        </>
      )}
      <Action label={step === 'profile' ? 'Về trang chủ' : 'Quay lại'} onPress={goBack} secondary />
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: '#102A25', fontSize: 32, fontWeight: '800' },
  heading: { color: '#102A25', fontSize: 20, fontWeight: '700' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: '#D5E5DD' },
  field: { gap: 4 },
  label: { color: '#102A25', fontSize: 16, fontWeight: '600' },
  value: { color: '#405D56', fontSize: 16 },
  input: { color: '#102A25', borderColor: '#B6CCC3', borderWidth: 1, borderRadius: 10, minHeight: 48,
    paddingHorizontal: 12, fontSize: 17 },
  invalid: { borderColor: '#A12430' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { borderColor: '#B6CCC3', borderWidth: 1, borderRadius: 10, minHeight: 48,
    justifyContent: 'center', paddingHorizontal: 12 },
  selected: { backgroundColor: '#D7ECE1', borderColor: '#075A47' },
});
