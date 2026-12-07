"use client";

import { Suspense } from "react";
import CustomerPhoneAuthForm from "@/components/auth/CustomerPhoneAuthForm";

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
          Loading registration...
        </div>
      }
    >
      <CustomerPhoneAuthForm mode="register" />
    </Suspense>
  );
}
