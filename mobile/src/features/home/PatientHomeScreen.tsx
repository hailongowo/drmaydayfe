import { Image, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { notificationTypeLabel } from '@/features/notifications/notifications';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/dates';

import { usePatientHome } from './usePatientHome';

type Props = {
  client: ReturnType<typeof createClient>;
  owner: number;
  onOpenDiary: () => void;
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

function QuickActionCard({
  icon,
  title,
  subtitle,
  badge,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  badge?: number;
  onPress: () => void;
}) {
  return (
    <PressableScale
      scaleTo={0.97}
      containerStyle={styles.quickCell}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.quickCard, pressed && styles.quickCardPressed]}
    >
      <View style={styles.quickTop}>
        <View style={styles.quickIconBox}>
          <Icon name={icon} color={colors.primary} size={22} />
        </View>
        {badge !== undefined && badge > 0 && (
          <View style={styles.badge}>
            <TextBlock variant="caption" tone="onStrong" text={badge > 9 ? '9+' : String(badge)} />
          </View>
        )}
      </View>
      <TextBlock variant="action" text={title} />
      <TextBlock variant="caption" text={subtitle} />
    </PressableScale>
  );
}

export function PatientHomeScreen({
  client,
  owner,
  onOpenDiary,
  onOpenHistory,
  onOpenNotifications,
  onOpenAccount,
}: Props) {
  const {
    loading,
    person,
    eligibility,
    upcomingFollowUp,
    latestVisit,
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
    <ScreenFrame overlay="calm" safeInsets={{ top: 0, bottom: 0 }}>
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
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
              <Icon name="person" color={colors.primary} size={26} />
            )}
          </PressableScale>

          <View style={{ flex: 1, gap: 2 }}>
            <TextBlock variant="caption" tone="primary" text={todayLabel} />
            <TextBlock role="header" variant="compact" text={`${greeting}, ${displayName}`} />
          </View>

          <IconButton icon="refresh" label="Tải lại trang chủ" variant="tinted" onPress={refresh} />
        </View>
      </View>

      {loading ? (
        <StatusPanel state="loading" skeleton="detail" message="Đang tải trang chủ…" />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={refresh} />
      ) : (
        <>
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
            <TextBlock role="header" variant="action" tone="primary" text="Tiện ích nhanh" />
            <View style={styles.quickGrid}>
              <View style={styles.quickRow}>
                <QuickActionCard
                  icon="journal"
                  title="Nhật ký"
                  subtitle="UAS7 & AAS7"
                  onPress={onOpenDiary}
                />
                <QuickActionCard
                  icon="clock"
                  title="Lịch sử khám"
                  subtitle="Hồ sơ & đơn thuốc"
                  onPress={onOpenHistory}
                />
              </View>
              <View style={styles.quickRow}>
                <QuickActionCard
                  icon="bell"
                  title="Thông báo"
                  subtitle={unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Hộp thư của bạn'}
                  badge={unreadCount}
                  onPress={onOpenNotifications}
                />
                <QuickActionCard
                  icon="person"
                  title="Tài khoản"
                  subtitle="Hồ sơ & bảo mật"
                  onPress={onOpenAccount}
                />
              </View>
            </View>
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

          {recentNotifications.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <TextBlock role="header" variant="action" tone="primary" text="Thông báo gần đây" />
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel="Xem tất cả thông báo"
                  onPress={onOpenNotifications}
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
  );
}

const styles = StyleSheet.create({
  heroCard: {
    padding: space.padding,
    borderRadius: radius.card,
    backgroundColor: colors.selected,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.padding,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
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
  quickGrid: {
    gap: space.gap,
  },
  quickRow: {
    flexDirection: 'row',
    gap: space.gap,
  },
  quickCell: {
    flex: 1,
  },
  quickCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 4,
  },
  quickCardPressed: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  quickTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  quickIconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    alignItems: 'center',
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
