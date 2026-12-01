# Phase 5 recovery tracker

## 1. Local baseline — acceptance open

- Added development-only auth stage timing for form validation, invocation, lookup, derivation, verification, transaction, session commit, provider update and route destination. No credentials or identifiers are logged.
- Expo Go restored the previous demo owner session to Overview and Restaurant Pulse after restart. ADB opened More and signed out. Fresh sign-in reproduced the delay: validation 34 ms, lookup 3 ms, password derivation started; no completion in the observed trace. A second attempt also reached derivation after a 2 ms lookup. The earlier eventual owner session proves navigation can succeed. The precise cause within derivation remains unproven. An attempted synchronous alternative was reverted because there was no verified improvement. The existing algorithm and iteration count remain intact.
- This legacy login investigation is closed under the Supabase-only decision. Existing emulator data still needs an archive before cutover.
- Standalone retry ended with BUILD FAILED after 17m 51s, after the NDK repair. Ninja failed to create a deeply nested Reanimated C++ output directory. See dist/phase5-native-retry.log. A Windows path-length issue is a hypothesis, not verified. Next: reproduce using a shorter physical checkout path with a single worker, preserve the current workspace and emulator data, then install the APK only if assemble succeeds.
- User action: none identified at this checkpoint.

## 2. Unified identity and tenant scope — independent of legacy login performance

Connect real application session/workspace behavior with an explicit backend boundary. Acceptance requires real staging auth, role isolation, restoration, logout and invite/recovery. The previous mocked transport is insufficient.

## 3. Operational backend — gated on 2

Implement remote schema, scoped repositories, transactional claims and history preservation. Acceptance requires independent staging sessions and replay/concurrency tests. Deployment and any real-data migration require the approved review and backup.

## 4. Synchronization and public menu — gated on 3

Wire authenticated subscriptions and reconciliation, offline idempotency and menu publication. Acceptance requires independent clients, interruption tests and stable QR updates. Pages deployment needs approval after review.

## 5. Product functionality — backend-dependent paths gated on 4

Complete reports, localization, notices and authenticated PWA. Verify role-scoped reports, language preferences and cache isolation.

## 6. Release acceptance — gated on prior milestones

Exercise actual owner and waiter operations and verify the standalone APK separately. Prepare release profiles without any paid build.

## Supabase-only decision — supersedes dual-backend milestones above

Supabase is the sole authoritative runtime target. SQLite is a legacy data source during transition. No new work on SQLite password derivation. Existing SQLite files and history must be preserved until backups are verified and the replacement passes acceptance. Offline operation may cache scoped read data and queue idempotent commands, never assign tables or declare writes committed locally.

1. Preserve and inventory. Android ADB found Expo Go, but run-as denied access to its private database. The repository scan exposed no standalone workspace database. Added an owner-accessible app-private backup using SQLite's online backup API and integrity_check. An actual emulator backup and durable encrypted export/restore rehearsal are still required. Inventory other installations separately. Treat archives as sensitive because they include credential hashes and histories. Never upload legacy hashes, device sessions or real data as part of schema deployment.
2. Establish tenant identity. Replace AuthProvider, guest forms, setup and routing as one integrated change. Use Supabase Auth and secure native token storage. Add server-authorized invitations and activation. Remove the local session fallback only when authenticated remote screens are ready. Preserve operational IDs where valid and map legacy account IDs to verified Supabase users with an explicit review.
3. Replace the repositories and enforce domain invariants. Prepared an additive catalog and floor migration with composite tenant foreign keys and restricted authenticated reads. It is draft SQL and was not applied. Next implement and test the operational/session schema, RPCs and repository callers. No direct operational client writes. Gate floor publication, atomic first-item claims, quantity transitions and reports on role-scoped integration tests.
4. Reconcile and cut over. Validate a snapshot in a disposable environment, check counts and referential integrity, replay representative histories and compare published layouts. Scope every import to an explicitly mapped tenant and make retry idempotent. Require review and backup before any real import. Implement Realtime invalidation and authoritative refresh, bounded retry and offline states; validate independent clients and no duplicate orders.
5. Retire local runtime only after acceptance. Verify signed-in owner and waiter routes, app restart, session closure, daily history, deployments and migration reconciliation. Archive originals and preserve a rollback procedure. Remove obsolete SQLite runtime dependencies and code only after signed-off migration.

### SQLite surface inventory

- Identity and routing: app/(auth), app/index.tsx, app/setup.tsx, app/_layout.tsx, src/lib/auth.tsx, auth.service, auth.repository, restaurant.repository and scope.repository.
- Owner management: employee, restaurant, operating-hours, menu, media, QR, floor, floor-plan and restaurant-plan services and repositories.
- Operational views and reporting: operations, reports and activity services, owner dashboard, waiter activity, table service, order screens and management refresh hooks.
- Legacy data includes account credentials, device sessions, restaurant profiles/memberships, sections/tables, menu/items, both floor-plan formats, orders/items/events, session responsibility/drafts, QR tokens, operating hours and media references. Plan media backups separately.

### Parallel Android verification

The previous Ninja failing directory expands to 262 characters; that is evidence for investigating Windows path length. Started a one-worker build through a temporary short drive mapping. See dist/phase5-short-path-build.log if created. A mapping may still be canonicalized to the original path. If so, use a short physical checkout without deleting or altering the original. No NDK reinstall, security changes or data wipe.

The second additive draft migration adds tenant-linked sessions, orders and quantities with one active visit per table, one draft per visit, request-key uniqueness and quantity conservation. Its read policies intentionally restrict order details to visible sessions. Waiter historical scope, reassignment, shared occupancy, audit events, writes and transactional RPCs still need implementation and behavioral policy tests. Both migrations are unapplied.

### Local validation and cutover evidence

- Passed local PGlite execution of the auth foundation and all three pending migrations. The database used a minimal Supabase Auth fixture. The table-claim RPC limits execution to authenticated users and requires active server membership. It locks the table, checks capacity and menu availability, and writes one visit with one server-priced initial draft item in the same transaction.
- Passed the standalone SQL behavior test for non-member rejection and visibility, over-capacity rejection, request replay, a second claim against an occupied table and first-item persistence. Independent client concurrency, Supabase's Auth/API stack, and app integration remain unverified. No migration was applied to staging.
- The emulator connected and Metro loaded the RestoApp sign-in screen. The standalone package was absent and Android denied `run-as` for Expo Go. The demo sign-in reached password derivation and was still busy on inspection, so the in-app backup was inaccessible. No historical backup or restore has been verified.
- The mapped-drive standalone build exited during Expo React Native autolinking in `android/settings.gradle:32`. It did not reach APK assembly. The equivalent Expo command succeeded from the physical checkout's `android` directory and emitted 8,882 characters of JSON. The SDK's `source.properties` reports NDK 27.1.12297006. The remaining build failure needs separate diagnosis.
- TypeScript, lint and all five existing Node tests passed. AuthProvider and the operational services still call the SQLite-backed repositories. Removing those dependencies is gated on the verified historical archive and signed-in Supabase integration coverage.

### Staging migration checkpoint

- Linked migration history confirmed the original six migrations are deployed to RestoApp-Staging. This supersedes the unapplied status above for those versions.
- Added a seventh migration for authenticated current-workspace lookup and persistent restaurant timezone and logo fields. It uses the caller's existing RLS policies and explicitly grants execution to authenticated users. Existing records default to the app's legacy timezone of Asia/Kolkata. The seventh migration is pending deployment.
- Disposable PostgreSQL tests passed for owner and waiter workspace resolution, cross-tenant scoping, inactive membership behavior and anonymous denial. The authenticated client contract test passed for workspace and first-item table-claim RPC requests. The test uses a mocked HTTP transport.
- The six deployed migrations leave employee provisioning, catalog and floor-plan mutations, order transitions and reporting incomplete. The app still needs secure session persistence, Realtime subscriptions and integrated repository replacements before the runtime cutover. The historical archive and restore rehearsal also remain open.
- Standalone Android compilation is deferred. Use Expo Go for compatible signed-in workflow checks as the remote paths land. EAS Cloud Build is reserved for later APK generation.

### Approved workspace migration and application auth cutover

- Deployed `20261130000400` to RestoApp-Staging after approval. The linked CLI reports seven matching local and remote versions. A live read-only query confirmed authenticated execution and anonymous denial for `read_current_workspace()`.
- The existing login, registration and setup screens call Supabase through AuthProvider. Workspace membership drives the existing role-based destinations. Native session restoration uses a refresh token in Expo SecureStore. Web sessions are memory-only pending secure authenticated PWA session infrastructure.
- The restaurant profile screen reads from the authenticated workspace. Restaurant writes and the rest of the old operational screens still need Supabase implementations. The app entry point blocks legacy database opens. The archived backup helper, historical code and existing data are retained. Legacy management screens may report that their operations have not moved to Supabase.
- Signed-in Expo Go navigation, session restoration and tenant isolation with provisioned staging accounts are still open. The hosted SQL fixture command refused transaction-wrapped inserts in agent mode without consent. Native compilation remains deferred.
- Android JavaScript export completed. Restarted the existing emulator without wiping data, opened the Metro bundle in Expo Go, and observed the Sign in control after a cold restart. This verifies startup to the unauthenticated screen. TypeScript, lint and the five existing Node tests passed during this checkpoint.

### Live staging workflow checks

- Both authorized rollback-only SQL fixtures passed on RestoApp-Staging. A separate read confirmed zero fixture accounts remained. The table test exercises sequential duplicate rejection and request replay. A concurrent-client race still needs testing.
- Both disposable roles passed live Auth password sign-in, authenticated workspace lookup, refresh and logout. The service-role API rejected the fixture membership insert with PostgreSQL 42501. A scoped staging SQL insert provisioned the disposable waiter without changing grants. This setup bypass is for test fixtures only. The Expo Go attempt remained on Sign in, so signed-in navigation and device session restoration are unverified.
- Connected the existing Operating hours editor to owner-scoped Supabase read and save RPCs. The draft migration and an overnight save/read/clear test passed in a rollback-only staging transaction. The migration remains pending deployment and the screen has not passed an end-to-end test. TypeScript and lint passed.

### Restaurant management and employee roster

- Deployed operating hours migration `20261130000500` and verified eight matching versions. Then deployed restaurant profile migration `20261130000600` and employee roster migration `20261130000700` after rollback-only staging checks passed. The linked CLI now reports ten matching versions.
- The existing Restaurant Settings screen calls Supabase for profile and hours writes. It uploads new logos to the private Storage bucket and uses signed URLs for display. Staging SQL verified that owner changes persisted and waiter writes were denied. Device uploads and profile edits still need end-to-end verification.
- The Employees screen reads the authenticated tenant roster. The staging rollback test verified owner roster access, waiter denial and cross-tenant denial. Employee creation, edits, activation and password reset still need remote implementations.
- Submitted the disposable owner credentials through the actual Expo Go form and observed Overview, Floor Plan and Orders tabs. Cold restoration remains unverified because the emulator returned to its launcher during the restart attempt. TypeScript and lint passed after the screen changes.

### Menu and universal QR

- The existing owner Menu and QR Menu screens now call Supabase for menu management and permanent token creation. Item deletion archives the catalog record and retains its foreign key for historical orders. Customer preview opens the configured public URL.
- Staging migration `20261130000800` deployed after rollback-only checks for category ordering, availability propagation, waiter denial and anonymous token reads. The linked CLI confirmed eleven synchronized versions.
- The public viewer now supports responsive light and dark themes, category links, search and dietary filtering. A Pages function test verified the photo signing allowlist and short-lived URL response. Live Pages returned HTTP 503 for a UUID API lookup and HTTP 200 for the fictional static menu. The redesigned viewer and photo signing still require Pages deployment and runtime bindings.
- A second rollback-only test after deployment created an order item, removed its dish and category, and confirmed the order item and QR token were preserved. Wrangler reported no authenticated Cloudflare session.
- After Wrangler authentication, deployed the viewer and function to the existing staging project. Migration `20261130000900` scopes anonymous Storage signing to published references. Live fixture results passed for viewer and API HTTP 200, signed JPEG HTTP 200, denial for an unpublished image path, and an availability change under the same QR URL without redeployment.
- Connected employee activation and deactivation in the existing details sheet. Migration `20261130001000` passed rollback tests for waiter denial and membership routing after deactivation and reactivation, then deployed. Thirteen migration versions match. Device activation remains unverified.
### Employee account lifecycle

- Connected employee creation, name and email editing, password reset, and activation to the existing Employees screens. Accounts are provisioned as waiters for the active owner’s restaurant. Account edits preserve the Auth user ID and activation preserves the membership row.
- Deployed the employee Edge Function with gateway JWT verification and two additive staging migrations. Live requests verified provisioning, waiter sign-in to the assigned restaurant, profile changes, old password rejection, new password acceptance, and anonymous, waiter, and cross-tenant denial. A staging rollback check verified that deactivation removes workspace access and reactivation restores the original restaurant.
- Expo Go interaction and historical service record replay were not verified in this checkpoint.


### Remaining Phase 5 service workflow

- Staging rollback coverage passed for initial five-portion submission, idempotent replay, early closure rejection, four portions served, cancellation of the remaining portion, and table release. Applied migration 20261130001300 after the fixture passed.
- Existing Orders and table service routes use the Supabase-backed operational screen. The screen includes available items, quantity editing, preparation notes, partial status changes, cancellation and billing reference grouped by dish and historical price. The floor plan editor was left intact.
- Device workflows, simultaneous claims, published-floor integration, daily history, Restaurant Pulse, reports, Realtime, notifications, network recovery, PWA and final SQLite dependency cleanup remain open. The user confirmed the historical backup is verified.

### Complete diagnostic audit

See [RESTOAPP_COMPLETE_DIAGNOSTIC_AUDIT.md](RESTOAPP_COMPLETE_DIAGNOSTIC_AUDIT.md) for the route inventory, SQLite dependency chains, staging checks and correction sequence. No application fixes or migration deployments were made during the audit.

### Root-cause correction checkpoint

Replaced Overview's five local reads with the owner Pulse RPC, added atomic menu-token provisioning to setup, and deployed migration 20261130001400 after rollback tests for empty workspace, repeat creation, token creation and unauthorized access. All 17 versions match. Active order detail and old QR preview now use Supabase paths. Order retries retain the original submission payload. See the diagnostic audit for remaining corrections and verification limits.

### Critical corrections checkpoint

- Replaced the simulated recovery screen with a Supabase email request and a callback that verifies a recovery token, validates the resulting Auth identity and updates the password. Dashboard allowlist and template requirements are recorded in EXTERNAL_SETUP.md. Actual email and link delivery remain unverified.
- Connected floor editor revision storage, publication, published viewer, sections and table management to Supabase without changing the editor bundle. New first orders require a published table. Publication retains stable operational IDs and rejects removing a table with an active session.
- Connected draft review, submission and audited cancellation. The old claim RPC is no longer executable by authenticated clients. Read-only staging inspection found zero existing drafts.
- Connected historical order links, waiter history and owner reports to restaurant-scoped, timezone-filtered records. Owner report totals are calculated from completed sessions grouped by local completion date. Device output and midnight boundaries remain unverified.
- Owner Overview uses published table IDs. The linked staging project has 19 matching migrations. The combined deployed rollback fixture passed publication, stable identity, draft isolation, historical order retrieval and draft cancellation. The legacy adapter remains for archival code.

### Expo Go registration and SQLite bundle check

- Launched the existing emulator and Metro from the original workspace. ADB opened the actual Create an owner account form. After correcting an automated password entry mismatch, the form submitted to Supabase and displayed **Error sending confirmation email**. The provider-side SMTP rejection reason was not available. No confirmation bypass or SQL-created replacement account was used.
- Moved UI-only menu, table and image helpers out of legacy service import chains and removed the last database import from the root layout. Legacy code and the historical archive are retained separately from the active route graph.
- Staging Auth logs confirmed SMTP 550 with Resend's testing-recipient restriction for the fresh alias. Expo Go rejected invalid credentials as expected. TypeScript and lint passed. A static traversal of 77 route-reachable files found no SQLite or legacy repository imports after the root layout cleanup. Full device traversal remains pending.

## Final functional completion checkpoint

- Staging HTTPS recovery route deployed. Invalid recovery tokens rejected by the live endpoint. Real email delivery and password change require the staging Reset Password template and allowed redirect documented in EXTERNAL_SETUP.md.
- Native sessions revalidate on foreground and periodically while active. Cold restart, token expiry and account switching still need an integrated regression pass.
- Timed service alert migration adds restaurant thresholds, bounded scanning and event deduplication. Check staging scheduler status before considering background delivery verified.
- Personal notification preferences, authenticated cross-client Realtime delivery, device push registration and delivery, four-table device workflow, and representative SVG performance are still open.

### Recovery and notification verification update

- Live recovery token exchange and password update passed using the disposable waiter account. Supabase returned HTTP 403 on token replay, HTTP 400 for the old password, and HTTP 200 for the new password. The test used an admin-generated link. Email delivery and click-through still require a mailbox-backed staging account.
- Staging migration 20261130002400 adds scoped notification preferences. Expo Go displayed the preference controls. A rollback-only staging test confirmed a disabled cancellation alert was suppressed and re-enabling the category restored delivery.
- Cross-client Realtime delivery and reconnection, push registration and delivery, the integrated four-table scenario, and representative SVG performance remain unverified.
