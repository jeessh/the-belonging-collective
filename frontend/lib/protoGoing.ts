"use client";

import { useCallback, useState } from "react";

const KEY = "tbc.proto_going";

function read(): Set<string> {
  try {
    const raw = window.localStorage.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

/**
 * PROTOTYPE (event-as-page experiment): which events this browser has
 * signed up for ("going"), as opposed to only saved for later. Nothing
 * reaches the server — a real version needs a going / saved status on the
 * attendance row. Kept in localStorage (try/catch) so it survives a reload.
 */
export function useProtoGoing() {
  const [ids, setIds] = useState<Set<string>>(() =>
    typeof window === "undefined" ? new Set() : read(),
  );
  const write = useCallback((next: Set<string>) => {
    setIds(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify([...next]));
    } catch {
      // Storage refused: it lasts until reload.
    }
  }, []);
  const mark = useCallback(
    (id: string, on: boolean) => {
      const next = new Set(read());
      if (on) next.add(id);
      else next.delete(id);
      write(next);
    },
    [write],
  );
  return { goingIds: ids, markGoing: mark };
}
