import type { Confirmed } from '../profile/contracts.ts';
import type { Identity } from './state.ts';

export function prefillIdentity(person?: Confirmed, patient?: Confirmed): Identity {
  if (!person) return {};
  const details = patient?.personId === person.personId ? patient.fields : undefined;
  return {
    his: details?.his_code ?? undefined,
    name: person.fields.full_name ?? undefined,
    year: person.fields.year_of_birth ?? person.fields.date_of_birth?.slice(0, 4),
    gender: person.fields.gender ?? undefined,
    phone: person.fields.phone_number ?? undefined,
    occupation: details?.occupation ?? undefined,
  };
}
