# F23 topology verification

## Executed locally

| Command | Result |
| --- | --- |
| `cd backend; .\mvnw.cmd '-Dtest=*Branch*Test,*Room*Test,*Department*Test' test` | Wrapper could not create `C:\Users\ADMIN\.m2\wrapper\dists` (access denied). The Maven POM targets Java 25. |
| `cd backend; python target/f23-backend-tests.py` | Local fallback invoked Java 23 with `javac @target/f23-javac.args` and `java @target/f23-java.args`. Compiled all current backend sources with `-parameters` and ran the six topology test classes using cached dependencies. **121 passed, 0 failed**. Javac exited 0 with a warning about access denied while closing the cached `spring-core-7.1.0.jar`. |
| `cd mobile; npm.cmd run check` | Typecheck passed. **315 tests passed, 0 failed**. |
| PyYAML `safe_load_all` on both F23 flows | Both files parsed as two YAML documents. |
| `docker version --format '{{.Server.Version}}'` | Sandbox denied access to `npipe:////./pipe/docker_engine` and `C:\Users\ADMIN\.docker\config.json`. |

## API and database contract

- `/api/v1/departments` supports POST and GET, with optional `branch_id` on GET. `/api/v1/departments/{id}` supports GET, PUT and DELETE. IDs are strings in JSON. Department POST and PUT require `branch_id` and `name`. An omitted description defaults to an empty string.
- Catalog reads require an authenticated account. Writes require the admin role. Room writes verify that the department belongs to the room's branch. The current employee assignment only references a branch. Existing room move and delete protections use exam-session dependencies.
- Room endpoints and legacy branch-only payloads remain compatible. `department_id` is optional. A rename with the field omitted preserves the link. An explicit JSON null detaches it. An old branch-only move detaches the prior department. An exam-linked room cannot be explicitly reassigned or deleted. Department deletion follows 4.pdf and detaches the rooms through the foreign key while preserving room and exam IDs.
- Remote mobile reads and selects locations and retains its session-scoped offline catalog. The QA mock keeps the existing simulated management controls and dependency behavior. A remote failure stays in the remote source.
- [F23 migration](../../backend/sql/migrations/f23-topology.sql) adds the department table and nullable room link on PostgreSQL 16. For existing QA databases, apply it before running the new backend. Fresh databases include the schema in `backend/sql/init.sql`.

## Coordinator QA

- The final Maven run with Java 25 in Docker passed 121 backend tests, including the branch-dependency regression.
- The [Spring Boot and PostgreSQL HTTP run](F23-api.json) records 28 checks against synthetic data. It covered authentication, admin-only writes, branch filtering, cross-branch assignment rejection, duplicate validation, branch and room dependency errors, and preservation of a detached room and its exam dependency.
- The [remote Maestro run on Pixel_8](F23-remote.log) completed branch → department → room selection, department filtering, offline catalog visibility, and selection reset after changing branch. The coordinator used `maestro test .maestro/topology-remote.yaml` with the fixture IDs and synthetic patient credentials supplied through the local QA runner.
- The updated mock flow is `maestro test .maestro/topology.yaml`. Local checks covered the mock behavior and parsed the updated YAML. Physical Android and iPhone checks remain pending.

## Repeatable migration smoke test

The coordinator ran `psql -v ON_ERROR_STOP=1 -f backend/sql/tests/f23-topology.sql` on a disposable PostgreSQL 16 QA database with the pre-F23 schema. The script exited 0 after applying the migration twice and verifying the original room ID, branch association, and branch/department/room constraints. The current `backend/sql/init.sql` also executed successfully on a fresh database.
