"use client";

import { Suspense } from "react";
import CustomerPhoneAuthForm from "@/components/auth/CustomerPhoneAuthForm";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
          Loading phone sign-in...
        </div>
      }
    >
      <CustomerPhoneAuthForm mode="login" />
    </Suspense>
  );
}
