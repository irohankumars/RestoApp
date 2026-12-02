# RestoApp manual acceptance checklist

Source checkpoint 4225ed5. Use disposable RestoApp-Staging data. P0 critical, P1 operations, P2 usability, P3 visual. Record device/build, role, timezone, time and a bug ID when reporting failures. Keep passwords and tokens out of evidence.

## Testing sequence

Launch and authenticate. Prepare restaurant, waiters, menu and layout. Run the working-day workflow, then reports, alerts, isolation and recovery. Finish performance, themes and native push. Expo Go covers in-app alerts. Use a native FCM or APNs build for remote push.

## Working-day fixture

- **Set up** — Use one disposable owner and three waiters A, B and C. Publish exactly four operational tables T01 (4 seats), T02 (2), T03 (6) and T04 (4). Record existing report totals first and run on one restaurant-local day. Use default prices listed below in the fixture.
- **Arrival** — A claims T01 for 4 and T04 for 3. B claims T02 for 2. C claims T03 for 6. Expect 4 occupied, 0 available, 100% occupancy, 15 current guests, 4 active sessions and 3 distinct responsible waiters.
- **T01** — A submits 3 Idli at ₹80. B submits 2 Medu Vada at ₹95 on the same session. Serve 2 Idli and all 2 vada. Cancel 1 Idli. Expect 5 ordered, 4 served, 1 cancelled, ₹350 reference.
- **T02** — B submits and serves 1 Masala Dosa at ₹145. Expect 1 ordered, 1 served, 0 cancelled, ₹145 reference.
- **T03** — C submits 2 Masala Dosa at ₹145. Serve 1 and cancel 1. Expect 2 ordered, 1 served, 1 cancelled, ₹145 reference.
- **T04** — A submits and serves 2 Idli at ₹80. Expect 2 ordered, 2 served, 0 cancelled, ₹160 reference.
- **Service checkpoints** — After all submissions and before transitions expect 10 gross ordered and 10 pending. Move 2 T01 Idli to Preparing, then Ready, then Serve one. Totals in order pending / preparing / ready / served / cancelled are 8/2/0/0/0, 8/0/2/0/0, then 8/0/1/1/0. Check the Ready alert and later cancellation alerts.
- **Closure** — Try closing with unresolved units once. Resolve every portion, then let each responsible waiter close their tables. Expect 0 occupied, 4 available and no outstanding quantities.
- **Report deltas** — 4 visits, 15 guests, 5 submitted orders, 10 gross ordered, 8 valid and served, 2 cancelled, ₹800 combined reference. Popular portions: Idli 4, Medu Vada 2 and Masala Dosa 2. If all submissions occurred in the same local hour expect 5 orders in that hour.
- **Attribution** — Responsible visits and guests: A 2 / 7, B 1 / 2, C 1 / 6. Submitted orders and valid portions: A 2 / 4, B 2 / 3, C 1 / 1. B’s contribution to T01 must not increase visit or guest totals.
- **Duration and reruns** — Use recorded start/end timestamps for each visit to calculate the average. Compare changes to the baseline when fixtures already exist. Perform race, midnight and new-session tests after this snapshot or on separate fixtures.

## Module counts

| Module | Tests |
| --- | ---: |
| Startup and navigation | 3 |
| Registration and verification | 4 |
| Owner and waiter authentication | 2 |
| Password recovery | 3 |
| Session lifecycle | 3 |
| Restaurant setup and settings | 3 |
| Employee management | 3 |
| Menu categories and items | 4 |
| Availability and photos | 2 |
| Universal QR menu | 2 |
| Floor plan editor | 6 |
| Draft and publication | 3 |
| Published floor plan | 1 |
| Occupancy and guests | 2 |
| Order creation | 3 |
| Preparation and serving | 3 |
| Multi-table collaboration | 1 |
| Consolidated summaries | 1 |
| Closure and reuse | 2 |
| Waiter history | 2 |
| Restaurant Pulse | 1 |
| Owner reports | 2 |
| Notification centre | 2 |
| Timed alerts | 2 |
| Alert preferences | 2 |
| Realtime | 2 |
| Network recovery | 2 |
| Isolation | 2 |
| Floor plan performance | 1 |
| Theme | 1 |
| Native push | 4 |

## Startup and navigation

### RA-001 — App launch

- **Module** Startup and navigation
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Installed Expo Go and Metro

1. Open the latest bundle
2. Sign in
3. Visit Overview, Floor Plan, Orders, Menu and More
4. Return to Overview.

**Expected behavior** — Each tab shows its own screen and preserves the owner workspace.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-002 — App launch

- **Module** Startup and navigation
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Active waiter

1. Sign in
2. Visit Floor Plan, Orders, Activity and Profile
3. Open a table and press Back.

**Expected behavior** — Waiter tabs open. Back returns to the originating screen.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-003 — Overview / More

- **Module** Startup and navigation
- **Priority** P2
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Signed in

1. Open View service orders and View reports
2. Return after each
3. Open Employees, Restaurant Settings and QR Menu from More.

**Expected behavior** — Each shortcut opens the corresponding screen without redirecting to Overview.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Registration and verification

### RA-004 — Welcome → Create owner account

- **Module** Registration and verification
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Unused mailbox-backed fixture

1. Submit blank or invalid fields
2. Correct the entries
3. Submit once and tap again immediately.

**Expected behavior** — Invalid fields are rejected. One signup reaches Check your email.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-005 — Sign in

- **Module** Registration and verification
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Unverified fixture

1. Enter the correct credentials before verification
2. Check the message
3. Try resend twice in quick succession.

**Expected behavior** — Access stays blocked with an email verification message. Resend is rate limited.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-006 — Inbox → branded verification page

- **Module** Registration and verification
- **Priority** P0
- **Environment** Email inbox
- **Account** Owner
- **Prerequisites** Unverified fixture

1. Open the confirmation link and follow its prompt
2. Sign in with the same credentials
3. Reopen the used link.

**Expected behavior** — Confirmation succeeds once. Sign-in reaches Setup or the existing workspace.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-007 — Registration form

- **Module** Registration and verification
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Existing fixture email

1. Submit registration with the existing email
2. Check the destination and existing restaurant afterward.

**Expected behavior** — No second account or restaurant becomes accessible.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Owner and waiter authentication

### RA-008 — Sign in

- **Module** Owner and waiter authentication
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Verified owner

1. Try the correct email with an incorrect password
2. Retry with the valid password.

**Expected behavior** — Invalid credentials are rejected. Valid credentials open the owner workspace.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-009 — Sign in

- **Module** Owner and waiter authentication
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Provisioned waiter

1. Sign in with the assigned credentials
2. Inspect Profile and reachable tabs.

**Expected behavior** — Correct restaurant and role appear. Owner tools are unavailable.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Password recovery

### RA-010 — Sign in → Forgot Password

- **Module** Password recovery
- **Priority** P0
- **Environment** Email inbox
- **Account** Owner
- **Prerequisites** Disposable mailbox-backed account

1. Submit a malformed address, then a valid address
2. Check inbox and open the recovery link.

**Expected behavior** — Malformed address is rejected. Confirmation is privacy preserving. HTTPS page opens.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-011 — Branded reset page

- **Module** Password recovery
- **Priority** P0
- **Environment** Email inbox
- **Account** Owner
- **Prerequisites** Fresh recovery link

1. Continue
2. Try mismatched passwords
3. Enter matching valid passwords
4. Sign in with old and new passwords
5. Reopen the used link.

**Expected behavior** — Mismatch fails. New password works. Old password and used link fail.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-012 — Branded reset page

- **Module** Password recovery
- **Priority** P1
- **Environment** Email inbox
- **Account** Owner
- **Prerequisites** Expired test link

1. Open without a token
2. Repeat with an expired link
3. Observe address bar after load.

**Expected behavior** — Helpful failure appears and sensitive URL values disappear.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Session lifecycle

### RA-013 — Overview

- **Module** Session lifecycle
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Signed in

1. Force-close app
2. Relaunch
3. Background and foreground the app.

**Expected behavior** — Valid session restores and the same workspace opens.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-014 — Profile → Sign out

- **Module** Session lifecycle
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Owner and waiter accounts

1. Sign out as waiter
2. Sign in as owner
3. Switch back to waiter
4. Inspect floor, orders and notifications each time.

**Expected behavior** — Only the current identity and workspace data appear.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-015 — Background and foreground

- **Module** Session lifecycle
- **Priority** P0
- **Environment** Time-dependent
- **Account** Waiter
- **Prerequisites** Staging account with expired or revoked refresh session

1. Reopen after invalidation
2. Try to reach protected tabs
3. Sign in again.

**Expected behavior** — Invalid session requires authentication and protects workspace data.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Restaurant setup and settings

### RA-016 — Restaurant Setup

- **Module** Restaurant setup and settings
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** New verified owner

1. Attempt blank setup
2. Enter a disposable restaurant name and type
3. Save and reopen the app.

**Expected behavior** — One restaurant and owner workspace persist. Overview shows an empty service state.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-017 — More → Restaurant Settings

- **Module** Restaurant setup and settings
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable workspace

1. Edit contact details, address, name, timezone and logo
2. Save
3. Reopen
4. Cancel a subsequent edit.

**Expected behavior** — Valid values persist and cancelled edits are discarded.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-018 — Restaurant Settings → hours

- **Module** Restaurant setup and settings
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable workspace

1. Set opening and closing times for a day, mark another closed, and try an invalid time
2. Reopen.

**Expected behavior** — Valid schedules persist and invalid times are rejected.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Employee management

### RA-019 — More → Employees

- **Module** Employee management
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable workspace

1. Tap Add employee
2. Try invalid values
3. Create three valid waiters
4. Search by name and email.

**Expected behavior** — Each valid employee appears once and can sign in.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-020 — Employees → employee detail

- **Module** Employee management
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable waiter

1. Edit profile and save
2. Reset the waiter password
3. Test old and new passwords on a second client.

**Expected behavior** — Edited fields persist. Only the new password works.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-021 — Employees → employee detail

- **Module** Employee management
- **Priority** P0
- **Environment** Multiple clients
- **Account** Owner
- **Prerequisites** Waiter signed in on second client

1. Deactivate the waiter
2. Attempt service there
3. Verify history as owner
4. Reactivate and sign in again.

**Expected behavior** — Inactive operations are denied, history persists, and reactivation restores access.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Menu categories and items

### RA-022 — Menu → category management

- **Module** Menu categories and items
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable menu

1. Inspect 22 defaults
2. Add a unique category, edit description, reorder, then try the same name again.

**Expected behavior** — Defaults stay unique. New category persists and duplicates fail.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-023 — Menu → Add food item

- **Module** Menu categories and items
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable category

1. Try blank name, missing dietary choice and invalid price
2. Enter a valid name, description, INR price, category and diet
3. Save and edit.

**Expected behavior** — Valid item persists with correct price and classification. Invalid input fails.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-024 — Menu → Search and filters

- **Module** Menu categories and items
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Several dishes

1. Search full and partial names
2. Filter by category
3. Clear both and reopen an item.

**Expected behavior** — Matching items appear and clearing restores the full list.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-025 — Menu → Categories and items

- **Module** Menu categories and items
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Used category and historically ordered fixture

1. Try deleting the populated category
2. Remove the disposable item
3. Inspect closed order history.

**Expected behavior** — Category protection and historical order preservation hold.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Availability and photos

### RA-026 — Menu → Food availability

- **Module** Availability and photos
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable dish

1. Toggle unavailable
2. Confirm in service menu
3. Toggle available and refresh
4. Disable the category separately.

**Expected behavior** — Availability and category state control order eligibility.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-027 — Menu → Edit food item → Food photo

- **Module** Availability and photos
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Reusable staging photo

1. Choose photo and cancel
2. Choose again and save
3. Reopen item and QR menu
4. Replace and remove photo.

**Expected behavior** — Only saved changes persist and all saved photos load.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Universal QR menu

### RA-028 — More → QR Menu

- **Module** Universal QR menu
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable restaurant with an available dish

1. Tap Preview read-only menu
2. Tap Save print-ready PNG and Share PNG
3. Scan it as customer
4. Change the dish price and scan the same code again.

**Expected behavior** — QR stays stable and current menu appears.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-029 — Public QR menu

- **Module** Universal QR menu
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Customer
- **Prerequisites** Valid staging QR

1. Open anonymously
2. Search, browse categories and test dietary filters
3. Try a malformed menu token in another tab.

**Expected behavior** — Valid published data is readable. Invalid token shows an error state. No private data or ordering controls appear.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Floor plan editor

### RA-030 — Floor Plan → Edit Layout → Draw

- **Module** Floor plan editor
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable draft

1. Choose Rectangle and drag
2. Set width and height to 17 and 33
3. Confirm
4. Draw a wall near an endpoint, then draw a circle and Cancel.

**Expected behavior** — Dimensions are exact, walls snap where applicable, and Cancel discards the circle.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-031 — Edit Layout → Text

- **Module** Floor plan editor
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable draft

1. Add text
2. Enter Kitchen
3. Confirm
4. Select it, drag it, resize it, then delete it.

**Expected behavior** — Text uses floor coordinates and responds to each transformation.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-032 — Edit Layout → Items

- **Module** Floor plan editor
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable draft

1. Insert each visible table capacity and Custom table
2. Insert each available fixture
3. Check sizes, capacity and chairs
4. Rename a table.

**Expected behavior** — Each item appears once and table data edits persist. Chairs stay attached.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-033 — Edit Layout → Select

- **Module** Floor plan editor
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Several objects

1. Select one object
2. Drag, use resize handle and edit rotation
3. Enable Multi-select and move two items
4. Copy, Paste, Delete, Undo and Redo.

**Expected behavior** — Transforms apply to the selection. Copies get new identities. Undo and redo restore prior geometry.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-034 — Edit Layout → canvas

- **Module** Floor plan editor
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Several objects

1. Pan, pinch around a visible corner, use Zoom in, Zoom out and Fit to screen
2. Repeat while in Select.

**Expected behavior** — Grid and plan move together. Focal point stays stable. Navigation gestures avoid accidental drawing.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-035 — Overview → Add table

- **Module** Floor plan editor
- **Priority** P2
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Existing section

1. Open quick action
2. Try empty name and invalid seats
3. Create valid catalog table and return.

**Expected behavior** — Valid entry persists. Quick action and Back preserve navigation.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Draft and publication

### RA-036 — Edit Layout

- **Module** Draft and publication
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Owner and waiter on same restaurant

1. Confirm an edit
2. Wait for Draft saved
3. Close and restart app
4. Reopen editor and view Preview
5. Inspect waiter map.

**Expected behavior** — Draft restores exactly. Preview is read-only and waiter still sees prior publication.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-037 — Edit Layout → Publish

- **Module** Draft and publication
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** New dining tables plus fixtures in draft

1. Publish once
2. Record counts and table names
3. Move an existing table and publish twice more.

**Expected behavior** — Dining tables register once, fixtures stay decorative and old table history still resolves.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-038 — Edit Layout → Publish

- **Module** Draft and publication
- **Priority** P0
- **Environment** Multiple clients
- **Account** Owner
- **Prerequisites** Waiter has an active table

1. Remove the active table in the draft
2. Try publishing
3. Reopen the waiter map.

**Expected behavior** — Publication is rejected and the active session and published map survive.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Published floor plan

### RA-039 — Floor Plan

- **Module** Published floor plan
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Published tables and fixtures

1. Tap table, close popup, tap fixture, then zoom and fit
2. Compare the owner layout.

**Expected behavior** — Only linked tables open operational details. Both roles see the same geometry and waiter cannot edit.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Occupancy and guests

### RA-040 — Floor Plan → table → Mark Occupied

- **Module** Occupancy and guests
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Available four-seat table

1. Try 0 and 5 guests
2. Enter 4
3. Tap Mark Occupied once
4. Reopen popup.

**Expected behavior** — Invalid counts fail. One session starts with 4 guests, waiter attribution and an elapsed timer.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-041 — Two clients → same available table

- **Module** Occupancy and guests
- **Priority** P0
- **Environment** Multiple clients
- **Account** Waiter
- **Prerequisites** Two distinct waiters

1. Enter valid counts on both clients
2. Tap Mark Occupied together
3. Check both maps.

**Expected behavior** — One claim wins and only one active session exists.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Order creation

### RA-042 — Table popup → Open service and orders

- **Module** Order creation
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Active session and staged dishes

1. Search Idli
2. Select a category
3. Add two dishes, change quantities and enter preparation notes
4. Submit once
5. Add a separate order.

**Expected behavior** — Correct items, quantities, prices and notes belong to the same table session.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-043 — Table service → Submit order

- **Module** Order creation
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Two clients and disposable session

1. Prepare an order on one client
2. Tap submit twice quickly
3. Check the session on the other client.

**Expected behavior** — Only one order is recorded for the submission.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-044 — Table service → selected dishes

- **Module** Order creation
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Disposable unsent order

1. Add and remove a dish
2. Try invalid quantity
3. Disable a selected dish from owner menu before submitting
4. Refresh and retry.

**Expected behavior** — Invalid or unavailable items cannot silently create a partial order.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Preparation and serving

### RA-045 — Table service → Order quantities

- **Module** Preparation and serving
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** 3 pending portions

1. Move 2 to preparing, then ready
2. Serve 1 and cancel 1 ready
3. Cancel the final pending unit.

**Expected behavior** — Final totals are 3 ordered, 1 served and 2 cancelled, with no outstanding portions.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-046 — Order quantities

- **Module** Preparation and serving
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** 1 pending portion

1. Try moving 2 portions
2. Try invalid input and refresh.

**Expected behavior** — Overdraw is rejected and quantities remain conserved.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-047 — Table service → unresolved draft

- **Module** Preparation and serving
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Disposable recoverable legacy draft, if provisioned

1. Open the draft review
2. Submit an eligible draft
3. On a separate draft, use Cancel draft and confirm.

**Expected behavior** — Each draft transitions once and only authorized actors can resolve it.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Multi-table collaboration

### RA-048 — Floor Plan and Table service

- **Module** Multi-table collaboration
- **Priority** P0
- **Environment** Multiple clients
- **Account** Waiter
- **Prerequisites** Complete the working-day setup

1. Claim the four tables as specified
2. Waiter B opens A’s T01 and submits the additional order
3. Verify T02/T03/T04 before and after.

**Expected behavior** — Sessions and quantities stay separate. T01 remains attributed to A and B gets order contribution credit.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Consolidated summaries

### RA-049 — Table service → reference summary

- **Module** Consolidated summaries
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Working-day orders completed but open

1. Compare valid item quantities and totals per table
2. Inspect the cancelled item line and original prices.

**Expected behavior** — Totals match the working-day table. Cancelled quantity is excluded from reference value.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Closure and reuse

### RA-050 — Table service → Close session

- **Module** Closure and reuse
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Outstanding quantities

1. Try Close session and choose Review items
2. Resolve all outstanding quantities, then confirm Close Session.

**Expected behavior** — First closure is blocked. Final closure releases the table.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-051 — Floor Plan → same table

- **Module** Closure and reuse
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Previously completed table

1. Claim it again
2. Open service and inspect counters
3. Check the prior visit in Activity.

**Expected behavior** — New session starts clean and the old visit remains readable. Run after report reconciliation.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Waiter history

### RA-052 — Activity → completed visit

- **Module** Waiter history
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Working day completed

1. Open A, B and C Activity on their respective accounts
2. Open a visit and its order detail.

**Expected behavior** — Responsible waiter, guest counts and items match the working day. B can see the assisted visit.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-053 — Activity and Floor Plan

- **Module** Waiter history
- **Priority** P0
- **Environment** Time-dependent
- **Account** Waiter
- **Prerequisites** One completed visit and one active session spanning restaurant midnight

1. Read Activity just before midnight and reopen just after
2. Then open the active table.

**Expected behavior** — Daily list rolls over in restaurant time and overnight active service remains accessible.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Restaurant Pulse

### RA-054 — Overview → Restaurant Pulse

- **Module** Restaurant Pulse
- **Priority** P0
- **Environment** Multiple clients
- **Account** Owner
- **Prerequisites** Working day in progress

1. Read at four active tables and again after closure
2. Compare counters, guests, waiter totals and popular dishes.

**Expected behavior** — Fixture values match the reconciliation table, adjusted for the recorded baseline.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Owner reports

### RA-055 — Overview → View reports

- **Module** Owner reports
- **Priority** P0
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Completed working day

1. Open Today
2. Compare visits, guests, orders, valid and cancelled portions, average duration, waiter contribution and hourly grouping.

**Expected behavior** — Fixture deltas match the working-day totals in restaurant time.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-056 — Reports → Date range

- **Module** Owner reports
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Staging history across dates

1. Select Yesterday, Last seven days, Last thirty days and the month options
2. Use Custom for today only, an empty range and reversed dates.

**Expected behavior** — Valid filters use the exact inclusive local dates. Reversed dates fail and an empty range is displayed clearly.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Notification centre

### RA-057 — More → Notifications

- **Module** Notification centre
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Cancellation generated by waiter

1. Open bell entry
2. Inspect unread count
3. Mark one read, then mark all read
4. Reopen
5. Tap Open table.

**Expected behavior** — Read state persists and the alert opens its linked table.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-058 — Profile → Notifications

- **Module** Notification centre
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Ready dish on own session

1. Transition item to Ready
2. Open alerts and check quantity
3. Open its linked table.

**Expected behavior** — Relevant waiter sees a persistent Ready alert linked to the correct table.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Timed alerts

### RA-059 — Notifications

- **Module** Timed alerts
- **Priority** P1
- **Environment** Time-dependent
- **Account** Owner
- **Prerequisites** Use default staging thresholds and disposable active sessions

1. Leave an order pending over 20 min and a session open over 60 min
2. Close app while waiting
3. Reopen after the next scheduler tick and check again one tick later.

**Expected behavior** — Delayed and extended alerts exist once per qualifying event for the intended recipient.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-060 — Notifications

- **Module** Timed alerts
- **Priority** P1
- **Environment** Time-dependent
- **Account** Waiter
- **Prerequisites** Own Ready item

1. Leave a Ready unit unserved for over 5 min with the app closed
2. Reopen after the next scheduler tick
3. Serve it.

**Expected behavior** — Table-attention alert is present once and resolved food produces no new alert.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Alert preferences

### RA-061 — Notifications → Alert preferences

- **Module** Alert preferences
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Disposable owner

1. Turn off Cancellations
2. Trigger one cancellation, then enable and trigger another
3. Restart and recheck the setting.

**Expected behavior** — Disabled alert is suppressed and enabled alert appears. Setting persists.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-062 — Profile → Notifications → Alert preferences

- **Module** Alert preferences
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Waiter
- **Prerequisites** Active session

1. Disable Food Ready
2. Mark a different portion Ready
3. Enable it and repeat with another portion.

**Expected behavior** — Personal preference controls new alerts without affecting another waiter.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Realtime

### RA-063 — Overview and Floor Plan

- **Module** Realtime
- **Priority** P0
- **Environment** Multiple clients
- **Account** Owner
- **Prerequisites** Owner and waiter clients

1. Keep owner screen open
2. Waiter claims, submits, serves and closes
3. Repeat with floor plan visible
4. Record update times without refresh.

**Expected behavior** — Clients reconcile authoritative changes. Record if update waits for a fallback refresh.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-064 — Floor Plan and Notifications

- **Module** Realtime
- **Priority** P1
- **Environment** Multiple clients
- **Account** Waiter
- **Prerequisites** Two clients

1. Keep waiter map open while owner republishes
2. Open notifications on two same-account clients and mark read on one.

**Expected behavior** — Published revision and read-state updates reach the other client.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Network recovery

### RA-065 — Table service

- **Module** Network recovery
- **Priority** P0
- **Environment** Network interruption
- **Account** Waiter
- **Prerequisites** Disposable active session

1. Disconnect just after submitting
2. Reconnect
3. Use Check order submission if offered
4. Inspect resulting order count.

**Expected behavior** — Order is reconciled once. Retry does not duplicate it.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-066 — Floor Plan

- **Module** Network recovery
- **Priority** P0
- **Environment** Network interruption
- **Account** Waiter
- **Prerequisites** Two clients

1. Disconnect the observer
2. Claim and close a different test table on the online client
3. Attempt a claim offline
4. Reconnect and inspect.

**Expected behavior** — Offline claim cannot silently succeed and reconnect loads authoritative availability.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Isolation

### RA-067 — Protected routes

- **Module** Isolation
- **Priority** P0
- **Environment** Multiple clients
- **Account** Waiter
- **Prerequisites** Staging waiter and separate restaurant

1. Open owner editor or report route as waiter
2. Try an authorized supplied link to a fixture from another workspace.

**Expected behavior** — Access is denied and foreign records never appear.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-068 — Menu, orders, floor, reports and notifications

- **Module** Isolation
- **Priority** P0
- **Environment** Multiple clients
- **Account** Owner
- **Prerequisites** Two disposable restaurants

1. Create distinguishable fixtures
2. Sign out and switch restaurants
3. Check screens and the two public QR menus.

**Expected behavior** — Authenticated data stays within each membership. QR menus expose only their own published public data.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Floor plan performance

### RA-069 — Edit Layout and published map

- **Module** Floor plan performance
- **Priority** P1
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Dedicated performance fixture

1. Build about 100 distributed objects using Items and Copy/Paste
2. Pan, pinch, select, drag, undo, save and reopen
3. Record device, counts and timings.

**Expected behavior** — No crash or lost edits. Record actual lag, dropped gestures and timing observations.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Theme

### RA-070 — More → Appearance

- **Module** Theme
- **Priority** P3
- **Environment** Single phone / Expo Go
- **Account** Owner
- **Prerequisites** Owner and waiter accounts

1. Switch Light, Dark and System
2. Reopen editor, map, menu and notifications
3. Repeat via waiter Profile.

**Expected behavior** — Theme persists and text, statuses and controls stay legible.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Native push

### RA-071 — Notifications → Push notifications

- **Module** Native push
- **Priority** P1
- **Environment** Native build only
- **Account** Waiter
- **Prerequisites** FCM or APNs staging build

1. Turn push on
2. Deny OS permission
3. Grant permission and retry
4. Trigger a Ready alert.

**Expected behavior** — Permission is respected. Enabled native device receives the intended push.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-072 — OS notification → RestoApp

- **Module** Native push
- **Priority** P1
- **Environment** Native build only
- **Account** Owner
- **Prerequisites** Two signed-in devices

1. Trigger cancellation
2. Tap alert with app open, backgrounded and cold-started in separate runs
3. Tap Open table.

**Expected behavior** — Push opens the matching alert under the correct account and routes to its table.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-073 — Native push and account switching

- **Module** Native push
- **Priority** P0
- **Environment** Native build only
- **Account** Waiter
- **Prerequisites** Two devices and two accounts

1. Enable both devices
2. Disable one
3. Sign out on the other and switch accounts
4. Trigger a fresh alert for the old waiter.

**Expected behavior** — Disabled and signed-out devices do not receive new alerts for the old account.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

### RA-074 — Native device and Notifications

- **Module** Native push
- **Priority** P1
- **Environment** Native build only
- **Account** Waiter
- **Prerequisites** Token rotation or reinstall fixture

1. Reopen after permission revocation
2. Restore permission and enable
3. Rotate token or reinstall
4. Trigger a new Ready alert.

**Expected behavior** — Registration follows current permission and token. Duplicate delivery is observable if it occurs.

- **Actual result**
- **Status** Not Tested / Pass / Fail
- **Notes**

## Scope notes

Current routes and controls were checked against app/, src/features/, Supabase migrations 013–026, manage-employees, and PHASE5_RECOVERY_TRACKER.md. The current UI has no visible owner threshold editor or report export. Threshold defaults are used for the timed tests. The editor tests use the visible Select actions. More includes a disabled Subscriptions entry. It is outside acceptance scope for this checkpoint. Use the bug tracker for missing behavior encountered during acceptance.

## Offers & Promotions

- [ ] Owner creates, previews, schedules, publishes, pauses, duplicates, reorders and deletes a staging offer.
- [ ] The existing QR menu carousel and eligible dish labels follow the current restaurant-local schedule and item availability.
- [ ] Waiter can view active offer terms during ordering. Reference totals remain based on menu prices.
- [ ] Cross-restaurant, inactive-member and unauthenticated access checks pass.

See [Offers & Promotions manual testing](RESTOAPP_OFFERS_PROMOTIONS_MANUAL_TESTING.md) for the full scenarios.
