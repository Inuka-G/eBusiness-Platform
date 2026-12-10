"use client";

import { useCallback, useEffect, useState } from "react";
import { listAdminPayments } from "@/lib/api/payments";
import { formatLKR } from "@/lib/utils/currency";
import type {
  AdminPaymentRecord,
  AdminPaymentSummary,
  PaymentMethod,
  PaymentStatus,
} from "@/types/payment";

type StatusFilter = PaymentStatus | "ALL";
type MethodFilter = PaymentMethod | "ALL";

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "All Payments" },
  { value: "PAID", label: "Paid" },
  { value: "PENDING", label: "Pending" },
  { value: "FAILED", label: "Failed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "REFUNDED", label: "Refunded" },
  { value: "PARTIAL", label: "Partial" },
];

const METHOD_OPTIONS: { value: MethodFilter; label: string }[] = [
  { value: "ALL", label: "All methods" },
  { value: "ONLINE", label: "Online (PayHere)" },
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
];

const PAGE_SIZE = 25;

const dateTimeFormatter = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

const formatDateTime = (value: string | null): string => {
  if (!value) return "—";
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return "—";
  return dateTimeFormatter.format(parsed);
};

const formatEnumLabel = (value: string): string =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatMethodLabel = (method: string): string => {
  switch (method) {
    case "ONLINE":
      return "Online";
    case "BANK_TRANSFER":
      return "Bank Transfer";
    case "CASH":
      return "Cash";
    case "CARD":
      return "Card";
    default:
      return formatEnumLabel(method);
  }
};

const getStatusBadgeClass = (status: PaymentStatus): string => {
  switch (status) {
    case "PAID":
      return "bg-secondary-container text-secondary";
    case "PENDING":
      return "bg-surface-variant text-primary";
    case "PARTIAL":
      return "bg-amber-100 text-amber-800";
    case "FAILED":
      return "bg-error-container text-error";
    case "CANCELLED":
      return "bg-surface-container-highest text-on-surface-variant";
    case "REFUNDED":
      return "bg-blue-100 text-blue-800";
  }
};

const getTabCount = (
  status: StatusFilter,
  summary: AdminPaymentSummary | null,
): number | null => {
  if (!summary) return null;
  switch (status) {
    case "ALL":
      return summary.totalPayments;
    case "PAID":
      return summary.paidCount;
    case "PENDING":
      return summary.pendingCount;
    case "FAILED":
      return summary.failedCount;
    case "CANCELLED":
      return summary.cancelledCount;
    case "REFUNDED":
      return summary.refundedCount;
    case "PARTIAL":
      return summary.partialCount;
  }
};

export default function AdminPaymentsManager() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [methodFilter, setMethodFilter] = useState<MethodFilter>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [summary, setSummary] = useState<AdminPaymentSummary | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [selectedPayment, setSelectedPayment] =
    useState<AdminPaymentRecord | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedSearch((prev) => {
        const next = searchInput.trim();
        if (prev !== next) {
          setPage(1);
        }
        return next;
      });
    }, 250);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;

    const loadPayments = async () => {
      setLoading(true);
      setRefreshing(refreshKey > 0);
      setError(null);

      try {
        const response = await listAdminPayments({
          status: statusFilter,
          method: methodFilter,
          q: appliedSearch || undefined,
          page,
          pageSize: PAGE_SIZE,
        });

        if (!active) return;
        setPayments(response.items);
        setSummary(response.summary);
        setTotalItems(response.pagination.totalItems);
        setTotalPages(response.pagination.totalPages);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load payment records. Please check the backend connection.",
        );
        setPayments([]);
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void loadPayments();

    return () => {
      active = false;
    };
  }, [statusFilter, methodFilter, appliedSearch, page, refreshKey]);

  const handleCloseModal = useCallback(() => {
    setSelectedPayment(null);
  }, []);

  useEffect(() => {
    if (!selectedPayment) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleCloseModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPayment, handleCloseModal]);

  const issueCount =
    (summary?.failedCount ?? 0) +
    (summary?.cancelledCount ?? 0) +
    (summary?.refundedCount ?? 0);

  const summaryCards = [
    {
      title: "Total Collected (Paid)",
      value: summary ? formatLKR(summary.totalPaidAmount) : "—",
      subtitle: summary
        ? `${summary.paidCount} completed payment${summary.paidCount === 1 ? "" : "s"}`
        : "Completed payments",
      icon: "payments",
      color: "text-secondary",
      background: "bg-secondary-container",
    },
    {
      title: "Pending Payments",
      value: summary ? formatLKR(summary.totalPendingAmount) : "—",
      subtitle: summary
        ? `${summary.pendingCount} awaiting completion`
        : "Awaiting completion",
      icon: "schedule",
      color: "text-primary",
      background: "bg-surface-variant",
    },
    {
      title: "Total Transactions",
      value: summary ? summary.totalPayments.toLocaleString("en-LK") : "—",
      subtitle: "All recorded payment entries",
      icon: "receipt_long",
      color: "text-tertiary",
      background: "bg-surface-container",
    },
    {
      title: "Failed / Cancelled / Refunded",
      value: summary ? issueCount.toLocaleString("en-LK") : "—",
      subtitle: summary
        ? `${summary.failedCount} failed · ${summary.cancelledCount} cancelled · ${summary.refundedCount} refunded`
        : "Unsuccessful or reversed",
      icon: "error_outline",
      color: "text-error",
      background: "bg-error-container",
    },
  ];

  return (
    <main className="min-h-screen bg-surface px-4 py-8 text-on-surface sm:px-8 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">
              Kitchen finances
            </p>
            <h1 className="mt-2 font-headline text-3xl font-bold text-on-surface sm:text-4xl">
              Payments &amp; Transactions
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
              View previously completed payments, PayHere gateway references, and
              pending customer payment records across all orders.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-lg">refresh</span>
            {refreshing ? "Refreshing…" : "Refresh payments"}
          </button>
        </header>

        {/* Summary cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summaryCards.map((card) => (
            <article
              key={card.title}
              className="flex items-start justify-between gap-4 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-sm"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-on-surface-variant">
                  {card.title}
                </p>
                <p className="mt-2.5 break-words font-headline text-2xl font-bold tabular-nums text-on-surface">
                  {loading && !summary ? "Loading..." : card.value}
                </p>
                <p className="mt-1.5 text-xs text-on-surface-variant">
                  {card.subtitle}
                </p>
              </div>
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${card.background} ${card.color}`}
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-xl">
                  {card.icon}
                </span>
              </span>
            </article>
          ))}
        </section>

        {/* Filters */}
        <section className="flex flex-col gap-4 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-sm">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-0 flex-1 sm:min-w-64">
              <label
                htmlFor="payment-search"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-on-surface-variant"
              >
                Search payments
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xl text-on-surface-variant"
                >
                  search
                </span>
                <input
                  id="payment-search"
                  type="search"
                  maxLength={100}
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Order number, customer name, phone, or PayHere ID"
                  className="min-h-11 w-full rounded-lg border border-outline-variant bg-surface py-2.5 pr-3 pl-10 text-sm text-on-surface outline-none transition-colors focus:border-primary"
                />
              </div>
            </div>

            <div className="w-full sm:w-52">
              <label
                htmlFor="payment-method-filter"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-on-surface-variant"
              >
                Payment method
              </label>
              <select
                id="payment-method-filter"
                value={methodFilter}
                onChange={(event) => {
                  setMethodFilter(event.target.value as MethodFilter);
                  setPage(1);
                }}
                className="min-h-11 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface outline-none transition-colors focus:border-primary"
              >
                {METHOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter payments by status"
            className="flex flex-wrap gap-2"
          >
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              const count = getTabCount(tab.value, summary);

              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatusFilter(tab.value);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-primary text-white"
                      : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  }`}
                >
                  <span>{tab.label}</span>
                  {count !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-surface-container-high text-on-surface"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-error/30 bg-error-container p-4 text-sm font-medium text-error"
          >
            {error}
          </div>
        )}

        {/* Payments list */}
        <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-2xl font-bold text-on-surface">
                Payment History
              </h2>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Showing {payments.length} of {totalItems} payment record
                {totalItems === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-on-surface-variant">
              Loading payment records…
            </div>
          ) : payments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-outline-variant py-12 text-center">
              <span className="material-symbols-outlined text-4xl text-tertiary">
                payments
              </span>
              <h3 className="mt-3 font-headline text-xl font-bold text-on-surface">
                No payment records found
              </h3>
              <p className="mt-1 text-sm text-on-surface-variant">
                {appliedSearch || statusFilter !== "ALL" || methodFilter !== "ALL"
                  ? "Try clearing your filters or search query to view all recorded payments."
                  : "Completed and pending customer payments will appear here automatically."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant text-xs text-on-surface-variant">
                      <th className="px-3 py-3 font-bold">Date</th>
                      <th className="px-3 py-3 font-bold">Order</th>
                      <th className="px-3 py-3 font-bold">Customer</th>
                      <th className="px-3 py-3 font-bold">Method</th>
                      <th className="px-3 py-3 font-bold">Reference / ID</th>
                      <th className="px-3 py-3 font-bold">Status</th>
                      <th className="px-3 py-3 text-right font-bold">Amount</th>
                      <th className="px-3 py-3 text-right font-bold">
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => {
                      const reference =
                        payment.payherePaymentId ||
                        payment.referenceNumber ||
                        "—";
                      const timestampLabel = payment.paidAt
                        ? formatDateTime(payment.paidAt)
                        : formatDateTime(payment.createdAt);

                      return (
                        <tr
                          key={payment.id}
                          className="border-b border-outline-variant/30 transition-colors hover:bg-surface-container-low/60"
                        >
                          <td className="px-3 py-4 align-top whitespace-nowrap">
                            <p className="font-medium text-on-surface">
                              {timestampLabel}
                            </p>
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                              {payment.paidAt ? "Paid at" : "Created at"}
                            </p>
                          </td>

                          <td className="px-3 py-4 align-top">
                            <p className="font-mono text-xs font-bold text-primary">
                              {payment.order.orderNumber}
                            </p>
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                              {formatEnumLabel(payment.order.orderType)} &bull;{" "}
                              {formatEnumLabel(payment.order.status)}
                            </p>
                          </td>

                          <td className="px-3 py-4 align-top">
                            <p className="font-bold text-on-surface">
                              {payment.order.customer.name}
                            </p>
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                              {payment.order.customer.phone ||
                                payment.order.customer.email ||
                                "No contact"}
                            </p>
                          </td>

                          <td className="px-3 py-4 align-top">
                            <p className="font-medium text-on-surface">
                              {formatMethodLabel(payment.method)}
                            </p>
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                              {payment.provider}
                            </p>
                          </td>

                          <td className="px-3 py-4 align-top">
                            <p className="font-mono text-xs text-on-surface">
                              {reference}
                            </p>
                            {payment.statusMessage && (
                              <p className="mt-0.5 max-w-52 truncate text-xs text-on-surface-variant">
                                {payment.statusMessage}
                              </p>
                            )}
                          </td>

                          <td className="px-3 py-4 align-top">
                            <span
                              className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${getStatusBadgeClass(payment.status)}`}
                            >
                              {payment.status}
                            </span>
                          </td>

                          <td className="px-3 py-4 text-right align-top font-bold tabular-nums text-on-surface whitespace-nowrap">
                            {formatLKR(payment.amount)}
                          </td>

                          <td className="px-3 py-4 text-right align-top">
                            <button
                              type="button"
                              onClick={() => setSelectedPayment(payment)}
                              className="inline-flex items-center gap-1 rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-surface-container"
                            >
                              <span className="material-symbols-outlined text-base">
                                visibility
                              </span>
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant/40 pt-4 text-sm">
                  <p className="text-xs text-on-surface-variant">
                    Page {page} of {totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Payment Details Modal */}
      {selectedPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={handleCloseModal}
        >
          <section
            aria-label="Payment details"
            aria-modal="true"
            role="dialog"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-surface-container-lowest p-6 shadow-xl sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-tertiary">
                  Payment record
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <h2 className="font-headline text-2xl font-bold text-on-surface">
                    {selectedPayment.order.orderNumber}
                  </h2>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusBadgeClass(selectedPayment.status)}`}
                  >
                    {selectedPayment.status}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                aria-label="Close payment details"
                className="rounded-full p-2 text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="space-y-6">
              <div className="grid gap-4 rounded-xl bg-surface-container-low p-4 sm:grid-cols-2">
                <DetailField
                  label="Amount"
                  value={formatLKR(selectedPayment.amount)}
                />
                <DetailField
                  label="Method & Provider"
                  value={`${formatMethodLabel(selectedPayment.method)} (${selectedPayment.provider})`}
                />
                <DetailField
                  label="PayHere Payment ID"
                  value={selectedPayment.payherePaymentId || "—"}
                />
                <DetailField
                  label="Reference Number"
                  value={selectedPayment.referenceNumber || "—"}
                />
                <DetailField
                  label="Paid At"
                  value={formatDateTime(selectedPayment.paidAt)}
                />
                <DetailField
                  label="Created At"
                  value={formatDateTime(selectedPayment.createdAt)}
                />
                <DetailField
                  label="Customer"
                  value={selectedPayment.order.customer.name}
                />
                <DetailField
                  label="Customer Contact"
                  value={
                    [
                      selectedPayment.order.customer.phone,
                      selectedPayment.order.customer.email,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Not provided"
                  }
                />
                {selectedPayment.statusMessage && (
                  <DetailField
                    label="Gateway Message"
                    value={selectedPayment.statusMessage}
                  />
                )}
                {selectedPayment.notes && (
                  <DetailField label="Notes" value={selectedPayment.notes} />
                )}
              </div>

              <section>
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                  Order Summary ({formatEnumLabel(selectedPayment.order.status)})
                </h3>
                <div className="divide-y divide-outline-variant/40 rounded-xl border border-outline-variant/50">
                  {selectedPayment.order.items.length === 0 ? (
                    <p className="p-4 text-sm text-on-surface-variant">
                      Custom / quotation order without standard item breakdown.
                    </p>
                  ) : (
                    selectedPayment.order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
                      >
                        <span className="font-medium text-on-surface">
                          {item.quantity} &times; {item.itemName}
                        </span>
                        <span className="font-semibold tabular-nums text-on-surface">
                          {formatLKR(item.subtotal)}
                        </span>
                      </div>
                    ))
                  )}
                  <div className="space-y-1.5 p-4 text-sm">
                    <AmountRow
                      label="Subtotal"
                      value={selectedPayment.order.subtotal}
                    />
                    <AmountRow
                      label="Delivery Fee"
                      value={selectedPayment.order.deliveryFee}
                    />
                    {selectedPayment.order.discountAmount > 0 && (
                      <AmountRow
                        label="Discount"
                        value={-selectedPayment.order.discountAmount}
                      />
                    )}
                    <AmountRow
                      label="Order Total"
                      value={selectedPayment.order.totalAmount}
                      strong
                    />
                  </div>
                </div>
              </section>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-medium text-on-surface">
        {value}
      </p>
    </div>
  );
}

function AmountRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex justify-between gap-4 tabular-nums ${
        strong
          ? "border-t border-outline-variant/50 pt-2 font-bold text-on-surface"
          : "text-on-surface-variant"
      }`}
    >
      <span>{label}</span>
      <span>{formatLKR(value)}</span>
    </div>
  );
}
