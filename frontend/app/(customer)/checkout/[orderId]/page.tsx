"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import PayHereCheckout from "@/components/checkout/PayHereCheckout";

function OrderCheckoutBridge() {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();

  const orderId =
    typeof params?.orderId === "string" ? params.orderId : undefined;
  const paymentHint = searchParams.get("payment");
  const initialReturnHint =
    paymentHint === "returned" || paymentHint === "cancelled"
      ? paymentHint
      : null;

  return (
    <PayHereCheckout
      orderId={orderId}
      initialReturnHint={initialReturnHint}
    />
  );
}

export default function OrderCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
          Loading order checkout...
        </div>
      }
    >
      <OrderCheckoutBridge />
    </Suspense>
  );
}
