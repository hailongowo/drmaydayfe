import { changes, decodePerson, initialDraft } from './person';

const wire = { person_id: 3, full_name: 'Test', phone_number: '0000000000', gender: 'Nu', date_of_birth: 1992 };
const decode = decodePerson(3);
const person = decode(wire);
const draft = initialDraft(person);

test('year is never an editable date, only a selected local calendar day is sent', () => {
  expect(person.birthYear).toBe(1992);
  expect(draft.birthDate).toBe('');
  expect(changes(person, draft)).toMatchObject({ dirty: false, valid: false, body: {} });
  expect(changes(person, { ...draft, fullName: ' Test ' }).valid).toBe(false);
  expect(changes(person, { ...draft, streetAddress: '  A  ' }).body).toEqual({ street_address: 'A' });
  expect(changes(person, { ...draft, birthDate: '1992-02-29' }).body).toEqual({ date_of_birth: '1992-02-29' });
});

test.each([
  { person_id: 4 }, { person_id: '3' }, { full_name: '' }, { phone_number: 123 },
  { gender: 'Nữ' }, { date_of_birth: '1992-01-01' }, { date_of_birth: 1992.5 },
  { date_of_birth: 0 }, { street_address: {} }, { ward_commune: false },
])('rejects malformed or foreign A12/A13 %j', value => {
  expect(() => decode({ ...wire, ...value })).toThrow();
});

test.each([
  { fullName: '   ' }, { fullName: 'a'.repeat(151) }, { phoneNumber: '' }, { phoneNumber: '123456789a' },
  { gender: 'Nữ' }, { birthDate: '1992' }, { birthDate: '1993-02-29' }, { birthDate: '9999-01-01' },
  { streetAddress: 'a'.repeat(256) }, { provinceCity: 'a'.repeat(101) }, { wardCommune: 'a'.repeat(101) },
])('blocks invalid change %#', value => {
  expect(changes(person, { ...draft, ...value }).valid).toBe(false);
});

test('all seven wire fields are whitelisted, nullable information stays optional', () => {
  const absent = decode({ ...wire, gender: null, date_of_birth: null });
  expect(absent.birthYear).toBeNull();
  const result = changes(absent, {
    fullName: 'a'.repeat(150), phoneNumber: '1234567890', gender: 'Nam', birthDate: '2000-02-29',
    provinceCity: 'a'.repeat(100), wardCommune: 'a'.repeat(100), streetAddress: 'a'.repeat(255),
  });
  expect(result.valid).toBe(true);
  expect(Object.keys(result.body).sort()).toEqual(Object.keys(wire).filter(k => k !== 'person_id')
    .concat('province_city', 'ward_commune', 'street_address').sort());
});

test('decodes avatar_url from backend for P802', () => {
  const url = 'http://10.0.2.2:8080/api/v1/files/avatars/3.jpg?expires=1&signature=x';
  const withAvatar = decode({ ...wire, avatar_url: url });
  expect(withAvatar).toEqual({ ...person, avatarUrl: url });
  expect(decode({ ...wire, avatar_url: null })).toEqual({ ...person, avatarUrl: null });
});
