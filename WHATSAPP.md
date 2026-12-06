# Member 8 · WhatsApp notifications and inbox

Member 8 owns customer communication. The module covers order confirmations, status updates and cancellations, custom quotations, and tracking links provided by the owner for PickMe Flash. It also includes a searchable owner inbox with incoming messages, delivery statuses, and replies. The order workflow saves each real change before the notification worker can read it. The owner can enter a PickMe link manually.

## Run the complete demo on Windows

Use Node.js 24 and run the commands in CMD. Run the first block from the repository root in one window.

```cmd
cd server
npm ci
set "DATABASE_URL=postgresql://demo:demo@127.0.0.1:5432/whatsapp_demo"
set "DIRECT_URL=%DATABASE_URL%"
npm run prisma:generate
set "PORT=5000"
set "CORS_ORIGIN=http://127.0.0.1:3000,http://localhost:3000"
set "WHATSAPP_MODE=demo"
npm run dev
```

Run the next block from the repository root in a second window.

```cmd
cd frontend
npm ci
set "NEXT_PUBLIC_API_URL=http://127.0.0.1:5000/api"
npm run dev -- --hostname 127.0.0.1
```

Open the [WhatsApp inbox](http://127.0.0.1:3000/admin/whatsapp). Select a conversation, open **Demo order actions**, select an event and click **Run action**. Its notification appears in the chat. Dilani and Kasun also accept preview replies. Tharushi shows the closed reply window. The demo uses in-memory data, resets when the server restarts, and sends no real messages. No database or accounts are needed for this mode. The placeholder database URLs above let Prisma generate its client without contacting PostgreSQL.

From `server`, run `npm run whatsapp:test` to check signatures, phone formatting, templates, and preview behavior.

## Enable live WhatsApp

Use a development PostgreSQL or Supabase database with existing orders and a Supabase Auth owner account. Set `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` in `server/.env`. Copy the WhatsApp keys from `server/.env.example`. The owner's Supabase user ID must match the active Prisma `User.authId` with role `OWNER`. Put only `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env.local`.

```cmd
cd server
npm ci
npx prisma migrate deploy
npm run prisma:generate
npm run dev
```

For live mode, set `WHATSAPP_MODE=cloud` in `server/.env`, start a new CMD window without the demo `set` override, and configure the following:

| Setting | Value |
| --- | --- |
| `WHATSAPP_API_VERSION` | Graph API version for your Meta app, including the leading `v` |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp sender phone number ID in Meta |
| `WHATSAPP_ACCESS_TOKEN` | Meta access token with WhatsApp messaging permission |
| `WHATSAPP_APP_SECRET` | App secret used to verify webhook signatures |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Your webhook verification token, also entered in the Meta dashboard |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Approved template language such as `en` |

Subscribe to the WhatsApp Business Account `messages` webhook and set its callback to `https://<your-backend>/api/whatsapp/webhook`. The callback needs a public HTTPS deployment or development tunnel. It verifies the challenge token and checks the signature against the original request body. Incoming messages and delivery receipts update the inbox. The composer accepts free-text replies while the window from the last inbound customer message is still open. The inbox displays text and indicates that other message types were received.

Create and approve the utility templates in WhatsApp Manager using **positional** body variables and the configured language.

| Template name | Body text to submit |
| --- | --- |
| `order_confirmed` | Your Hasi’s Home Made order {{1}} is confirmed. |
| `order_status_update` | Your Hasi’s Home Made order {{1}} is now {{2}}. |
| `order_cancelled` | Your Hasi’s Home Made order {{1}} has been cancelled. |
| `custom_quotation_ready` | Your Hasi’s Home Made quotation {{1}} is LKR {{2}}. Please reply to confirm or request changes. |
| `pickme_tracking_link` | Your Hasi’s Home Made order {{1}} is on its way. Track your delivery at {{2}} for the latest updates. |

[Meta template API example](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text) · [Meta webhook setup](https://developers.facebook.com/docs/graph-api/webhooks/getting-started)

## Connect the team workflows

The following endpoints run on the project's Express server under `/api/whatsapp/workflows`. They expect the bearer access token of the signed-in owner. Orders and quotations must already exist.

| Action | Endpoint | Body |
| --- | --- | --- |
| Confirm, advance, or cancel an order | `PATCH /orders/:orderNumber/status` | `{"previousStatus":"PENDING_REVIEW","status":"CONFIRMED"}` |
| Publish a priced draft quotation | `POST /quotations/:quotationNumber/publish` | Empty |
| Save a link for a dispatched PickMe Flash order | `PUT /orders/:orderNumber/pickme-tracking` | `{"trackingUrl":"https://example.com/tracking"}` |
| Inspect the queue result | `GET /notifications/:id` | Empty |

When Members 4 and 5 add their completed workflows, call `queueWhatsAppNotification(tx, customer, event)` from [whatsapp-workflows.ts](server/src/services/whatsapp-workflows.ts) in the same Prisma transaction as the team's save. Use the existing order and quotation service entry points for their inventory, payment, and pricing logic. The helper takes an order-status event with old and new statuses, a quotation-ready event, or a tracking-link event. The [workflow service](server/src/services/whatsapp-workflows.ts) contains examples of all three. The [inbox page](frontend/app/admin/whatsapp/whatsapp-inbox.tsx) calls the [WhatsApp routes](server/src/routes/whatsapp.routes.ts).

Automatic notifications require an active account, a current phone matching the verified phone, and an opt-in timestamp. Member 1’s trusted verification and consent flow needs to record `whatsappVerifiedPhone` and `whatsappOptedInAt` on the customer. Use the same phone format in both phone fields and clear the opt-in timestamp when consent is withdrawn. Dispatch checks eligibility again just before contacting Meta.

A committed queue entry goes from pending to accepted, skipped, or failed. A worker claims entries atomically and does not retry ambiguous sends automatically. Review failed entries and entries left processing by a stopped worker before resending. The inbox uses Meta delivery receipts to distinguish acceptance from actual delivery. Keep database credentials and Meta secrets on the server.
