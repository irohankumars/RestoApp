import { randomUUID } from 'expo-crypto';

import type { Activity } from '../lib/management';
import { activityRepository } from '../repositories/activity.repository';
import { readScope, type Scope } from '../repositories/scope.repository';

export interface ActivityService {
  history(): Promise<Activity[]>;
}

export const activityService: ActivityService = {
  history: () => readScope(activityRepository.list),
};

export function recordActivity(context: Scope, action: string, entity: string, id: string, changes: object = {}) {
  activityRepository.insert(context, randomUUID(), action, entity, id, JSON.stringify(changes), new Date().toISOString());
}
