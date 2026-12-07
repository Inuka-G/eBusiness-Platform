"use client";

import { useEffect, useRef, useState, type SetStateAction } from "react";
import { orderData } from "@/lib/api/orders";
import {
  QUEUE_STATUSES,
  orderReadError,
  type QueueStatus,
} from "@/components/admin/orders/orderPresentation";
import type { OrderData, OrderDetails, PaginatedOrders } from "@/types/order";

const queuePageSize = 10;
type QueueQuery = { status: QueueStatus; page: number; q: string };
type Refresh = { revision: number; seed: QueueQuery };
type CountValues = Partial<Record<QueueStatus, number | null>>;
type ReadResult<T> = { key: string; value: T; error?: never } | { key: string; error: string; value?: never };

export function useOrders(
  data: OrderData = orderData,
  statuses: readonly [QueueStatus, ...QueueStatus[]] = QUEUE_STATUSES,
) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState<QueueQuery>({ status: statuses[0], page: 1, q: "" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refresh, setRefresh] = useState<Refresh>({ revision: 0, seed: query });
  const [detailRetry, setDetailRetry] = useState(0);
  const [queue, setQueue] = useState<ReadResult<PaginatedOrders>>();
  const [details, setDetails] = useState<ReadResult<OrderDetails>>();
  const [countState, setCountState] = useState<{ revision: number; values: CountValues }>();
  const inFlight = useRef(new Map<string, Promise<PaginatedOrders>>());

  const queueKey = JSON.stringify([refresh.revision, query]);
  const detailKey = JSON.stringify([selectedId, refresh.revision, detailRetry]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const q = search.trim();
      setQuery((previous) => previous.q === q ? previous : { ...previous, q, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Share an unsearched queue request with its count within the same refresh.
  useEffect(() => {
    let active = true;
    const request = getQueueRequest(inFlight.current, data, queueKey, query);
    request.then(
      (value) => {
        if (!active) return;
        const lastPage = Math.max(value.pagination.totalPages, 1);
        if (query.page > lastPage) {
          setQuery((previous) => previous === query ? { ...query, page: lastPage } : previous);
          return;
        }
        setQueue({ key: queueKey, value });
      },
      (error: unknown) => { if (active) setQueue({ key: queueKey, error: orderReadError(error, "queue") }); },
    );
    return () => { active = false; };
  }, [data, query, queueKey]);

  useEffect(() => {
    let active = true;
    const { seed, revision } = refresh;
    const reusable = seed.q ? undefined : {
      status: seed.status,
      request: getQueueRequest(inFlight.current, data, JSON.stringify([revision, seed]), seed),
    };
    void loadOrderStatusCounts(data, (status, value) => {
      if (!active) return;
      setCountState((previous) => ({
        revision,
        values: { ...(previous?.revision === revision ? previous.values : {}), [status]: value },
      }));
    }, reusable, statuses);
    return () => { active = false; };
  }, [data, refresh, statuses]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    data.getOrderDetails(selectedId).then(
      (value) => { if (active) setDetails({ key: detailKey, value }); },
      (error: unknown) => { if (active) setDetails({ key: detailKey, error: orderReadError(error, "details") }); },
    );
    return () => { active = false; };
  }, [data, selectedId, detailKey]);

  function selectOrder(selection: SetStateAction<string | null>) {
    setSelectedId(selection);
    // A returning selection must use a fresh detail request even when its ID matches the previous one.
    setDetailRetry((attempt) => attempt + 1);
  }

  return {
    search,
    status: query.status,
    selectedId,
    queue: queue?.key === queueKey && search.trim() === query.q ? queue : undefined,
    details: details?.key === detailKey ? details : undefined,
    counts: countState?.revision === refresh.revision ? countState.values : {},
    setSearch,
    selectOrder,
    changeStatus(status: QueueStatus) {
      if (status === query.status) return;
      setQuery({ status, q: search.trim(), page: 1 });
      selectOrder(null);
    },
    changePage(page: number) {
      setQuery((previous) => ({ ...previous, page }));
    },
    refreshOrders() {
      const q = search.trim();
      const seed = q === query.q ? query : { ...query, q, page: 1 };
      setQuery(seed);
      setRefresh((previous) => ({ revision: previous.revision + 1, seed }));
    },
    retryDetails() { setDetailRetry((attempt) => attempt + 1); },
  };
}

export async function loadOrderStatusCounts(
  source: Pick<OrderData, "listOrders">,
  record: (status: QueueStatus, value: number | null) => void,
  reusable?: { status: QueueStatus; request: Promise<PaginatedOrders> },
  statuses: readonly QueueStatus[] = QUEUE_STATUSES,
) {
  await Promise.all(statuses.map(async (status) => {
    let value: number | null = null;
    try {
      const result = await (reusable?.status === status
        ? reusable.request
        : source.listOrders({ orderType: "STANDARD", status, page: 1, pageSize: 1 }));
      value = result.pagination.totalItems;
    } catch {
      // A failed category remains unknown while the other counts can succeed.
    }
    record(status, value);
  }));
}

function getQueueRequest(
  inFlight: Map<string, Promise<PaginatedOrders>>,
  source: OrderData,
  key: string,
  query: QueueQuery,
) {
  const existing = inFlight.get(key);
  if (existing) return existing;
  const request = source.listOrders({ ...query, orderType: "STANDARD", pageSize: queuePageSize });
  inFlight.set(key, request);
  const forget = () => { inFlight.delete(key); };
  void request.then(forget, forget);
  return request;
}
