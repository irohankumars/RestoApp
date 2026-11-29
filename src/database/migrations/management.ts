export const managementSchema = `
  ALTER TABLE restaurants ADD COLUMN timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata';
  ALTER TABLE restaurants ADD COLUMN logo TEXT;
  ALTER TABLE restaurant_members RENAME TO phase_one_members;
  DROP INDEX membership_user;
  DROP INDEX owner_workspace;
  CREATE TABLE restaurant_members (
    id TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16)))),
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'server')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (restaurant_id, user_id)
  );
  INSERT INTO restaurant_members (restaurant_id,user_id,role,is_active)
    SELECT restaurant_id,user_id,role,is_active FROM phase_one_members;
  DROP TABLE phase_one_members;
  CREATE INDEX membership_user ON restaurant_members(user_id);
  CREATE UNIQUE INDEX owner_workspace ON restaurant_members(user_id) WHERE role = 'owner';

  CREATE TABLE sections (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name TEXT NOT NULL COLLATE NOCASE, display_order INTEGER NOT NULL,
    is_active INTEGER NOT NULL CHECK (is_active IN (0,1)),
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE (restaurant_id,id), UNIQUE (restaurant_id,name)
  );
  CREATE TABLE dining_tables (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    section_id TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE, seats INTEGER NOT NULL CHECK (seats BETWEEN 1 AND 100),
    server_id TEXT, is_active INTEGER NOT NULL CHECK (is_active IN (0,1)), display_order INTEGER NOT NULL,
    x REAL NOT NULL CHECK (x BETWEEN 0 AND 1), y REAL NOT NULL CHECK (y BETWEEN 0 AND 1),
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE (restaurant_id,name),
    FOREIGN KEY (restaurant_id,section_id) REFERENCES sections(restaurant_id,id),
    FOREIGN KEY (restaurant_id,server_id) REFERENCES restaurant_members(restaurant_id,user_id)
  );
  CREATE INDEX table_section ON dining_tables(restaurant_id,section_id,display_order);
  CREATE INDEX table_server ON dining_tables(restaurant_id,server_id);

  CREATE TABLE menu_categories (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name TEXT NOT NULL COLLATE NOCASE, description TEXT NOT NULL, display_order INTEGER NOT NULL,
    is_active INTEGER NOT NULL CHECK (is_active IN (0,1)), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE (restaurant_id,id), UNIQUE (restaurant_id,name)
  );
  CREATE TABLE menu_items (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    category_id TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE, description TEXT NOT NULL,
    price_paise INTEGER NOT NULL CHECK (price_paise BETWEEN 0 AND 999999999), image TEXT,
    is_active INTEGER NOT NULL CHECK (is_active IN (0,1)), display_order INTEGER NOT NULL,
    available INTEGER NOT NULL CHECK (available IN (0,1)),
    availability_at TEXT NOT NULL, availability_by TEXT NOT NULL REFERENCES accounts(id),
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE (restaurant_id,category_id,name),
    FOREIGN KEY (restaurant_id,category_id) REFERENCES menu_categories(restaurant_id,id)
  );
  CREATE INDEX menu_category ON menu_items(restaurant_id,category_id,display_order);
  CREATE TABLE activity_logs (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    actor_id TEXT NOT NULL REFERENCES accounts(id), action TEXT NOT NULL, entity TEXT NOT NULL,
    entity_id TEXT NOT NULL, changes TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX activity_restaurant ON activity_logs(restaurant_id,created_at);
  PRAGMA user_version = 2;
`;
