# DrMayDayBackend
Backend API for DrMayDay project - IT4788

## F02 patient signup

`POST /api/v1/auth/signup` is public. It creates an active patient account and its person and patient records in one transaction. The server selects the `benh_nhan` role by name and returns its configured ID. The response is HTTP 201 with code `1001`. Clients then sign in with the returned local-format phone number. The same normalized phone produces the same signup username, so the existing unique account index also guards concurrent signup attempts. A phone already on file returns HTTP 409 with code `3006`.

Send `full_name`, `phone`, and `password` as strings. The name can contain up to 150 characters. The password must contain at least six characters and fit within BCrypt's 72-byte UTF-8 limit. Optional `year_of_birth` is an integer from 1 through the current year. Optional `gender` accepts `male`, `female`, and `other`. The server normalizes a valid `+84` number to its leading-`0` form.

Fresh databases use [init.sql](sql/init.sql). For an existing database with the pre-F02 schema, apply [the F02 migration](sql/migrations/f02-patient-signup.sql) before running the new application. It adds an optional year of birth and allows the existing gender column to hold `Khac`. A year supplied during signup leaves the exact date of birth unset.
