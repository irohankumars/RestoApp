# Phase 5 release checklist

## Delivered in the current increment

- [x] Inspected the Phase 4 local operations, owner routes, Git state, and existing backend foundation.
- [x] Added owner-only local reports with preset restaurant-local periods and live Restaurant Pulse metrics.
- [x] Added an environment-variable template and EAS profiles. The environment variables are configuration placeholders pending production client integration.

## Remaining implementation and verification

- [ ] Custom report dates, CSV export, table and waiter analytics, action alerts, notification delivery, and language coverage.
- [ ] Fast order entry, explicit dietary indicators, bulk availability, and device performance measurements.
- [ ] Supabase production schema, authentication, tenant policies, transactional claims and serving, image storage, realtime reconciliation, and reversible local data migration.
- [ ] Public read-only menu website and authenticated PWA, including session-safe cache behavior.
- [ ] Pilot entitlements, trials, account deletion, privacy and terms drafts, and transactional communications.
- [ ] Staging tests for competing claims, tenant isolation, network interruption, notifications, language and device flows.
- [ ] Signed Android APK and AAB, iOS configuration and native checks, pilot cost review, and onboarding handover.

## External configuration

Deployments require authorized Supabase and Cloudflare project access. Signed Android artifacts require an authorized EAS project and Android signing configuration. Keep privileged secrets in the relevant service settings. The provided EAS profiles configure APK and AAB build targets once signing and project access are in place. Use staging workspaces for deployment verification before pilot use.

Git baseline is the existing local workspace on main. Pilot acceptance remains open until production integration, deployment and signed device verification are complete.
