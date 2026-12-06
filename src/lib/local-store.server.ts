// Standalone persistent local database adapter matching the Supabase client interface
// used by core.server.ts, display.server.ts, and server functions when Supabase env vars
// are not configured.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Row = Record<string, unknown>;

interface StoreData {
  branches: Row[];
  counters: Row[];
  staff_users: Row[];
  staff_sessions: Row[];
  display_devices: Row[];
  daily_counters: Row[];
  queue_tickets: Row[];
  queue_events: Row[];
  customer_requests: Row[];
  customer_request_items: Row[];
  system_settings: Row[];
  audit_logs: Row[];
  sequences: {
    queue_events: number;
    audit_logs: number;
  };
}

const STORE_FILE = "/tmp/noa-smart-queue-store.json";

function createInitialStore(): StoreData {
  const now = new Date().toISOString();
  const studentBranchId = "11111111-1111-4111-8111-111111111101";
  const harashBranchId = "11111111-1111-4111-8111-111111111102";

  const branches: Row[] = [
    {
      id: studentBranchId,
      code: "student",
      name: "התלמיד 6",
      active: true,
      timezone: "Asia/Jerusalem",
      created_at: now,
    },
    {
      id: harashBranchId,
      code: "harash",
      name: "החרש 10",
      active: false,
      timezone: "Asia/Jerusalem",
      created_at: now,
    },
  ];

  const counters: Row[] = [
    ...[1, 2, 3].map((n) => ({
      id: `22222222-2222-4222-8222-11111111110${n}`,
      branch_id: studentBranchId,
      number: n,
      label: `דלפק ${n}`,
      active: true,
    })),
    ...[1, 2, 3].map((n) => ({
      id: `22222222-2222-4222-8222-22222222220${n}`,
      branch_id: harashBranchId,
      number: n,
      label: `דלפק ${n}`,
      active: true,
    })),
  ];

  const display_devices: Row[] = [
    {
      id: "33333333-3333-4333-8333-111111111101",
      branch_id: studentBranchId,
      kind: "kiosk",
      name: "קיוסק כניסה ראשי — התלמיד 6",
      token: "kiosk-student-pilot-device-01",
      active: true,
      last_seen_at: now,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-111111111102",
      branch_id: studentBranchId,
      kind: "display",
      name: "מסך קריאות דלפק — התלמיד 6",
      token: "display-student-pilot-device-01",
      active: true,
      last_seen_at: now,
      created_at: now,
    },
  ];

  const system_settings: Row[] = [
    {
      key: "catalog_source",
      value: {
        spreadsheetUrl: "",
        catalogRange: "",
        coverageRange: "",
        columns: { sku: "", name: "", unit: "", aliases: "" },
      },
      updated_at: now,
    },
    {
      key: "reset_policy",
      value: { mode: "daily", timezone: "Asia/Jerusalem" },
      updated_at: now,
    },
    {
      key: "retention",
      value: { customerRequestsDays: 30 },
      updated_at: now,
    },
  ];

  return {
    branches,
    counters,
    staff_users: [],
    staff_sessions: [],
    display_devices,
    daily_counters: [],
    queue_tickets: [],
    queue_events: [],
    customer_requests: [],
    customer_request_items: [],
    system_settings,
    audit_logs: [],
    sequences: {
      queue_events: 0,
      audit_logs: 0,
    },
  };
}

const g = globalThis as unknown as { __noaLocalStore?: StoreData };

function getStore(): StoreData {
  if (g.__noaLocalStore) return g.__noaLocalStore;
  try {
    if (existsSync(STORE_FILE)) {
      const parsed = JSON.parse(readFileSync(STORE_FILE, "utf8")) as StoreData;
      if (parsed && Array.isArray(parsed.branches)) {
        g.__noaLocalStore = parsed;
        return g.__noaLocalStore;
      }
    }
  } catch {
    // Ignore file read errors and initialize fresh store
  }
  g.__noaLocalStore = createInitialStore();
  persistStore();
  return g.__noaLocalStore;
}

function persistStore() {
  if (!g.__noaLocalStore) return;
  try {
    writeFileSync(STORE_FILE, JSON.stringify(g.__noaLocalStore), "utf8");
  } catch {
    // Ephemeral / read-only FS fallback: keep in-memory store
  }
}

type TableName = Exclude<keyof StoreData, "sequences">;

type FilterOp =
  | { type: "eq"; col: string; val: unknown }
  | { type: "in"; col: string; vals: unknown[] }
  | { type: "lt"; col: string; val: unknown }
  | { type: "gte"; col: string; val: unknown }
  | { type: "not"; col: string; op: string; val: unknown };

function matchesFilters(row: Row, filters: FilterOp[]): boolean {
  for (const f of filters) {
    const v = row[f.col];
    if (f.type === "eq") {
      if (v !== f.val) return false;
    } else if (f.type === "in") {
      if (!f.vals.includes(v)) return false;
    } else if (f.type === "lt") {
      if (v == null || String(v) >= String(f.val)) return false;
    } else if (f.type === "gte") {
      if (v == null || String(v) < String(f.val)) return false;
    } else if (f.type === "not") {
      if (f.op === "is" && f.val === null) {
        if (v === null || v === undefined) return false;
      } else if (v === f.val) {
        return false;
      }
    }
  }
  return true;
}

function enrichRow(store: StoreData, table: TableName, row: Row, selectStr: string): Row | null {
  const out: Row = { ...row };

  if (table === "staff_sessions" && selectStr.includes("staff_users")) {
    const u = store.staff_users.find((x) => x["id"] === row["staff_id"]);
    if (selectStr.includes("staff_users!inner") && !u) return null;
    out["staff_users"] = u ?? null;
  }

  if (table === "display_devices" && selectStr.includes("branches")) {
    const b = store.branches.find((x) => x["id"] === row["branch_id"]);
    if (selectStr.includes("branches!inner") && !b) return null;
    out["branches"] = b ?? null;
  }

  if (table === "queue_tickets") {
    if (selectStr.includes("counters")) {
      const c = store.counters.find((x) => x["id"] === row["counter_id"]);
      out["counters"] = c ? { label: c["label"] } : null;
    }
    if (selectStr.includes("customer_requests")) {
      const req = store.customer_requests.find((x) => x["ticket_id"] === row["id"]);
      if (req) {
        const itemsCount = store.customer_request_items.filter(
          (it) => it["request_id"] === req["id"],
        ).length;
        out["customer_requests"] = {
          short_code: req["short_code"],
          noa_summary: req["noa_summary"] ?? null,
          customer_request_items: [{ count: itemsCount }],
        };
      } else {
        out["customer_requests"] = null;
      }
    }
  }

  if (table === "customer_requests" && selectStr.includes("queue_tickets")) {
    const t = store.queue_tickets.find((x) => x["id"] === row["ticket_id"]);
    if (selectStr.includes("queue_tickets!inner") && !t) return null;
    out["queue_tickets"] = t ? { ticket_number: t["ticket_number"], status: t["status"] } : null;
  }

  if (table === "audit_logs") {
    if (selectStr.includes("staff_users")) {
      const u = store.staff_users.find((x) => x["id"] === row["staff_id"]);
      out["staff_users"] = u ? { name: u["name"] } : null;
    }
    if (selectStr.includes("branches")) {
      const b = store.branches.find((x) => x["id"] === row["branch_id"]);
      out["branches"] = b ? { name: b["name"] } : null;
    }
  }

  return out;
}

class LocalQueryBuilder {
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectCols = "*";
  private selectOpts: { count?: "exact"; head?: boolean } = {};
  private payload: Row | Row[] | null = null;
  private filters: FilterOp[] = [];
  private orders: { col: string; ascending: boolean }[] = [];
  private limitVal: number | null = null;
  private singleMode: "none" | "single" | "maybeSingle" = "none";

  constructor(
    private store: StoreData,
    private table: TableName,
  ) {}

  select(cols = "*", opts?: { count?: "exact"; head?: boolean }) {
    if (this.op === "select") {
      this.selectCols = cols;
      this.selectOpts = opts ?? {};
    } else {
      this.selectCols = cols;
    }
    return this;
  }

  insert(data: Row | Row[]) {
    this.op = "insert";
    this.payload = data;
    return this;
  }

  update(patch: Row) {
    this.op = "update";
    this.payload = patch;
    return this;
  }

  upsert(data: Row) {
    this.op = "upsert";
    this.payload = data;
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ type: "eq", col, val });
    return this;
  }

  in(col: string, vals: unknown[]) {
    this.filters.push({ type: "in", col, vals });
    return this;
  }

  lt(col: string, val: unknown) {
    this.filters.push({ type: "lt", col, val });
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push({ type: "gte", col, val });
    return this;
  }

  not(col: string, op: string, val: unknown) {
    this.filters.push({ type: "not", col, op, val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }

  limit(n: number) {
    this.limitVal = n;
    return this;
  }

  single() {
    this.singleMode = "single";
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybeSingle";
    return this;
  }

  private execute() {
    const rows = this.store[this.table];
    const now = new Date().toISOString();

    if (this.op === "insert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload!];
      const inserted: Row[] = [];
      for (const raw of items) {
        if (this.table === "staff_users") {
          const dup = rows.some((r) => r["pin_hash"] === raw["pin_hash"]);
          if (dup) {
            return {
              data: null,
              error: { code: "23505", message: "duplicate key value violates unique constraint" },
              count: null,
            };
          }
        }
        if (this.table === "display_devices") {
          const dup = rows.some((r) => r["token"] === raw["token"]);
          if (dup) {
            return {
              data: null,
              error: { code: "23505", message: "duplicate token" },
              count: null,
            };
          }
        }

        const record: Row = { ...raw };
        if (
          this.table !== "staff_sessions" &&
          this.table !== "daily_counters" &&
          this.table !== "system_settings" &&
          this.table !== "queue_events" &&
          this.table !== "audit_logs" &&
          !record["id"]
        ) {
          record["id"] = randomUUID();
        }
        if (this.table === "queue_events") {
          this.store.sequences.queue_events += 1;
          record["id"] = this.store.sequences.queue_events;
        }
        if (this.table === "audit_logs") {
          this.store.sequences.audit_logs += 1;
          record["id"] = this.store.sequences.audit_logs;
        }
        if (
          !record["created_at"] &&
          this.table !== "counters" &&
          this.table !== "daily_counters" &&
          this.table !== "system_settings"
        ) {
          record["created_at"] = now;
        }
        if (this.table === "staff_users" && record["active"] === undefined) record["active"] = true;
        if (this.table === "display_devices" && record["active"] === undefined)
          record["active"] = true;
        if (this.table === "counters" && record["active"] === undefined) record["active"] = true;

        rows.push(record);
        inserted.push(record);
      }
      persistStore();
      if (this.singleMode === "single" || this.singleMode === "maybeSingle") {
        return { data: inserted[0] ?? null, error: null, count: inserted.length };
      }
      return { data: inserted, error: null, count: inserted.length };
    }

    if (this.op === "upsert") {
      const raw = (Array.isArray(this.payload) ? this.payload[0] : this.payload) ?? {};
      if (this.table === "system_settings") {
        const idx = rows.findIndex((r) => r["key"] === raw["key"]);
        const rec = { ...raw, updated_at: raw["updated_at"] ?? now };
        if (idx >= 0) rows[idx] = rec;
        else rows.push(rec);
        persistStore();
        return { data: [rec], error: null, count: 1 };
      }
      return { data: [raw], error: null, count: 1 };
    }

    if (this.op === "update") {
      const patch = (this.payload as Row) ?? {};
      const updated: Row[] = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]!;
        if (matchesFilters(r, this.filters)) {
          const next = { ...r, ...patch };
          rows[i] = next;
          updated.push(next);
        }
      }
      persistStore();
      if (this.singleMode === "single") {
        return { data: updated[0] ?? null, error: null, count: updated.length };
      }
      return { data: updated, error: null, count: updated.length };
    }

    if (this.op === "delete") {
      const kept: Row[] = [];
      const deleted: Row[] = [];
      for (const r of rows) {
        if (matchesFilters(r, this.filters)) deleted.push(r);
        else kept.push(r);
      }
      this.store[this.table] = kept;
      persistStore();
      return { data: deleted, error: null, count: deleted.length };
    }

    // SELECT
    let matched = rows
      .filter((r) => matchesFilters(r, this.filters))
      .map((r) => enrichRow(this.store, this.table, r, this.selectCols))
      .filter((r): r is Row => r !== null);

    const totalCount = matched.length;

    if (this.orders.length > 0) {
      matched = [...matched].sort((a, b) => {
        for (const o of this.orders) {
          const av = a[o.col];
          const bv = b[o.col];
          if (av === bv) continue;
          if (av == null) return o.ascending ? -1 : 1;
          if (bv == null) return o.ascending ? 1 : -1;
          if (typeof av === "number" && typeof bv === "number") {
            return o.ascending ? av - bv : bv - av;
          }
          const cmp = String(av).localeCompare(String(bv));
          if (cmp !== 0) return o.ascending ? cmp : -cmp;
        }
        return 0;
      });
    }

    if (this.limitVal !== null) {
      matched = matched.slice(0, this.limitVal);
    }

    if (this.selectOpts.head) {
      return { data: null, error: null, count: totalCount };
    }

    if (this.singleMode === "single") {
      if (matched.length === 0) {
        return { data: null, error: { code: "PGRST116", message: "Row not found" }, count: 0 };
      }
      return { data: matched[0], error: null, count: totalCount };
    }

    if (this.singleMode === "maybeSingle") {
      return { data: matched[0] ?? null, error: null, count: totalCount };
    }

    return { data: matched, error: null, count: totalCount };
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?:
      | ((value: ReturnType<LocalQueryBuilder["execute"]>) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    try {
      const res = this.execute();
      return Promise.resolve(res).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

function runRpc(store: StoreData, fn: string, args: Record<string, unknown>) {
  if (fn === "issue_ticket") {
    const branchId = String(args["_branch"] ?? "");
    const serviceType = String(args["_service"] ?? "regular");
    const language = String(args["_lang"] ?? "he");
    const deviceId = String(args["_device"] ?? "");

    const branch = store.branches.find((b) => b["id"] === branchId && b["active"] === true);
    if (!branch) {
      return { data: null, error: { message: "BRANCH_INACTIVE" } };
    }

    const tz = String(branch["timezone"] ?? "Asia/Jerusalem");
    const day = new Date().toLocaleDateString("en-CA", { timeZone: tz });

    let dc = store.daily_counters.find((d) => d["branch_id"] === branchId && d["day"] === day);
    if (!dc) {
      dc = { branch_id: branchId, day, last_number: 0 };
      store.daily_counters.push(dc);
    }
    dc["last_number"] = Number(dc["last_number"] ?? 0) + 1;
    const ticketNumber = Number(dc["last_number"]);

    const now = new Date().toISOString();
    const ticket: Row = {
      id: randomUUID(),
      ticket_number: ticketNumber,
      branch_id: branchId,
      day,
      status: "WAITING",
      service_type: serviceType,
      language,
      counter_id: null,
      customer_list_id: null,
      kiosk_device_id: deviceId || null,
      created_at: now,
      queued_at: now,
      called_at: null,
      serving_at: null,
      completed_at: null,
      recall_count: 0,
    };
    store.queue_tickets.push(ticket);

    store.sequences.queue_events += 1;
    store.queue_events.push({
      id: store.sequences.queue_events,
      ticket_id: ticket["id"],
      branch_id: branchId,
      event: "CREATED",
      counter_id: null,
      staff_id: null,
      created_at: now,
    });

    persistStore();
    return { data: ticket, error: null };
  }

  if (fn === "call_next") {
    const counterId = String(args["_counter"] ?? "");
    const staffId = String(args["_staff"] ?? "");

    const counter = store.counters.find((c) => c["id"] === counterId && c["active"] === true);
    if (!counter) {
      return { data: null, error: { message: "COUNTER_NOT_FOUND" } };
    }
    const branchId = String(counter["branch_id"]);
    const branch = store.branches.find((b) => b["id"] === branchId);
    const tz = String(branch?.["timezone"] ?? "Asia/Jerusalem");
    const day = new Date().toLocaleDateString("en-CA", { timeZone: tz });

    const busy = store.queue_tickets.some(
      (t) =>
        t["counter_id"] === counterId && (t["status"] === "CALLED" || t["status"] === "SERVING"),
    );
    if (busy) {
      return { data: null, error: { message: "COUNTER_BUSY" } };
    }

    const waiting = store.queue_tickets
      .filter((t) => t["branch_id"] === branchId && t["day"] === day && t["status"] === "WAITING")
      .sort((a, b) => {
        const qa = String(a["queued_at"] ?? "");
        const qb = String(b["queued_at"] ?? "");
        if (qa !== qb) return qa.localeCompare(qb);
        return Number(a["ticket_number"]) - Number(b["ticket_number"]);
      });

    const next = waiting[0];
    if (!next) {
      return { data: null, error: null };
    }

    const now = new Date().toISOString();
    next["status"] = "CALLED";
    next["counter_id"] = counterId;
    next["called_at"] = now;

    store.sequences.queue_events += 1;
    store.queue_events.push({
      id: store.sequences.queue_events,
      ticket_id: next["id"],
      branch_id: branchId,
      event: "CALLED",
      counter_id: counterId,
      staff_id: staffId,
      created_at: now,
    });

    persistStore();
    return { data: next, error: null };
  }

  return { data: null, error: { message: `Unknown RPC: ${fn}` } };
}

export function createLocalSupabaseAdminClient(): SupabaseClient<Database> {
  return {
    from(table: TableName) {
      return new LocalQueryBuilder(getStore(), table);
    },
    async rpc(fn: string, args: Record<string, unknown> = {}) {
      return runRpc(getStore(), fn, args);
    },
  } as unknown as SupabaseClient<Database>;
}
