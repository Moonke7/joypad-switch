import { networkInterfaces } from 'node:os';
import { mkdir } from 'node:fs/promises';
import qrcode from 'qrcode-terminal';
import QRCode from 'qrcode';

const addresses = Object.values(networkInterfaces()).flat()
  .filter(n => n && n.family === 'IPv4' && !n.internal && !n.address.startsWith('100.'));
const ip = process.env.REACT_NATIVE_PACKAGER_HOSTNAME ||
  addresses.find(n => n.address.startsWith('192.168.'))?.address || addresses[0]?.address;
if (!ip) throw new Error('Conecta el Mac a Wi-Fi para generar el QR.');
const url = `exp://${ip}:8081?__expo_disable_fab=1&__expo_disable_auto_launch=1&__expo_disable_onboarding=1`;
await mkdir(new URL('../.runtime/', import.meta.url), { recursive: true });
await QRCode.toFile(new URL('../.runtime/Expo-QR.png', import.meta.url).pathname, url, { width: 700, margin: 3 });
console.log(`\nExpo Go: ${url}\n`);
qrcode.generate(url, { small: true });
