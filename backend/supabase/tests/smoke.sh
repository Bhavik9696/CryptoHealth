#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Intentionally refuse any database other than the isolated CI fixture.
: "${PGDATABASE:?}"
: "${PGHOST:?}"
if [[ "$PGDATABASE" != "cryptohealth_ci" || "$PGHOST" != "127.0.0.1" ]]; then
  echo 'Refusing to run migration fixture on a non-CI database' >&2
  exit 1
fi
psql -v ON_ERROR_STOP=1 -f tests/bootstrap.sql
for f in 001_profiles_and_audit.sql 002_hospitals_and_staff.sql 003_doctors.sql 004_patient_links.sql 007_medical_reports_and_access_grants.sql 008_api_boundary.sql 009_storage_guard.sql; do
  psql -v ON_ERROR_STOP=1 -f "migrations/$f"
done
psql -v ON_ERROR_STOP=1 -f tests/assertions.sql
