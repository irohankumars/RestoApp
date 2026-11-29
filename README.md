# RestoApp

RestoApp is a local-first restaurant service app for owners and waiters. Customers browse the menu, waiters record and serve orders, and owners monitor operations.

## Start the development preview

Install Node.js 22.15 or newer and Expo Go for SDK 58. Connect the phone and computer to the same network.

```sh
npm ci
npx expo start --go --lan
```

Scan the Expo QR from your terminal. If Expo Go reports an account mismatch, sign in on the computer with `npx expo login` using the same Expo account as the phone. Local restaurant operations require no backend credentials.

| Development account | Email | Password |
| --- | --- | --- |
| Owner | `demo@restoapp.com` | `Demo@123` |
| Waiter | `server@restoapp.com` | `Demo@123` |

The demo restaurant has Indoor and Outdoor sections and a sample menu. Development accounts and seed data are gated from release builds.

## Revised Phase 4 workflow

1. As owner, open **Floor Plan > Design mode**. Choose a section, add tables and reference elements, and arrange them with drag, rotation, size, grid, zoom, and pan controls. Save a draft, preview it, then publish. The owner and waiters see the same published layout on this device.
2. In **More > QR Menu**, preview and export the universal restaurant QR as a print-ready PNG. The identifier stays stable across menu updates. The read-only preview shows active categories, dishes, prices, images, and availability. It uses an app-local link, so use the preview button in Expo Go. Public hosting and access from customer phones are deferred.
3. As a waiter, select any available table and tap **Take order**. Enter the guest count and add the first dish. SQLite atomically opens the visit, records the waiter and start time, and saves the initial draft. Viewing the table has no side effects.
4. Review and submit the draft, or discard it before submission to release the table. Additional orders use the same visit. Waiters can track pending, preparing, ready, served, and cancelled quantities. Owners can transfer an active visit without resetting its timer or history.
5. Open **Consolidated order summary** to read valid, served, remaining, and cancelled quantities across submitted orders. The summary contains no prices or settlement fields. Close the visit after serving or cancelling any remaining portions.
6. **Activity** shows the waiter’s active visits and visits completed on the current restaurant-local day. Earlier completed visits remain in the owner’s history. Overnight visits stay active and accessible.

## Migration and data

SQLite schema version 8 preserves accounts, sections, tables, layouts, menu items, visits, orders, and event histories. It transfers the existing restaurant-wide QR identifier to a one-per-restaurant table and archives obsolete customer request records, including their confirmed-order links, as local migration records. The old request tables and table QR codes are removed. Legacy assignment fields are cleared and kept inert to preserve existing table and layout foreign keys. Active responsibility comes from table sessions, with a participation record for historical access. Prices use integer paise. Password hashes use salted PBKDF2-SHA256.

The future public menu needs Supabase-backed menu and image access and Cloudflare Pages hosting. Neither is configured here. Cross-device operations will need hosted authorization and synchronization.

## Verification and progress

```sh
npm run typecheck
npm run lint -- --max-warnings 0
npm test
npx expo install --check
npx expo export --platform all
```

The SQLite integration test uses a temporary database with Expo-native adapters. It covers an older database upgrade, owner and waiter sign-in, floor draft and publish, stable QR and PNG export, claims, restart persistence, serving and cancellation, transfers, consolidated quantities, daily rollover, and restaurant isolation.

- [x] Phases 1 and 2 local sign-in, restaurant configuration, menu, and theme.
- [x] Phase 3 service lifecycle and quantity history.
- [x] Revised Phase 4 shared published floor, automatic waiter responsibility, universal read-only QR, consolidated summary, and daily waiter activity.
- [ ] Android and iOS device acceptance.
- [ ] Phase 5 reporting, entitlements, performance, and final refinement.
