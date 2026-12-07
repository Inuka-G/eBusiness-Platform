import type { OrderStatus, PaginatedOrders } from "@/types/order";
import { deliveryLabels, formatOrderDate, formatOrderMoney, labelValue, statusLabels } from "./orderPresentation";

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const tone = status === "PENDING_REVIEW" ? "bg-surface-variant text-primary"
    : status === "CANCELLED" ? "bg-error-container text-error"
      : status === "READY_FOR_DELIVERY" || status === "DELIVERED" ? "bg-secondary-container text-secondary"
        : "bg-surface-container text-on-surface-variant";
  return <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${tone}`}>{statusLabels[status]}</span>;
}

export function ReadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-lg border border-error/30 bg-error-container p-4 text-sm text-error">
      <p role="alert">{message}</p>
      <button type="button" onClick={onRetry} className="mt-2 min-h-11 font-bold underline focus-visible:outline-2 focus-visible:outline-offset-2">
        Retry
      </button>
    </div>
  );
}

export function OrderQueue({ data, error, searching, selectedId, onSelect, onPage, onRetry, emptyMessage }: {
  data?: PaginatedOrders;
  error?: string;
  searching: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPage: (page: number) => void;
  onRetry: () => void;
  emptyMessage?: string;
}) {
  return (
    <section aria-labelledby="order-queue-heading" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="order-queue-heading" tabIndex={-1} className="font-headline text-2xl font-bold text-on-surface">Order queue</h2>
        {data && <p role="status" className="text-sm text-on-surface-variant">{data.pagination.totalItems} {data.pagination.totalItems === 1 ? "order" : "orders"}</p>}
      </div>
      {error ? <ReadError message={error} onRetry={onRetry} />
        : !data ? <p role="status" className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-5 text-sm text-on-surface-variant">Loading orders…</p>
          : data.items.length === 0 ? <p className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-5 text-sm text-on-surface-variant">
            {searching ? "No orders match your search in this status." : (emptyMessage ?? "No standard orders in this status.")}
          </p>
            : <ul className="space-y-3">
              {data.items.map((order) => {
                const selected = order.id === selectedId;
                const paymentStatuses = [...new Set(order.paymentRecords.map((record) => record.status))];
                return (
                  <li key={order.id}>
                    <button
                      type="button"
                      id={`order-card-${order.id}`}
                      aria-pressed={selected}
                      onClick={() => onSelect(order.id)}
                      className={`w-full rounded-xl border bg-surface-container-lowest p-4 text-left shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-5 ${
                        selected ? "border-primary ring-1 ring-primary" : "border-outline-variant/40 hover:border-primary"
                      }`}
                    >
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="break-all font-admin-mono text-xs text-primary">{order.orderNumber}</span>
                        <OrderStatusBadge status={order.status} />
                      </span>
                      <span className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="min-w-0 wrap-anywhere text-sm font-bold text-on-surface">{order.customer.name}</span>
                        <span className="min-w-0 wrap-anywhere font-admin-mono text-sm text-primary">{formatOrderMoney(order.totalAmount)}</span>
                      </span>
                      <span className="mt-2 block text-xs text-on-surface-variant">{deliveryLabels[order.deliveryMethod]} · Requested {formatOrderDate(order.requestedDate, "not provided")}</span>
                      {order.deliveryDate && <span className="mt-1 block text-xs text-on-surface-variant">Scheduled {formatOrderDate(order.deliveryDate, "not scheduled")}</span>}
                      <span className="mt-3 flex flex-wrap gap-1.5">
                        {paymentStatuses.length > 0 ? paymentStatuses.map((status) => (
                          <span key={status} className="rounded-full bg-surface-container-low px-2.5 py-1 text-xs font-bold text-on-surface-variant">
                            Payment record: {labelValue(status)}
                          </span>
                        )) : <span className="text-xs text-on-surface-variant">No payment records</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>}
      {data && data.pagination.totalPages > 0 && (
        <nav aria-label="Order pages" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <button type="button" disabled={data.pagination.page <= 1} onClick={() => onPage(data.pagination.page - 1)} className="min-h-11 rounded-lg border border-outline-variant px-3 font-bold text-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50">Previous</button>
          <span className="text-on-surface-variant">Page {data.pagination.page} of {data.pagination.totalPages}</span>
          <button type="button" disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => onPage(data.pagination.page + 1)} className="min-h-11 rounded-lg border border-outline-variant px-3 font-bold text-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50">Next</button>
        </nav>
      )}
    </section>
  );
}
