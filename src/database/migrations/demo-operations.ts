import { demoFoodId, demoOwnerId, demoRestaurantId, demoServerId, demoTableId } from '../../lib/demo';

export const demoOperationsSeed = `
  INSERT OR IGNORE INTO accounts(id,full_name,email,salt,password_hash)
  SELECT '${demoServerId}','Demo Server','server@restoapp.com','44ea1c31f6dd0a96021e47b515e9b94a',
    '82a0ea42ef189a00ebb942d28b29432967a46cfbc9c03141811ce7dd0197d1eb'
  WHERE EXISTS (SELECT 1 FROM restaurant_members WHERE restaurant_id='${demoRestaurantId}' AND user_id='${demoOwnerId}');

  INSERT OR IGNORE INTO restaurant_members(restaurant_id,user_id,role)
  SELECT '${demoRestaurantId}',id,'server' FROM accounts
  WHERE id='${demoServerId}' AND email='server@restoapp.com'
    AND EXISTS (SELECT 1 FROM restaurant_members WHERE restaurant_id='${demoRestaurantId}' AND user_id='${demoOwnerId}');

  INSERT OR IGNORE INTO sections(id,restaurant_id,name,display_order,is_active,created_at,updated_at)
  SELECT sample.id,r.id,sample.name,sample.position,1,datetime('now'),datetime('now')
  FROM restaurants r CROSS JOIN (
    SELECT 'de003000-0000-4000-8000-000000000002' id,'Indoor' name,0 position
    UNION ALL SELECT 'de003000-0000-4000-8000-000000000003','Outdoor',1
  ) sample WHERE r.id='${demoRestaurantId}'
    AND EXISTS (SELECT 1 FROM restaurant_members WHERE restaurant_id=r.id AND user_id='${demoOwnerId}');

  WITH sample(id,section,table_name,seats,position,x,y) AS (VALUES
    ('${demoTableId}','Indoor','I1',4,0,0,0.12),
    ('de003000-0000-4000-8000-000000000012','Indoor','I2',4,1,0.5,0.48),
    ('de003000-0000-4000-8000-000000000013','Indoor','I3',6,2,1,0.12),
    ('de003000-0000-4000-8000-000000000014','Outdoor','O1',2,0,0,0.12),
    ('de003000-0000-4000-8000-000000000015','Outdoor','O2',4,1,0.5,0.48),
    ('de003000-0000-4000-8000-000000000016','Outdoor','O3',6,2,1,0.12)
  )
  INSERT OR IGNORE INTO dining_tables(id,restaurant_id,section_id,name,seats,is_active,display_order,x,y,created_at,updated_at)
  SELECT sample.id,s.restaurant_id,s.id,sample.table_name,sample.seats,1,sample.position,sample.x,sample.y,datetime('now'),datetime('now')
  FROM sample JOIN sections s ON s.restaurant_id='${demoRestaurantId}' AND s.name=sample.section
  ;

  WITH sample(id,name,position) AS (VALUES
    ('de003000-0000-4000-8000-000000000021','Breakfast',0),
    ('de003000-0000-4000-8000-000000000022','Beverages',1)
  )
  INSERT OR IGNORE INTO menu_categories(id,restaurant_id,name,description,display_order,is_active,created_at,updated_at)
  SELECT sample.id,r.id,sample.name,'',sample.position,1,datetime('now'),datetime('now')
  FROM sample JOIN restaurants r ON r.id='${demoRestaurantId}'
    AND EXISTS (SELECT 1 FROM restaurant_members WHERE restaurant_id=r.id AND user_id='${demoOwnerId}');

  WITH sample(id,category,name,price,position,available) AS (VALUES
    ('${demoFoodId}','Breakfast','Masala Dosa',14500,0,1),
    ('de003000-0000-4000-8000-000000000032','Breakfast','Idli',9000,1,1),
    ('de003000-0000-4000-8000-000000000033','Breakfast','Pongal',12000,2,0),
    ('de003000-0000-4000-8000-000000000034','Beverages','Filter Coffee',8000,0,1),
    ('de003000-0000-4000-8000-000000000035','Beverages','Lime Soda',9500,1,0)
  )
  INSERT OR IGNORE INTO menu_items
    (id,restaurant_id,category_id,name,description,price_paise,is_active,display_order,available,availability_at,availability_by,created_at,updated_at)
  SELECT sample.id,c.restaurant_id,c.id,sample.name,'',sample.price,1,sample.position,sample.available,datetime('now'),
    '${demoOwnerId}',datetime('now'),datetime('now')
  FROM sample JOIN menu_categories c ON c.restaurant_id='${demoRestaurantId}' AND c.name=sample.category;
`;
