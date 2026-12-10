import crypto from "node:crypto";
import type { OrderStatus, OrderType, PaymentStatus } from "@prisma/client";
import env from "../config/env.js";
import {
  applyPayHereNotification,
  createDemoOrderForCustomer,
  createOrReusePendingPayHerePayment,
  findAdminPayments,
  findOrderForPayment,
  findOrdersForCustomer,
  type AdminPaymentListQuery,
  type AdminPaymentListResult,
  type ApplyNotificationParams,
  type ApplyNotificationResult,
  type CreateDemoOrderCustomerInput,
  type OrderForPayment,
  type PaymentRecord,
} from "../models/payment.model.js";
import type { AuthenticatedUser } from "../types/express.js";
import logger from "../utils/logger.js";
import type {
  ConfirmClientPaymentInput,
  CreatePaymentInput,
  PayHereNotifyInput,
} from "../validators/payment.validator.js";

const DEFAULT_CURRENCY = "LKR";
const DEFAULT_COUNTRY = "Sri Lanka";

export class PayHereServiceError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "PayHereServiceError";
    this.statusCode = statusCode;
  }
}

export interface PayHereCheckoutPayload {
  sandbox: boolean;
  merchant_id: string;
  return_url: string;
  cancel_url: string;
  notify_url: string;
  order_id: string;
  items: string;
  amount: string;
  currency: string;
  hash: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  delivery_address: string;
  delivery_city: string;
  delivery_country: string;
  custom_1: string;
  custom_2: string;
}

export interface CreatePaymentSessionResult {
  paymentId: string;
  orderId: string;
  orderNumber: string;
  paymentPayload: PayHereCheckoutPayload;
}

export type CheckoutPaymentStage = "UNPAID" | "ADVANCE_PAID" | "FULLY_PAID";

export interface OrderPaymentStatusResult {
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  orderType: OrderType;
  customDescription: string | null;
  currency: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  advanceAmount: number;
  remainingAmount: number;
  amountDue: number;
  paymentStage: CheckoutPaymentStage;
  canPay: boolean;
  fullPaymentNotified: boolean;
  fullPaymentNotifiedAt: Date | null;
  deliveryMethod: string;
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryDate: Date | null;
  customer: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    address: string | null;
  };
  items: {
    id: string;
    productId: string | null;
    itemName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }[];
  paymentStatus: PaymentStatus;
  hasPaid: boolean;
  notifyUrlConfigured: boolean;
  payment: PaymentRecord | null;
  payments: PaymentRecord[];
}

export interface PayHereConfig {
  merchantId: string;
  merchantSecret: string;
  sandbox: boolean;
  frontendUrl: string;
  backendPublicUrl: string;
  port: number;
}

export interface PayHereServiceDeps {
  config: PayHereConfig;
  findOrderById: (orderId: string) => Promise<OrderForPayment | null>;
  findOrdersByCustomerId: (customerId: string) => Promise<OrderForPayment[]>;
  createOrReusePendingPayment: (params: {
    orderId: string;
    amount: number;
    currency: string;
  }) => Promise<PaymentRecord>;
  applyNotification: (
    params: ApplyNotificationParams,
  ) => Promise<ApplyNotificationResult>;
  createDemoOrder?: (
    customer: CreateDemoOrderCustomerInput,
  ) => Promise<OrderForPayment>;
  listAdminPayments?: (
    query: AdminPaymentListQuery,
  ) => Promise<AdminPaymentListResult>;
}

const md5Upper = (value: string): string =>
  crypto.createHash("md5").update(value, "utf8").digest("hex").toUpperCase();

export const formatPayHereAmount = (amount: number): string =>
  Number(amount).toFixed(2);

/**
 * Generates the official PayHere Checkout API MD5 hash:
 * UPPER(MD5(merchant_id + order_id + amount + currency + UPPER(MD5(merchant_secret))))
 */
export const generatePayHereCheckoutHash = (params: {
  merchantId: string;
  orderId: string;
  amount: number;
  currency: string;
  merchantSecret: string;
}): string => {
  const hashedSecret = md5Upper(params.merchantSecret);
  const formattedAmount = formatPayHereAmount(params.amount);
  return md5Upper(
    `${params.merchantId}${params.orderId}${formattedAmount}${params.currency}${hashedSecret}`,
  );
};

/**
 * Generates the official PayHere Notify signature:
 * UPPER(MD5(merchant_id + order_id + payhere_amount + payhere_currency + status_code + UPPER(MD5(merchant_secret))))
 */
export const generatePayHereNotifySignature = (params: {
  merchantId: string;
  orderId: string;
  payhereAmount: string;
  payhereCurrency: string;
  statusCode: string;
  merchantSecret: string;
}): string => {
  const hashedSecret = md5Upper(params.merchantSecret);
  return md5Upper(
    `${params.merchantId}${params.orderId}${params.payhereAmount}${params.payhereCurrency}${params.statusCode}${hashedSecret}`,
  );
};

export const verifyPayHereNotifySignature = (params: {
  merchantId: string;
  orderId: string;
  payhereAmount: string;
  payhereCurrency: string;
  statusCode: string;
  md5sig: string;
  merchantSecret: string;
}): boolean => {
  const expected = generatePayHereNotifySignature(params);
  const received = params.md5sig.trim().toUpperCase();

  if (expected.length !== received.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(expected, "utf8"),
    Buffer.from(received, "utf8"),
  );
};

export const mapPayHereStatusCode = (statusCode: number): PaymentStatus => {
  switch (statusCode) {
    case 2:
      return "PAID";
    case 0:
      return "PENDING";
    case -1:
      return "CANCELLED";
    case -2:
      return "FAILED";
    case -3:
      return "REFUNDED";
    default:
      throw new PayHereServiceError(
        400,
        `Unsupported PayHere status_code: ${statusCode}`,
      );
  }
};

const splitCustomerName = (
  fullName: string,
): { firstName: string; lastName: string } => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { firstName: "", lastName: "" };
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: parts[0] };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
};

const roundMoney = (value: number): number => Math.round(value * 100) / 100;
const toCents = (value: number): number => Math.round(value * 100);

const computeAuthoritativeOrderTotal = (order: OrderForPayment): number => {
  if (order.totalAmount > 0) {
    return Number(order.totalAmount.toFixed(2));
  }

  if (order.quotation && order.quotation.totalQuotedPrice > 0) {
    return Number(order.quotation.totalQuotedPrice.toFixed(2));
  }

  const itemsTotal = order.items.reduce(
    (sum, item) => sum + Number(item.subtotal),
    0,
  );
  const computed =
    itemsTotal + Number(order.deliveryFee) - Number(order.discountAmount);
  return Number(Math.max(computed, 0).toFixed(2));
};

const computePaymentBreakdown = (
  order: OrderForPayment,
  sandboxMode: boolean,
) => {
  const totalAmount = computeAuthoritativeOrderTotal(order);
  const completedPayments = order.payments.filter(
    (p) => p.status === "PAID" || p.status === "PARTIAL",
  );
  const paidAmount = roundMoney(
    completedPayments.reduce((sum, p) => sum + Number(p.amount), 0),
  );

  if (order.orderType === "CUSTOM") {
    const advanceAmount = Math.round(totalAmount * 50) / 100;
    const remainingAmount = Math.max(0, roundMoney(totalAmount - paidAmount));
    const hasPaidRecord = order.payments.some((p) => p.status === "PAID");
    const isFullyPaid =
      hasPaidRecord ||
      (totalAmount > 0 && toCents(paidAmount) >= toCents(totalAmount));
    const paymentStage: CheckoutPaymentStage = isFullyPaid
      ? "FULLY_PAID"
      : paidAmount > 0
        ? "ADVANCE_PAID"
        : "UNPAID";
    const amountDue = isFullyPaid
      ? 0
      : paidAmount <= 0
        ? advanceAmount
        : remainingAmount;
    const completionStatus: PaymentStatus =
      !isFullyPaid && paidAmount <= 0 && toCents(amountDue) < toCents(totalAmount)
        ? "PARTIAL"
        : "PAID";
    const acceptedQuotation = order.quotation?.status === "ACCEPTED";
    const confirmedOrLater =
      order.status === "CONFIRMED" ||
      order.status === "IN_PREPARATION" ||
      order.status === "READY_FOR_DELIVERY" ||
      order.status === "OUT_FOR_DELIVERY";
    const canPay =
      order.status !== "CANCELLED" &&
      !isFullyPaid &&
      (acceptedQuotation || confirmedOrLater);
    const ineligibleReason =
      order.status === "PENDING_REVIEW"
        ? "Payment is available after Hasi sends your quotation and you accept it."
        : order.status === "QUOTED" && !acceptedQuotation
          ? "Please accept the custom quotation before proceeding to checkout."
          : "Payment is not available for this order status.";

    return {
      totalAmount,
      paidAmount,
      advanceAmount,
      remainingAmount,
      amountDue,
      isFullyPaid,
      paymentStage,
      completionStatus,
      canPay,
      ineligibleReason,
    };
  }

  const isFullyPaid = order.payments.some((p) => p.status === "PAID");
  const sandboxDemoOrder =
    sandboxMode && order.orderNumber.startsWith("ORD-DEMO-");
  const canPay =
    order.status !== "CANCELLED" &&
    !isFullyPaid &&
    (order.status === "CONFIRMED" || sandboxDemoOrder);

  return {
    totalAmount,
    paidAmount: isFullyPaid ? totalAmount : paidAmount,
    advanceAmount: totalAmount,
    remainingAmount: isFullyPaid ? 0 : totalAmount,
    amountDue: isFullyPaid ? 0 : totalAmount,
    isFullyPaid,
    paymentStage: (isFullyPaid ? "FULLY_PAID" : "UNPAID") as CheckoutPaymentStage,
    completionStatus: "PAID" as PaymentStatus,
    canPay,
    ineligibleReason: "Payment is available after Hasi confirms your order.",
  };
};

const buildItemsSummary = (
  order: OrderForPayment,
  paymentStage?: CheckoutPaymentStage,
): string => {
  if (order.orderType === "CUSTOM") {
    const label = paymentStage === "ADVANCE_PAID" ? "Remaining Balance" : "50% Advance";
    const base = order.customDescription?.trim() || `Custom order ${order.orderNumber}`;
    const summary = `${base} (${label})`;
    return summary.length > 250 ? `${summary.slice(0, 247)}...` : summary;
  }
  if (order.items.length === 0) {
    return `Hasi's Home Made Order ${order.orderNumber}`;
  }
  const summary = order.items
    .map((item) => `${item.itemName} x${item.quantity}`)
    .join(", ");
  return summary.length > 250 ? `${summary.slice(0, 247)}...` : summary;
};

const assertOrderAccess = (
  user: AuthenticatedUser,
  order: OrderForPayment,
): void => {
  if (user.role !== "OWNER" && order.customerId !== user.id) {
    throw new PayHereServiceError(
      403,
      "You do not have permission to access payments for this order",
    );
  }
};

const defaultConfig: PayHereConfig = {
  merchantId: env.payhereMerchantId,
  merchantSecret: env.payhereMerchantSecret,
  sandbox: env.payhereSandbox,
  frontendUrl: env.frontendUrl,
  backendPublicUrl: env.backendPublicUrl,
  port: env.port,
};

const defaultDeps: PayHereServiceDeps = {
  config: defaultConfig,
  findOrderById: findOrderForPayment,
  findOrdersByCustomerId: findOrdersForCustomer,
  createOrReusePendingPayment: createOrReusePendingPayHerePayment,
  applyNotification: applyPayHereNotification,
  createDemoOrder: createDemoOrderForCustomer,
  listAdminPayments: findAdminPayments,
};

export const createPayHereService = (
  deps: PayHereServiceDeps = defaultDeps,
) => {
  const ensureConfigured = (): { merchantId: string; merchantSecret: string } => {
    const merchantId = deps.config.merchantId.trim();
    const merchantSecret = deps.config.merchantSecret.trim();

    if (!merchantId || !merchantSecret) {
      throw new PayHereServiceError(
        503,
        "PayHere payment gateway is not configured on the server",
      );
    }

    return { merchantId, merchantSecret };
  };

  const createPaymentSession = async (
    user: AuthenticatedUser,
    input: CreatePaymentInput,
  ): Promise<CreatePaymentSessionResult> => {
    const { merchantId, merchantSecret } = ensureConfigured();

    const order = await deps.findOrderById(input.orderId);
    if (!order) {
      throw new PayHereServiceError(404, "Order not found");
    }

    assertOrderAccess(user, order);

    if (order.status === "CANCELLED") {
      throw new PayHereServiceError(
        400,
        "Cannot initiate payment for a cancelled order",
      );
    }

    const breakdown = computePaymentBreakdown(order, deps.config.sandbox);
    if (breakdown.isFullyPaid) {
      throw new PayHereServiceError(409, "This order has already been paid");
    }

    if (!breakdown.canPay) {
      throw new PayHereServiceError(409, breakdown.ineligibleReason);
    }

    const totalAmount = breakdown.amountDue;
    if (totalAmount <= 0) {
      throw new PayHereServiceError(
        400,
        "Order total must be greater than zero before payment",
      );
    }

    const nameParts = splitCustomerName(order.customer.name);
    const firstName = input.firstName || nameParts.firstName;
    const lastName = input.lastName || nameParts.lastName;
    const email = input.email || order.customer.email || "";
    const phone =
      input.phone || order.deliveryPhone || order.customer.phone || "";
    const address =
      input.address || order.deliveryAddress || order.customer.address || "";
    const city = input.city || "Colombo";
    const country = input.country || DEFAULT_COUNTRY;

    const missingFields: string[] = [];
    if (!firstName) missingFields.push("firstName");
    if (!lastName) missingFields.push("lastName");
    if (!email) missingFields.push("email");
    if (!phone) missingFields.push("phone");
    if (!address) missingFields.push("address");

    if (missingFields.length > 0) {
      throw new PayHereServiceError(
        400,
        `Missing required customer billing details: ${missingFields.join(", ")}`,
      );
    }

    const payment = await deps.createOrReusePendingPayment({
      orderId: order.id,
      amount: totalAmount,
      currency: DEFAULT_CURRENCY,
    });

    const hash = generatePayHereCheckoutHash({
      merchantId,
      orderId: order.id,
      amount: totalAmount,
      currency: DEFAULT_CURRENCY,
      merchantSecret,
    });

    const notifyUrl = deps.config.backendPublicUrl
      ? `${deps.config.backendPublicUrl}/api/payments/notify`
      : `http://localhost:${deps.config.port}/api/payments/notify`;

    if (!deps.config.backendPublicUrl) {
      logger.warn(
        "payhere.createSession",
        "BACKEND_PUBLIC_URL is not set; PayHere servers cannot reach localhost notify_url without a tunnel",
        { orderId: order.id },
      );
    }

    const paymentPayload: PayHereCheckoutPayload = {
      sandbox: deps.config.sandbox,
      merchant_id: merchantId,
      return_url: `${deps.config.frontendUrl}/checkout/${order.id}?payment=returned`,
      cancel_url: `${deps.config.frontendUrl}/checkout/${order.id}?payment=cancelled`,
      notify_url: notifyUrl,
      order_id: order.id,
      items: buildItemsSummary(order, breakdown.paymentStage),
      amount: formatPayHereAmount(totalAmount),
      currency: DEFAULT_CURRENCY,
      hash,
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      address,
      city,
      country,
      delivery_address: order.deliveryAddress || address,
      delivery_city: city,
      delivery_country: country,
      custom_1: payment.id,
      custom_2: order.orderNumber,
    };

    logger.info("payhere.createSession", "Created PayHere payment session", {
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentId: payment.id,
      amount: paymentPayload.amount,
      currency: DEFAULT_CURRENCY,
      sandbox: deps.config.sandbox,
    });

    return {
      paymentId: payment.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentPayload,
    };
  };

  const handleNotification = async (
    input: PayHereNotifyInput,
  ): Promise<{
    orderId: string;
    paymentId: string;
    status: PaymentStatus;
    idempotent: boolean;
    orderConfirmed: boolean;
  }> => {
    const { merchantId, merchantSecret } = ensureConfigured();

    if (input.merchant_id !== merchantId) {
      logger.warn("payhere.notify", "Rejected notification due to merchant_id mismatch", {
        receivedMerchantId: input.merchant_id,
        orderId: input.order_id,
      });
      throw new PayHereServiceError(400, "Invalid merchant_id");
    }

    const signatureValid = verifyPayHereNotifySignature({
      merchantId: input.merchant_id,
      orderId: input.order_id,
      payhereAmount: input.payhere_amount,
      payhereCurrency: input.payhere_currency,
      statusCode: input.status_code,
      md5sig: input.md5sig,
      merchantSecret,
    });

    if (!signatureValid) {
      logger.warn("payhere.notify", "Rejected notification due to invalid md5sig", {
        orderId: input.order_id,
        paymentId: input.payment_id,
        statusCode: input.status_code,
      });
      throw new PayHereServiceError(400, "Invalid payment signature");
    }

    const order = await deps.findOrderById(input.order_id);
    if (!order) {
      logger.warn("payhere.notify", "Received notification for unknown order", {
        orderId: input.order_id,
        payherePaymentId: input.payment_id,
      });
      throw new PayHereServiceError(404, "Order not found");
    }

    if (input.payhere_currency.toUpperCase() !== DEFAULT_CURRENCY) {
      logger.warn("payhere.notify", "Rejected notification due to currency mismatch", {
        orderId: order.id,
        receivedCurrency: input.payhere_currency,
        expectedCurrency: DEFAULT_CURRENCY,
      });
      throw new PayHereServiceError(400, "Payment currency mismatch");
    }

    const breakdown = computePaymentBreakdown(order, deps.config.sandbox);
    const existingByPayHereId = order.payments.find(
      (p) => p.payherePaymentId === input.payment_id,
    );
    const customSessionPayment = input.custom_1
      ? order.payments.find((p) => p.id === input.custom_1)
      : undefined;
    const expectedNumericAmount = existingByPayHereId
      ? existingByPayHereId.amount
      : customSessionPayment
        ? customSessionPayment.amount
        : breakdown.isFullyPaid
          ? breakdown.totalAmount
          : breakdown.amountDue;

    const expectedAmount = formatPayHereAmount(expectedNumericAmount);
    const receivedAmount = formatPayHereAmount(Number(input.payhere_amount));

    if (receivedAmount !== expectedAmount) {
      logger.warn("payhere.notify", "Rejected notification due to amount mismatch", {
        orderId: order.id,
        expectedAmount,
        receivedAmount,
        payherePaymentId: input.payment_id,
      });
      throw new PayHereServiceError(400, "Payment amount mismatch");
    }

    const statusCodeNum = Number(input.status_code);
    const rawMappedStatus = mapPayHereStatusCode(statusCodeNum);
    const mappedStatus =
      rawMappedStatus === "PAID" && !existingByPayHereId
        ? breakdown.completionStatus
        : rawMappedStatus;
    const noteSuffix =
      order.orderType === "CUSTOM" && rawMappedStatus === "PAID"
        ? mappedStatus === "PARTIAL"
          ? "50% Advance Payment"
          : "Remaining Balance Payment"
        : undefined;

    const result = await deps.applyNotification({
      orderId: order.id,
      orderCurrentStatus: order.status,
      orderConfirmedAt: order.confirmedAt,
      payherePaymentId: input.payment_id,
      amount: Number(receivedAmount),
      currency: DEFAULT_CURRENCY,
      status: mappedStatus,
      statusCode: statusCodeNum,
      statusMessage: input.status_message ?? null,
      paymentMethodLabel: input.method ?? null,
      customPaymentId: input.custom_1,
      noteSuffix,
    });

    logger.info("payhere.notify", "Processed verified PayHere notification", {
      orderId: order.id,
      paymentId: result.payment.id,
      payherePaymentId: input.payment_id,
      status: result.payment.status,
      statusCode: statusCodeNum,
      idempotent: result.idempotent,
      orderConfirmed: result.orderConfirmed,
    });

    return {
      orderId: order.id,
      paymentId: result.payment.id,
      status: result.payment.status,
      idempotent: result.idempotent,
      orderConfirmed: result.orderConfirmed,
    };
  };

  const buildOrderPaymentStatus = (
    order: OrderForPayment,
  ): OrderPaymentStatusResult => {
    const breakdown = computePaymentBreakdown(order, deps.config.sandbox);
    const paidPayment = order.payments.find((p) => p.status === "PAID") ?? null;
    const partialPayment =
      order.payments.find((p) => p.status === "PARTIAL") ?? null;
    const latestPayment = paidPayment ?? order.payments[0] ?? null;

    let paymentStatus: PaymentStatus = latestPayment?.status ?? "PENDING";
    if (breakdown.isFullyPaid) {
      paymentStatus = "PAID";
    } else if (
      breakdown.paymentStage === "ADVANCE_PAID" &&
      latestPayment?.status !== "FAILED" &&
      latestPayment?.status !== "CANCELLED"
    ) {
      paymentStatus = "PARTIAL";
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      orderType: order.orderType,
      customDescription: order.customDescription ?? null,
      currency: DEFAULT_CURRENCY,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      discountAmount: order.discountAmount,
      totalAmount: breakdown.totalAmount,
      paidAmount: breakdown.paidAmount,
      advanceAmount: breakdown.advanceAmount,
      remainingAmount: breakdown.remainingAmount,
      amountDue: breakdown.amountDue,
      paymentStage: breakdown.paymentStage,
      canPay: breakdown.canPay,
      fullPaymentNotified: Boolean(
        order.fullPaymentNotified && breakdown.paymentStage === "ADVANCE_PAID",
      ),
      fullPaymentNotifiedAt: order.fullPaymentNotifiedAt ?? null,
      deliveryMethod: order.deliveryMethod,
      deliveryAddress: order.deliveryAddress,
      deliveryPhone: order.deliveryPhone,
      deliveryDate: order.deliveryDate,
      customer: order.customer,
      items: order.items,
      paymentStatus,
      hasPaid: breakdown.isFullyPaid,
      notifyUrlConfigured: Boolean(deps.config.backendPublicUrl),
      payment: paidPayment ?? partialPayment ?? latestPayment,
      payments: order.payments,
    };
  };

  const confirmClientPayment = async (
    user: AuthenticatedUser,
    input: ConfirmClientPaymentInput,
  ): Promise<OrderPaymentStatusResult> => {
    ensureConfigured();

    if (!deps.config.sandbox && Boolean(deps.config.backendPublicUrl)) {
      throw new PayHereServiceError(
        403,
        "Direct client payment confirmation is disabled when live PayHere webhook verification is active",
      );
    }

    const order = await deps.findOrderById(input.orderId);
    if (!order) {
      throw new PayHereServiceError(404, "Order not found");
    }

    assertOrderAccess(user, order);

    if (order.status === "CANCELLED") {
      throw new PayHereServiceError(
        400,
        "Cannot confirm payment for a cancelled order",
      );
    }

    const breakdown = computePaymentBreakdown(order, deps.config.sandbox);
    if (breakdown.isFullyPaid) {
      return buildOrderPaymentStatus(order);
    }

    if (!breakdown.canPay) {
      throw new PayHereServiceError(409, breakdown.ineligibleReason);
    }

    const pendingPayment = input.paymentId
      ? order.payments.find(
          (p) =>
            p.id === input.paymentId &&
            p.orderId === order.id &&
            p.provider === "PAYHERE" &&
            p.status === "PENDING",
        )
      : order.payments.find(
          (p) => p.provider === "PAYHERE" && p.status === "PENDING",
        );

    if (!pendingPayment) {
      throw new PayHereServiceError(
        409,
        "No pending PayHere payment session was found for this order",
      );
    }

    const payAmount = breakdown.amountDue;
    const payStatus = breakdown.completionStatus;
    const payherePaymentId = `PH-CONFIRMED-${crypto
      .randomBytes(6)
      .toString("hex")
      .toUpperCase()}`;

    const result = await deps.applyNotification({
      orderId: order.id,
      orderCurrentStatus: order.status,
      orderConfirmedAt: order.confirmedAt,
      payherePaymentId,
      amount: payAmount,
      currency: DEFAULT_CURRENCY,
      status: payStatus,
      statusCode: 2,
      statusMessage:
        payStatus === "PARTIAL"
          ? "50% advance payment confirmed via PayHere checkout"
          : "Payment confirmed via PayHere checkout",
      paymentMethodLabel: "ONLINE",
      customPaymentId: pendingPayment.id,
      noteSuffix:
        order.orderType === "CUSTOM"
          ? payStatus === "PARTIAL"
            ? "50% Advance Payment"
            : "Remaining Balance Payment"
          : undefined,
    });

    logger.info("payhere.confirmClient", "Confirmed PayHere payment directly from checkout completion", {
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentId: result.payment.id,
      payherePaymentId,
      status: result.payment.status,
      orderConfirmed: result.orderConfirmed,
    });

    return buildOrderPaymentStatus({
      ...order,
      status: result.orderConfirmed ? "CONFIRMED" : order.status,
      confirmedAt: result.orderConfirmed
        ? (order.confirmedAt ?? new Date())
        : order.confirmedAt,
      payments: [
        result.payment,
        ...order.payments.filter((p) => p.id !== result.payment.id),
      ],
    });
  };

  const getOrderPaymentStatus = async (
    user: AuthenticatedUser,
    orderId: string,
  ): Promise<OrderPaymentStatusResult> => {
    const order = await deps.findOrderById(orderId);
    if (!order) {
      throw new PayHereServiceError(404, "Order not found");
    }

    assertOrderAccess(user, order);

    return buildOrderPaymentStatus(order);
  };

  const listCustomerOrdersForCheckout = async (user: AuthenticatedUser) => {
    const orders = await deps.findOrdersByCustomerId(user.id);
    return orders.map((order) => {
      const breakdown = computePaymentBreakdown(order, deps.config.sandbox);
      const paidPayment = order.payments.find((p) => p.status === "PAID");
      const latestPayment = paidPayment ?? order.payments[0] ?? null;
      let paymentStatus: PaymentStatus = latestPayment?.status ?? "PENDING";
      if (breakdown.isFullyPaid) {
        paymentStatus = "PAID";
      } else if (
        breakdown.paymentStage === "ADVANCE_PAID" &&
        latestPayment?.status !== "FAILED" &&
        latestPayment?.status !== "CANCELLED"
      ) {
        paymentStatus = "PARTIAL";
      }
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        orderType: order.orderType,
        customDescription: order.customDescription ?? null,
        totalAmount: breakdown.totalAmount,
        paidAmount: breakdown.paidAmount,
        advanceAmount: breakdown.advanceAmount,
        remainingAmount: breakdown.remainingAmount,
        amountDue: breakdown.amountDue,
        paymentStage: breakdown.paymentStage,
        canPay: breakdown.canPay,
        fullPaymentNotified: Boolean(
          order.fullPaymentNotified && breakdown.paymentStage === "ADVANCE_PAID",
        ),
        fullPaymentNotifiedAt: order.fullPaymentNotifiedAt ?? null,
        currency: DEFAULT_CURRENCY,
        paymentStatus,
        hasPaid: breakdown.isFullyPaid,
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      };
    });
  };

  const createSandboxDemoOrder = async (user: AuthenticatedUser) => {
    if (!deps.config.sandbox && env.nodeEnv === "production") {
      throw new PayHereServiceError(
        403,
        "Demo order creation is disabled in live production mode",
      );
    }

    if (!deps.createDemoOrder) {
      throw new PayHereServiceError(
        500,
        "Demo order repository handler is not configured",
      );
    }

    const order = await deps.createDemoOrder({
      id: user.id,
      phone: user.phone,
      address: user.address,
    });

    logger.info("payhere.demoOrder", "Created sandbox demo order", {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerId: user.id,
      totalAmount: formatPayHereAmount(order.totalAmount),
    });

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      orderType: order.orderType,
      totalAmount: order.totalAmount,
      currency: DEFAULT_CURRENCY,
      paymentStatus: "PENDING" as PaymentStatus,
      hasPaid: false,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    };
  };

  const listAdminPayments = async (
    user: AuthenticatedUser,
    query: AdminPaymentListQuery,
  ): Promise<AdminPaymentListResult> => {
    if (user.role !== "OWNER") {
      throw new PayHereServiceError(
        403,
        "Only kitchen owners can view all payment records",
      );
    }

    if (!deps.listAdminPayments) {
      throw new PayHereServiceError(
        500,
        "Admin payment repository handler is not configured",
      );
    }

    return deps.listAdminPayments(query);
  };

  return {
    createPaymentSession,
    handleNotification,
    confirmClientPayment,
    getOrderPaymentStatus,
    listCustomerOrdersForCheckout,
    createSandboxDemoOrder,
    listAdminPayments,
  };
};

export const payHereService = createPayHereService();
