import { PGlite } from '@electric-sql/pglite';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const source = await readFile(new URL('../src/db/schema.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
export const schema = {};
new Function('require', 'exports', compiled)(createRequire(import.meta.url), schema);

// Only PGlite is used here. This module never reads DATABASE_URL or .env.
export async function createLocalDatabase(dataDir) {
  const pg = await PGlite.create(dataDir ? { dataDir } : undefined);
  try {
    await pg.exec("SET timezone = 'UTC'");
    await pg.exec('BEGIN');
    const { rows } = await pg.query("SELECT to_regclass('public.users') AS baseline");
    if (!rows[0].baseline) {
      const baseline = Object.fromEntries(Object.entries(schema).filter(([name]) => !['payuAttempts', 'inventoryReservations', 'productImages', 'invoiceCounters', 'orderInvoices', 'invoiceCancellations', 'orderNotifications', 'deliveryStaff', 'deliveryProviders', 'shipments', 'shipmentHistory', 'deliveryAudit', 'deliveryRateLimits'].includes(name)));
      const snapshot = generateDrizzleJson(baseline);
      for (const column of ['username', 'session_version']) delete snapshot.tables['public.users'].columns[column];
      delete snapshot.tables['public.users'].uniqueConstraints.users_username_unique;
      for (const column of ['language', 'status', 'is_demo']) delete snapshot.tables['public.reviews'].columns[column];
      for (const column of ['checkout_key', 'payu_txn_id', 'payu_payment_id']) delete snapshot.tables['public.orders'].columns[column];
      for (const constraint of ['orders_checkout_key_unique', 'orders_payu_txn_id_unique', 'orders_payu_payment_id_unique']) delete snapshot.tables['public.orders'].uniqueConstraints[constraint];
      await pg.exec((await generateMigration(generateDrizzleJson({}), snapshot)).join('\n'));
    }
    await pg.exec('CREATE TABLE IF NOT EXISTS vpb_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const name of ['0001_delivery.sql', '0002_admin_username.sql', '0003_order_notifications.sql', '0004_invoices.sql', '0005_product_images.sql', '0006_official_couriers.sql', '0007_reviews.sql', '0008_session_revocation.sql', '0009_inventory_reservations.sql', '0010_payu.sql', '0011_payu_only_default.sql', '0012_product_content.sql', '0013_order_amount_precision.sql']) {
      const sql = (await readFile(new URL('../migrations/' + name, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const { rows } = await pg.query('SELECT checksum FROM vpb_migrations WHERE name = $1', [name]);
      if (rows.length && rows[0].checksum !== checksum) throw new Error('Local migration checksum mismatch: ' + name);
      if (!rows.length) {
        await pg.exec(sql);
        await pg.query('INSERT INTO vpb_migrations(name, checksum) VALUES ($1, $2)', [name, checksum]);
      }
    }
    await pg.exec('COMMIT');
    return pg;
  } catch (error) {
    await pg.exec('ROLLBACK').catch(() => {});
    await pg.close();
    throw error;
  }
}
