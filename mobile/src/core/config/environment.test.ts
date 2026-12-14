import { readEnvironment } from './environment';

test('allows HTTP in development and strips the trailing slash', () => {
  expect(readEnvironment('development', 'http://localhost:8080/').origin).toBe('http://localhost:8080');
});

test.each(['staging', 'production'])('requires HTTPS for %s', name => {
  expect(readEnvironment(name, 'http://example.test').origin).toBeNull();
  expect(readEnvironment(name, 'https://example.test').origin).toBe('https://example.test');
});

test.each([undefined, '', 'ftp://host', 'https://user@host', 'https://host/path',
  'https://host/..', 'https://host?', 'https://host#', 'https://host:65536',
  'https://host:0', 'https://host:abc', 'https://host:/', 'https://host/api/v1',
])('rejects invalid origin %s', value => {
  expect(readEnvironment('development', value).origin).toBeNull();
});

test('never falls back to development', () => {
  expect(readEnvironment('dev', 'https://example.test').origin).toBeNull();
});
