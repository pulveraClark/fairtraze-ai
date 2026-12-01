// Short dates for the admin user list: "Nov 23", with the year only when it is not the current year.

/** "Nov 23" this year, "Nov 23, 2025" otherwise, "Never" when there is no date. Local time, like the rest of the list. */
export function formatShortDate(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Never";
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString("en-US", sameYear
    ? { month: "short", day: "numeric" }
    : { month: "short", day: "numeric", year: "numeric" });
}

/** Full date for a title attribute and the phone details ("Nov 23, 2026"); "Never" when there is no date. */
export function formatFullDate(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Never";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
