"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * "Did you register? Save it too?" — asked when the member comes back from
 * an organizer's own registration page (opened in a new tab).
 *
 * `arm(item)` before sending them off; once the page has been left (hidden
 * or blurred) and they come back to it, `returned` is that item, until
 * `clear()`. Coming back without having left (a popup blocker kept them
 * here) never asks.
 */
export function useReturnPrompt<T>() {
  const armed = useRef<T | null>(null);
  const left = useRef(false);
  const [returned, setReturned] = useState<T | null>(null);

  useEffect(() => {
    const away = () => {
      if (armed.current) left.current = true;
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      if (!armed.current || !left.current) return;
      setReturned(armed.current);
      armed.current = null;
      left.current = false;
    };
    const onVisibility = () =>
      document.visibilityState === "hidden" ? away() : back();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", away);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", away);
      window.removeEventListener("focus", back);
    };
  }, []);

  const arm = useCallback((item: T) => {
    armed.current = item;
    left.current = false;
  }, []);
  const clear = useCallback(() => setReturned(null), []);

  return { arm, returned, clear };
}
