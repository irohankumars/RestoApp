# Phase 5 recovery tracker

## 1. Local baseline — acceptance open

- Added development-only auth stage timing for form validation, invocation, lookup, derivation, verification, transaction, session commit, provider update and route destination. No credentials or identifiers are logged.
- Expo Go restored the previous demo owner session to Overview and Restaurant Pulse after restart. ADB opened More and signed out. Fresh sign-in reproduced the delay: validation 34 ms, lookup 3 ms, password derivation started; no completion in the observed trace. A second attempt also reached derivation after a 2 ms lookup. The earlier eventual owner session proves navigation can succeed. The precise cause within derivation remains unproven. An attempted synchronous alternative was reverted because there was no verified improvement. The existing algorithm and iteration count remain intact.
- Next: use a clean Metro restart, verify the bundle timestamp, then run a bounded comparison of native/emulator password-derivation timing and timer scheduling. Establish successful fresh owner login, waiter login and restart restoration before advancing.
- Standalone retry ended with BUILD FAILED after 17m 51s, after the NDK repair. Ninja failed to create a deeply nested Reanimated C++ output directory. See dist/phase5-native-retry.log. A Windows path-length issue is a hypothesis, not verified. Next: reproduce using a shorter physical checkout path with a single worker, preserve the current workspace and emulator data, then install the APK only if assemble succeeds.
- User action: none identified at this checkpoint.

## 2. Unified identity and tenant scope — gated on 1

Connect real application session/workspace behavior with an explicit backend boundary. Acceptance requires real staging auth, role isolation, restoration, logout and invite/recovery. The previous mocked transport is insufficient.

## 3. Operational backend — gated on 2

Implement remote schema, scoped repositories, transactional claims and history preservation. Acceptance requires independent staging sessions and replay/concurrency tests. Deployment and any real-data migration require the approved review and backup.

## 4. Synchronization and public menu — gated on 3

Wire authenticated subscriptions and reconciliation, offline idempotency and menu publication. Acceptance requires independent clients, interruption tests and stable QR updates. Pages deployment needs approval after review.

## 5. Product functionality — backend-dependent paths gated on 4

Complete reports, localization, notices and authenticated PWA. Verify role-scoped reports, language preferences and cache isolation.

## 6. Release acceptance — gated on prior milestones

Exercise actual owner and waiter operations and verify the standalone APK separately. Prepare release profiles without any paid build.
