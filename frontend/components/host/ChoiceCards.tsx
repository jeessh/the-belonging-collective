"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type Choice<T extends string> = {
  id: T;
  title: string;
  detail: string;
  Icon: LucideIcon;
  /** A field that belongs to the choice (the sign-up link), shown in the
   *  card under `detail`, chosen or not. One line, 34px; put
   *  messages outside the card. Focusing it should choose the option. */
  extra?: ReactNode;
};

/** Two (or more) cards, one chosen — a radio group drawn as cards. */
export function ChoiceCards<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: readonly Choice<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-col gap-2">
        {options.map((o) => {
          const on = value === o.id;
          return (
            <label
              key={o.id}
              className={`flex cursor-pointer gap-3 rounded-card border p-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-border ${
                on ? "border-primary-border bg-primary-soft" : "border-line-card hover:border-line"
              }`}
            >
              <input
                type="radio"
                name={name}
                className="sr-only"
                checked={on}
                onChange={() => onChange(o.id)}
              />
              <o.Icon aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-base font-medium text-fg">{o.title}</span>
                {o.extra ? (
                  // The subtext, then always the field (one line, 34px),
                  // chosen or not — so the card never changes height;
                  // focusing it should choose it.
                  <>
                    <span className="text-sm text-fg-muted">{o.detail}</span>
                    <span className="mt-1 flex h-[34px] items-center">{o.extra}</span>
                  </>
                ) : (
                  <span className="text-sm text-fg-muted">{o.detail}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

