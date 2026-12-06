// Admin server functions (role=admin required, except first-run setup).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { audit, db, hashPin, randomToken, requireStaff } from "./core.server";
import { testCatalogConnection, type CatalogSettings } from "./catalog.server";

const token = z.string().min(16).max(128);
const pin = z.string().regex(/^\d{6,8}$/, "PIN חייב להכיל 6–8 ספרות");

export const setupStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { count } = await db()
    .from("staff_users")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");
  return { needsSetup: (count ?? 0) === 0 };
});

/** First-run only: creates the first admin when none exists. */
export const setupFirstAdmin = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ name: z.string().trim().min(2).max(60), pin }).parse(d))
  .handler(async ({ data }) => {
    const { count } = await db()
      .from("staff_users")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    if ((count ?? 0) > 0) throw new Error("מנהל כבר הוגדר");
    const { data: u, error } = await db()
      .from("staff_users")
      .insert({ name: data.name, role: "admin", pin_hash: await hashPin(data.pin) })
      .select("id")
      .single();
    if (error || !u) throw new Error("יצירת מנהל נכשלה");
    await audit("SETUP_FIRST_ADMIN", u.id, null);
    return { ok: true };
  });

export const adminData = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    await requireStaff(data.token, "admin");
    const [b, c, s, d, st, a] = await Promise.all([
      db().from("branches").select("id,code,name,active").order("code", { ascending: false }),
      db().from("counters").select("id,branch_id,number,label,active").order("number"),
      db()
        .from("staff_users")
        .select("id,name,role,branch_id,active,created_at")
        .order("created_at"),
      db()
        .from("display_devices")
        .select("id,branch_id,kind,name,token,active,last_seen_at")
        .order("created_at"),
      db().from("system_settings").select("key,value"),
      db()
        .from("audit_logs")
        .select("id,action,created_at,details,staff_users(name),branches(name)")
        .order("id", { ascending: false })
        .limit(40),
    ]);
    const settings = Object.fromEntries((st.data ?? []).map((r) => [r.key, r.value]));
    return {
      branches: b.data ?? [],
      counters: c.data ?? [],
      staff: s.data ?? [],
      devices: d.data ?? [],
      catalog: settings["catalog_source"] as CatalogSettings,
      audit: (a.data ?? []).map((r) => ({
        id: r.id,
        action: r.action,
        createdAt: r.created_at,
        staff: (r.staff_users as unknown as { name: string } | null)?.name ?? "—",
        branch: (r.branches as unknown as { name: string } | null)?.name ?? "",
      })),
    };
  });

export const createStaff = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token,
        name: z.string().trim().min(2).max(60),
        role: z.enum(["admin", "agent"]),
        branchId: z.string().uuid().nullable(),
        pin,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireStaff(data.token, "admin");
    if (data.role === "agent" && !data.branchId) throw new Error("נציג חייב להיות משויך לסניף");
    const { error } = await db()
      .from("staff_users")
      .insert({
        name: data.name,
        role: data.role,
        branch_id: data.role === "agent" ? data.branchId : null,
        pin_hash: await hashPin(data.pin),
      });
    if (error)
      throw new Error(
        error.code === "23505" ? "קוד PIN זה כבר בשימוש. בחרו קוד אחר." : "השמירה נכשלה",
      );
    await audit("STAFF_CREATED", me.id, data.branchId, { name: data.name, role: data.role });
    return { ok: true };
  });

export const setActive = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token,
        table: z.enum(["staff_users", "display_devices", "counters"]),
        id: z.string().uuid(),
        active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireStaff(data.token, "admin");
    if (data.table === "staff_users" && data.id === me.id && !data.active)
      throw new Error("לא ניתן להשבית את עצמכם");
    await db().from(data.table).update({ active: data.active }).eq("id", data.id);
    if (data.table === "staff_users" && !data.active)
      await db().from("staff_sessions").delete().eq("staff_id", data.id);
    await audit(
      `${data.table.toUpperCase()}_${data.active ? "ENABLED" : "DISABLED"}`,
      me.id,
      null,
      { id: data.id },
    );
    return { ok: true };
  });

export const setBranchActive = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token,
        branchId: z.string().uuid(),
        active: z.boolean(),
        confirm: z.literal("PILOT-APPROVED").optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireStaff(data.token, "admin");
    if (data.active && data.confirm !== "PILOT-APPROVED")
      throw new Error("הפעלת סניף מחייבת אישור הצלחת הפיילוט");
    await db().from("branches").update({ active: data.active }).eq("id", data.branchId);
    await audit(data.active ? "BRANCH_ACTIVATED" : "BRANCH_DEACTIVATED", me.id, data.branchId);
    return { ok: true };
  });

export const createDevice = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token,
        branchId: z.string().uuid(),
        kind: z.enum(["kiosk", "display"]),
        name: z.string().trim().min(2).max(60),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireStaff(data.token, "admin");
    const { error } = await db()
      .from("display_devices")
      .insert({
        branch_id: data.branchId,
        kind: data.kind,
        name: data.name,
        token: randomToken(20),
      });
    if (error) throw new Error("השמירה נכשלה");
    await audit("DEVICE_CREATED", me.id, data.branchId, { name: data.name, kind: data.kind });
    return { ok: true };
  });

const catalogSchema = z.object({
  spreadsheetUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || v.startsWith("https://docs.google.com/spreadsheets/"),
      "קישור Google Sheets לא תקין",
    ),
  catalogRange: z.string().trim().max(80),
  coverageRange: z.string().trim().max(80),
  columns: z.object({
    sku: z.string().max(40),
    name: z.string().max(40),
    unit: z.string().max(40),
    aliases: z.string().max(40),
  }),
});

export const saveCatalogSettings = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, settings: catalogSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireStaff(data.token, "admin");
    await db()
      .from("system_settings")
      .upsert({
        key: "catalog_source",
        value: data.settings as never,
        updated_at: new Date().toISOString(),
      });
    await audit("CATALOG_SETTINGS_SAVED", me.id, null);
    return { ok: true };
  });

export const testCatalog = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, settings: catalogSchema }).parse(d))
  .handler(async ({ data }) => {
    await requireStaff(data.token, "admin");
    return testCatalogConnection(data.settings);
  });
