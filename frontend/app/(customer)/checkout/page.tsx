"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PayHereCheckout from "@/components/checkout/PayHereCheckout";

function CheckoutQueryBridge() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId")?.trim() || undefined;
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

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
          Loading checkout...
        </div>
      }
    >
      <CheckoutQueryBridge />
    </Suspense>
  );
}
