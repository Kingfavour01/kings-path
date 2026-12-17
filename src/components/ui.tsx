"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ATTR_META, type AttributeKey } from "@/lib/types";

export const ATTR_COLORS: Record<AttributeKey, string> = {
  CONF: "#d9a05b",
  STR: "#d36855",
  SKL: "#7d9cc0",
  KNO: "#ab8fd4",
  CHA: "#85ad72",
};

export function AttrChip({ attr, weight }: { attr: AttributeKey; weight?: number }) {
  const color = ATTR_COLORS[attr];
  // The full attribute name is printed, not hidden behind a hover tooltip, so touch and screen-reader users get it too.
  return (
    <span className="chip" style={{ borderColor: `${color}66`, color, background: `${color}14` }} title={`${ATTR_META[attr].name} · ${ATTR_META[attr].virtue}`}>
      {ATTR_META[attr].name}
      {weight !== undefined && weight < 1 ? ` ${Math.round(weight * 100)}%` : ""}
    </span>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  return (
    <div className="bar-track">
      <div className="bar-fill h-full rounded-full transition-all" style={{ width: `${Math.max(2, Math.min(100, value * 100))}%`, background: color ? `linear-gradient(90deg, ${color}88, ${color})` : undefined }} />
    </div>
  );
}

export function Ring({ value, size = 132, stroke = 10, children, color = "#c8a55e" }: { value: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#261e15" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

const VERDICT_STYLES: Record<string, { label: string; cls: string }> = {
  approved: { label: "Approved", cls: "chip-ok" },
  adjusted: { label: "Adjusted", cls: "chip-gold" },
  rejected: { label: "Rejected", cls: "chip-danger" },
  needs_detail: { label: "Needs detail", cls: "chip-ember" },
};

export function VerdictChip({ verdict }: { verdict: string }) {
  const v = VERDICT_STYLES[verdict] ?? { label: verdict, cls: "" };
  return <span className={`chip ${v.cls}`}>{v.label}</span>;
}

export const CADENCE_LABEL: Record<string, string> = {
  daily: "Daily",
  weekly: "Weekly",
  long_term: "Long-term",
  challenge: "Challenge",
  special: "Omen",
};

export function CadenceChip({ cadence }: { cadence: string }) {
  return <span className={`chip ${cadence === "special" ? "chip-ember" : cadence === "challenge" ? "chip-gold" : ""}`}>{CADENCE_LABEL[cadence] ?? cadence}</span>;
}

export function PageHeader({ eyebrow, title, sub, right }: { eyebrow?: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 border-b border-line pb-4 sm:mb-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div>
          {eyebrow && (
            <p className="eyebrow mb-1.5 flex items-center gap-2">
              <span className="inline-block h-px w-6 bg-brass/70" aria-hidden="true" />
              {eyebrow}
            </p>
          )}
          <h1 className="display text-[1.65rem] font-semibold leading-tight text-ink sm:text-4xl">{title}</h1>
          {sub && <p className="mt-1.5 max-w-2xl text-[0.82rem] leading-relaxed text-muted sm:mt-2 sm:text-sm">{sub}</p>}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="plate px-5 py-8 text-center">
      <p className="display text-lg text-ink">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{children}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  sheet = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** sheet: docked to the bottom of the screen (mobile "More" menu). */
  sheet?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const previous = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      previous.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
      previous.current?.focus?.();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={
        sheet
          ? "sheet-dialog w-full max-w-lg overflow-hidden border border-line bg-panel text-ink shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
          : "m-auto w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl border border-line bg-panel text-ink shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      }
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`fade-in max-h-[85vh] overflow-y-auto overscroll-contain ${sheet ? "px-4 pb-5 pt-3" : "p-5"}`}>
        <div className={`flex items-center justify-between gap-4 ${sheet ? "mb-2 px-1 pt-1" : "mb-4 items-start"}`}>
          <h2 className={`display text-ink ${sheet ? "text-xl" : "text-2xl"}`}>{title}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-muted" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-brass border-t-transparent" aria-hidden="true" />
      {label}
    </div>
  );
}

export function fmtDate(iso: string | undefined, timezone: string, withTime = false): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function timeLeft(iso: string | undefined, nowIso: string): string {
  if (!iso) return "";
  const ms = Date.parse(iso) - Date.parse(nowIso);
  if (ms <= 0) return "expired";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h left`;
  if (h > 0) return `${h}h ${m}m left`;
  return `${Math.max(1, m)}m left`;
}
