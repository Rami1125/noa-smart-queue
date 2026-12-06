import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Monitor, Settings, Ticket, Users } from "lucide-react";
import { BrandMark } from "@/components/queue/Brand";
import { getDisplay, getPublicBranches } from "@/lib/public.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Noa Smart Queue | ח. סבן חומרי בניין" },
      {
        name: "description",
        content: 'מערכת תורים חכמה עם נועה AI – ח. סבן חומרי בניין (1994) בע"מ',
      },
    ],
  }),
  component: HomeHub,
});

function HomeHub() {
  const fetchBranches = useServerFn(getPublicBranches);
  const fetchDisplay = useServerFn(getDisplay);

  const branchesQ = useQuery({
    queryKey: ["public-branches"],
    queryFn: () => fetchBranches(),
  });

  const activeBranch = (branchesQ.data ?? []).find((b) => b.active);

  const displayQ = useQuery({
    queryKey: ["hub-display", activeBranch?.code ?? "student"],
    queryFn: () => fetchDisplay({ data: { branch: activeBranch?.code ?? "student" } }),
    refetchInterval: 5000,
  });

  const display = displayQ.data;

  return (
    <div className="min-h-screen bg-gradient-sky text-foreground">
      <header className="border-b bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-lg font-black text-primary whitespace-nowrap shrink-0"
          >
            <BrandMark className="h-8 w-8 shrink-0" />
            <span>ח. סבן חומרי בניין</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex">
            <Link
              to="/kiosk"
              className="transition-colors hover:text-foreground whitespace-nowrap shrink-0"
            >
              קיוסק
            </Link>
            <Link
              to="/queue-display"
              search={{ branch: activeBranch?.code ?? "student" }}
              className="transition-colors hover:text-foreground whitespace-nowrap shrink-0"
            >
              מסך תורים
            </Link>
            <Link
              to="/staff"
              className="transition-colors hover:text-foreground whitespace-nowrap shrink-0"
            >
              עמדת נציג
            </Link>
            <Link
              to="/admin"
              className="transition-colors hover:text-foreground whitespace-nowrap shrink-0"
            >
              ניהול
            </Link>
          </nav>

          <div className="shrink-0">
            <Link
              to="/kiosk"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap shrink-0"
            >
              פתיחת קיוסק
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12">
        <section className="grid items-stretch gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="flex flex-col justify-between rounded-3xl border bg-card p-8 shadow-elegant animate-fade-up">
            <div>
              <p className="text-sm font-medium text-muted-foreground">
                ח. סבן חומרי בניין (1994) בע&quot;מ · Noa Smart Queue
              </p>
              <h1 className="mt-3 text-balance text-4xl font-black tracking-tight text-foreground sm:text-5xl">
                ניהול תורים חכם וייעוץ מקצועי עם נועה AI
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
                המערכת המרכזית לחוויית השירות בסניפי ח. סבן: הנפקת מספר תור בעמדת הכניסה, התייעצות
                עם נועה AI על חומרי בניין וכמויות, הכנת רשימת מוצרים מראש והצגת הקריאות בזמן אמת על
                מסכי הדלפק.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/kiosk"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-gradient-primary px-6 py-3 text-base font-bold text-primary-foreground transition-transform active:scale-[0.99] whitespace-nowrap shrink-0"
              >
                <Ticket className="h-5 w-5" />
                כניסה לעמדת קיוסק
              </Link>
              <Link
                to="/staff"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border bg-background px-6 py-3 text-base font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
              >
                <Users className="h-5 w-5" />
                ממשק נציג דלפק
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border bg-card p-8">
            <div>
              <div className="flex items-center justify-between gap-4 border-b pb-4">
                <h2 className="text-lg font-bold">סטטוס תור חי</h2>
                <span className="text-sm text-muted-foreground">
                  {activeBranch ? `סניף ${activeBranch.name}` : "טוען סניף..."}
                </span>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-6">
                <div>
                  <div className="text-xs font-medium text-muted-foreground">בתור כעת</div>
                  <div className="mt-1 text-5xl font-black text-primary tabular-nums">
                    {display && display.ok && display.current ? display.current.ticketNumber : "—"}
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {display && display.ok && display.current
                      ? display.current.counter
                      : "אין קריאה פעילה"}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-muted-foreground">ממתינים</div>
                  <div className="mt-1 text-5xl font-black text-foreground tabular-nums">
                    {display && display.ok ? display.waiting : 0}
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">בסניף הפעיל</div>
                </div>
              </div>
            </div>

            <div className="mt-8 border-t pt-4">
              <div className="text-xs font-medium text-muted-foreground">סניפים במערכת</div>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                {(branchesQ.data ?? []).map((b) => (
                  <div key={b.id} className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">{b.name}</span>
                    <span className="text-muted-foreground">
                      · {b.active ? "פעיל" : "בהמתנה לפיילוט"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/kiosk"
            className="group flex flex-col justify-between rounded-2xl border bg-card p-6 transition-colors hover:border-primary/50"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-primary">
                <Ticket className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold group-hover:text-primary">עמדת קיוסק לקוחות</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                הוצאת מספר תור בלחיצה, שיחה עם נועה AI והכנת רשימת מוצרים.
              </p>
            </div>
            <div className="mt-5 text-sm font-semibold text-primary">פתיחת קיוסק ←</div>
          </Link>

          <Link
            to="/queue-display"
            search={{ branch: activeBranch?.code ?? "student" }}
            className="group flex flex-col justify-between rounded-2xl border bg-card p-6 transition-colors hover:border-primary/50"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-primary">
                <Monitor className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold group-hover:text-primary">
                מסך קריאות תור 16:9
              </h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                תצוגת Digital Signage ייעודית למסכי הדלפק ול-MonitorsAnyWhere.
              </p>
            </div>
            <div className="mt-5 text-sm font-semibold text-primary">פתיחת מסך ←</div>
          </Link>

          <Link
            to="/staff"
            className="group flex flex-col justify-between rounded-2xl border bg-card p-6 transition-colors hover:border-primary/50"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-primary">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold group-hover:text-primary">ממשק נציגי דלפק</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                קריאה ללקוח הבא, התחלת וגמר טיפול וצפייה ברשימות המוצרים.
              </p>
            </div>
            <div className="mt-5 text-sm font-semibold text-primary">כניסת נציג ←</div>
          </Link>

          <Link
            to="/admin"
            className="group flex flex-col justify-between rounded-2xl border bg-card p-6 transition-colors hover:border-primary/50"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-primary">
                <Settings className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold group-hover:text-primary">ממשק מנהל והגדרות</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                ניהול סניפים, עמדות, קודי PIN וחיבור קטלוג Google Sheets.
              </p>
            </div>
            <div className="mt-5 text-sm font-semibold text-primary">פתיחת ניהול ←</div>
          </Link>
        </section>
      </main>
    </div>
  );
}
