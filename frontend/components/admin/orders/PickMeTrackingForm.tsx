import { useState } from "react";
import type { OrderDetails } from "@/types/order";
import { safeTrackingHref, statusLabels } from "./orderPresentation";

const maxUrlLength = 2048;

export function PickMeTrackingForm({ order }: { order: OrderDetails }) {
  const [draft, setDraft] = useState(order.pickMeTrackingUrl ?? "");
  const savedLink = safeTrackingHref(order.pickMeTrackingUrl);
  const eligible = order.status === "READY_FOR_DELIVERY" || order.status === "OUT_FOR_DELIVERY";
  const value = draft.trim();
  const error = value.length > maxUrlLength ? "Use at most 2,048 characters."
    : value && !safeTrackingHref(value) ? "Enter an absolute HTTPS URL without credentials."
      : !value && order.pickMeTrackingUrl ? "Clearing an existing tracking link is unavailable." : null;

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
      <div className="mt-4 space-y-2">
        <label htmlFor="pickme-tracking-url" className="block text-sm font-bold text-on-surface">PickMe Flash tracking URL</label>
        <input id="pickme-tracking-url" type="url" inputMode="url" value={draft}
          disabled={!eligible} autoComplete="off" maxLength={maxUrlLength}
          onChange={(event) => setDraft(event.target.value)}
          aria-invalid={Boolean(error)} aria-describedby={error ? "pickme-tracking-help pickme-tracking-error" : "pickme-tracking-help"}
          className="min-h-11 w-full min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-admin-mono text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60" />
        <p id="pickme-tracking-help" className="text-xs text-on-surface-variant">
          Use the courier&apos;s HTTPS link. The server will check the hostname when saving is enabled.
        </p>
        {error && <p id="pickme-tracking-error" role="status" className="text-sm text-error">{error}</p>}
        <button type="button" disabled aria-describedby="pickme-save-note"
          className="min-h-11 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white opacity-60">
          Save Tracking Link
        </button>
        <p id="pickme-save-note" className="text-xs text-on-surface-variant">
          {eligible ? "Saving is disabled in this read-only view." : "Tracking edits are unavailable at this delivery stage."}
        </p>
      </div>
    </section>
  );
}
