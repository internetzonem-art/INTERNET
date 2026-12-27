# Internetzone Firestore Security Specification

## Roles & Trust Boundaries
- **Public (unauthenticated)**: Can only `get` `/siteConfig/banner`. Zero access to PII, credentials, requests, payments, work logs, or vault backups.
- **Verified Customer**: Authenticated user with Firebase Auth UID. Can read their own `/subscribers` (matched by verified email or `linkedUid`), create/read their own `/subscriptionRequests` (`status == 'pending'`), and create/read their own append-only `/workLogs`.
- **Bootstrapped Owner Admin**: `request.auth != null && request.auth.token.email_verified == true && request.auth.token.email == 'mkmannaf2@gmail.com'`.
- **Delegated Admin**: Verified user whose UID exists in `/admins/{uid}` (created only by the bootstrapped owner admin).

## Security Invariants
1. Global default-deny rule `match /{document=**} { allow read, write: if false; }`.
2. **All Cloud Vault collections** (`/appVault/*`, `/vaultSubscribers/*`, `/vaultRequests/*`, `/vaultPayments/*`, `/vaultWorkLogs/*`, `/vaultAdBanners/*`) are **strictly `isAdmin()` read and write only**. Zero public or customer access to scrypt hashes, salts, phone numbers, or backup snapshots.
3. No plaintext passwords are ever stored in Firestore. Only `scrypt` hex `salt` and `hash` fields are stored in `/appVault/adminCred` and `/vaultSubscribers/{subscriberId}`.
4. Document IDs are validated (`^[a-zA-Z0-9_\-]+$`, length 1–128) on all parameterized paths to prevent path traversal or injection.
5. `appVault` document IDs are strictly allowlisted to `adminCred`, `siteSettings`, and `meta`.
6. Every Cloud Vault write enforces `incoming().syncedBy == request.auth.uid` for auditability.
7. `vaultSubscribers`, `vaultRequests`, `vaultPayments`, `vaultWorkLogs`, and `vaultAdBanners` validate core required fields, types, enums, and size bounds to prevent malformed or oversized payloads.
8. Top notice banner URLs and ad banner CTA URLs strictly forbid `javascript:` / `data:` links (only `https://`, `http://`, `tel:`, `mailto:`).

## Attack Scenarios Mitigated
- **Unauthenticated dump of admin hash / customer phones**: Blocked (`isAdmin()` requires verified owner email or `/admins/{uid}`).
- **Signed-in non-admin customer reading `/vaultSubscribers` or `/appVault/adminCred`**: Blocked (`isAdmin()` false).
- **Customer self-promoting to admin by creating `/admins/{uid}`**: Blocked (only `isBootstrappedAdmin()` can write `/admins/*`).
- **Spoofed `syncedBy` attribution**: Blocked (`incoming().syncedBy == request.auth.uid`).
- **Malformed/arbitrary `appVault` document spam**: Blocked (`docId in ['adminCred', 'siteSettings', 'meta']`).
