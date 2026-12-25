import { useIsFocused } from 'expo-router';
import { type ReactNode, useState } from 'react';

import { permits } from '@/core/policy/access';
import { ChangePasswordSheet } from '@/features/account/password/ChangePasswordSheet';
import { PatientSection } from '@/features/account/patient/PatientSection';
import { PersonScreen } from '@/features/account/person/PersonScreen';
import { Logout } from '@/features/account/session/Logout';
import { formatSyncTime, useAccountSnapshot } from '@/features/account/snapshot/useAccountSnapshot';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { useTabMounted } from '@/navigation/useTabMounted';

export default function Account() {
  const { signOut, passwordChanged, client, snapshots } = useActions();
  const { generation, userId, personId, role, expiresAt, tree, phase } = useSession();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);

  const validOwner = userId && personId && role === 'PATIENT'
    ? { userId, personId, role, expiresAt }
    : undefined;

  const { snapshot, persist } = useAccountSnapshot(
    snapshots,
    validOwner ?? { userId: 0, personId: 0, role: 'PATIENT', expiresAt: 0 },
  );

  if (!mounted || phase !== 'active' || !permits(tree, 'A')) return null;
  const logout = <Logout onPress={signOut} />;
  if (!personId || !validOwner) return logout;

  const renderPersonScreen = (extraSections: ReactNode, onRefreshExtra?: () => void) => (
    <PersonScreen
      key={generation}
      owner={personId}
      client={client}
      fallback={snapshot?.person}
      savedAt={snapshot?.syncedAt ? formatSyncTime(snapshot.syncedAt) : undefined}
      onSynced={person => persist({ person })}
      extraSections={extraSections}
      onRefreshExtra={onRefreshExtra}
      onOpenPassword={() => setPasswordOpen(true)}
      logout={logout}
    />
  );

  const accountContent = (
    <PatientSection
      key={`pat-${generation}`}
      owner={personId}
      client={client}
      fallback={snapshot?.patient}
      onSynced={patient => persist({ patient })}
      renderBackground={(card, refreshPatient) => renderPersonScreen(card, refreshPatient)}
    />
  );

  return (
    <ChangePasswordSheet
      key={`pw-${generation}`}
      client={client}
      visible={passwordOpen}
      onClose={() => setPasswordOpen(false)}
      onChanged={() => {
        setPasswordOpen(false);
        passwordChanged();
      }}
      background={accountContent}
    />
  );
}
