// Server-only core: DB client, PIN/session auth, audit log, device lookup.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const db = () => supabaseAdmin;

const PIN_SALT = "noa-smart-queue:v1:";
const SESSION_HOURS = 12;

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}
export const hashPin = (pin: string) => sha256(PIN_SALT + pin);

export function randomToken(bytes = 24): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
// Unambiguous short code (no 0/O/1/I)
export function shortCode(len = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const a = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(a, (b) => chars[b % chars.length] ?? "X").join("");
}

export type Staff = { id: string; name: string; role: "admin" | "agent"; branch_id: string | null };

export async function audit(
  action: string,
  staffId: string | null,
  branchId: string | null,
  details?: Record<string, unknown>,
) {
  await db()
    .from("audit_logs")
    .insert({
      action,
      staff_id: staffId,
      branch_id: branchId,
      details: (details ?? null) as never,
    });
}

export async function loginWithPin(pin: string): Promise<{ token: string; staff: Staff }> {
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count } = await db()
    .from("audit_logs")
    .select("id", { count: "exact", head: true })
    .eq("action", "LOGIN_FAILED")
    .gte("created_at", since);
  if ((count ?? 0) >= 10) throw new Error("יותר מדי ניסיונות כושלים. נסו שוב בעוד 15 דקות.");
  const { data: s } = await db()
    .from("staff_users")
    .select("id,name,role,branch_id")
    .eq("pin_hash", await hashPin(pin))
    .eq("active", true)
    .maybeSingle();
  if (!s) {
    await audit("LOGIN_FAILED", null, null);
    throw new Error("קוד PIN שגוי");
  }
  const token = randomToken();
  await db()
    .from("staff_sessions")
    .insert({
      token_hash: await sha256(token),
      staff_id: s.id,
      expires_at: new Date(Date.now() + SESSION_HOURS * 3600_000).toISOString(),
    });
  await audit("LOGIN", s.id, s.branch_id);
  return { token, staff: s as Staff };
}

export async function requireStaff(token: string, role?: "admin"): Promise<Staff> {
  if (!token) throw new Error("UNAUTHORIZED");
  const { data } = await db()
    .from("staff_sessions")
    .select("expires_at, staff_users!inner(id,name,role,branch_id,active)")
    .eq("token_hash", await sha256(token))
    .maybeSingle();
  const u = data?.staff_users as unknown as (Staff & { active: boolean }) | undefined;
  if (!data || !u || !u.active || new Date(data.expires_at) < new Date())
    throw new Error("UNAUTHORIZED");
  if (role === "admin" && u.role !== "admin") throw new Error("FORBIDDEN");
  return { id: u.id, name: u.name, role: u.role, branch_id: u.branch_id };
}

export async function logout(token: string) {
  await db()
    .from("staff_sessions")
    .delete()
    .eq("token_hash", await sha256(token));
}

/** Agents may only act on their own branch; admins on any branch. */
export function assertBranch(staff: Staff, branchId: string) {
  if (staff.role !== "admin" && staff.branch_id !== branchId) throw new Error("FORBIDDEN_BRANCH");
}

export async function deviceByToken(token: string, kind: "kiosk" | "display") {
  const { data } = await db()
    .from("display_devices")
    .select("id, branch_id, name, active, branches!inner(id,code,name,active)")
    .eq("token", token)
    .eq("kind", kind)
    .maybeSingle();
  if (!data || !data.active) return null;
  const b = data.branches as unknown as { id: string; code: string; name: string; active: boolean };
  return { id: data.id, name: data.name, branch: b };
}
