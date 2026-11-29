# RestoApp functional recovery

This batch addressed the confirmed legacy layout and private QR destination problems, reinforced the employee workflow and added a local waiter report. The full recovery target remains open. See [FUNCTIONAL_AUDIT.md](FUNCTIONAL_AUDIT.md) for the original 52-workflow inventory and the recovery ledger.

- **Employee management.** Add and Edit use a sticky submission control and dismiss the keyboard on save. Screen confirmation follows a committed write. The service reports invalid and duplicate emails explicitly. Fixture coverage includes creation, editing, deactivation, reactivation and waiter authentication. The reported native failure has yet to be reproduced.
- **Menu QR.** The new payload is generated from the configured public HTTPS origin and the existing stable restaurant token. The mobile browser viewer is read-only. Exports contain restaurant display name/logo and public dish details, including availability, prices and images. All exports are manual snapshots, with no automatic publication or remote runtime integration.
- **Floor Plan.** A legacy-only workspace opens the existing published view with the original table links, live state and summary actions. A restaurant-wide publication still takes precedence. This compatibility path makes no schema or data changes.
- **Reports.** Added completed visits and guest totals grouped by the waiter responsible at closure. Credits follow the stored visit responsibility, not the person who submitted each order.

## Publish a public menu snapshot

1. In the owner app, open **QR Menu → Export menu for publication**. Save the exported JSON using its original filename.
2. Create a Cloudflare Pages static project. In a private staging directory, copy the contents of **public-menu/** and put the snapshot at **menus/<exported-filename>.json**. Include all restaurants intended for that deployment. The published files are public. Export only the menus you intend to display.
3. Deploy the staging directory to Cloudflare Pages. In a browser signed out of RestoApp, open the deployed site's root with **?menu=<filename-without-.json>**. Confirm it displays the intended restaurant. Check that an unknown token displays the unavailable message.
4. Set **EXPO_PUBLIC_MENU_URL** to that deployment's stable HTTPS origin in the app build environment. Rebuild RestoApp, open QR Menu, and export or share the QR. Test it from a separate phone without the app installed before printing.
5. To update the menu, export again and replace that restaurant's snapshot at the same path. Redeploy to the same origin. The QR remains stable because its origin and persisted token remain the same.

Cloudflare project access and a public origin were unavailable for deployment. Supabase Auth, production data and policy verification, automatic menu publication, Realtime operations and reconnect are separate implementation work. Providing environment values alone will not enable these features. Android/iOS installed-device testing also remains open. The audit tracks other pending workflows, including recovery, operating hours, localization and notifications.

No restaurant data was removed or migrated during recovery. Tests used disposable fixtures. Floor Plan redesign and unrelated Phase 5 work remain paused.

## Verification

- TypeScript and ESLint passed.
- SQLite regression coverage exercises local employee creation, login, edit, deactivation and reactivation, QR token stability and export encoding, legacy layout geometry and table identity, publication, waiter report attribution, and core order and service workflows.
- The Chromium public-menu test used intercepted HTTPS fixture responses. It verified anonymous read-only browsing, price rendering, availability refresh and the unavailable state for an unknown token. The OpenPlan3D Chromium regression also passed.
- Android Expo export passed. A native Gradle build, installation, camera scan, OS share sheet and end-to-end device workflow could not be verified in the available environment.

## Independent development follow-up

Added owner-scoped operating-hours preferences with additive SQLite schema version 10, and inclusive custom date ranges for reports. Extended the isolated regression suite for validation, owner scope, employee credentials, menu category and section lifecycle, and price/search behavior. The current public QR path still uses manual snapshots. [EXTERNAL_SETUP.md](EXTERNAL_SETUP.md) records setup steps and the exact continuation order for unfinished source and test work.
