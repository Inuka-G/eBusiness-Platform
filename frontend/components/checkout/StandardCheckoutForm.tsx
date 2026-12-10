"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { ConfirmationResult, RecaptchaVerifier } from "firebase/auth";
import { useCart } from "@/components/cart/CartProvider";
import { useAuth } from "@/hooks/useAuth";
import { validateCoupon } from "@/lib/api/coupons";
import { createStandardOrder } from "@/lib/api/orders";
import { createInvisibleRecaptchaVerifier } from "@/lib/auth/firebase";
import { formatLKR } from "@/lib/utils/currency";
import type { CouponValidationResult } from "@/types/coupon";
import type {
  CreateStandardOrderResponse,
  StandardDeliveryArea,
  StandardDeliveryMethod,
  StandardPaymentMethod,
} from "@/types/order";

const DELIVERY_AREAS: { name: StandardDeliveryArea; fee: number }[] = [
  { name: "Dalugama", fee: 250 },
  { name: "Kelaniya", fee: 250 },
  { name: "Kiribathgoda", fee: 300 },
  { name: "Makola", fee: 350 },
  { name: "Kadawatha", fee: 400 },
];

const DELIVERY_METHODS: {
  value: StandardDeliveryMethod;
  label: string;
  description: string;
}[] = [
  {
    value: "PICKME_FLASH",
    label: "PickMe Flash",
    description: "The owner will arrange collection with the delivery partner.",
  },
  {
    value: "OWNER_DELIVERY",
    label: "Owner delivery",
    description: "Available for nearby deliveries, subject to confirmation.",
  },
];

const PAYMENT_METHODS: {
  value: StandardPaymentMethod;
  label: string;
  description: string;
}[] = [
  {
    value: "ONLINE",
    label: "Online card or LankaQR",
    description: "Pay securely through PayHere after the owner confirms availability.",
  },
  {
    value: "BANK_TRANSFER",
    label: "Bank transfer",
    description: "The owner will share transfer details after reviewing the order.",
  },
  {
    value: "CASH",
    label: "Cash on delivery",
    description: "Pay in cash when your order is delivered.",
  },
];

const normalizePhoneNumber = (raw: string): string => {
  const compact = raw.trim().replace(/[\s()-]/g, "");
  if (compact.startsWith("0") && compact.length === 10) {
    return `+94${compact.slice(1)}`;
  }
  return compact;
};

const getLocalDate = (): string => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

export default function StandardCheckoutForm() {
  const router = useRouter();
  const { items, subtotal, clearCart } = useCart();
  const {
    user,
    firebaseUser,
    isConfigured,
    sendCustomerOtp,
    verifyCustomerOtp,
  } = useAuth();

  const [name, setName] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [deliveryArea, setDeliveryArea] = useState<StandardDeliveryArea>("Dalugama");
  const [deliveryMethod, setDeliveryMethod] =
    useState<StandardDeliveryMethod>("PICKME_FLASH");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<StandardPaymentMethod>("ONLINE");
  const [otpCode, setOtpCode] = useState("");
  const [otpSentTo, setOtpSentTo] = useState("");
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const [submittingOtp, setSubmittingOtp] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] =
    useState<CouponValidationResult | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] =
    useState<CreateStandardOrderResponse | null>(null);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const normalizedPhone = normalizePhoneNumber(phoneInput);
  const selectedArea = DELIVERY_AREAS.find((area) => area.name === deliveryArea)!;
  const deliveryFee = deliveryMethod === "PICKUP" ? 0 : selectedArea.fee;
  const subtotalCents = Math.round(subtotal * 100);
  const discountCents = appliedCoupon
    ? Math.min(
        subtotalCents,
        Math.round((subtotalCents * appliedCoupon.coupon.discountPercentage) / 100),
      )
    : 0;
  const discountAmount = discountCents / 100;
  const total =
    Math.max(0, subtotalCents - discountCents + Math.round(deliveryFee * 100)) /
    100;
  const canPlaceOrder =
    items.length > 0 && verifiedPhone.length > 0 && verifiedPhone === normalizedPhone;

  const groupedItems = useMemo(
    () => items.map((item) => ({ ...item, lineTotal: item.unitPrice * item.quantity })),
    [items],
  );

  useEffect(() => {
    if (user && firebaseUser?.phoneNumber) {
      setName((current) => current || user.name || "");
      setPhoneInput((current) => current || user.phone || firebaseUser.phoneNumber || "");
      const currentPhone = normalizePhoneNumber(phoneInput || user.phone || "");
      if (currentPhone && currentPhone === normalizePhoneNumber(firebaseUser.phoneNumber)) {
        setVerifiedPhone(currentPhone);
      }
    }
  }, [firebaseUser?.phoneNumber, phoneInput, user]);

  useEffect(
    () => () => {
      try {
        recaptchaRef.current?.clear();
      } catch {
        // The verifier may not have rendered yet.
      }
      recaptchaContainerRef.current?.replaceChildren();
    },
    [],
  );

  const clearRecaptcha = () => {
    try {
      recaptchaRef.current?.clear();
    } catch {
      // Ignore cleanup errors if reCAPTCHA has not rendered.
    }
    recaptchaRef.current = null;
    recaptchaContainerRef.current?.replaceChildren();
  };

  const handleSendOtp = async () => {
    setError(null);
    if (!isConfigured) {
      setError("Phone verification is not configured yet. Please try again later.");
      return;
    }
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      setError("Enter a valid mobile number, such as 077 123 4567.");
      return;
    }
    if (!recaptchaContainerRef.current) {
      setError("Verification is not ready. Please refresh and try again.");
      return;
    }

    setSubmittingOtp(true);
    try {
      clearRecaptcha();
      const mount = document.createElement("div");
      recaptchaContainerRef.current.replaceChildren(mount);
      const verifier = createInvisibleRecaptchaVerifier(mount);
      recaptchaRef.current = verifier;
      confirmationRef.current = await sendCustomerOtp(normalizedPhone, verifier);
      setOtpSentTo(normalizedPhone);
      setOtpCode("");
    } catch (err) {
      clearRecaptcha();
      setError(err instanceof Error ? err.message : "Could not send the OTP code.");
    } finally {
      setSubmittingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    if (!confirmationRef.current || otpSentTo !== normalizedPhone) {
      setError("Request a new OTP for this mobile number.");
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError("Enter the 6-digit code sent to your mobile.");
      return;
    }

    setSubmittingOtp(true);
    try {
      await verifyCustomerOtp(confirmationRef.current, otpCode, {
        name: name.trim(),
        address: deliveryAddress.trim(),
      });
      setVerifiedPhone(normalizedPhone);
      clearRecaptcha();
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setSubmittingOtp(false);
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponCodeInput.trim().toUpperCase();
    setCouponError(null);
    if (!code) {
      setCouponError("Enter a coupon code.");
      return;
    }

    setApplyingCoupon(true);
    try {
      const result = await validateCoupon(code, subtotal);
      setAppliedCoupon(result);
      setCouponCodeInput(result.coupon.code);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(
        err instanceof Error ? err.message : "Could not apply this coupon code.",
      );
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCodeInput("");
    setCouponError(null);
  };

  const handleSubmitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!canPlaceOrder) {
      setError("Verify your mobile number before placing the order.");
      return;
    }
    if (!items.length) {
      setError("Your cart is empty. Add a product before checkout.");
      return;
    }

    setSubmittingOrder(true);
    try {
      const order = await createStandardOrder({
        items: items.map(({ productId, quantity }) => ({ productId, quantity })),
        deliveryArea,
        deliveryAddress: deliveryAddress.trim(),
        deliveryPhone: normalizedPhone,
        deliveryDate,
        deliveryMethod,
        deliveryNotes: deliveryNotes.trim() || undefined,
        paymentMethod,
        couponCode: appliedCoupon?.coupon.code,
      });
      setSuccess(order);
      clearCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit your order.");
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (success) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center shadow-sm sm:p-12">
        <span className="material-symbols-outlined text-5xl text-secondary">
          check_circle
        </span>
        <p className="mt-4 text-sm font-bold uppercase tracking-[0.14em] text-secondary">
          Order submitted
        </p>
        <h1 className="mt-2 font-headline text-4xl font-bold text-on-surface">
          Thank you, {name.trim()}!
        </h1>
        <p className="mt-3 text-on-surface-variant">
          Your order is now pending review. Hasi will confirm kitchen availability
          and your requested delivery date before payment is collected.
        </p>
          <div className="mt-7 rounded-xl bg-surface-container-low p-5 text-left">
            <p className="text-sm text-on-surface-variant">Order number</p>
            <p className="mt-1 font-admin-mono text-xl font-bold text-on-surface">
              {success.orderNumber}
            </p>
            <div className="mt-4 space-y-2 border-t border-outline-variant/50 pt-4 text-sm">
              <div className="flex justify-between text-on-surface-variant">
                <span>Subtotal</span>
                <span>{formatLKR(success.subtotal)}</span>
              </div>
              {(success.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between font-medium text-secondary">
                  <span>
                    Coupon{success.couponCode ? ` (${success.couponCode}` : ""}
                    {success.discountPercentage ? ` · ${success.discountPercentage}%` : ""}
                    {success.couponCode ? ")" : ""}
                  </span>
                  <span>-{formatLKR(success.discountAmount ?? 0)}</span>
                </div>
              )}
              <div className="flex justify-between text-on-surface-variant">
                <span>Delivery fee</span>
                <span>{success.deliveryFee === 0 ? "Free" : formatLKR(success.deliveryFee)}</span>
              </div>
              <div className="flex justify-between border-t border-outline-variant/50 pt-2 text-base font-bold text-on-surface">
                <span>Order total</span>
                <span>{formatLKR(success.totalAmount)}</span>
              </div>
            </div>
            <p className="mt-3 text-xs text-on-surface-variant">
              Payment preference: {PAYMENT_METHODS.find((method) => method.value === success.paymentMethod)?.label}
            </p>
          </div>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            href="/orders"
            className="rounded-lg bg-primary px-6 py-3 text-sm font-bold text-white transition hover:bg-primary-container"
          >
            Track my order
          </Link>
          <button
            type="button"
            onClick={() => router.push("/products")}
            className="rounded-lg border border-outline-variant px-6 py-3 text-sm font-bold text-on-surface transition hover:bg-surface-container"
          >
            Continue browsing
          </button>
        </div>
      </section>
    );
  }

  if (!items.length) {
    return (
      <section className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center">
        <h1 className="font-headline text-3xl font-bold text-on-surface">
          Your cart is empty
        </h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          Add a few treats before continuing to checkout.
        </p>
        <Link
          href="/products"
          className="mt-5 inline-flex rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white"
        >
          Browse products
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Link
          href="/cart"
          className="inline-flex items-center gap-2 text-sm font-bold text-on-surface-variant hover:text-primary"
        >
          <span className="material-symbols-outlined text-lg">arrow_back</span>
          Back to Cart
        </Link>
        <h1 className="font-headline text-4xl font-bold text-on-surface">Checkout</h1>
        <p className="text-sm text-on-surface-variant">
          Complete your delivery details and verify your mobile number. Your
          order stays pending until Hasi confirms availability.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-error/30 bg-error-container/60 px-4 py-3 text-sm font-medium text-error"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmitOrder} className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-7">
          <section className="space-y-5 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm sm:p-7">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
                Step 1
              </p>
              <h2 className="mt-1 font-headline text-2xl font-bold text-on-surface">
                Delivery details
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-bold text-on-surface">
                Customer name
                <input
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  placeholder="Your full name"
                />
              </label>
              <label className="space-y-1.5 text-sm font-bold text-on-surface">
                Mobile number
                <input
                  required
                  type="tel"
                  autoComplete="tel"
                  value={phoneInput}
                  onChange={(event) => {
                    setPhoneInput(event.target.value);
                    setVerifiedPhone("");
                    setOtpSentTo("");
                    confirmationRef.current = null;
                    setOtpCode("");
                  }}
                  className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  placeholder="077 123 4567"
                />
                <span className="block text-xs font-normal text-on-surface-variant">
                  We use this number for order updates.
                </span>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-bold text-on-surface">
                Delivery area
                <select
                  value={deliveryArea}
                  onChange={(event) => setDeliveryArea(event.target.value as StandardDeliveryArea)}
                  className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                >
                  {DELIVERY_AREAS.map((area) => (
                    <option key={area.name} value={area.name}>
                      {area.name} ({formatLKR(area.fee)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-bold text-on-surface">
                Preferred delivery date
                <input
                  required
                  type="date"
                  min={getLocalDate()}
                  value={deliveryDate}
                  onChange={(event) => setDeliveryDate(event.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-bold text-on-surface">Delivery method</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {DELIVERY_METHODS.map((method) => (
                  <label
                    key={method.value}
                    className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${deliveryMethod === method.value ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-outline-variant/60 hover:bg-surface-container-low"}`}
                  >
                    <input
                      type="radio"
                      name="deliveryMethod"
                      value={method.value}
                      checked={deliveryMethod === method.value}
                      onChange={() => setDeliveryMethod(method.value)}
                      className="mt-1 accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-bold text-on-surface">{method.label}</span>
                      <span className="mt-1 block text-xs font-normal leading-5 text-on-surface-variant">{method.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block space-y-1.5 text-sm font-bold text-on-surface">
              Delivery address
              <textarea
                required
                autoComplete="street-address"
                value={deliveryAddress}
                onChange={(event) => setDeliveryAddress(event.target.value)}
                rows={3}
                className="w-full resize-y rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                placeholder="House number, street and nearby landmark"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-bold text-on-surface">
              Additional instructions <span className="font-normal text-on-surface-variant">(optional)</span>
              <textarea
                value={deliveryNotes}
                onChange={(event) => setDeliveryNotes(event.target.value)}
                rows={2}
                maxLength={500}
                className="w-full resize-y rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                placeholder="Helpful directions or order notes"
              />
            </label>
          </section>

          <section className="space-y-4 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm sm:p-7">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Step 2</p>
              <h2 className="mt-1 font-headline text-2xl font-bold text-on-surface">
                Mobile OTP verification
              </h2>
              <p className="mt-1 text-sm leading-6 text-on-surface-variant">
                No customer account is needed. Verify your mobile to place this order.
              </p>
            </div>

            {verifiedPhone === normalizedPhone && verifiedPhone ? (
              <div className="flex items-center gap-3 rounded-xl bg-secondary-container/50 p-4 text-sm font-bold text-secondary">
                <span className="material-symbols-outlined">verified</span>
                Verified: {verifiedPhone}
              </div>
            ) : (
              <div className="space-y-3">
                {otpSentTo === normalizedPhone ? (
                  <>
                    <p className="text-sm text-on-surface-variant">
                      Enter the 6-digit code sent to <span className="font-bold text-on-surface">{otpSentTo}</span>.
                    </p>
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <input
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otpCode}
                        onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-admin-mono tracking-[0.3em] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 sm:max-w-xs"
                        placeholder="000000"
                      />
                      <button
                        type="button"
                        onClick={() => void handleVerifyOtp()}
                        disabled={submittingOtp || otpCode.length !== 6}
                        className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {submittingOtp ? "Verifying..." : "Verify code"}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSendOtp()}
                      disabled={submittingOtp}
                      className="text-sm font-bold text-primary underline-offset-4 hover:underline disabled:opacity-50"
                    >
                      Resend OTP
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSendOtp()}
                    disabled={submittingOtp || !normalizedPhone}
                    className="rounded-lg border border-primary px-5 py-2.5 text-sm font-bold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submittingOtp ? "Sending code..." : "Send OTP"}
                  </button>
                )}
              </div>
            )}
            <div ref={recaptchaContainerRef} aria-hidden="true" />
          </section>

          <section className="space-y-4 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm sm:p-7">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Step 3</p>
              <h2 className="mt-1 font-headline text-2xl font-bold text-on-surface">
                Payment preference
              </h2>
              <p className="mt-1 text-sm leading-6 text-on-surface-variant">
                Payment is handled after the owner reviews and confirms your order.
              </p>
            </div>
            <div className="grid gap-3">
              {PAYMENT_METHODS.map((method) => (
                <label
                  key={method.value}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${paymentMethod === method.value ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-outline-variant/60 hover:bg-surface-container-low"}`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={method.value}
                    checked={paymentMethod === method.value}
                    onChange={() => setPaymentMethod(method.value)}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-bold text-on-surface">{method.label}</span>
                    <span className="mt-1 block text-xs leading-5 text-on-surface-variant">{method.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </section>
        </div>

        <aside className="h-fit space-y-5 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm sm:p-7 lg:sticky lg:top-6 lg:col-span-5">
          <h2 className="font-headline text-2xl font-bold text-on-surface">Order summary</h2>
          <ul className="space-y-4">
            {groupedItems.map((item) => (
              <li key={item.productId} className="flex justify-between gap-4 text-sm">
                <span className="text-on-surface-variant">
                  <span className="font-bold text-on-surface">{item.quantity} ×</span> {item.name}
                </span>
                <span className="shrink-0 font-bold text-on-surface">{formatLKR(item.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-2.5 border-t border-outline-variant/50 pt-4">
            <label
              htmlFor="checkout-coupon-code"
              className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
            >
              Coupon code
            </label>
            {appliedCoupon ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-secondary/30 bg-secondary-container/40 px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-admin-mono font-bold text-secondary">
                    {appliedCoupon.coupon.code} · {appliedCoupon.coupon.discountPercentage}% off
                  </p>
                  <p className="truncate text-xs text-on-surface-variant">
                    {appliedCoupon.coupon.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="shrink-0 rounded-md px-2 py-1 text-xs font-bold text-error hover:bg-error-container/40"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  id="checkout-coupon-code"
                  type="text"
                  maxLength={32}
                  value={couponCodeInput}
                  onChange={(event) => {
                    setCouponCodeInput(event.target.value.toUpperCase());
                    if (couponError) setCouponError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void handleApplyCoupon();
                    }
                  }}
                  placeholder="Enter coupon code"
                  className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-white px-3 py-2 font-admin-mono text-sm uppercase outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
                <button
                  type="button"
                  onClick={() => void handleApplyCoupon()}
                  disabled={applyingCoupon || !couponCodeInput.trim()}
                  className="shrink-0 rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {applyingCoupon ? "Applying..." : "Apply"}
                </button>
              </div>
            )}
            {couponError && (
              <p role="alert" className="text-xs font-medium text-error">
                {couponError}
              </p>
            )}
          </div>
          <div className="space-y-3 border-t border-outline-variant/50 pt-4 text-sm">
            <div className="flex justify-between text-on-surface-variant">
              <span>Subtotal</span><span>{formatLKR(subtotal)}</span>
            </div>
            {appliedCoupon && discountAmount > 0 && (
              <div className="flex justify-between font-medium text-secondary">
                <span>
                  Coupon ({appliedCoupon.coupon.code} · {appliedCoupon.coupon.discountPercentage}%)
                </span>
                <span>-{formatLKR(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-on-surface-variant">
              <span>Delivery ({deliveryArea})</span>
              <span>{deliveryMethod === "PICKUP" ? "Free" : formatLKR(deliveryFee)}</span>
            </div>
            <div className="flex justify-between border-t border-outline-variant/50 pt-3 text-base font-bold text-on-surface">
              <span>Total</span><span>{formatLKR(total)}</span>
            </div>
          </div>
          <button
            type="submit"
            disabled={!canPlaceOrder || submittingOrder}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3.5 text-sm font-bold text-white transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submittingOrder ? "Submitting order..." : `Place Order · ${formatLKR(total)}`}
            {!submittingOrder && <span className="material-symbols-outlined text-lg">arrow_forward</span>}
          </button>
          <div className="flex gap-2 rounded-xl bg-secondary-container/35 p-3 text-xs leading-5 text-on-surface-variant">
            <span className="material-symbols-outlined shrink-0 text-secondary">info</span>
            Your order will enter Pending Review. Payment is not collected until availability is confirmed.
          </div>
        </aside>
      </form>
    </div>
  );
}
