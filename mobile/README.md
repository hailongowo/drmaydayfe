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

## F02 account recovery

An administrator provisions remote patient accounts. Sign in with a phone number or username. Forgot password and reset use SMS from the configured backend provider.



## F03 profile

From **Trang chủ → Hồ sơ → Hành chính**, open **Bệnh nhân** or **Nhân viên**.


- `offline-after-person` and `offline-after` lose the response after committing person or patient, respectively. `uncertain-no-write` loses the patient response without committing. **Kiểm tra lần lưu** reads back the current data. When the earlier request outcome is still unclear, the screen keeps saving disabled.
- Remote saves local administrative and BHYT entries for an unlinked patient through the profile API. The login phone, workplace, HIS-linked patient fields, and employee branch are read-only in the form. The employee PUT contract is covered by the backend and mobile repository tests.
- [Remote F03 Maestro flow](../.maestro/profile-remote.yaml) uses a provisioned synthetic patient to check a year-only profile, separate Person and BHYT writes, and a cold offline read. Apply the [F03 workplace migration](../backend/sql/migrations/f03-patient-workplace.sql) before running a QA backend against an existing database.
- The separate HIS snapshot view is available in internal fixtures.

SecureStore saves the JWT, its scope, the clock checkpoint and the F03 cache key together. F03 uses Expo native AES-256-GCM and ciphertext in the app cache directory. A cache restore requires the original valid session. Offline sign-out removes private access immediately, invalidates the key, and clears the ciphertext. Repeat the airplane-mode cold-start and logout checks on both physical devices.

## F24 admin and permissions

Sign in with an administrator account to manage users, staff branches, roles and role permissions. Existing QA databases need the [F24 migration](../backend/sql/migrations/f24-admin-users-rbac.sql) after F23. The remote build uses the signed-in role and `GET /api/v1/roles/{role_id}/permissions` where the backend allows that read.

Run [the F24 remote Maestro flow](../.maestro/admin-users-rbac-remote.yaml) with the fixture values listed in its header.

## Remote feature availability

The remote build uses the backend team’s API. Public screening, standalone intake and patient directory, dynamic templates, questionnaires and notifications remain in development fixtures. Staff can enter the patient’s internal ID when creating a medical record. The [cutover plan and status](../plans/backend-api-cutover.md) lists the changed routes and release checks.
