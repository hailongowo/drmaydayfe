import { refresh } from './index';

afterEach(() => { jest.restoreAllMocks(); });
test('A05 sends only refresh_token to public endpoint, validates pair and active identity', async () => {
  const data = {
    access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 600, token_type: 'Bearer',
    user: { user_id: 8, person_id: 9, role_name: 'PATIENT', is_active: true }
  };
  const fn = jest.spyOn(global, 'fetch').mockResolvedValue({ status: 200, json: async () => ({ message: 'ok', code: '1000', data }) } as Response);
  const env = { name: 'development', origin: 'https://example.test' };
  await expect(refresh(env, 'old')).resolves.toMatchObject(data);
  expect(fn).toHaveBeenCalledWith(env.origin + '/api/v1/auth/refresh-token', expect.objectContaining({ method: 'POST', body: JSON.stringify({ refresh_token: 'old' }), headers: { Accept: 'application/json', 'Content-Type': 'application/json' } }));
  data.user.is_active = false;
  await expect(refresh(env, 'old')).rejects.toThrow('malformed');
});
