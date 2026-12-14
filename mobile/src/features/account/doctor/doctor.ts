import { object, RequestError } from '@/core/http/contracts/decode';

export type EmployeeProfile = {
  personId: number;
  branchId: number | null;
};

export function decodeEmployeeProfile(owner: number) {
  return (data: unknown): EmployeeProfile => {
    if (!object(data) || !Number.isSafeInteger(owner) || owner <= 0 || data.person_id !== owner) {
      throw new RequestError('malformed');
    }
    const rawBranch = data.branch_id ?? null;
    if (rawBranch !== null && (typeof rawBranch !== 'number' || !Number.isSafeInteger(rawBranch) || rawBranch <= 0)) {
      throw new RequestError('malformed');
    }
    return {
      personId: owner,
      branchId: rawBranch,
    };
  };
}
