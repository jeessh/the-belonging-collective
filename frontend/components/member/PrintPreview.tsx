"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { longDate } from "@/lib/time";

/** How long to wait for the sheet's pictures before printing anyway. */
const IMAGE_WAIT_MS = 2500;

/**
 * Print: no preview step — mounting this opens the browser's own print
 * dialog straight away, and closing that dialog (printed or cancelled)
 * calls `onClose`.
 *
 * The paper is a copy of `children`, portalled straight under `<body>` as
 * the `.print-target` (globals.css hides everything else and shows only it
 * on paper; on screen it stays hidden). It waits for the sheet's pictures to
 * load (up to IMAGE_WAIT_MS) so they make it onto the page.
 *
 * (The name is historical: this used to show a "Printing Preview" dialog
 * with Cancel / Print first.)
 */
export function PrintPreview({
  title,
  titleOnPaper = true,
  children,
  onClose,
}: {
  title: string;
  /** No longer shown (there's no preview button); kept so callers don't change. */
  printLabel?: string;
  /** False when `children` already starts with the title, as a program does. */
  titleOnPaper?: boolean;
  children: ReactNode;
  onClose: () => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    let done = false;
    let timer: number | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener("afterprint", finish);
      onCloseRef.current();
    };
    window.addEventListener("afterprint", finish);

    const imgs = [...(sheet.current?.querySelectorAll("img") ?? [])];
    const loaded = Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((r) => {
              img.addEventListener("load", () => r(), { once: true });
              img.addEventListener("error", () => r(), { once: true });
            }),
      ),
    );
    const timeout = new Promise<void>((r) => {
      timer = window.setTimeout(r, IMAGE_WAIT_MS);
    });
    void Promise.race([loaded, timeout]).then(() => {
      if (done) return;
      window.print();
      // Some browsers never fire `afterprint` (or return from print()
      // before it): either way the dialog has closed by now.
      window.setTimeout(finish, 0);
    });
    return () => {
      done = true;
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", finish);
    };
  }, []);

  return createPortal(
    <div ref={sheet} aria-hidden="true" className="print-target print-sheet">
      <header className="print-sheet-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kwhab-logo.png" alt="" className="h-9 w-auto" />
        <span className="text-lg font-medium">The Belonging Collective</span>
        <span className="ml-auto text-base text-fg-muted">
          Printed {longDate(new Date().toISOString())}
        </span>
      </header>
      {titleOnPaper && <h1 className="mb-6 text-3xl font-medium text-fg">{title}</h1>}
      {children}
    </div>,
    document.body,
  );
}
