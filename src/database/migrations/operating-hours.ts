export const operatingHoursSchema = `
  CREATE TABLE restaurant_operating_hours (
    restaurant_id TEXT PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
    opens_at TEXT NOT NULL,
    closes_at TEXT NOT NULL
  );
  PRAGMA user_version = 10;
`;
