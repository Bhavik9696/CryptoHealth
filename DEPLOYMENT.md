# CryptoHealth deployment runbook

**Deploy only to isolated synthetic-data staging.** This project uses server-assisted encryption, a backend-held wrapping key and manual provider vetting. A public portfolio deployment is not a certified medical-record service. Do not upload real patient data; the production security and operational requirements in [SECURITY-DESIGN.md](docs/SECURITY-DESIGN.md) still apply.

## Architecture

Flutter patient app and React/Vercel → HTTPS → Express/Render → Supabase Auth + private PostgreSQL and Storage. The clients receive no service-role credentials, database passwords or encryption keys.

## 1. Supabase

Create a dedicated project, preferably with automatic grants disabled and automatic RLS enabled. Apply the exact migration order in [SETUP.md](SETUP.md), including 009_storage_guard.sql. The service-role client accesses the eight application tables. Anonymous and authenticated database roles are denied table access; report objects stay in private storage. Set Supabase Authentication Site URL and allow-list the specific Vercel URL plus /reset-password, enable email confirmation, and use an authorized SMTP provider for production.

Generate a persistent cryptographically random 32-byte master key with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` **in your own secure terminal**, and place the result in the Render secrets dashboard. Store a separate protected backup. Do not commit it or regenerate it on deploy.

## 2. Render backend

Import the **CryptoHealth repo only** as a Blueprint using `render.yaml`, or create a Node Web Service:
- Root Directory: `backend`
- Node version: 24
- Build: `npm ci --include=dev && npm test`
- Start: `npm start`
- Health check: `/api/ready` (database access and private storage confirmed). `/api/health` is process liveness only.
- Free plan is for a portfolio staging demo, not real production health records. No automatic deployment until manually approved.

Set these values in Render (never source control):
| Variable | Value |
| --- | --- |
| NODE_ENV | production |
| TRUST_PROXY_HOPS | 1, for Render ingress only |
| SUPABASE_URL | HTTPS origin for the isolated Supabase project |
| SUPABASE_PUBLISHABLE_KEY | Supabase publishable or legacy anon key |
| SUPABASE_SECRET_KEY | backend-only Supabase secret or service-role key |
| MASTER_ENCRYPTION_KEY | persistent 64-hex-character key |
| STORAGE_BUCKET | medical-reports |
| CORS_ORIGINS | exact Vercel HTTPS origins (comma-separated, no wildcard or trailing slash) |
| PASSWORD_RESET_REDIRECT_URL | exact Vercel HTTPS origin followed by /reset-password |

For the first backend deployment only, before the Vercel domain exists, set `STAGING_API_ONLY=true` and omit CORS_ORIGINS and PASSWORD_RESET_REDIRECT_URL. This intentionally serves native/CLI API clients with browser access and password recovery disabled. Deploy Vercel using the verified Render URL; then set the exact verified Vercel origin and reset redirect, remove STAGING_API_ONLY, and redeploy Render. This avoids trusting an unverified or placeholder domain.

Do not override Render's PORT. Deploy and require successful `/api/ready`; fail closed on missing credentials, wrong CORS configuration, or public bucket. Verify the real origin in the deploy dashboard rather than guessing the service URL.

## 3. Vercel frontend

Import only CryptoHealth and configure Root Directory `frontend`, Vite preset, output `dist` and Node 24 if available. The checked-in vercel.json handles deep links and restrictive security headers. Add only `VITE_API_URL=https://YOUR-RENDER-SERVICE.onrender.com` (replace with actual verified Render origin; do not include /api). No secret belongs in a VITE_ environment variable. Vercel builds reject localhost, HTTP and missing endpoints. Configure exact Vercel and Render URLs before allowing public staging traffic.

Validate login, direct navigation to /shared and /reset-password, and cross-origin API behavior. Deploying a Vite bundle is not the same as verifying a complete live medical-record journey.

## 4. Android mobile

Set the same HTTPS API and Vercel web origins. The app ID is `me.raibhavik.cryptohealth` (confirm before the first store release). Create your own private upload keystore and configure these environment variables locally or in a protected signing job: `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Release builds no longer fall back to debug signing.

```sh
cd mobile_app
flutter pub get --enforce-lockfile
flutter analyze
flutter test
flutter build appbundle --release --dart-define=API_URL=https://YOUR-RENDER-SERVICE.onrender.com --dart-define=WEB_URL=https://YOUR-VERCEL-SITE.vercel.app
```

For a test APK use `flutter build apk --debug` with the same staging HTTPS defines. Install on an Android emulator or physical device with USB debugging; test login, records, QR-link sharing, revocation and logout. The automated emulator integration uses a synthetic in-memory API and verifies the native Android login and record navigation, not the live provider network. iOS App Store signing and device access require a separate Apple account and macOS workflow.

## 5. Verification and live staging smoke test

GitHub Actions runs backend unit/integration tests, Vite production-mode build, Flutter analyze/widgets/API tests, disposable PostgreSQL schema privilege checks and Android emulator integration. For the live Supabase-to-Render verification, run the following only from a secure environment configured with the dedicated staging project secrets:

```sh
cd backend
ALLOW_STAGING_SMOKE=1 CRYPTOHEALTH_STAGING_API=https://YOUR-RENDER-SERVICE.onrender.com CRYPTOHEALTH_STAGING_SUPABASE=https://YOUR-STAGING-PROJECT.supabase.co node scripts/staging-smoke.js
```

It creates uniquely named synthetic patient/provider/admin accounts in the isolated database, verifies API authorization and Storage, submits a synthetic PDF, checks issuer signature and access replay, and leaves labeled synthetic fixtures for inspection. Never point it at production.

## Real healthcare launch gate

Independent security architecture and penetration testing, managed KMS/versioned key rotation, malware scanning, tested database and Storage restore, provider identity review, MFA, immutable audit retention, operational incident response/monitoring, data retention and applicable legal/privacy/compliance review are prerequisites. The free Render/Supabase setup is a staging demonstration only.

Official deployment references: [Render Blueprint](https://render.com/docs/blueprint-spec), [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite), [Supabase production checklist](https://supabase.com/docs/guides/deployment/going-into-prod), [Flutter Android release](https://docs.flutter.dev/deployment/android).
