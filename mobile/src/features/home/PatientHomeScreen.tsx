import { useRef, useState } from 'react';
import { type HostInstance, Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { createClient } from '@/core/http/client';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { notificationTypeLabel } from '@/features/notifications/notifications';
import { approvedPack } from '@/features/triage/api/config';
import { EmergencyGuidanceModal } from '@/features/triage/EmergencyGuidanceModal';
import { openDialer } from '@/platform/dialer/open';
import { haptics } from '@/shared/motion/haptics';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/dates';

import { usePatientHome } from './usePatientHome';

type Props = {
  client: ReturnType<typeof createClient>;
  owner: number;
  refreshSignal?: number;
  onOpenDiary: () => void;
  onOpenGallery?: (recordId: string) => void;
  onOpenIntake?: () => void;
  onOpenHistory: () => void;
  onOpenNotifications: () => void;
  onOpenAccount: () => void;
};

function greetingForHour(hour: number): string {
  if (hour < 12) return 'Chào buổi sáng';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function formatTodayHeader(now: Date): string {
  const weekdays = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${weekdays[now.getDay()]}, ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
}

export function PatientHomeScreen({
  client,
  owner,
  refreshSignal = 0,
  onOpenDiary,
  onOpenGallery,
  onOpenIntake,
  onOpenHistory,
  onOpenNotifications,
  onOpenAccount,
}: Props) {
  const [confirmEmergency, setConfirmEmergency] = useState(false);
  const [galleryPrompt, setGalleryPrompt] = useState<'none' | 'no_record' | 'acute_record'>('none');
  const galleryTriggerRef = useRef<HostInstance>(null);
  const [dialing, setDialing] = useState(false);
  const [dialUnavailable, setDialUnavailable] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const { guardOffline } = useOfflineGuard();
  const emergencyPhone = approvedPack()?.default_emergency_phone ?? '115';
  const {
    loading,
    person,
    eligibility,
    upcomingFollowUp,
    latestVisit,
    latestRedAlert,
    hasOpenRecord,
    openRecordId,
    openRecordType,
    recentNotifications,
    unreadCount,
    error,
    refresh,
  } = usePatientHome(client, owner, refreshSignal);

  const now = new Date();
  const greeting = greetingForHour(now.getHours());
  const todayLabel = formatTodayHeader(now);
  const canShowAvatar = Boolean(person?.avatarUrl && failedAvatarUrl !== person.avatarUrl);
  const displayName = person?.fullName?.trim() || 'bạn';
  const intakeIsPrimary = hasOpenRecord === false;
  const diaryIsPrimary = !intakeIsPrimary && Boolean(eligibility?.isEligible && !eligibility.scoredToday);
  const galleryRecordId =
    eligibility?.activeRecordId ?? (openRecordType === 'MAN' && openRecordId ? String(openRecordId) : null);

  const handleRefresh = () => {
    if (guardOffline('Cần có kết nối mạng để tải lại trang chủ.')) return;
    refresh();
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame overlay="none" safeInsets={{ bottom: 0 }} onRefresh={handleRefresh} refreshing={loading}>
        <View style={styles.bannerCard} testID="home-hero-banner">
          <Svg
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            width="100%"
            height="100%"
            viewBox="0 0 360 128"
            preserveAspectRatio="xMidYMid slice"
            style={StyleSheet.absoluteFill}
          >
            <Defs>
              <LinearGradient id="homeBannerGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#005551" />
                <Stop offset="0.6" stopColor="#006E69" />
                <Stop offset="1" stopColor="#128A83" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="360" height="128" fill="url(#homeBannerGrad)" />
            <Circle cx="322" cy="18" r="64" fill="#FFFFFF" fillOpacity={0.08} />
            <Circle cx="276" cy="116" r="44" fill="#E1F7F2" fillOpacity={0.09} />
          </Svg>

          <View style={styles.bannerTopRow}>
            <View style={styles.brandTag}>
              <Icon name="heart-pulse" color={colors.onStrong} size={14} />
              <TextBlock variant="caption" tone="onStrong" text="DrMayDay" style={styles.brandTagText} />
            </View>
            <PressableScale
              scaleTo={0.94}
              accessibilityRole="button"
              accessibilityLabel="Mở hồ sơ tài khoản"
              onPress={onOpenAccount}
              style={styles.avatar}
            >
              {canShowAvatar && person?.avatarUrl ? (
                <Image
                  source={{ uri: person.avatarUrl, cache: 'reload' }}
                  style={styles.avatarImg}
                  resizeMode="cover"
                  onError={() => setFailedAvatarUrl(person.avatarUrl ?? null)}
                />
              ) : (
                <Icon name="person" color={colors.primary} size={20} />
              )}
            </PressableScale>
          </View>

          <View style={styles.greetingBlock}>
            <TextBlock variant="caption" tone="onStrong" text={todayLabel} style={styles.greetingDate} />
            <TextBlock
              role="header"
              variant="heading"
              tone="onStrong"
              text={`${greeting}, ${displayName}`}
              style={styles.greetingTitle}
            />
          </View>
        </View>

        {loading ? (
          <StatusPanel state="loading" skeleton="detail" message="Đang tải trang chủ…" />
        ) : error ? (
          <StatusPanel state="error" message={error} retry={handleRefresh} />
        ) : (
          <>
            {latestRedAlert && (
              <View style={styles.alertCard}>
                <View style={styles.rowHeader}>
                  <View style={styles.alertIconWrap}>
                    <Icon name="alert-circle" color={colors.danger} size={20} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextBlock variant="action" tone="danger" text="Cảnh báo sàng lọc báo động đỏ gần nhất" />
                  </View>
                </View>
                <TextBlock
                  text={`Ghi nhận dấu hiệu nguy cơ phản vệ lúc ${formatDateTimeVn(latestRedAlert.completedAt ?? latestRedAlert.startedAt ?? '')}. Nếu vẫn còn khó thở, sưng môi/lưỡi hoặc choáng váng, hãy đến cơ sở y tế hoặc gọi cấp cứu ngay.`}
                />
                <ActionButton
                  variant="secondary"
                  icon="clock"
                  trailingIcon="chevron-right"
                  label="Xem lịch sử sàng lọc"
                  onPress={onOpenHistory}
                />
              </View>
            )}

            {hasOpenRecord === false && (
              <View style={styles.card}>
                <View style={styles.rowHeader}>
                  <View style={styles.iconCircle}>
                    <Icon name="clipboard" color={colors.primary} size={20} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextBlock variant="action" tone="primary" text="Khai báo bệnh & Tạo hồ sơ mới" />
                  </View>
                </View>
                <TextBlock tone="inkMuted" text="Bạn chưa có hồ sơ bệnh án nào đang theo dõi. Hãy bắt đầu khai báo triệu chứng để tạo hồ sơ cấp tính hoặc mạn tính." />
                <ActionButton
                  variant="primary"
                  icon="plus"
                  trailingIcon="chevron-right"
                  label="Bắt đầu khai báo bệnh"
                  onPress={() => {
                    if (guardOffline('Cần có kết nối mạng để khai báo bệnh và tạo hồ sơ.')) return;
                    (onOpenIntake ?? onOpenHistory)();
                  }}
                />
              </View>
            )}

            <View
              style={[
                styles.card,
                eligibility?.scoredToday && styles.diaryCardDone,
              ]}
            >
              <View style={styles.rowHeader}>
                <View style={[styles.iconCircle, eligibility?.scoredToday && styles.iconCircleDone]}>
                  <Icon
                    name={eligibility?.scoredToday ? 'check-circle' : 'journal'}
                    color={eligibility?.scoredToday ? colors.online : colors.primary}
                    size={20}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <TextBlock
                    variant="action"
                    tone={eligibility?.scoredToday ? 'online' : 'ink'}
                    text="Nhật ký triệu chứng hôm nay"
                  />
                  <View style={styles.diaryMetaRow}>
                    <View style={[styles.statusBadge, eligibility?.scoredToday ? styles.statusBadgeDone : styles.statusBadgePending]}>
                      <TextBlock
                        variant="caption"
                        tone={eligibility?.scoredToday ? 'online' : 'primary'}
                        text={eligibility?.scoredToday ? 'Đã ghi' : 'Chưa ghi'}
                        style={styles.statusBadgeText}
                      />
                    </View>
                    {eligibility?.isEligible && eligibility.currentDayInCycle ? (
                      <TextBlock
                        variant="caption"
                        tone="inkMuted"
                        tabular
                        text={`Ngày ${eligibility.currentDayInCycle}/7`}
                      />
                    ) : null}
                  </View>
                </View>
              </View>
              <TextBlock
                tone="inkMuted"
                text={
                  eligibility?.isEligible
                    ? eligibility.scoredToday
                      ? `Bạn đã hoàn thành ghi điểm hôm nay${eligibility.currentDayInCycle ? ` (Ngày ${eligibility.currentDayInCycle}/7)` : ''}.`
                      : `Bạn chưa ghi điểm triệu chứng hôm nay${eligibility.currentDayInCycle ? ` (Ngày ${eligibility.currentDayInCycle}/7)` : ''}.`
                    : 'Theo dõi điểm sẩn phù & ngứa hằng ngày và lịch sử chu kỳ 7 ngày.'
                }
              />
              <ActionButton
                variant={diaryIsPrimary ? 'primary' : 'secondary'}
                icon={eligibility?.scoredToday ? 'journal' : 'plus'}
                trailingIcon="chevron-right"
                label={
                  eligibility?.isEligible
                    ? eligibility.scoredToday
                      ? 'Xem chi tiết nhật ký'
                      : 'Ghi điểm hôm nay'
                    : 'Mở Nhật ký'
                }
                onPress={onOpenDiary}
              />
            </View>

            <View style={styles.section}>
              <TextBlock role="header" variant="action" tone="inkMuted" text="Hành động nhanh" style={styles.sectionKicker} />
              <View style={styles.quickGrid}>
                <View ref={galleryTriggerRef} style={styles.quickTileWrap}>
                  <PressableScale
                    scaleTo={0.96}
                    accessibilityRole="button"
                    accessibilityLabel="Kho ảnh"
                    onPress={() => {
                      if (guardOffline('Cần có kết nối mạng để mở kho ảnh tổn thương.')) return;
                      haptics.selection();
                      if (galleryRecordId && onOpenGallery) {
                        onOpenGallery(galleryRecordId);
                      } else if (hasOpenRecord === false) {
                        setGalleryPrompt('no_record');
                      } else {
                        setGalleryPrompt('acute_record');
                      }
                    }}
                    style={styles.quickTile}
                  >
                    <View style={styles.quickIconCircle}>
                      <Icon name="image" color={colors.primary} size={22} />
                    </View>
                    <TextBlock variant="caption" tone="ink" text="Kho ảnh" style={styles.quickTileLabel} />
                  </PressableScale>
                </View>

                <PressableScale
                  scaleTo={0.96}
                  containerStyle={styles.quickTileWrap}
                  accessibilityRole="button"
                  accessibilityLabel="Cấp cứu"
                  onPress={() => {
                    haptics.impact('light');
                    setConfirmEmergency(true);
                  }}
                  style={styles.quickTile}
                >
                  <View style={[styles.quickIconCircle, styles.quickIconCircleDanger]}>
                    <Icon name="phone" color={colors.danger} size={22} />
                  </View>
                  <TextBlock variant="caption" tone="danger" text="Cấp cứu" style={styles.quickTileLabel} />
                </PressableScale>
              </View>
            </View>

            <View style={styles.section}>
              <TextBlock role="header" variant="action" tone="inkMuted" text="Theo dõi khám bệnh" style={styles.sectionKicker} />
              {upcomingFollowUp ? (
                <View style={styles.card}>
                  <View style={styles.rowHeader}>
                    <View style={styles.iconCircle}>
                      <Icon name="calendar" color={colors.primary} size={20} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <TextBlock variant="caption" tone="primary" text="Lịch hẹn tái khám sắp tới" />
                      <TextBlock variant="compact" tabular text={formatDateVn(upcomingFollowUp.followUpDate)} />
                    </View>
                  </View>
                  {(upcomingFollowUp.doctor?.doctorName || upcomingFollowUp.clinic?.clinicName) && (
                    <TextBlock
                      variant="caption"
                      tone="inkMuted"
                      text={[
                        upcomingFollowUp.doctor?.doctorName ? `BS. ${upcomingFollowUp.doctor.doctorName}` : null,
                        upcomingFollowUp.clinic?.clinicName ?? null,
                      ].filter(Boolean).join(' · ')}
                    />
                  )}
                  <ActionButton
                    variant="secondary"
                    icon="clock"
                    trailingIcon="chevron-right"
                    label="Xem lịch sử khám"
                    onPress={onOpenHistory}
                  />
                </View>
              ) : latestVisit ? (
                <View style={styles.card}>
                  <View style={styles.rowHeader}>
                    <View style={styles.iconCircle}>
                      <Icon name="stethoscope" color={colors.primary} size={20} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <TextBlock variant="action" text={`Lần khám gần nhất (#${latestVisit.visitNumber})`} />
                      <TextBlock variant="caption" tone="inkMuted" text={`Ngày khám: ${formatDateVn(latestVisit.examDate)}`} />
                    </View>
                  </View>
                  <ActionButton
                    variant="secondary"
                    icon="clock"
                    trailingIcon="chevron-right"
                    label="Xem chi tiết lịch sử khám"
                    onPress={onOpenHistory}
                  />
                </View>
              ) : (
                <View style={styles.card}>
                  <TextBlock tone="inkMuted" text="Chưa có lịch hẹn tái khám hoặc lần khám nào được ghi nhận." />
                  <ActionButton
                    variant="secondary"
                    icon="clipboard"
                    trailingIcon="chevron-right"
                    label="Mở Lịch sử khám"
                    onPress={onOpenHistory}
                  />
                </View>
              )}
            </View>

            {(recentNotifications.length > 0 || unreadCount > 0) && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTitleGroup}>
                    <TextBlock role="header" variant="action" tone="inkMuted" text="Thông báo gần đây" style={styles.sectionKicker} />
                    {unreadCount > 0 && (
                      <View style={styles.unreadPill}>
                        <TextBlock variant="caption" tone="onStrong" text={`${unreadCount} chưa đọc`} style={styles.unreadPillText} />
                      </View>
                    )}
                  </View>
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel="Xem tất cả thông báo"
                    onPress={onOpenNotifications}
                    style={styles.sectionAction}
                  >
                    <TextBlock variant="caption" tone="primary" text="Xem tất cả" />
                  </PressableScale>
                </View>
                <View style={styles.notifGroupCard}>
                  {recentNotifications.map((item, idx) => (
                    <View key={item.id}>
                      {idx > 0 && <View style={styles.notifDivider} />}
                      <PressableScale
                        scaleTo={0.985}
                        onPress={onOpenNotifications}
                        style={[styles.notifRow, !item.isRead && styles.notifUnread]}
                      >
                        <View style={styles.notifHeader}>
                          <View style={styles.rowHeader}>
                            {!item.isRead && <View style={styles.unreadDot} />}
                            <Icon
                              name={item.type === 'appointment' ? 'calendar' : item.type === 'lab_result' ? 'flask' : 'bell'}
                              color={colors.primary}
                              size={16}
                            />
                            <TextBlock variant="caption" tone="primary" text={notificationTypeLabel(item.type)} />
                          </View>
                          <TextBlock variant="caption" tone="inkMuted" tabular text={formatDateTimeVn(item.createdAt)} style={styles.notifTime} />
                        </View>
                        <TextBlock variant="action" text={item.title} />
                      </PressableScale>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScreenFrame>
      <EmergencyGuidanceModal
        visible={confirmEmergency}
        testID="home-emergency-panel"
        heading="Hướng dẫn sơ cứu & Gọi cấp cứu"
        prompt="Nếu bạn đang có dấu hiệu phản vệ (khó thở, sưng môi/lưỡi, chóng mặt, đau bụng quặn), hãy gọi cấp cứu ngay."
        phone={emergencyPhone}
        dialLabel={`Mở gọi ${emergencyPhone}`}
        dialing={dialing}
        unavailable={dialUnavailable}
        closeLabel="Đóng"
        onDial={async () => {
          setDialing(true);
          setDialUnavailable(false);
          const opened = await openDialer(emergencyPhone);
          setDialing(false);
          setDialUnavailable(!opened);
        }}
        onClose={() => {
          setConfirmEmergency(false);
          setDialUnavailable(false);
        }}
      />
      <ConfirmDialog
        visible={galleryPrompt !== 'none'}
        summary={
          galleryPrompt === 'no_record'
            ? 'Chưa có hồ sơ để lưu ảnh'
            : 'Kho ảnh dành cho hồ sơ mạn tính'
        }
        detail={
          galleryPrompt === 'no_record'
            ? 'Kho ảnh tổn thương gắn với hồ sơ bệnh án của bạn. Hãy khai báo triệu chứng để tạo hồ sơ trước khi lưu ảnh.'
            : 'Kho ảnh tổn thương theo đợt chỉ áp dụng cho hồ sơ mày đay mạn tính. Bạn có thể gửi ảnh đính kèm trực tiếp trong Chi tiết hồ sơ ở mục Lịch sử.'
        }
        confirmLabel={galleryPrompt === 'no_record' ? 'Bắt đầu khai báo bệnh' : 'Mở Lịch sử'}
        cancelLabel={galleryPrompt === 'no_record' ? 'Để sau' : 'Đóng'}
        trigger={galleryTriggerRef}
        cancel={() => setGalleryPrompt('none')}
        confirm={() => {
          const mode = galleryPrompt;
          setGalleryPrompt('none');
          if (mode === 'no_record') {
            (onOpenIntake ?? onOpenHistory)();
          } else {
            onOpenHistory();
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bannerCard: {
    minHeight: 120,
    padding: space.padding,
    borderRadius: radius.card,
    backgroundColor: colors.primary,
    overflow: 'hidden',
    justifyContent: 'space-between',
    gap: 12,
    ...shadows.card,
  },
  bannerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  brandTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  brandTagText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  greetingBlock: {
    gap: 2,
  },
  greetingDate: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.88,
  },
  greetingTitle: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
  },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 12,
    ...shadows.card,
  },
  diaryCardDone: {
    backgroundColor: '#F3FCF6',
    borderColor: 'rgba(21, 116, 61, 0.25)',
  },
  alertCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.offlineSurface,
    gap: 12,
    ...shadows.card,
  },
  alertIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleDone: {
    backgroundColor: colors.onlineSurface,
  },
  diaryMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  statusBadgePending: {
    backgroundColor: colors.selected,
  },
  statusBadgeDone: {
    backgroundColor: colors.onlineSurface,
  },
  statusBadgeText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  quickGrid: {
    flexDirection: 'row',
    gap: space.gap,
  },
  quickTileWrap: {
    flex: 1,
  },
  quickTile: {
    minHeight: 84,
    paddingVertical: 12,
    paddingHorizontal: space.gap,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.gap,
    ...shadows.card,
  },
  quickIconCircle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickIconCircleDanger: {
    backgroundColor: colors.offlineSurface,
  },
  quickTileLabel: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  section: {
    gap: space.gap,
  },
  sectionKicker: {
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.gap,
    flex: 1,
  },
  unreadPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
  },
  unreadPillText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  sectionAction: {
    minHeight: 40,
    paddingHorizontal: space.gap,
    justifyContent: 'center',
  },
  notifGroupCard: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    ...shadows.card,
  },
  notifDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginLeft: space.padding,
  },
  notifRow: {
    padding: space.padding,
    backgroundColor: colors.surface,
    gap: 4,
  },
  notifUnread: {
    backgroundColor: '#F1FBF8',
  },
  notifHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  notifTime: {
    fontSize: 13,
    lineHeight: 18,
  },
});
