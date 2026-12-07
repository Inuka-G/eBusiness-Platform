# Member 4 order management

The API mounts the two owner read routes alongside the existing customer checkout POST. The owner status and tracking PATCH routes are prepared in the router factory. They require approved policies and adapters before activation. Use an approved environment for real reads.

## API contract

Send the Firebase ID token as a bearer token. The API resolves the active local user and requires the OWNER role for management. Status history uses the verified local user ID when writes are enabled.

| Method and path | Request | Success data |
| --- | --- | --- |
| GET `/api/orders` | Optional `status`, `orderType`, `q`, `page` and `pageSize`. Defaults are page 1 and 20 results. The maximum page size is 50. | `{ items, pagination: { page, pageSize, totalItems, totalPages } }` |
| GET `/api/orders/:id` | Order's CUID | Order summary, customer and delivery details, historical item snapshots, totals, payment records, notes, history, lifecycle timestamps, and nullable `pickMeTrackingUrl` |
| PATCH `/api/orders/:id/status` | `action` and `expectedStatus`. Add `targetStatus` for advance or a nonblank reason of up to 500 characters for reject or cancel. | `{ id, status }` with the applicable lifecycle timestamp |
| PATCH `/api/orders/:id/tracking` | `{ url }` with an HTTPS URL of up to 2048 characters and an approved hostname | `{ id, pickMeTrackingUrl, updatedAt }` |

Success uses `{ success: true, data }`. Errors use `{ success: false, message }`. Validation failures return 400, missing or invalid sessions 401, insufficient access 403, missing orders 404, state conflicts 409, unavailable write dependencies 503, and unexpected server errors 500. Owner read prices and amounts are decimal strings. Dates use ISO strings or null where optional. Payment records and order status are separate.

## Lifecycle and policy gates

- Standard review starts at `PENDING_REVIEW`. Confirmation moves to `CONFIRMED`. The proposed rejection policy moves to `CANCELLED` with a reason.
- Fulfilment moves from `CONFIRMED` through `IN_PREPARATION` and `READY_FOR_DELIVERY`. Deliveries then move through `OUT_FOR_DELIVERY` to `DELIVERED`. Direct pickup completion requires its own approved policy.
- Post-confirmation cancellation can be configured for Confirmed, Preparing, and Ready. Delivered and Cancelled are terminal. The server checks the last-read status before changing state.
- Tracking edits require an eligible PickMe order at a configured stage. Saving a link keeps the order status. PickMe dispatch requirements and approved hosts need team agreement.

## Integration ownership

| Owner | Contract and remaining work |
| --- | --- |
| Member 1 | Supply authoritative payment eligibility and refund assessment. Record any required refund handoff in the order transaction. Keep verified standard payment from bypassing owner review. |
| Member 3 | Preserve the customer checkout POST and agree on pending review, payment methods, and requested versus scheduled delivery dates with Members 1 and 4. |
| Member 4 | Apply the approved date and lifecycle policies, wire the approved adapters, and verify owner access with real Firebase sessions in an isolated environment. |
| Member 5 | Supply confirmed custom-order handoff by existing order ID with reservation evidence. |
| Member 6 | Supply transaction-aware reserve, reservation verification, actual-usage finalization or verification, and unused-reservation release. Preserve consumed quantities. |
| Member 8 | Record agreed durable notification events in the supplied transaction. Deliver messages after commit. Coordinate the overlapping tracking and status write paths. |

Review, lifecycle, cancellation, and tracking services define their integration interfaces. Required database steps use the supplied Prisma transaction client. Provider calls happen after commit through the responsible member's workflow.

## Database and activation

Authenticated browser-to-database verification and live mutation integration are postponed until the team system is ready. The Member 4 submission is verified through offline tests and the frontend Demo Mode checklist.

Owner detail queries require `Order.pickMeTrackingUrl`. The repository has the original FIFO migration and Member 4's tracking migration. Member 8's feature branch also adds the tracking column. Agree on one migration path that preserves applied history and verify it on isolated PostgreSQL before requesting a shared pre-flight. Shared database deployment requires separate approval.

First verify the two owner GETs with an active owner, an inactive account, a customer, and missing or invalid credentials. Also verify that customer checkout still works. Then verify real reads on both admin pages with the approved API base URL and Demo Mode off. Enable writes only after the applicable policies, adapters, migrations, and end-to-end tests are approved.

## Demo preview

From the repository root in PowerShell, run:

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_ORDER_MOCK_MODE = 'true'
npm.cmd run dev
```

Sign in using the existing owner guard in the approved test environment. Open `/admin/orders` and `/admin/delivery` and check for **Demo Mode**. The fixture supports `https://pickme.example/tracking/demo`. Demo actions change synthetic in-memory state.
