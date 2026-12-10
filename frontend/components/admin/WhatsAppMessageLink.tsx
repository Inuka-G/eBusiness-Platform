import { whatsappDraftHref } from "@/lib/notifications/whatsapp";

export function WhatsAppMessageLink({
  phone,
  message,
  label = "Send via WhatsApp",
}: {
  phone: string | null;
  message: string;
  label?: string;
}) {
  const href = whatsappDraftHref(phone, message);
  if (!href) {
    return <p className="text-sm text-on-surface-variant">A valid customer phone number is needed to open WhatsApp.</p>;
  }

  return (
    <div>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-lg">chat</span>
        {label}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <p className="mt-1 text-xs text-on-surface-variant">Review the draft and tap Send in WhatsApp.</p>
    </div>
  );
}
