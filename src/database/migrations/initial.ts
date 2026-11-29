export const initialSchema = `
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL
  );
  CREATE TABLE restaurants (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    restaurant_type TEXT NOT NULL,
    phone TEXT,
    address TEXT
  );
  CREATE TABLE restaurant_members (
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'server')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    PRIMARY KEY (restaurant_id, user_id)
  );
  CREATE INDEX membership_user ON restaurant_members(user_id);
  CREATE UNIQUE INDEX owner_workspace ON restaurant_members(user_id) WHERE role = 'owner';
  CREATE TABLE device_session (
    slot INTEGER PRIMARY KEY CHECK (slot = 1),
    user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE
  );
  PRAGMA user_version = 1;
`;
