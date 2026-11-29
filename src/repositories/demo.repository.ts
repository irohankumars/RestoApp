import { demoOwnerId, demoRestaurantId } from '../lib/demo';
import type { Scope } from './scope.repository';

export function restoreDemoConfiguration({ db }: Scope, ownerSeed: string, operationsSeed: string) {
  db.execSync(ownerSeed);
  if (!db.getFirstSync('SELECT 1 FROM restaurant_members WHERE restaurant_id=? AND user_id=? AND is_active=1',
    demoRestaurantId, demoOwnerId)) {
    throw new Error('The demo owner account could not be restored. Existing local accounts were kept.');
  }
  db.execSync(operationsSeed);
}
