import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Volume2, VolumeX } from "lucide-react";
import { BrandMark } from "@/components/queue/Brand";
import { Button } from "@/components/ui/button";
import { getDisplay } from "@/lib/public.functions";

type DisplaySearch = {
  branch: string;
};

export const Route = createFileRoute("/queue-display")({
  validateSearch: (search: Record<string, unknown>): DisplaySearch => ({
    branch: typeof search["branch"] === "string" && search["branch"] ? search["branch"] : "student",
  }),
  head: () => ({
    meta: [{ title: "מסך קריאות תור | ח. סבן חומרי בניין" }],
  }),
  component: QueueDisplayPage,
});

function playCallChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };
    playTone(587.33, 0, 0.25);
    playTone(880, 0.18, 0.4);
  } catch {
    // Ignore autoplay audio block
  }
}

function QueueDisplayPage() {
  const { branch } = Route.useSearch();
  const fetchDisplay = useServerFn(getDisplay);
  const [soundOn, setSoundOn] = useState(false);
  const [nowStr, setNowStr] = useState("");
  const [flashKey, setFlashKey] = useState(0);
  const prevEventRef = useRef<number | null>(null);

  const q = useQuery({
    queryKey: ["queue-display", branch],
    queryFn: () => fetchDisplay({ data: { branch } }),
    refetchInterval: 2500,
    retry: true,
  });

  useEffect(() => {
    const tick = () => {
      setNowStr(
        new Date().toLocaleTimeString("he-IL", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jerusalem",
        }),
      );
    };
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);

  const lastEventId = q.data?.ok ? q.data.lastEventId : 0;

  useEffect(() => {
    if (prevEventRef.current === null) {
      prevEventRef.current = lastEventId;
      return;
    }
    if (lastEventId > prevEventRef.current) {
      prevEventRef.current = lastEventId;
      setFlashKey((k) => k + 1);
      if (soundOn) playCallChime();
    }
  }, [lastEventId, soundOn]);

  if (q.data && !q.data.ok) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-8 text-center">
        <div className="rounded-3xl border bg-card p-10 shadow-elegant">
          <h1 className="text-3xl font-black text-foreground">סניף לא פעיל או לא נמצא</h1>
          <p className="mt-2 text-lg text-muted-foreground">בדקו את כתובת המסך (branch={branch})</p>
        </div>
      </div>
    );
  }

  const data = q.data?.ok ? q.data : null;

  return (
    <div
      className="flex min-h-screen flex-col justify-between bg-gradient-sky p-6 text-foreground lg:p-10"
      dir="rtl"
    >
      <header className="flex items-center justify-between gap-6 rounded-2xl border bg-card px-8 py-5">
        <div className="flex items-center gap-4">
          <BrandMark className="h-11 w-11" />
          <div>
            <h1 className="text-2xl font-black text-primary lg:text-3xl">ח. סבן – קריאה לשירות</h1>
            <p className="text-sm font-medium text-muted-foreground lg:text-base">
              {data ? `סניף ${data.branchName}` : "מתחבר למערכת התורים..."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-5">
          <div className="text-right">
            <div className="text-xs text-muted-foreground">ממתינים בתור</div>
            <div className="text-2xl font-black tabular-nums">{data ? data.waiting : 0}</div>
          </div>
          <div className="h-10 w-px bg-border" />
          <div className="text-3xl font-black tabular-nums">{nowStr}</div>
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11"
            aria-label={soundOn ? "השתק צליל קריאה" : "הפעל צליל קריאה"}
            onClick={() => setSoundOn((v) => !v)}
          >
            {soundOn ? (
              <Volume2 className="h-5 w-5 text-primary" />
            ) : (
              <VolumeX className="h-5 w-5" />
            )}
          </Button>
        </div>
      </header>

      <main className="my-6 flex flex-1 items-center justify-center">
        {data?.current ? (
          <div
            key={flashKey}
            className="grid w-full max-w-6xl items-center gap-8 rounded-3xl border bg-card p-10 shadow-elegant animate-call lg:grid-cols-2 lg:p-16"
          >
            <div className="text-center lg:border-l lg:pl-10">
              <div className="text-2xl font-bold text-muted-foreground lg:text-3xl">מספר תור</div>
              <div className="mt-3 text-[7rem] leading-none font-black tracking-tight text-primary tabular-nums lg:text-[11rem]">
                {data.current.ticketNumber}
              </div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-muted-foreground lg:text-3xl">נא לגשת אל</div>
              <div className="mt-4 text-6xl font-black text-foreground lg:text-8xl">
                {data.current.counter || "דלפק"}
              </div>
              {data.current.recall > 0 && (
                <div className="mt-4 text-lg font-bold text-warning-foreground">
                  קריאה חוזרת ({data.current.recall})
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="w-full max-w-4xl rounded-3xl border bg-card p-14 text-center shadow-elegant">
            <div className="text-4xl font-black text-primary lg:text-5xl">ממתינים לקריאה הבאה</div>
            <p className="mt-4 text-xl text-muted-foreground">
              נא להמתין עם מספר התור · מספרכם יופיע על גבי המסך
            </p>
          </div>
        )}
      </main>

      <footer className="rounded-2xl border bg-card px-8 py-5">
        <div className="mb-3 text-sm font-bold text-muted-foreground">תורים אחרונים שנקראו</div>
        {data && data.recent.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {data.recent.map((r, i) => (
              <div
                key={`${r.ticketNumber}-${i}`}
                className="flex items-center justify-between rounded-xl border bg-background px-4 py-3"
              >
                <span className="text-2xl font-black text-primary tabular-nums">
                  {r.ticketNumber}
                </span>
                <span className="text-sm font-medium text-muted-foreground">{r.counter}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">טרם בוצעו קריאות קודמות היום</div>
        )}
      </footer>
    </div>
  );
}
