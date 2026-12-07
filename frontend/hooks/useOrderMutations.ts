"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { isOrderMockMode } from "@/lib/api/orders";
import type { OrderDetails } from "@/types/order";

type Feedback = { orderId: string; orderNumber: string; message: string; kind: "success" | "error" };

export function orderMutationFailure(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 400: return { message: error.message, refresh: false, missing: false };
      case 401: return { message: "Your session has expired. Sign in again before retrying.", refresh: false, missing: false };
      case 403: return { message: "An owner account is required to update orders.", refresh: false, missing: false };
      case 404: return { message: "This order is no longer available.", refresh: true, missing: true };
      case 409: return { message: "The order changed. Review the refreshed details before trying again.", refresh: true, missing: false };
      case 503: return { message: "This operation is temporarily unavailable.", refresh: false, missing: false };
    }
  }
  return {
    message: "Could not verify the update. Review the refreshed order before trying again.",
    refresh: true,
    missing: false,
  };
}

export function useOrderMutations(onRefresh: (missingId?: string) => void) {
  const lock = useRef(false);
  const refresh = useRef(onRefresh);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();

  useEffect(() => { refresh.current = onRefresh; }, [onRefresh]);

  async function run(order: Pick<OrderDetails, "id" | "orderNumber">, operation: () => Promise<unknown>, success: string) {
    if (!isOrderMockMode || lock.current) return "ignored";
    lock.current = true;
    setBusy(true);
    setFeedback(undefined);
    const target = { orderId: order.id, orderNumber: order.orderNumber };
    try {
      await operation();
      setFeedback({ ...target, kind: "success", message: `${success} Demo data only.` });
      refresh.current();
      return "success";
    } catch (error) {
      const result = orderMutationFailure(error);
      setFeedback({ ...target, kind: "error", message: result.message });
      if (result.refresh) refresh.current(result.missing ? order.id : undefined);
      return result.missing ? "missing" : "error";
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { busy, feedback, run, clearFeedback: () => setFeedback(undefined) };
}
