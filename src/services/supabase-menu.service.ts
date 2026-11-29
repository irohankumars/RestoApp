export async function readPublishedMenu(token: string): Promise<unknown | null> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Configure the Supabase project URL and publishable key.');
  if (!key.startsWith('sb_publishable_')) throw new Error('Use a Supabase publishable key.');
  const endpoint = new URL('/rest/v1/rpc/read_restaurant_menu', url);
  if (endpoint.protocol !== 'https:') throw new Error('Supabase must use HTTPS.');
  const response = await fetch(endpoint.toString(), {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
  });
  if (!response.ok) throw new Error('Could not check the published menu (' + response.status + ').');
  return response.json();
}
