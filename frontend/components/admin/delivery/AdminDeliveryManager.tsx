"use client";

import { useCallback, useEffect, useState } from "react";
import { WhatsAppPhoneInline } from "@/components/admin/delivery/WhatsAppPhoneButton";
import { confirmOrderDelivered, listPaidDeliveryOrders } from "@/lib/api/delivery";
import { formatLKR } from "@/lib/utils/currency";
import type {
  DeliveryFilterStatus,
  PaidDeliveryOrder,
  PaidDeliverySummary,
} from "@/types/delivery";
import { safeTrackingHref, type DeliveryMethod } from "@/types/order";

type MethodFilter = DeliveryMethod | "ALL";

const STATUS_TABS: { value: DeliveryFilterStatus; label: string }[] = [
  { value: "ALL", label: "All Paid Orders" },
  { value: "PENDING", label: "To Be Delivered" },
  { value: "DELIVERED", label: "Delivery Completed" },
];

const METHOD_OPTIONS: { value: MethodFilter; label: string }[] = [
  { value: "ALL", label: "All delivery methods" },
  { value: "PICKME_FLASH", label: "PickMe Flash" },
  { value: "OWNER_DELIVERY", label: "Owner Delivery" },
  { value: "PICKUP", label: "Customer Pickup" },
];

const PAGE_SIZE = 25;

const dateFormatter = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeZone: "Asia/Colombo",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

const formatDate = (value: string | null, includeTime = false): string => {
  if (!value) return "—";
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return "—";
  return (includeTime ? dateTimeFormatter : dateFormatter).format(parsed);
};

const formatDeliveryMethod = (method: DeliveryMethod): string => {
  switch (method) {
    case "PICKME_FLASH":
      return "PickMe Flash";
    case "OWNER_DELIVERY":
      return "Owner Delivery";
    case "PICKUP":
      return "Customer Pickup";
  }
};

const getDeliveryMethodIcon = (method: DeliveryMethod): string => {
  switch (method) {
    case "PICKME_FLASH":
      return "local_shipping";
    case "OWNER_DELIVERY":
      return "directions_car";
    case "PICKUP":
      return "storefront";
  }
};

const getDeliveryMethodBadgeClass = (method: DeliveryMethod): string => {
  switch (method) {
    case "PICKME_FLASH":
      return "bg-amber-100 text-amber-900";
    case "OWNER_DELIVERY":
      return "bg-surface-variant text-primary";
    case "PICKUP":
      return "bg-surface-container-high text-on-surface";
  }
};

const formatOrderStage = (status: string): string =>
  status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const resolveDestination = (order: PaidDeliveryOrder): string => {
  if (order.deliveryAddress?.trim()) return order.deliveryAddress.trim();
  if (order.deliveryMethod === "PICKUP") {
    return "Dalugama Kitchen (Customer Pickup)";
  }
  if (order.customer.address?.trim()) return order.customer.address.trim();
  return "Address not provided";
};

const getTabCount = (
  tab: DeliveryFilterStatus,
  summary: PaidDeliverySummary | null,
): number | null => {
  if (!summary) return null;
  switch (tab) {
    case "ALL":
      return summary.totalPaidOrders;
    case "PENDING":
      return summary.pendingDeliveryCount;
    case "DELIVERED":
      return summary.completedDeliveryCount;
  }
};

export default function AdminDeliveryManager({
  initialSearch = "",
}: {
  initialSearch?: string;
}) {
  const [statusFilter, setStatusFilter] = useState<DeliveryFilterStatus>("ALL");
  const [methodFilter, setMethodFilter] = useState<MethodFilter>("ALL");
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch.trim());
  const [page, setPage] = useState(1);

  const [orders, setOrders] = useState<PaidDeliveryOrder[]>([]);
  const [summary, setSummary] = useState<PaidDeliverySummary | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  const [selectedOrder, setSelectedOrder] =
    useState<PaidDeliveryOrder | null>(null);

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

    const loadOrders = async () => {
      setLoading(true);
      setRefreshing(refreshKey > 0);
      setError(null);

      try {
        const response = await listPaidDeliveryOrders({
          deliveryStatus: statusFilter,
          deliveryMethod: methodFilter,
          q: appliedSearch || undefined,
          page,
          pageSize: PAGE_SIZE,
        });

        if (!active) return;
        setOrders(response.items);
        setSummary(response.summary);
        setTotalItems(response.pagination.totalItems);
        setTotalPages(response.pagination.totalPages);
        setSelectedOrder((current) =>
          current
            ? (response.items.find((item) => item.id === current.id) ?? current)
            : null,
        );
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load paid delivery orders. Please check the backend connection.",
        );
        setOrders([]);
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void loadOrders();

    return () => {
      active = false;
    };
  }, [statusFilter, methodFilter, appliedSearch, page, refreshKey]);

  const handleCloseModal = useCallback(() => {
    setSelectedOrder(null);
  }, []);

  useEffect(() => {
    if (!selectedOrder) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleCloseModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedOrder, handleCloseModal]);

  const handleConfirmDelivered = async (order: PaidDeliveryOrder) => {
    if (confirmingId || order.status === "DELIVERED") return;
    setConfirmingId(order.id);
    setFeedback(null);

    try {
      const result = await confirmOrderDelivered(order.id);
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: result.status,
                deliveredAt: result.deliveredAt,
              }
            : item,
        ),
      );
      setSelectedOrder((current) =>
        current?.id === order.id
          ? {
              ...current,
              status: result.status,
              deliveredAt: result.deliveredAt,
            }
          : current,
      );
      setFeedback({
        kind: "success",
        message: result.alreadyDelivered
          ? `${order.orderNumber} was already marked as delivered.`
          : `${order.orderNumber} confirmed as delivered.`,
      });
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setFeedback({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : `Failed to confirm delivery for ${order.orderNumber}.`,
      });
    } finally {
      setConfirmingId(null);
    }
  };

  const summaryCards = [
    {
      title: "Paid Orders",
      value: summary ? summary.totalPaidOrders.toLocaleString("en-LK") : "—",
      subtitle: "Paid orders scheduled for fulfilment",
      icon: "paid",
      color: "text-primary",
      background: "bg-surface-variant",
    },
    {
      title: "To Be Delivered",
      value: summary
        ? summary.pendingDeliveryCount.toLocaleString("en-LK")
        : "—",
      subtitle: "Awaiting delivery or pickup confirmation",
      icon: "local_shipping",
      color: "text-tertiary",
      background: "bg-surface-container",
    },
    {
      title: "Delivery Completed",
      value: summary
        ? summary.completedDeliveryCount.toLocaleString("en-LK")
        : "—",
      subtitle: "Orders confirmed as delivered",
      icon: "task_alt",
      color: "text-secondary",
      background: "bg-secondary-container",
    },
    {
      title: "By Delivery Method",
      value: summary
        ? `${summary.pickMeCount} / ${summary.ownerDeliveryCount} / ${summary.pickupCount}`
        : "—",
      subtitle: "PickMe Flash · Owner · Pickup",
      icon: "route",
      color: "text-on-surface",
      background: "bg-surface-container-high",
    },
  ];

  return (
    <main className="min-h-screen bg-surface px-4 py-8 text-on-surface sm:px-8 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">
              Order fulfilment
            </p>
            <h1 className="mt-2 font-headline text-3xl font-bold text-on-surface sm:text-4xl">
              Paid Orders &amp; Delivery
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
              View paid customer orders, delivery methods, drop-off addresses,
              quick WhatsApp contact links, and confirm completed deliveries.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-lg">refresh</span>
            {refreshing ? "Refreshing…" : "Refresh orders"}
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
                htmlFor="delivery-search"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-on-surface-variant"
              >
                Search paid orders
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xl text-on-surface-variant"
                >
                  search
                </span>
                <input
                  id="delivery-search"
                  type="search"
                  maxLength={100}
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Order number, customer name, delivery address, or phone"
                  className="min-h-11 w-full rounded-lg border border-outline-variant bg-surface py-2.5 pr-3 pl-10 text-sm text-on-surface outline-none transition-colors focus:border-primary"
                />
              </div>
            </div>

            <div className="w-full sm:w-56">
              <label
                htmlFor="delivery-method-filter"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-on-surface-variant"
              >
                Delivery method
              </label>
              <select
                id="delivery-method-filter"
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
            aria-label="Filter paid orders by delivery completion"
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

        {feedback && (
          <div
            role={feedback.kind === "error" ? "alert" : "status"}
            className={`rounded-lg border p-4 text-sm font-medium ${
              feedback.kind === "error"
                ? "border-error/30 bg-error-container text-error"
                : "border-secondary/30 bg-secondary-container text-secondary"
            }`}
          >
            {feedback.message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-error/30 bg-error-container p-4 text-sm font-medium text-error"
          >
            {error}
          </div>
        )}

        {/* Paid orders delivery table */}
        <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-2xl font-bold text-on-surface">
                Paid Delivery Queue
              </h2>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Showing {orders.length} of {totalItems} paid order
                {totalItems === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-on-surface-variant">
              Loading paid orders…
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-lg border border-dashed border-outline-variant py-12 text-center">
              <span className="material-symbols-outlined text-4xl text-tertiary">
                local_shipping
              </span>
              <h3 className="mt-3 font-headline text-xl font-bold text-on-surface">
                No paid orders found
              </h3>
              <p className="mt-1 text-sm text-on-surface-variant">
                {appliedSearch ||
                statusFilter !== "ALL" ||
                methodFilter !== "ALL"
                  ? "Try clearing your search or filters to view all paid delivery orders."
                  : "Paid customer orders ready for delivery will appear here automatically."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant text-xs text-on-surface-variant">
                      <th className="px-3 py-3 font-bold">Order &amp; Payment</th>
                      <th className="px-3 py-3 font-bold">Customer &amp; Phone</th>
                      <th className="px-3 py-3 font-bold">Delivery Method</th>
                      <th className="px-3 py-3 font-bold">
                        Deliver To / Status
                      </th>
                      <th className="px-3 py-3 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => {
                      const isDelivered = order.status === "DELIVERED";
                      const isConfirming = confirmingId === order.id;
                      const destination = resolveDestination(order);
                      const primaryPhone =
                        order.deliveryPhone || order.customer.phone;
                      const secondaryCustomerPhone =
                        order.customer.phone &&
                        order.deliveryPhone &&
                        order.customer.phone.trim() !==
                          order.deliveryPhone.trim()
                          ? order.customer.phone
                          : null;
                      const trackingHref = safeTrackingHref(
                        order.pickMeTrackingUrl,
                      );

                      return (
                        <tr
                          key={order.id}
                          className="border-b border-outline-variant/30 transition-colors hover:bg-surface-container-low/60"
                        >
                          <td className="px-3 py-4 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-mono text-xs font-bold text-primary">
                                {order.orderNumber}
                              </p>
                              {order.orderType === "CUSTOM" && (
                                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                                  Custom
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-[11px] font-bold text-secondary">
                                Paid · {formatLKR(order.totalAmount)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-on-surface-variant">
                              {order.paidPayment
                                ? `${formatOrderStage(order.paidPayment.method)} · Paid ${formatDate(order.paidPayment.paidAt ?? order.createdAt, true)}`
                                : `Created ${formatDate(order.createdAt, true)}`}
                            </p>
                          </td>

                          <td className="px-3 py-4 align-top">
                            <p className="font-bold text-on-surface">
                              {order.customer.name}
                            </p>
                            <div className="mt-1.5 text-xs text-on-surface">
                              <WhatsAppPhoneInline
                                phone={primaryPhone}
                                customerName={order.customer.name}
                                orderNumber={order.orderNumber}
                                fallback="No phone provided"
                              />
                            </div>
                            {secondaryCustomerPhone && (
                              <div className="mt-1 text-xs text-on-surface-variant">
                                <span className="mr-1 font-medium">
                                  Account:
                                </span>
                                <WhatsAppPhoneInline
                                  phone={secondaryCustomerPhone}
                                  customerName={order.customer.name}
                                  orderNumber={order.orderNumber}
                                />
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-4 align-top">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${getDeliveryMethodBadgeClass(order.deliveryMethod)}`}
                            >
                              <span
                                className="material-symbols-outlined text-sm"
                                aria-hidden="true"
                              >
                                {getDeliveryMethodIcon(order.deliveryMethod)}
                              </span>
                              {formatDeliveryMethod(order.deliveryMethod)}
                            </span>
                            {(order.deliveryDate || order.requestedDate) && (
                              <p className="mt-1.5 text-xs text-on-surface-variant">
                                Date:{" "}
                                {formatDate(
                                  order.deliveryDate ?? order.requestedDate,
                                )}
                              </p>
                            )}
                            {trackingHref && (
                              <a
                                href={trackingHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                              >
                                PickMe Tracking
                                <span
                                  className="material-symbols-outlined text-xs"
                                  aria-hidden="true"
                                >
                                  open_in_new
                                </span>
                              </a>
                            )}
                          </td>

                          <td className="max-w-xs px-3 py-4 align-top">
                            {isDelivered ? (
                              <div className="space-y-1.5">
                                <span className="inline-flex items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-bold text-secondary">
                                  <span
                                    className="material-symbols-outlined text-sm"
                                    aria-hidden="true"
                                  >
                                    check_circle
                                  </span>
                                  Delivery Completed
                                </span>
                                <p className="text-xs font-medium text-on-surface">
                                  Delivered to: {destination}
                                </p>
                                {order.deliveredAt && (
                                  <p className="text-xs text-on-surface-variant">
                                    Completed{" "}
                                    {formatDate(order.deliveredAt, true)}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-variant px-2.5 py-0.5 text-xs font-bold text-primary">
                                    <span
                                      className="material-symbols-outlined text-sm"
                                      aria-hidden="true"
                                    >
                                      schedule
                                    </span>
                                    {order.deliveryMethod === "PICKUP"
                                      ? "To Be Picked Up"
                                      : "To Be Delivered"}
                                  </span>
                                  <span className="rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                                    {formatOrderStage(order.status)}
                                  </span>
                                </div>
                                <p className="break-words text-xs font-medium text-on-surface">
                                  {destination}
                                </p>
                                {order.deliveryNotes && (
                                  <p className="line-clamp-2 text-xs text-on-surface-variant">
                                    {order.deliveryNotes}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-4 text-right align-top">
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              {!isDelivered ? (
                                <button
                                  type="button"
                                  disabled={isConfirming || confirmingId !== null}
                                  onClick={() =>
                                    void handleConfirmDelivered(order)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <span
                                    className="material-symbols-outlined text-base"
                                    aria-hidden="true"
                                  >
                                    check_circle
                                  </span>
                                  {isConfirming
                                    ? "Confirming…"
                                    : "Confirm Delivered"}
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-secondary/30 bg-secondary-container/60 px-3 py-2 text-xs font-bold text-secondary">
                                  <span
                                    className="material-symbols-outlined text-base"
                                    aria-hidden="true"
                                  >
                                    verified
                                  </span>
                                  Confirmed
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedOrder(order)}
                                className="inline-flex items-center gap-1 rounded-lg border border-outline-variant px-3 py-2 text-xs font-bold text-primary transition-colors hover:bg-surface-container"
                              >
                                <span
                                  className="material-symbols-outlined text-base"
                                  aria-hidden="true"
                                >
                                  visibility
                                </span>
                                Details
                              </button>
                            </div>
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

      {/* Delivery Order Details Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={handleCloseModal}
        >
          <section
            aria-label="Paid order delivery details"
            aria-modal="true"
            role="dialog"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-surface-container-lowest p-6 shadow-xl sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-tertiary">
                  Paid order delivery
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <h2 className="font-headline text-2xl font-bold text-on-surface">
                    {selectedOrder.orderNumber}
                  </h2>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      selectedOrder.status === "DELIVERED"
                        ? "bg-secondary-container text-secondary"
                        : "bg-surface-variant text-primary"
                    }`}
                  >
                    {selectedOrder.status === "DELIVERED"
                      ? "Delivery Completed"
                      : "To Be Delivered"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                aria-label="Close delivery order details"
                className="rounded-full p-2 text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="space-y-6">
              <div className="grid gap-4 rounded-xl bg-surface-container-low p-4 sm:grid-cols-2">
                <DetailField
                  label="Delivery Method"
                  value={formatDeliveryMethod(selectedOrder.deliveryMethod)}
                />
                <DetailField
                  label="Order Stage"
                  value={formatOrderStage(selectedOrder.status)}
                />
                <DetailField
                  label={
                    selectedOrder.status === "DELIVERED"
                      ? "Delivered To"
                      : "Deliver To"
                  }
                  value={resolveDestination(selectedOrder)}
                />
                <DetailField
                  label={
                    selectedOrder.status === "DELIVERED"
                      ? "Delivery Completed At"
                      : "Scheduled Date"
                  }
                  value={
                    selectedOrder.status === "DELIVERED"
                      ? formatDate(selectedOrder.deliveredAt, true)
                      : formatDate(
                          selectedOrder.deliveryDate ??
                            selectedOrder.requestedDate,
                        )
                  }
                />
                <DetailField
                  label="Customer"
                  value={selectedOrder.customer.name}
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                    Delivery Phone
                  </p>
                  <div className="mt-1 text-sm font-medium text-on-surface">
                    <WhatsAppPhoneInline
                      phone={
                        selectedOrder.deliveryPhone ||
                        selectedOrder.customer.phone
                      }
                      customerName={selectedOrder.customer.name}
                      orderNumber={selectedOrder.orderNumber}
                    />
                  </div>
                </div>
                {selectedOrder.customer.phone &&
                  selectedOrder.deliveryPhone &&
                  selectedOrder.customer.phone.trim() !==
                    selectedOrder.deliveryPhone.trim() && (
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                        Customer Account Phone
                      </p>
                      <div className="mt-1 text-sm font-medium text-on-surface">
                        <WhatsAppPhoneInline
                          phone={selectedOrder.customer.phone}
                          customerName={selectedOrder.customer.name}
                          orderNumber={selectedOrder.orderNumber}
                        />
                      </div>
                    </div>
                  )}
                {selectedOrder.deliveryNotes && (
                  <DetailField
                    label="Delivery Notes"
                    value={selectedOrder.deliveryNotes}
                  />
                )}
              </div>

              <section>
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                  Order Items
                </h3>
                <div className="divide-y divide-outline-variant/40 rounded-xl border border-outline-variant/50">
                  {selectedOrder.orderType === "CUSTOM" ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                      <div>
                        <p className="font-medium text-on-surface">
                          {selectedOrder.customDescription || "Custom order"}
                        </p>
                        <p className="mt-0.5 text-xs text-on-surface-variant">
                          Customized food order
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums text-on-surface">
                        {formatLKR(selectedOrder.subtotal)}
                      </span>
                    </div>
                  ) : selectedOrder.items.length === 0 ? (
                    <p className="p-4 text-sm text-on-surface-variant">
                      Custom / quotation order without standard item breakdown.
                    </p>
                  ) : (
                    selectedOrder.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
                      >
                        <div>
                          <p className="font-medium text-on-surface">
                            {item.quantity} &times; {item.itemName}
                          </p>
                          {item.notes && (
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                              {item.notes}
                            </p>
                          )}
                        </div>
                        <span className="font-semibold tabular-nums text-on-surface">
                          {formatLKR(item.subtotal)}
                        </span>
                      </div>
                    ))
                  )}
                  <div className="space-y-1.5 p-4 text-sm">
                    <AmountRow
                      label="Subtotal"
                      value={selectedOrder.subtotal}
                    />
                    <AmountRow
                      label="Delivery Fee"
                      value={selectedOrder.deliveryFee}
                    />
                    {selectedOrder.discountAmount > 0 && (
                      <AmountRow
                        label="Discount"
                        value={-selectedOrder.discountAmount}
                      />
                    )}
                    <AmountRow
                      label="Total Paid"
                      value={selectedOrder.totalAmount}
                      strong
                    />
                  </div>
                </div>
              </section>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-outline-variant/40 pt-4">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="rounded-lg border border-outline-variant px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-container"
                >
                  Close
                </button>
                {selectedOrder.status !== "DELIVERED" && (
                  <button
                    type="button"
                    disabled={confirmingId !== null}
                    onClick={() => void handleConfirmDelivered(selectedOrder)}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-lg">
                      check_circle
                    </span>
                    {confirmingId === selectedOrder.id
                      ? "Confirming…"
                      : "Confirm Delivered"}
                  </button>
                )}
              </div>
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
      <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-on-surface">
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
