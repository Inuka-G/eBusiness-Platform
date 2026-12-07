"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/useAuth";

const getSafeAdminRedirect = (redirectParam: string | null): string => {
  if (!redirectParam || !redirectParam.startsWith("/admin")) return "/admin";
  if (
    redirectParam === "/admin/login" ||
    redirectParam === "/admin/register" ||
    redirectParam.startsWith("//")
  ) {
    return "/admin";
  }
  return redirectParam;
};

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    loading,
    isConfigured,
    error,
    clearError,
    signInAdminWithEmail,
    signOut,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirectTarget = getSafeAdminRedirect(searchParams.get("redirect"));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    clearError();

    if (!email.trim() || !password) {
      setLocalError("Please enter your admin email and password.");
      return;
    }

    setSubmitting(true);
    try {
      await signInAdminWithEmail({ email, password });
      router.replace(redirectTarget);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Unable to sign in as owner.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = localError || error;

  return (
    <div className="flex min-h-screen flex-col justify-between bg-surface px-4 py-8 sm:px-6">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary">
            <span className="material-symbols-outlined text-2xl">
              bakery_dining
            </span>
          </span>
          <span>
            <span className="block font-headline text-xl font-bold text-on-surface">
              Hasi&apos;s Home Made
            </span>
            <span className="text-xs font-bold text-tertiary">
              Kitchen Admin Portal
            </span>
          </span>
        </Link>
      </header>

      <main className="mx-auto my-8 w-full max-w-md">
        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <span className="inline-block rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary">
              Owner Authentication
            </span>
            <h1 className="mt-3 font-headline text-3xl font-bold text-on-surface">
              Kitchen Admin Sign In
            </h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              Sign in with your owner email and password to manage orders,
              inventory, and finances.
            </p>
          </div>

          {!isConfigured && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-outline-variant bg-surface-variant/60 px-4 py-3 text-xs text-on-surface"
            >
              Firebase client environment variables are not configured yet.
            </div>
          )}

          {activeError && (
            <div
              role="alert"
              className="mb-4 rounded-lg bg-error-container px-4 py-3 text-sm font-medium text-error"
            >
              {activeError}
            </div>
          )}

          {!loading && user?.role === "OWNER" ? (
            <div className="flex flex-col gap-3">
              <p className="rounded-lg border border-outline-variant/60 bg-surface p-4 text-sm text-on-surface-variant">
                Signed in as <span className="font-bold">{user.email}</span>.
              </p>
              <button
                type="button"
                onClick={() => router.replace(redirectTarget)}
                className="flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-container"
              >
                Go to Admin Dashboard
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="flex h-11 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-low px-4 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container"
              >
                Sign Out &amp; Switch Account
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-bold text-on-surface">
              Admin Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@hasishomemade.com"
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-bold text-on-surface">
              Password
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="mt-2 flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Signing In..." : "Sign In to Admin"}
            </button>
          </form>
          )}

          <div className="mt-6 flex flex-col gap-2 border-t border-outline-variant/50 pt-5 text-center text-sm text-on-surface-variant">
            <p>
              Need an owner account?{" "}
              <Link
                href="/admin/register"
                className="font-bold text-primary hover:underline"
              >
                Register admin
              </Link>
            </p>
            <p className="text-xs">
              Customer ordering?{" "}
              <Link
                href="/login"
                className="font-bold text-secondary hover:underline"
              >
                Sign in with Phone OTP
              </Link>
            </p>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-md text-center text-xs text-on-surface-variant">
        Hasi&apos;s Home Made &bull; Owner Access Only
      </footer>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface p-6 text-sm text-on-surface-variant">
          Loading admin sign-in...
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
