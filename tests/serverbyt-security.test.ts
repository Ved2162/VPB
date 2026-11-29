import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { createTestDatabase } from './database';
import * as schema from '../src/db/schema';
import { signToken } from '../src/lib/auth';
import { clientAddress } from '../src/lib/trusted-client-address';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/db', () => ({ get db() { return state.db; } }));
vi.mock('@/lib/schedule-order-notification', () => ({ scheduleOrderNotification: vi.fn() }));
import { GET as catalog } from '../src/app/api/products/route';
import { POST as extra } from '../src/app/api/extra/route';
import { POST as admin } from '../src/app/api/admin/route';
import { PATCH as patchOrder } from '../src/app/api/orders/[id]/route';
import { rateLimitSource } from '../src/lib/delivery-server';

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let administrator: typeof schema.users.$inferSelect;
beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'isolated-serverbyt-tests-secret-not-for-production');
  database = await createTestDatabase(); state.db = database.db;
  [administrator] = await database.db.insert(schema.users).values({
    name: 'Local admin', phone: '9000000991', role: 'admin', passwordHash: 'unused-test-hash',
  }).returning();
});
afterEach(() => { delete process.env.TRUSTED_CLIENT_IP_HEADER; delete process.env.VERCEL; });
afterAll(async () => { vi.unstubAllEnvs(); await database.pg.close(); });
function mutation(path: string, body: object, method = 'POST') {
  return new Request('http://localhost' + path, { method, headers: {
    'Content-Type': 'application/json', cookie: 'vpb_token=' + signToken({ ...administrator, phone: administrator.phone! }),
  }, body: JSON.stringify(body) });
}

test('untrusted forwarded addresses cannot select a rate limit bucket', () => {
  delete process.env.VERCEL;
  const req = new Request('http://localhost', { headers: { 'x-forwarded-for': '192.0.2.1', 'x-vpb-client-ip': '192.0.2.2' } });
  expect(clientAddress(req)).toBeNull();
  process.env.TRUSTED_CLIENT_IP_HEADER = 'x-vpb-client-ip';
  expect(clientAddress(req)).toBe('192.0.2.2');
  for (const value of ['192.0.2.1, 192.0.2.2', 'garbage', '']) {
    expect(clientAddress(new Request('http://localhost', { headers: { 'x-vpb-client-ip': value } }))).toBeNull();
  }
  expect(clientAddress(new Request('http://localhost', { headers: { 'x-vpb-client-ip': '2001:db8::1' } }))).toBe('2001:db8::1');
});

test('trusted client buckets stay separate and return an actionable 429', async () => {
  process.env.TRUSTED_CLIENT_IP_HEADER = 'x-vpb-client-ip';
  const req = (ip: string) => new Request('http://localhost/api/products', { headers: { 'x-vpb-client-ip': ip } });
  await rateLimitSource(req('192.0.2.1'), 'catalog', 1, 60);
  await expect(rateLimitSource(req('192.0.2.1'), 'catalog', 1, 60)).rejects.toMatchObject({ status: 429 });
  await rateLimitSource(req('192.0.2.2'), 'catalog', 1, 60);
  await database.db.update(schema.deliveryRateLimits).set({ count: 300 }).where(sql`true`);
  const response = await catalog(req('192.0.2.1'));
  expect(response.status).toBe(429);
  expect(Number(response.headers.get('Retry-After'))).toBeGreaterThan(0);
  expect(await response.json()).toMatchObject({ ok: false });
});

test('invalid public catalog numbers and malformed pincodes return 400 instead of 500', async () => {
  for (const query of ['limit=-1', 'limit=NaN', 'limit=1.5', 'min=NaN', 'min=1.5', 'max=Infinity', 'max=1e300', 'cord=nope', 'cord=2147483648']) {
    expect((await catalog(new Request('http://localhost/api/products?' + query))).status).toBe(400);
  }
  expect((await extra(mutation('/api/extra', { res: 'pincode', pincode: 243001 }))).status).toBe(400);
  expect((await extra(mutation('/api/extra', { res: 'pincode', pincode: '243001' }))).status).toBe(200);
});

test('banner navigation blocks protocol-relative external hosts and accepts both store domains', async () => {
  expect((await admin(mutation('/api/admin', { res: 'banner', data: { title: 'Unsafe', link: '//evil.example/path' } }))).status).toBe(400);
  for (const domain of ['vpbbareillymaker.com', 'vpbbarelimacker.com']) {
    expect((await admin(mutation('/api/admin', { res: 'banner', data: { title: domain, link: `https://${domain}/shop` } }))).status).toBe(200);
  }
});

test('a null shipping address is rejected before any order write', async () => {
  const id = '00000000-0000-4000-8000-000000000099';
  const response = await patchOrder(mutation('/api/orders/' + id, { shippingAddress: null }, 'PATCH'), { params: Promise.resolve({ id }) });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: 'Invalid shipping address' });
});
