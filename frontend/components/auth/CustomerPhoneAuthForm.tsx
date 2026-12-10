"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ConfirmationResult, RecaptchaVerifier } from "firebase/auth";
import { useAuth } from "@/hooks/useAuth";
import { createInvisibleRecaptchaVerifier } from "@/lib/auth/firebase";
import type { AuthUser } from "@/types/auth";

const getSafeRedirect = (redirectParam: string | null): string | null => {
  if (!redirectParam || !redirectParam.startsWith("/")) return null;
  if (redirectParam.startsWith("//")) return null;
  return redirectParam;
};

const normalizePhoneNumber = (raw: string): string => {
  const compact = raw.trim().replace(/[\s()-]/g, "");
  if (compact.startsWith("0") && compact.length === 10) {
    return `+94${compact.slice(1)}`;
  }
  return compact;
};

const isValidE164 = (phone: string): boolean => /^\+[1-9]\d{7,14}$/.test(phone);

interface CustomerPhoneAuthFormProps {
  mode: "login" | "register";
}

export default function CustomerPhoneAuthForm({
  mode,
}: CustomerPhoneAuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    loading,
    isConfigured,
    error,
    clearError,
    sendCustomerOtp,
    verifyCustomerOtp,
    signOut,
  } = useAuth();

  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [normalizedPhone, setNormalizedPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const redirectTarget = getSafeRedirect(searchParams.get("redirect"));

  const navigateAfterAuth = (authenticatedUser: AuthUser) => {
    if (authenticatedUser.role === "OWNER") {
      router.replace(redirectTarget ?? "/admin");
      return;
    }
    router.replace(
      redirectTarget && !redirectTarget.startsWith("/admin")
        ? redirectTarget
        : "/",
    );
  };

  useEffect(() => {
    const container = recaptchaContainerRef.current;
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // Ignore cleanup errors on unmount
        }
        recaptchaRef.current = null;
      }
      container?.replaceChildren();
    };
  }, []);

  const resetRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore cleanup errors if the widget was not rendered yet
      }
      recaptchaRef.current = null;
    }
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.replaceChildren();
    }
  };

  const handleSendOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    clearError();

    if (mode === "register" && !name.trim()) {
      setLocalError("Please enter your full name.");
      return;
    }

    const formatted = normalizePhoneNumber(phoneInput);
    if (!isValidE164(formatted)) {
      setLocalError(
        "Enter a valid mobile number (e.g. 077 123 4567 or +94 77 123 4567).",
      );
      return;
    }

    if (!recaptchaContainerRef.current) {
      setLocalError("Verification widget is not ready. Please reload.");
      return;
    }

    setSubmitting(true);
    try {
      resetRecaptcha();
      // Mount into a fresh child element so Google reCAPTCHA never sees an already-rendered node
      const verifierMount = document.createElement("div");
      recaptchaContainerRef.current.replaceChildren(verifierMount);
      const verifier = createInvisibleRecaptchaVerifier(verifierMount);
      recaptchaRef.current = verifier;

      const confirmation = await sendCustomerOtp(formatted, verifier);
      confirmationRef.current = confirmation;
      setNormalizedPhone(formatted);
      setStep("otp");
    } catch (err) {
      resetRecaptcha();
      setLocalError(
        err instanceof Error ? err.message : "Could not send OTP code.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    clearError();

    if (!confirmationRef.current) {
      setLocalError("Please request a new OTP code.");
      setStep("phone");
      return;
    }

    if (otpCode.trim().length < 6) {
      setLocalError("Please enter the 6-digit OTP code sent to your phone.");
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await verifyCustomerOtp(
        confirmationRef.current,
        otpCode,
        {
          name: name.trim() || undefined,
          address: address.trim() || undefined,
        },
      );
      navigateAfterAuth(signedInUser);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "OTP verification failed.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePhone = () => {
    resetRecaptcha();
    confirmationRef.current = null;
    setOtpCode("");
    setLocalError(null);
    clearError();
    setStep("phone");
  };

  const activeError = localError || error;
  const isRegister = mode === "register";

  if (!loading && user) {
    return (
      <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm sm:p-8">
        <span className="inline-block rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-secondary">
          Signed In
        </span>
        <h1 className="mt-3 font-headline text-3xl font-bold text-on-surface">
          Welcome, {user.name}
        </h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          You are currently signed in with{" "}
          <span className="font-bold">{user.phone || user.email}</span> (
          {user.role}).
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => navigateAfterAuth(user)}
            className="flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-container"
          >
            {user.role === "OWNER"
              ? "Continue to Admin Dashboard"
              : "Continue to Storefront"}
          </button>

                    {user.role === "CUSTOMER" && (
            <Link
              href="/profile"
              className="flex h-11 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-low px-4 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container"
            >
              Update Email & Profile
            </Link>
          )}
<button
            type="button"
            onClick={() => void signOut()}
            className="flex h-11 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-low px-4 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container"
          >
            Sign Out &amp; Use Another Number
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm sm:p-8">
      <div className="mb-6">
        <span className="inline-block rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-secondary">
          Customer Phone Sign-In
        </span>
        <h1 className="mt-3 font-headline text-3xl font-bold text-on-surface">
          {isRegister ? "Join Hasi's Home Made" : "Sign In with Phone"}
        </h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          {step === "phone"
            ? "We will send a one-time SMS verification code to your mobile number."
            : `Enter the 6-digit code sent to ${normalizedPhone}.`}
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

      {step === "phone" ? (
        <form onSubmit={handleSendOtp} className="flex flex-col gap-4">
          {isRegister && (
            <label className="flex flex-col gap-1.5 text-sm font-bold text-on-surface">
              Full Name
              <input
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>
          )}

          <label className="flex flex-col gap-1.5 text-sm font-bold text-on-surface">
            Mobile Number
            <input
              type="tel"
              autoComplete="tel"
              required
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+94 77 123 4567"
              className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
            />
            <span className="text-xs font-normal text-on-surface-variant">
              Sri Lankan numbers starting with 0 (e.g. 0771234567) are
              formatted to +94 automatically.
            </span>
          </label>

          {isRegister && (
            <label className="flex flex-col gap-1.5 text-sm font-bold text-on-surface">
              Delivery Address (Optional)
              <input
                type="text"
                autoComplete="street-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, city"
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>
          )}

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="mt-2 flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Sending OTP..." : "Send OTP Code"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-bold text-on-surface">
            6-Digit OTP Code
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-center font-mono text-lg tracking-widest text-on-surface outline-none transition-colors focus:border-primary"
            />
          </label>

          {!isRegister && (
            <label className="flex flex-col gap-1.5 text-sm font-bold text-on-surface">
              Your Name (Optional for new customers)
              <input
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-2.5 text-sm font-normal text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Verifying..." : "Verify & Continue"}
          </button>

          <button
            type="button"
            onClick={handleChangePhone}
            disabled={submitting}
            className="text-sm font-bold text-on-surface-variant hover:text-primary"
          >
            Change phone number or resend code
          </button>
        </form>
      )}

      <div ref={recaptchaContainerRef} />

      <div className="mt-6 flex flex-col gap-2 border-t border-outline-variant/50 pt-5 text-center text-sm text-on-surface-variant">
        {isRegister ? (
          <p>
            Already registered?{" "}
            <Link href="/login" className="font-bold text-primary hover:underline">
              Sign in with phone
            </Link>
          </p>
        ) : (
          <p>
            First time ordering?{" "}
            <Link
              href="/register"
              className="font-bold text-primary hover:underline"
            >
              Sign up with phone
            </Link>
          </p>
        )}
        <p className="text-xs">
          Kitchen owner?{" "}
          <Link
            href="/admin/login"
            className="font-bold text-tertiary hover:underline"
          >
            Go to Admin Login
          </Link>
        </p>
      </div>
    </div>
  );
}


