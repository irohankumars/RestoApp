export function qrPayload(token: string) {
  return 'restoapp://local-menu?token=' + encodeURIComponent(token);
}
