import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { useScreenPanel } from '../ui/screenNavigation';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import type { Draft } from './cache';
import { canWrite, groups, scales } from './contracts';
import type { Issue, Kind, PromsField } from './contracts';
import type { ActivityFeature } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean; pending?: boolean };
const messages: Record<Issue, string> = {
  validation: 'Điểm nằm ngoài khoảng cho phép.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền truy cập phiên khám này.',
  missing: 'Không tìm thấy phiên khám hoặc dữ liệu yêu cầu.',
  data: 'Không đọc được dữ liệu.',
  offline: 'Chưa có dữ liệu trên thiết bị hoặc kết nối bị gián đoạn.',
  server: 'Dịch vụ đang gặp lỗi. Vui lòng thử lại.',
  unsupported: 'Hoạt động bệnh và PROMs chưa khả dụng.',
  scope: 'Phiên đăng nhập đã thay đổi.',
};

const proms: readonly (readonly [PromsField, string])[] = [
  ['uct_diem', 'UCT /16 · CSU và CIndU'],
  ['aect_diem', 'AECT /16 · Khi có phù mạch'],
  ['dlqi_diem', 'DLQI /30 · CSU và CIndU'],
  ['cu_q2ol_diem', 'CU-Q2oL · CSU và CIndU'],
];
const display = (value: number | string | null | undefined) => value == null ? '—' : String(value);

export function ActivityPromsScreen({ feature, Action, Feedback }: {
  feature: ActivityFeature;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ error?: boolean; children: ReactNode }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const { entry, reference } = state;
  const activity = entry?.results.activity;
  const assessment = activity?.value && 'assessor' in activity.value ? activity.value : undefined;
  const promsResult = entry?.results.proms;
  const confirmedProms = promsResult?.value && !('assessor' in promsResult.value) ? promsResult.value : undefined;
  const writer = canWrite(state.role);
  const editDisabled = Boolean(state.busy);
  useScreenPanel({ busy: editDisabled });
  const saveDisabled = !state.online || state.loading || editDisabled;
  const field = (kind: Kind, key: Exclude<keyof Draft, 'du_du_lieu_7_ngay'>, label: string, confirmed?: string | number | null, accessibilityLabel = label) => {
    const editing = writer && Boolean(entry?.results[kind]);
    const draft = editing ? entry?.drafts[kind]?.value[key] : undefined;
    return <View key={key} style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text>{`Đã xác nhận: ${display(confirmed)}`}</Text>
      {editing && <FocusedInput
        accessibilityLabel={accessibilityLabel}
        editable={!editDisabled && !entry?.pending[kind]}
        value={draft ?? (confirmed == null ? '' : String(confirmed))}
        onChangeText={(text) => feature.edit(kind, { [key]: text })}
        keyboardType={key === 'ghi_chu' ? 'default' : key === 'cu_q2ol_diem' ? 'decimal-pad' : 'number-pad'}
        multiline={key === 'ghi_chu'}
        style={styles.input}
      />}
    </View>;
  };
  const status = (kind: Kind) => {
    const result = entry?.results[kind];
    const issue = state.issues[kind];
    return <>
      {issue && <Feedback error>{messages[issue]}</Feedback>}
      {result?.value === null && <Feedback>Chưa có dữ liệu.</Feedback>}
      {result && <Text style={styles.label}>{`Tải lúc ${formatVietnameseDateTime(result.at)}`}</Text>}
      {entry?.drafts[kind] && <Feedback>Nháp trên máy</Feedback>}
      {entry?.pending[kind] && <Feedback>Chưa xác nhận. Tải lại để đối soát.</Feedback>}
      {writer && result && <Action label={kind === 'activity' ? 'Lưu đánh giá' : 'Lưu điểm PROMs'}
        onPress={() => void feature.submit(kind)}
        disabled={saveDisabled || !entry?.drafts[kind] || Boolean(entry?.pending[kind])}
        pending={state.busy === kind} />}
    </>;
  };
  const complete = entry?.drafts.activity?.value.du_du_lieu_7_ngay ?? assessment?.complete;

  return <>
    <Text accessibilityRole="header" style={styles.title}>Hoạt động bệnh và PROMs</Text>
    {state.target && <Text>{`Hồ sơ #${state.target.recordId} · Phiên #${state.target.examId}`}</Text>}
    <View style={styles.actions}>
      <Action label="Tải lại" onPress={() => void feature.refresh(true)} disabled={saveDisabled} secondary />
    </View>
    {state.loading && <ActivityIndicator accessibilityLabel="Đang tải kết quả" />}
    {!state.online && <Feedback>{entry ? 'Đang xem bản đã lưu.' : 'Đang ngoại tuyến.'}</Feedback>}
    {state.issue && <Feedback error>{messages[state.issue]}</Feedback>}
    {state.history.length > 1 && <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Lịch sử lần khám</Text>
      {state.history.map((item) => <Action key={item.examId} label={`Phiên #${item.examId} · ${formatVietnameseDateTime(item.date)}`}
        disabled={item.examId === state.target?.examId || Boolean(state.busy)} secondary
        onPress={() => state.target && void feature.open({ recordId: state.target.recordId, examId: item.examId })} />)}
    </View>}
    {state.role === 'bac_si' && entry && <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Nhật ký người bệnh tự khai</Text>
      {state.cycles.map((cycle) => <Action key={cycle.id} label={`${formatVietnameseDateTime(cycle.start)} → ${formatVietnameseDateTime(cycle.end)}`}
        onPress={() => void feature.selectCycle(cycle.id)} disabled={!state.online || state.cycleId === cycle.id} secondary />)}
      {state.referenceIssue && <Feedback error>{messages[state.referenceIssue]}</Feedback>}
      {reference && <>
        <Text>{`${reference.validDays}/7 ngày hợp lệ${reference.total === null ? ' · Chưa đủ bảy ngày' : ''}`}</Text>
        {reference.days.map(({ date, log, valid }) => {
          const group = groups.find(([key]) => log?.medicine?.trim().toLowerCase() === key);
          return <Text key={date}>{`${formatVietnameseDateTime(date)}: ${log
            ? `${valid ? 'Đã ghi' : 'Ngày không hợp lệ'} · ${log.total} điểm · ${group?.[1] ?? log.medicine ?? 'Chưa rõ dùng thuốc'}`
            : 'Chưa ghi'}`}</Text>;
        })}
        {reference.total !== null && <>
          <Text>{`Tổng tham chiếu · UAS7 ${reference.total}/42 · HSS7 ${reference.hss}/21 · ISS7 ${reference.iss}/21`}</Text>
          <Text>{reference.group?.[1] ?? 'Cần xác nhận nhóm dùng thuốc.'}</Text>
        </>}
      </>}
      {!state.loading && state.cycles.length === 0 && <Feedback>Chưa có chu kỳ tham chiếu.</Feedback>}
    </View>}
    {entry && <>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>Đánh giá hoạt động bệnh đã xác nhận</Text>
        {assessment && <>
          <Text>{`Người đánh giá: ${display(assessment.assessor)} · ${formatVietnameseDateTime(assessment.at)}`}</Text>
          <Text>{`Dữ liệu bảy ngày: ${assessment.complete == null ? 'Chưa xác định' : assessment.complete ? 'Đủ' : 'Thiếu'}`}</Text>
        </>}
        {writer && activity && <Action label={complete === true ? 'Đủ bảy ngày' : complete === false ? 'Thiếu ngày' : 'Xác nhận đủ bảy ngày'}
          disabled={editDisabled || Boolean(entry.pending.activity)} secondary
          onPress={() => feature.edit('activity', { du_du_lieu_7_ngay: complete !== true })} />}
        {(writer ? activity : assessment) && groups.map(([group, label]) => <View key={group} style={styles.group}>
          <Text style={styles.heading}>{label}</Text>
          {scales.map(([scale, name, max]) => {
            const key = `${scale}_${group}` as const;
            const title = `${name} /${max}`;
            return field('activity', key, title, assessment?.scores[key], label + ' · ' + title);
          })}
        </View>)}
        {(writer ? activity : assessment) && field('activity', 'ghi_chu', 'Ghi chú đánh giá', assessment?.notes)}
        {status('activity')}
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>Điểm PROMs đã xác nhận</Text>
        {(writer ? promsResult : confirmedProms) && <>
          {proms.map(([key, label]) => field('proms', key, label, confirmedProms?.scores[key]))}
          <Text>{`ACT (legacy) /16: ${display(confirmedProms?.scores.act_diem_legacy)}`}</Text>
        </>}
        {status('proms')}
      </View>
    </>}
  </>;
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700' },
  heading: { fontSize: 17, fontWeight: '700' },
  section: { gap: 8, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#8596a3' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  group: { gap: 6, paddingTop: 6 },
  field: { gap: 3, paddingVertical: 3 },
  label: { color: '#40536a' },
  input: { borderWidth: 1, borderColor: '#8596a3', borderRadius: 8, minHeight: 48, paddingHorizontal: 10, color: '#172638' },
});
