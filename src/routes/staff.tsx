import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Check,
  ClipboardList,
  LogOut,
  Megaphone,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/queue/Brand";
import { PinLogin } from "@/components/queue/PinLogin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStaffToken } from "@/hooks/use-staff-session";
import {
  callNext,
  staffBoard,
  staffLogout,
  staffMe,
  ticketAction,
  ticketDetails,
} from "@/lib/staff.functions";

export const Route = createFileRoute("/staff")({
  head: () => ({
    meta: [{ title: "עמדת נציג דלפק | ח. סבן חומרי בניין" }],
  }),
  component: StaffPage,
});

function StaffPage() {
  const { token, ready, save } = useStaffToken();
  const qc = useQueryClient();
  const [branchId, setBranchId] = useState<string>("");
  const [counterId, setCounterId] = useState<string>("");
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [codeLookup, setCodeLookup] = useState("");

  const fetchMe = useServerFn(staffMe);
  const doLogout = useServerFn(staffLogout);
  const fetchBoard = useServerFn(staffBoard);
  const doCallNext = useServerFn(callNext);
  const doAction = useServerFn(ticketAction);
  const fetchDetails = useServerFn(ticketDetails);

  const meQ = useQuery({
    queryKey: ["staff-me", token],
    queryFn: () => fetchMe({ data: { token: token! } }),
    enabled: Boolean(token),
  });

  useEffect(() => {
    if (!meQ.data) return;
    const branches = meQ.data.branches;
    if (!branchId && branches.length > 0) {
      const active = branches.find((b) => b.active) ?? branches[0];
      if (active) setBranchId(active.id);
    }
  }, [meQ.data, branchId]);

  const boardQ = useQuery({
    queryKey: ["staff-board", token, branchId],
    queryFn: () => fetchBoard({ data: { token: token!, branchId } }),
    enabled: Boolean(token && branchId),
    refetchInterval: 3000,
  });

  useEffect(() => {
    const counters = boardQ.data?.counters ?? [];
    if (counters.length > 0 && !counters.some((c) => c.id === counterId)) {
      const first = counters[0];
      if (first) setCounterId(first.id);
    }
  }, [boardQ.data?.counters, counterId]);

  const activeTicket = (boardQ.data?.tickets ?? []).find(
    (t) => t.counterId === counterId && (t.status === "CALLED" || t.status === "SERVING"),
  );

  const inspectedId = selectedTicketId ?? activeTicket?.id ?? null;

  const detailsQ = useQuery({
    queryKey: ["ticket-details", token, inspectedId],
    queryFn: () => fetchDetails({ data: { token: token!, ticketId: inspectedId! } }),
    enabled: Boolean(token && inspectedId),
  });

  const codeLookupM = useMutation({
    mutationFn: (code: string) =>
      fetchDetails({ data: { token: token!, branchId, shortCode: code } }),
    onSuccess: (res) => {
      if (!res) toast.info("לא נמצאה רשימה עם קוד זה");
    },
    onError: (e) => toast.error(e.message),
  });

  const callNextM = useMutation({
    mutationFn: () => doCallNext({ data: { token: token!, counterId } }),
    onSuccess: (res) => {
      setSelectedTicketId(null);
      qc.invalidateQueries({ queryKey: ["staff-board"] });
      if (res.ticketNumber === null) toast.info("אין לקוחות ממתינים כרגע");
      else toast.success(`נקרא תור #${res.ticketNumber}`);
    },
    onError: (e) => toast.error(e.message),
  });

  const actionM = useMutation({
    mutationFn: (vars: {
      ticketId: string;
      action: "recall" | "start" | "complete" | "skip" | "requeue" | "cancel";
    }) => doAction({ data: { token: token!, ...vars } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["staff-board"] });
      qc.invalidateQueries({ queryKey: ["ticket-details"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (!ready) return null;
  if (!token || (meQ.isFetched && !meQ.data)) {
    return <PinLogin title="כניסת נציג דלפק" onToken={save} />;
  }
  if (!meQ.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6">
        <div className="text-muted-foreground">טוען פרטי נציג...</div>
      </div>
    );
  }

  const tickets = boardQ.data?.tickets ?? [];
  const waiting = tickets.filter((t) => t.status === "WAITING");
  const noShow = tickets.filter((t) => t.status === "NO_SHOW");
  const nextWaiting = waiting[0];
  const displayDetails = codeLookupM.data ?? detailsQ.data;

  return (
    <div className="min-h-screen bg-gradient-sky text-foreground" dir="rtl">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-6">
            <Link to="/" className="shrink-0">
              <Brand subtitle={`נציג: ${meQ.data.staff.name}`} />
            </Link>
            <div className="flex items-center gap-3">
              <select
                aria-label="בחירת סניף"
                className="h-10 rounded-lg border bg-background px-3 text-sm font-medium"
                value={branchId}
                disabled={meQ.data.staff.role !== "admin"}
                onChange={(e) => setBranchId(e.target.value)}
              >
                {meQ.data.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {!b.active ? "(לא פעיל)" : ""}
                  </option>
                ))}
              </select>

              <select
                aria-label="בחירת דלפק"
                className="h-10 rounded-lg border bg-background px-3 text-sm font-medium"
                value={counterId}
                onChange={(e) => setCounterId(e.target.value)}
              >
                {(boardQ.data?.counters ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {meQ.data.staff.role === "admin" && (
              <Link
                to="/admin"
                className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
              >
                ממשק ניהול
              </Link>
            )}
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 whitespace-nowrap"
              onClick={async () => {
                await doLogout({ data: { token } });
                save(null);
              }}
            >
              <LogOut className="h-4 w-4" />
              יציאה
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-6 py-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <div className="space-y-6">
          {/* Active counter control */}
          <section className="rounded-3xl border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
              <div>
                <h1 className="text-xl font-bold">התור הפעיל בדלפק</h1>
                <p className="text-xs text-muted-foreground">
                  ממתינים בסניף: <span className="font-bold tabular-nums">{waiting.length}</span>
                  {nextWaiting ? (
                    <>
                      {" "}
                      · הבא בתור:{" "}
                      <span className="font-bold tabular-nums">#{nextWaiting.ticketNumber}</span>
                    </>
                  ) : null}
                </p>
              </div>
              <Button
                size="lg"
                className="min-h-[48px] gap-2 px-6 text-base font-bold"
                disabled={!counterId || Boolean(activeTicket) || callNextM.isPending}
                onClick={() => callNextM.mutate()}
              >
                <Megaphone className="h-5 w-5" />
                קרא ללקוח הבא
              </Button>
            </div>

            {activeTicket ? (
              <div className="mt-5 space-y-5">
                {(activeTicket.itemCount > 0 || activeTicket.hasSummary) && (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm font-medium text-primary">
                    <div className="flex items-center gap-2">
                      <Bell className="h-5 w-5 shrink-0" />
                      <span>
                        ללקוח זה יש רשימת מוצרים מוכנה ({activeTicket.itemCount} פריטים
                        {activeTicket.hasSummary ? " + סיכום נועה AI" : ""})
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedTicketId(activeTicket.id)}
                    >
                      הצג רשימה
                    </Button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-6">
                  <div>
                    <div className="text-xs text-muted-foreground">
                      {activeTicket.status === "CALLED" ? "נקרא לדלפק" : "בטיפול כעת"}
                      {activeTicket.serviceType === "noa" ? " · התייעץ עם נועה" : ""}
                    </div>
                    <div className="text-6xl font-black text-primary tabular-nums">
                      #{activeTicket.ticketNumber}
                    </div>
                    {activeTicket.shortCode && (
                      <div className="mt-1 text-xs text-muted-foreground tabular-nums">
                        קוד רשימה: {activeTicket.shortCode}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {activeTicket.status === "CALLED" && (
                      <>
                        <Button
                          variant="outline"
                          className="min-h-[44px] gap-1.5"
                          onClick={() =>
                            actionM.mutate({ ticketId: activeTicket.id, action: "recall" })
                          }
                        >
                          <Megaphone className="h-4 w-4" />
                          קרא שוב
                        </Button>
                        <Button
                          className="min-h-[44px] gap-1.5"
                          onClick={() =>
                            actionM.mutate({ ticketId: activeTicket.id, action: "start" })
                          }
                        >
                          <Play className="h-4 w-4" />
                          התחל טיפול
                        </Button>
                        <Button
                          variant="outline"
                          className="min-h-[44px] gap-1.5"
                          onClick={() =>
                            actionM.mutate({ ticketId: activeTicket.id, action: "skip" })
                          }
                        >
                          <SkipForward className="h-4 w-4" />
                          לא ניגש
                        </Button>
                      </>
                    )}
                    <Button
                      variant="secondary"
                      className="min-h-[44px] gap-1.5"
                      onClick={() =>
                        actionM.mutate({ ticketId: activeTicket.id, action: "complete" })
                      }
                    >
                      <Check className="h-4 w-4" />
                      סיים טיפול
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground">
                הדלפק פנוי. לחצו על &quot;קרא ללקוח הבא&quot; כדי לקרוא למספר הבא בתור.
              </div>
            )}
          </section>

          {/* Waiting queue */}
          <section className="rounded-3xl border bg-card p-6">
            <h2 className="text-lg font-bold">רשימת ממתינים ({waiting.length})</h2>
            {waiting.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">אין לקוחות ממתינים כרגע.</p>
            ) : (
              <div className="mt-3 divide-y">
                {waiting.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <button
                      type="button"
                      className="flex items-center gap-3 text-right hover:text-primary"
                      onClick={() => {
                        codeLookupM.reset();
                        setSelectedTicketId(t.id);
                      }}
                    >
                      <span className="text-xl font-black text-primary tabular-nums">
                        #{t.ticketNumber}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {t.serviceType === "noa" ? "נועה AI" : "שירות רגיל"}
                        {t.itemCount > 0 ? ` · ${t.itemCount} פריטים ברשימה` : ""}
                        {t.shortCode ? ` · ${t.shortCode}` : ""}
                      </span>
                    </button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => actionM.mutate({ ticketId: t.id, action: "cancel" })}
                    >
                      <X className="h-4 w-4" />
                      ביטול
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {noShow.length > 0 && (
            <section className="rounded-3xl border bg-card p-6">
              <h2 className="text-lg font-bold">לקוחות שדולגו ({noShow.length})</h2>
              <div className="mt-3 divide-y">
                {noShow.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="text-lg font-bold tabular-nums">#{t.ticketNumber}</span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                        onClick={() => actionM.mutate({ ticketId: t.id, action: "requeue" })}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        החזר לתור
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => actionM.mutate({ ticketId: t.id, action: "cancel" })}
                      >
                        ביטול
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Customer List & Noa Summary Panel */}
        <aside className="space-y-4">
          <section className="rounded-3xl border bg-card p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <ClipboardList className="h-5 w-5 text-primary" />
              רשימת מוצרים וסיכום לקוח
            </h2>

            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (codeLookup.trim()) codeLookupM.mutate(codeLookup.trim());
              }}
            >
              <Input
                placeholder="חיפוש לפי קוד קצר (למשל A7K9P2)"
                value={codeLookup}
                onChange={(e) => setCodeLookup(e.target.value.toUpperCase())}
              />
              <Button type="submit" variant="outline" size="icon" aria-label="חיפוש קוד">
                <Search className="h-4 w-4" />
              </Button>
            </form>

            {displayDetails ? (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between border-b pb-3 text-sm">
                  <span className="font-bold tabular-nums">
                    תור #{displayDetails.ticketNumber} · קוד {displayDetails.shortCode}
                  </span>
                  <span className="text-muted-foreground">{displayDetails.status}</span>
                </div>

                {displayDetails.noaSummary && (
                  <div className="rounded-2xl border bg-background p-4 text-sm">
                    <div className="flex items-center gap-1.5 font-bold text-primary">
                      <UserCheck className="h-4 w-4" />
                      סיכום התייעצות נועה AI
                    </div>
                    <p className="mt-1.5 text-foreground">{displayDetails.noaSummary}</p>
                  </div>
                )}

                {displayDetails.items.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    הלקוח טרם הוסיף פריטים לרשימה.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {displayDetails.items.map((item) => (
                      <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="font-medium">{item.product_name}</div>
                          <div className="text-xs text-muted-foreground">
                            {item.sku ? `מק"ט ${item.sku} · ` : ""}
                            {item.customer_note ?? ""}
                          </div>
                        </div>
                        <div className="shrink-0 font-bold tabular-nums">
                          {item.quantity} {item.unit}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="mt-6 text-center text-sm text-muted-foreground">
                בחרו תור מהרשימה או חפשו קוד קצר כדי לצפות בפריטים.
              </p>
            )}
          </section>
        </aside>
      </main>
    </div>
  );
}
