# VPB security and deployment review

Review date: 29 November 2026. Scope: `/Users/ved/project/project/VPB/vpb` only. No production changes, credential rotation, schema changes, live payments, flooding or IP blocks were performed. See [DEPLOYMENT.md](DEPLOYMENT.md) and [TEST_RESULTS.md](TEST_RESULTS.md).

## Architecture and inspection

Confirmed from `package.json`, lockfile, Next configuration and route implementation: Next.js 16.4.6 App Router, React 19.2.6, TypeScript 5.9.3, Tailwind 4, PostgreSQL through Drizzle/pg, JWT cookies, Renflair OTP, PayU hosted checkout, MSG91 notifications, database-backed uploads and PDFKit invoices. Node 22/24 is required. No PHP execution or static SPA deployment can replace the server features.

Before edits, inspected the project inventory and configurations, source imports and literal assets throughout `src`, scripts, migrations, tests and documentation, then reviewed authentication, authorization, mutations, uploads, pricing/payment reconciliation, queries, browser navigation, environment access and deployment paths. The import/asset inspection covered 188 files in these areas; no missing literal local imports, filename-case mismatches or missing literal referenced public assets were found. This is not a claim that arbitrary database-supplied external URLs are reachable. Baseline compilation and all 203 existing unit/integration tests passed. Dependencies matched the lockfile. No project `.htaccess` existed.

## Verified findings and changes

| Finding / root cause | Resolution and evidence |
| --- | --- |
| Full-stack runtime deployment was undocumented for Serverbyt; README described another host. Apache cannot execute TypeScript/Next API handlers by serving a source directory. | Added Serverbyt-specific private Node deployment guide, supervised startup requirements, scoped vhost/optional `.htaccess`, source packaging, Linux runtime packaging and standalone build mode. Local build and Apache tests pass; actual hosting capability remains unconfirmed. |
| Catalog GET caught **every** source-rate-limit exception, including deliberate 429 decisions, and continued querying products. | Rate-limit failures now propagate through the sanitized API error handler. Real database-backed regression test exhausts the counter and verifies 429. |
| On hosts other than Vercel, source limits had no trusted per-client attribution and used one shared fallback bucket. | Added an opt-in ingress-overwritten single-IP header with IP validation. Unconfigured/default behavior remains conservative. Never implicitly trusts arbitrary X-Forwarded-For. Tests cover IPv4, IPv6, invalid/list-valued headers, separate buckets and spoofed untrusted headers. Requires verified private ingress before enabling. |
| The shared error handler put retry information only in JSON, omitting the standard HTTP response header. | Sends `Retry-After` as well as existing JSON fields. Exhausted catalog regression test checks it. |
| Catalog numeric query parameters accepted invalid/fractional/out-of-range values that could trigger ORM/PostgreSQL errors and 500s. | Validate limit and PostgreSQL integer filter ranges; return 400. Preserve existing valid filters and upper limit cap. Regression tests include NaN, infinity, fractions, huge values and negative limits. |
| Pincode handler called `.trim()` on unvalidated JSON; numeric/object input could throw 500. | Validate text before trimming; valid six-digit text still works. Regression test verifies invalid input 400 and valid input 200. |
| Delivery pages placed their own `main` inside the root layout's `main`, yielding duplicate/nested primary landmarks. | Changed only the inner wrappers to `div`, preserving all styling and behavior; direct-page/mobile and delivery workflow browser checks validate the views. |
| Admin order update treated `null` shipping address as an object, then called `Object.entries(null)`. | Reject null as invalid address before querying/updating the order; regression test verifies 400. |
| Banner relative-path regex admitted `//external-host/path`; known-host rule also omitted the other supplied store domain. | Reject protocol-relative navigation and accept HTTPS links to both exact store domains. This was an administrator-controlled navigation validation flaw, not an unauthenticated account takeover or verified script execution. Regression tests exercise denial and both legitimate hosts. |
| Initial dependency audit reported 11 moderate findings, including vulnerable minimatch through lint tooling and esbuild through Drizzle's dev loader. | Applied compatible lockfile updates and scoped `@esbuild-kit/core-utils → esbuild ^0.25.0` override (resolved 0.25.12). Kept Drizzle 0.31.10; did not apply npm's suggested breaking downgrade. Full audit reports zero known vulnerabilities after changes; tests validate the affected tooling. [esbuild advisory](https://github.com/advisories/GHSA-67mh-4wv8-2f99), [minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249). |
| Next standalone tracing copied the ignored local `.env` into generated server output. Build-time blank values alone did not prevent that file copy. | Serverbyt build removes traced root `.env*` files from standalone after successful compilation. Release packager independently excludes environment files and checks packaged files against known private local values without printing values. Browser assets are scanned separately. Do not upload raw build/repository trees into public roots. |
| Local credential files had group/world-readable modes; many existing local source directories/files also used permissive modes. | Restricted the two project-local credential files to 600, without changing values. Source/runtime packages normalize directories to 755 and files to 644. No hosting-account-wide chmod/chown was performed. Live ownership/permissions still require hosting inspection. |

`forceConsistentCasingInFileNames` is explicit in TypeScript configuration. Build/package source lists exclude local secrets, Git, development databases, caches and debug output. Generated `releases/` staging is excluded from lint/TypeScript discovery to avoid rechecking copied source. Backups of eight existing build/config/documentation files were taken before their edits into ignored `.audit-local/serverbyt-config-backup-20261129/`; no secrets were copied there by this work.

## Existing controls verified and preserved

- **SQL injection:** reviewed Drizzle queries use parameter binding or static SQL fragments; search input is not concatenated into executable SQL. No verified injectable query was found in reviewed paths. Invalid type/range handling was fixed separately. This is a code review plus regression coverage, not an exhaustive penetration test.
- **Authentication/authorization:** JWT signatures allow HS256 only; HttpOnly, Secure production cookies and SameSite=Lax; API authorization rechecks database active status, role, session version and resource ownership. Existing tests cover forged JWTs, OTP replay/guess budgets, logout revocation, admin/delivery separation and cross-user order/address access.
- **CSRF/CORS:** browser mutations compare Origin/Fetch Metadata, with narrow signed PayU callback exemptions. There is no permissive wildcard credentialed CORS configuration. Ingress must preserve the public Host and overwrite the correct scheme; never expose the Node listener directly while trusting forwarded settings.
- **XSS/navigation:** React text rendering and safe return-path validation remain intact; existing browser tests verify hostile review HTML remains text and unsafe login returns stay local. Baseline CSP limits object, base, frame and payment form destinations. It is **not a complete script-src/nonce policy**; strict script CSP is a separate tested rollout because the app uses Next scripts and inline styling.
- **Uploads:** administrator authorization, bounded 4 MiB byte reads, image signature checks, Sharp decoding, dimension/frame limits, content-hash IDs, image MIME types and `nosniff` remain. No arbitrary file paths or executable upload destination are accepted. Images remain in PostgreSQL across deployments. Limit image endpoint/resize abuse at the edge as well.
- **Payments/database:** server-side pricing, account/order locks, inventory reservations, idempotent verified capture handling, callback hash/amount validation and owned-order reads remain unchanged. Tests use isolated provider doubles and local databases; actual merchant/provider operation is not verified by those tests. No schema/data changes were applied to a real database.
- **Secrets:** credentials are server environment settings, with no `NEXT_PUBLIC_` private keys. Database modules and payment functions initialize lazily; build does not require live credentials. Local secret scanner reports zero current findings in intended files/browser output/reachable history for its detectors; it cannot detect all possible secret formats.
- **Headers:** retain nosniff, DENY framing, referrer policy, restricted browser permissions, HSTS and payment CSP. Private API responses use no-store; content-hashed public images remain immutable. Public image optimizer is disabled. Existing HSTS includes subdomains; verify legitimate subdomain HTTPS before operating them.
- **Rate limits:** authentication/OTP/writes have shared database-backed counters. Source throttles need trusted ingress and edge limits to avoid database exhaustion. A health endpoint intentionally remains available for readiness checks; protect its traffic at the ingress.

## Historical/default-account action required

The existing source/history scanner reports **10 historical default-password occurrences** in reachable old seed code. It prints locations and commit IDs, not values. No current default credentials were added or exposed. Anyone who previously used those publicly known defaults must have the affected accounts rotated or disabled and sessions invalidated by an authorized operator. Repository history warnings do not prove those accounts exist in production or were exploited. This was not performed against the live database; do not claim it is resolved.

## Optional dependency upgrades identified

`npm outdated --json` was queried against npm on the review date. The table records installed and latest registry versions; a newer version alone is not a verified defect. Security fixes were applied above. These additional upgrades were not bundled into the hosting repair because several change toolchain/runtime behavior and need a separate compatibility release. The reviewed lockfile remains reproducible and has zero known npm audit findings at this date.

| Package | Installed | Latest |
| --- | --- | --- |
| `@electric-sql/pglite` | 0.5.8 | 0.6.1 |
| `@electric-sql/pglite-socket` | 0.2.11 | 0.3.1 |
| `@playwright/test` | 1.64.0 | 1.65.1 |
| `@tailwindcss/postcss`, `tailwindcss` | 4.1.17 | 4.3.5 |
| `@types/node` | 22.19.15 | 26.6.11 (keep aligned to Node 22/24 runtime) |
| `@types/pdfkit` | 0.17.6 | 0.17.7 |
| `@types/pg` | 8.18.0 | 8.23.1 |
| `@types/react` | 19.2.14 | 19.3.3 |
| `@types/react-dom` | 19.2.3 | 19.3.0 |
| `@types/svg-to-pdfkit` | 0.1.4 | 0.1.5 |
| `dotenv` | 17.3.1 | 18.0.10 |
| `drizzle-kit` | 0.31.10 | 0.31.11 |
| `drizzle-orm` | 0.45.2 | 0.45.4 |
| `eslint` | 9.39.4 | 10.16.0 |
| `lucide-react` | 1.52.0 | 1.84.0 |
| `pdfkit` | 0.20.2 | 0.21.0 |
| `pg` | 8.20.0 | 8.23.1 |
| `postcss` | 8.5.29 | 8.5.34 |
| `react`, `react-dom` | 19.2.6 | 19.3.1 |
| `sharp` | 0.35.5 | 0.35.6 |
| `typescript` | 5.9.3 | 7.0.2 |
| `vitest` | 5.0.3 | 5.1.2 |

## Apache errors: observed facts and unconfirmed causes

The supplied parent `AddHandler x-httpd-php85 .php` applies to PHP files; it does not run `.ts` files and by itself is not evidence of a rewrite loop. It was not changed. No live vhost configuration, child `.htaccess`, custom error mapping, access/error log export or hosting login was supplied.

Small read-only public checks on 29 November 2026 found:

- `vpbbareillymaker.com`: DNS resolution failed from the test resolver (`dig` returned SERVFAIL), so no HTTPS request could be made for it. This is not evidence of NXDOMAIN; support must inspect authoritative DNS, DNSSEC/delegation and resolver behavior.
- `vpbbarelimacker.com`: resolved to IPv4 `185.151.30.134` and IPv6 `2a07:7800::134`; HTTPS homepage returned **403** with Apache server header, while `/api/health` returned **404**.

These observations show current public access problems; the health path response does not establish that a Next process is configured behind Apache. They do not identify the effective document root, ownership, Node availability or rewrite chain. DNS/SSL/CDN may vary by resolver/location. No live deployment or successful application health check is claimed.

| Reported issue | What is established | What Serverbyt must inspect |
| --- | --- | --- |
| AH00124 internal recursion | User-reported Apache error; cannot reproduce the actual live rule chain from source. | Effective parent/child rewrites, DirectoryIndex subrequests, custom ErrorDocument targets and per-request rewrite trace. A nonexistent/self-rewritten fallback or error page is a candidate, not a confirmed finding. |
| 403 | Public alias homepage currently returns 403. | Correct vhost/document roots, traversal/owner/modes, deny/WAF rules, absent entry handler and Node mapping. A directory with no index and disabled listing can yield 403, but logs are required to assign that cause. |
| 404 | Public alias `/api/health` currently returns 404. | Whether API requests reach the intended Next runtime; asset/build/version mapping; hostname routing. |
| 500 | No live 500 reproduced by the limited checks. | Invalid/forbidden `.htaccess` directives, missing modules, runtime settings, database TLS/schema/provider failures if reported. |
| Multiple IPs/random subdomains | Traffic patterns were described, but logs/DNS zone were not provided. | Correlate status, paths, request IDs, source attribution, DNS wildcards and vhost aliases. Scanning/retries/distributed clients do not prove compromise. |

The supplied Apache template uses only the two named domains, fixed canonical redirects, a private backend, overwritten ingress headers and default error responses. The optional `.htaccess` guards public directories; it does not pretend a static fallback can run Node. Local Apache syntax and 13 request checks passed, including unknown-host and protected-file rejection. These tests do not validate Serverbyt's module permissions, certificates or load balancer.

## Hosting controls and remaining release gates

1. Confirm persistent Node support, private roots, correct mappings, SSL termination/renewal, outbound PostgreSQL/HTTPS and supervision. Build and validate native runtime dependencies on the target Linux architecture/libc. This Mac's native build is not a Linux deployable runtime.
2. Obtain effective vhosts and timestamp-correlated Apache logs to fix the actual AH00124/403 chain. Never raise recursion limits, enable public directory listing or use 777. Leave `raykaimitation.com` and unrelated domain settings unchanged.
3. Configure trusted source attribution and edge login/OTP/API limits; enable provider DDoS/bot protections with exemptions for signed payment callbacks and authorized jobs. Reject unknown hostnames in affected vhosts, review unnecessary wildcard DNS and monitor repeated failures before imposing scoped temporary blocks. No IP block list was inferred from repetition alone.
4. Bypass private API/account/checkout/admin/delivery caches, retain Next headers/streaming, cache immutable static/image assets with correct query keys and purge stale HTML/redirect/error caches. Use one canonical/HTTPS redirect authority.
5. Review historical default accounts and rotate/invalidate any affected live sessions. Review database credentials/privileges and backups privately; no secret values appear in deliverables.
6. Complete staging checks with genuine SMS, PayU test return/webhook and MSG91 configuration; then perform the live checklist after deployment approval. Local provider doubles do not establish external delivery/payment success.

The support message and step-by-step upload/rollback procedure are in [DEPLOYMENT.md](DEPLOYMENT.md). No message has been sent and no production approval is presumed.

## Changed files

- `.env.example`, `.gitignore`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `package.json`, `package-lock.json`, `README.md`.
- `src/lib/delivery-server.ts`, new `src/lib/trusted-client-address.ts`.
- `src/app/api/products/route.ts`, `src/app/api/extra/route.ts`, `src/app/api/admin/route.ts`, `src/app/api/orders/[id]/route.ts`.
- `src/app/delivery/login/page.tsx`, `src/components/delivery-dashboard.tsx` (landmark wrappers only).
- New `scripts/build-serverbyt.mjs`, `scripts/package-serverbyt.mjs`.
- New `deploy/apache/.htaccess`, `deploy/apache/vpb-vhosts.conf.example`.
- New `tests/serverbyt-security.test.ts`, `tests/e2e/deployment.spec.ts`.
- New `DEPLOYMENT.md`, `SECURITY_REPORT.md`, `TEST_RESULTS.md`.
- Ignored generated `.next/` build and `releases/` ZIP/staging/checksum; ignored backup folder. Permissions only: local `.env` and `.env.payu-sandbox.local` now 600. No environment contents changed.
