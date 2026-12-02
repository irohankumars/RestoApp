# Offers & Promotions manual testing

Use disposable staging data and note the app build, device, theme, restaurant timezone and test time. Keep the existing QR URL for every public-menu check.

## Owner

- [ ] Open Menu → Offers & Promotions. Check the back action, status counts, filters, spacing and contrast in both themes.
- [ ] Create each supported type. Check conditional fields, invalid discounts and quantities, missing linked dishes, day selection and invalid dates or daily windows.
- [ ] Select, replace and remove a landscape image. Verify the preview and check whether the final signed image loads.
- [ ] Save a draft, leave the screen and reopen it. Confirm the draft retained its settings and stayed private.
- [ ] Preview and publish the draft. Check title, image, banner color, terms, schedule and monetary values.
- [ ] Configure a future start, no expiration, weekend schedule, happy hours and a Friday overnight window. Verify starts are inclusive and ends exclusive. Verify Saturday shortly after midnight follows Friday’s rules.
- [ ] Pause, resume, duplicate, reorder and delete. Confirm a duplicate starts as a draft, and changing a duplicated offer’s image preserves the original.
- [ ] Edit from two owner devices. Confirm stale edits are rejected. Interrupt the connection during initial creation and use the same editor to retry. Verify one offer exists.
- [ ] Disable and restore a selected dish. Check one remaining qualifying or reward option is sufficient for BOGO, and that a missing combo component hides the combo.

## Public QR menu

- [ ] Scan the same QR before and after a published offer changes. Check carousel imagery, swipe, page dots, auto-advance, reduced motion and the detail dialog.
- [ ] Verify item badges appear only on available eligible dishes. Check search, dietary filtering, category links and theme switching.
- [ ] Check draft, paused, expired and item-ineligible offers disappear. Reconnect after going offline and verify refresh.
- [ ] Confirm offer details are read-only and include eligibility, quantities, minimum, terms and the instruction to contact a waiter.
- [ ] Check another restaurant’s QR shows only its own offers.

## Waiter

- [ ] Open an orderable table and expand Special offers. Confirm the same eligible offer terms are visible.
- [ ] Pause or edit an offer in a separate owner session. Verify the waiter view updates, including after reconnecting.
- [ ] Check that owners alone can manage promotions and that staff without active membership lose access.
- [ ] Place an order and confirm the reference total uses regular menu prices.

Record Pass, Fail or Not Tested for every row. Include reproduction steps and a screenshot with any failure.
