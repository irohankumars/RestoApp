export const requestConsistencySchema = `
  CREATE TRIGGER request_session_table_insert BEFORE INSERT ON order_requests
  WHEN NEW.session_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM table_sessions WHERE restaurant_id=NEW.restaurant_id AND id=NEW.session_id AND table_id=NEW.table_id
  ) BEGIN SELECT RAISE(ABORT,'Request session belongs to another table'); END;
  CREATE TRIGGER request_session_table_update BEFORE UPDATE OF session_id,table_id,restaurant_id,order_id ON order_requests
  WHEN (NEW.session_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM table_sessions WHERE restaurant_id=NEW.restaurant_id AND id=NEW.session_id AND table_id=NEW.table_id
  )) OR (NEW.order_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM orders WHERE restaurant_id=NEW.restaurant_id AND id=NEW.order_id AND session_id=NEW.session_id
  )) BEGIN SELECT RAISE(ABORT,'Request order or session does not match the table visit'); END;
  PRAGMA user_version = 7;
`;
