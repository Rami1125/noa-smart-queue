import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  Copy,
  Database,
  LogOut,
  Monitor,
  Plus,
  Shield,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/queue/Brand";
import { PinLogin } from "@/components/queue/PinLogin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStaffToken } from "@/hooks/use-staff-session";
import {
  adminData,
  createDevice,
  createStaff,
  saveCatalogSettings,
  setActive,
  setBranchActive,
  setupFirstAdmin,
  setupStatus,
  testCatalog,
} from "@/lib/admin.functions";
import type { CatalogSettings } from "@/lib/catalog.server";
import { staffLogout, staffMe } from "@/lib/staff.functions";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "ממשק ניהול | ח. סבן חומרי בניין" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { token, ready, save } = useStaffToken();
  const qc = useQueryClient();

  const fetchSetup = useServerFn(setupStatus);
  const doFirstAdmin = useServerFn(setupFirstAdmin);
  const fetchMe = useServerFn(staffMe);
  const doLogout = useServerFn(staffLogout);
  const fetchAdminData = useServerFn(adminData);
  const doCreateStaff = useServerFn(createStaff);
  const doSetActive = useServerFn(setActive);
  const doSetBranch = useServerFn(setBranchActive);
  const doCreateDevice = useServerFn(createDevice);
  const doSaveCatalog = useServerFn(saveCatalogSettings);
  const doTestCatalog = useServerFn(testCatalog);

  const [setupForm, setSetupForm] = useState({ name: "", pin: "" });
  const [staffForm, setStaffForm] = useState({
    name: "",
    role: "agent" as "admin" | "agent",
    branchId: "",
    pin: "",
  });
  const [deviceForm, setDeviceForm] = useState({
    branchId: "",
    kind: "kiosk" as "kiosk" | "display",
    name: "",
  });
  const [catalog, setCatalog] = useState<CatalogSettings>({
    spreadsheetUrl: "",
    catalogRange: "",
    coverageRange: "",
    columns: { sku: "", name: "", unit: "", aliases: "" },
  });

  const setupQ = useQuery({
    queryKey: ["setup-status"],
    queryFn: () => fetchSetup(),
  });

  const meQ = useQuery({
    queryKey: ["staff-me", token],
    queryFn: () => fetchMe({ data: { token: token! } }),
    enabled: Boolean(token && !setupQ.data?.needsSetup),
  });

  const isAdmin = meQ.data?.staff.role === "admin";

  const dataQ = useQuery({
    queryKey: ["admin-data", token],
    queryFn: () => fetchAdminData({ data: { token: token! } }),
    enabled: Boolean(token && isAdmin),
  });

  useEffect(() => {
    if (!dataQ.data) return;
    if (dataQ.data.catalog) {
      setCatalog(dataQ.data.catalog);
    }
    const firstBranch = dataQ.data.branches[0];
    if (firstBranch) {
      setStaffForm((f) => (f.branchId ? f : { ...f, branchId: firstBranch.id }));
      setDeviceForm((f) => (f.branchId ? f : { ...f, branchId: firstBranch.id }));
    }
  }, [dataQ.data]);

  const setupM = useMutation({
    mutationFn: () => doFirstAdmin({ data: setupForm }),
    onSuccess: () => {
      toast.success("מנהל ראשוני נוצר בהצלחה. התחברו עם קוד ה-PIN.");
      qc.invalidateQueries({ queryKey: ["setup-status"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const createStaffM = useMutation({
    mutationFn: () =>
      doCreateStaff({
        data: {
          token: token!,
          name: staffForm.name,
          role: staffForm.role,
          branchId: staffForm.role === "agent" ? staffForm.branchId || null : null,
          pin: staffForm.pin,
        },
      }),
    onSuccess: () => {
      toast.success("העובד נוסף למערכת");
      setStaffForm((f) => ({ ...f, name: "", pin: "" }));
      qc.invalidateQueries({ queryKey: ["admin-data"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const toggleActiveM = useMutation({
    mutationFn: (vars: {
      table: "staff_users" | "display_devices" | "counters";
      id: string;
      active: boolean;
    }) => doSetActive({ data: { token: token!, ...vars } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-data"] }),
    onError: (e) => toast.error(e.message),
  });

  const toggleBranchM = useMutation({
    mutationFn: (vars: { branchId: string; active: boolean }) =>
      doSetBranch({
        data: {
          token: token!,
          branchId: vars.branchId,
          active: vars.active,
          ...(vars.active ? { confirm: "PILOT-APPROVED" as const } : {}),
        },
      }),
    onSuccess: () => {
      toast.success("סטטוס הסניף עודכן");
      qc.invalidateQueries({ queryKey: ["admin-data"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const createDeviceM = useMutation({
    mutationFn: () => doCreateDevice({ data: { token: token!, ...deviceForm } }),
    onSuccess: () => {
      toast.success("העמדה נוצרה בהצלחה");
      setDeviceForm((f) => ({ ...f, name: "" }));
      qc.invalidateQueries({ queryKey: ["admin-data"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const saveCatalogM = useMutation({
    mutationFn: () => doSaveCatalog({ data: { token: token!, settings: catalog } }),
    onSuccess: () => {
      toast.success("הגדרות Google Sheets נשמרו");
      qc.invalidateQueries({ queryKey: ["admin-data"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const testCatalogM = useMutation({
    mutationFn: () => doTestCatalog({ data: { token: token!, settings: catalog } }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(`${res.message} (${res.rows ?? 0} שורות)`);
      } else {
        toast.error(res.message);
      }
    },
    onError: (e) => toast.error(e.message),
  });

  if (!ready || setupQ.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6">
        <div className="text-muted-foreground">טוען ממשק ניהול...</div>
      </div>
    );
  }

  if (setupQ.data?.needsSetup) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6" dir="rtl">
        <div className="w-full max-w-md rounded-3xl border bg-card p-8 shadow-elegant animate-fade-up">
          <Brand />
          <h1 className="mt-6 flex items-center gap-2 text-2xl font-bold">
            <Shield className="h-5 w-5 text-primary" />
            הגדרה ראשונית של מנהל מערכת
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            צרו את חשבון המנהל הראשון כדי לפתוח את ניהול הסניפים, העמדות והצוות.
          </p>
          <form
            className="mt-6 grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setupM.mutate();
            }}
          >
            <label className="grid gap-1 text-sm font-medium">
              שם המנהל
              <Input
                value={setupForm.name}
                placeholder="למשל: רמי מסארווה"
                onChange={(e) => setSetupForm({ ...setupForm, name: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              קוד PIN אישי (6–8 ספרות)
              <Input
                type="password"
                inputMode="numeric"
                value={setupForm.pin}
                placeholder="123456"
                onChange={(e) =>
                  setSetupForm({
                    ...setupForm,
                    pin: e.target.value.replace(/\D/g, "").slice(0, 8),
                  })
                }
              />
            </label>
            <Button
              type="submit"
              size="lg"
              className="mt-2 h-12"
              disabled={
                setupForm.name.trim().length < 2 || setupForm.pin.length < 6 || setupM.isPending
              }
            >
              יצירת מנהל והמשך
            </Button>
          </form>
        </div>
      </div>
    );
  }

  if (!token || (meQ.isFetched && !meQ.data)) {
    return <PinLogin title="כניסת מנהל מערכת" onToken={save} />;
  }

  if (meQ.data && !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6" dir="rtl">
        <div className="max-w-md rounded-3xl border bg-card p-8 text-center shadow-elegant">
          <h1 className="text-xl font-bold">גישה למנהלים בלבד</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            המשתמש המחובר הוא נציג דלפק ללא הרשאות ניהול.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/staff">
              <Button>מעבר לעמדת נציג</Button>
            </Link>
            <Button
              variant="outline"
              onClick={async () => {
                await doLogout({ data: { token } });
                save(null);
              }}
            >
              יציאה
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const d = dataQ.data;
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const copyUrl = (path: string) => {
    navigator.clipboard.writeText(`${origin}${path}`);
    toast.success("הקישור הועתק");
  };

  return (
    <div className="min-h-screen bg-gradient-sky text-foreground" dir="rtl">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link to="/">
            <Brand subtitle={`מנהל: ${meQ.data?.staff.name ?? ""}`} />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/staff"
              className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
            >
              עמדת נציג
            </Link>
            <Link
              to="/kiosk"
              className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
            >
              קיוסק
            </Link>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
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

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {!d ? (
          <div className="text-muted-foreground">טוען נתוני ניהול...</div>
        ) : (
          <>
            {/* Branches & Counters */}
            <section className="rounded-3xl border bg-card p-6">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Building2 className="h-5 w-5 text-primary" />
                סניפים ודלפקי שירות
              </h2>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {d.branches.map((b) => {
                  const branchCounters = d.counters.filter((c) => c.branch_id === b.id);
                  return (
                    <div key={b.id} className="rounded-2xl border bg-background p-5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-lg font-bold">{b.name}</div>
                          <div className="text-xs text-muted-foreground">
                            קוד סניף: {b.code} · {b.active ? "פעיל" : "מושבת (המתנה לאישור פיילוט)"}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant={b.active ? "outline" : "default"}
                          onClick={() =>
                            toggleBranchM.mutate({ branchId: b.id, active: !b.active })
                          }
                        >
                          {b.active ? "השבת סניף" : "אשר פיילוט והפעל"}
                        </Button>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                        {branchCounters.map((c) => (
                          <Button
                            key={c.id}
                            size="sm"
                            variant={c.active ? "secondary" : "ghost"}
                            onClick={() =>
                              toggleActiveM.mutate({
                                table: "counters",
                                id: c.id,
                                active: !c.active,
                              })
                            }
                          >
                            {c.label} {c.active ? "(פעיל)" : "(כבוי)"}
                          </Button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Devices (Kiosk & Displays) */}
            <section className="rounded-3xl border bg-card p-6">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Monitor className="h-5 w-5 text-primary" />
                עמדות קיוסק ומסכי תצוגה
              </h2>

              <form
                className="mt-4 grid gap-3 sm:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (deviceForm.name.trim().length >= 2) createDeviceM.mutate();
                }}
              >
                <select
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  value={deviceForm.branchId}
                  onChange={(e) => setDeviceForm({ ...deviceForm, branchId: e.target.value })}
                >
                  {d.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <select
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  value={deviceForm.kind}
                  onChange={(e) =>
                    setDeviceForm({
                      ...deviceForm,
                      kind: e.target.value as "kiosk" | "display",
                    })
                  }
                >
                  <option value="kiosk">עמדת קיוסק</option>
                  <option value="display">מסך דלפק</option>
                </select>
                <Input
                  placeholder="שם העמדה"
                  value={deviceForm.name}
                  onChange={(e) => setDeviceForm({ ...deviceForm, name: e.target.value })}
                />
                <Button type="submit" className="gap-1.5" disabled={createDeviceM.isPending}>
                  <Plus className="h-4 w-4" />
                  יצירת עמדה
                </Button>
              </form>

              <div className="mt-4 divide-y">
                {d.devices.map((dev) => {
                  const branch = d.branches.find((b) => b.id === dev.branch_id);
                  const url =
                    dev.kind === "kiosk"
                      ? `/kiosk?device=${dev.token}`
                      : `/queue-display?branch=${branch?.code ?? "student"}`;
                  return (
                    <div
                      key={dev.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div>
                        <div className="font-bold">{dev.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {branch?.name} · {dev.kind === "kiosk" ? "קיוסק" : "מסך תצוגה"} ·{" "}
                          {dev.active ? "פעיל" : "מושבת"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          onClick={() => copyUrl(url)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          העתק כתובת
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            toggleActiveM.mutate({
                              table: "display_devices",
                              id: dev.id,
                              active: !dev.active,
                            })
                          }
                        >
                          {dev.active ? "השבת" : "הפעל"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Staff Users */}
            <section className="rounded-3xl border bg-card p-6">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Users className="h-5 w-5 text-primary" />
                צוות וקודי PIN
              </h2>

              <form
                className="mt-4 grid gap-3 sm:grid-cols-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  createStaffM.mutate();
                }}
              >
                <Input
                  placeholder="שם העובד"
                  value={staffForm.name}
                  onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                />
                <select
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  value={staffForm.role}
                  onChange={(e) =>
                    setStaffForm({
                      ...staffForm,
                      role: e.target.value as "admin" | "agent",
                    })
                  }
                >
                  <option value="agent">נציג דלפק</option>
                  <option value="admin">מנהל מערכת</option>
                </select>
                <select
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  value={staffForm.branchId}
                  disabled={staffForm.role === "admin"}
                  onChange={(e) => setStaffForm({ ...staffForm, branchId: e.target.value })}
                >
                  {d.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <Input
                  type="password"
                  inputMode="numeric"
                  placeholder="PIN (6-8 ספרות)"
                  value={staffForm.pin}
                  onChange={(e) =>
                    setStaffForm({
                      ...staffForm,
                      pin: e.target.value.replace(/\D/g, "").slice(0, 8),
                    })
                  }
                />
                <Button
                  type="submit"
                  className="gap-1.5"
                  disabled={staffForm.name.trim().length < 2 || staffForm.pin.length < 6}
                >
                  <Plus className="h-4 w-4" />
                  הוספת עובד
                </Button>
              </form>

              <div className="mt-4 divide-y">
                {d.staff.map((u) => {
                  const branch = d.branches.find((b) => b.id === u.branch_id);
                  return (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div>
                        <span className="font-bold">{u.name}</span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {u.role === "admin" ? "מנהל" : `נציג (${branch?.name ?? ""})`} ·{" "}
                          {u.active ? "פעיל" : "מושבת"}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          toggleActiveM.mutate({
                            table: "staff_users",
                            id: u.id,
                            active: !u.active,
                          })
                        }
                      >
                        {u.active ? "השבת" : "הפעל"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Google Sheets Catalog */}
            <section className="rounded-3xl border bg-card p-6">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Database className="h-5 w-5 text-primary" />
                חיבור קטלוג ונתוני כיסוי (Google Sheets)
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                חיבור ישיר ל-Google Sheets API באמצעות GOOGLE_SHEETS_API_KEY. הקטלוג ונתוני הכיסוי
                עבור נועה AI נטענים רק מגיליון מאומת זה.
              </p>

              <form
                className="mt-4 grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveCatalogM.mutate();
                }}
              >
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="grid gap-1 text-xs font-medium">
                    כתובת הגיליון (Google Sheets URL)
                    <Input
                      value={catalog.spreadsheetUrl}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      onChange={(e) => setCatalog({ ...catalog, spreadsheetUrl: e.target.value })}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    טווח קטלוג מוצרים (למשל Products!A1:E500)
                    <Input
                      value={catalog.catalogRange}
                      onChange={(e) => setCatalog({ ...catalog, catalogRange: e.target.value })}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    טווח נתוני כיסוי (למשל Coverage!A1:D200)
                    <Input
                      value={catalog.coverageRange}
                      onChange={(e) => setCatalog({ ...catalog, coverageRange: e.target.value })}
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <label className="grid gap-1 text-xs font-medium">
                    עמודת מק&quot;ט
                    <Input
                      value={catalog.columns.sku}
                      onChange={(e) =>
                        setCatalog({
                          ...catalog,
                          columns: { ...catalog.columns, sku: e.target.value },
                        })
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    עמודת שם מוצר
                    <Input
                      value={catalog.columns.name}
                      onChange={(e) =>
                        setCatalog({
                          ...catalog,
                          columns: { ...catalog.columns, name: e.target.value },
                        })
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    עמודת יחידה
                    <Input
                      value={catalog.columns.unit}
                      onChange={(e) =>
                        setCatalog({
                          ...catalog,
                          columns: { ...catalog.columns, unit: e.target.value },
                        })
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    עמודת כינויים עממיים
                    <Input
                      value={catalog.columns.aliases}
                      onChange={(e) =>
                        setCatalog({
                          ...catalog,
                          columns: { ...catalog.columns, aliases: e.target.value },
                        })
                      }
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button type="submit" className="gap-1.5" disabled={saveCatalogM.isPending}>
                    <CheckCircle2 className="h-4 w-4" />
                    שמירת הגדרות
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={testCatalogM.isPending}
                    onClick={() => testCatalogM.mutate()}
                  >
                    בדיקת חיבור לגיליון
                  </Button>
                </div>
              </form>
            </section>

            {/* Audit Log */}
            <section className="rounded-3xl border bg-card p-6">
              <h2 className="text-xl font-bold">יומן פעולות אחרונות</h2>
              {d.audit.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">אין פעולות מתועדות עדיין.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-right text-sm">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground">
                        <th className="py-2 font-medium">מועד</th>
                        <th className="py-2 font-medium">פעולה</th>
                        <th className="py-2 font-medium">משתמש</th>
                        <th className="py-2 font-medium">סניף</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {d.audit.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2 text-xs text-muted-foreground tabular-nums">
                            {new Date(a.createdAt).toLocaleString("he-IL")}
                          </td>
                          <td className="py-2 font-mono text-xs">{a.action}</td>
                          <td className="py-2">{a.staff}</td>
                          <td className="py-2 text-muted-foreground">{a.branch || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
