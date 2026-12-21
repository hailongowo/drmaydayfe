import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ScoreSlider } from '@/shared/forms/ScoreSlider';
import { calendarDay } from '@/shared/forms/values';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  decodeScoreLog,
  decodeUpdatedScore,
  HSS_OPTIONS,
  ISS_OPTIONS,
  parseScoreChoice,
} from '../diary';

type Props = {
  client: ReturnType<typeof createClient>;
  mode: 'create' | 'edit';
  recordId: string;
  scoreId?: string;
  initialHss?: number;
  initialIss?: number;
  openedDay: string;
  onBack: () => void;
  onSaved: (message: string) => void;
  onRequireRecheck: () => void;
};

export function DailyEntryScreen({
  client,
  mode,
  recordId,
  scoreId,
  initialHss,
  initialIss,
  openedDay,
  onBack,
  onSaved,
  onRequireRecheck,
}: Props) {
  const [hss, setHss] = useState<string>(mode === 'edit' && initialHss !== undefined ? String(initialHss) : '');
  const [iss, setIss] = useState<string>(mode === 'edit' && initialIss !== undefined ? String(initialIss) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dayChanged, setDayChanged] = useState(false);

  const locked = useRef(false);
  const live = useRef(false);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active' && calendarDay(new Date()) !== openedDay) {
        setDayChanged(true);
        setError('Đã chuyển sang ngày mới. Vui lòng quay lại Nhật ký để kiểm tra lại điều kiện hôm nay.');
      }
    });
    return () => sub.remove();
  }, [openedDay]);

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) onBack();
      return true;
    });
    return () => listener.remove();
  }, [saving, onBack]);

  const hssNum = parseScoreChoice(hss);
  const issNum = parseScoreChoice(iss);
  const ready = hssNum !== undefined && issNum !== undefined && !dayChanged && !offline;

  async function save() {
    if (locked.current || saving || !ready) return;
    if (calendarDay(new Date()) !== openedDay) {
      setDayChanged(true);
      setError('Đã chuyển sang ngày mới. Vui lòng quay lại Nhật ký để kiểm tra lại.');
      return;
    }

    locked.current = true;
    setSaving(true);
    setError('');

    try {
      if (mode === 'create') {
        const created = await client.write(
          'A85',
          {
            body: {
              record_id: Number(recordId),
              hss_score: hssNum,
              iss_score: issNum,
            },
          },
          decodeScoreLog,
        );
        if (!live.current) return;
        client.invalidate('A87');
        client.invalidate('A86');
        client.invalidate('A88');
        onSaved(`Đã ghi điểm hôm nay (Tổng: ${created.totalScore}).`);
      } else {
        if (!scoreId || !/^\d+$/.test(scoreId)) {
          throw new RequestError('malformed');
        }
        const updated = await client.write(
          'A91',
          {
            path: { uas7_score_id: scoreId },
            body: {
              hss_score: hssNum,
              iss_score: issNum,
            },
          },
          decodeUpdatedScore,
        );
        if (!live.current) return;
        client.invalidate('A87');
        client.invalidate('A86');
        client.invalidate('A88');
        onSaved(`Đã cập nhật điểm hôm nay (Tổng: ${updated.dailyUasScore}).`);
      }
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.code === '1005' || err.status === 409)) {
        setError('Hôm nay đã có bản ghi điểm. Vui lòng quay lại Nhật ký để tải lại.');
        onRequireRecheck();
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setError('Không thể xác nhận lưu điểm do lỗi kết nối. Hãy kiểm tra lại trên Nhật ký trước khi gửi lại.');
      } else if (err instanceof RequestError && err.status === 403) {
        setError('Bạn không có quyền ghi hoặc sửa điểm cho hồ sơ này.');
      } else {
        setError('Không thể lưu điểm lúc này. Vui lòng kiểm tra lại.');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  const disabledReason = dayChanged
    ? 'Ngày đã thay đổi, cần tải lại Nhật ký.'
    : offline
      ? 'Kết nối mạng để lưu điểm.'
      : hssNum === undefined || issNum === undefined
        ? 'Chọn đủ cả hai nhóm điểm HSS và ISS.'
        : undefined;

  return (
    <ScreenFrame
      title={mode === 'create' ? 'Ghi điểm hôm nay' : 'Sửa điểm hôm nay'}
      overlay="calm"
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={saving ? undefined : onBack}
      footer={
        <ActionButton
          icon="save"
          label={mode === 'create' ? 'Lưu điểm hôm nay' : 'Cập nhật điểm'}
          busyLabel="Đang lưu…"
          busy={saving}
          disabled={!ready}
          disabledReason={disabledReason}
          onPress={() => { void save(); }}
        />
      }
    >
      {dayChanged && (
        <StatusPanel
          state="error"
          message="Ngày hiện tại đã thay đổi so với lúc mở biểu mẫu."
          retry={onRequireRecheck}
        />
      )}

      <ScoreSlider
        label="Điểm sẩn phù (HSS)"
        required
        options={HSS_OPTIONS.map(o => ({ id: o.id, label: o.label }))}
        value={hss}
        disabled={saving || dayChanged}
        onChange={v => {
          setHss(v);
          if (error) setError('');
        }}
      />

      <ScoreSlider
        label="Điểm ngứa (ISS)"
        required
        options={ISS_OPTIONS.map(o => ({ id: o.id, label: o.label }))}
        value={iss}
        disabled={saving || dayChanged}
        onChange={v => {
          setIss(v);
          if (error) setError('');
        }}
      />

      {hssNum !== undefined && issNum !== undefined && (
        <View style={styles.summary}>
          <View style={styles.summaryRow}>
            <Icon name="activity" color={colors.primary} size={22} />
            <View style={{ flex: 1, gap: space.gap }}>
              <TextBlock variant="caption" tone="primary" text="Xem lại cặp điểm trước khi lưu" />
              <TextBlock
                variant="action"
                text={`HSS: ${hssNum} · ISS: ${issNum} (Tổng dự kiến: ${hssNum + issNum})`}
              />
            </View>
            <View style={styles.totalBadge}>
              <TextBlock variant="action" tone="onStrong" text={`${hssNum + issNum}/6`} />
            </View>
          </View>
        </View>
      )}

      {!!error && <TextBlock role="alert" tone="danger" text={error} />}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  summary: {
    padding: space.padding,
    borderRadius: radius.card,
    backgroundColor: colors.selected,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.padding,
  },
  totalBadge: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
});
