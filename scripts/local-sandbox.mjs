// Opt-in localhost runner. Only the SMS key is read from .env; the database is always local.
import { createLocalDatabase, schema } from './local-database.mjs';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { drizzle } from 'drizzle-orm/pglite';
import { getTableColumns } from 'drizzle-orm';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { parse } from 'dotenv';
import bcrypt from 'bcryptjs';
import next from 'next';

const origin = 'http://127.0.0.1:3000';
const directory = new URL('../.local-sandbox/', import.meta.url);
let smsApiKey = process.env.RENFLAIR_API_KEY?.trim() || '';
if (!smsApiKey) {
  try { smsApiKey = parse(await readFile(new URL('../.env', import.meta.url), 'utf8')).RENFLAIR_API_KEY?.trim() || ''; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
// Refuse a second runner before opening the persistent database directory.
for (const port of [3000, 54330]) {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', () => reject(new Error(`Local sandbox port ${port} is already in use. Stop the existing server first.`)));
    probe.listen(port, '127.0.0.1', () => probe.close(resolve));
  });
}
const credentials = parse(await readFile(new URL('../.env.payu-sandbox.local', import.meta.url), 'utf8'));
if (!credentials.PAYU_MERCHANT_KEY?.trim() || !credentials.PAYU_MERCHANT_SALT?.trim()) {
  throw new Error('Put PayU TEST key and salt in .env.payu-sandbox.local before running the sandbox.');
}
await mkdir(directory, { recursive: true, mode: 0o700 });
const settingsFile = new URL('settings.json', directory);
let settings;
try { settings = JSON.parse(await readFile(settingsFile, 'utf8')); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  settings = { jwtSecret: randomBytes(48).toString('hex'), password: randomBytes(24).toString('base64url') };
  await writeFile(settingsFile, JSON.stringify(settings), { mode: 0o600, flag: 'wx' });
}
if (typeof settings.jwtSecret !== 'string' || settings.jwtSecret.length < 32 || typeof settings.password !== 'string' || settings.password.length < 12) {
  throw new Error('Local sandbox settings are invalid. Restore .local-sandbox/settings.json before restarting.');
}
const pg = await createLocalDatabase(new URL('database', directory).pathname);
const db = drizzle(pg);
try {
  const { rows } = await pg.query('SELECT id FROM users WHERE phone=$1', ['9000000120']);
  if (!rows.length) {
    const [customer] = await db.insert(schema.users).values({ name: 'Sandbox Customer', phone: '9000000120',
      email: 'sandbox@example.com', passwordHash: await bcrypt.hash(settings.password, 10) }).returning();
    await db.insert(schema.addresses).values({ userId: customer.id, name: customer.name, phone: customer.phone,
      addressLine: 'Sandbox delivery address', city: 'Ahmedabad', state: 'Gujarat', pincode: '382350', isDefault: true });
  }
  const existing = await pg.query('SELECT 1 FROM products LIMIT 1');
  if (!existing.rows.length) {
    let catalog;
    try { catalog = JSON.parse(await readFile(new URL('catalog.json', directory), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (catalog) {
      for (const [name, values] of [['productImages', catalog.images || []], ['categories', catalog.categories || []], ['products', catalog.products || []]]) {
        const table = schema[name];
        const columns = getTableColumns(table);
        for (const value of values) {
          // Ignore API-only fields and let new local timestamps use defaults.
          const row = Object.fromEntries(Object.entries(value).filter(([key]) => key in columns && !['createdAt', 'updatedAt'].includes(key)));
          await db.insert(table).values(row).onConflictDoNothing();
        }
      }
    } else {
      await db.insert(schema.products).values({ name: 'Sandbox manjha', slug: 'sandbox-manjha', sku: 'SANDBOX-MANJHA',
        price: 100, stockQuantity: 100, images: ['/images/manjha/m01.png'], featured: true });
    }
  }
} catch (error) { await pg.close(); throw error; }

// Set every integration explicitly before Next can discover the normal .env.
Object.assign(process.env, { NODE_ENV: 'production', DATABASE_URL: 'postgresql://127.0.0.1:54330/postgres',
  MIGRATION_DATABASE_URL: '', JWT_SECRET: settings.jwtSecret, NEXT_OUTPUT_DIR: '.next',
  PAYU_ENABLED: 'true', PAYU_ENV: 'test', PAYU_CURRENCY: 'INR', PAYU_BASE_URL: origin,
  PAYU_MERCHANT_KEY: credentials.PAYU_MERCHANT_KEY.trim(), PAYU_MERCHANT_SALT: credentials.PAYU_MERCHANT_SALT.trim(),
  RENFLAIR_API_KEY: smsApiKey, MSG91_WHATSAPP_ENABLED: 'false', MSG91_AUTH_KEY: '', CRON_SECRET: '', ALLOW_SEED: 'false' });
const socket = new PGLiteSocketServer({ db: pg, host: '127.0.0.1', port: 54330, maxConnections: 20 });
await socket.start();
const app = next({ dev: false, hostname: '127.0.0.1', port: 3000 });
await app.prepare();
const handler = app.getRequestHandler();
const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  if (url.pathname === '/__sandbox') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' });
    res.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VPB PayU sandbox</title>
      <body style="font:18px system-ui;max-width:640px;margin:12vh auto;padding:24px;background:#fffaf0;color:#2b140d">
      <h1>VPB PayU sandbox</h1><p>Local test store. PayU is in test mode; no real money is charged.</p>
      <p>Your test orders and cart survive refreshes and server restarts. WhatsApp notifications are disabled.</p>
      <p>${smsApiKey ? 'You can also sign in with your own phone using SMS OTP.' : 'SMS is not configured. Use the test customer below.'}</p>
      <form method="post" action="/__sandbox/login"><button style="font:inherit;padding:16px;border:0;border-radius:12px;background:#7a1f1f;color:white">Open test store</button></form>
      <p>Use PayU's official sandbox card details on its payment page.</p></body></html>`);
    return;
  }
  if (url.pathname === '/__sandbox/login') {
    if (req.method !== 'POST' || req.headers.origin !== origin) { res.writeHead(403); res.end(); return; }
    try {
      // This helper exists only in this loopback runner. The application still
      // authenticates normally and issues its own HttpOnly session cookie.
      const login = await fetch(origin + '/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify({ action: 'login', phone: '9000000120', password: settings.password }) });
      if (!login.ok) { res.writeHead(login.status, { 'Content-Type': 'text/plain' }); res.end('Test sign-in unavailable. Wait a minute and try again.'); return; }
      res.writeHead(303, { 'Set-Cookie': login.headers.getSetCookie(), Location: '/shop', 'Cache-Control': 'no-store' });
      res.end();
    } catch { res.writeHead(503); res.end('Local sign-in unavailable. Retry shortly.'); }
    return;
  }
  handler(req, res);
});
server.listen(3000, '127.0.0.1', () => {
  console.log('PayU TEST store ready: ' + origin + '/__sandbox');
  console.log('SMS OTP: ' + (smsApiKey ? 'enabled with configured server-side key' : 'not configured'));
});
async function stop() {
  const deadline = setTimeout(() => process.exit(0), 5000); deadline.unref();
  server.closeAllConnections(); server.close(); await socket.stop(); await app.close(); await pg.close(); process.exit(0);
}
process.on('SIGINT', stop); process.on('SIGTERM', stop);
