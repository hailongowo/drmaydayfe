import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useEffect, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { genders, occupations } from '../profile/fields';
import { profileMessage } from '../profile/state';
import type { ProfileState } from '../profile/state';
import { prefillIdentity } from './profile';
import {
  conditions, exposures, historyOptions, lesionDurationOptions, manifestationOptions, redFlags,
  repeatOptions, riskQuestionnaireVersion, riskQuestions,
} from './questions';
import { complete } from './repository';
import { canSubmitScreening, screeningMessage } from './state';
import type { TriageFlow } from './state';

type Action = ComponentType<{
  label: string; onPress: () => void; pending?: boolean; disabled?: boolean; secondary?: boolean;
}>;
type Feedback = ComponentType<{ children: ReactNode; error?: boolean }>;

function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <FocusedInput {...props} accessibilityLabel={label} autoComplete="off" autoCorrect={false} style={styles.input} />
    </View>
  );
}

function Choice({ label, checked, onPress, multi = false }: {
  label: string; checked: boolean; onPress: () => void; multi?: boolean;
}) {
  return (
    <Pressable accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked }} onPress={onPress}
      style={[styles.choice, checked && styles.checked]}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

function Choices<T extends string>({ label, options, selected, onChange }: {
  label: string; options: readonly T[]; selected?: T; onChange: (value: T) => void;
}) {
  return (
    <View style={styles.group} accessibilityRole="radiogroup">
      <Text style={styles.label}>{label}</Text>
      {options.map((option) => <Choice key={option} label={option} checked={option === selected}
        onPress={() => onChange(option)} />)}
    </View>
  );
}

function Warning({ flow, mock, emergencyNumber, Action, Feedback }: {
  flow: TriageFlow; mock: boolean; emergencyNumber?: string; Action: Action; Feedback: Feedback;
}) {
  const [simulated, setSimulated] = useState(false);
  const [dialFailed, setDialFailed] = useState(false);
  function confirmCall() {
    if (mock) {
      setSimulated(true);
    } else if (emergencyNumber) {
      flow.noteCall(emergencyNumber);
      setDialFailed(false);
      void Linking.openURL(`tel:${emergencyNumber}`).catch(() => setDialFailed(true));
    }
  }
  return (
    <View style={styles.warning}>
      <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.warningTitle}>
        {mock ? 'Cảnh báo đỏ · Mô phỏng' : 'Cảnh báo đỏ · Nguy cơ phản vệ'}
      </Text>
      {!mock && <Feedback>Hãy liên hệ cấp cứu ngay.</Feedback>}
      {(mock || emergencyNumber) && <Action
        label={mock ? 'Mô phỏng gọi cấp cứu' : `Gọi cấp cứu ${emergencyNumber}`}
        onPress={() => Alert.alert(
        mock ? 'Mô phỏng' : 'Gọi cấp cứu', 'Bạn có muốn gọi cấp cứu ngay bây giờ không?', [
          { text: 'Không', style: 'cancel' },
          { text: mock ? 'Có · Mô phỏng' : 'Mở trình quay số', onPress: confirmCall },
        ], { cancelable: true },
      )} />}
      {simulated && <Feedback>Đã xác nhận thao tác mô phỏng.</Feedback>}
      {dialFailed && <Feedback error>Không mở được trình quay số.</Feedback>}
    </View>
  );
}

const identityFields = [
  ['his', 'Mã bệnh nhân His của bạn là gì? (nếu đã từng khám tại viện)', 'default'],
  ['name', 'Họ và tên của bạn?', 'default'],
  ['year', 'Năm sinh của bạn?', 'number-pad'],
  ['phone', 'Số điện thoại liên hệ?', 'phone-pad'],
  ['size', 'Chiều cao và cân nặng của bạn?', 'default'],
] as const;

function ScreeningHistory({ flow, Action, Feedback }: { flow: TriageFlow; Action: Action; Feedback: Feedback }) {
  const [rows, setRows] = useState<Awaited<ReturnType<TriageFlow['history']>>>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [request] = useState(() => new AbortController());
  useEffect(() => () => request.abort(), [request]);
  async function load() {
    setPending(true);
    setFailed(false);
    try {
      setRows(await flow.history(request.signal));
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return <>
    <Action secondary label={rows ? 'Ẩn lịch sử' : 'Lịch sử sàng lọc của tôi'} pending={pending}
      disabled={pending} onPress={() => rows ? setRows(undefined) : void load()} />
    {failed && <Feedback error>Không tải được lịch sử sàng lọc.</Feedback>}
    {rows?.length === 0 && <Feedback>Chưa có kết quả.</Feedback>}
    {rows?.map(row => <Text key={row.id}>
      {formatVietnameseDateTime(row.date)} · {row.flagged ? 'Có báo động đỏ' : 'Không ghi nhận báo động đỏ'}
    </Text>)}
  </>;
}

export function TriageScreen({ flow, state, profile, online, emergencyNumber, canOpenHis, openHis, retryProfile, continueIntake, Action, Feedback }: {
  flow: TriageFlow;
  state: ReturnType<TriageFlow['getSnapshot']>;
  profile?: ProfileState;
  online: boolean;
  emergencyNumber?: string;
  canOpenHis: boolean;
  openHis: () => void;
  retryProfile: () => void;
  continueIntake?: () => void;
  Action: Action;
  Feedback: Feedback;
}) {
  const mock = flow.mode === 'mock';
  const [phone, setPhone] = useState<string>();
  useEffect(() => {
    if (mock || !online || emergencyNumber) return;
    const request = new AbortController();
    flow.emergencyPhone(request.signal)?.then(value => {
      if (!request.signal.aborted) setPhone(value);
    }).catch(() => undefined);
    return () => request.abort();
  }, [flow, mock, online, emergencyNumber]);
  let content: ReactNode;
  switch (state.step) {
    case 'flags':
    case 'warning': {
      const checkedNone = complete(state.flags) && !redFlags.some(([key]) => state.flags[key]);
      const { receipt } = state;
      content = (
        <>
          {state.step === 'warning' ? <Warning flow={flow} mock={mock} emergencyNumber={emergencyNumber ?? phone} Action={Action} Feedback={Feedback} /> : (
            <>
              <Text style={styles.heading}>Dấu hiệu báo động đỏ</Text>
              {redFlags.map(([key, label]) => <Choice key={key} label={label} checked={state.flags[key] === true}
                multi onPress={() => flow.selectFlag(key)} />)}
              <Choice label="Xác nhận không có dấu hiệu" checked={checkedNone} multi onPress={() => flow.confirmNone()} />
              {state.error && <Feedback error>{state.error}</Feedback>}
              <Action label="Tiếp tục" pending={!mock && receipt === 'pending'}
                disabled={!mock && receipt === 'pending'} onPress={() => flow.continueScreening()} />
              {online && flow.canReadHistory && <ScreeningHistory flow={flow} Action={Action} Feedback={Feedback} />}
            </>
          )}
          {mock && <Action label="Chạy fixture POST mô phỏng" secondary pending={receipt === 'pending'}
            disabled={!canSubmitScreening(receipt, flow.mode)} onPress={() => void flow.submitScreening()} />}
          {!mock && state.step === 'warning' && online && canSubmitScreening(receipt, flow.mode) &&
            <Action label="Lưu sàng lọc" secondary onPress={() => void flow.submitScreening()} />}
          {receipt === 'accepted' && <Feedback>Đã lưu sàng lọc.</Feedback>}
          {receipt === 'unknown' && <Feedback error>{mock ? 'Chưa xác nhận kết quả fixture. Cần đối soát trước khi gửi lại.'
            : 'Chưa xác nhận đã lưu sàng lọc. Có thể thử lại khi có kết nối.'}</Feedback>}
          {receipt && typeof receipt !== 'string' && <Feedback error>{screeningMessage(receipt, flow.mode)}</Feedback>}
        </>
      );
      break;
    }
    case 'identity': {
      const prefill = prefillIdentity(profile?.person, profile?.details, profile?.his);
      const values = { ...prefill, ...state.identity };
      const pending = profile?.restoring || Boolean(profile?.reading);
      const issue = profile?.reads.person ?? profile?.reads.patient;
      const dates = [profile?.person?.fetchedAt, profile?.details?.fetchedAt].filter((date) => date !== undefined);
      content = (
        <>
          <Text style={styles.heading}>Bước 1 · Định danh</Text>
          {pending && <ActivityIndicator accessibilityLabel="Đang tải hồ sơ" />}
          {dates.length > 0 && <Feedback>{`Hồ sơ tải lúc ${formatVietnameseDateTime(Math.min(...dates))}`}</Feedback>}
          {!pending && !profile?.person && <Feedback>Chưa có hồ sơ để điền trước.</Feedback>}
          {issue && <Feedback error>{profileMessage(issue)}</Feedback>}
          {issue && online && <Action label="Tải lại hồ sơ" secondary onPress={retryProfile} />}
          {canOpenHis && <Action label={mock ? 'Đọc HIS mô phỏng' : 'Xem hồ sơ HIS đã lưu'} secondary pending={profile?.hisPending} onPress={openHis} />}
          {profile?.hisIssue && <Feedback error>{profileMessage(profile.hisIssue)}</Feedback>}
          {profile?.his && <Feedback>{mock ? 'Nguồn HIS mô phỏng' : 'Hồ sơ HIS đã lưu'} · {formatVietnameseDateTime(profile.his.fetchedAt)}</Feedback>}
          {identityFields.map(([key, label, keyboardType]) => <Field key={key} label={label} keyboardType={keyboardType}
            value={values[key] ?? ''} onChangeText={(value) => flow.editIdentity(key, value)} />)}
          <Choices label="Giới tính của bạn?" options={Object.values(genders)}
            selected={genders[values.gender as keyof typeof genders] ?? values.gender}
            onChange={(value) => flow.editIdentity('gender', value === 'Nữ' ? 'Nu' : value)} />
          <Choices label="Nghề nghiệp của bạn là gì?" options={Object.values(occupations)}
            selected={occupations[values.occupation as keyof typeof occupations]}
            onChange={(value) => {
              const code = Object.keys(occupations).find((key) => occupations[key as keyof typeof occupations] === value);
              if (code) flow.editIdentity('occupation', code);
            }} />
          <Action label="Tiếp tục" onPress={() => flow.continueIdentity(prefill)} />
        </>
      );
      break;
    }
    case 'duration':
      content = (
        <>
          <Text style={styles.heading}>Bước 2 · Biểu hiện và thời gian</Text>
          <Choices label="Bạn bị nổi các sẩn đỏ ngứa (mày đay), hay sưng nề da/niêm mạc không ngứa (phù mạch), hay cả hai?"
            options={manifestationOptions} selected={state.duration.manifestation}
            onChange={(manifestation) => flow.editDuration({ manifestation })} />
          <Field label="Thời gian từ khi khởi phát bệnh (tuần)" keyboardType="decimal-pad"
            value={state.duration.weeks ?? ''} onChangeText={(weeks) => flow.editDuration({ weeks })} />
          {state.duration.manifestation && state.duration.manifestation !== 'Phù mạch' && <Choices
            label="Mỗi nốt sẩn phù đơn lẻ thường biến mất trong bao lâu? (Dưới 1 giờ / 1-24 giờ / Trên 24 giờ)"
            options={lesionDurationOptions} selected={state.duration.lesionDuration}
            onChange={(lesionDuration) => flow.editDuration({ lesionDuration })} />}
          <Feedback>Bạn có thể chụp hoặc tải ảnh khi khai hồ sơ sau bước sàng lọc.</Feedback>
          {state.error && <Feedback error>{state.error}</Feedback>}
          <Action label="Tiếp tục" onPress={() => flow.continueDuration()} />
        </>
      );
      break;
    case 'risk':
      content = (
        <>
          <Text style={styles.heading}>Bước 3 · Yếu tố nguy cơ</Text>
          {mock && <Feedback>{riskQuestionnaireVersion} · Chờ duyệt lâm sàng</Feedback>}
          {exposures.map(([key, label]) => <Field key={key} label={label} multiline value={state.risk[key] ?? ''}
            onChangeText={(value) => flow.editRisk({ [key]: value })} />)}
          <Choices label={riskQuestions.repeat} options={repeatOptions} selected={state.risk.repeat}
            onChange={(repeat) => flow.editRisk({ repeat })} />
          <Choices label={riskQuestions.history} options={historyOptions} selected={state.risk.history}
            onChange={(history) => flow.selectHistory(history)} />
          {state.risk.history && state.risk.history !== 'Không' && <Field label="Tác nhân"
            value={state.risk.historyDetail ?? ''} onChangeText={(historyDetail) => flow.editRisk({ historyDetail })} />}
          <Text style={styles.label}>{riskQuestions.conditions}</Text>
          {conditions.map((condition) => <Choice key={condition} label={condition}
            checked={state.risk.conditions?.includes(condition) ?? false} multi onPress={() => flow.toggleCondition(condition)} />)}
          {state.error && <Feedback error>{state.error}</Feedback>}
          <Action label="Xem điểm bàn giao" onPress={() => flow.finish()} />
        </>
      );
      break;
    case 'handoff':
      content = (
        <>
          <Text accessibilityRole="header" style={styles.heading}>
            {state.branch === 'A' ? 'Điểm bàn giao nhánh A · cấp' : 'Điểm bàn giao nhánh B · mạn'}
          </Text>
          {continueIntake && (
            <Action
              label={`Tiếp tục khai hồ sơ nhánh ${state.branch}`}
              onPress={continueIntake}
            />
          )}
        </>
      );
      break;
    case 'result':
      content = <>
        <Feedback>{state.linked ? 'Đã liên kết kết quả với hồ sơ của bạn.' :
          state.saved ? 'Đã lưu sàng lọc ẩn danh.' : 'Chưa lưu kết quả. Hãy sàng lọc lại khi có mạng.'}</Feedback>
        {state.failed && <Feedback error>Chưa thể liên kết kết quả. Hãy thử lại.</Feedback>}
        {state.saved && !state.linked && <Action label="Liên kết với hồ sơ của tôi"
          disabled={!online || state.linking} onPress={() => void flow.attach()} />}
      </>;
      break;
    case 'denied':
      content = <Feedback error>Bạn không có quyền truy cập phần này.</Feedback>;
      break;
    default:
      return null;
  }

  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.heading}>Sàng lọc</Text>
      {!online && <Feedback>Bạn đang ngoại tuyến.</Feedback>}
      {content}
      <Action label={state.step === 'handoff' ? 'Kết thúc' : 'Thoát sàng lọc'} secondary onPress={flow.close} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  heading: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  label: { color: colors.ink, fontSize: 16 },
  input: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 8,
    color: colors.ink, fontSize: 16, padding: 12, minHeight: 48 },
  choice: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 8,
    padding: 12, minHeight: 48, justifyContent: 'center' },
  checked: { backgroundColor: '#D7EDE3', borderColor: colors.accent },
  warning: { backgroundColor: '#FBE8E8', borderColor: colors.error, borderWidth: 1, borderRadius: 8, gap: 10, padding: 12 },
  warningTitle: { color: colors.error, fontSize: 22, fontWeight: '700' },
});
