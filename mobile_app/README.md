# CryptoHealth patient app

See [root setup](../SETUP.md) for backend and Supabase setup. The Flutter application supports patient login/registration/password-reset request, real medical report listing, backend-checked PDF/image viewing, temporary QR grants, revocation, hospital linking and access history.

```
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=API_URL=http://10.0.2.2:5000 --dart-define=WEB_URL=http://localhost:5173
```

Use a reachable development API, or HTTPS for release. Tokens stay in memory; a restart requires signing in again. Reports are fetched only when opened, not bundled or stored as plaintext by the application. Use synthetic records only.

## Separate MongoDB Android staging variant

The default Supabase-backed mobile app is unchanged. This optional patient-only
variant shares the **isolated synthetic MongoDB web staging account and reports**:
- Web portal: https://cryptohealth-mongo-web.vercel.app
- Backend: https://cryptohealth-mongo-web-api.onrender.com
- Android package: `me.raibhavik.cryptohealth.mongo.staging` (can coexist with the original app).
- The email code is verified by the same backend as the web portal; use the same
  verified email. Providers register and approve reports on the web portal.
- Acknowledge synthetic-only use; never put real medical records in this environment.
  Supabase accounts and records are not migrated into MongoDB.

Build an installable debug-signed test APK locally on Linux/macOS:

```sh
flutter pub get --enforce-lockfile
flutter analyze
flutter test
CRYPTOHEALTH_MONGO_STAGING=1 flutter build apk --debug --dart-define=MONGO_STAGING=true
```

Both flags are required: the environment flag changes Android's application ID
and label, the Dart compile-time flag selects the MongoDB email-code UI and fixed
HTTPS staging URLs. In the Mongo variant, API and sharing URLs are not overridden
by the legacy API_URL or WEB_URL defines. The default build remains unchanged.

GitHub Actions workflow **CryptoHealth Mongo Android staging APK** is restricted
to `mongo-web-staging`. It tests the Flutter code, builds the separate debug APK,
and verifies the package ID before publishing a seven-day artifact. Download and
extract it from the Actions run; install only for synthetic testing. A debug APK
is not a production app-store release, and the artifact is public if the repo is
public. No API credentials or secrets are embedded.

Smoke test on Android with a synthetic patient account: request the email code,
sign in, generate the one-time hospital linking code, have an approved provider
link and upload a synthetic report on the web, refresh the app, view/verify it,
create a temporary QR share, validate from an approved doctor account on the
web, revoke a still-active grant, review Activity, sign out. Check the original
Supabase application remains separately installed and unchanged.
