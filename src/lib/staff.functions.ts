// Staff (agent/admin) server functions. Every call carries the session token and is
// checked server-side: agents act only within their own branch.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertBranch, audit, db, loginWithPin, logout, requireStaff } from "./core.server";

const token = z.string().min(16).max(128);

export const staffLogin = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pin: z.string().regex(/^\d{6,8}$/) }).parse(d))
  .handler(async ({ data }) => loginWithPin(data.pin));

export const staffLogout = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    await logout(data.token);
    return { ok: true };
  });

export const staffMe = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    try {
      const s = await requireStaff(data.token);
      let q = db()
        .from("branches")
        .select("id,name,code,active")
        .order("code", { ascending: false });
      if (s.role !== "admin" && s.branch_id) q = q.eq("id", s.branch_id);
      const { data: branches } = await q;
      return { staff: s, branches: branches ?? [] };
    } catch {
      return null;
    }
  });

export const staffBoard = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, branchId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const s = await requireStaff(data.token);
    assertBranch(s, data.branchId);
    const { data: b } = await db()
      .from("branches")
      .select("timezone")
      .eq("id", data.branchId)
      .single();
    const day = new Date().toLocaleDateString("en-CA", {
      timeZone: b?.timezone ?? "Asia/Jerusalem",
    });
    const [{ data: counters }, { data: tickets }] = await Promise.all([
      db()
        .from("counters")
        .select("id,number,label")
        .eq("branch_id", data.branchId)
        .eq("active", true)
        .order("number"),
      db()
        .from("queue_tickets")
        .select(
          "id,ticket_number,status,service_type,counter_id,created_at,called_at,customer_list_id, customer_requests(short_code, noa_summary, customer_request_items(count))",
        )
        .eq("branch_id", data.branchId)
        .eq("day", day)
        .in("status", ["WAITING", "CALLED", "SERVING", "NO_SHOW"])
        .order("queued_at"),
    ]);
    return {
      counters: counters ?? [],
      tickets: (tickets ?? []).map((t) => {
        const r = t.customer_requests as unknown as {
          short_code: string;
          noa_summary: string | null;
          customer_request_items: { count: number }[];
        } | null;
        return {
          id: t.id,
          ticketNumber: t.ticket_number,
          status: t.status,
          serviceType: t.service_type,
          counterId: t.counter_id,
          createdAt: t.created_at,
          calledAt: t.called_at,
          shortCode: r?.short_code ?? null,
          itemCount: r?.customer_request_items?.[0]?.count ?? 0,
          hasSummary: !!r?.noa_summary,
        };
      }),
    };
  });

async function counterBranch(counterId: string) {
  const { data } = await db().from("counters").select("branch_id").eq("id", counterId).single();
  if (!data) throw new Error("COUNTER_NOT_FOUND");
  return data.branch_id;
}

export const callNext = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, counterId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const s = await requireStaff(data.token);
    assertBranch(s, await counterBranch(data.counterId));
    const { data: t, error } = await db().rpc("call_next", {
      _counter: data.counterId,
      _staff: s.id,
    });
    if (error)
      throw new Error(
        error.message.includes("COUNTER_BUSY")
          ? "יש כבר לקוח פעיל בדלפק זה. סיימו או דלגו לפני קריאה נוספת."
          : "הקריאה נכשלה",
      );
    return { ticketNumber: (t as { ticket_number?: number } | null)?.ticket_number ?? null };
  });

const transitions: Record<string, { from: string[]; to: string; event: string }> = {
  recall: { from: ["CALLED"], to: "CALLED", event: "RECALLED" },
  start: { from: ["CALLED"], to: "SERVING", event: "SERVING" },
  complete: { from: ["SERVING", "CALLED"], to: "COMPLETED", event: "COMPLETED" },
  skip: { from: ["CALLED"], to: "NO_SHOW", event: "NO_SHOW" },
  requeue: { from: ["NO_SHOW"], to: "WAITING", event: "REQUEUED" },
  cancel: { from: ["WAITING", "NO_SHOW"], to: "CANCELLED", event: "CANCELLED" },
};

export const ticketAction = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token,
        ticketId: z.string().uuid(),
        action: z.enum(["recall", "start", "complete", "skip", "requeue", "cancel"]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const s = await requireStaff(data.token);
    const { data: t } = await db()
      .from("queue_tickets")
      .select("id,branch_id,status,counter_id,recall_count")
      .eq("id", data.ticketId)
      .single();
    if (!t) throw new Error("NOT_FOUND");
    assertBranch(s, t.branch_id);
    const tr = transitions[data.action];
    if (!tr || !tr.from.includes(t.status)) throw new Error("פעולה לא אפשרית במצב הנוכחי");
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { status: tr.to };
    if (data.action === "recall") {
      patch["called_at"] = now;
      patch["recall_count"] = t.recall_count + 1;
    }
    if (data.action === "start") patch["serving_at"] = now;
    if (data.action === "complete") patch["completed_at"] = now;
    if (data.action === "requeue") {
      patch["counter_id"] = null;
      patch["called_at"] = null;
      patch["queued_at"] = now;
    }
    // Optimistic concurrency: only update if status unchanged (prevents double actions).
    const { data: upd } = await db()
      .from("queue_tickets")
      .update(patch as never)
      .eq("id", t.id)
      .eq("status", t.status)
      .select("id");
    if (!upd?.length) throw new Error("התור עודכן בעמדה אחרת. רעננו.");
    await db().from("queue_events").insert({
      ticket_id: t.id,
      branch_id: t.branch_id,
      event: tr.event,
      counter_id: t.counter_id,
      staff_id: s.id,
    });
    await audit(`TICKET_${tr.event}`, s.id, t.branch_id, { ticketId: t.id });
    return { ok: true };
  });

export const ticketDetails = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token,
        ticketId: z.string().uuid().optional(),
        branchId: z.string().uuid().optional(),
        shortCode: z.string().max(10).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const s = await requireStaff(data.token);
    let q = db()
      .from("customer_requests")
      .select("id, branch_id, short_code, noa_summary, queue_tickets!inner(ticket_number,status)");
    if (data.ticketId) q = q.eq("ticket_id", data.ticketId);
    else if (data.shortCode && data.branchId)
      q = q.eq("short_code", data.shortCode.toUpperCase()).eq("branch_id", data.branchId);
    else throw new Error("BAD_REQUEST");
    const { data: r } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!r) return null;
    assertBranch(s, r.branch_id);
    const { data: items } = await db()
      .from("customer_request_items")
      .select("id, sku, product_name, quantity, unit, customer_note")
      .eq("request_id", r.id)
      .order("created_at");
    await audit("VIEW_CUSTOMER_LIST", s.id, r.branch_id, { requestId: r.id });
    const t = r.queue_tickets as unknown as { ticket_number: number; status: string };
    return {
      shortCode: r.short_code,
      noaSummary: r.noa_summary,
      ticketNumber: t.ticket_number,
      status: t.status,
      items: (items ?? []).map((i) => ({ ...i, quantity: Number(i.quantity) })),
    };
  });
