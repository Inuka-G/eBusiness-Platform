# PayHere Payment Gateway Setup Guide

This guide explains how to configure, test, and deploy the **PayHere** payment integration for **Hasi's Home Made** (`frontend` Next.js + `server` Express/Prisma).

## 1. Sandbox Account Setup

1. Create a PayHere Sandbox merchant account at <https://sandbox.payhere.lk/>.
2. Sign in to the PayHere Sandbox Merchant Portal.
3. Official references:
   - JavaScript SDK: <https://support.payhere.lk/api-&-mobile-sdk/javascript-sdk>
   - Sandbox Testing: <https://support.payhere.lk/sandbox-and-testing>

## 2. Merchant ID, Domain Registration & Merchant Secret

1. In the Sandbox Portal, go to **Side Menu → Integrations**.
2. Copy your **Merchant ID**.
3. Click **Add Domain/App** and register your frontend domain (for local testing, register `localhost` / your tunnel domain as required by PayHere Sandbox, and click **Request to Allow**).
4. Once approved (approval is immediate or within 24 hours), copy the generated **Merchant Secret** tied to that domain/app.

> **Security rule:** Never expose `PAYHERE_MERCHANT_SECRET` in frontend code, `NEXT_PUBLIC_*` environment variables, or git commits.

## 3. Environment Configuration

Add the following variables to your gitignored root `.env` (or `server/.env`). Template keys are in [`.env.example`](.env.example) and [`server/.env.example`](server/.env.example):

```env
PAYHERE_MERCHANT_ID="YOUR_SANDBOX_MERCHANT_ID"
PAYHERE_MERCHANT_SECRET="YOUR_SANDBOX_MERCHANT_SECRET"
PAYHERE_SANDBOX="true"
FRONTEND_URL="http://localhost:3000"
BACKEND_PUBLIC_URL="https://your-tunnel-url.ngrok-free.app"
```

- `FRONTEND_URL`: Base URL of the Next.js app (used to build `return_url` and `cancel_url`).
- `BACKEND_PUBLIC_URL`: Public HTTPS base URL reaching the Express backend on port `5050` (used to build `notify_url` = `${BACKEND_PUBLIC_URL}/api/payments/notify`).

## 4. Database Migration & Local Development

1. Apply the Prisma migration to PostgreSQL (from `server/`):
   ```bash
   cd server
   npx prisma migrate deploy
   npx prisma generate
   ```
2. Start the Express backend (port `5050`):
   ```bash
   cd server
   npm run dev
   ```
3. Start the Next.js frontend (port `3000`):
   ```bash
   cd frontend
   npm run dev
   ```
4. Open `http://localhost:3000/checkout` while signed in as a customer and click **Create Demo Order (Sandbox)** (which creates a real database-backed order via `POST /api/payments/demo-order` when in sandbox/non-production mode), or navigate directly to `http://localhost:3000/checkout/<orderId>`.

## 5. Webhook Configuration (`notify_url`) with Tunneling

PayHere sends server-to-server `POST` notifications (`application/x-www-form-urlencoded`) to `notify_url`. Because PayHere servers cannot reach `localhost`, expose port `5050` over HTTPS during local development using **ngrok** or **Cloudflare Tunnel**:

### Option A: ngrok
```bash
ngrok http 5050
```
Copy the `https://....ngrok-free.app` forwarding URL into `BACKEND_PUBLIC_URL`:
```env
BACKEND_PUBLIC_URL="https://xxxx-xx-xx.ngrok-free.app"
```

### Option B: Cloudflare Tunnel
```bash
cloudflared tunnel --url http://localhost:5050
```
Copy the `https://....trycloudflare.com` URL into `BACKEND_PUBLIC_URL`.

Restart the backend server after updating `BACKEND_PUBLIC_URL`. Every payment session created via `POST /api/payments/create` will automatically pass `${BACKEND_PUBLIC_URL}/api/payments/notify` as `notify_url`.

### Option C: Local Testing Without a Tunnel (Signed Webhook CLI)

PayHere's cloud servers cannot reach `http://localhost:5050` without a tunnel or deployed public URL. If you do not want to run a tunnel during local development, you can trigger an authentic `md5sig`-signed `POST http://localhost:5050/api/payments/notify` request from your `server/` directory while the checkout page is waiting for confirmation:

```bash
cd server
npm run payhere:notify -- <orderIdOrOrderNumber>
# Optional status codes: 2 (PAID, default), -1 (CANCELLED), -2 (FAILED)
npm run payhere:notify -- ORD-D1A91546FAB1 2
```

This tests the real `/api/payments/notify` endpoint, `md5sig` signature validation, amount/merchant checks, and PostgreSQL updates without altering frontend security.

## 6. Sandbox Testing Instructions

When the PayHere Onsite Checkout popup opens in Sandbox mode (`PAYHERE_SANDBOX="true"`), use the official PayHere Sandbox test cards:

### Successful Payment Cards (`status_code = 2`)
- **Visa:** `4916217501611292`
- **MasterCard:** `5307732125531191`
- **AMEX:** `346781005510225`
- Use any future expiry date (e.g. `12/28`) and any 3-digit CVV (e.g. `123`).

### Failed Payment Test Cards (`status_code = -2`)
- **Insufficient Funds (Visa):** `4024007194349121`
- **Limit Exceeded (Visa):** `4929119799365646`
- **Do Not Honor (Visa):** `4929768900837248`
- **Network Error (Visa):** `4024007120869333`

### Verification Flow
1. Frontend calls `POST /api/payments/create` (authenticated) and receives the server-calculated amount and MD5 `hash`.
2. PayHere popup opens via `payhere.startPayment(...)`.
3. On completion, `payhere.onCompleted` transitions the UI to a **verifying** state and polls `GET /api/payments/status/:orderId`.
4. The order is only marked `PAID` after `POST /api/payments/notify` validates `merchant_id`, `md5sig`, currency (`LKR`), and exact order amount from PostgreSQL.

## 7. Production Migration Steps

1. Register a live PayHere merchant account at <https://www.payhere.lk/> and complete business verification.
2. Add and obtain approval for your production frontend domain under **Integrations → Add Domain/App**.
3. Ensure both your frontend and backend run over valid HTTPS/SSL.
4. Update production environment variables:
   - `PAYHERE_MERCHANT_ID`: Live Merchant ID
   - `PAYHERE_MERCHANT_SECRET`: Live Domain Merchant Secret
   - `PAYHERE_SANDBOX="false"`
   - `FRONTEND_URL`: `https://your-production-domain.com`
   - `BACKEND_PUBLIC_URL`: `https://api.your-production-domain.com`
   - `CORS_ORIGIN`: `https://your-production-domain.com`
5. Run `npx prisma migrate deploy` against the production PostgreSQL database before deploying the backend.
