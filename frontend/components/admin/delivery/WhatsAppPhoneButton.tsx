"use client";

export function normalizeWhatsAppDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  if (!trimmed) return null;

  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length === 10) {
    digits = `94${digits.slice(1)}`;
  } else if (digits.length === 9 && digits.startsWith("7")) {
    digits = `94${digits}`;
  }

  return digits.length >= 7 ? digits : null;
}

export function buildWhatsAppHref(
  phone: string | null | undefined,
  message?: string,
): string | null {
  const digits = normalizeWhatsAppDigits(phone);
  if (!digits) return null;
  const base = `https://wa.me/${digits}`;
  if (!message?.trim()) return base;
  return `${base}?text=${encodeURIComponent(message.trim())}`;
}

export function WhatsAppPhoneInline({
  phone,
  customerName,
  orderNumber,
  fallback = "Not provided",
}: {
  phone: string | null | undefined;
  customerName?: string;
  orderNumber?: string;
  fallback?: string;
}) {
  const trimmed = phone?.trim();
  if (!trimmed) {
    return <span className="text-on-surface-variant">{fallback}</span>;
  }

  const greeting = customerName ? `Hello ${customerName}` : "Hello";
  const orderText = orderNumber
    ? ` regarding your Hasi's Home Made order ${orderNumber}`
    : " from Hasi's Home Made";
  const href = buildWhatsAppHref(trimmed, `${greeting},${orderText}.`);

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="tabular-nums">{trimmed}</span>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
          title={`Message ${trimmed} on WhatsApp`}
          aria-label={`Message ${trimmed} on WhatsApp`}
          className="inline-flex items-center gap-1 rounded-full border border-[#25D366]/45 bg-[#25D366]/15 px-2 py-0.5 text-[11px] font-bold text-[#128C7E] transition-colors hover:bg-[#25D366]/25"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3 w-3 shrink-0 fill-current"
            aria-hidden="true"
          >
            <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.77.46 3.5 1.34 5.02L2 22l5.09-1.33a10 10 0 0 0 4.95 1.3h.01c5.53 0 10.02-4.49 10.02-10.02A9.97 9.97 0 0 0 12.04 2Zm5.83 14.23c-.25.7-1.45 1.34-2 1.42-.51.08-1.17.11-1.88-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.37-5.15-4.57-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.05-2.52.28-.3.61-.38.81-.38.2 0 .41.01.58.02.19.01.44-.07.69.53.25.6.86 2.09.94 2.24.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.17-.32.39-.45.52-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.1 1.17 1.04 2.15 1.36 2.45 1.51.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.28.1 1.75.82 2.05.97.3.15.5.22.58.35.07.12.07.72-.18 1.42Z" />
          </svg>
          <span>WhatsApp</span>
        </a>
      )}
    </span>
  );
}
