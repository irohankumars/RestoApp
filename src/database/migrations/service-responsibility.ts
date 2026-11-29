export const serviceResponsibilitySchema = `
  DROP TRIGGER IF EXISTS sync_active_session_assignment;
  DROP TRIGGER IF EXISTS request_session_table_insert;
  DROP TRIGGER IF EXISTS request_session_table_update;
  CREATE TABLE legacy_customer_requests (id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL, record TEXT NOT NULL);
  INSERT INTO legacy_customer_requests
  SELECT r.id,r.restaurant_id,json_object('table',r.table_id,'table_name',r.table_name,'session',r.session_id,
    'order',r.order_id,'reviewed_by',r.reviewed_by,'reviewed_at',r.reviewed_at,'reason',r.rejection_reason,
    'status',r.status,'submitted',r.submitted_at,'expires',r.expires_at,'items',
    (SELECT json_group_array(json_object('id',i.id,'menu_item',i.menu_item_id,'name',i.name,'quantity',i.quantity,'instructions',i.instructions))
     FROM order_request_items i WHERE i.restaurant_id=r.restaurant_id AND i.request_id=r.id))
  FROM order_requests r;
  DROP TABLE order_request_items;
  DROP TABLE order_requests;
  CREATE TABLE restaurant_qr (restaurant_id TEXT PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
    id TEXT NOT NULL UNIQUE, token TEXT NOT NULL UNIQUE, updated_at TEXT NOT NULL);
  INSERT INTO restaurant_qr SELECT restaurant_id,id,token,updated_at FROM qr_codes WHERE table_id IS NULL;
  DROP TABLE qr_codes;
  ALTER TABLE restaurants DROP COLUMN qr_requests;
  DROP INDEX IF EXISTS table_server;
  UPDATE dining_tables SET server_id=NULL WHERE server_id IS NOT NULL;
  UPDATE floor_plan_elements SET server_id=NULL WHERE server_id IS NOT NULL;
  CREATE TABLE session_responsibility (
    restaurant_id TEXT NOT NULL, session_id TEXT NOT NULL, user_id TEXT NOT NULL,
    PRIMARY KEY (restaurant_id,session_id,user_id),
    FOREIGN KEY (restaurant_id,session_id) REFERENCES table_sessions(restaurant_id,id),
    FOREIGN KEY (restaurant_id,user_id) REFERENCES restaurant_members(restaurant_id,user_id)
  );
  INSERT INTO session_responsibility SELECT restaurant_id,id,server_id FROM table_sessions WHERE server_id IS NOT NULL;
  INSERT OR IGNORE INTO session_responsibility
    SELECT o.restaurant_id,o.session_id,o.actor_id FROM orders o JOIN restaurant_members m
    ON m.restaurant_id=o.restaurant_id AND m.user_id=o.actor_id WHERE m.role='server';
  INSERT OR IGNORE INTO session_responsibility
    SELECT s.restaurant_id,s.id,a.actor_id FROM table_sessions s JOIN activity_logs a
    ON s.restaurant_id=a.restaurant_id AND a.entity='session' AND a.entity_id=s.id AND a.action='session_started'
    JOIN restaurant_members m ON m.restaurant_id=s.restaurant_id AND m.user_id=a.actor_id WHERE m.role='server';
  INSERT OR IGNORE INTO session_responsibility
    SELECT s.restaurant_id,s.id,m.user_id FROM table_sessions s JOIN activity_logs a
    ON s.restaurant_id=a.restaurant_id AND a.entity='session' AND a.entity_id=s.id AND a.action='session_reassigned'
    JOIN restaurant_members m ON m.restaurant_id=s.restaurant_id AND m.role='server'
      AND m.user_id IN (json_extract(a.changes,'$.from'),json_extract(a.changes,'$.to'));
  CREATE TABLE initial_order_drafts (
    restaurant_id TEXT NOT NULL, session_id TEXT NOT NULL, record TEXT NOT NULL,
    PRIMARY KEY (restaurant_id,session_id),
    FOREIGN KEY (restaurant_id,session_id) REFERENCES table_sessions(restaurant_id,id)
  );
  PRAGMA user_version = 8;
`;
