# RestoApp external setup and acceptance

## 1. Implementation completed and locally verified

The development app uses SQLite. Its menu QR can point to a static Cloudflare Pages viewer through EXPO_PUBLIC_MENU_URL. Test suites operate on disposable fixtures. The public browser test intercepts HTTPS responses and does not contact a live project.

From the workspace, run npm ci, npm run typecheck, npm test, and npm run lint. To verify Android JavaScript and assets, run npx expo export --platform android.

## 2. Implementation completed but awaiting external integration or native verification

### Deploy the current public menu viewer

**Staging deployed and verified.** Cloudflare Pages serves the public menu at [restoapp-staging.pages.dev](https://restoapp-staging.pages.dev). The Git deployment uses `main`, framework preset `None`, build command `exit 0`, output directory `public-menu`, and the repository root. The static viewer requires no Pages environment variables.

The ignored local `.env.local` sets `EXPO_PUBLIC_MENU_URL=https://restoapp-staging.pages.dev`. The app's QR URL helper produced the expected [fictional staging menu URL](https://restoapp-staging.pages.dev/?menu=staging-demo). Anonymous Chromium verification returned HTTP 200 for both the page and its menu JSON and confirmed that the restaurant name, a dish, and the unavailable-item label rendered. A physical QR scan was outside this verification.

To publish another approved menu snapshot to the existing staging project, use the following steps and retain the same origin.

1. Create a Cloudflare Pages project for disposable staging menus or obtain deployment access to an existing staging project.
2. In the owner app, select QR Menu, then Export menu for publication. Keep the original JSON filename. Use a menu approved for anonymous access.
3. Copy public-menu/ into a staging directory and place the export in its menus/ subdirectory. Deploy that directory as the static project output. Keep _headers beside index.html.
4. Visit the actual deployed HTTPS origin with ?menu=<token from the filename>. Verify that the browser needs no RestoApp login and that an unknown token yields an unavailable state.
5. Set EXPO_PUBLIC_MENU_URL to the origin without a path and rebuild. Scan the QR with a separate phone. Change a fixture dish and republish its snapshot under the existing name. Verify the same QR resolves to the updated menu.

This procedure uses the manual snapshot implementation. Automatic publishing is listed separately below.

### Run the native acceptance checks

1. Install a supported JDK and Android SDK with platform tools, or use an authorized Android development environment. Set ANDROID_HOME to the SDK directory and put its platform-tools directory on PATH.
2. Start a disposable emulator or connect a test phone with debugging enabled. Run adb devices and confirm it shows an authorized device. Use a macOS/Xcode environment for iOS simulator checks.
3. Run npm ci and npx expo run:android against the disposable install. Use fixture accounts and back up any pre-existing database before testing migrations.
4. Register and configure a restaurant. Test opening-hours save, validation, overnight hours, and clearing. Check that an order can still start outside those hours.
5. Create a waiter through both Add Employee entry points. Check keyboard behavior, duplicate and invalid email, confirmation, refresh, email edit, password reset, deactivation and reactivation. Capture exact error/build details if the reported Add Employee failure recurs.
6. Verify category lifecycle, food images and edits, profile, sections/tables, custom report dates, appearance after restart, and local persistence. Open both new and legacy published layouts. Verify waiter selection, order submission, preparation, partial serving, cancellation, and closure.
7. On a real phone, verify menu QR display, PNG saving/sharing and customer camera scan. Use a second customer device without the app for anonymous access.

## 3. Implementation genuinely blocked by an external dependency

Live staging verification requires authorized Supabase project access, test inboxes, a valid deployed origin, and independent clients. No staging migration or auth callback was configured or verified in this workspace.

When the remote integration is ready:

1. Select a disposable Supabase project and authorize migration application. Review the migration diff before applying it. Use the Supabase CLI linked to that staging project for deployment. Do not point it at a live restaurant project.
2. Configure EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in the staging build environment. Keep server credentials in the hosting provider's secret store. Never place service-role keys in Expo public variables.
3. Configure exact invitation and recovery callback URLs from the finished app integration in the staging auth redirect allowlist. These callbacks are still unimplemented, so exact route values are pending.
4. Create two fixture restaurants with isolated staff. Check owner, waiter, anonymous menu and inactive-member access. Test invite and recovery email delivery, public image reads and forbidden writes across tenants.
5. With two authenticated clients, race first-item claims for one table, disconnect during a write, reconnect, and verify a single visit, no duplicate orders, and consistent table/order status on both clients. Verify an owner menu change reaches the public viewer without changing its QR.

### Continuation checklist for unfinished independent work

The following work is locally implementable. It is outside the three completed or externally blocked classifications and must be finished before acceptance.

1. Next task: build and locally test the remote authentication/session adapter, owner setup and invite/recovery callbacks. Keep the SQLite service path for local development.
2. Finish restaurant-scoped repositories, RLS, operational mutations including atomic claims, image storage, Realtime, and idempotent queue/outbox reconciliation. Add local database and mocked transport tests.
3. Replace manual snapshots with authenticated automatic menu publishing and a public endpoint. Add image synchronization, retry and persisted publication status, and a Pages configuration for the live data path.
4. Implement native localization and notification infrastructure. Subscriptions are deferred.
5. Finish independent fixture coverage for employee role transitions, food deletion policy and media lifecycle, table lifecycle, full cancellation and preparation, time boundaries, offline reconciliation, and component behavior. Review native screen handlers outside the paths touched in this batch.

## Live Supabase staging checkpoint

**Staging authentication email delivery — PASS.** One signup request created the authorized test Auth user and recorded a confirmation send. The recipient confirmed that the email arrived in Gmail. The test user has zero restaurant memberships. Resend's provider-side SMTP acceptance response was not independently visible in the available logs.

CLI 3.4.0 connected to RestoApp-Staging, project ref ckzeinwmexblwgxqlyuo. The CLI labels the primary environment of that project production. The explicit project ref was used on every hosted command. After migration history inspection, SQL review and dry runs, the foundation, public menu and private restaurant image migrations were applied. The app's ignored .env.local contains the staging URL and publishable key only. The QR owner screen can check the published-menu RPC.

Live smoke results: Auth health HTTP 200; unknown menu token HTTP 200 with a null result; anonymous direct menu listing HTTP 401; anonymous menu publishing HTTP 401. Catalog checks confirmed four RLS-enabled tables, RPC grants, and a private bucket with three policies. The earlier catalog smoke attempt invoked the RPC as the CLI read-only role and was denied. The corrected catalog query inspects privileges, and the real anonymous request verifies the callable API.

To repeat the catalog check, run supabase db query --read-only --remote=ckzeinwmexblwgxqlyuo --file tests/supabase-staging-smoke.sql. To check migration history, run supabase migration list --remote=ckzeinwmexblwgxqlyuo. If using another workstation, set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in its ignored app environment. No service-role key belongs in Expo configuration.

Still pending: app authentication/session routing, employee provisioning and delivery callbacks, authorized fixture accounts and cross-tenant tests, image upload integration, authenticated menu publication and update tests, automatic menu sync, public website deployment, atomic remote claims, and Realtime order synchronization. Most are independent coding work. Delivery and customer-facing acceptance require staging inboxes, configured redirects and a public site origin.

## Android emulator verification

The running Medium_Phone_API_37.0 emulator launched RestoApp through its existing Expo Go development workflow. Metro on port 8082 served the Android bundle through ADB reverse. Dismissing the first-launch Expo developer overlay exposed the RestoApp welcome screen.

ADB taps and Back navigation opened the Sign in and Create an owner account screens. A swipe command ran on the registration screen. UI hierarchy inspection confirmed the screens, and PNG captures are available at dist/android-welcome.png, dist/android-sign-in.png and dist/android-registration.png. No account or restaurant data was entered. The app-process Android log check found zero error-level ReactNativeJS or AndroidRuntime lines during the final check. Metro emitted a Router initialRouteName deprecation warning.

Automated launch, touch navigation, UI inspection, screenshots and log checks passed for the Expo Go pre-authentication smoke test. Authenticated flows remain unverified. The earlier standalone native Gradle build attempt failed and was not repeated during this resume.

## Phase 5 follow-up

The repository now includes a Pages Function at functions/api/menu.js. Keep the repository root as the Pages root and public-menu as the build output. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the Pages staging environment before deploying the function. Use the staging project URL and a publishable key. The existing fictional snapshot still loads through its original URL. UUID menu tokens use the same-origin function and Supabase's anonymous token lookup. This change has local fixture coverage. It has not been deployed or verified with a published restaurant menu.

The live menu uses SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Short-lived photo URLs use the same publishable key and a Storage policy restricted to images referenced by published menus. Deploy from the repository root so Pages includes functions/api/menu.js alongside the public-menu output. Wrangler deployed this configuration to the existing RestoApp staging project. Live verification returned HTTP 200 for the viewer, API, and signed JPEG. A fictional dish availability change appeared under the same QR URL without a Pages redeploy.

Standalone Android reproduction: run android/gradlew.bat app:assembleDebug -PreactNativeArchitectures=x86_64 --max-workers=1 from the android directory using the wrapper there. Gradle reached application configuration and failed with CXX1101 because the installed NDK 27.1.12297006 directory had no source.properties. Inspect or repair that exact side-by-side NDK installation and confirm the project-required Build Tools 37.0.0 before retrying. The local build log is under dist/phase5-native-build.log.

## Phase 5 continuation

SDK Manager installed NDK 27.1.12297006 and verified its source.properties revision. A one-worker standalone retry progressed past CXX1101 into Expo project configuration. See dist/phase5-native-retry.log for the build outcome. On the API 37 emulator, Expo Go reached Sign in and accepted input for the seeded local demo owner. Dashboard navigation was not observed during the signed-in check.

A staging Auth transport now implements signup, sign-in, token refresh, sign-out, workspace creation and authenticated menu publication against the existing RPCs. The transport is covered by mocked tests and is not wired into the SQLite-backed app session or automatic menu publication. No migrations or deployments were performed.

### Password recovery staging setup

In RestoApp-Staging, open Authentication → URL Configuration → Redirect URLs and add https://restoapp-staging.pages.dev/auth/reset-password. Under Authentication → Email Templates → Reset Password, set the recovery link to <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}">Reset password</a>. Keep the existing confirmation template and SMTP settings. Use an authorized inbox to verify delivery, one-time token use, and sign-in with the new password.

## Manual acceptance on your phone

1. Run npm ci and npm start from the original RestoApp workspace. Open Expo Go and scan the Metro QR on the same trusted local network.
2. Verify owner registration, verification and resend, password recovery through your inbox, wrong-password handling, restart, logout and account switching.
3. Verify owner onboarding, restaurant settings and hours, employee provisioning/reset/deactivation/reactivation, menu and availability controls, and the anonymous QR menu.
4. Create a draft, restore it, preview and publish. Verify table IDs survive repeat publication. Test gestures and rendering on a representative 100-object plan.
5. Run four tables with three waiters and separate clients. Verify occupancy conflict handling, orders, partial serving, cancellation, attribution, closure and completed history.
6. Compare Overview and report filters against staging records, including the restaurant-local day boundary.
7. Verify Ready, cancellation and timed alerts, alert preferences, read-state persistence, and reconnection after going offline.
8. Remote push requires a native build with Android FCM or iOS APNs configured for the existing EAS project. Expo Go can exercise in-app alerts. The staging delivery worker, receipt handling and notification tap routing are implemented. Native delivery remains a device acceptance check.

## Native push acceptance

Use a native RestoApp build for this checklist. Expo Go runs the in-app notification centre only.

- Android: link the app package to Firebase, keep the matching google-services.json outside Git, set expo.android.googleServicesFile in the build configuration, and configure an FCM v1 service account credential in the existing EAS project.
- iOS: enable the Push Notifications capability for the existing bundle ID and configure an APNs key in EAS. Keep the private key in EAS credentials.
- On two signed-in devices, enable Push notifications and grant OS permission. Trigger a Ready alert for the responsible waiter and a cancellation alert for the owner. Confirm both recipient routing and ticket/receipt results.
- Tap an alert with the app foregrounded, backgrounded and cold-started. Confirm the matching alert opens in the notification centre and Open table routes to its service screen.
- Disable an alert category, turn off push on one device, and sign out or switch accounts. Confirm the expected suppression, device removal and isolation. Revoke OS permission and reopen the app to exercise automatic registration removal.
- Reinstall or rotate the provider token, then reopen the app. Verify token registration updates and that an old invalid receipt cannot remove a newer token.
- The worker stores provider receipt outcomes. Explicit rate limits retry with bounded backoff. Ambiguous send outcomes are recorded separately to prevent application-level resends after possible acceptance.
- Keep the pg_net schema outside the Data API exposed-schema list. Staging rejects the net profile with HTTP 406/PGRST106.

## Offers & Promotions

Offer scheduling uses PostgreSQL time and the restaurant's configured timezone. Start boundaries are inclusive and end boundaries are exclusive. An overnight interval assigns the after-midnight portion to the previous day. Availability is evaluated at read time, including dish availability.

The existing Pages menu endpoint returns eligible promotions using the permanent menu token. The owner uploads JPEG banners into the private restaurant image bucket under the restaurant's offers namespace. Pages signs eligible image paths for five minutes. The public page checks for updates while visible. Offer edits do not require a Pages redeployment.

Run the local SQL fixture with node tests/offers-database.cjs using a locally installed PGlite module. Set PGLITE_MODULE to its module path if the default .expo/db-check installation is unavailable.

Staging rollout on 2026-12-02 applied migration 20261130002700 and synchronized all 30 migrations. Cloudflare deployed the updated public menu to the existing staging project. The public staging HTML, JavaScript and fictional demo menu returned HTTP 200. An unknown token returned HTTP 404. The rollback-only staging SQL scenario passed draft visibility, BOGO publication, anonymous response projection, eligible dish labeling, waiter read access, waiter write denial, cross-restaurant denial and pause.
