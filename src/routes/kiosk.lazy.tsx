import { lazy, Suspense, useState } from "react";
import { createLazyFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Bot,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Globe,
  Plus,
  Send,
  Ticket,
} from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/queue/Brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t, type Lang } from "@/lib/kiosk-i18n";
import type { NoaSuggestedItem } from "@/lib/noa.server";
import {
  addListItem,
  consultNoa,
  getCatalogAvailability,
  getKioskConfig,
  issueTicket,
} from "@/lib/public.functions";

const LazyQRCodeSVG = lazy(() => import("qrcode.react").then((m) => ({ default: m.QRCodeSVG })));
const LazyListEditor = lazy(() =>
  import("@/components/queue/ListEditor").then((m) => ({ default: m.ListEditor })),
);

type IssuedTicket = {
  ticketNumber: number;
  ahead: number;
  listToken: string;
  shortCode: string;
  branchName: string;
};

type Screen = "welcome" | "ticket" | "noa" | "calc" | "list";

export const Route = createLazyFileRoute("/kiosk")({
  component: KioskPage,
});

function KioskPage() {
  const search = Route.useSearch();
  const [lang, setLang] = useState<Lang>("he");
  const [screen, setScreen] = useState<Screen>("welcome");
  const [ticket, setTicket] = useState<IssuedTicket | null>(null);
  const [chatHistory, setChatHistory] = useState<
    { role: "user" | "assistant"; text: string; items?: NoaSuggestedItem[] }[]
  >([]);
  const [question, setQuestion] = useState("");
  const [areaSqm, setAreaSqm] = useState("10");
  const [selectedCovIdx, setSelectedCovIdx] = useState(0);

  const s = t[lang];
  const dir = "rtl";

  const fetchConfig = useServerFn(getKioskConfig);
  const doIssue = useServerFn(issueTicket);
  const fetchCatalogAvail = useServerFn(getCatalogAvailability);
  const doConsult = useServerFn(consultNoa);
  const doAddItem = useServerFn(addListItem);

  const configQ = useQuery({
    queryKey: ["kiosk-config", search.device ?? "", search.branch ?? ""],
    queryFn: () =>
      fetchConfig({
        data: {
          ...(search.device ? { device: search.device } : {}),
          ...(search.branch ? { branch: search.branch } : {}),
        },
      }),
  });

  const catalogQ = useQuery({
    queryKey: ["kiosk-catalog-availability"],
    queryFn: () => fetchCatalogAvail(),
  });

  const issueM = useMutation({
    mutationFn: async (opts: { serviceType: "regular" | "noa"; nextScreen: Screen }) => {
      if (!configQ.data || !configQ.data.ok) {
        throw new Error(s.notConfigured);
      }
      const res = await doIssue({
        data: {
          device: configQ.data.deviceToken,
          serviceType: opts.serviceType,
          language: lang,
        },
      });
      return { res, nextScreen: opts.nextScreen };
    },
    onSuccess: ({ res, nextScreen }) => {
      setTicket(res);
      setScreen(nextScreen);
    },
    onError: (err) => toast.error(err.message),
  });

  const consultM = useMutation({
    mutationFn: async (qText: string) => {
      const res = await doConsult({
        data: {
          question: qText,
          history: chatHistory.map((m) => ({ role: m.role, text: m.text })),
          language: lang,
          ...(ticket?.listToken ? { listToken: ticket.listToken } : {}),
        },
      });
      return { qText, res };
    },
    onSuccess: ({ qText, res }) => {
      if (res.status === "catalog_not_configured") {
        toast.info(s.noaPending);
        return;
      }
      if (res.status === "gemini_not_configured") {
        toast.error(res.message);
        return;
      }
      setChatHistory((prev) => [
        ...prev,
        { role: "user", text: qText },
        { role: "assistant", text: res.reply, items: res.suggestedItems },
      ]);
      setQuestion("");
    },
    onError: (err) => toast.error(err.message),
  });

  const addSuggestedM = useMutation({
    mutationFn: async (item: NoaSuggestedItem) => {
      let activeTicket = ticket;
      if (!activeTicket && configQ.data?.ok) {
        activeTicket = await doIssue({
          data: {
            device: configQ.data.deviceToken,
            serviceType: "noa",
            language: lang,
          },
        });
        setTicket(activeTicket);
      }
      if (!activeTicket) throw new Error(s.notConfigured);
      await doAddItem({
        data: {
          token: activeTicket.listToken,
          item: {
            productName: item.productName,
            quantity: item.quantity,
            unit: item.unit,
            ...(item.sku ? { sku: item.sku } : {}),
            ...(item.reason ? { customerNote: item.reason } : {}),
          },
        },
      });
    },
    onSuccess: () => toast.success("המוצר נוסף לרשימה"),
    onError: (err) => toast.error(err.message),
  });

  const resetKiosk = () => {
    setTicket(null);
    setChatHistory([]);
    setQuestion("");
    setScreen("welcome");
  };

  const ensureTicketAndOpen = (target: Screen, serviceType: "regular" | "noa") => {
    if (ticket) {
      setScreen(target);
      return;
    }
    issueM.mutate({ serviceType, nextScreen: target });
  };

  if (configQ.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6">
        <div className="text-lg font-medium text-muted-foreground">טוען עמדת קיוסק...</div>
      </div>
    );
  }

  if (!configQ.data?.ok) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6" dir={dir}>
        <div className="max-w-md rounded-3xl border bg-card p-8 text-center shadow-elegant">
          <Brand />
          <h1 className="mt-6 text-2xl font-bold">{s.notConfigured}</h1>
          <p className="mt-2 text-muted-foreground">{s.notConfiguredSub}</p>
        </div>
      </div>
    );
  }

  const listUrl =
    typeof window !== "undefined" && ticket
      ? `${window.location.origin}/list/${ticket.listToken}`
      : "";

  const coverageRows = catalogQ.data?.coverageRows ?? [];
  const activeCovRow = coverageRows[selectedCovIdx];

  return (
    <div className="min-h-screen bg-gradient-sky text-foreground" dir={dir}>
      <header className="border-b bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-4">
          <Brand subtitle={`סניף ${configQ.data.branchName}`} />
          <div className="flex items-center gap-3">
            {ticket && (
              <div className="text-sm font-bold text-primary tabular-nums whitespace-nowrap">
                תור #{ticket.ticketNumber} · קוד {ticket.shortCode}
              </div>
            )}
            <Button
              variant="outline"
              className="min-h-[44px] gap-2 whitespace-nowrap shrink-0"
              onClick={() => setLang((l) => (l === "he" ? "ar" : "he"))}
            >
              <Globe className="h-4 w-4" />
              {lang === "he" ? "العربية" : "עברית"}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {screen === "welcome" && (
          <div className="animate-fade-up">
            <div className="text-center">
              <h1 className="text-balance text-3xl font-black text-foreground sm:text-5xl">
                {s.welcome}
              </h1>
              <p className="mt-3 text-lg text-muted-foreground sm:text-xl">{s.headline}</p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2">
              <button
                type="button"
                disabled={issueM.isPending}
                onClick={() => issueM.mutate({ serviceType: "regular", nextScreen: "ticket" })}
                className="flex min-h-[168px] flex-col justify-between rounded-3xl bg-gradient-primary p-7 text-right text-primary-foreground shadow-elegant transition-transform hover:scale-[1.01] active:scale-[0.99]"
              >
                <Ticket className="h-10 w-10" />
                <div>
                  <div className="text-2xl font-black">{s.getTicket}</div>
                  <div className="mt-1 text-base opacity-90">{s.getTicketSub}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={issueM.isPending}
                onClick={() => ensureTicketAndOpen("noa", "noa")}
                className="flex min-h-[168px] flex-col justify-between rounded-3xl border bg-card p-7 text-right transition-colors hover:border-primary"
              >
                <Bot className="h-10 w-10 text-primary" />
                <div>
                  <div className="text-2xl font-black text-foreground">{s.noa}</div>
                  <div className="mt-1 text-base text-muted-foreground">{s.noaSub}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={issueM.isPending}
                onClick={() => ensureTicketAndOpen("calc", "noa")}
                className="flex min-h-[156px] flex-col justify-between rounded-3xl border bg-card p-7 text-right transition-colors hover:border-primary"
              >
                <Calculator className="h-9 w-9 text-primary" />
                <div>
                  <div className="text-2xl font-black text-foreground">{s.calc}</div>
                  <div className="mt-1 text-base text-muted-foreground">{s.calcSub}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={issueM.isPending}
                onClick={() => ensureTicketAndOpen("list", "noa")}
                className="flex min-h-[156px] flex-col justify-between rounded-3xl border bg-card p-7 text-right transition-colors hover:border-primary"
              >
                <ClipboardList className="h-9 w-9 text-primary" />
                <div>
                  <div className="text-2xl font-black text-foreground">{s.list}</div>
                  <div className="mt-1 text-base text-muted-foreground">{s.listSub}</div>
                </div>
              </button>
            </div>
          </div>
        )}

        {screen === "ticket" && ticket && (
          <div className="mx-auto max-w-3xl rounded-3xl border bg-card p-8 shadow-elegant animate-fade-up">
            <div className="flex flex-col items-center text-center">
              <CheckCircle2 className="h-12 w-12 text-success" />
              <div className="mt-3 text-base font-medium text-muted-foreground">
                {s.yourNumber} · {ticket.branchName}
              </div>
              <div className="mt-2 text-8xl font-black tracking-tight text-primary tabular-nums">
                {ticket.ticketNumber}
              </div>
              <div className="mt-2 text-xl font-bold text-foreground">{s.ahead(ticket.ahead)}</div>
            </div>

            <div className="mt-8 grid items-center gap-6 border-y py-6 sm:grid-cols-2">
              <div className="flex flex-col items-center gap-2">
                {listUrl && (
                  <div className="rounded-2xl border bg-white p-3">
                    <Suspense fallback={<div className="h-[132px] w-[132px]" />}>
                      <LazyQRCodeSVG value={listUrl} size={132} />
                    </Suspense>
                  </div>
                )}
                <div className="text-center text-xs text-muted-foreground">{s.scan}</div>
              </div>
              <div className="text-center sm:text-right">
                <div className="text-sm text-muted-foreground">{s.code}</div>
                <div className="mt-1 font-mono text-4xl font-black tracking-widest text-foreground tabular-nums">
                  {ticket.shortCode}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{s.listNote}</p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button
                size="lg"
                className="min-h-[52px] gap-2 px-6 text-base"
                onClick={() => setScreen("noa")}
              >
                <Bot className="h-5 w-5" />
                {s.consultNoa}
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="min-h-[52px] gap-2 px-6 text-base"
                onClick={() => setScreen("list")}
              >
                <ClipboardList className="h-5 w-5" />
                {s.addItems}
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="min-h-[52px] px-6 text-base"
                onClick={resetKiosk}
              >
                {s.finish}
              </Button>
            </div>
          </div>
        )}

        {screen === "noa" && (
          <div className="space-y-6 animate-fade-up">
            <div className="flex items-center justify-between gap-4">
              <Button
                variant="outline"
                className="min-h-[44px] gap-2"
                onClick={() => setScreen(ticket ? "ticket" : "welcome")}
              >
                <ArrowRight className="h-4 w-4" />
                {s.back}
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  className="min-h-[44px] gap-2"
                  onClick={() => setScreen("list")}
                >
                  <ClipboardList className="h-4 w-4" />
                  {s.addItems}
                </Button>
                <Button variant="outline" className="min-h-[44px]" onClick={resetKiosk}>
                  {s.finish}
                </Button>
              </div>
            </div>

            {!catalogQ.data?.connected ? (
              <div className="rounded-3xl border bg-card p-8 text-center">
                <Bot className="mx-auto h-12 w-12 text-primary" />
                <h2 className="mt-4 text-2xl font-bold">{s.noaPending}</h2>
                <p className="mx-auto mt-2 max-w-xl text-muted-foreground">{s.noaPendingSub}</p>
                <Button
                  size="lg"
                  className="mt-6 min-h-[52px] gap-2 px-6 text-base"
                  onClick={() => setScreen("list")}
                >
                  <ClipboardList className="h-5 w-5" />
                  {s.addItems}
                </Button>
              </div>
            ) : (
              <div className="rounded-3xl border bg-card p-6">
                <div className="flex items-center justify-between border-b pb-4">
                  <div className="flex items-center gap-2 text-xl font-bold">
                    <Bot className="h-6 w-6 text-primary" />
                    {s.noa}
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {catalogQ.data.productCount} פריטים בקטלוג המאומת
                  </span>
                </div>

                <div className="mt-4 max-h-[380px] space-y-4 overflow-y-auto p-1">
                  {chatHistory.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      שאלו את נועה על חומרי בניין, שיטות עבודה, התאמת מוצרים וכמויות מהקטלוג המאומת.
                    </p>
                  )}
                  {chatHistory.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-2xl p-4 ${
                        m.role === "user"
                          ? "bg-primary/10 text-foreground"
                          : "border bg-background text-foreground"
                      }`}
                    >
                      <div className="text-xs font-bold text-muted-foreground">
                        {m.role === "user" ? "אתם" : "נועה AI"}
                      </div>
                      <div className="mt-1 whitespace-pre-wrap text-base">{m.text}</div>
                      {m.items && m.items.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                          {m.items.map((it, i) => (
                            <Button
                              key={i}
                              size="sm"
                              variant="secondary"
                              className="min-h-[40px] gap-1.5"
                              onClick={() => addSuggestedM.mutate(it)}
                            >
                              <Plus className="h-4 w-4" />
                              {it.productName} ({it.quantity} {it.unit})
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <form
                  className="mt-4 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (question.trim()) consultM.mutate(question.trim());
                  }}
                >
                  <Input
                    className="h-14 text-base"
                    placeholder="לדוגמה: איזה דבק קרמיקה מתאים לחדר רטוב של 18 מ״ר?"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                  />
                  <Button
                    type="submit"
                    size="lg"
                    className="h-14 gap-2 px-6"
                    disabled={!question.trim() || consultM.isPending}
                  >
                    <Send className="h-4 w-4" />
                    שליחה
                  </Button>
                </form>
              </div>
            )}
          </div>
        )}

        {screen === "calc" && (
          <div className="space-y-6 animate-fade-up">
            <div className="flex items-center justify-between gap-4">
              <Button
                variant="outline"
                className="min-h-[44px] gap-2"
                onClick={() => setScreen(ticket ? "ticket" : "welcome")}
              >
                <ArrowRight className="h-4 w-4" />
                {s.back}
              </Button>
              <Button variant="outline" className="min-h-[44px]" onClick={resetKiosk}>
                {s.finish}
              </Button>
            </div>

            {!catalogQ.data?.hasCoverage ? (
              <div className="rounded-3xl border bg-card p-8 text-center">
                <Calculator className="mx-auto h-12 w-12 text-primary" />
                <h2 className="mt-4 text-2xl font-bold">{s.calcPending}</h2>
                <Button
                  size="lg"
                  className="mt-6 min-h-[52px] gap-2 px-6"
                  onClick={() => setScreen("list")}
                >
                  <ClipboardList className="h-5 w-5" />
                  {s.addItems}
                </Button>
              </div>
            ) : (
              <div className="rounded-3xl border bg-card p-6">
                <h2 className="text-xl font-bold">{s.calc}</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-1 text-sm font-medium">
                    סוג עבודה / מוצר מהטבלה המאומתת
                    <select
                      className="h-12 rounded-md border bg-background px-3"
                      value={selectedCovIdx}
                      onChange={(e) => setSelectedCovIdx(Number(e.target.value))}
                    >
                      {coverageRows.map((row, idx) => (
                        <option key={idx} value={idx}>
                          {Object.values(row).slice(0, 2).join(" — ")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-medium">
                    מידה (מ&quot;ר / מ&quot;א)
                    <Input
                      className="h-12"
                      type="number"
                      min="0.1"
                      step="any"
                      value={areaSqm}
                      onChange={(e) => setAreaSqm(e.target.value)}
                    />
                  </label>
                </div>
                {activeCovRow && (
                  <div className="mt-4 rounded-2xl border bg-background p-4 text-sm">
                    <div className="font-semibold">נתוני כיסוי מאומתים מהגיליון:</div>
                    <div className="mt-2 grid gap-1 text-muted-foreground">
                      {Object.entries(activeCovRow).map(([k, v]) => (
                        <div key={k}>
                          {k}: <span className="font-medium text-foreground">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {screen === "list" && ticket && (
          <div className="space-y-6 animate-fade-up">
            <div className="flex items-center justify-between gap-4">
              <Button
                variant="outline"
                className="min-h-[44px] gap-2"
                onClick={() => setScreen("ticket")}
              >
                <ArrowRight className="h-4 w-4" />
                {s.back}
              </Button>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-muted-foreground tabular-nums">
                  תור #{ticket.ticketNumber} · קוד {ticket.shortCode}
                </span>
                <Button className="min-h-[44px]" onClick={resetKiosk}>
                  {s.finish}
                </Button>
              </div>
            </div>

            <Suspense
              fallback={
                <div className="rounded-3xl border bg-card p-6 text-center text-muted-foreground">
                  טוען עורך רשימה...
                </div>
              }
            >
              <LazyListEditor token={ticket.listToken} lang={lang} />
            </Suspense>
          </div>
        )}
      </main>
    </div>
  );
}
