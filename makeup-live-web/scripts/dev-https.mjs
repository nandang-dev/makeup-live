// Dev server HTTPS untuk uji dari HP di LAN: kamera (getUserMedia) hanya aktif di koneksi aman.
// Sertifikat dibuat mkcert untuk localhost + semua IP LAN mesin ini.
// HP penguji harus memasang rootCA.pem dari `mkcert -CAROOT` sebagai sertifikat CA tepercaya.
// Pakai: npm run dev:https   (PORT=5443 default)
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';

const PORT = process.env.PORT ?? '5443';
const ips = Object.values(networkInterfaces()).flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
const dir = resolve('certs');
const key = join(dir, 'dev-key.pem');
const cert = join(dir, 'dev-cert.pem');
mkdirSync(dir, { recursive: true });

try {
  execFileSync('mkcert', ['-key-file', key, '-cert-file', cert, 'localhost', '127.0.0.1', ...ips], { stdio: 'inherit' });
} catch {
  console.error('mkcert tidak ditemukan. Pasang dulu: brew install mkcert && mkcert -install');
  process.exit(1);
}
if (!existsSync(cert)) process.exit(1);

const caRoot = execFileSync('mkcert', ['-CAROOT']).toString().trim();
console.log(`\nBuka dari HP: ${ips.map((ip) => `https://${ip}:${PORT}/`).join('  atau  ')}`);
console.log(`HP itu perlu memasang CA: ${join(caRoot, 'rootCA.pem')}\n`);

const child = spawn('npm', ['run', 'dev', '-w', 'apps/web', '--', '--host', '0.0.0.0', '--port', PORT], {
  stdio: 'inherit',
  env: { ...process.env, ML_HTTPS_KEY: key, ML_HTTPS_CERT: cert },
});
child.on('exit', (code) => process.exit(code ?? 0));
