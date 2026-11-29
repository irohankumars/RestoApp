import { restoreDemoConfiguration } from '../repositories/demo.repository';
import { ownerTransaction } from '../repositories/scope.repository';

const development = typeof __DEV__ !== 'undefined' && __DEV__;
export const demoLogin = { email: development ? 'demo@restoapp.com' : '', password: development ? 'Demo@123' : '' };

export async function restoreDemo() {
  if (!development) throw new Error('Demo data is available only in development.');
  const [owner, operations] = await Promise.all([
    import('../database/migrations/demo-owner'), import('../database/migrations/demo-operations'),
  ]);
  await ownerTransaction((context) => restoreDemoConfiguration(context, owner.demoOwnerSeed, operations.demoOperationsSeed));
}
