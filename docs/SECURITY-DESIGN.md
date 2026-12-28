# Prototype security design and production gate

## Key lifecycle and authorized decryption

The MVP deliberately uses backend-assisted decryption. Each report has a randomly generated AES-256-GCM data encryption key, wrapped under a server master key. Hospitals have separate Ed25519 issuer signing keys wrapped under the same master key. A sharing token grants an authorized request, not possession of any encryption or signing key. The verified recipient receives report bytes through HTTPS; they never receive a patient master key or private signing key.

Master key initialization: generate 32 cryptographically secure random bytes, persist outside source control. Use only synthetic data in development. Keep an encrypted backup with controlled recovery and test restoring it separately. Loss of the master key makes existing wrapped keys unrecoverable; an account password reset does not recover it. Losing the patient device does not lose keys in this server-assisted model: authenticate again and create a fresh session. Password reset never discloses the platform key.

The operational production target is separate managed KMS keys for report wrapping and hospital signing, per-environment key identity/version metadata, controlled rewrap and rotation workflows, retired issuer public-key history, and a tested backup/restore and compromise runbook. Introduce these before handling real records; do not rotate the prototype's unversioned key in-place. Stronger patient-held/HPKE key wrapping and private-key recovery require a dedicated threat model and professional cryptographic review.

## Consent and boundaries

A share carries the report ID, authorized role, optional recipient, scope, expiry and use limits. The API checks status when bytes are requested. A successful one-time consumption is atomic on current use count and grant state. Revocation blocks future delivery; it cannot recall bytes already received. View-only limits the UI workflow, not screenshot or device-level saving. There is no emergency bypass or unspecified caregiver role. Those features require explicit recipient identity and consent design, not a universal master token.

## Audit and verification

The application records report reads, sharing outcomes and integrity checks through a backend-only audit table. Client roles cannot write audit rows. An authorized service role can still modify database records; the MVP does **not** claim cryptographically tamper-evident audit retention. A production implementation needs an append-only separate log sink with retention, integrity verification, access controls and alerting. File retrieval fails closed when the required access audit write fails.

Verification authenticates a specific enrolled issuer key and signed file hash. Platform administrator approval represents manual provider vetting, not an integration with any official medical registry or a judgment about medical contents.

## Deployment checklist

- Independently review role/ownership policies with a fresh Supabase project; confirm Storage remains private.
- Configure strong authentication, email verification, MFA for privileged roles, TLS/reverse-proxy settings, no URL logging of share tokens and request rate limiting.
- Scan uploads for malware, isolate PDF rendering, validate allowed content beyond file magic, and establish limits and incident response.
- Perform security and privacy review, key lifecycle implementation and restore drills, and applicable healthcare/privacy compliance assessments.
- Build real ABDM/ABHA and FHIR adapters only with approved accounts, standards mappings and consent requirements. No real healthcare identity, clinical system or data is contacted by this demo.
