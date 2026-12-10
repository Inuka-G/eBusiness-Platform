"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import AdminDeliveryManager from "@/components/admin/delivery/AdminDeliveryManager";

function DeliveryPageInner() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  return <AdminDeliveryManager initialSearch={initialQuery} />;
}

export default function DeliveryPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm">Loading delivery queue...</div>}>
      <DeliveryPageInner />
    </Suspense>
  );
}
