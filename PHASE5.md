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

## Previous floor plan redesign

The unrelated Phase 5 work remains paused. The floor plan now has a full-screen owner editor, draft auto-save, a publication preview, and a shared canvas that composes published sections using the existing restaurant records. Search, filters, stored viewports, quick summaries, and full-screen table details run through the existing authorization and service workflow.

That editor used one section at a time and generated the published section positions. It was superseded by the restaurant-wide OpenPlan3D integration below. Legacy source and SQLite records remain available for a future migration.

## OpenPlan3D replacement

The public upstream is pinned to `laanlabs/openPlan3D@ec71074f872e98a0b1d0832966707ab7c2f22dfe`. RestoApp bundles the upstream Svelte 2D canvas, renderer, project store, room detection, alignment, hit testing, and procedural furniture icons in an offline WebView. The owner editor and read-only Published Plan use the same renderer. `npm run build:floor-editor` regenerates the checked-in HTML bundle. The build embeds upstream MIT, dependency, and font notices. There are no upstream model assets or Three.js dependencies in the bundle.

SQLite schema version 9 stores one draft and one published document per restaurant. The native bridge validates geometry and table and section links. Publishing validates restaurant ownership, retains linked table identities, and creates explicitly configured new operational tables in the publication transaction. The native floor keeps the existing table summaries and service routes. Empty documents contain no walls, rooms, or objects.

The Chromium interaction check runs with `node tests/openplan3d-browser.cjs` when Playwright Core and a Chromium executable are supplied. Set `RESTO_BROWSER_PATH` to the browser executable and, if needed, `RESTO_PLAYWRIGHT_MODULE` to the module path. The test exercises drawing, room naming, openings, undo and redo, furniture placement, table linking, preview, publication messages, and read-only pinch handoff through a simulated native bridge. It writes screenshots to `dist/floor-preview`. TypeScript, lint, SQLite regressions, the Svelte bundle build, and Android Expo export passed. A native Android or iOS run and touch acceptance remain pending. Legacy per-section datasets remain in SQLite and require an explicit migration to be shown by the new renderer. No confirmed disposable device database was available for backup and reset.

## Functional recovery

The recovery batch improved local employee submission and feedback, restored read-only access to legacy published layouts, added a waiter completion report, and replaced the private Menu QR destination with a configurable public HTTPS target and manually publishable static menu. See [FUNCTIONAL_RECOVERY.md](FUNCTIONAL_RECOVERY.md) for deployment and verification steps and [FUNCTIONAL_AUDIT.md](FUNCTIONAL_AUDIT.md) for all workflow statuses. Native acceptance, public deployment, automatic menu sync and connected Supabase operations are open.

## Independent local development

Added configurable operating hours and custom report dates. Expanded independent SQLite coverage. Supabase runtime integration, automatic menu publishing, localization, notifications and remaining local regression coverage are unfinished independent work. See [EXTERNAL_SETUP.md](EXTERNAL_SETUP.md) for the continuation checklist and external verification.

## Phase 5 follow-up

Added the public Pages-to-Supabase read path locally. Authenticated Supabase application sessions, employee provisioning, atomic remote claims, Realtime, reconnect and menu publishing remain implementation work. Localization, notifications, PWA and authenticated pilot acceptance remain open. The standalone build reproduced CXX1101 while configuring the expected Android NDK.
