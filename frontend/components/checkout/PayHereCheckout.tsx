"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  applyCouponToOrder,
  removeCouponFromOrder,
} from "@/lib/api/coupons";
import {
  confirmClientPayment,
  createDemoCheckoutOrder,
  createPaymentSession,
  getPaymentStatus,
  listCustomerPaymentOrders,
} from "@/lib/api/payments";
import { formatLKR } from "@/lib/utils/currency";
import type {
  CustomerCheckoutOrderSummary,
  OrderPaymentStatusResponse,
  PaymentStatus,
} from "@/types/payment";

type SdkStatus = "loading" | "ready" | "error";

type CheckoutUiState =
  | "idle"
  | "creating_session"
  | "popup_open"
  | "verifying"
  | "paid"
  | "cancelled"
  | "failed";

interface PayHereCheckoutProps {
  orderId?: string;
  initialReturnHint?: "returned" | "cancelled" | null;
}

const PAYHERE_SDK_URL = "https://www.payhere.lk/lib/payhere.js";
const POLL_INTERVAL_MS = 2000;
const DIRECT_CONFIRM_MAX_WAIT_MS = 2000;
const MAX_VERIFY_POLLS = 15;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const splitFullName = (fullName: string): { firstName: string; lastName: string } => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
};

const formatOrderStatusLabel = (status: string): string =>
  status
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");

const getPaymentStatusBadgeClass = (status: PaymentStatus): string => {
  switch (status) {
    case "PAID":
      return "bg-secondary-container text-secondary";
    case "PARTIAL":
      return "bg-teal-100 text-teal-800";
    case "FAILED":
      return "bg-error-container text-error";
    case "CANCELLED":
      return "bg-surface-container-highest text-on-surface-variant";
    default:
      return "bg-surface-variant text-primary";
  }
};

export default function PayHereCheckout({
  orderId,
  initialReturnHint = null,
}: PayHereCheckoutProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [sdkStatus, setSdkStatus] = useState<SdkStatus>("loading");
  const [sdkRetryKey, setSdkRetryKey] = useState(0);

  const [ordersList, setOrdersList] = useState<CustomerCheckoutOrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(() => !orderId);
  const [creatingDemoOrder, setCreatingDemoOrder] = useState(false);

  const [orderData, setOrderData] = useState<OrderPaymentStatusResponse | null>(
    null,
  );
  const [orderLoading, setOrderLoading] = useState(() => Boolean(orderId));
  const [loadError, setLoadError] = useState<string | null>(null);

  const [uiState, setUiState] = useState<CheckoutUiState>("idle");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [advanceJustCompleted, setAdvanceJustCompleted] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Colombo");
  const [country, setCountry] = useState("Sri Lanka");

  const [couponInput, setCouponInput] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCouponInfo, setAppliedCouponInfo] = useState<{
    code: string;
    discountPercentage: number;
  } | null>(null);

  const hydratedOrderIdRef = useRef<string | null>(null);
  const isSubmittingRef = useRef(false);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const optimisticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (optimisticTimerRef.current) {
      clearTimeout(optimisticTimerRef.current);
      optimisticTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopPolling();
    };
  }, [stopPolling]);

  const hydrateCustomerForm = useCallback(
    (data: OrderPaymentStatusResponse) => {
      if (hydratedOrderIdRef.current === data.orderId) return;
      hydratedOrderIdRef.current = data.orderId;

      const parsedName = splitFullName(data.customer.name || user?.name || "");
      setFirstName(parsedName.firstName);
      setLastName(parsedName.lastName);
      setEmail(data.customer.email ?? user?.email ?? "");
      setPhone(
        data.deliveryPhone ?? data.customer.phone ?? user?.phone ?? "",
      );
      setAddress(
        data.deliveryAddress ?? data.customer.address ?? user?.address ?? "",
      );
    },
    [user],
  );

  const syncUiWithBackendStatus = useCallback(
    (
      data: OrderPaymentStatusResponse,
      preserveActivePopup = false,
      activePaymentId?: string,
    ) => {
      if (data.hasPaid || data.paymentStatus === "PAID") {
        stopPolling();
        setAdvanceJustCompleted(false);
        setUiState("paid");
        setStatusNotice(
          "Your payment has been verified and recorded. Thank you for ordering from Hasi's Home Made!",
        );
        setActionError(null);
        return true;
      }

      if (
        activePaymentId &&
        data.paymentStage === "ADVANCE_PAID" &&
        data.payments?.some(
          (p) => p.id === activePaymentId && p.status === "PARTIAL",
        )
      ) {
        stopPolling();
        setUiState("idle");
        setAdvanceJustCompleted(true);
        setStatusNotice(
          "Your 50% advance payment has been verified and your custom order is now confirmed!",
        );
        setActionError(null);
        return true;
      }

      if (preserveActivePopup) {
        return false;
      }

      if (data.paymentStatus === "FAILED") {
        stopPolling();
        setUiState("failed");
        setStatusNotice(null);
        setActionError(
          data.payment?.statusMessage ||
            "Your previous payment attempt failed. Please review your details and try again.",
        );
        return true;
      }

      if (data.paymentStatus === "CANCELLED") {
        stopPolling();
        setUiState("cancelled");
        setStatusNotice(
          "The previous checkout attempt was cancelled. You can retry whenever you are ready.",
        );
        return true;
      }

      return false;
    },
    [stopPolling],
  );

  const confirmDirectWithServer = useCallback(
    async (targetOrderId: string, paymentId?: string) => {
      stopPolling();
      setUiState("verifying");
      setActionError(null);
      setStatusNotice("Confirming your payment...");

      let settled = false;
      const expectsFullCompletion =
        orderData?.orderType !== "CUSTOM" ||
        orderData?.paymentStage === "ADVANCE_PAID";
      optimisticTimerRef.current = setTimeout(() => {
        if (settled || !isMountedRef.current || !expectsFullCompletion) return;
        setUiState("paid");
        setStatusNotice(
          "Your payment has been verified and recorded. Thank you for ordering from Hasi's Home Made!",
        );
        setOrderData((prev) =>
          prev
            ? {
                ...prev,
                paymentStatus: "PAID",
                hasPaid: true,
                orderStatus:
                  prev.orderStatus === "PENDING_REVIEW" ||
                  prev.orderStatus === "QUOTED"
                    ? "CONFIRMED"
                    : prev.orderStatus,
              }
            : prev,
        );
      }, DIRECT_CONFIRM_MAX_WAIT_MS);

      try {
        const confirmed = await confirmClientPayment({
          orderId: targetOrderId,
          paymentId,
        });
        settled = true;
        if (optimisticTimerRef.current) {
          clearTimeout(optimisticTimerRef.current);
          optimisticTimerRef.current = null;
        }
        if (!isMountedRef.current) return;
        setOrderData(confirmed);
        if (confirmed.paymentStage === "ADVANCE_PAID") {
          stopPolling();
          setUiState("idle");
          setAdvanceJustCompleted(true);
          setStatusNotice(
            "Your 50% advance payment has been verified and your custom order is now confirmed!",
          );
          setActionError(null);
        } else {
          syncUiWithBackendStatus(confirmed, false, paymentId);
        }
      } catch (err) {
        settled = true;
        if (optimisticTimerRef.current) {
          clearTimeout(optimisticTimerRef.current);
          optimisticTimerRef.current = null;
        }
        if (!isMountedRef.current) return;
        setUiState("failed");
        setStatusNotice(null);
        setActionError(
          err instanceof Error
            ? err.message
            : "Payment was completed in PayHere, but confirming the order failed. Please click 'Refresh Status'.",
        );
      }
    },
    [
      orderData?.orderType,
      orderData?.paymentStage,
      stopPolling,
      syncUiWithBackendStatus,
    ],
  );

  const startVerificationPolling = useCallback(
    (targetOrderId: string, paymentId?: string) => {
      stopPolling();
      let attempts = 0;

      pollTimerRef.current = setInterval(async () => {
        attempts += 1;
        try {
          const latest = await getPaymentStatus(targetOrderId);
          if (!isMountedRef.current) return;

          setOrderData(latest);
          const resolved = syncUiWithBackendStatus(latest, false, paymentId);
          if (resolved) {
            return;
          }

          if (attempts === 1 && latest.payment?.status === "PENDING") {
            try {
              const confirmed = await confirmClientPayment({
                orderId: targetOrderId,
                paymentId: paymentId ?? latest.payment.id,
              });
              if (!isMountedRef.current) return;
              setOrderData(confirmed);
              if (confirmed.paymentStage === "ADVANCE_PAID") {
                stopPolling();
                setUiState("idle");
                setAdvanceJustCompleted(true);
                setStatusNotice(
                  "Your 50% advance payment has been verified and your custom order is now confirmed!",
                );
                setActionError(null);
                return;
              }
              if (syncUiWithBackendStatus(confirmed, false, paymentId)) {
                return;
              }
            } catch {
              // Live mode disables direct confirm; continue waiting for webhook
            }
          }
        } catch {
          // Continue polling until timeout; user can also refresh manually
        }

        if (attempts >= MAX_VERIFY_POLLS && isMountedRef.current) {
          stopPolling();
          setStatusNotice(
            "Payment was submitted to PayHere and is still awaiting server confirmation. Click 'Refresh Payment Status' in a few seconds if it has not updated yet.",
          );
        }
      }, POLL_INTERVAL_MS);
    },
    [stopPolling, syncUiWithBackendStatus],
  );

  const refreshOrderStatus = useCallback(async () => {
    if (!orderId) return;
    setOrderLoading(true);
    setLoadError(null);
    try {
      const latest = await getPaymentStatus(orderId);
      if (!isMountedRef.current) return;
      setOrderData(latest);
      hydrateCustomerForm(latest);

      const resolved = syncUiWithBackendStatus(latest);
      if (!resolved && initialReturnHint === "returned") {
        if (!latest.notifyUrlConfigured && latest.payment?.status === "PENDING") {
          await confirmDirectWithServer(orderId, latest.payment.id);
        } else {
          setUiState("verifying");
          setStatusNotice(
            "Checking verified payment confirmation from PayHere...",
          );
          startVerificationPolling(orderId);
        }
      } else if (!resolved && initialReturnHint === "cancelled") {
        setUiState("cancelled");
        setStatusNotice(
          "Checkout was cancelled before payment completion.",
        );
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setLoadError(
        err instanceof Error
          ? err.message
          : "Unable to load order details for checkout.",
      );
    } finally {
      if (isMountedRef.current) {
        setOrderLoading(false);
      }
    }
  }, [
    confirmDirectWithServer,
    hydrateCustomerForm,
    initialReturnHint,
    orderId,
    startVerificationPolling,
    syncUiWithBackendStatus,
  ]);

  useEffect(() => {
    if (authLoading || !user) return;

    let active = true;

    if (orderId) {
      const loadOrderStatus = async () => {
        try {
          const latest = await getPaymentStatus(orderId);
          if (!active || !isMountedRef.current) return;
          setOrderData(latest);
          setLoadError(null);
          hydrateCustomerForm(latest);

          const resolved = syncUiWithBackendStatus(latest);
          if (!resolved && initialReturnHint === "returned") {
            if (!latest.notifyUrlConfigured && latest.payment?.status === "PENDING") {
              await confirmDirectWithServer(orderId, latest.payment.id);
            } else {
              setUiState("verifying");
              setStatusNotice(
                "Checking verified payment confirmation from PayHere...",
              );
              startVerificationPolling(orderId);
            }
          } else if (!resolved && initialReturnHint === "cancelled") {
            setUiState("cancelled");
            setStatusNotice(
              "Checkout was cancelled before payment completion.",
            );
          }
        } catch (err) {
          if (!active || !isMountedRef.current) return;
          setLoadError(
            err instanceof Error
              ? err.message
              : "Unable to load order details for checkout.",
          );
        } finally {
          if (active && isMountedRef.current) {
            setOrderLoading(false);
          }
        }
      };

      void loadOrderStatus();
      return () => {
        active = false;
      };
    }

    const loadCustomerOrders = async () => {
      try {
        const list = await listCustomerPaymentOrders();
        if (active) {
          setOrdersList(list);
          setLoadError(null);
        }
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load your orders.",
          );
        }
      } finally {
        if (active) {
          setOrdersLoading(false);
        }
      }
    };

    void loadCustomerOrders();
    return () => {
      active = false;
    };
  }, [
    authLoading,
    confirmDirectWithServer,
    hydrateCustomerForm,
    initialReturnHint,
    orderId,
    startVerificationPolling,
    syncUiWithBackendStatus,
    user,
  ]);

  const validateBillingForm = (): string | null => {
    if (!firstName.trim()) return "First name is required.";
    if (!lastName.trim()) return "Last name is required.";
    if (!email.trim() || !EMAIL_PATTERN.test(email.trim())) {
      return "A valid email address is required for your PayHere receipt.";
    }
    if (!phone.trim()) return "Phone number is required.";
    if (!address.trim()) return "Delivery / billing address is required.";
    if (!city.trim()) return "City is required.";
    if (!country.trim()) return "Country is required.";
    return null;
  };

  const handlePayNow = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!orderId || !orderData) return;
    if (isSubmittingRef.current || uiState === "paid") return;

    setActionError(null);
    setStatusNotice(null);

    if (orderData.hasPaid) {
      setUiState("paid");
      return;
    }

    const formValidationError = validateBillingForm();
    if (formValidationError) {
      setActionError(formValidationError);
      return;
    }

    if (sdkStatus !== "ready" || !window.payhere?.startPayment) {
      setActionError(
        "PayHere payment SDK is not ready yet. Please wait or click 'Retry Loading SDK'.",
      );
      return;
    }

    isSubmittingRef.current = true;
    setUiState("creating_session");

    try {
      const session = await createPaymentSession({
        orderId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        country: country.trim(),
      });

      if (!isMountedRef.current) return;

      const payhereSdk = window.payhere;
      if (!payhereSdk?.startPayment) {
        throw new Error("PayHere JavaScript SDK became unavailable.");
      }

      payhereSdk.onCompleted = (completedOrderId: string) => {
        if (!isMountedRef.current) return;
        isSubmittingRef.current = false;
        const targetOrderId = completedOrderId || orderId;
        if (!orderData.notifyUrlConfigured) {
          void confirmDirectWithServer(targetOrderId, session.paymentId);
          return;
        }
        setUiState("verifying");
        setActionError(null);
        setStatusNotice(
          `Payment submitted for order ${orderData.orderNumber}. Verifying confirmation with PayHere...`,
        );
        startVerificationPolling(targetOrderId, session.paymentId);
      };

      payhereSdk.onDismissed = () => {
        if (!isMountedRef.current) return;
        isSubmittingRef.current = false;
        void (async () => {
          try {
            const latest = await getPaymentStatus(orderId);
            if (!isMountedRef.current) return;
            setOrderData(latest);
            if (syncUiWithBackendStatus(latest)) {
              return;
            }
          } catch {
            // Fall through to cancelled UI notice
          }
          if (!isMountedRef.current) return;
          setUiState("cancelled");
          setStatusNotice(
            "PayHere checkout popup was closed before completing payment. No charge was confirmed.",
          );
        })();
      };

      payhereSdk.onError = (sdkError: string) => {
        if (!isMountedRef.current) return;
        isSubmittingRef.current = false;
        void (async () => {
          try {
            const latest = await getPaymentStatus(orderId);
            if (!isMountedRef.current) return;
            setOrderData(latest);
            if (syncUiWithBackendStatus(latest)) {
              return;
            }
          } catch {
            // Fall through to failed UI notice
          }
          if (!isMountedRef.current) return;
          setUiState("failed");
          setActionError(
            sdkError
              ? `PayHere error: ${sdkError}`
              : "Payment failed inside the PayHere checkout window. Please try again.",
          );
        })();
      };

      setUiState("popup_open");
      setStatusNotice(
        "Complete your card or online banking payment in the PayHere popup.",
      );
      payhereSdk.startPayment(session.paymentPayload);
    } catch (err) {
      isSubmittingRef.current = false;
      if (!isMountedRef.current) return;
      setUiState("failed");
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to start PayHere checkout. Please try again.",
      );
    }
  };

  const handleRetrySdkLoad = () => {
    setSdkStatus("loading");
    setActionError(null);
    setSdkRetryKey((prev) => prev + 1);
  };

  const handleCreateDemoOrder = async () => {
    if (creatingDemoOrder) return;
    setCreatingDemoOrder(true);
    setLoadError(null);
    try {
      const created = await createDemoCheckoutOrder();
      router.push(`/checkout/${created.orderId}`);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Unable to create sandbox demo order.",
      );
      setCreatingDemoOrder(false);
    }
  };

  const handleApplyOrderCoupon = async () => {
    if (!orderData || couponBusy) return;
    const code = couponInput.trim().toUpperCase();
    setCouponError(null);
    if (!code) {
      setCouponError("Enter a coupon code.");
      return;
    }

    setCouponBusy(true);
    try {
      const updated = await applyCouponToOrder(orderData.orderId, code);
      setOrderData((prev) =>
        prev
          ? {
              ...prev,
              discountAmount: updated.discountAmount,
              totalAmount: updated.totalAmount,
            }
          : prev,
      );
      setAppliedCouponInfo({
        code: updated.coupon.code,
        discountPercentage: updated.coupon.discountPercentage,
      });
      setCouponInput(updated.coupon.code);
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : "Could not apply coupon code.",
      );
    } finally {
      setCouponBusy(false);
    }
  };

  const handleRemoveOrderCoupon = async () => {
    if (!orderData || couponBusy) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      const updated = await removeCouponFromOrder(orderData.orderId);
      setOrderData((prev) =>
        prev
          ? {
              ...prev,
              discountAmount: updated.discountAmount,
              totalAmount: updated.totalAmount,
            }
          : prev,
      );
      setAppliedCouponInfo(null);
      setCouponInput("");
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : "Could not remove coupon.",
      );
    } finally {
      setCouponBusy(false);
    }
  };

  const isActionLocked = useMemo(
    () =>
      uiState === "creating_session" ||
      uiState === "popup_open" ||
      uiState === "verifying" ||
      uiState === "paid" ||
      orderData?.orderStatus === "CANCELLED",
    [orderData?.orderStatus, uiState],
  );

  if (authLoading) {
    return (
      <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
        Checking your session...
      </div>
    );
  }

  if (!user) {
    const redirectPath = orderId ? `/checkout/${orderId}` : "/checkout";
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center shadow-sm">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
          <span className="material-symbols-outlined text-2xl">lock</span>
        </span>
        <h1 className="font-headline text-3xl font-bold text-on-surface">
          Sign In to Complete Payment
        </h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          Please sign in with your registered mobile number so we can securely
          verify your order and open PayHere checkout.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={`/login?redirect=${encodeURIComponent(redirectPath)}`}
            className="rounded-md bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container"
          >
            Sign In with Mobile OTP
          </Link>
        </div>
      </section>
    );
  }

  if (!orderId) {
    return (
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-headline text-3xl font-bold text-on-surface sm:text-4xl">
              Order Checkout
            </h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              Select one of your orders below to pay securely via PayHere, or
              create a sandbox demo order to test checkout.
            </p>
          </div>
          <button
            type="button"
            disabled={creatingDemoOrder}
            onClick={() => void handleCreateDemoOrder()}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-lg">
              add_shopping_cart
            </span>
            {creatingDemoOrder
              ? "Creating Demo Order..."
              : "Create Demo Order (Sandbox)"}
          </button>
        </div>

        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wide text-tertiary">
                Demo Basket Preview (Database-Backed)
              </p>
              <p className="font-headline text-xl font-bold text-on-surface">
                Signature Chocolate Fudge Cake (1kg) + 2 Classic Vanilla Butter
                Cupcakes
              </p>
              <p className="text-xs text-on-surface-variant">
                Subtotal LKR 3,400.00 + PickMe Flash Delivery LKR 350.00 &bull;
                Total LKR 3,750.00 (saved to PostgreSQL before PayHere session)
              </p>
            </div>
            <button
              type="button"
              disabled={creatingDemoOrder}
              onClick={() => void handleCreateDemoOrder()}
              className="inline-flex items-center gap-2 rounded-md border border-primary bg-surface-container-lowest px-4 py-2 text-sm font-bold text-primary transition-colors hover:bg-surface-variant/50 disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-lg">
                payments
              </span>
              {creatingDemoOrder ? "Preparing..." : "Launch Demo Checkout"}
            </button>
          </div>
        </div>

        {loadError && (
          <div className="rounded-lg border border-error/40 bg-error-container p-4 text-sm font-bold text-error">
            {loadError}
          </div>
        )}

        {ordersLoading ? (
          <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
            Loading your orders...
          </div>
        ) : ordersList.length === 0 ? (
          <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-8 text-center">
            <p className="font-headline text-2xl font-bold text-on-surface">
              No orders found yet
            </p>
            <p className="mt-2 text-sm text-on-surface-variant">
              Click &ldquo;Create Demo Order (Sandbox)&rdquo; above to create a
              real database order and test PayHere Onsite Checkout.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {ordersList.map((order) => (
              <div
                key={order.orderId}
                className="flex flex-col justify-between rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-tertiary">
                      {order.orderNumber}
                    </p>
                    <h2 className="mt-1 font-headline text-2xl font-bold text-on-surface">
                      {formatLKR(order.totalAmount)}
                    </h2>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      {order.itemCount} item{order.itemCount === 1 ? "" : "s"}{" "}
                      &bull; {formatOrderStatusLabel(order.orderStatus)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${getPaymentStatusBadgeClass(order.paymentStatus)}`}
                  >
                    {order.paymentStatus}
                  </span>
                </div>

                <div className="mt-5 flex justify-end">
                  {order.hasPaid ? (
                    <Link
                      href={`/checkout/${order.orderId}`}
                      className="inline-flex items-center gap-2 rounded-md border border-outline-variant px-4 py-2 text-sm font-bold transition-colors hover:bg-surface-container"
                    >
                      <span className="material-symbols-outlined text-lg">receipt_long</span>
                      View Receipt
                    </Link>
                  ) : (order.canPay ?? (order.orderStatus === "CONFIRMED" || order.orderNumber.startsWith("ORD-DEMO-"))) ? (
                    <Link
                      href={`/checkout/${order.orderId}`}
                      className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-container"
                    >
                      <span className="material-symbols-outlined text-lg">payments</span>
                      {order.orderNumber.startsWith("ORD-DEMO-")
                        ? "Proceed to Sandbox Pay"
                        : order.orderType === "CUSTOM"
                          ? order.paymentStage === "ADVANCE_PAID"
                            ? `Pay Remaining (${formatLKR(order.amountDue ?? order.totalAmount)})`
                            : `Pay 50% Advance (${formatLKR(order.amountDue ?? order.totalAmount)})`
                          : "Proceed to Pay"}
                    </Link>
                  ) : (
                    <p className="text-sm text-on-surface-variant">
                      {order.orderStatus === "PENDING_REVIEW" || order.orderStatus === "QUOTED"
                        ? "Waiting for quotation / owner confirmation"
                        : order.orderStatus === "CANCELLED"
                          ? "Order cancelled"
                          : "Payment is not available for this order status"}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <Script
        key={sdkRetryKey}
        src={`${PAYHERE_SDK_URL}${sdkRetryKey > 0 ? `?retry=${sdkRetryKey}` : ""}`}
        strategy="afterInteractive"
        onReady={() => {
          if (typeof window !== "undefined" && window.payhere?.startPayment) {
            setSdkStatus("ready");
          } else {
            setSdkStatus("error");
          }
        }}
        onError={() => {
          setSdkStatus("error");
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/checkout"
            className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
          >
            <span className="material-symbols-outlined text-base">
              arrow_back
            </span>
            All Checkout Orders
          </Link>
          <h1 className="mt-1 font-headline text-3xl font-bold text-on-surface sm:text-4xl">
            Secure Checkout
          </h1>
          {orderData && (
            <p className="mt-1 text-sm text-on-surface-variant">
              Order <span className="font-mono font-bold">{orderData.orderNumber}</span>{" "}
              &bull; Status: {formatOrderStatusLabel(orderData.orderStatus)}
            </p>
          )}
        </div>

        {orderData && (
          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${getPaymentStatusBadgeClass(orderData.paymentStatus)}`}
            >
              Payment: {orderData.paymentStatus}
            </span>
            <button
              type="button"
              onClick={() => void refreshOrderStatus()}
              disabled={orderLoading}
              className="inline-flex items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-base">
                refresh
              </span>
              {orderLoading ? "Refreshing..." : "Refresh Status"}
            </button>
          </div>
        )}
      </div>

      {sdkStatus === "error" && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-error/40 bg-error-container p-4 text-sm text-error"
        >
          <div className="flex items-center gap-2 font-bold">
            <span className="material-symbols-outlined text-xl">
              warning
            </span>
            Unable to load the PayHere JavaScript SDK. Please check your internet
            connection or browser blockers.
          </div>
          <button
            type="button"
            onClick={handleRetrySdkLoad}
            className="rounded-md bg-error px-3 py-1.5 text-xs font-bold text-white"
          >
            Retry Loading SDK
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-lg border border-error/40 bg-error-container p-4 text-sm font-bold text-error"
        >
          {loadError}
        </div>
      )}

      {orderLoading && !orderData ? (
        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-10 text-center text-sm text-on-surface-variant">
          Loading order summary...
        </div>
      ) : orderData ? (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left: Billing Details & PayHere Trigger */}
          <div className="space-y-6 lg:col-span-7">
            {/* Status Banners */}
            {uiState === "paid" && (
              <div
                role="status"
                className="rounded-xl border border-secondary/40 bg-secondary-container/70 p-6"
              >
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-3xl text-secondary">
                    check_circle
                  </span>
                  <div className="space-y-1">
                    <h2 className="font-headline text-2xl font-bold text-on-surface">
                      Payment Successful
                    </h2>
                    <p className="text-sm text-on-surface-variant">
                      {statusNotice ||
                        "Your PayHere payment has been verified by our server."}
                    </p>
                    <dl className="mt-3 grid gap-2 pt-2 text-xs text-on-surface sm:grid-cols-2">
                      <div>
                        <dt className="font-bold text-on-surface-variant">
                          Amount Paid
                        </dt>
                        <dd className="font-mono text-sm font-bold">
                          {formatLKR(orderData.paidAmount ?? orderData.payment?.amount ?? orderData.totalAmount)}
                        </dd>
                      </div>
                      {orderData.payment?.payherePaymentId && (
                        <div>
                          <dt className="font-bold text-on-surface-variant">
                            PayHere Reference
                          </dt>
                          <dd className="font-mono text-sm font-bold">
                            {orderData.payment.payherePaymentId}
                          </dd>
                        </div>
                      )}
                      {orderData.payment?.paidAt && (
                        <div>
                          <dt className="font-bold text-on-surface-variant">
                            Paid At
                          </dt>
                          <dd>
                            {new Date(orderData.payment.paidAt).toLocaleString()}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {orderData.orderType === "CUSTOM" && (
                      <div className="pt-3">
                        <Link
                          href="/custom-order"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white"
                        >
                          Back to Custom Orders
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {uiState !== "paid" && orderData.paymentStage === "ADVANCE_PAID" && (
              <div
                role="status"
                className={`rounded-xl border p-5 ${
                  advanceJustCompleted || orderData.fullPaymentNotified
                    ? "border-teal-300 bg-teal-50"
                    : "border-outline-variant bg-surface-container-low"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-2xl text-teal-700">
                    check_circle
                  </span>
                  <div className="space-y-1.5">
                    <p className="text-base font-bold text-teal-950">
                      {advanceJustCompleted
                        ? "50% Advance Payment Successful — Order Confirmed!"
                        : "50% Advance Already Paid"}
                    </p>
                    <p className="text-xs text-teal-900">
                      Paid: <b>{formatLKR(orderData.paidAmount ?? 0)}</b> · Remaining balance due:{" "}
                      <b>{formatLKR(orderData.remainingAmount ?? orderData.amountDue ?? 0)}</b>
                    </p>
                    {orderData.fullPaymentNotified && (
                      <p className="rounded-lg bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950">
                        Hasi has requested the remaining full payment so your custom order can proceed to delivery.
                      </p>
                    )}
                    {orderData.orderType === "CUSTOM" && (
                      <div className="pt-1">
                        <Link
                          href="/custom-order"
                          className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                        >
                          &larr; Return to Custom Orders
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {uiState === "verifying" && (
              <div
                role="status"
                className="rounded-xl border border-primary/40 bg-surface-variant/60 p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined animate-spin text-2xl text-primary">
                    progress_activity
                  </span>
                  <div className="space-y-1.5">
                    <p className="text-sm font-bold text-on-surface">
                      Confirming Payment
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {statusNotice ||
                        "Waiting for confirmation from PayHere..."}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {uiState === "cancelled" && statusNotice && (
              <div
                role="status"
                className="rounded-xl border border-outline-variant bg-surface-container p-4 text-sm text-on-surface"
              >
                <p className="font-bold text-tertiary">Checkout Cancelled</p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  {statusNotice}
                </p>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="rounded-xl border border-error/40 bg-error-container p-4 text-sm font-bold text-error"
              >
                {actionError}
              </div>
            )}

            <form
              onSubmit={(event) => void handlePayNow(event)}
              className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm"
            >
              <div className="mb-5 flex items-center justify-between border-b border-outline-variant/40 pb-4">
                <div>
                  <h2 className="font-headline text-2xl font-bold text-on-surface">
                    Customer &amp; Delivery Details
                  </h2>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Confirm your billing and delivery contact information for
                    PayHere.
                  </p>
                </div>
                <span className="rounded-full bg-surface-container px-3 py-1 text-xs font-bold text-tertiary">
                  PayHere Onsite
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="checkout-first-name"
                    className="mb-1 block text-xs font-bold text-on-surface-variant"
                  >
                    First Name *
                  </label>
                  <input
                    id="checkout-first-name"
                    type="text"
                    required
                    disabled={isActionLocked}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="w-full rounded-md border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-on-surface disabled:bg-surface-container-low"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-last-name"
                    className="mb-1 block text-xs font-bold text-on-surface-variant"
                  >
                    Last Name *
                  </label>
                  <input
                    id="checkout-last-name"
                    type="text"
                    required
                    disabled={isActionLocked}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    className="w-full rounded-md border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-on-surface disabled:bg-surface-container-low"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-email"
                    className="mb-1 block text-xs font-bold text-on-surface-variant"
                  >
                    Email Address *
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    required
                    disabled={isActionLocked}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full rounded-md border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-on-surface disabled:bg-surface-container-low"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="mb-1 block text-xs font-bold text-on-surface-variant"
                  >
                    Mobile Number *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    disabled={isActionLocked}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0771234567"
                    className="w-full rounded-md border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-on-surface disabled:bg-surface-container-low"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-address"
                    className="mb-1 block text-xs font-bold text-on-surface-variant"
                  >
                    Address *
                  </label>
                  <input
                    id="checkout-address"
                    type="text"
                    required
                    disabled={isActionLocked}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="No. 1, Galle Road"
                    className="w-full rounded-md border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-on-surface disabled:bg-surface-container-low"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-city"
                    className="mb-1 block text-xs font-bold text-on-surface-variant"
                  >
                    City *
                  </label>
                  <input
                    id="checkout-city"
                    type="text"
                    required
                    disabled={isActionLocked}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Colombo"
                    className="w-full rounded-md border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-on-surface disabled:bg-surface-container-low"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-country"
                    className="mb-1 block text-xs font-bold text-on-surface-variant"
                  >
                    Country *
                  </label>
                  <input
                    id="checkout-country"
                    type="text"
                    required
                    disabled={isActionLocked}
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="Sri Lanka"
                    className="w-full rounded-md border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-on-surface disabled:bg-surface-container-low"
                  />
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-3 border-t border-outline-variant/40 pt-5">
                {orderData.orderStatus === "CANCELLED" ? (
                  <p className="text-sm font-bold text-error">
                    This order has been cancelled and can no longer be paid.
                  </p>
                ) : !(
                    orderData.canPay ??
                    (orderData.orderStatus === "CONFIRMED" ||
                      orderData.orderNumber.startsWith("ORD-DEMO-"))
                  ) && uiState !== "paid" ? (
                  <p className="rounded-lg bg-surface-container-low p-4 text-center text-sm text-on-surface-variant">
                    {orderData.orderType === "CUSTOM"
                      ? "PayHere checkout becomes available after you accept the quotation."
                      : "PayHere checkout becomes available after Hasi confirms your order."}
                  </p>
                ) : uiState !== "paid" ? (
                  (() => {
                    const payableAmount =
                      orderData.amountDue ?? orderData.totalAmount;
                    const payActionLabel =
                      orderData.orderType === "CUSTOM"
                        ? orderData.paymentStage === "ADVANCE_PAID"
                          ? `Pay Remaining Balance (${formatLKR(payableAmount)}) with PayHere`
                          : `Pay 50% Advance (${formatLKR(payableAmount)}) with PayHere`
                        : `Pay ${formatLKR(payableAmount)} with PayHere`;
                    return (
                      <button
                        type="submit"
                        disabled={isActionLocked || sdkStatus !== "ready"}
                        className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span className="material-symbols-outlined text-xl">
                          {uiState === "creating_session" ||
                          uiState === "verifying"
                            ? "hourglass_top"
                            : "lock"}
                        </span>
                        {uiState === "creating_session"
                          ? "Preparing Secure Payment..."
                          : uiState === "popup_open"
                            ? "PayHere Checkout Open..."
                            : uiState === "verifying"
                              ? "Confirming Payment..."
                              : sdkStatus === "loading"
                                ? "Loading PayHere SDK..."
                                : uiState === "failed" || uiState === "cancelled"
                                  ? `Retry Payment (${formatLKR(payableAmount)})`
                                  : payActionLabel}
                      </button>
                    );
                  })()
                ) : null}

                <p className="text-center text-xs text-on-surface-variant">
                  Totals are calculated and verified securely on our server.
                  Payments are processed via PayHere Onsite Checkout.
                </p>
              </div>
            </form>
          </div>

          {/* Right: Authoritative Order Summary */}
          <aside className="lg:col-span-5">
            <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm">
              <h2 className="font-headline text-2xl font-bold text-on-surface">
                Order Summary
              </h2>
              <p className="mt-1 text-xs text-on-surface-variant">
                Delivery: {formatOrderStatusLabel(orderData.deliveryMethod)}
              </p>

              <div className="mt-5 divide-y divide-outline-variant/40 border-y border-outline-variant/40">
                {orderData.orderType === "CUSTOM" ? (
                  <div className="py-4 text-sm">
                    <p className="font-bold text-on-surface">
                      {orderData.customDescription ||
                        `Custom homemade order (${orderData.orderNumber})`}
                    </p>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      {orderData.paymentStage === "ADVANCE_PAID"
                        ? "Custom order · Remaining 50% balance"
                        : orderData.paymentStage === "FULLY_PAID"
                          ? "Custom order · Paid in full"
                          : "Custom order · 50% advance payment"}
                    </p>
                  </div>
                ) : orderData.items.length === 0 ? (
                  <div className="py-4 text-sm text-on-surface-variant">
                    Custom homemade order ({orderData.orderNumber})
                  </div>
                ) : (
                  orderData.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-4 py-3.5 text-sm"
                    >
                      <div>
                        <p className="font-bold text-on-surface">
                          {item.itemName}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          Qty {item.quantity} &times;{" "}
                          {formatLKR(item.unitPrice)}
                        </p>
                      </div>
                      <p className="font-mono font-bold text-on-surface">
                        {formatLKR(item.subtotal)}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between text-on-surface-variant">
                  <dt>Subtotal</dt>
                  <dd className="font-mono font-bold text-on-surface">
                    {formatLKR(orderData.subtotal)}
                  </dd>
                </div>

                {orderData.discountAmount > 0 && (
                  <div className="flex items-center justify-between text-secondary">
                    <dt>
                      Discount
                      {appliedCouponInfo
                        ? ` (${appliedCouponInfo.code} · ${appliedCouponInfo.discountPercentage}%)`
                        : ""}
                    </dt>
                    <dd className="font-mono font-bold">
                      -{formatLKR(orderData.discountAmount)}
                    </dd>
                  </div>
                )}

                <div className="flex items-center justify-between text-on-surface-variant">
                  <dt>Delivery Fee</dt>
                  <dd className="font-mono font-bold text-on-surface">
                    {formatLKR(orderData.deliveryFee)}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-t border-outline-variant/60 pt-3 text-base font-bold text-on-surface">
                  <dt>Total ({orderData.currency})</dt>
                  <dd className="font-mono text-lg text-on-surface">
                    {formatLKR(orderData.totalAmount)}
                  </dd>
                </div>

                {orderData.orderType === "CUSTOM" && (
                  <>
                    {(orderData.paidAmount ?? 0) > 0 && (
                      <div className="flex items-center justify-between text-secondary">
                        <dt>Paid So Far</dt>
                        <dd className="font-mono font-bold">
                          -{formatLKR(orderData.paidAmount ?? 0)}
                        </dd>
                      </div>
                    )}
                    {!orderData.hasPaid && (
                      <div className="flex items-center justify-between border-t border-outline-variant/40 pt-2 text-base font-bold text-primary">
                        <dt>
                          {orderData.paymentStage === "ADVANCE_PAID"
                            ? "Remaining Balance Due"
                            : "50% Advance Due Now"}
                        </dt>
                        <dd className="font-mono text-xl">
                          {formatLKR(orderData.amountDue ?? orderData.totalAmount)}
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>

              {!orderData.hasPaid &&
                !isActionLocked &&
                orderData.orderType !== "CUSTOM" &&
                (orderData.paidAmount ?? 0) === 0 &&
                orderData.orderStatus !== "DELIVERED" &&
                orderData.subtotal > 0 && (
                  <div className="mt-4 border-t border-outline-variant/40 pt-4">
                    <label
                      htmlFor="payhere-coupon-code"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                    >
                      Coupon code
                    </label>
                    {orderData.discountAmount > 0 ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-secondary/30 bg-secondary-container/40 px-3 py-2 text-xs">
                        <span className="font-bold text-secondary">
                          {appliedCouponInfo
                            ? `${appliedCouponInfo.code} (${appliedCouponInfo.discountPercentage}% off) applied`
                            : "Coupon discount applied"}
                        </span>
                        <button
                          type="button"
                          disabled={couponBusy}
                          onClick={() => void handleRemoveOrderCoupon()}
                          className="font-bold text-error hover:underline disabled:opacity-50"
                        >
                          {couponBusy ? "Removing..." : "Remove"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          id="payhere-coupon-code"
                          type="text"
                          maxLength={32}
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase());
                            if (couponError) setCouponError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleApplyOrderCoupon();
                            }
                          }}
                          placeholder="Enter coupon code"
                          className="min-w-0 flex-1 rounded-md border border-outline-variant bg-white px-3 py-2 font-mono text-xs uppercase outline-none focus:border-primary"
                        />
                        <button
                          type="button"
                          disabled={couponBusy || !couponInput.trim()}
                          onClick={() => void handleApplyOrderCoupon()}
                          className="shrink-0 rounded-md border border-primary px-3.5 py-2 text-xs font-bold text-primary transition hover:bg-primary/5 disabled:opacity-50"
                        >
                          {couponBusy ? "Applying..." : "Apply"}
                        </button>
                      </div>
                    )}
                    {couponError && (
                      <p role="alert" className="mt-1.5 text-xs font-medium text-error">
                        {couponError}
                      </p>
                    )}
                  </div>
                )}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
