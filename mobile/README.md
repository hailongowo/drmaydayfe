# DrMayDay mobile

F01 implements phone sign-in, a home screen for each seeded role, settings, and sign-out on Expo for iOS and Android. F03 adds the signed-in patient's or employee's self-profile.

## Run

Use Node.js 22.18+ on the 22 line, 24.3+ on the 24 line, or 26+. From `mobile/`, copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_ORIGIN` to the backend origin, such as `https://dev.example.org`. The app appends `/api/v1` to that origin. Use a trusted HTTPS service reachable from the device. In a development build, an HTTP localhost or private LAN origin also needs platform cleartext support.

```sh
npm install
npm start
npm run check
```

On Windows PowerShell, use `npm.cmd` if script execution is disabled. `npm test` runs the auth tests with Node and can run before dependency installation.

## Application builds

Expo SDK 58 uses Android SDK Platform 37 for native Android builds. Regenerate any local native projects generated with an older Expo SDK before rebuilding the app.

DrMayDay uses one backend origin for sign-in and all features. Set the origin before bundling. The same application ID is used across environments.

Local fixture tests can still use the mock adapters. For interactive debugging, set `EXPO_PUBLIC_INTERNAL_FIXTURES=1` when starting Metro in development mode, then restart Metro with a clear cache. This setting has no effect in a release bundle. Existing per-feature source and QA flags have no effect on the app.

## F02 patient signup and account recovery

The sign-in screen offers public patient signup. Use the number shown on the confirmation to sign in. It starts with `0` even when signup used `+84`. Forgot password and reset use SMS from the configured backend provider.



## F03 profile

From **Trang chủ → Hồ sơ → Hành chính**, open **Bệnh nhân** or **Nhân viên**.


- `offline-after-person` and `offline-after` lose the response after committing person or patient, respectively. `uncertain-no-write` loses the patient response without committing. **Kiểm tra lần lưu** reads back the current data. When the earlier request outcome is still unclear, the screen keeps saving disabled.
- Remote saves local administrative and BHYT entries for an unlinked patient through the profile API. The login phone, workplace, HIS-linked patient fields, and employee branch are read-only in the form. The employee PUT contract is covered by the backend and mobile repository tests.
- [Remote F03 Maestro flow](../.maestro/profile-remote.yaml) uses a disposable synthetic signup to check a year-only profile, separate Person and BHYT writes, and a cold offline read. Apply the [F03 workplace migration](../backend/sql/migrations/f03-patient-workplace.sql) before running a QA backend against an existing database.
- **Xem Hồ sơ HIS đã lưu** opens the linked local snapshot through `GET /api/v1/patients/{id}/his-profile`. The patient ID is the internal Person/Patient key. The panel loads online and holds its result in memory. Use [the linked-patient Maestro smoke](../.maestro/profile-his-remote.yaml) with a synthetic linked account and the fixture workplace named in the flow.

SecureStore saves the JWT, its scope, the clock checkpoint and the F03 cache key together. F03 uses Expo native AES-256-GCM and ciphertext in the app cache directory. A cache restore requires the original valid session. Offline sign-out removes private access immediately, invalidates the key, and clears the ciphertext. Repeat the airplane-mode cold-start and logout checks on both physical devices.

## F24 admin and permissions

Sign in with an administrator account to manage users, their assignments, and roles. Existing QA databases need the [F24 migration](../backend/sql/migrations/f24-admin-users-rbac.sql) after F23. The normal remote build loads the signed-in account’s permissions through `GET /api/v1/permissions/me` for mobile navigation.

Run [the F24 remote Maestro flow](../.maestro/admin-users-rbac-remote.yaml) with the fixture values listed in its header.

## F04 public screening

The remote build opens **Sàng lọc** from sign-in and sends only the questionnaire version, screen UUID, and four answers to `POST /api/v1/screenings/red-flags`. Apply the [F04 migration](../backend/sql/migrations/f04-anonymous-screening.sql) to an existing database. The warning and negative continuation work offline. When dialogue confirmation is wired to a QA test number, supply that number in `EXPO_PUBLIC_TRIAGE_EMERGENCY_NUMBER` at bundle time. Use the clinical team's approved number for a release.


[The F04 Maestro flow](../.maestro/patient-triage-remote.yaml) exercises the alert, cancellation, and six-week branch with a disposable patient.
