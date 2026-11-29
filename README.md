# VPB — Verai Patang Bhandar

**Serverbyt deployment:** See [DEPLOYMENT.md](DEPLOYMENT.md) for the private Node.js release, ZIP upload steps, scoped Apache configuration and hosting prerequisites. Review [SECURITY_REPORT.md](SECURITY_REPORT.md) and [TEST_RESULTS.md](TEST_RESULTS.md) before approving production cutover. This is a full-stack Next.js application, requiring Node 22/24 and PostgreSQL.

A full-stack e-commerce web application for **VPB — Verai Patang Bhandar**, a premium Bareilly manjha and kite shop. Built with Next.js, PostgreSQL, Drizzle ORM, and PayU (with historical transaction records).

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Database | PostgreSQL (Neon / any PG host) |
| ORM | Drizzle ORM |
| Authentication | JWT (httpOnly cookies) |
| Payments | PayU India Hosted Checkout; historical payment records |
| Deployment | Hostinger Node.js hosting |

---

## Features

- Server-side MSG91 WhatsApp confirmations after verified provider capture, with durable retries. See [WhatsApp setup and real-order verification](docs/whatsapp.md).
- Restricted delivery staff panel, manual courier tracking, shipment history, and admin-managed courier providers. See [Delivery operations and testing](docs/delivery.md).
- Branded kite loading, OTP feedback, and bounded API loading. See [Loading behavior](docs/loading.md).
- Security hardening and release setup are documented in [Security and production setup](docs/security.md). Review the deployment checklist before publishing.

- Product catalog with categories, search, filtering, and sorting
- Product detail pages with image gallery, reviews, and pincode delivery check
- Shopping cart (localStorage-based, persisted across sessions)
- Full checkout flow with address management
- PayU India Hosted Checkout with server verification; see [migration and approval checklist](docs/payu-migration.md)
- Order tracking by order number
- Customer dashboard (orders, addresses, profile)
- Admin dashboard (product CRUD, category management, order status, customer management)
- JWT-based authentication with role protection (customer / admin)
- Server-side pricing — frontend amount is never trusted
- Duplicate order prevention

---

## Project Structure

```
vpb/
├── src/
│   ├── app/
│   │   ├── api/              # All API routes
│   │   │   ├── auth/         # Login, register, logout
│   │   │   ├── products/     # Product listing + detail
│   │   │   ├── categories/   # Category listing
│   │   │   ├── orders/       # Order read + admin patch
│   │   │   ├── extra/        # Addresses, reviews, pincode
│   │   │   ├── admin/        # Admin CRUD (protected)
│   │   │   ├── payment/      # PayU create/retry/return/webhook/verify + retired legacy endpoints
│   │   │   ├── seed/         # Database seeder
│   │   │   └── health/       # Health check
│   │   ├── shop/             # Shop listing page
│   │   ├── product/[slug]/   # Product detail page
│   │   ├── checkout/         # Checkout flow
│   │   ├── cart/             # Cart page
│   │   ├── account/          # Customer dashboard
│   │   ├── admin/            # Admin dashboard
│   │   ├── track-order/      # Order tracking
│   │   └── ...               # Other pages
│   ├── components/
│   │   └── site.tsx          # Shared UI components (Navbar, Footer, ProductCard, etc.)
│   ├── db/
│   │   ├── index.ts          # Drizzle + pg Pool connection
│   │   └── schema.ts         # All table definitions
│   └── lib/
│       ├── auth.ts           # JWT helpers, password hashing
│       ├── store.tsx         # React context (cart, auth, toast)
│       └── data.ts           # Static constants
├── public/
│   └── images/
│       ├── manjha/           # Product images (m01.png – m11.png)
│       └── vpb-logo.svg      # Brand logo
├── drizzle.config.ts         # Drizzle Kit config (reads DATABASE_URL)
├── next.config.ts            # Next.js config
├── .env.example              # Required environment variables (no real values)
└── README.md
```

---

## Local Development Setup

### Prerequisites
- Node.js 22.x (see `.nvmrc`) or 24.x
- PostgreSQL database (local or cloud — [Neon](https://neon.tech) recommended)

### 1. Clone the repository

```bash
git clone https://github.com/Ved2162/VPB.git
cd VPB
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in all required values (see [Environment Variables](#environment-variables) below).

### 4. Database migrations

For an existing database use the reviewed SQL migration runner (`npm run db:migrate`) with an authorized migration-owner connection. Back up first, test in staging, and obtain explicit approval before production changes. Do not use schema push to migrate existing payment records. See [PayU migration safety](docs/payu-migration.md).

### 5. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 6. Seed the database (optional)

Seeding requires an authenticated admin POST to `/api/seed` and `ALLOW_SEED=true`. Setup only populates a completely empty catalog; if products, categories, banners or site content already exist, it skips all changes. This preserves admin edits and deletions even when a product's name, SKU and slug have all changed. Disable `ALLOW_SEED` after initial setup.

Product image uploads support file selection and drag-and-drop in the admin product editor. JPEG, PNG, WebP and GIF files up to 4 MB each are stored in PostgreSQL and served at permanent `/api/images/<content-hash>` URLs. Apply `npm run db:migrate` before deploying this feature. Uploaded images and saved product data have no automatic expiry and survive app redeployments; retain the same production `DATABASE_URL` and include `product_images` in database backups. External image URLs remain supported and depend on their external host.

---

## Environment Variables

Copy `.env.example` to `.env` and configure required values. PayU variables and safe defaults are documented in [PayU migration](docs/payu-migration.md). **Never commit `.env`.**

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret for signing JWT tokens (min 32 chars, random) |
| `SEED_ADMIN_EMAIL` | (Optional) Admin email for seed script |
| `SEED_ADMIN_PASSWORD` | (Optional) Admin password for seed script |

---

## Database Setup

This project uses **Drizzle ORM** with PostgreSQL.

### Schema push for a disposable new development database only

Never use schema push on the existing production database. This hosting release requires no schema change. For an authorized existing-database migration, back up first and follow `npm run db:migrate` and [PayU migration safety](docs/payu-migration.md).

```bash
npx drizzle-kit push
```

### Schema location

All table definitions are in `src/db/schema.ts`.

Tables: `users`, `products`, `categories`, `orders`, `order_items`, `cart_items`, `addresses`, `reviews`, `banners`, `site_content`.

---

## Production Deployment on Hostinger

This is a full-stack Next.js app. Use **Hostinger Node.js Web App hosting** (a supported Business/Unlimited or Cloud plan), or a VPS with Node.js. Static/PHP-only hosting and uploading files to `public_html` cannot run authentication, APIs, payments or database operations. See [Hostinger's Node.js setup](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/).

### 1. Deploy from the connected GitHub repository

The Hostinger settings are part of this project's source code. Commit and push the updated files to the branch connected to your Hostinger Node.js Web App. With automatic deployments enabled for that branch, Hostinger pulls the new commit and detects Next.js from `package.json`.

Select the folder containing this `package.json` as the project root in Hostinger. Keep `package-lock.json` and `.nvmrc` in Git along with the application source and assets. Keep credentials in Hostinger's environment settings; `.env` files, local databases and build output must stay out of Git. No ZIP upload is needed.

### 2. Set the build and runtime settings

| Setting | Value |
|---------|-------|
| Framework preset | Next.js (full-stack / server rendering) |
| Node.js | 22.x (24.x is also supported) |
| Install command, if available | `npm ci --include=dev` |
| Build command | `npm run build` |
| Output directory | `.next` (default Next.js output) |
| Start command, if requested | `npm start` |

The build script uses `next build --webpack`, as [Hostinger requires for Next.js 16.3.3 and newer](https://www.hostinger.com/support/how-to-fix-next-js-16-turbopack-build-errors-on-hostinger/). Build tools such as TypeScript and Tailwind must be installed during the build. Keep `NEXT_OUTPUT_DIR` unset and let Hostinger assign `PORT`; `next start` reads that port automatically. No Vercel account, CLI or deployment configuration is required.

### 3. Copy the existing production environment variables

Enter values in Hostinger's environment-variable settings using `.env.example` as the list of names. Preserve the current working production values, including:

- `DATABASE_URL`: the **same existing PostgreSQL database**, with its restricted application login. Product uploads, users and orders live there; changing hosts does not require moving the database or converting it to MySQL.
- `JWT_SECRET`: preserve the existing secret to keep existing tokens valid.
- All current `PAYU_*`, `RENFLAIR_API_KEY`, `MSG91_*`, `INVOICE_*` and `CRON_SECRET` settings used by the live store.
- `ALLOW_SEED=false`. Keep `MIGRATION_DATABASE_URL` and seed credentials out of the app environment. Do not copy the old platform's `VERCEL*` variables.

Use `NODE_ENV=production` for the running app. If this is a new staging environment, use separate test credentials and a test database with `PAYU_ENABLED=false` until configured. Redeploy after changing settings. `PAYU_ENV` must also be correct at build time because it controls the allowed payment form destinations in the security headers.

### 4. Connect the domain and verify

Connect the existing domain in Hostinger and enable HTTPS. Set `PAYU_BASE_URL` to the canonical HTTPS origin. If the domain stays the same, the existing PayU return and webhook URLs stay the same; if it changes, update the merchant dashboard:

- Return, failure and cancellation: `https://your-domain/api/payment/payu/return`
- Payment notifications: `https://your-domain/api/payment/payu/webhook`

Check `/api/health` returns HTTP 200 with `{"ok":true}`, then verify the shop, admin login, OTP login, uploaded images and invoice downloads. Validate checkout and webhook delivery in staging. This hosting switch requires no schema change or database reset. Existing migration/payment procedures remain in [PayU setup](docs/payu-migration.md).

### 5. Replace the Vercel scheduled task

In the Hostinger website dashboard, open **Advanced → Cron Jobs** and add a custom command calling the existing protected worker:

```sh
curl --fail --silent --show-error --max-time 110 -H 'Authorization: Bearer REPLACE_WITH_CRON_SECRET' https://your-domain/api/internal/whatsapp
```

Replace the domain and secret in the private dashboard only. Use `0 3 * * *` to preserve the previous daily recovery schedule (03:00 UTC / 08:30 India time). Immediate order notifications still run after payment; the scheduled call recovers pending work. Use only one active recovery schedule after switching hosts. See [Hostinger cron setup](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/) and [WhatsApp setup](docs/whatsapp.md).

### 6. Disconnect the old hosting

After Hostinger checks pass and the domain points to it, disable the old Vercel cron and disconnect the repository in the old project's Git settings to stop future Vercel builds. Removing `vercel.json` locally does not disconnect an existing Vercel project. Retain the old deployment until the new host is verified.

---

## Authentication

- Uses JWT tokens stored in httpOnly cookies (not accessible from JavaScript)
- Token expiry: 14 days
- Roles: `customer`, `admin`
- Admin routes protected server-side via `getUserFromHeader()` + role check
- Private credentials remain in server-side environment variables and are never stored in frontend code

---

## Payment

- New checkout uses **PayU India Hosted Checkout**; live activation remains approval-gated
- All payment amounts are calculated server-side — client amount is never trusted
- Reverse-hash validation and PayU server verification before payment confirmation
- Idempotent webhook handler — duplicate callbacks do not create duplicate orders
- Failed payments are recorded but orders are not fulfilled

### Local PayU sandbox

Put your **test** `PAYU_MERCHANT_KEY` and `PAYU_MERCHANT_SALT` in the ignored `.env.payu-sandbox.local` file, then run:

```bash
npm run build -- --webpack
npm run sandbox:start
```

Open [the local sandbox](http://127.0.0.1:3000/__sandbox) and select **Open test store** to sign in as the test customer. The runner forces PayU test mode, uses a separate persistent PostgreSQL-compatible database in ignored `.local-sandbox/`, and keeps WhatsApp notifications disabled. SMS OTP login uses only `RENFLAIR_API_KEY` from the inherited environment or the local `.env` file; no database credentials from that file are used. It never uses the normal `.env` database. Refreshes and server restarts retain test orders. A public-catalog snapshot at `.local-sandbox/catalog.json` is used on first setup when available; otherwise a sample product is created. The test customer already has delivery details and an email, so no real OTP is needed.

Use only [PayU's official sandbox card details](https://docs.payu.in/docs/test-cards-upi-id-and-wallets). Test payments do not charge real money. Keep the runner on localhost. Normal `npm start` continues to use your normal application environment. If PayU's sandbox return page fails to load, reopen Checkout: the saved attempt is checked against PayU before an order is confirmed or another payment is offered.

For opt-in real gateway tests, start `node scripts/e2e-server.mjs --payu-sandbox` separately and run `npm run test:payu-sandbox`. These tests use another disposable database and exercise repeated Back/refresh/revisit recovery, capture, cancellation and same-order retry. The ordinary `npm run test:e2e` suite uses provider test doubles.

---

## Security Notes

- All admin API routes require a valid admin JWT — returning 403 otherwise
- Customer can only access their own orders and addresses
- Password hashing: bcrypt (10 rounds)
- JWT secret must be set via environment variable — app throws at startup if missing
- `PAYU_MERCHANT_SALT` remains server-side only — never exposed to the browser
- No credentials are hardcoded in source code

---

## License

Private — Verai Patang Bhandar. All rights reserved.

## Order receipts

See [invoice setup, integrity and verification](docs/invoices.md) for PDF download/share and the invoice migration.

See [official courier tracking](docs/courier-tracking.md) for provider setup, verified link behavior, security, and testing.
