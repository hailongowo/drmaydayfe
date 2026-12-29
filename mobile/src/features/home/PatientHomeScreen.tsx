import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { createClient } from '@/core/http/client';
import { useOffline, useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import {
  decodeNotification,
  type NotificationItem,
  notificationTypeLabel,
} from '@/features/notifications/notifications';
import {
  hasNotificationTarget,
  isNotificationTargetCached,
  notificationIconName,
  type ResolvedNotificationScreen,
  resolveNotificationTarget,
} from '@/features/notifications/notificationTarget';
import { approvedPack } from '@/features/triage/api/config';
import { EmergencyGuidanceModal } from '@/features/triage/EmergencyGuidanceModal';
import { openDialer } from '@/platform/dialer/open';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/dates';

import { EmergencyFab } from './EmergencyFab';
import { usePatientHome } from './usePatientHome';

type Props = {
  client: ReturnType<typeof createClient>;
  owner: number;
  refreshSignal?: number;
  onOpenDiary: () => void;
  onOpenIntake?: () => void;
  onOpenHistory: () => void;
  onOpenNotifications: () => void;
  onOpenNotificationTarget?: (target: ResolvedNotificationScreen) => void;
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
  onOpenIntake,
  onOpenHistory,
  onOpenNotifications,
  onOpenNotificationTarget,
  onOpenAccount,
}: Props) {
  const [confirmEmergency, setConfirmEmergency] = useState(false);
  const [dialing, setDialing] = useState(false);
  const [dialUnavailable, setDialUnavailable] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [openingNotifId, setOpeningNotifId] = useState<number | null>(null);
  const [notifError, setNotifError] = useState('');
  const openingNotifRef = useRef(false);
  const mountedRef = useRef(true);
  const offline = useOffline();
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
    recentNotifications,
    unreadCount,
    error,
    refresh,
    markNotificationReadLocal,
  } = usePatientHome(client, owner, refreshSignal);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function handlePressRecentNotification(item: NotificationItem) {
    if (openingNotifRef.current) return;

    const canJump = Boolean(onOpenNotificationTarget && hasNotificationTarget(item));
    if (!canJump) {
      onOpenNotifications();
      return;
    }

    const targetCached = isNotificationTargetCached(client, item);
    if (!targetCached && guardOffline('Cần có kết nối mạng để mở nội dung liên quan.')) {
      return;
    }

    setNotifError('');
    openingNotifRef.current = true;
    setOpeningNotifId(item.id);

    const wasUnread = !item.isRead;
    if (wasUnread && !offline) {
      void client
        .write('N02', { path: { id: String(item.id) } }, decodeNotification)
        .then(() => {
          client.invalidate('N01');
          if (mountedRef.current) {
            markNotificationReadLocal(item.id);
          }
        })
        .catch(() => {
          // Ignore transient mark-read failure; still open target screen.
        });
    }

    try {
      const res = await resolveNotificationTarget(client, item, {
        refreshFresh: wasUnread && !offline,
      });
      if (!mountedRef.current) return;
      if (res.ok) {
        onOpenNotificationTarget?.(res.screen);
      } else {
        setNotifError(res.message);
      }
    } finally {
      openingNotifRef.current = false;
      if (mountedRef.current) {
        setOpeningNotifId(null);
      }
    }
  }

  const now = new Date();
  const greeting = greetingForHour(now.getHours());
  const todayLabel = formatTodayHeader(now);
  const canShowAvatar = Boolean(person?.avatarUrl && failedAvatarUrl !== person.avatarUrl);
  const displayName = person?.fullName?.trim() || 'bạn';
  const intakeIsPrimary = hasOpenRecord === false;
  const diaryIsPrimary = !intakeIsPrimary && Boolean(eligibility?.isEligible && !eligibility.scoredToday);

  const handleRefresh = () => {
    if (guardOffline('Cần có kết nối mạng để tải lại trang chủ.')) return;
    refresh();
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame overlay="ambient" safeInsets={{ bottom: 0 }} onRefresh={handleRefresh} refreshing={loading}>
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
                  source={{ uri: person.avatarUrl }}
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
                {!!notifError && <StatusPanel state="error" message={notifError} />}
                <View style={styles.notifGroupCard}>
                  {recentNotifications.map((item, idx) => {
                    const jumpable = Boolean(onOpenNotificationTarget && hasNotificationTarget(item));
                    return (
                      <View key={item.id}>
                        {idx > 0 && <View style={styles.notifDivider} />}
                        <PressableScale
                          scaleTo={0.985}
                          disabled={openingNotifId !== null}
                          onPress={() => { void handlePressRecentNotification(item); }}
                          style={[styles.notifRow, !item.isRead && styles.notifUnread]}
                        >
                          <View style={styles.notifHeader}>
                            <View style={styles.rowHeader}>
                              {!item.isRead && <View style={styles.unreadDot} />}
                              <Icon
                                name={notificationIconName(item, 'bell')}
                                color={colors.primary}
                                size={16}
                              />
                              <TextBlock variant="caption" tone="primary" text={notificationTypeLabel(item.type)} />
                            </View>
                            <TextBlock variant="caption" tone="inkMuted" tabular text={formatDateTimeVn(item.createdAt)} style={styles.notifTime} />
                          </View>
                          <View style={styles.notifTitleRow}>
                            <View style={{ flex: 1 }}>
                              <TextBlock variant="action" text={item.title} />
                            </View>
                            {openingNotifId === item.id ? (
                              <TextBlock variant="caption" tone="primary" text="Đang mở…" />
                            ) : jumpable ? (
                              <Icon name="chevron-right" color={colors.inkMuted} size={16} />
                            ) : null}
                          </View>
                        </PressableScale>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
            <View style={styles.fabScrollSpacer} />
          </>
        )}
      </ScreenFrame>
      <EmergencyFab onTrigger={() => setConfirmEmergency(true)} />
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
  fabScrollSpacer: {
    height: 72,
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
  notifTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
});
