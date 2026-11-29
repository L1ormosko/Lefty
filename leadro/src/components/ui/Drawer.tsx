"use client";

import { useId, type ReactNode } from "react";
import { Overlay } from "./Overlay";
import { buttonClass, cx } from "./cx";
import { CloseIcon } from "./icons";

export interface DrawerProps {
  open: boolean;
  /** See `OverlayProps.dir`; normally omitted. */
  dir?: "ltr" | "rtl";
  onClose: () => void;
  title: string;
  closeLabel: string;
  /** Edge the drawer attaches to. Logical, so "end" is the left edge in RTL. */
  side?: "start" | "end";
  /** Line under the title (number, status badge). */
  subtitle?: ReactNode;
  /** `wide` (576 px) for detail views with a timeline; default 448 px. */
  width?: "default" | "wide";
  children?: ReactNode;
  footer?: ReactNode;
}

/** Side panel for detail views and long forms; same modal behaviour as Dialog. */
export function Drawer({ open, dir, onClose, title, subtitle, width = "default", closeLabel, side = "end", children, footer }: DrawerProps) {
  const titleId = useId();
  return (
    <Overlay
      open={open}
      dir={dir}
      onClose={onClose}
      labelledBy={titleId}
      backdropClassName="fixed inset-0 z-50 bg-ink/30"
      panelClassName={cx(
        "absolute inset-y-0 flex w-full flex-col bg-surface shadow-overlay focus:outline-none", width === "wide" ? "max-w-xl" : "max-w-md",
        side === "end" ? "end-0" : "start-0",
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold text-ink">
            {title}
          </h2>
          {subtitle ? <div className="mt-1 text-sm text-ink-muted">{subtitle}</div> : null}
        </div>
        <button type="button" onClick={onClose} aria-label={closeLabel} className={buttonClass("ghost", "sm")}>
          <CloseIcon />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</div> : null}
    </Overlay>
  );
}
