"use client";

import { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { toastControls } from "@/components/ui/Toast";

export const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

// Accessible dialog shell: focus trap, Esc/backdrop/X to close, focus restore.
// Drawn as the design's Modal Card: large radius, blurred dim backdrop, X top
// right. The X sits last in the DOM so the first control inside still takes
// initial focus.
const SIZE = {
  md: "max-w-lg",
  /** The design's sign-in and form dialogs: 800px wide. */
  form: "max-w-[800px]",
  lg: "max-w-[960px]",
};

/**
 * Is this dialog the one on top? Sheets portal to the end of `<body>`, so
 * the last modal dialog in document order is the one the keyboard belongs
 * to. Every keyboard trap on a dialog should ask this before acting.
 */
export function isTopmostDialog(el: Element | null): boolean {
  if (!el) return false;
  const all = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
  return all[all.length - 1] === el;
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  labelId,
  size = "md",
  closeOutside = false,
  tone = "default",
  snug = false,
  sheet = false,
  closeOnBackdrop = true,
  showClose = true,
  closeTile = false,
  closeClassName = "",
  fixedHeight = false,
}: {
  /** The same height whatever it holds (the event dialog): 760px, or the
      screen less its margin if smaller; longer content scrolls inside, and
      shorter content leaves the button row pinned at the foot. */
  fixedHeight?: boolean;
  /** Extra classes for the × (PrintPreview moves it up into its band). */
  closeClassName?: string;
  /** The × on its own white tile at every size (a phone always has it): for
      a dialog whose picture runs into the top right corner, so the × floats
      over it without taking any room (the event dialog). */
  closeTile?: boolean;
  /** False hides the × (the event dialog, for now): Escape and a click
      outside still close it. */
  showClose?: boolean;
  /** False for a dialog that holds work in progress (sign-up): a click
      outside it doesn't close it — only × , Cancel / Back or Escape do. */
  closeOnBackdrop?: boolean;
  /** A panel that slides up from the bottom of the screen, the full width,
      as tall as it needs to be up to 90% of the screen, scrolling inside;
      its content is centred at the `size` width. The event dialog. */
  sheet?: boolean;
  /** A little less padding (24 / 32px rather than 24 / 48px): the event
      dialog, which has a lot to show. */
  snug?: boolean;
  /**
   * The heading. Pass null when the heading is inside `children` (with
   * `labelId` naming it), as the event dialog does.
   */
  title: React.ReactNode;
  /** The grey line under the heading, in the one style every dialog uses. */
  subtitle?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  /** Optional id override for the heading (defaults to a generated id). */
  labelId?: string;
  /** `form` is the design's sign-in dialog; `lg` its Expanded Card. */
  size?: keyof typeof SIZE;
  /**
   * The design's Expanded Card draws its × as a ring just past the panel's
   * top-right corner. Only from `xl`, where a 960px panel leaves room for
   * it: narrower screens keep the × inside, and a phone sheet has no outside.
   */
  closeOutside?: boolean;
  /**
   * `danger` draws the panel with the danger edge, as the component sheet's
   * un-publish dialog. Only for a confirmation that takes something away
   * (un-publish, remove, revoke, archive) — red has to keep meaning careful.
   */
  tone?: "default" | "danger";
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const generatedId = useId();
  const headingId = labelId ?? generatedId;
  const reduceMotion = useReducedMotion();

  // `data-overflow` while the panel is taller than it can show: only then
  // does its pinned button row get the soft edge (globals.css).
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || typeof ResizeObserver === "undefined") return;
    const check = () => panel.toggleAttribute("data-overflow", panel.scrollHeight > panel.clientHeight + 1);
    const ro = new ResizeObserver(check);
    ro.observe(panel);
    for (const child of Array.from(panel.children)) ro.observe(child);
    check();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    restoreRef.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    // Focus the first focusable control, else the panel itself.
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    // Only the topmost dialog owns the keyboard: a share sheet opened from the
    // event dialog must not have Escape close both, or Tab cycle the one
    // underneath.
    function onKeyDown(e: KeyboardEvent) {
      if (!isTopmostDialog(panel)) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = [
        ...Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => el.offsetParent !== null || el === document.activeElement,
        ),
        ...toastControls(),
      ];
      if (items.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === firstEl || active === panel)) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && active === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // stop background scroll
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      restoreRef.current?.focus?.();
    };
  }, [onClose]);

  return (
    <AnimatePresence>
      {/* On a phone the panel is 16px in from every edge and as tall as
          what it holds — stretched to the full screen, a two-field share
          sheet was mostly empty white. From `sm` it floats in the middle.
          Centred with auto margins rather than `place-items-center`, which
          would push the top of a panel taller than the screen out of reach. */}
      <div
        className={
          sheet
            ? "fixed inset-0 z-30 flex flex-col items-center justify-end bg-fg/40 backdrop-blur-sm sm:px-4"
            : "fixed inset-0 z-30 flex flex-col items-center overflow-y-auto bg-fg/40 p-4 backdrop-blur-sm sm:py-8"
        }
        onMouseDown={(e) => {
          if (closeOnBackdrop && e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={headingId}
          tabIndex={-1}
          initial={
            reduceMotion
              ? false
              : sheet
                ? { y: "100%" }
                : { opacity: 0, scale: 0.96, y: 12 }
          }
          animate={sheet ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
          exit={reduceMotion ? undefined : sheet ? { y: "100%" } : { opacity: 0, scale: 0.98 }}
          transition={
            sheet
              ? { type: "spring", stiffness: 260, damping: 32 }
              : { type: "spring", stiffness: 300, damping: 28 }
          }
          className={
            sheet
              ? `relative max-h-[90dvh] w-full ${SIZE[size]} shrink-0 overflow-y-auto rounded-t-[16px] border border-b-0 ${tone === "danger" ? "border-danger-border" : "border-line"} bg-surface px-4 pt-3 shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.25)] outline-none sm:px-8`
              : // Never taller than the screen: the panel scrolls inside,
                // and its button row (`.modal-footer`, globals.css) stays
                // pinned to its foot. `--modal-pad` is the padding, so the
                // footer can reach the panel's edges.
                `modal-panel relative my-auto max-h-[calc(100dvh-2rem)] ${fixedHeight ? "flex h-[min(760px,calc(100dvh-2rem))] flex-col sm:h-[min(760px,calc(100dvh-4rem))]" : ""} w-full ${SIZE[size]} shrink-0 overflow-y-auto rounded-card border ${tone === "danger" ? "border-danger-border" : "border-line"} bg-surface p-6 shadow-lift outline-none [--modal-pad:24px] sm:max-h-[calc(100dvh-4rem)] ${snug ? "sm:p-8 sm:[--modal-pad:32px]" : "sm:p-12 sm:[--modal-pad:48px]"}`
          }
        >
          {sheet && (
            // The sheet's handle: says "this came up from the bottom".
            <span aria-hidden="true" className="mx-auto mb-5 block h-1.5 w-12 rounded-full bg-line" />
          )}
          <div className={sheet ? "relative w-full" : "modal-body contents"}>
          {title == null ? null : typeof title === "string" ? (
            <h2
              id={headingId}
              className="pr-12 text-2xl font-medium text-fg sm:text-3xl"
            >
              {title}
            </h2>
          ) : (
            <div id={headingId} className="pr-12">
              {title}
            </div>
          )}
          {subtitle && (
            <p className="mt-2 text-lg text-fg-muted">{subtitle}</p>
          )}
          {children}
          </div>
          {/* Centred on the padding corner, as the sheet draws the ×. */}
          {showClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            // On a phone the picture runs under the ×, so it sits on its own
            // white tile with a soft edge, readable over any photo.
            className={`absolute right-4 top-4 z-20 grid size-11 place-items-center rounded-control text-fg-icon hover:bg-surface-subtle max-sm:border max-sm:border-line max-sm:bg-surface max-sm:shadow-[0_2px_8px_rgba(0,0,0,0.15)] sm:right-[26px] sm:top-[26px] ${
              closeTile ? "border border-line bg-surface shadow-[0_2px_8px_rgba(0,0,0,0.15)] hover:bg-surface-subtle" : ""
            } ${closeClassName} ${
              closeOutside && !sheet
                ? "xl:-right-[76px] xl:top-0 xl:size-[52px] xl:rounded-full xl:border xl:border-line xl:bg-surface"
                : ""
            }`}
          >
            <X aria-hidden="true" className="size-7" />
          </button>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
