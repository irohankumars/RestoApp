export const demoOwnerSeed = `
-- The fixed hash is for the public sample credential only.
INSERT OR IGNORE INTO accounts (id,full_name,email,salt,password_hash)
VALUES ('de002000-0000-4000-8000-000000000001','Demo Owner','demo@restoapp.com',
        'e1fc067b122d36779006ea3b4d942f3d','047a02f43208dd6d934431134a919969351f166039f650e77ad6de77803db0e8');

INSERT OR IGNORE INTO restaurants (id,name,restaurant_type)
SELECT 'de002000-0000-4000-8000-000000000002','Juniper Cafe Demo','Cafe'
FROM accounts WHERE id='de002000-0000-4000-8000-000000000001' AND email='demo@restoapp.com';

INSERT OR IGNORE INTO restaurant_members (restaurant_id,user_id,role)
SELECT r.id,a.id,'owner' FROM accounts a CROSS JOIN restaurants r
WHERE a.id='de002000-0000-4000-8000-000000000001' AND a.email='demo@restoapp.com'
  AND r.id='de002000-0000-4000-8000-000000000002';
`;

