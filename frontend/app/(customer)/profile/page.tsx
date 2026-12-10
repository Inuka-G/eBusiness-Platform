"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";

export default function CustomerProfilePage() {
  const { user, loading, updateProfile } = useAuth();
  const [email, setEmail] = useState(user?.email ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { if (user) setEmail(user.email ?? ""); }, [user]);

  if (loading) {
    return <p className="py-12 text-center">Loading your profile...</p>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border p-8">
        <h1 className="text-2xl font-bold">Sign in required</h1>
        <p className="mt-2">Please sign in with your mobile number to update your profile.</p>
        <Link href="/login" className="mt-5 inline-block rounded-lg bg-primary px-5 py-3 font-bold text-white">
          Sign in
        </Link>
      </div>
    );
  }

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    try {
      await updateProfile({ email: email.trim() || null });
      setMessage("Your email address has been saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your email.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm sm:p-8">
        <Link href="/" className="text-sm font-bold text-primary hover:underline">
          ← Back to storefront
        </Link>

        <h1 className="mt-5 text-3xl font-bold">My Profile</h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          Manage your contact details and email notifications.
        </p>

        <div className="mt-6 space-y-4">
          <div>
            <label className="text-sm font-bold">Customer name</label>
            <p className="mt-1 rounded-lg border bg-surface-container-low p-3">
              {user.name}
            </p>
          </div>

          <div>
            <label className="text-sm font-bold">Registered mobile number</label>
            <p className="mt-1 rounded-lg border bg-surface-container-low p-3">
              {user.phone || "Not available"}
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-7 space-y-4">
          <div>
            <label htmlFor="customer-email" className="text-sm font-bold">
              Email address
            </label>
            <input
              id="customer-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="mt-2 w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 outline-none focus:border-primary"
            />
            <p className="mt-2 text-xs text-on-surface-variant">
              We will use this address to send your order confirmations,
              quotations and delivery updates.
            </p>
          </div>

          {message && (
            <p role="status" className="rounded-lg bg-green-100 p-3 text-sm text-green-800">
              {message}
            </p>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || !email.trim()}
            className="w-full rounded-lg bg-primary px-5 py-3 font-bold text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save email address"}
          </button>
        </form>
      </div>
    </div>
  );
}

