"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/useAuth";

export default function AdminRegisterPage() {
  const router = useRouter();
  const {
    user,
    loading,
    isConfigured,
    error,
    clearError,
    registerAdminWithEmail,
    signOut,
  } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    clearError();

    if (!name.trim()) {
      setLocalError("Please enter the owner's full name.");
      return;
    }

    if (password.length < 6) {
      setLocalError("Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await registerAdminWithEmail({
        name,
        email,
        password,
        phone,
        inviteCode,
      });
      router.replace("/admin");
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Could not register admin account.",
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
              Owner Registration
            </span>
            <h1 className="mt-3 font-headline text-3xl font-bold text-on-surface">
              Create Admin Account
            </h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              Register an email and password account for the kitchen dashboard.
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
                Already signed in as{" "}
                <span className="font-bold">{user.email}</span>.
              </p>
              <button
                type="button"
                onClick={() => router.replace("/admin")}
                className="flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-container"
              >
                Go to Admin Dashboard
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="flex h-11 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-low px-4 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container"
              >
                Sign Out &amp; Register Another
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
              Full Name
              <input
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Hasini Perera"
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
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

            <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
              Contact Phone (Optional)
              <input
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+94 77 123 4567"
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
              Owner Invite Code (If an owner already exists)
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Optional for first owner"
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
                Password
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
                Confirm Password
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="mt-2 flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Creating Admin..." : "Create Admin Account"}
            </button>
          </form>
          )}

          <div className="mt-6 flex flex-col gap-2 border-t border-outline-variant/50 pt-5 text-center text-sm text-on-surface-variant">
            <p>
              Already have an owner account?{" "}
              <Link
                href="/admin/login"
                className="font-bold text-primary hover:underline"
              >
                Sign in to Admin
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
        Hasi&apos;s Home Made &bull; Owner Registration
      </footer>
    </div>
  );
}
