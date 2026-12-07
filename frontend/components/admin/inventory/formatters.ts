export const formatLKR = (amount: number): string =>
  new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);

export const formatQty = (value: number): string =>
  new Intl.NumberFormat("en-LK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(Number.isFinite(value) ? value : 0);

export const formatDate = (isoString: string): string => {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-LK", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  }).format(date);
};

export const formatDateTime = (isoString: string): string => {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-LK", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

/**
 * Formats a compact human-readable batch reference matching the Stitch design
 * (e.g. `Batch #B-2612-A3F1`) from the batch purchase date and cuid suffix.
 */
export const formatBatchCode = (id: string, purchaseDate: string): string => {
  const date = new Date(purchaseDate);
  const yy = Number.isNaN(date.getTime())
    ? "00"
    : String(date.getFullYear()).slice(-2);
  const mm = Number.isNaN(date.getTime())
    ? "00"
    : String(date.getMonth() + 1).padStart(2, "0");
  const suffix = id.slice(-4).toUpperCase();
  return `Batch #B-${yy}${mm}-${suffix}`;
};

export const toDateInputValue = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const isValidTwoDecimalInput = (value: string): boolean => {
  return value === "" || /^\d*(\.\d{0,2})?$/.test(value);
};

export const formatTwoDecimalNumber = (value: number): string => {
  if (!Number.isFinite(value)) return "0";
  return String(Math.round(value * 100) / 100);
};

export const roundCents = (value: number): number => {
  return Math.round(value * 100) / 100;
};
