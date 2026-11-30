import { useEffect, useId, useMemo, useRef, type ReactNode } from "react";
import type { ClientItem } from "@wardrobe/shared";
import { GarmentArt, inferArt } from "./art/index.ts";
import { availabilityWord, isAvailable } from "./format.ts";
import { dismissToast, useApp } from "./store.ts";

/* --------------------------------------------------------------- icons */

const ICONS: Record<string, string> = {
  // Care symbols: the app's whole state vocabulary.
  hanger: "M12 7.2V6.6c0-.5.3-.8.7-1.1.6-.4 1.1-.9 1.1-1.7A1.8 1.8 0 0 0 12 2a1.8 1.8 0 0 0-1.8 1.8M12 7.2 3.4 14c-.8.6-.4 1.8.6 1.8h16c1 0 1.4-1.2.6-1.8L12 7.2",
  tub: "M3 9.5l2 8.7c.1.5.6.8 1 .8h12c.4 0 .9-.3 1-.8l2-8.7M3.6 9.6c1.4 1.1 2.8 1.1 4.2 0 1.4-1.1 2.8-1.1 4.2 0 1.4 1.1 2.8 1.1 4.2 0 1.4-1.1 2.8-1.1 4.2 0",
  shirt: "M9 3.5 4 6l1.8 4.2L8 9.4V20h8V9.4l2.2.8L20 6l-5-2.5a3 3 0 0 1-6 0z",
  refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4v4.5h-4.5",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  back: "M15 18l-6-6 6-6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  x: "M6 6l12 12M18 6L6 18",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  offline: "M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.2-1.7M2 8.8a15 15 0 0 1 4.2-2.7M22 8.8A15 15 0 0 0 10.7 5M12 20h.01",
  chevron: "M9 18l6-6-6-6",
  swap: "M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4",
};

export function Icon({ name, size = 22, label, className }: { name: string; size?: number; label?: string; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      <path d={ICONS[name] ?? ""} />
    </svg>
  );
}

/* ------------------------------------------------------------ garments */

/** Decorative by default: callers always show the item's name as text next to it. */
export function ItemArt({ item, size = 56, id, labelled = false }: { item: ClientItem | undefined; size?: number; id?: string; labelled?: boolean }) {
  const spec = useMemo(
    () =>
      inferArt({
        description: item?.description ?? "",
        category: item?.category ?? "",
        slot: item?.state.slot ?? null,
        artType: item?.extras?.artType ?? null,
        artColor: item?.extras?.artColor ?? null,
      }),
    [item?.description, item?.category, item?.state.slot, item?.extras?.artType, item?.extras?.artColor],
  );
  return (
    <span className="art" style={{ width: size, height: size, display: "inline-flex" }} aria-hidden={labelled ? undefined : true}>
      <GarmentArt spec={spec} size={size} title={`Illustration of ${item?.description ?? id ?? "item"} (not a photo)`} />
    </span>
  );
}

/**
 * Binary availability control drawn as a care symbol: hanger = on the rack (available),
 * washtub = in the wash. Unconfirmed items show a dashed hanger and count as not available.
 */
export function CareToggle({ item, name, onToggle, disabled }: { item: ClientItem; name: string; onToggle: (next: boolean) => void; disabled?: boolean }) {
  const available = isAvailable(item);
  const unconfirmed = item.state.availability === "unknown";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={available}
      aria-label={`${name} available`}
      title={availabilityWord(item)}
      className={`care${unconfirmed ? " unconfirmed" : ""}`}
      disabled={disabled || !item.state.active}
      onClick={() => onToggle(!available)}
    >
      <Icon name={available || unconfirmed ? "hanger" : "tub"} size={22} />
    </button>
  );
}

/* ---------------------------------------------------------- primitives */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  small,
}: {
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
  small?: boolean;
}) {
  return (
    <div className={`seg${small ? " small" : ""}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? "on" : ""} disabled={disabled} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Banner({ kind = "info", children, action }: { kind?: "info" | "warn" | "error"; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={`notice${kind === "error" ? " error" : ""}`} role={kind === "error" ? "alert" : "status"}>
      <div className="notice-text">{children}</div>
      {action}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children && <div className="muted">{children}</div>}
      {action && <div className="empty-actions">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <span className="spinner" role="progressbar" aria-label={label} />;
}

/* --------------------------------------------------------- bottom sheet */

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      d.querySelector<HTMLElement>(".sheet-inner")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="sheet-inner" tabIndex={-1}>
          <div className="sheet-grip" aria-hidden />
          <div className="sheet-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <Icon name="x" />
            </button>
          </div>
          <div className="sheet-body">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/* --------------------------------------------------------------- toasts */

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} role={t.kind === "error" ? "alert" : "status"}>
          <span>{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                dismissToast(t.id);
                t.action!.run();
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => dismissToast(t.id)}>
            <Icon name="x" size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
