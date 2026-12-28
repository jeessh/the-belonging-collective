"use client";

import { useEffect, useState } from "react";
import { apiMessage, fetchEventSignUps, type Registration } from "@/lib/api";
import { EmptyRow, Pill, TableCard } from "@/components/AdminTable";

/**
 * Who signed up for an event (its Sign-ups tab), from the member app's Sign
 * up form: name, email, when, and whether they were signed in. Oldest first.
 */
export function SignupsPanel({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<Registration[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchEventSignUps(eventId)
      .then(setRows)
      .catch((e) => {
        setRows([]);
        setError(apiMessage(e, "Couldn't load the sign-ups."));
      });
  }, [eventId]);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-base text-fg-muted">
        {rows ? `${rows.length} ${rows.length === 1 ? "person has" : "people have"} signed up.` : " "}{" "}
        Members sign up with their name and email on the event&apos;s page.
      </p>
      {error && (
        <p role="alert" className="text-base text-danger-fg">
          {error}
        </p>
      )}
      <TableCard caption="Sign-ups" head={["Name", "Email", "Signed up", "Account"]}>
        {rows === null ? (
          <EmptyRow colSpan={4} text="Loading…" />
        ) : rows.length === 0 ? (
          <EmptyRow colSpan={4} text="Nobody has signed up yet." />
        ) : (
          rows.map((row) => (
            <tr key={row.id} className="border-t border-line">
              <td className="px-3 py-3 font-medium text-fg">{row.name}</td>
              <td className="px-3 py-3">
                <a href={`mailto:${row.email}`} className="underline underline-offset-4">
                  {row.email}
                </a>
              </td>
              <td className="px-3 py-3">
                {new Date(row.created_at).toLocaleDateString("en-CA", {
                  month: "short",
                  day: "numeric",
                })}
              </td>
              <td className="px-3 py-3">
                {row.member ? <Pill tone="good">Member</Pill> : <Pill>Guest</Pill>}
              </td>
            </tr>
          ))
        )}
      </TableCard>
    </div>
  );
}
