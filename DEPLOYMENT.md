# Serverbyt deployment — VPB

Prepared 29 November 2026. Nothing has been deployed. Local validation is recorded in [TEST_RESULTS.md](TEST_RESULTS.md); findings and remaining risks are in [SECURITY_REPORT.md](SECURITY_REPORT.md).

## Deployment decision and prerequisites

This is **Next.js 16.4.6 App Router + React 19 + TypeScript + PostgreSQL/Drizzle**. It requires a long-running Node.js **22.x or 24.x** process. It has server API routes, JWT cookies, OTP, PayU callbacks, database image storage and PDF invoices. It is not a Vite/static SPA; `public/`, `.next/`, or generated HTML alone cannot run the store. Do not add an `index.html` or PHP fallback. [Next.js deployment documentation](https://nextjs.org/docs/app/getting-started/deploying) describes the Node and static deployment distinction.

Serverbyt advertises autoscaling, SSL, CDN and DDoS services, but its [public hosting information](https://www.serverbyt.com/) does not establish persistent Node support for this specific account. **Serverbyt must confirm the requirements below before upload/cutover.** A PHP/static-only package cannot run this application. If unsupported, use a Node-capable service or VPS and ask Serverbyt to proxy these domains to it; retain the existing PostgreSQL database.

- A supervised persistent Node 22/24 process, restart controls, private application directory, build access or a target-compatible Linux build service, and enough memory for `next build`.
- Apache HTTPS reverse proxy to an assigned loopback/private port. File Manager alone cannot install the vhost configuration or create the Node process.
- Outbound PostgreSQL TLS connectivity and HTTPS connectivity to PayU, Renflair SMS and MSG91. MySQL is not a replacement for this schema.
- Private environment-variable settings, access/error/application logs, automatic SSL renewal and a scheduler for the notification worker.
- For multiple instances: use the same database and JWT secret, bound total connection pools (currently 10 connections per app instance), deploy the same build across instances, and preserve Next.js cache/RSC response semantics. This app uses database-backed uploads/counters, not local upload storage. Review Next.js multi-instance guidance before enabling scale-out.

## Domain and directory mapping

Leave `raykaimitation.com` and unrelated website files/settings unchanged. Retain the account-level configuration exactly:

```apache
#+PHPVersion
#=php85
AddHandler x-httpd-php85 .php
#-PHPVersion
```

| Domain | Public document root, relative to hosting account | Role in supplied example |
| --- | --- | --- |
| `vpbbareillymaker.com` | `vpbbareillymaker/` | Canonical application domain |
| `vpbbarelimacker.com` | `vpbbarelimacker/` | HTTPS redirect to canonical domain |

The canonical choice is an explicit **template assumption**, not a verified existing merchant setting. If the established production store/PayU origin is `vpbbarelimacker.com`, reverse the canonical and alias roles in the template and use that origin for `PAYU_BASE_URL`. Keep both public document roots separate. Do not point either document root at repository source or a Node runtime directory. `www` names are not enabled by these examples; add them only with explicit DNS, certificate and vhost configuration.

Place source/runtime releases in a private directory such as `~/apps/vpb/releases/20261129/` **outside all public document roots**. If the hosting panel only exposes public roots, ask support to provision a private application root. Do not upload source, archives, `.env`, `node_modules`, `.git` or backups into either public domain directory.

## Back up before changes

1. Download copies of each affected domain's current files and `.htaccess` with timestamps into private storage; record document roots, DNS, SSL, redirects, CDN rules and Node settings. Keep the parent `.htaccess` untouched.
2. Take a PostgreSQL backup/snapshot through the database provider and verify restoration in staging. Preserve `product_images`, users, orders, payment attempts and invoice tables. Keep backups outside public roots.
3. Preserve production environment settings privately. Do not paste credentials into tickets, Git, logs or this guide. Preserve the current `DATABASE_URL` and `JWT_SECRET` to retain stored data and valid sessions.
4. Keep the previous release and hosting operational until verification passes. This release does not require a new database migration; do not run schema push/reset or seeding during this hosting change.

Existing local config backups are in ignored `.audit-local/serverbyt-config-backup-20261129/`; that folder is not in the ZIP and is not a backup of the live server.

## Build and verify

Use the folder containing `package.json` as the project root. On the target Linux architecture/libc with Node 22/24:

```sh
npm ci --include=dev
npm run lint
npm run typecheck
npm test
PAYU_ENV=production npm run build:serverbyt
```

`build:serverbyt` uses webpack and enables Next's `output: 'standalone'`, generating `.next/standalone/server.js` and assembling its `public`, `.next/static` and invoice-font directories. It blanks private build credentials in the child process, removes traced environment-file copies from generated standalone output and does not connect to the production database. It leaves original local `.env` files untouched. `PAYU_ENV` controls the build-time CSP destinations: use `test` for a sandbox release and `production` for a live release, then rebuild when switching. All other operational credentials are runtime settings. No `basePath` or `assetPrefix` is needed when each domain serves `/`; do not insert document-root folder names in browser URLs.

For the complete browser fixture suite, build with the sandbox CSP (fixtures exercise both test and live destinations):

```sh
npx playwright install chromium
PAYU_ENV=test npm run test:e2e
# After browser tests, recreate the LIVE release:
PAYU_ENV=production npm run build:serverbyt
```

The browser harness creates its own local disposable PostgreSQL-compatible database and clears provider credentials. It does not use the live database. Real PayU/SMS/WhatsApp tests require separate staging approval and credentials. Source/history scanning uses `npm run security:secrets` in a Git checkout; a ZIP intentionally has no Git history. Run `npm audit` and `npm audit --omit=dev` from the installed release.

Do not upload this Mac's compiled native dependencies to Linux. The provided portable ZIP contains source and a lockfile, **not a prebuilt Linux runtime**. A target Linux build is required. The local production build demonstrates compilation only on macOS ARM64.

## Create packages

From this working copy (requires the `zip` command):

```sh
npm run package:serverbyt
```

Outputs `releases/vpb-serverbyt-source.zip`, a SHA-256 checksum file and a staged directory with `RELEASE_MANIFEST.json`. This allowlisted source package includes source, assets/fonts, lockfile, build tools, migrations, tests and deployment documentation. It excludes local databases, Git metadata, developer dependencies, real environment files, logs and debug artifacts. Files are normalized to 644 and directories to 755; the package is checked for known private local values without printing them.

For a minimal **runtime** archive, run on the target Linux architecture/libc after `build:serverbyt`:

```sh
npm run package:runtime
```

This creates `releases/vpb-serverbyt-linux-ARCH.zip`, with `server.js`, traced runtime dependencies, `.next`, `public/` and invoice fonts. Required traced `node_modules` are intentionally included in this Node runtime; development dependencies are not. Secrets, source maps and build cache are filtered. Next does not copy `public` and `.next/static` into standalone automatically; the packager supplies both, plus invoice fonts. [Next standalone documentation](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) explains the layout. The script refuses a runtime archive on macOS to prevent uploading incompatible `sharp`/native binaries to Linux.

For a managed panel that supports ordinary Next builds, `npm ci --include=dev`, `npm run build` and `npm start` remain available; output directory `.next`, with `NEXT_STANDALONE` and `NEXT_OUTPUT_DIR` unset. Use one deployment mode consistently. Do not use `npm start` to launch a standalone package; use `node server.js`.

## File Manager upload and Node setup

Perform these steps only after production approval:

1. In Serverbyt File Manager, navigate to the account's private `apps/vpb/releases/` directory. Create a new versioned release folder. Upload `vpb-serverbyt-source.zip` there, verify its SHA-256 checksum, and extract it. Its top-level folder is `vpb-serverbyt-source/`. Never extract it into either public root.
2. Open the panel's Node application settings, or have support create the application. Set the source application directory to that extracted folder, use Node 22/24 and configure install/build as above. Do not overwrite an existing app/release in place. If no Node/build control exists, support must build it or you must supply the Linux runtime ZIP from a compatible builder.
3. With shell/build access, build then run `npm run package:runtime`; extract that runtime archive to a separate private versioned runtime directory. For a managed build integration support may stage `.next/standalone` plus `public`, `.next/static` and `assets/invoice` equivalently. Use the runtime directory containing `server.js` as the startup working directory.
4. Set `NODE_ENV=production`, `HOSTNAME=127.0.0.1`, and `PORT` to the support-assigned loopback port (template uses 3000). Start command: `node server.js`. A managed panel may require a private container interface instead of loopback; follow its assigned listener and ensure the port cannot be reached publicly. Enable supervision and restart-on-failure. Do not use `next dev` or a background SSH process as the production service.
5. In File Manager, inspect `vpbbareillymaker/` and `vpbbarelimacker/` and retain their correct domain mappings. Application requests must reach Node through the panel's integration or the supplied administrator vhost template. No application source belongs here.
6. If support explicitly enables per-domain overrides, copy `deploy/apache/.htaccess` as `.htaccess` into **each affected public document root only**, after backing up the existing file. It is an optional file-exposure/error-document guard, not a proxy or SPA router. It intentionally leaves a bare directory without an app handler unavailable. With the supplied vhost's `AllowOverride None`, it is not used; vhost rules and Next perform request handling. Never put it in the account parent or `raykaimitation.com`.
7. Have support merge `deploy/apache/vpb-vhosts.conf.example` into the existing vhosts, replace account/certificate paths and port, check `apachectl configtest`, then reload gracefully. Do not add duplicate vhosts. `ProxyPass`/`ProxyPassReverse` are administrator directives, not `.htaccess` directives. See [Apache reverse proxy documentation](https://httpd.apache.org/docs/2.4/mod/mod_proxy.html).

The vhost redirects HTTP to canonical HTTPS and the alias to canonical HTTPS with 308, preserves query strings and methods, proxies all application routes/assets, overwrites forwarding headers, and uses default error responses. It does not rewrite into a missing file or increase `LimitInternalRecursion`. Support must retain its existing ACME challenge handler and SSL renewal integration. The example expects Apache to terminate HTTPS; if Serverbyt terminates TLS at an upstream load balancer, support must adapt redirects and trusted forwarding there to avoid HTTPS loops.

## Runtime environment

Use `.env.example` as the full name list. Set values through private Node settings; do not place an `.env` under a public root or prefix secrets with `NEXT_PUBLIC_`.

| Setting | Requirement |
| --- | --- |
| `DATABASE_URL` | Existing PostgreSQL database and restricted runtime login; valid TLS chain for remote connections. Confirm outbound firewall/CA access. |
| `JWT_SECRET` | Existing random secret, at least 32 characters. Rotate only as an intentional session-invalidation action. |
| `PAYU_ENABLED` | Preserve approved state; keep `false` for a new/unverified staging environment. |
| `PAYU_ENV`, `PAYU_CURRENCY` | Approved gateway mode (`test`/`production`) and `INR`; build CSP must match mode. |
| `PAYU_MERCHANT_KEY`, `PAYU_MERCHANT_SALT` | Current matching server credentials for that mode. Salt stays server-side. |
| `PAYU_BASE_URL` | Canonical HTTPS origin only, e.g. `https://vpbbareillymaker.com`; no subpath/query. |
| `RENFLAIR_API_KEY`, `MSG91_*`, `INVOICE_*`, `CRON_SECRET` | Preserve working settings; keep notifications disabled until configured on staging. |
| `ALLOW_SEED` | `false`. Do not carry seed credentials or `MIGRATION_DATABASE_URL` into runtime. |
| `TRUSTED_CLIENT_IP_HEADER` | Blank until ingress is verified; then `x-vpb-client-ip` with the supplied vhost. |

Apache must remove/overwrite `X-VPB-Client-IP` on every request and the Node listener must remain private before enabling the trusted header. With a CDN, support must first use `mod_remoteip` with only the CDN's published trusted networks and restrict direct origin access. Arbitrary `X-Forwarded-For` is not trusted. Otherwise source throttling uses a conservative shared bucket and account/phone throttles still apply.

Remove obsolete platform flags such as `VERCEL*`. Keep production database migrations as a separate authorized operation; `scripts/migrate.mjs` assumes an existing baseline schema. Do not run it to bootstrap a new empty production database. This hosting move needs no schema change. See existing payment/invoice documentation if the live schema is behind the current application.

## SSL, DNS, CDN and worker

- Confirm A/AAAA records for both exact domains match the assigned Serverbyt endpoints (including CDN configuration); remove stale AAAA records only after checking IPv6 support. Check with `dig +short A DOMAIN` and `dig +short AAAA DOMAIN`. Keep unrelated domains unchanged. Remove unnecessary wildcard records and wildcard domain bindings only for these domains, after confirming no legitimate subdomain uses them. DNS removal alone does not reject forged Host headers.
- Issue valid certificates for both domains **before** alias HTTPS redirects. Enable automatic renewal and Full/strict TLS between CDN and origin; do not use flexible HTTP-to-origin mode. Validate renewal challenge access. Existing app HSTS includes subdomains, so legitimate subdomains must support HTTPS.
- Use a single canonicalization layer; avoid conflicting panel, CDN, `.htaccess` and application redirects. Preserve POST callbacks. Set PayU success/failure/cancel URLs to `CANONICAL_ORIGIN/api/payment/payu/return` and webhook to `CANONICAL_ORIGIN/api/payment/payu/webhook`. Ask the merchant operator to verify these values; do not change gateway settings without approval.
- Cache hashed `/_next/static/` assets and immutable `/api/images/<hash>` responses, including the `w`/`v` query in the image cache key. Bypass caching for other `/api/*`, auth/admin/delivery/account/checkout and any response with `Set-Cookie` or `no-store`. Initially bypass HTML/RSC caching; preserve `Vary`, Next routing headers and streaming. Purge both domains' HTML and old error/redirect entries after cutover; keep old hashed assets during a rolling release.
- Enable provider DDoS/WAF protection; add conservative edge rate limits for login/OTP and public APIs. Do not challenge PayU return/webhook requests or authenticated scheduled jobs. Tune using measured logs; do not block all repeated IPs, payment clients, shared mobile IPs or all bots.
- Schedule the existing protected worker, using the private panel for the secret:

```sh
curl --fail --silent --show-error --max-time 110 \
  -H 'Authorization: Bearer REPLACE_PRIVATELY_WITH_CRON_SECRET' \
  https://vpbbareillymaker.com/api/internal/whatsapp
```

Retain one recovery schedule (the previous daily schedule was 03:00 UTC / 08:30 India time; verify the panel timezone). Disable the old host's worker only after the new one succeeds. Immediate notification dispatch remains in the app.

## Permissions

Public directories: **755**; public files: **644**; private credential files, if needed outside public roots: **600**, readable only by the app owner. Application directories/files can be 755/644 where required by the panel, with correct ownership. Keep the certificate private key under the provider's existing controls. Change permissions only within the explicitly chosen VPB release/public directory after checking the path in File Manager. Do not run account-wide recursive chmod/chown, and never use 777. The Node owner needs write access to its own Next cache, not the entire hosting account.

## Verify and cut over

First test the new origin in staging with separate test credentials/database. Then, following approval, verify the live canonical origin and alias without flooding:

```sh
curl --fail --show-error --max-time 15 https://vpbbareillymaker.com/api/health
curl -I --max-time 15 https://vpbbareillymaker.com/shop
curl -I --max-time 15 https://vpbbarelimacker.com/shop
curl -IL --max-redirs 5 --max-time 30 http://vpbbarelimacker.com/shop
```

Expect health `200 {"ok":true}`, shop 200, alias Location pointing once to canonical, HTTPS assets with correct MIME types, and denied sensitive paths. Test home, shop/search, an existing product URL pasted directly, page refresh/back, cart, mobile layouts, customer OTP, admin/delivery login, profile/address forms, image upload/reload, owned order access and invoice downloads. Check DevTools Console/Network for blocked forms/assets, mixed content, uncaught errors and unexpected 4xx/5xx. Unauthenticated protected requests and rejected attacks should still receive their intended 401/403/404/429 responses.

Perform a gateway sandbox payment/return/webhook and notification test only in staging. A live charge requires separate explicit approval. Confirm database persistence after a supervised app restart and cross-user access rejection. Check application/Apache logs and provider dashboards for failed callbacks. Do not claim live success from a local build or local test results.

## Troubleshooting and rollback

| Symptom | Evidence to collect and action |
| --- | --- |
| `AH00124` | Support must inspect the actual parent/child rewrite and ErrorDocument chain with temporary targeted rewrite tracing and correlate the request ID/time. Missing fallback entry points, local custom-error URLs rewritten into themselves, inherited rewrites and competing redirects are candidates, not confirmed causes here. Restore domain backups or use the direct Node proxy/default errors. Never increase recursion limits. |
| Homepage 403 | Check vhost/document-root mapping, ownership, directory traversal permissions, missing Node integration, inherited DirectoryIndex/deny rules, CDN/WAF and error logs. A private Node project has no public `index.html`; an Apache directory without an index and with listing disabled correctly returns 403. Do not enable directory listing or chmod 777. |
| Internal-page 404 | Confirm the request and `/_next/*` reach Node, exact Linux filename casing, and current release asset files. Next handles direct navigation; a static index fallback is incorrect. Distinguish missing product records from a server mapping failure. |
| 500 | Read Apache/app logs privately. A forbidden `.htaccess` directive/module causes Apache 500; remove the optional file from that domain or ask support to enable approved overrides. Check environment, DB TLS/firewall/schema and invoice assets for Node errors. Never expose stack traces/secrets publicly. |
| 502/503 | Node process down, wrong private port, startup/build mismatch or proxy timeout; inspect supervisor and loopback health. |
| HTTPS redirect loop | Check actual TLS termination, trusted forwarded scheme, CDN Full/strict mode, canonical host and duplicated panel rules; preserve legitimate Host. |
| Blank screen/assets fail | Inspect JS/CSS MIME/status and build IDs, deploy `.next/static` plus `public`, use root URL paths, purge cached HTML/errors and avoid mixing releases. |
| Unexpected CSRF 403 | Verify proxy preserves canonical Host and overwrites `X-Forwarded-Proto=https`; request Origin must match. Signed PayU return/webhook exemptions remain limited to those routes. |
| Many IPs/random hosts | Inspect correlated access/error/DNS/WAF logs and trusted source attribution. Shared IPs and scans are not evidence of a successful attack; preserve logs before deciding blocks. |

Rollback by pointing the supervised app/proxy back to the retained previous private release and restoring only these domains' saved settings, then restart gracefully and purge cached HTML/redirects. Keep the same database; no schema change is part of this release. If DNS changed, revert only the two affected domains and account for TTL. Do not restore an old database over new orders without reconciliation and explicit approval.

## Support message (prepared only; not sent)

> Please confirm that our Autoscaling Linux package can run a persistent Next.js 16.4.6 Node 22/24 service with a private app directory, supervised startup `node server.js`, assigned private port, outbound PostgreSQL TLS and outbound HTTPS. Domains are vpbbareillymaker.com → vpbbareillymaker/ and vpbbarelimacker.com → vpbbarelimacker/. Preserve the account parent PHP 8.5 handler and raykaimitation.com/unrelated sites. We see AH00124 and 403; please provide correlated access/error entries and the effective per-domain RewriteRule, ErrorDocument, DirectoryIndex, Options, AllowOverride, ownership and directory traversal configuration. Please identify the actual redirect chain, not raise LimitInternalRecursion. Can you merge the attached scoped vhost template (with the confirmed existing canonical merchant origin), preserve managed ACME renewal, proxy to the private Node port, overwrite X-VPB-Client-IP and forwarded scheme/Host correctly, reject unknown hostnames for these vhosts, and confirm DDoS/WAF/rate-limit/CDN settings? Confirm the actual TLS termination and trusted CDN IP handling. Please explain whether wildcard DNS/domain mappings exist and whether this plan supports build memory, cron and multiple instances. If Node is unsupported, please state the required plan/runtime alternative. Do not make production changes until we approve the reviewed configuration.
