/** How often a program repeats. Mirrors app/core/recurrence.py. */
export type Frequency = "once" | "weekly" | "biweekly" | "monthly" | "annual";

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: "once", label: "One time" },
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every other week" },
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annually" },
];

/**
 * How a card says a program comes back — "Weekly (Fridays)", "Monthly (last
 * Saturday)".
 *
 * The feed shows one card per program at its next date, so this is what tells
 * a member the date they're looking at isn't the only one. Passed through as
 * the agency wrote it (events.recurrence is a phrase, not the Frequency enum),
 * because "Weekly (Fridays)" answers "can I make it?" and "weekly" doesn't.
 *
 * A one-time program stores no phrase and gets none: not repeating is the
 * default expectation, and saying so would be interface text explaining itself.
 */
export function repeatLabel(recurrence?: string | null): string | null {
  const label = recurrence?.trim();
  return label ? label : null;
}

/**
 * The event form's repeat menu, named for the date picked, as a calendar app
 * does: "Does not repeat", "Weekly on Tuesday", "Every other Tuesday",
 * "Monthly on the 29th", "Annually on December 29" — plainly "Weekly" etc.
 * until there's a date. Monthly is the same day of the month
 * (app/core/recurrence.py). `date` is "YYYY-MM-DD".
 */
export function repeatChoiceLabel(freq: Frequency, date: string): string {
  if (freq === "once") return "Does not repeat";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return FREQUENCIES.find((f) => f.value === freq)?.label ?? freq;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  const weekday = d.toLocaleDateString("en-CA", { weekday: "long" });
  const n = d.getDate();
  const suffix =
    n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th";
  return {
    weekly: `Weekly on ${weekday}`,
    biweekly: `Every other ${weekday}`,
    monthly: `Monthly on the ${n}${suffix}`,
    annual: `Annually on ${d.toLocaleDateString("en-CA", { month: "long", day: "numeric" })}`,
  }[freq];
}
