import { useCallback, useEffect, useRef, useState } from 'react';

import type { EmployeeProfile } from '@/features/account/doctor/doctor';
import type { PatientProfile } from '@/features/account/patient/patient';
import type { Person } from '@/features/account/person/person';
import type { ProfileSnapshotPayload, SnapshotVault } from '@/platform/vault/snapshot';

export type AccountSnapshot = {
  syncedAt: string;
  person?: Person;
  patient?: PatientProfile;
  employee?: EmployeeProfile;
};

export function formatSyncTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function useAccountSnapshot(
  vault: SnapshotVault,
  owner: { userId: number; personId: number; role: 'PATIENT' | 'DOCTOR'; expiresAt?: number },
) {
  const [snapshot, setSnapshot] = useState<AccountSnapshot | undefined>(undefined);
  const currentRef = useRef<AccountSnapshot | undefined>(undefined);

  useEffect(() => {
    let live = true;
    void vault
      .read({ userId: owner.userId, personId: owner.personId, role: owner.role })
      .then(stored => {
        if (!live || !stored) return;
        const parsed: AccountSnapshot = {
          syncedAt: stored.syncedAt,
          person: stored.person as Person | undefined,
          patient: stored.patient as PatientProfile | undefined,
          employee: stored.employee as EmployeeProfile | undefined,
        };
        currentRef.current = parsed;
        setSnapshot(parsed);
      })
      .catch(() => { });
    return () => {
      live = false;
    };
  }, [vault, owner.userId, owner.personId, owner.role]);

  const persist = useCallback(
    (patch: Partial<Omit<AccountSnapshot, 'syncedAt'>>) => {
      const syncedAt = new Date().toISOString();
      const next: AccountSnapshot = {
        ...currentRef.current,
        ...patch,
        syncedAt,
      };
      currentRef.current = next;
      setSnapshot(next);
      const expiresAt = owner.expiresAt ?? Date.now() + 3600_000;
      const payload: ProfileSnapshotPayload = {
        userId: owner.userId,
        personId: owner.personId,
        role: owner.role,
        expiresAt,
        syncedAt,
        person: next.person,
        patient: next.patient,
        employee: next.employee,
      };
      void vault.save(payload).catch(() => { });
    },
    [vault, owner.userId, owner.personId, owner.role, owner.expiresAt],
  );

  return { snapshot, persist };
}
