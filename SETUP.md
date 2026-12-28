# CryptoHealth – run the MVP locally

This repository contains one role-aware React web portal, an Express API, and a Flutter patient app. **Use synthetic records only** until a healthcare security and compliance review is complete.

For hosted deployment, see [DEPLOYMENT.md](DEPLOYMENT.md).

## 1. Database and authentication

Use a **new, isolated Supabase project** for the demonstration. No production database changes are required. In the SQL editor apply these files from `backend/supabase/migrations/` in this exact order:

1. `001_profiles_and_audit.sql`
2. `002_hospitals_and_staff.sql`
3. `003_doctors.sql`
4. `004_patient_links.sql`
5. `007_medical_reports_and_access_grants.sql`
6. `008_api_boundary.sql`
7. `009_storage_guard.sql`

Do not apply every numbered file indiscriminately: 002_fix_table_permissions, 005, 006 and 20260906000001 describe older conflicting schema versions. Existing projects need a reviewed migration, not a reset. The final two migrations make application tables API-only, create the private `medical-reports` bucket, and prevent direct client storage access. Ensure the bucket has no public or authenticated object-read/write policies.

Copy `backend/.env.example` to `backend/.env`. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (or anon key) and `SUPABASE_SECRET_KEY` (or service role key). Generate a 32-byte key once:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Store it as `MASTER_ENCRYPTION_KEY` in backend/.env. Keep a managed backup. Never commit it. Loss means the platform cannot decrypt reports encrypted with that key. The demo uses server-assisted envelope encryption, not patient-controlled end-to-end encryption.

Configure Supabase Auth email confirmation and allow the configured reset redirect URL (e.g. http://localhost:5173/reset-password) in Auth URL Configuration.

## 2. Run backend and web

Node.js 22+ is required. Open two terminals:

```sh
cd backend
npm ci
npm test
npm run dev
```

```sh
cd frontend
npm ci
npm run build
npm run dev
```

API health: http://localhost:5000/api/health. Web portal: http://localhost:5173. Override `VITE_API_URL` with the API origin only (the client adds /api).

## 3. Synthetic end-to-end walkthrough

1. Register a patient, a hospital administrator and a doctor (separate synthetic emails). Complete email confirmation if enabled.
2. Create a separate platform administrator using a normal test registration followed by an **authorized database administrator** setting that specific, verified test account's `profiles.role` to `admin` in the Supabase SQL editor. Never expose an admin signup endpoint.
3. Hospital administrator: Patient linking → register the synthetic hospital and obtain the doctor's user ID from their profile/linking screen → register the doctor.
4. Platform administrator: Provider review → independently confirm hospital registration and doctor license → approve both. Approval in this demo is manual, not government credential verification.
5. Patient: Patient linking → generate a five-minute code. Hospital: enter it and link the patient.
6. Hospital: Upload Report → select the linked patient and a synthetic PDF/image. The backend encrypts and signs it before storage.
7. Patient: Reports → view and verify the document. Sharing → choose the correct record → create a one-time grant, optionally restrict to a specific verified doctor. The QR / link carries the random credential, never the report.
8. Doctor: Open shared report → paste the credential or open the QR link. Sign in as the approved doctor. View the report; successful file retrieval verifies issuer signature and content hash server-side.
9. Repeat the one-time link: denied. Create another, revoke it, and show denial. Create a one-minute share via API and show expiry denial. Check Access History as the patient.
10. Hospital and doctor accounts are distinct from users outside their own membership. Attempting cross-hospital normal report access without a share must fail.

View-only access controls file delivery, not screenshots or saving already-displayed data. Revocation blocks future retrieval; it cannot delete copies already received.

## 4. Flutter patient application

Install Flutter (Dart 3.12.2 or newer within the 3.x range). With backend running:

```sh
cd mobile_app
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=API_URL=http://10.0.2.2:5000 --dart-define=WEB_URL=http://localhost:5173
```

Android emulator uses 10.0.2.2; iOS simulator/web generally use localhost; a physical device needs a reachable trusted API address. Configure CORS for Flutter web if using it. For release builds use HTTPS and a real web URL. Mobile authenticates with the same API, keeps access tokens only in memory, shows real records and audit history, supports hospital linking, in-app PDF/image viewing, verification, expiring QR sharing and revocation. Lost sessions require re-authentication. Do not upload a real medical record for testing.

## 5. Verification and limitations

`npm test` executes Node's crypto unit tests and an isolated Express integration test with a Supabase substitute. It exercises cross-hospital linking, encrypted storage, direct unauthorized access, issuer verification, one-time tokens, replay, expiry, revocation and tampering. The old TS prototype files/tests are retained as historical reference, not part of the running CommonJS implementation. `npm run build` checks web TypeScript and production output. See `VERIFICATION.md` for actual run results.

This is a portfolio MVP, not a production healthcare system. Real deployments need managed key lifecycle/rotation/recovery, independent institution verification, threat modeling and penetration testing, tested Supabase database and Storage policies, malware scanning, durable/separate audit retention, HTTPS, operational monitoring and legal/compliance review. Full ABDM/FHIR/ABHA integrations, caregiver grants, emergency break-glass and platform-independent patient-key recovery are future scope, not simulated as working features.
