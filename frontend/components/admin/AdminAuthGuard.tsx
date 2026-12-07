"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";

export default function AdminAuthGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, signOut } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      const target = pathname ? `?redirect=${encodeURIComponent(pathname)}` : "";
      router.replace(`/admin/login${target}`);
    }
  }, [loading, user, pathname, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface p-6 text-sm text-on-surface-variant">
        Verifying kitchen owner session...
      </div>
    );
  }

  if (user.role !== "OWNER") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface p-6">
        <div className="w-full max-w-md rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center shadow-sm">
          <h1 className="font-headline text-2xl font-bold text-on-surface">
            Owner Access Required
          </h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            Signed in as{" "}
            <span className="font-bold">
              {user.email || user.phone || user.name}
            </span>{" "}
            ({user.role}). Only kitchen owners can access the admin dashboard.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href="/"
              className="rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary-container"
            >
              Go to Storefront
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg border border-outline-variant px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-container"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
