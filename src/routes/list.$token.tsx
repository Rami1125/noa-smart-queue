import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Brand } from "@/components/queue/Brand";
import { ListEditor } from "@/components/queue/ListEditor";
import { t } from "@/lib/kiosk-i18n";
import { getCustomerList } from "@/lib/public.functions";

export const Route = createFileRoute("/list/$token")({
  head: () => ({
    meta: [{ title: "רשימת מוצרים | ח. סבן חומרי בניין" }],
  }),
  component: CustomerListPage,
});

const STATUS_LABEL: Record<string, string> = {
  WAITING: "ממתין בתור",
  CALLED: "נקרא לדלפק!",
  SERVING: "בטיפול בדלפק",
  COMPLETED: "הטיפול הסתיים",
  CANCELLED: "בוטל",
  NO_SHOW: "לא ניגש",
};

function CustomerListPage() {
  const { token } = Route.useParams();
  const fetchList = useServerFn(getCustomerList);

  const q = useQuery({
    queryKey: ["list", token],
    queryFn: () => fetchList({ data: { token } }),
    refetchInterval: 5000,
  });

  if (q.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6">
        <div className="text-muted-foreground">טוען רשימה...</div>
      </div>
    );
  }

  if (!q.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6" dir="rtl">
        <div className="max-w-md rounded-3xl border bg-card p-8 text-center shadow-elegant">
          <Brand />
          <h1 className="mt-6 text-xl font-bold">הרשימה לא נמצאה</h1>
          <p className="mt-2 text-sm text-muted-foreground">הקישור אינו תקין או שתוקפו פג.</p>
        </div>
      </div>
    );
  }

  const editable = ["WAITING", "CALLED"].includes(q.data.status);

  return (
    <div className="min-h-screen bg-gradient-sky text-foreground" dir="rtl">
      <header className="border-b bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <Brand />
          <div className="text-left">
            <div className="text-lg font-black text-primary tabular-nums">
              תור #{q.data.ticketNumber}
            </div>
            <div className="text-xs text-muted-foreground">
              קוד {q.data.shortCode} · {STATUS_LABEL[q.data.status] ?? q.data.status}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8">
        {editable ? (
          <ListEditor token={token} lang="he" />
        ) : (
          <div className="rounded-3xl border bg-card p-6">
            <h2 className="text-lg font-bold">
              {t.he.summary} · {q.data.items.length} {t.he.items}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              הרשימה נעולה לעריכה כי התור בסטטוס {STATUS_LABEL[q.data.status] ?? q.data.status}.
            </p>
            {q.data.items.length > 0 && (
              <ul className="mt-4 divide-y">
                {q.data.items.map((i) => (
                  <li key={i.id} className="flex items-center justify-between py-3">
                    <div>
                      <div className="font-medium">{i.product_name}</div>
                      {i.sku && (
                        <div className="text-xs text-muted-foreground">מק&quot;ט {i.sku}</div>
                      )}
                    </div>
                    <div className="font-bold tabular-nums">
                      {i.quantity} {i.unit}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
