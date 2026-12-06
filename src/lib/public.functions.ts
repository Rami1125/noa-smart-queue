// Public (no staff login) server functions: kiosk + queue display + customer list + Noa consultation.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { loadVerifiedCatalog, type CatalogSettings } from "./catalog.server";
import { db, deviceByToken, randomToken, shortCode } from "./core.server";
import { getDisplayState } from "./display.server";
import { runNoaConsultation } from "./noa.server";

const tok = z.string().min(16).max(128);

export const getPublicBranches = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await db()
    .from("branches")
    .select("id,code,name,active")
    .order("code", { ascending: false });
  return (data ?? []) as { id: string; code: string; name: string; active: boolean }[];
});

export const getKioskConfig = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ device: z.string().max(128).optional(), branch: z.string().max(40).optional() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (data.device) {
      const dev = await deviceByToken(data.device, "kiosk");
      if (!dev || !dev.branch.active) return { ok: false as const };
      await db()
        .from("display_devices")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("id", dev.id);
      return {
        ok: true as const,
        branchName: dev.branch.name,
        branchCode: dev.branch.code,
        deviceName: dev.name,
        deviceToken: data.device,
      };
    }

    // Fallback when opened without ?device=: find active kiosk device for requested/default active branch
    let branchQuery = db().from("branches").select("id,code,name,active").eq("active", true);
    if (data.branch) branchQuery = branchQuery.eq("code", data.branch);
    const { data: branches } = await branchQuery.order("code", { ascending: false }).limit(1);
    const b = (branches ?? [])[0] as
      { id: string; code: string; name: string; active: boolean } | undefined;
    if (!b) return { ok: false as const };

    const { data: devices } = await db()
      .from("display_devices")
      .select("id,name,token,active")
      .eq("branch_id", b.id)
      .eq("kind", "kiosk")
      .eq("active", true)
      .limit(1);
    const dev = (devices ?? [])[0] as { id: string; name: string; token: string } | undefined;
    if (!dev) return { ok: false as const };

    await db()
      .from("display_devices")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", dev.id);

    return {
      ok: true as const,
      branchName: b.name,
      branchCode: b.code,
      deviceName: dev.name,
      deviceToken: dev.token,
    };
  });

export const issueTicket = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        device: tok,
        serviceType: z.enum(["regular", "noa"]),
        language: z.enum(["he", "ar"]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const dev = await deviceByToken(data.device, "kiosk");
    if (!dev || !dev.branch.active) throw new Error("העמדה אינה מוגדרת לסניף פעיל");
    // Anti double-tap / automated issuing: one ticket per kiosk per 3 seconds.
    const { data: last } = await db()
      .from("queue_tickets")
      .select("created_at")
      .eq("kiosk_device_id", dev.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last && Date.now() - new Date(last.created_at).getTime() < 3000) {
      throw new Error("נא להמתין רגע לפני הוצאת מספר נוסף");
    }
    const { data: t, error } = await db().rpc("issue_ticket", {
      _branch: dev.branch.id,
      _service: data.serviceType,
      _lang: data.language,
      _device: dev.id,
    });
    if (error || !t) throw new Error("לא ניתן להנפיק מספר כרגע");
    const { data: req, error: e2 } = await db()
      .from("customer_requests")
      .insert({
        ticket_id: t.id,
        branch_id: dev.branch.id,
        short_code: shortCode(),
        access_token: randomToken(),
      })
      .select("id, short_code, access_token")
      .single();
    if (e2 || !req) throw new Error("שגיאה ביצירת רשימה");
    await db().from("queue_tickets").update({ customer_list_id: req.id }).eq("id", t.id);
    const { count } = await db()
      .from("queue_tickets")
      .select("id", { count: "exact", head: true })
      .eq("branch_id", dev.branch.id)
      .eq("day", t.day)
      .eq("status", "WAITING")
      .lt("queued_at", t.queued_at);
    return {
      ticketNumber: t.ticket_number,
      ahead: count ?? 0,
      listToken: req.access_token,
      shortCode: req.short_code,
      branchName: dev.branch.name,
    };
  });

const itemSchema = z.object({
  productName: z.string().trim().min(1).max(120),
  sku: z.string().trim().max(40).optional(),
  quantity: z.number().positive().max(100000),
  unit: z.string().trim().min(1).max(20),
  customerNote: z.string().trim().max(300).optional(),
});

async function requestByToken(token: string) {
  const { data } = await db()
    .from("customer_requests")
    .select("id, branch_id, short_code, ticket_id, queue_tickets!inner(ticket_number,status)")
    .eq("access_token", token)
    .maybeSingle();
  return data;
}

export const getCustomerList = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: tok }).parse(d))
  .handler(async ({ data }) => {
    const r = await requestByToken(data.token);
    if (!r) return null;
    const { data: items } = await db()
      .from("customer_request_items")
      .select("id, sku, product_name, quantity, unit, customer_note")
      .eq("request_id", r.id)
      .order("created_at");
    const t = r.queue_tickets as unknown as { ticket_number: number; status: string };
    return {
      shortCode: r.short_code,
      ticketNumber: t.ticket_number,
      status: t.status,
      items: (items ?? []).map((i) => ({ ...i, quantity: Number(i.quantity) })),
    };
  });

async function editable(token: string) {
  const r = await requestByToken(token);
  const t = r?.queue_tickets as unknown as { status: string } | undefined;
  if (!r || !t || !["WAITING", "CALLED"].includes(t.status)) {
    throw new Error("לא ניתן לערוך את הרשימה");
  }
  return r;
}

export const addListItem = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: tok, item: itemSchema }).parse(d))
  .handler(async ({ data }) => {
    const r = await editable(data.token);
    const { count } = await db()
      .from("customer_request_items")
      .select("id", { count: "exact", head: true })
      .eq("request_id", r.id);
    if ((count ?? 0) >= 60) throw new Error("הרשימה מלאה");
    const { error } = await db()
      .from("customer_request_items")
      .insert({
        request_id: r.id,
        branch_id: r.branch_id,
        product_name: data.item.productName,
        sku: data.item.sku || null,
        quantity: data.item.quantity,
        unit: data.item.unit,
        customer_note: data.item.customerNote || null,
      });
    if (error) throw new Error("שמירת הפריט נכשלה");
    return { ok: true };
  });

export const updateListItem = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ token: tok, itemId: z.string().uuid(), quantity: z.number().min(0).max(100000) })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const r = await editable(data.token);
    const q = db().from("customer_request_items");
    const { error } =
      data.quantity === 0
        ? await q.delete().eq("id", data.itemId).eq("request_id", r.id)
        : await q.update({ quantity: data.quantity }).eq("id", data.itemId).eq("request_id", r.id);
    if (error) throw new Error("העדכון נכשל");
    return { ok: true };
  });

export const getDisplay = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ branch: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data }) => getDisplayState(data.branch));

export const getCatalogAvailability = createServerFn({ method: "GET" }).handler(async () => {
  const { data: setting } = await db()
    .from("system_settings")
    .select("value")
    .eq("key", "catalog_source")
    .maybeSingle();
  const cat = await loadVerifiedCatalog(setting?.value as CatalogSettings | undefined);
  return {
    connected: cat.connected,
    hasCoverage: cat.connected && cat.coverage.length > 0,
    productCount: cat.products.length,
    coverageRows: cat.connected ? cat.coverage.slice(0, 100) : [],
  };
});

export const consultNoa = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        question: z.string().trim().min(1).max(600),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(1500) }))
          .max(12)
          .default([]),
        language: z.enum(["he", "ar"]).default("he"),
        listToken: tok.optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    let requestId: string | undefined;
    if (data.listToken) {
      const r = await requestByToken(data.listToken);
      if (r) requestId = r.id;
    }
    return runNoaConsultation({
      question: data.question,
      history: data.history,
      language: data.language,
      ...(requestId ? { requestId } : {}),
    });
  });
