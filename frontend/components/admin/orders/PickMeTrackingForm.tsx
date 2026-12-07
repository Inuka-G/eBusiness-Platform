import { getDemoOrderPolicy, validateDemoTrackingUrl } from "@/lib/api/orders.mock";
import { MAX_TRACKING_URL_LENGTH, type OrderDetails } from "@/types/order";
import { safeTrackingHref, statusLabels } from "./orderPresentation";

export function PickMeTrackingForm({ order, draft, demoMode, busy, onChange, onSave }: {
  order: OrderDetails;
  draft?: string;
  demoMode: boolean;
  busy: boolean;
  onChange?: (value: string) => void;
  onSave?: (url: string) => void;
}) {
  const savedLink = safeTrackingHref(order.pickMeTrackingUrl);
  const { canEditTracking, hasCustomHandoff } = getDemoOrderPolicy(order);
  const enabled = demoMode && canEditTracking && hasCustomHandoff;
  const input = draft ?? order.pickMeTrackingUrl ?? "";
  let url: string | undefined;
  let error: string | undefined;
  if (enabled && (input || draft !== undefined)) {
    try {
      url = validateDemoTrackingUrl(input);
    } catch (issue) {
      error = !input.trim() && order.pickMeTrackingUrl ? "Clearing an existing tracking link is unavailable."
        : issue instanceof Error ? issue.message : "Enter a valid tracking URL.";
    }
  }

  return (
    <section aria-labelledby="pickme-tracking-heading" className="border-t border-outline-variant/40 pt-4">
      <h3 id="pickme-tracking-heading" className="mb-2 font-headline text-2xl font-bold text-on-surface">PickMe Flash tracking</h3>
      <p className="text-sm text-on-surface-variant">Delivery stage: {statusLabels[order.status]}</p>
      {savedLink ? (
        <a href={savedLink} target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-block break-all text-sm font-bold text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          {savedLink}<span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : <p className="mt-2 text-sm text-on-surface-variant">{order.pickMeTrackingUrl ? "Saved tracking link is invalid." : "No tracking link saved."}</p>}
      <form noValidate aria-busy={busy} className="mt-4 space-y-2" onSubmit={(event) => {
        event.preventDefault();
        if (enabled && !busy && url) onSave?.(url);
      }}>
        <label htmlFor="pickme-tracking-url" className="block text-sm font-bold text-on-surface">PickMe Flash tracking URL</label>
        <input id="pickme-tracking-url" type="url" inputMode="url" value={input}
          disabled={!enabled || busy} required autoComplete="off" maxLength={MAX_TRACKING_URL_LENGTH}
          onChange={(event) => onChange?.(event.target.value)}
          aria-invalid={Boolean(error)} aria-describedby={error ? "pickme-tracking-help pickme-tracking-error" : "pickme-tracking-help"}
          className="min-h-11 w-full min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-admin-mono text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60" />
        <p id="pickme-tracking-help" className="text-xs text-on-surface-variant">
          {demoMode ? "Use a synthetic link such as https://pickme.example/tracking/demo." : "Use the courier’s HTTPS link when live tracking updates are enabled."}
        </p>
        {error && <p id="pickme-tracking-error" role="status" className="text-sm text-error">{error}</p>}
        <button type="submit" disabled={!enabled || busy || !url} aria-describedby="pickme-save-note"
          className="min-h-11 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white enabled:hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60">
          {busy ? "Saving…" : "Save Tracking Link"}
        </button>
        <p id="pickme-save-note" className="text-xs text-on-surface-variant">
          {!demoMode ? "Live tracking updates are unavailable."
            : !canEditTracking ? "Tracking edits are unavailable at this delivery stage."
              : !hasCustomHandoff ? "The demo custom-order handoff is unavailable."
                : "Saving the link keeps the current order status."}
        </p>
      </form>
    </section>
  );
}
