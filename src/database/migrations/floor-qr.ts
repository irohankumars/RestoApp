export const floorQrSchema = `
  CREATE UNIQUE INDEX section_restaurant_id ON sections(restaurant_id,id);
  CREATE TABLE floor_plans (
    restaurant_id TEXT NOT NULL, section_id TEXT NOT NULL,
    created_at TEXT NOT NULL, PRIMARY KEY (restaurant_id,section_id),
    FOREIGN KEY (restaurant_id,section_id) REFERENCES sections(restaurant_id,id) ON DELETE CASCADE
  );
  CREATE TABLE floor_plan_versions (
    id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL, section_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft','published','archived')),
    width INTEGER NOT NULL CHECK (width BETWEEN 480 AND 4800),
    height INTEGER NOT NULL CHECK (height BETWEEN 400 AND 4800),
    modified_at TEXT NOT NULL, published_at TEXT,
    UNIQUE (restaurant_id,id),
    FOREIGN KEY (restaurant_id,section_id) REFERENCES floor_plans(restaurant_id,section_id) ON DELETE CASCADE
  );
  CREATE UNIQUE INDEX floor_plan_current_version ON floor_plan_versions(restaurant_id,section_id,status)
    WHERE status IN ('draft','published');
  CREATE TABLE floor_plan_elements (
    restaurant_id TEXT NOT NULL, version_id TEXT NOT NULL, id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('table','kitchen','handwash','entrance','exit','restroom','reception','counter','waiting','area')),
    table_id TEXT REFERENCES dining_tables(id) ON DELETE SET NULL,
    table_key TEXT, label TEXT NOT NULL, seats INTEGER NOT NULL CHECK (seats BETWEEN 0 AND 100),
    server_id TEXT, shape TEXT NOT NULL CHECK (shape IN ('round','square','rectangle')),
    x REAL NOT NULL CHECK (x BETWEEN 0 AND 1), y REAL NOT NULL CHECK (y BETWEEN 0 AND 1),
    width INTEGER NOT NULL CHECK (width BETWEEN 48 AND 540), height INTEGER NOT NULL CHECK (height BETWEEN 48 AND 540),
    rotation INTEGER NOT NULL CHECK (rotation BETWEEN 0 AND 359),
    PRIMARY KEY (version_id,id), UNIQUE (version_id,table_key),
    CHECK (kind <> 'table' OR (table_key IS NOT NULL AND seats>=1)),
    CHECK (kind = 'table' OR (table_id IS NULL AND table_key IS NULL AND seats=0 AND server_id IS NULL)),
    FOREIGN KEY (restaurant_id,version_id) REFERENCES floor_plan_versions(restaurant_id,id) ON DELETE CASCADE,
    FOREIGN KEY (restaurant_id,server_id) REFERENCES restaurant_members(restaurant_id,user_id)
  );
  CREATE TRIGGER floor_element_table_tenant BEFORE INSERT ON floor_plan_elements
  WHEN NEW.table_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM dining_tables WHERE id=NEW.table_id AND restaurant_id=NEW.restaurant_id
  ) BEGIN SELECT RAISE(ABORT,'Floor plan table belongs to another restaurant'); END;
  CREATE TRIGGER floor_element_table_tenant_update BEFORE UPDATE OF table_id,restaurant_id ON floor_plan_elements
  WHEN NEW.table_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM dining_tables WHERE id=NEW.table_id AND restaurant_id=NEW.restaurant_id
  ) BEGIN SELECT RAISE(ABORT,'Floor plan table belongs to another restaurant'); END;

  INSERT INTO floor_plans
  SELECT restaurant_id,id,strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM sections;
  INSERT INTO floor_plan_versions
  SELECT lower(hex(randomblob(16))),s.restaurant_id,s.id,'published',960,
    min(4800,max(720,((SELECT count(*) FROM dining_tables t WHERE t.restaurant_id=s.restaurant_id AND t.section_id=s.id)+2)/3*160)),
    strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
  FROM sections s WHERE EXISTS (SELECT 1 FROM dining_tables t WHERE t.restaurant_id=s.restaurant_id AND t.section_id=s.id);
  INSERT INTO floor_plan_elements
  SELECT t.restaurant_id,v.id,t.id,'table',t.id,t.id,t.name,t.seats,t.server_id,'rectangle',
    0.09+t.x*0.82,0.12+t.y*0.76,134,100,0
  FROM dining_tables t JOIN floor_plan_versions v ON v.restaurant_id=t.restaurant_id AND v.section_id=t.section_id;

  ALTER TABLE restaurants ADD COLUMN qr_requests INTEGER NOT NULL DEFAULT 0 CHECK (qr_requests IN (0,1));
  CREATE TABLE qr_codes (
    id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    table_id TEXT, token TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    FOREIGN KEY (restaurant_id,table_id) REFERENCES dining_tables(restaurant_id,id) ON DELETE CASCADE
  );
  CREATE UNIQUE INDEX qr_restaurant_code ON qr_codes(restaurant_id) WHERE table_id IS NULL;
  CREATE UNIQUE INDEX qr_table_code ON qr_codes(restaurant_id,table_id) WHERE table_id IS NOT NULL;

  CREATE TABLE order_requests (
    id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL, table_id TEXT NOT NULL, session_id TEXT,
    table_name TEXT NOT NULL, order_id TEXT, reviewed_by TEXT, reviewed_at TEXT, rejection_reason TEXT,
    status TEXT NOT NULL CHECK (status IN ('pending','accepted','rejected','expired','cancelled')),
    submitted_at TEXT NOT NULL, expires_at TEXT NOT NULL,
    UNIQUE (restaurant_id,id), UNIQUE (restaurant_id,order_id),
    CHECK ((status='accepted')=(order_id IS NOT NULL)),
    FOREIGN KEY (restaurant_id,table_id) REFERENCES dining_tables(restaurant_id,id),
    FOREIGN KEY (restaurant_id,session_id) REFERENCES table_sessions(restaurant_id,id),
    FOREIGN KEY (restaurant_id,order_id) REFERENCES orders(restaurant_id,id),
    FOREIGN KEY (restaurant_id,reviewed_by) REFERENCES restaurant_members(restaurant_id,user_id)
  );
  CREATE INDEX request_inbox ON order_requests(restaurant_id,status,expires_at,table_id);
  CREATE TABLE order_request_items (
    id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL, request_id TEXT NOT NULL, menu_item_id TEXT NOT NULL,
    name TEXT NOT NULL, quantity INTEGER NOT NULL CHECK (typeof(quantity)='integer' AND quantity BETWEEN 1 AND 20),
    instructions TEXT NOT NULL CHECK (length(instructions)<=300),
    FOREIGN KEY (restaurant_id,request_id) REFERENCES order_requests(restaurant_id,id),
    FOREIGN KEY (restaurant_id,menu_item_id) REFERENCES menu_items(restaurant_id,id)
  );
  CREATE INDEX request_items_request ON order_request_items(restaurant_id,request_id);
  PRAGMA user_version = 6;
`;
