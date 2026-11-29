import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { encode } from 'fast-png';
import QRCode from 'qrcode';

import { qrPayload } from '../lib/qr';

export function localQrMatrix(token: string, origin?: string) {
  const modules = QRCode.create(qrPayload(token, origin), { errorCorrectionLevel: 'M' }).modules;
  return { size: modules.size, data: modules.data };
}

export function localQrPng(token: string, origin?: string) {
  const { data, size } = localQrMatrix(token, origin);
  const border = 4;
  const scale = 8;
  const width = (size + border * 2) * scale;
  const pixels = new Uint8Array(width * width).fill(255);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (!data[row * size + column]) continue;
      for (let y = 0; y < scale; y++) {
        const first = ((row + border) * scale + y) * width + (column + border) * scale;
        pixels.fill(0, first, first + scale);
      }
    }
  }
  return encode({ width, height: width, data: pixels, channels: 1, depth: 8 });
}

export function saveLocalQr(token: string, id: string, origin?: string) {
  const png = localQrPng(token, origin);
  const folder = new Directory(Paths.document, 'resto-qr');
  folder.create({ idempotent: true, intermediates: true });
  const name = id.replace(/[^a-z0-9-]/gi, '');
  const file = new File(folder, 'resto-local-' + name + '.png');
  file.create({ overwrite: true });
  file.write(png);
  return file.uri;
}

export async function shareLocalQr(token: string, id: string, origin?: string) {
  if (!await isAvailableAsync()) throw new Error('Sharing is unavailable on this device.');
  await shareAsync(saveLocalQr(token, id, origin), { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share restaurant menu QR' });
}
