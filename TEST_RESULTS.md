# Validation results — 29 November 2026

Local environment: macOS ARM64, project-local Node **22.16.0**, npm 10.9.2, Next.js **16.4.6**, Apache **2.4.67**. The shell's default Node was 26; checks used `.local-node/bin` to match the declared Node 22/24 engines. Use a current patched Node 22/24 on the production host. No production database, paid transaction or production deployment was used for testing.

## Completed local checks

| Check | Result |
| --- | --- |
| Baseline `npm run typecheck` | Passed before changes. |
| Baseline `npm test` | 203 tests passed in 20 files. |
| Final `npm test` | **208 passed in 21 files**, including five new Serverbyt/security regression tests. |
| `npm run lint` | Exit 0; **0 errors, 4 existing `no-img-element` performance warnings**. Native responsive image rendering/preview behavior was retained. |
| `npm run typecheck` | Passed; explicit filename-casing consistency enabled. |
| `PAYU_ENV=production npm run build:serverbyt` | Passed webpack compilation, TypeScript, page generation and server tracing. Output `.next/standalone/server.js`, with live payment CSP and assembled public/static/invoice assets. |
| `PAYU_ENV=test npm run test:e2e` | **45 browser tests passed** against a local disposable PostgreSQL-compatible database and sandbox build policy. |
| Final production-policy focused browser checks | **6 passed**: direct navigation/refresh across 13 public routes, protected direct URLs/404s, mobile public layouts, admin → delivery → customer flow, live PayU transport fixture under live CSP, production security headers/cookies. |
| Separate standalone runtime smoke | **28 HTTP checks passed** from a temporary copied release with its own database/socket. Validated homepage/shop/product, script/style assets referenced by HTML, images/logo/favicon, catalog/database/auth, protected redirect, 404 behavior and real generated PDF with invoice fonts/logo. Live CSP includes secure.payu.in and excludes test.payu.in. |
| Apache configuration | Administrator template passed `httpd -t` after substituting temporary account paths, local ports and a temporary self-signed test certificate. No system Apache configuration was changed. |
| Apache HTTP tests | **13 checks passed**: both allowed domain hosts, unknown/random host rejection, `.env`/server source protection, missing route 404, ACME exception, HTTP/alias canonical redirects preserving query string, proxying shop and database health through local Apache TLS. No unexpected recursion was observed. |
| Imports/assets inspection | No missing literal local imports, filename-case mismatches or missing referenced literal public assets in inspected files. This does not validate every possible dynamic/external URL. |
| `npm audit` | **0 known vulnerabilities** after dependency updates. Initial full audit had 11 moderate findings. |
| `npm audit --omit=dev` | **0 known vulnerabilities**. Advisory results are point-in-time, not a security guarantee. |
| `npm run security:secrets` | Exit 0; zero current secret findings with its detectors. **10 historical seed default-password warnings remain**, requiring operator review of any affected deployed accounts. No credential values printed. |
| Source ZIP | Created `releases/vpb-serverbyt-source.zip`; **241 manifest files** verified by SHA-256, ZIP integrity passed, directories 755/files 644, expected assets/fonts/Apache/docs included, and real environment/Git/developer dependencies excluded. Archive checksum is in the adjacent `.zip.sha256` file. |
| Runtime ZIP platform guard | Confirmed the script refuses runtime packaging on macOS; only a target-compatible Linux build can produce the production runtime ZIP. |

The existing browser tests cover authentication/OTP behavior, forms, role/ownership boundaries, reviews/XSS rendering, product editing, uploaded image persistence/resizing, cart/shipping totals, invoice downloads, courier operations, responsive views, payment retries/back/refresh/reconciliation and loading recovery. External payment/SMS/WhatsApp provider interactions are doubles where used. The additional route test found no uncaught browser page exceptions or failed local script/style/image/font responses for the exercised pages.

## Test findings corrected during validation

- The first browser run used the final live payment CSP against fixtures submitting to `test.payu.in`: 39 passed, 6 sandbox-form scenarios failed because the live policy blocked them. Rebuilt with `PAYU_ENV=test` and reran the entire existing suite: 45/45 passed. Then rebuilt the live-policy artifact and validated the live form destination separately. Production sandbox destinations were not re-enabled to satisfy fixtures.
- The added direct-route test initially detected two nested `main` landmarks on delivery login (the dashboard had the same wrapper pattern). Changed the inner wrappers to `div` with identical classes; rebuilt and reran the direct/mobile and complete delivery workflow checks successfully.
- Next standalone tracing copied the ignored `.env` file even with empty build credentials. Added output cleanup and a second packaging filter; the final standalone has no root `.env*` files. Temporary standalone tests use only generated local credentials and a disposable database.
- Apache's first temporary launch attempted to write a proxy mutex into the OS runtime directory. Moved only the **test instance's** runtime/mutex paths to `/private/tmp`; syntax and request checks then passed. This is a local harness adjustment, not an observed Serverbyt issue.

## Live read-only observations (not deployment validation)

Only two named domains were queried, with two HTTPS GETs for the resolvable domain. No random-host probes, login attempts, mutation API calls, payments or destructive tests were sent to the live site.

| Target | Observation |
| --- | --- |
| `vpbbareillymaker.com` DNS A lookup | Resolver returned **SERVFAIL**, no answer. `getaddrinfo` also failed; no HTTPS request to this domain was possible. This does not establish NXDOMAIN. |
| `vpbbarelimacker.com` DNS | IPv4 `185.151.30.134`; IPv6 `2a07:7800::134`. Follow-up A lookup returned NOERROR. |
| `https://vpbbarelimacker.com/` | **403**, Apache server header. |
| `https://vpbbarelimacker.com/api/health` | **404**, Apache server header. |

The observations are from this resolver/network and may differ elsewhere. The actual vhost configuration, DNS zone/DNSSEC, live Apache logs, runtime availability, document-root permissions, SSL renewal/CDN behavior and historical AH00124 request chain were not available for inspection. Their root causes remain hosting-side investigation tasks. No live fix or successful live deployment is claimed.

## Remaining verification after hosting preparation and approval

- Build/install and smoke-test on the **target Linux architecture/libc**. The supplied portable source ZIP requires that build; the local macOS native output must not be used as a Linux runtime.
- Confirm Serverbyt supports persistent Node, private application directories, supervision, reverse proxy, trusted IP headers, PostgreSQL TLS egress, SSL renewal, cron and suitable build resources.
- Verify both domain mappings and canonical merchant origin, fix SERVFAIL and obtain actual rewrite/error logs for AH00124/403 before changing live configuration.
- Validate genuine SMS OTP, PayU sandbox return/webhook and MSG91 delivery in staging. Existing application tests do not prove external provider delivery or live merchant configuration.
- After approved cutover, verify production database/schema compatibility, authentication, uploads/invoices, callback origins, restarts, DNS propagation, CDN purge/private cache bypass and rollback. Review historical default accounts and invalidate any affected sessions.
- No production deployment, database migration or host setting change was made. [DEPLOYMENT.md](DEPLOYMENT.md) contains exact build/upload/startup, live verification and rollback procedures, plus the unsent support message.

## Reproduce

```sh
# Use a supported Node 22/24 executable in PATH.
npm ci --include=dev
npm run lint
npm run typecheck
npm test
npx playwright install chromium
PAYU_ENV=test npm run test:e2e
PAYU_ENV=production npm run build:serverbyt
npx playwright test tests/e2e/deployment.spec.ts tests/e2e/delivery.spec.ts \
  tests/e2e/security-audit.spec.ts tests/e2e/payu.spec.ts \
  --grep 'public pages|protected direct|core public|production headers|Live hosted POST|admin → delivery staff'
npm run security:secrets  # Git checkout required; excludes private local files
npm audit
npm audit --omit=dev
npm run package:serverbyt
```

Apache and separate standalone smoke checks used temporary local harnesses and fixture data, not the live domains/database. The administrator template still needs Serverbyt-specific integration. Generated ZIPs include a per-file SHA-256 manifest and archive checksum, and exclude secrets/local dependencies/caches. Runtime ZIP creation is restricted to Linux to prevent accidental cross-platform deployment.
