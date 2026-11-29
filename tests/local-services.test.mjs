import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import ts from 'typescript';

// Expo handles native module loading on-device. Use real SQLite and Node randomness for this service test.
const native = {
  'expo-crypto': 'export { randomUUID }; export const getRandomBytesAsync = async (size) => randomBytes(size);',
  '@react-native-async-storage/async-storage': 'export default { getItem: async (key) => preferences.get(key) ?? null, setItem: async (key, value) => { preferences.set(key, value); }, removeItem: async (key) => { preferences.delete(key); } };',
  'expo-file-system': 'export const { File, Directory, Paths } = media;',
  'expo-image-manipulator': 'export const { ImageManipulator, SaveFormat } = media;',
  'expo-image-picker': 'export const { launchImageLibraryAsync } = media;',
  'expo-sharing': 'export const { isAvailableAsync, shareAsync } = media;',
  'expo-sqlite': 'export const openDatabaseAsync = async () => adapter;',
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (Object.hasOwn(native, specifier)) return { url: 'test-native:' + specifier, shortCircuit: true };
    if (specifier.startsWith('.') && context.parentURL?.includes('/src/')) {
      const url = new URL(specifier + '.ts', context.parentURL);
      if (existsSync(url)) return next(url.href, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith('test-native:')) {
      return { format: 'module', shortCircuit: true, source: `
        const { adapter, randomBytes, randomUUID, preferences, media } = globalThis.__restoTestNative;
        ${native[url.slice('test-native:'.length)]}
      ` };
    }
    if (url.startsWith('file:') && url.includes('/src/') && url.endsWith('.ts')) {
      const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
      }).outputText;
      return { format: 'module', shortCircuit: true, source };
    }
    return next(url, context);
  },
});

test('revised Phase 4 migration, automatic claims, shared operations, universal QR and daily activity', async () => {
  globalThis.__DEV__ = true;
  const directory = mkdtempSync(join(tmpdir(), 'restoapp-test-'));
  const path = join(directory, 'workspace.db');
  let db = new DatabaseSync(path);
  const adapter = {
    execSync: (sql) => db.exec(sql),
    getFirstSync: (sql, ...args) => db.prepare(sql).get(...args) ?? null,
    getAllSync: (sql, ...args) => db.prepare(sql).all(...args),
    runSync: (sql, ...args) => db.prepare(sql).run(...args),
    withTransactionSync(callback) {
      db.exec('BEGIN IMMEDIATE');
      try {
        callback();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    execAsync: async (sql) => db.exec(sql),
    getFirstAsync: async (sql, ...args) => db.prepare(sql).get(...args) ?? null,
    runAsync: async (sql, ...args) => db.prepare(sql).run(...args),
    closeAsync: async () => db.close(),
    async withExclusiveTransactionAsync(callback) {
      db.exec('BEGIN IMMEDIATE');
      try {
        await callback(adapter);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  class Directory {
    constructor(base, name) { this.uri = join(base, name); }
    get exists() { return existsSync(this.uri); }
    create() { mkdirSync(this.uri, { recursive: true }); }
    delete() { rmSync(this.uri, { recursive: true }); }
  }
  class File {
    constructor(base, name) { this.uri = name ? join(base.uri, name) : base; }
    get exists() { return existsSync(this.uri); }
    copy(destination) { copyFileSync(this.uri, destination.uri); }
    create() { writeFileSync(this.uri, ''); }
    write(bytes) { writeFileSync(this.uri, bytes); }
    delete() { rmSync(this.uri); }
  }
  const selectedFile = join(directory, 'picker-cache.jpg');
  writeFileSync(selectedFile, 'test image');
  let resize;
  let sharedFile;
  const media = {
    isAvailableAsync: async () => true, shareAsync: async (uri) => { sharedFile = uri; },
    File, Directory, Paths: { document: directory }, SaveFormat: { JPEG: 'jpeg' },
    launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: selectedFile, width: 2400, height: 1600 }] }),
    ImageManipulator: {
      manipulate: (uri) => ({
        resize: (dimensions) => { resize = dimensions; },
        renderAsync: async () => ({
          saveAsync: async () => {
            const output = join(directory, randomUUID() + '.jpg');
            copyFileSync(uri, output);
            return { uri: output };
          },
        }),
      }),
    },
  };
  globalThis.__restoTestNative = { adapter, randomBytes, randomUUID, preferences: new Map(), media };

  try {
    const { initialSchema } = await import('../src/database/migrations/initial.ts');
    const { managementSchema } = await import('../src/database/migrations/management.ts');
    const { operationsSchema } = await import('../src/database/migrations/operations.ts');
    const { floorQrSchema } = await import('../src/database/migrations/floor-qr.ts');
    const { requestConsistencySchema } = await import('../src/database/migrations/request-consistency.ts');
    const { demoOwnerSeed } = await import('../src/database/migrations/demo-owner.ts');
    const { demoOperationsSeed } = await import('../src/database/migrations/demo-operations.ts');
    const { authService } = await import('../src/services/auth.service.ts');
    const { restaurantService } = await import('../src/services/restaurant.service.ts');
    const { employeeService } = await import('../src/services/employee.service.ts');
    const { sectionService, tableService } = await import('../src/services/floor.service.ts');
    const { menuService } = await import('../src/services/menu.service.ts');
    const { floorPlanService, createFloorElement, duplicateFloorElement } = await import('../src/services/floor-plan.service.ts');
    const { initialOrderService, orderService, orderItemService, servingService, tableSessionService,
      operationalOverview, waiterDailyActivity } = await import('../src/services/operations.service.ts');
    const { customerMenuService, qrCodeService } = await import('../src/services/qr.service.ts');
    const { localQrPng, saveLocalQr, shareLocalQr } = await import('../src/services/qr-image.service.ts');
    const { restaurantDay, consolidateOrders, elapsedMinutes } = await import('../src/lib/operations.ts');
    const { emptyLayout, undoLayout, redoLayout, revise, referenceKinds, liveStatus } = await import('../src/lib/floor-plan.ts');
    const { qrPayload } = await import('../src/lib/qr.ts');
    const { workspaceDestination } = await import('../src/lib/workspace.ts');
    const { loadThemePreference, saveThemePreference, resolveTheme } = await import('../src/theme/preferences.ts');
    const { imageUri, pickImage, saveWithImage } = await import('../src/services/media.service.ts');

    db.exec(initialSchema + managementSchema + operationsSchema + demoOwnerSeed + demoOperationsSeed + floorQrSchema + requestConsistencySchema);
    const demo = 'de002000-0000-4000-8000-000000000002';
    const demoWaiter = 'de003000-0000-4000-8000-000000000001';
    const oldTable = 'de003000-0000-4000-8000-000000000011';
    const oldFood = 'de003000-0000-4000-8000-000000000031';
    const oldTime = '2023-12-01T12:00:00.000Z';
    const oldCode = randomUUID();
    db.prepare('UPDATE dining_tables SET server_id=? WHERE id=?').run(demoWaiter, oldTable);
    db.prepare('INSERT INTO qr_codes VALUES (?,?,?,?,?,?)').run('old-code', demo, null, oldCode, oldTime, oldTime);
    db.prepare('INSERT INTO qr_codes VALUES (?,?,?,?,?,?)').run('old-table-code', demo, oldTable, randomUUID(), oldTime, oldTime);
    db.prepare('INSERT INTO table_sessions VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run('old-visit',demo,oldTable,demoWaiter,'I1','Demo Server',2,'','completed',oldTime,oldTime);
    db.prepare('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run('old-order',demo,'old-visit',demoWaiter,'Demo Server',1,'',oldTime,oldTime,null,null);
    db.prepare('INSERT INTO order_items VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run('old-item',demo,'old-order',oldFood,'Masala Dosa',14500,1,0,0,0,1,0,'',0,oldTime,oldTime);
    db.prepare('INSERT INTO order_requests VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run('old-request',demo,oldTable,'old-visit','I1','old-order',demoWaiter,oldTime,null,'accepted',oldTime,oldTime);
    db.prepare('INSERT INTO order_request_items VALUES (?,?,?,?,?,?,?)')
      .run('old-line',demo,'old-request',oldFood,'Masala Dosa',1,'no onion');

    const owner = { email: 'owner@example.test', password: 'Local-test-123' };
    const ravi = { email: 'ravi@example.test', password: 'Local-test-123' };
    const alex = { email: 'alex@example.test', password: 'Local-test-123' };
    await authService.login({ email: 'demo@restoapp.com', password: 'Demo@123' });
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 8);
    assert.equal((await qrCodeService.getOrCreate()).token, oldCode);
    assert.equal((await orderService.details('old-order')).items[0].served, 1);
    assert.equal(db.prepare('SELECT server_id FROM dining_tables WHERE id=?').get(oldTable).server_id, null);
    assert.ok(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='order_requests'").get());
    const archived = JSON.parse(db.prepare('SELECT record FROM legacy_customer_requests WHERE id=?').get('old-request').record);
    assert.equal(archived.items[0].instructions, 'no onion');
    assert.equal(archived.order, 'old-order');
    await authService.login({ email: 'server@restoapp.com', password: 'Demo@123' });
    assert.equal(workspaceDestination(await restaurantService.workspace((await authService.restore()).userId)), '/server');
    assert.equal((await floorPlanService.live()).tables.length, 6);
    await assert.rejects(orderService.details('old-order'), /today/);

    assert.equal(await loadThemePreference(), 'light');
    await saveThemePreference('dark');
    assert.equal(resolveTheme(await loadThemePreference(), 'light'), 'dark');
    await saveThemePreference('system');
    assert.equal(resolveTheme(await loadThemePreference(), 'light'), 'light');
    const ownerSession = await authService.register({ ...owner, fullName: 'Restaurant Owner' });
    assert.equal(workspaceDestination(await restaurantService.workspace(ownerSession.userId)), '/setup');
    await restaurantService.create({ name: 'Test Dining', type: 'Cafe', phone: '', address: '' });
    assert.equal(workspaceDestination(await restaurantService.workspace(ownerSession.userId)), '/owner');
    const photo = await pickImage({ name: null });
    await saveWithImage(photo, (logo) => restaurantService.update({
      name: 'Test Dining', type: 'Cafe', phone: '', address: '', timezone: 'Asia/Kolkata', logo,
    }));
    const branding = await restaurantService.profile();
    assert.equal(readFileSync(imageUri(branding.logo), 'utf8'), 'test image');
    assert.deepEqual(resize, { width: 1200, height: null });
    await sectionService.save(null, 'Dining room', true);
    const section = (await floorPlanService.sections())[0];
    await employeeService.save(null, { name: 'Ravi', ...ravi, role: 'server' });
    await employeeService.save(null, { name: 'Alex', ...alex, role: 'server' });
    const personnel = await employeeService.list();
    const raviId = personnel.employees.find((person) => person.email === ravi.email).user_id;
    const alexId = personnel.employees.find((person) => person.email === alex.email).user_id;
    await menuService.saveCategory(null, { name: 'Food', active: true, description: '' });
    const category = (await menuService.list()).categories[0];
    const dish = (name, pricePaise) => ({ name, categoryId: category.id, description: '', pricePaise, image: null, active: true });
    await menuService.saveFood(null, dish('Masala Dosa', 15000));
    await menuService.saveFood(null, dish('Coffee', 8000));
    const foods = (await menuService.list()).foods;
    const dosa = foods.find((item) => item.name === 'Masala Dosa').id;
    const coffee = foods.find((item) => item.name === 'Coffee').id;

    const first = { ...createFloorElement('table', 'Table 04', 4), rotation: 64, width: 185, x: 0.12 };
    const second = createFloorElement('table', 'Table 07', 8);
    const layout = { ...emptyLayout, elements: [first, second, ...referenceKinds.map((kind) => createFloorElement(kind, kind))] };
    const history = revise({ past: [], present: emptyLayout, future: [] }, layout);
    assert.equal(redoLayout(undoLayout(history)).present.elements.length, layout.elements.length);
    assert.notEqual(duplicateFloorElement(first).tableKey, first.tableKey);
    const draftLayout = await floorPlanService.saveDraft(section.id, layout, null);
    assert.equal((await floorPlanService.live()).layouts[section.id], null);
    assert.equal((await floorPlanService.editor(section.id)).draft.id, draftLayout);
    const published = await floorPlanService.publish(section.id, layout, draftLayout);
    assert.equal((await floorPlanService.editor(section.id)).published.elements[0].rotation, 64);
    assert.equal((await tableService.floor()).tables.length, 2);

    const code = await qrCodeService.getOrCreate();
    assert.match(qrPayload(code.token), /^restoapp:\/\/local-menu\?token=/);
    await menuService.setAvailability(coffee, false);
    assert.equal((await qrCodeService.getOrCreate()).token, code.token);
    const preview = await customerMenuService.menu(code.token);
    assert.equal(preview.restaurant.logo, branding.logo);
    assert.equal(preview.foods.find((item) => item.id === coffee).available, 0);
    assert.deepEqual(Object.keys(customerMenuService), ['menu']);
    assert.deepEqual([...localQrPng(code.token).slice(0, 8)], [137,80,78,71,13,10,26,10]);
    const file = saveLocalQr(code.token, code.id);
    await shareLocalQr(code.token, code.id);
    assert.equal(file, sharedFile);
    assert.ok(existsSync(file));

    await authService.login(ravi);
    assert.equal((await floorPlanService.live()).layouts[section.id].id, published);
    await assert.rejects(floorPlanService.editor(section.id), /access/);
    assert.equal((await tableSessionService.details(first.tableKey)).occupied, false);
    await initialOrderService.menu(first.tableKey);
    assert.equal((await tableSessionService.details(first.tableKey)).occupied, false);
    const draftFor = (food, instructions = '') => ({ requestId: randomUUID(), notes: '',
      lines: [{ menuItemId: food, quantity: 1, instructions }] });
    const visitInfo = { guests: 3, notes: 'Private note' };
    await assert.rejects(initialOrderService.claim(first.tableKey, visitInfo, draftFor(coffee)), /available/i);
    assert.equal((await tableSessionService.details(first.tableKey)).occupied, false);
    const firstDraft = draftFor(dosa, 'No onion');
    const visit = await initialOrderService.claim(first.tableKey, visitInfo, firstDraft);
    assert.equal(await initialOrderService.claim(first.tableKey, visitInfo, firstDraft), visit);
    await assert.rejects(initialOrderService.claim(first.tableKey, visitInfo, draftFor(dosa)), /active visit/);
    const expanded = { ...firstDraft, lines: [{ ...firstDraft.lines[0], quantity: 3 }] };
    await initialOrderService.save(visit, expanded);
    const start = (await tableSessionService.details(first.tableKey)).sessions[0].started_at;
    assert.equal(elapsedMinutes(start, Date.parse(start) + 915_000), 15);
    db.close();
    db = new DatabaseSync(path);
    assert.equal((await authService.restore()).userId, raviId);
    assert.deepEqual((await tableSessionService.details(first.tableKey)).draft, expanded);
    const order = await orderService.submit(visit, expanded);
    assert.equal(await orderService.submit(visit, expanded), order);
    assert.equal((await tableSessionService.details(first.tableKey)).draft, null);
    const initialItem = (await orderService.details(order)).items[0];
    await orderItemService.change(initialItem.id, { action: 'ready', quantity: 2, version: 0 });
    await servingService.serveReady(initialItem.id, 2, 1);
    await assert.rejects(servingService.serveReady(initialItem.id, 2, 1), /changed/);
    await assert.rejects(tableSessionService.close(visit), /outstanding/);

    await authService.login(owner);
    const { ownerReport } = await import('../src/services/reports.service.ts');
    const report = await ownerReport('today');
    assert.equal(report.orderCount, 1);
    assert.equal(report.quantities.ordered, 3);
    assert.equal(report.hours.reduce((sum, count) => sum + count, 0), 1);
    assert.equal((await ownerReport('yesterday')).orderCount, 0);
    const overview = await operationalOverview();
    assert.equal(overview.current.served, 2);
    await assert.rejects(floorPlanService.publish(section.id, { ...layout, elements: layout.elements.slice(1) }, null), /close service/i);
    await authService.login(alex);
    const viewed = (await floorPlanService.live()).tables.find((entry) => entry.table.id === first.tableKey);
    assert.equal(viewed.serverName, 'Ravi');
    assert.equal(viewed.session.notes, '');
    assert.equal(viewed.canManage, false);
    assert.equal(liveStatus(viewed), 'Partially served');
    await assert.rejects(orderService.details(order), /unavailable/);
    await assert.rejects(initialOrderService.claim(first.tableKey, visitInfo, draftFor(dosa)), /active visit/);

    await authService.login(ravi);
    const other = await initialOrderService.claim(second.tableKey, { guests: 2, notes: '' }, draftFor(dosa));
    assert.equal((await waiterDailyActivity()).sessions.filter((entry) => entry.status === 'active').length, 2);
    await initialOrderService.discard(other);
    assert.equal((await tableSessionService.details(second.tableKey)).occupied, false);
    const overnight = await initialOrderService.claim(second.tableKey, { guests: 2, notes: '' }, draftFor(dosa));
    await orderService.submit(visit, { ...draftFor(dosa), lines: [{ menuItemId: dosa, quantity: 2, instructions: '' }] });
    const current = await tableSessionService.details(first.tableKey);
    assert.equal(current.sessions[0].started_at, start);
    await orderItemService.change(initialItem.id, { action: 'cancel', quantity: 1, version: 2, reason: 'Customer changed mind' });
    const additional = current.orders.find((entry) => entry.id !== order).items[0];
    await orderItemService.change(additional.id, { action: 'ready', quantity: 2, version: 0 });
    await servingService.serveReady(additional.id, 2, 1);
    const summary = consolidateOrders((await tableSessionService.details(first.tableKey)).orders);
    assert.deepEqual(summary[0], { id: dosa, name: 'Masala Dosa', valid: 4, served: 4, remaining: 0, cancelled: 1 });
    assert.ok((await orderItemService.events(initialItem.id)).some((event) => event.reason === 'Customer changed mind'));
    await authService.login(owner);
    await assert.rejects(employeeService.setActive(raviId, false), /transfer/i);
    await tableSessionService.transfer(visit, alexId);
    await authService.login(ravi);
    await assert.rejects(tableSessionService.close(visit), /unavailable/);
    await authService.login(alex);
    await tableSessionService.close(visit);
    assert.equal((await tableSessionService.details(first.tableKey)).occupied, false);
    assert.equal((await waiterDailyActivity()).sessions.find((entry) => entry.id === visit).status, 'completed');
    await authService.login(ravi);
    assert.ok((await waiterDailyActivity()).sessions.some((entry) => entry.id === visit));
    assert.notEqual(restaurantDay('2025-01-01T18:29:00Z', 'Asia/Kolkata'), restaurantDay('2025-01-01T18:30:00Z', 'Asia/Kolkata'));
    db.prepare('UPDATE table_sessions SET started_at=?,ended_at=? WHERE id=?').run(oldTime,oldTime,visit);
    db.prepare('UPDATE table_sessions SET started_at=? WHERE id=?').run(oldTime,overnight);
    const nextDay = await waiterDailyActivity();
    assert.ok(!nextDay.sessions.some((entry) => entry.id === visit));
    assert.ok(nextDay.sessions.some((entry) => entry.id === overnight && entry.status === 'active'));
    await assert.rejects(tableSessionService.details(first.tableKey, visit), /today/);
    await assert.rejects(orderService.details(order), /today/);
    await authService.signOut();
    assert.equal(await authService.restore(), null);

    await authService.login(owner);
    assert.equal((await orderService.details(order)).items[0].name, 'Masala Dosa');
    assert.equal((await tableSessionService.details(first.tableKey, visit)).orders.length, 2);
    assert.equal((await qrCodeService.getOrCreate()).token, code.token);
    await authService.register({ email: 'outsider@example.test', password: owner.password, fullName: 'Outside Owner' });
    await restaurantService.create({ name: 'Other Cafe', type: 'Cafe', phone: '', address: '' });
    await assert.rejects(orderService.details(order), /unavailable/);
    await assert.rejects(customerMenuService.menu(code.token), /unavailable/);
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
    hooks.deregister();
    delete globalThis.__restoTestNative;
    delete globalThis.__DEV__;
  }
});

