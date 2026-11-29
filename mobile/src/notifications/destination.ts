import type { Notice, Push, Scope } from './contracts.ts';

type TargetKind = 'appointment' | 'lab_result' | 'prescription';
type Target = {
  type: TargetKind;
  referenceId: string;
  patientAccountId: string;
  assignedClinicianId?: string;
};

export function matchesPush(row: Notice, push: Push) {
  return row.id === push.notification_id && row.type === push.type && row.reference_id === push.reference_id;
}

export function verifiedTarget(scope: Scope, row: Notice, target: Target | undefined): Target | undefined {
  if (row.user_id !== scope.accountId || !target ||
      target.type !== row.type || target.referenceId !== row.reference_id) return;
  if (scope.role === 'benh_nhan' && target.patientAccountId === scope.accountId) return target;
  if (scope.role === 'bac_si' && target.assignedClinicianId === scope.accountId) return target;
}

const targets: readonly Target[] = [
  { type: 'appointment', referenceId: '81', patientAccountId: '41' },
  { type: 'lab_result', referenceId: '82', patientAccountId: '41' },
  { type: 'prescription', referenceId: '83', patientAccountId: '41', assignedClinicianId: '42' },
];

// F08 appointment notifications open EncountersScreen; F17 lab_result opens LabsScreen; F18 prescription opens PrescriptionsScreen.
export function resolveDestination(scope: Scope, row: Notice, remote = false) {
  if (remote) {
    if (row.user_id !== scope.accountId || scope.role !== 'benh_nhan' || !/^[1-9][0-9]*$/.test(row.reference_id)) return 'unverified';
    if (row.type === 'appointment') return 'encounter';
    if (row.type === 'lab_result') return 'lab-result';
    if (row.type === 'prescription') return 'prescription';
    return 'unavailable';
  }
  const target = verifiedTarget(scope, row,
    targets.find((item) => item.type === row.type && item.referenceId === row.reference_id));
  if (!target) return 'unverified';
  if (target.type === 'appointment') return 'encounter';
  if (target.type === 'lab_result') return 'lab-result';
  if (target.type === 'prescription') return 'prescription';
  return 'unavailable';
}
