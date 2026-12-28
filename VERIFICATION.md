# MVP coverage and verification

| README requirement | Implementation |
| --- | --- |
| Patient registration and authentication | Supabase Auth API, React and Flutter sign-in/register |
| Hospital onboarding and doctor membership | Web forms; authorized administrator verification |
| Patient-initiated linking | Expiring one-time code, optimistic concurrency, provider membership restriction |
| Hospital report upload | Linked patient only; PDF/image header and size checks; AES-256-GCM encrypted storage |
| Digital issuer signatures | Ed25519 canonical payload and SHA-256 file integrity verification |
| Patient locker | Authenticated records and report viewer, web and mobile |
| Temporary access | Random 384-bit token, only hash stored; QR, scope, expiry, optional recipient and use limit |
| Doctor access | Verified active provider; metadata preview does not use a token; retrieval revalidates and consumes |
| Revocation | Backend enforcement; deny deleted/revoked report and consumed/expired credentials |
| Access history | Patient's own report/grant events and authenticated actor events |
| Access denied, tampering, replay | Isolated integration and crypto tests |
| Recovery and interoperability | Account password recovery implemented; managed server key backup required; external ABDM/FHIR and device-bound cryptographic recovery are future scope |

## Interpretation
The test adapter substitutes the remote Supabase data/auth/storage interfaces; no actual production healthcare database or users were accessed. A live Supabase project with reviewed migrations is needed for final remote integration testing. Verification proves data integrity and matching issuer key, not clinical correctness or independent institutional identity. The app does not claim regulatory certification.

## Threat model and design boundary
A patient can authorize a verified doctor for one report. The backend validates JWT, role, resource ownership, expiry, revocation and atomic use count before decryption. Per-report DEKs are wrapped by a server-managed master key; hospital Ed25519 keys are encrypted with the master key. The platform can decrypt, so service compromise can expose plaintext. HTTPS, private storage, backend-only database access, no raw share token persistence and synthetic test fixtures reduce exposure. Production requires dedicated KMS, key versioning/rotation, an encrypted backup and recovery procedure, durable audit retention, independent security review and formal compliance assessment.

## Local verification record — 2026-12-28

- Backend: `npm test` — 6 passed, 0 failed (5 crypto unit tests and 1 synthetic Express workflow test).
- Web: `npm run build` — passed TypeScript and Vite production build; `npm run lint` completed with non-blocking React hook/library warnings.
- Flutter 3.50.4 / Dart 3.14.4: dependency resolution and formatting passed; `flutter analyze` reported no issues; `flutter test` passed all three tests (two mocked patient API tests and one authentication-screen widget test). The dependency lockfile is committed.
- Live Supabase Auth, PostgreSQL RLS/migrations, Storage and native device execution have not been validated. Follow SETUP.md with a new synthetic-data project.

- GitHub Actions: all three jobs (backend, frontend, Flutter) succeeded for code commit `af2bf05bd09e3ddbfbc00c504960edaf3a98d019`. [Workflow results](https://github.com/Bhavik9696/CryptoHealth/actions/runs/52293486039).

## Deployment preparation (2026-12-28)
- Backend: 10 Node tests passed, including production configuration rejection cases. Vercel-style build with synthetic HTTPS API origin passed.
- Flutter analyze and all 3 existing tests passed after adding Android integration test dependencies; native emulator verification is a separate CI job.
- Hosted isolated Supabase staging: schema bootstrap transaction succeeded; SQL verified 8 tables, RLS on all, direct anonymous and authenticated read/update denied, service-role privileges allowed, private medical-reports bucket (20 MiB cap). No real patient records used. Hosted API journey still requires credentials on Render.

- GitHub deployment-prep workflow passed all five jobs, including real PostgreSQL migration/privilege tests and Android emulator patient UI test: https://github.com/Bhavik9696/CryptoHealth/actions/runs/52296723607 . The emulator uses synthetic API responses, not live physical-device or deployed-backend checks.

- Render staging deployed on the free plan; its process-health endpoint and authenticated database/private-Storage readiness check returned HTTP 200. The API-only bootstrap mode intentionally disables browser CORS and password recovery until the exact Vercel domain is verified.
- Vercel import is configured with the real Render HTTPS backend origin; the account requires identity verification before the deployment can complete. No placeholder endpoint was deployed.
- Android debug APK build workflow targets the verified Render staging API. It provides an installable test artifact, not a production-signed store release. QR sharing without a configured web address returns the raw token for manual entry.
