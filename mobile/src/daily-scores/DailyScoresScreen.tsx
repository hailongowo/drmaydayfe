import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { useScreenPanel } from '../ui/screenNavigation';
import { useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { draftKey } from './cache';
import { timeline, validationMessage } from './contracts';
import type { Issue } from './contracts';
import type { DailyScoresFeature } from './state';

const messages: Record<Issue, string> = {
  validation: validationMessage,
  forbidden: 'Bạn không có quyền xem hoặc thay đổi nhật ký này.',
  expired: 'Phiên đã hết hạn.',
  missing: 'Không tìm thấy hồ sơ hoặc chu kỳ.',
  data: 'Không đọc được dữ liệu nhật ký.',
  offline: 'Mất kết nối. Hãy thử lại khi có mạng.',
  server: 'Dịch vụ chưa phản hồi. Hãy thử lại.',
  scope: 'Phiên hoặc màn hình đã thay đổi.',
  unsupported: 'Nhật ký điểm chưa khả dụng.',
  conflict: 'Dữ liệu đã thay đổi. Hãy tải lại.',
};
const statusText = { DANG_THEO_DOI: 'Đang theo dõi', HOAN_THANH: 'Hoàn thành', HUY: 'Đã hủy' };
const hss = ['Không có', 'Ít hơn 20 sẩn', '20–50 sẩn', 'Hơn 50 sẩn hoặc hợp thành mảng lớn'];
const iss = ['Không ngứa', 'Ngứa nhẹ', 'Ngứa khó chịu, không ảnh hưởng sinh hoạt hay giấc ngủ', 'Ngứa dữ dội, ảnh hưởng lớn'];

type Props = {
  feature: DailyScoresFeature;
  Action: ComponentType<{ label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
};

export function DailyScoresScreen({ feature, Action, Feedback }: Props) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  useScreenPanel({ busy: Boolean(state.writing) });
  const { confirmed, draft, today, loading, writing, uncertain } = state;
  const detail = confirmed?.detail;
  const eligibility = confirmed?.eligibility;
  const week = detail && timeline(detail);
  const blocked = !state.online || loading || writing || uncertain;
  const scoredToday = confirmed?.history.some((log) => log.cycleId === eligibility?.cycleId && log.date === today);
  const mayEdit = Boolean(eligibility?.eligible && eligibility.cycleId && !eligibility.scored && !scoredToday);
  const mayFinish = Boolean(detail && today && (today > detail.end || week?.validDays === 7));
  const mayManage = eligibility && detail?.status === 'DANG_THEO_DOI';

  return (
    <View style={styles.stack}>
      <Text accessibilityRole="header" style={styles.title}>Nhật ký điểm</Text>
      {today && <Text>{`Hôm nay · ${today}`}</Text>}
      {(loading || writing) && <ActivityIndicator accessibilityLabel={writing ? 'Đang lưu' : 'Đang tải'} />}
      {confirmed && state.cached && <Feedback>Đang xem bản đã lưu.</Feedback>}
      {confirmed && <Text>{`Tải lúc ${formatVietnameseDateTime(confirmed.at)}`}</Text>}
      {state.issue && <Feedback error>{state.code === '5004' ? 'Bạn chưa có hồ sơ mạn đang theo dõi.'
        : state.code === '5006' ? 'Đã có chu kỳ hoạt động trùng ngày.'
        : state.code === '5007' ? 'Chu kỳ chưa thể chuyển sang trạng thái đã chọn.'
        : messages[state.issue]}</Feedback>}
      {state.message && !state.issue && <Feedback>{state.message}</Feedback>}
      {uncertain && <Feedback>Chưa xác nhận lần gửi. Tải lại để kiểm tra trạng thái.</Feedback>}
      {state.online && <Action label="Tải lại" disabled={loading || writing} secondary onPress={() => void feature.refresh()} />}
      {!state.online && !confirmed && <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>}
      {confirmed && (
        <>
          {eligibility && !eligibility.eligible && <Feedback>Bạn chưa có hồ sơ mạn đang theo dõi.</Feedback>}
          {eligibility?.eligible && !eligibility.cycleId && <Action label="Bắt đầu chu kỳ 7 ngày"
            disabled={blocked} onPress={() => void feature.startCycle()} />}
          <Text accessibilityRole="header" style={styles.section}>Chu kỳ</Text>
          {confirmed.cycles.length === 0 && <Feedback>Chưa có dữ liệu.</Feedback>}
          {confirmed.cycles.map((cycle) => (
            <Action key={cycle.id}
              label={`${formatVietnameseDateTime(cycle.start)} → ${formatVietnameseDateTime(cycle.end)} · ${statusText[cycle.status]} · ${cycle.validDays}/7`}
              secondary={cycle.id !== detail?.id} disabled={!state.online || loading || writing}
              onPress={() => void feature.selectCycle(cycle.id)} />
          ))}
          {week && (
            <View style={styles.stack}>
              <Text>{week.total === null ? `${week.validDays}/7 ngày hợp lệ` : `UAS7 · ${week.total}/42`}</Text>
              {week.days.map(({ date, log, valid }) => (
                <Text key={date}>{`${formatVietnameseDateTime(date)} · ${log ? `Đã ghi · ${log.total} điểm${valid ? '' : ' · Không tính vào UAS7'}` : 'Chưa ghi'}`}</Text>
              ))}
            </View>
          )}
          {mayManage && detail && <>
            {mayFinish && <Action label="Hoàn thành chu kỳ" secondary disabled={blocked}
              onPress={() => void feature.changeStatus(detail.id, 'HOAN_THANH')} />}
            <Action label="Hủy chu kỳ" secondary disabled={blocked} onPress={() => void feature.changeStatus(detail.id, 'HUY')} />
          </>}
          {eligibility?.scored && confirmed.history.some(row => row.id === eligibility.scoreId &&
            row.cycleId === eligibility.cycleId && row.recordId === eligibility.recordId && row.date === today) &&
            <Action label="Sửa điểm UAS hôm nay" disabled={blocked} onPress={() => void feature.beginToday(true)} />}
          {mayEdit && <Action label="Ghi UAS hôm nay" disabled={loading || writing || uncertain} onPress={() => void feature.beginToday()} />}
          {state.drafts.filter((item) => !draft || draftKey(item) !== draftKey(draft)).map((item) => (
            <Action key={draftKey(item)} label={`Mở nháp · ${formatVietnameseDateTime(item.date)}`} secondary disabled={writing || loading}
              onPress={() => feature.selectDraft(item)} />
          ))}
          {draft && <>
            <Text accessibilityRole="header" style={styles.section}>{`Nháp trên máy · ${formatVietnameseDateTime(draft.date)}`}</Text>
            <Text>{`Hồ sơ #${draft.recordId} · Chu kỳ #${draft.cycleId}`}</Text>
            <Text>Số lượng sẩn phù (HSS)</Text>
            {hss.map((label, value) => <Action key={value} label={`${value} · ${label}`} secondary={draft.hss !== value}
              disabled={writing || loading || uncertain} onPress={() => void feature.answer('hss', value)} />)}
            <Text>Mức độ ngứa (ISS)</Text>
            {iss.map((label, value) => <Action key={value} label={`${value} · ${label}`} secondary={draft.iss !== value}
              disabled={writing || loading || uncertain} onPress={() => void feature.answer('iss', value)} />)}
            <Action label={`Gửi điểm ngày ${formatVietnameseDateTime(draft.date)}`} disabled={blocked}
              onPress={() => void feature.submit()} />
            <Action label="Bỏ nháp" secondary disabled={writing || loading || uncertain} onPress={() => void feature.discardDraft()} />
          </>}
          <Text accessibilityRole="header" style={styles.section}>Lịch sử UAS · Người bệnh tự khai</Text>
          {confirmed.history.length === 0 && <Feedback>Chưa có dữ liệu.</Feedback>}
          {confirmed.history.map((log) => <Text key={log.id}>
            {`${formatVietnameseDateTime(log.date)} · Chu kỳ #${log.cycleId} · ${log.total} điểm (HSS ${log.hss}, ISS ${log.iss})`}
          </Text>)}
          {feature.source === 'mock' && <>
            <Text accessibilityRole="header" style={styles.section}>Lịch sử AAS</Text>
            <Feedback>Bảng câu hỏi AAS đang chờ duyệt chuyên môn.</Feedback>
            {confirmed.aas.length === 0 && <Feedback>Chưa có dữ liệu.</Feedback>}
            {confirmed.aas.map((row) => <Text key={row.id}>{`${formatVietnameseDateTime(row.date)} · ${row.episode ? 'Có đợt' : 'Không có đợt'} · ${row.total} điểm ngày`}</Text>)}
          </>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  title: { fontSize: 25, fontWeight: '700' },
  section: { fontSize: 18, fontWeight: '600', marginTop: 12 },
});
