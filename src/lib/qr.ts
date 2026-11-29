export function qrPayload(token: string, origin = process.env.EXPO_PUBLIC_MENU_URL ?? '') {
  let url: URL;
  try { url = new URL(origin); } catch { throw new Error('Configure the public HTTPS menu site first.'); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || !host.includes('.') || /^(localhost\.|\d+\.)/.test(host) || /\.(localhost|local|test|example|invalid|internal)$/.test(host)) {
    throw new Error('Use the HTTPS origin of the deployed public menu site.');
  }
  url.searchParams.set('menu', token);
  return url.toString();
}
