import { cp, mkdir, readFile, readdir, rm, stat, chmod, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';

const root = fileURLToPath(new URL('../', import.meta.url));
const runtime = process.argv.includes('--runtime');
if (runtime && process.platform !== 'linux') {
  throw new Error('Build and package the runtime on the target Linux architecture/libc. Use package:serverbyt for a portable source ZIP on this machine.');
}
const releases = path.join(root, 'releases');
const name = runtime ? `vpb-serverbyt-linux-${process.arch}` : 'vpb-serverbyt-source';
const stage = path.join(releases, name);
await mkdir(releases, { recursive: true });
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { mode: 0o755 });

// Explicit allowlist: no .git, local databases, credentials, debug logs or
// developer node_modules. Source ZIP is installed and built privately on Linux.
const sourceFiles = ['src', 'public', 'assets/invoice', 'migrations', 'scripts', 'tests', 'docs', 'deploy',
  'package.json', 'package-lock.json', 'next.config.ts', 'next-env.d.ts', 'tsconfig.json',
  'postcss.config.mjs', 'eslint.config.mjs', 'vitest.config.mts', 'playwright.config.ts',
  'playwright.payu-sandbox.config.ts', '.nvmrc', '.env.example', 'README.md',
  'DEPLOYMENT.md', 'SECURITY_REPORT.md', 'TEST_RESULTS.md'];
const denied = name => (name.startsWith('.env') && name !== '.env.example') ||
  ['.git', '.DS_Store'].includes(name) || /\.(?:log|map|pem|key|local\.md)$/.test(name);
const filter = src => !denied(path.basename(src)) && !src.includes(`${path.sep}.next${path.sep}cache`);
if (runtime) {
  await stat(path.join(root, '.next/standalone/server.js'));
  await cp(path.join(root, '.next/standalone'), stage, { recursive: true, filter, dereference: true });
  for (const [src, dest] of [['public', 'public'], ['.next/static', '.next/static'], ['assets/invoice', 'assets/invoice']]) {
    await cp(path.join(root, src), path.join(stage, dest), { recursive: true, filter });
  }
  for (const file of ['DEPLOYMENT.md', 'SECURITY_REPORT.md', 'TEST_RESULTS.md']) {
    await cp(path.join(root, file), path.join(stage, file));
  }
} else {
  for (const file of sourceFiles) await cp(path.join(root, file), path.join(stage, file), { recursive: true, filter });
}

// Compare against private local values without printing them. The heuristic
// check complements the source/history scanner; it is not a secret detector guarantee.
const known = [];
for (const file of (await readdir(root)).filter(name => name.startsWith('.env') && name !== '.env.example')) {
  if (!(await stat(path.join(root, file))).isFile()) continue;
  for (const [key, value] of Object.entries(parse(await readFile(path.join(root, file))))) {
    if (/SECRET|SALT|API_KEY|AUTH_KEY|PASSWORD|TOKEN|PRIVATE_KEY|DATABASE_URL/.test(key) && value.length >= 12) known.push(value);
  }
}
const manifest = [];
async function inspect(dir) {
  await chmod(dir, 0o755);
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Unexpected symlink in release: ' + path.relative(stage, file));
    if (entry.isDirectory()) { await inspect(file); continue; }
    if (denied(entry.name)) throw new Error('Disallowed release file: ' + entry.name);
    await chmod(file, 0o644);
    const bytes = await readFile(file);
    if (known.some(secret => bytes.includes(Buffer.from(secret)))) throw new Error('Private local value found in release: ' + path.relative(stage, file));
    manifest.push({ path: path.relative(stage, file), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
}
try {
  await inspect(stage);
  await writeFile(path.join(stage, 'RELEASE_MANIFEST.json'), JSON.stringify({
    kind: runtime ? 'linux-node-runtime' : 'source-build-on-linux',
    builtOn: { platform: process.platform, architecture: process.arch, node: process.version },
    createdAt: new Date().toISOString(), files: manifest,
  }, null, 2) + '\n', { mode: 0o644 });
  const archive = path.join(releases, name + '.zip');
  await rm(archive, { force: true });
  execFileSync('zip', ['-q', '-r', archive, name], { cwd: releases });
  const digest = createHash('sha256').update(await readFile(archive)).digest('hex');
  await writeFile(archive + '.sha256', `${digest}  ${name}.zip\n`, { mode: 0o644 });
  console.log(`Created ${archive} (${manifest.length} files); private-value check passed.`);
} catch (error) {
  await rm(stage, { recursive: true, force: true });
  throw error;
}
