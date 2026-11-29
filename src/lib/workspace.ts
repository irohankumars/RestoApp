export const roles = ['owner', 'server'] as const;
export type Role = typeof roles[number];

export const permissions = {
  owner: { manageRestaurant: true },
  server: { manageRestaurant: false },
} satisfies Record<Role, { manageRestaurant: boolean }>;

export type Profile = { full_name: string; email: string };
export type Restaurant = {
  id: string;
  name: string;
  restaurant_type: string;
  phone: string | null;
  address: string | null;
  timezone: string;
  logo: string | null;
};

export type Workspace = {
  profile: Profile;
  membership: { role: Role; restaurant: Restaurant } | null;
  hasMembership: boolean;
};

export type RestaurantInput = { name: string; type: string; phone: string; address: string };


export function workspaceDestination(workspace: Workspace) {
  if (workspace.membership) return workspace.membership.role === 'owner' ? '/owner' : '/server';
  return workspace.hasMembership ? null : '/setup';
}
