import { spawnSync } from 'node:child_process';
import { cp, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

// Do not require production credentials to compile. Existing .env files stay
// untouched; empty inherited values prevent Next from loading their secrets.
const env = { ...process.env, NEXT_STANDALONE: 'true', NEXT_OUTPUT_DIR: '.next' };
for (const key of ['DATABASE_URL', 'MIGRATION_DATABASE_URL', 'JWT_SECRET', 'PAYU_MERCHANT_KEY',
  'PAYU_MERCHANT_SALT', 'RENFLAIR_API_KEY', 'MSG91_AUTH_KEY', 'CRON_SECRET',
  'SEED_ADMIN_PASSWORD', 'SEED_DEMO_PASSWORD']) env[key] = '';
env.PAYU_ENV = process.env.PAYU_ENV || 'production';
const result = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'build', '--webpack'], {
  stdio: 'inherit', env,
});
if (result.status === 0) {
  // Next traces local environment files into standalone even when build values
  // are overridden. Credentials belong exclusively in private runtime settings.
  const standalone = path.resolve('.next/standalone');
  for (const entry of await readdir(standalone)) {
    if (entry.startsWith('.env')) await rm(path.join(standalone, entry), { force: true });
  }
  // Next only traces server dependencies; assemble the full deployable layout.
  for (const [source, destination] of [
    ['public', 'public'], ['.next/static', '.next/static'], ['assets/invoice', 'assets/invoice'],
  ]) {
    await cp(path.resolve(source), path.join(standalone, destination), { recursive: true });
  }
}
process.exitCode = result.status ?? 1;
