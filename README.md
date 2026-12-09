<p align="center">
  <img src="docs/logo.svg" alt="Kartel" height="56" />
</p>

<p align="center"><strong>Tactile gear for people who type for a living.</strong></p>

<p align="center">
  <a href="https://github.com/adityasinghmann/proshop-v2/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/adityasinghmann/proshop-v2/actions/workflows/ci.yml/badge.svg" /></a>
  <img alt="Node 22" src="https://img.shields.io/badge/node-22-339933" />
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-7C5CFF" />
</p>

Kartel is a full-stack storefront for mechanical keyboards, switches, keycaps and desk gear. It runs on Express, MongoDB, React and Redux Toolkit. Underneath the shop is a payment and order pipeline built to hold up against real-world failure modes: tampered prices, double payments, overselling, dropped browser callbacks and concurrent admin actions.

**Live demo:** _coming soon (Render)_ · **API health:** `/api/health`

![Home](docs/screenshots/home.png)

| Order timeline (audit log)                             | Admin analytics                              |
| ------------------------------------------------------ | -------------------------------------------- |
| ![Order timeline](docs/screenshots/order-timeline.png) | ![Analytics](docs/screenshots/analytics.png) |

<details><summary>More screenshots</summary>

![Checkout with stock reservation](docs/screenshots/checkout-reservation.png)
<img src="docs/screenshots/mobile.png" alt="Mobile" width="320" />

</details>

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [How the hard parts work](#how-the-hard-parts-work)
- [Tech stack](#tech-stack)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Deploying to Render](#deploying-to-render)
- [API reference](#api-reference)
- [Testing](#testing)
- [Acknowledgements](#acknowledgements)
- [License](#license)

## Features

Items marked ★ were designed and built for Kartel. The rest come from the original course project, and most of them were reworked.

**Shopping**

- Catalogue with safe keyword search, pagination, top-rated hero, product pages and verified-buyer reviews ★ (one per customer, enforced atomically)
- Cart, shipping, PayPal (sandbox) or cash-on-delivery checkout
- ★ **Server-side PayPal**: the server creates and captures the PayPal order from database prices, so the browser never sets the amount
- ★ **Stock reservation with a countdown**: items are held for 30 minutes while you pay
- ★ **Order timeline**: every status change, who made it and when
- Accounts: register, sign in (httpOnly JWT cookie), profile, order history

**Operations (admin)**

- ★ **Order state machine**: ship, deliver, cancel or refund (PayPal refunds through the API), with illegal moves rejected
- ★ **Sales analytics**: revenue, average order value, a daily revenue chart, top products and a status breakdown
- Product CRUD with validated image uploads (★ Cloudinary in production), user management

**Platform** ★

- PayPal **webhooks** with signature verification and idempotent processing
- Structured JSON logs (pino) with **request IDs** echoed in responses and errors
- helmet CSP, rate limiting (strict on login), NoSQL-injection sanitising, zod validation on every input
- `/api/health` and `/api/ready` probes, graceful shutdown, Docker image, Render blueprint, GitHub Actions CI
- 81 automated tests (Vitest, Supertest, mongodb-memory-server, Testing Library)

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["React 18 SPA<br/>Vite · RTK Query · react-bootstrap"]
  end

  subgraph Render["Render web service (single origin)"]
    direction TB
    MW["helmet · rate limit · sanitize<br/>pino-http (request id)"]
    API["Express routes<br/>zod validation"]
    SM["Order state machine<br/>+ audit log"]
    INV["Inventory<br/>atomic reserve/release"]
    SWEEP["Reservation sweeper<br/>(interval job)"]
    STATIC["Static React build"]
    MW --> API --> SM --> INV
    SWEEP --> SM
  end

  DB[("MongoDB Atlas<br/>orders · products · users<br/>orderevents · webhookevents")]
  PP["PayPal REST API"]
  CDN["Cloudinary"]

  SPA -- "/api (httpOnly cookie)" --> MW
  SPA -- "/" --> STATIC
  SPA -- "PayPal JS SDK" --> PP
  API -- "create / capture / refund" --> PP
  PP -- "webhooks (signed)" --> MW
  API --> CDN
  SM --> DB
  INV --> DB
```

The API and the built SPA are served by **one** service, so the auth cookie stays first-party (`SameSite=Strict`) and no CORS is needed. A split deploy also works: set `CLIENT_ORIGIN`, `COOKIE_SAMESITE=none` and `VITE_API_URL`.

## How the hard parts work

### Order lifecycle (state machine + audit log)

```mermaid
stateDiagram-v2
  [*] --> pending: order placed (stock reserved)
  pending --> paid: PayPal capture verified
  pending --> shipped: cash on delivery
  pending --> cancelled: customer / admin / reservation expired
  paid --> shipped
  shipped --> delivered
  paid --> refunded
  shipped --> refunded
  delivered --> refunded
```

- Transitions live in one table (`backend/services/orderStateMachine.js`). Each one is a single conditional `findOneAndUpdate({ _id, status: <allowed from> })`. When two requests race (an admin double-click, or a payment against the sweeper), exactly one wins and the other gets `409`.
- Every transition appends an `OrderEvent` (from, to, actor, reason, request id). Model hooks reject updates and deletes on that collection. Customers see a reduced view of their own order's events.
- Cancelling, or refunding before shipping, restocks **exactly once**, guarded by a `stockReleased` flag.

### Payments that can't be tampered with

1. `POST /api/orders/:id/paypal`: the server creates the PayPal order from the stored total, with `custom_id` set to the order id.
2. The buyer approves in the PayPal popup.
3. `PUT /api/orders/:id/pay`: the server checks ownership, status and reservation, then captures. It compares the amount **in integer cents**, plus the currency and `custom_id`.
4. If anything mismatches, or the order can no longer be paid, the capture is **refunded automatically**.
5. Replays are blocked by checks plus unique partial indexes on `paymentResult.id` and `paypalOrderId`.
6. **Webhook** `PAYMENT.CAPTURE.COMPLETED` covers buyers who close the tab before step 3. Deliveries are signature-verified and recorded in an idempotency ledger, so retries are no-ops. A failed handler removes its ledger entry, so PayPal's retry is processed. Refunds made in the PayPal dashboard flow back through `PAYMENT.CAPTURE.REFUNDED`.

### Inventory reservation with TTL

- Placing an order reserves stock with one conditional `$inc` per line (`countInStock >= qty`). Stock can't go negative; a test fires 8 parallel orders at 5 units. If any line fails, the earlier lines are rolled back.
- Unpaid PayPal orders keep their stock for `RESERVATION_TTL_MINUTES`. A sweeper cancels expired orders and restocks them. The same check also runs lazily before creating or capturing a payment, so a buyer can't pay for released stock.
- Cash-on-delivery orders hold stock until they ship or are cancelled.

### Observability

Every request gets an `X-Request-Id` (a valid incoming one is reused). It appears in pino logs, in error bodies and in the order audit log, so one id ties together a customer's bug report, the log line and the state change.

## Tech stack

| Layer    | Tech                                                                                                                                |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | React 18, Vite 6, Redux Toolkit 2 / RTK Query, React Router 7, react-bootstrap 2 + Bootstrap 5.3 (custom SCSS theme), PayPal JS SDK |
| Backend  | Node 22, Express 4, Mongoose 8, zod, pino, helmet, express-rate-limit, multer, Cloudinary SDK                                       |
| Data     | MongoDB (Atlas in production)                                                                                                       |
| Testing  | Vitest, Supertest, mongodb-memory-server, Testing Library                                                                           |
| Delivery | Docker (multi-stage), docker-compose, Render blueprint, GitHub Actions, Dependabot                                                  |

## Local setup

Requirements: Node 22 (`.nvmrc`) and a MongoDB (local, Docker or Atlas).

```bash
git clone https://github.com/adityasinghmann/proshop-v2.git kartel && cd kartel
npm run setup                      # installs API + web dependencies
cp .env.example .env               # then set MONGO_URI and JWT_SECRET (openssl rand -hex 32)
npm run seed                       # 12 products + demo users (prints the admin password)
npm run dev                        # API on :5000, web on :3000 (proxied)
```

Demo users after seeding: `admin@kartel.dev` (password printed by the seeder, or `SEED_ADMIN_PASSWORD`), `riya@kartel.dev` / `leo@kartel.dev` (`SEED_USER_PASSWORD`, default `Customer123`).

**Docker (production-like):**

```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env
docker compose up --build
docker compose exec app node backend/seeder.js
open http://localhost:5000
```

| Script                          | What it does                                          |
| ------------------------------- | ----------------------------------------------------- |
| `npm run dev`                   | API (nodemon) + Vite dev server                       |
| `npm run build`                 | Builds the SPA into `frontend/dist`                   |
| `npm start`                     | Production server (API + static SPA)                  |
| `npm test`                      | API and web test suites                               |
| `npm run lint` / `format`       | ESLint / Prettier                                     |
| `npm run seed` / `seed:destroy` | Load or wipe demo data (refuses on production)        |
| `npm run migrate:orders`        | Backfills `status` on orders created before v3        |
| `npm run assets`                | Regenerates the logo, icons, OG image and product art |

## Environment variables

| Variable                    | Required     | Default                            | Description                                                        |
| --------------------------- | ------------ | ---------------------------------- | ------------------------------------------------------------------ |
| `NODE_ENV`                  |              | `development`                      | `production` serves `frontend/dist` and hides error details        |
| `PORT`                      |              | `5000`                             | HTTP port                                                          |
| `MONGO_URI`                 | ✔            |                                    | MongoDB connection string                                          |
| `JWT_SECRET`                | ✔            |                                    | ≥ 32 chars; the server refuses to start otherwise                  |
| `JWT_EXPIRES_IN`            |              | `7d`                               | Session length (`s`/`m`/`h`/`d`)                                   |
| `COOKIE_SAMESITE`           |              | `strict`                           | `none` only for split deploys (forces `Secure`)                    |
| `CLIENT_ORIGIN`             |              |                                    | Comma-separated origins for CORS with credentials (split deploy)   |
| `TRUST_PROXY`               |              | `1`                                | Proxy hops to trust (Render/Railway = 1)                           |
| `RATE_LIMIT_ENABLED`        |              | `true`                             | Global, login and register limits                                  |
| `LOG_LEVEL`                 |              | `info`                             | pino level                                                         |
| `PAGINATION_LIMIT`          |              | `12`                               | Products per page                                                  |
| `CURRENCY`                  |              | `USD`                              | Order and PayPal currency                                          |
| `TAX_RATE`                  |              | `0.15`                             | Tax rate                                                           |
| `FREE_SHIPPING_THRESHOLD`   |              | `100`                              | Free shipping above this subtotal                                  |
| `SHIPPING_FLAT_FEE`         |              | `10`                               | Shipping otherwise                                                 |
| `MAX_QTY_PER_ITEM`          |              | `10`                               | Per-line quantity cap                                              |
| `RESERVATION_TTL_MINUTES`   |              | `30`                               | How long unpaid PayPal orders hold stock                           |
| `RESERVATION_SWEEP_SECONDS` |              | `60`                               | Sweeper interval                                                   |
| `PAYPAL_CLIENT_ID`          | for PayPal   |                                    | Sandbox REST app client id                                         |
| `PAYPAL_APP_SECRET`         | for PayPal   |                                    | Sandbox REST app secret                                            |
| `PAYPAL_API_URL`            |              | `https://api-m.sandbox.paypal.com` | Use `https://api-m.paypal.com` for live                            |
| `PAYPAL_WEBHOOK_ID`         | for webhooks |                                    | Id of the webhook registered in the PayPal app                     |
| `CLOUDINARY_URL`            | prod         |                                    | `cloudinary://key:secret@cloud`; uploads go to local disk if unset |
| `CLOUDINARY_FOLDER`         |              | `kartel`                           | Folder for uploads                                                 |
| `UPLOADS_DIR`               |              | `./uploads`                        | Local upload directory (dev/tests)                                 |
| `MAX_UPLOAD_MB`             |              | `2`                                | Upload size limit                                                  |
| `SEED_ADMIN_PASSWORD`       |              | random                             | Seeder admin password                                              |
| `SEED_USER_PASSWORD`        |              | `Customer123`                      | Seeder customer password                                           |
| `VITE_API_URL`              | build        | same origin                        | API base URL baked into the SPA (split deploys only)               |

## Deploying to Render

1. **MongoDB Atlas**: create a free cluster, a database user and network access (`0.0.0.0/0` for Render's free tier). Copy the `mongodb+srv://…/kartel` URI.
2. **PayPal sandbox**: in developer.paypal.com create a REST app and copy its client id and secret. Add a webhook pointing to `https://<your-app>.onrender.com/api/webhooks/paypal` with the `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED` and `PAYMENT.CAPTURE.DENIED` events, and copy the webhook id.
3. **Cloudinary**: copy the `CLOUDINARY_URL` from the dashboard. Render's disk is ephemeral, so local uploads would disappear on redeploy.
4. **Render**: choose New → Blueprint, pick this repo, and Render reads `render.yaml`. Fill in `MONGO_URI`, the `PAYPAL_*` variables and `CLOUDINARY_URL`. `JWT_SECRET` is generated for you.
5. After the first deploy, open a Render shell and run `SEED_ALLOW_PRODUCTION=true SEED_ADMIN_PASSWORD=… node backend/seeder.js` to load the demo catalogue.
6. Check `https://<your-app>.onrender.com/api/ready`.

CI (`.github/workflows/ci.yml`) runs install → lint → test → build on every push and pull request, and builds the Docker image.

## API reference

All responses are JSON. Errors look like `{ "message", "errors"?: [{ path, message }], "requestId" }`.
Auth uses the `jwt` httpOnly cookie set by sign-in or registration. 🔒 = signed in, 🛡 = admin.

| Method     | Path                                 | Auth   | Description                                                                                           |
| ---------- | ------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------- |
| GET        | `/api/health` · `/api/ready`         |        | Liveness · readiness (pings MongoDB, `503` when down)                                                 |
| GET        | `/api/products?keyword=&pageNumber=` |        | Paginated catalogue                                                                                   |
| GET        | `/api/products/top`                  |        | Top 3 rated                                                                                           |
| GET        | `/api/products/:id`                  |        | Product with reviews                                                                                  |
| POST       | `/api/products/:id/reviews`          | 🔒     | `{ rating 1-5, comment }`, buyers only, one per user                                                  |
| POST       | `/api/products`                      | 🛡      | Create draft product                                                                                  |
| PUT        | `/api/products/:id`                  | 🛡      | Partial update (validated)                                                                            |
| DELETE     | `/api/products/:id`                  | 🛡      | Delete (and its stored image)                                                                         |
| POST       | `/api/upload`                        | 🛡      | `multipart image` (jpg/png/webp ≤ 2 MB) → `{ image }`                                                 |
| POST       | `/api/users`                         |        | Register `{ name, email, password }`                                                                  |
| POST       | `/api/users/auth` · `/logout`        |        | Sign in (rate limited) · sign out                                                                     |
| GET/PUT    | `/api/users/profile`                 | 🔒     | Read or update own profile                                                                            |
| GET        | `/api/users` · `/api/users/:id`      | 🛡      | List · get user                                                                                       |
| PUT/DELETE | `/api/users/:id`                     | 🛡      | Update · delete (not self, not admins)                                                                |
| POST       | `/api/orders`                        | 🔒     | `{ orderItems: [{ _id, qty }], shippingAddress, paymentMethod }`; server prices it and reserves stock |
| GET        | `/api/orders/mine?page=`             | 🔒     | My orders, paginated                                                                                  |
| GET        | `/api/orders/:id`                    | 🔒     | Owner or admin; includes `nextStatuses`                                                               |
| GET        | `/api/orders/:id/events`             | 🔒     | Audit trail                                                                                           |
| POST       | `/api/orders/:id/paypal`             | 🔒     | Create the PayPal order (owner)                                                                       |
| PUT        | `/api/orders/:id/pay`                | 🔒     | `{ paypalOrderId }`: capture and verify (owner)                                                       |
| POST       | `/api/orders/:id/cancel`             | 🔒     | Cancel an unpaid order (owner or admin)                                                               |
| GET        | `/api/orders?page=&status=`          | 🛡      | All orders                                                                                            |
| PUT        | `/api/orders/:id/status`             | 🛡      | `{ status: shipped \| delivered \| cancelled \| refunded, reason? }`                                  |
| PUT        | `/api/orders/:id/deliver`            | 🛡      | Legacy shortcut: ship (if needed), then deliver                                                       |
| GET        | `/api/admin/analytics?days=30`       | 🛡      | KPIs, daily revenue, top products, status breakdown                                                   |
| GET        | `/api/config/paypal`                 |        | `{ clientId, currency }` for the JS SDK                                                               |
| POST       | `/api/webhooks/paypal`               | PayPal | Signature-verified, idempotent                                                                        |

## Testing

```bash
npm test          # API (75 tests) + web (6 tests)
npm run test:api  # API only
```

The API suite runs against a real in-memory MongoDB and covers, among others:

- user A can't read, pay or cancel user B's order
- tampered client prices, names and images are ignored
- reused PayPal transactions, wrong amounts and wrong currencies are rejected (and mismatched captures refunded)
- unknown or malformed product ids return 400
- 8 concurrent orders for 5 units: exactly 5 succeed and stock ends at 0
- illegal state transitions return 409; racing transitions produce one winner and one restock
- the reservation sweeper releases stock exactly once; a late capture after expiry is refunded
- webhooks: bad signature → 401, replays → no-op, refunds flow back
- non-admins are blocked from every admin route; the login limiter returns 429
- regex injection / ReDoS, NoSQL operator injection, upload spoofing and size limits

## Acknowledgements

Kartel started as a fork of [ProShop v2](https://github.com/bradtraversy/proshop-v2) by Brad Traversy, from the _MERN eCommerce From Scratch_ course (MIT). The original notice is kept in [LICENSE](LICENSE). Since then the security model, order pipeline, tooling, UI and brand have been rebuilt. All product artwork and brand assets are original and are generated by `scripts/generate-assets.mjs`.

## License

[MIT](LICENSE) © 2023 Brad Traversy (original), © 2026 Aditya (Kartel).
