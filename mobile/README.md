# DrMayDay mobile

F01 implements phone sign-in, a home screen for each seeded role, settings, and sign-out on Expo for iOS and Android. F03 adds the signed-in patient's or employee's self-profile.

## Run

Use Node.js 22.18 or later. From `mobile/`, copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_ORIGIN` to the backend origin, such as `https://dev.example.org`. The app appends `/api/v1` to that origin. Use a trusted HTTPS service reachable from the device. In a development build, an HTTP localhost or private LAN origin also needs platform cleartext support.

```sh
npm install
npm start
npm run check
```

On Windows PowerShell, use `npm.cmd` if script execution is disabled. `npm test` runs the auth tests with Node and can run before dependency installation.

## QA fixtures

Set `EXPO_PUBLIC_AUTH_SOURCE=mock` to start a labeled QA build. Use `remote` for real backend calls. The mock password for every fixture is `Demo-only-41`.

| Phone | Role |
| --- | --- |
| `0900000041` | Bệnh nhân |
| `0900000042` | Bác sĩ |
| `0900000043` | Điều dưỡng |
| `0900000044` | Quản trị viên |
| `0900000045` | Bệnh nhân có dữ liệu liên kết HIS (F03 QA) |

`EXPO_PUBLIC_AUTH_MOCK_SCENARIO` supports `happy` (250 ms), `slow` (2 s), `offline-before`, `offline-after`, `bad-request`, `unauthorized`, `forbidden`, `not-found`, `server-error`, and `malformed`. The proposed email contract is available as a mock fixture only. To test the real credential-error flow with mock data, use the happy scenario with a wrong password or a valid unseeded phone.

On a physical iPhone and Android device, test sign-in for each role, rotate or background during a slow sign-in, then enable airplane mode and relaunch during the session. Sign out from settings, force-quit, relaunch, and open `drmayday://home` or `drmayday://settings` to confirm the sign-in screen remains visible. Use separate builds to exercise the remote API and mock scenarios.

## F02 account recovery QA

Use `EXPO_PUBLIC_AUTH_SOURCE=mock` for simulated SMS, password reset, and password change. Set `EXPO_PUBLIC_RECOVERY_QA=1` to add patient signup to Login. Mock account changes are kept in memory for the current app process. Use an unused QA phone for signup and sign in with the password entered during signup.

The first simulated SMS code is `012345`. It expires after five minutes in mock, and requesting a new code replaces the old code. Set `EXPO_PUBLIC_RECOVERY_MOCK_SCENARIO` to `slow`, `offline-before`, `offline-after`, `bad-request`, `unauthorized`, `forbidden`, `not-found`, `server-error`, or `malformed` as needed. After an unconfirmed password write, return to Login to check the result.

## F03 profile QA

From **Trang chủ → Hồ sơ → Hành chính**, open **Bệnh nhân** or **Nhân viên**. `EXPO_PUBLIC_PROFILE_SOURCE` inherits the F01 source. If set explicitly, it must match `EXPO_PUBLIC_AUTH_SOURCE`.

Use `expo export --clear --platform android --platform ios` when switching sources for a QA export so Metro rebuilds inlined environment values.

- Use the QA patient ending in `0041` to edit app-managed profile fields and BHYT. Select `EXPO_PUBLIC_PROFILE_MOCK_SCENARIO=partial-bhyt` to reject the first patient write after saving person. Retry only the remaining patient section.
- `offline-after-person` and `offline-after` lose the response after committing person or patient, respectively. `uncertain-no-write` loses the patient response without committing. **Kiểm tra lần lưu** reads back the current data. When the earlier request outcome is still unclear, the screen keeps saving disabled.
- The QA patient ending in `0045` and assigned doctor ending in `0042` can view read-only **HIS mô phỏng**. For missing profiles and read failures, use `missing-extension`, `bad-request`, `unauthorized`, `forbidden`, `not-found`, `server-error` or `malformed`. Use `slow` for rotation, backgrounding and duplicate taps. Mock writes are kept in memory during that process.
- Remote keeps the login phone, BHYT, HIS-linked data and employee branch read-only. The employee PUT contract is covered in the QA repository tests.

SecureStore saves the JWT, its scope, the clock checkpoint and the F03 cache key together. F03 uses Expo native AES-256-GCM and ciphertext in the app cache directory. A cache restore requires the original valid session. Offline sign-out removes private access immediately, invalidates the key, and clears the ciphertext. Repeat the airplane-mode cold-start and logout checks on both physical devices.
