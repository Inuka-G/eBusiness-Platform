import { QUEUE_STATUSES, statusLabels, type QueueStatus } from "./orderPresentation";

export function OrderStatusTabs({ status, counts, onSelect, categories = QUEUE_STATUSES, labels }: {
  status: QueueStatus;
  counts: Partial<Record<QueueStatus, number | null>>;
  onSelect: (status: QueueStatus) => void;
  categories?: readonly QueueStatus[];
  labels?: Partial<Record<QueueStatus, string>>;
}) {
  return (
    <nav aria-label="Order status" className="flex flex-wrap gap-2.5">
      {categories.map((category) => {
        const active = status === category;
        const count = counts[category];
        const label = labels?.[category] ?? statusLabels[category];
        const hint = count === null ? "count unavailable" : count === undefined ? "count loading" : `${count} orders`;
        return (
          <button
            key={category}
            type="button"
            aria-pressed={active}
            aria-label={`${label} (${hint})`}
            onClick={() => onSelect(category)}
            className={`min-h-11 rounded-full px-5 py-2.5 font-label text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              active ? "bg-primary text-white hover:bg-primary-container" :
                "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            {label} ({count ?? "—"})
          </button>
        );
      })}
    </nav>
  );
}
