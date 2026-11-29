export const operationsSchema = `
  CREATE UNIQUE INDEX dining_table_restaurant_id ON dining_tables(restaurant_id,id);
  CREATE UNIQUE INDEX menu_item_restaurant_id ON menu_items(restaurant_id,id);

  CREATE TABLE table_sessions (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL, table_id TEXT NOT NULL,
    server_id TEXT, table_name TEXT NOT NULL, server_name TEXT,
    guests INTEGER NOT NULL CHECK (guests BETWEEN 1 AND 1000), notes TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active','completed','cancelled')),
    started_at TEXT NOT NULL, ended_at TEXT,
    CHECK ((status='active' AND ended_at IS NULL) OR (status<>'active' AND ended_at IS NOT NULL)),
    UNIQUE (restaurant_id,id),
    FOREIGN KEY (restaurant_id,table_id) REFERENCES dining_tables(restaurant_id,id),
    FOREIGN KEY (restaurant_id,server_id) REFERENCES restaurant_members(restaurant_id,user_id)
  );
  CREATE UNIQUE INDEX active_session_table ON table_sessions(restaurant_id,table_id) WHERE status='active';
  CREATE INDEX table_session_history ON table_sessions(restaurant_id,table_id,started_at);

  CREATE TABLE orders (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL, session_id TEXT NOT NULL,
    actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, reference INTEGER NOT NULL, notes TEXT NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, cancelled_at TEXT, cancellation_reason TEXT,
    UNIQUE (restaurant_id,id), UNIQUE (restaurant_id,reference),
    FOREIGN KEY (restaurant_id,session_id) REFERENCES table_sessions(restaurant_id,id),
    FOREIGN KEY (restaurant_id,actor_id) REFERENCES restaurant_members(restaurant_id,user_id)
  );
  CREATE INDEX order_session ON orders(restaurant_id,session_id,created_at);

  CREATE TABLE order_items (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL, order_id TEXT NOT NULL, menu_item_id TEXT NOT NULL,
    name TEXT NOT NULL, price_paise INTEGER NOT NULL CHECK (price_paise>=0),
    ordered INTEGER NOT NULL CHECK (typeof(ordered)='integer' AND ordered BETWEEN 1 AND 999),
    pending INTEGER NOT NULL CHECK (typeof(pending)='integer' AND pending>=0),
    preparing INTEGER NOT NULL CHECK (typeof(preparing)='integer' AND preparing>=0),
    ready INTEGER NOT NULL CHECK (typeof(ready)='integer' AND ready>=0),
    served INTEGER NOT NULL CHECK (typeof(served)='integer' AND served>=0),
    cancelled INTEGER NOT NULL CHECK (typeof(cancelled)='integer' AND cancelled>=0),
    instructions TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    CHECK (ordered=pending+preparing+ready+served+cancelled),
    UNIQUE (restaurant_id,id),
    FOREIGN KEY (restaurant_id,order_id) REFERENCES orders(restaurant_id,id),
    FOREIGN KEY (restaurant_id,menu_item_id) REFERENCES menu_items(restaurant_id,id)
  );
  CREATE INDEX item_order ON order_items(restaurant_id,order_id);
  CREATE TABLE order_item_events (
    id TEXT PRIMARY KEY NOT NULL, restaurant_id TEXT NOT NULL, item_id TEXT NOT NULL,
    actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, action TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity>=0),
    previous_state TEXT, next_state TEXT NOT NULL, reason TEXT, created_at TEXT NOT NULL,
    FOREIGN KEY (restaurant_id,item_id) REFERENCES order_items(restaurant_id,id),
    FOREIGN KEY (restaurant_id,actor_id) REFERENCES restaurant_members(restaurant_id,user_id)
  );
  CREATE INDEX item_event_history ON order_item_events(restaurant_id,item_id,created_at);

  CREATE TRIGGER sync_active_session_assignment AFTER UPDATE OF server_id ON dining_tables
  WHEN OLD.server_id IS NOT NEW.server_id
  BEGIN
    INSERT INTO activity_logs(id,restaurant_id,actor_id,action,entity,entity_id,changes,created_at)
    SELECT lower(hex(randomblob(16))), ts.restaurant_id, ds.user_id, 'session_reassigned', 'session', ts.id,
      json_object('table',ts.table_name,'from',OLD.server_id,'to',NEW.server_id),strftime('%Y-%m-%dT%H:%M:%fZ','now')
    FROM table_sessions ts JOIN device_session ds ON ds.slot=1
    WHERE ts.restaurant_id=NEW.restaurant_id AND ts.table_id=NEW.id AND ts.status='active';
    UPDATE table_sessions SET server_id=NEW.server_id,
      server_name=(SELECT full_name FROM accounts WHERE id=NEW.server_id)
    WHERE restaurant_id=NEW.restaurant_id AND table_id=NEW.id AND status='active';
  END;
  PRAGMA user_version = 4;
`;
