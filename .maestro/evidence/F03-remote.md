# F03 profile verification

## Contract and migration

- The six self-profile routes are `GET` and `PUT /api/v1/profile/{person,patient,employee}`, as specified in workbook rows 12–17. The JWT subject identifies the account. The account relationship identifies the Person, whose ID also keys Patient or Employee. An HIS code is stored as an opaque string. A supplied `person_id` must match the authenticated Person, including on Person PUT. Patient and Employee routes check the account's current database role. Employee PUT checks that the assigned branch exists.
- An unlinked patient can save local BHYT number and validity date through Patient PUT. The login phone is used by sign-in and password recovery, so changing it through profile PUT returns 403/3106. A patient cannot claim an HIS code through PUT. Profile PUT also rejects changes to administrative fields on HIS-linked records. The mock HIS read still checks patient ownership or assigned doctor, and the remote source returns its own errors.
- Person GET/PUT expose nullable integer `year_of_birth` from F02. A year-only record retains a null `date_of_birth`. Mobile displays the F02 `Khac` gender value and preserves it during unrelated changes. Existing records and encrypted version-1 cache entries can omit the new fields.
- Patient GET/PUT expose nullable, read-only `workplace` from `benhnhan.noi_lam_viec`, per the administrative data dictionary. Fresh databases get the column from `backend/sql/init.sql`. Existing QA databases need the [F03 migration](../../backend/sql/migrations/f03-patient-workplace.sql) in addition to the F02 migration. Legacy Patient rows keep null workplace values.
- Workbook rows 12–17 specify local reads and writes. The A0/A1 designs, patient flow and data dictionary describe HIS as the source for linked administrative fields, including workplace and BHYT. The app-facing HIS route uses the shape proposed in F03 §4 for a local snapshot. Live HIS linking and synchronization and provider-side BHYT verification await an approved upstream interface and an authorized QA environment.

## Stored HIS snapshot

`GET /api/v1/patients/{id}/his-profile` uses the internal Patient ID shared with Person. The response has `ma_benh_nhan` (opaque HIS code), `ho_ten`, `ngay_sinh`, `gioi_tinh`, and `noi_lam_viec`. An absent date, gender, or workplace is null. The application displays **Hồ sơ HIS đã lưu** and keeps the panel result in memory. A failed remote response displays its error without loading the mock fixture.

Patient access requires ownership. Doctor access requires a persisted visit with their Employee/Person ID in `phienkham.ma_bac_si`, joined through the visit's medical record to the requested Patient. Unassigned doctors, foreign patients, and roles without a supported assignment receive 403/3106 before snapshot lookup. An authorized request for an unlinked Patient receives 404/3016, and an absent authorized Patient receives 404/3009. This uses the verified workplace schema.

`npm.cmd run typecheck` and all 315 mobile tests passed. Maven with Java 25 in Docker ran `mvn -B -Dtest=ProfileControllerTest,ProfileServiceImplTest,AccountRecoveryApiTest test` and passed 65 tests. The QA stack passed [27 HTTP checks](F03-api.json) including the persisted visit access query, an unassigned doctor denial and an unlinked patient result. The [linked-patient smoke](../profile-his-remote.yaml) passed on Pixel_8 with the remote APK, showing the stored-data label and the workplace from the QA record. [Maestro log](F03-his-remote.log).

## Executed checks

| Command | Result |
| --- | --- |
| `cd backend; .\mvnw.cmd '-Dtest=ProfileControllerTest,ProfileServiceImplTest' test` | Wrapper exited 1. Sandbox denied creating `C:\Users\ADMIN\.m2\wrapper\dists`. |
| `cd backend; javac '@target/f03-javac.args'` and `java '@target/f03-java.args'` | Compiled current backend sources and both profile test classes with local Java 23 and cached F02 dependencies. Javac exited 0 with an access-denied warning while closing cached `spring-core-7.1.0.jar`. The existing JUnit launcher ran **56 passed, 0 failed**. The project Maven build targets Java 25. |
| `cd mobile; npm.cmd run typecheck` | Passed. |
| `cd mobile; npm.cmd test` | **314 passed, 0 failed**. |
| `cd mobile; npx.cmd --no-install expo export --clear --platform android --output-dir dist/f03-remote` | Android JS bundle exported with remote source, dotenv disabled and `https://qa.example.invalid` as an inert origin. |
| Python PyYAML `safe_load_all` | Parsed both documents in each of the three F03 Maestro YAML files. |
| `docker compose -f backend/docker-compose.yml ps` | Docker denied reading `C:\Users\ADMIN\.docker\config.json` and connecting to `npipe:////./pipe/docker_engine`. |
| `adb devices` and `adb shell pm path com.drmayday.mobile` | Pixel 8 emulator `emulator-5554` was visible and an APK was installed. |
| `maestro --version` | Maestro failed at startup with `NoSuchFileException` for `C:\Users\ADMIN\AppData\Local\mobile_dev\maestro\Logs\…\maestro.log.lck`. |

The coordinator applied the PostgreSQL migration on the QA stack. The first remote Pixel_8 run showed Maestro had dismissed the editor when it hid the Android keyboard. The [corrected remote run](F03-remote.log) completed signup, login, both profile writes, online read-back and a cold offline read of the saved BHYT number. The prior [F03.log](F03.log) records the baseline mock run.

Use the matching F03 APK for each source. Supply the remote flow's unused synthetic phone and disposable password through Maestro environment inputs. The updated mock device run and the two physical-device checks remain pending.

```powershell
maestro test --device emulator-5554 .maestro/profile.yaml
maestro test --device emulator-5554 .maestro/profile-remote.yaml
```
