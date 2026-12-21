import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { decodeMedicalRecord, type MedicalRecordItem } from '@/features/records/records';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ResourceList } from '@/shared/ui/ResourceList';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';

import {
  decodeDoctorPatientDetail,
  decodeDoctorPatientPage,
  type DoctorPatientDetail,
  type DoctorPatientSummary,
} from './doctorPatients';

type Props = {
  client: ReturnType<typeof createClient>;
  onBack: () => void;
  onRecordCreated?: (record: MedicalRecordItem) => void;
};

const RECORD_TYPE_CHOICES = [
  { id: 'CAP', label: 'Mày đay cấp (CAP)' },
  { id: 'MAN', label: 'Mày đay mạn (MAN)' },
];

export function DoctorPatientSearchScreen({ client, onBack, onRecordCreated }: Props) {
  const [queryText, setQueryText] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [rows, setRows] = useState<DoctorPatientSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<DoctorPatientDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [newRecordType, setNewRecordType] = useState<'CAP' | 'MAN'>('CAP');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const seqRef = useRef(0);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  async function createRecordForPatient() {
    if (!detail || creating || offline) return;
    setCreating(true);
    setCreateError('');
    try {
      const created = await client.write(
        'A61',
        {
          path: { patient_id: String(detail.patientId) },
          body: { loai_benh_an: newRecordType },
        },
        decodeMedicalRecord,
      );
      client.invalidate('A71');
      onRecordCreated?.(created);
    } catch (err) {
      if (err instanceof RequestError && (err.status === 409 || err.code === '1005')) {
        setCreateError('Bệnh nhân đã có hồ sơ bệnh án loại này đang hoạt động.');
      } else {
        setCreateError('Không thể tạo hồ sơ bệnh án mới. Vui lòng thử lại.');
      }
    } finally {
      setCreating(false);
    }
  }

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selectedId !== null) {
        setSelectedId(null);
        setDetail(null);
      } else {
        onBack();
      }
      return true;
    });
    return () => sub.remove();
  }, [selectedId, onBack]);

  useEffect(() => {
    if (!appliedQuery.trim()) return;
    let live = true;
    const seq = ++seqRef.current;
    const q = client.get(
      'DP01',
      { query: { q: appliedQuery.trim(), page: 1, page_size: 20 } },
      decodeDoctorPatientPage,
    );
    void q.promise
      .then(res => {
        if (!live || seq !== seqRef.current) return;
        setRows(res.items);
        setError('');
        setLoading(false);
      })
      .catch(() => {
        if (!live || seq !== seqRef.current) return;
        setError('Không tải được danh bạ bệnh nhân.');
        setLoading(false);
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, appliedQuery]);

  useEffect(() => {
    if (selectedId === null) return;
    let live = true;
    const q = client.get('DP02', { path: { patient_id: String(selectedId) } }, decodeDoctorPatientDetail);
    void q.promise
      .then(data => {
        if (!live) return;
        setDetail(data);
        setDetailError('');
        setDetailLoading(false);
      })
      .catch(() => {
        if (!live) return;
        setDetailError('Không tải được thông tin chi tiết bệnh nhân.');
        setDetailLoading(false);
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, selectedId]);

  function runSearch(q: string) {
    const trimmed = q.trim();
    if (!trimmed) {
      setRows([]);
      setLoading(false);
      setError('Nhập tên hoặc số điện thoại để tìm bệnh nhân.');
      setAppliedQuery('');
      return;
    }
    setLoading(true);
    setError('');
    setAppliedQuery(trimmed);
  }

  function openPatient(id: number) {
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    setSelectedId(id);
  }

  if (selectedId !== null) {
    return (
      <ScreenFrame
        title={`Bệnh nhân #${selectedId}`}
        safeInsets={{ top: 0, bottom: 0 }}
        onBack={() => { setSelectedId(null); setDetail(null); }}
      >
        {detailLoading ? (
          <StatusPanel state="loading" skeleton="detail" message="Đang tải hồ sơ hành chính…" />
        ) : detailError ? (
          <StatusPanel state="error" message={detailError} />
        ) : detail ? (
          <View style={styles.container}>
            <View style={styles.card}>
              <TextBlock role="header" variant="action" tone="primary" text={detail.fullName} />
              <View style={styles.grid}>
                <SourceValue compact label="Mã HIS" value={detail.hisCode ?? undefined} />
                <SourceValue compact label="Điện thoại" value={detail.phone ?? undefined} />
                <SourceValue compact label="Ngày sinh" value={detail.dateOfBirth ? formatDateVn(detail.dateOfBirth) : undefined} />
                <SourceValue compact label="Giới tính" value={detail.gender ?? undefined} />
                <SourceValue compact label="Nghề nghiệp" value={detail.occupation ?? undefined} />
                <SourceValue compact label="Dân tộc" value={detail.ethnicity ?? undefined} />
              </View>
            </View>
            <View style={styles.card}>
              <TextBlock role="header" variant="action" tone="primary" text="Bảo hiểm y tế & Liên hệ khẩn cấp" />
              <SourceValue label="Số thẻ BHYT" value={detail.healthInsuranceNumber ?? undefined} />
              <SourceValue
                label="Hạn BHYT"
                value={detail.healthInsuranceValidUntil ? formatDateVn(detail.healthInsuranceValidUntil) : undefined}
              />
              <SourceValue label="Người liên hệ khẩn cấp" value={detail.emergencyContactNameAndAddress ?? undefined} />
              <SourceValue label="SĐT khẩn cấp" value={detail.emergencyContactPhoneNumber ?? undefined} />
            </View>
            {detail.currentRecord && (
              <View style={styles.card}>
                <TextBlock role="header" variant="action" tone="primary" text={`Hồ sơ hiện tại #${detail.currentRecord.recordId}`} />
                <View style={styles.grid}>
                  <SourceValue compact label="Loại" value={detail.currentRecord.recordType} />
                  <SourceValue compact label="Trạng thái" value={detail.currentRecord.status} />
                  <SourceValue compact label="Chẩn đoán chính" value={detail.currentRecord.primaryDiagnosis ?? undefined} />
                  <SourceValue compact label="UAS7 gần nhất" value={detail.currentRecord.latestUas7Score} />
                  <SourceValue compact label="UCT gần nhất" value={detail.currentRecord.latestUctScore} />
                </View>
              </View>
            )}
            {onRecordCreated && (
              <View style={styles.card}>
                <TextBlock role="header" variant="action" tone="primary" text="Tạo hồ sơ bệnh án mới" />
                <ChoiceGroup
                  label="Loại hồ sơ"
                  mode="single"
                  layout="row"
                  items={RECORD_TYPE_CHOICES}
                  value={newRecordType}
                  disabled={creating}
                  onChange={v => setNewRecordType(v as 'CAP' | 'MAN')}
                />
                {!!createError && <TextBlock role="alert" tone="danger" text={createError} />}
                <ActionButton
                  icon="plus"
                  label={`Tạo hồ sơ ${newRecordType} cho bệnh nhân`}
                  busy={creating}
                  disabled={offline}
                  onPress={() => { void createRecordForPatient(); }}
                />
              </View>
            )}
          </View>
        ) : null}
      </ScreenFrame>
    );
  }

  return (
    <ScreenFrame title="Tra cứu bệnh nhân" safeInsets={{ top: 0, bottom: 0 }} onBack={onBack} scroll={false}>
      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <Field
            label="Tìm theo tên hoặc số điện thoại"
            icon="search"
            value={queryText}
            onChange={setQueryText}
            returnKeyType="search"
            onSubmitEditing={() => runSearch(queryText.trim())}
          />
        </View>
        <ActionButton icon="search" label="Tìm" onPress={() => runSearch(queryText.trim())} />
      </View>
      <View style={{ flex: 1 }}>
        <ResourceList
          rows={rows}
          keyOf={item => String(item.patientId)}
          emptyMessage={appliedQuery ? 'Không tìm thấy bệnh nhân phù hợp.' : 'Nhập tên hoặc số điện thoại rồi bấm Tìm.'}
          loading={loading && rows.length === 0}
          error={error || undefined}
          retry={() => runSearch(appliedQuery)}
          renderRow={item => (
            <PressableScale
              scaleTo={0.985}
              onPress={() => openPatient(item.patientId)}
              style={styles.rowCard}
            >
              <Icon name="person" color={colors.primary} size={20} />
              <View style={{ flex: 1, gap: space.gap }}>
                <TextBlock variant="action" text={item.fullName} />
                <TextBlock
                  variant="caption"
                  text={`BN #${item.patientId}${item.phone ? ` · ${item.phone}` : ''}${item.yearOfBirth ? ` · ${item.yearOfBirth}` : ''}`}
                />
              </View>
              <Icon name="chevron-right" color={colors.primary} size={20} />
            </PressableScale>
          )}
        />
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.gap,
    paddingBottom: space.gap,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  container: { gap: space.padding },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
});
