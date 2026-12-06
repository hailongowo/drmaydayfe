import { formatVietnameseDate, formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { messages } from '../auth/issues';
import type { NotificationFeature, NotificationState } from './state.ts';

type Props = {
  feature: NotificationFeature;
  state: NotificationState;
  Action: (props: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) => ReactNode;
  Feedback: (props: { children: ReactNode; error?: boolean }) => ReactNode;
};

function Status({ feature, state, Action, Feedback }: Props) {
  const { inbox, issue, online, pending, loading, uncertain } = state;
  const message = issue === 'device' ? 'Chưa đăng ký được thiết bị nhận tin.'
    : issue === 'validation' ? 'Dữ liệu thông báo không hợp lệ.'
    : issue === 'unconfirmed' ? 'Tra cứu chưa xác nhận thay đổi. Bạn có thể thao tác lại.'
      : issue && messages[issue];
  return <>
    {loading && <Feedback>Đang mở dữ liệu đã lưu…</Feedback>}
    {pending && <Feedback>Đang xử lý…</Feedback>}
    {!online && <Feedback>{inbox ? 'Đang xem bản đã lưu.' : 'Chưa có dữ liệu trên thiết bị.'}</Feedback>}
    {message && <Feedback error>{message}</Feedback>}
    {uncertain && <Feedback>Chưa xác nhận thay đổi. Kiểm tra lại khi có kết nối.</Feedback>}
    {(issue || uncertain) && online && <Action label={uncertain ? 'Đối soát lại' : 'Thử lại'} secondary
      disabled={pending || loading} onPress={() => void feature.refresh()} />}
  </>;
}

export function InboxScreen(props: Props & {
  settings: () => void;
  openEncounter?: (examId: string) => void;
  openLabResult?: (examId: string) => void;
  openPrescription?: (examId: string) => void;
}) {
  const { feature, state, Action, Feedback, settings, openEncounter, openLabResult, openPrescription } = props;
  const { inbox, loading, online, pending, uncertain, opened, destination } = state;
  useScreenPanel({ id: opened ? `notice/${opened.id}` : 'inbox', detail: Boolean(opened), busy: pending,
    back: opened ? () => feature.closeNotice() : undefined });
  const disabled = pending || loading;
  return <>
    <Text accessibilityRole="header" style={styles.heading}>Thông báo</Text>
    <Status {...props} />
    {inbox && <Feedback>{`Tải lúc ${formatVietnameseDateTime(inbox.fetchedAt)}`}</Feedback>}
    {!opened && inbox?.done && inbox.rows.length === 0 && <Feedback>Chưa có dữ liệu.</Feedback>}
    {opened && <View style={styles.card}>
      <Text style={styles.title}>{opened.title}</Text>
      <Feedback>{opened.body}</Feedback>
      {destination === 'encounter' && openEncounter && (
        <Action label="Mở chi tiết phiên khám" disabled={disabled} onPress={() => openEncounter(opened.reference_id)} />
      )}
      {destination === 'encounter' && !openEncounter && (
        <Feedback>Chi tiết lịch hẹn hiện chưa khả dụng.</Feedback>
      )}
      {destination === 'lab-result' && openLabResult && (
        <Action label="Xem kết quả xét nghiệm" disabled={disabled} onPress={() => openLabResult(opened.reference_id)} />
      )}
      {destination === 'lab-result' && !openLabResult && (
        <Feedback>Chức năng kết quả xét nghiệm hiện đang tắt.</Feedback>
      )}
      {destination === 'prescription' && openPrescription && (
        <Action label="Xem đơn thuốc" disabled={disabled} onPress={() => openPrescription(opened.reference_id)} />
      )}
      {destination === 'prescription' && !openPrescription && (
        <Feedback>Chức năng đơn thuốc hiện đang tắt.</Feedback>
      )}
      {destination === 'unavailable' && <Feedback>Chi tiết thông báo hiện chưa khả dụng.</Feedback>}
      {destination === 'unverified' && <Feedback>Chưa xác minh được quyền mở nội dung liên quan.</Feedback>}
    </View>}
    {!opened && inbox?.rows.map((row) => (
      <View style={styles.card} key={row.id}>
        <Text style={styles.title}>{row.title}</Text>
        <Feedback>{row.is_read ? 'Đã đọc' : 'Chưa đọc'} · {formatVietnameseDate(row.created_at)}</Feedback>
        <Action label="Mở tin" disabled={disabled} onPress={() => void feature.openNotice(row.id)} />
        <Action label="Xóa tin" secondary disabled={!online || disabled || uncertain}
          onPress={() => void feature.delete(row.id)} />
      </View>
    ))}
    {!opened && online && inbox && !inbox.done && <Action label="Tải thêm" secondary disabled={disabled}
      onPress={() => void feature.more()} />}
    {!opened && online && !state.issue && !uncertain && <Action label="Làm mới" secondary disabled={disabled}
      onPress={() => void feature.refresh()} />}
    {!opened && <Action label="Cài đặt thông báo" secondary onPress={settings} />}
  </>;
}

export function PreferencesScreen(props: Props & { mock: boolean; simulate: () => void }) {
  const { feature, state, Action, Feedback, mock, simulate } = props;
  const { online, pending, uncertain, loading, permission, binding, preferences } = state;
  useScreenPanel({ busy: pending });
  const busy = pending || loading;
  const blocked = busy || uncertain || !online;
  const permissionText = { undecided: 'Chưa chọn', granted: 'Đã cấp', denied: 'Đã từ chối' };
  return <>
    <Text accessibilityRole="header" style={styles.heading}>Cài đặt thông báo</Text>
    <Status {...props} />
    {preferences && <View style={styles.card}>
      <Action label={preferences.push_enabled ? 'Tắt nhận thông báo' : 'Bật nhận thông báo'} disabled={blocked}
        onPress={() => void feature.savePreferences({ ...preferences, push_enabled: !preferences.push_enabled })} />
      <Action label={preferences.sound_enabled ? 'Tắt âm thanh' : 'Bật âm thanh'} disabled={blocked}
        onPress={() => void feature.savePreferences({ ...preferences, sound_enabled: !preferences.sound_enabled })} />
    </View>}
    <View style={styles.card}>
      <Text style={styles.title}>{mock ? 'Quyền và thiết bị mô phỏng' : 'Quyền thông báo và thiết bị'}</Text>
      <Feedback>{permissionText[permission]} · {binding ? 'Đã liên kết thiết bị' : 'Chưa liên kết thiết bị'}</Feedback>
      {permission !== 'granted' && <Action label={mock ? 'Cấp quyền mô phỏng' : 'Cho phép thông báo'} disabled={busy}
        onPress={() => void (mock ? feature.setPermission('granted') : feature.requestNativePermission())} />}
      {mock && permission !== 'denied' && <Action label="Từ chối quyền mô phỏng" secondary disabled={busy}
        onPress={() => void feature.setPermission('denied')} />}
      {permission === 'granted' && preferences?.push_enabled && <>
        <Action label={binding ? (mock ? 'Xoay token mô phỏng' : 'Cập nhật liên kết') : 'Liên kết thiết bị'} disabled={blocked}
          onPress={() => void feature.register(Boolean(binding))} />
        {mock && binding && <Action label="Giả lập tin đến" secondary disabled={blocked || !state.inbox?.rows.length}
          onPress={simulate} />}
      </>}
      {binding && <Action label="Gỡ liên kết thiết bị" secondary disabled={blocked}
        onPress={() => void feature.removeBinding()} />}
    </View>
  </>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 26, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, gap: 10 },
});
