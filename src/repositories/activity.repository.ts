import type { Activity } from '../lib/management';
import type { Scope } from './scope.repository';

export const activityRepository = {
  list({ db, restaurant }: Scope) {
    return db.getAllSync<Activity>(
      'SELECT id,actor_id,action,entity,entity_id,changes,created_at FROM activity_logs WHERE restaurant_id=? ORDER BY created_at DESC,id LIMIT 100', restaurant,
    );
  },
  insert({ db, restaurant, actor }: Scope, id: string, action: string, entity: string, entityId: string, changes: string, timestamp: string) {
    db.runSync('INSERT INTO activity_logs(id,restaurant_id,actor_id,action,entity,entity_id,changes,created_at) VALUES (?,?,?,?,?,?,?,?)',
      id, restaurant, actor, action, entity, entityId, changes, timestamp);
  },
};
