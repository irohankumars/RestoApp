const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require(process.env.PGLITE_MODULE || '../.expo/db-check/node_modules/@electric-sql/pglite');

(async () => {
  const db = new PGlite();
  await db.exec(`
   create role anon; create role authenticated;
   create schema auth; create schema storage;
   create function auth.uid() returns uuid language sql stable as
    'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
   create table storage.objects(bucket_id text,name text);
   create table restaurants(id uuid primary key, name text, logo text, timezone text);
   create table restaurant_members(restaurant_id uuid,user_id uuid,role text,is_active boolean);
   create table published_menus(restaurant_id uuid,token uuid);
   create table restaurant_menu_categories(id uuid primary key,restaurant_id uuid,name text,description text,active boolean,archived boolean,display_order integer);
   create table restaurant_menu_items(id uuid,restaurant_id uuid,category_id uuid,name text,description text,active boolean,available boolean,archived boolean,display_order integer,price_paise integer,dietary text,image_path text,primary key(restaurant_id,id));
   create function signal_floor_operation() returns trigger language plpgsql as 'begin return new; end';
  `);
  await db.exec(fs.readFileSync('supabase/migrations/20261130002700_restaurant_offers.sql', 'utf8'));
  const [restaurant, owner, waiter, other, category, dish, offer, token, duplicate] =
    Array.from({ length: 9 }, (_, i) => '10000000-0000-4000-8000-00000000000' + i);
  await db.exec(`
   insert into restaurants values ('${restaurant}','Fixture',null,'Asia/Kolkata'), ('${other}','Other',null,'UTC');
   insert into restaurant_members values ('${restaurant}','${owner}','owner',true), ('${restaurant}','${waiter}','server',true);
   insert into published_menus values ('${restaurant}','${token}');
   insert into restaurant_menu_categories values ('${category}','${restaurant}','Coffee','',true,false,0);
   insert into restaurant_menu_items values ('${dish}','${restaurant}','${category}','Coffee','',true,true,false,0,15000,'veg',null);
  `);
  const login = async (id) => {
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  };
  const manage = async (operation, id = null, version = null, payload = {}) =>
    (await db.query('select manage_offers($1,$2,$3,$4,$5) result',[restaurant,operation,id,version,payload])).rows[0].result;
  const publicMenu = async () => (await db.query('select read_restaurant_menu($1) result',[token])).rows[0].result;
  await login(owner);
  const values = { data: { type: 'percentage', theme: 'green', title: 'Coffee offer', percentage: '20' },
    days: [0,1,2,3,4,5,6], status: 'draft',
    items: [{ id: dish, role: 'eligible', quantity: 1 }] };
  await assert.rejects(manage('save', offer, null, { ...values, data: { ...values.data, percentage: '101' } }), { code: '22023' });
  await assert.rejects(manage('save', offer, null, { ...values, items: [{ id: other, role: 'eligible', quantity: 1 }] }), { code: '22023' });
  await manage('save', offer, null, values);
  assert.deepEqual((await publicMenu()).offers, []);
  await manage('save', offer, 1, { ...values, status: 'published' });
  const published = await publicMenu();
  assert.equal(published.offers[0].data.title, 'Coffee offer');
  assert.equal(published.offers[0].id, undefined);
  assert.equal(published.offers[0].items[0].id, undefined);
  assert.equal(published.foods[0].special_offer, true);
  await assert.rejects(manage('save', offer, 1, values), { code: '40001' });
  await manage('duplicate', offer, 2, { id: duplicate });
  assert.equal((await manage('list')).length, 2);
  await manage('move', duplicate, 1, { direction: -1 });
  assert.equal((await manage('list'))[0].id, duplicate);
  await login(waiter);
  assert.equal((await manage('active')).length, 1);
  await assert.rejects(manage('list'), { code: '42501' });
  await assert.rejects(manage('delete', offer, 3), { code: '42501' });
  await assert.rejects(db.query("select manage_offers($1,'active')",[other]), { code: '42501' });
  await assert.rejects(db.query('select * from restaurant_offers'), { code: '42501' });
  await db.exec(`reset role; update restaurant_offers set starts='2025-01-01', daily_start='22:00',daily_end='02:00',days='{5}' where id='${offer}';`);
  for (const [at, state] of [['2026-01-02 17:00Z','Active'], ['2026-01-02 20:29Z','Active'], ['2026-01-02 20:30Z','Outside availability hours']]) {
    assert.equal((await db.query("select offer_state(o,'Asia/Kolkata',$2) state from restaurant_offers o where id=$1",[offer,at])).rows[0].state,state);
  }
  await db.exec('update restaurant_menu_items set available=false');
  assert.equal((await db.query("select offer_state(o,'Asia/Kolkata','2026-01-02 17:00Z') state from restaurant_offers o where id=$1",[offer])).rows[0].state,'Temporarily unavailable');
  await db.close();
  console.log('Offer SQL checks passed.');
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
