import { expect, test, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalDatabase } from '../scripts/local-database.mjs';

test('the isolated sandbox applies every migration once and preserves orders and cents after a database restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'vpb-sandbox-'));
  vi.stubEnv('DATABASE_URL', 'postgresql://do-not-connect.invalid/shared');
  let pg = await createLocalDatabase(join(directory, 'database'));
  try {
    await pg.query('INSERT INTO orders(order_number,subtotal,total) VALUES ($1,$2,$3)', ['SANDBOX-PERSISTENCE', '100.25', '95.24']);
    await pg.close();
    pg = await createLocalDatabase(join(directory, 'database'));
    expect((await pg.query('SELECT subtotal::text,total::text FROM orders WHERE order_number=$1', ['SANDBOX-PERSISTENCE'])).rows).toEqual([{ subtotal: '100.25', total: '95.24' }]);
    expect((await pg.query('SELECT count(*)::int AS count FROM vpb_migrations')).rows).toEqual([{ count: 13 }]);
  } finally {
    await pg.close();
    vi.unstubAllEnvs();
    await rm(directory, { recursive: true, force: true });
  }
});
