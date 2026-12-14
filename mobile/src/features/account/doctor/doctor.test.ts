import { RequestError } from '@/core/http/contracts/decode';

import { decodeEmployeeProfile } from './doctor';

describe('doctor employee profile', () => {
  test('decodes valid branch and nullable branch, rejects wrong owner', () => {
    expect(decodeEmployeeProfile(10)({ person_id: 10, branch_id: 3 })).toEqual({
      personId: 10,
      branchId: 3,
    });
    expect(decodeEmployeeProfile(10)({ person_id: 10, branch_id: null })).toEqual({
      personId: 10,
      branchId: null,
    });
    expect(() => decodeEmployeeProfile(11)({ person_id: 10, branch_id: 3 })).toThrow(RequestError);
    expect(() => decodeEmployeeProfile(10)({ person_id: 10, branch_id: 0 })).toThrow(RequestError);
  });
});
