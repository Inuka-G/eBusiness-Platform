export interface CreatePaymentInput {
  orderId: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
}

export interface ConfirmClientPaymentInput {
  orderId: string;
  paymentId?: string;
}

export interface PayHereNotifyInput {
  merchant_id: string;
  order_id: string;
  payment_id: string;
  payhere_amount: string;
  payhere_currency: string;
  status_code: string;
  md5sig: string;
  method?: string;
  status_message?: string;
  custom_1?: string;
  custom_2?: string;
}

export class PaymentValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "PaymentValidationError";
  }
}

const readOptionalString = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const readRequiredString = (value: unknown, fieldName: string): string => {
  const parsed = readOptionalString(value);
  if (!parsed) {
    throw new PaymentValidationError(`${fieldName} is required`);
  }
  return parsed;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
const MD5_HEX_PATTERN = /^[a-fA-F0-9]{32}$/;

export const validateCreatePaymentInput = (
  body: unknown,
): CreatePaymentInput => {
  if (!body || typeof body !== "object") {
    throw new PaymentValidationError("Request body must be a JSON object");
  }

  const raw = body as Record<string, unknown>;
  const orderId = readRequiredString(raw.orderId, "orderId");
  const email = readOptionalString(raw.email);

  if (email && !EMAIL_PATTERN.test(email)) {
    throw new PaymentValidationError("Please provide a valid email address");
  }

  return {
    orderId,
    firstName: readOptionalString(raw.firstName),
    lastName: readOptionalString(raw.lastName),
    email,
    phone: readOptionalString(raw.phone),
    address: readOptionalString(raw.address),
    city: readOptionalString(raw.city),
    country: readOptionalString(raw.country),
  };
};

export const validatePayHereNotifyInput = (
  body: unknown,
): PayHereNotifyInput => {
  if (!body || typeof body !== "object") {
    throw new PaymentValidationError("Notification payload is required");
  }

  const raw = body as Record<string, unknown>;
  const merchant_id = readRequiredString(raw.merchant_id, "merchant_id");
  const order_id = readRequiredString(raw.order_id, "order_id");
  const payment_id = readRequiredString(raw.payment_id, "payment_id");
  const payhere_amount = readRequiredString(
    raw.payhere_amount,
    "payhere_amount",
  );
  const payhere_currency = readRequiredString(
    raw.payhere_currency,
    "payhere_currency",
  ).toUpperCase();
  const status_code = readRequiredString(
    raw.status_code !== undefined && raw.status_code !== null
      ? String(raw.status_code)
      : undefined,
    "status_code",
  );
  const md5sig = readRequiredString(raw.md5sig, "md5sig");

  if (!AMOUNT_PATTERN.test(payhere_amount) || Number(payhere_amount) <= 0) {
    throw new PaymentValidationError("Invalid payhere_amount format");
  }

  if (!/^-?\d+$/.test(status_code)) {
    throw new PaymentValidationError("Invalid status_code format");
  }

  if (!MD5_HEX_PATTERN.test(md5sig)) {
    throw new PaymentValidationError("Invalid md5sig format");
  }

  return {
    merchant_id,
    order_id,
    payment_id,
    payhere_amount,
    payhere_currency,
    status_code,
    md5sig,
    method: readOptionalString(raw.method),
    status_message: readOptionalString(raw.status_message),
    custom_1: readOptionalString(raw.custom_1),
    custom_2: readOptionalString(raw.custom_2),
  };
};

export const validateOrderIdParam = (orderId: unknown): string => {
  return readRequiredString(orderId, "orderId");
};

export const validateConfirmClientPaymentInput = (
  body: unknown,
): ConfirmClientPaymentInput => {
  if (!body || typeof body !== "object") {
    throw new PaymentValidationError("Request body must be a JSON object");
  }

  const raw = body as Record<string, unknown>;
  return {
    orderId: readRequiredString(raw.orderId, "orderId"),
    paymentId: readOptionalString(raw.paymentId),
  };
};

const VALID_PAYMENT_STATUSES = [
  "PENDING",
  "PAID",
  "PARTIAL",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
] as const;

const VALID_PAYMENT_METHODS = [
  "CASH",
  "BANK_TRANSFER",
  "CARD",
  "ONLINE",
] as const;

export type ValidPaymentStatus = (typeof VALID_PAYMENT_STATUSES)[number];
export type ValidPaymentMethod = (typeof VALID_PAYMENT_METHODS)[number];

export interface AdminPaymentsQueryInput {
  status?: ValidPaymentStatus;
  method?: ValidPaymentMethod;
  q?: string;
  page: number;
  pageSize: number;
}

const parsePositiveInt = (
  value: unknown,
  fallback: number,
  fieldName: string,
  max: number,
): number => {
  const raw = readOptionalString(value);
  if (!raw) return fallback;
  if (!/^\d+$/.test(raw)) {
    throw new PaymentValidationError(`${fieldName} must be a positive integer`);
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new PaymentValidationError(`${fieldName} must be at least 1`);
  }
  if (parsed > max) {
    throw new PaymentValidationError(`${fieldName} must be at most ${max}`);
  }
  return parsed;
};

export const validateAdminPaymentsQuery = (
  query: unknown,
): AdminPaymentsQueryInput => {
  const raw =
    query && typeof query === "object"
      ? (query as Record<string, unknown>)
      : {};

  const statusRaw = readOptionalString(raw.status)?.toUpperCase();
  let status: ValidPaymentStatus | undefined;
  if (statusRaw && statusRaw !== "ALL") {
    if (
      !VALID_PAYMENT_STATUSES.includes(statusRaw as ValidPaymentStatus)
    ) {
      throw new PaymentValidationError(`Invalid payment status: ${statusRaw}`);
    }
    status = statusRaw as ValidPaymentStatus;
  }

  const methodRaw = readOptionalString(raw.method)?.toUpperCase();
  let method: ValidPaymentMethod | undefined;
  if (methodRaw && methodRaw !== "ALL") {
    if (
      !VALID_PAYMENT_METHODS.includes(methodRaw as ValidPaymentMethod)
    ) {
      throw new PaymentValidationError(`Invalid payment method: ${methodRaw}`);
    }
    method = methodRaw as ValidPaymentMethod;
  }

  const q = readOptionalString(raw.q);
  if (q && q.length > 100) {
    throw new PaymentValidationError("Search query must be at most 100 characters");
  }

  return {
    status,
    method,
    q,
    page: parsePositiveInt(raw.page, 1, "page", 10000),
    pageSize: parsePositiveInt(raw.pageSize, 25, "pageSize", 100),
  };
};
