export const demoOwnerId = 'de002000-0000-4000-8000-000000000001';
export const demoRestaurantId = 'de002000-0000-4000-8000-000000000002';
export const demoServerId = 'de003000-0000-4000-8000-000000000001';
export const demoTableId = 'de003000-0000-4000-8000-000000000011';
export const demoFoodId = 'de003000-0000-4000-8000-000000000031';
export const demoScenarioId = 'de003000-0000-4000-8000-000000000041';

export function isDemoAccount(id: string) {
  return id === demoOwnerId || id === demoServerId || id === 'de001000-0000-4000-8000-000000000001';
}
