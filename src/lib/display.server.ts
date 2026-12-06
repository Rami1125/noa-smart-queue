import { db } from "./core.server";

export type DisplayState =
  | { ok: false }
  | {
      ok: true;
      branchName: string;
      lastEventId: number;
      current: { ticketNumber: number; counter: string; recall: number } | null;
      recent: { ticketNumber: number; counter: string }[];
      waiting: number;
    };

/** Public queue-display state: ticket numbers and counters only, no customer data. */
export async function getDisplayState(code: string): Promise<DisplayState> {
  const { data: b } = await db()
    .from("branches")
    .select("id,name,active,timezone")
    .eq("code", code)
    .maybeSingle();
  if (!b || !b.active) return { ok: false };
  const { data: ev } = await db()
    .from("queue_events")
    .select("id")
    .eq("branch_id", b.id)
    .in("event", ["CALLED", "RECALLED"])
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  const day = new Date().toLocaleDateString("en-CA", { timeZone: b.timezone });
  const { data: called } = await db()
    .from("queue_tickets")
    .select("ticket_number, called_at, recall_count, counters(label)")
    .eq("branch_id", b.id)
    .eq("day", day)
    .in("status", ["CALLED", "SERVING", "COMPLETED"])
    .not("called_at", "is", null)
    .order("called_at", { ascending: false })
    .limit(7);
  const { count } = await db()
    .from("queue_tickets")
    .select("id", { count: "exact", head: true })
    .eq("branch_id", b.id)
    .eq("day", day)
    .eq("status", "WAITING");
  const rows = (called ?? []).map((t) => ({
    ticketNumber: t.ticket_number,
    recall: t.recall_count,
    counter: (t.counters as unknown as { label: string } | null)?.label ?? "",
  }));
  const [first, ...rest] = rows;
  return {
    ok: true,
    branchName: b.name,
    lastEventId: ev?.id ?? 0,
    current: first ?? null,
    recent: rest.map(({ ticketNumber, counter }) => ({ ticketNumber, counter })),
    waiting: count ?? 0,
  };
}
