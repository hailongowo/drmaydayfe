import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { createClient } from '@/core/http/client';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { notificationTypeLabel } from '@/features/notifications/notifications';
import { approvedPack } from '@/features/triage/api/config';
import { EmergencyGuidanceModal } from '@/features/triage/EmergencyGuidanceModal';
import { openDialer } from '@/platform/dialer/open';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/dates';

import { usePatientHome } from './usePatientHome';

type Props = {
  client: ReturnType<typeof createClient>;
  owner: number;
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
  onOpenDiary,
  onOpenGallery,
  onOpenIntake,
  onOpenHistory,
  onOpenNotifications,
  onOpenAccount,
}: Props) {
  const [confirmEmergency, setConfirmEmergency] = useState(false);
  const [dialing, setDialing] = useState(false);
  const [dialUnavailable, setDialUnavailable] = useState(false);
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
  } = usePatientHome(client, owner);

  const now = new Date();
  const greeting = greetingForHour(now.getHours());
  const todayLabel = formatTodayHeader(now);
  const displayName = person?.fullName?.trim() || 'bạn';

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame overlay="calm" safeInsets={{ bottom: 0 }} onRefresh={refresh} refreshing={loading}>
        <View style={styles.bannerCard} testID="home-hero-banner">
          <Svg
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            width="100%"
            height="100%"
            viewBox="0 0 360 172"
            preserveAspectRatio="xMidYMid slice"
            style={StyleSheet.absoluteFill}
          >
            <Defs>
              <LinearGradient id="homeBannerGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#005551" />
                <Stop offset="0.58" stopColor="#006E69" />
                <Stop offset="1" stopColor="#16938B" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="360" height="172" fill="url(#homeBannerGrad)" />
            <Circle cx="310" cy="36" r="68" fill="#FFFFFF" fillOpacity={0.08} />
            <Circle cx="268" cy="144" r="54" fill="#E1F7F2" fillOpacity={0.1} />
            <Path
              d="M0 124 Q88 92 178 122 T360 104 L360 172 L0 172 Z"
              fill="#FFFFFF"
              fillOpacity={0.08}
            />
            <Path
              d="M170 172 Q245 126 360 138 L360 172 Z"
              fill="#004440"
              fillOpacity={0.22}
            />
            <Path
              d="M274 44 L298 54 V72 C298 88 286 98 274 103 C262 98 250 88 250 72 V54 Z"
              fill="#FFFFFF"
              fillOpacity={0.14}
              stroke="#E1F7F2"
              strokeOpacity={0.38}
              strokeWidth={1.6}
            />
            <Path
              d="M259 73 H267 L271 64 L276 82 L280 73 H289"
              fill="none"
              stroke="#E1F7F2"
              strokeOpacity={0.78}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>

          <View style={styles.bannerTopRow}>
            <View style={styles.brandTag}>
              <Icon name="heart-pulse" color={colors.onStrong} size={14} />
              <TextBlock variant="caption" tone="onStrong" text="DrMayDay" style={styles.brandTagText} />
            </View>
            <PressableScale
              scaleTo={0.95}
              accessibilityRole="button"
              accessibilityLabel="Mở hồ sơ tài khoản"
              onPress={onOpenAccount}
              style={styles.avatar}
            >
              {person?.avatarUrl ? (
                <Image
                  source={{ uri: person.avatarUrl, cache: 'reload' }}
                  style={styles.avatarImg}
                  resizeMode="cover"
                />
              ) : (
                <Icon name="person" color={colors.primary} size={22} />
              )}
            </PressableScale>
          </View>

          <View style={styles.greetingBadge}>
            <TextBlock variant="caption" tone="primary" text={todayLabel} style={styles.greetingDate} />
            <TextBlock
              role="header"
              variant="action"
              text={`${greeting}, ${displayName}`}
              style={styles.greetingTitle}
            />
          </View>
        </View>

        <View style={styles.section}>
          <TextBlock role="header" variant="action" tone="primary" text="Hành động nhanh" />
          <View style={styles.quickGrid}>
            <PressableScale
              scaleTo={0.96}
              containerStyle={styles.quickTileWrap}
              accessibilityRole="button"
              accessibilityLabel="Nhật ký"
              onPress={onOpenDiary}
              style={styles.quickTile}
            >
              <View style={styles.quickIconCircle}>
                <Icon name="journal" color={colors.primary} size={22} />
              </View>
              <TextBlock variant="caption" tone="ink" text="Nhật ký" style={styles.quickTileLabel} />
            </PressableScale>

            <PressableScale
              scaleTo={0.96}
              containerStyle={styles.quickTileWrap}
              accessibilityRole="button"
              accessibilityLabel="Kho ảnh"
              onPress={() => {
                if (eligibility?.activeRecordId && onOpenGallery) {
                  onOpenGallery(eligibility.activeRecordId);
                } else {
                  onOpenDiary();
                }
              }}
              style={styles.quickTile}
            >
              <View style={styles.quickIconCircle}>
                <Icon name="image" color={colors.primary} size={22} />
              </View>
              <TextBlock variant="caption" tone="ink" text="Kho ảnh" style={styles.quickTileLabel} />
            </PressableScale>

            <PressableScale
              scaleTo={0.96}
              containerStyle={styles.quickTileWrap}
              accessibilityRole="button"
              accessibilityLabel="Cấp cứu"
              onPress={() => setConfirmEmergency(true)}
              style={[styles.quickTile, styles.quickTileDanger]}
            >
              <View style={[styles.quickIconCircle, styles.quickIconCircleDanger]}>
                <Icon name="phone" color={colors.danger} size={22} />
              </View>
              <TextBlock variant="caption" tone="danger" text="Cấp cứu" style={styles.quickTileLabel} />
            </PressableScale>
          </View>
        </View>

        {loading ? (
          <StatusPanel state="loading" skeleton="detail" message="Đang tải trang chủ…" />
        ) : error ? (
          <StatusPanel state="error" message={error} retry={refresh} />
        ) : (
          <>
            {latestRedAlert && (
              <View style={styles.alertCard}>
                <View style={styles.rowHeader}>
                  <Icon name="alert-circle" color={colors.danger} size={22} />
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
              <View style={styles.infoCard}>
                <View style={styles.rowHeader}>
                  <Icon name="clipboard" color={colors.primary} size={20} />
                  <TextBlock variant="action" tone="primary" text="Khai báo bệnh & Tạo hồ sơ mới" />
                </View>
                <TextBlock text="Bạn chưa có hồ sơ bệnh án nào đang theo dõi. Hãy bắt đầu khai báo triệu chứng để tạo hồ sơ cấp tính hoặc mạn tính." />
                <ActionButton
                  variant="primary"
                  icon="plus"
                  trailingIcon="chevron-right"
                  label="Bắt đầu khai báo bệnh"
                  onPress={onOpenIntake ?? onOpenHistory}
                />
              </View>
            )}

            <View
              style={[
                styles.diaryCard,
                eligibility?.scoredToday ? styles.diaryCardDone : styles.diaryCardPending,
              ]}
            >
              <View style={styles.rowHeader}>
                <Icon
                  name={eligibility?.scoredToday ? 'check-circle' : 'journal'}
                  color={eligibility?.scoredToday ? colors.online : colors.primary}
                  size={22}
                />
                <View style={{ flex: 1 }}>
                  <TextBlock
                    variant="action"
                    tone={eligibility?.scoredToday ? 'online' : 'primary'}
                    text="Nhật ký triệu chứng hôm nay"
                  />
                </View>
              </View>
              <TextBlock
                text={
                  eligibility?.isEligible
                    ? eligibility.scoredToday
                      ? `Bạn đã hoàn thành ghi điểm hôm nay${eligibility.currentDayInCycle ? ` (Ngày ${eligibility.currentDayInCycle}/7)` : ''}.`
                      : `Bạn chưa ghi điểm triệu chứng hôm nay${eligibility.currentDayInCycle ? ` (Ngày ${eligibility.currentDayInCycle}/7)` : ''}.`
                    : 'Theo dõi điểm sẩn phù & ngứa hằng ngày và lịch sử chu kỳ 7 ngày.'
                }
              />
              <ActionButton
                variant={eligibility?.scoredToday ? 'secondary' : 'primary'}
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
              <TextBlock role="header" variant="action" tone="primary" text="Theo dõi khám bệnh" />
              {upcomingFollowUp ? (
                <View style={styles.infoCard}>
                  <View style={styles.rowHeader}>
                    <Icon name="calendar" color={colors.primary} size={20} />
                    <TextBlock variant="action" tone="primary" text="Lịch hẹn tái khám sắp tới" />
                  </View>
                  <TextBlock variant="compact" text={formatDateVn(upcomingFollowUp.followUpDate)} />
                  {(upcomingFollowUp.doctor?.doctorName || upcomingFollowUp.clinic?.clinicName) && (
                    <TextBlock
                      variant="caption"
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
                <View style={styles.infoCard}>
                  <View style={styles.rowHeader}>
                    <Icon name="stethoscope" color={colors.primary} size={20} />
                    <TextBlock variant="action" text={`Lần khám gần nhất (#${latestVisit.visitNumber})`} />
                  </View>
                  <TextBlock variant="caption" text={`Ngày khám: ${formatDateVn(latestVisit.examDate)}`} />
                  <ActionButton
                    variant="secondary"
                    icon="clock"
                    trailingIcon="chevron-right"
                    label="Xem chi tiết lịch sử khám"
                    onPress={onOpenHistory}
                  />
                </View>
              ) : (
                <View style={styles.infoCard}>
                  <TextBlock text="Chưa có lịch hẹn tái khám hoặc lần khám nào được ghi nhận." />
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
                    <TextBlock role="header" variant="action" tone="primary" text="Thông báo gần đây" />
                    {unreadCount > 0 && (
                      <View style={styles.unreadPill}>
                        <TextBlock variant="caption" tone="onStrong" text={`${unreadCount} chưa đọc`} />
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
                <View style={styles.notifStack}>
                  {recentNotifications.map(item => (
                    <PressableScale
                      key={item.id}
                      scaleTo={0.985}
                      onPress={onOpenNotifications}
                      style={[styles.notifCard, !item.isRead && styles.notifUnread]}
                    >
                      <View style={styles.rowHeader}>
                        <Icon
                          name={item.type === 'appointment' ? 'calendar' : item.type === 'lab_result' ? 'flask' : 'bell'}
                          color={colors.primary}
                          size={16}
                        />
                        <TextBlock variant="caption" tone="primary" text={notificationTypeLabel(item.type)} />
                      </View>
                      <TextBlock variant="action" text={item.title} />
                      <TextBlock variant="caption" text={formatDateTimeVn(item.createdAt)} />
                    </PressableScale>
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
    </View>
  );
}

const styles = StyleSheet.create({
  bannerCard: {
    minHeight: 168,
    padding: space.padding,
    borderRadius: radius.card,
    backgroundColor: colors.primary,
    overflow: 'hidden',
    justifyContent: 'space-between',
    gap: space.padding,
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
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  brandTagText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  greetingBadge: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.control,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    gap: 2,
  },
  greetingDate: {
    fontSize: 12,
    lineHeight: 16,
  },
  greetingTitle: {
    fontSize: 16,
    lineHeight: 22,
  },
  alertCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.offlineSurface,
    gap: space.gap,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: space.gap,
  },
  quickTileWrap: {
    flex: 1,
  },
  quickTile: {
    minHeight: 88,
    paddingVertical: 12,
    paddingHorizontal: space.gap,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.gap,
  },
  quickTileDanger: {
    borderColor: '#F3C1C6',
    backgroundColor: '#FFF9FA',
  },
  quickIconCircle: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickIconCircleDanger: {
    backgroundColor: colors.offlineSurface,
  },
  quickTileLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  diaryCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderLeftWidth: 4,
    gap: space.gap,
  },
  diaryCardPending: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  diaryCardDone: {
    backgroundColor: colors.onlineSurface,
    borderWidth: 1,
    borderColor: colors.online,
    borderLeftWidth: 4,
    borderLeftColor: colors.online,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  section: {
    gap: space.gap,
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
    paddingHorizontal: space.gap,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
  },
  sectionAction: {
    minHeight: 44,
    paddingHorizontal: space.gap,
    justifyContent: 'center',
  },
  infoCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  notifStack: {
    gap: space.gap,
  },
  notifCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 4,
  },
  notifUnread: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
});
