# RestoApp complete diagnostic audit

## Executive summary

The current owner Overview fails after authentication because all five inputs still call SQLite. The reported error is consistent with successful authentication followed by a failing destination. A separate registration, confirmation, or credential failure has not been reproduced for an affected owner. The Supabase-backed Orders screen has working server primitives, but the existing floor publication path cannot create the operational data it needs. The overall restaurant workflow is broken at publication and reporting.

Scope was the current working tree, including uncommitted changes, and the linked RestoApp-Staging project. This was a diagnostic pass. Only audit documentation was edited. All sixteen migration versions matched. No new migration, infrastructure change, or permanent test record was made.

## Screen and route inventory

Status describes the evidence available. Source tracing establishes whether a code path is connected. It does not establish device interaction, visual quality, form ergonomics, or keyboard behavior.

| Route or modal | Data, actions and permissions | Result |
|---|---|---|
| Root layout and index | Secure-store restore, workspace RPC, protected routes, retry and logout | Connected. Prior owner navigation evidence exists. Current cold restore and account switching unverified. AUTH-003 |
| Auth layout and welcome | Guest routes and sign-in/register entry points | Source connected. Current device traversal unverified. |
| Login | Supabase password grant and provider; existing form validation and errors | Invalid credentials verified live. Prior disposable owner navigation passed. Reported new-owner case unverified. AUTH-001 |
| Register | Supabase signup, confirmation notice or authenticated session | Connected. New registration and redirect unverified. AUTH-001 |
| Email confirmation | Provider-managed URL; no dedicated app callback route in route inventory | Delivery previously observed. Confirmation and return-to-app unverified. AUTH-001 |
| Forgot password | Local simulation only | Broken as a recovery workflow. AUTH-002 |
| Setup | Validated form, create_restaurant RPC, workspace reload | Staging RPC exercised in earlier disposable fixtures. Exact new-owner device onboarding unverified. |
| Owner tabs and Overview | Five parallel legacy calls; owner guard | Broken. DB-001 |
| Owner Floor Plan and waiter landing `/server` | Shared renderer reads legacy plan and occupancy | Broken. DB-002 |
| Floor editor | Owner-protected OpenPlan3D route, legacy load/save/publish bridge | Broken persistence integration. Existing visual editor behavior unverified here. DB-002 |
| Orders, waiter Orders, owner/waiter service routes, floor-table-details | RemoteServiceScreen, table selection, menu composer, status movement/cancellation and closure | Partially working. Server fixture passed; route and device use unverified. OPS-001 through OPS-005 |
| Owner/waiter order details | OrderDetailScreen with local order and quantity services | Broken. DB-003 |
| Menu and category/item sheets | Owner-scoped Supabase CRUD, private Storage signed URLs, local pure formatting/filtering helpers | Connected. Staging SQL and public data verified previously. Native uploads and editing unverified. UI-002 |
| Owner More and waiter settings | Workspace identity, theme, logout. Owner links to settings, employees, QR and reports | Main actions connected. Placeholder navigation and theme interactions unverified. UI-001 |
| Restaurant Settings and logo/profile editor | Workspace and owner update RPC, Storage upload and signed read | Staging persistence and waiter denial verified previously. Device edit and logo flow unverified. |
| Operating hours editor | Owner-only read and write RPCs | Staging save/read/clear verified previously. Device flow unverified. |
| Employees, creation, edit, password reset and details sheets | Authenticated Edge Function for create/edit/reset. Tenant-scoped roster and activation RPCs | Backend lifecycle verified previously. Device forms and history replay unverified. SEC-002 |
| QR management | Permanent token, preview linking, save and share actions | Public URL HTTP 200. Native PNG/share interaction unverified. |
| Owner local-menu route | Obsolete CustomerMenuScreen using qr.service | Broken if reached directly. DB-004 |
| Waiter Activity | SQLite waiterDailyActivity | Broken. DB-005 |
| Owner Reports | Date controls call SQLite ownerReport | Broken. DB-005 |
| Notifications | No actionable centre, preferences or delivery pipeline | Missing. NET-002 |
| More modules/[module] and subscriptions | Coming-soon placeholder and disabled subscription row | UI-001. Excluded product scope is not counted as missing functionality. |
| Not found route | Route fallback | Present in source. Runtime unverified. |
| Authenticated web | Expo web export rejected | Blocked by project configuration and absent web session restoration. WEB-001 |

## Authentication and onboarding

| Scenario | Evidence and conclusion |
|---|---|
| New owner registration | `app/(auth)/register.tsx:24` invokes provider registration at `src/lib/auth.tsx:73`. `src/services/staging-auth.service.ts:73` calls GoTrue signup and distinguishes a session from a confirmation-required response. No failing request or affected account status was available. |
| Owner without restaurant | `src/lib/workspace.ts` sends memberships absent to setup, and `app/_layout.tsx:36` allows setup in that state. Existing inactive membership takes the workspace-unavailable route. No confirmed missing-membership rejection for new owners. |
| Owner with restaurant | Earlier disposable owner reached Overview. The current destination is source-confirmed broken independently of Auth. |
| Unconfirmed email | The form shows a check-email message. User previously confirmed SMTP delivery to the registered test inbox. Delivery to a new recipient, current confirmation policy and redirect configuration were not verified. No new message was sent. |
| Active and inactive waiter | Earlier staging sign-in and membership checks showed active waiter access and inactive workspace denial. Existing waiter floor route still fails after a valid session. |
| Invalid credentials | Live staging password grant returned HTTP 400 with invalid_credentials and “Invalid login credentials.” |
| Expired or restored session | Native refresh token is stored in SecureStore. Startup uses GoTrue refresh and clears rejected tokens for selected 4xx responses. Current cold boot and expiry interaction tests were unavailable. |
| Logout and switching | Local token deletion precedes remote logout. A network failure can remove local access before server-side revocation confirms. Web storage is memory-only. |
| Network interruption | RPC fetch has a timeout. The provider can retain an earlier same-user workspace after a failed refresh. No reconnect or foreground reconciliation has been demonstrated. |

## SQLite dependency map

`app/_layout.tsx:14` calls disableLegacyRuntimeAccess. `src/database/database.ts:19–20` makes getDatabase return a rejected promise with the exact screenshot text. `src/repositories/scope.repository.ts:20` propagates it before a legacy query can run. The following are callable routes, not just bundle imports.

| Issue | Entry and call chain | Replacement |
|---|---|---|
| DB-001 | `app/(owner)/owner.tsx:19,24` loadOverview → restaurantService.profile, tableService.floor, menuService.list, operationalOverview, todayReport → readScope → getDatabase | Workspace and remote menu reads exist. service_workspace supplies tables and authorized live items. Missing a complete owner dashboard RPC and published-table contract. |
| DB-002 | `src/features/floor-plan/LiveFloorScreen.tsx:27–28,127` → floorPlanService.live, restaurantPlanService.published and tableSessionService. `src/features/openplan3d/RestaurantPlanEditor.tsx:12` → restaurantPlanService.editor with saveDraft/publish at `src/services/restaurant-plan.service.ts:57–65` | Remote catalog tables and floor document schema exist. Missing versioned save/publish RPC, renderer read mapping and occupancy integration. |
| DB-003 | owner-order/server-order → `src/features/operations/OrderDetailScreen.tsx:7` and QuantityEditor → operations.service.ts:222–253 → readScope/scopedTransaction | Remote quantity and close RPCs exist, but old detail routes need a scoped detail and event query or redirects preserving route intent. |
| DB-004 | local-menu → `src/features/qr/CustomerMenuScreen.tsx:6` → `src/services/qr.service.ts:20` → readScope | Deployed public API exists. Route should delegate to it or be redirected to the same permanent public URL. |
| DB-005 | reports → `app/(owner)/reports.tsx:21` → `src/services/reports.service.ts:39`. Waiter activity → `ServerActivityScreen.tsx:6` → waiterDailyActivity | No remote date-range or own-history aggregation. |
| DB-006 | Older OrdersScreen, TableServiceScreen, OrderComposer, floor DesignScreen, FloorScreen/FloorEditors, legacy auth and employee implementations remain in source. MenuScreen imports pure helpers from legacy menu.service. Shared image controls import media.service. | Treat unreferenced components as retirement candidates only after reverse-reference checks. Separate pure helpers and device media selection from legacy persistence. Preserve independent `src/database/backup.ts` and the verified archive until archival tooling is separate. Local tests execute retired behavior and cannot prove active UI coverage. |

## Supabase integration matrix

| Operation | Schema/backend and authorization | Active client and verification |
|---|---|---|
| Auth, onboarding, workspace | Auth profiles trigger, create_restaurant and read_current_workspace, self/active-member RLS | Connected. Invalid login live; prior owner login and fixture role checks; new account flow unverified. |
| Employee lifecycle | Gateway JWT and user lookup, owner scope, admin Auth API and waiter-membership trigger | Connected. Prior live API lifecycle and rollback activation checks. |
| Profile and hours | Owner RPCs and member workspace read | Connected. Prior staging SQL passed. |
| Menu, categories and Storage | Owner management RPC, archived records, private bucket and published-photo policy | Connected to owner screens. Prior staging menu and delivered signed JPEG verified. |
| Public menu token | Stable token RPC, anonymous publication lookup | Connected and HTTP 200 in this audit. |
| Floor drafts, publication and stable IDs | Catalog and floor document schemas, RLS read grants | Editor remains local. No complete remote persistence/publication path. |
| Table occupancy and assignment | service_workspace and submit_service_order, unique active session and membership guard | Connected to service list. Rollback fixture verified claim and release. Published plan and simultaneous clients unverified. |
| Orders, status, cancellations | Submitted order RPC, server price snapshot, quantity conservation, events and permission checks | Connected in new service screen. Staging fixture passed. Legacy detail routes remain. |
| Closure and billing | Close RPC refuses outstanding items. Billing grouped in client by name and historical price | Closure tested in SQL. Billing/runtime presentation unverified. |
| Waiter history, Pulse and reports | Operational tables can supply inputs | No complete remote query or connected view. |
| Realtime and notifications | No matching product subscription/publication pipeline or notification records | Missing. |

## Findings and required corrections

All fixes below are engineering work unless explicitly marked external. The listed verification is acceptance work after correction.

| ID and severity | Classification and evidence | Correction and acceptance |
|---|---|---|
| AUTH-001 P1 | Potential defect requiring verification. New-owner report lacks actual HTTP/GoTrue error; screen and provider source above prove separate signup, confirmation and destination stages. | Correlate affected request timestamp and sanitized Auth response, confirmation status and redirect hostname; reproduce existing staging disposable account flows after DB-001. Keep signup, unconfirmed account, setup and post-login failures distinguishable. No schema change established. |
| AUTH-002 P1 | Missing implementation. `app/(auth)/forgot-password.tsx` only calls setSubmitted and displays “simulated.” | Implement recovery email request and verified callback/password update. Test complete flow with authorized inbox. |
| AUTH-003 P2 | Incomplete integration. `src/lib/remote-session.ts:17,24–26,45–56` stores only native refresh and clears before revoke; `src/lib/auth.tsx` handles stale workspace separately. | Add authenticated foreground/reconnect reconciliation and clear distinction between local logout and revocation failure. Test two accounts, expiry, failed refresh and cold restore. Web depends on WEB-001. |
| DB-001 P1 | Confirmed source-code defect and user-observed symptom. loadOverview fails as a unit when local readScope rejects. | Add an owner-only day/timezone aggregation over published tables, sessions and order items, then replace all five inputs with remote data. Verify fresh and established owner views with independent counts. |
| DB-002 P1 | Incomplete integration. Both floor renderers and editor persistence enter disabled SQLite; operational snapshot uses active catalog rows without published-document linkage. | Implement versioned draft/publish and published-table mapping in one transaction, with stable tenant IDs, disposition of retired tables and active session safeguards. Preserve renderer interactions. Verify owner publish, waiter read, stale revision and table visibility after reload. |
| DB-003 P1 | Incomplete integration. Old detail route and quantity editor use legacy services although new remote service screen exists. | Route old details to a remote order/session view using explicit IDs. Add authorized history/event reads. Test direct links and back behavior for both roles. |
| DB-004 P2 | Confirmed source-code defect. Old native menu preview route uses blocked local QR service. | Use current public menu API or redirect the existing route. Verify valid/unknown tokens and browser handoff. |
| DB-005 P1 | Missing integration. Waiter history and reports both go through SQLite. | Add owner and waiter SQL aggregations with local-date boundaries, persisted history and immutable attribution. Compare midnight, overnight closure and historical inactive staff fixtures. |
| DB-006 P2 | Incomplete retirement. Runtime guard exists, but routes and imports retain local code and SQLite dependency. | After DB-001 through DB-005, trace reverse imports, isolate archive tools, remove local initialization and replace legacy tests with hosted workflow fixtures. Verify native and web bundles and package tree. |
| OPS-001 P1 | Incomplete integration. `20261130001300_service_workflow.sql:29,99–105` uses active table/section flags, no published membership. A newly onboarded owner cannot populate the service list through the existing editor. | Integrate DB-002 published IDs into reads and claim validation; verify full onboarding-to-first-order and concurrent claims using two independent sessions. |
| OPS-002 P1 | Security and integrity risk. Older callable `20261130000300_claim_restaurant_table.sql` still creates first-item drafts while new screen submits complete orders. New closure rejects drafts at `20261130001300_service_workflow.sql:86–88` and new screen shows submitted items only. | Inventory existing drafts read-only, migrate their state with explicit disposition or expose authorized recovery, then revoke obsolete claim route when callers are gone. Test closed and active compatibility. |
| OPS-003 P2 | Confirmed source-code defect. `RemoteServiceScreen.tsx:60,104–107` generates fresh transition keys and recalculates a pending submission payload from refreshed state. RPC replay checks existing table but does not compare semantic order payload. | Retain exact request and payload, reconcile uncertain results before retry, compare idempotency fingerprints and use stable transition keys. Test response loss after commit and same key with changed payload. |
| OPS-004 P2 | Incomplete implementation. Service screen displays start time rather than a running duration, and billing groups by name and price only. Other waiters see occupancy but no aggregate item counts. | Establish public session summaries and use stable item identity with original price in billing. Test distinct same-name items, repricing, cancellation and server timestamp display. |
| OPS-005 P2 | Potential defect requiring verification. Staging fixture proves sequential replay and closure, not real concurrent claims or UI partial quantity behavior. | Use isolated rollback/database sessions or authorized disposable rows; assert one stable active visit and no duplicate order with competing clients. Verify device flow. |
| SEC-001 P2 | Security risk requiring verification. Client sets service route guards; SQL verifies active membership and restricts private item details. Published photo policy scopes anonymous sign requests to published references. No broad live policy inventory or cross-tenant Storage enumeration was run this pass. | Review effective grants and policies role by role, validate cross-tenant table/menu/storage denial and permitted public photos using authorized fixtures. Keep backend authorization as authority. |
| SEC-002 P2 | Potential defect requiring verification. `supabase/functions/manage-employees/index.ts:20,27–33,57` validates caller and tenant before administrative write. Role/membership change during the network gap was not exercised. | Test concurrent manager deactivation, existing-email handling and revocation semantics; maintain stable IDs and avoid allowing any cross-tenant account edit. |
| UI-001 P3 | Confirmed source condition. `src/features/SettingsScreen.tsx:82–84` shows coming-soon entries; dynamic module screen is explicitly a placeholder. | Hide or label unsupported links consistently without changing primary navigation. Test role-specific and dark/light navigation. |
| UI-002 P3 | Potential defect requiring verification. Keyboard, theme, photo placeholders, modal dismissal, QR share, error states and back behavior not tested on device. | Run signed-in screen checklist on both themes and roles. No database change. |
| NET-001 P1 | Missing implementation. `src/features/management/data.ts` refreshes on focus and local commit only. No authenticated Realtime lifecycle or offline freshness indicators found. | Add tenant-scoped subscriptions, cleanup and reconnect snapshots. Test two devices, missed events, logout/account switching and stale state. Depends on remote operations and OPS-003. |
| NET-002 P2 | Missing implementation. No notification centre or preferences, unread state, dedupe or native push pipeline found. | Add role-scoped persisted notifications and preferences after service events stabilize. Test delivery isolation, unread dedupe and navigation. |
| WEB-001 P1 | Confirmed build failure. `npx expo export --platform web --output-dir dist/audit-web` exited because `app.json` platforms omits web. `src/lib/remote-session.ts:17,26` uses memory-only web credentials. | Enable web deliberately, add secure session restoration and validate native-only surfaces, routing, installability and offline cache boundaries before separate authenticated deployment. |
| DEP-001 P2 | Dependency advisory. npm production audit reported moderate results for expo, @expo/fingerprint and minimatch; zero high or critical. | Review advisories against used paths and Expo-compatible upgrade options, then retest builds. No exploit reproduction attempted. |

## Consolidated verification and correction order

- Staging CLI matched all sixteen migration versions. The existing rollback-only service fixture completed successfully with no reported assertion failures. It covers submitted first order, replay, early closure rejection, partial serving, cancellation and release.
- The public staging menu API returned HTTP 200. Invalid login returned HTTP 400 and the expected Auth error. No device was listed by ADB, so current Expo Go interaction, theme traversal and runtime logs were unavailable. Prior successful records are identified as prior evidence.
- Web export failed at platform configuration. TypeScript and ESLint completed without reported errors. All six Node tests passed, including legacy SQLite and mocked contract coverage. Android JavaScript export passed with 3,758 modules. Export and test results do not establish current device behavior. No standalone Gradle build was attempted.
- First separate authentication and workspace errors from dashboard loading, then replace the Overview calls and complete secure recovery. In parallel, design published floor persistence and authoritative owner/day queries.
- Next connect publication to stable table IDs, close the old draft-claim path safely, and fix order/detail reconciliation. Complete history and reports against those same metrics.
- Then wire authenticated Realtime, recovery and notifications. Enable and validate authenticated web after route portability and session storage are addressed. Retire SQLite last after replacing the remaining active callers. Re-run native interaction and concurrent fixtures before release.

## External blockers

No external action is required to begin the correction cycle. To diagnose a specific reported registration failure, the missing evidence is an affected attempt’s approximate time and exact visible error, or authorized access to its sanitized Auth log. No password or secret is needed. Device verification requires an available Expo Go client. No confirmed SMTP configuration defect was identified.

## Correction checkpoint

- AUTH-001 / DB-001: Overview now calls owner_pulse and displays its loading and error state independently of AuthProvider. Migration 20261130001400 adds the owner-scoped dashboard and provisions the stable public token in the existing restaurant setup transaction. Rolled-back staging assertions passed for an empty workspace, idempotent restaurant creation, token creation and unauthorized dashboard denial. Seventeen staging migration versions match. New-owner email signup and current device authentication were not exercised. Operational table counts use the current active catalog pending the published-floor contract.
- DB-003 / DB-004: Active order-detail links use the Supabase table service data and quantity actions. Closed-order detail remains unavailable. The old native menu route opens the existing public URL after resolving the workspace token. Device interactions are unverified.
- OPS-003: An uncertain submission retains the same table, guest count, lines and request ID until confirmed or definitively rejected. Billing separates distinct menu item IDs. Quantity replay, server payload fingerprints, reconnect and response-loss integration tests remain open.
- Remaining: password recovery needs a validated email/link callback flow; floor persistence needs versioned draft/publish and stable published-table mapping; stranded drafts need audited recovery before old RPC retirement; reporting needs tenant-scoped local-date aggregates; Realtime, notifications and PWA still require implementation; blocked SQLite callers remain in floor and reporting paths. Public Cloudflare deployment and historical archives were not changed.
