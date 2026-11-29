import type { Confirmed, HisProfile } from '../profile/contracts.ts';
import type { Identity } from './state.ts';

export function prefillIdentity(person?: Confirmed, patient?: Confirmed, his?: HisProfile): Identity {
  if (!person) return {};
  const details = patient?.personId === person.personId ? patient.fields : undefined;
  const linked = details?.his_code && details.his_code === his?.ma_benh_nhan ? his : undefined;
  return {
    his: details?.his_code ?? undefined,
    name: person.fields.full_name ?? linked?.ho_ten,
    year: (person.fields.date_of_birth ?? linked?.ngay_sinh)?.slice(0, 4),
    gender: person.fields.gender ?? linked?.gioi_tinh ?? undefined,
    phone: person.fields.phone_number ?? undefined,
    occupation: details?.occupation ?? undefined,
  };
}
