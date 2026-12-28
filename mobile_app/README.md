# CryptoHealth patient app

See [root setup](../SETUP.md) for backend and Supabase setup. The Flutter application supports patient login/registration/password-reset request, real medical report listing, backend-checked PDF/image viewing, temporary QR grants, revocation, hospital linking and access history.

```
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=API_URL=http://10.0.2.2:5000 --dart-define=WEB_URL=http://localhost:5173
```

Use a reachable development API, or HTTPS for release. Tokens stay in memory; a restart requires signing in again. Reports are fetched only when opened, not bundled or stored as plaintext by the application. Use synthetic records only.
