# VPB — Verai Patang Bhandar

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
| Deployment | Vercel |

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
git clone https://github.com/NexDev2026/VPB.git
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

### Push schema to database

```bash
npx drizzle-kit push
```

### Schema location

All table definitions are in `src/db/schema.ts`.

Tables: `users`, `products`, `categories`, `orders`, `order_items`, `cart_items`, `addresses`, `reviews`, `banners`, `site_content`.

---

## Production Deployment on Vercel

The Vercel configuration and daily WhatsApp recovery schedule have been restored from the previous Vercel revision. Application requests use Next.js server functions; no Apache configuration, static export or standalone Node package is required.

### 1. Connect the existing project

In Vercel, open the existing VPB project and confirm **Settings → Git** connects to `NexDev2026/VPB`, with production branch `main`. If creating a new project, import [NexDev2026/VPB](https://github.com/NexDev2026/VPB). Use the repository root containing this `package.json` as Root Directory; do not enter the local computer's parent folder path.

### 2. Verify build settings

| Setting | Value |
|---------|-------|
| Framework Preset | Next.js |
| Node.js | 22.x or 24.x (matches `package.json`) |
| Install Command | `npm ci --include=dev` |
| Build Command | `npm run build` (`next build`) |
| Output Directory | Next.js default; leave the override disabled |

Keep `NEXT_OUTPUT_DIR` unset. Remove old self-hosting overrides such as `NEXT_STANDALONE` and custom start/output settings. The production build uses Vercel's normal Next.js integration. See [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs) and [supported Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

### 3. Preserve production environment variables

In Vercel **Settings → Environment Variables**, retain the existing working production values. Local `.env` files are private and are not uploaded or committed. Use `.env.example` as the complete list of names.

- Keep the **same `DATABASE_URL` and `JWT_SECRET`** to preserve database records, uploaded images and sessions. This hosting restoration requires no migration, schema push, reset or seeding.
- Preserve approved `PAYU_ENABLED`, `PAYU_ENV`, `PAYU_CURRENCY`, `PAYU_MERCHANT_KEY` and `PAYU_MERCHANT_SALT`. Do not replace live settings with blank/test defaults. `PAYU_ENV` must be correct at build time because it selects the payment form destinations in CSP.
- Set `PAYU_BASE_URL` to the established canonical HTTPS store origin, not a temporary preview URL. Preserve the existing origin when the domain remains the same.
- Preserve current `RENFLAIR_API_KEY`, `MSG91_*`, `INVOICE_*` and `CRON_SECRET` settings. `CRON_SECRET` must contain at least 32 characters for this app. Keep `ALLOW_SEED=false` and migration-owner/seed credentials out of Vercel runtime settings.
- Give Preview deployments a separate test database and test provider credentials. Never point preview/test jobs at the production database.

### 4. Restore scheduling and verify the approved deployment

`vercel.json` restores the protected `/api/internal/whatsapp` cron at `0 3 * * *` (03:00 UTC / 08:30 India time). Vercel sends `Authorization: Bearer CRON_SECRET` automatically when the secret is configured. See [Vercel cron management](https://vercel.com/docs/cron-jobs/manage-cron-jobs). Disable any duplicate recovery schedule on the previous host only after the Vercel worker is verified.

The restored Git rules enable `main` and the previously configured PayU preview branches; other branches remain disabled. A push to `main` may trigger the connected Vercel deployment. Publish/deploy only an approved revision. Check Vercel build/function logs, `/api/health` (`200 {"ok":true}`), homepage, product pages, login, cart, admin/delivery panels, uploaded images and invoice downloads. A local build does not establish live deployment success.

In **Settings → Domains**, verify the intended store domain and follow the exact DNS records Vercel provides. Retain the current domain mapping until the Vercel deployment is ready; do not alter `raykaimitation.com` or unrelated websites. PayU return/failure/cancel URLs must use `CANONICAL_ORIGIN/api/payment/payu/return`, with webhook `CANONICAL_ORIGIN/api/payment/payu/webhook`. Follow [PayU staging and controlled cutover](docs/payu-migration.md); genuine gateway tests or live payments require separate approval.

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
