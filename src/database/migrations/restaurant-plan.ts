export const restaurantPlanSchema = `
  CREATE TABLE restaurant_plan_documents (
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('draft','published')),
    id TEXT NOT NULL UNIQUE,
    document TEXT NOT NULL,
    PRIMARY KEY (restaurant_id,status)
  );
  PRAGMA user_version = 9;
`;
